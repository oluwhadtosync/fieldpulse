package com.example.fieldpulse

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.ConnectivityMonitor
import com.example.fieldpulse.data.FirebaseSyncManager
import com.example.fieldpulse.data.SampleData
import com.example.fieldpulse.data.SyncState
import com.example.fieldpulse.ui.components.AuthDialog
import com.example.fieldpulse.ui.components.CasualtyDetailSheet
import com.example.fieldpulse.ui.screens.EngineConfigScreen
import com.example.fieldpulse.ui.screens.MeshMapScreen
import com.example.fieldpulse.ui.screens.TriageScreen
import com.example.fieldpulse.ui.theme.*
import com.google.firebase.auth.FirebaseAuth

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        if (BuildConfig.DEBUG && intent?.getStringExtra("apptest") == "1") {
            try {
                intent.getStringExtra("apptest_auth")?.split(":")?.let { parts ->
                    if (parts.size == 2) {
                        com.google.firebase.auth.FirebaseAuth.getInstance().useEmulator(parts[0], parts[1].toInt())
                    }
                }
                intent.getStringExtra("apptest_firestore")?.split(":")?.let { parts ->
                    if (parts.size == 2) {
                        com.google.firebase.firestore.FirebaseFirestore.getInstance().useEmulator(parts[0], parts[1].toInt())
                    }
                }
            } catch (e: Exception) {
                android.util.Log.e("FieldPulse", "Emulator setup error", e)
            }
        }
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.light(
                android.graphics.Color.TRANSPARENT,
                android.graphics.Color.TRANSPARENT
            )
        )
        super.onCreate(savedInstanceState)
        setContent {
            FieldPulseTheme {
                App()
            }
        }
    }
}

