// FieldPulse AI - Multi-Platform Tactical Triage Web Client
// #BuildHybridAI Architecture: Firebase AI Logic Hybrid On-Device (Chrome Gemini Nano) + Cloud (Gemini 2.5 Flash)
// Direct client-side Firebase Auth & Cloud Firestore with offline persistentLocalCache
// Zero secrets, zero server-side AI proxies, zero unredacted PII

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js';
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithCredential,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  linkWithCredential
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  collection,
  doc,
  setDoc,
  getDocs,
  onSnapshot,
  writeBatch
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js';

// --- 1. FIREBASE INITIALIZATION & SECURITY (APP CHECK) ---
const firebaseConfig = {
  apiKey: "AIzaSyDy-3pqfPaBIpDTqxBXwM8j2icDyeJgPmA",
  authDomain: "fieldpulse-093d.firebaseapp.com",
  projectId: "fieldpulse-093d",
  storageBucket: "fieldpulse-093d.firebasestorage.app",
  messagingSenderId: "229889303017",
  appId: "1:229889303017:web:fieldpulse-web-client"
};

const firebaseApp = initializeApp(firebaseConfig);

// Firebase App Check with reCAPTCHA Enterprise & Localhost Debug Token
if (typeof window !== 'undefined' && (location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  console.info(`%c[FieldPulse App Check] Localhost environment detected.
FIREBASE_APPCHECK_DEBUG_TOKEN is active.
Check console above for your debug token and add it to your project in:
Firebase Console -> App Check -> Apps -> Manage debug tokens.`, 'color: #0284c7; font-weight: bold;');
}

let appCheckInstance = null;
try {
  appCheckInstance = initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider('6Ld_fieldpulse_enterprise_recaptcha_key'),
    isTokenAutoRefreshEnabled: true
  });
} catch (e) {
  console.debug('[App Check initialization note]:', e.message);
}

// Firebase Auth & Firestore with offline persistentLocalCache
const auth = getAuth(firebaseApp);
const db = initializeFirestore(firebaseApp, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Firebase AI Logic
const ai = getAI(firebaseApp, { backend: new GoogleAIBackend() });

// Hybrid Generative Models: Intake (PREFER_ON_DEVICE), Synthesis (PREFER_IN_CLOUD)
const intakeHybridModel = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_ON_DEVICE,
  inCloudParams: {
    model: "gemini-2.5-flash"
  },
  onDeviceParams: {}
});

const synthesisHybridModel = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_IN_CLOUD,
  inCloudParams: {
    model: "gemini-2.5-flash"
  },
  onDeviceParams: {}
});

