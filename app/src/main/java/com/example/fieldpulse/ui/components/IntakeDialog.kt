package com.example.fieldpulse.ui.components

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.HybridTriageAI
import com.example.fieldpulse.data.InferenceEngineType
import com.example.fieldpulse.data.SyncState
import com.example.fieldpulse.data.TriageEngine
import com.example.fieldpulse.ui.theme.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

@Composable
fun IntakeDialog(
    initialTab: Int = 0,
    preferOnDevice: Boolean = true,
    airplaneModeSimulated: Boolean = false,
    isDeviceOnline: Boolean = true,
    hybridTriageAI: HybridTriageAI = HybridTriageAI.shared,
    onDismiss: () -> Unit,
    onSaveCasualty: (Casualty) -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val isOffline = airplaneModeSimulated || !isDeviceOnline
    val isCloudMode = !isOffline

    var selectedTab by remember { mutableIntStateOf(initialTab) } // 0: Voice/Dictation, 1: START Checklist
    var textInput by remember { mutableStateOf("") }
    var isListening by remember { mutableStateOf(false) }
    var isCloudProcessing by remember { mutableStateOf(false) }

    // Checklist State
    var isAmbulatory by remember { mutableStateOf(false) }
    var isBreathing by remember { mutableStateOf(true) }
    var rrHigh by remember { mutableStateOf(false) } // > 30 bpm
    var hasPulse by remember { mutableStateOf(true) }
    var followsCommands by remember { mutableStateOf(true) }
    var complaintNotes by remember { mutableStateOf("") }
    var sectorInput by remember { mutableStateOf("") }

    // Incident Location & Zone state (Location is compulsory, Zone is optional)
    var locationInput by remember { mutableStateOf("") }
    var locationError by remember { mutableStateOf(false) }
    var selectedZone by remember { mutableStateOf<String?>("Zone A") }
    var customZoneInput by remember { mutableStateOf("") }

    // Under-triage safety & confirmation states
    var missingVitalsDetected by remember { mutableStateOf<List<String>>(emptyList()) }
    var missingBreathing by remember { mutableStateOf(false) }
    var missingAirway by remember { mutableStateOf(false) }
    var missingRr by remember { mutableStateOf(false) }
    var missingPulse by remember { mutableStateOf(false) }
    var missingCommands by remember { mutableStateOf(false) }
    var vitalsConfirmedByUser by remember { mutableStateOf(false) }
    var pendingCasualtyFromAI by remember { mutableStateOf<Casualty?>(null) }

    // Speech Recognition Launcher
    val speechLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        isListening = false
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                textInput = if (textInput.isBlank()) spoken else "$textInput. $spoken"
            }
        }
    }

    fun startVoiceDictation() {
        try {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
                putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak casualty symptoms, breathing, or wounds...")
            }
            isListening = true
            speechLauncher.launch(intent)
        } catch (e: Exception) {
            isListening = false
            Toast.makeText(context, "Voice input not supported or speech service unavailable", Toast.LENGTH_SHORT).show()
        }
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f),
            shape = RoundedCornerShape(20.dp),
            color = Color.White
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp)
            ) {
                // Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "New Casualty Intake",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MedicalNavy
                        )
                        Text(
                            text = "Voice Dictation & Hybrid AI Analysis",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Medium,
                            color = MedicalPrimary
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

                Spacer(modifier = Modifier.height(14.dp))

                // Mode Selector Tabs
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(Color(0xFFF1F5F9))
                        .padding(4.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (selectedTab == 0) Color.White else Color.Transparent)
                            .clickable { selectedTab = 0 }
                            .padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "🎙️ Voice Dictation",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selectedTab == 0) MedicalPrimaryDark else MedicalTextSecondary
                        )
                    }
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (selectedTab == 1) Color.White else Color.Transparent)
                            .clickable { selectedTab = 1 }
                            .padding(vertical = 8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = "📋 START Protocol",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = if (selectedTab == 1) MedicalPrimaryDark else MedicalTextSecondary
                        )
                    }
                }

                Spacer(modifier = Modifier.height(14.dp))

                // Scrollable Content
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .verticalScroll(rememberScrollState())
                ) {
                    if (selectedTab == 0) {
                        // Big Voice Dictation Button
                        Card(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { startVoiceDictation() },
                            colors = CardDefaults.cardColors(
                                containerColor = if (isListening) Color(0xFFFEE2E2) else Color(0xFFF0F9FF)
                            ),
                            shape = RoundedCornerShape(14.dp),
                            border = CardDefaults.outlinedCardBorder()
                        ) {
                            Row(
                                modifier = Modifier.padding(14.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Box(
                                    modifier = Modifier
                                        .size(46.dp)
                                        .clip(CircleShape)
                                        .background(if (isListening) TriageRed else MedicalPrimary),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Text(
                                        text = if (isListening) "⏹️" else "🎙️",
                                        fontSize = 22.sp
                                    )
                                }
                                Spacer(modifier = Modifier.width(12.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = if (isListening) "Listening... Speak into microphone" else "TAP TO DICTATE BY VOICE",
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = if (isListening) TriageRed else MedicalNavy
                                    )
                                    Text(
                                        text = "Tap to speak symptoms, breathing, radial pulse or wounds",
                                        fontSize = 11.sp,
                                        color = MedicalTextSecondary
                                    )
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        // Text Field for Speech Output or Manual Typing
                        Text(
                            text = "Casualty Findings (Spoken or Typed):",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalTextPrimary
                        )
                        Spacer(modifier = Modifier.height(6.dp))

                        OutlinedTextField(
                            value = textInput,
                            onValueChange = { textInput = it },
                            placeholder = {
                                Text(
                                    text = "Spoken text appears here, or type: e.g. Male ~40, severe femoral laceration, heavy bleed, RR 34, disoriented",
                                    fontSize = 12.5.sp,
                                    lineHeight = 17.sp,
                                    color = MedicalTextSecondary
                                )
                            },
                            trailingIcon = {
                                IconButton(
                                    onClick = { startVoiceDictation() },
                                    modifier = Modifier.padding(end = 4.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(34.dp)
                                            .clip(CircleShape)
                                            .background(if (isListening) TriageRed.copy(alpha = 0.15f) else Color(0xFFF1F5F9)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text(if (isListening) "🛑" else "🎙️", fontSize = 16.sp)
                                    }
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .defaultMinSize(minHeight = 96.dp),
                            minLines = 3,
                            maxLines = 5,
                            textStyle = LocalTextStyle.current.copy(
                                fontSize = 13.5.sp,
                                lineHeight = 19.sp,
                                color = MedicalNavy
                            ),
                            shape = RoundedCornerShape(12.dp)
                        )

                        Spacer(modifier = Modifier.height(12.dp))

                        Text(
                            text = "Quick Field Scenarios (1-Tap Simulation):",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalTextSecondary
                        )
                        Spacer(modifier = Modifier.height(6.dp))

                        val presets = listOf(
                            "Male ~40, severe femoral laceration, arterial spurting, RR 34, confused",
                            "Female ~25, compound forearm fracture, radial pulse present, alert",
                            "Child ~9, superficial head cut, ambulatory and crying, breathing normal",
                            "Male ~60, blunt chest trauma, cyanotic, apnea after jaw-thrust"
                        )

                        presets.forEach { preset ->
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 3.dp)
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(Color(0xFFF8FAFC))
                                    .border(1.dp, MedicalBorder, RoundedCornerShape(8.dp))
                                    .clickable {
                                        textInput = preset
                                        if (locationInput.isBlank()) {
                                            when (preset) {
                                                presets[0] -> { locationInput = "Pier 4 Lower Deck"; selectedZone = "Zone B" }
                                                presets[1] -> { locationInput = "North Wall Rubble"; selectedZone = "Zone A" }
                                                presets[2] -> { locationInput = "Assembly Gate"; selectedZone = "Zone C" }
                                                presets[3] -> { locationInput = "East Highway Collision"; selectedZone = "Zone A" }
                                            }
                                            locationError = false
                                        }
                                    }
                                    .padding(horizontal = 10.dp, vertical = 7.dp)
                            ) {
                                Text(
                                    text = preset,
                                    fontSize = 11.sp,
                                    color = MedicalTextPrimary,
                                    fontWeight = FontWeight.Medium
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // Incident Location (Compulsory) and Zone (Optional) for Tab 0
                        IncidentLocationZoneSection(
                            locationInput = locationInput,
                            onLocationChange = {
                                locationInput = it
                                if (it.isNotBlank()) locationError = false
                            },
                            locationError = locationError,
                            selectedZone = selectedZone,
                            onZoneChange = { selectedZone = it },
                            customZoneInput = customZoneInput,
                            onCustomZoneChange = { customZoneInput = it }
                        )
                    } else {
                        // START Protocol Checklist Tab
                        if (missingVitalsDetected.isNotEmpty() && !vitalsConfirmedByUser) {
                            Card(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(bottom = 12.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF3C7)),
                                border = CardDefaults.outlinedCardBorder(),
                                shape = RoundedCornerShape(10.dp)
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text("⚠️", fontSize = 14.sp)
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Text(
                                                text = "NEEDS CONFIRMATION",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Black,
                                                color = Color(0xFF92400E)
                                            )
                                        }
                                        Box(
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(4.dp))
                                                .background(Color(0xFFFDE68A))
                                                .padding(horizontal = 6.dp, vertical = 2.dp)
                                        ) {
                                            Text(
                                                text = "UNDER-TRIAGE SAFETY",
                                                fontSize = 8.5.sp,
                                                fontWeight = FontWeight.Black,
                                                color = Color(0xFF78350F)
                                            )
                                        }
                                    }
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = "AI extracted partial triage note. Vital signs (${missingVitalsDetected.joinToString(", ")}) were unstated. Please confirm missing checks before saving to prevent under-triage.",
                                        fontSize = 11.sp,
                                        color = Color(0xFF78350F),
                                        lineHeight = 15.sp
                                    )
                                }
                            }
                        }

                        Text(
                            text = "Step 1: Mobility",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold,
                            color = MedicalPrimary
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Able to walk? (Ambulatory)", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                            Switch(checked = isAmbulatory, onCheckedChange = { isAmbulatory = it })
                        }

                        if (!isAmbulatory) {
                            Spacer(modifier = Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Step 2: Respiration",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MedicalPrimary
                                )
                                if (missingBreathing || missingRr) {
                                    NeedsConfirmationBadge()
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Breathing spontaneously?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(
                                    checked = isBreathing,
                                    onCheckedChange = {
                                        isBreathing = it
                                        missingBreathing = false
                                    }
                                )
                            }

                            if (isBreathing) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("Respiratory rate > 30 / min?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    Switch(
                                        checked = rrHigh,
                                        onCheckedChange = {
                                            rrHigh = it
                                            missingRr = false
                                        }
                                    )
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Step 3: Perfusion & Pulse",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MedicalPrimary
                                )
                                if (missingPulse) {
                                    NeedsConfirmationBadge()
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Radial pulse palpable?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(
                                    checked = hasPulse,
                                    onCheckedChange = {
                                        hasPulse = it
                                        missingPulse = false
                                    }
                                )
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Step 4: Mental Status",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MedicalPrimary
                                )
                                if (missingCommands) {
                                    NeedsConfirmationBadge()
                                }
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Follows simple commands?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(
                                    checked = followsCommands,
                                    onCheckedChange = {
                                        followsCommands = it
                                        missingCommands = false
                                    }
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))
                        OutlinedTextField(
                            value = complaintNotes,
                            onValueChange = { complaintNotes = it },
                            placeholder = {
                                Text(
                                    "Injury details / location notes (optional)",
                                    fontSize = 12.5.sp,
                                    color = MedicalTextSecondary
                                )
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .defaultMinSize(minHeight = 72.dp),
                            minLines = 2,
                            maxLines = 4,
                            textStyle = LocalTextStyle.current.copy(
                                fontSize = 13.sp,
                                lineHeight = 18.sp,
                                color = MedicalNavy
                            ),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        // Incident Location (Compulsory) and Zone (Optional) for Tab 1
                        IncidentLocationZoneSection(
                            locationInput = locationInput,
                            onLocationChange = {
                                locationInput = it
                                if (it.isNotBlank()) locationError = false
                            },
                            locationError = locationError,
                            selectedZone = selectedZone,
                            onZoneChange = { selectedZone = it },
                            customZoneInput = customZoneInput,
                            onCustomZoneChange = { customZoneInput = it }
                        )
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Auto-Detected Network + Severed Grid Routing Status Banner
                val bannerText = when {
                    airplaneModeSimulated -> "✈️ Severed Grid Simulated (Cloud Blocked • On-Device Only)"
                    !isDeviceOnline -> "✈️ Device Offline (Cloud Blocked • On-Device Only)"
                    else -> "🌐 Firebase AI Hybrid (On-Device First + Cloud Flash)"
                }
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(bottom = 8.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isCloudMode) Color(0xFFF0FDF4) else Color(0xFFFEF2F2))
                        .border(
                            1.dp,
                            if (isCloudMode) Color(0xFF86EFAC) else Color(0xFFFECACA),
                            RoundedCornerShape(8.dp)
                        )
                        .padding(horizontal = 12.dp, vertical = 7.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(if (isCloudMode) TriageGreen else TriageRed)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = bannerText,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isCloudMode) Color(0xFF15803D) else Color(0xFFB91C1C)
                    )
                }

                // Hybrid AI Action Box
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(Color.White)
                        .border(
                            1.5.dp,
                            if (isCloudMode) Color(0xFF7E22CE) else MedicalPrimary,
                            RoundedCornerShape(14.dp)
                        )
                        .padding(4.dp)
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        val actionButtonLabel = when {
                            isCloudProcessing && isCloudMode -> "Running Hybrid AI Pipeline..."
                            isCloudProcessing -> "Running On-Device Analysis..."
                            selectedTab == 1 && missingVitalsDetected.isNotEmpty() -> "✓ Confirm Vitals & Save Casualty"
                            selectedTab == 1 -> "Save START Assessment"
                            isCloudMode -> "✨ Process Hybrid Triage AI"
                            else -> "⚡ Process On-Device Intake"
                        }

                        Button(
                            onClick = {
                                if (locationInput.trim().isBlank()) {
                                    locationError = true
                                    Toast.makeText(context, "Incident location is compulsory", Toast.LENGTH_SHORT).show()
                                    return@Button
                                }
                                isCloudProcessing = true
                                coroutineScope.launch {
                                    try {
                                        val loc = locationInput.trim()
                                        val zone = if (selectedZone == "Other" || (selectedZone != null && selectedZone !in listOf("Zone A", "Zone B", "Zone C"))) {
                                            customZoneInput.trim().ifBlank { selectedZone }
                                        } else {
                                            selectedZone?.trim()
                                        }
                                        val fullLocationSector = if (!zone.isNullOrBlank()) {
                                            "$zone - $loc"
                                        } else {
                                            loc
                                        }

                                        val user = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser
                                        val filedUid = user?.uid ?: "guest_field_unit"
                                        val filedName = if (!user?.displayName.isNullOrBlank()) {
                                            user!!.displayName!!
                                        } else if (user?.isAnonymous == false) {
                                            user.email?.substringBefore("@") ?: "Verified Responder"
                                        } else {
                                            "Guest Responder"
                                        }

                                        if (selectedTab == 0) {
                                            val prompt = textInput.ifEmpty { "Adult patient, rapid intake recorded" }
                                            val intakeResult = hybridTriageAI.processVoiceIntake(
                                                dictation = prompt,
                                                preferOnDevice = preferOnDevice,
                                                isOffline = isOffline,
                                                filedByUid = filedUid,
                                                filedByName = filedName,
                                                sectorOverride = fullLocationSector
                                            )

                                            if (intakeResult.hasMissingVitals && intakeResult.extractedFields != null) {
                                                // Missing vitals detected: under-triage safety triggered!
                                                // Do NOT silently assume normal or save. Open START checklist prefilled.
                                                val fields = intakeResult.extractedFields
                                                isAmbulatory = fields.ambulatory
                                                isBreathing = fields.breathing ?: true
                                                rrHigh = (fields.respiratoryRate ?: 18) > 30
                                                hasPulse = fields.radialPulse ?: true
                                                followsCommands = fields.followsCommands ?: true
                                                if (fields.chiefComplaint.isNotBlank()) {
                                                    complaintNotes = fields.chiefComplaint
                                                }
                                                if (fields.locationSector.isNotBlank() && locationInput.isBlank()) {
                                                    locationInput = fields.locationSector
                                                }
                                                if (fields.locationSector.contains("Zone A")) selectedZone = "Zone A"
                                                else if (fields.locationSector.contains("Zone B")) selectedZone = "Zone B"
                                                else if (fields.locationSector.contains("Zone C")) selectedZone = "Zone C"

                                                missingBreathing = fields.breathing == null
                                                missingAirway = fields.breathing == false && fields.airwayOpenedBreathing == null
                                                missingRr = fields.breathing == true && fields.respiratoryRate == null
                                                missingPulse = fields.radialPulse == null
                                                missingCommands = fields.followsCommands == null
                                                missingVitalsDetected = intakeResult.missingVitals
                                                vitalsConfirmedByUser = false
                                                pendingCasualtyFromAI = intakeResult.casualty

                                                selectedTab = 1
                                                isCloudProcessing = false
                                                return@launch
                                            } else {
                                                var finalCas = intakeResult.casualty
                                                if (!isOffline) {
                                                    val synth = hybridTriageAI.generateDeepClinicalSynthesis(finalCas, isOffline = false)
                                                    finalCas = finalCas.copy(
                                                        chiefComplaint = synth.sanitizedComplaint,
                                                        cloudSynthesis = synth.text,
                                                        synthesisEngine = synth.engine,
                                                        synthesisLatencyMs = synth.latencyMs,
                                                        piiRedactionEngine = synth.piiRedactionEngine
                                                    )
                                                }
                                                onSaveCasualty(finalCas)
                                                isCloudProcessing = false
                                                onDismiss()
                                            }
                                        } else {
                                            // START Checklist tab:
                                             val startNs = System.nanoTime()
                                            val rr = if (rrHigh) 34 else 18
                                            val (cat, directive) = TriageEngine.evaluateStartProtocol(
                                                ambulatory = isAmbulatory,
                                                spontaneousBreathing = isBreathing,
                                                airwayOpenedBreathing = true,
                                                respiratoryRate = rr,
                                                radialPulsePresent = hasPulse,
                                                followsCommands = followsCommands,
                                                chiefComplaint = complaintNotes
                                            )
                                            val extractedAge = if (complaintNotes.isNotBlank()) TriageEngine.extractAge(complaintNotes) else "Adult"
                                            val extractedGender = if (complaintNotes.isNotBlank()) TriageEngine.extractGender(complaintNotes) else "Unknown"
                                            val sector = fullLocationSector
                                            val rawComplaint = complaintNotes.ifEmpty { "START protocol assessment recorded" }
                                            val piiResult = hybridTriageAI.redactPiiOnDevice(rawComplaint)
                                            val latencyMs = ((System.nanoTime() - startNs) / 1_000_000L).coerceAtLeast(1L)

                                            val baseCas = Casualty(
                                                id = pendingCasualtyFromAI?.id ?: UUID.randomUUID().toString(),
                                                tagNumber = pendingCasualtyFromAI?.tagNumber ?: TriageEngine.generateTagNumber(),
                                                approximateAge = pendingCasualtyFromAI?.approximateAge ?: extractedAge,
                                                gender = pendingCasualtyFromAI?.gender ?: extractedGender,
                                                locationSector = sector,
                                                category = cat,
                                                chiefComplaint = piiResult.sanitizedText,
                                                respiratoryRate = rr,
                                                pulsePresent = hasPulse,
                                                mentalStatus = if (followsCommands) "Follows Commands" else "Altered",
                                                ambulatory = isAmbulatory,
                                                nanoDirective = directive,
                                                filedByUid = filedUid,
                                                filedByName = filedName,
                                                timestamp = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date()),
                                                actionsApplied = listOf("START Triage Confirmed"),
                                                syncState = SyncState.QUEUED_FOR_SYNC,
                                                intakeEngine = pendingCasualtyFromAI?.intakeEngine ?: InferenceEngineType.RULE_FALLBACK,
                                                intakeLatencyMs = pendingCasualtyFromAI?.intakeLatencyMs ?: latencyMs,
                                                piiRedacted = piiResult.wasModified,
                                                piiRedactionEngine = piiResult.engineLabel,
                                                needsConfirmation = false // Confirmed by responder
                                            )

                                            var finalCas = baseCas
                                            if (!isOffline) {
                                                val synth = hybridTriageAI.generateDeepClinicalSynthesis(baseCas, isOffline = false)
                                                finalCas = baseCas.copy(
                                                    chiefComplaint = synth.sanitizedComplaint,
                                                    cloudSynthesis = synth.text,
                                                    synthesisEngine = synth.engine,
                                                    synthesisLatencyMs = synth.latencyMs,
                                                    piiRedactionEngine = synth.piiRedactionEngine
                                                )
                                            }
                                            onSaveCasualty(finalCas)
                                            isCloudProcessing = false
                                            onDismiss()
                                        }
                                    } catch (e: Exception) {
                                        isCloudProcessing = false
                                    }
                                }
                            },
                            enabled = !isCloudProcessing,
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(min = 44.dp),
                            shape = RoundedCornerShape(10.dp),
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                            colors = ButtonDefaults.buttonColors(
                                containerColor = if (isCloudMode) Color(0xFF7E22CE) else MedicalPrimary
                            )
                        ) {
                            if (isCloudProcessing) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(16.dp),
                                    color = Color.White,
                                    strokeWidth = 2.dp
                                )
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = actionButtonLabel,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            } else {
                                Text(
                                    text = actionButtonLabel,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = Color.White,
                                    maxLines = 1
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(4.dp))

                        // Compact single-line Route Trail with arrows
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 2.dp, vertical = 3.dp),
                            horizontalArrangement = Arrangement.Center,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RoutePill("Input", isCloudMode)
                            RouteTrailArrow(isCloudMode)
                            RoutePill("On-Device + PII", isCloudMode)
                            RouteTrailArrow(isCloudMode)
                            RoutePill("START Rules", isCloudMode)
                            RouteTrailArrow(isCloudMode)
                            RoutePill(if (isCloudMode) "Cloud Flash" else "Local Queue", isCloudMode)
                        }
                    }
                }

                Spacer(modifier = Modifier.height(4.dp))
            }
        }
    }
}

