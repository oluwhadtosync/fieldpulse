// FieldPulse AI - Multi-Platform Tactical Triage Web Client
// #BuildHybridAI Architecture: Firebase AI Logic Hybrid On-Device (Chrome Gemini Nano) + Cloud (Gemini 3.8 Flash / 3.5 Flash Lite)
// Direct client-side Firebase Auth & Cloud Firestore with offline persistentLocalCache
// Zero secrets, zero server-side AI proxies, zero unredacted PII

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  getToken
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app-check.js';
import {
  getRemoteConfig,
  fetchAndActivate,
  getString,
  isSupported
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-remote-config.js';
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signInWithCredential,
  GoogleAuthProvider,
  EmailAuthProvider,
  signOut,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  linkWithCredential,
  signInWithPopup,
  linkWithPopup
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
  writeBatch,
  query,
  where
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource
} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js';

// Configuration read from committed, public firebase-config.js (written by Backend helper)
import { firebaseConfig, appCheckSiteKey } from './firebase-config.js';

// --- 1. FIREBASE INITIALIZATION & SECURITY (APP CHECK) ---
const firebaseApp = initializeApp(firebaseConfig);

const isLocalhost = typeof window !== 'undefined' && (
  location.hostname === 'localhost' ||
  location.hostname === '127.0.0.1' ||
  location.hostname === '[::1]'
);

let appCheckInstance = null;
let appCheckStatus = {
  state: 'UNCONFIGURED', // 'VERIFIED' | 'FAILED' | 'UNCONFIGURED'
  reason: '',
  provider: 'None'
};

initAppCheck();

// Helper to display clear on-screen error if App Check fails
function showAppCheckError(msg) {
  console.error('[FieldPulse App Check Error]:', msg);
  const banner = document.getElementById('appCheckErrorBanner');
  const msgEl = document.getElementById('appCheckErrorMessage');
  if (banner && msgEl) {
    msgEl.textContent = msg;
    banner.style.display = 'flex';
  }
}

function updateAppCheckUI() {
  const chip = document.getElementById('appCheckStatusChip');
  const providerText = document.getElementById('appCheckProviderText');
  const detailStatus = document.getElementById('appCheckDetailStatus');
  const instructionsDesc = document.getElementById('appCheckInstructionsDesc');
  const localhostSection = document.getElementById('localhostDebugTokenSection');
  const hostDisplay = document.getElementById('currentHostDisplay');

  if (providerText) providerText.textContent = appCheckStatus.provider;

  if (chip) {
    if (appCheckStatus.state === 'VERIFIED') {
      chip.className = 'status-chip green';
      chip.textContent = 'VERIFIED';
    } else if (appCheckStatus.state === 'FAILED') {
      chip.className = 'status-chip red';
      chip.textContent = 'FAILED';
    } else {
      chip.className = 'status-chip yellow';
      chip.textContent = 'NOT CONFIGURED';
    }
  }

  if (detailStatus) {
    if (appCheckStatus.state === 'VERIFIED') {
      detailStatus.textContent = 'Verified (Attestation Active)';
      detailStatus.className = 'text-green';
    } else if (appCheckStatus.state === 'FAILED') {
      detailStatus.textContent = `Failed: ${appCheckStatus.reason || 'Verification rejected'}`;
      detailStatus.className = 'text-red';
    } else {
      detailStatus.textContent = `Not configured (${appCheckStatus.reason || 'Awaiting credentials'})`;
      detailStatus.className = 'text-amber';
    }
  }

  if (isLocalhost) {
    if (localhostSection) localhostSection.style.display = 'block';
    if (hostDisplay) hostDisplay.textContent = window.location.host;
    if (instructionsDesc) {
      instructionsDesc.innerHTML = `Localhost environment detected on <code>http://${window.location.host}</code>. Register a debug token in Firebase Console &rarr; App Check &rarr; Apps &rarr; Manage debug tokens, then paste it below.`;
    }
  } else {
    if (localhostSection) localhostSection.style.display = 'none';
    if (instructionsDesc) {
      instructionsDesc.innerHTML = `Cloud host detected on <code>https://${window.location.host}</code>. App Check uses reCAPTCHA Enterprise attestation against registered web domains.`;
    }
  }
}

function initAppCheck() {
  if (!appCheckSiteKey || !firebaseConfig?.appId) {
    appCheckStatus.state = 'UNCONFIGURED';
    appCheckStatus.reason = 'Missing Firebase config or App Check site key in firebase-config.js';
    updateAppCheckUI();
    return;
  }

  if (isLocalhost) {
    appCheckStatus.provider = 'Debug Token (Localhost)';
    const storedToken = localStorage.getItem('fp_appcheck_debug_token');

    if (storedToken && storedToken.trim()) {
      self.FIREBASE_APPCHECK_DEBUG_TOKEN = storedToken.trim();
      try {
        appCheckInstance = initializeAppCheck(firebaseApp, {
          provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true
        });

        getToken(appCheckInstance, false)
          .then(() => {
            appCheckStatus.state = 'VERIFIED';
            appCheckStatus.reason = 'Localhost debug token verified successfully';
            updateAppCheckUI();
          })
          .catch((err) => {
            appCheckStatus.state = 'FAILED';
            appCheckStatus.reason = err.message || 'Token verification rejected';
            showAppCheckError(`App Check token verification failed: ${appCheckStatus.reason}`);
            updateAppCheckUI();
          });
      } catch (err) {
        appCheckStatus.state = 'FAILED';
        appCheckStatus.reason = err.message || 'Initialization failed';
        showAppCheckError(`App Check init error: ${appCheckStatus.reason}`);
        updateAppCheckUI();
      }
    } else {
      appCheckStatus.state = 'UNCONFIGURED';
      appCheckStatus.reason = 'No debug token in localStorage. Paste your Firebase debug token below.';
      updateAppCheckUI();
    }
  } else {
    appCheckStatus.provider = 'reCAPTCHA Enterprise';
    try {
      appCheckInstance = initializeAppCheck(firebaseApp, {
        provider: new ReCaptchaEnterpriseProvider(appCheckSiteKey),
        isTokenAutoRefreshEnabled: true
      });

      getToken(appCheckInstance, false)
        .then(() => {
          appCheckStatus.state = 'VERIFIED';
          appCheckStatus.reason = 'reCAPTCHA Enterprise token verified';
          updateAppCheckUI();
        })
        .catch((err) => {
          appCheckStatus.state = 'FAILED';
          appCheckStatus.reason = err.message || 'reCAPTCHA attestation rejected';
          showAppCheckError(`App Check verification failed: ${appCheckStatus.reason}`);
          updateAppCheckUI();
        });
    } catch (e) {
      appCheckStatus.state = 'FAILED';
      appCheckStatus.reason = e.message || 'Initialization error';
      showAppCheckError(`App Check initialization failed: ${appCheckStatus.reason}`);
      updateAppCheckUI();
    }
  }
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

// Firebase Remote Config constants & in-app defaults
const REMOTE_CONFIG_DEFAULTS = {
  cloud_model_synthesis: 'gemini-3.5-flash',
  cloud_model_intake: 'gemini-3.5-flash-lite'
};

let cloudModelSynthesis = 'gemini-3.5-flash';
let cloudModelIntake = 'gemini-3.5-flash-lite';
let remoteConfig = null;
let isRemoteConfigActivated = false;

// Dynamic model handles
let intakeHybridModel = null;
let synthesisHybridModel = null;
let onDeviceOnlyModel = null;
let onDeviceWarmUpModel = null;

let realDownloadPercent = null;

function updateDownloadProgress(pct) {
  if (typeof pct === 'number' && !isNaN(pct)) {
    realDownloadPercent = Math.min(100, Math.max(0, Math.round(pct)));
  } else {
    realDownloadPercent = null;
  }
  if (onDeviceStatus === 'downloading') {
    updateOnDeviceUI();
  }
}

function buildFirebaseAiModels() {
  intakeHybridModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: cloudModelIntake
    },
    onDeviceParams: {}
  });

  synthesisHybridModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_IN_CLOUD,
    inCloudParams: {
      model: cloudModelSynthesis,
      generationConfig: {
        maxOutputTokens: 900,
        thinkingConfig: {
          thinkingBudget: 0
        }
      }
    },
    onDeviceParams: {}
  });

  onDeviceOnlyModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    inCloudParams: {
      model: cloudModelIntake
    },
    onDeviceParams: {
      createOptions: {
        monitor(m) {
          if (m && typeof m.addEventListener === 'function') {
            m.addEventListener('downloadprogress', (e) => {
              if (e.total && e.total > 0 && typeof e.loaded === 'number') {
                updateDownloadProgress((e.loaded / e.total) * 100);
              } else if (typeof e.loaded === 'number' && e.loaded >= 0 && e.loaded <= 1) {
                updateDownloadProgress(e.loaded * 100);
              } else if (typeof e.loaded === 'number' && e.loaded > 1) {
                updateDownloadProgress(e.loaded);
              }
            });
          }
        }
      }
    }
  });

  onDeviceWarmUpModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    inCloudParams: {
      model: cloudModelIntake,
      generationConfig: { maxOutputTokens: 5 }
    },
    onDeviceParams: {}
  });
}

// Build initial models immediately with defaults for offline/first launch
buildFirebaseAiModels();

async function initRemoteConfig() {
  try {
    const supported = await isSupported().catch(() => false);
    if (!supported) {
      console.info('[Remote Config] Not supported in this environment, using in-app defaults.');
      updateRemoteConfigUI();
      return;
    }
    remoteConfig = getRemoteConfig(firebaseApp);
    remoteConfig.defaultConfig = REMOTE_CONFIG_DEFAULTS;
    remoteConfig.settings = {
      minimumFetchIntervalMillis: 3600000 // 1 hour
    };

    const activated = await fetchAndActivate(remoteConfig);
    isRemoteConfigActivated = true;
    console.info('[Remote Config] fetchAndActivate finished (activated=' + activated + ')');
    const synVal = getString(remoteConfig, 'cloud_model_synthesis');
    const intVal = getString(remoteConfig, 'cloud_model_intake');
    if (synVal && synVal.trim()) cloudModelSynthesis = synVal.trim();
    if (intVal && intVal.trim()) cloudModelIntake = intVal.trim();

    buildFirebaseAiModels();
    console.info(`[Remote Config] Active models: synthesis=${cloudModelSynthesis}, intake=${cloudModelIntake}`);
  } catch (err) {
    console.warn('[Remote Config] fetchAndActivate failed, continuing with in-app defaults:', err.message);
  } finally {
    updateRemoteConfigUI();
    updateEngineAuditUI();
  }
}

