// סל-בטוח (SafeCart AI) — Interactive Application Controller

// Live Gemini Proxy Endpoints (hosted on Vercel — works for both Vercel & GitHub Pages!)
const DEFAULT_AI_PROXY_URL = 'https://safecart-app.vercel.app/api/chat';
const DEFAULT_VISION_PROXY_URL = 'https://safecart-app.vercel.app/api/scan';

const appState = {
  currentScreen: 'entry', // 'entry' | 'scan'
  selectedAccountId: 'shira_yonatan',
  guestRestrictions: ['gluten_free'],
  guestCustomRestrictions: [],
  activeProfile: null,
  shoppingList: [],
  shoppingListCollapsed: false,
  cameraMode: 'webcam', // 'webcam' | 'shelf' (tries real webcam first, falls back to Figma shelf)
  cameraFacingMode: 'environment', // 'environment' (rear) | 'user' (front)
  webcamStream: null,
  webcamAvailable: false,
  autoScanEnabled: true,
  autoScanInterval: null,
  detectionsLocked: false,
  visionBusy: false,
  liveDetections: [], // [{ productId, category, box, items }]
  scannedOverrides: {}, // { [productId]: true } once verified via Ingredient Label Scanner
  aiRecommendations: [],
  chatMessages: [],
  aiBusy: false,
  activeProductId: null,
  activeRedSourceProductId: null,
  scannerTimer: null,
  a11yLarge: false,
  currentBayId: 'bay1',
  visitedBays: new Set(['bay1']),
  voiceRecognition: null,
  isListening: false,
};

// ============================================================================
// INITIALIZATION
// ============================================================================

document.addEventListener('DOMContentLoaded', () => {
  initEntryScreen();
  initScanScreenControls();
  initModals();
  initShelfPanning();
});

function initEntryScreen() {
  // Demo account selection chips
  document.querySelectorAll('.account-chip').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.account-chip').forEach((b) => b.classList.remove('selected'));
      btn.classList.add('selected');
      appState.selectedAccountId = btn.dataset.accountId;
    });
  });

  // Render guest dietary restriction chips
  renderGuestRestrictionChips();
  renderGuestCustomTags();

  // Add custom restriction in guest mode
  const customInput = document.getElementById('guest-custom-input');
  const addCustom = () => {
    const val = customInput.value.trim();
    if (!val) return;
    if (!appState.guestCustomRestrictions.includes(val)) {
      appState.guestCustomRestrictions.push(val);
      renderGuestCustomTags();
    }
    customInput.value = '';
  };
  document.getElementById('btn-add-custom-restriction').addEventListener('click', addCustom);
  customInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addCustom();
    }
  });

  // Login via NFC / Account → goes automatically to Screen 2 (Shelf Scanning)
  document.getElementById('btn-nfc-login').addEventListener('click', () => {
    const account = DEMO_ACCOUNTS.find((a) => a.id === appState.selectedAccountId) || DEMO_ACCOUNTS[0];
    startSessionWithAccount(account);
  });

  // QR login shortcut (keep direct user gesture for tablet/iOS Safari camera permission!)
  document.getElementById('btn-qr-login').addEventListener('click', () => {
    const account = DEMO_ACCOUNTS.find((a) => a.id === appState.selectedAccountId) || DEMO_ACCOUNTS[0];
    startSessionWithAccount(account);
    showToast(`קוד QR נסרק — חובר הפרופיל של ${account.displayName}`);
  });

  // Guest quick shop → goes automatically to Screen 2
  document.getElementById('btn-guest-start').addEventListener('click', () => {
    startSessionAsGuest();
  });

  // Help & A11y on Entry screen
  document.getElementById('btn-entry-help').addEventListener('click', () => {
    showToast('בחרו חשבון קיים (NFC) או סמנו מגבלות כאורח כדי להתחיל סריקת מדף בזמן אמת.');
  });

  document.getElementById('btn-a11y-entry').addEventListener('click', toggleA11y);
}

function renderGuestRestrictionChips() {
  const container = document.getElementById('guest-restriction-chips');
  container.innerHTML = '';
  RESTRICTION_CATALOG.forEach((item) => {
    const isActive = appState.guestRestrictions.includes(item.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `restriction-chip${isActive ? ' active' : ''}`;
    btn.innerHTML = `<span class="restriction-check">✓</span><span>${item.label}</span>`;
    btn.addEventListener('click', () => {
      if (appState.guestRestrictions.includes(item.id)) {
        appState.guestRestrictions = appState.guestRestrictions.filter((id) => id !== item.id);
      } else {
        appState.guestRestrictions.push(item.id);
      }
      renderGuestRestrictionChips();
    });
    container.appendChild(btn);
  });
}

function renderGuestCustomTags() {
  const container = document.getElementById('guest-custom-tags');
  container.innerHTML = '';
  appState.guestCustomRestrictions.forEach((term) => {
    const pill = document.createElement('span');
    pill.className = 'custom-tag-pill';
    pill.innerHTML = `<span>ללא ${escapeHtml(term)}</span><button type="button" class="custom-tag-remove" aria-label="הסר ${escapeHtml(term)}">×</button>`;
    pill.querySelector('.custom-tag-remove').addEventListener('click', () => {
      appState.guestCustomRestrictions = appState.guestCustomRestrictions.filter((t) => t !== term);
      renderGuestCustomTags();
    });
    container.appendChild(pill);
  });
}

// ============================================================================
// SESSION START & NAVIGATION (Screen 1 <-> Screen 2)
// ============================================================================

function startSessionWithAccount(account) {
  appState.activeProfile = {
    id: account.id,
    isGuest: false,
    displayName: account.displayName,
    subtitle: account.subtitle,
    members: JSON.parse(JSON.stringify(account.members)),
    restrictions: [...account.restrictions],
    customRestrictions: [...account.customRestrictions],
  };
  appState.shoppingList = JSON.parse(JSON.stringify(account.shoppingList));
  enterScanningScreen();
}

function startSessionAsGuest() {
  const activeLabels = appState.guestRestrictions.map(
    (id) => RESTRICTION_CATALOG.find((r) => r.id === id)?.short || id
  );
  const customLabels = appState.guestCustomRestrictions.map((c) => `ללא ${c}`);
  const summaryParts = [...activeLabels, ...customLabels];

  appState.activeProfile = {
    id: 'guest',
    isGuest: true,
    displayName: 'אורח',
    subtitle: 'קנייה מהירה ללא אפליקציה',
    members: [
      {
        id: 'guest_member',
        name: 'קנייה כאורח',
        initial: 'א',
        color: '#2F7D6E',
        summary: summaryParts.length ? summaryParts.join(' · ') : 'ללא מגבלות מוגדרות',
        restrictions: [...appState.guestRestrictions],
      },
    ],
    restrictions: [...appState.guestRestrictions],
    customRestrictions: [...appState.guestCustomRestrictions],
  };
  // Starter guest list with Crisp Oats so the flashing shopping-list indicator can be seen right away
  appState.shoppingList = [
    { id: 'g_1', name: 'Crisp Oats', productId: 'crisp_oats', category: 'דגני בוקר', checked: false },
  ];
  enterScanningScreen();
}

function enterScanningScreen() {
  appState.currentScreen = 'scan';
  appState.scannedOverrides = {};
  appState.shoppingListCollapsed = false;
  appState.chatMessages = [];
  appState.currentBayId = 'bay1';
  appState.visitedBays = new Set(['bay1']);

  const panVp = document.getElementById('shelf-pan-viewport');
  if (panVp) panVp.scrollLeft = 0;

  document.getElementById('screen-entry').classList.remove('active');
  document.getElementById('screen-scan').classList.add('active');

  // Seed initial contextual camera AI recommendations
  buildInitialAIRecommendations();

  updateTopBarProfile();
  renderShoppingList();
  updateShoppingListCollapseUI();
  renderARFrames();
  renderAIRecommendations();
  renderAISuggestedQuestions();
  renderChatThread();

  // Try Real Webcam FIRST, automatically falling back to Figma shelf photo if unavailable
  activateCameraMode('webcam', { autoFallback: true });
}

function returnToEntryScreen() {
  stopVoiceInput();
  stopWebcam();
  closeAllModals();
  appState.currentScreen = 'entry';
  document.getElementById('screen-scan').classList.remove('active');
  document.getElementById('screen-entry').classList.add('active');
}

// ============================================================================
// SCREEN 2 CONTROLS: TOP MENU, COLLAPSIBLE LIST & CAMERA MODE
// ============================================================================

function initScanScreenControls() {
  // Left-side return to entry screen button (allows signing in as different user)
  document.getElementById('btn-return-entry').addEventListener('click', returnToEntryScreen);

  // Circular profile silhouette button -> opens profile details pop-up
  document.getElementById('btn-profile-popup').addEventListener('click', openProfileModal);

  // Accessibility Aa+
  document.getElementById('btn-a11y-scan').addEventListener('click', toggleA11y);

  // Camera Mode Switcher
  document.getElementById('btn-mode-webcam').addEventListener('click', () => {
    activateCameraMode('webcam', { autoFallback: true });
  });
  document.getElementById('btn-mode-shelf').addEventListener('click', () => {
    activateCameraMode('shelf', { autoFallback: false });
  });
  document.getElementById('btn-retry-webcam').addEventListener('click', () => {
    activateCameraMode('webcam', { autoFallback: true });
  });
  document.getElementById('btn-flip-camera').addEventListener('click', () => {
    appState.cameraFacingMode = appState.cameraFacingMode === 'environment' ? 'user' : 'environment';
    activateCameraMode('webcam', { autoFallback: true });
  });
  document.getElementById('btn-scan-now').addEventListener('click', () => {
    appState.detectionsLocked = false;
    runLiveCameraRecognition({ manual: true });
  });
  document.getElementById('btn-rescan-unlock').addEventListener('click', () => {
    unlockAndRescanCamera();
  });

  // Collapsible Shopping List header toggle (collapses to single row with ▼, AI expands!)
  document.getElementById('btn-toggle-shopping-list').addEventListener('click', () => {
    appState.shoppingListCollapsed = !appState.shoppingListCollapsed;
    updateShoppingListCollapseUI();
  });

  // AI Question Chat Form + Microphone Voice Input
  document.getElementById('ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    stopVoiceInput();
    const input = document.getElementById('ai-chat-input');
    const q = input.value.trim();
    if (!q) return;
    handleUserAIQuestion(q);
    input.value = '';
  });

  document.getElementById('btn-ai-mic').addEventListener('click', toggleVoiceInput);
  document.getElementById('btn-voice-stop').addEventListener('click', stopVoiceInput);

  // AI Settings Modal
  document.getElementById('btn-ai-settings').addEventListener('click', openAISettingsModal);
  document.getElementById('btn-close-ai-settings').addEventListener('click', closeAllModals);
  document.getElementById('btn-ai-settings-save').addEventListener('click', () => {
    const proxyUrl = document.getElementById('input-ai-proxy-url').value.trim();
    const directKey = document.getElementById('input-ai-direct-key').value.trim();
    if (proxyUrl) localStorage.setItem('safecart_ai_proxy_url', proxyUrl);
    else localStorage.removeItem('safecart_ai_proxy_url');
    if (directKey) localStorage.setItem('safecart_gemini_key', directKey);
    else localStorage.removeItem('safecart_gemini_key');
    updateAIEngineStatusBadge();
    closeAllModals();
    showToast('הגדרות עוזר ה-AI נשמרו ✓');
  });
  document.getElementById('btn-ai-settings-reset').addEventListener('click', () => {
    localStorage.removeItem('safecart_ai_proxy_url');
    localStorage.removeItem('safecart_gemini_key');
    document.getElementById('input-ai-proxy-url').value = DEFAULT_AI_PROXY_URL;
    document.getElementById('input-ai-direct-key').value = '';
    updateAIEngineStatusBadge();
    showToast('הגדרות AI אופסו לברירת מחדל');
  });

  updateAIEngineStatusBadge();
}

