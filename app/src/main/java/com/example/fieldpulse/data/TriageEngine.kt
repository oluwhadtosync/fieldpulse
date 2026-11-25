package com.example.fieldpulse.data

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID

object TriageEngine {

    /**
     * Standard clinical START Triage protocol executed locally on-device.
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
            val directive = "Tachypnea (RR: $respiratoryRate). Check for tension pneumothorax or flail chest. Immediate needle decompression if indicated. Urgent Medevac."
            return Pair(TriageCategory.IMMEDIATE, directive)
        }

        // 3. Perfusion check
        if (!radialPulsePresent) {
            val directive = "Absent radial pulse (hypoperfusion/shock). Apply CAT tourniquet or direct pressure immediately. Establish large-bore IV access. Trendelenburg position."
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
     * Simulates Gemini Nano Natural Language Triage Intake on-device (zero latency, offline).
     */
    fun parseVoiceDictation(dictation: String): Casualty {
        val lower = dictation.lowercase(Locale.ROOT)
        val tagNumber = "FP-" + (1000..9999).random()
        val timeStr = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date())

        // 1. Demographics Extraction
        val ageMatch = Regex("""(?:~|age\s*|aged\s*|\b)(\d{1,2})\s*(?:yo|y/o|yr|yrs|years?\s*old)?\b""", RegexOption.IGNORE_CASE).find(dictation)
        val ageNum = ageMatch?.groupValues?.get(1)?.toIntOrNull()

        val age = when {
            ageNum != null -> {
                when {
                    ageNum < 13 -> "Child ~$ageNum"
                    ageNum < 20 -> "Teen ~$ageNum"
                    ageNum >= 65 -> "Senior ~$ageNum"
                    else -> "Adult ~$ageNum"
                }
            }
            lower.contains("child") || lower.contains("kid") || lower.contains("pediatric") || lower.contains("infant") || lower.contains("baby") -> "Child ~8"
            lower.contains("elderly") || lower.contains("senior") || lower.contains("geriatric") -> "Elderly ~72"
            lower.contains("teen") || lower.contains("adolescent") -> "Teen ~16"
            else -> "Adult ~35"
        }

        val gender = if (Regex("""\b(female|woman|girl|lady)\b""", RegexOption.IGNORE_CASE).containsMatchIn(dictation)) {
            "Female"
        } else {
            "Male"
        }

        // 2. Clinical Symptom & Condition Matching
        val isAmbulatory = lower.contains("walking") || lower.contains("ambulatory") || lower.contains("walking wounded") || lower.contains("minor abrasion")

        // Apnea & START step 2 checks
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

        val isThoracicEmergency = lower.contains("blunt chest trauma") ||
                lower.contains("chest trauma") ||
                lower.contains("flail chest") ||
                lower.contains("tension pneumothorax") ||
                lower.contains("pneumothorax") ||
                lower.contains("sucking chest") ||
                lower.contains("hemothorax") ||
                lower.contains("cyanotic") ||
                lower.contains("cyanosis") ||
                lower.contains("stridor") ||
                lower.contains("tracheal deviation")

        val isArterial = lower.contains("arterial") ||
                lower.contains("severe bleed") ||
                lower.contains("hemorrhage") ||
                lower.contains("tourniquet") ||
                lower.contains("massive bleed") ||
                lower.contains("amputation")

        val isUnconscious = lower.contains("unconscious") ||
                lower.contains("unresponsive") ||
                lower.contains("coma") ||
                lower.contains("gcs < 8")

        val isFracture = lower.contains("fracture") ||
                lower.contains("broken") ||
                lower.contains("splint") ||
                lower.contains("dislocation")

        val isTachypneic = lower.contains("breathing fast") ||
                lower.contains("rr 3") ||
                lower.contains("rr 4") ||
                lower.contains("gasping") ||
                lower.contains("tachypnea") ||
                lower.contains("dyspnea")

        val isShock = lower.contains("hypotension") ||
                lower.contains("pale") ||
                lower.contains("clammy") ||
                lower.contains("weak pulse") ||
                lower.contains("no pulse") ||
                lower.contains("pulseless")