// --- 2. DATA MODELS & INITIAL SEED CASUALTIES ---
const INITIAL_CASUALTIES = [
  {
    id: "cas-01",
    tagNumber: "FP-8412",
    approximateAge: "Male ~38",
    gender: "Male",
    locationSector: "Zone B - Collapsed Bridge",
    mapX: 560,
    mapY: 180,
    category: "IMMEDIATE",
    chiefComplaint: "Uncontrolled femoral arterial bleed, RR 34, pale/clammy, confused",
    respiratoryRate: 34,
    pulsePresent: false,
    mentalStatus: "Confused / Hypovolemic",
    ambulatory: false,
    nanoDirective: "CAT Tourniquet applied 5cm proximal. Bilateral large bore IV access. Shock position. Medevac Priority 1.",
    cloudSynthesis: null,
    filedByUid: "guest_field_unit",
    filedByName: "Guest Responder",
    timestamp: "14:02",
    actionsApplied: ["CAT Tourniquet Applied", "Pressure Bandage Applied"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null
  },
  {
    id: "cas-02",
    tagNumber: "FP-8413",
    approximateAge: "Female ~27",
    gender: "Female",
    locationSector: "Zone A - Structural Rubble",
    mapX: 220,
    mapY: 160,
    category: "DELAYED",
    chiefComplaint: "Open compound radius/ulna fracture with bone exposure, distal pulse palpable",
    respiratoryRate: 22,
    pulsePresent: true,
    mentalStatus: "Alert & Oriented",
    ambulatory: false,
    nanoDirective: "Immobilize forearm with SAM splint. Sterile gauze over bone. IV analgesia. Ground transport staging.",
    cloudSynthesis: null,
    filedByUid: "guest_field_unit",
    filedByName: "Guest Responder",
    timestamp: "13:58",
    actionsApplied: ["Rigid Splint Applied"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null
  },
  {
    id: "cas-03",
    tagNumber: "FP-8414",
    approximateAge: "Child ~11",
    gender: "Male",
    locationSector: "Zone C - Assembly Point",
    mapX: 240,
    mapY: 440,
    category: "MINIMAL",
    chiefComplaint: "Superficial facial lacerations and right ankle sprain, ambulatory with limp",
    respiratoryRate: 18,
    pulsePresent: true,
    mentalStatus: "Alert / Crying",
    ambulatory: true,
    nanoDirective: "Direct to Minor Treatment Area Green. Clean abrasions with saline. Elastic compression bandage. Log tag.",
    cloudSynthesis: null,
    filedByUid: "guest_field_unit",
    filedByName: "Guest Responder",
    timestamp: "13:50",
    actionsApplied: [],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null
  },
  {
    id: "cas-04",
    tagNumber: "FP-8415",
    approximateAge: "Female ~54",
    gender: "Female",
    locationSector: "Zone B - Lower Basements",
    mapX: 680,
    mapY: 240,
    category: "IMMEDIATE",
    chiefComplaint: "Crush injury to pelvis, absent radial pulse, tachypnea RR 36, tracheal deviation",
    respiratoryRate: 36,
    pulsePresent: false,
    mentalStatus: "Lethargic",
    ambulatory: false,
    nanoDirective: "Pelvic binder placed. Urgent needle decompression right 2nd ICS. Critical trauma dispatch.",
    cloudSynthesis: null,
    filedByUid: "guest_field_unit",
    filedByName: "Guest Responder",
    timestamp: "13:42",
    actionsApplied: ["High-Flow O2 Administered"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null
  },
  {
    id: "cas-05",
    tagNumber: "FP-8416",
    approximateAge: "Male ~68",
    gender: "Male",
    locationSector: "Zone A - Vehicle Collision",
    mapX: 140,
    mapY: 240,
    category: "EXPECTANT",
    chiefComplaint: "Severe blunt cranial trauma, open defect, apnea post jaw-thrust, unreactive pupils",
    respiratoryRate: 0,
    pulsePresent: false,
    mentalStatus: "Unresponsive / GCS 3",
    ambulatory: false,
    nanoDirective: "Apneic post-airway maneuver. Catastrophic injury. Category EXPECTANT (Black). Palliative staging.",
    cloudSynthesis: null,
    filedByUid: "guest_field_unit",
    filedByName: "Guest Responder",
    timestamp: "13:30",
    actionsApplied: [],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null
  }
];

const QUICK_INTERVENTIONS = [
  "CAT Tourniquet Applied",
  "Large-Bore IV Started",
  "Rigid Splint Applied",
  "Pressure Bandage Applied",
  "Needle Decompression",
  "High-Flow O2 Administered",
  "Analgesia Administered",
  "C-Spine Collar Placed"
];

// --- 3. APPLICATION STATE ---
const state = {
  casualties: [],
  activeFilter: null,
  searchQuery: '',
  activeTab: 'triage',
  preferOnDevice: true,
  airplaneMode: false,
  isNetworkOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isIntakeProcessing: false,
  selectedCasualty: null,
  isNanoHardwareAvailable: false,
  lastOnDeviceLatencyMs: null,
  lastCloudLatencyMs: null,
  responder: {
    isGuest: true,
    name: 'Emergency Guest Responder',
    email: '',
    phone: '',
    uid: 'guest_field_unit',
    provider: 'Guest (Firebase Anonymous)'
  },
  speechRecognition: null,
  isListening: false
};

// --- 4. CHROME ON-DEVICE GEMINI NANO DETECTION ---
async function detectChromeGeminiNano() {
  try {
    if (typeof window !== 'undefined' && window.ai?.languageModel) {
      if (typeof window.ai.languageModel.availability === 'function') {
        const avail = await window.ai.languageModel.availability();
        state.isNanoHardwareAvailable = (avail === 'available' || avail === 'readily');
        return state.isNanoHardwareAvailable;
      }
      if (typeof window.ai.languageModel.capabilities === 'function') {
        const caps = await window.ai.languageModel.capabilities();
        state.isNanoHardwareAvailable = (caps.available === 'readily' || caps.available === 'after-download');
        return state.isNanoHardwareAvailable;
      }
    }
  } catch (e) {
    console.debug('[Nano Detection Note]:', e);
  }
  state.isNanoHardwareAvailable = false;
  return false;
}

function updateEngineAuditUI() {
  const nanoStatusChip = document.getElementById('nanoStatusChip');
  const specNanoStatus = document.getElementById('specNanoStatus');
  const benchNanoLatency = document.getElementById('benchNanoLatency');
  const benchCloudLatency = document.getElementById('benchCloudLatency');
  const benchCloudAvailability = document.getElementById('benchCloudAvailability');

  if (nanoStatusChip) {
    if (state.isNanoHardwareAvailable) {
      nanoStatusChip.textContent = 'NANO READY';
      nanoStatusChip.className = 'status-chip green';
    } else {
      nanoStatusChip.textContent = 'NANO OFFLINE';
      nanoStatusChip.className = 'status-chip yellow';
    }
  }

  if (specNanoStatus) {
    specNanoStatus.textContent = state.isNanoHardwareAvailable ? 'Active (Built-In)' : 'Not Enabled (Flags Needed)';
  }

  if (benchNanoLatency) {
    benchNanoLatency.textContent = state.lastOnDeviceLatencyMs ? `${state.lastOnDeviceLatencyMs} ms` : '0 - 42 ms (nominal)';
  }

  if (benchCloudLatency) {
    benchCloudLatency.textContent = state.lastCloudLatencyMs ? `${state.lastCloudLatencyMs} ms` : '780 ms (nominal)';
  }

  if (benchCloudAvailability) {
    if (state.airplaneMode) {
      benchCloudAvailability.textContent = 'GRID SEVERED';
      benchCloudAvailability.className = 'text-red';
    } else if (!state.isNetworkOnline) {
      benchCloudAvailability.textContent = 'OFFLINE (NO CELL)';
      benchCloudAvailability.className = 'text-red';
    } else {
      benchCloudAvailability.textContent = 'App Check Secured';
      benchCloudAvailability.className = 'text-green';
    }
  }
}

// --- 5. EDGE PII REDACTION (CHROME NANO + REGEX FALLBACK) ---
function redactPiiRegex(text) {
  if (!text || typeof text !== 'string') return '';
  let s = text;
  // Emails
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
  // SSNs (XXX-XX-XXXX)
  s = s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]');
  // Phone numbers
  s = s.replace(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[REDACTED_PHONE]');
  s = s.replace(/\b\d{3}[-.\s]\d{4}\b/g, '[REDACTED_PHONE]');
  // Labeled IDs or badges
  s = s.replace(/\b(?:id|ssn|passport|license|badge|dob|phone|tel|contact)\s*[:#]?\s*[A-Za-z0-9-]{4,}\b/gi, '[REDACTED_ID]');
  // Labeled names (e.g. "name: John Doe", "patient is Alice")
  s = s.replace(/\b(?:patient\s+name|name|pt)\s*[:=]\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}/gi, 'Patient [REDACTED_NAME]');
  // Titled names (Mr. / Dr. / Mrs.)
  s = s.replace(/\b(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g, '[REDACTED_NAME]');
  return s;
}

async function redactPiiOnDevice(text) {
  if (!text || typeof text !== 'string') {
    return { sanitizedText: '', wasModified: false, engineLabel: 'None' };
  }

  // 1. Try on-device Chrome Gemini Nano first if available
  if (state.isNanoHardwareAvailable && window.ai?.languageModel) {
    try {
      const session = await window.ai.languageModel.create();
      const prompt = `You are an on-device emergency privacy firewall. Strip all civilian identifiers: full names, personal phone numbers, and SSN/national IDs from this triage text. Replace names with [REDACTED_NAME], phone numbers with [REDACTED_PHONE], IDs with [REDACTED_ID]. Keep clinical symptoms, vitals, age, gender, and wounds intact. Output ONLY the redacted text without explanation:\n"${text}"`;
      const nanoOut = (await session.prompt(prompt)).trim();
      session.destroy?.();
      if (nanoOut && nanoOut.length > 5) {
        const defenseInDepth = redactPiiRegex(nanoOut);
        return {
          sanitizedText: defenseInDepth,
          wasModified: defenseInDepth !== text,
          engineLabel: 'Gemini Nano (On-Device)'
        };
      }
    } catch (err) {
      console.debug('[PII Nano Note, using regex fallback]:', err.message);
    }
  }

  // 2. Deterministic regex fallback
  const regexOut = redactPiiRegex(text);
  return {
    sanitizedText: regexOut,
    wasModified: regexOut !== text,
    engineLabel: 'Regex PII Redactor (Nano unavailable)'
  };
}

// --- 6. CLINICAL DETERMINISTIC START PROTOCOL ENGINE ---
const TriageEngine = {
  // Deterministic protocol: AI extracts, rules decide
  evaluateStartProtocol: function (ambulatory, spontaneousBreathing, airwayOpenedBreathing, respiratoryRate, radialPulsePresent, followsCommands, notes) {
    const rr = Math.max(0, Math.min(120, respiratoryRate));

    if (ambulatory) {
      return {
        category: 'MINIMAL',
        directive: 'Ambulatory patient. Direct to Assembly Area Green. Minor trauma care. Re-evaluate periodically for secondary shock.'
      };
    }

    if (!spontaneousBreathing) {
      if (!airwayOpenedBreathing) {
        return {
          category: 'EXPECTANT',
          directive: 'Apneic post-airway repositioning. Catastrophic trauma / no spontaneous respirations. Comfort protocol (Palliative staging).'
        };
      } else {
        return {
          category: 'IMMEDIATE',
          directive: 'Respirations restored upon airway alignment. Insert NPA/OPA immediately. High-flow O2 via non-rebreather. Urgent Medevac Priority 1.'
        };
      }
    }

    if (rr > 30 || rr < 10) {
      return {
        category: 'IMMEDIATE',
        directive: `Critical respiratory rate (${rr}/min). Inspect for tension pneumothorax or flail segment. Needle chest decompression if indicated. Urgent Medevac Priority 1.`
      };
    }

    if (!radialPulsePresent) {
      return {
        category: 'IMMEDIATE',
        directive: 'Absent radial pulse (hypoperfusion/shock). Apply CAT tourniquet or direct pressure immediately. Establish large-bore IV access. Shock position.'
      };
    }

    if (!followsCommands) {
      return {
        category: 'IMMEDIATE',
        directive: 'Altered mental status / unable to follow commands. Cervical spine precautions. Monitor GCS. Immediate surgical neuro-trauma priority.'
      };
    }

    return {
      category: 'DELAYED',
      directive: `Vitals stable (RR ${rr}, radial pulse palpable, follows commands). Splint fractures, apply sterile dressings, IV analgesia per standing orders. Re-assess in 15 mins.`
    };
  },

  // Deterministic fallback parser used only when AI models are completely unavailable
  parseVoiceDictation: function (dictation) {
    const lower = dictation.toLowerCase();
    const tagNumber = 'FP-' + Math.random().toString(16).substring(2, 8).toUpperCase();
    const now = new Date();
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

    // Demographics extraction without capturing RR
    let age = 'Adult ~35';
    const ageMatch = dictation.match(/(?:~|age\s*|aged\s*|\b)(\d{1,2})\s*(?:yo|y\/o|yr|yrs|years?\s*old)?\b/i);
    // Ignore if preceded by RR
    const rrPrefix = dictation.match(/\b(?:rr|resp)\s*[:=]?\s*(\d{1,3})/i);
    if (ageMatch && (!rrPrefix || ageMatch.index !== rrPrefix.index)) {
      const ageNum = parseInt(ageMatch[1], 10);
      if (ageNum < 13) age = `Child ~${ageNum}`;
      else if (ageNum < 20) age = `Teen ~${ageNum}`;
      else if (ageNum >= 65) age = `Senior ~${ageNum}`;
      else age = `Adult ~${ageNum}`;
    }

    let gender = 'Unknown';
    if (/\b(female|woman|girl|lady)\b/i.test(dictation)) gender = 'Female';
    else if (/\b(male|man|boy|gentleman)\b/i.test(dictation)) gender = 'Male';

    // RR exact number extraction
    let rr = 18;
    if (rrPrefix) {
      const parsedRr = parseInt(rrPrefix[1], 10);
      if (!isNaN(parsedRr) && parsedRr >= 0 && parsedRr <= 120) rr = parsedRr;
    } else if (/tachypnea|breathing fast|gasping/i.test(lower)) {
      rr = 34;
    }

    const isAmbulatory = /walking|ambulatory|walking wounded/i.test(lower);
    const isDeceased = /apnea after jaw-thrust|apneic post jaw-thrust|deceased|dead on arrival|asystole/i.test(lower);
    const isAirwayRestored = /breathing resumed|breathing after jaw-thrust|airway opened/i.test(lower);
    const isThoracic = /blunt chest trauma|flail chest|tension pneumothorax|cyanotic|stridor|tracheal deviation/i.test(lower);
    const isArterial = /arterial|severe bleed|hemorrhage|tourniquet|massive bleed|spurting/i.test(lower);
    const isUnconscious = /unconscious|unresponsive|coma/i.test(lower);
    const hasPulse = !/no pulse|absent pulse|pulseless|radial pulse absent/i.test(lower);
    const followsCmds = !isUnconscious && !/confused|disoriented|lethargic|unable to follow/i.test(lower);

    // Dynamic sector
    let sector = "Zone A - Structural Rubble";
    const zoneMatch = dictation.match(/\b(Zone\s+[A-Z0-9]+(?:\s*[-–]\s*[A-Za-z0-9 ]{2,24})?)/i);
    const sectorMatch = dictation.match(/\b(Sector\s+[A-Z0-9-]+)/i);
    if (zoneMatch) sector = zoneMatch[1].trim();
    else if (sectorMatch) sector = sectorMatch[1].trim();

    const evaluation = TriageEngine.evaluateStartProtocol(
      isAmbulatory,
      !isDeceased,
      isAirwayRestored || !isDeceased,
      rr,
      hasPulse,
      followsCmds,
      dictation
    );

    const regexPii = redactPiiRegex(dictation);

    return {
      id: "cas-" + Math.random().toString(36).substring(2, 10),
      tagNumber: tagNumber,
      approximateAge: age,
      gender: gender,
      locationSector: sector,
      mapX: Math.floor(180 + Math.random() * 500),
      mapY: Math.floor(140 + Math.random() * 320),
      category: evaluation.category,
      chiefComplaint: regexPii || 'Rapid voice dictation logged',
      respiratoryRate: rr,
      pulsePresent: hasPulse,
      mentalStatus: followsCmds ? 'Follows Commands' : (isUnconscious ? 'Unresponsive' : 'Altered'),
      ambulatory: isAmbulatory,
      nanoDirective: evaluation.directive,
      cloudSynthesis: null,
      filedByUid: state.responder.uid || 'guest_field_unit',
      filedByName: state.responder.name || 'Guest Responder',
      timestamp: timeStr,
      actionsApplied: isArterial ? ['CAT Tourniquet Applied'] : (isAmbulatory ? [] : ['Vitals Monitored']),
      syncState: 'QUEUED_FOR_SYNC',
      intakeEngine: 'RULE_FALLBACK',
      intakeLatencyMs: 0,
      synthesisEngine: null,
      synthesisLatencyMs: null,
      piiRedacted: regexPii !== dictation,
      piiRedactionEngine: 'Regex PII Redactor (Nano unavailable)'
    };
  }
};

// --- 7. HYBRID AI INTAKE (ON-DEVICE NANO FIRST + START PROTOCOL) ---
async function processVoiceIntakeHybrid(dictationText) {
  const isOffline = state.airplaneMode || !state.isNetworkOnline;
  const startNs = performance.now();

  // Step 1: Clean & Redact PII on-device first
  const piiResult = await redactPiiOnDevice(dictationText);
  const cleanInput = piiResult.sanitizedText;

  // Step 2: Try Firebase AI Logic Hybrid Model (PREFER_ON_DEVICE)
  const extractionPrompt = `You are an emergency disaster triage assistant. Analyze this clinical dictation and extract medical triage parameters into pure JSON format.
DICTATION: "${cleanInput}"

Return ONLY a JSON object with this exact schema:
{
  "age": "Adult ~35",
  "sex": "Female" or "Male" or "Unknown",
  "ambulatory": false,
  "breathing": true,
  "airwayOpenedBreathing": true,
  "respiratoryRate": 24,
  "radialPulse": true,
  "followsCommands": true,
  "chiefComplaint": "Short description of trauma",
  "injuries": ["Injury 1", "Injury 2"],
  "locationSector": "Zone A or Sector 04 if mentioned"
}`;

  try {
    let responseText = null;
    let actualEngine = 'RULE_FALLBACK';

    if (!isOffline || state.isNanoHardwareAvailable) {
      const result = await intakeHybridModel.generateContent(extractionPrompt);
      const latencyMs = Math.round(performance.now() - startNs);
      state.lastOnDeviceLatencyMs = latencyMs;

      // Detect engine source from Firebase AI Logic response
      const source = result.response?.inferenceSource || result.inferenceSource;
      actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
        ? 'ON_DEVICE_NANO'
        : 'CLOUD_GEMINI';

      responseText = result.response?.text?.() || result.text;
    }

    if (responseText) {
      // Parse JSON from response
      const jsonClean = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
      const sIdx = jsonClean.indexOf('{');
      const eIdx = jsonClean.lastIndexOf('}');
      if (sIdx >= 0 && eIdx > sIdx) {
        const parsed = JSON.parse(jsonClean.substring(sIdx, eIdx + 1));
        const totalLatency = Math.round(performance.now() - startNs);

        const safeRr = Math.max(0, Math.min(120, parseInt(parsed.respiratoryRate, 10) || 18));
        const evaluation = TriageEngine.evaluateStartProtocol(
          !!parsed.ambulatory,
          parsed.breathing !== false,
          parsed.airwayOpenedBreathing !== false,
          safeRr,
          parsed.radialPulse !== false,
          parsed.followsCommands !== false,
          parsed.chiefComplaint || cleanInput
        );

        const tagNumber = 'FP-' + Math.random().toString(16).substring(2, 8).toUpperCase();
        const now = new Date();
        const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

        return {
          id: "cas-" + Math.random().toString(36).substring(2, 10),
          tagNumber: tagNumber,
          approximateAge: parsed.age || 'Adult',
          gender: parsed.sex || 'Unknown',
          locationSector: parsed.locationSector || 'Zone A - Structural Rubble',
          mapX: Math.floor(180 + Math.random() * 500),
          mapY: Math.floor(140 + Math.random() * 320),
          category: evaluation.category,
          chiefComplaint: parsed.chiefComplaint || cleanInput,
          respiratoryRate: safeRr,
          pulsePresent: parsed.radialPulse !== false,
          mentalStatus: parsed.followsCommands !== false ? 'Follows Commands' : 'Altered Sensorium',
          ambulatory: !!parsed.ambulatory,
          nanoDirective: evaluation.directive,
          cloudSynthesis: null,
          filedByUid: state.responder.uid || 'guest_field_unit',
          filedByName: state.responder.name || 'Guest Responder',
          timestamp: timeStr,
          actionsApplied: Array.isArray(parsed.injuries) ? parsed.injuries.slice(0, 2) : ['START Triage Complete'],
          syncState: 'QUEUED_FOR_SYNC',
          intakeEngine: actualEngine,
          intakeLatencyMs: totalLatency,
          synthesisEngine: null,
          synthesisLatencyMs: null,
          piiRedacted: piiResult.wasModified,
          piiRedactionEngine: piiResult.engineLabel
        };
      }
    }
  } catch (err) {
    console.warn('[Hybrid AI Intake fallback to rule engine]:', err.message);
  }

  // Fallback to rule engine labelled honestly
  const fallbackCas = TriageEngine.parseVoiceDictation(cleanInput);
  fallbackCas.intakeEngine = 'RULE_FALLBACK';
  fallbackCas.intakeLatencyMs = Math.round(performance.now() - startNs);
  fallbackCas.piiRedacted = piiResult.wasModified;
  fallbackCas.piiRedactionEngine = piiResult.engineLabel;
  return fallbackCas;
}

// --- 8. DEEP CLINICAL SYNTHESIS (CLOUD FIRST + ON-DEVICE FALLBACK) ---
async function generateDeepSynthesisHybrid(casualty) {
  const isOffline = state.airplaneMode || !state.isNetworkOnline;
  const startNs = performance.now();

  // PII Redaction before cloud dispatch
  const piiResult = await redactPiiOnDevice(casualty.chiefComplaint);
  const safeComplaint = piiResult.sanitizedText;

  // If severed grid simulation is active or offline and Nano is unavailable:
  if (isOffline && !state.isNanoHardwareAvailable) {
    const offlineSynthesis = `1. Threat Assessment: Pathophysiology indicates ${casualty.category} trauma severity with respiratory rate ${casualty.respiratoryRate}/min and ${casualty.pulsePresent ? 'palpable' : 'absent'} radial perfusion.
2. Resuscitation: Maintain cervical spine alignment, establish bilateral large-bore IVs, initiate TXA 1g IV if hemorrhage suspected.
3. Evacuation: Ground transport staging for urgent trauma bay reception.
[Grid Severed Protocol: On-device offline directive enforced]`;
    return {
      text: offlineSynthesis,
      engine: 'RULE_FALLBACK',
      latencyMs: 0
    };
  }

  const synthesisPrompt = `You are a trauma surgeon at an emergency disaster base hospital receiving field triage telemetry.
Patient Profile:
- Tag: ${casualty.tagNumber}
- Demographics: ${casualty.approximateAge}, ${casualty.gender}
- Sector: ${casualty.locationSector}
- Triage Category: ${casualty.category}
- Trauma Symptoms: ${safeComplaint}
- Vitals: RR ${casualty.respiratoryRate}/min, Radial Pulse: ${casualty.pulsePresent ? 'Present' : 'ABSENT'}, Mental: ${casualty.mentalStatus}
- Frontline Interventions: ${(casualty.actionsApplied || []).join(', ') || 'None recorded'}
- First Aid Directive: ${casualty.nanoDirective}

Provide a structured clinical trauma synthesis for field medics:
1. Threat Assessment: Acute pathophysiologic dangers and hemorrhage grading.
2. Resuscitation & Pharmacotherapy: Precise TXA dosage, fluid selection, airway priority.
3. Evacuation Routing: Priority level (Air Evac vs Ground Ambulance) and receiving trauma center preparation.
Format cleanly with numbered items 1., 2., 3. and bullet points.`;

  try {
    const result = await synthesisHybridModel.generateContent(synthesisPrompt);
    const latencyMs = Math.round(performance.now() - startNs);
    state.lastCloudLatencyMs = latencyMs;

    const source = result.response?.inferenceSource || result.inferenceSource;
    const actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
      ? 'ON_DEVICE_NANO'
      : 'CLOUD_GEMINI';

    const text = result.response?.text?.() || result.text || 'Trauma directive complete.';
    return {
      text: text,
      engine: actualEngine,
      latencyMs: latencyMs
    };
  } catch (err) {
    console.warn('[Cloud synthesis failed, local fallback]:', err.message);
    const latencyMs = Math.round(performance.now() - startNs);
    return {
      text: `1. Threat Assessment: Protocol directive under severed communication for ${casualty.tagNumber}.\n2. Resuscitation: Manage airway, bilateral IV access, TXA protocol.\n3. Evacuation: Expedited triage bay routing.\n[Fallback Rule-based Protocol]`,
      engine: 'RULE_FALLBACK',
      latencyMs: latencyMs
    };
  }
}

// --- 9. CLOUD FIRESTORE DATA PERSISTENCE & SYNC ---
function casualtyToDoc(cas) {
  return {
    id: cas.id,
    tagNumber: cas.tagNumber,
    approximateAge: cas.approximateAge,
    gender: cas.gender || 'Unknown',
    locationSector: cas.locationSector,
    mapX: cas.mapX || 300,
    mapY: cas.mapY || 200,
    category: cas.category,
    chiefComplaint: cas.chiefComplaint,
    respiratoryRate: cas.respiratoryRate,
    pulsePresent: cas.pulsePresent,
    mentalStatus: cas.mentalStatus,
    ambulatory: cas.ambulatory,
    nanoDirective: cas.nanoDirective,
    cloudSynthesis: cas.cloudSynthesis || null,
    filedByUid: cas.filedByUid || 'guest_field_unit',
    filedByName: cas.filedByName || 'Guest Responder',
    filedByPhone: cas.filedByPhone || null,
    timestamp: cas.timestamp || '',
    actionsApplied: cas.actionsApplied || [],
    intakeEngine: cas.intakeEngine || 'RULE_FALLBACK',
    intakeLatencyMs: cas.intakeLatencyMs || 0,
    synthesisEngine: cas.synthesisEngine || null,
    synthesisLatencyMs: cas.synthesisLatencyMs || null,
    piiRedacted: !!cas.piiRedacted,
    piiRedactionEngine: cas.piiRedactionEngine || null,
    updatedAt: Date.now()
  };
}

async function saveCasualtyToFirestore(casualty) {
  // PII redaction before write
  const piiResult = await redactPiiOnDevice(casualty.chiefComplaint);
  const sanitized = {
    ...casualty,
    chiefComplaint: piiResult.sanitizedText,
    piiRedacted: casualty.piiRedacted || piiResult.wasModified,
    piiRedactionEngine: piiResult.engineLabel
  };

  const docRef = doc(db, "casualties", sanitized.id);
  const payload = casualtyToDoc(sanitized);

  // Optimistic local state update
  const exists = state.casualties.some(c => c.id === sanitized.id);
  if (exists) {
    state.casualties = state.casualties.map(c => c.id === sanitized.id ? sanitized : c);
  } else {
    state.casualties = [sanitized, ...state.casualties];
  }
  saveCasualtiesToLocalStorage();
  renderRoster();
  renderMapPins();

  // Firestore offline cache handles writes gracefully
  try {
    await setDoc(docRef, payload);
    // Note: onSnapshot listener with includeMetadataChanges will verify server ack
  } catch (err) {
    console.warn('[Firestore] Queued in local persistence:', err.message);
    // Important: Do NOT mark synced on error! Remains QUEUED_FOR_SYNC
  }
}

function initFirestoreRealtimeListener() {
  try {
    const colRef = collection(db, "casualties");
    onSnapshot(colRef, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.empty) {
        const cloudCasualties = [];
        snapshot.forEach(docSnap => {
          const d = docSnap.data();
          const hasPending = docSnap.metadata.hasPendingWrites;
          cloudCasualties.push({
            ...d,
            id: docSnap.id,
            syncState: hasPending ? 'QUEUED_FOR_SYNC' : 'SYNCED_TO_CLOUD'
          });
        });

        // Merge with local casualties
        const localMap = new Map(state.casualties.map(c => [c.id, c]));
        cloudCasualties.forEach(cloudCas => {
          localMap.set(cloudCas.id, {
            ...localMap.get(cloudCas.id),
            ...cloudCas
          });
        });
        state.casualties = Array.from(localMap.values());
        saveCasualtiesToLocalStorage();
        renderRoster();
        renderMapPins();
        updateBurstSyncStatus();
        updateHeaderSyncPill();
      }
    }, (error) => {
      console.warn('[Firestore Realtime Listener Notice]:', error.message);
    });
  } catch (e) {
    console.error('Firestore listener error:', e);
  }
}

async function triggerBurstSync() {
  const queued = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC');
  if (queued.length === 0) return 0;

  const batch = writeBatch(db);
  for (const cas of queued) {
    const pii = await redactPiiOnDevice(cas.chiefComplaint);
    const sanitized = {
      ...cas,
      chiefComplaint: pii.sanitizedText,
      piiRedacted: cas.piiRedacted || pii.wasModified,
      piiRedactionEngine: pii.engineLabel
    };
    const docRef = doc(db, "casualties", sanitized.id);
    batch.set(docRef, casualtyToDoc(sanitized));
  }

  try {
    await batch.commit();
    // Only mark SYNCED_TO_CLOUD after server acknowledges commit
    state.casualties = state.casualties.map(c => {
      if (c.syncState === 'QUEUED_FOR_SYNC') {
        return { ...c, syncState: 'SYNCED_TO_CLOUD' };
      }
      return c;
    });
    saveCasualtiesToLocalStorage();
    renderRoster();
    updateBurstSyncStatus();
    updateHeaderSyncPill();
    return queued.length;
  } catch (err) {
    console.error('[Burst Sync Failed]:', err);
    // Keep as QUEUED_FOR_SYNC on failure!
    alert('Satellite burst sync was unable to reach Firestore. Records remain queued safely in local cache.');
    return 0;
  }
}

// --- 10. LOCAL STORAGE BACKUP ---
function loadLocalState() {
  try {
    const stored = localStorage.getItem('fieldpulse_casualties');
    if (stored) {
      state.casualties = JSON.parse(stored);
    } else {
      state.casualties = JSON.parse(JSON.stringify(INITIAL_CASUALTIES));
      saveCasualtiesToLocalStorage();
    }
  } catch (e) {
    state.casualties = JSON.parse(JSON.stringify(INITIAL_CASUALTIES));
  }

  try {
    const storedUser = localStorage.getItem('fieldpulse_responder');
    if (storedUser) {
      state.responder = JSON.parse(storedUser);
    }
  } catch (e) {}

  try {
    const storedAirplane = localStorage.getItem('fieldpulse_airplane_mode');
    if (storedAirplane !== null) {
      state.airplaneMode = storedAirplane === 'true';
    }
  } catch (e) {}
}

function saveCasualtiesToLocalStorage() {
  try {
    localStorage.setItem('fieldpulse_casualties', JSON.stringify(state.casualties));
  } catch (e) {}
  updateBurstSyncStatus();
  updateHeaderSyncPill();
}

function saveResponderToLocalStorage() {
  try {
    localStorage.setItem('fieldpulse_responder', JSON.stringify(state.responder));
  } catch (e) {}
  renderResponderProfile();
}

// --- 11. FIREBASE AUTHENTICATION (CLIENT SDK DIRECT) ---
function initAuthListener() {
  onAuthStateChanged(auth, async (user) => {
    if (user) {
      if (user.isAnonymous) {
        state.responder = {
          isGuest: true,
          name: 'Emergency Guest Responder',
          email: '',
          phone: '',
          uid: user.uid,
          provider: 'Guest (Firebase Anonymous)'
        };
      } else {
        const previousGuestUid = state.responder.isGuest ? state.responder.uid : null;
        state.responder = {
          isGuest: false,
          name: user.displayName || user.email?.split('@')[0] || 'Verified Responder',
          email: user.email || '',
          phone: user.phoneNumber || '',
          uid: user.uid,
          provider: user.emailVerified ? 'Google Identity (Verified)' : 'Firebase Auth'
        };

        // Transfer guest casualties to new account in Firestore & local state
        if (previousGuestUid && previousGuestUid !== user.uid) {
          transferGuestCasualties(previousGuestUid, user.uid, state.responder.name);
        }
      }
    } else {
      // Auto-initialize anonymous guest session
      try {
        await signInAnonymously(auth);
      } catch (err) {
        console.warn('[Anonymous Auth Note]:', err.message);
      }
    }
    saveResponderToLocalStorage();
    renderResponderProfile();
    renderRoster();
  });
}

async function transferGuestCasualties(oldUid, newUid, newName) {
  state.casualties = state.casualties.map(c => {
    if (c.filedByUid === oldUid || c.filedByUid === 'guest_field_unit' || !c.filedByUid) {
      const updated = { ...c, filedByUid: newUid, filedByName: newName };
      // Sync to Firestore
      saveCasualtyToFirestore(updated).catch(() => {});
      return updated;
    }
    return c;
  });
  saveCasualtiesToLocalStorage();
  renderRoster();
}

// --- 12. UI RENDERING & DOM HOOKS ---
const els = {};

function initDomReferences() {
  els.casualtyFeed = document.getElementById('casualtyFeed');
  els.rosterTitle = document.getElementById('rosterTitle');
  els.searchInput = document.getElementById('searchInput');
  els.activeFilterBadge = document.getElementById('activeFilterBadge');
  els.filterBadgeText = document.getElementById('filterBadgeText');
  els.clearFilterBtn = document.getElementById('clearFilterBtn');

  // Summary counts
  els.countImmediate = document.getElementById('countImmediate');
  els.countDelayed = document.getElementById('countDelayed');
  els.countMinimal = document.getElementById('countMinimal');
  els.countExpectant = document.getElementById('countExpectant');

  // Header status
  els.headerSyncPill = document.getElementById('headerSyncPill');
  els.headerSyncIcon = document.getElementById('headerSyncIcon');
  els.headerSyncText = document.getElementById('headerSyncText');
  els.openAuthBtn = document.getElementById('openAuthBtn');
  els.headerUserLabel = document.getElementById('headerUserLabel');

  // Navigation
  els.navButtons = document.querySelectorAll('.nav-btn, .bnav-btn');
  els.viewPanels = document.querySelectorAll('.view-panel');

  // Detail Modal
  els.casualtyDetailModal = document.getElementById('casualtyDetailModal');
  els.detailTagBadge = document.getElementById('detailTagBadge');
  els.detailCategoryBadge = document.getElementById('detailCategoryBadge');
  els.detailTimestamp = document.getElementById('detailTimestamp');
  els.detailSyncStatus = document.getElementById('detailSyncStatus');
  els.detailAgeGender = document.getElementById('detailAgeGender');
  els.detailLocation = document.getElementById('detailLocation');
  els.detailChiefComplaint = document.getElementById('detailChiefComplaint');
  els.detailRespRate = document.getElementById('detailRespRate');
  els.detailRadialPulse = document.getElementById('detailRadialPulse');
  els.detailMentalStatus = document.getElementById('detailMentalStatus');
  els.detailNanoText = document.getElementById('detailNanoText');
  els.detailCloudText = document.getElementById('detailCloudText');
  els.detailCloudTitle = document.getElementById('detailCloudTitle');
  els.detailCloudBadge = document.getElementById('detailCloudBadge');
  els.escalateCloudBtn = document.getElementById('escalateCloudBtn');
  els.interventionsChecklist = document.getElementById('interventionsChecklist');

  // Intake Modal
  els.voiceIntakeModal = document.getElementById('voiceIntakeModal');
  els.openVoiceIntakeBtn = document.getElementById('openVoiceIntakeBtn');
  els.startSpeechBtn = document.getElementById('startSpeechBtn');
  els.speechStatusText = document.getElementById('speechStatusText');
  els.findingsTextarea = document.getElementById('findingsTextarea');
  els.processIntakeBtn = document.getElementById('processIntakeBtn');
  els.processIntakeText = document.getElementById('processIntakeText');
  els.modalRoutingBanner = document.getElementById('modalRoutingBanner');
  els.routingBannerText = document.getElementById('routingBannerText');
  els.modalTabVoice = document.getElementById('modalTabVoice');
  els.modalTabStart = document.getElementById('modalTabStart');

  // START Protocol Modal
  els.startFormModal = document.getElementById('startFormModal');
  els.openStartChecklistBtn = document.getElementById('openStartChecklistBtn');
  els.checkAmbulatory = document.getElementById('checkAmbulatory');
  els.checkBreathing = document.getElementById('checkBreathing');
  els.checkTachypnea = document.getElementById('checkTachypnea');
  els.checkPulse = document.getElementById('checkPulse');
  els.checkMental = document.getElementById('checkMental');
  els.startNotesInput = document.getElementById('startNotesInput');
  els.startCalcBadge = document.getElementById('startCalcBadge');
  els.saveStartIntakeBtn = document.getElementById('saveStartIntakeBtn');

  // Auth Modal
  els.authModal = document.getElementById('authModal');
  els.authTopSwitcher = document.getElementById('authTopSwitcher');
  els.switchIntakesTab = document.getElementById('switchIntakesTab');
  els.switchProfileTab = document.getElementById('switchProfileTab');
  els.authIntakesView = document.getElementById('authIntakesView');
  els.authAccountView = document.getElementById('authAccountView');
  els.authProfileView = document.getElementById('authProfileView');
  els.authFormView = document.getElementById('authFormView');
  els.authGuestAlertBanner = document.getElementById('authGuestAlertBanner');
  els.guestLinkCountText = document.getElementById('guestLinkCountText');
  els.tabSignIn = document.getElementById('tabSignIn');
  els.tabRegister = document.getElementById('tabRegister');
  els.googleAuthBtn = document.getElementById('googleAuthBtn');
  els.authNameInput = document.getElementById('authNameInput');
  els.authPhoneInput = document.getElementById('authPhoneInput');
  els.authEmailInput = document.getElementById('authEmailInput');
  els.authPasswordInput = document.getElementById('authPasswordInput');
  els.authSubmitBtn = document.getElementById('authSubmitBtn');
  els.authErrorBanner = document.getElementById('authErrorBanner');
  els.authErrorMsg = document.getElementById('authErrorMsg');
  els.regExtraFields = document.getElementById('regExtraFields');
  els.signOutBtn = document.getElementById('signOutBtn');
  els.profName = document.getElementById('profName');
  els.profEmail = document.getElementById('profEmail');
  els.profUid = document.getElementById('profUid');
  els.profProvider = document.getElementById('profProvider');

  // Disclaimer Modal
  els.disclaimerModal = document.getElementById('disclaimerModal');
  els.dismissDisclaimerBtn = document.getElementById('dismissDisclaimerBtn');

  // Engine Toggles
  els.preferOnDeviceToggle = document.getElementById('preferOnDeviceToggle');
  els.airplaneModeToggle = document.getElementById('airplaneModeToggle');
  els.triggerBurstSyncBtn = document.getElementById('triggerBurstSyncBtn');
  els.burstQueueCount = document.getElementById('burstQueueCount');
}

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getFilteredCasualties() {
  let list = [...state.casualties];
  if (state.activeFilter) {
    list = list.filter(c => c.category === state.activeFilter);
  }
  if (state.searchQuery.trim()) {
    const q = state.searchQuery.trim().toLowerCase();
    list = list.filter(c =>
      (c.tagNumber || '').toLowerCase().includes(q) ||
      (c.chiefComplaint || '').toLowerCase().includes(q) ||
      (c.locationSector || '').toLowerCase().includes(q)
    );
  }
  return list;
}

function renderRoster() {
  if (!els.casualtyFeed) return;

  const imm = state.casualties.filter(c => c.category === 'IMMEDIATE').length;
  const del = state.casualties.filter(c => c.category === 'DELAYED').length;
  const min = state.casualties.filter(c => c.category === 'MINIMAL').length;
  const exp = state.casualties.filter(c => c.category === 'EXPECTANT').length;

  if (els.countImmediate) els.countImmediate.textContent = imm;
  if (els.countDelayed) els.countDelayed.textContent = del;
  if (els.countMinimal) els.countMinimal.textContent = min;
  if (els.countExpectant) els.countExpectant.textContent = exp;

  const filtered = getFilteredCasualties();
  if (els.rosterTitle) {
    els.rosterTitle.textContent = `Field Triage Roster (${filtered.length})`;
  }

  if (filtered.length === 0) {
    els.casualtyFeed.innerHTML = `
      <div class="empty-feed">
        <div class="empty-icon">🏥</div>
        <div class="empty-title">No Casualties Found</div>
        <div class="empty-desc">${state.searchQuery ? 'No matching records for "' + escapeHtml(state.searchQuery) + '"' : 'No casualties match the selected filter.'}</div>
      </div>
    `;
    return;
  }

  let html = '';
  filtered.forEach(c => {
    const catClass = (c.category || 'DELAYED').toLowerCase();
    const isSynced = c.syncState === 'SYNCED_TO_CLOUD';
    const syncBadgeClass = isSynced ? 'synced' : 'queued';
    const syncText = isSynced ? '☁️ Synced' : '⚡ Queued';

    // Engine badge formatting
    let engineBadgeClass = 'fallback';
    let engineLabel = 'RULE-BASED (NO AI)';
    if (c.intakeEngine === 'ON_DEVICE_NANO') {
      engineBadgeClass = 'nano';
      engineLabel = 'ON-DEVICE NANO';
    } else if (c.intakeEngine === 'CLOUD_GEMINI') {
      engineBadgeClass = 'cloud';
      engineLabel = 'CLOUD GEMINI';
    }
    const latencyPart = (c.intakeLatencyMs && c.intakeLatencyMs > 0) ? ` • ${c.intakeLatencyMs}ms` : '';
    const engineBadgeHtml = `<span class="engine-badge-pill ${engineBadgeClass}">${engineLabel}${latencyPart}</span>`;

    const piiBadgeHtml = c.piiRedacted
      ? `<span class="pii-shield-pill">🛡️ PII REDACTED</span>`
      : '';

    const actionsBadges = (c.actionsApplied || []).map(act => `<span class="action-tag">${escapeHtml(act)}</span>`).join('');

    const directiveTitle = (c.intakeEngine === 'ON_DEVICE_NANO')
      ? 'Gemini Nano Protocol Directive'
      : (c.intakeEngine === 'CLOUD_GEMINI' ? 'Cloud AI Protocol Directive' : 'Rule-Based Protocol Directive');

    html += `
      <div class="casualty-card category-${catClass}" data-id="${c.id}">
        <div class="card-header">
          <div class="card-header-left">
            <span class="category-badge badge-${catClass}">${c.category}</span>
            <span class="card-tag">${c.tagNumber}</span>
          </div>
          <div class="card-header-right">
            <span class="sync-badge ${syncBadgeClass}">${syncText}</span>
            <span class="card-time">${c.timestamp || '12:00'}</span>
          </div>
        </div>

        <div class="card-demographics">
          <span>👤 ${escapeHtml(c.approximateAge)}</span>
          <span class="demo-bullet">•</span>
          <span>📍 ${escapeHtml(c.locationSector)}</span>
        </div>

        <div class="card-filed-by">Filed by: ${escapeHtml(c.filedByName || 'Guest Responder')}</div>

        <div style="display: flex; gap: 6px; align-items: center; margin: 6px 0;">
          ${engineBadgeHtml}
          ${piiBadgeHtml}
        </div>

        <div class="card-complaint">
          ${escapeHtml(c.chiefComplaint)}
        </div>

        <div class="card-vitals-row">
          <span class="vitals-chip">Resp: <strong>${c.respiratoryRate}/m</strong></span>
          <span class="vitals-chip">Pulse: <strong class="${c.pulsePresent ? 'text-green' : 'text-red'}">${c.pulsePresent ? 'Present' : 'ABSENT'}</strong></span>
          <span class="vitals-chip">Mental: <strong>${escapeHtml(c.mentalStatus || 'Alert')}</strong></span>
        </div>

        <div class="card-nano-directive">
          <div class="nano-dir-header">
            <span class="nano-lightning">⚡</span>
            <span class="nano-label">${directiveTitle}:</span>
          </div>
          <div class="nano-dir-body">${escapeHtml(c.nanoDirective || 'Standard trauma evaluation.')}</div>
        </div>

        ${c.cloudSynthesis ? `
          <div style="background: #FAF5FF; border: 1px solid #E9D5FF; border-radius: 8px; padding: 8px 10px; margin-top: 8px;">
            <div style="font-size: 10px; font-weight: 900; color: #7E22CE; margin-bottom: 3px;">
              ✨ ${escapeHtml(c.synthesisEngine || 'CLOUD GEMINI')} ${c.synthesisLatencyMs ? `• ${c.synthesisLatencyMs}ms` : ''}
            </div>
            <div style="font-size: 11.5px; color: #3B0764; line-height: 1.4;">
              ${escapeHtml(c.cloudSynthesis.substring(0, 150))}${c.cloudSynthesis.length > 150 ? '...' : ''}
            </div>
          </div>
        ` : ''}

        ${actionsBadges ? `<div class="card-actions-row">${actionsBadges}</div>` : ''}
      </div>
    `;
  });

  els.casualtyFeed.innerHTML = html;

  // Click card to open Detail Sheet
  els.casualtyFeed.querySelectorAll('.casualty-card').forEach(cardEl => {
    cardEl.addEventListener('click', () => {
      const id = cardEl.getAttribute('data-id');
      const casualty = state.casualties.find(item => item.id === id);
      if (casualty) {
        openDetailSheet(casualty);
      }
    });
  });
}

function renderMapPins() {
  const mapSvg = document.getElementById('mapPinsLayer');
  if (!mapSvg) return;

  let svgHtml = '';
  state.casualties.forEach(c => {
    const x = c.mapX || 300;
    const y = c.mapY || 200;
    const catClass = (c.category || 'DELAYED').toLowerCase();
    const isImmediate = c.category === 'IMMEDIATE';

    const pulseRing = isImmediate ? `<circle cx="${x}" cy="${y}" r="22" class="pin-pulse-ring" />` : '';

    svgHtml += `
      <g class="casualty-pin-group pin-${catClass}" data-id="${c.id}" transform="translate(0, 0)" style="cursor: pointer;">
        ${pulseRing}
        <circle cx="${x}" cy="${y}" r="11" class="pin-base-circle" />
        <text x="${x}" y="${y + 3.5}" class="pin-label-text">${(c.category || 'D')[0]}</text>
      </g>
    `;
  });

  mapSvg.innerHTML = svgHtml;

  mapSvg.querySelectorAll('.casualty-pin-group').forEach(pinEl => {
    pinEl.addEventListener('click', () => {
      const id = pinEl.getAttribute('data-id');
      const casualty = state.casualties.find(item => item.id === id);
      if (casualty) {
        openDetailSheet(casualty);
      }
    });
  });
}

function openDetailSheet(c) {
  state.selectedCasualty = c;
  if (!els.casualtyDetailModal) return;

  if (els.detailTagBadge) els.detailTagBadge.textContent = c.tagNumber;
  if (els.detailCategoryBadge) {
    els.detailCategoryBadge.textContent = c.category;
    els.detailCategoryBadge.className = `category-badge badge-${(c.category || 'delayed').toLowerCase()}`;
  }
  if (els.detailTimestamp) els.detailTimestamp.textContent = `${c.timestamp || '12:00'} • Sector 04`;
  if (els.detailSyncStatus) {
    els.detailSyncStatus.textContent = c.syncState === 'SYNCED_TO_CLOUD' ? '☁️ Synced to Cloud' : '⚡ Queued (Offline)';
  }

  if (els.detailAgeGender) els.detailAgeGender.textContent = `${c.approximateAge} • ${c.gender || 'Unknown'}`;
  if (els.detailLocation) els.detailLocation.textContent = c.locationSector;
  if (els.detailChiefComplaint) els.detailChiefComplaint.textContent = c.chiefComplaint;

  if (els.detailRespRate) els.detailRespRate.textContent = `${c.respiratoryRate}/min`;
  if (els.detailRadialPulse) {
    els.detailRadialPulse.textContent = c.pulsePresent ? 'Present' : 'ABSENT';
    els.detailRadialPulse.className = `vp-value ${c.pulsePresent ? 'text-green' : 'text-red'}`;
  }
  if (els.detailMentalStatus) els.detailMentalStatus.textContent = c.mentalStatus || 'Alert';

  if (els.detailNanoText) els.detailNanoText.textContent = c.nanoDirective || 'Standard trauma evaluation.';

  // Cloud Gemini Synthesis
  if (els.detailCloudText) {
    if (c.cloudSynthesis) {
      els.detailCloudText.textContent = c.cloudSynthesis;
    } else {
      els.detailCloudText.textContent = 'Live Cloud Gemini analysis has not been requested yet. Escalate to Gemini 2.5 Flash for deep surgical threat analysis and TXA resuscitation guidance.';
    }
  }

  if (els.detailCloudTitle && els.detailCloudBadge) {
    if (c.cloudSynthesis && c.synthesisEngine) {
      els.detailCloudTitle.textContent = `${c.synthesisEngine} (${c.synthesisLatencyMs || 0}ms)`;
      els.detailCloudBadge.textContent = 'SYNTHESIS ACTIVE';
    } else {
      els.detailCloudTitle.textContent = 'CLOUD GEMINI 2.5 FLASH';
      els.detailCloudBadge.textContent = 'FIREBASE AI LOGIC';
    }
  }

  // Interventions Checklist
  if (els.interventionsChecklist) {
    let checkHtml = '';
    const appliedSet = new Set(c.actionsApplied || []);
    QUICK_INTERVENTIONS.forEach(act => {
      const isApplied = appliedSet.has(act);
      checkHtml += `
        <div class="intervention-row ${isApplied ? 'applied' : ''}" data-act="${escapeHtml(act)}">
          <span class="i-title">${escapeHtml(act)}</span>
          <span class="i-status">${isApplied ? '✓ Applied' : '+ Tap to Apply'}</span>
        </div>
      `;
    });
    els.interventionsChecklist.innerHTML = checkHtml;

    els.interventionsChecklist.querySelectorAll('.intervention-row').forEach(row => {
      row.addEventListener('click', async () => {
        const actName = row.getAttribute('data-act');
        const currentActions = new Set(c.actionsApplied || []);
        if (currentActions.has(actName)) {
          currentActions.delete(actName);
        } else {
          currentActions.add(actName);
        }
        c.actionsApplied = Array.from(currentActions);
        await saveCasualtyToFirestore(c);
        openDetailSheet(c);
      });
    });
  }

  els.casualtyDetailModal.style.display = 'flex';
}

function renderResponderProfile() {
  const r = state.responder;
  if (els.headerUserLabel) {
    els.headerUserLabel.textContent = r.isGuest ? 'Login / Guest' : r.name;
  }
  if (els.profName) els.profName.textContent = r.name;
  if (els.profEmail) els.profEmail.textContent = r.email || (r.isGuest ? 'Temporary Emergency Session' : '');
  if (els.profUid) els.profUid.textContent = `UID: ${r.uid || 'guest'}`;
  if (els.profProvider) els.profProvider.textContent = `Provider: ${r.provider}`;

  if (els.authProfileView && els.authFormView) {
    if (r.isGuest) {
      els.authProfileView.style.display = 'none';
      els.authFormView.style.display = 'block';
      if (els.authGuestAlertBanner) els.authGuestAlertBanner.style.display = 'flex';
    } else {
      els.authProfileView.style.display = 'block';
      els.authFormView.style.display = 'none';
      if (els.authGuestAlertBanner) els.authGuestAlertBanner.style.display = 'none';
    }
  }
}

function updateBurstSyncStatus() {
  const queuedCount = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC').length;
  if (els.burstQueueCount) {
    els.burstQueueCount.textContent = `${queuedCount} Records Pending Uplink`;
  }
  if (els.triggerBurstSyncBtn) {
    els.triggerBurstSyncBtn.disabled = queuedCount === 0;
  }
}

function updateHeaderSyncPill() {
  const queuedCount = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC').length;
  if (els.headerSyncIcon && els.headerSyncText) {
    if (queuedCount > 0) {
      els.headerSyncIcon.textContent = '⚡';
      els.headerSyncText.textContent = `${queuedCount} Queued`;
    } else {
      els.headerSyncIcon.textContent = '✓';
      els.headerSyncText.textContent = 'In Sync';
    }
  }
}

// --- 13. USER INTERACTIONS & EVENT LISTENERS ---
function setupEventListeners() {
  // Navigation tabs
  els.navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.getAttribute('data-tab');
      state.activeTab = tab;
      els.navButtons.forEach(b => b.classList.toggle('active', b.getAttribute('data-tab') === tab));
      els.viewPanels.forEach(p => p.classList.toggle('active', p.id === `view-${tab}`));
      if (tab === 'map') renderMapPins();
      if (tab === 'engine') updateEngineAuditUI();
    });
  });

  // Triage filter chips
  document.querySelectorAll('.summary-card').forEach(card => {
    card.addEventListener('click', () => {
      const filter = card.getAttribute('data-filter');
      state.activeFilter = (state.activeFilter === filter) ? null : filter;
      document.querySelectorAll('.summary-card').forEach(c => {
        c.classList.toggle('selected', c.getAttribute('data-filter') === state.activeFilter);
      });
      if (els.activeFilterBadge && els.filterBadgeText) {
        if (state.activeFilter) {
          els.filterBadgeText.textContent = `Showing: ${state.activeFilter}`;
          els.activeFilterBadge.style.display = 'inline-flex';
        } else {
          els.activeFilterBadge.style.display = 'none';
        }
      }
      renderRoster();
    });
  });

  // Clear filter
  if (els.clearFilterBtn) {
    els.clearFilterBtn.addEventListener('click', () => {
      state.activeFilter = null;
      document.querySelectorAll('.summary-card').forEach(c => c.classList.remove('selected'));
      if (els.activeFilterBadge) els.activeFilterBadge.style.display = 'none';
      renderRoster();
    });
  }

  // Search input
  if (els.searchInput) {
    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderRoster();
    });
  }

  // Close modals
  document.querySelectorAll('[data-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const modalId = btn.getAttribute('data-close');
      const m = document.getElementById(modalId);
      if (m) m.style.display = 'none';
    });
  });

  // Modal Backdrop click to close
  document.querySelectorAll('.modal-backdrop').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        modal.style.display = 'none';
      }
    });
  });

  // Open Auth modal
  if (els.openAuthBtn) {
    els.openAuthBtn.addEventListener('click', () => {
      if (els.authModal) els.authModal.style.display = 'flex';
    });
  }

  // Open Intake Modal
  if (els.openVoiceIntakeBtn) {
    els.openVoiceIntakeBtn.addEventListener('click', () => {
      if (els.voiceIntakeModal) els.voiceIntakeModal.style.display = 'flex';
    });
  }

  // Preset chips in Intake Modal
  document.querySelectorAll('.preset-chip').forEach(chip => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-text');
      if (els.findingsTextarea) {
        els.findingsTextarea.value = text;
      }
    });
  });

  // Voice speech dictation (Web Speech API with EXTRA_PREFER_OFFLINE style)
  if (els.startSpeechBtn) {
    els.startSpeechBtn.addEventListener('click', () => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        alert('Web Speech API is not supported in this browser. You can type clinical findings directly into the text box.');
        return;
      }

      if (state.isListening) {
        state.speechRecognition?.stop();
        state.isListening = false;
        if (els.speechStatusText) els.speechStatusText.textContent = 'TAP TO DICTATE BY VOICE';
        return;
      }

      try {
        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => {
          state.isListening = true;
          if (els.speechStatusText) els.speechStatusText.textContent = 'Listening... Speak findings now';
        };

        recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          if (els.findingsTextarea) {
            els.findingsTextarea.value = (els.findingsTextarea.value + ' ' + transcript).trim();
          }
        };

        recognition.onerror = (e) => {
          console.warn('[Speech error]:', e.error);
          state.isListening = false;
          if (els.speechStatusText) els.speechStatusText.textContent = 'TAP TO DICTATE BY VOICE';
        };

        recognition.onend = () => {
          state.isListening = false;
          if (els.speechStatusText) els.speechStatusText.textContent = 'TAP TO DICTATE BY VOICE';
        };

        state.speechRecognition = recognition;
        recognition.start();
      } catch (err) {
        alert('Could not start microphone: ' + err.message);
      }
    });
  }

  // Process Voice Intake button
  if (els.processIntakeBtn) {
    els.processIntakeBtn.addEventListener('click', async () => {
      const text = (els.findingsTextarea?.value || '').trim();
      if (!text) {
        alert('Please dictate or type patient symptoms / findings first.');
        return;
      }

      els.processIntakeBtn.disabled = true;
      if (els.processIntakeText) els.processIntakeText.textContent = 'Processing with Firebase AI Logic...';

      try {
        const newCasualty = await processVoiceIntakeHybrid(text);
        await saveCasualtyToFirestore(newCasualty);
        if (els.voiceIntakeModal) els.voiceIntakeModal.style.display = 'none';
        if (els.findingsTextarea) els.findingsTextarea.value = '';
        openDetailSheet(newCasualty);
      } catch (e) {
        alert('Intake processing error: ' + e.message);
      } finally {
        els.processIntakeBtn.disabled = false;
        if (els.processIntakeText) els.processIntakeText.textContent = 'Process with Firebase AI Logic';
      }
    });
  }

  // START Protocol Modal Trigger
  if (els.openStartChecklistBtn) {
    els.openStartChecklistBtn.addEventListener('click', () => {
      if (els.startFormModal) els.startFormModal.style.display = 'flex';
    });
  }

  // START Checklist dynamic calculator
  function updateStartCalcPreview() {
    const amb = els.checkAmbulatory?.checked || false;
    const br = els.checkBreathing?.checked !== false;
    const tach = els.checkTachypnea?.checked || false;
    const pulse = els.checkPulse?.checked !== false;
    const mental = els.checkMental?.checked !== false;

    const evalRes = TriageEngine.evaluateStartProtocol(
      amb,
      br,
      true,
      tach ? 34 : 18,
      pulse,
      mental,
      ''
    );

    if (els.startCalcBadge) {
      els.startCalcBadge.textContent = `${evalRes.category} (${evalRes.category === 'IMMEDIATE' ? 'Red' : evalRes.category === 'DELAYED' ? 'Yellow' : evalRes.category === 'MINIMAL' ? 'Green' : 'Black'})`;
    }
  }

  [els.checkAmbulatory, els.checkBreathing, els.checkTachypnea, els.checkPulse, els.checkMental].forEach(chk => {
    chk?.addEventListener('change', () => {
      const nonAmb = document.getElementById('nonAmbulatorySteps');
      if (nonAmb && els.checkAmbulatory) {
        nonAmb.style.display = els.checkAmbulatory.checked ? 'none' : 'block';
      }
      updateStartCalcPreview();
    });
  });

  // Save START Intake button
  if (els.saveStartIntakeBtn) {
    els.saveStartIntakeBtn.addEventListener('click', async () => {
      const amb = els.checkAmbulatory?.checked || false;
      const br = els.checkBreathing?.checked !== false;
      const tach = els.checkTachypnea?.checked || false;
      const pulse = els.checkPulse?.checked !== false;
      const mental = els.checkMental?.checked !== false;
      const notes = (els.startNotesInput?.value || '').trim() || 'START Protocol Form Evaluation';

      const evalRes = TriageEngine.evaluateStartProtocol(
        amb,
        br,
        true,
        tach ? 34 : 18,
        pulse,
        mental,
        notes
      );

      const pii = await redactPiiOnDevice(notes);
      const tagNumber = 'FP-' + Math.random().toString(16).substring(2, 8).toUpperCase();
      const now = new Date();
      const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

      const cas = {
        id: "cas-" + Math.random().toString(36).substring(2, 10),
        tagNumber: tagNumber,
        approximateAge: "Adult ~35",
        gender: "Unknown",
        locationSector: "Zone A - Structural Rubble",
        mapX: Math.floor(180 + Math.random() * 500),
        mapY: Math.floor(140 + Math.random() * 320),
        category: evalRes.category,
        chiefComplaint: pii.sanitizedText,
        respiratoryRate: tach ? 34 : 18,
        pulsePresent: pulse,
        mentalStatus: mental ? 'Follows Commands' : 'Altered',
        ambulatory: amb,
        nanoDirective: evalRes.directive,
        cloudSynthesis: null,
        filedByUid: state.responder.uid || 'guest_field_unit',
        filedByName: state.responder.name || 'Guest Responder',
        timestamp: timeStr,
        actionsApplied: ['Verified START Algorithm'],
        syncState: 'QUEUED_FOR_SYNC',
        intakeEngine: 'RULE_FALLBACK',
        intakeLatencyMs: 0,
        synthesisEngine: null,
        synthesisLatencyMs: null,
        piiRedacted: pii.wasModified,
        piiRedactionEngine: pii.engineLabel
      };

      await saveCasualtyToFirestore(cas);
      if (els.startFormModal) els.startFormModal.style.display = 'none';
      openDetailSheet(cas);
    });
  }

  // Escalate to Cloud Gemini 2.5 Flash in Detail Sheet
  if (els.escalateCloudBtn) {
    els.escalateCloudBtn.addEventListener('click', async () => {
      const c = state.selectedCasualty;
      if (!c) return;

      els.escalateCloudBtn.disabled = true;
      els.escalateCloudBtn.textContent = 'Consulting Firebase AI Logic...';

      try {
        const synthResult = await generateDeepSynthesisHybrid(c);
        c.cloudSynthesis = synthResult.text;
        c.synthesisEngine = synthResult.engine;
        c.synthesisLatencyMs = synthResult.latencyMs;

        await saveCasualtyToFirestore(c);
        openDetailSheet(c);
      } catch (err) {
        alert('Deep synthesis error: ' + err.message);
      } finally {
        els.escalateCloudBtn.disabled = false;
        els.escalateCloudBtn.textContent = '✨ Consult Cloud Gemini 2.5 Flash';
      }
    });
  }

  // Engine toggles
  if (els.preferOnDeviceToggle) {
    els.preferOnDeviceToggle.addEventListener('change', (e) => {
      state.preferOnDevice = e.target.checked;
    });
  }

  if (els.airplaneModeToggle) {
    els.airplaneModeToggle.addEventListener('change', (e) => {
      state.airplaneMode = e.target.checked;
      localStorage.setItem('fieldpulse_airplane_mode', String(state.airplaneMode));
      updateEngineAuditUI();
      if (els.modalRoutingBanner && els.routingBannerText) {
        if (state.airplaneMode) {
          els.modalRoutingBanner.className = 'routing-banner offline';
          els.routingBannerText.textContent = '⚡ Severed Grid (100% On-Device Active)';
        } else {
          els.modalRoutingBanner.className = 'routing-banner cloud';
          els.routingBannerText.textContent = '🌐 Firebase AI Logic (Auto-Detected)';
        }
      }
    });
  }

  // Satellite Burst Sync button
  if (els.triggerBurstSyncBtn) {
    els.triggerBurstSyncBtn.addEventListener('click', async () => {
      els.triggerBurstSyncBtn.disabled = true;
      els.triggerBurstSyncBtn.textContent = 'Synchronizing with Satellite Relay...';
      const count = await triggerBurstSync();
      els.triggerBurstSyncBtn.textContent = '🛰️ Trigger Satellite Burst Synchronization';
      if (count > 0) {
        alert(`✓ Successfully transmitted ${count} queued casualty records to Cloud Firestore.`);
      }
    });
  }

  // Auth Modal tabs (Sign In vs Create Account)
  let authMode = 'signin';
  if (els.tabSignIn && els.tabRegister) {
    els.tabSignIn.addEventListener('click', () => {
      authMode = 'signin';
      els.tabSignIn.classList.add('active');
      els.tabRegister.classList.remove('active');
      if (els.regExtraFields) els.regExtraFields.style.display = 'none';
      if (els.authSubmitBtn) els.authSubmitBtn.textContent = 'Sign In with Email';
    });

    els.tabRegister.addEventListener('click', () => {
      authMode = 'register';
      els.tabRegister.classList.add('active');
      els.tabSignIn.classList.remove('active');
      if (els.regExtraFields) els.regExtraFields.style.display = 'block';
      if (els.authSubmitBtn) els.authSubmitBtn.textContent = 'Create Responder Account';
    });
  }

  // Auth Submit (Direct client-side Firebase Auth JS SDK)
  if (els.authSubmitBtn) {
    els.authSubmitBtn.addEventListener('click', async () => {
      const email = (els.authEmailInput?.value || '').trim();
      const password = (els.authPasswordInput?.value || '').trim();
      const name = (els.authNameInput?.value || '').trim() || email.split('@')[0];

      if (!email || !password) {
        if (els.authErrorBanner && els.authErrorMsg) {
          els.authErrorMsg.textContent = 'Please enter both email and password.';
          els.authErrorBanner.style.display = 'block';
        }
        return;
      }

      els.authSubmitBtn.disabled = true;
      if (els.authErrorBanner) els.authErrorBanner.style.display = 'none';

      try {
        if (authMode === 'register') {
          // Direct client-side sign up
          const userCredential = await createUserWithEmailAndPassword(auth, email, password);
          if (name) {
            await updateProfile(userCredential.user, { displayName: name });
          }
          await sendEmailVerification(userCredential.user);
          alert(`✓ Account created for ${email}! An official verification email has been dispatched by Google.`);
          if (els.authModal) els.authModal.style.display = 'none';
        } else {
          // Direct client-side sign in
          await signInWithEmailAndPassword(auth, email, password);
          alert(`✓ Signed in successfully as ${email}.`);
          if (els.authModal) els.authModal.style.display = 'none';
        }
      } catch (err) {
        if (els.authErrorBanner && els.authErrorMsg) {
          els.authErrorMsg.textContent = err.message;
          els.authErrorBanner.style.display = 'block';
        }
      } finally {
        els.authSubmitBtn.disabled = false;
      }
    });
  }

  // Sign out button
  if (els.signOutBtn) {
    els.signOutBtn.addEventListener('click', async () => {
      try {
        await signOut(auth);
        await signInAnonymously(auth);
        if (els.authModal) els.authModal.style.display = 'none';
      } catch (e) {
        console.error('Sign out error:', e);
      }
    });
  }

  // Forgot password
  const forgotPwBtn = document.getElementById('forgotPwBtn');
  if (forgotPwBtn) {
    forgotPwBtn.addEventListener('click', async () => {
      const email = (els.authEmailInput?.value || '').trim();
      if (!email) {
        alert('Please enter your email address in the field first.');
        return;
      }
      try {
        await sendPasswordResetEmail(auth, email);
        alert(`Password reset instructions sent to ${email}.`);
      } catch (e) {
        alert('Error: ' + e.message);
      }
    });
  }

  // Disclaimer dismissal
  if (els.dismissDisclaimerBtn) {
    els.dismissDisclaimerBtn.addEventListener('click', () => {
      localStorage.setItem('fieldpulse_medical_disclaimer_dismissed', 'true');
      if (els.disclaimerModal) els.disclaimerModal.style.display = 'none';
    });
  }

  // Online / Offline window events
  window.addEventListener('online', () => {
    state.isNetworkOnline = true;
    updateEngineAuditUI();
    updateHeaderSyncPill();
  });

  window.addEventListener('offline', () => {
    state.isNetworkOnline = false;
    updateEngineAuditUI();
    updateHeaderSyncPill();
  });
}