function updateRemoteConfigUI() {
  const specSyn = document.getElementById('specSynthesisModel');
  const specInt = document.getElementById('specIntakeModel');
  const specSync = document.getElementById('specConfigSync');
  const rcChip = document.getElementById('remoteConfigStatusChip');
  const benchCloudName = document.getElementById('benchCloudModelName');
  const hybridDesc = document.querySelector('#hybridModeLabel + .toggle-desc');

  if (specSyn) specSyn.textContent = cloudModelSynthesis;
  if (specInt) specInt.textContent = cloudModelIntake;
  if (specSync) {
    specSync.textContent = isRemoteConfigActivated ? 'Synchronized (Remote Config)' : 'Active (In-App Defaults)';
  }
  if (rcChip) {
    rcChip.textContent = isRemoteConfigActivated ? 'SYNCHRONIZED' : 'DEFAULT';
    rcChip.className = isRemoteConfigActivated ? 'status-chip green' : 'status-chip blue';
  }
  if (benchCloudName) {
    benchCloudName.textContent = `${cloudModelSynthesis} (Cloud)`;
  }
  if (hybridDesc) {
    hybridDesc.textContent = `Primary triage classification executed on local client. Graceful escalation to Cloud ${cloudModelSynthesis} for surgical synthesis.`;
  }
}

// --- 2. DATA MODELS & INITIAL SEED CASUALTIES ---
// Local-only demonstration data; marked as DEMO DATA and never synced to Firestore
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
    filedByUid: "demo_unit",
    filedByName: "Tactical Demo Unit",
    timestamp: "14:02",
    actionsApplied: ["CAT Tourniquet Applied", "Pressure Bandage Applied"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null,
    isDemoData: true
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
    filedByUid: "demo_unit",
    filedByName: "Tactical Demo Unit",
    timestamp: "13:58",
    actionsApplied: ["Rigid Splint Applied"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null,
    isDemoData: true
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
    filedByUid: "demo_unit",
    filedByName: "Tactical Demo Unit",
    timestamp: "13:50",
    actionsApplied: [],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null,
    isDemoData: true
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
    filedByUid: "demo_unit",
    filedByName: "Tactical Demo Unit",
    timestamp: "13:42",
    actionsApplied: ["High-Flow O2 Administered"],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null,
    isDemoData: true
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
    filedByUid: "demo_unit",
    filedByName: "Tactical Demo Unit",
    timestamp: "13:30",
    actionsApplied: [],
    syncState: "SYNCED_TO_CLOUD",
    intakeEngine: "RULE_FALLBACK",
    intakeLatencyMs: 0,
    synthesisEngine: null,
    synthesisLatencyMs: null,
    piiRedacted: false,
    piiRedactionEngine: null,
    isDemoData: true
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
    uid: '',
    provider: 'Guest (Firebase Anonymous)'
  },
  speechRecognition: null,
  isListening: false
};

// --- 4. ON-DEVICE GEMINI NANO AVAILABILITY PROBE (LanguageModel.availability()) ---
let isOnDeviceAiAvailable = false;
let onDeviceStatus = 'unavailable'; // 'available' | 'downloadable' | 'downloading' | 'unavailable'
let onDeviceStatusDetail = 'Checking on-device LanguageModel availability...';
let isModelWarmingUp = false;

async function warmUpOnDeviceModel() {
  if (isModelWarmingUp) return;
  isModelWarmingUp = true;
  onDeviceStatusDetail = 'Warming up on-device model…';
  updateOnDeviceUI();
  try {
    // Run one warm-up ONLY_ON_DEVICE call ("ok", max 5 tokens) in the background so model is loaded
    await onDeviceWarmUpModel.generateContent('ok');
    console.info('[On-Device AI] Model warm-up completed in background.');
  } catch (err) {
    console.debug('[On-Device AI] Model warm-up ping notice:', err.message);
  } finally {
    isModelWarmingUp = false;
    onDeviceStatusDetail = 'Gemini Nano is available on-device';
    updateOnDeviceUI();
  }
}

async function probeOnDeviceSilently() {
  try {
    if (typeof window === 'undefined') return;
    const lm = typeof LanguageModel !== 'undefined' ? LanguageModel : null;
    if (!lm || typeof lm.availability !== 'function') {
      onDeviceStatus = 'unavailable';
      onDeviceStatusDetail = 'LanguageModel API not exposed on this platform';
      isOnDeviceAiAvailable = false;
      state.isNanoHardwareAvailable = false;
      updateOnDeviceUI();
      return;
    }

    const avail = await lm.availability();
    if (avail === 'available') {
      onDeviceStatus = 'available';
      onDeviceStatusDetail = 'Gemini Nano is available on-device';
      isOnDeviceAiAvailable = true;
      state.isNanoHardwareAvailable = true;
      updateOnDeviceUI();
      updateEngineAuditUI();
      warmUpOnDeviceModel();
      return;
    } else if (avail === 'downloadable') {
      onDeviceStatus = 'downloadable';
      onDeviceStatusDetail = 'Gemini Nano is downloadable (click Enable to trigger model download)';
      isOnDeviceAiAvailable = false;
      state.isNanoHardwareAvailable = false;
    } else if (avail === 'downloading') {
      onDeviceStatus = 'downloading';
      onDeviceStatusDetail = 'Downloading Gemini Nano…';
      isOnDeviceAiAvailable = false;
      state.isNanoHardwareAvailable = false;
    } else {
      onDeviceStatus = 'unavailable';
      onDeviceStatusDetail = 'Gemini Nano is unavailable on this device';
      isOnDeviceAiAvailable = false;
      state.isNanoHardwareAvailable = false;
    }
  } catch (err) {
    onDeviceStatus = 'unavailable';
    onDeviceStatusDetail = `Availability probe: ${err.message || 'unavailable'}`;
    isOnDeviceAiAvailable = false;
    state.isNanoHardwareAvailable = false;
  }
  updateOnDeviceUI();
  updateEngineAuditUI();
}

function updateOnDeviceUI() {
  const nanoStatusChip = document.getElementById('nanoStatusChip');
  const specNanoStatus = document.getElementById('specNanoStatus');
  const specNanoDetail = document.getElementById('specNanoDetail');
  const btn = document.getElementById('enableOnDeviceAiBtn');
  const statusText = document.getElementById('onDeviceStatusText');

  if (nanoStatusChip) {
    if (onDeviceStatus === 'available') {
      nanoStatusChip.className = 'status-chip green';
      nanoStatusChip.textContent = 'AVAILABLE';
    } else if (onDeviceStatus === 'downloading') {
      nanoStatusChip.className = 'status-chip blue';
      nanoStatusChip.textContent = (realDownloadPercent !== null && realDownloadPercent >= 0)
        ? `DOWNLOADING ${realDownloadPercent}%`
        : 'DOWNLOADING';
    } else if (onDeviceStatus === 'downloadable') {
      nanoStatusChip.className = 'status-chip yellow';
      nanoStatusChip.textContent = 'DOWNLOADABLE';
    } else {
      nanoStatusChip.className = 'status-chip red';
      nanoStatusChip.textContent = 'UNAVAILABLE';
    }
  }

  if (specNanoStatus) {
    specNanoStatus.textContent = (onDeviceStatus === 'available' || state.isNanoHardwareAvailable)
      ? 'Active (Built-In Gemini Nano)'
      : 'Inactive';
  }

  if (specNanoDetail) {
    if (isModelWarmingUp) {
      specNanoDetail.textContent = 'WARMING UP';
    } else if (onDeviceStatus === 'downloading') {
      specNanoDetail.textContent = (realDownloadPercent !== null && realDownloadPercent >= 0)
        ? `DOWNLOADING ${realDownloadPercent}%`
        : 'DOWNLOADING';
    } else {
      specNanoDetail.textContent = onDeviceStatus.toUpperCase();
    }
  }

  if (statusText) {
    if (isModelWarmingUp) {
      statusText.textContent = 'Warming up on-device model…';
    } else if (onDeviceStatus === 'downloading') {
      statusText.textContent = (realDownloadPercent !== null && realDownloadPercent >= 0)
        ? `Gemini Nano model download in progress (${realDownloadPercent}%)...`
        : 'Downloading Gemini Nano…';
    } else {
      statusText.textContent = onDeviceStatusDetail;
    }
  }

  if (btn) {
    if (isModelWarmingUp) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Warming up on-device model…';
      btn.className = 'btn btn-secondary btn-block';
    } else if (onDeviceStatus === 'available') {
      btn.disabled = false;
      btn.innerHTML = '✓ On-Device AI Active (Re-probe)';
      btn.className = 'btn btn-secondary btn-block';
    } else if (onDeviceStatus === 'downloading') {
      btn.disabled = true;
      btn.innerHTML = (realDownloadPercent !== null && realDownloadPercent >= 0)
        ? `<span class="spinner"></span> Downloading Gemini Nano… ${realDownloadPercent}%`
        : '<span class="spinner"></span> Downloading Gemini Nano…';
      btn.className = 'btn btn-primary btn-block';
    } else if (onDeviceStatus === 'downloadable') {
      btn.disabled = false;
      btn.innerHTML = '⬇️ Enable On-Device AI (Download Model)';
      btn.className = 'btn btn-primary btn-block';
    } else {
      btn.disabled = false;
      btn.innerHTML = '⚡ Enable On-Device AI';
      btn.className = 'btn btn-primary btn-block';
    }
  }

  // Update instant intake summary badge
  const summaryBadge = document.getElementById('intakeEngineSummaryBadge');
  if (summaryBadge) {
    if (onDeviceStatus === 'available' || state.isNanoHardwareAvailable) {
      summaryBadge.textContent = '⚡ Gemini Nano On-Device';
      summaryBadge.className = 'latency-tag green';
    } else {
      summaryBadge.textContent = '☁️ Firebase AI Logic (Cloud Hybrid)';
      summaryBadge.className = 'latency-tag';
    }
  }
}

