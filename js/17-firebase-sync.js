/* ==================== 17-firebase-sync.js ==================== */
/* Đồng bộ thời gian thực hai chiều PC ↔ Điện thoại qua Firebase Firestore (Spark Free Tier)
 * - Lưu từng bản ghi riêng lẻ (items, orders, customers, payments, returns, quotes, rmaTickets, financeRecords, skuCatalog, stocktakeHistory)
 * - CHỐNG ghi đè mất đơn khi PC và ĐT cùng tạo đơn cùng lúc
 * - Tự tải SDK Firebase v10 compat khi được cấu hình (0 request / 0 lỗi khi chưa cấu hình)
 * - Tương thích cả GitHub Pages (https://) và mở file nội bộ (file://)
 */
(function () {
  const FB_CFG_KEY = 'lcl_computech_firebase_cfg_v1';
  const FB_SDK_VER = '10.14.1';
  const FB_SDK_URLS = [
    `https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-app-compat.js`,
    `https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-auth-compat.js`,
    `https://www.gstatic.com/firebasejs/${FB_SDK_VER}/firebase-firestore-compat.js`
  ];

  // Các bảng nghiệp vụ được đồng bộ riêng lẻ theo từng bản ghi (từng doc = 1 id)
  const SYNC_COLLECTIONS = [
    'items',
    'orders',
    'customers',
    'customerPayments',
    'supplierPayments',
    'returns',
    'supplierReturns',
    'quotes',
    'rmaTickets',
    'financeRecords',
    'skuCatalog',
    'stocktakeHistory',
    'repairTickets'
  ];

  // Những key cấu hình nhẹ gộp chung trong workspaces/{ws}/meta/state
  // (Tuyệt đối KHÔNG đẩy geminiApiKey / gasSyncConfig bí mật lên Firestore)
  const META_KEYS = [
    'customCategories',
    'customFinanceCategories',
    'hiddenFinanceCategories',
    'partnerDueDates',
    'authHashConfig' // Chỉ đồng bộ MÃ BĂM SHA-256 — tuyệt đối không lưu mật khẩu chữ thường lên Cloud!
  ];

  let _sdkPromise = null;
  let _fbApp = null;
  let _fbAuth = null;
  let _fbDb = null;
  let _unsubscribers = [];
  let _connected = false;
  let _pushTimer = null;
  let _renderTimer = null;
  let _isApplyingRemote = false;
  let _isPushing = false;
  let _lastSyncedMap = {}; // { [colName]: Map<docId, hashStr> }
  let _lastMetaHash = '';
  let _bootedCollections = new Set();

  function safeDocId(rawId, colName, fallbackIdx) {
    let id = String(rawId || '').trim();
    if (!id && colName === 'skuCatalog') {
      // skuCatalog dùng sku hoặc name đã chuẩn hóa làm khóa
      id = '';
    }
    if (!id) id = `${colName}_${fallbackIdx}_${Date.now()}`;
    return id.replace(/[\/\\#?%]/g, '_').slice(0, 140);
  }

  function getRecordDocId(colName, rec, idx) {
    if (!rec || typeof rec !== 'object') return safeDocId('', colName, idx);
    if (colName === 'skuCatalog') {
      const k = (rec.sku || rec.name || '').trim().toLowerCase().replace(/\s+/g, '_');
      return safeDocId(k ? 'sku_' + k : '', colName, idx);
    }
    return safeDocId(rec.id, colName, idx);
  }

  function stableStringify(obj) {
    if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
    if (Array.isArray(obj)) return '[' + obj.map(stableStringify).join(',') + ']';
    const keys = Object.keys(obj).sort();
    return '{' + keys.map(k => JSON.stringify(k) + ':' + stableStringify(obj[k])).join(',') + '}';
  }

  function quickHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36) + '_' + str.length;
  }

  function stripUndefined(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  // Cho phép dán nguyên đoạn "const firebaseConfig = { ... };" từ Firebase Console hoặc JSON thuần
  function parseFirebaseConfigInput(rawText) {
    const text = String(rawText || '').trim();
    if (!text) return null;
    try {
      const direct = JSON.parse(text);
      if (direct && direct.apiKey && direct.projectId) return direct;
    } catch (_) {}

    const extract = (key) => {
      const re = new RegExp(`['"]?${key}['"]?\\s*:\\s*['"]([^'"]+)['"]`);
      const m = text.match(re);
      return m ? m[1].trim() : '';
    };
    const cfg = {
      apiKey: extract('apiKey'),
      authDomain: extract('authDomain'),
      projectId: extract('projectId'),
      storageBucket: extract('storageBucket'),
      messagingSenderId: extract('messagingSenderId'),
      appId: extract('appId')
    };
    if (!cfg.apiKey || !cfg.projectId) return null;
    return cfg;
  }

  function getSavedConfig() {
    try {
      const raw = localStorage.getItem(FB_CFG_KEY);
      if (!raw) return { configText: '', config: null, workspaceId: 'lcl-main', authEmail: '', autoSync: false };
      const parsed = JSON.parse(raw);
      return {
        configText: parsed.configText || '',
        config: parsed.config || null,
        workspaceId: String(parsed.workspaceId || 'lcl-main').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'lcl-main',
        authEmail: String(parsed.authEmail || '').trim(),
        autoSync: Boolean(parsed.autoSync)
      };
    } catch (_) {
      return { configText: '', config: null, workspaceId: 'lcl-main', authEmail: '', autoSync: false };
    }
  }

  function saveStoredConfig(cfgObj) {
    try {
      localStorage.setItem(FB_CFG_KEY, JSON.stringify(cfgObj));
    } catch (e) {
      console.error('Lỗi lưu cấu hình Firebase:', e);
    }
  }

  function setStatus(status, message) {
    const badge = document.getElementById('fb-sync-badge');
    const line = document.getElementById('fb-sync-status-line');
    const topText = document.getElementById('sync-status-text');
    if (badge) {
      badge.className = 'px-2.5 py-1 rounded-full font-bold text-[11px] whitespace-nowrap ';
      if (status === 'OK') badge.className += 'bg-emerald-100 text-emerald-800';
      else if (status === 'SYNCING') badge.className += 'bg-blue-100 text-blue-800';
      else if (status === 'OFFLINE') badge.className += 'bg-amber-100 text-amber-800';
      else if (status === 'ERR') badge.className += 'bg-rose-100 text-rose-700';
      else badge.className += 'bg-slate-100 text-slate-600';
      badge.textContent = status === 'OK' ? 'Realtime đang bật ✓'
        : status === 'SYNCING' ? 'Đang kết nối...'
        : status === 'OFFLINE' ? 'Ngoại tuyến (lưu tạm)'
        : status === 'ERR' ? 'Lỗi kết nối'
        : 'Chưa cấu hình';
    }
    if (line && message) {
      const t = new Date().toLocaleTimeString('vi-VN', { hour12: false });
      line.textContent = `[${t}] ${message}`;
    }
    if (topText && (_connected || status === 'OK' || status === 'SYNCING' || status === 'OFFLINE' || status === 'ERR')) {
      topText.textContent = status === 'OK' ? 'Realtime ✓'
        : status === 'SYNCING' ? 'Đang đồng bộ...'
        : status === 'OFFLINE' ? 'Offline (lưu tạm)'
        : status === 'ERR' ? 'Lỗi Firebase'
        : 'Lưu nội bộ';
    }
  }

  function loadScriptOnce(url) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${url}"]`)) return resolve();
      const s = document.createElement('script');
      s.src = url;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Không tải được SDK Firebase: ' + url));
      document.head.appendChild(s);
    });
  }

  function ensureFirebaseSdkLoaded() {
    if (window.firebase && typeof window.firebase.firestore === 'function') {
      return Promise.resolve();
    }
    if (_sdkPromise) return _sdkPromise;
    _sdkPromise = (async () => {
      for (const u of FB_SDK_URLS) {
        await loadScriptOnce(u);
      }
      if (!window.firebase || typeof window.firebase.firestore !== 'function') {
        throw new Error('Firebase SDK không khởi tạo được.');
      }
    })();
    _sdkPromise.catch(() => { _sdkPromise = null; });
    return _sdkPromise;
  }

  function stopListeners() {
    _unsubscribers.forEach(fn => {
      try { if (typeof fn === 'function') fn(); } catch (_) {}
    });
    _unsubscribers = [];
    _bootedCollections.clear();
    _connected = false;
  }

  function getMetaPayload() {
    const meta = {};
    META_KEYS.forEach(k => {
      if (appState && appState[k] !== undefined) meta[k] = appState[k];
    });
    // Chỉ lưu logo nếu nhỏ hơn 180KB (tránh vượt giới hạn 1MB/document của Firestore)
    if (appState?.customLogoDataUrl && String(appState.customLogoDataUrl).length < 180000) {
      meta.customLogoDataUrl = appState.customLogoDataUrl;
    }
    meta._updatedAt = Number(appState?._lastUpdatedAt) || Date.now();
    meta._updatedBy = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'Điện thoại' : 'PC';
    return stripUndefined(meta);
  }

  function getMetaCompareHash(meta) {
    const copy = Object.assign({}, meta);
    delete copy._updatedAt;
    delete copy._updatedBy;
    return quickHash(stableStringify(copy));
  }

  function snapshotLocalHashes() {
    const map = {};
    SYNC_COLLECTIONS.forEach(col => {
      const m = new Map();
      const arr = Array.isArray(appState?.[col]) ? appState[col] : [];
      arr.forEach((rec, idx) => {
        const docId = getRecordDocId(col, rec, idx);
        m.set(docId, quickHash(stableStringify(rec)));
      });
      map[col] = m;
    });
    _lastSyncedMap = map;
    _lastMetaHash = getMetaCompareHash(getMetaPayload());
  }

  function sortCollectionLocally(colName) {
    if (!appState || !Array.isArray(appState[colName])) return;
    if (colName === 'orders' || colName === 'customerPayments' || colName === 'supplierPayments' || colName === 'returns' || colName === 'supplierReturns' || colName === 'financeRecords' || colName === 'quotes' || colName === 'rmaTickets' || colName === 'stocktakeHistory' || colName === 'repairTickets') {
      appState[colName].sort((a, b) => {
        const da = String(a?.date || '');
        const db = String(b?.date || '');
        if (da !== db) return db.localeCompare(da);
        const ta = String(a?.timeStr || a?.importTime || '');
        const tb = String(b?.timeStr || b?.importTime || '');
        if (ta !== tb) return tb.localeCompare(ta);
        return String(b?.id || '').localeCompare(String(a?.id || ''));
      });
    } else if (colName === 'items') {
      appState[colName].sort((a, b) => {
        const da = String(a?.importDate || '');
        const db = String(b?.importDate || '');
        if (da !== db) return db.localeCompare(da);
        return String(b?.id || '').localeCompare(String(a?.id || ''));
      });
    }
  }

  function formatSyncCounts() {
    const o = (appState?.orders || []).length;
    const c = (appState?.customers || []).length;
    const i = (appState?.items || []).length;
    return `Đơn: ${o} • KH/NCC: ${c} • Kho: ${i}`;
  }

  function scheduleUiRefresh() {
    clearTimeout(_renderTimer);
    _renderTimer = setTimeout(() => {
      try {
        if (typeof updateSidebarLogo === 'function') updateSidebarLogo();
        if (typeof updateLowStockNavBadge === 'function') updateLowStockNavBadge();
        if (typeof renderDashboard === 'function') renderDashboard();
        if (typeof renderSalesOrdersTable === 'function') renderSalesOrdersTable();
        if (typeof renderCustomersTable === 'function') renderCustomersTable();
        if (typeof renderSuppliersTable === 'function') renderSuppliersTable();
        if (typeof renderInventory === 'function') renderInventory();
        if (typeof renderAll === 'function') renderAll();
      } catch (e) {
        console.error('Lỗi cập nhật giao diện sau đồng bộ:', e);
      }
    }, 150);
  }

  function persistLocalWithoutEcho() {
    _isApplyingRemote = true;
    window._isApplyingCloudSync = true;
    window._suppressGasAutoPush = true;
    window._suppressFirebaseAutoPush = true;
    try {
      if (typeof saveState === 'function') saveState(true);
    } finally {
      window._suppressFirebaseAutoPush = false;
      window._suppressGasAutoPush = false;
      window._isApplyingCloudSync = false;
      _isApplyingRemote = false;
    }
  }

  function mergeDocIntoLocalArray(colName, docId, data) {
    if (!appState) return;
    if (!Array.isArray(appState[colName])) appState[colName] = [];
    const arr = appState[colName];
    const clean = Object.assign({}, data);
    delete clean._fbSyncedAt;
    delete clean._fbDocId;

    const matchIdx = arr.findIndex((r, i) => getRecordDocId(colName, r, i) === docId);
    if (matchIdx !== -1) arr[matchIdx] = clean;
    else arr.unshift(clean);
  }

  function removeDocFromLocalArray(colName, docId) {
    if (!appState || !Array.isArray(appState[colName])) return;
    const next = appState[colName].filter((r, i) => getRecordDocId(colName, r, i) !== docId);
    appState[colName] = next;
  }

  function startRealtimeListeners(workspaceId) {
    stopListeners();
    if (!_fbDb) return;
    const wsRef = _fbDb.collection('workspaces').doc(workspaceId);
    _connected = true;

    // 1. Lắng nghe meta/state
    const unsubMeta = wsRef.collection('meta').doc('state').onSnapshot((doc) => {
      if (!doc.exists) return;
      const data = doc.data() || {};
      let changed = false;
      META_KEYS.forEach(k => {
        if (data[k] !== undefined && stableStringify(appState?.[k]) !== stableStringify(data[k])) {
          appState[k] = data[k];
          changed = true;
        }
      });
      if (data.customLogoDataUrl && data.customLogoDataUrl !== appState.customLogoDataUrl) {
        appState.customLogoDataUrl = data.customLogoDataUrl;
        changed = true;
        if (typeof updateSidebarLogo === 'function') updateSidebarLogo();
      }
      _lastMetaHash = getMetaCompareHash(getMetaPayload());
      if (changed) {
        persistLocalWithoutEcho();
        scheduleUiRefresh();
      }
    }, (err) => {
      console.error('Firestore meta listener error:', err);
      setStatus('ERR', 'Lỗi quyền đọc Firestore (meta): ' + (err.message || err.code));
    });
    _unsubscribers.push(unsubMeta);

    // 2. Lắng nghe riêng từng bảng dữ liệu theo bản ghi (docChanges)
    SYNC_COLLECTIONS.forEach(col => {
      const unsub = wsRef.collection(col).onSnapshot((snap) => {
        if (!_lastSyncedMap[col]) _lastSyncedMap[col] = new Map();
        const hashMap = _lastSyncedMap[col];
        let localChanged = false;
        const isFirstLoad = !_bootedCollections.has(col);
        _bootedCollections.add(col);

        // Nếu lần đầu kết nối mà cloud còn rỗng thì KHÔNG xóa dữ liệu local đang có!
        if (isFirstLoad && snap.empty) {
          setStatus('OK', `Đã kết nối workspace "${workspaceId}" (Cloud trống — hãy bấm "Đẩy Toàn Bộ Dữ Liệu Lên Cloud" nếu đây là máy chính).`);
          return;
        }

        snap.docChanges().forEach(change => {
          const docId = change.doc.id;
          if (change.type === 'added' || change.type === 'modified') {
            const raw = change.doc.data() || {};
            const clean = Object.assign({}, raw);
            delete clean._fbSyncedAt;
            delete clean._fbDocId;
            const nextHash = quickHash(stableStringify(clean));
            if (hashMap.get(docId) !== nextHash) {
              mergeDocIntoLocalArray(col, docId, clean);
              hashMap.set(docId, nextHash);
              localChanged = true;
            }
          } else if (change.type === 'removed') {
            if (hashMap.has(docId)) {
              removeDocFromLocalArray(col, docId);
              hashMap.delete(docId);
              localChanged = true;
            }
          }
        });

        if (localChanged) {
          sortCollectionLocally(col);
          persistLocalWithoutEcho();
          scheduleUiRefresh();
        }
        if (snap.metadata && snap.metadata.fromCache) {
          setStatus('OFFLINE', `Đang đọc cache tạm (chưa có mạng) • WS: ${workspaceId} • ${formatSyncCounts()}`);
        } else {
          setStatus('OK', `Realtime LIVE ✓ • WS: ${workspaceId} • ${formatSyncCounts()}`);
        }
      }, (err) => {
        console.error(`Firestore listener error (${col}):`, err);
        setStatus('ERR', `Lỗi đồng bộ bảng "${col}": ${err.message || err.code}`);
      });
      _unsubscribers.push(unsub);
    });
  }

  async function commitOpsInChunks(ops, progressCb) {
    // Firestore giới hạn tối đa 500 lệnh mỗi WriteBatch → chia an toàn 400 lệnh/batch
    const CHUNK = 400;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = _fbDb.batch();
      const slice = ops.slice(i, i + CHUNK);
      slice.forEach(op => {
        if (op.type === 'set') batch.set(op.ref, op.data);
        else if (op.type === 'delete') batch.delete(op.ref);
      });
      await batch.commit();
      if (typeof progressCb === 'function') progressCb(Math.min(ops.length, i + slice.length), ops.length);
    }
  }

  function computeDiffOps(workspaceId) {
    const wsRef = _fbDb.collection('workspaces').doc(workspaceId);
    const ops = [];
    let deleteCount = 0;
    const nextHashes = {};

    SYNC_COLLECTIONS.forEach(col => {
      const prevMap = _lastSyncedMap[col] || new Map();
      const currMap = new Map();
      const arr = Array.isArray(appState?.[col]) ? appState[col] : [];

      arr.forEach((rec, idx) => {
        const docId = getRecordDocId(col, rec, idx);
        const clean = stripUndefined(rec);
        const h = quickHash(stableStringify(clean));
        currMap.set(docId, h);
        if (prevMap.get(docId) !== h) {
          ops.push({ type: 'set', ref: wsRef.collection(col).doc(docId), data: clean });
        }
      });

      prevMap.forEach((_, docId) => {
        if (!currMap.has(docId)) {
          deleteCount += 1;
          ops.push({ type: 'delete', ref: wsRef.collection(col).doc(docId) });
        }
      });

      nextHashes[col] = currMap;
    });

    const meta = getMetaPayload();
    const metaHash = getMetaCompareHash(meta);
    if (metaHash !== _lastMetaHash) {
      ops.push({ type: 'set', ref: wsRef.collection('meta').doc('state'), data: meta });
    }

    return { ops, deleteCount, nextHashes, metaHash };
  }

  async function pushDiffNow() {
    if (!_connected || !_fbDb || _isApplyingRemote || _isPushing) return;
    const cfg = getSavedConfig();
    if (!cfg.autoSync) return;
    const { ops, deleteCount, nextHashes, metaHash } = computeDiffOps(cfg.workspaceId);
    if (ops.length === 0) return;

    // Khóa an toàn: tuyệt đối không tự động xóa hàng loạt >20 bản ghi trên Cloud (tránh rủi ro reset/lỗi làm mất data)
    if (deleteCount > 20) {
      setStatus('ERR', `Chặn tự xóa hàng loạt (${deleteCount} bản ghi). Nếu chủ ý ghi đè toàn bộ, hãy dùng nút "Đẩy Toàn Bộ Lên Cloud".`);
      return;
    }

    _isPushing = true;
    try {
      await commitOpsInChunks(ops);
      _lastSyncedMap = nextHashes;
      _lastMetaHash = metaHash;
      setStatus('OK', `Đã đồng bộ tức thì ${ops.length} thay đổi lên Cloud.`);
    } catch (err) {
      console.error('Firebase diff push error:', err);
      setStatus('ERR', 'Lỗi đẩy thay đổi lên Firebase: ' + (err.message || err.code));
    } finally {
      _isPushing = false;
    }
  }

  function waitForAuthRestore(auth, timeoutMs = 2000) {
    return new Promise((resolve) => {
      if (auth.currentUser) return resolve(auth.currentUser);
      let done = false;
      const timer = setTimeout(() => { if (!done) { done = true; resolve(auth.currentUser || null); } }, timeoutMs);
      const unsub = auth.onAuthStateChanged((user) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          if (typeof unsub === 'function') unsub();
          resolve(user || null);
        }
      });
    });
  }

  async function connectInternal(cfg, passwordInput, isManual) {
    if (!cfg.config || !cfg.config.apiKey || !cfg.config.projectId) {
      setStatus('UNCONFIGURED', 'Chưa có cấu hình Firebase hợp lệ (cần apiKey và projectId).');
      return false;
    }
    setStatus('SYNCING', 'Đang tải Firebase SDK & kết nối...');
    await ensureFirebaseSdkLoaded();

    if (!_fbApp) {
      _fbApp = firebase.apps.length ? firebase.apps[0] : firebase.initializeApp(cfg.config);
      _fbAuth = firebase.auth(_fbApp);
      _fbDb = firebase.firestore(_fbApp);
      try {
        await _fbDb.enablePersistence({ synchronizeTabs: true });
      } catch (_) {
        // Bỏ qua nhẹ nhàng nếu trình duyệt/file:// không hỗ trợ cache IndexedDB đa tab
      }
    }

    // Đăng nhập Email/Password nếu người dùng cấu hình (chờ khôi phục phiên đăng nhập trước khi hỏi mật khẩu!)
    if (cfg.authEmail) {
      const currentUser = _fbAuth.currentUser || await waitForAuthRestore(_fbAuth, 2500);
      if (!currentUser || (currentUser.email || '').toLowerCase() !== cfg.authEmail.toLowerCase()) {
        const pwd = passwordInput || (document.getElementById('fb-auth-password')?.value || '');
        if (!pwd) {
          setStatus('ERR', 'Phiên đăng nhập Firebase đã hết — vui lòng nhập mật khẩu Firebase Auth để kết nối lại.');
          if (isManual && typeof showToast === 'function') showToast('Vui lòng nhập mật khẩu tài khoản Firebase!', 'warning');
          return false;
        }
        try {
          await _fbAuth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
        } catch (_) {}
        await _fbAuth.signInWithEmailAndPassword(cfg.authEmail, pwd);
      }
    }

    snapshotLocalHashes();
    startRealtimeListeners(cfg.workspaceId);
    // Nếu vừa kết nối thủ công, dọn bớt mật khẩu trên ô input cho an toàn
    if (isManual) {
      const pwdEl = document.getElementById('fb-auth-password');
      if (pwdEl) pwdEl.value = '';
    }
    return true;
  }

  const LCLFirebaseSync = {
    parseFirebaseConfigInput,
    getSavedConfig,
    computeDiffOps,
    isConnected() { return _connected; },
    sortCollectionLocally,
    _setTestDb(mockDb, wsId) {
      _fbDb = mockDb;
      _connected = true;
      snapshotLocalHashes();
      return wsId;
    },

    onLocalStateSaved() {
      if (!_connected || _isApplyingRemote) return;
      clearTimeout(_pushTimer);
      _pushTimer = setTimeout(() => pushDiffNow(), 250);
    },

    populateForm() {
      const cfg = getSavedConfig();
      const txtEl = document.getElementById('fb-config-textarea');
      const wsEl = document.getElementById('fb-workspace-id');
      const emEl = document.getElementById('fb-auth-email');
      const auEl = document.getElementById('fb-auto-sync');
      if (txtEl && cfg.configText) txtEl.value = cfg.configText;
      if (wsEl) wsEl.value = cfg.workspaceId || 'lcl-main';
      if (emEl) emEl.value = cfg.authEmail || '';
      if (auEl) auEl.checked = Boolean(cfg.autoSync);
      if (!cfg.config) setStatus('UNCONFIGURED', 'Chưa cấu hình — ứng dụng đang lưu hoàn toàn trong máy.');
    },

    async saveAndConnect() {
      const rawText = (document.getElementById('fb-config-textarea')?.value || '').trim();
      const parsed = parseFirebaseConfigInput(rawText);
      if (!parsed) {
        if (typeof showToast === 'function') showToast('Không đọc được firebaseConfig! Hãy dán nguyên đoạn const firebaseConfig = { ... }; từ Firebase Console.', 'error');
        return;
      }
      const workspaceId = String(document.getElementById('fb-workspace-id')?.value || 'lcl-main').trim().replace(/[^a-zA-Z0-9_-]/g, '') || 'lcl-main';
      const authEmail = (document.getElementById('fb-auth-email')?.value || '').trim();
      const pwd = document.getElementById('fb-auth-password')?.value || '';
      const autoSync = document.getElementById('fb-auto-sync')?.checked !== false;

      const cfgObj = { configText: rawText, config: parsed, workspaceId, authEmail, autoSync };
      saveStoredConfig(cfgObj);

      try {
        const ok = await connectInternal(cfgObj, pwd, true);
        if (ok && typeof showToast === 'function') {
          showToast(`Đã kết nối Firebase Firestore Realtime (workspace: ${workspaceId})!`);
        }
      } catch (err) {
        console.error('Firebase connect error:', err);
        setStatus('ERR', 'Không kết nối được Firebase: ' + (err.message || err.code));
        if (typeof showToast === 'function') showToast('Lỗi kết nối Firebase: ' + (err.message || err.code), 'error');
      }
    },

    async pushAllToCloud() {
      if (!_fbDb || !_connected) {
        await this.saveAndConnect();
        if (!_fbDb || !_connected) return;
      }
      const cfg = getSavedConfig();
      const wsRef = _fbDb.collection('workspaces').doc(cfg.workspaceId);
      const ops = [];
      SYNC_COLLECTIONS.forEach(col => {
        const arr = Array.isArray(appState?.[col]) ? appState[col] : [];
        arr.forEach((rec, idx) => {
          const docId = getRecordDocId(col, rec, idx);
          ops.push({ type: 'set', ref: wsRef.collection(col).doc(docId), data: stripUndefined(rec) });
        });
      });
      ops.push({ type: 'set', ref: wsRef.collection('meta').doc('state'), data: getMetaPayload() });

      setStatus('SYNCING', `Đang đẩy ${ops.length} bản ghi lên Firestore...`);
      try {
        await commitOpsInChunks(ops, (done, total) => {
          setStatus('SYNCING', `Đang đẩy dữ liệu: ${done}/${total} bản ghi...`);
        });
        snapshotLocalHashes();
        setStatus('OK', `Đã đẩy ${ops.length} bản ghi lên Cloud (${cfg.config?.projectId || ''} / WS: ${cfg.workspaceId}) • ${formatSyncCounts()}`);
        if (typeof showToast === 'function') showToast(`Đã đẩy thành công ${ops.length} bản ghi (${formatSyncCounts()}) lên Cloud!`);
      } catch (err) {
        console.error('Push all error:', err);
        setStatus('ERR', 'Lỗi đẩy toàn bộ lên Cloud: ' + (err.message || err.code));
        if (typeof showToast === 'function') showToast('Lỗi đẩy dữ liệu lên Cloud: ' + (err.message || err.code), 'error');
      }
    },

    async pullAllFromCloud() {
      if (!_fbDb || !_connected) {
        await this.saveAndConnect();
        if (!_fbDb || !_connected) return;
      }
      const cfg = getSavedConfig();
      const wsRef = _fbDb.collection('workspaces').doc(cfg.workspaceId);
      setStatus('SYNCING', 'Đang tải mới nhất TRỰC TIẾP TỪ MÁY CHỦ Firebase...');
      try {
        // Bắt buộc lấy trực tiếp từ SERVER (không lấy cache cũ trong trình duyệt!)
        const getFresh = async (ref) => {
          try { return await ref.get({ source: 'server' }); }
          catch (e) {
            if (e && (e.code === 'unavailable' || /offline/i.test(String(e.message || '')))) {
              return await ref.get();
            }
            throw e;
          }
        };
        const metaDoc = await getFresh(wsRef.collection('meta').doc('state'));
        if (metaDoc.exists) {
          const md = metaDoc.data() || {};
          META_KEYS.forEach(k => { if (md[k] !== undefined) appState[k] = md[k]; });
          if (md.customLogoDataUrl) appState.customLogoDataUrl = md.customLogoDataUrl;
        }
        let totalDocs = 0;
        for (const col of SYNC_COLLECTIONS) {
          const snap = await getFresh(wsRef.collection(col));
          const list = [];
          snap.forEach(d => {
            const raw = d.data() || {};
            delete raw._fbSyncedAt;
            delete raw._fbDocId;
            list.push(raw);
          });
          appState[col] = list;
          sortCollectionLocally(col);
          totalDocs += list.length;
        }
        snapshotLocalHashes();
        persistLocalWithoutEcho();
        scheduleUiRefresh();
        setStatus('OK', `Đã tải TỪ SERVER ${totalDocs} bản ghi (${cfg.config?.projectId || ''} / WS: ${cfg.workspaceId}) • ${formatSyncCounts()}`);
        if (typeof showToast === 'function') showToast(`Đã tải từ Server ${totalDocs} bản ghi (${formatSyncCounts()})!`);
      } catch (err) {
        console.error('Pull all error:', err);
        setStatus('ERR', 'Lỗi tải dữ liệu từ Cloud: ' + (err.message || err.code));
        if (typeof showToast === 'function') showToast('Lỗi tải dữ liệu: ' + (err.message || err.code), 'error');
      }
    },

    disconnect() {
      stopListeners();
      const cfg = getSavedConfig();
      cfg.autoSync = false;
      saveStoredConfig(cfg);
      const auEl = document.getElementById('fb-auto-sync');
      if (auEl) auEl.checked = false;
      setStatus('UNCONFIGURED', 'Đã ngắt kết nối Firebase (dữ liệu trong máy vẫn giữ nguyên 100%).');
      if (typeof showToast === 'function') showToast('Đã tắt đồng bộ Firebase Firestore.');
    },

    copyRules() {
      const el = document.getElementById('fb-rules-snippet');
      const txt = el ? el.textContent : '';
      if (navigator.clipboard && txt) {
        navigator.clipboard.writeText(txt).then(() => {
          if (typeof showToast === 'function') showToast('Đã copy Firestore Rules!');
        }).catch(() => {});
      }
    }
  };

  window.LCLFirebaseSync = LCLFirebaseSync;

  window.addEventListener('DOMContentLoaded', () => {
    LCLFirebaseSync.populateForm();
    const cfg = getSavedConfig();
    if (cfg.config && cfg.autoSync) {
      // Tự kết nối ngầm khi mở trên GitHub Pages hoặc đã đăng nhập sẵn
      connectInternal(cfg, '', false).catch(err => {
        setStatus('ERR', 'Cần đăng nhập lại Firebase: ' + (err.message || err.code));
      });
    }
  });

  window.addEventListener('online', () => {
    if (_connected) pushDiffNow();
  });
})();
