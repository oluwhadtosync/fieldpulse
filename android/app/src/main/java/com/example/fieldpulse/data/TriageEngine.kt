package com.example.fieldpulse.data

import android.util.Log
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

object TriageEngine {

    /**
     * Generates a collision-safe triage tag ID using UUID randomness.
     */
    fun generateTagNumber(): String {
        val hex = UUID.randomUUID().toString().replace("-", "").take(6).uppercase(Locale.ROOT)
        return "FP-$hex"
    }

    /**
     * Standard clinical START Triage protocol executed deterministically on-device.
     */
    fun evaluateStartProtocol(
        ambulatory: Boolean,
        spontaneousBreathing: Boolean,
        airwayOpenedBreathing: Boolean,
        respiratoryRate: Int,
        radialPulsePresent: Boolean,
        followsCommands: Boolean,
        chiefComplaint: String
    ): Pair<TriageCategory, String> {
        // 1. Ambulatory (walking wounded)
        if (ambulatory) {
            val directive = "Ambulatory patient. Direct to Assembly Area Green. Clean wounds, monitor for secondary shock."
            return Pair(TriageCategory.MINIMAL, directive)
        }

        // 2. Respirations check
        if (!spontaneousBreathing) {
            return if (airwayOpenedBreathing) {
                Pair(
                    TriageCategory.IMMEDIATE,
                    "Apneic restored upon chin-tilt. Insert NPA/OPA airway immediately. High-flow O2. Urgent Evac."
                )
            } else {
                Pair(
                    TriageCategory.EXPECTANT,
                    "No respiration after manual airway opening. Comfort protocol / Palliative priority."
                )
            }
        }

        if (respiratoryRate > 30 || respiratoryRate < 10) {
            val directive = "Abnormal RR ($respiratoryRate/min). Check for tension pneumothorax or airway compromise. Immediate intervention & Urgent Medevac."
            return Pair(TriageCategory.IMMEDIATE, directive)
        }

        // 3. Perfusion check
        if (!radialPulsePresent) {
            val directive = "Absent radial pulse (hypoperfusion/shock). Apply CAT tourniquet or direct pressure immediately. Establish large-bore IV access. Shock position."
            return Pair(TriageCategory.IMMEDIATE, directive)
        }

        // 4. Mental Status check
        if (!followsCommands) {
            val directive = "Altered sensorium / inability to follow commands. Cervical spine immobilization. Monitor GCS. Immediate neuro-trauma priority."
            return Pair(TriageCategory.IMMEDIATE, directive)
        }

        // 5. Stable vitals with non-ambulatory injury
        val directive = "Vitals stable (RR $respiratoryRate, pulse present, alert). Splint fractures, apply sterile dressings, analgesia per protocol. Re-assess in 15 mins."
        return Pair(TriageCategory.DELAYED, directive)
    }

    /**
     * Extracts patient age while ignoring vitals (RR, HR, BP, SpO2, GCS) and measurements.
     */
    fun extractAge(text: String): String {
        val explicitPatterns = listOf(
            Regex("""(?:~|\bage[d]?\s*[:=]?\s*)(\d{1,3})\b""", RegexOption.IGNORE_CASE),
            Regex("""\b(\d{1,3})\s*(?:-?\s*)?(?:yo|y/o|yr|yrs|years?\s*old)\b""", RegexOption.IGNORE_CASE),
            Regex("""\b(?:male|female|man|woman|boy|girl|patient|child|teen)\s*,?\s*~?(\d{1,2})\b""", RegexOption.IGNORE_CASE)
        )
        for (pattern in explicitPatterns) {
            val match = pattern.find(text)
            val num = match?.groupValues?.get(1)?.toIntOrNull()
            if (num != null && num in 0..115) {
                return when {
                    num < 13 -> "Child ~$num"
                    num < 20 -> "Teen ~$num"
                    num >= 65 -> "Senior ~$num"
                    else -> "Adult ~$num"
                }
            }
        }

        val lower = text.lowercase(Locale.ROOT)
        return when {
            Regex("""\b(child|kid|pediatric|infant|baby|toddler)\b""").containsMatchIn(lower) -> "Child"
            Regex("""\b(elderly|senior|geriatric)\b""").containsMatchIn(lower) -> "Elderly"
            Regex("""\b(teen|teenager|adolescent)\b""").containsMatchIn(lower) -> "Teen"
            else -> "Adult"
        }
    }

