/* ==================== 18-indexeddb-storage.js ==================== */
/* Tầng lưu trữ an toàn kép: localStorage + IndexedDB Mirror (hàng trăm MB)
 * - Hoàn toàn độc lập, KHÔNG sửa đổi các module lõi 01..17
 * - Tự sao chép full appState sang IndexedDB mỗi lần saveState()
 * - Hiển thị thanh đo dung lượng 5MB localStorage + trạng thái IndexedDB + nhắc sao lưu .JSON
 */
(function () {
  const IDB_NAME = 'lcl_computech_crm_idb_v1';
  const IDB_VERSION = 1;
  const IDB_STORE = 'kv';
  const IDB_KEY = 'appState_mirror';
  const LAST_JSON_KEY = 'lcl_last_json_backup_at';
  const LS_LIMIT_BYTES = 5 * 1024 * 1024; // ~5MB ước tính cho localStorage

  let _dbPromise = null;
  let _mirrorTimer = null;
  let _lastMirrorInfo = { ok: false, ts: 0, sizeBytes: 0, itemCount: 0, orderCount: 0 };

  function openIdb() {
    if (typeof indexedDB === 'undefined') return Promise.reject(new Error('Trình duyệt không hỗ trợ IndexedDB'));
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Không mở được IndexedDB'));
    });
    _dbPromise.catch(() => { _dbPromise = null; });
    return _dbPromise;
  }

  async function writeMirror(stateObj) {
    if (!stateObj || typeof stateObj !== 'object') return false;
    const db = await openIdb();
    const cloned = JSON.parse(JSON.stringify(stateObj));
    const jsonStr = JSON.stringify(cloned);
    const payload = {
      state: cloned,
      savedAt: Date.now(),
      sizeBytes: jsonStr.length,
      itemCount: Array.isArray(cloned.items) ? cloned.items.length : 0,
      orderCount: Array.isArray(cloned.orders) ? cloned.orders.length : 0
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(payload, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Lỗi ghi IndexedDB'));
    });
    _lastMirrorInfo = {
      ok: true,
      ts: payload.savedAt,
      sizeBytes: payload.sizeBytes,
      itemCount: payload.itemCount,
      orderCount: payload.orderCount
    };
    renderStorageMeter();
    return true;
  }

  async function readMirror() {
    const db = await openIdb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('Lỗi đọc IndexedDB'));
    });
  }

  function scheduleMirror() {
    clearTimeout(_mirrorTimer);
    _mirrorTimer = setTimeout(() => {
      if (typeof appState !== 'undefined' && appState) {
        writeMirror(appState).catch(() => {});
      }
    }, 600);
  }

  function getLocalStorageUsageBytes() {
    let total = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        const v = localStorage.getItem(k) || '';
        total += (k.length + v.length) * 2; // UTF-16 ước tính thực tế
      }
    } catch (_) {}
    return total;
  }

  function formatMB(bytes) {
    return (Math.max(0, bytes) / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function getDaysSinceLastJsonBackup() {
    const raw = Number(localStorage.getItem(LAST_JSON_KEY) || 0);
    if (!raw) return null;
    return Math.floor((Date.now() - raw) / (1000 * 60 * 60 * 24));
  }

  function formatKB(bytes) {
    const kb = Math.max(0, bytes) / 1024;
    return kb >= 1024 ? (kb / 1024).toFixed(2) + ' MB' : kb.toFixed(0) + ' KB';
  }

  function getStorageBreakdown() {
    const rows = [];
    if (typeof appState !== 'undefined' && appState) {
      const keys = ['items', 'orders', 'customers', 'dailySnapshots', 'auditLogs', 'financeRecords', 'customerPayments', 'supplierPayments', 'returns', 'supplierReturns', 'quotes', 'rmaTickets', 'customLogoDataUrl'];
      let accounted = 0;
      keys.forEach(k => {
        if (appState[k] === undefined || appState[k] === null) return;
        const b = JSON.stringify(appState[k]).length * 2;
        accounted += b;
        if (b >= 4096) rows.push({ key: k, bytes: b });
      });
      const totalStateB = JSON.stringify(appState).length * 2;
      if (totalStateB > accounted + 4096) rows.push({ key: 'khác', bytes: totalStateB - accounted });
    }
    rows.sort((a, b) => b.bytes - a.bytes);
    return rows;
  }

  function renderStorageMeter() {
    const host = document.getElementById('lcl-storage-meter-box');
    if (!host) return;
    const used = getLocalStorageUsageBytes();
    const pct = Math.min(100, Math.round((used / LS_LIMIT_BYTES) * 100));
    const barColor = pct >= 80 ? 'bg-rose-600' : pct >= 60 ? 'bg-amber-500' : 'bg-emerald-600';
    const daysBak = getDaysSinceLastJsonBackup();
    const bakBadge = daysBak === null
      ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] whitespace-nowrap">Chưa ghi nhận tải .JSON gần đây</span>'
      : daysBak > 3
        ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[10px] whitespace-nowrap">Đã ${daysBak} ngày chưa tải .JSON!</span>`
        : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] whitespace-nowrap">Đã sao lưu .JSON (${daysBak === 0 ? 'hôm nay' : daysBak + ' ngày trước'})</span>`;

    const idbStatus = _lastMirrorInfo.ok
      ? `<span class="text-emerald-700 font-bold"><i class="fa-solid fa-database mr-1"></i>IndexedDB: Đã mirror ${_lastMirrorInfo.itemCount} SP • ${_lastMirrorInfo.orderCount} đơn (${formatMB(_lastMirrorInfo.sizeBytes)})</span>`
      : '<span class="text-slate-500"><i class="fa-solid fa-database mr-1"></i>IndexedDB: Sẵn sàng bảo vệ bộ nhớ</span>';

    const breakdownHtml = getStorageBreakdown()
      .slice(0, 6)
      .map(r => `<span class="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[10px] whitespace-nowrap">${r.key}: <strong>${formatKB(r.bytes)}</strong></span>`)
      .join(' ');

    host.innerHTML = `
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <span class="font-bold text-slate-700">Dung lượng localStorage (UTF-16): <strong class="${pct >= 80 ? 'text-rose-600' : 'text-slate-900'}">${formatMB(used)} / 5.00 MB (${pct}%)</strong></span>
          ${bakBadge}
        </div>
        <div class="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
          <div class="${barColor} h-full rounded-full transition-all" style="width:${pct}%"></div>
        </div>
        ${breakdownHtml ? `<div class="flex flex-wrap gap-1">${breakdownHtml}</div>` : ''}
        <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          ${idbStatus}
          <div class="flex flex-wrap items-center gap-3">
            <button type="button" onclick="LCLIdbStorage.compactLocalStorageNow()" class="text-emerald-700 hover:underline font-extrabold">Tối ưu nhẹ localStorage</button>
            <button type="button" onclick="LCLIdbStorage.restoreFromMirror()" class="text-indigo-700 hover:underline font-bold">Khôi phục từ IndexedDB</button>
          </div>
        </div>
      </div>
    `;
  }

  function injectMeterContainer() {
    if (document.getElementById('lcl-storage-meter-box')) return;
    const btn = document.querySelector('#tab-settings button[onclick*="openDataIntegrityModal"]');
    const card = btn ? btn.closest('.bg-white') : null;
    if (!card) return;
    const box = document.createElement('div');
    box.id = 'lcl-storage-meter-box';
    box.className = 'mt-2 pt-3 border-t border-slate-100';
    card.appendChild(box);
    renderStorageMeter();
  }

  // Bọc an toàn saveState (không thay đổi hành vi gốc)
  if (typeof window.saveState === 'function' && !window.saveState._idbWrapped) {
    const _origSave = window.saveState;
    const wrappedSave = function () {
      const res = _origSave.apply(this, arguments);
      scheduleMirror();
      return res;
    };
    wrappedSave._idbWrapped = true;
    window.saveState = wrappedSave;
  }

  // Bọc exportBackupJson để ghi nhận ngày tải file .JSON gần nhất
  if (typeof window.exportBackupJson === 'function' && !window.exportBackupJson._bakTrackWrapped) {
    const _origExport = window.exportBackupJson;
    const wrappedExport = function () {
      const res = _origExport.apply(this, arguments);
      try { localStorage.setItem(LAST_JSON_KEY, String(Date.now())); } catch (_) {}
      setTimeout(renderStorageMeter, 100);
      return res;
    };
    wrappedExport._bakTrackWrapped = true;
    window.exportBackupJson = wrappedExport;
  }

  window.LCLIdbStorage = {
    writeMirror,
    readMirror,
    renderStorageMeter,
    getLocalStorageUsageBytes,
    getDaysSinceLastJsonBackup,
    getStorageBreakdown,
    async compactLocalStorageNow() {
      const before = getLocalStorageUsageBytes();
      try {
        // 1. Đảm bảo đã lưu đầy đủ bản chụp dailySnapshots sang IndexedDB trước khi dọn khỏi localStorage
        if (typeof appState !== 'undefined' && appState) {
          await writeMirror(appState).catch(() => {});
          if (typeof saveState === 'function') saveState(true);
        }
      } catch (_) {}
      const after = getLocalStorageUsageBytes();
      renderStorageMeter();
      if (typeof showToast === 'function') {
        showToast(`Đã tối ưu localStorage: ${formatMB(before)} → ${formatMB(after)} (bản chụp dailySnapshots vẫn giữ an toàn trong IndexedDB)!`);
      }
      return { before, after };
    },
    async restoreFromMirror() {
      try {
        const rec = await readMirror();
        if (!rec || !rec.state || !Array.isArray(rec.state.items)) {
          if (typeof showToast === 'function') showToast('Chưa có bản mirror hợp lệ trong IndexedDB!', 'warning');
          return;
        }
        const ok = () => {
          appState = rec.state;
          if (typeof saveState === 'function') saveState(true);
          if (typeof renderAll === 'function') renderAll();
          if (typeof showToast === 'function') showToast(`Đã khôi phục ${rec.itemCount} SP & ${rec.orderCount} đơn từ IndexedDB!`);
        };
        if (typeof openDeleteConfirmModal === 'function') {
          openDeleteConfirmModal(
            'Khôi Phục Từ Bản Mirror IndexedDB?',
            `Khôi phục dữ liệu (${rec.itemCount} SP, ${rec.orderCount} đơn hàng) được mirror gần nhất lúc <strong>${new Date(rec.savedAt).toLocaleString('vi-VN')}</strong>?`,
            ok
          );
        } else {
          ok();
        }
      } catch (e) {
        if (typeof showToast === 'function') showToast('Lỗi đọc IndexedDB: ' + (e.message || e), 'error');
      }
    }
  };

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      injectMeterContainer();
      if (typeof appState !== 'undefined' && appState) {
        readMirror().then(rec => {
          if (rec) {
            _lastMirrorInfo = { ok: true, ts: rec.savedAt, sizeBytes: rec.sizeBytes || 0, itemCount: rec.itemCount || 0, orderCount: rec.orderCount || 0 };
            // Khôi phục lại danh sách bản chụp dailySnapshots từ IndexedDB (vì localStorage đã bỏ bớt để chống tràn 5MB)
            if ((!Array.isArray(appState.dailySnapshots) || appState.dailySnapshots.length === 0) && Array.isArray(rec.state?.dailySnapshots) && rec.state.dailySnapshots.length > 0) {
              appState.dailySnapshots = rec.state.dailySnapshots;
            }
          }
          // Tự tạo mirror lần đầu & dọn nhẹ localStorage ngay khi mở app
          writeMirror(appState).catch(() => {});
          if (typeof saveState === 'function' && getLocalStorageUsageBytes() > 4 * 1024 * 1024) {
            saveState(true);
          }
          renderStorageMeter();
        }).catch(() => renderStorageMeter());
      }
    }, 350);
  });
})();