async function triggerOnDeviceDownload() {
  onDeviceStatus = 'downloading';
  realDownloadPercent = null;
  onDeviceStatusDetail = 'Downloading Gemini Nano…';
  updateOnDeviceUI();

  // Polling loop to re-check availability while it downloads
  const pollTimer = setInterval(async () => {
    try {
      const lm = typeof LanguageModel !== 'undefined' ? LanguageModel : null;
      if (lm && typeof lm.availability === 'function') {
        const curAvail = await lm.availability();
        if (curAvail === 'available') {
          clearInterval(pollTimer);
          realDownloadPercent = 100;
          onDeviceStatus = 'available';
          onDeviceStatusDetail = 'Gemini Nano is available on-device';
          isOnDeviceAiAvailable = true;
          state.isNanoHardwareAvailable = true;
          updateOnDeviceUI();
          updateEngineAuditUI();
          warmUpOnDeviceModel();
        } else if (curAvail === 'downloading') {
          onDeviceStatus = 'downloading';
          updateOnDeviceUI();
        }
      }
    } catch (_) {}
  }, 1000);

  try {
    // Trigger download only through Firebase AI Logic ONLY_ON_DEVICE model (user gesture)
    await onDeviceOnlyModel.generateContent('ping');
    clearInterval(pollTimer);
    realDownloadPercent = 100;
    // When it finishes, re-check availability and switch chip to AVAILABLE without reload
    const lm = typeof LanguageModel !== 'undefined' ? LanguageModel : null;
    const finalAvail = lm && typeof lm.availability === 'function' ? await lm.availability() : 'available';
    if (finalAvail === 'available') {
      onDeviceStatus = 'available';
      onDeviceStatusDetail = 'Gemini Nano is available on-device';
      isOnDeviceAiAvailable = true;
      state.isNanoHardwareAvailable = true;
      updateOnDeviceUI();
      updateEngineAuditUI();
      warmUpOnDeviceModel();
    } else {
      onDeviceStatus = finalAvail;
      onDeviceStatusDetail = `Gemini Nano status: ${finalAvail}`;
      isOnDeviceAiAvailable = false;
      state.isNanoHardwareAvailable = false;
      updateOnDeviceUI();
      updateEngineAuditUI();
    }
  } catch (err) {
    clearInterval(pollTimer);
    // Re-check availability in case model download completed or is still underway
    try {
      const lm = typeof LanguageModel !== 'undefined' ? LanguageModel : null;
      if (lm && typeof lm.availability === 'function') {
        const curAvail = await lm.availability();
        if (curAvail === 'available') {
          realDownloadPercent = 100;
          onDeviceStatus = 'available';
          onDeviceStatusDetail = 'Gemini Nano is available on-device';
          isOnDeviceAiAvailable = true;
          state.isNanoHardwareAvailable = true;
          updateOnDeviceUI();
          updateEngineAuditUI();
          warmUpOnDeviceModel();
          return;
        } else if (curAvail === 'downloadable') {
          realDownloadPercent = null;
          onDeviceStatus = 'downloadable';
          onDeviceStatusDetail = 'Gemini Nano is downloadable (click Enable to retry)';
          isOnDeviceAiAvailable = false;
          state.isNanoHardwareAvailable = false;
          updateOnDeviceUI();
          updateEngineAuditUI();
          return;
        }
      }
    } catch (_) {}

    console.warn('[On-Device AI Trigger]:', err.message);
    realDownloadPercent = null;
    onDeviceStatus = 'unavailable';
    onDeviceStatusDetail = `Status: ${err.message || 'On-device model unavailable'}`;
    isOnDeviceAiAvailable = false;
    state.isNanoHardwareAvailable = false;
    updateOnDeviceUI();
    updateEngineAuditUI();
  }
}

