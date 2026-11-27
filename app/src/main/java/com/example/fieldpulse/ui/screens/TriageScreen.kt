package com.example.fieldpulse.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.platform.LocalContext
import com.example.fieldpulse.NanoStatus
import com.example.fieldpulse.OnDeviceStatusTracker
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.HybridTriageAI
import com.example.fieldpulse.data.SampleData
import com.example.fieldpulse.data.TriageCategory
import com.example.fieldpulse.ui.components.*
import com.example.fieldpulse.ui.theme.*

@Composable
fun TriageScreen(
    casualties: List<Casualty>,
    onAddCasualty: (Casualty) -> Unit,
    onUpdateActions: (String, List<String>) -> Unit,
    onNavigateToEngineConfig: () -> Unit,
    onSelectCasualty: (Casualty) -> Unit = {},
    userEmail: String? = null,
    displayName: String? = null,
    isAnonymous: Boolean = true,
    preferOnDevice: Boolean = true,
    airplaneModeSimulated: Boolean = false,
    isDeviceOnline: Boolean = true,
    hybridTriageAI: HybridTriageAI = HybridTriageAI.shared,
    onAuthClick: () -> Unit = {}
) {
    var selectedCategoryFilter by remember { mutableStateOf<TriageCategory?>(null) }
    var showIntakeDialog by remember { mutableStateOf(false) }
    var intakeInitialTab by remember { mutableIntStateOf(0) }

    val nanoStatus = OnDeviceStatusTracker.status
    val isNanoAvailable = nanoStatus == NanoStatus.AVAILABLE
    val isCloudOnline = isDeviceOnline && !airplaneModeSimulated

    val engineChipText = when {
        isNanoAvailable -> "NANO AVAILABLE"
        nanoStatus == NanoStatus.DOWNLOADING -> "DOWNLOADING NANO"
        isCloudOnline -> "CLOUD HYBRID"
        else -> "RULE FALLBACK"
    }
    val engineChipBg = when {
        isNanoAvailable -> Color(0xFFE8F5E9)
        nanoStatus == NanoStatus.DOWNLOADING -> Color(0xFFFEF3C7)
        isCloudOnline -> Color(0xFFE0F2FE)
        else -> Color(0xFFFEF3C7)
    }
    val engineChipColor = when {
        isNanoAvailable -> Color(0xFF2E7D32)
        nanoStatus == NanoStatus.DOWNLOADING -> Color(0xFFB45309)
        isCloudOnline -> Color(0xFF0284C7)
        else -> Color(0xFFB45309)
    }
    val engineSubtitle = when {
        isNanoAvailable -> "Speech & wound assessment processed on-device via Gemini Nano"
        nanoStatus == NanoStatus.DOWNLOADING -> "On-device model weights are downloading in background"
        nanoStatus == NanoStatus.DOWNLOADABLE -> "On-device model downloadable in AI Engine settings"
        isCloudOnline -> "Speech & wound assessment processed via Firebase AI Logic (${com.example.fieldpulse.RemoteConfigManager.cloudModelIntake})"
        else -> "Speech & wound assessment processed via deterministic START protocol fallback"
    }

    val immediateCount = casualties.count { !it.needsConfirmation && it.category == TriageCategory.IMMEDIATE }
    val delayedCount = casualties.count { !it.needsConfirmation && it.category == TriageCategory.DELAYED }
    val minimalCount = casualties.count { !it.needsConfirmation && it.category == TriageCategory.MINIMAL }
    val expectantCount = casualties.count { !it.needsConfirmation && it.category == TriageCategory.EXPECTANT }
    val pendingCount = casualties.count { it.needsConfirmation }
    val queuedSyncCount = casualties.count { it.syncState == com.example.fieldpulse.data.SyncState.QUEUED_FOR_SYNC }

    val filteredList = if (selectedCategoryFilter == null) {
        casualties.sortedWith(
            compareBy<Casualty> { if (it.needsConfirmation) 0 else 1 }
                .thenBy { it.category.priorityCode }
        )
    } else {
        casualties.filter { !it.needsConfirmation && it.category == selectedCategoryFilter }
    }

    Scaffold(
        contentWindowInsets = WindowInsets(0.dp, 0.dp, 0.dp, 0.dp),
        topBar = {
            StatusHeader(
                meshPeersCount = 4,
                queuedSyncCount = queuedSyncCount,
                isCloudMode = !airplaneModeSimulated && isDeviceOnline,
                userEmail = userEmail,
                displayName = displayName,
                isAnonymous = isAnonymous,
                onHeaderClick = onNavigateToEngineConfig,
                onAuthClick = onAuthClick
            )
        },
        containerColor = MedicalBackground
    ) { paddingValues ->
        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues),
            contentPadding = PaddingValues(bottom = 24.dp)
        ) {
            // Triage Category Stats
            item {
                TriageStatsRow(
                    immediateCount = immediateCount,
                    delayedCount = delayedCount,
                    minimalCount = minimalCount,
                    expectantCount = expectantCount,
                    pendingCount = pendingCount,
                    selectedCategory = selectedCategoryFilter,
                    onSelectCategory = { selectedCategoryFilter = it }
                )
            }

            // Rapid AI Intake Action Card
            item {
                Card(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 6.dp),
                    shape = RoundedCornerShape(16.dp),
                    colors = CardDefaults.cardColors(containerColor = Color.White),
                    elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(14.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Instant Casualty Intake",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalNavy
                            )
                            Box(
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .background(engineChipBg)
                                    .padding(horizontal = 6.dp, vertical = 2.dp)
                            ) {
                                Text(
                                    text = engineChipText,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = engineChipColor
                                )
                            }
                        }
                        Text(
                            text = engineSubtitle,
                            fontSize = 11.sp,
                            color = MedicalTextSecondary,
                            modifier = Modifier.padding(top = 2.dp, bottom = 12.dp)
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Button(
                                onClick = {
                                    intakeInitialTab = 0
                                    showIntakeDialog = true
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = TriageRed)
                            ) {
                                Text(
                                    text = "🎙️ Voice Triage",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            }

                            Button(
                                onClick = {
                                    intakeInitialTab = 1
                                    showIntakeDialog = true
                                },
                                modifier = Modifier
                                    .weight(1f)
                                    .height(48.dp),
                                shape = RoundedCornerShape(12.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimary)
                            ) {
                                Text(
                                    text = "📋 START Form",
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            }
                        }
                    }
                }
            }

            // Feed Section Title
            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = if (selectedCategoryFilter != null) {
                            "Filtered: ${selectedCategoryFilter!!.title} (${filteredList.size})"
                        } else {
                            "Field Triage Roster (${filteredList.size})"
                        },
                        fontSize = 13.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MedicalTextSecondary,
                        letterSpacing = 0.5.sp
                    )

                    Text(
                        text = "Sort: Urgency",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = MedicalPrimary
                    )
                }
            }

            // Casualty Cards
            items(filteredList, key = { it.id }) { casualty ->
                Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 5.dp)) {
                    CasualtyCard(
                        casualty = casualty,
                        onClick = { onSelectCasualty(casualty) }
                    )
                }
            }
        }
    }

    // Modals
    if (showIntakeDialog) {
        IntakeDialog(
            initialTab = intakeInitialTab,
            preferOnDevice = preferOnDevice,
            airplaneModeSimulated = airplaneModeSimulated,
            isDeviceOnline = isDeviceOnline,
            hybridTriageAI = hybridTriageAI,
            onDismiss = { showIntakeDialog = false },
            onSaveCasualty = { newCas ->
                onAddCasualty(newCas)
            }
        )
    }
}

@Preview(showBackground = true)
@Composable
fun TriageScreenPreview() {
    FieldPulseTheme {
        TriageScreen(
            casualties = SampleData.initialCasualties,
            onAddCasualty = {},
            onUpdateActions = { _, _ -> },
            onNavigateToEngineConfig = {}
        )
    }
}
