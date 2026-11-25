// FieldPulse Web Client - Firebase Configuration & App Check Settings
// Committed, public configuration (no secrets).
//
// TODO: Replace the placeholder values below with your real Web App credentials
// and reCAPTCHA Enterprise site key from the Firebase Console:
// 1. Firebase Console -> Project Settings -> General -> Your apps -> Web app ("FieldPulse Web")
// 2. Firebase Console -> App Check -> Apps -> Register reCAPTCHA Enterprise

export const firebaseConfig = {
  // TODO: Paste your Firebase Web API Key if different
  apiKey: "AIzaSyDy-3pqfPaBIpDTqxBXwM8j2icDyeJgPmA",
  authDomain: "fieldpulse-093d.firebaseapp.com",
  projectId: "fieldpulse-093d",
  storageBucket: "fieldpulse-093d.firebasestorage.app",
  messagingSenderId: "229889303017",
  // TODO: Paste your real Web App ID from Firebase Console (must end in hex digits, e.g. 1:229889303017:web:8a7b6c5d4e3f2a1b)
  appId: "1:229889303017:web:TODO_PASTE_REAL_WEB_APP_ID"
};

// TODO: Paste your reCAPTCHA Enterprise Site Key from Firebase Console -> App Check -> Apps -> reCAPTCHA Enterprise
// Placeholder values starting with "6Ld_fieldpulse" or containing "TODO" will be safely detected
// and bypass App Check initialization with "App Check not configured" status.
export const recaptchaSiteKey = "6Ld_fieldpulse_enterprise_recaptcha_key";
