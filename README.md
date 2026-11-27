# FieldPulse — Multi-Platform Tactical Emergency Triage (#BuildHybridAI)

[![License](https://img.shields.io/badge/License-Apache%202.0-blue.svg)](LICENSE)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase-AI%20Logic-orange.svg)](https://firebase.google.com/docs/ai-logic)
[![Gemini Nano](https://img.shields.io/badge/On--Device-Gemini%20Nano-4285F4.svg)](https://deepmind.google/technologies/gemini/nano/)
[![Gemini 3.8 Flash](https://img.shields.io/badge/Cloud-Gemini%203.8%20Flash-34A853.svg)](https://deepmind.google/technologies/gemini/)
[![Android 16 API 36](https://img.shields.io/badge/Android-API%2036-green.svg)](https://developer.android.com)

FieldPulse is a multi-platform frontline disaster triage system built for tactical paramedics, emergency search-and-rescue teams, and trauma base hospitals. It combines **on-device Gemini Nano inference** (via Android AICore and Chrome Built-In AI) with **cloud Gemini models** (Gemini 3.8 Flash for deep synthesis, Gemini 3.5 Flash Lite for intake/fallback, dynamically synchronized via **Firebase Remote Config**) through the new unified **Firebase AI Logic** framework (`firebase-ai` on Android and `firebase/ai` on Web).

---

## 1. The Problem

During mass-casualty disasters (earthquakes, structural collapses, hurricanes, active conflict zones):
- **Cellular & Grid Failure**: Infrastructure collapse cuts off cloud connectivity for minutes or days.
- **Latency Equals Fatalities**: In severe arterial bleeding or tension pneumothorax, waiting 1–3 seconds for cloud round-trips delays life-saving interventions.
- **Civilian Privacy & PII Leakage**: Relaying raw dictations with names, phone numbers, and IDs to external cloud endpoints risks privacy breaches during chaos.
- **AI Hallucination Risk in Medicine**: Black-box LLMs cannot be trusted to unilaterally assign disaster triage priorities without strict protocol compliance.

FieldPulse solves these challenges through a **deterministic clinical rule engine powered by hybrid AI**. AI extracts parameters; deterministic START algorithms decide categories; zero civilian PII ever leaves the responder's device unredacted.

---

## 2. Hybrid Architecture: What Runs On-Device vs Cloud

```mermaid
flowchart TD
    A["Frontline Medic Dictation\n(Spoken Voice / Raw Text)"] --> B["On-Device Gemini Nano\n(ONLY_ON_DEVICE)"]
    B -->|Zero-Knowledge Privacy Firewall| C["Sanitized Note\n(Names/Phones/IDs Redacted)"]
    C --> D["On-Device Gemini Nano\n(PREFER_ON_DEVICE)"]
    D -->|Structured JSON Extraction| E["Extracted Triage Fields\n(Age, Ambulatory, Vitals)"]
    
    E --> F{"Are Any Vital Signs\nUnstated / Ambiguous?"}
    F -->|Yes: Missing Vitals| G["Under-Triage Safety Alert\n(Prefilled START Checklist)"]
    G -->|Medic Confirms Bedside Vitals| H["Deterministic START Protocol\n(Rules Decide: Red/Yellow/Green/Black)"]
    F -->|No: Complete Vitals| H
    
    H --> I["Frontline Triage Tag Assigned\n(Immediate Directive Generated)"]
    I --> J["Persistent Offline Cache\n(Firestore persistentLocalCache)"]
    
    J --> K{"Cellular / Satellite\nUplink Available?"}
    K -->|Offline / Severed Grid| L["Queued Locally in Cache\n(Full On-Device Functionality)"]
    K -->|Online / Reconnected| M["Firebase App Check Attestation\n(Play Integrity / reCAPTCHA)"]
    
    M --> N["Cloud Firestore Shared Sync\n(Live 1:1 Shared Schema)"]
    N --> O["Cloud Gemini 3.8 Flash\n(PREFER_IN_CLOUD)"]
    O --> P["Deep Surgical Trauma Synthesis\n(TXA Dosage, Air Evac Priority)"]
    N --> Q["Base Hospital Command Center\n(Live Multi-Responder Web Dashboard)"]
```

### Why Hybrid? Division of Responsibilities

| Operation | Engine Location | Model / Framework | Why This Tier? |
| :--- | :--- | :--- | :--- |
| **PII Redaction Firewall** | **On-Device** | Gemini Nano (`ONLY_ON_DEVICE`) + Regex | **Zero-Knowledge Privacy**: Civilian identifiers (names, numbers, SSNs) are neutralized locally before telemetry ever touches networks or databases. |
| **Rapid Voice Intake** | **On-Device First** | Gemini Nano (`PREFER_ON_DEVICE`) | **Instant Response**: Latency is measured live and shown on each result; works 100% offline with zero cellular connection. |
| **START Protocol Decision** | **Deterministic Local** | Clinical Kotlin/JS Algorithm | **Safety & Determinism**: AI extracts observations, but clinical rules decide the triage color. No AI hallucinations on life-or-death classifications. |
| **Under-Triage Verification** | **Bedside Human** | Responder Confirmation UI | **Patient Safety**: Missing vitals are never assumed normal; explicit human confirmation is mandated before tag generation. |
| **Local Data Storage** | **On-Device** | Persistent Local Cache | **Zero Data Loss**: Casualties are immediately recorded in persistent disk cache, remaining queued until uplink returns. |
| **Deep Trauma Synthesis** | **Cloud First** | Gemini 3.8 Flash (`PREFER_IN_CLOUD`) | **Surgical Reasoning**: Multi-variable trauma pathophysiology, TXA resuscitation protocols, and base hospital routing benefit from large-scale foundation model intelligence. |
| **Multi-Unit Live Mesh** | **Cloud Backend** | Google Cloud Firestore | **Real-Time Coordination**: Instant sync between field paramedics and hospital surgical teams with strict security rules. |

---

## 3. Supported Devices & Platforms

### Android Client (`/android`)
- **OS**: Android 8.0 (API 26) through Android 16 (API 36).
- **Architecture**: ARM64 (`arm64-v8a`).
- **On-Device AI Acceleration**: Google Pixel 8/8 Pro/9/9 Pro, Samsung Galaxy S24/S25 series, and modern ARM64 devices running Android AICore.
- **Offline Fallback**: Automatic graceful fallback to deterministic regex sanitization and rule extraction on non-NPU hardware.

### Web Client (`/web`)
- **Browser**: Google Chrome 128+ (Stable, Beta, Dev, or Canary) on Linux, macOS, or Windows.
- **Hardware Acceleration**: DirectX 12 / Metal / Vulkan GPU or NPU with DirectML/WebGPU support.
- **Flags Required for Chrome Built-in AI**:
  1. `chrome://flags/#prompt-api-for-gemini-nano` $\rightarrow$ **Enabled**
  2. `chrome://flags/#optimization-guide-on-device-model` $\rightarrow$ **Enabled BypassPerfRequirement**
  3. `chrome://components/` $\rightarrow$ Update **Optimization Guide On Device Model** (~1.5 GB local download).

---

## 4. Setup & Build Instructions

### Android App Setup
```bash
# Clone the repository
git clone https://github.com/your-org/fieldpulse.git
cd fieldpulse/android

# Build the debug preview APK using the bundled script
./build.sh
```
The output APK is generated at: `app/build/outputs/apk/debug/app-debug.apk`.

### Web Client Setup
```bash
cd fieldpulse/web

# Install dependencies and start the static HTTP server
npm install
npm run serve
```
Open `http://localhost:5000` in Google Chrome.

### Configuration
1. Open [`web/public/firebase-config.js`](web/public/firebase-config.js).
2. Paste your Firebase project configuration and reCAPTCHA Enterprise site key. Zero secret keys or service account credentials are ever placed in client code.

---

## 5. Firebase App Check Setup (For Competition Judges)

FieldPulse enforces strict Firebase App Check attestation across all operations:

### Web App Check (Localhost Debug Token)
1. On `http://localhost:5000`, open the **AI Logic Engine** tab (`⚙️`).
2. In the **Localhost App Check Debug Token** section, paste the debug token UUID you created in the [Firebase Console](https://console.firebase.google.com/):
   - Navigate to **App Check** $\rightarrow$ **Apps** $\rightarrow$ Click **⋮** $\rightarrow$ **Manage debug tokens** $\rightarrow$ **Add debug token**.
3. Click **Save & Reload**: the token is saved to `localStorage` (`fp_appcheck_debug_token`) and App Check attests as **`VERIFIED`**.
4. On cloud hosts (e.g. `https://fieldpulse-web-948323998513.europe-west1.run.app`), reCAPTCHA Enterprise attestation runs automatically.

### Android App Check
- **Debug / Preview Builds**: The app initializes `DebugAppCheckProviderFactory` and displays the active debug secret token directly on the **AI Engine** screen with a 1-tap **Copy Token** button and live **Re-verify App Check** button (no need to inspect Logcat!). Register this token in Firebase Console under **App Check** $\rightarrow$ **Apps** $\rightarrow$ **⋮** $\rightarrow$ **Manage debug tokens**.
- **Release Builds**: Automatically engages `PlayIntegrityAppCheckProviderFactory` verified against the registered application SHA-256 fingerprint.

---

## 6. Two-Minute Judge Walkthrough

1. **Step 1: Test On-Device AI in Severed Grid Mode (100% Offline)**
   - On the web client or Android app, toggle **"Simulate Severed Grid (Airplane Mode)"** to **ON**.
   - Tap **"Voice Triage Intake"** $\rightarrow$ Click the **"Severe Femoral Bleed"** sample chip.
   - Tap **"Process with Firebase AI Logic"**.
   - **Observe**: Inference completes with latency measured live and shown on each result, labeled with the green **`ON-DEVICE NANO`** pill. Notice that the category is determined by START rules as **`IMMEDIATE` (Red)**.

2. **Step 2: Verify Under-Triage Safety Protocol**
   - In Voice Intake, paste a note with missing vitals:
     ```text
     "Adult male lying near rubble, bleeding laceration on arm, unable to walk."
     ```
   - Tap **"Process with Firebase AI Logic"**.
   - **Observe**: The app does **not** assume normal respiration or pulse. It triggers the **`⚠️ NEEDS CONFIRMATION`** safety banner and opens the START checklist with unstated vitals flagged. The medic must confirm vital signs before saving.

3. **Step 3: Inspect Zero-Knowledge On-Device PII Redaction**
   - In Voice Intake, enter a note with civilian personal data:
     ```text
     "Patient Name: John Doe, phone 555-0199, SSN 123-45-6789, RR 22, alert, open fracture."
     ```
   - Tap **"Process with Firebase AI Logic"**.
   - **Observe**: The casualty record displays **`🛡️ PII REDACTED`**. All names, phone numbers, and IDs are sanitized on-device to `[REDACTED_NAME]`, `[REDACTED_PHONE]`, and `[REDACTED_ID]` before any cloud sync.

4. **Step 4: Reconnection & Deep Cloud Synthesis**
   - Toggle **"Simulate Severed Grid"** to **OFF**.
   - Tap **"Trigger Satellite Burst Synchronization"**: queued records immediately upload to Cloud Firestore.
   - Click on any casualty card $\rightarrow$ Tap **"✨ Consult Cloud Gemini 3.8 Flash"**.
   - **Observe**: Gemini 3.8 Flash generates a deep surgical trauma synthesis (TXA dosage, pathophysiology assessment, medevac air routing) displayed in purple with latency badges.

5. **Step 5: Live Multi-Device Sync**
   - Open the web client and the Android app simultaneously on the same Firebase project.
   - Any casualty triaged or updated on one device updates on the other in real time via Cloud Firestore offline-first synchronization.

---

## 7. Built During the Contest

FieldPulse was architected and built from the ground up for the **#BuildHybridAI** competition:
- **Unified Firebase AI Logic Implementation**: Replaced legacy direct API keys and REST proxies with official modular `firebase-ai` and `firebase/ai` hybrid mode routing (`InferenceMode.PREFER_ON_DEVICE`, `ONLY_ON_DEVICE`, and `PREFER_IN_CLOUD`).
- **Zero-Secret Security Architecture**: No API keys, no server-side LLM proxies, and no private credentials in client source.
- **Safety-First Medical Engineering**: Implemented deterministic START triage protocols, nullable vital sign safety gates, and multi-stage PII filtering.
- **Shared Live Ecosystem**: Full Android Compose and Web PWA client parity backed by Google Cloud Firestore with real-time persistence.

---

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