// ============================================================================
// VOICE INPUT (WEB SPEECH API — HEBREW RTL + HANDS-FREE AI QUESTIONS)
// ============================================================================

function toggleVoiceInput() {
  if (appState.isListening) {
    stopVoiceInput();
    return;
  }

  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    showToast('זיהוי דיבור אינו נתמך בדפדפן זה — נסו ב-Chrome או Safari, או הקלידו שאלה.');
    return;
  }

  try {
    const recognition = new SpeechRecognition();
    recognition.lang = 'he-IL';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    const input = document.getElementById('ai-chat-input');
    const statusText = document.getElementById('ai-voice-status-text');
    let finalTranscript = '';

    recognition.onstart = () => {
      appState.isListening = true;
      appState.voiceRecognition = recognition;
      updateVoiceUI(true);
      statusText.textContent = 'מאזין לשאלה שלך... דברו בעברית';
    };

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interim += transcript;
        }
      }
      const combined = (finalTranscript || interim).trim();
      if (combined) {
        input.value = combined;
        statusText.textContent = `"${combined}"`;
      }
    };

    recognition.onerror = (event) => {
      const msgMap = {
        'not-allowed': 'לא ניתנה הרשאה למיקרופון — אפשרו גישה למיקרופון בדפדפן.',
        'audio-capture': 'לא נמצא מיקרופון מחובר למכשיר.',
        'no-speech': 'לא זוהה דיבור — נסו ללחוץ שוב ולדבר קרוב למיקרופון.',
        'network': 'שגיאת רשת בזיהוי הדיבור — נסו שוב.',
      };
      if (event.error !== 'aborted') {
        showToast(msgMap[event.error] || 'לא הצלחנו לקלוט דיבור — נסו שוב.');
      }
      stopVoiceInput();
    };

    recognition.onend = () => {
      const spoken = (finalTranscript || input.value).trim();
      const wasListening = appState.isListening;
      appState.isListening = false;
      appState.voiceRecognition = null;
      updateVoiceUI(false);

      if (wasListening && spoken) {
        handleUserAIQuestion(spoken);
        input.value = '';
      }
    };

    recognition.start();
  } catch (err) {
    showToast('לא ניתן היה להפעיל את המיקרופון — בדקו הרשאות בדפדפן.');
    stopVoiceInput();
  }
}

function stopVoiceInput() {
  const rec = appState.voiceRecognition;
  appState.isListening = false;
  appState.voiceRecognition = null;
  updateVoiceUI(false);
  if (rec) {
    try { rec.abort(); } catch (_) {}
  }
}

function updateVoiceUI(listening) {
  const micBtn = document.getElementById('btn-ai-mic');
  const statusBar = document.getElementById('ai-voice-status');
  const input = document.getElementById('ai-chat-input');
  if (!micBtn || !statusBar || !input) return;

  micBtn.classList.toggle('listening', listening);
  micBtn.setAttribute('aria-pressed', String(listening));
  statusBar.classList.toggle('hidden', !listening);
  input.placeholder = listening ? 'מאזין... דברו כעת' : 'שאלו או דברו על מוצר...';
}

function updateTopBarProfile() {
  const p = appState.activeProfile;
  if (!p) return;
  const bay = AISLE_SECTIONS.find((s) => s.id === appState.currentBayId) || AISLE_SECTIONS[0];
  document.getElementById('scan-profile-label').textContent = `${bay.aisleTitle} · ${p.displayName}`;
  const totalRestrictions = (p.restrictions?.length || 0) + (p.customRestrictions?.length || 0);
  const badge = document.getElementById('profile-count-badge');
  badge.textContent = String(totalRestrictions);
  badge.classList.toggle('hidden', totalRestrictions === 0);
}

function updateShoppingListCollapseUI() {
  const panel = document.getElementById('shopping-list-panel');
  const btn = document.getElementById('btn-toggle-shopping-list');
  const triangle = document.getElementById('shopping-list-triangle');
  const collapsed = appState.shoppingListCollapsed;

  panel.classList.toggle('collapsed', collapsed);
  btn.setAttribute('aria-expanded', String(!collapsed));
  // ▲ when open (click to collapse); inverted triangle ▼ when collapsed (click to expand)
  triangle.textContent = collapsed ? '▼' : '▲';
}

// ============================================================================
// CAMERA ENGINE: REAL WEBCAM FIRST + FIGMA SHELF PHOTO FALLBACK
// ============================================================================

async function activateCameraMode(mode, { autoFallback = true } = {}) {
  const stage = document.getElementById('camera-stage');
  const btnWebcam = document.getElementById('btn-mode-webcam');
  const btnShelf = document.getElementById('btn-mode-shelf');
  const fallbackBanner = document.getElementById('camera-fallback-banner');
  const hintText = document.getElementById('camera-hint-text');

  if (mode === 'shelf') {
    stopWebcam();
    appState.cameraMode = 'shelf';
    stage.classList.remove('mode-webcam');
    stage.classList.add('mode-shelf');
    btnWebcam.classList.remove('active');
    btnShelf.classList.add('active');
    fallbackBanner.classList.add('hidden');
    hintText.textContent = 'גררו או גללו להליכה לאורך המעבר הפנורמי · הקישו על כל מוצר לפרטים';
    updatePanoramicHUD();
    return;
  }

  // Attempt real webcam first (tablet-safe: secure context check + release old track + progressive fallback + explicit play())
  if (!window.isSecureContext) {
    if (autoFallback) {
      fallbackToFigmaShelf('מצלמה דורשת חיבור מאובטח (HTTPS). פתחו דרך קישור ה-GitHub Pages (https://).');
    }
    return;
  }

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (autoFallback) {
      fallbackToFigmaShelf('הדפדפן אינו תומך במצלמה (אם פתחתם מתוך WhatsApp/קישור מוטמע — פתחו ישירות ב-Safari או Chrome).');
    }
    return;
  }

  // Release any previous camera lock before requesting a new stream (critical on iPad/Android tablets)
  stopWebcam();

  const desiredFacing = appState.cameraFacingMode || 'environment';
  const constraintAttempts = [
    { video: { facingMode: { ideal: desiredFacing } }, audio: false },
    { video: { facingMode: desiredFacing }, audio: false },
    { video: true, audio: false },
  ];

  let stream = null;
  let lastError = null;
  for (const constraints of constraintAttempts) {
    try {
      stream = await navigator.mediaDevices.getUserMedia(constraints);
      break;
    } catch (err) {
      lastError = err;
      // If user explicitly denied permission, don't loop retries
      if (err && (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError')) {
        break;
      }
    }
  }

  if (!stream) {
    appState.webcamAvailable = false;
    if (autoFallback) {
      const errName = lastError?.name || '';
      let msg = 'לא ניתנה הרשאה או לא נמצאה מצלמה — עברנו אוטומטית למדף ההדגמה.';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        msg = 'הגישה למצלמה חסומה בטאבלט — אפשרו מצלמה בהגדרות האתר ב-Safari/Chrome ולחצו "נסה שוב".';
      } else if (errName === 'NotReadableError' || errName === 'AbortError') {
        msg = 'המצלמה תפוסה על-ידי אפליקציה אחרת בטאבלט — סגרו אותה ולחצו "נסה שוב".';
      } else if (errName === 'NotFoundError') {
        msg = 'לא זוהתה מצלמה זמינה במכשיר — מוצג מדף ההדגמה.';
      }
      fallbackToFigmaShelf(msg);
    }
    return;
  }

  try {
    appState.webcamStream = stream;
    appState.webcamAvailable = true;
    appState.cameraMode = 'webcam';

    // Unhide webcam container BEFORE attaching stream & calling play() (required on iPadOS Safari!)
    stage.classList.remove('mode-shelf');
    stage.classList.add('mode-webcam');
    btnWebcam.classList.add('active');
    btnShelf.classList.remove('active');
    fallbackBanner.classList.add('hidden');

    const videoEl = document.getElementById('webcam-video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.setAttribute('playsinline', '');
    videoEl.setAttribute('webkit-playsinline', '');
    videoEl.srcObject = stream;
    await videoEl.play();

    hintText.textContent = 'מצלמה חיה פעילה · כוונו למוצרים — המסגרות יינעלו אוטומטית לאחר הזיהוי';
    appState.liveDetections = [];
    appState.detectionsLocked = false;
    renderLiveCameraARBoxes();
    updateCameraLockUI();
    startAutoScanLoop();
  } catch (err) {
    stopWebcam();
    appState.webcamAvailable = false;
    if (autoFallback) {
      fallbackToFigmaShelf('הדפדפן חסם הפעלה אוטומטית של הווידאו — לחצו "מצלמה חיה" שוב להפעלה.');
    }
  }
}

