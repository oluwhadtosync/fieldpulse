@file:OptIn(com.google.firebase.ai.type.PublicPreviewAPI::class)

package com.example.fieldpulse.data

import android.os.SystemClock
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.generationConfig
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

@Serializable
data class ExtractedTriageFields(
    val age: String = "Adult",
    val sex: String = "Unknown",
    val ambulatory: Boolean = false,
    val breathing: Boolean = true,
    val airwayOpenedBreathing: Boolean = true,
    val respiratoryRate: Int = 18,
    val radialPulse: Boolean = true,
    val followsCommands: Boolean = true,
    val chiefComplaint: String = "",
    val injuries: List<String> = emptyList(),
    val locationSector: String = ""
)

data class DeepSynthesisResult(
    val text: String,
    val engine: InferenceEngineType,
    val latencyMs: Long,
    val sanitizedComplaint: String,
    val piiRedactionEngine: String
)

data class PiiRedactionResult(
    val sanitizedText: String,
    val wasModified: Boolean,
    val engineLabel: String
)

/**
 * Single orchestrator for all Firebase AI Logic hybrid inference (on-device Gemini Nano + cloud Gemini Flash).
 * All AI calls route through Firebase AI Logic + Firebase App Check; no API keys or direct REST calls exist.
 */
class HybridTriageAI {

    companion object {
        private const val TAG = "HybridTriageAI"
        const val CLOUD_MODEL_NAME = "gemini-2.5-flash"

        val shared: HybridTriageAI by lazy { HybridTriageAI() }
    }

    private val jsonParser = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    @Volatile
    var lastOnDeviceLatencyMs: Long? = null
        private set

    @Volatile
    var lastCloudLatencyMs: Long? = null
        private set

    private fun recordLatency(engine: InferenceEngineType, latencyMs: Long) {
        when (engine) {
            InferenceEngineType.ON_DEVICE_NANO -> lastOnDeviceLatencyMs = latencyMs
            InferenceEngineType.CLOUD_GEMINI -> lastCloudLatencyMs = latencyMs
            InferenceEngineType.RULE_FALLBACK -> Unit
        }
    }

    private fun InferenceSource.toEngineType(): InferenceEngineType = when (this) {
        InferenceSource.ON_DEVICE -> InferenceEngineType.ON_DEVICE_NANO
        InferenceSource.IN_CLOUD -> InferenceEngineType.CLOUD_GEMINI
        else -> InferenceEngineType.CLOUD_GEMINI
    }