function updateEngineAuditUI() {
  const specNanoStatus = document.getElementById('specNanoStatus');
  const benchNanoLatency = document.getElementById('benchNanoLatency');
  const benchCloudLatency = document.getElementById('benchCloudLatency');
  const benchCloudAvailability = document.getElementById('benchCloudAvailability');

  if (specNanoStatus) {
    specNanoStatus.textContent = state.isNanoHardwareAvailable ? 'Active (Built-In Nano)' : 'Inactive';
  }

  if (benchNanoLatency) {
    benchNanoLatency.textContent = state.lastOnDeviceLatencyMs ? `${state.lastOnDeviceLatencyMs} ms` : 'Measured per call';
  }

  if (benchCloudLatency) {
    benchCloudLatency.textContent = state.lastCloudLatencyMs ? `${state.lastCloudLatencyMs} ms` : 'Measured per call';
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

  updateRemoteConfigUI();
}

// --- 5. EDGE PII REDACTION (FIREBASE AI ONLY_ON_DEVICE + REGEX FALLBACK) ---
function redactPiiRegex(text) {
  if (!text || typeof text !== 'string') return '';
  let s = text;
  // Emails
  s = s.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
  // SSNs (XXX-XX-XXXX)
  s = s.replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[REDACTED_ID]');
  // Phone numbers (international or local >= 7 digits with separators)
  s = s.replace(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[REDACTED_PHONE]');
  s = s.replace(/\b\d{3}[-.\s]\d{4}\b/g, '[REDACTED_PHONE]');
  // Explicit labeled IDs or badges (requires separator : or # AND at least one digit in the value,
  // so "identified" and "contact with debris" survive without false positives)
  s = s.replace(/\b(?:id|ssn|passport|license|badge|dob|phone|tel|contact)\s*[:#]\s*(?=[A-Za-z0-9-]*\d)[A-Za-z0-9-]{3,}\b/gi, '[REDACTED_ID]');
  // Explicit labeled names (case-sensitive to avoid matching lowercase clinical terms; bare 'pt' dropped)
  s = s.replace(/\b(?:patient\s+name|Patient\s+Name|Patient\s+name|name|Name)\s*[:=]\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2}\b/g, 'Patient [REDACTED_NAME]');
  // Titled names (Mr. / Dr. / Mrs.)
  s = s.replace(/\b(?:Mr\.?|Mrs\.?|Ms\.?|Miss|Dr\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\b/g, '[REDACTED_NAME]');
  return s;
}

function extractNumbers(text) {
  if (!text) return [];
  const matches = text.match(/\b\d+\b/g);
  return matches || [];
}

function isValidNanoRedaction(rawText, nanoOutput) {
  if (!nanoOutput || typeof nanoOutput !== 'string') return false;
  const trimmed = nanoOutput.trim();
  if (!trimmed) return false;
  if (trimmed.length > (rawText.length * 1.5)) return false;
  // Non-PII numbers from input must not be altered/mutated
  const expectedNumbers = extractNumbers(redactPiiRegex(rawText));
  const actualNumbers = extractNumbers(trimmed);
  if (expectedNumbers.length !== actualNumbers.length) return false;
  for (let i = 0; i < expectedNumbers.length; i++) {
    if (expectedNumbers[i] !== actualNumbers[i]) return false;
  }
  return true;
}

async function redactPiiOnDevice(text) {
  if (!text || typeof text !== 'string') {
    return { sanitizedText: '', wasModified: false, engineLabel: 'Regex PII Redactor' };
  }
  const cleanInput = text.trim();
  if (!cleanInput) {
    return { sanitizedText: '', wasModified: false, engineLabel: 'Regex PII Redactor' };
  }

  // 1. Try on-device Gemini Nano via Firebase AI Logic ONLY_ON_DEVICE model first
  if (state.isNanoHardwareAvailable || isOnDeviceAiAvailable) {
    try {
      const prompt = `Remove any personally identifiable information (person names, phone numbers, email addresses, SSNs, badge/ID numbers, street addresses) from this medical triage note by replacing them with [REDACTED]. Keep all clinical symptoms, vitals, age, sex, and injury details unchanged. Return ONLY the sanitized text.\n\nText: "${cleanInput}"`;
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Nano redaction timeout')), 3000)
      );
      const callPromise = onDeviceOnlyModel.generateContent(prompt);
      const result = await Promise.race([callPromise, timeoutPromise]);
      const nanoOut = (result.response?.text?.() || result.text || '').trim();

      if (isValidNanoRedaction(cleanInput, nanoOut)) {
        const defenseInDepth = redactPiiRegex(nanoOut);
        return {
          sanitizedText: defenseInDepth,
          wasModified: defenseInDepth !== cleanInput,
          engineLabel: 'Gemini Nano (On-Device)'
        };
      } else {
        console.warn('[PII Redaction] Nano redaction output rejected (empty, >1.5x length, or mutated numbers); falling back to regex.');
      }
    } catch (err) {
      console.debug('[PII Redaction] On-device Nano unavailable or timed out:', err.message);
    }
  }

  // 2. Deterministic regex fallback
  const regexOut = redactPiiRegex(cleanInput);
  return {
    sanitizedText: regexOut,
    wasModified: regexOut !== cleanInput,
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
  parseVoiceDictation: function (dictation, sectorOverride = null) {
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
    let sector = sectorOverride || "Zone A - Structural Rubble";
    if (!sectorOverride) {
      const zoneMatch = dictation.match(/\b(Zone\s+[A-Z0-9]+(?:\s*[-–]\s*[A-Za-z0-9 ]{2,24})?)/i);
      const sectorMatch = dictation.match(/\b(Sector\s+[A-Z0-9-]+)/i);
      if (zoneMatch) sector = zoneMatch[1].trim();
      else if (sectorMatch) sector = sectorMatch[1].trim();
    }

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
      filedByUid: auth.currentUser ? auth.currentUser.uid : (state.responder.uid || ''),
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
async function processVoiceIntakeHybrid(dictationText, sectorOverride = null) {
  const isOffline = state.airplaneMode || !state.isNetworkOnline;
  const startNs = performance.now();

  // Step 1: Clean & Redact PII on-device first
  const piiResult = await redactPiiOnDevice(dictationText);
  const cleanInput = piiResult.sanitizedText.trim() || 'Adult patient, rapid intake recorded';

  // Step 2: Use Firebase AI Logic Model
  // When offline, use onDeviceOnlyModel if available; otherwise rule fallback.
  // When online, use intakeHybridModel (PREFER_ON_DEVICE).
  const extractionPrompt = `Extract casualty triage fields from the responder note and return ONLY valid JSON with no markdown or commentary.
Schema:
{
  "age": "Adult ~35",
  "sex": "Female" or "Male" or "Unknown",
  "ambulatory": false,
  "breathing": true, false, or null if unstated,
  "airwayOpenedBreathing": true, false, or null if unstated,
  "respiratoryRate": integer (0 if apneic, or null if unstated/unknown),
  "radialPulse": true, false, or null if unstated,
  "followsCommands": true, false, or null if unstated,
  "chiefComplaint": "Short description of trauma without personal names/phones/IDs",
  "injuries": ["Injury 1", "Injury 2"],
  "locationSector": "Zone A or Sector 04 if mentioned"
}

Responder note: "${cleanInput}"`;

  try {
    let responseText = null;
    let actualEngine = 'RULE_FALLBACK';

    if (isOffline) {
      if (state.isNanoHardwareAvailable || isOnDeviceAiAvailable) {
        try {
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('On-device intake timeout')), 20000)
          );
          const result = await Promise.race([
            onDeviceOnlyModel.generateContent(extractionPrompt),
            timeoutPromise
          ]);
          const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
          state.lastOnDeviceLatencyMs = latencyMs;
          const source = result.response?.inferenceSource || result.inferenceSource;
          actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
            ? 'ON_DEVICE_NANO'
            : (source === InferenceSource.IN_CLOUD || source === 'in_cloud')
              ? 'CLOUD_GEMINI'
              : 'UNKNOWN';
          responseText = result.response?.text?.() || result.text;
        } catch (offlineAiErr) {
          console.warn('[Offline on-device intake failed, falling back to rule engine]:', offlineAiErr.message);
          responseText = null;
          actualEngine = 'RULE_FALLBACK';
        }
      }
    } else {
      const result = await intakeHybridModel.generateContent(extractionPrompt);
      const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
      const source = result.response?.inferenceSource || result.inferenceSource;
      actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
        ? 'ON_DEVICE_NANO'
        : (source === InferenceSource.IN_CLOUD || source === 'in_cloud')
          ? 'CLOUD_GEMINI'
          : 'UNKNOWN';
      if (actualEngine === 'ON_DEVICE_NANO') {
        state.lastOnDeviceLatencyMs = latencyMs;
      } else {
        state.lastCloudLatencyMs = latencyMs;
      }
      responseText = result.response?.text?.() || result.text;
    }

    if (responseText) {
      const jsonClean = responseText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const sIdx = jsonClean.indexOf('{');
      const eIdx = jsonClean.lastIndexOf('}');
      if (sIdx >= 0 && eIdx > sIdx) {
        const parsed = JSON.parse(jsonClean.substring(sIdx, eIdx + 1));
        const totalLatency = Math.max(1, Math.round(performance.now() - startNs));

        // Check for missing vital signs (under-triage safety)
        const hasMissingVitals = (
          parsed.breathing === null || parsed.breathing === undefined ||
          (parsed.breathing === false && (parsed.airwayOpenedBreathing === null || parsed.airwayOpenedBreathing === undefined)) ||
          (parsed.breathing === true && (parsed.respiratoryRate === null || parsed.respiratoryRate === undefined || isNaN(parseInt(parsed.respiratoryRate, 10)))) ||
          parsed.radialPulse === null || parsed.radialPulse === undefined ||
          parsed.followsCommands === null || parsed.followsCommands === undefined
        );

        const missingList = [];
        if (parsed.breathing === null || parsed.breathing === undefined) missingList.push('breathing');
        if (parsed.breathing === false && (parsed.airwayOpenedBreathing === null || parsed.airwayOpenedBreathing === undefined)) missingList.push('airwayOpenedBreathing');
        if (parsed.breathing === true && (parsed.respiratoryRate === null || parsed.respiratoryRate === undefined || isNaN(parseInt(parsed.respiratoryRate, 10)))) missingList.push('respiratoryRate');
        if (parsed.radialPulse === null || parsed.radialPulse === undefined) missingList.push('radialPulse');
        if (parsed.followsCommands === null || parsed.followsCommands === undefined) missingList.push('followsCommands');

        const parsedRr = (parsed.respiratoryRate !== null && parsed.respiratoryRate !== undefined && !isNaN(parseInt(parsed.respiratoryRate, 10)))
          ? Math.max(0, Math.min(120, parseInt(parsed.respiratoryRate, 10)))
          : 18;

        const evaluation = TriageEngine.evaluateStartProtocol(
          !!parsed.ambulatory,
          parsed.breathing !== false,
          parsed.airwayOpenedBreathing !== false,
          parsedRr,
          parsed.radialPulse !== false,
          parsed.followsCommands !== false,
          parsed.chiefComplaint || cleanInput
        );

        const tagNumber = 'FP-' + Math.random().toString(16).substring(2, 8).toUpperCase();
        const now = new Date();
        const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

        const mentalStatus = (parsed.breathing === false && parsed.airwayOpenedBreathing === false)
          ? 'Apneic / Unresponsive'
          : (parsed.ambulatory
              ? 'Alert & Walking'
              : (parsed.followsCommands === false
                  ? 'Altered / Disoriented'
                  : (parsed.followsCommands === true ? 'Follows Commands' : 'Pending Confirmation')));

        const casualty = {
          id: "cas-" + Math.random().toString(36).substring(2, 10),
          tagNumber: tagNumber,
          approximateAge: parsed.age || 'Adult',
          gender: parsed.sex || 'Unknown',
          locationSector: sectorOverride || parsed.locationSector || 'Zone A - Structural Rubble',
          mapX: Math.floor(180 + Math.random() * 500),
          mapY: Math.floor(140 + Math.random() * 320),
          category: evaluation.category,
          chiefComplaint: parsed.chiefComplaint || cleanInput,
          respiratoryRate: parsedRr,
          pulsePresent: parsed.radialPulse !== false,
          mentalStatus: mentalStatus,
          ambulatory: !!parsed.ambulatory,
          nanoDirective: evaluation.directive,
          cloudSynthesis: null,
          filedByUid: auth.currentUser ? auth.currentUser.uid : (state.responder.uid || ''),
          filedByName: state.responder.name || 'Guest Responder',
          timestamp: timeStr,
          actionsApplied: Array.isArray(parsed.injuries) && parsed.injuries.length > 0
            ? ['Hybrid AI Intake + START', ...parsed.injuries.slice(0, 2)]
            : ['Hybrid AI Intake + START'],
          syncState: 'QUEUED_FOR_SYNC',
          intakeEngine: actualEngine,
          intakeLatencyMs: totalLatency,
          synthesisEngine: null,
          synthesisLatencyMs: null,
          piiRedacted: piiResult.wasModified,
          piiRedactionEngine: piiResult.engineLabel,
          needsConfirmation: hasMissingVitals
        };

        return {
          casualty,
          extractedFields: parsed,
          hasMissingVitals,
          missingVitals: missingList
        };
      }
    }
  } catch (err) {
    console.warn('[Hybrid AI Intake fallback to rule engine]:', err.message);
  }

  // Fallback to rule engine labelled honestly
  const fallbackCas = TriageEngine.parseVoiceDictation(cleanInput, sectorOverride);
  fallbackCas.intakeEngine = 'RULE_FALLBACK';
  fallbackCas.intakeLatencyMs = Math.max(1, Math.round(performance.now() - startNs));
  fallbackCas.piiRedacted = piiResult.wasModified;
  fallbackCas.piiRedactionEngine = piiResult.engineLabel;
  fallbackCas.needsConfirmation = false;
  return {
    casualty: fallbackCas,
    extractedFields: null,
    hasMissingVitals: false,
    missingVitals: []
  };
}

// --- 8. DEEP CLINICAL SYNTHESIS (CLOUD FIRST + ON-DEVICE FALLBACK) ---
async function generateDeepSynthesisHybrid(casualty) {
  const isOffline = state.airplaneMode || !state.isNetworkOnline;
  const startNs = performance.now();

  // Redaction runs once: skip if already set on casualty
  let safeComplaint = casualty.chiefComplaint;
  let piiEngine = casualty.piiRedactionEngine;
  if (!casualty.piiRedactionEngine) {
    const piiResult = await redactPiiOnDevice(casualty.chiefComplaint);
    safeComplaint = piiResult.sanitizedText;
    piiEngine = piiResult.engineLabel;
  }

  const synthesisPrompt = `You are a trauma surgeon at an emergency disaster base hospital receiving field triage telemetry.
Patient Profile (PII redacted):
- Tag: ${casualty.tagNumber}
- Demographics: ${casualty.approximateAge}, ${casualty.gender}
- Sector: ${casualty.locationSector}
- Triage Category: ${casualty.category}
- Trauma Symptoms / Chief Complaint: ${safeComplaint}
- Vitals: RR ${casualty.respiratoryRate}/min, Radial Pulse: ${casualty.pulsePresent ? 'Present' : 'ABSENT'}, Mental: ${casualty.mentalStatus}
- Frontline Interventions: ${(casualty.actionsApplied || []).join(', ') || 'None recorded'}
- First Aid Directive: ${casualty.nanoDirective}

Provide an actionable, structured clinical trauma synthesis for field paramedics:
1. Threat Assessment: Acute pathophysiologic dangers and hemorrhage grading.
2. Resuscitation & Pharmacotherapy: Precise TXA dosage, fluid selection, airway priority.
3. Evacuation Routing: Priority level (Air Evac vs Ground Ambulance) and receiving trauma center preparation.
Keep it strictly focused and tailored to this specific patient under 250 words.
Formatting rule: Do NOT use markdown, asterisks or # (no ** or * or #). Use clean numbered lists 1., 2., 3. and bullet points with • symbol.`;

  // If severed grid simulation is active or offline:
  if (isOffline) {
    if (state.isNanoHardwareAvailable || isOnDeviceAiAvailable) {
      try {
        const timeoutPromise = new Promise((_, reject) =>
          setTimeout(() => reject(new Error('On-device synthesis timeout')), 5000)
        );
        const result = await Promise.race([
          onDeviceOnlyModel.generateContent(synthesisPrompt),
          timeoutPromise
        ]);
        const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
        state.lastOnDeviceLatencyMs = latencyMs;
        const source = result.response?.inferenceSource || result.inferenceSource;
        const actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
          ? 'ON_DEVICE_NANO'
          : (source === InferenceSource.IN_CLOUD || source === 'in_cloud')
            ? 'CLOUD_GEMINI'
            : 'UNKNOWN';
        const text = result.response?.text?.() || result.text || 'Trauma directive complete.';
        return {
          text,
          engine: actualEngine,
          latencyMs
        };
      } catch (err) {
        console.warn('[Offline on-device synthesis failed, local rule fallback]:', err.message);
      }
    }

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

  try {
    const result = await synthesisHybridModel.generateContent(synthesisPrompt);
    const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
    state.lastCloudLatencyMs = latencyMs;

    const source = result.response?.inferenceSource || result.inferenceSource;
    const actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
      ? 'ON_DEVICE_NANO'
      : (source === InferenceSource.IN_CLOUD || source === 'in_cloud')
        ? 'CLOUD_GEMINI'
        : 'UNKNOWN';

    const text = result.response?.text?.() || result.text || 'Trauma directive complete.';
    return {
      text: text,
      engine: actualEngine,
      latencyMs: latencyMs
    };
  } catch (err) {
    console.warn('[Cloud synthesis failed, trying intake model fallback]:', err.message);
    try {
      if (cloudModelSynthesis !== cloudModelIntake && intakeHybridModel) {
        const fallbackResult = await intakeHybridModel.generateContent(synthesisPrompt);
        const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
        state.lastCloudLatencyMs = latencyMs;
        const source = fallbackResult.response?.inferenceSource || fallbackResult.inferenceSource;
        const actualEngine = (source === InferenceSource.ON_DEVICE || source === 'on_device')
          ? 'ON_DEVICE_NANO'
          : (source === InferenceSource.IN_CLOUD || source === 'in_cloud')
            ? 'CLOUD_GEMINI'
            : 'UNKNOWN';
        const text = fallbackResult.response?.text?.() || fallbackResult.text || 'Trauma directive complete.';
        return {
          text: text,
          engine: actualEngine,
          latencyMs: latencyMs
        };
      }
    } catch (fallbackErr) {
      console.warn('[Fallback synthesis failed]:', fallbackErr.message);
    }
    const latencyMs = Math.max(1, Math.round(performance.now() - startNs));
    return {
      text: `1. Threat Assessment: Protocol directive under severed communication for ${casualty.tagNumber}.\n2. Resuscitation: Manage airway, bilateral IV access, TXA protocol.\n3. Evacuation: Expedited triage bay routing.\n[Fallback Rule-based Protocol]`,
      engine: 'RULE_FALLBACK',
      latencyMs: latencyMs
    };
  }
}

// --- 9. CLOUD FIRESTORE DATA PERSISTENCE & SYNC ---
let authReadyPromise = null;

function ensureAuthReady() {
  if (auth.currentUser) return Promise.resolve(auth.currentUser);
  if (!authReadyPromise) {
    authReadyPromise = new Promise((resolve) => {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        if (user) {
          unsubscribe();
          authReadyPromise = null;
          resolve(user);
        }
      });
      // If no auth session exists, trigger anonymous sign in
      signInAnonymously(auth).catch(err => {
        console.warn('[Anonymous Auth Init Notice]:', err.message);
      });
    });
  }
  return authReadyPromise;
}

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
    respiratoryRate: typeof cas.respiratoryRate === 'number' ? cas.respiratoryRate : 18,
    pulsePresent: cas.pulsePresent !== false,
    mentalStatus: cas.mentalStatus || 'Alert',
    ambulatory: !!cas.ambulatory,
    nanoDirective: cas.nanoDirective || '',
    cloudSynthesis: cas.cloudSynthesis || null,
    filedByUid: cas.filedByUid || (auth.currentUser ? auth.currentUser.uid : ''),
    filedByName: cas.filedByName || 'Guest Responder',
    filedByPhone: cas.filedByPhone || null,
    timestamp: cas.timestamp || '',
    actionsApplied: Array.isArray(cas.actionsApplied) ? cas.actionsApplied : [],
    intakeEngine: cas.intakeEngine || 'RULE_FALLBACK',
    intakeLatencyMs: typeof cas.intakeLatencyMs === 'number' ? cas.intakeLatencyMs : 0,
    synthesisEngine: cas.synthesisEngine || null,
    synthesisLatencyMs: typeof cas.synthesisLatencyMs === 'number' ? cas.synthesisLatencyMs : null,
    piiRedacted: !!cas.piiRedacted,
    piiRedactionEngine: cas.piiRedactionEngine || null,
    needsConfirmation: !!cas.needsConfirmation,
    updatedAt: Date.now()
  };
}

