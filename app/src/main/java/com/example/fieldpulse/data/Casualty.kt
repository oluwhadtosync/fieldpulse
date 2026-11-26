package com.example.fieldpulse.data

import androidx.compose.ui.graphics.Color

enum class TriageCategory(
    val title: String,
    val badgeLabel: String,
    val color: Color,
    val bgTint: Color,
    val priorityCode: Int
) {
    IMMEDIATE(
        title = "Immediate",
        badgeLabel = "🔴 IMMEDIATE",
        color = Color(0xFFDC2626),
        bgTint = Color(0xFFFEE2E2),
        priorityCode = 1
    ),
    DELAYED(
        title = "Delayed",
        badgeLabel = "🟡 DELAYED",
        color = Color(0xFFD97706),
        bgTint = Color(0xFFFEF3C7),
        priorityCode = 2
    ),
    MINIMAL(
        title = "Minimal",
        badgeLabel = "🟢 MINIMAL",
        color = Color(0xFF16A34A),
        bgTint = Color(0xFFDCFCE7),
        priorityCode = 3
    ),
    EXPECTANT(
        title = "Expectant",
        badgeLabel = "⚫ EXPECTANT",
        color = Color(0xFF475569),
        bgTint = Color(0xFFF1F5F9),
        priorityCode = 4
    )
}

enum class SyncState {
    LOCAL_ONLY,
    QUEUED_FOR_SYNC,
    SYNCED_TO_CLOUD
}

enum class InferenceEngineType(val label: String, val badgeText: String) {
    ON_DEVICE_NANO("Gemini Nano (On-Device)", "ON-DEVICE NANO"),
    CLOUD_GEMINI("Gemini Flash (Cloud)", "CLOUD GEMINI"),
    RULE_FALLBACK("Rule-based fallback (no AI)", "RULE FALLBACK (NO AI)"),
    UNKNOWN("Unknown Engine", "UNKNOWN")
}

data class Casualty(
    val id: String,
    val tagNumber: String,
    val approximateAge: String,
    val gender: String,
    val locationSector: String,
    val category: TriageCategory,
    val chiefComplaint: String,
    val respiratoryRate: Int,
    val pulsePresent: Boolean,
    val mentalStatus: String, // e.g. "Alert", "Follows Commands", "Confused", "Unresponsive"
    val ambulatory: Boolean,
    val nanoDirective: String,
    val cloudSynthesis: String? = null,
    val filedByUid: String = "guest_field_unit",
    val filedByName: String = "Guest Responder",
    val filedByPhone: String? = null,
    val timestamp: String,
    val actionsApplied: List<String> = emptyList(),
    val syncState: SyncState = SyncState.QUEUED_FOR_SYNC,
    val intakeEngine: InferenceEngineType = InferenceEngineType.RULE_FALLBACK,
    val intakeLatencyMs: Long = 0L,
    val synthesisEngine: InferenceEngineType? = null,
    val synthesisLatencyMs: Long? = null,
    val piiRedacted: Boolean = false,
    val piiRedactionEngine: String? = null,
    val needsConfirmation: Boolean = false
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "id" to id,
        "tagNumber" to tagNumber,
        "approximateAge" to approximateAge,
        "gender" to gender,
        "locationSector" to locationSector,
        "category" to category.name,
        "chiefComplaint" to chiefComplaint,
        "respiratoryRate" to respiratoryRate,
        "pulsePresent" to pulsePresent,
        "mentalStatus" to mentalStatus,
        "ambulatory" to ambulatory,
        "nanoDirective" to nanoDirective,
        "cloudSynthesis" to cloudSynthesis,
        "filedByUid" to filedByUid,
        "filedByName" to filedByName,
        "filedByPhone" to filedByPhone,
        "timestamp" to timestamp,
        "actionsApplied" to actionsApplied,
        "intakeEngine" to intakeEngine.name,
        "intakeLatencyMs" to intakeLatencyMs,
        "synthesisEngine" to synthesisEngine?.name,
        "synthesisLatencyMs" to synthesisLatencyMs,
        "piiRedacted" to piiRedacted,
        "piiRedactionEngine" to piiRedactionEngine,
        "needsConfirmation" to needsConfirmation,
        "updatedAt" to System.currentTimeMillis()
    )

    companion object {
        fun fromMap(
            id: String,
            map: Map<String, Any?>,
            hasPendingWrites: Boolean = false
        ): Casualty {
            val catName = map["category"] as? String ?: "DELAYED"
            val category = try {
                TriageCategory.valueOf(catName)
            } catch (_: Exception) {
                TriageCategory.DELAYED
            }
            val intakeEngine = (map["intakeEngine"] as? String)?.let {
                runCatching { InferenceEngineType.valueOf(it) }.getOrNull()
            } ?: InferenceEngineType.RULE_FALLBACK
            val synthesisEngine = (map["synthesisEngine"] as? String)?.let {
                runCatching { InferenceEngineType.valueOf(it) }.getOrNull()
            }
            return Casualty(
                id = id,
                tagNumber = map["tagNumber"] as? String ?: "FP-000000",
                approximateAge = map["approximateAge"] as? String ?: "Adult",
                gender = map["gender"] as? String ?: "Unknown",
                locationSector = map["locationSector"] as? String ?: "Unspecified Sector",
                category = category,
                chiefComplaint = map["chiefComplaint"] as? String ?: "",
                respiratoryRate = (map["respiratoryRate"] as? Number)?.toInt() ?: 18,
                pulsePresent = map["pulsePresent"] as? Boolean ?: true,
                mentalStatus = map["mentalStatus"] as? String ?: "Alert",
                ambulatory = map["ambulatory"] as? Boolean ?: false,
                nanoDirective = map["nanoDirective"] as? String ?: "",
                cloudSynthesis = map["cloudSynthesis"] as? String,
                filedByUid = map["filedByUid"] as? String ?: "guest_field_unit",
                filedByName = map["filedByName"] as? String ?: "Guest Responder",
                filedByPhone = map["filedByPhone"] as? String,
                timestamp = map["timestamp"] as? String ?: "",
                actionsApplied = (map["actionsApplied"] as? List<*>)?.mapNotNull { it as? String } ?: emptyList(),
                syncState = if (hasPendingWrites) SyncState.QUEUED_FOR_SYNC else SyncState.SYNCED_TO_CLOUD,
                intakeEngine = intakeEngine,
                intakeLatencyMs = (map["intakeLatencyMs"] as? Number)?.toLong() ?: 0L,
                synthesisEngine = synthesisEngine,
                synthesisLatencyMs = (map["synthesisLatencyMs"] as? Number)?.toLong(),
                piiRedacted = map["piiRedacted"] as? Boolean ?: false,
                piiRedactionEngine = map["piiRedactionEngine"] as? String,
                needsConfirmation = map["needsConfirmation"] as? Boolean ?: false
            )
        }
    }
}
