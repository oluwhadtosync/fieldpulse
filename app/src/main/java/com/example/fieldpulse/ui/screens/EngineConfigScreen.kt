package com.example.fieldpulse.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fieldpulse.AppCheckInitializer
import com.example.fieldpulse.AppCheckState
import com.example.fieldpulse.AppCheckStatusTracker
import com.example.fieldpulse.data.AICoreDetector
import com.example.fieldpulse.data.AICoreStatus
import com.example.fieldpulse.data.HybridTriageAI
import com.example.fieldpulse.ui.theme.*

@Composable
fun EngineConfigScreen(
    preferOnDevice: Boolean,
    onTogglePreferOnDevice: (Boolean) -> Unit,
    airplaneModeSimulated: Boolean,
    onToggleAirplaneMode: (Boolean) -> Unit,
    queuedSyncCount: Int,
    onTriggerSatelliteSync: () -> Unit,
    userEmail: String? = null,
    displayName: String? = null,
    isAnonymous: Boolean = true,
    isDeviceOnline: Boolean = true,
    onAuthClick: () -> Unit = {}
) {
    var isSyncing by remember { mutableStateOf(false) }
    val context = LocalContext.current
    var aicoreStatus by remember { mutableStateOf(AICoreDetector.checkStatus(context)) }

    Scaffold(
        contentWindowInsets = WindowInsets(0.dp, 0.dp, 0.dp, 0.dp),
        topBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(MedicalPrimary)
                    .statusBarsPadding()
                    .padding(16.dp)
            ) {
                Text(
                    text = "Firebase AI Logic Engine",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = Color.White
                )
                Text(
                    text = "Hybrid On-Device & Cloud Model Orchestrator",
                    fontSize = 11.sp,
                    color = Color(0xFFE0F2FE),
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
        },
        containerColor = MedicalBackground
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .verticalScroll(rememberScrollState())
                .padding(16.dp)
        ) {
            // Responder Identity Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "FIREBASE RESPONDER IDENTITY",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Black,
                            color = MedicalPrimaryDark,
                            letterSpacing = 0.5.sp
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(4.dp))
                                .background(if (isAnonymous) Color(0xFFFEF3C7) else Color(0xFFDCFCE7))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = if (isAnonymous) "GUEST MODE" else "VERIFIED",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Black,
                                color = if (isAnonymous) Color(0xFFB45309) else Color(0xFF15803D)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = if (isAnonymous) "Emergency Guest Responder" else (displayName ?: userEmail ?: "Signed In Responder"),
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        color = MedicalNavy
                    )
                    if (!isAnonymous && !displayName.isNullOrBlank() && !userEmail.isNullOrBlank()) {
                        Text(
                            text = userEmail,
                            fontSize = 11.5.sp,
                            color = MedicalPrimaryDark,
                            fontWeight = FontWeight.Medium
                        )
                    }
                    Text(
                        text = "Authentication governs Cloud Firestore live sync permissions and dispatch authority.",
                        fontSize = 11.sp,
                        color = MedicalTextSecondary
                    )

                    Spacer(modifier = Modifier.height(10.dp))
                    Button(
                        onClick = onAuthClick,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimary)
                    ) {
                        Text(
                            text = if (isAnonymous) "🔑 Login & Sign In with Google / Email" else "👤 Manage Account / Sign Out",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Real-Time AICore Hardware Audit Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (aicoreStatus.isPackageInstalled) Color(0xFFF0FDF4) else Color.White
                ),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "ANDROID AICORE HARDWARE AUDIT",
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Black,
                            color = if (aicoreStatus.isPackageInstalled) Color(0xFF15803D) else MedicalPrimaryDark,
                            letterSpacing = 0.5.sp
                        )
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(4.dp))
                                .background(if (aicoreStatus.isPackageInstalled) Color(0xFFDCFCE7) else Color(0xFFFEE2E2))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = if (aicoreStatus.isPackageInstalled) "AICORE DETECTED" else "NO AICORE SERVICE",
                                fontSize = 9.sp,
                                fontWeight = FontWeight.Black,
                                color = if (aicoreStatus.isPackageInstalled) Color(0xFF15803D) else TriageRed
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    Text(
                        text = "Device: ${aicoreStatus.deviceModel} (Android SDK ${aicoreStatus.androidVersion})",
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = MedicalNavy
                    )

                    Spacer(modifier = Modifier.height(4.dp))
                    Text(
                        text = aicoreStatus.summary,
                        fontSize = 12.sp,
                        color = MedicalTextPrimary,
                        lineHeight = 16.sp
                    )

                    if (aicoreStatus.developerInstructions != null) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFFF8FAFC))
                                .border(1.dp, MedicalBorder, RoundedCornerShape(8.dp))
                                .padding(10.dp)
                        ) {
                            Text(
                                text = aicoreStatus.developerInstructions ?: "",
                                fontSize = 11.sp,
                                color = MedicalTextSecondary,
                                lineHeight = 15.sp
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                    OutlinedButton(
                        onClick = {
                            aicoreStatus = AICoreDetector.checkStatus(context)
                        },
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(42.dp),
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = "🔄 Re-Scan Device NPU & AICore Status",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalNavy
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Firebase App Check Configuration & Diagnostic Card
            val appCheckState = AppCheckStatusTracker.state
            val debugToken = AppCheckStatusTracker.debugSecretToken
            val clipboardManager = LocalClipboardManager.current
            var copiedNotification by remember { mutableStateOf(false) }

            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "FIREBASE APP CHECK ATTESTATION",
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                color = MedicalPrimaryDark,
                                letterSpacing = 0.5.sp
                            )
                            Text(
                                text = "Play Integrity & Debug Token Verification",
                                fontSize = 11.sp,
                                color = MedicalTextSecondary
                            )
                        }

                        val (statusText, statusBg, statusColor) = when (appCheckState) {
                            is AppCheckState.Verified -> Triple("VERIFIED", Color(0xFFDCFCE7), Color(0xFF15803D))
                            is AppCheckState.Failed -> Triple("FAILED", Color(0xFFFEE2E2), Color(0xFFB91C1C))
                            is AppCheckState.Checking -> Triple("CHECKING...", Color(0xFFF1F5F9), Color(0xFF475569))
                        }

                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .background(statusBg)
                                .padding(horizontal = 8.dp, vertical = 3.dp)
                        ) {
                            Text(
                                text = statusText,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Black,
                                color = statusColor
                            )
                        }
                    }

                    if (appCheckState is AppCheckState.Failed) {
                        Spacer(modifier = Modifier.height(6.dp))
                        Text(
                            text = "Failure Reason: ${appCheckState.reason}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = Color(0xFFB91C1C)
                        )
                    }

                    // Debug secret token display & copy button (debug builds only)
                    if (com.example.fieldpulse.BuildConfig.DEBUG && !debugToken.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(10.dp))
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFFF8FAFC))
                                .border(1.dp, Color(0xFFE2E8F0), RoundedCornerShape(8.dp))
                                .padding(10.dp)
                        ) {
                            Column {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Debug Secret Token",
                                        fontSize = 11.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = MedicalNavy
                                    )
                                    OutlinedButton(
                                        onClick = {
                                            clipboardManager.setText(AnnotatedString(debugToken))
                                            copiedNotification = true
                                        },
                                        contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                                        modifier = Modifier.height(28.dp)
                                    ) {
                                        Text(
                                            text = if (copiedNotification) "✓ Copied!" else "Copy Token",
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = debugToken,
                                    fontSize = 10.5.sp,
                                    fontWeight = FontWeight.Medium,
                                    fontFamily = FontFamily.Monospace,
                                    color = Color(0xFF334155)
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Register in Firebase Console › App Check › Apps › FieldPulse (preview) › Manage debug tokens.",
                                    fontSize = 10.sp,
                                    color = MedicalTextSecondary,
                                    lineHeight = 14.sp
                                )
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.End
                    ) {
                        TextButton(
                            onClick = {
                                AppCheckInitializer.checkToken(context)
                            },
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp),
                            modifier = Modifier.height(28.dp)
                        ) {
                            Text("🔄 Re-verify App Check", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Architecture Overview Card
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = "HYBRID INFERENCE MODE",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Black,
                        color = MedicalPrimaryDark,
                        letterSpacing = 0.5.sp
                    )
                    Spacer(modifier = Modifier.height(6.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (preferOnDevice) "PREFER_ON_DEVICE (Gemini Nano)" else "PREFER_IN_CLOUD (Gemini Flash)",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalNavy
                            )
                            Text(
                                text = if (preferOnDevice) {
                                    "Primary inference on local NPU via Android AICore. Graceful cloud fallback."
                                } else {
                                    "Primary inference in cloud via Firebase App Check. Local fallback when offline."
                                },
                                fontSize = 11.sp,
                                color = MedicalTextSecondary
                            )
                        }
                        Switch(
                            checked = preferOnDevice,
                            onCheckedChange = { onTogglePreferOnDevice(it) }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(12.dp))

            // Airplane Mode / Network Sever Simulation
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(
                    containerColor = if (airplaneModeSimulated) Color(0xFFFEF3C7) else Color.White
                ),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Simulate Severed Grid (Airplane Mode)",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (airplaneModeSimulated) Color(0xFF92400E) else MedicalNavy
                            )
                            Text(
                                text = "Forces 100% on-device execution. Tests offline resilience required for #BuildHybridAI.",
                                fontSize = 11.sp,
                                color = if (airplaneModeSimulated) Color(0xFFB45309) else MedicalTextSecondary
                            )
                        }
                        Switch(
                            checked = airplaneModeSimulated,
                            onCheckedChange = { onToggleAirplaneMode(it) }
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Performance Benchmark Comparison
            Text(
                text = "Live Telemetry Benchmarks",
                fontSize = 13.sp,
                fontWeight = FontWeight.Bold,
                color = MedicalNavy
            )
            Spacer(modifier = Modifier.height(8.dp))

            val onDeviceLatencyText = HybridTriageAI.shared.lastOnDeviceLatencyMs?.let { "${it} ms" } ?: "Not measured yet"
            val cloudLatencyText = HybridTriageAI.shared.lastCloudLatencyMs?.let { "${it} ms" } ?: "Not measured yet"
            val cloudAvailability = if (airplaneModeSimulated) {
                "GRID SEVERED"
            } else if (!isDeviceOnline) {
                "OFFLINE (NO CELL)"
            } else {
                "Available"
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                BenchmarkCard(
                    modifier = Modifier.weight(1f),
                    title = "Gemini Nano (Edge)",
                    latency = onDeviceLatencyText,
                    cost = "$0.00 / free",
                    availability = "100% Offline",
                    accent = MedicalPrimary
                )
                BenchmarkCard(
                    modifier = Modifier.weight(1f),
                    title = "Gemini Flash (Cloud)",
                    latency = cloudLatencyText,
                    cost = "App Check Secured",
                    availability = cloudAvailability,
                    accent = if (airplaneModeSimulated || !isDeviceOnline) TriageRed else TriageGreen
                )
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Non-Obvious Feature Card: Zero-Knowledge Privacy Redaction
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFFF0FDF4)),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(4.dp))
                                .background(TriageGreen)
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text("SHIELD ACTIVE", fontSize = 9.sp, fontWeight = FontWeight.Black, color = Color.White)
                        }
                        Text(
                            text = "Edge PII Firewall",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = Color(0xFF14532D)
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    Text(
                        text = "Gemini Nano runs on-device via Firebase AI Logic to strip sensitive identifiers (civilian names, phone numbers, IDs) before data syncs to Cloud Firestore or cloud models. If Nano is unavailable, an on-device regex redactor defense runs automatically. Zero unredacted PII leaves the phone.",
                        fontSize = 12.sp,
                        color = Color(0xFF166534),
                        lineHeight = 16.sp
                    )
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            // Satellite Burst Sync Action
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = Color.White),
                border = CardDefaults.outlinedCardBorder()
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = "SATELLITE BURST SYNCHRONIZATION",
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Black,
                        color = MedicalTextSecondary
                    )
                    Spacer(modifier = Modifier.height(6.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "$queuedSyncCount Records Pending Uplink",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalNavy
                        )
                        Text(
                            text = "Local Cache (Firestore)",
                            fontSize = 11.sp,
                            color = MedicalTextSecondary
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    Button(
                        onClick = {
                            isSyncing = true
                            onTriggerSatelliteSync()
                            isSyncing = false
                        },
                        enabled = queuedSyncCount > 0,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(48.dp),
                        shape = RoundedCornerShape(10.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = MedicalNavy)
                    ) {
                        Text(
                            text = if (queuedSyncCount > 0) "📡 Transmit Burst to Cloud Mesh" else "✓ All Records Synced to Cloud",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun BenchmarkCard(
    modifier: Modifier = Modifier,
    title: String,
    latency: String,
    cost: String,
    availability: String,
    accent: Color
) {
    Card(
        modifier = modifier,
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = CardDefaults.outlinedCardBorder()
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(title, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = accent)
            Spacer(modifier = Modifier.height(6.dp))
            Text("Latency: $latency", fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = MedicalTextPrimary)
            Text("Cost: $cost", fontSize = 11.sp, color = MedicalTextSecondary)
            Text("Network: $availability", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = accent)
        }
    }
}

@Preview(showBackground = true)
@Composable
fun EngineConfigScreenPreview() {
    FieldPulseTheme {
        EngineConfigScreen(
            preferOnDevice = true,
            onTogglePreferOnDevice = {},
            airplaneModeSimulated = false,
            onToggleAirplaneMode = {},
            queuedSyncCount = 3,
            onTriggerSatelliteSync = {}
        )
    }
}
