package com.example.fieldpulse.data

import android.content.Context
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.gms.tasks.Task
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.UserProfileChangeRequest
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

data class GoogleAuthPendingProfile(
    val user: FirebaseUser,
    val defaultName: String,
    val email: String,
    val photoUrl: String?,
    val isNewSignUp: Boolean,
    val previousGuestUid: String?
)

object FirebaseSyncManager {
    private const val TAG = "FieldPulseSync"
    const val DEFAULT_WEB_CLIENT_ID = "229889303017-8b21ti0tpj3fc3v36qs08gkff6q4riks.apps.googleusercontent.com"

    private val auth by lazy { FirebaseAuth.getInstance() }
    private val firestore by lazy { FirebaseFirestore.getInstance() }
    private var listenerRegistration: ListenerRegistration? = null

    fun getCurrentUser(): FirebaseUser? = auth.currentUser

    fun getServerClientId(context: Context): String {
        return try {
            val resId = context.resources.getIdentifier("default_web_client_id", "string", context.packageName)
            if (resId != 0) {
                val str = context.getString(resId)
                if (str.isNotBlank()) str else DEFAULT_WEB_CLIENT_ID
            } else {
                DEFAULT_WEB_CLIENT_ID
            }
        } catch (e: Exception) {
            DEFAULT_WEB_CLIENT_ID
        }
    }

    suspend fun signInWithGoogle(
        context: Context,
        isSignUp: Boolean,
        onNeedsFinalization: (GoogleAuthPendingProfile) -> Unit,
        onCasualtiesTransferred: (String, String, String) -> Unit,
        onResult: (Boolean, String?) -> Unit
    ) {
        val serverClientId = getServerClientId(context)
        if (serverClientId.isBlank()) {
            onResult(
                false,
                "Google sign-in error: [28444] Developer console is not set up correctly. (SHA-1 fingerprint or Web Client ID pending in Firebase Console)"
            )
            return
        }

        try {
            val credentialManager = CredentialManager.create(context)
            val googleIdOption = GetGoogleIdOption.Builder()
                .setFilterByAuthorizedAccounts(false)
                .setServerClientId(serverClientId)
                .setAutoSelectEnabled(false)
                .build()

            val request = GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build()

            val result = credentialManager.getCredential(request = request, context = context)
            val credential = result.credential

            if (credential is CustomCredential &&
                credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                val googleIdTokenCredential = GoogleIdTokenCredential.createFrom(credential.data)
                val idToken = googleIdTokenCredential.idToken
                val authCredential = GoogleAuthProvider.getCredential(idToken, null)

                val current = auth.currentUser
                val wasAnonymous = current != null && current.isAnonymous
                var guestRecordsKeptWithGuest = false

                // If currently an anonymous guest, attempt to link the account first so the UID is preserved
                val user: FirebaseUser = if (wasAnonymous && current != null) {
                    try {
                        val linkResult = current.linkWithCredential(authCredential).awaitResult()
                        linkResult.user ?: current
                    } catch (e: Exception) {
                        Log.w(TAG, "linkWithCredential failed: ${e.message}, falling back to signInWithCredential")
                        guestRecordsKeptWithGuest = true
                        val signResult = auth.signInWithCredential(authCredential).awaitResult()
                        signResult.user ?: throw e
                    }
                } else {
                    val signResult = auth.signInWithCredential(authCredential).awaitResult()
                    signResult.user ?: throw Exception("Google sign in returned empty user profile")
                }

                val googleName = (googleIdTokenCredential.displayName ?: user.displayName ?: user.email?.substringBefore("@") ?: "Responder").trim()
                val email = user.email ?: googleIdTokenCredential.id
                val photoUrl = googleIdTokenCredential.profilePictureUri?.toString() ?: user.photoUrl?.toString()

                if (isSignUp) {
                    // Sign-up flow: Always require finalization with name and phone number
                    onNeedsFinalization(
                        GoogleAuthPendingProfile(
                            user = user,
                            defaultName = googleName,
                            email = email,
                            photoUrl = photoUrl,
                            isNewSignUp = true,
                            previousGuestUid = if (guestRecordsKeptWithGuest) null else user.uid
                        )
                    )
                } else {
                    // Login flow: Check if profile is already finalized in Firestore
                    firestore.collection("users").document(user.uid).get()
                        .addOnSuccessListener { snapshot ->
                            val existingPhone = snapshot.getString("phone")
                            val existingName = snapshot.getString("name")
                            if (snapshot.exists() && !existingPhone.isNullOrBlank()) {
                                val infoMsg = if (guestRecordsKeptWithGuest) {
                                    "Signed in to existing account. Guest records stay with the guest session."
                                } else null
                                onResult(true, infoMsg)
                            } else {
                                // First time or phone number missing: finalize with name and phone number
                                onNeedsFinalization(
                                    GoogleAuthPendingProfile(
                                        user = user,
                                        defaultName = existingName ?: googleName,
                                        email = email,
                                        photoUrl = photoUrl,
                                        isNewSignUp = false,
                                        previousGuestUid = if (guestRecordsKeptWithGuest) null else user.uid
                                    )
                                )
                            }
                        }
                        .addOnFailureListener {
                            // If Firestore read fails, finalize to ensure complete data
                            onNeedsFinalization(
                                GoogleAuthPendingProfile(
                                    user = user,
                                    defaultName = googleName,
                                    email = email,
                                    photoUrl = photoUrl,
                                    isNewSignUp = false,
                                    previousGuestUid = if (guestRecordsKeptWithGuest) null else user.uid
                                )
                            )
                        }
                }
            } else {
                onResult(false, "Unexpected credential type returned from Google sign-in.")
            }
        } catch (e: GetCredentialCancellationException) {
            Log.d(TAG, "Google sign-in was canceled by user")
            onResult(false, null)
        } catch (e: GetCredentialException) {
            Log.e(TAG, "Credential error during Google sign-in", e)
            val isConfigError = e.message?.contains("28444", ignoreCase = true) == true ||
                                e.message?.contains("developer console", ignoreCase = true) == true
            val msg = if (isConfigError) {
                "Google sign-in error: [28444] Developer console is not set up correctly. (SHA-1 fingerprint or Web Client ID pending in Firebase Console)"
            } else if (e.message?.contains("no credential", ignoreCase = true) == true) {
                "No Google accounts found on device. Sign in with Email or use Instant Guest Mode."
            } else {
                "Google sign-in error: ${e.message}"
            }
            onResult(false, msg)
        } catch (e: Exception) {
            Log.e(TAG, "Failed Google sign-in", e)
            onResult(false, e.localizedMessage ?: "Google sign-in failed")
        }
    }

