@file:OptIn(com.google.firebase.ai.type.PublicPreviewAPI::class)

package com.example.fieldpulse.data

import android.os.SystemClock
import android.util.Log
import com.example.fieldpulse.RemoteConfigManager
import com.google.firebase.Firebase
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.ThinkingConfig
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.withTimeout
import kotlinx.coroutines.withTimeoutOrNull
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
    val breathing: Boolean? = null,
    val airwayOpenedBreathing: Boolean? = null,
    val respiratoryRate: Int? = null,
    val radialPulse: Boolean? = null,
    val followsCommands: Boolean? = null,
    val chiefComplaint: String = "",
    val injuries: List<String> = emptyList(),
    val locationSector: String = ""
) {
    fun hasMissingVitals(): Boolean =
        breathing == null ||
        (breathing == false && airwayOpenedBreathing == null) ||
        (breathing == true && respiratoryRate == null) ||
        radialPulse == null ||
        followsCommands == null

    fun missingVitalsList(): List<String> {
        val list = mutableListOf<String>()
        if (breathing == null) list.add("Spontaneous Breathing")
        if (breathing == false && airwayOpenedBreathing == null) list.add("Airway / Breathing Post Opening")
        if (breathing == true && respiratoryRate == null) list.add("Respiratory Rate")
        if (radialPulse == null) list.add("Radial Pulse")
        if (followsCommands == null) list.add("Mental Status / Follows Commands")
        return list
    }
}