function fallbackToFigmaShelf(message) {
  const stage = document.getElementById('camera-stage');
  const btnWebcam = document.getElementById('btn-mode-webcam');
  const btnShelf = document.getElementById('btn-mode-shelf');
  const fallbackBanner = document.getElementById('camera-fallback-banner');

  appState.cameraMode = 'shelf';
  stage.classList.remove('mode-webcam');
  stage.classList.add('mode-shelf');
  btnWebcam.classList.remove('active');
  btnShelf.classList.add('active');

  document.getElementById('camera-fallback-msg').textContent = message;
  fallbackBanner.classList.remove('hidden');
  document.getElementById('camera-hint-text').textContent = 'גררו או גללו להליכה לאורך המעבר הפנורמי · הקישו על כל מוצר לפרטים';
  updatePanoramicHUD();
}

function stopWebcam() {
  stopAutoScanLoop();
  appState.liveDetections = [];
  appState.detectionsLocked = false;
  renderLiveCameraARBoxes();
  updateCameraLockUI();
  if (appState.webcamStream) {
    appState.webcamStream.getTracks().forEach((t) => t.stop());
    appState.webcamStream = null;
  }
  const videoEl = document.getElementById('webcam-video');
  if (videoEl) videoEl.srcObject = null;
  const scannerVideo = document.getElementById('scanner-video');
  if (scannerVideo) scannerVideo.srcObject = null;
}

function getResolvedVisionProxyUrl() {
  if (window.location.hostname.endsWith('.vercel.app')) {
    return '/api/scan';
  }
  return DEFAULT_VISION_PROXY_URL;
}

function updateCameraLockUI() {
  const scanBtn = document.getElementById('btn-scan-now');
  const rescanBtn = document.getElementById('btn-rescan-unlock');
  if (!scanBtn || !rescanBtn) return;

  if (appState.detectionsLocked && appState.liveDetections.length > 0) {
    scanBtn.classList.add('hidden');
    rescanBtn.classList.remove('hidden');
  } else {
    scanBtn.classList.remove('hidden');
    rescanBtn.classList.add('hidden');
  }
}

function unlockAndRescanCamera() {
  appState.detectionsLocked = false;
  appState.liveDetections = [];
  renderLiveCameraARBoxes();
  updateCameraLockUI();
  const statusEl = document.getElementById('webcam-scan-status');
  if (statusEl) statusEl.textContent = 'סורק מוצרים מול המצלמה...';
  runLiveCameraRecognition({ manual: true });
}

function startAutoScanLoop() {
  stopAutoScanLoop();
  // Auto-scan only UNTIL products are recognized; once recognized, boxes lock in place and stop moving!
  setTimeout(() => {
    if (appState.cameraMode === 'webcam' && !appState.detectionsLocked && !isAnyModalOpen()) {
      runLiveCameraRecognition({ manual: false });
    }
  }, 1500);
  appState.autoScanInterval = setInterval(() => {
    if (appState.cameraMode === 'webcam' && !appState.detectionsLocked && !isAnyModalOpen()) {
      runLiveCameraRecognition({ manual: false });
    }
  }, 3800);
}

function stopAutoScanLoop() {
  if (appState.autoScanInterval) {
    clearInterval(appState.autoScanInterval);
    appState.autoScanInterval = null;
  }
}

function isAnyModalOpen() {
  return ['profile-modal-backdrop', 'product-modal-backdrop', 'alternatives-modal-backdrop', 'scanner-modal-backdrop', 'ai-settings-backdrop']
    .some((id) => !document.getElementById(id)?.classList.contains('hidden'));
}

function captureWebcamFrameBase64() {
  const video = document.getElementById('webcam-video');
  if (!video || !video.videoWidth || !video.videoHeight) return null;
  const maxW = 640;
  const scale = Math.min(1, maxW / video.videoWidth);
  const w = Math.round(video.videoWidth * scale);
  const h = Math.round(video.videoHeight * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.74).split(',')[1];
}

function buildKnownVisionCatalog() {
  // Prioritize the 4 real scanned physical products first, plus key shelf products
  const priorityIds = [
    ...REAL_CAMERA_PRODUCT_IDS,
    'crisp_oats',
    'granola',
    'corn_flakes',
    'rice_cakes',
    'lentil_pasta',
    'tomato_sauce',
    'oat_milk',
    'pure_tahini',
  ];
  return priorityIds
    .map((id) => PRODUCTS_CATALOG[id])
    .filter(Boolean)
    .map((p) => ({
      id: p.id,
      category: p.category || getProductCategory(p.id),
      name: p.name,
      hebrewName: p.hebrewName,
      visualCues: p.visualCues || `${p.name} (${p.hebrewName}) — ${p.subtitle}`,
    }));
}

function getProductCategory(productId) {
  const prod = PRODUCTS_CATALOG[productId];
  if (prod?.category) return prod.category;
  if (['corn_flakes', 'honey_rings', 'crisp_oats', 'multigrain_cereal'].includes(productId)) return 'cereal';
  if (['granola', 'oats'].includes(productId)) return 'oats_granola';
  if (['rice_cakes', 'gf_pretzels', 'spelt_crackers', 'corn_crackers', 'corn_chips', 'trail_mix', 'protein_bars'].includes(productId)) return 'snacks';
  if (['oat_cookies', 'digestives'].includes(productId)) return 'cookies';
  if (['spaghetti', 'lasagna_sheets', 'lentil_pasta', 'quinoa_pasta', 'rami_levy_penne', 'rami_levy_lasagna'].includes(productId)) return 'pasta';
  if (['tomato_sauce', 'basil_pesto', 'alfredo_sauce'].includes(productId)) return 'sauce';
  if (['oat_milk', 'almond_milk', 'soy_milk', 'coconut_milk'].includes(productId)) return 'plant_milk';
  if (['pure_tahini', 'pistachio_spread', 'peanut_butter', 'berry_jam'].includes(productId)) return 'spreads';
  return productId;
}

/**
 * Merge multiple live camera detections that belong to the same product or same category
 * (with compatible dietary status) into ONE unified visual bounding rectangle, while
 * preserving every individual product's sub-box so each product remains separately clickable!
 */