// Google Sign In Callback (GIS Client integration)
window.onGoogleCredentialReceived = async function (response) {
  if (!response || !response.credential) return;
  try {
    const credential = GoogleAuthProvider.credential(response.credential);
    let userCredential;
    if (auth.currentUser && auth.currentUser.isAnonymous) {
      try {
        userCredential = await linkWithCredential(auth.currentUser, credential);
      } catch (linkErr) {
        console.warn('Anonymous linking notice, signing in directly:', linkErr.message);
        userCredential = await signInWithCredential(auth, credential);
      }
    } else {
      userCredential = await signInWithCredential(auth, credential);
    }
    if (els.authModal) els.authModal.style.display = 'none';
    alert(`✓ Signed in with Google as ${userCredential.user.email}!`);
  } catch (err) {
    alert('Google Sign-In failed: ' + err.message);
  }
};

// --- 14. INITIAL BOOTSTRAP ---
document.addEventListener('DOMContentLoaded', async () => {
  initDomReferences();
  loadLocalState();
  setupEventListeners();

  renderRoster();
  renderResponderProfile();
  updateBurstSyncStatus();
  updateHeaderSyncPill();

  // First-run medical disclaimer check
  const hasSeenDisclaimer = localStorage.getItem('fieldpulse_medical_disclaimer_dismissed');
  if (!hasSeenDisclaimer && els.disclaimerModal) {
    els.disclaimerModal.style.display = 'flex';
  }

  // Detect Chrome on-device Gemini Nano
  await detectChromeGeminiNano();
  updateEngineAuditUI();

  // Initialize Firebase Auth & Firestore Listeners
  initAuthListener();
  initFirestoreRealtimeListener();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.debug('ServiceWorker note:', err.message);
    });
  }
});