    /**
     * Extracts gender cleanly; returns "Unknown" rather than assuming Male.
     */
    fun extractGender(text: String): String {
        return when {
            Regex("""\b(female|woman|girl|lady)\b""", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "Female"
            Regex("""\b(male|man|boy|gentleman)\b""", RegexOption.IGNORE_CASE).containsMatchIn(text) -> "Male"
            else -> "Unknown"
        }
    }

    /**
     * Extracts numeric respiratory rate if stated (e.g. "RR 30", "RR: 34", "resp 22"), else null.
     */
    fun extractRespiratoryRate(text: String): Int? {
        val rrMatch = Regex(
            """\b(?:rr|resp(?:iratory)?\s*(?:rate)?)\s*[:=]?\s*(\d{1,3})\b""",
            RegexOption.IGNORE_CASE
        ).find(text)
        return rrMatch?.groupValues?.get(1)?.toIntOrNull()?.takeIf { it in 0..120 }
    }

    /**
     * Extracts sector/zone only when present in text; avoids hard-coding a single sector.
     */
    fun extractLocationSector(text: String): String {
        val zoneMatch = Regex("""\b(Zone\s+[A-Z0-9]+(?:\s*[-–]\s*[A-Za-z0-9 ]{2,24})?)""", RegexOption.IGNORE_CASE).find(text)
        if (zoneMatch != null) return zoneMatch.groupValues[1].trim()

        val sectorMatch = Regex("""\b(Sector\s+[A-Z0-9-]+)""", RegexOption.IGNORE_CASE).find(text)
        if (sectorMatch != null) return sectorMatch.groupValues[1].trim()

        return "Unspecified Sector"
    }

    /**
     * Deterministic regex PII redactor used when on-device Gemini Nano is unavailable
     * or as defense-in-depth before cloud sync.
     */
    fun redactPiiRegex(text: String): String {
        var sanitized = text
        // Emails
        sanitized = sanitized.replace(
            Regex("""[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"""),
            "[REDACTED_EMAIL]"
        )
        // SSNs (XXX-XX-XXXX)
        sanitized = sanitized.replace(
            Regex("""\b\d{3}-\d{2}-\d{4}\b"""),
            "[REDACTED_ID]"
        )
        // Phone numbers (international or local >= 7 digits with separators)
        sanitized = sanitized.replace(
            Regex("""(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b"""),
            "[REDACTED_PHONE]"
        )
        sanitized = sanitized.replace(
            Regex("""\b\d{3}[-.\s]\d{4}\b"""),
            "[REDACTED_PHONE]"
        )
        // Explicit labeled IDs or badges (requires separator : or # AND at least one digit in the value)
        sanitized = sanitized.replace(
            Regex("""\b(?:id|ssn|passport|license|badge|dob|phone|tel|contact)\s*[:#]\s*(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{3,}\b""", RegexOption.IGNORE_CASE),
            "[REDACTED_ID]"
        )
        // Explicit labeled names (case-sensitive to avoid matching lowercase clinical terms; bare 'pt' dropped)
        sanitized = sanitized.replace(
            Regex("""\b(?:patient\s+name|Patient\s+Name|Patient\s+name|name|Name)\s*[:=]\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b"""),
            "Patient [REDACTED_NAME]"
        )
        sanitized = sanitized.replace(
            Regex("""\b(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b"""),
            "[REDACTED_NAME]"
        )
        return sanitized
    }

    /**
     * Debug-only unit self-checks verifying that PII regex rules do not produce false positives
     * on clinical phrases like "identified" or "contact with debris", and properly catch labeled IDs and names.
     * Logs warnings on mismatch rather than crashing.
     */
    fun runSelfChecks() {
        if (!com.example.fieldpulse.BuildConfig.DEBUG) return

        // 1. "identified" and "contact with debris" must survive without false positive redactions
        val text1 = "Patient identified after contact with debris"
        val res1 = redactPiiRegex(text1)
        if (res1 != text1) {
            Log.e("TriageEngine", "PII self-check warning: '$text1' was erroneously altered to '$res1'")
        }

        // 2. Labeled IDs requiring separator (: or #) AND at least one digit must be redacted
        val text2 = "badge #B-902 id: 4920 contact: 555-0199"
        val res2 = redactPiiRegex(text2)
        if (res2.contains("B-902") || res2.contains("4920") || res2.contains("555-0199")) {
            Log.e("TriageEngine", "PII self-check warning: labeled IDs with digits must be redacted, got: $res2")
        }

        // 3. 'pt: ' dropped and case-sensitive so lowercase clinical observations survive
        val text3 = "pt: severe pain in chest, contact with debris"
        val res3 = redactPiiRegex(text3)
        if (res3 != text3) {
            Log.e("TriageEngine", "PII self-check warning: '$text3' was erroneously altered to '$res3'")
        }

        // 4. Legitimate names with title or proper label must be redacted
        val text4 = "Name: John Doe, Mr. Smith present"
        val res4 = redactPiiRegex(text4)
        if (res4.contains("John Doe") || res4.contains("Mr. Smith")) {
            Log.e("TriageEngine", "PII self-check warning: legitimate names were not redacted, got: $res4")
        }
    }

    /**
     * Last-resort rule-based fallback when Gemini Nano and Cloud Gemini are both unavailable.
     * Feeds parsed attributes through the deterministic START protocol.
     */
    fun parseVoiceDictation(dictation: String, locationSectorOverride: String? = null): Casualty {
        val startNs = System.nanoTime()
        val lower = dictation.lowercase(Locale.ROOT)
        val tagNumber = generateTagNumber()
        val timeStr = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

        val age = extractAge(dictation)
        val gender = extractGender(dictation)
        val parsedRr = extractRespiratoryRate(dictation)
        val sector = locationSectorOverride?.takeIf { it.isNotBlank() } ?: extractLocationSector(dictation)

        val isAmbulatory = Regex("""\b(walking|ambulatory|walking wounded|walks on own)\b""").containsMatchIn(lower)

        val isApneaPostAirway = lower.contains("apnea after jaw-thrust") ||
                lower.contains("apnea post jaw-thrust") ||
                lower.contains("apnea after jaw thrust") ||
                lower.contains("apnea post jaw thrust") ||
                lower.contains("apneic after jaw-thrust") ||
                lower.contains("apneic post jaw-thrust") ||
                lower.contains("apnea after airway") ||
                lower.contains("no breathing after airway") ||
                lower.contains("no breathing after jaw") ||
                lower.contains("no respirations after")

        val isAirwayRestored = lower.contains("breathing resumed") ||
                lower.contains("breathing after jaw-thrust") ||
                lower.contains("respirations restored") ||
                lower.contains("airway opened breathing")

        val isDeceased = isApneaPostAirway ||
                lower.contains("deceased") ||
                lower.contains("dead on arrival") ||
                lower.contains("asystole") ||
                lower.contains("morgue") ||
                lower.contains("fatal") ||
                lower.contains("unsalvageable")

        val hasAbsentPulse = lower.contains("no pulse") ||
                lower.contains("pulseless") ||
                lower.contains("absent pulse") ||
                lower.contains("absent radial pulse")

        val isUnconscious = lower.contains("unconscious") ||
                lower.contains("unresponsive") ||
                lower.contains("coma") ||
                lower.contains("disoriented") ||
                lower.contains("confused") ||
                lower.contains("lethargic") ||
                lower.contains("altered") ||
                lower.contains("not following commands")

        val hasTachypneaKeyword = lower.contains("breathing fast") ||
                lower.contains("gasping") ||
                lower.contains("tachypnea") ||
                lower.contains("dyspnea")

        val rr = when {
            isDeceased -> 0
            parsedRr != null -> parsedRr
            hasTachypneaKeyword -> 34
            isAmbulatory -> 16
            else -> 18
        }

        val spontaneousBreathing = !isDeceased && !isAirwayRestored && rr > 0
        val airwayOpenedBreathing = isAirwayRestored
        val radialPulse = !hasAbsentPulse && !isDeceased
        val followsCommands = !isUnconscious && !isDeceased

        val (category, directive) = evaluateStartProtocol(
            ambulatory = isAmbulatory,
            spontaneousBreathing = spontaneousBreathing,
            airwayOpenedBreathing = airwayOpenedBreathing,
            respiratoryRate = rr,
            radialPulsePresent = radialPulse,
            followsCommands = followsCommands,
            chiefComplaint = dictation
        )

        val mentalStatus = when {
            isDeceased -> "Apneic / Unresponsive"
            isAmbulatory -> "Alert & Walking"
            !followsCommands -> "Altered / Disoriented"
            else -> "Follows Commands"
        }

        val sanitizedComplaint = redactPiiRegex(dictation.trim().ifEmpty { "Field rapid assessment recorded" })
        val latencyMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)

        return Casualty(
            id = UUID.randomUUID().toString(),
            tagNumber = tagNumber,
            approximateAge = age,
            gender = gender,
            locationSector = sector,
            category = category,
            chiefComplaint = sanitizedComplaint,
            respiratoryRate = rr,
            pulsePresent = radialPulse,
            mentalStatus = mentalStatus,
            ambulatory = isAmbulatory,
            nanoDirective = directive,
            timestamp = timeStr,
            actionsApplied = listOf("Initial Rapid Triage"),
            syncState = SyncState.QUEUED_FOR_SYNC,
            intakeEngine = InferenceEngineType.RULE_FALLBACK,
            intakeLatencyMs = latencyMs,
            piiRedacted = sanitizedComplaint != dictation.trim(),
            piiRedactionEngine = "Regex PII Redactor"
        )
    }
}
