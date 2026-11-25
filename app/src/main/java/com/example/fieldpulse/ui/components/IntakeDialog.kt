package com.example.fieldpulse.ui.components

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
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
import com.example.fieldpulse.data.CloudGeminiManager
import com.example.fieldpulse.data.SyncState
import com.example.fieldpulse.data.TriageEngine
import com.example.fieldpulse.ui.theme.*
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

@Composable
fun IntakeDialog(
    initialTab: Int = 0,
    onDismiss: () -> Unit,
    onSaveCasualty: (Casualty) -> Unit
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    val connectivityManager = remember {
        context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    }

    fun isDeviceConnected(): Boolean {
        val cm = connectivityManager ?: return false
        val activeNet = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(activeNet) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    var isDeviceOnline by remember { mutableStateOf(isDeviceConnected()) }

    DisposableEffect(connectivityManager) {
        val cm = connectivityManager ?: return@DisposableEffect onDispose {}

        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                isDeviceOnline = isDeviceConnected()
            }

            override fun onLost(network: Network) {
                isDeviceOnline = isDeviceConnected()
            }

            override fun onCapabilitiesChanged(network: Network, caps: NetworkCapabilities) {
                isDeviceOnline = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            }
        }

        try {
            cm.registerDefaultNetworkCallback(callback)
        } catch (e: Exception) {
            try {
                val request = NetworkRequest.Builder()
                    .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                    .build()
                cm.registerNetworkCallback(request, callback)
            } catch (ignored: Exception) {}
        }

        onDispose {
            try {
                cm.unregisterNetworkCallback(callback)
            } catch (e: Exception) {}
        }
    }

    val isCloudMode = isDeviceOnline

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
    val ageGroup = "Adult ~35"
    val gender = "Male"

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
                                    .clickable { textInput = preset }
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
                    } else {
                        // START Protocol Checklist Tab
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
                            Text(
                                text = "Step 2: Respiration",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalPrimary
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Breathing spontaneously?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(checked = isBreathing, onCheckedChange = { isBreathing = it })
                            }

                            if (isBreathing) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text("Respiratory rate > 30 / min?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    Switch(checked = rrHigh, onCheckedChange = { rrHigh = it })
                                }
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = "Step 3: Perfusion & Pulse",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalPrimary
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Radial pulse palpable?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(checked = hasPulse, onCheckedChange = { hasPulse = it })
                            }

                            Spacer(modifier = Modifier.height(10.dp))
                            Text(
                                text = "Step 4: Mental Status",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalPrimary
                            )
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text("Follows simple commands?", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                Switch(checked = followsCommands, onCheckedChange = { followsCommands = it })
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
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))

                // Build Base Casualty Object
                fun buildBaseCasualty(): Casualty {
                    val user = com.google.firebase.auth.FirebaseAuth.getInstance().currentUser
                    val filedUid = user?.uid ?: "guest_field_unit"
                    val filedName = if (!user?.displayName.isNullOrBlank()) {
                        user!!.displayName!!
                    } else if (user?.isAnonymous == false) {
                        user.email?.substringBefore("@") ?: "Verified Responder"
                    } else {
                        "Guest Responder"
                    }

                    return if (selectedTab == 0) {
                        val prompt = textInput.ifEmpty { "Adult patient, rapid intake recorded" }
                        val parsed = TriageEngine.parseVoiceDictation(prompt)
                        parsed.copy(
                            filedByUid = filedUid,
                            filedByName = filedName
                        )
                    } else {
                        val (cat, directive) = TriageEngine.evaluateStartProtocol(
                            ambulatory = isAmbulatory,
                            spontaneousBreathing = isBreathing,
                            airwayOpenedBreathing = true,
                            respiratoryRate = if (rrHigh) 34 else 18,
                            radialPulsePresent = hasPulse,
                            followsCommands = followsCommands,
                            chiefComplaint = complaintNotes
                        )
                        val extractedAge = if (complaintNotes.isNotBlank()) {
                            val ageMatch = Regex("""(?:~|age\s*|aged\s*|\b)(\d{1,2})\s*(?:yo|y/o|yr|yrs|years?\s*old)?\b""", RegexOption.IGNORE_CASE).find(complaintNotes)
                            val num = ageMatch?.groupValues?.get(1)?.toIntOrNull()
                            if (num != null) {
                                when {
                                    num < 13 -> "Child ~$num"
                                    num < 20 -> "Teen ~$num"
                                    num >= 65 -> "Senior ~$num"
                                    else -> "Adult ~$num"
                                }
                            } else if (complaintNotes.contains("child", ignoreCase = true) || complaintNotes.contains("kid", ignoreCase = true)) "Child ~8"
                            else if (complaintNotes.contains("elderly", ignoreCase = true) || complaintNotes.contains("senior", ignoreCase = true)) "Elderly ~72"
                            else ageGroup
                        } else ageGroup

                        val extractedGender = if (complaintNotes.isNotBlank()) {
                            if (Regex("""\b(female|woman|girl|lady)\b""", RegexOption.IGNORE_CASE).containsMatchIn(complaintNotes)) "Female"
                            else gender
                        } else gender

                        Casualty(
                            id = UUID.randomUUID().toString(),
                            tagNumber = "FP-" + (1000..9999).random(),
                            approximateAge = extractedAge,
                            gender = extractedGender,
                            locationSector = "Sector 04-A",
                            category = cat,
                            chiefComplaint = complaintNotes.ifEmpty { "START protocol assessment recorded" },
                            respiratoryRate = if (rrHigh) 34 else 18,
                            pulsePresent = hasPulse,
                            mentalStatus = if (followsCommands) "Follows Commands" else "Altered",
                            ambulatory = isAmbulatory,
                            nanoDirective = directive,
                            filedByUid = filedUid,
                            filedByName = filedName,
                            timestamp = SimpleDateFormat("HH:mm", Locale.getDefault()).format(Date()),
                            actionsApplied = listOf("START Triage Verified"),
                            syncState = SyncState.QUEUED_FOR_SYNC
                        )
                    }
                }

                // Auto-Detected Network Routing Status Banner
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
                        text = if (isCloudMode) "🌐 Vertex AI Cloud (Auto-Detected)" else "✈️ Offline 0ms Mode (Auto-Detected)",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isCloudMode) Color(0xFF15803D) else Color(0xFFB91C1C)
                    )
                }

                // Option A: Pipeline Route Badge (Unified Hybrid AI Action Box)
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
                        Button(
                            onClick = {
                                val baseCas = buildBaseCasualty()
                                if (isCloudMode) {
                                    isCloudProcessing = true
                                    coroutineScope.launch {
                                        val cloudResult = CloudGeminiManager.generateDeepClinicalSynthesis(baseCas)
                                        val finalCas = baseCas.copy(cloudSynthesis = cloudResult)
                                        onSaveCasualty(finalCas)
                                        isCloudProcessing = false
                                        onDismiss()
                                    }
                                } else {
                                    onSaveCasualty(baseCas)
                                    onDismiss()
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
                                    text = "Synthesizing with Cloud Gemini...",
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = Color.White
                                )
                            } else {
                                Text(
                                    text = if (isCloudMode) "✨ Process with Vertex AI Cloud" else "⚡ Process AI Intake (0ms Offline)",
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
                            RoutePill(if (isCloudMode) "Vertex AI" else "Gemini Nano", isCloudMode)
                            RouteTrailArrow(isCloudMode)
                            RoutePill(if (isCloudMode) "Deep Plan" else "Local Vault", isCloudMode)
                            RouteTrailArrow(isCloudMode)
                            RoutePill(if (isCloudMode) "Cloud Sync" else "Mesh Queue", isCloudMode)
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