function mergeSameCategoryDetections(detections) {
  const groups = new Map();

  detections.forEach((det) => {
    const ev = evaluateProductStatus(det.productId, appState.activeProfile, appState.scannedOverrides);
    const cat = (det.category || getProductCategory(det.productId) || det.productId).toLowerCase();
    const groupKey = `${cat}::${ev.status}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        productId: det.productId,
        category: cat,
        confidence: det.confidence || 0.9,
        box: [...det.box],
        items: [{ productId: det.productId, box: [...det.box], confidence: det.confidence || 0.9 }],
      });
    } else {
      const existing = groups.get(groupKey);
      existing.box = [
        Math.min(existing.box[0], det.box[0]),
        Math.min(existing.box[1], det.box[1]),
        Math.max(existing.box[2], det.box[2]),
        Math.max(existing.box[3], det.box[3]),
      ];
      if ((det.confidence || 0) > existing.confidence) {
        existing.confidence = det.confidence;
        existing.productId = det.productId;
      }
      existing.items.push({ productId: det.productId, box: [...det.box], confidence: det.confidence || 0.9 });
    }
  });

  return Array.from(groups.values());
}

async function runLiveCameraRecognition({ manual = false } = {}) {
  if (appState.visionBusy || appState.cameraMode !== 'webcam' || !appState.webcamStream) return;
  const imageBase64 = captureWebcamFrameBase64();
  if (!imageBase64) {
    if (manual) showToast('המצלמה עדיין מתאתחלת — נסו שוב בעוד רגע.');
    return;
  }

  appState.visionBusy = true;
  const scanBtn = document.getElementById('btn-scan-now');
  const statusEl = document.getElementById('webcam-scan-status');
  if (scanBtn) {
    scanBtn.disabled = true;
    scanBtn.textContent = '⏳ מזהה מוצר...';
  }
  if (statusEl) statusEl.textContent = 'סורק מוצרים מול המצלמה...';

  try {
    const res = await fetch(getResolvedVisionProxyUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64,
        mimeType: 'image/jpeg',
        knownProducts: buildKnownVisionCatalog(),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Vision HTTP ${res.status}`);

    const detections = Array.isArray(data.detections) ? data.detections : [];
    const normalized = [];

    detections.forEach((det, idx) => {
      if (det.productId && PRODUCTS_CATALOG[det.productId]) {
        normalized.push({
          productId: det.productId,
          category: det.category || getProductCategory(det.productId),
          confidence: det.confidence || 0.9,
          box: Array.isArray(det.box) && det.box.length === 4 ? det.box : [180, 220, 820, 780],
        });
      } else if (det.productId === 'custom_live' && det.customProduct) {
        // Dynamically register an unknown physical supermarket item recognized live by Gemini Vision!
        const dynId = `live_item_${Date.now()}_${idx}`;
        const cp = det.customProduct;
        PRODUCTS_CATALOG[dynId] = {
          id: dynId,
          category: det.category || 'other',
          isRealCameraProduct: true,
          alwaysUncertainUntilScanned: true,
          imageUrl: `data:image/jpeg;base64,${imageBase64}`,
          name: cp.name || 'מוצר לא מוכר במסד',
          hebrewName: cp.hebrewName || cp.name || 'מוצר לא מוכר במסד',
          subtitle: cp.subtitle || 'המוצר אינו קיים במסד הנתונים',
          aisleText: 'זוהה במצלמה · לא קיים במסד',
          shelfLocation: 'מול המצלמה החיה',
          shelfLocationDetail: 'מוצר שאינו מופיע במסד הנתונים',
          price: Number(cp.price) || 12.90,
          servingSize: 'מנה',
          nutrition: { calories: 120, protein: 3, sugar: 4, fat: 3, sodium: 120, fiber: 2 },
          nutritionLine: cp.nutritionLine || 'יש לעיין בטבלת הערכים על האריזה',
          uncertainFor: [],
          uncertainReason: 'המוצר אינו מופיע במסד הנתונים — לא ניתן לוודא התאמה לפרופיל שלך',
          uncertainGuidance: 'מומלץ לקרב את רשימת הרכיבים ואזהרות האלרגנים בגב האריזה לסורק העגלה לבדיקה.',
          scannedIngredientsText: cp.ingredientsSummary || 'רכיבים שנצפו על האריזה — יש לוודא מול התווית.',
          scannedAllergens: cp.allergens || { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
          allergens: cp.allergens || { gluten: false, nuts: false, lactose: false, honey: false, animal: false },
          allergenDetails: cp.allergenDetails || '',
          ingredientsSummary: cp.ingredientsSummary || 'נקרא מהאריזה בזמן אמת.',
          cropBox: { x: 0, y: 0, w: 100, h: 100 },
          alternatives: ['haddar_mandel_minis', 'crisp_oats', 'rice_cakes'],
        };
        normalized.push({
          productId: dynId,
          category: det.category || 'general',
          confidence: det.confidence || 0.85,
          box: Array.isArray(det.box) && det.box.length === 4 ? det.box : [180, 220, 820, 780],
        });
      }
    });

    const mergedDetections = mergeSameCategoryDetections(normalized);
    appState.liveDetections = mergedDetections;

    if (mergedDetections.length > 0) {
      // Lock recognized boxes in place so they NEVER jump or move until user clicks "סרוק שוב"!
      appState.detectionsLocked = true;
      stopAutoScanLoop();
      renderLiveCameraARBoxes();
      updateCameraLockUI();

      const firstProd = PRODUCTS_CATALOG[mergedDetections[0].productId];
      if (statusEl) statusEl.textContent = 'מוצרים זוהו וננעלו · הקישו על מוצר לפרטים';
      // Trigger contextual AI pairing if lasagna / soup / pasta is recognized live!
      checkAIPairingTrigger(firstProd.name + ' ' + firstProd.hebrewName);
    } else {
      appState.detectionsLocked = false;
      renderLiveCameraARBoxes();
      updateCameraLockUI();
      startAutoScanLoop();
      if (statusEl) statusEl.textContent = 'מצלמה פעילה · כוונו למוצר לסריקה';
      if (manual) showToast('לא זוהה מוצר ברור מול המצלמה — נסו לקרב את האריזה לאור.');
    }
  } catch (err) {
    if (statusEl) statusEl.textContent = 'מצלמה פעילה · זיהוי AR בזמן אמת';
    if (manual) showToast('שגיאה זמנית בזיהוי המצלמה — נסו שוב בעוד רגע.');
  } finally {
    appState.visionBusy = false;
    if (scanBtn) {
      scanBtn.disabled = false;
      scanBtn.textContent = '📷 סרוק מוצרים עכשיו';
    }
    updateCameraLockUI();
  }
}

function renderLiveCameraARBoxes() {
  const layer = document.getElementById('webcam-boxes-layer');
  if (!layer) return;
  layer.innerHTML = '';
  if (!appState.activeProfile || !appState.liveDetections.length) return;

  const toBoxRect = (box) => {
    const [ymin, xmin, ymax, xmax] = box;
    const topPct = Math.max(2, Math.min(88, ymin / 10));
    const leftPct = Math.max(2, Math.min(88, xmin / 10));
    const heightPct = Math.max(10, Math.min(96 - topPct, (ymax - ymin) / 10));
    const widthPct = Math.max(10, Math.min(96 - leftPct, (xmax - xmin) / 10));
    return { topPct, leftPct, widthPct, heightPct };
  };

  appState.liveDetections.forEach((group) => {
    const primaryProd = PRODUCTS_CATALOG[group.productId];
    if (!primaryProd) return;
    const ev = evaluateProductStatus(group.productId, appState.activeProfile, appState.scannedOverrides);
    const outer = toBoxRect(group.box);

    // 1. Render ONE unified visual category rectangle around all matching items
    const frameEl = document.createElement('div');
    frameEl.className = `live-ar-box status-${ev.status}`;
    frameEl.style.top = `${outer.topPct}%`;
    frameEl.style.left = `${outer.leftPct}%`;
    frameEl.style.width = `${outer.widthPct}%`;
    frameEl.style.height = `${outer.heightPct}%`;
    frameEl.addEventListener('click', () => openProductModal(group.productId));

    const items = Array.isArray(group.items) && group.items.length > 0
      ? group.items
      : [{ productId: group.productId, box: group.box }];

    const anyOnList = items.some((it) => isProductOnShoppingList(it.productId));
    if (anyOnList) {
      const badge = document.createElement('span');
      badge.className = 'list-flash-badge';
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2">
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6M9 16h4" />
        </svg>`;
      frameEl.appendChild(badge);
    }

    layer.appendChild(frameEl);

    // 2. Render an individual invisible clickable hit-zone for EACH separate product inside the rectangle!
    items.forEach((item) => {
      const prod = PRODUCTS_CATALOG[item.productId];
      if (!prod) return;
      const sub = toBoxRect(item.box);
      const hitEl = document.createElement('button');
      hitEl.type = 'button';
      hitEl.className = 'live-ar-hitbox';
      hitEl.setAttribute('aria-label', prod.name);
      hitEl.style.top = `${sub.topPct}%`;
      hitEl.style.left = `${sub.leftPct}%`;
      hitEl.style.width = `${sub.widthPct}%`;
      hitEl.style.height = `${sub.heightPct}%`;
      hitEl.addEventListener('click', (e) => {
        e.stopPropagation();
        openProductModal(item.productId);
      });
      layer.appendChild(hitEl);
    });
  });
}

function renderWebcamDetectedStrip() {
  // Intentionally clean — no product description strip overlaid on the camera screen
}

// ============================================================================
// AR ROW-LEVEL CATEGORY FRAMES & FLASHING SHOPPING-LIST INDICATORS
// ============================================================================

function isProductOnShoppingList(productId) {
  return appState.shoppingList.some((item) => {
    if (item.checked) return false;
    if (item.productId && item.productId === productId) return true;
    const prod = PRODUCTS_CATALOG[productId];
    if (!prod) return false;
    const norm = item.name.toLowerCase();
    return norm.includes(prod.name.toLowerCase()) || norm.includes(prod.hebrewName.toLowerCase());
  });
}

function renderARFrames() {
  const layer = document.getElementById('ar-frames-layer');
  layer.innerHTML = '';
  if (!appState.activeProfile) return;

  // Track which productIds already got a flashing shopping-list badge (show once on primary group per product)
  const badgedProducts = new Set();

  SHELF_FRAMES.forEach((frame) => {
    const product = PRODUCTS_CATALOG[frame.productId];
    const evalRes = evaluateProductStatus(frame.productId, appState.activeProfile, appState.scannedOverrides);
    const onList = isProductOnShoppingList(frame.productId);

    const el = document.createElement('button');
    el.type = 'button';
    el.className = `ar-frame status-${evalRes.status}`;
    el.dataset.frameId = frame.frameId;
    el.dataset.productId = frame.productId;
    el.setAttribute('aria-label', `${product.name} — ${evalRes.headline}`);

    // Responsive percentage placement exact to Figma `3456 x 680` reference
    el.style.left = `${(frame.x / SHELF_VIEWPORT_REF.width) * 100}%`;
    el.style.top = `${(frame.y / SHELF_VIEWPORT_REF.height) * 100}%`;
    el.style.width = `${(frame.w / SHELF_VIEWPORT_REF.width) * 100}%`;
    el.style.height = `${(frame.h / SHELF_VIEWPORT_REF.height) * 100}%`;

    // Flashing green indicator above products on the user's shopping list!
    // (Shows on allowed/any listed shelf product, matching Figma's white-outlined green badge!)
    if (onList && !badgedProducts.has(frame.productId)) {
      badgedProducts.add(frame.productId);
      const badge = document.createElement('span');
      badge.className = 'list-flash-badge';
      badge.title = 'פריט ברשימת הקניות שלך';
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
          <rect x="9" y="3" width="6" height="4" rx="1" />
          <path d="M9 12h6M9 16h4" />
        </svg>
      `;
      el.appendChild(badge);
    }

    el.addEventListener('click', () => openProductModal(frame.productId));
    layer.appendChild(el);
  });

  if (appState.cameraMode === 'webcam') {
    renderLiveCameraARBoxes();
    renderWebcamDetectedStrip();
  }
}

function initShelfPanning() {
  const viewport = document.getElementById('shelf-pan-viewport');
  let isDown = false;
  let startX = 0;
  let scrollLeft = 0;
  let movedDistance = 0;

  viewport.addEventListener('mousedown', (e) => {
    if (e.target.closest('.ar-frame')) return;
    isDown = true;
    movedDistance = 0;
    startX = e.pageX - viewport.offsetLeft;
    scrollLeft = viewport.scrollLeft;
  });
  window.addEventListener('mouseup', () => { isDown = false; });
  viewport.addEventListener('mousemove', (e) => {
    if (!isDown) return;
    e.preventDefault();
    const x = e.pageX - viewport.offsetLeft;
    const dx = x - startX;
    movedDistance = Math.abs(dx);
    viewport.scrollLeft = scrollLeft - dx * 1.25;
  });

  // Translate vertical wheel scroll into smooth horizontal aisle walking
  viewport.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      viewport.scrollLeft += e.deltaY * 1.15;
    }
  }, { passive: false });

  // Pan arrows glide smoothly along the long panoramic aisle
  document.getElementById('btn-pan-left').addEventListener('click', () => {
    viewport.scrollBy({ left: -420, behavior: 'smooth' });
  });
  document.getElementById('btn-pan-right').addEventListener('click', () => {
    viewport.scrollBy({ left: 420, behavior: 'smooth' });
  });

  // Aisle Section Pills jump directly to Bay 1, Bay 2, or Bay 3
  document.querySelectorAll('.pano-sec-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const bay = AISLE_SECTIONS.find((s) => s.id === btn.dataset.bay);
      if (!bay) return;
      const canvas = document.getElementById('shelf-canvas');
      const targetX = (bay.xStart / SHELF_VIEWPORT_REF.width) * canvas.scrollWidth;
      viewport.scrollTo({ left: targetX, behavior: 'smooth' });
    });
  });

  // Clicking on the minimap track scrubs directly to that aisle position
  document.getElementById('pano-track').addEventListener('click', (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    viewport.scrollTo({ left: ratio * maxScroll, behavior: 'smooth' });
  });

  viewport.addEventListener('scroll', updatePanoramicHUD, { passive: true });
  window.addEventListener('resize', updatePanoramicHUD);
}