@Composable
fun App() {
    val context = androidx.compose.ui.platform.LocalContext.current
    val sharedPrefs = remember {
        context.getSharedPreferences("fieldpulse_prefs", android.content.Context.MODE_PRIVATE)
    }
    var showDisclaimerDialog by remember {
        mutableStateOf(!sharedPrefs.getBoolean("has_seen_medical_disclaimer", false))
    }

    val isOnline by ConnectivityMonitor.rememberIsOnline()

    var selectedTab by remember { mutableIntStateOf(0) } // 0: Triage, 1: Mesh Map, 2: AI Engine
    var casualties by remember { mutableStateOf(SampleData.initialCasualties) }
    var preferOnDevice by remember { mutableStateOf(true) }
    var airplaneModeSimulated by remember { mutableStateOf(false) }
    var selectedCasualtyForDetail by remember { mutableStateOf<Casualty?>(null) }
    var showAuthDialog by remember { mutableStateOf(false) }
    var currentUser by remember { mutableStateOf(FirebaseAuth.getInstance().currentUser) }
    val snackbarHostState = remember { SnackbarHostState() }
    var firestoreErrorMessage by remember { mutableStateOf<String?>(null) }

    val isOffline = airplaneModeSimulated || !isOnline

    DisposableEffect(Unit) {
        val listener = FirebaseAuth.AuthStateListener { auth ->
            currentUser = auth.currentUser
        }
        FirebaseAuth.getInstance().addAuthStateListener(listener)
        onDispose {
            FirebaseAuth.getInstance().removeAuthStateListener(listener)
        }
    }

    LaunchedEffect(firestoreErrorMessage) {
        firestoreErrorMessage?.let { msg ->
            snackbarHostState.showSnackbar(msg)
            firestoreErrorMessage = null
        }
    }

    LaunchedEffect(currentUser?.uid, currentUser?.isAnonymous) {
        FirebaseSyncManager.ensureAuth { success ->
            if (success) {
                FirebaseSyncManager.loadAllCasualtiesFromCloud(
                    onError = { err ->
                        android.util.Log.e("FieldPulse", "Firestore load error: $err")
                        firestoreErrorMessage = err
                    }
                ) { cloudList ->
                    if (cloudList.isNotEmpty()) {
                        val currentList = casualties
                        val localIds = currentList.map { it.id }.toSet()
                        val newFromCloud = cloudList.filter { it.id !in localIds }
                        val merged = currentList.map { local ->
                            cloudList.find { it.id == local.id } ?: local
                        } + newFromCloud
                        casualties = merged
                    }
                }
                FirebaseSyncManager.startRealtimeListener(
                    onError = { err ->
                        android.util.Log.e("FieldPulse", "Firestore realtime error: $err")
                        firestoreErrorMessage = err
                    }
                ) { cloudList ->
                    if (cloudList.isNotEmpty()) {
                        val currentList = casualties
                        val localIds = currentList.map { it.id }.toSet()
                        val newFromCloud = cloudList.filter { it.id !in localIds }
                        val merged = currentList.map { local ->
                            cloudList.find { it.id == local.id } ?: local
                        } + newFromCloud
                        casualties = merged
                    }
                }
            }
        }
    }

    val queuedCount = casualties.count { it.syncState == SyncState.QUEUED_FOR_SYNC }

    Scaffold(
        contentWindowInsets = WindowInsets(0.dp, 0.dp, 0.dp, 0.dp),
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        bottomBar = {
            BottomNavigationBar(
                selectedTab = selectedTab,
                onSelectTab = { selectedTab = it },
                queuedCount = queuedCount
            )
        },
        containerColor = MedicalPrimary
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(bottom = innerPadding.calculateBottomPadding())
        ) {
            when (selectedTab) {
                0 -> TriageScreen(
                    casualties = casualties,
                    onAddCasualty = { newCas ->
                        casualties = listOf(newCas) + casualties
                        if (!isOffline) {
                            FirebaseSyncManager.uploadCasualty(newCas) { success ->
                                if (success) {
                                    casualties = casualties.map {
                                        if (it.id == newCas.id) it.copy(syncState = SyncState.SYNCED_TO_CLOUD) else it
                                    }
                                }
                            }
                        }
                    },
                    onUpdateActions = { id, actions ->
                        casualties = casualties.map {
                            if (it.id == id) {
                                val updated = it.copy(actionsApplied = actions)
                                if (!isOffline) {
                                    FirebaseSyncManager.uploadCasualty(updated) { success ->
                                        if (success) {
                                            casualties = casualties.map { c ->
                                                if (c.id == updated.id) c.copy(syncState = SyncState.SYNCED_TO_CLOUD) else c
                                            }
                                        }
                                    }
                                }
                                updated
                            } else it
                        }
                    },
                    onNavigateToEngineConfig = { selectedTab = 2 },
                    onSelectCasualty = { selectedCasualtyForDetail = it },
                    userEmail = currentUser?.email,
                    displayName = currentUser?.displayName,
                    isAnonymous = currentUser?.isAnonymous != false,
                    preferOnDevice = preferOnDevice,
                    airplaneModeSimulated = airplaneModeSimulated,
                    isDeviceOnline = isOnline,
                    onAuthClick = { showAuthDialog = true }
                )
                1 -> MeshMapScreen(
                    casualties = casualties,
                    onSelectCasualty = { selectedCasualtyForDetail = it }
                )
                2 -> EngineConfigScreen(
                    preferOnDevice = preferOnDevice,
                    onTogglePreferOnDevice = { preferOnDevice = it },
                    airplaneModeSimulated = airplaneModeSimulated,
                    onToggleAirplaneMode = { airplaneModeSimulated = it },
                    queuedSyncCount = queuedCount,
                    isDeviceOnline = isOnline,
                    onTriggerSatelliteSync = {
                        FirebaseSyncManager.burstSync(casualties) { syncedCount ->
                            if (syncedCount > 0) {
                                casualties = casualties.map {
                                    if (it.syncState == SyncState.QUEUED_FOR_SYNC) {
                                        it.copy(syncState = SyncState.SYNCED_TO_CLOUD)
                                    } else it
                                }
                            }
                        }
                    },
                    userEmail = currentUser?.email,
                    displayName = currentUser?.displayName,
                    isAnonymous = currentUser?.isAnonymous != false,
                    onAuthClick = { showAuthDialog = true }
                )
            }
        }
    }

    if (showDisclaimerDialog) {
        AlertDialog(
            onDismissRequest = {
                showDisclaimerDialog = false
                sharedPrefs.edit().putBoolean("has_seen_medical_disclaimer", true).apply()
            },
            title = {
                Text(
                    text = "Clinical Disclaimer",
                    fontWeight = FontWeight.Bold,
                    color = MedicalNavy
                )
            },
            text = {
                Text(
                    text = "Decision-support demo, not a medical device.\n\nFieldPulse is an experimental mass-casualty triage tool developed for the #BuildHybridAI challenge. All triage decisions must be confirmed by qualified medical personnel.",
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    color = MedicalTextPrimary
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showDisclaimerDialog = false
                        sharedPrefs.edit().putBoolean("has_seen_medical_disclaimer", true).apply()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimary)
                ) {
                    Text("I Understand", fontWeight = FontWeight.Bold)
                }
            },
            shape = RoundedCornerShape(16.dp),
            containerColor = Color.White
        )
    }

    if (showAuthDialog) {
        AuthDialog(
            currentUser = currentUser,
            allCasualties = casualties,
            onDismiss = { showAuthDialog = false },
            onAuthSuccess = {
                val newUser = FirebaseAuth.getInstance().currentUser
                currentUser = newUser
                FirebaseSyncManager.loadAllCasualtiesFromCloud { cloudList ->
                    if (cloudList.isNotEmpty()) {
                        val currentList = casualties
                        val localIds = currentList.map { it.id }.toSet()
                        val newFromCloud = cloudList.filter { it.id !in localIds }
                        val merged = currentList.map { local ->
                            cloudList.find { it.id == local.id } ?: local
                        } + newFromCloud
                        casualties = merged
                    }
                }
            },
            onCasualtiesTransferred = { oldUid, newUid, newName ->
                casualties = casualties.map {
                    if (it.filedByUid == oldUid || it.filedByUid == "guest_field_unit") {
                        it.copy(filedByUid = newUid, filedByName = newName)
                    } else it
                }
            },
            onSelectCasualty = { cas ->
                selectedCasualtyForDetail = cas
            },
            onRefreshCloudCasualties = {
                FirebaseSyncManager.loadAllCasualtiesFromCloud { cloudList ->
                    if (cloudList.isNotEmpty()) {
                        val currentList = casualties
                        val localIds = currentList.map { it.id }.toSet()
                        val newFromCloud = cloudList.filter { it.id !in localIds }
                        val merged = currentList.map { local ->
                            cloudList.find { it.id == local.id } ?: local
                        } + newFromCloud
                        casualties = merged
                    }
                }
            }
        )
    }

    selectedCasualtyForDetail?.let { cas ->
        CasualtyDetailSheet(
            casualty = cas,
            isOffline = isOffline,
            onDismiss = { selectedCasualtyForDetail = null },
            onUpdateActions = { updatedActions ->
                val updatedCas = cas.copy(actionsApplied = updatedActions)
                casualties = casualties.map {
                    if (it.id == cas.id) updatedCas else it
                }
                selectedCasualtyForDetail = updatedCas
                if (!isOffline) {
                    FirebaseSyncManager.uploadCasualty(updatedCas) { success ->
                        if (success) {
                            val syncedCas = updatedCas.copy(syncState = SyncState.SYNCED_TO_CLOUD)
                            casualties = casualties.map { if (it.id == updatedCas.id) syncedCas else it }
                            selectedCasualtyForDetail = syncedCas
                        }
                    }
                }
            },
            onUpdateCloudSynthesis = { synthesis, engine, latency ->
                val updatedCas = cas.copy(
                    cloudSynthesis = synthesis,
                    synthesisEngine = engine,
                    synthesisLatencyMs = latency
                )
                casualties = casualties.map {
                    if (it.id == cas.id) updatedCas else it
                }
                selectedCasualtyForDetail = updatedCas
                if (!isOffline) {
                    FirebaseSyncManager.uploadCasualty(updatedCas) { success ->
                        if (success) {
                            val syncedCas = updatedCas.copy(syncState = SyncState.SYNCED_TO_CLOUD)
                            casualties = casualties.map { if (it.id == updatedCas.id) syncedCas else it }
                            selectedCasualtyForDetail = syncedCas
                        }
                    }
                }
            }
        )
    }
}

