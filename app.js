// סל-בטוח (SafeCart AI) — Interactive Application Controller

// Live Gemini & Pairing Proxy Endpoints (hosted on Vercel — works for both Vercel & GitHub Pages!)
const DEFAULT_AI_PROXY_URL = 'https://safecart-app.vercel.app/api/chat';
const DEFAULT_VISION_PROXY_URL = 'https://safecart-app.vercel.app/api/scan';
const DEFAULT_PAIR_PROXY_URL = 'https://safecart-app.vercel.app/api/pair';

// Sync profile, restrictions, shopping list, cart & lane from companion mobile app URL parameters
(function syncFromCompanionUrl() {
  const params = new URLSearchParams(window.location.search);
  const user = params.get('user');
  const restrictions = (params.get('restrictions') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const items = (params.get('items') || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const cart = params.get('cart');
  const lane = params.get('lane');

  if (!user && !restrictions.length && !items.length && !cart && !lane) return;

  window.SafeCartCompanionSync = { user, restrictions, items, cart, lane };
  try {
    localStorage.setItem('safecart_companion_sync', JSON.stringify(window.SafeCartCompanionSync));
  } catch (_) {}
})();

const appState = {
  currentScreen: 'entry', // 'entry' | 'scan'
  selectedAccountId: 'shira_yonatan',
  guestRestrictions: ['gluten_free'],
  guestCustomRestrictions: [],
  activeProfile: null,
  companionCart: null,
  companionLane: null,
  activePairCode: null,
  lastPairSyncedAt: 0,
  pairPollTimer: null,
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
  liveDetections: [], // [{ productId, category, box, items: [{ productId, box, template, tw, th }] }]
  trackerRafId: null,
  trackerPrevGray: null,
  trackerCanvas: null,
  trackerCtx: null,
  trackerCumDx: 0,
  trackerCumDy: 0,
  trackerLastFrameTime: 0,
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
  applyCompanionSyncOnLoad();
});

function parseCompanionRestrictions(rawList = []) {
  const presetIds = new Set();
  const customTerms = [];

  const aliasMap = {
    gluten_free: ['gluten_free', 'gluten-free', 'gluten', 'celiac', 'ללא גלוטן', 'גלוטן', 'צליאק'],
    nut_free: ['nut_free', 'nut-free', 'nuts', 'pistachio', 'peanuts', 'ללא אגוזים', 'ללא אגוזים ופיסטוק', 'אגוזים', 'פיסטוק', 'אלרגיית פיסטוק', 'בוטנים'],
    low_sodium: ['low_sodium', 'low-sodium', 'sodium', 'salt', 'דל נתרן', 'נתרן'],
    high_protein: ['high_protein', 'high-protein', 'protein', 'עתיר חלבון', 'חלבון', 'חלבון גבוה'],
    lactose_free: ['lactose_free', 'lactose-free', 'lactose', 'dairy', 'dairy_free', 'milk', 'ללא לקטוז', 'לקטוז', 'חלב'],
    vegan: ['vegan', 'טבעוני', 'טבעונות'],
    low_sugar: ['low_sugar', 'low-sugar', 'sugar', 'sugar_free', 'דל סוכר', 'ללא סוכר', 'סוכר'],
  };

  rawList.forEach((raw) => {
    const norm = String(raw || '').trim().toLowerCase();
    if (!norm) return;
    let matchedId = null;
    for (const [id, aliases] of Object.entries(aliasMap)) {
      if (aliases.some((a) => norm === a || norm.includes(a))) {
        matchedId = id;
        break;
      }
    }
    if (matchedId) {
      presetIds.add(matchedId);
    } else if (!customTerms.includes(raw.trim())) {
      customTerms.push(raw.trim());
    }
  });

  return { restrictions: Array.from(presetIds), customRestrictions: customTerms };
}

function matchProductIdByName(itemName) {
  const lower = String(itemName || '').trim().toLowerCase();
  if (!lower) return null;
  for (const prod of Object.values(PRODUCTS_CATALOG)) {
    if (
      prod.id.toLowerCase() === lower ||
      prod.name.toLowerCase().includes(lower) ||
      lower.includes(prod.name.toLowerCase()) ||
      (prod.hebrewName && (prod.hebrewName.toLowerCase().includes(lower) || lower.includes(prod.hebrewName.toLowerCase())))
    ) {
      return prod.id;
    }
  }
  return null;
}

function applyCompanionPayload(sync, { liveUpdate = false } = {}) {
  if (!sync) return;

  if (sync.cart) {
    appState.companionCart = sync.cart;
    const cartBadge = document.querySelector('.cart-badge');
    if (cartBadge) {
      cartBadge.textContent = /^\d+$/.test(sync.cart) ? `עגלה ${sync.cart}` : sync.cart;
    }
  }

  if (sync.lane) {
    appState.companionLane = sync.lane;
  }

  const { restrictions, customRestrictions } = parseCompanionRestrictions(sync.restrictions || []);
  const displayName = sync.user || 'משתמש מסונכרן';
  const summaryParts = [
    ...restrictions.map((id) => RESTRICTION_CATALOG.find((r) => r.id === id)?.short || id),
    ...customRestrictions.map((c) => `ללא ${c}`),
  ];

  appState.activeProfile = {
    id: 'companion_synced',
    isGuest: false,
    displayName,
    subtitle: 'מסונכרן מהאפליקציה הניידת',
    members: [
      {
        id: 'companion_user',
        name: displayName,
        initial: displayName.trim().charAt(0) || 'מ',
        color: '#2F7D6E',
        summary: summaryParts.length ? summaryParts.join(' · ') : 'ללא מגבלות מוגדרות',
        restrictions: [...restrictions],
      },
    ],
    restrictions,
    customRestrictions,
  };

  if (Array.isArray(sync.items)) {
    appState.shoppingList = sync.items.map((name, idx) => ({
      id: `sync_${idx}_${Date.now()}`,
      name,
      productId: matchProductIdByName(name),
      category: 'מסונכרן',
      checked: false,
    }));
  }

  if (liveUpdate && appState.currentScreen === 'scan') {
    onProfileRestrictionsChanged();
    showToast(`עודכן מהטלפון: ${displayName} ✓`);
    return;
  }

  enterScanningScreen();

  // If companion URL/payload specified a lane matching bay2 or bay3, scroll the demo panorama there cleanly
  if (sync.lane) {
    const laneLower = sync.lane.toLowerCase();
    let targetBay = null;
    if (laneLower.includes('2') || laneLower.includes('פסטה') || laneLower.includes('pasta')) targetBay = 'bay2';
    else if (laneLower.includes('3') || laneLower.includes('חטיפים') || laneLower.includes('משקאות') || laneLower.includes('snacks')) targetBay = 'bay3';
    if (targetBay) {
      const bay = AISLE_SECTIONS.find((s) => s.id === targetBay);
      const viewport = document.getElementById('shelf-pan-viewport');
      const canvas = document.getElementById('shelf-canvas');
      if (bay && viewport && canvas) {
        setTimeout(() => {
          viewport.scrollLeft = (bay.xStart / SHELF_VIEWPORT_REF.width) * canvas.scrollWidth;
          updatePanoramicHUD();
        }, 120);
      }
    }
  }

  showToast(`הפרופיל של ${displayName} סונכרן מהטלפון ✓`);
}

function applyCompanionSyncOnLoad() {
  const sync = window.SafeCartCompanionSync;
  if (!sync) return;
  applyCompanionPayload(sync, { liveUpdate: false });
}

// ============================================================================
// REAL-TIME PHONE <-> TABLET QR PAIRING (/api/pair)
// ============================================================================

function getResolvedPairProxyUrl() {
  if (window.location.hostname.endsWith('.vercel.app')) {
    return '/api/pair';
  }
  return DEFAULT_PAIR_PROXY_URL;
}

function generatePairingCode() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function openQRPairModal() {
  startFreshQRPairSession();
  document.getElementById('qr-pair-backdrop').classList.remove('hidden');
}

function startFreshQRPairSession() {
  stopPairPolling();
  const code = generatePairingCode();
  appState.activePairCode = code;
  appState.lastPairSyncedAt = 0;

  document.getElementById('qr-pair-code-digits').textContent = code;
  const statusEl = document.getElementById('qr-pair-status');
  statusEl.className = 'qr-wait-pill';
  statusEl.textContent = 'ממתין לסריקה או הזנת קוד מהטלפון...';

  const baseOrigin = window.location.hostname.endsWith('.vercel.app')
    ? window.location.origin
    : 'https://safecart-app.vercel.app';
  const pairPageUrl = `${baseOrigin}/pair.html?code=${encodeURIComponent(code)}`;
  const qrImgUrl = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=6&data=${encodeURIComponent(pairPageUrl)}`;
  document.getElementById('qr-pair-img').src = qrImgUrl;

  startPairPolling(code, 1600);
}

function startPairPolling(code, intervalMs = 1600) {
  stopPairPolling();
  const poll = async () => {
    if (!appState.activePairCode || appState.activePairCode !== code) return;
    try {
      const res = await fetch(`${getResolvedPairProxyUrl()}?code=${encodeURIComponent(code)}`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (data.ok && data.paired && data.payload && data.payload.syncedAt > appState.lastPairSyncedAt) {
        const isFirstSync = appState.lastPairSyncedAt === 0;
        appState.lastPairSyncedAt = data.payload.syncedAt;

        if (isFirstSync) {
          const statusEl = document.getElementById('qr-pair-status');
          if (statusEl) {
            statusEl.className = 'qr-wait-pill connected';
            statusEl.textContent = `מחובר! מסנכרן את ${data.payload.user || 'הפרופיל'} ✓`;
          }
          setTimeout(() => {
            document.getElementById('qr-pair-backdrop').classList.add('hidden');
            applyCompanionPayload(data.payload, { liveUpdate: false });
            // Keep gentle background polling (every 4s) so edits on the phone update the cart live!
            startPairPolling(code, 4000);
          }, 350);
        } else {
          applyCompanionPayload(data.payload, { liveUpdate: true });
        }
      }
    } catch (_) {}
  };

  poll();
  appState.pairPollTimer = setInterval(poll, intervalMs);
}

function stopPairPolling() {
  if (appState.pairPollTimer) {
    clearInterval(appState.pairPollTimer);
    appState.pairPollTimer = null;
  }
}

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

  // QR Pairing -> opens real scannable QR code + 4-digit pairing code modal for phone sync!
  document.getElementById('btn-qr-login').addEventListener('click', () => {
    openQRPairModal();
  });

  document.getElementById('btn-close-qr-pair').addEventListener('click', () => {
    stopPairPolling();
    appState.activePairCode = null;
    document.getElementById('qr-pair-backdrop').classList.add('hidden');
  });
  document.getElementById('btn-qr-cancel').addEventListener('click', () => {
    stopPairPolling();
    appState.activePairCode = null;
    document.getElementById('qr-pair-backdrop').classList.add('hidden');
  });
  document.getElementById('btn-qr-refresh-code').addEventListener('click', startFreshQRPairSession);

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
  stopPairPolling();
  appState.activePairCode = null;
  appState.lastPairSyncedAt = 0;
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
  const lanePrefix = appState.companionLane
    ? (/^\d+$/.test(appState.companionLane) ? `מעבר ${appState.companionLane}` : appState.companionLane)
    : bay.aisleTitle;
  document.getElementById('scan-profile-label').textContent = `${lanePrefix} · ${p.displayName}`;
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

    hintText.textContent = 'מצלמה חיה פעילה · המסגרות נצמדות למוצרים בזמן תנועת המצלמה';
    appState.liveDetections = [];
    appState.detectionsLocked = false;
    stopVisualARTracker();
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
  stopVisualARTracker();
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
  stopVisualARTracker();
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
  // Auto-scan only UNTIL products are recognized; once recognized, real-time AR tracking anchors boxes to the products!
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

// Compute exact visible source crop of #webcam-video matching CSS `object-fit: cover`
// so Gemini Vision boxes and 60 FPS AR tracking align 1:1 with what the user sees on screen!
function getVisibleVideoCrop(video) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cw = video.clientWidth || vw;
  const ch = video.clientHeight || vh;
  const videoRatio = vw / vh;
  const boxRatio = cw / ch;

  let sx = 0, sy = 0, sw = vw, sh = vh;
  if (videoRatio > boxRatio) {
    sw = vh * boxRatio;
    sx = (vw - sw) / 2;
  } else {
    sh = vw / boxRatio;
    sy = (vh - sh) / 2;
  }
  return { sx, sy, sw, sh, cw, ch };
}

function captureWebcamFrameBase64() {
  const video = document.getElementById('webcam-video');
  if (!video || !video.videoWidth || !video.videoHeight) return null;
  const { sx, sy, sw, sh } = getVisibleVideoCrop(video);
  const maxW = 640;
  const scale = Math.min(1, maxW / sw);
  const w = Math.max(64, Math.round(sw * scale));
  const h = Math.max(64, Math.round(sh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(video, sx, sy, sw, sh, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.74).split(',')[1];
}

// ============================================================================
// REAL-TIME VISUAL AR TRACKER (WORLD-LOCKED BOXES THAT FOLLOW PHYSICAL PRODUCTS!)
// Combines wide global camera shift + direct per-product template tracking + zero-overlap solver.
// ============================================================================

const TRACK_W = 192;
const TRACK_H = 108;

function grabTrackGrayFrame() {
  const video = document.getElementById('webcam-video');
  if (!video || !video.videoWidth || !video.videoHeight || video.readyState < 2) return null;
  if (!appState.trackerCanvas) {
    appState.trackerCanvas = document.createElement('canvas');
    appState.trackerCanvas.width = TRACK_W;
    appState.trackerCanvas.height = TRACK_H;
    appState.trackerCtx = appState.trackerCanvas.getContext('2d', { willReadFrequently: true });
  }
  const { sx, sy, sw, sh } = getVisibleVideoCrop(video);
  appState.trackerCtx.drawImage(video, sx, sy, sw, sh, 0, 0, TRACK_W, TRACK_H);
  const rgba = appState.trackerCtx.getImageData(0, 0, TRACK_W, TRACK_H).data;
  const gray = new Uint8Array(TRACK_W * TRACK_H);
  for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
    gray[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return gray;
}

// Capture a compact normalized grayscale template patch from the distinctive center of a product box
function extractBoxTemplate(gray, box) {
  if (!gray || !box) return null;
  const [ymin, xmin, ymax, xmax] = box;
  const bx1 = Math.max(0, Math.min(TRACK_W - 1, Math.round((xmin / 1000) * TRACK_W)));
  const by1 = Math.max(0, Math.min(TRACK_H - 1, Math.round((ymin / 1000) * TRACK_H)));
  const bx2 = Math.max(bx1 + 8, Math.min(TRACK_W, Math.round((xmax / 1000) * TRACK_W)));
  const by2 = Math.max(by1 + 8, Math.min(TRACK_H, Math.round((ymax / 1000) * TRACK_H)));

  const bw = bx2 - bx1;
  const bh = by2 - by1;
  // Inner 64% of package (focuses on brand artwork/text, ignores background edges)
  const ix = bx1 + Math.round(bw * 0.18);
  const iy = by1 + Math.round(bh * 0.18);
  const tw = Math.max(10, Math.min(34, Math.round(bw * 0.64)));
  const th = Math.max(10, Math.min(34, Math.round(bh * 0.64)));
  if (ix < 0 || iy < 0 || ix + tw > TRACK_W || iy + th > TRACK_H) return null;

  const patch = new Uint8Array(tw * th);
  let sum = 0;
  for (let y = 0; y < th; y++) {
    const rowOff = (iy + y) * TRACK_W + ix;
    for (let x = 0; x < tw; x++) {
      const v = gray[rowOff + x];
      patch[y * tw + x] = v;
      sum += v;
    }
  }
  const mean = sum / patch.length;
  return {
    patch,
    tw,
    th,
    mean,
    offsetXFrac: (ix - bx1) / bw,
    offsetYFrac: (iy - by1) / bh,
  };
}

// Estimate global camera pan (dx, dy) in TRACK_W x TRACK_H pixels between prev and curr frames
function estimateGlobalCameraShift(prev, curr) {
  const marginX = 28;
  const marginY = 18;
  const stepSample = 4;

  const scoreShift = (dx, dy) => {
    let sad = 0;
    let count = 0;
    for (let y = marginY; y < TRACK_H - marginY; y += stepSample) {
      const py = y - dy;
      const currRow = y * TRACK_W;
      const prevRow = py * TRACK_W;
      for (let x = marginX; x < TRACK_W - marginX; x += stepSample) {
        const d = curr[currRow + x] - prev[prevRow + (x - dx)];
        sad += d < 0 ? -d : d;
        count++;
      }
    }
    return count > 0 ? sad / count : 999;
  };

  let bestDx = 0;
  let bestDy = 0;
  let bestScore = scoreShift(0, 0);

  // Wide coarse search (-24..+24 step 4)
  for (let dy = -16; dy <= 16; dy += 4) {
    for (let dx = -24; dx <= 24; dx += 4) {
      if (dx === 0 && dy === 0) continue;
      const s = scoreShift(dx, dy);
      if (s < bestScore) {
        bestScore = s;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  // Fine search (-3..+3 step 1)
  const cDx = bestDx;
  const cDy = bestDy;
  for (let dy = cDy - 3; dy <= cDy + 3; dy++) {
    for (let dx = cDx - 3; dx <= cDx + 3; dx++) {
      if (Math.abs(dx) > 26 || Math.abs(dy) > 17) continue;
      const s = scoreShift(dx, dy);
      if (s < bestScore) {
        bestScore = s;
        bestDx = dx;
        bestDy = dy;
      }
    }
  }

  if (Math.abs(bestDx) <= 1 && Math.abs(bestDy) <= 1 && scoreShift(0, 0) - bestScore < 0.8) {
    return { dx: 0, dy: 0, confidence: bestScore };
  }
  return { dx: bestDx, dy: bestDy, confidence: bestScore };
}

// Direct per-product foreground tracking: locks each box onto its OWN physical package
// (handles foreground parallax when panning AND handles moving a product while camera is still!)
function trackItemDirect(curr, item, globalShiftX, globalShiftY) {
  // 1. Apply global camera pan as initial prediction
  item.box[1] += globalShiftX;
  item.box[3] += globalShiftX;
  item.box[0] += globalShiftY;
  item.box[2] += globalShiftY;

  const tpl = item.template;
  if (!tpl) return;

  const [ymin, xmin, ymax, xmax] = item.box;
  const bw = ((xmax - xmin) / 1000) * TRACK_W;
  const bh = ((ymax - ymin) / 1000) * TRACK_H;
  const baseX = Math.round((xmin / 1000) * TRACK_W + bw * tpl.offsetXFrac);
  const baseY = Math.round((ymin / 1000) * TRACK_H + bh * tpl.offsetYFrac);

  const searchR = 12;
  const minX = Math.max(0, baseX - searchR);
  const maxX = Math.min(TRACK_W - tpl.tw, baseX + searchR);
  const minY = Math.max(0, baseY - searchR);
  const maxY = Math.min(TRACK_H - tpl.th, baseY + searchR);
  if (minX > maxX || minY > maxY) return;

  const evalAt = (ox, oy) => {
    let sum = 0;
    let cnt = 0;
    for (let y = 0; y < tpl.th; y += 2) {
      const row = (oy + y) * TRACK_W + ox;
      for (let x = 0; x < tpl.tw; x += 2) {
        sum += curr[row + x];
        cnt++;
      }
    }
    const meanDiff = (sum / cnt) - tpl.mean;

    let sad = 0;
    for (let y = 0; y < tpl.th; y += 2) {
      const row = (oy + y) * TRACK_W + ox;
      const tRow = y * tpl.tw;
      for (let x = 0; x < tpl.tw; x += 2) {
        const diff = (curr[row + x] - meanDiff) - tpl.patch[tRow + x];
        sad += diff < 0 ? -diff : diff;
      }
    }
    return sad / cnt;
  };

  let bestOx = Math.max(minX, Math.min(maxX, baseX));
  let bestOy = Math.max(minY, Math.min(maxY, baseY));
  let bestErr = evalAt(bestOx, bestOy);

  // Coarse search (step 2 across ±12px -> catches foreground parallax & independent product motion!)
  for (let oy = minY; oy <= maxY; oy += 2) {
    for (let ox = minX; ox <= maxX; ox += 2) {
      const err = evalAt(ox, oy);
      if (err + 0.5 < bestErr) {
        bestErr = err;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }

  // Fine search (±2px step 1 around coarse winner)
  const cOx = bestOx;
  const cOy = bestOy;
  for (let oy = Math.max(minY, cOy - 2); oy <= Math.min(maxY, cOy + 2); oy++) {
    for (let ox = Math.max(minX, cOx - 2); ox <= Math.min(maxX, cOx + 2); ox++) {
      const err = evalAt(ox, oy);
      if (err + 0.3 < bestErr) {
        bestErr = err;
        bestOx = ox;
        bestOy = oy;
      }
    }
  }

  // Snap tightly onto the matched product location (strong lock when confident!)
  if (bestErr < 30 && (bestOx !== baseX || bestOy !== baseY)) {
    const gain = bestErr < 18 ? 0.85 : 0.6;
    const corrX = ((bestOx - baseX) / TRACK_W) * 1000 * gain;
    const corrY = ((bestOy - baseY) / TRACK_H) * 1000 * gain;
    item.box[1] += corrX;
    item.box[3] += corrX;
    item.box[0] += corrY;
    item.box[2] += corrY;
  }
}

function startVisualARTracker(referenceGray) {
  stopVisualARTracker();
  appState.trackerPrevGray = referenceGray || grabTrackGrayFrame();
  appState.trackerCumDx = 0;
  appState.trackerCumDy = 0;
  appState.trackerLastFrameTime = performance.now();

  if (appState.trackerPrevGray) {
    appState.liveDetections.forEach((group) => {
      (group.items || []).forEach((item) => {
        item.template = extractBoxTemplate(appState.trackerPrevGray, item.box);
      });
    });
  }

  const tick = (now) => {
    if (appState.cameraMode !== 'webcam' || !appState.detectionsLocked || !appState.liveDetections.length) {
      appState.trackerRafId = null;
      return;
    }

    // ~30 FPS tracking cadence
    if (now - appState.trackerLastFrameTime >= 32 && !isAnyModalOpen()) {
      appState.trackerLastFrameTime = now;
      const currGray = grabTrackGrayFrame();
      if (currGray && appState.trackerPrevGray) {
        const { dx, dy } = estimateGlobalCameraShift(appState.trackerPrevGray, currGray);
        appState.trackerPrevGray = currGray;

        const shiftX = (dx / TRACK_W) * 1000;
        const shiftY = (dy / TRACK_H) * 1000;
        appState.trackerCumDx += shiftX;
        appState.trackerCumDy += shiftY;

        let anyVisibleOnScreen = false;
        appState.liveDetections.forEach((group) => {
          let minY = Infinity, minX = Infinity, maxY = -Infinity, maxX = -Infinity;
          (group.items || []).forEach((item) => {
            // Always run direct per-product tracking (even if global camera shift is 0!)
            trackItemDirect(currGray, item, shiftX, shiftY);

            if (item.box[3] > 20 && item.box[1] < 980 && item.box[2] > 20 && item.box[0] < 980) {
              anyVisibleOnScreen = true;
            }
            minY = Math.min(minY, item.box[0]);
            minX = Math.min(minX, item.box[1]);
            maxY = Math.max(maxY, item.box[2]);
            maxX = Math.max(maxX, item.box[3]);
          });
          group.box = [minY, minX, maxY, maxX];
        });

        // Guarantee ZERO overlapping rectangles on every frame!
        resolveGroupBoxOverlaps(appState.liveDetections);
        updateLiveCameraARBoxPositions();

        // If user panned all tracked products completely off-screen, auto-rescan the new shelf!
        if (!anyVisibleOnScreen) {
          unlockAndRescanCamera();
          return;
        }
      }
    }

    appState.trackerRafId = requestAnimationFrame(tick);
  };

  appState.trackerRafId = requestAnimationFrame(tick);
}

function stopVisualARTracker() {
  if (appState.trackerRafId) {
    cancelAnimationFrame(appState.trackerRafId);
    appState.trackerRafId = null;
  }
  appState.trackerPrevGray = null;
}

// Fast DOM position updater (updates existing elements in-place at 30-60 FPS without recreating DOM nodes!)
function updateLiveCameraARBoxPositions() {
  const layer = document.getElementById('webcam-boxes-layer');
  if (!layer) return;

  const applyBoxStyle = (el, box) => {
    const [ymin, xmin, ymax, xmax] = box;
    const offscreen = xmax <= 5 || xmin >= 995 || ymax <= 5 || ymin >= 995;
    if (offscreen) {
      el.style.display = 'none';
      return;
    }
    el.style.display = '';
    const clampedTop = Math.max(0, ymin / 10);
    const clampedLeft = Math.max(0, xmin / 10);
    const clampedBottom = Math.min(100, ymax / 10);
    const clampedRight = Math.min(100, xmax / 10);
    el.style.top = `${clampedTop}%`;
    el.style.left = `${clampedLeft}%`;
    el.style.height = `${Math.max(2, clampedBottom - clampedTop)}%`;
    el.style.width = `${Math.max(2, clampedRight - clampedLeft)}%`;
  };

  appState.liveDetections.forEach((group, gIdx) => {
    const frameEl = layer.querySelector(`.live-ar-box[data-group-idx="${gIdx}"]`);
    if (frameEl) applyBoxStyle(frameEl, group.box);
    (group.items || []).forEach((item, iIdx) => {
      const hitEl = layer.querySelector(`.live-ar-hitbox[data-group-idx="${gIdx}"][data-item-idx="${iIdx}"]`);
      if (hitEl) applyBoxStyle(hitEl, item.box);
    });
  });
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

// Remove duplicate overlapping detections of the same physical package (Non-Maximum Suppression)
function deduplicateDetections(detections) {
  // Prioritize known database products over unknown custom_live, then higher confidence
  const sorted = [...detections].sort((a, b) => {
    const aKnown = !PRODUCTS_CATALOG[a.productId]?.alwaysUncertainUntilScanned ? 1 : 0;
    const bKnown = !PRODUCTS_CATALOG[b.productId]?.alwaysUncertainUntilScanned ? 1 : 0;
    if (bKnown !== aKnown) return bKnown - aKnown;
    return (b.confidence || 0) - (a.confidence || 0);
  });

  const kept = [];
  for (const det of sorted) {
    const [ay1, ax1, ay2, ax2] = det.box;
    const areaA = Math.max(1, (ax2 - ax1) * (ay2 - ay1));
    let isDuplicate = false;

    for (const prev of kept) {
      const [by1, bx1, by2, bx2] = prev.box;
      const areaB = Math.max(1, (bx2 - bx1) * (by2 - by1));
      const ix = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
      const iy = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
      const inter = ix * iy;
      const union = areaA + areaB - inter;
      const iou = inter / Math.max(1, union);
      const minContain = inter / Math.min(areaA, areaB);

      if (iou >= 0.42 || minContain >= 0.62) {
        isDuplicate = true;
        break;
      }
    }

    if (!isDuplicate) kept.push(det);
  }
  return kept;
}

// Separate any pair of overlapping rectangles cleanly at their midpoint with a crisp gutter
function separateTwoBoxes(boxA, boxB, gutter = 10) {
  const ox = Math.min(boxA[3], boxB[3]) - Math.max(boxA[1], boxB[1]);
  const oy = Math.min(boxA[2], boxB[2]) - Math.max(boxA[0], boxB[0]);
  if (ox <= -gutter || oy <= -gutter || (ox <= 0 && oy <= 0)) return;

  // Resolve along the axis with the smaller overlap (horizontal for side-by-side products, vertical for stacked)
  if (ox <= oy) {
    const aIsLeft = (boxA[1] + boxA[3]) <= (boxB[1] + boxB[3]);
    if (aIsLeft) {
      const mid = (boxA[3] + boxB[1]) / 2;
      boxA[3] = Math.max(boxA[1] + 24, mid - gutter / 2);
      boxB[1] = Math.min(boxB[3] - 24, mid + gutter / 2);
    } else {
      const mid = (boxB[3] + boxA[1]) / 2;
      boxB[3] = Math.max(boxB[1] + 24, mid - gutter / 2);
      boxA[1] = Math.min(boxA[3] - 24, mid + gutter / 2);
    }
  } else {
    const aIsTop = (boxA[0] + boxA[2]) <= (boxB[0] + boxB[2]);
    if (aIsTop) {
      const mid = (boxA[2] + boxB[0]) / 2;
      boxA[2] = Math.max(boxA[0] + 24, mid - gutter / 2);
      boxB[0] = Math.min(boxB[2] - 24, mid + gutter / 2);
    } else {
      const mid = (boxB[2] + boxA[0]) / 2;
      boxB[2] = Math.max(boxB[0] + 24, mid - gutter / 2);
      boxA[0] = Math.min(boxA[2] - 24, mid + gutter / 2);
    }
  }
}

// Enforce ZERO overlap across all visible (known-database) category group boxes AND clip/separate hitboxes cleanly
function resolveGroupBoxOverlaps(groups) {
  if (!Array.isArray(groups) || groups.length === 0) return groups;

  const boxedGroups = groups.filter((g) => !g.isUnknownGroup);

  // Run 2 relaxation passes across distinct visible category groups
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < boxedGroups.length; i++) {
      for (let j = i + 1; j < boxedGroups.length; j++) {
        separateTwoBoxes(boxedGroups[i].box, boxedGroups[j].box, 12);
      }
    }
  }

  // Clip sub-item hitboxes cleanly inside their parent group box and separate adjacent siblings
  groups.forEach((group) => {
    const items = group.items || [];
    items.forEach((item) => {
      item.box[0] = Math.max(group.box[0], Math.min(group.box[2] - 20, item.box[0]));
      item.box[1] = Math.max(group.box[1], Math.min(group.box[3] - 20, item.box[1]));
      item.box[2] = Math.min(group.box[2], Math.max(item.box[0] + 20, item.box[2]));
      item.box[3] = Math.min(group.box[3], Math.max(item.box[1] + 20, item.box[3]));
    });
    for (let i = 0; i < items.length; i++) {
      for (let j = i + 1; j < items.length; j++) {
        separateTwoBoxes(items[i].box, items[j].box, 4);
      }
    }
  });

  return groups;
}

/**
 * Merge multiple live camera detections that belong to the same product or same category
 * (with compatible dietary status) into ONE unified visual bounding rectangle, while
 * preserving every individual product's sub-box so each product remains separately clickable
 * and guaranteeing ZERO overlapping rectangles!
 * Unknown (non-database) products remain clickable without a visible box.
 */
function mergeSameCategoryDetections(detections) {
  const cleanDetections = deduplicateDetections(detections);
  const groups = new Map();

  cleanDetections.forEach((det, idx) => {
    const prod = PRODUCTS_CATALOG[det.productId];
    const isUnknown = Boolean(prod?.alwaysUncertainUntilScanned);
    const ev = evaluateProductStatus(det.productId, appState.activeProfile, appState.scannedOverrides);
    const cat = (det.category || getProductCategory(det.productId) || det.productId).toLowerCase();
    // Keep unknown products separate & unboxed (clickable only); merge known same-category items into one box
    const groupKey = isUnknown ? `unknown::${det.productId}::${idx}` : `${cat}::${ev.status}`;

    if (!groups.has(groupKey)) {
      groups.set(groupKey, {
        productId: det.productId,
        category: cat,
        isUnknownGroup: isUnknown,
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

  return resolveGroupBoxOverlaps(Array.from(groups.values()));
}

async function runLiveCameraRecognition({ manual = false } = {}) {
  if (appState.visionBusy || appState.cameraMode !== 'webcam' || !appState.webcamStream) return;
  const imageBase64 = captureWebcamFrameBase64();
  const scanReferenceGray = grabTrackGrayFrame();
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
          name: cp.hebrewName || cp.name || 'מוצר לא מוכר במסד',
          hebrewName: cp.hebrewName || cp.name || 'מוצר לא מוכר במסד',
          subtitle: cp.subtitle || 'מוצר שאינו מופיע במסד הנתונים',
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
      // Anchor recognized boxes to the physical products via real-time visual tracking!
      appState.detectionsLocked = true;
      stopAutoScanLoop();
      renderLiveCameraARBoxes();
      updateCameraLockUI();
      startVisualARTracker(scanReferenceGray);

      const firstProd = PRODUCTS_CATALOG[mergedDetections[0].productId];
      if (statusEl) statusEl.textContent = 'מעקב AR פעיל · המסגרות צמודות למוצרים';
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

  appState.liveDetections.forEach((group, gIdx) => {
    const primaryProd = PRODUCTS_CATALOG[group.productId];
    if (!primaryProd) return;
    const ev = evaluateProductStatus(group.productId, appState.activeProfile, appState.scannedOverrides);
    const outer = toBoxRect(group.box);
    const items = Array.isArray(group.items) && group.items.length > 0
      ? group.items
      : [{ productId: group.productId, box: group.box }];

    const isUnboxedUnknown = Boolean(group.isUnknownGroup && !appState.scannedOverrides[group.productId]);

    // 1. Render ONE unified visual category rectangle for known database products (unknown products stay unboxed, clickable only!)
    if (!isUnboxedUnknown) {
      const frameEl = document.createElement('div');
      frameEl.className = `live-ar-box status-${ev.status}`;
      frameEl.dataset.groupIdx = String(gIdx);
      frameEl.style.top = `${outer.topPct}%`;
      frameEl.style.left = `${outer.leftPct}%`;
      frameEl.style.width = `${outer.widthPct}%`;
      frameEl.style.height = `${outer.heightPct}%`;
      frameEl.addEventListener('click', () => openProductModal(group.productId));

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
    }

    // 2. Render an individual invisible clickable hit-zone for EACH separate product (both boxed known & unboxed unknown!)
    items.forEach((item, iIdx) => {
      const prod = PRODUCTS_CATALOG[item.productId];
      if (!prod) return;
      const sub = toBoxRect(item.box);
      const hitEl = document.createElement('button');
      hitEl.type = 'button';
      hitEl.className = `live-ar-hitbox${isUnboxedUnknown ? ' unknown-hitbox' : ''}`;
      hitEl.dataset.groupIdx = String(gIdx);
      hitEl.dataset.itemIdx = String(iIdx);
      hitEl.setAttribute('aria-label', prod.hebrewName || prod.name);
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
  ['profile-modal-backdrop', 'product-modal-backdrop', 'alternatives-modal-backdrop', 'scanner-modal-backdrop', 'ai-settings-backdrop', 'qr-pair-backdrop'].forEach((id) => {
    document.getElementById(id).addEventListener('click', (e) => {
      if (e.target.id === id) {
        if (id === 'qr-pair-backdrop') {
          stopPairPolling();
          appState.activePairCode = null;
        }
        stopScannerTimer();
        closeAllModals();
      }
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!document.getElementById('qr-pair-backdrop').classList.contains('hidden')) {
        stopPairPolling();
        appState.activePairCode = null;
      }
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
  document.getElementById('qr-pair-backdrop').classList.add('hidden');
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