function updatePanoramicHUD() {
  const viewport = document.getElementById('shelf-pan-viewport');
  const thumb = document.getElementById('pano-thumb');
  if (!viewport || !thumb) return;

  const totalW = viewport.scrollWidth || 1;
  const viewW = viewport.clientWidth || 1;
  const maxScroll = Math.max(1, totalW - viewW);
  const progress = Math.max(0, Math.min(1, viewport.scrollLeft / maxScroll));

  const thumbWidthPct = Math.max(18, Math.min(100, (viewW / totalW) * 100));
  thumb.style.width = `${thumbWidthPct}%`;
  thumb.style.left = `${progress * (100 - thumbWidthPct)}%`;

  // Determine which aisle bay is centered in the camera viewport
  const centerRatio = (viewport.scrollLeft + viewW * 0.45) / totalW;
  const centerX = centerRatio * SHELF_VIEWPORT_REF.width;
  const activeBay = AISLE_SECTIONS.find((s) => centerX >= s.xStart && centerX < s.xEnd) || AISLE_SECTIONS[0];

  if (activeBay.id !== appState.currentBayId) {
    appState.currentBayId = activeBay.id;
    document.querySelectorAll('.pano-sec-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.bay === activeBay.id);
    });
    updateTopBarProfile();
    onEnterNewAisleBay(activeBay.id);
  }
}

function onEnterNewAisleBay(bayId) {
  if (!appState.activeProfile || appState.visitedBays.has(bayId)) return;
  appState.visitedBays.add(bayId);

  // Camera proactively spots a safe product in the newly entered aisle bay!
  const bayFrames = SHELF_FRAMES.filter((f) => f.bay === bayId);
  const safeInBay = bayFrames
    .map((f) => PRODUCTS_CATALOG[f.productId])
    .find((prod) => prod && evaluateProductStatus(prod.id, appState.activeProfile, appState.scannedOverrides).status === 'green');

  if (safeInBay) {
    const bayMeta = AISLE_SECTIONS.find((s) => s.id === bayId);
    appState.aiRecommendations.unshift({
      id: `rec_bay_${bayId}_${Date.now()}`,
      tag: `נכנסת לאזור ${bayMeta?.label || ''}`,
      productId: safeInBay.id,
      suggestionName: safeInBay.name,
      text: `המצלמה זיהתה באזור זה את <strong>${safeInBay.name}</strong> (${safeInBay.hebrewName}) — מותר לפרופיל שלך!`,
    });
    renderAIRecommendations();
  }
}

// ============================================================================
// SHOPPING LIST (UPPER RIGHT PANEL — COLLAPSIBLE)
// ============================================================================

function renderShoppingList() {
  const ul = document.getElementById('shopping-list-items');
  const countEl = document.getElementById('shopping-list-count');
  const activeCount = appState.shoppingList.filter((i) => !i.checked).length;
  countEl.textContent = String(activeCount);

  ul.innerHTML = '';
  if (appState.shoppingList.length === 0) {
    ul.innerHTML = `<li style="font-size:12px;color:#8C857D;text-align:center;padding:8px;">אין פריטים ברשימת הקניות</li>`;
    return;
  }

  appState.shoppingList.forEach((item) => {
    let statusClass = 'neutral';
    if (item.productId && appState.activeProfile) {
      statusClass = evaluateProductStatus(item.productId, appState.activeProfile, appState.scannedOverrides).status;
    }

    const li = document.createElement('li');
    li.className = `shopping-item${item.checked ? ' checked' : ''}`;
    li.innerHTML = `
      <label class="shopping-item-main">
        <input type="checkbox" class="shopping-item-check" ${item.checked ? 'checked' : ''} />
        <span class="item-status-dot ${statusClass}" title="התאמה לפרופיל"></span>
        <span class="shopping-item-name">${escapeHtml(item.name)}</span>
      </label>
      <button type="button" class="shopping-item-remove" aria-label="הסר ${escapeHtml(item.name)}">×</button>
    `;

    li.querySelector('.shopping-item-check').addEventListener('change', (e) => {
      item.checked = e.target.checked;
      renderShoppingList();
      renderARFrames();
    });

    li.querySelector('.shopping-item-remove').addEventListener('click', () => {
      appState.shoppingList = appState.shoppingList.filter((x) => x.id !== item.id);
      renderShoppingList();
      renderARFrames();
    });

    ul.appendChild(li);
  });
}

// ============================================================================
// AI SUGGESTIONS & CONVERSATIONAL ASSISTANT (LOWER RIGHT PANEL)
// ============================================================================

function buildInitialAIRecommendations() {
  appState.aiRecommendations = [];
  const p = appState.activeProfile;
  if (!p) return;

  // Find a suitable (green) product on the shelf to proactively recommend!
  const safeShelfProducts = Object.values(PRODUCTS_CATALOG).filter(
    (prod) => evaluateProductStatus(prod.id, p, appState.scannedOverrides).status === 'green'
  );

  if (safeShelfProducts.length > 0) {
    const topPick = safeShelfProducts.find((x) => !isProductOnShoppingList(x.id)) || safeShelfProducts[0];
    appState.aiRecommendations.push({
      id: `rec_shelf_${topPick.id}`,
      tag: 'זוהה על המדף · מתאים לך',
      productId: topPick.id,
      suggestionName: topPick.name,
      text: `המצלמה זיהתה את <strong>${topPick.name}</strong> (${topPick.hebrewName}) במדף שלפניך — בטוח לחלוטין לפרופיל שלך!`,
    });
  }

  // If account already has דפי לזניה (e.g. Noa), trigger tomato sauce pairing right away!
  appState.shoppingList.forEach((item) => checkAIPairingTrigger(item.name, { silent: true }));
}

function checkAIPairingTrigger(addedItemName, { silent = false } = {}) {
  const lower = addedItemName.toLowerCase();
  for (const rule of AI_PAIRING_RULES) {
    if (rule.triggerKeywords.some((kw) => lower.includes(kw))) {
      const alreadyOnList = appState.shoppingList.some(
        (i) => i.name.toLowerCase() === rule.suggestionName.toLowerCase()
      );
      const alreadySuggested = appState.aiRecommendations.some(
        (r) => r.suggestionName === rule.suggestionName
      );
      if (!alreadyOnList && !alreadySuggested) {
        appState.aiRecommendations.unshift({
          id: `rec_pair_${Date.now()}`,
          tag: 'המלצת AI חכמה',
          productId: rule.productId,
          suggestionName: rule.suggestionName,
          text: rule.reason,
        });
        if (!silent) {
          renderAIRecommendations();
          showToast(`הצעת AI חדשה: ${rule.suggestionName}`);
        }
      }
      break;
    }
  }
}

function renderAIRecommendations() {
  const container = document.getElementById('ai-recommendations');
  container.innerHTML = '';

  appState.aiRecommendations.slice(0, 2).forEach((rec) => {
    const card = document.createElement('div');
    card.className = 'ai-rec-card';
    card.innerHTML = `
      <div class="ai-rec-top">
        <span class="ai-rec-tag">✦ ${escapeHtml(rec.tag)}</span>
        <button type="button" class="ai-rec-dismiss" aria-label="סגור המלצה">✕</button>
      </div>
      <div class="ai-rec-text">${rec.text}</div>
      ${rec.productId ? '<div class="ai-rec-actions"><button type="button" class="btn-rec-inspect" style="flex:1;">הצג על המדף</button></div>' : ''}
    `;

    card.querySelector('.ai-rec-dismiss').addEventListener('click', () => {
      appState.aiRecommendations = appState.aiRecommendations.filter((r) => r.id !== rec.id);
      renderAIRecommendations();
    });

    const inspectBtn = card.querySelector('.btn-rec-inspect');
    if (inspectBtn && rec.productId) {
      inspectBtn.addEventListener('click', () => {
        highlightProductOnShelf(rec.productId);
        openProductModal(rec.productId);
      });
    }

    container.appendChild(card);
  });
}