async function saveCasualtyToFirestore(casualty) {
  // Demo records are local-only and must never be uploaded
  if (casualty.isDemoData) {
    state.casualties = state.casualties.map(c => c.id === casualty.id ? casualty : c);
    saveCasualtiesToLocalStorage();
    renderRoster();
    console.info('[Firestore] Saved demo record locally:', casualty.id);
    return;
  }

  // Ensure authenticated session is ready before attempting save
  const user = await ensureAuthReady();
  let sanitized = { ...casualty, filedByUid: user.uid };

  // Redaction runs once: skip if already set on casualty
  if (!sanitized.piiRedactionEngine) {
    const piiResult = await redactPiiOnDevice(sanitized.chiefComplaint);
    sanitized = {
      ...sanitized,
      chiefComplaint: piiResult.sanitizedText,
      piiRedacted: sanitized.piiRedacted || piiResult.wasModified,
      piiRedactionEngine: piiResult.engineLabel
    };
  }

  const docRef = doc(db, "casualties", sanitized.id);
  const payload = casualtyToDoc(sanitized);

  // Optimistic local state update
  sanitized.syncState = 'QUEUED_FOR_SYNC';
  sanitized.saveError = null;

  const exists = state.casualties.some(c => c.id === sanitized.id);
  if (exists) {
    state.casualties = state.casualties.map(c => c.id === sanitized.id ? sanitized : c);
  } else {
    state.casualties = [sanitized, ...state.casualties];
  }
  saveCasualtiesToLocalStorage();
  renderRoster();
  renderMapPins();

  const isOffline = state.airplaneMode || !navigator.onLine || !state.isNetworkOnline;
  if (isOffline) {
    // Offline / severed grid: queue in Firestore persistentLocalCache
    setDoc(docRef, payload).catch(err => {
      console.warn('[Offline Queue in Local Cache]:', err.message);
    });
    return;
  }

  try {
    await setDoc(docRef, payload);
    sanitized.syncState = 'SYNCED_TO_CLOUD';
    sanitized.saveError = null;
    state.casualties = state.casualties.map(c => c.id === sanitized.id ? sanitized : c);
    saveCasualtiesToLocalStorage();
    renderRoster();
  } catch (err) {
    const isPermissionError = err.code === 'permission-denied' ||
                              err.code === 'unauthenticated' ||
                              err.code === 'invalid-argument' ||
                              (err.message && err.message.toLowerCase().includes('permission'));

    if (isPermissionError) {
      console.error('[Firestore Permission / Rule Rejection]:', err);
      sanitized.syncState = 'FAILED';
      sanitized.saveError = err.code ? `Not saved: ${err.code}` : `Not saved: ${err.message}`;
    } else {
      console.warn('[Firestore Offline/Cache Fallback]:', err.message);
      sanitized.syncState = 'QUEUED_FOR_SYNC';
    }
    state.casualties = state.casualties.map(c => c.id === sanitized.id ? sanitized : c);
    saveCasualtiesToLocalStorage();
    renderRoster();
  }
}

let firestoreUnsubscribe = null;