    fun finalizeGoogleProfile(
        pending: GoogleAuthPendingProfile,
        finalName: String,
        finalPhone: String,
        onCasualtiesTransferred: (String, String, String) -> Unit = { _, _, _ -> },
        onResult: (Boolean, String?) -> Unit
    ) {
        val uid = pending.user.uid
        val profile = mapOf(
            "uid" to uid,
            "name" to finalName,
            "phone" to finalPhone,
            "email" to pending.email,
            "photoUrl" to (pending.photoUrl ?: ""),
            "role" to "Field Responder",
            "authProvider" to "google",
            "finalized" to true,
            "updatedAt" to System.currentTimeMillis()
        )

        firestore.collection("users").document(uid).set(profile)
            .addOnSuccessListener {
                val profileUpdates = UserProfileChangeRequest.Builder()
                    .setDisplayName(finalName)
                    .build()
                pending.user.updateProfile(profileUpdates)

                onResult(true, null)
            }
            .addOnFailureListener { e ->
                onResult(false, e.localizedMessage ?: "Failed to save profile")
            }
    }

    fun getUserProfile(uid: String, onResult: (Map<String, Any>?) -> Unit) {
        firestore.collection("users").document(uid).get()
            .addOnSuccessListener { doc ->
                if (doc != null && doc.exists()) {
                    onResult(doc.data)
                } else {
                    onResult(null)
                }
            }
            .addOnFailureListener {
                onResult(null)
            }
    }

    fun signInWithEmail(email: String, pass: String, onResult: (Boolean, String?) -> Unit) {
        val current = auth.currentUser
        val wasAnonymous = current != null && current.isAnonymous
        val credential = com.google.firebase.auth.EmailAuthProvider.getCredential(email, pass)

        if (wasAnonymous && current != null) {
            current.linkWithCredential(credential)
                .addOnSuccessListener {
                    onResult(true, null)
                }
                .addOnFailureListener { linkError ->
                    // Account already exists: sign in normally and notify user
                    auth.signInWithEmailAndPassword(email, pass)
                        .addOnSuccessListener {
                            onResult(true, "Signed in to existing account. Guest records stay with the guest session.")
                        }
                        .addOnFailureListener { signInError ->
                            onResult(false, linkError.localizedMessage ?: signInError.localizedMessage)
                        }
                }
        } else {
            auth.signInWithEmailAndPassword(email, pass)
                .addOnSuccessListener { onResult(true, null) }
                .addOnFailureListener { onResult(false, it.localizedMessage) }
        }
    }

    fun signUpWithEmail(email: String, pass: String, onResult: (Boolean, String?) -> Unit) {
        auth.createUserWithEmailAndPassword(email, pass)
            .addOnSuccessListener { onResult(true, null) }
            .addOnFailureListener { onResult(false, it.localizedMessage) }
    }