    @OptIn(PublicPreviewAPI::class)
    private fun buildHybridModel(
        inferenceMode: InferenceMode,
        temperatureValue: Float = 0.1f,
        maxTokens: Int = 768
    ) = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
        modelName = CLOUD_MODEL_NAME,
        generationConfig = generationConfig {
            temperature = temperatureValue
            maxOutputTokens = maxTokens
        },
        onDeviceConfig = OnDeviceConfig(
            mode = inferenceMode,
            temperature = temperatureValue,
            maxOutputTokens = maxTokens
        )
    )

    /**
     * Step 1 (Intake, on-device first):
     * Sends dictation to Gemini Nano (PREFER_ON_DEVICE, or ONLY_ON_DEVICE when offline) to extract
     * structured JSON fields parsed via kotlinx.serialization, then feeds those fields into
     * deterministic TriageEngine.evaluateStartProtocol so clinical rules decide the START category.
     */
    suspend fun processVoiceIntake(
        dictation: String,
        preferOnDevice: Boolean,
        isOffline: Boolean,
        filedByUid: String,
        filedByName: String,
        sectorOverride: String? = null
    ): Casualty {
        val cleanInput = dictation.trim().ifEmpty { "Adult patient, rapid intake recorded" }
        val startMs = SystemClock.elapsedRealtime()

        val mode = when {
            isOffline -> InferenceMode.ONLY_ON_DEVICE
            preferOnDevice -> InferenceMode.PREFER_ON_DEVICE
            else -> InferenceMode.PREFER_IN_CLOUD
        }

        val extractionPrompt = """
            Extract casualty triage fields from the responder note and return ONLY valid JSON with no markdown or commentary.
            Schema:
            {
              "age": "string (e.g. 'Adult ~40', 'Child ~9', or 'Adult' if unknown)",
              "sex": "Male | Female | Unknown",
              "ambulatory": true or false,
              "breathing": true or false,
              "airwayOpenedBreathing": true or false,
              "respiratoryRate": integer (default 18 if normal/unstated, 0 if apneic),
              "radialPulse": true or false,
              "followsCommands": true or false,
              "chiefComplaint": "concise clinical summary without personal names/phones/IDs",
              "injuries": ["short injury tag"],
              "locationSector": "sector or zone if mentioned, else empty string"
            }

            Responder note: "$cleanInput"
        """.trimIndent()

        var aiResult: Pair<ExtractedTriageFields, InferenceEngineType>? = null
        try {
            val model = buildHybridModel(inferenceMode = mode, temperatureValue = 0.1f, maxTokens = 512)
            val response = model.generateContent(extractionPrompt)
            val rawText = response.text?.trim().orEmpty()
            val jsonPayload = extractJsonObject(rawText)
            if (jsonPayload != null) {
                val parsed = jsonParser.decodeFromString(ExtractedTriageFields.serializer(), jsonPayload)
                val engine = response.inferenceSource.toEngineType()
                aiResult = parsed to engine
            }
        } catch (e: Exception) {
            Log.w(TAG, "Hybrid intake extraction fell back to rules (mode=$mode): ${e.message}")
        }

        if (aiResult == null) {
            // Last-resort deterministic rule fallback (honestly labeled)
            val fallback = TriageEngine.parseVoiceDictation(cleanInput, sectorOverride)
            return fallback.copy(
                filedByUid = filedByUid,
                filedByName = filedByName
            )
        }

        val (fields, engine) = aiResult
        val totalLatencyMs = (SystemClock.elapsedRealtime() - startMs).coerceAtLeast(1L)
        recordLatency(engine, totalLatencyMs)

        // Deterministic START rules decide the triage category and immediate directive
        val safeRr = fields.respiratoryRate.coerceIn(0, 120)
        val (category, directive) = TriageEngine.evaluateStartProtocol(
            ambulatory = fields.ambulatory,
            spontaneousBreathing = fields.breathing,
            airwayOpenedBreathing = fields.airwayOpenedBreathing,
            respiratoryRate = safeRr,
            radialPulsePresent = fields.radialPulse,
            followsCommands = fields.followsCommands,
            chiefComplaint = fields.chiefComplaint.ifBlank { cleanInput }
        )

        val mentalStatus = when {
            !fields.breathing && !fields.airwayOpenedBreathing -> "Apneic / Unresponsive"
            fields.ambulatory -> "Alert & Walking"
            !fields.followsCommands -> "Altered / Disoriented"
            else -> "Follows Commands"
        }

        val normalizedGender = when (fields.sex.trim().lowercase(Locale.ROOT)) {
            "female", "f", "woman" -> "Female"
            "male", "m", "man" -> "Male"
            else -> TriageEngine.extractGender(cleanInput)
        }

        val normalizedAge = fields.age.trim().ifBlank { TriageEngine.extractAge(cleanInput) }
        val normalizedSector = sectorOverride?.takeIf { it.isNotBlank() }
            ?: fields.locationSector.trim().takeIf { it.isNotBlank() }
            ?: TriageEngine.extractLocationSector(cleanInput)

        val rawComplaint = fields.chiefComplaint.trim().ifBlank { cleanInput }
        val piiResult = redactPiiOnDevice(rawComplaint)

        val actions = (listOf("Hybrid AI Intake + START") + fields.injuries.filter { it.isNotBlank() }.take(3)).distinct()
        val timeStr = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

        return Casualty(
            id = UUID.randomUUID().toString(),
            tagNumber = TriageEngine.generateTagNumber(),
            approximateAge = normalizedAge,
            gender = normalizedGender,
            locationSector = normalizedSector,
            category = category,
            chiefComplaint = piiResult.sanitizedText,
            respiratoryRate = safeRr,
            pulsePresent = fields.radialPulse,
            mentalStatus = mentalStatus,
            ambulatory = fields.ambulatory,
            nanoDirective = directive,
            filedByUid = filedByUid,
            filedByName = filedByName,
            timestamp = timeStr,
            actionsApplied = actions,
            syncState = SyncState.QUEUED_FOR_SYNC,
            intakeEngine = engine,
            intakeLatencyMs = totalLatencyMs,
            piiRedacted = piiResult.wasModified,
            piiRedactionEngine = piiResult.engineLabel
        )
    }

    /**
     * Step 2 (Deep synthesis, cloud first):
     * Redacts PII on-device before calling Gemini Flash with PREFER_IN_CLOUD (auto-falls back to on-device
     * when unreachable), or ONLY_ON_DEVICE when offline or Severed Grid simulation is active.
     */
    suspend fun generateDeepClinicalSynthesis(
        casualty: Casualty,
        isOffline: Boolean
    ): DeepSynthesisResult {
        val piiResult = redactPiiOnDevice(casualty.chiefComplaint)
        val sanitizedComplaint = piiResult.sanitizedText
        val startMs = SystemClock.elapsedRealtime()

        val prompt = """
            You are a trauma surgeon at an emergency disaster base hospital receiving field triage telemetry.
            Patient Profile (PII redacted):
            - Tag: ${casualty.tagNumber}
            - Demographics: ${casualty.approximateAge}, ${casualty.gender}
            - Incident Location: ${casualty.locationSector}
            - Triage Classification: ${casualty.category.title} (${casualty.category.badgeLabel})
            - Trauma Symptoms / Chief Complaint: $sanitizedComplaint
            - Frontline Vitals: Respiratory Rate: ${casualty.respiratoryRate}/min, Radial Pulse: ${if (casualty.pulsePresent) "Present" else "ABSENT"}, Mental Status: ${casualty.mentalStatus}
            - Field Interventions Applied: ${casualty.actionsApplied.joinToString(", ").ifEmpty { "None recorded yet" }}
            - Field START Directive: ${casualty.nanoDirective}

            Provide an actionable, structured clinical trauma synthesis for field paramedics:
            1. Surgical Threat Assessment: Pathophysiology, hemorrhage grading, and acute danger.
            2. Resuscitation & Pharmacotherapy: Precise TXA (Tranexamic Acid), whole blood vs crystalloids, airway control, pain management.
            3. Evacuation Routing: Priority level (Air Evac vs Ground Ambulance) and receiving trauma center preparation.
            Keep it strictly focused and tailored to this specific patient.
            Formatting rule: Do NOT use asterisks for bolding or bullet points (no ** or *). Use clean numbered lists 1., 2., 3. and bullet points with • symbol.
        """.trimIndent()

        val mode = if (isOffline) InferenceMode.ONLY_ON_DEVICE else InferenceMode.PREFER_IN_CLOUD

        try {
            val model = buildHybridModel(inferenceMode = mode, temperatureValue = 0.2f, maxTokens = 900)
            val response = model.generateContent(prompt)
            val text = response.text?.trim()
            if (!text.isNullOrBlank()) {
                val engine = response.inferenceSource.toEngineType()
                val latency = (SystemClock.elapsedRealtime() - startMs).coerceAtLeast(1L)
                recordLatency(engine, latency)
                return DeepSynthesisResult(
                    text = text,
                    engine = engine,
                    latencyMs = latency,
                    sanitizedComplaint = sanitizedComplaint,
                    piiRedactionEngine = piiResult.engineLabel
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Deep synthesis fallback triggered (mode=$mode): ${e.message}")
        }

        val latency = (SystemClock.elapsedRealtime() - startMs).coerceAtLeast(1L)
        val offlineNotice = """
            [RULE-BASED FALLBACK — AI UNAVAILABLE]
            ${if (isOffline) "Severed Grid / Offline mode active and on-device Gemini Nano is unavailable on this hardware." else "Cloud Gemini Flash and on-device Gemini Nano were both unavailable."}

            Protocol Summary for ${casualty.tagNumber} (${casualty.approximateAge}, ${casualty.gender}):
            • Sanitized Complaint: $sanitizedComplaint
            • Triage Priority: ${casualty.category.badgeLabel}
            • Vitals: RR ${casualty.respiratoryRate}/min | Pulse: ${if (casualty.pulsePresent) "Present" else "ABSENT"} | Mental: ${casualty.mentalStatus}
            • Protocol Directive: ${casualty.nanoDirective}
        """.trimIndent()

        return DeepSynthesisResult(
            text = offlineNotice,
            engine = InferenceEngineType.RULE_FALLBACK,
            latencyMs = latency,
            sanitizedComplaint = sanitizedComplaint,
            piiRedactionEngine = piiResult.engineLabel
        )
    }

    /**
     * Real on-device PII redaction: uses ONLY_ON_DEVICE Gemini Nano first so personal identifiers
     * never leave the device; applies regex redactor if Nano is unavailable and as defense-in-depth.
     */
    suspend fun redactPiiOnDevice(rawText: String): PiiRedactionResult {
        if (rawText.isBlank()) {
            return PiiRedactionResult(rawText, false, "Regex PII Redactor")
        }

        val redactionPrompt = """
            Remove any personally identifiable information (person names, phone numbers, email addresses, SSNs, badge/ID numbers, street addresses) from this medical triage note by replacing them with [REDACTED]. Keep all clinical symptoms, vitals, age, sex, and injury details unchanged. Return ONLY the sanitized text.

            Text: "$rawText"
        """.trimIndent()

        try {
            val model = buildHybridModel(
                inferenceMode = InferenceMode.ONLY_ON_DEVICE,
                temperatureValue = 0.0f,
                maxTokens = 256
            )
            val response = model.generateContent(redactionPrompt)
            val nanoOutput = response.text?.trim()
            if (!nanoOutput.isNullOrBlank()) {
                val defenseInDepth = TriageEngine.redactPiiRegex(nanoOutput)
                return PiiRedactionResult(
                    sanitizedText = defenseInDepth,
                    wasModified = defenseInDepth != rawText,
                    engineLabel = "Gemini Nano (On-Device)"
                )
            }
        } catch (e: Exception) {
            Log.d(TAG, "On-device Nano PII redaction unavailable, using regex fallback: ${e.message}")
        }

        val regexRedacted = TriageEngine.redactPiiRegex(rawText)
        return PiiRedactionResult(
            sanitizedText = regexRedacted,
            wasModified = regexRedacted != rawText,
            engineLabel = "Regex PII Redactor (Nano unavailable)"
        )
    }

    /**
     * Ensures casualty chiefComplaint is PII-redacted before persisting to Cloud Firestore.
     */
    suspend fun sanitizeCasualtyForCloud(casualty: Casualty): Casualty {
        val redaction = redactPiiOnDevice(casualty.chiefComplaint)
        return casualty.copy(
            chiefComplaint = redaction.sanitizedText,
            piiRedacted = casualty.piiRedacted || redaction.wasModified,
            piiRedactionEngine = redaction.engineLabel
        )
    }

    private fun extractJsonObject(raw: String): String? {
        val cleaned = raw
            .removePrefix("```json")
            .removePrefix("```")
            .removeSuffix("```")
            .trim()
        val start = cleaned.indexOf('{')
        val end = cleaned.lastIndexOf('}')
        return if (start >= 0 && end > start) {
            cleaned.substring(start, end + 1)
        } else {
            null
        }
    }
}
