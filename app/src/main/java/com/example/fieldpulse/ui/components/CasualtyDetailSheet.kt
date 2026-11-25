package com.example.fieldpulse.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.CloudGeminiManager
import com.example.fieldpulse.data.SyncState
import com.example.fieldpulse.ui.theme.*
import kotlinx.coroutines.launch

@Composable
fun CasualtyDetailSheet(
    casualty: Casualty,
    onDismiss: () -> Unit,
    onUpdateActions: (List<String>) -> Unit,
    onUpdateCloudSynthesis: (String) -> Unit = {}
) {
    var actions by remember { mutableStateOf(casualty.actionsApplied.toMutableList()) }
    var currentCloudSynthesis by remember { mutableStateOf(casualty.cloudSynthesis) }
    var isGeneratingCloud by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val quickInterventions = listOf(
        "CAT Tourniquet Applied",
        "Large-Bore IV Started",
        "Rigid Splint Applied",
        "Pressure Bandage Applied",
        "Needle Decompression",
        "High-Flow O2 Administered",
        "Analgesia Administered",
        "C-Spine Collar Placed"
    )

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.85f),
            shape = RoundedCornerShape(20.dp),
            color = Color.White
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp)
            ) {
                // Top Header (Fixed above scroll)
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(12.dp))
                                .background(casualty.category.bgTint)
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text(
                                text = casualty.category.badgeLabel,
                                color = casualty.category.color,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black
                            )
                        }
                        Text(
                            text = casualty.tagNumber,
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalNavy
                        )
                    }

                    Text(
                        text = "✕",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = MedicalTextSecondary,
                        modifier = Modifier
                            .clickable { onDismiss() }
                            .padding(4.dp)
                    )
                }

                Spacer(modifier = Modifier.height(8.dp))

                // Location & Demographics (Anchored header so responder always has patient context)
                Text(
                    text = "${casualty.approximateAge} • ${casualty.gender} • ${casualty.locationSector}",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = MedicalPrimaryDark,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                )
                val filedNameDisplay = if (casualty.filedByName.isNotBlank()) casualty.filedByName else "Guest Responder"
                val filedPhoneDisplay = if (!casualty.filedByPhone.isNullOrBlank()) " (${casualty.filedByPhone})" else ""
                val filedIdDisplay = if (casualty.filedByUid.isNotBlank()) " • ID: ${casualty.filedByUid.take(8)}" else ""
                Text(
                    text = "Filed by: $filedNameDisplay$filedPhoneDisplay$filedIdDisplay",
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    color = MedicalTextSecondary,
                    maxLines = 1,
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis
                )

                Spacer(modifier = Modifier.height(10.dp))

                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                ) {
                    // Clinical Findings Card
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFF8FAFC))
                            .border(1.dp, MedicalBorder, RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) {
                        Column {
                            Text(
                                text = "CHIEF COMPLAINT & SYMPTOMS",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalTextSecondary
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = casualty.chiefComplaint,
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = MedicalTextPrimary
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Vitals Row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        VitalPill(
                            modifier = Modifier.weight(1f),
                            label = "Resp. Rate",
                            value = "${casualty.respiratoryRate}/min",
                            isWarning = casualty.respiratoryRate > 30 || casualty.respiratoryRate < 10
                        )
                        VitalPill(
                            modifier = Modifier.weight(1f),
                            label = "Radial Pulse",
                            value = if (casualty.pulsePresent) "Present" else "ABSENT",
                            isWarning = !casualty.pulsePresent
                        )
                        val isNormalMental = casualty.mentalStatus.contains("Alert", ignoreCase = true) ||
                                             casualty.mentalStatus.contains("Normal", ignoreCase = true)
                        VitalPill(
                            modifier = Modifier.weight(1f),
                            label = "Mental Status",
                            value = casualty.mentalStatus,
                            isWarning = !isNormalMental
                        )
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // AI Clinical Protocol (On-Device)
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFF0F9FF))
                            .border(1.dp, Color(0xFFBAE6FD), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) {
                        Column {
                            Text(
                                text = "ON-DEVICE GEMINI NANO DIRECTIVE",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                color = MedicalPrimaryDark
                            )
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = casualty.nanoDirective,
                                fontSize = 13.sp,
                                color = Color(0xFF0C4A6E),
                                lineHeight = 18.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }
                    }

                    // Cloud Gemini 2.5 Flash Synthesis Section
                    Spacer(modifier = Modifier.height(14.dp))
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(Color(0xFFFAF5FF))
                            .border(1.dp, Color(0xFFE9D5FF), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) {
                        Column {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "CLOUD GEMINI 2.5 FLASH",
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Black,
                                    color = Color(0xFF7E22CE),
                                    letterSpacing = 0.5.sp,
                                    maxLines = 1,
                                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f, fill = false)
                                )
                                Spacer(modifier = Modifier.width(6.dp))
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(4.dp))
                                        .background(Color(0xFFF3E8FF))
                                        .padding(horizontal = 6.dp, vertical = 2.dp)
                                ) {
                                    Text(
                                        text = "VERTEX AI CLOUD",
                                        fontSize = 9.sp,
                                        fontWeight = FontWeight.Black,
                                        color = Color(0xFF6B21A8),
                                        maxLines = 1,
                                        softWrap = false
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(6.dp))

                            if (currentCloudSynthesis != null) {
                                Text(
                                    text = ClinicalTextFormatter.formatMarkdown(currentCloudSynthesis!!, primaryColor = Color(0xFF3B0764)),
                                    fontSize = 12.sp,
                                    color = Color(0xFF3B0764),
                                    lineHeight = 17.sp,
                                    fontWeight = FontWeight.Medium
                                )
                                if (currentCloudSynthesis!!.contains("[OFFLINE CACHE")) {
                                    Spacer(modifier = Modifier.height(10.dp))
                                    Button(
                                        onClick = {
                                            isGeneratingCloud = true
                                            scope.launch {
                                                val synthesis = CloudGeminiManager.generateDeepClinicalSynthesis(casualty)
                                                currentCloudSynthesis = synthesis
                                                onUpdateCloudSynthesis(synthesis)
                                                isGeneratingCloud = false
                                            }
                                        },
                                        enabled = !isGeneratingCloud,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(38.dp),
                                        shape = RoundedCornerShape(8.dp),
                                        colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7E22CE))
                                    ) {
                                        if (isGeneratingCloud) {
                                            CircularProgressIndicator(
                                                modifier = Modifier.size(16.dp),
                                                color = Color.White,
                                                strokeWidth = 2.dp
                                            )
                                            Spacer(modifier = Modifier.width(8.dp))
                                            Text(
                                                text = "Fetching Live Vertex AI...",
                                                fontSize = 11.sp,
                                                color = Color.White
                                            )
                                        } else {
                                            Text(
                                                text = "✨ Retry Live Cloud Synthesis",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color.White
                                            )
                                        }
                                    }
                                }
                            } else {
                                Text(
                                    text = "Escalate this casualty to Cloud Gemini for deep surgical trauma protocol, fluid resuscitation (TXA), and trauma level dispatch coordination.",
                                    fontSize = 11.sp,
                                    color = Color(0xFF6B21A8),
                                    lineHeight = 15.sp
                                )
                                Spacer(modifier = Modifier.height(10.dp))

                                Button(
                                    onClick = {
                                        isGeneratingCloud = true
                                        scope.launch {
                                            val synthesis = CloudGeminiManager.generateDeepClinicalSynthesis(casualty)
                                            currentCloudSynthesis = synthesis
                                            onUpdateCloudSynthesis(synthesis)
                                            isGeneratingCloud = false
                                        }
                                    },
                                    enabled = !isGeneratingCloud,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(44.dp),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7E22CE))
                                ) {
                                    if (isGeneratingCloud) {
                                        CircularProgressIndicator(
                                            modifier = Modifier.size(18.dp),
                                            color = Color.White,
                                            strokeWidth = 2.dp
                                        )
                                        Spacer(modifier = Modifier.width(8.dp))
                                        Text("Consulting Gemini 2.5 Flash...", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    } else {
                                        Text("✨ Generate Cloud Gemini Synthesis", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(14.dp))

                    // Field Interventions Checklist
                    Text(
                        text = "Field Interventions Applied:",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold,
                        color = MedicalTextPrimary
                    )
                    Spacer(modifier = Modifier.height(6.dp))

                    quickInterventions.forEach { action ->
                        val isApplied = actions.contains(action)
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (isApplied) Color(0xFFDCFCE7) else Color(0xFFF8FAFC))
                                .border(1.dp, if (isApplied) Color(0xFF86EFAC) else MedicalBorder, RoundedCornerShape(8.dp))
                                .clickable {
                                    val updated = actions.toMutableList()
                                    if (isApplied) updated.remove(action) else updated.add(action)
                                    actions = updated
                                    onUpdateActions(updated)
                                }
                                .padding(horizontal = 10.dp, vertical = 8.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = action,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium,
                                color = if (isApplied) Color(0xFF14532D) else MedicalTextPrimary
                            )
                            Text(
                                text = if (isApplied) "✓ Done" else "+ Add",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isApplied) Color(0xFF15803D) else MedicalPrimary
                            )
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                Button(
                    onClick = { onDismiss() },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(containerColor = MedicalNavy)
                ) {
                    Text("Close Casualty Record", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun VitalPill(
    modifier: Modifier = Modifier,
    label: String,
    value: String,
    isWarning: Boolean
) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .background(if (isWarning) Color(0xFFFEE2E2) else Color(0xFFF1F5F9))
            .padding(vertical = 8.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            text = label,
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold,
            color = if (isWarning) Color(0xFF991B1B) else MedicalTextSecondary
        )
        Text(
            text = value,
            fontSize = 11.sp,
            fontWeight = FontWeight.ExtraBold,
            color = if (isWarning) Color(0xFFDC2626) else MedicalTextPrimary,
            maxLines = 1
        )
    }
}