    fun signUpWithDetails(
        name: String,
        phone: String,
        email: String,
        pass: String,
        onCasualtiesTransferred: (String, String, String) -> Unit = { _, _, _ -> },
        onResult: (Boolean, String?) -> Unit
    ) {
        val current = auth.currentUser
        val wasAnonymous = current != null && current.isAnonymous

        fun saveProfile(user: FirebaseUser, infoMsg: String? = null) {
            val uid = user.uid
            val profile = mapOf(
                "uid" to uid,
                "name" to name,
                "phone" to phone,
                "email" to email,
                "role" to "Field Responder",
                "authProvider" to "email",
                "finalized" to true,
                "createdAt" to System.currentTimeMillis()
            )
            firestore.collection("users").document(uid).set(profile)

            val profileUpdates = UserProfileChangeRequest.Builder()
                .setDisplayName(name)
                .build()
            user.updateProfile(profileUpdates)
            onResult(true, infoMsg)
        }

        val credential = com.google.firebase.auth.EmailAuthProvider.getCredential(email, pass)

        if (wasAnonymous && current != null) {
            current.linkWithCredential(credential)
                .addOnSuccessListener { linkResult ->
                    val user = linkResult.user ?: current
                    saveProfile(user, null)
                }
                .addOnFailureListener { linkError ->
                    Log.w(TAG, "Link with credential failed (${linkError.message}), signing in to existing account")
                    auth.signInWithEmailAndPassword(email, pass)
                        .addOnSuccessListener { authResult ->
                            val user = authResult.user
                            if (user != null) {
                                saveProfile(user, "Signed in to existing account. Guest records stay with the guest session.")
                            } else {
                                onResult(true, "Signed in to existing account. Guest records stay with the guest session.")
                            }
                        }
                        .addOnFailureListener { _ ->
                            onResult(false, linkError.localizedMessage ?: "Sign up failed")
                        }
                }
        } else {
            auth.createUserWithEmailAndPassword(email, pass)
                .addOnSuccessListener { authResult ->
                    val user = authResult.user
                    if (user != null) {
                        saveProfile(user, null)
                    } else {
                        onResult(true, null)
                    }
                }
                .addOnFailureListener { createError ->
                    onResult(false, createError.localizedMessage)
                }
        }
    }

    fun signInAsGuest(onResult: (Boolean, String?) -> Unit) {
        val current = auth.currentUser
        if (current != null && current.isAnonymous) {
            onResult(true, null)
            return
        }
        auth.signInAnonymously()
            .addOnSuccessListener { onResult(true, null) }
            .addOnFailureListener { onResult(false, it.localizedMessage) }
    }

    fun signOut(context: Context? = null, onComplete: () -> Unit = {}) {
        try {
            auth.signOut()
            if (context != null) {
                val credentialManager = CredentialManager.create(context)
                CoroutineScope(Dispatchers.Main).launch {
                    try {
                        credentialManager.clearCredentialState(ClearCredentialStateRequest())
                    } catch (_: Exception) {}
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error during signOut", e)
        }
        auth.signInAnonymously().addOnCompleteListener {
            onComplete()
        }
    }

    fun ensureAuth(onComplete: (Boolean) -> Unit = {}) {
        val user = auth.currentUser
        if (user != null) {
            onComplete(true)
            return
        }
        auth.signInAnonymously()
            .addOnSuccessListener {
                Log.d(TAG, "Signed in anonymously: ${it.user?.uid}")
                onComplete(true)
            }
            .addOnFailureListener { e ->
                Log.e(TAG, "Anonymous sign-in failed", e)
                onComplete(false)
            }
    }

    fun startRealtimeListener(
        onError: ((String) -> Unit)? = null,
        onCasualtiesUpdated: (List<Casualty>) -> Unit
    ) {
        listenerRegistration?.remove()
        try {
            val user = auth.currentUser
            val query = if (user == null || user.isAnonymous) {
                val uid = user?.uid ?: ""
                firestore.collection("casualties").whereEqualTo("filedByUid", uid)
            } else {
                firestore.collection("casualties")
            }
            listenerRegistration = query.addSnapshotListener { snapshot, error ->
                if (error != null) {
                    Log.e(TAG, "Firestore listen error: ${error.code} - ${error.localizedMessage}", error)
                    onError?.invoke("Firestore listen error: ${error.localizedMessage ?: error.code.name}")
                    return@addSnapshotListener
                }
                if (snapshot != null) {
                    val list = snapshot.documents.mapNotNull { doc ->
                        doc.data?.let {
                            val hasPending = doc.metadata.hasPendingWrites()
                            Casualty.fromMap(doc.id, it, hasPendingWrites = hasPending)
                        }
                    }
                    onCasualtiesUpdated(list)
                }
            }
        } catch (e: Exception) {
            Log.e(TAG, "Error starting snapshot listener", e)
            onError?.invoke("Snapshot listener error: ${e.localizedMessage}")
        }
    }

    fun stopListener() {
        listenerRegistration?.remove()
        listenerRegistration = null
    }

    fun uploadCasualty(casualty: Casualty, onComplete: (Boolean) -> Unit = {}) {
        ensureAuth { success ->
            if (!success) {
                onComplete(false)
                return@ensureAuth
            }
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val currentUid = auth.currentUser?.uid ?: ""
                    // PII Redaction on-device before writing to Firestore (skipped if already redacted)
                    val base = if (!casualty.piiRedactionEngine.isNullOrBlank()) {
                        casualty
                    } else {
                        HybridTriageAI.shared.sanitizeCasualtyForCloud(casualty)
                    }
                    val sanitized = if (currentUid.isNotBlank() && (base.filedByUid == "guest_field_unit" || base.filedByUid.isBlank())) {
                        base.copy(filedByUid = currentUid)
                    } else {
                        base
                    }
                    firestore.collection("casualties").document(sanitized.id)
                        .set(sanitized.toMap())
                        .addOnSuccessListener { onComplete(true) }
                        .addOnFailureListener { e ->
                            Log.e(TAG, "Failed to upload casualty: ${e.localizedMessage}", e)
                            onComplete(false)
                        }
                } catch (e: Exception) {
                    Log.e(TAG, "Error in uploadCasualty: ${e.localizedMessage}", e)
                    onComplete(false)
                }
            }
        }
    }

