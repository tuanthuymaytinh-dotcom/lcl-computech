/* ==================== 16-integrity-sku-stocktake.js ==================== */
/* Visual Data Integrity modal, SKU Catalog & Min Stock, Stocktake & Balance */
    (function () {
      function normModelName(name) {
        return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
      }

      window.findSkuCatalogEntry = function (sku, name) {
        if (!appState || !Array.isArray(appState.skuCatalog)) return null;
        const s = String(sku || '').trim().toUpperCase();
        if (s) {
          const bySku = appState.skuCatalog.find(x => String(x.sku || '').trim().toUpperCase() === s);
          if (bySku) return bySku;
        }
        const n = normModelName(name);
        if (n) {
          return appState.skuCatalog.find(x => normModelName(x.name) === n) || null;
        }
        return null;
      };

      window.upsertSkuCatalogEntry = function (entry) {
        if (!appState) return;
        if (!Array.isArray(appState.skuCatalog)) appState.skuCatalog = [];
        const nKey = normModelName(entry.name);
        const sKey = String(entry.sku || '').trim().toUpperCase();
        const existingIdx = appState.skuCatalog.findIndex(x =>
          (sKey && String(x.sku || '').trim().toUpperCase() === sKey) || (nKey && normModelName(x.name) === nKey)
        );
        const merged = {
          sku: sKey,
          barcode: String(entry.barcode || '').trim(),
          name: String(entry.name || '').trim(),
          category: String(entry.category || 'Khác').trim(),
          sellPrice: Math.max(0, Number(entry.sellPrice) || 0),
          dealerPrice: Math.max(0, Number(entry.dealerPrice) || 0),
          minStock: Math.max(0, parseInt(entry.minStock, 10) || 0),
          suppWarrantyMonths: Number(entry.suppWarrantyMonths) || 0,
          custWarrantyMonths: Number(entry.custWarrantyMonths) || 0,
          updatedAt: Date.now()
        };
        if (existingIdx !== -1) {
          appState.skuCatalog[existingIdx] = Object.assign({}, appState.skuCatalog[existingIdx], merged);
        } else {
          appState.skuCatalog.unshift(merged);
        }
      };

      function buildSkuPrefixFromCategory(cat) {
        const s = String(cat || 'SP').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
        return (s.slice(0, 3) || 'SP').padEnd(3, 'X');
      }

      function getCombinedSkuModels() {
        const map = new Map();
        (appState?.skuCatalog || []).forEach(c => {
          const k = normModelName(c.name) || String(c.sku || '').toUpperCase();
          if (!k) return;
          map.set(k, {
            key: k,
            sku: String(c.sku || '').trim().toUpperCase(),
            barcode: String(c.barcode || '').trim(),
            name: c.name || c.sku,
            category: c.category || 'Khác',
            sellPrice: Number(c.sellPrice) || 0,
            dealerPrice: Number(c.dealerPrice) || 0,
            minStock: Number(c.minStock) || 0,
            availQty: 0,
            totalQty: 0
          });
        });
        (appState?.items || []).forEach(it => {
          const k = normModelName(it.name);
          if (!k) return;
          if (!map.has(k)) {
            map.set(k, {
              key: k,
              sku: '',
              barcode: '',
              name: it.name,
              category: it.category || 'Khác',
              sellPrice: Number(it.sellPrice) || 0,
              dealerPrice: 0,
              minStock: 0,
              availQty: 0,
              totalQty: 0
            });
          }
          const m = map.get(k);
          m.totalQty += 1;
          if (it.status === 'AVAILABLE') m.availQty += 1;
          if (!m.sku && it.sku) m.sku = String(it.sku).trim().toUpperCase();
          if (!m.barcode && it.barcode) m.barcode = String(it.barcode).trim();
          if (!m.dealerPrice && Number(it.dealerPrice) > 0) m.dealerPrice = Number(it.dealerPrice);
          if (!m.minStock && Number(it.minStock) > 0) m.minStock = Number(it.minStock);
          if (!m.sellPrice && Number(it.sellPrice) > 0) m.sellPrice = Number(it.sellPrice);
        });
        return Array.from(map.values()).sort((a, b) => {
          const aLow = (a.minStock > 0 && a.availQty <= a.minStock) ? 0 : 1;
          const bLow = (b.minStock > 0 && b.availQty <= b.minStock) ? 0 : 1;
          if (aLow !== bLow) return aLow - bLow;
          return a.name.localeCompare(b.name, 'vi');
        });
      }

      window.openSkuCatalogModal = function () {
        if (typeof openModal === 'function') openModal('modal-sku-catalog');
        renderSkuCatalogRows();
      };

      window.renderSkuCatalogRows = function () {
        const tbody = document.getElementById('sku-cat-tbody');
        const badge = document.getElementById('sku-cat-summary-badge');
        if (!tbody) return;
        const q = (document.getElementById('sku-cat-search')?.value || '').trim().toLowerCase();
        const mode = document.getElementById('sku-cat-filter')?.value || 'ALL';
        const all = getCombinedSkuModels();
        const filtered = all.filter(m => {
          if (mode === 'LOW' && !(m.minStock > 0 ? m.availQty <= m.minStock : m.availQty === 0)) return false;
          if (mode === 'MISSING_SKU' && m.sku) return false;
          if (!q) return true;
          return `${m.name} ${m.sku} ${m.barcode} ${m.category}`.toLowerCase().includes(q);
        });
        window._skuCatalogRendered = filtered;
        const lowCount = all.filter(m => m.minStock > 0 && m.availQty <= m.minStock).length;
        const missingCount = all.filter(m => !m.sku).length;
        if (badge) badge.textContent = `${filtered.length}/${all.length} mã • ${lowCount} sắp hết • ${missingCount} thiếu SKU`;
        tbody.innerHTML = filtered.length === 0
          ? '<tr><td colspan="8" class="py-10 text-center text-slate-400">Không có mặt hàng phù hợp bộ lọc.</td></tr>'
          : filtered.map((m, idx) => {
            const isOut = m.availQty === 0;
            const isLow = m.minStock > 0 && m.availQty <= m.minStock && !isOut;
            const stBadge = isOut
              ? '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 font-bold text-[10px] whitespace-nowrap">Hết hàng</span>'
              : (isLow
                ? '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px] whitespace-nowrap">Sắp hết</span>'
                : '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px] whitespace-nowrap">Đủ hàng</span>');
            return `
              <tr class="hover:bg-blue-50/30">
                <td class="py-2 px-3">
                  <input id="sku-row-code-${idx}" type="text" value="${escapeHtml(m.sku)}" placeholder="SKU-..." class="w-full px-2 py-1 rounded-lg border border-blue-200 bg-white font-mono-code font-bold text-blue-800 uppercase text-[11px]">
                </td>
                <td class="py-2 px-2.5">
                  <input id="sku-row-bar-${idx}" type="text" value="${escapeHtml(m.barcode)}" placeholder="Barcode..." class="w-full px-2 py-1 rounded-lg border border-slate-200 bg-white font-mono-code text-[11px]">
                </td>
                <td class="py-2 px-3">
                  <div class="font-bold text-slate-900 leading-snug">${escapeHtml(m.name)}</div>
                  <div class="text-[10px] text-slate-500">${escapeHtml(m.category)} • Tổng từng nhập: ${m.totalQty}</div>
                </td>
                <td class="py-2 px-2 text-center whitespace-nowrap">
                  <div class="font-extrabold ${isOut ? 'text-rose-600' : (isLow ? 'text-amber-700' : 'text-slate-900')}">${m.availQty} SP</div>
                  ${stBadge}
                </td>
                <td class="py-2 px-2 text-center">
                  <input id="sku-row-min-${idx}" type="number" min="0" value="${m.minStock}" class="w-16 px-1.5 py-1 rounded-lg border border-amber-200 bg-white font-bold text-amber-800 text-center text-[11px]">
                </td>
                <td class="py-2 px-2.5 text-right">
                  <input id="sku-row-sell-${idx}" type="text" value="${formatDots(m.sellPrice)}" oninput="formatMoneyInput(this)" class="w-24 px-2 py-1 rounded-lg border border-slate-200 bg-white font-bold text-red-600 text-right text-[11px]">
                </td>
                <td class="py-2 px-2.5 text-right">
                  <input id="sku-row-dealer-${idx}" type="text" value="${formatDots(m.dealerPrice)}" oninput="formatMoneyInput(this)" class="w-24 px-2 py-1 rounded-lg border border-indigo-200 bg-white font-bold text-indigo-700 text-right text-[11px]">
                </td>
                <td class="py-2 px-3 text-right whitespace-nowrap space-x-1">
                  <button type="button" onclick="saveSkuCatalogRow(${idx})" title="Lưu & áp dụng cho mọi SP cùng tên" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[10px]">Lưu</button>
                  <button type="button" onclick="openImportFromSku(${idx})" title="Nhập thêm hàng theo mẫu này" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]">+ Nhập</button>
                </td>
              </tr>`;
          }).join('');
      };

      window.saveSkuCatalogRow = function (idx) {
        const m = (window._skuCatalogRendered || [])[idx];
        if (!m) return;
        const sku = (document.getElementById('sku-row-code-' + idx)?.value || '').trim().toUpperCase();
        const barcode = (document.getElementById('sku-row-bar-' + idx)?.value || '').trim();
        const minStock = Math.max(0, parseInt(document.getElementById('sku-row-min-' + idx)?.value, 10) || 0);
        const sellPrice = Math.max(0, parseMoney(document.getElementById('sku-row-sell-' + idx)?.value));
        const dealerPrice = Math.max(0, parseMoney(document.getElementById('sku-row-dealer-' + idx)?.value));

        upsertSkuCatalogEntry({ sku, barcode, name: m.name, category: m.category, sellPrice, dealerPrice, minStock });
        let updatedUnits = 0;
        const targetKey = normModelName(m.name);
        (appState.items || []).forEach(it => {
          if (normModelName(it.name) === targetKey) {
            it.sku = sku;
            it.barcode = barcode;
            it.minStock = minStock;
            it.dealerPrice = dealerPrice;
            updatedUnits += 1;
          }
        });
        saveState();
        renderSkuCatalogRows();
        if (typeof showToast === 'function') showToast(`Đã lưu SKU "${sku || m.name}" & đồng bộ cho ${updatedUnits} SP trong kho!`);
      };

      window.autoGenerateMissingSkus = function () {
        const all = getCombinedSkuModels();
        const used = new Set(all.map(m => m.sku).filter(Boolean));
        const counters = {};
        let generated = 0;
        all.forEach(m => {
          if (m.sku) return;
          const pref = buildSkuPrefixFromCategory(m.category);
          counters[pref] = counters[pref] || 0;
          let candidate = '';
          do {
            counters[pref] += 1;
            candidate = `SKU-${pref}-${String(counters[pref]).padStart(3, '0')}`;
          } while (used.has(candidate));
          used.add(candidate);
          upsertSkuCatalogEntry({
            sku: candidate,
            barcode: m.barcode,
            name: m.name,
            category: m.category,
            sellPrice: m.sellPrice,
            dealerPrice: m.dealerPrice,
            minStock: m.minStock
          });
          const targetKey = normModelName(m.name);
          (appState.items || []).forEach(it => {
            if (normModelName(it.name) === targetKey && !it.sku) it.sku = candidate;
          });
          generated += 1;
        });
        if (generated === 0) {
          if (typeof showToast === 'function') showToast('Tất cả mặt hàng đều đã có mã SKU!', 'info');
          return;
        }
        saveState();
        renderSkuCatalogRows();
        if (typeof showToast === 'function') showToast(`Đã tự sinh mã SKU cho ${generated} mặt hàng!`);
      };

      window.openImportFromSku = function (idx) {
        const m = (window._skuCatalogRendered || [])[idx];
        if (!m) return;
        closeModal('modal-sku-catalog');
        if (typeof openItemModalWithTemplate === 'function') openItemModalWithTemplate(m.name);
        else if (typeof openItemModal === 'function') openItemModal(null);
        setTimeout(() => {
          if (document.getElementById('item-name') && !document.getElementById('item-name').value) document.getElementById('item-name').value = m.name;
          if (document.getElementById('item-sku')) document.getElementById('item-sku').value = m.sku || '';
          if (document.getElementById('item-barcode')) document.getElementById('item-barcode').value = m.barcode || '';
          if (document.getElementById('item-dealer-price')) document.getElementById('item-dealer-price').value = formatDots(m.dealerPrice || 0);
          if (document.getElementById('item-min-stock')) document.getElementById('item-min-stock').value = m.minStock || 0;
          if (document.getElementById('item-sell-price') && m.sellPrice > 0) document.getElementById('item-sell-price').value = formatDots(m.sellPrice);
        }, 50);
      };

      window.openStocktakeModal = function () {
        const catSel = document.getElementById('stocktake-cat-filter');
        if (catSel) {
          const cats = Array.from(new Set((appState?.items || []).map(i => i.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'vi'));
          catSel.innerHTML = '<option value="ALL">Tất cả danh mục</option>' + cats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        }
        const searchEl = document.getElementById('stocktake-search');
        const reasonEl = document.getElementById('stocktake-reason');
        if (searchEl) searchEl.value = '';
        if (reasonEl) reasonEl.value = '';
        window._stocktakeDraftCounts = {};
        if (typeof openModal === 'function') openModal('modal-stocktake');
        window.renderStocktakeRows();
      };

      window.renderStocktakeRows = function () {
        const tbody = document.getElementById('stocktake-tbody');
        const summaryEl = document.getElementById('stocktake-summary-lbl');
        if (!tbody) return;
        const cat = document.getElementById('stocktake-cat-filter')?.value || 'ALL';
        const q = (document.getElementById('stocktake-search')?.value || '').trim().toLowerCase();
        const grpMap = new Map();
        (appState?.items || []).filter(it => it.status === 'AVAILABLE').forEach(it => {
          if (cat !== 'ALL' && it.category !== cat) return;
          const k = normModelName(it.name);
          if (!grpMap.has(k)) {
            grpMap.set(k, { key: k, name: it.name, category: it.category || 'Khác', sample: it, units: [] });
          }
          grpMap.get(k).units.push(it);
        });
        const rows = Array.from(grpMap.values())
          .filter(g => !q || `${g.name} ${g.sample.sku || ''} ${g.category}`.toLowerCase().includes(q))
          .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
        window._stocktakeRows = rows;
        window._stocktakeDraftCounts = window._stocktakeDraftCounts || {};
        tbody.innerHTML = rows.length === 0
          ? '<tr><td colspan="4" class="py-8 text-center text-slate-400">Không có sản phẩm sẵn bán để kiểm kê.</td></tr>'
          : rows.map((g, idx) => {
            const sysQty = g.units.length;
            const realQty = (window._stocktakeDraftCounts[g.key] !== undefined) ? window._stocktakeDraftCounts[g.key] : sysQty;
            const diff = realQty - sysQty;
            const diffHtml = diff === 0
              ? '<span class="text-slate-400 font-semibold">Khớp (0)</span>'
              : (diff > 0
                ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">Thừa +${diff}</span>`
                : `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold">Thiếu ${diff}</span>`);
            return `
              <tr class="hover:bg-amber-50/30">
                <td class="py-2 px-3">
                  <div class="font-bold text-slate-900">${escapeHtml(g.name)}</div>
                  <div class="text-[10px] text-slate-500">${escapeHtml(g.category)}${g.sample.sku ? ' • ' + escapeHtml(g.sample.sku) : ''}</div>
                </td>
                <td class="py-2 px-3 text-center font-extrabold text-slate-800">${sysQty}</td>
                <td class="py-2 px-3 text-center">
                  <input type="number" min="0" value="${realQty}" oninput="window.onStocktakeQtyInput(${idx}, this.value)" class="w-20 px-2 py-1 rounded-lg border border-amber-300 bg-white font-extrabold text-center text-amber-900">
                </td>
                <td id="st-diff-${idx}" class="py-2 px-3 text-center">${diffHtml}</td>
              </tr>`;
          }).join('');
        window.updateStocktakeSummaryLbl();
      };

      window.onStocktakeQtyInput = function (idx, rawVal) {
        const g = (window._stocktakeRows || [])[idx];
        if (!g) return;
        const sysQty = g.units.length;
        const nextQty = Math.max(0, parseInt(rawVal, 10) || 0);
        window._stocktakeDraftCounts = window._stocktakeDraftCounts || {};
        window._stocktakeDraftCounts[g.key] = nextQty;
        const d = nextQty - sysQty;
        const el = document.getElementById('st-diff-' + idx);
        if (el) {
          el.innerHTML = d === 0
            ? '<span class="text-slate-400 font-semibold">Khớp (0)</span>'
            : (d > 0
              ? `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold">Thừa +${d}</span>`
              : `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-extrabold">Thiếu ${d}</span>`);
        }
        window.updateStocktakeSummaryLbl();
      };

      window.updateStocktakeSummaryLbl = function () {
        const el = document.getElementById('stocktake-summary-lbl');
        if (!el) return;
        const rows = window._stocktakeRows || [];
        const counts = window._stocktakeDraftCounts || {};
        let changed = 0, plus = 0, minus = 0;
        rows.forEach(g => {
          const r = counts[g.key] !== undefined ? counts[g.key] : g.units.length;
          const d = r - g.units.length;
          if (d !== 0) {
            changed += 1;
            if (d > 0) plus += d;
            else minus += Math.abs(d);
          }
        });
        el.innerHTML = changed === 0
          ? 'Chưa có chênh lệch cần cân bằng.'
          : `Phát hiện <strong class="text-amber-700">${changed} mặt hàng lệch</strong> (<span class="text-emerald-700">+${plus} thừa</span>, <span class="text-rose-600">-${minus} thiếu</span>).`;
      };

      window.applyStocktakeBalance = function () {
        const reason = (document.getElementById('stocktake-reason')?.value || '').trim();
        if (!reason) {
          if (typeof showToast === 'function') showToast('Vui lòng nhập lý do kiểm kê / cân bằng kho!', 'error');
          document.getElementById('stocktake-reason')?.focus();
          return;
        }
        const rows = window._stocktakeRows || [];
        const counts = window._stocktakeDraftCounts || {};
        const diffs = rows.map(g => ({
          g,
          sysQty: g.units.length,
          realQty: counts[g.key] !== undefined ? counts[g.key] : g.units.length
        })).filter(x => x.realQty !== x.sysQty);

        if (diffs.length === 0) {
          if (typeof showToast === 'function') showToast('Tất cả sản phẩm đã khớp tồn hệ thống, không cần cân bằng!', 'info');
          return;
        }

        if (typeof ensureAutoDailySnapshot === 'function') ensureAutoDailySnapshot('PRE_STOCKTAKE');
        const todayStr = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
        const batchId = generateUniqueId('KK', appState.stocktakeHistory || []);
        const details = [];

        diffs.forEach(({ g, sysQty, realQty }) => {
          const delta = realQty - sysQty;
          if (delta > 0) {
            const s = g.sample;
            for (let k = 0; k < delta; k++) {
              appState.items.unshift({
                id: generateUniqueId('SP-KK', appState.items),
                category: s.category || 'Khác',
                name: s.name,
                sku: s.sku || '',
                barcode: s.barcode || '',
                serial: '',
                condition: s.condition || 'Đẹp 98%',
                importDate: todayStr,
                supplierInvoiceDate: todayStr,
                importBatchCode: batchId,
                supplierId: null,
                importPrice: Number(s.importPrice) || 0,
                importPaidAmount: Number(s.importPrice) || 0,
                importPaid: true,
                sellPrice: Number(s.sellPrice) || 0,
                dealerPrice: Number(s.dealerPrice) || 0,
                minStock: Number(s.minStock) || 0,
                suppWarrantyMonths: Number(s.suppWarrantyMonths) || 0,
                custWarrantyMonths: Number(s.custWarrantyMonths) || 12,
                status: 'AVAILABLE',
                customerId: null, orderId: null, soldDate: null,
                specsText: s.specsText || `Cân bằng kiểm kê thừa (${batchId}: ${reason})`,
                upgrades: []
              });
            }
          } else {
            const toRemove = Math.abs(delta);
            const sortedUnits = [...g.units].sort((a, b) => (a.serial ? 1 : 0) - (b.serial ? 1 : 0) || (a.importDate || '').localeCompare(b.importDate || ''));
            sortedUnits.slice(0, toRemove).forEach(u => {
              u.status = 'ADJUSTED_OUT';
              u.stocktakeBatchId = batchId;
              u.stocktakeReason = reason;
              u.stocktakeDate = todayStr;
            });
          }
          details.push({ name: g.name, before: sysQty, after: realQty, delta });
        });

        if (!Array.isArray(appState.stocktakeHistory)) appState.stocktakeHistory = [];
        appState.stocktakeHistory.unshift({ id: batchId, date: todayStr, reason, items: details });
        if (typeof appendAuditLog === 'function') {
          appendAuditLog('Cân bằng kiểm kê kho', batchId, `${diffs.length} mã lệch • Lý do: ${reason}`);
        }
        saveState();
        closeModal('modal-stocktake');
        if (typeof renderInventory === 'function') renderInventory();
        if (typeof renderDashboard === 'function') renderDashboard();
        if (typeof showToast === 'function') showToast(`Đã cân bằng kiểm kê (${batchId}) cho ${diffs.length} mặt hàng & lưu bản chụp an toàn trước đó!`);
      };

      window.openDataIntegrityModal = function () {
        const rep = typeof window.runDataIntegrityCheck === 'function' ? window.runDataIntegrityCheck() : null;
        const body = document.getElementById('integrity-ui-body');
        if (!body || !rep) return;

        const rowCheck = (label, arr, okText, warnText) => {
          const isOk = arr.length === 0;
          return `
            <div class="p-3 rounded-xl border ${isOk ? 'bg-emerald-50/70 border-emerald-200' : 'bg-rose-50 border-rose-200'} flex items-start justify-between gap-3">
              <div class="min-w-0">
                <div class="font-bold ${isOk ? 'text-emerald-900' : 'text-rose-900'}">
                  <i class="fa-solid ${isOk ? 'fa-circle-check text-emerald-600' : 'fa-triangle-exclamation text-rose-600'} mr-1.5"></i>${label}
                </div>
                ${isOk
                  ? `<div class="text-[11px] text-emerald-700 mt-0.5">${okText}</div>`
                  : `<div class="text-[11px] text-rose-700 mt-0.5 break-all">${warnText}: <strong>${escapeHtml(arr.slice(0, 8).join(', '))}${arr.length > 8 ? ` (+${arr.length - 8})` : ''}</strong></div>`}
              </div>
              <span class="px-2 py-0.5 rounded-full font-extrabold text-[10px] whitespace-nowrap shrink-0 ${isOk ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}">${isOk ? 'CHUẨN' : arr.length + ' LỖI'}</span>
            </div>`;
        };

        const totalFmt = (v) => (typeof formatSensitiveVND === 'function' ? formatSensitiveVND(v) : formatVND(v));
        const syncPaused = (document.getElementById('sync-status-text')?.textContent || '').includes('Tạm dừng');

        body.innerHTML = `
          <div class="p-3.5 rounded-2xl ${rep.ok ? 'bg-emerald-600' : 'bg-rose-600'} text-white flex items-center justify-between gap-3">
            <div>
              <div class="font-extrabold text-sm">${rep.ok ? '✅ Dữ liệu đang KHỚP & KHỎE MẠNH 100%!' : '⚠️ Phát hiện một số cảnh báo cần kiểm tra!'}</div>
              <div class="text-[11px] text-white/90 mt-0.5">Tổng ${rep.totalItemsAll} bản ghi kho • ${rep.totalOrders} phiếu xuất bán</div>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-white/20 font-extrabold text-[11px] whitespace-nowrap">${rep.ok ? 'AN TOÀN' : 'CẦN XEM'}</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div class="p-3 rounded-xl bg-blue-50 border border-blue-200">
              <div class="text-[10px] font-bold text-blue-800 uppercase">Tồn Kho Sẵn Bán</div>
              <div class="text-base font-black text-blue-950 mt-0.5">${rep.inventoryAvailableQty} SP</div>
              <div class="text-[11px] font-semibold text-blue-700">Giá vốn: ${totalFmt(rep.inventoryAvailableValue)}</div>
            </div>
            <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
              <div class="text-[10px] font-bold text-emerald-800 uppercase">Công Nợ KH Phải Thu</div>
              <div class="text-base font-black text-emerald-950 mt-0.5">${formatVND(rep.totalCustomerReceivableDebt)}</div>
              <div class="text-[11px] text-emerald-700">Tổng dư nợ khách hàng</div>
            </div>
            <div class="p-3 rounded-xl bg-amber-50 border border-amber-200">
              <div class="text-[10px] font-bold text-amber-800 uppercase">Công Nợ NCC Phải Trả</div>
              <div class="text-base font-black text-amber-950 mt-0.5">${totalFmt(rep.totalSupplierPayableDebt)}</div>
              <div class="text-[11px] text-amber-700">Tổng dư nợ nhà cung cấp</div>
            </div>
          </div>

          <div class="space-y-2">
            ${rowCheck('Mã đơn xuất bán (PX-)', rep.duplicateOrderIds, 'Không có mã đơn bị trùng.', 'Trùng mã đơn')}
            ${rowCheck('Mã sản phẩm (SP-)', rep.duplicateItemIds, 'Không có mã SP bị trùng.', 'Trùng mã SP')}
            ${rowCheck('Mã đối tác (KH / NCC)', rep.duplicateCustomerIds, 'Không có mã đối tác bị trùng.', 'Trùng mã đối tác')}
            ${rowCheck('Serial trùng trong kho sẵn bán', rep.duplicateAvailableSerials, 'Không có serial bị trùng.', 'Serial trùng')}
            ${rowCheck('Sản phẩm Đã bán trỏ đúng đơn gốc', rep.orphanSoldItems, 'Tất cả SP đã bán đều liên kết đúng đơn hàng.', 'SP mồ côi đơn')}
            ${rowCheck('Phiếu thu nợ KH liên kết đơn hợp lệ', rep.orphanCustomerPayments, 'Tất cả phiếu thu nợ đều khớp đơn hàng.', 'Phiếu thu trỏ đơn không tồn tại')}
          </div>

          ${syncPaused ? `<div class="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-[11px]">
            <strong><i class="fa-solid fa-cloud-slash mr-1"></i> Lưu ý đồng bộ Drive:</strong> Hệ thống đã <strong>tự tạm dừng</strong> đồng bộ Google Apps Script vì URL đang lỗi 404 hoặc bị chặn CORS khi mở file nội bộ — dữ liệu của bạn vẫn lưu an toàn trong máy. Bạn có thể kiểm tra lại hoặc xóa URL Drive ở mục <strong>4. Đồng Bộ Đám Mây</strong> bên dưới.
          </div>` : ''}
        `;

        if (typeof openModal === 'function') openModal('modal-integrity-check-ui');
      };
    })();