function renderAISuggestedQuestions() {
  const container = document.getElementById('ai-question-chips');
  container.innerHTML = '';
  AI_SUGGESTED_QUESTIONS.forEach((q) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ai-chip-btn';
    btn.textContent = q.label;
    btn.addEventListener('click', () => handleUserAIQuestion(q.label));
    container.appendChild(btn);
  });
}

function getResolvedAIProxyUrl() {
  const custom = (localStorage.getItem('safecart_ai_proxy_url') || '').trim();
  if (custom) return custom;
  if (window.location.hostname.endsWith('.vercel.app')) {
    return '/api/chat';
  }
  return DEFAULT_AI_PROXY_URL;
}

function getDirectGeminiKey() {
  return (localStorage.getItem('safecart_gemini_key') || '').trim();
}

function updateAIEngineStatusBadge() {
  const el = document.getElementById('ai-engine-status');
  if (!el) return;
  const hasLive = Boolean(getResolvedAIProxyUrl() || getDirectGeminiKey());
  el.textContent = hasLive ? 'Gemini AI · מחובר ✓' : 'סל-בטוח · מותאם לפרופיל';
  el.classList.toggle('live', hasLive);
}

function openAISettingsModal() {
  document.getElementById('input-ai-proxy-url').value =
    localStorage.getItem('safecart_ai_proxy_url') || DEFAULT_AI_PROXY_URL;
  document.getElementById('input-ai-direct-key').value =
    localStorage.getItem('safecart_gemini_key') || '';
  document.getElementById('ai-settings-backdrop').classList.remove('hidden');
}

function buildSupermarketAIContext() {
  const p = appState.activeProfile || { displayName: 'אורח', restrictions: [], customRestrictions: [], members: [] };
  const restrictionLabels = (p.restrictions || []).map(
    (id) => RESTRICTION_CATALOG.find((r) => r.id === id)?.label || id
  );
  const bay = AISLE_SECTIONS.find((s) => s.id === appState.currentBayId) || AISLE_SECTIONS[0];

  const shelfProducts = Object.values(PRODUCTS_CATALOG).map((prod) => {
    const ev = evaluateProductStatus(prod.id, p, appState.scannedOverrides);
    const frame = SHELF_FRAMES.find((f) => f.productId === prod.id);
    const bayMeta = AISLE_SECTIONS.find((s) => s.id === frame?.bay);
    return {
      name: prod.name,
      hebrewName: prod.hebrewName,
      bayLabel: bayMeta?.label || 'מעבר 4',
      statusLabel: ev.status === 'green' ? 'בטוח' : ev.status === 'yellow' ? 'לא ידוע' : 'אסור',
      reason: `${ev.headline}${ev.detail ? ' — ' + ev.detail : ''}`,
      price: prod.price.toFixed(2),
      nutrition: prod.nutritionLine,
      location: prod.shelfLocation,
    };
  });

  return {
    profile: {
      displayName: p.displayName,
      subtitle: p.subtitle,
      members: p.members || [],
      restrictionLabels,
      customRestrictions: p.customRestrictions || [],
    },
    currentAisle: bay.aisleTitle,
    shoppingList: appState.shoppingList.map((i) => ({ name: i.name, checked: i.checked })),
    shelfProducts,
  };
}

function buildClientSystemPrompt(context) {
  const membersText = (context.profile.members || []).map((m) => `- ${m.name}: ${m.summary}`).join('\n');
  const restrictionsText = [
    ...(context.profile.restrictionLabels || []),
    ...(context.profile.customRestrictions || []).map((c) => `ללא ${c}`),
  ].join(', ') || 'ללא מגבלות מוגדרות';
  const shoppingListText = (context.shoppingList || []).map((i) => `${i.checked ? '[נקנה] ' : ''}${i.name}`).join(', ') || 'ריקה';
  const shelfLines = (context.shelfProducts || [])
    .map((p) => `• ${p.name} (${p.hebrewName}) | ${p.bayLabel} | ${p.statusLabel} (${p.reason}) | ₪${p.price} | ${p.nutrition}`)
    .join('\n');

  return `אתה "עוזר סל-בטוח" — עוזר קניות חכם מבוסס AI בעגלת סופרמרקט. ענה בקצרה (2–5 משפטים), בעברית טבעית (או באנגלית אם שואלים באנגלית) על כל שאלה הקשורה לסופרמרקט, אלרגנים, רכיבים, ערכים תזונתיים, מתכונים ותחליפים. תמיד התחשב בפרופיל ובאלרגיות!\nמשתמש: ${context.profile.displayName}\n${membersText}\nמגבלות: ${restrictionsText}\nאזור נוכחי: ${context.currentAisle}\nרשימת קניות: ${shoppingListText}\nמוצרים במעבר:\n${shelfLines}`;
}