@Composable
private fun RoutePill(text: String, isCloud: Boolean) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(4.dp))
            .background(if (isCloud) Color(0xFFF3E8FF) else Color(0xFFE0F2FE))
            .padding(horizontal = 4.dp, vertical = 2.dp)
    ) {
        Text(
            text = text,
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            color = if (isCloud) Color(0xFF6B21A8) else Color(0xFF0369A1)
        )
    }
}

@Composable
private fun RouteTrailArrow(isCloud: Boolean) {
    Text(
        text = "➔",
        fontSize = 9.sp,
        fontWeight = FontWeight.Black,
        color = if (isCloud) Color(0xFF7E22CE) else MedicalPrimary,
        modifier = Modifier.padding(horizontal = 2.dp)
    )
}

@Composable
private fun NeedsConfirmationBadge() {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(4.dp))
            .background(Color(0xFFFEF3C7))
            .border(1.dp, Color(0xFFFCD34D), RoundedCornerShape(4.dp))
            .padding(horizontal = 6.dp, vertical = 2.dp)
    ) {
        Text(
            text = "Needs confirmation",
            fontSize = 9.sp,
            fontWeight = FontWeight.Bold,
            color = Color(0xFF92400E)
        )
    }
}

@Composable
private fun IncidentLocationZoneSection(
    locationInput: String,
    onLocationChange: (String) -> Unit,
    locationError: Boolean,
    selectedZone: String?,
    onZoneChange: (String?) -> Unit,
    customZoneInput: String,
    onCustomZoneChange: (String) -> Unit
) {
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 6.dp),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = Color(0xFFF8FAFC)),
        border = CardDefaults.outlinedCardBorder()
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            // Header Row
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("📍", fontSize = 13.sp)
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "INCIDENT SITE & SECTOR",
                        fontSize = 11.5.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = MedicalNavy
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(4.dp))
                        .background(if (locationError) Color(0xFFFEE2E2) else Color(0xFFE0F2FE))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = if (locationError) "LOCATION REQUIRED" else "LOCATION * • ZONE OPTIONAL",
                        fontSize = 8.5.sp,
                        fontWeight = FontWeight.Black,
                        color = if (locationError) TriageRed else MedicalPrimaryDark
                    )
                }
            }

            Spacer(modifier = Modifier.height(8.dp))

            // Compulsory Location Field
            Text(
                text = "Incident Location (Compulsory) *",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                color = if (locationError) TriageRed else MedicalTextPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))

            OutlinedTextField(
                value = locationInput,
                onValueChange = { onLocationChange(it) },
                placeholder = {
                    Text(
                        text = "e.g. North Bridge Lower Deck, 3rd Floor East",
                        fontSize = 12.sp,
                        color = MedicalTextSecondary
                    )
                },
                isError = locationError,
                supportingText = if (locationError) {
                    {
                        Text(
                            text = "⚠️ Incident location is compulsory to submit triage",
                            fontSize = 10.5.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = TriageRed
                        )
                    }
                } else null,
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                textStyle = LocalTextStyle.current.copy(
                    fontSize = 13.sp,
                    color = MedicalNavy
                ),
                shape = RoundedCornerShape(10.dp)
            )

            Spacer(modifier = Modifier.height(10.dp))

            // Optional Zone Selector
            Text(
                text = "Incident Zone (Optional):",
                fontSize = 11.5.sp,
                fontWeight = FontWeight.Bold,
                color = MedicalTextPrimary
            )
            Spacer(modifier = Modifier.height(6.dp))

            val standardZones = listOf("Zone A", "Zone B", "Zone C")
            val isOther = selectedZone != null && selectedZone !in standardZones

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                // "None" option
                val isNoneSelected = selectedZone == null
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isNoneSelected) MedicalNavy else Color.White)
                        .border(
                            1.dp,
                            if (isNoneSelected) MedicalNavy else MedicalBorder,
                            RoundedCornerShape(8.dp)
                        )
                        .clickable { onZoneChange(null) }
                        .padding(vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "None",
                        fontSize = 11.sp,
                        fontWeight = if (isNoneSelected) FontWeight.Bold else FontWeight.Medium,
                        color = if (isNoneSelected) Color.White else MedicalTextPrimary
                    )
                }

                // Standard Zones
                standardZones.forEach { z ->
                    val isSelected = selectedZone == z
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (isSelected) MedicalPrimary else Color.White)
                            .border(
                                1.dp,
                                if (isSelected) MedicalPrimary else MedicalBorder,
                                RoundedCornerShape(8.dp)
                            )
                            .clickable { onZoneChange(if (isSelected) null else z) }
                            .padding(vertical = 6.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = z,
                            fontSize = 11.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            color = if (isSelected) Color.White else MedicalTextPrimary
                        )
                    }
                }

                // "Other" option
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(8.dp))
                        .background(if (isOther) MedicalPrimaryDark else Color.White)
                        .border(
                            1.dp,
                            if (isOther) MedicalPrimaryDark else MedicalBorder,
                            RoundedCornerShape(8.dp)
                        )
                        .clickable {
                            if (isOther) {
                                onZoneChange(null)
                            } else {
                                onZoneChange(customZoneInput.ifBlank { "Custom" })
                            }
                        }
                        .padding(vertical = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "Other",
                        fontSize = 11.sp,
                        fontWeight = if (isOther) FontWeight.Bold else FontWeight.Medium,
                        color = if (isOther) Color.White else MedicalTextPrimary
                    )
                }
            }

            if (isOther) {
                Spacer(modifier = Modifier.height(6.dp))
                OutlinedTextField(
                    value = customZoneInput,
                    onValueChange = {
                        onCustomZoneChange(it)
                        onZoneChange(it.trim().ifBlank { "Custom" })
                    },
                    placeholder = {
                        Text(
                            text = "Specify zone/sector name, e.g. Sector 4",
                            fontSize = 12.sp,
                            color = MedicalTextSecondary
                        )
                    },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                    textStyle = LocalTextStyle.current.copy(
                        fontSize = 12.5.sp,
                        color = MedicalNavy
                    ),
                    shape = RoundedCornerShape(8.dp)
                )
            }
        }
    }
}
