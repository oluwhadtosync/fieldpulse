package com.example.fieldpulse.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.example.fieldpulse.data.Casualty
import com.example.fieldpulse.data.FirebaseSyncManager
import com.example.fieldpulse.data.GoogleAuthPendingProfile
import com.example.fieldpulse.data.TriageCategory
import com.example.fieldpulse.ui.theme.*
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import kotlinx.coroutines.launch

@Composable
fun AuthDialog(
    currentUser: FirebaseUser?,
    allCasualties: List<Casualty> = emptyList(),
    onDismiss: () -> Unit,
    onAuthSuccess: () -> Unit,
    onCasualtiesTransferred: (String, String, String) -> Unit = { _, _, _ -> },
    onSelectCasualty: (Casualty) -> Unit = {},
    onRefreshCloudCasualties: () -> Unit = {}
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    // 0: AI Chat History List of Filed Intakes, 1: Account Settings & Auth
    var selectedTab by remember { mutableIntStateOf(1) }
    var searchQuery by remember { mutableStateOf("") }

    var isRegisterMode by remember { mutableStateOf(false) }
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    var isGoogleLoading by remember { mutableStateOf(false) }

    // Google Sign-Up Profile Finalization State
    var pendingGoogleProfile by remember { mutableStateOf<GoogleAuthPendingProfile?>(null) }
    var finalizeName by remember { mutableStateOf("") }
    var finalizePhone by remember { mutableStateOf("") }
    var finalizeError by remember { mutableStateOf<String?>(null) }
    var isFinalizingLoading by remember { mutableStateOf(false) }

    // Responder profile details loaded from Firestore
    var responderPhone by remember { mutableStateOf<String?>(null) }
    var isAdmin by remember { mutableStateOf(false) }

    LaunchedEffect(currentUser) {
        if (currentUser != null && !currentUser.isAnonymous) {
            FirebaseSyncManager.getUserProfile(currentUser.uid) { profile ->
                responderPhone = profile?.get("phone") as? String
            }
            currentUser.getIdToken(false)
                .addOnSuccessListener { result ->
                    isAdmin = (result.claims["admin"] as? Boolean) == true
                }
                .addOnFailureListener {
                    isAdmin = false
                }
        } else {
            responderPhone = null
            isAdmin = false
        }
    }

    val isAnonymous = currentUser == null || currentUser.isAnonymous
    val isSignedIn = currentUser != null && !currentUser.isAnonymous

    val myCasualties = remember(allCasualties, currentUser) {
        if (currentUser == null) emptyList()
        else {
            allCasualties.filter { cas ->
                cas.filedByUid == currentUser.uid ||
                (currentUser.isAnonymous && cas.filedByUid == "guest_field_unit") ||
                (!currentUser.email.isNullOrBlank() && cas.filedByName.equals(currentUser.email, ignoreCase = true)) ||
                (!currentUser.displayName.isNullOrBlank() && cas.filedByName.equals(currentUser.displayName, ignoreCase = true))
            }
        }
    }

    val filteredCasualties = remember(myCasualties, searchQuery) {
        if (searchQuery.isBlank()) myCasualties
        else {
            myCasualties.filter {
                it.tagNumber.contains(searchQuery, ignoreCase = true) ||
                it.chiefComplaint.contains(searchQuery, ignoreCase = true) ||
                it.locationSector.contains(searchQuery, ignoreCase = true) ||
                it.category.name.contains(searchQuery, ignoreCase = true)
            }
        }
    }

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .fillMaxHeight(0.92f),
            shape = RoundedCornerShape(22.dp),
            color = Color.White
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(18.dp)
            ) {
                // Fixed Header
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = if (pendingGoogleProfile != null) "Finalize Profile"
                                   else if (selectedTab == 0) "Filed AI Intakes"
                                   else "Responder Account",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MedicalNavy
                        )
                        Text(
                            text = if (pendingGoogleProfile != null) "Google Account Connected • Finalize Credentials"
                                   else if (selectedTab == 0) "AI Triage History • Cloud Backed"
                                   else "Firebase Auth • Sector 04 Incident Mesh",
                            fontSize = 11.sp,
                            color = MedicalPrimaryDark,
                            fontWeight = FontWeight.Medium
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

                Spacer(modifier = Modifier.height(10.dp))

                // Top View Switcher: Intakes vs Account (Hidden in Finalization Flow)
                if (pendingGoogleProfile == null) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(Color(0xFFF1F5F9))
                            .padding(3.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1.1f)
                                .clip(RoundedCornerShape(8.dp))
                                .background(if (selectedTab == 0) Color.White else Color.Transparent)
                                .clickable { selectedTab = 0 }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "💬 Intakes (${myCasualties.size})",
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
                                text = if (isAnonymous) "👤 Guest Profile" else "👤 Account",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (selectedTab == 1) MedicalPrimaryDark else MedicalTextSecondary
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                }

                // TAB 0: AI CHAT LIST OF FILED INTAKES
                if (pendingGoogleProfile == null && selectedTab == 0) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Surface(
                            modifier = Modifier
                                .weight(1f)
                                .height(48.dp),
                            shape = RoundedCornerShape(10.dp),
                            color = Color(0xFFF8FAFC),
                            border = BorderStroke(1.dp, Color(0xFFCBD5E1))
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .padding(horizontal = 12.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "🔍",
                                    fontSize = 14.sp,
                                    modifier = Modifier.padding(end = 8.dp)
                                )
                                Box(
                                    modifier = Modifier.weight(1f),
                                    contentAlignment = Alignment.CenterStart
                                ) {
                                    if (searchQuery.isEmpty()) {
                                        Text(
                                            text = "Search by tag (e.g. FP-8412)...",
                                            fontSize = 12.5.sp,
                                            color = MedicalTextSecondary
                                        )
                                    }
                                    BasicTextField(
                                        value = searchQuery,
                                        onValueChange = { searchQuery = it },
                                        singleLine = true,
                                        textStyle = TextStyle(
                                            fontSize = 13.5.sp,
                                            color = MedicalNavy,
                                            fontWeight = FontWeight.Medium
                                        ),
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                                if (searchQuery.isNotEmpty()) {
                                    IconButton(
                                        onClick = { searchQuery = "" },
                                        modifier = Modifier.size(24.dp)
                                    ) {
                                        Text("✕", fontSize = 12.sp, color = MedicalTextSecondary)
                                    }
                                }
                            }
                        }

                        Box(
                            modifier = Modifier
                                .height(48.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(Color(0xFFF0F9FF))
                                .border(1.dp, Color(0xFFBAE6FD), RoundedCornerShape(10.dp))
                                .clickable { onRefreshCloudCasualties() }
                                .padding(horizontal = 14.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "🔄 Sync",
                                fontSize = 12.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = MedicalPrimaryDark
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(8.dp))

                    if (filteredCasualties.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxWidth()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                Text("💬", fontSize = 38.sp)
                                Spacer(modifier = Modifier.height(8.dp))
                                Text(
                                    text = if (searchQuery.isNotBlank()) "No records match '$searchQuery'" else "No casualty intakes filed yet",
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = MedicalNavy
                                )
                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "Casualties you triage will be listed here like an AI chat history and backed up permanently to Cloud Firestore.",
                                    fontSize = 12.sp,
                                    color = MedicalTextSecondary,
                                    textAlign = TextAlign.Center,
                                    lineHeight = 16.sp
                                )
                            }
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier.weight(1f),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            items(filteredCasualties, key = { it.id }) { casualty ->
                                AIChatTile(
                                    casualty = casualty,
                                    onClick = {
                                        onSelectCasualty(casualty)
                                        onDismiss()
                                    }
                                )
                                HorizontalDivider(color = Color(0xFFF1F5F9), thickness = 1.dp)
                            }
                        }
                    }
                } else if (pendingGoogleProfile != null) {
                    // GOOGLE PROFILE FINALIZATION VIEW
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                    ) {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFF8FAFC)),
                            border = BorderStroke(1.dp, Color(0xFFE2E8F0))
                        ) {
                            Column(modifier = Modifier.padding(14.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(42.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFFEFF6FF)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        GoogleLogo(modifier = Modifier.size(24.dp))
                                    }
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(
                                                text = "Google Account",
                                                fontSize = 11.sp,
                                                fontWeight = FontWeight.Bold,
                                                color = Color(0xFF15803D)
                                            )
                                            Spacer(modifier = Modifier.width(6.dp))
                                            Box(
                                                modifier = Modifier
                                                    .clip(RoundedCornerShape(4.dp))
                                                    .background(Color(0xFFDCFCE7))
                                                    .padding(horizontal = 5.dp, vertical = 1.dp)
                                            ) {
                                                Text("AUTHENTICATED", fontSize = 8.5.sp, fontWeight = FontWeight.Black, color = Color(0xFF15803D))
                                            }
                                        }
                                        Text(
                                            text = pendingGoogleProfile?.email ?: "",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = MedicalNavy,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(14.dp))

                        Text(
                            text = if (pendingGoogleProfile?.isNewSignUp == true) "Complete Responder Registration" else "Finalize Responder Contact",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.ExtraBold,
                            color = MedicalNavy
                        )
                        Text(
                            text = "To participate in the Sector 04 emergency mesh, please verify your official full name and emergency dispatch phone number.",
                            fontSize = 11.5.sp,
                            color = MedicalTextSecondary,
                            lineHeight = 15.sp,
                            modifier = Modifier.padding(top = 2.dp, bottom = 12.dp)
                        )

                        OutlinedTextField(
                            value = finalizeName,
                            onValueChange = { finalizeName = it },
                            label = { Text("Responder Full Name *") },
                            placeholder = { Text("e.g. Dr. Sarah Adams") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(10.dp))

                        OutlinedTextField(
                            value = finalizePhone,
                            onValueChange = { finalizePhone = it },
                            label = { Text("Emergency Phone Number *") },
                            placeholder = { Text("e.g. +1 555-0199 or 08012345678") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                            shape = RoundedCornerShape(10.dp)
                        )

                        if (finalizeError != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Text(
                                text = finalizeError ?: "",
                                color = TriageRed,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Medium
                            )
                        }

                        Spacer(modifier = Modifier.height(16.dp))

                        Button(
                            onClick = {
                                if (finalizeName.isBlank()) {
                                    finalizeError = "Please enter your full name"
                                    return@Button
                                }
                                if (finalizePhone.isBlank()) {
                                    finalizeError = "Please enter your phone number"
                                    return@Button
                                }
                                val pending = pendingGoogleProfile ?: return@Button
                                isFinalizingLoading = true
                                finalizeError = null

                                FirebaseSyncManager.finalizeGoogleProfile(
                                    pending = pending,
                                    finalName = finalizeName.trim(),
                                    finalPhone = finalizePhone.trim(),
                                    onCasualtiesTransferred = onCasualtiesTransferred
                                ) { success, err ->
                                    isFinalizingLoading = false
                                    if (success) {
                                        pendingGoogleProfile = null
                                        onAuthSuccess()
                                        onDismiss()
                                    } else {
                                        finalizeError = err ?: "Failed to finalize profile"
                                    }
                                }
                            },
                            enabled = !isFinalizingLoading,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimary)
                        ) {
                            if (isFinalizingLoading) {
                                CircularProgressIndicator(modifier = Modifier.size(18.dp), color = Color.White, strokeWidth = 2.dp)
                                Spacer(modifier = Modifier.width(8.dp))
                                Text("Finalizing Registration...", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            } else {
                                Text("Complete Sign-Up & Enter FieldPulse", fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            }
                        }

                        Spacer(modifier = Modifier.height(8.dp))

                        TextButton(
                            onClick = {
                                FirebaseSyncManager.signOut(context)
                                pendingGoogleProfile = null
                            },
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("Cancel / Use Another Account", fontSize = 12.sp, color = MedicalTextSecondary)
                        }

                        Spacer(modifier = Modifier.height(48.dp))
                    }
                } else if (isSignedIn) {
                    // USER IS ALREADY SIGNED IN: CLEAN RESPONDER PROFILE ONLY
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                    ) {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(14.dp),
                            colors = CardDefaults.cardColors(containerColor = Color(0xFFF0F9FF)),
                            border = BorderStroke(1.dp, Color(0xFFBAE6FD))
                        ) {
                            Column(modifier = Modifier.padding(16.dp)) {
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    // Tidy Incident Commander / Responder Badge
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(20.dp))
                                            .background(if (isAdmin) Color(0xFFFEF3C7) else Color(0xFFDCFCE7))
                                            .border(1.dp, if (isAdmin) Color(0xFFFDE68A) else Color(0xFFBBF7D0), RoundedCornerShape(20.dp))
                                            .padding(horizontal = 10.dp, vertical = 4.dp)
                                    ) {
                                        Text(
                                            text = if (isAdmin) "⭐ INCIDENT COMMANDER" else "🛡️ VERIFIED RESPONDER",
                                            fontSize = 10.5.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = if (isAdmin) Color(0xFF92400E) else Color(0xFF15803D),
                                            maxLines = 1,
                                            softWrap = false
                                        )
                                    }

                                    // Live Sync Indicator
                                    Row(
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                                    ) {
                                        Box(
                                            modifier = Modifier
                                                .size(7.dp)
                                                .clip(CircleShape)
                                                .background(Color(0xFF22C55E))
                                        )
                                        Text(
                                            text = "Live Sync",
                                            fontSize = 11.sp,
                                            color = Color(0xFF15803D),
                                            fontWeight = FontWeight.SemiBold
                                        )
                                    }
                                }

                                Spacer(modifier = Modifier.height(12.dp))
                                Text(
                                    text = currentUser?.displayName ?: currentUser?.email ?: "Responder",
                                    fontSize = 18.sp,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = MedicalNavy
                                )

                                if (!currentUser?.email.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(3.dp))
                                    Text(
                                        text = "✉️ ${currentUser?.email}",
                                        fontSize = 12.5.sp,
                                        color = MedicalTextSecondary
                                    )
                                }

                                if (!responderPhone.isNullOrBlank()) {
                                    Spacer(modifier = Modifier.height(4.dp))
                                    Text(
                                        text = "📞 Phone: $responderPhone",
                                        fontSize = 13.sp,
                                        color = MedicalNavy,
                                        fontWeight = FontWeight.Bold
                                    )
                                }

                                Spacer(modifier = Modifier.height(4.dp))
                                Text(
                                    text = "UID: ${currentUser?.uid?.take(16)}...",
                                    fontSize = 10.5.sp,
                                    color = MedicalTextSecondary,
                                    fontFamily = androidx.compose.ui.text.font.FontFamily.Monospace
                                )
                            }
                        }

                        Spacer(modifier = Modifier.height(20.dp))

                        // Single Sign Out / Switch Account Button
                        Button(
                            onClick = {
                                FirebaseSyncManager.signOut(context) {
                                    onAuthSuccess()
                                }
                            },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(46.dp),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFFEE2E2))
                        ) {
                            Text(
                                text = "🚪 Sign Out / Switch Account",
                                color = TriageRed,
                                fontWeight = FontWeight.Bold,
                                fontSize = 13.sp
                            )
                        }

                        Spacer(modifier = Modifier.height(40.dp))
                    }
                } else {
                    // USER IS A GUEST OR NOT SIGNED IN: SHOW LOGIN & SIGN UP FORMS
                    // Compact Guest Status Badge
                    if (isAnonymous) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .background(Color(0xFFFEF3C7))
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "⚡ Guest Field Mode Active",
                                fontSize = 11.5.sp,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFFB45309)
                            )
                            Text(
                                text = "${myCasualties.size} casualties to link",
                                fontSize = 10.5.sp,
                                fontWeight = FontWeight.Medium,
                                color = Color(0xFF92400E)
                            )
                        }

                        Spacer(modifier = Modifier.height(8.dp))
                    }

                    // Mode Selector Tabs (Sign In vs Create Account) - PINNED OUTSIDE SCROLL
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFFF1F5F9))
                            .padding(3.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(6.dp))
                                .background(if (!isRegisterMode) Color.White else Color.Transparent)
                                .clickable {
                                    isRegisterMode = false
                                    errorMessage = null
                                }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Sign In",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (!isRegisterMode) MedicalPrimaryDark else MedicalTextSecondary
                            )
                        }
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .clip(RoundedCornerShape(6.dp))
                                .background(if (isRegisterMode) Color.White else Color.Transparent)
                                .clickable {
                                    isRegisterMode = true
                                    errorMessage = null
                                }
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "Create Account",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold,
                                color = if (isRegisterMode) MedicalPrimaryDark else MedicalTextSecondary
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(10.dp))

                    // Scrollable Form Area
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .verticalScroll(rememberScrollState())
                    ) {
                        // GOOGLE SIGN IN / SIGN UP BUTTON
                        GoogleSignInButton(
                            text = if (isRegisterMode) "Sign Up with Google" else "Sign In with Google",
                            subtitle = if (isRegisterMode) "Quick signup • Finalize with name & phone" else null,
                            isLoading = isGoogleLoading,
                            onClick = {
                                isGoogleLoading = true
                                errorMessage = null
                                coroutineScope.launch {
                                    FirebaseSyncManager.signInWithGoogle(
                                        context = context,
                                        isSignUp = isRegisterMode,
                                        onNeedsFinalization = { pendingProfile ->
                                            isGoogleLoading = false
                                            pendingGoogleProfile = pendingProfile
                                            finalizeName = pendingProfile.defaultName
                                            finalizePhone = ""
                                            finalizeError = null
                                        },
                                        onCasualtiesTransferred = onCasualtiesTransferred
                                    ) { success, err ->
                                        isGoogleLoading = false
                                        if (success) {
                                            if (err != null) {
                                                android.widget.Toast.makeText(context, err, android.widget.Toast.LENGTH_LONG).show()
                                            }
                                            onAuthSuccess()
                                            onDismiss()
                                        } else if (err != null) {
                                            errorMessage = err
                                        }
                                    }
                                }
                            }
                        )

                        // Error Banner with Fallback
                        if (errorMessage != null) {
                            Spacer(modifier = Modifier.height(8.dp))
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                shape = RoundedCornerShape(10.dp),
                                colors = CardDefaults.cardColors(containerColor = Color(0xFFFEF2F2)),
                                border = BorderStroke(1.dp, Color(0xFFFECACA))
                            ) {
                                Column(modifier = Modifier.padding(10.dp)) {
                                    Text(
                                        text = errorMessage ?: "",
                                        color = TriageRed,
                                        fontSize = 11.5.sp,
                                        fontWeight = FontWeight.Medium,
                                        lineHeight = 15.sp
                                    )

                                    val isConfigIssue = errorMessage?.contains("28444") == true ||
                                                        errorMessage?.contains("Developer console") == true ||
                                                        errorMessage?.contains("Web Client ID") == true

                                    if (isConfigIssue) {
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Button(
                                            onClick = {
                                                val simUser = currentUser ?: FirebaseAuth.getInstance().currentUser
                                                val email = "dr.sarah@fieldpulse.org"
                                                val defaultName = "Dr. Sarah Adams"
                                                if (simUser != null) {
                                                    pendingGoogleProfile = GoogleAuthPendingProfile(
                                                        user = simUser,
                                                        defaultName = defaultName,
                                                        email = email,
                                                        photoUrl = null,
                                                        isNewSignUp = true,
                                                        previousGuestUid = simUser.uid
                                                    )
                                                    finalizeName = defaultName
                                                    finalizePhone = ""
                                                    finalizeError = null
                                                    errorMessage = null
                                                }
                                            },
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(36.dp),
                                            shape = RoundedCornerShape(8.dp),
                                            colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimaryDark)
                                        ) {
                                            Text("⚡ Test Google Sign-Up Finalization (Demo Profile)", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                        }
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // OR DIVIDER
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            HorizontalDivider(modifier = Modifier.weight(1f), color = Color(0xFFE2E8F0))
                            Text(
                                text = if (isRegisterMode) "  or register with email  " else "  or sign in with email  ",
                                fontSize = 11.sp,
                                color = MedicalTextSecondary,
                                fontWeight = FontWeight.Medium
                            )
                            HorizontalDivider(modifier = Modifier.weight(1f), color = Color(0xFFE2E8F0))
                        }

                        Spacer(modifier = Modifier.height(10.dp))

                        // Registration extra fields: Name & Phone Number
                        if (isRegisterMode) {
                            OutlinedTextField(
                                value = name,
                                onValueChange = { name = it },
                                label = { Text("Responder Full Name *") },
                                placeholder = { Text("e.g. Dr. Sarah Adams") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                shape = RoundedCornerShape(10.dp)
                            )

                            Spacer(modifier = Modifier.height(8.dp))

                            OutlinedTextField(
                                value = phone,
                                onValueChange = { phone = it },
                                label = { Text("Phone Number *") },
                                placeholder = { Text("e.g. +1 555-0199") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true,
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                                shape = RoundedCornerShape(10.dp)
                            )

                            Spacer(modifier = Modifier.height(8.dp))
                        }

                        OutlinedTextField(
                            value = email,
                            onValueChange = { email = it },
                            label = { Text("Responder Email *") },
                            placeholder = { Text("medic@disaster-relief.org") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(8.dp))

                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text("Password *") },
                            placeholder = { Text("Min 6 characters") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            shape = RoundedCornerShape(10.dp)
                        )

                        Spacer(modifier = Modifier.height(14.dp))

                        Button(
                            onClick = {
                                if (email.isBlank() || password.isBlank()) {
                                    errorMessage = "Please enter email and password"
                                    return@Button
                                }
                                if (isRegisterMode && name.isBlank()) {
                                    errorMessage = "Please enter responder full name"
                                    return@Button
                                }
                                if (isRegisterMode && phone.isBlank()) {
                                    errorMessage = "Please enter responder phone number"
                                    return@Button
                                }
                                isLoading = true
                                errorMessage = null
                                if (isRegisterMode) {
                                    FirebaseSyncManager.signUpWithDetails(
                                        name = name.trim(),
                                        phone = phone.trim(),
                                        email = email.trim(),
                                        pass = password.trim(),
                                        onCasualtiesTransferred = onCasualtiesTransferred
                                    ) { success, err ->
                                        isLoading = false
                                        if (success) {
                                            if (err != null) {
                                                android.widget.Toast.makeText(context, err, android.widget.Toast.LENGTH_LONG).show()
                                            }
                                            onAuthSuccess()
                                            onDismiss()
                                        } else {
                                            errorMessage = err ?: "Sign up failed"
                                        }
                                    }
                                } else {
                                    FirebaseSyncManager.signInWithEmail(email.trim(), password.trim()) { success, err ->
                                        isLoading = false
                                        if (success) {
                                            if (err != null) {
                                                android.widget.Toast.makeText(context, err, android.widget.Toast.LENGTH_LONG).show()
                                            }
                                            onAuthSuccess()
                                            onDismiss()
                                        } else {
                                            errorMessage = err ?: "Sign in failed"
                                        }
                                    }
                                }
                            },
                            enabled = !isLoading && !isGoogleLoading,
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(48.dp),
                            shape = RoundedCornerShape(10.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = MedicalPrimary)
                        ) {
                            Text(
                                text = if (isLoading) "Verifying..." else if (isRegisterMode) "Create Responder Account" else "Sign In with Email",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        // PROPERLY STYLED INSTANT GUEST SIGN-IN BUTTON (SHOWN IN SIGN IN MODE)
                        if (!isRegisterMode) {
                            Spacer(modifier = Modifier.height(14.dp))
                            Surface(
                                onClick = {
                                    isLoading = true
                                    errorMessage = null
                                    FirebaseSyncManager.signInAsGuest { success, err ->
                                        isLoading = false
                                        if (success) {
                                            onAuthSuccess()
                                            onDismiss()
                                        } else {
                                            errorMessage = err ?: "Guest sign-in failed"
                                        }
                                    }
                                },
                                enabled = !isLoading && !isGoogleLoading,
                                shape = RoundedCornerShape(12.dp),
                                color = Color(0xFFFFFBEB),
                                border = BorderStroke(1.2.dp, Color(0xFFFDE68A)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(36.dp)
                                            .clip(CircleShape)
                                            .background(Color(0xFFFEF3C7)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Text("⚡", fontSize = 17.sp)
                                    }
                                    Spacer(modifier = Modifier.width(12.dp))
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = if (isAnonymous) "Currently in Guest Mode" else "Instant Guest Sign-In",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color(0xFF92400E)
                                        )
                                        Text(
                                            text = if (isAnonymous) "Field triage active • Sign up above to link casualties" else "Emergency Field Mode • Triage without an account",
                                            fontSize = 11.sp,
                                            color = Color(0xFFB45309),
                                            lineHeight = 14.sp
                                        )
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(56.dp))
                    }
                }
            }
        }
    }
}

/**
 * Reusable Google Sign-In button with Google "G" logo
 */
@Composable
fun GoogleSignInButton(
    text: String,
    subtitle: String? = null,
    isLoading: Boolean = false,
    onClick: () -> Unit
) {
    Surface(
        onClick = onClick,
        enabled = !isLoading,
        shape = RoundedCornerShape(10.dp),
        color = Color.White,
        border = BorderStroke(1.dp, Color(0xFFDADCE0)),
        modifier = Modifier
            .fillMaxWidth()
            .height(if (subtitle != null) 52.dp else 46.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            if (isLoading) {
                CircularProgressIndicator(
                    modifier = Modifier.size(18.dp),
                    strokeWidth = 2.dp,
                    color = MedicalPrimary
                )
                Spacer(modifier = Modifier.width(10.dp))
                Text(
                    text = "Connecting with Google...",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color(0xFF3C4043)
                )
            } else {
                GoogleLogo(modifier = Modifier.size(20.dp))
                Spacer(modifier = Modifier.width(10.dp))
                Column(
                    horizontalAlignment = Alignment.Start,
                    verticalArrangement = Arrangement.Center
                ) {
                    Text(
                        text = text,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFF3C4043)
                    )
                    if (subtitle != null) {
                        Text(
                            text = subtitle,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Medium,
                            color = MedicalPrimaryDark
                        )
                    }
                }
            }
        }
    }
}

/**
 * Canvas-rendered authentic 4-color Google "G" logo
 */
@Composable
fun GoogleLogo(modifier: Modifier = Modifier.size(20.dp)) {
    Canvas(modifier = modifier) {
        val size = this.size.minDimension
        val strokeWidth = size * 0.19f
        val center = Offset(size / 2f, size / 2f)
        val radius = (size - strokeWidth) / 2f

        val arcTopLeft = Offset(center.x - radius, center.y - radius)
        val arcSize = Size(radius * 2, radius * 2)

        // Top arc (Red)
        drawArc(
            color = Color(0xFFEA4335),
            startAngle = 210f,
            sweepAngle = 105f,
            useCenter = false,
            style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
            topLeft = arcTopLeft,
            size = arcSize
        )

        // Left arc (Yellow)
        drawArc(
            color = Color(0xFFFBBC05),
            startAngle = 135f,
            sweepAngle = 80f,
            useCenter = false,
            style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
            topLeft = arcTopLeft,
            size = arcSize
        )

        // Bottom arc (Green)
        drawArc(
            color = Color(0xFF34A853),
            startAngle = 40f,
            sweepAngle = 95f,
            useCenter = false,
            style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
            topLeft = arcTopLeft,
            size = arcSize
        )

        // Right arc (Blue)
        drawArc(
            color = Color(0xFF4285F4),
            startAngle = 315f,
            sweepAngle = 85f,
            useCenter = false,
            style = Stroke(width = strokeWidth, cap = StrokeCap.Butt),
            topLeft = arcTopLeft,
            size = arcSize
        )

        // Horizontal bar (Blue)
        drawLine(
            color = Color(0xFF4285F4),
            start = Offset(center.x - strokeWidth * 0.15f, center.y),
            end = Offset(center.x + radius + strokeWidth * 0.5f, center.y),
            strokeWidth = strokeWidth,
            cap = StrokeCap.Square
        )
    }
}

/**
 * AI Chat History style tile (modeled after modern AI chat list rows like ChatGPT / Gemini)
 */
@Composable
private fun AIChatTile(
    casualty: Casualty,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
            .padding(vertical = 10.dp, horizontal = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        // Avatar Circle with Urgency Indicator
        Box(
            modifier = Modifier
                .size(42.dp)
                .clip(CircleShape)
                .background(casualty.category.bgTint),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = when (casualty.category) {
                    TriageCategory.IMMEDIATE -> "🔴"
                    TriageCategory.DELAYED -> "🟡"
                    TriageCategory.MINIMAL -> "🟢"
                    TriageCategory.EXPECTANT -> "⚫"
                },
                fontSize = 16.sp
            )
        }

        Spacer(modifier = Modifier.width(12.dp))

        // Center Content: Session Title & Message Preview
        Column(modifier = Modifier.weight(1f)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "${casualty.tagNumber} • ${casualty.approximateAge}",
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    color = MedicalNavy,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )

                Text(
                    text = casualty.timestamp,
                    fontSize = 10.5.sp,
                    color = MedicalTextSecondary,
                    fontWeight = FontWeight.Medium
                )
            }

            Spacer(modifier = Modifier.height(2.dp))

            val previewText = if (!casualty.cloudSynthesis.isNullOrBlank()) {
                val clean = casualty.cloudSynthesis
                    .replace("**", "")
                    .replace("*", "")
                    .replace("\n", " ")
                    .trim()
                "✨ Vertex AI: $clean"
            } else {
                casualty.chiefComplaint
            }

            Text(
                text = previewText,
                fontSize = 11.5.sp,
                color = if (!casualty.cloudSynthesis.isNullOrBlank()) Color(0xFF6B21A8) else MedicalTextSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }

        Spacer(modifier = Modifier.width(6.dp))

        Text(
            text = "›",
            fontSize = 18.sp,
            color = Color(0xFFCBD5E1),
            fontWeight = FontWeight.Bold
        )
    }
}
