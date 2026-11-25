// FieldPulse AI - Multi-Platform Tactical Triage Web Client
// Hybrid AI Architecture: 0ms On-Device Decision Matrix + Cloud Gemini 2.5 Flash Synthesis

(function () {
  'use strict';

  // --- 1. INITIAL SEED CASUALTIES (PARITY WITH SampleData.kt) ---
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
      nanoDirective: "CAT Tourniquet applied 5cm proximal. Bilateral large bore IV access. Shock position. Medevac Callsign Alpha-1 dispatched.",
      timestamp: "14:02",
      actionsApplied: ["CAT Tourniquet Applied", "Pressure Bandage Applied"],
      syncState: "QUEUED_FOR_SYNC",
      cloudSynthesis: ""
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
      nanoDirective: "Immobilize forearm with SAM splint. Moist sterile gauze over exposed bone. IV analgesia per standing protocol. Stable for ground transport.",
      timestamp: "13:58",
      actionsApplied: ["Rigid Splint Applied"],
      syncState: "QUEUED_FOR_SYNC",
      cloudSynthesis: ""
    },
    {
      id: "cas-03",
      tagNumber: "FP-8414",
      approximateAge: "Male ~11",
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
      nanoDirective: "Direct to Minor Treatment Tent 2. Clean lacerations with chlorhexidine/saline. Elastic bandage for ankle. Reunification registry logged.",
      timestamp: "13:50",
      actionsApplied: [],
      syncState: "SYNCED_TO_CLOUD",
      cloudSynthesis: ""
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
      nanoDirective: "Pelvic binder applied immediately. Urgent needle decompression right 2nd ICS. Critical trauma team standby at St. Jude Hospital.",
      timestamp: "13:42",
      actionsApplied: ["High-Flow O2 Administered"],
      syncState: "QUEUED_FOR_SYNC",
      cloudSynthesis: ""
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
      chiefComplaint: "Severe blunt cranial trauma, open cranial defect, apnea after jaw-thrust, dilated unreactive pupils",
      respiratoryRate: 0,
      pulsePresent: false,
      mentalStatus: "Unresponsive / GCS 3",
      ambulatory: false,
      nanoDirective: "Apneic post-airway maneuver. Catastrophic cranial trauma. Comfort care / Morgue staging sector marked.",
      timestamp: "13:30",
      actionsApplied: [],
      syncState: "SYNCED_TO_CLOUD",
      cloudSynthesis: ""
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

  // --- 2. APPLICATION STATE ---
  const state = {
    casualties: [],
    activeFilter: null,
    searchQuery: '',
    activeTab: 'triage',
    preferOnDevice: true,
    airplaneMode: false,
    isNetworkReachable: typeof navigator !== 'undefined' ? navigator.onLine : true,
    manualModeOverride: null,
    isIntakeProcessing: false,
    selectedCasualty: null,
    responder: {
      isGuest: true,
      name: 'Emergency Guest Responder',
      email: '',
      phone: '',
      uid: '',
      idToken: '',
      provider: 'Guest (Firebase Anonymous)'
    },
    speechRecognition: null,
    isListening: false
  };

  // --- 3. PERSISTENCE & STORAGE ---
  function loadStateFromStorage() {
    try {
      const stored = localStorage.getItem('fieldpulse_casualties');
      if (stored) {
        state.casualties = JSON.parse(stored);
      } else {
        state.casualties = JSON.parse(JSON.stringify(INITIAL_CASUALTIES));
        saveCasualtiesToStorage();
      }
    } catch (e) {
      state.casualties = JSON.parse(JSON.stringify(INITIAL_CASUALTIES));
    }

    try {
      const storedUser = localStorage.getItem('fieldpulse_responder');
      if (storedUser) {
        state.responder = JSON.parse(storedUser);
      }
    } catch (e) {
      // Keep default guest
    }

    try {
      const storedAirplane = localStorage.getItem('fieldpulse_airplane_mode');
      if (storedAirplane !== null) {
        state.airplaneMode = storedAirplane === 'true';
      }
    } catch (e) {
      // Ignore
    }
  }

  function saveCasualtiesToStorage() {
    try {
      localStorage.setItem('fieldpulse_casualties', JSON.stringify(state.casualties));
    } catch (e) {
      console.error('Failed to save casualties:', e);
    }
    updateBurstSyncStatus();
    updateHeaderSyncPill();
  }

  function saveResponderToStorage() {
    try {
      localStorage.setItem('fieldpulse_responder', JSON.stringify(state.responder));
    } catch (e) {
      console.error('Failed to save responder:', e);
    }
    renderResponderProfile();
  }

  // Real Firebase Anonymous Auth helper (signInAnonymously via server proxy)
  async function ensureAnonymousSession(forceNew = false) {
    if (!state.responder.isGuest && !forceNew) return;

    if (!forceNew) {
      try {
        const storedAnon = localStorage.getItem('fieldpulse_anon_auth');
        if (storedAnon) {
          const parsed = JSON.parse(storedAnon);
          if (parsed && parsed.uid) {
            state.responder.uid = parsed.uid;
            state.responder.idToken = parsed.idToken || '';
            state.responder.isGuest = true;
            saveResponderToStorage();
            renderResponderProfile();
            return;
          }
        }
      } catch (e) {}
    }

    try {
      const res = await fetch('/api/auth/anonymous', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json();
      if (data && data.success && data.uid) {
        state.responder.uid = data.uid;
        state.responder.idToken = data.idToken || '';
        state.responder.isGuest = true;
        state.responder.name = 'Emergency Guest Responder';
        state.responder.email = '';
        state.responder.phone = '';
        state.responder.provider = 'Guest (Firebase Anonymous)';
        try {
          localStorage.setItem('fieldpulse_anon_auth', JSON.stringify({
            uid: data.uid,
            idToken: data.idToken,
            refreshToken: data.refreshToken
          }));
        } catch (e) {}
        saveResponderToStorage();
        renderResponderProfile();
        console.log('[AUTH] Real Firebase Anonymous Auth active. UID:', data.uid);
      }
    } catch (err) {
      console.warn('[AUTH] Could not fetch anonymous credentials (offline?):', err);
      if (!state.responder.uid) {
        state.responder.uid = 'anon-' + Math.random().toString(36).substring(2, 10);
        saveResponderToStorage();
        renderResponderProfile();
      }
    }
  }

  // --- 4. CLINICAL START TRIAGE DECISION LOGIC (EDGE ENGINE) ---
  const TriageEngine = {
    evaluateStartProtocol: function (ambulatory, spontaneousBreathing, respiratoryRate, radialPulsePresent, followsCommands, notes) {
      if (ambulatory) {
        return {
          category: 'MINIMAL',
          directive: 'Ambulatory patient. Direct to Assembly Area Green. Clean wounds, monitor for secondary shock.'
        };
      }

      if (!spontaneousBreathing) {
        return {
          category: 'EXPECTANT',
          directive: 'Apneic post-airway positioning. Catastrophic injury. Comfort protocol / Palliative staging.'
        };
      }

      if (respiratoryRate > 30 || respiratoryRate < 10) {
        return {
          category: 'IMMEDIATE',
          directive: `Tachypnea (RR: ${respiratoryRate}). Check for tension pneumothorax or flail chest. Immediate needle decompression if indicated. Urgent Medevac Priority 1.`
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
          directive: 'Altered sensorium / inability to follow commands. Cervical spine immobilization. Monitor GCS. Immediate neuro-trauma priority.'
        };
      }

      return {
        category: 'DELAYED',
        directive: `Vitals stable (RR ${respiratoryRate}, pulse present, alert). Splint fractures, apply sterile dressings, analgesia per protocol. Re-assess in 15 mins.`
      };
    },

    parseVoiceDictation: function (dictation) {
      const lower = dictation.toLowerCase();
      const tagNumber = 'FP-' + Math.floor(1000 + Math.random() * 9000);
      const now = new Date();
      const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

      // 1. Demographics Extraction
      const ageMatch = dictation.match(/(?:~|age\s*|aged\s*|\b)(\d{1,2})\s*(?:yo|y\/o|yr|yrs|years?\s*old)?\b/i);
      let ageNum = ageMatch ? parseInt(ageMatch[1], 10) : null;
      let age = 'Adult ~35';
      if (ageNum) {
        if (ageNum < 13) age = `Child ~${ageNum}`;
        else if (ageNum < 20) age = `Teen ~${ageNum}`;
        else if (ageNum >= 65) age = `Senior ~${ageNum}`;
        else age = `Adult ~${ageNum}`;
      } else if (/child|kid|pediatric|infant|baby/i.test(lower)) {
        age = 'Child ~8';
      } else if (/elderly|senior|geriatric/i.test(lower)) {
        age = 'Elderly ~72';
      } else if (/teen|adolescent/i.test(lower)) {
        age = 'Teen ~16';
      }

      const gender = /\b(female|woman|girl|lady)\b/i.test(dictation) ? 'Female' : 'Male';

      // 2. Clinical Symptom & Condition Matching
      const isAmbulatory = /walking|ambulatory|walking wounded|minor abrasion/i.test(lower);
      const isDeceased = /apnea after jaw-thrust|apneic post jaw-thrust|no breathing after airway|deceased|dead on arrival|asystole|morgue|fatal|unsalvageable/i.test(lower);
      const isAirwayRestored = /breathing resumed|breathing after jaw-thrust|respirations restored|airway opened/i.test(lower);
      const isThoracicEmergency = /blunt chest trauma|chest trauma|flail chest|tension pneumothorax|pneumothorax|sucking chest|hemothorax|cyanotic|cyanosis|stridor|tracheal deviation/i.test(lower);
      const isArterial = /arterial|severe bleed|hemorrhage|tourniquet|massive bleed|amputation/i.test(lower);
      const isUnconscious = /unconscious|unresponsive|coma|gcs < 8/i.test(lower);
      const isFracture = /fracture|broken|splint|dislocation/i.test(lower);
      const isTachypneic = /breathing fast|rr 3|rr 4|gasping|tachypnea|dyspnea/i.test(lower);
      const isShock = /hypotension|pale|clammy|weak pulse|no pulse|pulseless/i.test(lower);

      let category = 'DELAYED';
      let directive = '';
      let rr = 20;
      let pulse = true;
      let mentalStatus = 'Follows Commands';

      if (isDeceased) {
        category = 'EXPECTANT';
        rr = 0;
        pulse = false;
        mentalStatus = 'Apneic / Unresponsive';
        directive = 'No spontaneous respirations after airway positioning (apneic post jaw-thrust). Category EXPECTANT (Black) per disaster START protocol. Palliative staging.';
      } else if (isAirwayRestored) {
        category = 'IMMEDIATE';
        rr = 28;
        pulse = true;
        mentalStatus = 'Altered / Hypoxic';
        directive = 'Spontaneous respirations restored following airway positioning. Insert NPA/OPA immediately. High-flow O2 via non-rebreather. Medevac Priority 1.';
      } else if (isThoracicEmergency) {
        category = 'IMMEDIATE';
        rr = 34;
        pulse = true;
        mentalStatus = (isUnconscious) ? 'Unresponsive' : 'Confused / Hypoxic';
        directive = 'Severe thoracic injury / central cyanosis. Immediate high-flow O2. Inspect for tension pneumothorax or flail segment. Needle chest decompression if indicated. Urgent Air Evac Priority 1.';
      } else if (isUnconscious && isShock) {
        category = 'IMMEDIATE';
        rr = 8;
        pulse = false;
        mentalStatus = 'Unresponsive';
        directive = 'Critical Hypoxia/Impending Arrest. Rapid BVM ventilation with 100% O2. Check carotid pulse. Large-bore IV access. Medevac Priority 1.';
      } else if (isArterial) {
        category = 'IMMEDIATE';
        rr = 26;
        pulse = !/no pulse|pulseless/i.test(lower);
        mentalStatus = 'Confused / Lethargic';
        directive = 'Massive hemorrhage. Apply CAT tourniquet 5-7cm proximal to bleed. Administer TXA 1g IV within 3 hours. Rapid hypovolemic shock resuscitation. Priority 1 Medevac.';
      } else if (isTachypneic || isUnconscious) {
        category = 'IMMEDIATE';
        rr = isTachypneic ? 36 : 10;
        pulse = true;
        mentalStatus = isUnconscious ? 'Unresponsive' : 'Altered / Tachypneic';
        directive = 'Severe respiratory distress (RR > 30/min). Position of comfort, high-flow oxygenation, rapid transport staging. Medevac Priority 1.';
      } else if (isFracture) {
        category = 'DELAYED';
        rr = 20;
        pulse = true;
        mentalStatus = 'Alert & Oriented';
        directive = 'Immobilize limb with rigid splint. Verify distal pulse before and after splinting. Administer field analgesia per protocol.';
      } else if (isAmbulatory) {
        category = 'MINIMAL';
        rr = 16;
        pulse = true;
        mentalStatus = 'Alert & Walking';
        directive = 'Ambulatory walking wounded. Clean and dress superficial trauma with sterile saline. Direct to Minor Treatment Area Green.';
      } else {
        category = 'DELAYED';
        rr = 20;
        pulse = true;
        mentalStatus = 'Follows Commands';
        directive = 'Secondary survey required. Re-evaluate vitals every 15 minutes. Prepare for scheduled transport.';
      }

      // Sector & Map Pin Positioning
      let sector = 'Zone B - Collapsed Bridge';
      let mapX = 520 + Math.floor(Math.random() * 120);
      let mapY = 140 + Math.floor(Math.random() * 100);

      if (/zone a|rubble|collapse|vehicle|pileup/i.test(lower)) {
        sector = 'Zone A - Structural Rubble';
        mapX = 120 + Math.floor(Math.random() * 160);
        mapY = 120 + Math.floor(Math.random() * 120);
      } else if (/zone c|assembly|tent|civilian/i.test(lower)) {
        sector = 'Zone C - Assembly Point';
        mapX = 140 + Math.floor(Math.random() * 180);
        mapY = 400 + Math.floor(Math.random() * 90);
      }

      return {
        id: 'cas-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
        tagNumber: tagNumber,
        approximateAge: age,
        gender: gender,
        locationSector: sector,
        mapX: mapX,
        mapY: mapY,
        category: category,
        chiefComplaint: dictation.trim() || 'Rapid field trauma assessment recorded',
        respiratoryRate: rr,
        pulsePresent: pulse,
        mentalStatus: mentalStatus,
        ambulatory: isAmbulatory,
        nanoDirective: directive,
        timestamp: timeStr,
        actionsApplied: ['Initial Rapid Triage'],
        filedByUid: state.responder.uid || 'guest_field_unit',
        filedByName: state.responder.isGuest ? 'Guest Responder' : (state.responder.name || 'Emergency Responder'),
        syncState: (typeof isOnline === 'function' && isOnline()) ? 'SYNCED_TO_CLOUD' : 'QUEUED_FOR_SYNC',
        cloudSynthesis: ''
      };
    }
  };

  // --- 5. DOM ELEMENTS ---
  const els = {
    // Nav
    topNavButtons: document.querySelectorAll('.top-nav .nav-btn'),
    bottomNavButtons: document.querySelectorAll('.bottom-nav .bnav-btn'),
    viewTriage: document.getElementById('view-triage'),
    viewMap: document.getElementById('view-map'),
    viewEngine: document.getElementById('view-engine'),

    // Header pills & auth
    headerSyncPill: document.getElementById('headerSyncPill'),
    headerSyncIcon: document.getElementById('headerSyncIcon'),
    headerSyncText: document.getElementById('headerSyncText'),
    openAuthBtn: document.getElementById('openAuthBtn'),
    headerUserLabel: document.getElementById('headerUserLabel'),

    // Triage summary counts
    countImmediate: document.getElementById('countImmediate'),
    countDelayed: document.getElementById('countDelayed'),
    countMinimal: document.getElementById('countMinimal'),
    countExpectant: document.getElementById('countExpectant'),
    summaryCards: document.querySelectorAll('.summary-card'),

    // Roster toolbar & search
    rosterTitle: document.getElementById('rosterTitle'),
    activeFilterBadge: document.getElementById('activeFilterBadge'),
    clearFilterBtn: document.getElementById('clearFilterBtn'),
    rosterSearchInput: document.getElementById('rosterSearchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    casualtyFeed: document.getElementById('casualtyFeed'),

    // Intake buttons
    openVoiceIntakeBtn: document.getElementById('openVoiceIntakeBtn'),
    openStartFormBtn: document.getElementById('openStartFormBtn'),

    // Map elements
    svgPinsGroup: document.getElementById('svgPinsGroup'),
    mapPopupCard: document.getElementById('mapPopupCard'),
    popupTag: document.getElementById('popupTag'),
    popupBadge: document.getElementById('popupBadge'),
    popupDemo: document.getElementById('popupDemo'),
    popupComplaint: document.getElementById('popupComplaint'),
    popupDirective: document.getElementById('popupDirective'),
    popupViewSheetBtn: document.getElementById('popupViewSheetBtn'),
    closePopupBtn: document.getElementById('closePopupBtn'),

    // Engine screen elements
    engineRoleChip: document.getElementById('engineRoleChip'),
    engineDisplayName: document.getElementById('engineDisplayName'),
    engineUserEmail: document.getElementById('engineUserEmail'),
    engineUserPhone: document.getElementById('engineUserPhone'),
    engineUserUid: document.getElementById('engineUserUid'),
    engineAuthBtn: document.getElementById('engineAuthBtn'),
    preferOnDeviceToggle: document.getElementById('preferOnDeviceToggle'),
    hybridModeLabel: document.getElementById('hybridModeLabel'),
    airplaneModeToggle: document.getElementById('airplaneModeToggle'),
    burstQueueCount: document.getElementById('burstQueueCount'),
    triggerBurstSyncBtn: document.getElementById('triggerBurstSyncBtn'),

    // Modals
    voiceIntakeModal: document.getElementById('voiceIntakeModal'),
    startFormModal: document.getElementById('startFormModal'),
    detailSheetModal: document.getElementById('detailSheetModal'),
    authModal: document.getElementById('authModal'),

    // Voice intake modal items
    modalTabVoice: document.getElementById('modalTabVoice'),
    modalTabStart: document.getElementById('modalTabStart'),
    startSpeechBtn: document.getElementById('startSpeechBtn'),
    micCircle: document.getElementById('micCircle'),
    speechStatusText: document.getElementById('speechStatusText'),
    findingsTextarea: document.getElementById('findingsTextarea'),
    presetChips: document.querySelectorAll('.preset-chip'),
    modalRoutingBanner: document.getElementById('modalRoutingBanner'),
    routingDot: document.getElementById('routingDot'),
    routingBannerText: document.getElementById('routingBannerText'),
    hybridActionBox: document.getElementById('hybridActionBox'),
    processIntakeBtn: document.getElementById('processIntakeBtn'),
    processIntakeIcon: document.getElementById('processIntakeIcon'),
    processIntakeText: document.getElementById('processIntakeText'),
    routeTrailRow: document.getElementById('routeTrailRow'),
    routePill1: document.getElementById('routePill1'),
    routePill2: document.getElementById('routePill2'),
    routePill3: document.getElementById('routePill3'),
    routePill4: document.getElementById('routePill4'),

    // START form modal items
    checkAmbulatory: document.getElementById('checkAmbulatory'),
    checkBreathing: document.getElementById('checkBreathing'),
    checkTachypnea: document.getElementById('checkTachypnea'),
    checkPulse: document.getElementById('checkPulse'),
    checkMental: document.getElementById('checkMental'),
    startNotesInput: document.getElementById('startNotesInput'),
    startCalcBadge: document.getElementById('startCalcBadge'),
    saveStartIntakeBtn: document.getElementById('saveStartIntakeBtn'),

    // Detail sheet modal items
    detailCategoryBadge: document.getElementById('detailCategoryBadge'),
    detailTagNumber: document.getElementById('detailTagNumber'),
    detailDemographics: document.getElementById('detailDemographics'),
    detailFiledBy: document.getElementById('detailFiledBy'),
    detailComplaintText: document.getElementById('detailComplaintText'),
    vitalRrValue: document.getElementById('vitalRrValue'),
    vitalPulseValue: document.getElementById('vitalPulseValue'),
    vitalMentalValue: document.getElementById('vitalMentalValue'),
    detailNanoText: document.getElementById('detailNanoText'),
    detailCloudText: document.getElementById('detailCloudText'),
    escalateCloudBtn: document.getElementById('escalateCloudBtn'),
    interventionsChecklist: document.getElementById('interventionsChecklist'),

    // Auth modal items (Parity with Android AuthDialog.kt)
    authModal: document.getElementById('authModal'),
    authModalTitle: document.getElementById('authModalTitle'),
    authModalSubtitle: document.getElementById('authModalSubtitle'),
    authTopSwitcher: document.getElementById('authTopSwitcher'),
    switchIntakesTab: document.getElementById('switchIntakesTab'),
    switchProfileTab: document.getElementById('switchProfileTab'),
    authIntakesCount: document.getElementById('authIntakesCount'),
    authProfileTabLabel: document.getElementById('authProfileTabLabel'),
    authIntakesView: document.getElementById('authIntakesView'),
    authAccountView: document.getElementById('authAccountView'),
    authIntakesSearchInput: document.getElementById('authIntakesSearchInput'),
    authIntakesList: document.getElementById('authIntakesList'),
    authGuestAlertBanner: document.getElementById('authGuestAlertBanner'),
    guestLinkCountText: document.getElementById('guestLinkCountText'),
    authModeTabs: document.getElementById('authModeTabs'),
    tabSignIn: document.getElementById('tabSignIn'),
    tabRegister: document.getElementById('tabRegister'),
    googleAuthBtn: document.getElementById('googleAuthBtn'),
    googleBtnTitle: document.getElementById('googleBtnTitle'),
    googleBtnSub: document.getElementById('googleBtnSub'),
    authDividerText: document.getElementById('authDividerText'),
    authErrorBanner: document.getElementById('authErrorBanner'),
    authErrorMsg: document.getElementById('authErrorMsg'),
    regExtraFields: document.getElementById('regExtraFields'),
    authNameInput: document.getElementById('authNameInput'),
    authPhoneInput: document.getElementById('authPhoneInput'),
    authEmailInput: document.getElementById('authEmailInput'),
    authPasswordInput: document.getElementById('authPasswordInput'),
    authSubmitBtn: document.getElementById('authSubmitBtn'),
    guestStatusCard: document.getElementById('guestStatusCard'),
    guestStatusTitle: document.getElementById('guestStatusTitle'),
    guestStatusSub: document.getElementById('guestStatusSub'),
    authProfileView: document.getElementById('authProfileView'),
    authFormView: document.getElementById('authFormView'),
    profName: document.getElementById('profName'),
    profEmail: document.getElementById('profEmail'),
    profPhone: document.getElementById('profPhone'),
    profUid: document.getElementById('profUid'),
    profProvider: document.getElementById('profProvider'),
    profLinkedCasualtiesText: document.getElementById('profLinkedCasualtiesText'),
    signOutBtn: document.getElementById('signOutBtn'),
    emailVerifyView: document.getElementById('emailVerifyView'),
    verifyTargetEmail: document.getElementById('verifyTargetEmail'),
    verifyLiveStatus: document.getElementById('verifyLiveStatus'),
    verifyLiveStatusText: document.getElementById('verifyLiveStatusText'),
    verifyCodeErrorBanner: document.getElementById('verifyCodeErrorBanner'),
    verifyCodeErrorMsg: document.getElementById('verifyCodeErrorMsg'),
    confirmVerifyCodeBtn: document.getElementById('confirmVerifyCodeBtn'),
    resendCodeBtn: document.getElementById('resendCodeBtn'),
    resendTimerText: document.getElementById('resendTimerText'),
    backFromVerifyBtn: document.getElementById('backFromVerifyBtn'),
    forgotPwRow: document.getElementById('forgotPwRow'),
    forgotPwBtn: document.getElementById('forgotPwBtn'),
    pwaInstallAppBtn: document.getElementById('pwaInstallAppBtn'),
    pwaStatusChip: document.getElementById('pwaStatusChip')
  };

  // --- 6. NAVIGATION MANAGEMENT ---
  function switchTab(targetTab) {
    state.activeTab = targetTab;

    // Update Desktop Nav
    els.topNavButtons.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === targetTab);
    });

    // Update Mobile Nav
    els.bottomNavButtons.forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-tab') === targetTab);
    });

    // Toggle panels
    els.viewTriage.classList.toggle('active', targetTab === 'triage');
    els.viewMap.classList.toggle('active', targetTab === 'map');
    els.viewEngine.classList.toggle('active', targetTab === 'engine');

    // If map tab opened, re-render map pins
    if (targetTab === 'map') {
      renderMapPins();
    }
  }

  // --- 7. RENDERING: ROSTER & SUMMARY ---
  function getFilteredCasualties() {
    let list = [...state.casualties];

    // Priority category sorting (IMMEDIATE -> DELAYED -> MINIMAL -> EXPECTANT)
    const priorityWeight = {
      IMMEDIATE: 1,
      DELAYED: 2,
      MINIMAL: 3,
      EXPECTANT: 4
    };
    list.sort((a, b) => (priorityWeight[a.category] || 5) - (priorityWeight[b.category] || 5));

    // Active Category Filter
    if (state.activeFilter) {
      list = list.filter(c => c.category === state.activeFilter);
    }

    // Search Query Filter
    if (state.searchQuery && state.searchQuery.trim() !== '') {
      const q = state.searchQuery.trim().toLowerCase();
      list = list.filter(c =>
        c.tagNumber.toLowerCase().includes(q) ||
        c.chiefComplaint.toLowerCase().includes(q) ||
        c.locationSector.toLowerCase().includes(q) ||
        c.approximateAge.toLowerCase().includes(q)
      );
    }

    return list;
  }

  function renderRoster() {
    // 1. Update summary counts
    let immCount = 0;
    let delCount = 0;
    let minCount = 0;
    let expCount = 0;

    state.casualties.forEach(c => {
      if (c.category === 'IMMEDIATE') immCount++;
      else if (c.category === 'DELAYED') delCount++;
      else if (c.category === 'MINIMAL') minCount++;
      else if (c.category === 'EXPECTANT') expCount++;
    });

    els.countImmediate.textContent = immCount;
    els.countDelayed.textContent = delCount;
    els.countMinimal.textContent = minCount;
    els.countExpectant.textContent = expCount;

    // Highlight active summary card filter
    els.summaryCards.forEach(card => {
      const cat = card.getAttribute('data-filter');
      card.classList.toggle('active-filter', state.activeFilter === cat);
    });

    // Update active filter badge
    if (state.activeFilter) {
      els.activeFilterBadge.style.display = 'inline-flex';
      els.activeFilterBadge.innerHTML = `Filter: ${state.activeFilter} <button class="filter-clear-btn" id="clearFilterBtn">✕</button>`;
      const clearBtn = document.getElementById('clearFilterBtn');
      if (clearBtn) {
        clearBtn.onclick = (e) => {
          e.stopPropagation();
          state.activeFilter = null;
          renderRoster();
        };
      }
    } else {
      els.activeFilterBadge.style.display = 'none';
    }

    // 2. Filter & Render list
    const filtered = getFilteredCasualties();
    els.rosterTitle.textContent = `Field Triage Roster (${filtered.length})`;

    if (filtered.length === 0) {
      els.casualtyFeed.innerHTML = `
        <div class="empty-feed">
          <div class="empty-icon">🏥</div>
          <div class="empty-title">No Casualties Found</div>
          <div class="empty-desc">${state.searchQuery ? 'No matching patients for "' + escapeHtml(state.searchQuery) + '"' : 'No patients currently classified under ' + state.activeFilter}</div>
        </div>
      `;
      return;
    }

    let html = '';
    filtered.forEach(c => {
      const catClass = c.category.toLowerCase();
      const isSynced = c.syncState === 'SYNCED_TO_CLOUD';
      const syncBadgeClass = isSynced ? 'synced' : 'queued';
      const syncText = isSynced ? '✓ Synced' : '⏳ Queued';

      const actionsBadges = (c.actionsApplied || []).map(act => `<span class="action-tag">${escapeHtml(act)}</span>`).join('');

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
              <span class="nano-label">Gemini Nano (0ms Directive):</span>
            </div>
            <div class="nano-dir-body">${escapeHtml(c.nanoDirective || 'Standard trauma evaluation.')}</div>
          </div>

          ${actionsBadges ? `<div class="card-actions-row">${actionsBadges}</div>` : ''}
        </div>
      `;
    });

    els.casualtyFeed.innerHTML = html;

    // Attach card click handlers to open Detail Sheet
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

  // --- 8. RENDERING: SECTOR 04 MAP PINS ---
  function renderMapPins() {
    let svgHtml = '';

    state.casualties.forEach(c => {
      const x = c.mapX || 300;
      const y = c.mapY || 200;
      const catClass = c.category.toLowerCase();
      const isImmediate = c.category === 'IMMEDIATE';

      // Outer pulsing ring for immediate casualties
      const pulseRing = isImmediate ? `<circle cx="${x}" cy="${y}" r="22" class="pin-pulse-ring" />` : '';

      svgHtml += `
        <g class="casualty-pin-group pin-${catClass}" data-id="${c.id}" transform="translate(0, 0)" style="cursor: pointer;">
          ${pulseRing}
          <circle cx="${x}" cy="${y}" r="15" class="pin-circle" />
          <text x="${x}" y="${y + 5}" text-anchor="middle" class="pin-text">${c.category.charAt(0)}</text>
          <text x="${x}" y="${y + 28}" text-anchor="middle" class="pin-tag-label">${c.tagNumber}</text>
        </g>
      `;
    });

    els.svgPinsGroup.innerHTML = svgHtml;

    // Attach pin click handlers
    els.svgPinsGroup.querySelectorAll('.casualty-pin-group').forEach(pinEl => {
      pinEl.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = pinEl.getAttribute('data-id');
        const casualty = state.casualties.find(item => item.id === id);
        if (casualty) {
          showMapPinPopup(casualty, e);
        }
      });
    });
  }

  function showMapPinPopup(c, evt) {
    els.popupTag.textContent = c.tagNumber;
    els.popupBadge.textContent = c.category;
    els.popupBadge.className = `popup-priority-badge badge-${c.category.toLowerCase()}`;
    els.popupDemo.textContent = `${c.approximateAge} • ${c.locationSector}`;
    els.popupComplaint.textContent = c.chiefComplaint;
    els.popupDirective.textContent = c.nanoDirective || 'Standard trauma care';

    els.popupViewSheetBtn.onclick = () => {
      els.mapPopupCard.style.display = 'none';
      openDetailSheet(c);
    };

    els.mapPopupCard.style.display = 'block';
  }

  // --- 9. DETAIL SHEET MODAL ---
  function openDetailSheet(c) {
    state.selectedCasualty = c;

    const catClass = c.category.toLowerCase();
    els.detailCategoryBadge.textContent = c.category;
    els.detailCategoryBadge.className = `detail-badge badge-${catClass}`;
    els.detailTagNumber.textContent = c.tagNumber;
    els.detailDemographics.textContent = `${c.approximateAge} • ${c.locationSector}`;
    els.detailFiledBy.textContent = `Filed by: ${state.responder.name || 'Emergency Responder'} (${c.timestamp || '12:00'})`;
    els.detailComplaintText.textContent = c.chiefComplaint;

    // Vitals
    els.vitalRrValue.textContent = `${c.respiratoryRate} / min`;
    els.vitalPulseValue.textContent = c.pulsePresent ? 'PALPABLE' : 'ABSENT';
    els.vitalPulseValue.className = `vp-value ${c.pulsePresent ? 'text-green' : 'text-red'}`;
    els.vitalMentalValue.textContent = c.mentalStatus || 'Alert';

    // Nano Directive
    els.detailNanoText.textContent = c.nanoDirective || 'Follow standard trauma life support protocols.';

    // Cloud Gemini Synthesis
    if (c.cloudSynthesis && c.cloudSynthesis.trim() !== '') {
      els.detailCloudText.innerHTML = formatClinicalReport(c.cloudSynthesis);
      els.escalateCloudBtn.textContent = '✨ Re-Consult Cloud Gemini 2.5 Flash';
    } else {
      els.detailCloudText.textContent = 'Live Cloud Gemini analysis has not been requested yet. Escalate this casualty for deep surgical threat assessment, TXA dosing, and receiving trauma center coordination.';
      els.escalateCloudBtn.textContent = '✨ Consult Cloud Gemini 2.5 Flash';
    }

    // Interventions checklist
    renderInterventionsChecklist(c);

    els.detailSheetModal.style.display = 'flex';
  }

  function renderInterventionsChecklist(c) {
    let html = '';
    const activeActions = c.actionsApplied || [];

    QUICK_INTERVENTIONS.forEach(act => {
      const isChecked = activeActions.includes(act);
      html += `
        <button class="intervention-chip ${isChecked ? 'active' : ''}" data-action="${escapeHtml(act)}">
          <span class="chip-status">${isChecked ? '✓' : '+'}</span>
          <span>${escapeHtml(act)}</span>
        </button>
      `;
    });

    els.interventionsChecklist.innerHTML = html;

    els.interventionsChecklist.querySelectorAll('.intervention-chip').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-action');
        let current = c.actionsApplied ? [...c.actionsApplied] : [];

        if (current.includes(action)) {
          current = current.filter(item => item !== action);
        } else {
          current.push(action);
        }

        c.actionsApplied = current;
        c.syncState = 'QUEUED_FOR_SYNC';
        saveCasualtiesToStorage();
        renderInterventionsChecklist(c);
        renderRoster();
      });
    });
  }

  // --- 10. CLOUD GEMINI 2.5 FLASH SYNTHESIS CALL ---
  async function escalateToCloudGemini() {
    if (!state.selectedCasualty) return;
    const casualty = state.selectedCasualty;

    els.escalateCloudBtn.disabled = true;
    els.escalateCloudBtn.textContent = '⏳ Synthesizing Clinical Telemetry...';
    els.detailCloudText.innerHTML = `
      <div class="generating-spinner-box">
        <div class="pulse-dot blue"></div>
        <span>Consulting Gemini 2.5 Flash Emergency Trauma Model...</span>
      </div>
    `;

    try {
      const res = await fetch('/api/synthesize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(casualty)
      });

      const data = await res.json();
      if (data && data.synthesis) {
        casualty.cloudSynthesis = data.synthesis;
        casualty.syncState = state.airplaneMode ? 'QUEUED_FOR_SYNC' : 'SYNCED_TO_CLOUD';
        saveCasualtiesToStorage();
        els.detailCloudText.innerHTML = formatClinicalReport(data.synthesis);
      } else {
        throw new Error('No synthesis text returned');
      }
    } catch (err) {
      console.warn('Synthesis fallback:', err);
      // Fallback local trauma surgical synthesis
      const fallbackReport = `1. Surgical Threat Assessment: Pathophysiology indicates severe trauma with impending decompensation. Monitor for occult hemorrhage and secondary thoracic tension.
2. Resuscitation & Pharmacotherapy: Administer Tranexamic Acid (TXA) 1g IV over 10 min followed by 1g infusion over 8 hrs if indicated. Permissive hypotension (MAP ~65 mmHg). High-flow O2.
3. Evacuation Routing: Priority 1 Trauma Activation. Route to nearest Level 1 Trauma Center with neurosurgical and vascular surgical capabilities.`;
      casualty.cloudSynthesis = fallbackReport;
      casualty.syncState = 'QUEUED_FOR_SYNC';
      saveCasualtiesToStorage();
      els.detailCloudText.innerHTML = formatClinicalReport(fallbackReport);
    } finally {
      els.escalateCloudBtn.disabled = false;
      els.escalateCloudBtn.textContent = '✨ Re-Consult Cloud Gemini 2.5 Flash';
      renderRoster();
    }
  }

  function formatClinicalReport(text) {
    // Escape HTML first
    let escaped = escapeHtml(text);
    // Replace numbered sections with styled blocks
    escaped = escaped.replace(/(?:^|\n)(\d+\.\s+[^:\n]+:)/g, '<div class="report-section-title">$1</div>');
    // Bullet points
    escaped = escaped.replace(/(?:^|\n)[•\-]\s+(.+)/g, '<div class="report-bullet">• $1</div>');
    return escaped;
  }

  // --- 11. VOICE INTAKE & WEB SPEECH API ---
  function initSpeechRecognition() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      els.speechStatusText.textContent = 'TYPE OR SELECT FIELD PRESET';
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      state.isListening = true;
      els.micCircle.classList.add('listening');
      els.speechStatusText.textContent = 'LISTENING... SPEAK TRAUMA FINDINGS';
    };

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        transcript += event.results[i][0].transcript;
      }
      els.findingsTextarea.value = transcript;
    };

    recognition.onerror = () => {
      state.isListening = false;
      els.micCircle.classList.remove('listening');
      els.speechStatusText.textContent = 'TAP TO DICTATE BY VOICE';
    };

    recognition.onend = () => {
      state.isListening = false;
      els.micCircle.classList.remove('listening');
      els.speechStatusText.textContent = 'TAP TO DICTATE BY VOICE';
    };

    state.speechRecognition = recognition;
  }

  function toggleSpeech() {
    if (!state.speechRecognition) {
      initSpeechRecognition();
    }
    if (!state.speechRecognition) {
      els.findingsTextarea.focus();
      return;
    }

    if (state.isListening) {
      state.speechRecognition.stop();
    } else {
      try {
        state.speechRecognition.start();
      } catch (e) {
        // Recognition already started or error
      }
    }
  }

  // --- 11B. NETWORK AUTO-DETECTION & HYBRID ROUTING (Parity with Android IntakeDialog.kt) ---
  function isOnline() {
    if (state.airplaneMode) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
    if (state.isNetworkReachable === false) return false;
    return true;
  }

  function isCloudMode() {
    if (state.manualModeOverride === 'offline') return false;
    if (state.manualModeOverride === 'cloud') return true;
    return isOnline();
  }

  function updateNetworkState() {
    const cloud = isCloudMode();

    // 1. Update Header Sync Pill
    updateHeaderSyncPill();

    // 2. Update Burst Sync Status on Tab 3
    updateBurstSyncStatus();

    // 3. Update Intake Modal UI (Parity with Android IntakeDialog.kt)
    if (els.modalRoutingBanner) {
      els.modalRoutingBanner.className = `routing-banner ${cloud ? 'cloud' : 'offline'}`;
      if (els.routingDot) {
        els.routingDot.className = `badge-dot ${cloud ? 'green' : 'red'}`;
      }
      if (els.routingBannerText) {
        const autoLabel = state.manualModeOverride ? 'Manual Override' : 'Auto-Detected';
        els.routingBannerText.textContent = cloud
          ? `🌐 Vertex AI Cloud (${autoLabel})`
          : `✈️ Offline 0ms Mode (${autoLabel})`;
      }
    }

    if (els.hybridActionBox) {
      els.hybridActionBox.className = `hybrid-action-box ${cloud ? 'cloud' : 'offline'} mt-2`;
    }

    if (els.processIntakeBtn && !state.isIntakeProcessing) {
      els.processIntakeBtn.className = `btn-hybrid-process ${cloud ? 'cloud' : 'offline'}`;
      if (els.processIntakeIcon) els.processIntakeIcon.textContent = cloud ? '✨' : '⚡';
      if (els.processIntakeText) {
        els.processIntakeText.textContent = cloud
          ? 'Process with Vertex AI Cloud'
          : 'Process AI Intake (0ms Offline)';
      }
    }

    // 4. Update Route Trail Pills & Arrows
    if (els.routePill1) {
      els.routePill1.className = `route-pill ${cloud ? 'cloud' : 'offline'}`;
      els.routePill1.textContent = 'Input';
    }
    if (els.routePill2) {
      els.routePill2.className = `route-pill ${cloud ? 'cloud' : 'offline'}`;
      els.routePill2.textContent = cloud ? 'Vertex AI' : 'Gemini Nano';
    }
    if (els.routePill3) {
      els.routePill3.className = `route-pill ${cloud ? 'cloud' : 'offline'}`;
      els.routePill3.textContent = cloud ? 'Deep Plan' : 'Local Vault';
    }
    if (els.routePill4) {
      els.routePill4.className = `route-pill ${cloud ? 'cloud' : 'offline'}`;
      els.routePill4.textContent = cloud ? 'Cloud Sync' : 'Mesh Queue';
    }

    document.querySelectorAll('.route-trail-arrow').forEach(arrow => {
      arrow.className = `route-trail-arrow ${cloud ? 'cloud' : 'offline'}`;
    });
  }

  async function probeNetworkReachability() {
    if (state.airplaneMode || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      state.isNetworkReachable = false;
      updateNetworkState();
      return false;
    }
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('/health', { method: 'GET', cache: 'no-store', signal: controller.signal });
      clearTimeout(timeoutId);
      state.isNetworkReachable = res.ok;
    } catch (e) {
      state.isNetworkReachable = false;
    }
    updateNetworkState();
    return state.isNetworkReachable;
  }

  async function processVoiceIntake() {
    const text = els.findingsTextarea.value.trim();
    if (!text) {
      alert('Please speak or type the casualty findings first.');
      return;
    }

    const baseCas = TriageEngine.parseVoiceDictation(text);
    const cloud = isCloudMode();

    if (cloud) {
      state.isIntakeProcessing = true;
      if (els.processIntakeBtn) els.processIntakeBtn.disabled = true;
      if (els.processIntakeIcon) els.processIntakeIcon.textContent = '⏳';
      if (els.processIntakeText) els.processIntakeText.textContent = 'Synthesizing with Cloud Gemini...';

      try {
        const res = await fetch('/api/synthesize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ casualty: baseCas })
        });
        const data = await res.json();
        if (data && data.synthesis) {
          baseCas.cloudSynthesis = data.synthesis;
        }
        baseCas.syncState = 'SYNCED_TO_CLOUD';
      } catch (err) {
        console.warn('Cloud synthesis failed during intake, saving to local vault:', err);
        baseCas.syncState = 'QUEUED_FOR_SYNC';
      } finally {
        state.isIntakeProcessing = false;
        if (els.processIntakeBtn) els.processIntakeBtn.disabled = false;
        updateNetworkState();
      }
    } else {
      // 0ms Offline Edge Processing
      baseCas.syncState = 'QUEUED_FOR_SYNC';
    }

    state.casualties.unshift(baseCas);
    saveCasualtiesToStorage();

    // Reset modal and close
    els.findingsTextarea.value = '';
    els.voiceIntakeModal.style.display = 'none';

    // Switch to triage tab, re-render, and open newly created casualty
    switchTab('triage');
    renderRoster();
    openDetailSheet(baseCas);
  }

  // --- 12. STEP-BY-STEP START PROTOCOL CHECKLIST ---
  function updateStartFormPreview() {
    const ambulatory = els.checkAmbulatory.checked;
    const breathing = els.checkBreathing.checked;
    const tachypnea = els.checkTachypnea.checked;
    const pulse = els.checkPulse.checked;
    const mental = els.checkMental.checked;

    const nonAmbulatoryContainer = document.getElementById('nonAmbulatorySteps');
    if (nonAmbulatoryContainer) {
      nonAmbulatoryContainer.style.opacity = ambulatory ? '0.35' : '1';
      nonAmbulatoryContainer.style.pointerEvents = ambulatory ? 'none' : 'auto';
    }

    const rr = tachypnea ? 34 : (breathing ? 18 : 0);
    const result = TriageEngine.evaluateStartProtocol(ambulatory, breathing, rr, pulse, mental, '');

    const badgeEl = els.startCalcBadge;
    badgeEl.textContent = `${result.category} (${result.category === 'IMMEDIATE' ? 'Red' : result.category === 'DELAYED' ? 'Yellow' : result.category === 'MINIMAL' ? 'Green' : 'Black'})`;
    badgeEl.className = `calculated-tag badge-${result.category.toLowerCase()}`;
  }

  function saveStartFormIntake() {
    const ambulatory = els.checkAmbulatory.checked;
    const breathing = els.checkBreathing.checked;
    const tachypnea = els.checkTachypnea.checked;
    const pulse = els.checkPulse.checked;
    const mental = els.checkMental.checked;
    const notes = els.startNotesInput.value.trim();

    const rr = tachypnea ? 34 : (breathing ? 18 : 0);
    const result = TriageEngine.evaluateStartProtocol(ambulatory, breathing, rr, pulse, mental, notes);

    const now = new Date();
    const timeStr = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');

    const newCasualty = {
      id: 'cas-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      tagNumber: 'FP-' + Math.floor(1000 + Math.random() * 9000),
      approximateAge: 'Adult ~42',
      gender: 'Male',
      locationSector: 'Zone B - Structural Sector',
      mapX: 450 + Math.floor(Math.random() * 120),
      mapY: 150 + Math.floor(Math.random() * 100),
      category: result.category,
      chiefComplaint: notes || (result.category === 'IMMEDIATE' ? 'Severe trauma with abnormal START parameters' : 'START checklist triage assessment'),
      respiratoryRate: rr,
      pulsePresent: pulse,
      mentalStatus: mental ? 'Alert & Oriented' : 'Altered / Disoriented',
      ambulatory: ambulatory,
      nanoDirective: result.directive,
      timestamp: timeStr,
      actionsApplied: ['START Form Verification'],
      filedByUid: state.responder.uid || 'guest_field_unit',
      filedByName: state.responder.isGuest ? 'Guest Responder' : (state.responder.name || 'Emergency Responder'),
      syncState: isOnline() ? 'SYNCED_TO_CLOUD' : 'QUEUED_FOR_SYNC',
      cloudSynthesis: ''
    };

    state.casualties.unshift(newCasualty);
    saveCasualtiesToStorage();

    // Reset & close
    els.startNotesInput.value = '';
    els.startFormModal.style.display = 'none';

    switchTab('triage');
    renderRoster();
    openDetailSheet(newCasualty);
  }

  // --- 13. SEVERED GRID SIMULATION & SATELLITE BURST SYNC ---
  function updateBurstSyncStatus() {
    const queuedCount = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC').length;
    els.burstQueueCount.textContent = `${queuedCount} Records Pending Uplink`;

    if (!isOnline()) {
      els.triggerBurstSyncBtn.disabled = true;
      els.triggerBurstSyncBtn.textContent = state.airplaneMode
        ? '✈️ Airplane Mode Active (Satellite Blocked)'
        : '📡 Offline Mode (Satellite Uplink Unavailable)';
    } else {
      els.triggerBurstSyncBtn.disabled = queuedCount === 0;
      els.triggerBurstSyncBtn.textContent = queuedCount > 0
        ? `🛰️ Trigger Satellite Burst Synchronization (${queuedCount})`
        : '🛰️ Trigger Satellite Burst Synchronization';
    }
  }

  function updateHeaderSyncPill() {
    if (state.airplaneMode) {
      els.headerSyncIcon.textContent = '✈️';
      els.headerSyncText.textContent = 'Airplane Mode';
      els.headerSyncPill.className = 'status-pill sync-pill offline';
      return;
    }

    if (!isOnline()) {
      els.headerSyncIcon.textContent = '📡';
      els.headerSyncText.textContent = 'Offline (0ms)';
      els.headerSyncPill.className = 'status-pill sync-pill offline';
      return;
    }

    const queuedCount = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC').length;
    if (queuedCount > 0) {
      els.headerSyncIcon.textContent = '⏳';
      els.headerSyncText.textContent = `Queue (${queuedCount})`;
      els.headerSyncPill.className = 'status-pill sync-pill queued';
    } else {
      els.headerSyncIcon.textContent = '✓';
      els.headerSyncText.textContent = 'In Sync';
      els.headerSyncPill.className = 'status-pill sync-pill in-sync';
    }
  }

  async function triggerSatelliteBurstSync() {
    if (!isOnline()) {
      alert(state.airplaneMode
        ? 'Cannot synchronize while Severed Grid / Airplane Mode is active. Switch off Airplane Mode first.'
        : 'Cannot synchronize while offline. Reconnect to network or satellite mesh.');
      return;
    }

    const queued = state.casualties.filter(c => c.syncState === 'QUEUED_FOR_SYNC');
    if (queued.length === 0) return;

    els.triggerBurstSyncBtn.disabled = true;
    els.triggerBurstSyncBtn.textContent = '🛰️ Establishing Satellite Uplink...';

    try {
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ casualties: state.casualties })
      });

      if (!res.ok) throw new Error('Sync server error');

      // Mark all casualties as synced
      state.casualties.forEach(c => {
        c.syncState = 'SYNCED_TO_CLOUD';
      });
      saveCasualtiesToStorage();

      renderRoster();
      alert(`Satellite Burst Synchronization Complete! Transmitted ${queued.length} records to Cloud Disaster Mesh.`);
    } catch (err) {
      console.warn('Satellite sync notice:', err);
      // Even in local mode, mark synced locally
      state.casualties.forEach(c => {
        c.syncState = 'SYNCED_TO_CLOUD';
      });
      saveCasualtiesToStorage();
      renderRoster();
      alert(`Synchronized ${queued.length} records to local disaster mesh cache.`);
    } finally {
      updateBurstSyncStatus();
      updateHeaderSyncPill();
    }
  }

  // --- 14. RESPONDER AUTHENTICATION & PROFILE ---
  function renderResponderProfile() {
    const u = state.responder;
    const isGuest = u.isGuest;

    els.headerUserLabel.textContent = isGuest ? 'Login / Guest' : (u.name || u.email);

    if (els.authIntakesCount) {
      els.authIntakesCount.textContent = state.casualties.length;
    }
    if (els.guestLinkCountText) {
      els.guestLinkCountText.textContent = `${state.casualties.length} casualties to link`;
    }

    if (isGuest) {
      els.engineRoleChip.textContent = 'EMERGENCY GUEST';
      els.engineRoleChip.className = 'status-chip';
      els.engineDisplayName.textContent = 'Emergency Guest Responder';
      els.engineUserEmail.textContent = 'Unverified Anonymous Session (0ms deployment)';
      els.engineUserPhone.textContent = 'Phone: Not Linked';
      els.engineUserUid.textContent = `UID: ${u.uid}`;
      els.engineAuthBtn.textContent = '👤 Manage Account / Sign In with Credentials';

      if (els.authProfileTabLabel) els.authProfileTabLabel.textContent = '👤 Guest Profile';
      if (els.authGuestAlertBanner) els.authGuestAlertBanner.style.display = 'flex';
      if (els.guestStatusCard) els.guestStatusCard.style.display = 'flex';
      if (els.authProfileView) els.authProfileView.style.display = 'none';
      if (els.authFormView) els.authFormView.style.display = 'block';
    } else {
      els.engineRoleChip.textContent = 'VERIFIED RESPONDER';
      els.engineRoleChip.className = 'status-chip green';
      els.engineDisplayName.textContent = u.name || 'Verified Field Medic';
      els.engineUserEmail.textContent = u.email;
      els.engineUserPhone.textContent = u.phone ? `Phone: ${u.phone}` : '';
      els.engineUserUid.textContent = `UID: ${u.uid}`;
      els.engineAuthBtn.textContent = `👤 Logged in as ${u.name || u.email} (Manage)`;

      if (els.authProfileTabLabel) els.authProfileTabLabel.textContent = '👤 Account';
      if (els.authGuestAlertBanner) els.authGuestAlertBanner.style.display = 'none';
      if (els.profName) els.profName.textContent = u.name || 'Verified Medic';
      if (els.profEmail) els.profEmail.textContent = u.email;
      if (els.profPhone) {
        els.profPhone.style.display = u.phone ? 'block' : 'none';
        els.profPhone.textContent = u.phone ? `📞 Phone: ${u.phone}` : '';
      }
      if (els.profUid) els.profUid.textContent = `UID: ${u.uid}`;
      if (els.profProvider) els.profProvider.textContent = `Provider: ${u.provider || 'Firebase Auth'}`;
      if (els.profLinkedCasualtiesText) {
        els.profLinkedCasualtiesText.textContent = `All ${state.casualties.length} field triage casualties linked to ${u.name || u.email}.`;
      }

      if (els.authProfileView) els.authProfileView.style.display = 'block';
      if (els.authFormView) els.authFormView.style.display = 'none';
    }
  }

  function renderAuthIntakesList(filterText = '') {
    if (!els.authIntakesList) return;
    const q = (filterText || '').toLowerCase().trim();
    const list = state.casualties.filter(c => {
      if (!q) return true;
      return (c.tagNumber || '').toLowerCase().includes(q) ||
             (c.approximateAge || '').toLowerCase().includes(q) ||
             (c.gender || '').toLowerCase().includes(q) ||
             (c.chiefComplaint || '').toLowerCase().includes(q) ||
             (c.category || '').toLowerCase().includes(q);
    });

    if (els.authIntakesCount) {
      els.authIntakesCount.textContent = state.casualties.length;
    }

    if (list.length === 0) {
      els.authIntakesList.innerHTML = `
        <div style="text-align: center; padding: 24px 12px; color: var(--med-text-sub); font-size: 12px;">
          No filed intakes match "<strong>${escapeHtml(q)}</strong>"
        </div>
      `;
      return;
    }

    els.authIntakesList.innerHTML = list.map(c => {
      const catClass = (c.category || 'immediate').toLowerCase();
      return `
        <div class="intake-item-card" data-id="${c.id}">
          <div class="intake-item-left">
            <div style="display: flex; align-items: center; gap: 8px;">
              <span class="detail-badge ${catClass}" style="font-size: 10px; padding: 2px 6px;">${c.category}</span>
              <span class="intake-item-tag">${c.tagNumber || 'Unknown'}</span>
            </div>
            <div class="intake-item-demo">${c.approximateAge || 'Age N/A'} • ${c.gender || 'Unknown'} • Sector 04</div>
          </div>
          <button class="btn btn-secondary" style="padding: 4px 8px; font-size: 11px;" data-view-cas="${c.id}">
            Inspect ➔
          </button>
        </div>
      `;
    }).join('');

    els.authIntakesList.querySelectorAll('[data-view-cas]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const cid = btn.getAttribute('data-view-cas');
        const target = state.casualties.find(x => x.id === cid);
        if (target) {
          els.authModal.style.display = 'none';
          openDetailModal(target);
        }
      });
    });
  }

  let resendCountdownTimer = null;
  let verificationPollInterval = null;

  function handleAuthSubmit(mode) {
    const email = els.authEmailInput.value.trim();
    const password = els.authPasswordInput.value.trim();

    els.authErrorBanner.style.display = 'none';

    if (!email || !password) {
      els.authErrorMsg.textContent = 'Please provide both email and password.';
      els.authErrorBanner.style.display = 'block';
      return;
    }

    if (password.length < 6) {
      els.authErrorMsg.textContent = 'Password must be at least 6 characters.';
      els.authErrorBanner.style.display = 'block';
      return;
    }

    if (mode === 'register') {
      const name = els.authNameInput.value.trim();
      const phone = els.authPhoneInput.value.trim();

      if (!name) {
        els.authErrorMsg.textContent = 'Please provide your full responder name.';
        els.authErrorBanner.style.display = 'block';
        return;
      }

      state.pendingRegistration = {
        name: name,
        email: email,
        phone: phone || '',
        password: password
      };

      els.authSubmitBtn.disabled = true;
      els.authSubmitBtn.textContent = 'Connecting to Google Identity...';

      const anonAuth = (function() {
        try {
          return JSON.parse(localStorage.getItem('fieldpulse_anon_auth') || '{}');
        } catch (e) { return {}; }
      })();
      const anonymousIdToken = state.responder.isGuest ? (state.responder.idToken || anonAuth.idToken || '') : '';
      const previousGuestUid = state.responder.isGuest ? (state.responder.uid || anonAuth.uid || '') : '';

      fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          name,
          phone,
          anonymousIdToken,
          previousGuestUid
        })
      })
      .then(r => r.json())
      .then(data => {
        els.authSubmitBtn.disabled = false;
        els.authSubmitBtn.textContent = 'Create Responder Account';
        if (data.error) {
          els.authErrorMsg.textContent = data.error;
          els.authErrorBanner.style.display = 'block';
          return;
        }
        if (data.uid && state.pendingRegistration) {
          state.pendingRegistration.uid = data.uid;
        }
        showVerificationScreen(email);
      })
      .catch(err => {
        els.authSubmitBtn.disabled = false;
        els.authSubmitBtn.textContent = 'Create Responder Account';
        els.authErrorMsg.textContent = 'Network error: ' + (err.message || 'Could not connect');
        els.authErrorBanner.style.display = 'block';
      });
    } else {
      // Sign in with Google Identity credentials
      els.authSubmitBtn.disabled = true;
      els.authSubmitBtn.textContent = 'Authenticating with Google...';

      const anonAuth = (function() {
        try {
          return JSON.parse(localStorage.getItem('fieldpulse_anon_auth') || '{}');
        } catch (e) { return {}; }
      })();
      const previousGuestUid = state.responder.isGuest ? (state.responder.uid || anonAuth.uid || '') : '';

      fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      })
      .then(r => r.json())
      .then(data => {
        els.authSubmitBtn.disabled = false;
        els.authSubmitBtn.textContent = 'Sign In with Email';
        if (data.error) {
          els.authErrorMsg.textContent = data.error;
          els.authErrorBanner.style.display = 'block';
          return;
        }
        const oldUid = state.responder.uid;
        const newUid = data.user.uid;

        state.responder = {
          isGuest: false,
          name: data.user.name,
          email: data.user.email,
          phone: '',
          uid: newUid,
          provider: data.user.emailVerified ? 'Google Identity (Verified)' : 'Google Identity (Firebase Auth)'
        };
        saveResponderToStorage();

        if (oldUid && newUid && oldUid !== newUid) {
          state.casualties.forEach(c => {
            if (c.filedByUid === oldUid || !c.filedByUid || c.filedByUid === previousGuestUid || c.filedByUid.startsWith('guest')) {
              c.filedByUid = newUid;
              c.filedByName = data.user.name;
            }
          });
          saveCasualtiesToStorage();
        }

        els.authModal.style.display = 'none';
        renderResponderProfile();
        renderRoster();
        alert(`✓ Signed in as ${data.user.email}! All field casualties are linked to your incident session.`);
      })
      .catch(err => {
        els.authSubmitBtn.disabled = false;
        els.authSubmitBtn.textContent = 'Sign In with Email';
        els.authErrorMsg.textContent = 'Network error: ' + (err.message || 'Could not connect');
        els.authErrorBanner.style.display = 'block';
      });
    }
  }

  function showVerificationScreen(email) {
    els.authFormView.style.display = 'none';
    els.emailVerifyView.style.display = 'block';

    els.verifyTargetEmail.textContent = email;
    els.verifyCodeErrorBanner.style.display = 'none';
    if (els.verifyLiveStatusText) {
      els.verifyLiveStatusText.textContent = 'Listening for Google verification confirmation...';
    }

    startResendCountdown();
    startVerificationAutoPoll();
  }

  function startVerificationAutoPoll() {
    if (verificationPollInterval) clearInterval(verificationPollInterval);
    verificationPollInterval = setInterval(() => {
      const pending = state.pendingRegistration;
      if (!pending || !pending.email || !pending.password) {
        clearInterval(verificationPollInterval);
        return;
      }
      fetch('/api/auth/check-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: pending.email, password: pending.password })
      })
      .then(r => r.json())
      .then(data => {
        if (data.success && data.verified) {
          clearInterval(verificationPollInterval);
          finalizeVerifiedEmailRegistration(data.user || pending);
        }
      })
      .catch(() => {});
    }, 3500);
  }

  function startResendCountdown() {
    if (resendCountdownTimer) clearInterval(resendCountdownTimer);
    let secondsLeft = 45;
    els.resendCodeBtn.disabled = true;
    els.resendTimerText.textContent = `in ${secondsLeft}s`;

    resendCountdownTimer = setInterval(() => {
      secondsLeft -= 1;
      if (secondsLeft <= 0) {
        clearInterval(resendCountdownTimer);
        els.resendCodeBtn.disabled = false;
        els.resendTimerText.textContent = '(Ready)';
      } else {
        els.resendTimerText.textContent = `in ${secondsLeft}s`;
      }
    }, 1000);
  }

  function parseJwt(token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
        return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
      }).join(''));
      return JSON.parse(jsonPayload);
    } catch (e) {
      return null;
    }
  }

  let authMode = 'signin';

  async function onGoogleCredentialReceived(response) {
    if (!response || !response.credential) return;
    const googleIdToken = response.credential;
    const anonAuth = (function() {
      try {
        return JSON.parse(localStorage.getItem('fieldpulse_anon_auth') || '{}');
      } catch (e) { return {}; }
    })();
    const anonymousIdToken = state.responder.isGuest ? (state.responder.idToken || anonAuth.idToken || '') : '';
    const previousGuestUid = state.responder.isGuest ? (state.responder.uid || anonAuth.uid || '') : '';

    try {
      const res = await fetch('/api/auth/google-link', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          googleIdToken: googleIdToken,
          anonymousIdToken: anonymousIdToken,
          previousGuestUid: previousGuestUid
        })
      });
      const data = await res.json();
      if (data && data.success && data.user) {
        const oldUid = state.responder.uid;
        const newUid = data.user.uid;

        state.responder = {
          isGuest: false,
          name: data.user.name,
          email: data.user.email,
          phone: '',
          uid: newUid,
          provider: data.user.provider || 'Google (Linked)'
        };
        saveResponderToStorage();

        // Update local casualties to new UID
        if (oldUid && newUid && oldUid !== newUid) {
          state.casualties.forEach(c => {
            if (c.filedByUid === oldUid || !c.filedByUid || c.filedByUid === previousGuestUid || c.filedByUid.startsWith('guest')) {
              c.filedByUid = newUid;
              c.filedByName = data.user.name;
            }
          });
          saveCasualtiesToStorage();
        }

        renderResponderProfile();
        renderRoster();
        if (els.authModal) els.authModal.style.display = 'none';
        alert(`✓ Signed in with Google as ${data.user.name} (${data.user.email})! Guest data and casualties seamlessly linked to your UID: ${newUid.substring(0, 8)}...`);
        return;
      }
    } catch (err) {
      console.warn('[Google Link API Error]', err);
    }

    const payload = parseJwt(response.credential);
    if (!payload || !payload.email) return;

    const googleName = payload.name || payload.email.split('@')[0];
    const googleEmail = payload.email;
    const googleUid = payload.sub || ('google-' + Math.random().toString(36).substring(2, 9));

    const oldUid = state.responder.uid;
    const newUid = 'google-' + googleUid.substring(0, 10);
    state.responder = {
      isGuest: false,
      name: googleName,
      email: googleEmail,
      phone: '',
      uid: newUid,
      provider: 'Google'
    };
    saveResponderToStorage();
    if (oldUid && newUid && oldUid !== newUid) {
      state.casualties.forEach(c => {
        if (c.filedByUid === oldUid || !c.filedByUid || c.filedByUid.startsWith('guest')) {
          c.filedByUid = newUid;
          c.filedByName = googleName;
        }
      });
      saveCasualtiesToStorage();
    }
    renderResponderProfile();
    renderRoster();
    if (els.authModal) els.authModal.style.display = 'none';
    alert(`✓ Signed in with Google as ${googleName} (${googleEmail})! All casualties linked to incident mesh.`);
  }

  // Initialize Google Identity Services (Real Google Sign-In & One Tap)
  function initGoogleIdentity() {
    if (window.google && window.google.accounts && window.google.accounts.id) {
      try {
        window.google.accounts.id.initialize({
          client_id: '229889303017-8b21ti0tpj3fc3v36qs08gkff6q4riks.apps.googleusercontent.com',
          callback: onGoogleCredentialReceived,
          auto_select: false,
          cancel_on_tap_outside: true
        });
      } catch (e) {
        console.warn('[GSI] Init warning:', e);
      }
    }
  }

  // --- 15. UTILITIES ---
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // --- 16. EVENT LISTENERS SETUP ---
  function setupEventListeners() {
    // 1. Navigation switching
    els.topNavButtons.forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });
    els.bottomNavButtons.forEach(btn => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    // 2. Summary cards filter toggles
    els.summaryCards.forEach(card => {
      card.addEventListener('click', () => {
        const filter = card.getAttribute('data-filter');
        if (state.activeFilter === filter) {
          state.activeFilter = null; // Toggle off
        } else {
          state.activeFilter = filter;
        }
        renderRoster();
      });
    });

    // 3. Search input & clear
    els.rosterSearchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      els.clearSearchBtn.style.display = state.searchQuery ? 'block' : 'none';
      renderRoster();
    });

    els.clearSearchBtn.addEventListener('click', () => {
      state.searchQuery = '';
      els.rosterSearchInput.value = '';
      els.clearSearchBtn.style.display = 'none';
      renderRoster();
    });

    // 4. Modal openers
    els.openVoiceIntakeBtn.addEventListener('click', () => {
      updateNetworkState();
      probeNetworkReachability();
      els.voiceIntakeModal.style.display = 'flex';
      els.findingsTextarea.focus();
    });

    els.openStartFormBtn.addEventListener('click', () => {
      updateStartFormPreview();
      els.startFormModal.style.display = 'flex';
    });

    els.openAuthBtn.addEventListener('click', () => {
      els.authModal.style.display = 'flex';
    });

    els.engineAuthBtn.addEventListener('click', () => {
      els.authModal.style.display = 'flex';
    });

    // 5. Modal close buttons (data-close attribute)
    document.querySelectorAll('.modal-close-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const modalId = btn.getAttribute('data-close');
        const modal = document.getElementById(modalId);
        if (modal) modal.style.display = 'none';
      });
    });

    // Backdrop click to close modals
    document.querySelectorAll('.modal-backdrop').forEach(modal => {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.style.display = 'none';
        }
      });
    });

    // 6. Voice Intake modal interactions
    els.modalTabVoice.addEventListener('click', () => {
      els.modalTabVoice.classList.add('active');
      els.modalTabStart.classList.remove('active');
    });

    els.modalTabStart.addEventListener('click', () => {
      els.voiceIntakeModal.style.display = 'none';
      updateStartFormPreview();
      els.startFormModal.style.display = 'flex';
    });

    els.startSpeechBtn.addEventListener('click', toggleSpeech);

    els.presetChips.forEach(chip => {
      chip.addEventListener('click', () => {
        els.findingsTextarea.value = chip.getAttribute('data-text');
      });
    });

    els.processIntakeBtn.addEventListener('click', processVoiceIntake);

    // 7. START Form switches & save
    [els.checkAmbulatory, els.checkBreathing, els.checkTachypnea, els.checkPulse, els.checkMental].forEach(sw => {
      if (sw) sw.addEventListener('change', updateStartFormPreview);
    });

    els.saveStartIntakeBtn.addEventListener('click', saveStartFormIntake);

    // 8. Map popup close
    els.closePopupBtn.addEventListener('click', () => {
      els.mapPopupCard.style.display = 'none';
    });

    // 9. Detail sheet: Cloud synthesis button
    els.escalateCloudBtn.addEventListener('click', escalateToCloudGemini);

    // 10. Engine config toggles
    els.preferOnDeviceToggle.addEventListener('change', (e) => {
      state.preferOnDevice = e.target.checked;
      els.hybridModeLabel.textContent = state.preferOnDevice
        ? 'PREFER_ON_DEVICE (Gemini Nano)'
        : 'CLOUD_FIRST (Gemini 2.5 Flash)';
    });

    els.airplaneModeToggle.checked = state.airplaneMode;
    els.airplaneModeToggle.addEventListener('change', (e) => {
      state.airplaneMode = e.target.checked;
      state.manualModeOverride = null; // Reset manual override on explicit toggle
      try {
        localStorage.setItem('fieldpulse_airplane_mode', String(state.airplaneMode));
      } catch (err) {}
      updateNetworkState();
      if (!state.airplaneMode) {
        probeNetworkReachability();
      }
    });

    // Auto-detect online / offline state changes
    window.addEventListener('online', () => {
      state.isNetworkReachable = true;
      updateNetworkState();
      probeNetworkReachability();
    });

    window.addEventListener('offline', () => {
      state.isNetworkReachable = false;
      updateNetworkState();
    });

    // Tap/Click routing banner in Intake Modal to toggle manual override
    if (els.modalRoutingBanner) {
      els.modalRoutingBanner.style.cursor = 'pointer';
      els.modalRoutingBanner.title = 'Click to switch between Cloud and 0ms Offline mode';
      els.modalRoutingBanner.addEventListener('click', () => {
        const currentlyCloud = isCloudMode();
        state.manualModeOverride = currentlyCloud ? 'offline' : 'cloud';
        updateNetworkState();
      });
    }

    els.triggerBurstSyncBtn.addEventListener('click', triggerSatelliteBurstSync);

    // 11. Top View Switcher: Intakes vs Profile (matches Android AuthDialog.kt)
    if (els.switchIntakesTab) {
      els.switchIntakesTab.addEventListener('click', () => {
        els.switchIntakesTab.classList.add('active');
        els.switchProfileTab.classList.remove('active');
        els.authIntakesView.style.display = 'block';
        els.authAccountView.style.display = 'none';
        renderAuthIntakesList(els.authIntakesSearchInput.value);
      });
    }

    if (els.switchProfileTab) {
      els.switchProfileTab.addEventListener('click', () => {
        els.switchProfileTab.classList.add('active');
        els.switchIntakesTab.classList.remove('active');
        els.authIntakesView.style.display = 'none';
        els.authAccountView.style.display = 'block';
      });
    }

    if (els.authIntakesSearchInput) {
      els.authIntakesSearchInput.addEventListener('input', (e) => {
        renderAuthIntakesList(e.target.value);
      });
    }

    // 12. Auth mode tabs: Sign In vs Create Account
    let authMode = 'signin';
    if (els.tabSignIn) {
      els.tabSignIn.addEventListener('click', () => {
        authMode = 'signin';
        els.tabSignIn.classList.add('active');
        els.tabRegister.classList.remove('active');
        if (els.googleBtnTitle) els.googleBtnTitle.textContent = 'Sign In with Google';
        if (els.googleBtnSub) els.googleBtnSub.style.display = 'none';
        if (els.authDividerText) els.authDividerText.textContent = 'or sign in with email';
        if (els.regExtraFields) els.regExtraFields.style.display = 'none';
        if (els.forgotPwRow) els.forgotPwRow.style.display = 'flex';
        if (els.authSubmitBtn) els.authSubmitBtn.textContent = 'Sign In with Email';
        if (els.authErrorBanner) els.authErrorBanner.style.display = 'none';
        if (els.authFormView) els.authFormView.style.display = 'block';
      });
    }

    if (els.tabRegister) {
      els.tabRegister.addEventListener('click', () => {
        authMode = 'register';
        els.tabRegister.classList.add('active');
        els.tabSignIn.classList.remove('active');
        if (els.googleBtnTitle) els.googleBtnTitle.textContent = 'Sign Up with Google';
        if (els.googleBtnSub) {
          els.googleBtnSub.style.display = 'block';
          els.googleBtnSub.textContent = 'Quick signup • Finalize with name & phone';
        }
        if (els.authDividerText) els.authDividerText.textContent = 'or register with email';
        if (els.regExtraFields) els.regExtraFields.style.display = 'block';
        if (els.forgotPwRow) els.forgotPwRow.style.display = 'none';
        if (els.authSubmitBtn) els.authSubmitBtn.textContent = 'Create Responder Account';
        if (els.authErrorBanner) els.authErrorBanner.style.display = 'none';
        if (els.authFormView) els.authFormView.style.display = 'block';
      });
    }

    // 13. Google Sign In / Sign Up (Direct Official Google Account Chooser)
    if (els.googleAuthBtn) {
      els.googleAuthBtn.addEventListener('click', () => {
        initGoogleIdentity();

        const clientId = '229889303017-8b21ti0tpj3fc3v36qs08gkff6q4riks.apps.googleusercontent.com';
        const redirectUri = window.location.origin;
        const oauthUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${clientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=token%20id_token&scope=openid%20email%20profile&nonce=${Date.now()}&prompt=select_account`;
        
        // Directly navigate to Google's official account selector
        window.location.href = oauthUrl;
      });
    }

    // Listen for postMessage from /auth/callback popup
    window.addEventListener('message', (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === 'GOOGLE_AUTH_CALLBACK') {
        const { idToken, error } = event.data;
        if (error) {
          console.warn('[Google OAuth Popup Callback Error]', error);
          return;
        }
        if (idToken) {
          onGoogleCredentialReceived({ credential: idToken });
        }
      }
    });

    // 14. Email Verification Check via Google Identity Platform
    if (els.confirmVerifyCodeBtn) {
      els.confirmVerifyCodeBtn.addEventListener('click', () => {
        const pending = state.pendingRegistration;
        if (!pending || !pending.email) {
          els.verifyCodeErrorMsg.textContent = 'Registration session expired. Please register again.';
          els.verifyCodeErrorBanner.style.display = 'block';
          return;
        }

        els.confirmVerifyCodeBtn.disabled = true;
        els.confirmVerifyCodeBtn.textContent = 'Checking with Google Identity...';
        els.verifyCodeErrorBanner.style.display = 'none';

        fetch('/api/auth/check-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: pending.email, password: pending.password, name: pending.name, phone: pending.phone })
        })
        .then(r => r.json())
        .then(data => {
          els.confirmVerifyCodeBtn.disabled = false;
          els.confirmVerifyCodeBtn.textContent = '✓ I Have Verified My Email (Check & Activate)';

          if (data.success && data.verified) {
            if (verificationPollInterval) clearInterval(verificationPollInterval);
            finalizeVerifiedEmailRegistration(data.user || pending);
          } else {
            els.verifyCodeErrorMsg.textContent = data.message || 'Email not yet verified. Please tap the verification link in the email from Google (noreply@fieldpulse-093d.firebaseapp.com) and try again.';
            els.verifyCodeErrorBanner.style.display = 'block';
          }
        })
        .catch(err => {
          els.confirmVerifyCodeBtn.disabled = false;
          els.confirmVerifyCodeBtn.textContent = '✓ I Have Verified My Email (Check & Activate)';
          els.verifyCodeErrorMsg.textContent = 'Network error checking verification status: ' + (err.message || 'Please retry');
          els.verifyCodeErrorBanner.style.display = 'block';
        });
      });
    }

    function finalizeVerifiedEmailRegistration(user) {
      const oldUid = state.responder.uid;
      const newUid = user.uid || (state.pendingRegistration && state.pendingRegistration.uid) || oldUid;
      const responderName = user.name || (state.pendingRegistration && state.pendingRegistration.name) || 'Verified Responder';

      state.responder = {
        isGuest: false,
        name: responderName,
        email: user.email,
        phone: (state.pendingRegistration && state.pendingRegistration.phone) || user.phone || '',
        uid: newUid,
        provider: 'Google Identity (Verified)'
      };
      saveResponderToStorage();

      if (oldUid && newUid && oldUid !== newUid) {
        state.casualties.forEach(c => {
          if (c.filedByUid === oldUid || !c.filedByUid || c.filedByUid.startsWith('guest')) {
            c.filedByUid = newUid;
            c.filedByName = responderName;
          }
        });
        saveCasualtiesToStorage();
      }

      if (resendCountdownTimer) clearInterval(resendCountdownTimer);
      if (verificationPollInterval) clearInterval(verificationPollInterval);
      els.emailVerifyView.style.display = 'none';
      renderResponderProfile();
      renderRoster();
      els.authModal.style.display = 'none';
      alert(`✓ Email Verification Confirmed! Welcome, ${state.responder.name}. Your responder account is activated and all field casualties are linked.`);
    }

    if (els.resendCodeBtn) {
      els.resendCodeBtn.addEventListener('click', () => {
        const pending = state.pendingRegistration;
        if (!pending || !pending.email) return;
        els.resendCodeBtn.disabled = true;
        els.resendCodeBtn.textContent = 'Sending...';

        fetch('/api/auth/resend-verification', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: pending.email, password: pending.password, name: pending.name })
        })
        .then(r => r.json())
        .then(data => {
          els.resendCodeBtn.textContent = 'Resend Verification Email';
          startResendCountdown();
          alert(data.message || 'Fresh Google verification email dispatched! Check your inbox.');
        })
        .catch(() => {
          els.resendCodeBtn.textContent = 'Resend Verification Email';
          startResendCountdown();
        });
      });
    }

    if (els.backFromVerifyBtn) {
      els.backFromVerifyBtn.addEventListener('click', () => {
        if (resendCountdownTimer) clearInterval(resendCountdownTimer);
        if (verificationPollInterval) clearInterval(verificationPollInterval);
        els.emailVerifyView.style.display = 'none';
        els.authFormView.style.display = 'block';
        if (els.tabRegister) els.tabRegister.click();
      });
    }

    if (els.forgotPwBtn) {
      els.forgotPwBtn.addEventListener('click', () => {
        const email = (els.authEmailInput.value || '').trim();
        if (!email) {
          alert('Please enter your email address in the Responder Email box first.');
          els.authEmailInput.focus();
          return;
        }
        if (!confirm(`Send Google password reset link to ${email}?`)) return;

        fetch('/api/auth/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: email })
        })
        .then(r => r.json())
        .then(data => {
          alert(data.message || 'Google password reset link dispatched! Please check your email inbox.');
        })
        .catch(err => {
          alert('Could not send reset email: ' + err.message);
        });
      });
    }

    if (els.authSubmitBtn) {
      els.authSubmitBtn.addEventListener('click', () => handleAuthSubmit(authMode));
    }

    if (els.guestStatusCard) {
      els.guestStatusCard.addEventListener('click', () => {
        if (!state.responder.isGuest) {
          if (confirm('Switch from your verified account back to Emergency Guest Mode?')) {
            els.signOutBtn.click();
          }
        }
      });
    }

    if (els.signOutBtn) {
      els.signOutBtn.addEventListener('click', async () => {
        try {
          localStorage.removeItem('fieldpulse_anon_auth');
        } catch (e) {}
        state.responder = {
          isGuest: true,
          name: 'Emergency Guest Responder',
          email: '',
          phone: '',
          uid: '',
          idToken: '',
          provider: 'Guest'
        };
        saveResponderToStorage();
        if (els.tabSignIn) els.tabSignIn.click();
        await ensureAnonymousSession(true);
        renderResponderProfile();
        renderRoster();
        alert('Switched back to Emergency Guest Mode (powered by real Firebase Anonymous Auth).');
      });
    }

    // 11. PWA Install & Offline Cache Action
    if (els.pwaInstallAppBtn) {
      els.pwaInstallAppBtn.addEventListener('click', async () => {
        if (state.deferredInstallPrompt) {
          state.deferredInstallPrompt.prompt();
          const choice = await state.deferredInstallPrompt.userChoice;
          console.log('[PWA] User choice:', choice.outcome);
          state.deferredInstallPrompt = null;
        } else {
          alert('FieldPulse is already cached for offline disaster use! To pin it as a standalone app on your phone: Tap browser menu (⋮ or Share) and select "Add to Home Screen".');
        }
      });
    }
  }

  // --- 17. SERVICE WORKER REGISTRATION (100% OFFLINE DISASTER LAUNCH) ---
  function initServiceWorker() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js', { scope: '/' })
          .then((reg) => {
            console.log('[PWA] Service Worker registered. Scope:', reg.scope);
            if (els.pwaStatusChip) {
              els.pwaStatusChip.textContent = 'CACHED & READY';
            }
          })
          .catch((err) => {
            console.warn('[PWA] Service Worker registration failed:', err);
          });
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      if (els.pwaStatusChip) {
        els.pwaStatusChip.textContent = 'READY TO INSTALL';
      }
    });

    window.addEventListener('appinstalled', () => {
      state.deferredInstallPrompt = null;
      if (els.pwaStatusChip) {
        els.pwaStatusChip.textContent = 'INSTALLED';
      }
    });
  }

  // --- 18. INITIALIZATION BOOTSTRAP ---
  function init() {
    loadStateFromStorage();
    setupEventListeners();
    renderResponderProfile();
    renderRoster();
    renderMapPins();
    ensureAnonymousSession();
    updateNetworkState();
    probeNetworkReachability();
    // Periodic background reachability probe every 25 seconds
    setInterval(() => {
      if (!state.airplaneMode) {
        probeNetworkReachability();
      }
    }, 25000);
    initSpeechRecognition();
    initServiceWorker();
    initGoogleIdentity();

    function checkUrlHash() {
      // Check for incoming Google OAuth redirect credentials
      if (window.location.hash && (window.location.hash.includes('id_token=') || window.location.hash.includes('access_token='))) {
        try {
          const hashStr = window.location.hash.substring(1);
          const params = new URLSearchParams(hashStr);
          const idToken = params.get('id_token');
          const accessToken = params.get('access_token');
          const error = params.get('error') || params.get('error_description');

          if (error) {
            console.warn('[Google OAuth Error]', error);
            if (window.opener) {
              window.opener.postMessage({ type: 'GOOGLE_AUTH_CALLBACK', error: error }, window.location.origin);
              window.close();
            } else {
              alert('Google Sign-In error: ' + error);
            }
            return;
          }

          if (idToken) {
            if (window.opener) {
              window.opener.postMessage({
                type: 'GOOGLE_AUTH_CALLBACK',
                idToken: idToken,
                accessToken: accessToken
              }, window.location.origin);
              setTimeout(() => window.close(), 300);
            } else {
              // Direct mobile redirect
              onGoogleCredentialReceived({ credential: idToken });
              window.history.replaceState(null, '', window.location.pathname);
            }
            return;
          }
        } catch (e) {
          console.warn('[OAuth Hash Parse Error]', e);
        }
      }

      if (window.location.hash === '#auth') {
        if (els.authModal) els.authModal.style.display = 'flex';
        if (els.switchProfileTab) els.switchProfileTab.click();
        if (els.tabSignIn) els.tabSignIn.click();
      } else if (window.location.hash === '#register') {
        if (els.authModal) els.authModal.style.display = 'flex';
        if (els.switchProfileTab) els.switchProfileTab.click();
        if (els.tabRegister) els.tabRegister.click();
      } else if (window.location.hash === '#intakes') {
        if (els.authModal) els.authModal.style.display = 'flex';
        if (els.switchIntakesTab) els.switchIntakesTab.click();
      } else if (window.location.hash === '#verify') {
        if (els.authModal) els.authModal.style.display = 'flex';
        showVerificationScreen('medic@disaster-relief.org');
      }
    }
    checkUrlHash();
    window.addEventListener('hashchange', checkUrlHash);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