        val category: TriageCategory
        val directive: String
        val rr: Int
        val pulse: Boolean
        val mentalStatus: String

        when {
            isDeceased -> {
                category = TriageCategory.EXPECTANT
                rr = 0
                pulse = false
                mentalStatus = "Apneic / Unresponsive"
                directive = "No spontaneous respirations after airway positioning (apneic post jaw-thrust). Category EXPECTANT (Black) per disaster START protocol. Re-assess if field triage resources expand."
            }
            isAirwayRestored -> {
                category = TriageCategory.IMMEDIATE
                rr = 28
                pulse = true
                mentalStatus = "Altered / Hypoxic"
                directive = "Spontaneous respirations restored following airway positioning. Insert NPA/OPA immediately. High-flow O2 via non-rebreather. Medevac Priority 1."
            }
            isThoracicEmergency -> {
                category = TriageCategory.IMMEDIATE
                rr = 34
                pulse = true
                mentalStatus = if (lower.contains("unconscious") || lower.contains("unresponsive")) "Unresponsive" else "Confused / Hypoxic"
                directive = "Severe thoracic injury / central cyanosis. Immediate high-flow O2. Inspect for tension pneumothorax or flail segment. Needle chest decompression if indicated. Urgent Air Evac Priority 1."
            }
            isUnconscious && isShock -> {
                category = TriageCategory.IMMEDIATE
                rr = 8
                pulse = false
                mentalStatus = "Unresponsive"
                directive = "Critical Hypoxia/Impending Arrest. Rapid BVM ventilation with 100% O2. Check carotid pulse. Large-bore IV access. Medevac Priority 1."
            }
            isArterial -> {
                category = TriageCategory.IMMEDIATE
                rr = 26
                pulse = !lower.contains("no pulse")
                mentalStatus = "Confused / Lethargic"
                directive = "Massive hemorrhage. Apply CAT tourniquet 5-7cm proximal to bleed. Administer TXA 1g IV within 3 hours. Rapid hypovolemic shock resuscitation. Priority 1 Medevac."
            }
            isTachypneic || isUnconscious -> {
                category = TriageCategory.IMMEDIATE
                rr = if (isTachypneic) 36 else 10
                pulse = true
                mentalStatus = if (isUnconscious) "Unresponsive" else "Altered / Tachypneic"
                directive = "Severe respiratory distress (RR > 30/min). Position of comfort, high-flow oxygenation, rapid transport staging. Medevac Priority 1."
            }
            isFracture -> {
                category = TriageCategory.DELAYED
                rr = 20
                pulse = true
                mentalStatus = "Alert & Oriented"
                directive = "Immobilize limb with rigid splint. Verify distal pulse before and after splinting. Administer field analgesia per protocol."
            }
            isAmbulatory -> {
                category = TriageCategory.MINIMAL
                rr = 16
                pulse = true
                mentalStatus = "Alert & Walking"
                directive = "Ambulatory walking wounded. Clean and dress superficial trauma with sterile saline. Direct to Minor Treatment Area Green."
            }
            else -> {
                category = TriageCategory.DELAYED
                rr = 20
                pulse = true
                mentalStatus = "Follows Commands"
                directive = "Secondary survey required. Re-evaluate vitals every 15 minutes. Prepare for scheduled transport."
            }
        }

        return Casualty(
            id = UUID.randomUUID().toString(),
            tagNumber = tagNumber,
            approximateAge = age,
            gender = gender,
            locationSector = "Sector 04-B",
            category = category,
            chiefComplaint = dictation.trim().ifEmpty { "Field rapid assessment recorded" },
            respiratoryRate = rr,
            pulsePresent = pulse,
            mentalStatus = mentalStatus,
            ambulatory = isAmbulatory,
            nanoDirective = directive,
            timestamp = timeStr,
            actionsApplied = listOf("Initial Rapid Triage"),
            syncState = SyncState.QUEUED_FOR_SYNC
        )
    }
}