async function askLiveGeminiAI(historyMessages) {
  const context = buildSupermarketAIContext();
  const proxyUrl = getResolvedAIProxyUrl();

  // 1. Prefer secure serverless proxy (Vercel / Cloudflare — zero API key in browser!)
  if (proxyUrl) {
    const res = await fetch(proxyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: historyMessages, context }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Proxy HTTP ${res.status}`);
    }
    if (data.reply) return data.reply;
    throw new Error('Empty proxy reply');
  }

  // 2. Optional direct Gemini API key (if configured locally in browser settings)
  const directKey = getDirectGeminiKey();
  if (directKey) {
    const contents = historyMessages.slice(-12).map((m) => ({
      role: m.role === 'user' ? 'user' : 'model',
      parts: [{ text: String(m.text || '') }],
    }));
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(directKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: buildClientSystemPrompt(context) }] },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 800 },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
    }
    const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
    if (text) return text;
    throw new Error('Empty Gemini reply');
  }

  return null;
}

async function handleUserAIQuestion(questionText) {
  if (appState.aiBusy) return;
  appState.chatMessages.push({ role: 'user', text: questionText });
  appState.aiBusy = true;
  renderChatThread();
  scrollChatToBottom();

  try {
    const liveReply = await askLiveGeminiAI(appState.chatMessages);
    if (liveReply) {
      appState.chatMessages.push({ role: 'ai', text: liveReply });
    } else {
      const fallback = generateProfileAwareAnswer(questionText);
      appState.chatMessages.push({ role: 'ai', text: fallback });
    }
  } catch (err) {
    const fallback = generateProfileAwareAnswer(questionText);
    appState.chatMessages.push({
      role: 'ai',
      text: `${fallback}\n(לא ניתן היה להתחבר כרגע ל-Gemini החי — מוצגת תשובה מקומית)`,
    });
  } finally {
    appState.aiBusy = false;
    renderChatThread();
    scrollChatToBottom();
  }
}

function scrollChatToBottom() {
  const scrollArea = document.getElementById('ai-scroll-area');
  if (scrollArea) scrollArea.scrollTop = scrollArea.scrollHeight;
}

function generateProfileAwareAnswer(q) {
  const lower = q.toLowerCase();
  const profile = appState.activeProfile;
  const allProducts = Object.values(PRODUCTS_CATALOG);
  const byStatus = { green: [], yellow: [], red: [] };

  allProducts.forEach((prod) => {
    const res = evaluateProductStatus(prod.id, profile, appState.scannedOverrides);
    byStatus[res.status].push({ prod, res });
  });

  if (lower.includes('גרנולה') || lower.includes('granola') || lower.includes('באדום')) {
    const gran = evaluateProductStatus('granola', profile, appState.scannedOverrides);
    if (gran.status === 'red') {
      return `הגרנולה מסומנת באדום כי היא מכילה רכיבים שאסורים לפרופיל שלך: ${gran.detail} חלופה בטוחה על המדף שמעליה היא Crisp Oats (₪14.90).`;
    }
    return `עבור הפרופיל הנוכחי שלך, הגרנולה כרגע בסטטוס ${gran.headline}.`;
  }

  if (lower.includes('השווה') || lower.includes('crisp') || lower.includes('rice')) {
    const c = PRODUCTS_CATALOG.crisp_oats;
    const r = PRODUCTS_CATALOG.rice_cakes;
    return `השוואה מהירה: Crisp Oats (₪${c.price.toFixed(2)}) — ${c.nutrition.calories} קל׳, ${c.nutrition.protein}g חלבון, ${c.nutrition.fiber}g סיבים. לעומתו Rice Cakes (₪${r.price.toFixed(2)}) — רק ${r.nutrition.calories} קל׳ ו-${r.nutrition.sodium} מ״ג נתרן למנה.`;
  }

  if (lower.includes('חלבון') || lower.includes('protein')) {
    const safeSorted = [...byStatus.green].sort((a, b) => b.prod.nutrition.protein - a.prod.nutrition.protein);
    if (safeSorted.length > 0) {
      const best = safeSorted[0].prod;
      return `המוצר הכי עתיר חלבון שמותר לפרופיל שלך על המדף הוא ${best.name} (${best.nutrition.protein} גרם חלבון למנה, ₪${best.price.toFixed(2)}).`;
    }
    return 'כרגע אין מוצר ירוק עתיר חלבון במדף זה — אפשר לסרוק את פחיות ה-Oats (5g חלבון) כדי לאמת רכיבים.';
  }

  if (lower.includes('בטוח') || lower.includes('מותר') || lower.includes('חלופה')) {
    if (byStatus.green.length === 0) {
      return 'כרגע אין מוצרים ירוקים במדף לפי המגבלות שנבחרו. נסו לסרוק מוצר צהוב לבדיקת תווית הרכיבים.';
    }
    const list = byStatus.green.map((x) => `${x.prod.name} (₪${x.prod.price.toFixed(2)})`).join(', ');
    return `המוצרים הבטוחים (בירוק) לפרופיל שלך על המדף: ${list}. הקישו על כל מסגרת ירוקה לערכים תזונתיים מלאים.`;
  }

  if (lower.includes('צהוב') || lower.includes('לא ידוע') || lower.includes('קורנפלקס') || lower.includes('corn')) {
    return 'מוצרים בצהוב (כמו Corn Flakes מיובא או פחיות Oats) הם מוצרים שמידע האלרגנים שלהם לא אומת מהחזית. הקישו עליהם ולחצו "קרב לסורק לבדיקת הרכיבים" כדי לסרוק את התווית ולקבל תשובה ודאית!';
  }

  return `לפי הפרופיל של ${profile.displayName}: יש ${byStatus.green.length} קטגוריות בטוחות (ירוק), ${byStatus.yellow.length} לבדיקה (צהוב) ו-${byStatus.red.length} אסורות (אדום). אפשר גם להוסיף "דפי לזניה" לרשימה כדי לראות המלצת התאמה חכמה!`;
}

function formatChatMarkdown(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^\s*[-*•]\s+/gm, '• ');
}

function renderChatThread() {
  const thread = document.getElementById('ai-chat-thread');
  thread.innerHTML = '';
  appState.chatMessages.forEach((msg) => {
    const div = document.createElement('div');
    div.className = `chat-msg ${msg.role}`;
    if (msg.role === 'ai') {
      div.innerHTML = formatChatMarkdown(msg.text);
    } else {
      div.textContent = msg.text;
    }
    thread.appendChild(div);
  });

  if (appState.aiBusy) {
    const typing = document.createElement('div');
    typing.className = 'chat-msg ai typing';
    typing.innerHTML = `<span>עוזר ה-AI חושב</span><span class="typing-dots"><span></span><span></span><span></span></span>`;
    thread.appendChild(typing);
  }
}

// ============================================================================
// POP-UPS: PROFILE, PRODUCT DETAILS (GREEN/YELLOW/RED), ALTERNATIVES, SCANNER
// ============================================================================

function initModals() {
  // Profile Modal
  document.getElementById('btn-close-profile').addEventListener('click', closeAllModals);
  document.getElementById('btn-profile-done').addEventListener('click', closeAllModals);
  document.getElementById('btn-profile-switch-user').addEventListener('click', returnToEntryScreen);
  document.getElementById('profile-custom-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('profile-custom-input');
    const val = input.value.trim();
    if (!val || !appState.activeProfile) return;
    if (!appState.activeProfile.customRestrictions.includes(val)) {
      appState.activeProfile.customRestrictions.push(val);
      onProfileRestrictionsChanged();
      renderProfileModalContent();
    }
    input.value = '';
  });

  // Product Details Modal
  document.getElementById('btn-close-product').addEventListener('click', closeAllModals);

  // Safe Alternatives Modal
  document.getElementById('btn-alt-back').addEventListener('click', () => {
    document.getElementById('alternatives-modal-backdrop').classList.add('hidden');
    if (appState.activeRedSourceProductId) {
      openProductModal(appState.activeRedSourceProductId);
    }
  });
  document.getElementById('btn-alt-close').addEventListener('click', closeAllModals);

  // Ingredient Scanner Modal
  document.getElementById('btn-close-scanner').addEventListener('click', () => {
    stopScannerTimer();
    closeAllModals();
  });
  document.getElementById('btn-scanner-apply').addEventListener('click', () => {
    const pid = appState.activeProductId;
    if (!pid) return;
    appState.scannedOverrides[pid] = true;
    renderARFrames();
    renderShoppingList();
    document.getElementById('scanner-modal-backdrop').classList.add('hidden');
    openProductModal(pid);
    showToast(`סטטוס ${PRODUCTS_CATALOG[pid].name} עודכן בזמן אמת על המדף ✓`);
  });

  // Backdrop click / Escape closes active modal
  ['profile-modal-backdrop', 'product-modal-backdrop', 'alternatives-modal-backdrop', 'scanner-modal-backdrop', 'ai-settings-backdrop'].forEach((id) => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) {
        stopScannerTimer();
        closeAllModals();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      stopScannerTimer();
      closeAllModals();
    }
  });
}

function closeAllModals() {
  document.getElementById('profile-modal-backdrop').classList.add('hidden');
  document.getElementById('product-modal-backdrop').classList.add('hidden');
  document.getElementById('alternatives-modal-backdrop').classList.add('hidden');
  document.getElementById('scanner-modal-backdrop').classList.add('hidden');
  document.getElementById('ai-settings-backdrop').classList.add('hidden');
}

// --- Profile Details Pop-up ---
function openProfileModal() {
  renderProfileModalContent();
  document.getElementById('profile-modal-backdrop').classList.remove('hidden');
}

function renderProfileModalContent() {
  const p = appState.activeProfile;
  if (!p) return;

  const membersEl = document.getElementById('profile-members-list');
  membersEl.innerHTML = '';
  p.members.forEach((m) => {
    const card = document.createElement('div');
    card.className = 'profile-member-card';
    card.innerHTML = `
      <div class="member-avatar" style="background:${m.color}">${escapeHtml(m.initial)}</div>
      <div>
        <div class="member-name">${escapeHtml(m.name)}</div>
        <div class="member-desc">${escapeHtml(m.summary)}</div>
      </div>
    `;
    membersEl.appendChild(card);
  });

  const grid = document.getElementById('profile-restrictions-grid');
  grid.innerHTML = '';
  RESTRICTION_CATALOG.forEach((r) => {
    const active = p.restrictions.includes(r.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `restriction-chip${active ? ' active' : ''}`;
    btn.innerHTML = `<span class="restriction-check">✓</span><span>${r.label}</span>`;
    btn.addEventListener('click', () => {
      if (p.restrictions.includes(r.id)) {
        p.restrictions = p.restrictions.filter((id) => id !== r.id);
      } else {
        p.restrictions.push(r.id);
      }
      onProfileRestrictionsChanged();
      renderProfileModalContent();
    });
    grid.appendChild(btn);
  });

  const customTags = document.getElementById('profile-custom-tags');
  customTags.innerHTML = '';
  p.customRestrictions.forEach((term) => {
    const pill = document.createElement('span');
    pill.className = 'custom-tag-pill';
    pill.innerHTML = `<span>ללא ${escapeHtml(term)}</span><button type="button" class="custom-tag-remove">×</button>`;
    pill.querySelector('.custom-tag-remove').addEventListener('click', () => {
      p.customRestrictions = p.customRestrictions.filter((t) => t !== term);
      onProfileRestrictionsChanged();
      renderProfileModalContent();
    });
    customTags.appendChild(pill);
  });
}

function onProfileRestrictionsChanged() {
  updateTopBarProfile();
  renderARFrames();
  renderShoppingList();
  buildInitialAIRecommendations();
  renderAIRecommendations();
}

// --- Product Details Pop-up (Green / Yellow / Red) ---
function openProductModal(productId) {
  const product = PRODUCTS_CATALOG[productId];
  if (!product) return;
  appState.activeProductId = productId;

  const evalRes = evaluateProductStatus(productId, appState.activeProfile, appState.scannedOverrides);

  document.getElementById('pm-aisle-pill').textContent = `מעבר 4 · ${appState.activeProfile.displayName}`;
  document.getElementById('pm-title').textContent = product.name;
  document.getElementById('pm-subtitle').textContent = product.subtitle;

  const banner = document.getElementById('pm-status-banner');
  banner.className = `popup-status-banner status-${evalRes.status}`;
  document.getElementById('pm-status-headline').textContent = evalRes.headline;
  document.getElementById('pm-status-detail').textContent = evalRes.detail;

  // Nutrition vs Yellow Guidance per Product Specification
  const nutritionBlock = document.getElementById('pm-nutrition-block');
  const guidanceBlock = document.getElementById('pm-guidance-block');

  if (evalRes.status === 'yellow') {
    nutritionBlock.classList.add('hidden');
    guidanceBlock.classList.remove('hidden');
    document.getElementById('pm-guidance-text').textContent =
      product.uncertainGuidance || 'בדקו את הרכיבים ואת אזהרות האלרגנים על האריזה לפני שמכניסים לסל.';
  } else {
    guidanceBlock.classList.add('hidden');
    nutritionBlock.classList.remove('hidden');
    document.getElementById('pm-nutrition-label').textContent = `ערכים למנה (${product.servingSize}):`;
    document.getElementById('pm-nutrition-values').textContent = product.nutritionLine;
    const ingEl = document.getElementById('pm-ingredients-line');
    if (ingEl) {
      if (product.ingredientsSummary) {
        ingEl.textContent = `רכיבים: ${product.ingredientsSummary}`;
        ingEl.classList.remove('hidden');
      } else {
        ingEl.classList.add('hidden');
      }
    }
  }

  document.getElementById('pm-price').textContent = `₪${product.price.toFixed(2)}`;
  const inListBadge = document.getElementById('pm-in-list-badge');
  if (inListBadge) inListBadge.classList.toggle('hidden', !isProductOnShoppingList(productId));

  // Action Button per Product Specification
  const ctaBtn = document.getElementById('btn-pm-action');
  if (evalRes.status === 'yellow') {
    ctaBtn.classList.remove('hidden');
    ctaBtn.textContent = 'קרב לסורק לבדיקת הרכיבים';
    ctaBtn.onclick = () => openIngredientScannerModal(productId);
  } else if (evalRes.status === 'red') {
    ctaBtn.classList.remove('hidden');
    ctaBtn.textContent = 'הצג חלופות בטוחות על המדף';
    ctaBtn.onclick = () => openSafeAlternativesModal(productId);
  } else {
    ctaBtn.classList.add('hidden');
    ctaBtn.onclick = null;
  }

  document.getElementById('pm-image-caption').textContent = product.hebrewName;
  document.getElementById('pm-image-sub').textContent = product.aisleText;
  drawProductCropToCanvas(document.getElementById('pm-crop-canvas'), product);

  document.getElementById('product-modal-backdrop').classList.remove('hidden');
}

// --- Safe Alternatives Pop-up (Red -> Screen 5 replacement) ---
function openSafeAlternativesModal(sourceProductId) {
  const sourceProduct = PRODUCTS_CATALOG[sourceProductId];
  if (!sourceProduct) return;

  appState.activeRedSourceProductId = sourceProductId;
  document.getElementById('product-modal-backdrop').classList.add('hidden');

  // Collect all currently GREEN (permitted) alternatives on the shelf
  const candidateIds = [
    ...(sourceProduct.alternatives || []),
    ...Object.keys(PRODUCTS_CATALOG),
  ];
  const uniqueSafe = [];
  for (const cid of candidateIds) {
    if (cid === sourceProductId || uniqueSafe.includes(cid)) continue;
    const ev = evaluateProductStatus(cid, appState.activeProfile, appState.scannedOverrides);
    if (ev.status === 'green') uniqueSafe.push(cid);
    if (uniqueSafe.length >= 2) break;
  }

  document.getElementById('alt-aisle-pill').textContent = `מעבר 4 · ${appState.activeProfile.displayName}`;
  document.getElementById('alt-title').textContent = `חלופה ל־${sourceProduct.name}`;
  document.getElementById('alt-subtitle').textContent =
    `המוצר המקורי מסומן כאסור לפרופיל של ${appState.activeProfile.displayName}`;
  document.getElementById('alt-count-pill').textContent =
    uniqueSafe.length === 1 ? 'חלופה אחת' : `${uniqueSafe.length} חלופות בטוחות`;

  const grid = document.getElementById('alt-cards-grid');
  grid.innerHTML = '';

  if (uniqueSafe.length === 0) {
    grid.innerHTML = `<div class="alt-item-card"><p style="font-size:14px;color:#6B655E;">לא נמצאו חלופות מותרות במדף זה עבור ההגבלות הנוכחיות.</p></div>`;
  } else {
    uniqueSafe.forEach((altId) => {
      const alt = PRODUCTS_CATALOG[altId];
      const ev = evaluateProductStatus(altId, appState.activeProfile, appState.scannedOverrides);
      const card = document.createElement('div');
      card.className = 'alt-item-card';
      card.innerHTML = `
        <div class="alt-item-top">
          <canvas class="alt-thumb-canvas" width="90" height="108"></canvas>
          <div class="alt-item-meta">
            <h3>${alt.name}</h3>
            <div style="font-size:13px;color:#6B655E;">${alt.subtitle} · ₪${alt.price.toFixed(2)}</div>
            <span class="alt-safe-pill">${ev.headline}</span>
          </div>
        </div>
        <div class="alt-location-box">
          <div class="alt-loc-label">מיקום על המדף</div>
          <div class="alt-loc-main">${alt.shelfLocation}</div>
          <div class="alt-loc-detail">${alt.shelfLocationDetail}</div>
        </div>
        <div class="alt-item-actions">
          <button type="button" class="btn-primary small" style="flex:1;" data-action="locate">אתר על המדף</button>
        </div>
      `;

      drawProductCropToCanvas(card.querySelector('.alt-thumb-canvas'), alt);

      card.querySelector('[data-action="locate"]').addEventListener('click', () => {
        closeAllModals();
        highlightProductOnShelf(altId);
      });

      grid.appendChild(card);
    });
  }

  document.getElementById('alternatives-modal-backdrop').classList.remove('hidden');
}

// --- Close-up Ingredient Label Scanner Pop-up (Yellow -> Live Scan -> Flips Green or Red!) ---
function openIngredientScannerModal(productId) {
  const product = PRODUCTS_CATALOG[productId];
  if (!product) return;

  appState.activeProductId = productId;
  document.getElementById('product-modal-backdrop').classList.add('hidden');

  document.getElementById('scanner-product-pill').textContent = product.name;
  document.getElementById('scanner-label-text').textContent =
    product.scannedIngredientsText || product.ingredientsSummary;
  document.getElementById('scanner-title').textContent = 'סורק רשימת רכיבים ואלרגנים...';
  document.getElementById('scanner-progress-text').textContent = 'אנא החזיקו את תווית הרכיבים מול סורק העגלה...';

  const fill = document.getElementById('scanner-progress-fill');
  const resultBox = document.getElementById('scanner-result-box');
  const laser = document.getElementById('scanner-laser');
  fill.style.width = '10%';
  resultBox.classList.add('hidden');
  laser.classList.remove('hidden');

  // If live webcam is running, mirror it subtly in the scanner viewport!
  const scannerVideo = document.getElementById('scanner-video');
  if (appState.webcamStream) {
    scannerVideo.srcObject = appState.webcamStream;
    scannerVideo.classList.remove('hidden');
  } else {
    scannerVideo.classList.add('hidden');
  }

  document.getElementById('scanner-modal-backdrop').classList.remove('hidden');

  // Animated OCR scanning sequence -> evaluates scanned allergens live!
  stopScannerTimer();
  let progress = 15;
  appState.scannerTimer = setInterval(() => {
    progress += 22;
    fill.style.width = `${Math.min(progress, 100)}%`;

    if (progress >= 100) {
      stopScannerTimer();
      laser.classList.add('hidden');

      const previewOverrides = { ...appState.scannedOverrides, [productId]: true };
      const verdict = evaluateProductStatus(productId, appState.activeProfile, previewOverrides);

      document.getElementById('scanner-title').textContent = 'בדיקת הרכיבים הושלמה!';
      document.getElementById('scanner-progress-text').textContent = 'התווית נותחה בהצלחה והוצלבה מול הפרופיל שלך:';

      const badge = document.getElementById('scanner-result-badge');
      badge.className = `scanner-result-badge ${verdict.status === 'green' ? 'green' : 'red'}`;
      badge.textContent = verdict.status === 'green' ? `✓ ${verdict.headline}` : `✕ ${verdict.headline}`;
      document.getElementById('scanner-result-detail').textContent =
        verdict.status === 'green'
          ? 'הרכיבים אומתו — המוצר נקי מהאלרגנים והמגבלות שלך ויסומן מעתה בירוק.'
          : `${verdict.detail} המוצר יעודכן מעתה לאדום על המדף.`;

      resultBox.classList.remove('hidden');
    }
  }, 360);
}

function stopScannerTimer() {
  if (appState.scannerTimer) {
    clearInterval(appState.scannerTimer);
    appState.scannerTimer = null;
  }
}

// ============================================================================
// UTILITIES: CANVAS PRODUCT CROPPER, HIGHLIGHT PULSE, A11Y & TOAST
// ============================================================================

function drawProductCropToCanvas(canvas, product) {
  if (!canvas || !product) return;
  const ctx = canvas.getContext('2d');

  // If this product has its own dedicated photo (e.g., real physical products database!), render it crisply!
  if (product.imageUrl) {
    const prodImg = new Image();
    prodImg.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const srcRatio = prodImg.naturalWidth / prodImg.naturalHeight;
      const dstRatio = canvas.width / canvas.height;
      let dw = canvas.width;
      let dh = canvas.height;
      let dx = 0;
      let dy = 0;
      if (srcRatio > dstRatio) {
        dw = dh * srcRatio;
        dx = (canvas.width - dw) / 2;
      } else {
        dh = dw / srcRatio;
        dy = (canvas.height - dh) / 2;
      }
      ctx.drawImage(prodImg, dx, dy, dw, dh);
    };
    prodImg.src = product.imageUrl;
    return;
  }

  const img = document.getElementById('shelf-photo');

  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!img || !img.naturalWidth) {
      ctx.fillStyle = '#E7F3EE';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#2F7D6E';
      ctx.font = 'bold 18px Heebo, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(product.name, canvas.width / 2, canvas.height / 2);
      return;
    }

    const scaleX = img.naturalWidth / SHELF_VIEWPORT_REF.width;
    const scaleY = img.naturalHeight / SHELF_VIEWPORT_REF.height;
    const pad = 10;
    const sx = Math.max(0, (product.cropBox.x - pad) * scaleX);
    const sy = Math.max(0, (product.cropBox.y - pad) * scaleY);
    const sw = Math.min(img.naturalWidth - sx, (product.cropBox.w + pad * 2) * scaleX);
    const sh = Math.min(img.naturalHeight - sy, (product.cropBox.h + pad * 2) * scaleY);

    // Maintain aspect ratio with crisp cover crop
    const srcRatio = sw / sh;
    const dstRatio = canvas.width / canvas.height;
    let dw = canvas.width;
    let dh = canvas.height;
    let dx = 0;
    let dy = 0;
    if (srcRatio > dstRatio) {
      dw = dh * srcRatio;
      dx = (canvas.width - dw) / 2;
    } else {
      dh = dw / srcRatio;
      dy = (canvas.height - dh) / 2;
    }
    ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
  };

  if (img && img.complete && img.naturalWidth > 0) {
    draw();
  } else if (img) {
    img.addEventListener('load', draw, { once: true });
  }
}

function highlightProductOnShelf(productId) {
  if (appState.cameraMode !== 'shelf') {
    activateCameraMode('shelf', { autoFallback: false });
  }
  const frameEl = document.querySelector(`.ar-frame[data-product-id="${productId}"]`);
  if (frameEl) {
    frameEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    frameEl.classList.remove('highlight-pulse');
    void frameEl.offsetWidth;
    frameEl.classList.add('highlight-pulse');
    setTimeout(() => frameEl.classList.remove('highlight-pulse'), 3600);
  }
}

function toggleA11y() {
  appState.a11yLarge = !appState.a11yLarge;
  document.body.classList.toggle('a11y-large', appState.a11yLarge);
  document.getElementById('btn-a11y-entry').setAttribute('aria-pressed', String(appState.a11yLarge));
  document.getElementById('btn-a11y-scan').setAttribute('aria-pressed', String(appState.a11yLarge));
}

let toastTimer = null;
function showToast(message) {
  const el = document.getElementById('toast-snackbar');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3200);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
