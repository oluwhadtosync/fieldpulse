package com.example.fieldpulse.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.InferenceEngineType
import com.example.fieldpulse.data.SyncState
import com.example.fieldpulse.ui.theme.*

@Composable
fun CasualtyCard(
    casualty: Casualty,
    onClick: () -> Unit
) {
    val cardShape = RoundedCornerShape(14.dp)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(cardShape)
            .background(MedicalSurface)
            .border(1.dp, MedicalBorder, cardShape)
            .clickable { onClick() }
            .padding(14.dp)
    ) {
        // Top Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            // Urgency Pill (Grey PENDING CONFIRMATION badge until confirmed)
            val isPending = casualty.needsConfirmation
            val pillBg = if (isPending) Color(0xFFF1F5F9) else casualty.category.bgTint
            val pillBorder = if (isPending) Color(0xFFCBD5E1) else Color.Transparent
            val pillColor = if (isPending) Color(0xFF64748B) else casualty.category.color
            val pillText = if (isPending) "PENDING CONFIRMATION" else casualty.category.badgeLabel

            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(20.dp))
                    .background(pillBg)
                    .then(if (isPending) Modifier.border(1.dp, pillBorder, RoundedCornerShape(20.dp)) else Modifier)
                    .padding(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    text = pillText,
                    color = pillColor,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Black,
                    letterSpacing = 0.5.sp
                )
            }

            // Time & Sync State
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "${casualty.timestamp} • ${casualty.tagNumber}",
                    color = MedicalTextSecondary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
                when (casualty.syncState) {
                    SyncState.QUEUED_FOR_SYNC -> Text(text = "⚡", fontSize = 11.sp)
                    SyncState.SYNCED_TO_CLOUD -> Text(text = "☁️", fontSize = 11.sp)
                    SyncState.LOCAL_ONLY -> Text(text = "📱", fontSize = 11.sp)
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        // Age, Demographics & Location
        Text(
            text = "${casualty.approximateAge} • ${casualty.locationSector}",
            fontSize = 13.sp,
            fontWeight = FontWeight.Bold,
            color = MedicalPrimaryDark,
            lineHeight = 18.sp,
            maxLines = 3,
            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
        )

        Spacer(modifier = Modifier.height(2.dp))

        // Filed by Responder
        val filedName = if (casualty.filedByName.isNotBlank()) casualty.filedByName else "Guest Responder"
        Text(
            text = "Filed by: $filedName",
            fontSize = 10.5.sp,
            fontWeight = FontWeight.Medium,
            color = MedicalTextSecondary,
            maxLines = 1,
            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
        )

        Spacer(modifier = Modifier.height(4.dp))

        // Intake Engine & PII Badges
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val (engineBg, engineBorder, engineColor) = when (casualty.intakeEngine) {
                InferenceEngineType.ON_DEVICE_NANO -> Triple(Color(0xFFE0F2FE), Color(0xFF7DD3FC), Color(0xFF0369A1))
                InferenceEngineType.CLOUD_GEMINI -> Triple(Color(0xFFF3E8FF), Color(0xFFD8B4FE), Color(0xFF6B21A8))
                InferenceEngineType.RULE_FALLBACK -> Triple(Color(0xFFF1F5F9), Color(0xFFCBD5E1), Color(0xFF475569))
                InferenceEngineType.UNKNOWN -> Triple(Color(0xFFFEF2F2), Color(0xFFFECACA), Color(0xFF991B1B))
            }
            Box(
                modifier = Modifier
                    .clip(RoundedCornerShape(6.dp))
                    .background(engineBg)
                    .border(1.dp, engineBorder, RoundedCornerShape(6.dp))
                    .padding(horizontal = 6.dp, vertical = 2.dp)
            ) {
                Text(
                    text = "${casualty.intakeEngine.badgeText}${if (casualty.intakeLatencyMs > 0) " • ${casualty.intakeLatencyMs}ms" else ""}",
                    fontSize = 9.5.sp,
                    fontWeight = FontWeight.Bold,
                    color = engineColor
                )
            }

            if (casualty.needsConfirmation) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFFFEF3C7))
                        .border(1.dp, Color(0xFFFCD34D), RoundedCornerShape(6.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = "⚠️ NEEDS CONFIRMATION",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF92400E)
                    )
                }
            }

            if (casualty.piiRedacted) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(Color(0xFFECFDF5))
                        .border(1.dp, Color(0xFFA7F3D0), RoundedCornerShape(6.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = "🛡️ PII REDACTED",
                        fontSize = 9.5.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF065F46)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        // Clinical Complaint
        Text(
            text = casualty.chiefComplaint,
            fontSize = 14.sp,
            fontWeight = FontWeight.SemiBold,
            color = MedicalTextPrimary,
            lineHeight = 18.sp
        )

        Spacer(modifier = Modifier.height(10.dp))

        // Clinical Protocol Directive
        val directiveTitle = when (casualty.intakeEngine) {
            InferenceEngineType.ON_DEVICE_NANO -> "NANO PROTOCOL DIRECTIVE"
            InferenceEngineType.RULE_FALLBACK -> "RULE-BASED PROTOCOL"
            InferenceEngineType.CLOUD_GEMINI -> "AI PROTOCOL DIRECTIVE"
            InferenceEngineType.UNKNOWN -> "UNKNOWN ENGINE DIRECTIVE"
        }
        val directiveLatency = if (casualty.intakeLatencyMs > 0) "${casualty.intakeLatencyMs}ms" else ""

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(8.dp))
                .background(Color(0xFFF0F9FF))
                .border(1.dp, Color(0xFFBAE6FD), RoundedCornerShape(8.dp))
                .padding(10.dp)
        ) {
            Column {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(
                        text = directiveTitle,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Black,
                        color = MedicalPrimaryDark,
                        letterSpacing = 0.5.sp
                    )
                    if (directiveLatency.isNotBlank()) {
                        Text(
                            text = directiveLatency,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF0369A1)
                        )
                    }
                }
                Spacer(modifier = Modifier.height(3.dp))
                Text(
                    text = casualty.nanoDirective,
                    fontSize = 12.sp,
                    color = Color(0xFF0C4A6E),
                    lineHeight = 16.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        if (casualty.cloudSynthesis != null) {
            Spacer(modifier = Modifier.height(8.dp))
            val synthEngineText = casualty.synthesisEngine?.badgeText ?: "CLOUD GEMINI"
            val synthLatencyText = if (casualty.synthesisLatencyMs != null && casualty.synthesisLatencyMs > 0) " • ${casualty.synthesisLatencyMs}ms" else ""

            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(8.dp))
                    .background(Color(0xFFFAF5FF))
                    .border(1.dp, Color(0xFFE9D5FF), RoundedCornerShape(8.dp))
                    .padding(10.dp)
            ) {
                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "✨ $synthEngineText$synthLatencyText",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Black,
                            color = Color(0xFF7E22CE),
                            letterSpacing = 0.5.sp,
                            maxLines = 1,
                            overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                        Text(
                            text = "TRAUMA DIRECTIVE",
                            fontSize = 9.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF9333EA),
                            maxLines = 1,
                            softWrap = false
                        )
                    }
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = ClinicalTextFormatter.formatMarkdown(casualty.cloudSynthesis!!, primaryColor = Color(0xFF3B0764)),
                        fontSize = 12.sp,
                        color = Color(0xFF3B0764),
                        lineHeight = 16.sp,
                        fontWeight = FontWeight.Medium,
                        maxLines = 3,
                        overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}
