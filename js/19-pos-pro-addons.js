/* ==================== 19-pos-pro-addons.js ==================== */
/* Tiện ích bán hàng & công nợ chuẩn KiotViet / Tendoo (module hoàn toàn độc lập, KHÔNG sửa 03/05/07):
 * 1. Chuyển đổi Bảng giá Lẻ / Giá Thợ (Đại lý) trong giỏ hàng (dùng dealerPrice từ SKU Catalog)
 * 2. Tách thanh toán đa kênh (Tiền mặt + Chuyển khoản cùng 1 đơn)
 * 3. Modal thêm Dịch vụ / Công thợ gọn đẹp (thay thế prompt() mặc định của Chrome)
 * 4. Nút Copy tin nhắn Nhắc nợ lịch sự gửi Zalo (kèm VietQR / MB Bank) trong hồ sơ nợ KH
 * 5. Thanh cảnh báo nhanh trên Dashboard (Hàng dưới định mức Min Stock & Đối tác quá hạn)
 */
(function () {
  window._activeSalePriceTier = 'RETAIL'; // 'RETAIL' | 'DEALER'

  function normName(n) {
    return String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  function lookupDealerPriceForCartLine(c) {
    if (!c || c.isService) return 0;
    const inv = (appState?.items || []).find(i => i.id === c.itemId);
    if (inv && Number(inv.dealerPrice) > 0) return Number(inv.dealerPrice);
    const skuRec = typeof findSkuCatalogEntry === 'function' ? findSkuCatalogEntry(inv?.sku, c.name) : null;
    if (skuRec && Number(skuRec.dealerPrice) > 0) return Number(skuRec.dealerPrice);
    const sameName = (appState?.items || []).find(i => normName(i.name) === normName(c.name) && Number(i.dealerPrice) > 0);
    return sameName ? Number(sameName.dealerPrice) : 0;
  }

  // ---- 1. BẢNG GIÁ LẺ / GIÁ THỢ ----
  window.setSalesPriceTier = function (tier) {
    const nextTier = tier === 'DEALER' ? 'DEALER' : 'RETAIL';
    window._activeSalePriceTier = nextTier;
    const btnR = document.getElementById('lcl-tier-retail-btn');
    const btnD = document.getElementById('lcl-tier-dealer-btn');
    if (btnR && btnD) {
      btnR.className = nextTier === 'RETAIL'
        ? 'px-2.5 py-1 rounded-lg bg-slate-900 text-white font-extrabold text-[11px] whitespace-nowrap'
        : 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-600 font-bold text-[11px] whitespace-nowrap';
      btnD.className = nextTier === 'DEALER'
        ? 'px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-extrabold text-[11px] whitespace-nowrap'
        : 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-indigo-700 font-bold text-[11px] whitespace-nowrap';
    }
    if (!Array.isArray(salesCart) || salesCart.length === 0) return;

    let changed = 0;
    salesCart.forEach(c => {
      if (c.isService) return;
      if (c._retailPriceBackup === undefined) c._retailPriceBackup = Number(c.price) || 0;
      if (nextTier === 'DEALER') {
        const dp = lookupDealerPriceForCartLine(c);
        if (dp > 0) { c.price = dp; changed += 1; }
      } else {
        c.price = c._retailPriceBackup;
        changed += 1;
      }
    });
    if (typeof renderSalesCart === 'function') renderSalesCart();
    if (typeof showToast === 'function') {
      if (nextTier === 'DEALER') {
        showToast(changed > 0 ? `Đã áp dụng Giá Thợ / Đại lý cho ${changed} dòng trong giỏ!` : 'Chưa có SP nào trong giỏ thiết lập "Giá thợ / ĐL" (thiết lập trong Kho → Danh Mục SKU).', changed > 0 ? 'success' : 'warning');
      } else {
        showToast('Đã chuyển về Giá Bán Lẻ chuẩn.');
      }
    }
  };

  // ---- 2. TÁCH THANH TOÁN ĐA KÊNH (TIỀN MẶT + CHUYỂN KHOẢN) ----
  window.toggleSplitPayPanel = function () {
    const p = document.getElementById('lcl-split-pay-panel');
    if (p) p.classList.toggle('hidden');
  };

  window.applySplitPayCalculation = function () {
    const cash = typeof parseMoney === 'function' ? parseMoney(document.getElementById('lcl-split-cash')?.value) : 0;
    const bank = typeof parseMoney === 'function' ? parseMoney(document.getElementById('lcl-split-bank')?.value) : 0;
    const total = cash + bank;
    const paidEl = document.getElementById('sale-paid-input');
    if (paidEl && typeof formatDots === 'function') paidEl.value = formatDots(total);
    if (typeof recalcSalesCartTotals === 'function') recalcSalesCartTotals(false);

    const noteEl = document.getElementById('sale-note-input');
    if (noteEl && total > 0) {
      const parts = [];
      if (cash > 0) parts.push(`TM: ${formatDots(cash)}đ`);
      if (bank > 0) parts.push(`CK: ${formatDots(bank)}đ`);
      const tag = `[${parts.join(' + ')}]`;
      const cleaned = (noteEl.value || '').replace(/\[TM:[^\]]*\]|\[CK:[^\]]*\]/g, '').trim();
      noteEl.value = cleaned ? `${tag} ${cleaned}` : tag;
    }
  };

  function injectSalesProTools() {
    const cartEl = document.getElementById('sales-cart-items');
    if (cartEl && !document.getElementById('lcl-price-tier-bar')) {
      const bar = document.createElement('div');
      bar.id = 'lcl-price-tier-bar';
      bar.className = 'flex flex-wrap items-center justify-between gap-2 pb-1 text-[11px]';
      bar.innerHTML = `
        <div class="inline-flex items-center gap-1.5">
          <span class="font-bold text-slate-600"><i class="fa-solid fa-tags text-indigo-600 mr-1"></i>Bảng giá:</span>
          <button id="lcl-tier-retail-btn" type="button" onclick="setSalesPriceTier('RETAIL')" class="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-extrabold text-[11px] whitespace-nowrap">Giá Lẻ</button>
          <button id="lcl-tier-dealer-btn" type="button" onclick="setSalesPriceTier('DEALER')" class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-indigo-700 font-bold text-[11px] whitespace-nowrap">Giá Thợ / ĐL</button>
        </div>
        <span class="text-[10px] text-slate-400">Lấy từ Danh Mục SKU</span>
      `;
      cartEl.parentNode.insertBefore(bar, cartEl);
    }

    const paidInput = document.getElementById('sale-paid-input');
    if (paidInput && !document.getElementById('lcl-split-pay-panel')) {
      const grid = paidInput.closest('.grid');
      if (grid) {
        const wrap = document.createElement('div');
        wrap.className = 'space-y-1.5';
        wrap.innerHTML = `
          <div class="flex justify-end">
            <button type="button" onclick="toggleSplitPayPanel()" class="text-[10px] font-bold text-indigo-700 hover:underline">
              <i class="fa-solid fa-coins mr-1"></i> Tách Tiền mặt + Chuyển khoản
            </button>
          </div>
          <div id="lcl-split-pay-panel" class="hidden p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 grid grid-cols-2 gap-2">
            <div>
              <label class="block text-[10px] font-bold text-indigo-900 mb-0.5">Tiền mặt (₫)</label>
              <input id="lcl-split-cash" type="text" value="0" oninput="formatMoneyInput(this); applySplitPayCalculation()" class="w-full px-2 py-1 rounded-lg border border-indigo-300 bg-white font-bold text-right text-[11px]">
            </div>
            <div>
              <label class="block text-[10px] font-bold text-indigo-900 mb-0.5">Chuyển khoản (₫)</label>
              <input id="lcl-split-bank" type="text" value="0" oninput="formatMoneyInput(this); applySplitPayCalculation()" class="w-full px-2 py-1 rounded-lg border border-indigo-300 bg-white font-bold text-right text-[11px]">
            </div>
          </div>
        `;
        grid.parentNode.insertBefore(wrap, grid.nextSibling);
      }
    }
  }

  // ---- 3. MODAL THÊM DỊCH VỤ / CÔNG THỢ ĐẸP (THAY prompt() CHROME) ----
  function ensureServiceModal() {
    if (document.getElementById('modal-add-service-pro')) return;
    const modal = document.createElement('div');
    modal.id = 'modal-add-service-pro';
    modal.className = 'app-modal fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs hidden items-center justify-center p-3 sm:p-4';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
        <div class="px-5 py-3.5 bg-gradient-to-r from-emerald-700 to-teal-800 text-white flex items-center justify-between">
          <div>
            <h3 class="font-extrabold text-sm"><i class="fa-solid fa-screwdriver-wrench mr-1.5"></i>Thêm Dịch Vụ / Công Thợ</h3>
            <p class="text-[11px] text-emerald-100">Không trừ tồn kho • Giá vốn = 0 đ</p>
          </div>
          <button type="button" onclick="closeModal('modal-add-service-pro')" class="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="p-4 space-y-3">
          <div class="flex flex-wrap gap-1.5">
            ${['Đổ mực máy in laser|100000', 'Thay trống / gạt mực|180000', 'Cài Win + Office|150000', 'Vệ sinh & tra keo laptop|150000', 'Công lắp đặt tận nơi|200000']
              .map(x => {
                const [lbl, p] = x.split('|');
                return `<button type="button" onclick="pickQuickServicePreset('${lbl}', ${p})" class="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 font-bold text-[10px]">${lbl}</button>`;
              }).join('')}
          </div>
          <div>
            <label class="block font-bold text-slate-700 mb-1">Tên dịch vụ / công thợ *</label>
            <input id="svc-pro-name" type="text" placeholder="VD: Đổ mực máy in laser" class="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold">
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block font-bold text-slate-700 mb-1">Số lượng</label>
              <input id="svc-pro-qty" type="number" min="1" value="1" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-extrabold text-center">
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-slate-700 mb-1">Đơn giá (₫) *</label>
              <input id="svc-pro-price" type="text" value="100.000" oninput="formatMoneyInput(this)" class="w-full px-3 py-2 rounded-xl border border-emerald-300 font-extrabold text-emerald-700 text-right">
            </div>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <div>
              <label class="block font-bold text-slate-700 mb-1">BH (tháng)</label>
              <input id="svc-pro-warranty" type="number" min="0" value="0" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold">
            </div>
            <div class="col-span-2">
              <label class="block font-bold text-slate-700 mb-1">Ghi chú</label>
              <input id="svc-pro-note" type="text" value="Dịch vụ / Công thợ (không trừ kho)" class="w-full px-3 py-2 rounded-xl border border-slate-200">
            </div>
          </div>
        </div>
        <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onclick="closeModal('modal-add-service-pro')" class="px-4 py-2 rounded-xl bg-slate-200 font-bold">Hủy</button>
          <button type="button" onclick="confirmAddServicePro()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold"><i class="fa-solid fa-plus mr-1"></i> Thêm Vào Đơn</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
  }

  window.pickQuickServicePreset = function (name, price) {
    if (document.getElementById('svc-pro-name')) document.getElementById('svc-pro-name').value = name;
    if (document.getElementById('svc-pro-price')) document.getElementById('svc-pro-price').value = formatDots(price);
  };

  window.confirmAddServicePro = function () {
    const name = (document.getElementById('svc-pro-name')?.value || '').trim();
    if (!name) {
      if (typeof showToast === 'function') showToast('Vui lòng nhập tên dịch vụ / công thợ!', 'error');
      return;
    }
    const qty = Math.max(1, parseInt(document.getElementById('svc-pro-qty')?.value, 10) || 1);
    const price = typeof parseMoney === 'function' ? parseMoney(document.getElementById('svc-pro-price')?.value) : 0;
    const warrantyMonths = Math.max(0, parseInt(document.getElementById('svc-pro-warranty')?.value, 10) || 0);
    const note = (document.getElementById('svc-pro-note')?.value || '').trim() || 'Dịch vụ / Công thợ (không trừ kho)';
    if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) {
      salesCart.push({
        itemId: typeof generateUniqueId === 'function' ? generateUniqueId('SVC') : ('SVC-' + Date.now()),
        name, serial: 'DICH-VU', qty, maxQty: 9999,
        price, importPrice: 0, warrantyMonths, isService: true, note
      });
      if (typeof closeModal === 'function') closeModal('modal-add-service-pro');
      if (typeof renderSalesCart === 'function') renderSalesCart();
      if (typeof showToast === 'function') showToast(`Đã thêm dịch vụ "${name}" (SL: ${qty}) vào đơn!`);
    }
  };

  window.openAddServiceLineModalV95 = function () {
    ensureServiceModal();
    if (document.getElementById('svc-pro-name')) document.getElementById('svc-pro-name').value = '';
    if (document.getElementById('svc-pro-qty')) document.getElementById('svc-pro-qty').value = '1';
    if (document.getElementById('svc-pro-price')) document.getElementById('svc-pro-price').value = '100.000';
    if (document.getElementById('svc-pro-warranty')) document.getElementById('svc-pro-warranty').value = '0';
    if (typeof openModal === 'function') openModal('modal-add-service-pro');
    setTimeout(() => document.getElementById('svc-pro-name')?.focus(), 80);
  };

  // ---- 4. COPY TIN NHẮN NHẮC NỢ ZALO TRONG HỒ SƠ KH ----
  window.copyZaloDebtReminder = function (partnerId) {
    const p = (appState?.customers || []).find(c => c.id === partnerId);
    if (!p || typeof getPartnerLedgerStats !== 'function') return;
    const st = getPartnerLedgerStats(p);
    if (st.receivableDebt <= 0) {
      if (typeof showToast === 'function') showToast('Khách hàng này hiện không còn dư nợ!', 'info');
      return;
    }
    const due = (appState?.partnerDueDates || {})[p.id] || '';
    const dueLine = due ? `\n• Hẹn thanh toán: ${typeof formatDate === 'function' ? formatDate(due) : due}` : '';
    const bankLine = typeof COMPANY_INFO !== 'undefined'
      ? `\n\nThông tin chuyển khoản:\n• Ngân hàng: ${COMPANY_INFO.bankName}\n• Số TK: ${COMPANY_INFO.bankAccount}\n• Chủ TK: ${COMPANY_INFO.bankOwner}`
      : '';
    const msg = `Dạ em chào anh/chị ${p.name} ạ!\nBên em (${typeof COMPANY_INFO !== 'undefined' ? COMPANY_INFO.brandName : 'LCL COMPUTECH'}) xin phép gửi lại thông báo đối chiếu công nợ hiện tại:\n• Tổng công nợ còn lại: ${formatVND(st.receivableDebt)}${dueLine}${bankLine}\n\nAnh/chị kiểm tra giúp em, có cần đối chiếu chi tiết hóa đơn nào em gửi ngay ạ. Em cảm ơn anh/chị!`;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(msg).then(() => {
        if (typeof showToast === 'function') showToast('Đã copy tin nhắn nhắc nợ Zalo — dán gửi khách ngay!');
      }).catch(() => {});
    }
  };

  const _origOpenDebt = window.openCustomerDebtModal;
  if (typeof _origOpenDebt === 'function' && !_origOpenDebt._zaloWrapped) {
    const wrapped = function (partnerId) {
      const res = _origOpenDebt.apply(this, arguments);
      setTimeout(() => {
        const box = document.getElementById('debt-modal-content');
        const p = (appState?.customers || []).find(c => c.id === partnerId);
        if (!box || !p || box.querySelector('#btn-copy-zalo-debt')) return;
        const st = typeof getPartnerLedgerStats === 'function' ? getPartnerLedgerStats(p) : { receivableDebt: 0 };
        if (st.receivableDebt <= 0) return;
        const printBtn = box.querySelector('button[onclick*="printPartnerDebtStatement"]');
        if (printBtn && printBtn.parentElement) {
          const btn = document.createElement('button');
          btn.id = 'btn-copy-zalo-debt';
          btn.type = 'button';
          btn.className = 'px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-extrabold text-[11px] shadow-2xs';
          btn.innerHTML = '<i class="fa-regular fa-comment-dots mr-1"></i> Copy Nhắc Nợ Zalo';
          btn.onclick = () => window.copyZaloDebtReminder(partnerId);
          printBtn.parentElement.appendChild(btn);
        }
      }, 20);
      return res;
    };
    wrapped._zaloWrapped = true;
    window.openCustomerDebtModal = wrapped;
  }

  // ---- 5. THANH CẢNH BÁO NHANH TRÊN DASHBOARD (MIN STOCK & QUÁ HẠN NỢ) ----
  window.renderDashboardProAlerts = function () {
    const tab = document.getElementById('tab-dashboard');
    if (!tab || !appState) return;
    let strip = document.getElementById('lcl-dashboard-alerts-strip');
    if (!strip) {
      strip = document.createElement('div');
      strip.id = 'lcl-dashboard-alerts-strip';
      strip.className = 'flex flex-wrap items-center gap-2 text-[11px]';
      const header = tab.firstElementChild;
      if (header && header.nextSibling) tab.insertBefore(strip, header.nextSibling);
      else tab.appendChild(strip);
    }

    // Đếm mặt hàng dưới định mức Min Stock
    const byName = new Map();
    (appState.items || []).forEach(it => {
      const k = normName(it.name);
      if (!byName.has(k)) byName.set(k, { avail: 0, min: 0 });
      const g = byName.get(k);
      if (it.status === 'AVAILABLE') g.avail += 1;
      if (Number(it.minStock) > g.min) g.min = Number(it.minStock);
    });
    (appState.skuCatalog || []).forEach(s => {
      const k = normName(s.name);
      if (!byName.has(k)) byName.set(k, { avail: 0, min: 0 });
      if (Number(s.minStock) > 0) byName.get(k).min = Number(s.minStock);
    });
    let lowSkuCount = 0;
    byName.forEach(g => { if (g.min > 0 && g.avail <= g.min) lowSkuCount += 1; });

    // Đếm đối tác quá hạn thanh toán
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    const dueMap = appState.partnerDueDates || {};
    let overdueCust = 0, overdueSupp = 0;
    if (typeof getPartnerLedgerStats === 'function') {
      (appState.customers || []).forEach(p => {
        const d = dueMap[p.id];
        if (!d || d >= today) return;
        const st = getPartnerLedgerStats(p);
        if (st.receivableDebt > 0) overdueCust += 1;
        if (st.payableDebt > 0) overdueSupp += 1;
      });
    }

    const pills = [];
    if (lowSkuCount > 0) {
      pills.push(`<button type="button" onclick="openSkuCatalogModal(); setTimeout(()=>{ const f=document.getElementById('sku-cat-filter'); if(f){f.value='LOW'; renderSkuCatalogRows();} }, 40);" class="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 font-extrabold inline-flex items-center gap-1.5"><i class="fa-solid fa-boxes-stacked"></i> ${lowSkuCount} mã dưới tồn tối thiểu (Min)</button>`);
    }
    if (overdueCust > 0) {
      pills.push(`<button type="button" onclick="switchTab('customers')" class="px-3 py-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 border border-rose-300 text-rose-800 font-extrabold inline-flex items-center gap-1.5"><i class="fa-solid fa-user-clock"></i> ${overdueCust} khách hàng quá hạn nợ</button>`);
    }
    if (overdueSupp > 0) {
      pills.push(`<button type="button" onclick="switchTab('suppliers')" class="px-3 py-1.5 rounded-xl bg-orange-100 hover:bg-orange-200 border border-orange-300 text-orange-900 font-extrabold inline-flex items-center gap-1.5"><i class="fa-solid fa-truck-fast"></i> ${overdueSupp} NCC quá hạn thanh toán</button>`);
    }
    pills.push(`<button type="button" onclick="openDataIntegrityModal()" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 font-bold inline-flex items-center gap-1.5"><i class="fa-solid fa-shield-check"></i> Kiểm tra sức khỏe dữ liệu</button>`);

    strip.innerHTML = pills.join('');
  };

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      injectSalesProTools();
      window.renderDashboardProAlerts();
    }, 400);
  });

  if (typeof window.renderDashboard === 'function' && !window.renderDashboard._proAlertsWrapped) {
    const _origDash = window.renderDashboard;
    const wrapped = function () {
      const res = _origDash.apply(this, arguments);
      window.renderDashboardProAlerts();
      return res;
    };
    wrapped._proAlertsWrapped = true;
    window.renderDashboard = wrapped;
  }

  if (typeof window.switchTab === 'function' && !window.switchTab._posProWrapped) {
    const _origSwitch = window.switchTab;
    const wrapped = function (tabId) {
      const res = _origSwitch.apply(this, arguments);
      if (tabId === 'sales') setTimeout(injectSalesProTools, 30);
      if (tabId === 'dashboard') setTimeout(() => window.renderDashboardProAlerts(), 30);
      return res;
    };
    wrapped._posProWrapped = true;
    window.switchTab = wrapped;
  }
})();