function subscribeToFirestore(user) {
  if (firestoreUnsubscribe) {
    firestoreUnsubscribe();
    firestoreUnsubscribe = null;
  }
  if (!user) return;

  try {
    let q;
    if (user.isAnonymous) {
      console.info(`[Firestore] Anonymous guest user ${user.uid}: listening to owned casualties only (filedByUid == ${user.uid}).`);
      q = query(collection(db, "casualties"), where("filedByUid", "==", user.uid));
    } else {
      console.info(`[Firestore] Verified responder ${user.email || user.uid}: listening to full casualties collection.`);
      q = collection(db, "casualties");
    }

    firestoreUnsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      if (!snapshot.empty) {
        const cloudCasualties = [];
        snapshot.forEach(docSnap => {
          const d = docSnap.data();
          const hasPending = docSnap.metadata.hasPendingWrites;
          cloudCasualties.push({
            ...d,
            id: docSnap.id,
            needsConfirmation: !!d.needsConfirmation,
            syncState: hasPending ? 'QUEUED_FOR_SYNC' : 'SYNCED_TO_CLOUD'
          });
        });

        // Merge with local casualties, preserving demo records and local edits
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
  const queued = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC' && !c.isDemoData);
  if (queued.length === 0) return 0;

  const user = await ensureAuthReady();
  const batch = writeBatch(db);
  for (const cas of queued) {
    let piiText = cas.chiefComplaint;
    let piiMod = cas.piiRedacted;
    let piiEng = cas.piiRedactionEngine;
    if (!cas.piiRedactionEngine) {
      const pii = await redactPiiOnDevice(cas.chiefComplaint);
      piiText = pii.sanitizedText;
      piiMod = pii.wasModified;
      piiEng = pii.engineLabel;
    }
    const sanitized = {
      ...cas,
      filedByUid: user.uid,
      chiefComplaint: piiText,
      piiRedacted: piiMod,
      piiRedactionEngine: piiEng
    };
    const docRef = doc(db, "casualties", sanitized.id);
    batch.set(docRef, casualtyToDoc(sanitized));
  }

  const isOffline = state.airplaneMode || !state.isNetworkOnline;
  if (isOffline) {
    // Offline / Severed Grid: Do not await batch.commit() forever.
    // Call batch.commit() without blocking, keep records QUEUED_FOR_SYNC,
    // and let onSnapshot hasPendingWrites flip them to SYNCED_TO_CLOUD when connection returns.
    batch.commit().catch(err => {
      console.warn('[Offline Burst Sync batch queued in persistentLocalCache]:', err.message);
    });
    alert(`⚡ Offline mode: ${queued.length} records safely queued in persistent local cache. Cloud sync will automatically resume when uplink reconnects.`);
    return queued.length;
  }

  try {
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Uplink timeout')), 8000)
    );
    await Promise.race([batch.commit(), timeoutPromise]);

    state.casualties = state.casualties.map(c => {
      if (c.syncState === 'QUEUED_FOR_SYNC' && !c.isDemoData) {
        return { ...c, syncState: 'SYNCED_TO_CLOUD', saveError: null };
      }
      return c;
    });
    saveCasualtiesToLocalStorage();
    renderRoster();
    updateBurstSyncStatus();
    updateHeaderSyncPill();
    return queued.length;
  } catch (err) {
    console.warn('[Burst Sync Network Delay / Timeout]:', err.message);
    // Keep as QUEUED_FOR_SYNC on network failure; persistentLocalCache holds writes
    alert('Uplink delay: records remain safely queued in offline cache and will sync automatically upon reconnection.');
    return queued.length;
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
        state.responder = {
          isGuest: false,
          name: user.displayName || user.email?.split('@')[0] || 'Verified Responder',
          email: user.email || '',
          phone: user.phoneNumber || '',
          uid: user.uid,
          provider: user.emailVerified ? 'Google Identity (Verified)' : 'Firebase Auth'
        };
      }
      // Re-subscribe to Firestore with appropriate access filters (anonymous vs verified)
      subscribeToFirestore(user);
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

// --- 12. UI RENDERING & DOM HOOKS ---
const els = {};

function initDomReferences() {
  els.casualtyFeed = document.getElementById('casualtyFeed');
  els.rosterTitle = document.getElementById('rosterTitle');
  els.searchInput = document.getElementById('rosterSearchInput');
  els.clearSearchBtn = document.getElementById('clearSearchBtn');
  els.activeFilterBadge = document.getElementById('activeFilterBadge');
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
  els.detailSheetModal = document.getElementById('detailSheetModal');
  els.casualtyDetailModal = els.detailSheetModal; // Backwards-compatible alias
  els.detailCategoryBadge = document.getElementById('detailCategoryBadge');
  els.detailTagNumber = document.getElementById('detailTagNumber');
  els.detailTagBadge = els.detailTagNumber; // Backwards-compatible alias
  els.detailDemographics = document.getElementById('detailDemographics');
  els.detailAgeGender = els.detailDemographics; // Backwards-compatible alias
  els.detailFiledBy = document.getElementById('detailFiledBy');
  els.detailComplaintText = document.getElementById('detailComplaintText');
  els.detailChiefComplaint = els.detailComplaintText; // Backwards-compatible alias
  els.vitalRrValue = document.getElementById('vitalRrValue');
  els.detailRespRate = els.vitalRrValue; // Backwards-compatible alias
  els.vitalPulseValue = document.getElementById('vitalPulseValue');
  els.detailRadialPulse = els.vitalPulseValue; // Backwards-compatible alias
  els.vitalMentalValue = document.getElementById('vitalMentalValue');
  els.detailMentalStatus = els.vitalMentalValue; // Backwards-compatible alias
  els.detailNanoTitle = document.getElementById('detailNanoTitle');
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
  els.openStartChecklistBtn = document.getElementById('openStartFormBtn');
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

    let syncBadgeHtml = '';
    if (c.isDemoData) {
      syncBadgeHtml = '<span class="demo-tag">DEMO DATA</span>';
    } else if (c.saveError) {
      syncBadgeHtml = `<span class="sync-pill failed-pill">${escapeHtml(c.saveError)}</span>`;
    } else if (c.syncState === 'SYNCED_TO_CLOUD') {
      syncBadgeHtml = '<span class="sync-badge synced">☁️ Synced</span>';
    } else {
      syncBadgeHtml = '<span class="sync-badge queued">⚡ Queued</span>';
    }

    // Engine badge formatting
    let engineBadgeClass = 'fallback';
    let engineLabel = 'RULE-BASED (NO AI)';
    if (c.intakeEngine === 'ON_DEVICE_NANO') {
      engineBadgeClass = 'nano';
      engineLabel = 'ON-DEVICE NANO';
    } else if (c.intakeEngine === 'CLOUD_GEMINI') {
      engineBadgeClass = 'cloud';
      engineLabel = 'CLOUD GEMINI';
    } else if (c.intakeEngine === 'UNKNOWN') {
      engineBadgeClass = 'unknown';
      engineLabel = 'UNKNOWN';
    }
    const latencyPart = (c.intakeLatencyMs && c.intakeLatencyMs > 0) ? ` • ${c.intakeLatencyMs}ms` : '';
    const engineBadgeHtml = `<span class="engine-badge-pill ${engineBadgeClass}">${engineLabel}${latencyPart}</span>`;

    const piiBadgeHtml = c.piiRedacted
      ? `<span class="pii-shield-pill">🛡️ PII REDACTED</span>`
      : '';

    const needsConfirmHtml = c.needsConfirmation
      ? `<span class="badge-needs-confirm-pill">⚠️ NEEDS CONFIRMATION</span>`
      : '';

    const actionsBadges = (c.actionsApplied || []).map(act => `<span class="action-tag">${escapeHtml(act)}</span>`).join('');

    const directiveTitle = (c.intakeEngine === 'ON_DEVICE_NANO')
      ? 'Gemini Nano Protocol Directive'
      : (c.intakeEngine === 'CLOUD_GEMINI' ? 'Cloud AI Protocol Directive' : (c.intakeEngine === 'UNKNOWN' ? 'Unknown Engine Protocol Directive' : 'Rule-Based Protocol Directive'));

    html += `
      <div class="casualty-card category-${catClass}" data-id="${c.id}">
        <div class="card-header">
          <div class="card-header-left">
            <span class="category-badge badge-${catClass}">${c.category}</span>
            <span class="card-tag">${c.tagNumber}</span>
          </div>
          <div class="card-header-right">
            ${syncBadgeHtml}
            <span class="card-time">${c.timestamp || '12:00'}</span>
          </div>
        </div>

        <div class="card-demographics">
          <span>👤 ${escapeHtml(c.approximateAge)}</span>
          <span class="demo-bullet">•</span>
          <span>📍 ${escapeHtml(c.locationSector)}</span>
        </div>

        <div class="card-filed-by">Filed by: ${escapeHtml(c.filedByName || 'Guest Responder')}</div>

        <div style="display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin: 6px 0;">
          ${engineBadgeHtml}
          ${piiBadgeHtml}
          ${needsConfirmHtml}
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
  const mapSvg = document.getElementById('svgPinsGroup');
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
  const modal = els.detailSheetModal || document.getElementById('detailSheetModal') || els.casualtyDetailModal;
  if (!modal) return;

  const tagEl = els.detailTagNumber || document.getElementById('detailTagNumber') || els.detailTagBadge;
  if (tagEl) tagEl.textContent = c.tagNumber;

  const catBadge = els.detailCategoryBadge || document.getElementById('detailCategoryBadge');
  if (catBadge) {
    catBadge.textContent = c.category;
    catBadge.className = `detail-badge badge-${(c.category || 'delayed').toLowerCase()}`;
  }

  const demoEl = els.detailDemographics || document.getElementById('detailDemographics');
  if (demoEl) {
    demoEl.textContent = `${c.approximateAge || 'Adult'} • ${c.gender || 'Unknown'} • ${c.locationSector || 'Sector 04'}`;
  }

  const filedByEl = els.detailFiledBy || document.getElementById('detailFiledBy');
  if (filedByEl) {
    const syncLabel = c.syncState === 'SYNCED_TO_CLOUD' ? '☁️ Synced to Cloud' : '⚡ Queued (Offline)';
    filedByEl.textContent = `Filed by: ${c.filedByName || 'Guest Responder'} • ${c.timestamp || '12:00'} • ${syncLabel}`;
  }

  const complaintEl = els.detailComplaintText || document.getElementById('detailComplaintText') || els.detailChiefComplaint;
  if (complaintEl) {
    complaintEl.textContent = c.chiefComplaint || 'No symptoms recorded.';
  }

  const rrEl = els.vitalRrValue || document.getElementById('vitalRrValue') || els.detailRespRate;
  if (rrEl) {
    rrEl.textContent = c.respiratoryRate != null ? `${c.respiratoryRate} / min` : 'Unstated';
  }

  const pulseEl = els.vitalPulseValue || document.getElementById('vitalPulseValue') || els.detailRadialPulse;
  if (pulseEl) {
    pulseEl.textContent = c.pulsePresent ? 'Present' : (c.pulsePresent === false ? 'ABSENT' : 'Unstated');
    pulseEl.className = `vp-value ${c.pulsePresent ? 'text-green' : (c.pulsePresent === false ? 'text-red' : '')}`;
  }

  const mentalEl = els.vitalMentalValue || document.getElementById('vitalMentalValue') || els.detailMentalStatus;
  if (mentalEl) {
    mentalEl.textContent = c.mentalStatus || 'Alert';
  }

  const nanoTitle = els.detailNanoTitle || document.getElementById('detailNanoTitle');
  if (nanoTitle) {
    const engineStr = c.intakeEngine === 'ON_DEVICE_NANO'
      ? 'ON-DEVICE GEMINI NANO DIRECTIVE'
      : (c.intakeEngine === 'CLOUD_GEMINI' ? 'CLOUD GEMINI DIRECTIVE' : 'START TRIAGE PROTOCOL DIRECTIVE');
    const msStr = c.intakeLatencyMs ? ` (${c.intakeLatencyMs}ms)` : '';
    nanoTitle.textContent = `${engineStr}${msStr}`;
  }

  const nanoText = els.detailNanoText || document.getElementById('detailNanoText');
  if (nanoText) {
    nanoText.textContent = c.nanoDirective || 'Standard trauma evaluation.';
  }

  // Cloud Gemini Synthesis
  const cloudText = els.detailCloudText || document.getElementById('detailCloudText');
  if (cloudText) {
    if (c.cloudSynthesis) {
      cloudText.textContent = c.cloudSynthesis;
    } else {
      cloudText.textContent = `Live Cloud Gemini analysis has not been requested yet. Escalate to ${cloudModelSynthesis} for deep surgical threat analysis and TXA resuscitation guidance.`;
    }
  }

  const cloudTitle = els.detailCloudTitle || document.getElementById('detailCloudTitle');
  const cloudBadge = els.detailCloudBadge || document.getElementById('detailCloudBadge');
  if (cloudTitle && cloudBadge) {
    if (c.cloudSynthesis && c.synthesisEngine) {
      const engineName = c.synthesisEngine === 'CLOUD_GEMINI'
        ? `CLOUD GEMINI (${cloudModelSynthesis.toUpperCase()})`
        : (c.synthesisEngine === 'ON_DEVICE_NANO' ? 'GEMINI NANO (ON-DEVICE)' : c.synthesisEngine);
      cloudTitle.textContent = `${engineName} • ${c.synthesisLatencyMs || 0}ms`;
      cloudBadge.textContent = 'CLOUD GEMINI';
      cloudBadge.className = 'cloud-badge green';
    } else {
      cloudTitle.textContent = `CLOUD GEMINI (${cloudModelSynthesis.toUpperCase()})`;
      cloudBadge.textContent = 'FIREBASE AI LOGIC';
      cloudBadge.className = 'cloud-badge';
    }
  }

  // Interventions Checklist
  const checklist = els.interventionsChecklist || document.getElementById('interventionsChecklist');
  if (checklist) {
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
    checklist.innerHTML = checkHtml;

    checklist.querySelectorAll('.intervention-row').forEach(row => {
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

  modal.style.display = 'flex';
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
      if (els.activeFilterBadge) {
        if (state.activeFilter) {
          els.activeFilterBadge.style.display = 'inline-flex';
          els.activeFilterBadge.innerHTML = `Showing: ${escapeHtml(state.activeFilter)} <button class="filter-clear-btn" id="clearFilterBtn">✕</button>`;
          const cBtn = document.getElementById('clearFilterBtn');
          if (cBtn) {
            cBtn.addEventListener('click', (ev) => {
              ev.stopPropagation();
              state.activeFilter = null;
              document.querySelectorAll('.summary-card').forEach(sc => sc.classList.remove('selected'));
              els.activeFilterBadge.style.display = 'none';
              renderRoster();
            });
          }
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
      if (els.clearSearchBtn) {
        els.clearSearchBtn.style.display = state.searchQuery ? 'block' : 'none';
      }
      renderRoster();
    });
  }
  if (els.clearSearchBtn && els.searchInput) {
    els.clearSearchBtn.addEventListener('click', () => {
      els.searchInput.value = '';
      state.searchQuery = '';
      els.clearSearchBtn.style.display = 'none';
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
  let selectedVoiceZone = ''; // default: None
  let selectedStartZone = ''; // default: None

  document.querySelectorAll('.preset-chip').forEach((chip, idx) => {
    chip.addEventListener('click', () => {
      const text = chip.getAttribute('data-text');
      if (els.findingsTextarea) {
        els.findingsTextarea.value = text;
      }
      const locInput = els.voiceLocationInput || document.getElementById('voiceLocationInput');
      if (locInput && !locInput.value.trim()) {
        const sampleLocs = [
          { loc: "Pier 4 Lower Deck", zone: "Zone B" },
          { loc: "North Wall Rubble", zone: "Zone A" },
          { loc: "Assembly Gate", zone: "Zone C" },
          { loc: "East Highway Collision", zone: "Zone A" }
        ];
        const s = sampleLocs[idx % sampleLocs.length];
        locInput.value = s.loc;
        locInput.classList.remove('is-error');
        const err = document.getElementById('voiceLocationError');
        if (err) err.style.display = 'none';
        const badge = document.getElementById('voiceLocationBadge');
        if (badge) {
          badge.classList.remove('error');
          badge.textContent = 'LOCATION * • ZONE OPTIONAL';
        }
        // Select corresponding zone chip
        selectedVoiceZone = s.zone;
        document.querySelectorAll('.zone-btn[data-modal="voice"]').forEach(b => {
          b.classList.remove('active', 'active-none');
          if (b.getAttribute('data-zone') === s.zone) {
            b.classList.add('active');
          }
        });
        const customInput = document.getElementById('voiceCustomZoneInput');
        if (customInput) customInput.style.display = 'none';
      }
    });
  });

  // Zone Buttons click handler
  document.querySelectorAll('.zone-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.getAttribute('data-modal');
      const zone = btn.getAttribute('data-zone');
      const container = btn.closest('.zone-chips-row');
      if (!container) return;

      container.querySelectorAll('.zone-btn').forEach(b => {
        b.classList.remove('active', 'active-none');
      });

      if (zone === '') {
        btn.classList.add('active-none');
      } else {
        btn.classList.add('active');
      }

      if (modal === 'voice') {
        selectedVoiceZone = zone;
        const customInput = els.voiceCustomZoneInput || document.getElementById('voiceCustomZoneInput');
        if (customInput) {
          customInput.style.display = zone === 'other' ? 'block' : 'none';
          if (zone === 'other') customInput.focus();
        }
      } else {
        selectedStartZone = zone;
        const customInput = els.startCustomZoneInput || document.getElementById('startCustomZoneInput');
        if (customInput) {
          customInput.style.display = zone === 'other' ? 'block' : 'none';
          if (zone === 'other') customInput.focus();
        }
      }
    });
  });

  // Input clear-on-type error reset
  ['voiceLocationInput', 'startLocationInput'].forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('input', () => {
        el.classList.remove('is-error');
        const err = document.getElementById(id.replace('Input', 'Error'));
        if (err) err.style.display = 'none';
        const badge = document.getElementById(id.replace('Input', 'Badge'));
        if (badge) {
          badge.classList.remove('error');
          badge.textContent = 'LOCATION * • ZONE OPTIONAL';
        }
      });
    }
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

  // Temporary hold for casualty awaiting responder vital sign confirmation
  let pendingCasualtyForConfirmation = null;

  function openStartModalWithPrefill(intakeResult) {
    const { casualty, extractedFields, missingVitals } = intakeResult;
    pendingCasualtyForConfirmation = casualty;

    // Prefill switches from AI extractions
    if (els.checkAmbulatory) {
      els.checkAmbulatory.checked = !!extractedFields?.ambulatory;
      const nonAmb = document.getElementById('nonAmbulatorySteps');
      if (nonAmb) nonAmb.style.display = els.checkAmbulatory.checked ? 'none' : 'block';
    }
    if (els.checkBreathing) {
      els.checkBreathing.checked = extractedFields?.breathing !== false;
    }
    if (els.checkTachypnea) {
      els.checkTachypnea.checked = (extractedFields?.respiratoryRate != null && extractedFields.respiratoryRate > 30);
    }
    if (els.checkPulse) {
      els.checkPulse.checked = extractedFields?.radialPulse !== false;
    }
    if (els.checkMental) {
      els.checkMental.checked = extractedFields?.followsCommands !== false;
    }
    if (els.startNotesInput) {
      els.startNotesInput.value = casualty.chiefComplaint || '';
    }

    // Prefill Incident Location & Zone in START modal from AI extraction or voice input
    const startLocEl = els.startLocationInput || document.getElementById('startLocationInput');
    const voiceLocEl = els.voiceLocationInput || document.getElementById('voiceLocationInput');
    if (startLocEl) {
      if (voiceLocEl && voiceLocEl.value.trim()) {
        startLocEl.value = voiceLocEl.value.trim();
        selectedStartZone = selectedVoiceZone;
      } else if (casualty.locationSector) {
        const zoneMatch = casualty.locationSector.match(/^(Zone [A-C]|Sector [A-Z0-9-]+)\s*-\s*(.*)$/i);
        if (zoneMatch) {
          selectedStartZone = zoneMatch[1].trim();
          startLocEl.value = zoneMatch[2].trim();
        } else {
          selectedStartZone = '';
          startLocEl.value = casualty.locationSector;
        }
      }
      startLocEl.classList.remove('is-error');
      // Update zone chips visually
      document.querySelectorAll('.zone-btn[data-modal="start"]').forEach(b => {
        b.classList.remove('active', 'active-none');
        if (b.getAttribute('data-zone') === selectedStartZone) {
          b.classList.add(selectedStartZone ? 'active' : 'active-none');
        }
      });
    }

    // Display under-triage safety warning banner
    const banner = document.getElementById('startNeedsConfirmationBanner');
    if (banner) banner.style.display = 'block';

    // Highlight specific missing vital signs badges
    const bBreathing = document.getElementById('badgeMissingBreathing');
    const bRr = document.getElementById('badgeMissingRr');
    const bPulse = document.getElementById('badgeMissingPulse');
    const bMental = document.getElementById('badgeMissingMental');

    if (bBreathing) bBreathing.style.display = (missingVitals.includes('breathing') || missingVitals.includes('airwayOpenedBreathing')) ? 'inline-block' : 'none';
    if (bRr) bRr.style.display = missingVitals.includes('respiratoryRate') ? 'inline-block' : 'none';
    if (bPulse) bPulse.style.display = missingVitals.includes('radialPulse') ? 'inline-block' : 'none';
    if (bMental) bMental.style.display = missingVitals.includes('followsCommands') ? 'inline-block' : 'none';

    updateStartCalcPreview();

    if (els.voiceIntakeModal) els.voiceIntakeModal.style.display = 'none';
    if (els.startFormModal) els.startFormModal.style.display = 'flex';
  }

  // Process Voice Intake button
  if (els.processIntakeBtn) {
    els.processIntakeBtn.addEventListener('click', async () => {
      const text = (els.findingsTextarea?.value || '').trim();
      if (!text) {
        alert('Please dictate or type patient symptoms / findings first.');
        return;
      }

      // Validate Compulsory Incident Location
      const locInput = els.voiceLocationInput || document.getElementById('voiceLocationInput');
      const locVal = (locInput?.value || '').trim();
      if (!locVal) {
        if (locInput) locInput.classList.add('is-error');
        const err = document.getElementById('voiceLocationError');
        if (err) err.style.display = 'block';
        const badge = document.getElementById('voiceLocationBadge');
        if (badge) {
          badge.classList.add('error');
          badge.textContent = 'LOCATION REQUIRED';
        }
        locInput?.focus();
        return;
      }

      let activeZone = selectedVoiceZone;
      if (activeZone === 'other') {
        const customInput = els.voiceCustomZoneInput || document.getElementById('voiceCustomZoneInput');
        activeZone = (customInput?.value || '').trim();
      }
      const fullLocationSector = activeZone ? `${activeZone} - ${locVal}` : locVal;

      els.processIntakeBtn.disabled = true;
      if (els.processIntakeText) els.processIntakeText.textContent = 'Processing with Firebase AI Logic...';

      try {
        const result = await processVoiceIntakeHybrid(text, fullLocationSector);
        if (result && result.hasMissingVitals) {
          // Under-triage safety: Open START checklist prefilled and require confirmation before saving
          openStartModalWithPrefill(result);
          if (els.findingsTextarea) els.findingsTextarea.value = '';
        } else if (result && result.casualty) {
          await saveCasualtyToFirestore(result.casualty);
          if (els.voiceIntakeModal) els.voiceIntakeModal.style.display = 'none';
          if (els.findingsTextarea) els.findingsTextarea.value = '';
          if (locInput) locInput.value = '';
          openDetailSheet(result.casualty);
        }
      } catch (e) {
        console.warn('[Unhandled intake error, executing fallback]:', e.message);
        const fallbackCas = TriageEngine.parseVoiceDictation(text, fullLocationSector);
        fallbackCas.intakeEngine = 'RULE_FALLBACK';
        await saveCasualtyToFirestore(fallbackCas);
        if (els.voiceIntakeModal) els.voiceIntakeModal.style.display = 'none';
        if (els.findingsTextarea) els.findingsTextarea.value = '';
        if (locInput) locInput.value = '';
        openDetailSheet(fallbackCas);
      } finally {
        els.processIntakeBtn.disabled = false;
        if (els.processIntakeText) els.processIntakeText.textContent = 'Process with Firebase AI Logic';
      }
    });
  }

  // START Protocol Modal Trigger
  if (els.openStartChecklistBtn) {
    els.openStartChecklistBtn.addEventListener('click', () => {
      pendingCasualtyForConfirmation = null;
      const banner = document.getElementById('startNeedsConfirmationBanner');
      if (banner) banner.style.display = 'none';
      ['badgeMissingBreathing', 'badgeMissingRr', 'badgeMissingPulse', 'badgeMissingMental'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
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
      // Validate Compulsory Incident Location
      const locInput = els.startLocationInput || document.getElementById('startLocationInput');
      const locVal = (locInput?.value || '').trim();
      if (!locVal) {
        if (locInput) locInput.classList.add('is-error');
        const err = document.getElementById('startLocationError');
        if (err) err.style.display = 'block';
        const badge = document.getElementById('startLocationBadge');
        if (badge) {
          badge.classList.add('error');
          badge.textContent = 'LOCATION REQUIRED';
        }
        locInput?.focus();
        return;
      }

      let activeZone = selectedStartZone;
      if (activeZone === 'other') {
        const customInput = els.startCustomZoneInput || document.getElementById('startCustomZoneInput');
        activeZone = (customInput?.value || '').trim();
      }
      const fullLocationSector = activeZone ? `${activeZone} - ${locVal}` : locVal;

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
      const now = new Date();
      const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

      let cas;
      if (pendingCasualtyForConfirmation) {
        cas = {
          ...pendingCasualtyForConfirmation,
          locationSector: fullLocationSector,
          category: evalRes.category,
          chiefComplaint: pii.sanitizedText,
          respiratoryRate: tach ? 34 : 18,
          pulsePresent: pulse,
          mentalStatus: mental ? 'Follows Commands' : 'Altered',
          ambulatory: amb,
          nanoDirective: evalRes.directive,
          needsConfirmation: false,
          piiRedacted: pendingCasualtyForConfirmation.piiRedacted || pii.wasModified,
          piiRedactionEngine: pendingCasualtyForConfirmation.piiRedactionEngine || pii.engineLabel,
          actionsApplied: [...(pendingCasualtyForConfirmation.actionsApplied || []), 'Confirmed by Responder']
        };
        pendingCasualtyForConfirmation = null;
      } else {
        const tagNumber = 'FP-' + Math.random().toString(16).substring(2, 8).toUpperCase();
        cas = {
          id: "cas-" + Math.random().toString(36).substring(2, 10),
          tagNumber: tagNumber,
          approximateAge: "Adult ~35",
          gender: "Unknown",
          locationSector: fullLocationSector,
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
          filedByUid: auth.currentUser ? auth.currentUser.uid : (state.responder.uid || ''),
          filedByName: state.responder.name || 'Guest Responder',
          timestamp: timeStr,
          actionsApplied: ['Verified START Algorithm'],
          syncState: 'QUEUED_FOR_SYNC',
          intakeEngine: 'RULE_FALLBACK',
          intakeLatencyMs: 0,
          synthesisEngine: null,
          synthesisLatencyMs: null,
          piiRedacted: pii.wasModified,
          piiRedactionEngine: pii.engineLabel,
          needsConfirmation: false
        };
      }

      await saveCasualtyToFirestore(cas);
      if (locInput) locInput.value = '';
      const banner = document.getElementById('startNeedsConfirmationBanner');
      if (banner) banner.style.display = 'none';
      ['badgeMissingBreathing', 'badgeMissingRr', 'badgeMissingPulse', 'badgeMissingMental'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
      });
      if (els.startFormModal) els.startFormModal.style.display = 'none';
      openDetailSheet(cas);
    });
  }

  // Escalate to Cloud Gemini in Detail Sheet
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
        els.escalateCloudBtn.textContent = `✨ Consult Cloud ${cloudModelSynthesis}`;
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

  // Google Auth Button (Firebase Auth popup & GIS link)
  if (els.googleAuthBtn) {
    els.googleAuthBtn.addEventListener('click', async () => {
      try {
        const provider = new GoogleAuthProvider();
        provider.setCustomParameters({ prompt: 'select_account' });
        let userCredential;
        if (auth.currentUser && auth.currentUser.isAnonymous) {
          try {
            userCredential = await linkWithPopup(auth.currentUser, provider);
            alert(`✓ Google Account linked! Your guest triage records are preserved under ${userCredential.user.email}.`);
          } catch (linkErr) {
            if (linkErr.code === 'auth/credential-already-in-use') {
              userCredential = await signInWithPopup(auth, provider);
              alert(`✓ Signed in with Google as ${userCredential.user.email}. Note: Guest records stay with the guest session.`);
            } else {
              throw linkErr;
            }
          }
        } else {
          userCredential = await signInWithPopup(auth, provider);
          alert(`✓ Signed in with Google as ${userCredential.user.email}!`);
        }
        if (els.authModal) els.authModal.style.display = 'none';
      } catch (err) {
        if (err.code !== 'auth/popup-closed-by-user') {
          console.error('[Google Sign-In Error]:', err);
          if (els.authErrorBanner && els.authErrorMsg) {
            els.authErrorMsg.textContent = `Google Sign-In failed: ${err.message}`;
            els.authErrorBanner.style.display = 'block';
          }
        }
      }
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
        if (auth.currentUser && auth.currentUser.isAnonymous) {
          // Link anonymous guest session to preserve same UID and existing records
          const credential = EmailAuthProvider.credential(email, password);
          try {
            const userCredential = await linkWithCredential(auth.currentUser, credential);
            if (name) {
              await updateProfile(userCredential.user, { displayName: name });
            }
            await sendEmailVerification(userCredential.user);
            alert(`✓ Guest session linked! Your triage records are preserved under ${email}. A verification email has been sent.`);
            if (els.authModal) els.authModal.style.display = 'none';
          } catch (linkErr) {
            if (linkErr.code === 'auth/credential-already-in-use' || linkErr.code === 'auth/email-already-in-use') {
              // Account already exists: sign in normally and explain that guest records stay with guest session
              await signInWithEmailAndPassword(auth, email, password);
              alert(`✓ Signed in as ${email}. Note: Guest records stay with the guest session.`);
              if (els.authModal) els.authModal.style.display = 'none';
            } else {
              throw linkErr;
            }
          }
        } else {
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

  // Close App Check Error Banner
  const closeAppCheckBannerBtn = document.getElementById('closeAppCheckBannerBtn');
  if (closeAppCheckBannerBtn) {
    closeAppCheckBannerBtn.addEventListener('click', () => {
      const banner = document.getElementById('appCheckErrorBanner');
      if (banner) banner.style.display = 'none';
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
        alert(`✓ Google Account linked! Your guest triage records are preserved under ${userCredential.user.email}.`);
      } catch (linkErr) {
        if (linkErr.code === 'auth/credential-already-in-use') {
          userCredential = await signInWithCredential(auth, credential);
          alert(`✓ Signed in with Google as ${userCredential.user.email}. Note: Guest records stay with the guest session.`);
        } else {
          throw linkErr;
        }
      }
    } else {
      userCredential = await signInWithCredential(auth, credential);
      alert(`✓ Signed in with Google as ${userCredential.user.email}!`);
    }
    if (els.authModal) els.authModal.style.display = 'none';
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

  // Localhost App Check Debug Token Save handler
  const saveDebugTokenBtn = document.getElementById('saveDebugTokenBtn');
  const debugTokenInput = document.getElementById('appCheckDebugTokenInput');
  const debugFeedback = document.getElementById('debugTokenSaveFeedback');
  if (saveDebugTokenBtn && debugTokenInput) {
    debugTokenInput.value = localStorage.getItem('fp_appcheck_debug_token') || '';
    saveDebugTokenBtn.addEventListener('click', () => {
      const val = debugTokenInput.value.trim();
      if (!val) {
        localStorage.removeItem('fp_appcheck_debug_token');
        alert('Debug token cleared from localStorage.');
        location.reload();
        return;
      }
      localStorage.setItem('fp_appcheck_debug_token', val);
      if (debugFeedback) debugFeedback.style.display = 'block';
      setTimeout(() => location.reload(), 400);
    });
  }

  // On-Device AI Activation Button (Chrome User Gesture)
  const enableOnDeviceAiBtn = document.getElementById('enableOnDeviceAiBtn');
  if (enableOnDeviceAiBtn) {
    enableOnDeviceAiBtn.addEventListener('click', () => {
      triggerOnDeviceDownload();
    });
  }

  // Initialize App Check (reCAPTCHA Enterprise on cloud, debug token on localhost)
  initAppCheck();

  // Initialize Firebase Remote Config (dynamic cloud model synchronization)
  initRemoteConfig();

  // First-run medical disclaimer check
  const hasSeenDisclaimer = localStorage.getItem('fieldpulse_medical_disclaimer_dismissed');
  if (!hasSeenDisclaimer && els.disclaimerModal) {
    els.disclaimerModal.style.display = 'flex';
  }

  // Probe on-device Gemini Nano availability silently without console error spam
  await probeOnDeviceSilently();
  updateEngineAuditUI();

  // Initialize Firebase Auth Listener (which manages conditional Firestore query subscriptions)
  initAuthListener();

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(err => {
      console.debug('ServiceWorker note:', err.message);
    });
  }
});