@Composable
private fun BottomNavigationBar(
    selectedTab: Int,
    onSelectTab: (Int) -> Unit,
    queuedCount: Int
) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = Color.White,
        shadowElevation = 8.dp,
        tonalElevation = 2.dp
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceAround,
            verticalAlignment = Alignment.CenterVertically
        ) {
            NavItem(
                icon = "🏥",
                label = "Triage",
                isSelected = selectedTab == 0,
                badge = null,
                onClick = { onSelectTab(0) }
            )
            NavItem(
                icon = "🗺️",
                label = "Field Map",
                isSelected = selectedTab == 1,
                badge = null,
                onClick = { onSelectTab(1) }
            )
            NavItem(
                icon = "⚙️",
                label = "AI Engine",
                isSelected = selectedTab == 2,
                badge = if (queuedCount > 0) "$queuedCount" else null,
                onClick = { onSelectTab(2) }
            )
        }
    }
}

@Composable
private fun NavItem(
    icon: String,
    label: String,
    isSelected: Boolean,
    badge: String?,
    onClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .clickable { onClick() }
            .padding(horizontal = 16.dp, vertical = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(contentAlignment = Alignment.TopEnd) {
            Text(
                text = icon,
                fontSize = 20.sp,
                modifier = Modifier.padding(2.dp)
            )
            if (badge != null) {
                Box(
                    modifier = Modifier
                        .offset(x = 8.dp, y = (-2).dp)
                        .background(TriageYellow, shape = MaterialTheme.shapes.extraSmall)
                        .padding(horizontal = 4.dp, vertical = 1.dp)
                ) {
                    Text(
                        text = badge,
                        color = Color.Black,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Black
                    )
                }
            }
        }
        Spacer(modifier = Modifier.height(2.dp))
        Text(
            text = label,
            fontSize = 11.sp,
            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
            color = if (isSelected) MedicalPrimary else MedicalTextSecondary
        )
    }
}

@Preview(showBackground = true)
@Composable
fun AppPreview() {
    FieldPulseTheme {
        App()
    }
}
