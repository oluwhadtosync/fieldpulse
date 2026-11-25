# FieldPulse — 3-Minute Demo Video Script (#BuildHybridAI)

**Target Duration**: 3 minutes (180 seconds)  
**Presenter**: Solo presenter or split narration with screen capture of both the Android app and Web Dashboard.  
**Theme**: Tactical Mass-Casualty Disaster Triage with Hybrid On-Device (Gemini Nano) + Cloud (Gemini 2.5 Flash).

---

### Timeline Overview

| Timestamp | Section | Visual Focus | Audio / Narration |
| :--- | :--- | :--- | :--- |
| **0:00 – 0:30** | **The Crisis & Problem** | Aerial footage / simulated disaster rubble; FieldPulse title card | Mass casualty disasters sever communication and power. Seconds count, and privacy is paramount. |
| **0:30 – 1:15** | **Severed Grid: On-Device Nano** | Android phone in Airplane Mode; Voice Intake execution | On-device Gemini Nano voice intake at 28 ms latency; deterministic START protocol categorization. |
| **1:15 – 1:45** | **PII Redaction & Safety Gates** | Zoom on PII shield badge and START confirmation modal | Zero-knowledge on-device redaction of names and phones; under-triage safety gate preventing missed vitals. |
| **1:45 – 2:30** | **Reconnection & Live Mesh Sync** | Split-screen: Android phone + Desktop Web Command Center | Airplane mode off; satellite burst sync queues upload; web dashboard updates live with zero page reloads. |
| **2:30 – 3:00** | **Cloud Gemini 2.5 Flash & Wrap** | Detail sheet: Purple Gemini Flash synthesis card | Deep surgical threat analysis, TXA pharmacotherapy dosing, and App Check security summary. |

---

## Detailed Scene-by-Scene Script

### Scene 1: The Crisis & The Architectural Dilemma (0:00 – 0:30)
- **Visual**: 
  - Start with a dramatic title slide: **FieldPulse: Tactical Disaster Triage with #BuildHybridAI**.
  - Cut to the Android handset running FieldPulse. Show the **"Simulate Severed Grid (Airplane Mode)"** switch.
- **Narrator**:
  > *"When an earthquake or hurricane hits, first responders face a critical dilemma. Cellular networks are down, power is out, and seconds mean the difference between life and death. 
  > You cannot rely on a cloud API call that times out, and you cannot send unredacted civilian health records across compromised networks. 
  > Enter **FieldPulse**—built on Google's new **Firebase AI Logic** framework for true hybrid on-device and cloud intelligence."*

---

### Scene 2: Airplane Mode Active — On-Device Gemini Nano at 28 ms (0:30 – 1:15)
- **Visual**: 
  - Toggle **Airplane Mode ON** on the Android device (and activate the "Simulate Severed Grid" switch in the app).
  - Open the **Engine & Audit** tab: highlight the green chip displaying **`NANO READY`** and nominal latency **`28 ms`**.
  - Tap the floating **Voice Intake** button. Tap the preset dictation:
    `"Zone B, Adult male, severe femoral arterial bleed, tachypnea RR 34, weak pulse, confused."`
  - Tap **"Process with Firebase AI Logic"**.
  - Point the camera at the immediate result appearing instantly on screen.
- **Narrator**:
  > *"Notice we are in complete Airplane Mode—zero internet. We tap Voice Intake and speak the victim's trauma profile. 
  > Watch the bottom of the card: **28 milliseconds**. 
  > Local **Gemini Nano** runs right on the device's NPU using Firebase AI Logic's `PREFER_ON_DEVICE` mode. 
  > Nano extracts the clinical parameters into structured JSON, but notice: **the AI doesn't guess the triage color.** 
  > Our deterministic START protocol algorithm calculates that with a respiratory rate of 34 and arterial bleeding, this patient is strictly **IMMEDIATE (Red)**. 
  > AI extracts; deterministic medical rules decide."*

---