    fun burstSync(casualties: List<Casualty>, onComplete: (Int) -> Unit) {
        ensureAuth { success ->
            if (!success) {
                onComplete(0)
                return@ensureAuth
            }
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val currentUid = auth.currentUser?.uid ?: ""
                    val toSync = casualties.filter { it.syncState == SyncState.QUEUED_FOR_SYNC }
                    if (toSync.isEmpty()) {
                        onComplete(0)
                        return@launch
                    }
                    val sanitizedList = toSync.map { cas ->
                        val base = if (!cas.piiRedactionEngine.isNullOrBlank()) {
                            cas
                        } else {
                            HybridTriageAI.shared.sanitizeCasualtyForCloud(cas)
                        }
                        if (currentUid.isNotBlank() && (base.filedByUid == "guest_field_unit" || base.filedByUid.isBlank())) {
                            base.copy(filedByUid = currentUid)
                        } else {
                            base
                        }
                    }
                    val batch = firestore.batch()
                    sanitizedList.forEach { cas ->
                        val docRef = firestore.collection("casualties").document(cas.id)
                        batch.set(docRef, cas.toMap())
                    }
                    batch.commit()
                        .addOnSuccessListener {
                            onComplete(sanitizedList.size)
                        }
                        .addOnFailureListener { e ->
                            Log.e(TAG, "Failed burstSync batch: ${e.localizedMessage}", e)
                            onComplete(0)
                        }
                } catch (e: Exception) {
                    Log.e(TAG, "Error in burstSync: ${e.localizedMessage}", e)
                    onComplete(0)
                }
            }
        }
    }

    fun loadAllCasualtiesFromCloud(
        onError: ((String) -> Unit)? = null,
        onLoaded: (List<Casualty>) -> Unit
    ) {
        ensureAuth { success ->
            if (!success) {
                onError?.invoke("Authentication failed")
                onLoaded(emptyList())
                return@ensureAuth
            }
            try {
                val user = auth.currentUser
                val query = if (user == null || user.isAnonymous) {
                    val uid = user?.uid ?: ""
                    firestore.collection("casualties").whereEqualTo("filedByUid", uid)
                } else {
                    firestore.collection("casualties")
                }
                query.get()
                    .addOnSuccessListener { snapshot ->
                        if (snapshot != null) {
                            val list = snapshot.documents.mapNotNull { doc ->
                                doc.data?.let {
                                    val hasPending = doc.metadata.hasPendingWrites()
                                    Casualty.fromMap(doc.id, it, hasPendingWrites = hasPending)
                                }
                            }
                            onLoaded(list)
                        } else {
                            onLoaded(emptyList())
                        }
                    }
                    .addOnFailureListener { error ->
                        Log.e(TAG, "Failed to load casualties from cloud: ${error.localizedMessage}", error)
                        onError?.invoke("Firestore load error: ${error.localizedMessage}")
                        onLoaded(emptyList())
                    }
            } catch (e: Exception) {
                Log.e(TAG, "Exception loading casualties from cloud: ${e.localizedMessage}", e)
                onError?.invoke("Error loading casualties: ${e.localizedMessage}")
                onLoaded(emptyList())
            }
        }
    }
}

private suspend fun <T> Task<T>.awaitResult(): T = suspendCancellableCoroutine { cont ->
    addOnSuccessListener { cont.resume(it) }
    addOnFailureListener { cont.resumeWithException(it) }
    addOnCanceledListener { cont.cancel() }
}