data class VoiceIntakeResult(
    val casualty: Casualty,
    val extractedFields: ExtractedTriageFields? = null,
    val hasMissingVitals: Boolean = false,
    val missingVitals: List<String> = emptyList()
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
        const val CLOUD_MODEL_NAME = "gemini-3.5-flash"

        val shared: HybridTriageAI by lazy { HybridTriageAI() }
    }

    val cloudModelSynthesis: String
        get() = RemoteConfigManager.cloudModelSynthesis

    val cloudModelIntake: String
        get() = RemoteConfigManager.cloudModelIntake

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
            InferenceEngineType.RULE_FALLBACK, InferenceEngineType.UNKNOWN -> Unit
        }
    }

    private fun InferenceSource.toEngineType(): InferenceEngineType = when (this) {
        InferenceSource.ON_DEVICE -> InferenceEngineType.ON_DEVICE_NANO
        InferenceSource.IN_CLOUD -> InferenceEngineType.CLOUD_GEMINI
        else -> InferenceEngineType.UNKNOWN
    }

    /**
     * Executes a tiny ONLY_ON_DEVICE prompt with a minimal token limit to test
     * whether Gemini Nano is operational locally on this device.
     */
    @OptIn(PublicPreviewAPI::class)
    suspend fun pingOnDevice(): Boolean {
        return try {
            val model = buildHybridModel(
                modelName = cloudModelIntake,
                inferenceMode = InferenceMode.ONLY_ON_DEVICE,
                temperatureValue = 0.0f,
                maxTokens = 5
            )
            val response = withTimeoutOrNull(3000L) {
                model.generateContent("ping")
            }
            !response?.text.isNullOrBlank()
        } catch (e: Exception) {
            Log.d(TAG, "On-device ping check failed: ${e.message}")
            false
        }
    }

    @OptIn(PublicPreviewAPI::class)
    private fun buildHybridModel(
        modelName: String = cloudModelIntake,
        inferenceMode: InferenceMode,
        temperatureValue: Float = 0.1f,
        maxTokens: Int = 768,
        thinkingBudget: Int? = null
    ) = Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
        modelName = modelName,
        generationConfig = generationConfig {
            temperature = temperatureValue
            maxOutputTokens = maxTokens
            if (thinkingBudget != null) {
                thinkingConfig = ThinkingConfig.Builder().setThinkingBudget(thinkingBudget).build()
            }
        },
        onDeviceConfig = OnDeviceConfig(
            mode = inferenceMode,
            temperature = temperatureValue,
            maxOutputTokens = maxTokens
        )
    )

    /**
     * Step 1 (Intake, on-device first):
     * Redacts PII FIRST so raw text never reaches the cloud model.
     * Sends sanitized dictation to Gemini Nano (PREFER_ON_DEVICE, or ONLY_ON_DEVICE when offline)
     * to extract structured JSON fields with nullable vitals for under-triage safety,
     * then feeds those fields into deterministic TriageEngine.evaluateStartProtocol so clinical
     * rules decide the START category.
     */
    suspend fun processVoiceIntake(
        dictation: String,
        preferOnDevice: Boolean,
        isOffline: Boolean,
        filedByUid: String,
        filedByName: String,
        sectorOverride: String? = null
    ): VoiceIntakeResult {
        val cleanInput = dictation.trim().ifEmpty { "Adult patient, rapid intake recorded" }
        val startMs = SystemClock.elapsedRealtime()

        // 1. Run redactPiiOnDevice FIRST on raw dictation before ANY AI model or cloud call!
        val piiResult = redactPiiOnDevice(cleanInput)
        val sanitizedInput = piiResult.sanitizedText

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
              "breathing": true, false, or null if unstated,
              "airwayOpenedBreathing": true, false, or null if unstated,
              "respiratoryRate": integer (0 if apneic, or null if unstated/unknown),
              "radialPulse": true, false, or null if unstated,
              "followsCommands": true, false, or null if unstated,
              "chiefComplaint": "concise clinical summary without personal names/phones/IDs",
              "injuries": ["short injury tag"],
              "locationSector": "sector or zone if mentioned, else empty string"
            }

            Responder note: "$sanitizedInput"
        """.trimIndent()

        var aiResult: Pair<ExtractedTriageFields, InferenceEngineType>? = null
        try {
            val model = buildHybridModel(modelName = cloudModelIntake, inferenceMode = mode, temperatureValue = 0.1f, maxTokens = 512)
            val response = withTimeout(if (isOffline) 8_000L else 20_000L) {
                model.generateContent(extractionPrompt)
            }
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
            val fallback = TriageEngine.parseVoiceDictation(sanitizedInput, sectorOverride)
            val fallbackCas = fallback.copy(
                filedByUid = filedByUid,
                filedByName = filedByName,
                piiRedacted = piiResult.wasModified,
                piiRedactionEngine = piiResult.engineLabel
            )
            return VoiceIntakeResult(
                casualty = fallbackCas,
                extractedFields = null,
                hasMissingVitals = false,
                missingVitals = emptyList()
            )
        }

        val (fields, engine) = aiResult
        val totalLatencyMs = (SystemClock.elapsedRealtime() - startMs).coerceAtLeast(1L)
        recordLatency(engine, totalLatencyMs)

        val hasMissingVitals = fields.hasMissingVitals()
        val missingList = fields.missingVitalsList()

        // Deterministic START rules decide the preliminary triage category
        val safeRr = fields.respiratoryRate?.coerceIn(0, 120) ?: 18
        val (category, directive) = TriageEngine.evaluateStartProtocol(
            ambulatory = fields.ambulatory,
            spontaneousBreathing = fields.breathing ?: true,
            airwayOpenedBreathing = fields.airwayOpenedBreathing ?: true,
            respiratoryRate = safeRr,
            radialPulsePresent = fields.radialPulse ?: true,
            followsCommands = fields.followsCommands ?: true,
            chiefComplaint = fields.chiefComplaint.ifBlank { sanitizedInput }
        )

        val mentalStatus = when {
            fields.breathing == false && fields.airwayOpenedBreathing == false -> "Apneic / Unresponsive"
            fields.ambulatory -> "Alert & Walking"
            fields.followsCommands == false -> "Altered / Disoriented"
            fields.followsCommands == true -> "Follows Commands"
            else -> "Vitals Pending Confirmation"
        }

        val normalizedGender = when (fields.sex.trim().lowercase(Locale.ROOT)) {
            "female", "f", "woman" -> "Female"
            "male", "m", "man" -> "Male"
            else -> TriageEngine.extractGender(sanitizedInput)
        }

        val normalizedAge = fields.age.trim().ifBlank { TriageEngine.extractAge(sanitizedInput) }
        val normalizedSector = sectorOverride?.takeIf { it.isNotBlank() }
            ?: fields.locationSector.trim().takeIf { it.isNotBlank() }
            ?: TriageEngine.extractLocationSector(sanitizedInput)

        val finalComplaint = fields.chiefComplaint.trim().ifBlank { sanitizedInput }
        val actions = (listOf("Hybrid AI Intake + START") + fields.injuries.filter { it.isNotBlank() }.take(3)).distinct()
        val timeStr = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

        val casualty = Casualty(
            id = UUID.randomUUID().toString(),
            tagNumber = TriageEngine.generateTagNumber(),
            approximateAge = normalizedAge,
            gender = normalizedGender,
            locationSector = normalizedSector,
            category = category,
            chiefComplaint = finalComplaint,
            respiratoryRate = safeRr,
            pulsePresent = fields.radialPulse ?: true,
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
            piiRedactionEngine = piiResult.engineLabel,
            needsConfirmation = hasMissingVitals
        )

        return VoiceIntakeResult(
            casualty = casualty,
            extractedFields = fields,
            hasMissingVitals = hasMissingVitals,
            missingVitals = missingList
        )
    }

    /**
     * Step 2 (Deep synthesis, cloud first):
     * Redacts PII on-device before calling Gemini Flash with PREFER_IN_CLOUD (auto-falls back to on-device
     * when unreachable), or ONLY_ON_DEVICE when offline or Severed Grid simulation is active.
     * Skips redaction if already performed.
     */
    suspend fun generateDeepClinicalSynthesis(
        casualty: Casualty,
        isOffline: Boolean
    ): DeepSynthesisResult {
        // Redaction runs once: skip if already set on casualty
        val (sanitizedComplaint, piiEngine) = if (!casualty.piiRedactionEngine.isNullOrBlank()) {
            casualty.chiefComplaint to casualty.piiRedactionEngine
        } else {
            val pii = redactPiiOnDevice(casualty.chiefComplaint)
            pii.sanitizedText to pii.engineLabel
        }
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
            val model = buildHybridModel(
                modelName = cloudModelSynthesis,
                inferenceMode = mode,
                temperatureValue = 0.2f,
                maxTokens = 900,
                thinkingBudget = 0
            )
            val response = withTimeout(if (isOffline) 10_000L else 25_000L) {
                model.generateContent(prompt)
            }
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
                    piiRedactionEngine = piiEngine
                )
            }
        } catch (e: Exception) {
            Log.w(TAG, "Deep synthesis primary model ($cloudModelSynthesis) failed (mode=$mode): ${e.message}")
            if (!isOffline && cloudModelSynthesis != cloudModelIntake) {
                try {
                    val fallbackModel = buildHybridModel(
                        modelName = cloudModelIntake,
                        inferenceMode = mode,
                        temperatureValue = 0.2f,
                        maxTokens = 900,
                        thinkingBudget = 0
                    )
                    val response = withTimeout(15_000L) {
                        fallbackModel.generateContent(prompt)
                    }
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
                            piiRedactionEngine = piiEngine
                        )
                    }
                } catch (fallbackEx: Exception) {
                    Log.w(TAG, "Deep synthesis fallback model ($cloudModelIntake) failed: ${fallbackEx.message}")
                }
            }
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
            piiRedactionEngine = piiEngine
        )
    }

    private fun extractNumbers(text: String): List<String> =
        Regex("""\b\d+\b""").findAll(text).map { it.value }.toList()

    private fun isValidNanoRedaction(rawText: String, nanoOutput: String?): Boolean {
        if (nanoOutput.isNullOrBlank()) return false
        if (nanoOutput.length > (rawText.length * 1.5)) return false
        // Numbers check: must not change any non-PII numbers from input
        val expectedNumbers = extractNumbers(TriageEngine.redactPiiRegex(rawText))
        val actualNumbers = extractNumbers(nanoOutput)
        return expectedNumbers == actualNumbers
    }

    /**
     * Real on-device PII redaction: uses ONLY_ON_DEVICE Gemini Nano first so personal identifiers
     * never leave the device; applies regex redactor if Nano is unavailable, returns invalid output,
     * or as defense-in-depth.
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
                modelName = cloudModelIntake,
                inferenceMode = InferenceMode.ONLY_ON_DEVICE,
                temperatureValue = 0.0f,
                maxTokens = 256
            )
            val response = withTimeoutOrNull(3000L) {
                model.generateContent(redactionPrompt)
            }
            val nanoOutput = response?.text?.trim()
            if (isValidNanoRedaction(rawText, nanoOutput)) {
                val defenseInDepth = TriageEngine.redactPiiRegex(nanoOutput!!)
                return PiiRedactionResult(
                    sanitizedText = defenseInDepth,
                    wasModified = defenseInDepth != rawText,
                    engineLabel = "Gemini Nano (On-Device)"
                )
            } else {
                Log.w(TAG, "Nano redaction rejected (empty, >1.5x length, or mutated numbers); falling back to regex")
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
     * Skips redaction if already performed.
     */
    suspend fun sanitizeCasualtyForCloud(casualty: Casualty): Casualty {
        if (!casualty.piiRedactionEngine.isNullOrBlank()) {
            return casualty
        }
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