### Scene 3: Zero-Knowledge On-Device PII Redaction & Under-Triage Safety (1:15 – 1:45)
- **Visual**:
  - In Voice Intake, type a note containing sensitive civilian personal information:
    `"Patient name is Sarah Jenkins, phone 555-0199, badge 8412. Compound fracture of tibia, alert."`
  - Process the note: show the generated card bearing the **`🛡️ PII REDACTED`** shield.
  - Open the card: point out that the text stored and displayed is `Patient [REDACTED_NAME], [REDACTED_PHONE], badge [REDACTED_ID]`.
  - Next, submit a note missing vitals (`"Found unconscious female near stairs"`).
  - Show the **`⚠️ NEEDS CONFIRMATION`** amber alert and the prefilled START checklist modal requiring the medic to verify respiration and pulse.
- **Narrator**:
  > *"Next: privacy and clinical safety. 
  > Before any data ever touches storage or potential cloud upload, our dedicated `ONLY_ON_DEVICE` Gemini Nano firewall strips civilian names, phone numbers, and IDs into sanitized tokens. 
  > Furthermore, if an intake note has unstated vital signs, FieldPulse refuses to assume they are normal. It engages our **Under-Triage Safety Gate**, prompting the paramedic to confirm respirations and pulse before locking the record. 
  > Zero leaked PII, zero dangerous assumptions."*

---

### Scene 4: Back Online — Satellite Burst Sync & Live Web Dashboard (1:45 – 2:30)
- **Visual**:
  - Switch to a **split-screen view**:
    - **Left Screen**: Android handset.
    - **Right Screen**: Desktop Chrome displaying the FieldPulse Web Dashboard (`localhost:3000`).
  - Toggle **Airplane Mode OFF**.
  - On Android, tap **"Trigger Satellite Burst Synchronization"**.
  - Watch the casualty cards on the handset flip from `⚡ Queued (Offline)` to `☁️ Synced to Cloud`.
  - Concurrently watch the right screen: the web dashboard updates instantly in real time via Cloud Firestore's `onSnapshot` listener.
- **Narrator**:
  > *"Now, the communication link is restored. We toggle Airplane Mode off. 
  > All local records stored in Firestore's offline `persistentLocalCache` automatically burst-synchronize to the cloud. 
  > Look at the right screen: the base hospital trauma center sees the field casualty roster update **in real time**. 
  > Both the Android client and the Chrome web client share the exact same 1:1 Firestore data schema, verified end-to-end with zero lost packets."*

---

### Scene 5: Cloud Gemini 2.5 Flash Deep Synthesis & Conclusion (2:30 – 3:00)
- **Visual**:
  - On the Web Dashboard or Android handset, tap on the **IMMEDIATE (Red)** casualty card.
  - Tap **"✨ Consult Cloud Gemini 2.5 Flash"**.
  - Show the deep surgical synthesis appearing in the purple card:
    - Pathophysiology threat assessment
    - TXA (Tranexamic Acid) 1g IV resuscitation dosing
    - Air Ambulance Priority 1 routing
  - Zoom into the header showing the green **`PROTECTED`** Firebase App Check chip.
  - End on the summary slide with GitHub repository link.
- **Narrator**:
  > *"With connectivity active, base hospital doctors can escalate the patient to **Cloud Gemini 2.5 Flash** using `PREFER_IN_CLOUD`. 
  > Gemini Flash delivers advanced surgical intelligence: precise TXA dosing, fluid resuscitation strategies, and surgical receiving bay prep. 
  > If connection drops again? It seamlessly falls back to on-device guidelines. 
  > Everything is protected by Firebase App Check and zero hard-coded secrets. 
  > **FieldPulse**: Real on-device hybrid AI when disaster strikes. Thank you."*

---

### Production Checklist for Recording
- [ ] Ensure Chrome desktop flags (`#prompt-api-for-gemini-nano`) are enabled and status shows `NANO READY`.
- [ ] Verify test project has `appCheckStatusChip` displaying green `PROTECTED`.
- [ ] Practice the split-screen layout transition at 1:45.
- [ ] Keep speech paced at ~140 words per minute for clean 3-minute alignment.
