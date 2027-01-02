/* ==================== 20-repair-tickets.js ==================== */
/* Quản lý Dịch Vụ & Sửa Chữa (Tự Làm Tiền Công + Gửi Thợ Ngoài) — Độc lập 100%, đồng bộ Firebase Realtime
 * - Hỗ trợ 2 loại:
 *   1) IN_HOUSE   : Tự làm / Tiền công thuần (Cài Win, Đổ mực máy in, Sửa máy in, Vệ sinh laptop...) -> Giá vốn thợ = 0đ
 *   2) OUTSOURCED : Gửi thợ ngoài (Sửa bản lề, Sửa main, Sửa nguồn, Hàn chân sạc, Ép cáp...) -> Theo dõi thợ, nợ thợ, ngày hẹn trả
 * - Tự đồng bộ 1–1 sang Sổ Thu / Chi (financeRecords) theo id cố định PT-SC-... / PC-SC-... (KHÔNG ghi trùng!)
 * - Tự tính & hiển thị Báo Cáo Doanh Thu Tổng, Doanh Thu Dịch Vụ, Lãi Gộp & Lợi Nhuận Ròng theo Ngày / Tuần / Tháng / Năm
 * - In Biên Nhận / Phiếu Tiếp Nhận & Bảo Hành Sửa Chữa (A5 / K80)
 */
(function () {
  const INCOME_CAT = 'Thu dịch vụ sửa chữa';
  const VENDOR_EXP_CAT = 'Chi thuê thợ sửa ngoài';
  const REPAIR_DRAFT_KEY = 'lcl_repair_ticket_draft_v1';
  const REPAIR_DRAFT_FIELDS = ['rep-job-type','rep-date','rep-status','rep-cust-name','rep-cust-phone','rep-due-date','rep-issue','rep-device','rep-serial','rep-accessories','rep-device-pass','rep-warranty','rep-cust-price','rep-cust-paid','rep-cust-fund','rep-vendor-name','rep-vendor-cost','rep-vendor-paid','rep-vendor-fund','rep-note'];

  function readRepairDraft() {
    try { const raw = localStorage.getItem(REPAIR_DRAFT_KEY); return raw ? JSON.parse(raw) : null; } catch (_) { return null; }
  }
  function saveRepairDraft() {
    if (window._editingRepairId) return;
    const data = {};
    let hasContent = false;
    REPAIR_DRAFT_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (el) data[id] = el.value;
    });
    if ((data['rep-cust-name'] || '').trim() || (data['rep-issue'] || '').trim() || (data['rep-device'] || '').trim() || (data['rep-note'] || '').trim() || (pMoney(data['rep-cust-price']) > 0) || (pMoney(data['rep-vendor-cost']) > 0)) {
      hasContent = true;
    }
    if (!hasContent) return;
    const now = new Date();
    data._savedAt = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    try { localStorage.setItem(REPAIR_DRAFT_KEY, JSON.stringify(data)); } catch (_) {}
    renderRepairDraftBanner();
  }
  function clearRepairDraft(resetUi = false) {
    try { localStorage.removeItem(REPAIR_DRAFT_KEY); } catch (_) {}
    renderRepairDraftBanner();
    if (resetUi && !window._editingRepairId) {
      document.getElementById('rep-job-type').value = 'IN_HOUSE';
      document.getElementById('rep-date').value = todayStr();
      document.getElementById('rep-status').value = 'RECEIVED';
      ['rep-cust-name','rep-cust-phone','rep-due-date','rep-issue','rep-device','rep-serial','rep-accessories','rep-device-pass','rep-vendor-name','rep-note'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
      document.getElementById('rep-warranty').value = '1';
      ['rep-cust-price','rep-cust-paid','rep-vendor-cost','rep-vendor-paid'].forEach(id => { const el = document.getElementById(id); if (el) el.value = '0'; });
      window.toggleRepairOutsourcedFields();
      if (typeof showToast === 'function') showToast('Đã xóa bản nháp phiếu sửa chữa!');
    }
  }
  function renderRepairDraftBanner() {
    const bar = document.getElementById('rep-draft-banner');
    if (!bar) return;
    const d = readRepairDraft();
    if (!d || window._editingRepairId) { bar.classList.add('hidden'); return; }
    bar.classList.remove('hidden');
    bar.innerHTML = `<span><i class="fa-solid fa-floppy-disk mr-1"></i>Đã tự lưu nháp phiếu đang làm dở (lúc <strong>${esc(d._savedAt || '')}</strong>) — bạn cứ chuyển tab khác thoải mái!</span><button type="button" onclick="clearRepairTicketDraft(true)" class="px-2 py-0.5 rounded bg-rose-100 hover:bg-rose-200 text-rose-700 font-extrabold text-[10px]">Xóa nháp</button>`;
  }
  window.saveRepairTicketDraft = saveRepairDraft;
  window.clearRepairTicketDraft = clearRepairDraft;
  const STATUS_META = {
    RECEIVED:  { label: 'Mới nhận',          cls: 'bg-sky-100 text-sky-800' },
    SENT_OUT:  { label: 'Đang gửi thợ ngoài', cls: 'bg-amber-100 text-amber-800' },
    READY:     { label: 'Đã xong • Chờ giao', cls: 'bg-indigo-100 text-indigo-800' },
    DONE:      { label: 'Đã giao • Hoàn tất', cls: 'bg-emerald-100 text-emerald-800' },
    CANCELLED: { label: 'Trả máy / Hủy',     cls: 'bg-slate-200 text-slate-600' }
  };
  const JOB_PRESETS = [
    { label: 'Cài Windows + Office', mode: 'IN_HOUSE', price: 150000, vendor: 0, warranty: 0 },
    { label: 'Đổ mực máy in laser', mode: 'IN_HOUSE', price: 100000, vendor: 0, warranty: 0 },
    { label: 'Thay trống / gạt máy in', mode: 'IN_HOUSE', price: 180000, vendor: 0, warranty: 1 },
    { label: 'Sửa máy in (kẹt giấy / nguồn)', mode: 'IN_HOUSE', price: 250000, vendor: 0, warranty: 1 },
    { label: 'Vệ sinh & tra keo laptop', mode: 'IN_HOUSE', price: 150000, vendor: 0, warranty: 1 },
    { label: 'Sửa bản lề laptop', mode: 'OUTSOURCED', price: 450000, vendor: 250000, warranty: 3 },
    { label: 'Sửa mainboard laptop', mode: 'OUTSOURCED', price: 900000, vendor: 550000, warranty: 3 },
    { label: 'Sửa nguồn laptop / PC', mode: 'OUTSOURCED', price: 500000, vendor: 300000, warranty: 3 },
    { label: 'Hàn chân sạc / cổng USB', mode: 'OUTSOURCED', price: 350000, vendor: 180000, warranty: 3 }
  ];

  window._repairReportPeriod = 'MONTH'; // 'DAY' | 'WEEK' | 'MONTH' | 'YEAR' | 'ALL'
  window._editingRepairId = null;

  function safeArr(v) { return Array.isArray(v) ? v : []; }
  function esc(v) {
    return typeof escapeHtml === 'function' ? escapeHtml(v) : String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtVnd(n) { return typeof formatVND === 'function' ? formatVND(n) : (Number(n) || 0).toLocaleString('vi-VN') + ' ₫'; }
  function fmtSens(n) { return typeof formatSensitiveVND === 'function' ? formatSensitiveVND(n) : fmtVnd(n); }
  function fmtDots(n) { return typeof formatDots === 'function' ? formatDots(n) : String(Number(n) || 0); }
  function pMoney(v) { return typeof parseMoney === 'function' ? parseMoney(v) : (Number(String(v || '').replace(/\D/g, '')) || 0); }
  function todayStr() { return typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10); }
  function fmtDate(d) { return typeof formatDate === 'function' ? formatDate(d) : String(d || '—'); }

  function ensureRepairArray() {
    if (!appState) return [];
    if (!Array.isArray(appState.repairTickets)) appState.repairTickets = [];
    return appState.repairTickets;
  }

  // ---- BỘ LỌC KHOẢNG THỜI GIAN (NGÀY / TUẦN / THÁNG / NĂM / TẤT CẢ) ----
  function isDateInPeriod(dateStr, period) {
    if (!period || period === 'ALL') return true;
    const d = String(dateStr || '').slice(0, 10);
    if (!d) return false;
    const now = todayStr();
    if (period === 'DAY') return d === now;
    if (period === 'MONTH') return d.slice(0, 7) === now.slice(0, 7);
    if (period === 'YEAR') return d.slice(0, 4) === now.slice(0, 4);
    if (period === 'WEEK') {
      const dt = new Date(d + 'T00:00:00');
      const nt = new Date(now + 'T00:00:00');
      if (isNaN(dt.getTime()) || isNaN(nt.getTime())) return false;
      const dayOfWeek = (nt.getDay() + 6) % 7; // Monday = 0
      const start = new Date(nt);
      start.setDate(nt.getDate() - dayOfWeek);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return dt >= start && dt <= end;
    }
    return true;
  }

  function isServiceCategoryLabel(cat) {
    const s = String(cat || '').toLowerCase();
    return s.includes('dịch vụ') || s.includes('sửa chữa') || s.includes('cài win') || s.includes('đổ mực') || s.includes('vệ sinh');
  }

  // ---- TÍNH TOÁN HỢP NHẤT: DOANH THU TỔNG + DỊCH VỤ + LÃI GỘP + LÃI RÒNG (CHỐNG TRÙNG LẶP 100%) ----
  window.computeUnifiedServiceAndSalesPnL = function (period = 'MONTH') {
    const orders = safeArr(appState?.orders).filter(o => isDateInPeriod(o.date, period));
    const repairs = safeArr(appState?.repairTickets).filter(r => r.status !== 'CANCELLED' && isDateInPeriod(r.date, period));
    const fin = safeArr(appState?.financeRecords).filter(f => isDateInPeriod(f.date, period));
    const items = safeArr(appState?.items);

    let salesGoodsRev = 0;
    let orderServiceRev = 0;
    let goodsCost = 0;

    orders.forEach(o => {
      const oItems = safeArr(o.items);
      const disc = Math.max(0, Number(o.discount) || 0);
      let lineGoodsSum = 0;
      let lineSvcSum = 0;
      oItems.forEach(oi => {
        const p = Number(oi.price) || 0;
        const isSvc = Boolean(oi.isService || oi.serial === 'DICH-VU' || String(oi.itemId || '').startsWith('SVC-'));
        if (isSvc) {
          lineSvcSum += p;
        } else {
          lineGoodsSum += p;
          const inv = items.find(i => i.id === oi.itemId);
          const cost = inv ? (typeof getItemTotalCost === 'function' ? getItemTotalCost(inv) : (Number(inv.importPrice) || 0)) : 0;
          goodsCost += cost;
        }
      });
      const rawTotal = lineGoodsSum + lineSvcSum;
      if (rawTotal > 0) {
        const goodsRatio = lineGoodsSum / rawTotal;
        const discGoods = Math.round(disc * goodsRatio);
        const discSvc = disc - discGoods;
        salesGoodsRev += Math.max(0, lineGoodsSum - discGoods);
        orderServiceRev += Math.max(0, lineSvcSum - discSvc);
      } else {
        salesGoodsRev += Math.max(0, Number(o.total) || 0);
      }
    });

    // Dịch vụ từ Phiếu Sửa Chữa (repairTickets) — tính theo giá trị ghi nhận (cả đã thu & khách còn nợ!)
    let repairInHouseRev = 0;
    let repairOutsourcedRev = 0;
    let repairOutsourcedCost = 0;
    let repairCustDebt = 0;
    let repairVendorDebt = 0;
    let repairCollected = 0;
    let repairVendorPaid = 0;

    repairs.forEach(r => {
      const cp = Math.max(0, Number(r.custPrice) || 0);
      const cPaid = Math.min(cp, Math.max(0, Number(r.custPaidAmount) || 0));
      const vc = r.jobType === 'OUTSOURCED' ? Math.max(0, Number(r.vendorCost) || 0) : 0;
      const vPaid = Math.min(vc, Math.max(0, Number(r.vendorPaidAmount) || 0));
      if (r.jobType === 'OUTSOURCED') {
        repairOutsourcedRev += cp;
        repairOutsourcedCost += vc;
      } else {
        repairInHouseRev += cp;
      }
      repairCollected += cPaid;
      repairVendorPaid += vPaid;
      repairCustDebt += Math.max(0, cp - cPaid);
      repairVendorDebt += Math.max(0, vc - vPaid);
    });

    // Các phiếu Thu dịch vụ nhập tay cũ trong Sổ Thu/Chi (LOẠI TRỪ các phiếu có linkedRepairId để KHÔNG tính trùng!)
    let manualServiceRev = 0;
    let otherIncome = 0;
    let operatingExpenses = 0;
    let manualVendorExp = 0;

    fin.forEach(f => {
      if (f.linkedRepairId) return; // đã tính từ repairTickets ở trên!
      const amt = Math.max(0, Number(f.amount) || 0);
      if (f.type === 'INCOME') {
        if (isServiceCategoryLabel(f.category)) manualServiceRev += amt;
        else otherIncome += amt;
      } else if (f.type === 'EXPENSE') {
        if (String(f.category || '').trim() === VENDOR_EXP_CAT) manualVendorExp += amt;
        else operatingExpenses += amt;
      }
    });

    const totalServiceRev = orderServiceRev + repairInHouseRev + repairOutsourcedRev + manualServiceRev;
    const totalServiceCost = repairOutsourcedCost + manualVendorExp;
    const totalCombinedRev = salesGoodsRev + totalServiceRev;
    const goodsGrossProfit = salesGoodsRev - goodsCost;
    const serviceGrossProfit = totalServiceRev - totalServiceCost;
    const grossProfitTotal = goodsGrossProfit + serviceGrossProfit;
    const netProfit = grossProfitTotal + otherIncome - operatingExpenses;

    return {
      period,
      orderCount: orders.length,
      repairCount: repairs.length,
      salesGoodsRev,
      orderServiceRev,
      repairInHouseRev,
      repairOutsourcedRev,
      manualServiceRev,
      totalServiceRev,
      totalCombinedRev,
      goodsCost,
      totalServiceCost,
      goodsGrossProfit,
      serviceGrossProfit,
      grossProfitTotal,
      otherIncome,
      operatingExpenses,
      netProfit,
      repairCollected,
      repairVendorPaid,
      repairCustDebt,
      repairVendorDebt
    };
  };

  // ---- ĐỒNG BỘ 1-1 SANG SỔ THU / CHI (CHỐNG GHI TRÙNG) ----
  function syncRepairTicketToFinance(ticket) {
    if (!appState) return;
    if (!Array.isArray(appState.financeRecords)) appState.financeRecords = [];
    const incId = 'PT-SC-' + ticket.id;
    const expId = 'PC-SC-' + ticket.id;

    // Xóa bản ghi cũ gắn với ticket này trước khi ghi lại sạch sẽ
    appState.financeRecords = appState.financeRecords.filter(f => f.id !== incId && f.id !== expId && f.linkedRepairId !== ticket.id);

    if (ticket.status === 'CANCELLED') return;

    const custPaid = Math.max(0, Number(ticket.custPaidAmount) || 0);
    if (custPaid > 0) {
      appState.financeRecords.unshift({
        id: incId,
        type: 'INCOME',
        fundAccount: ticket.custPayFund || 'CASH',
        toFundAccount: '',
        category: INCOME_CAT,
        title: `[${ticket.id}] ${ticket.issue} — ${ticket.deviceName || 'Thiết bị'}${ticket.customerName ? ' (' + ticket.customerName + ')' : ''}`,
        amount: custPaid,
        date: ticket.paidDate || ticket.date || todayStr(),
        customerId: ticket.customerId || null,
        linkedRepairId: ticket.id
      });
    }

    const vendorPaid = ticket.jobType === 'OUTSOURCED' ? Math.max(0, Number(ticket.vendorPaidAmount) || 0) : 0;
    if (vendorPaid > 0) {
      appState.financeRecords.unshift({
        id: expId,
        type: 'EXPENSE',
        fundAccount: ticket.vendorPayFund || 'CASH',
        toFundAccount: '',
        category: VENDOR_EXP_CAT,
        title: `[${ticket.id}] Trả thợ ngoài${ticket.vendorName ? ' (' + ticket.vendorName + ')' : ''} — ${ticket.issue} ${ticket.deviceName || ''}`.trim(),
        amount: vendorPaid,
        date: ticket.vendorPaidDate || ticket.date || todayStr(),
        customerId: ticket.vendorId || null,
        linkedRepairId: ticket.id
      });
    }
  }

  function removeRepairLinkedFinance(ticketId) {
    if (!appState || !Array.isArray(appState.financeRecords)) return;
    appState.financeRecords = appState.financeRecords.filter(f => f.id !== 'PT-SC-' + ticketId && f.id !== 'PC-SC-' + ticketId && f.linkedRepairId !== ticketId);
  }

  // ---- RENDER KHỐI BÁO CÁO HỢP NHẤT (TÁI SỬ DỤNG CHO CẢ TAB DỊCH VỤ & TAB BÁO CÁO) ----
  function buildUnifiedSummaryHtml(period, showSwitcher = true) {
    const p = window.computeUnifiedServiceAndSalesPnL(period);
    const grossMargin = p.totalCombinedRev > 0 ? ((p.grossProfitTotal / p.totalCombinedRev) * 100).toFixed(1) : '0.0';
    const svcMargin = p.totalServiceRev > 0 ? ((p.serviceGrossProfit / p.totalServiceRev) * 100).toFixed(1) : '0.0';
    const netMargin = (p.totalCombinedRev + p.otherIncome) > 0 ? ((p.netProfit / (p.totalCombinedRev + p.otherIncome)) * 100).toFixed(1) : '0.0';
    const pBtn = (code, lbl) => `<button type="button" onclick="setRepairReportPeriod('${code}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition ${period === code ? 'bg-slate-900 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'}">${lbl}</button>`;
    const periodLabel = period === 'DAY' ? 'Hôm nay' : period === 'WEEK' ? 'Tuần này' : period === 'MONTH' ? 'Tháng này' : period === 'YEAR' ? 'Năm nay' : 'Tất cả thời gian';

    return `
      <div class="bg-white p-4 rounded-2xl border-2 border-indigo-200 shadow-2xs space-y-3 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 class="font-extrabold text-slate-900 text-sm flex items-center gap-1.5">
              <i class="fa-solid fa-chart-pie text-indigo-600"></i> Tổng Hợp Doanh Thu, Dịch Vụ &amp; Lãi Gộp (${periodLabel})
            </h3>
            <p class="text-[11px] text-slate-500">Hợp nhất Bán hàng + Dịch vụ tự làm (tiền công) + Sửa chữa gửi thợ ngoài — <strong>không tính trùng Sổ Thu/Chi</strong></p>
          </div>
          ${showSwitcher ? `<div class="flex flex-wrap gap-1">${pBtn('DAY','Ngày')}${pBtn('WEEK','Tuần')}${pBtn('MONTH','Tháng')}${pBtn('YEAR','Năm')}${pBtn('ALL','Tất cả')}</div>` : ''}
        </div>
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div class="p-3 rounded-xl bg-blue-50 border border-blue-200">
            <div class="text-[10px] font-bold text-blue-800 uppercase">Doanh Thu Tổng</div>
            <div class="text-base font-black text-blue-950 mt-0.5">${fmtSens(p.totalCombinedRev)}</div>
            <div class="text-[10px] text-blue-700 mt-0.5">Hàng: ${fmtSens(p.salesGoodsRev)} (${p.orderCount} đơn)</div>
          </div>
          <div class="p-3 rounded-xl bg-teal-50 border border-teal-200">
            <div class="text-[10px] font-bold text-teal-800 uppercase">Doanh Thu Dịch Vụ</div>
            <div class="text-base font-black text-teal-900 mt-0.5">${fmtSens(p.totalServiceRev)}</div>
            <div class="text-[10px] text-teal-700 mt-0.5">Tự làm: ${fmtSens(p.repairInHouseRev + p.orderServiceRev + p.manualServiceRev)} • Ngoài: ${fmtSens(p.repairOutsourcedRev)}</div>
          </div>
          <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
            <div class="text-[10px] font-bold text-emerald-800 uppercase">Lãi Gộp Tổng (${grossMargin}%)</div>
            <div class="text-base font-black text-emerald-900 mt-0.5">${fmtSens(p.grossProfitTotal)}</div>
            <div class="text-[10px] text-emerald-700 mt-0.5">Lãi DV: ${fmtSens(p.serviceGrossProfit)} (${svcMargin}%) • Trả thợ: ${fmtSens(p.totalServiceCost)}</div>
          </div>
          <div class="p-3 rounded-xl ${p.netProfit >= 0 ? 'bg-indigo-50 border-indigo-200' : 'bg-rose-50 border-rose-200'} border">
            <div class="text-[10px] font-bold ${p.netProfit >= 0 ? 'text-indigo-800' : 'text-rose-800'} uppercase">Lợi Nhuận Ròng (${netMargin}%)</div>
            <div class="text-base font-black ${p.netProfit >= 0 ? 'text-indigo-950' : 'text-rose-700'} mt-0.5">${fmtSens(p.netProfit)}</div>
            <div class="text-[10px] ${p.netProfit >= 0 ? 'text-indigo-700' : 'text-rose-700'} mt-0.5">Chi vận hành khác: -${fmtSens(p.operatingExpenses)}</div>
          </div>
        </div>
        ${(p.repairCustDebt > 0 || p.repairVendorDebt > 0) ? `
          <div class="flex flex-wrap gap-2 pt-1 text-[11px]">
            ${p.repairCustDebt > 0 ? `<span class="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold"><i class="fa-solid fa-user-clock mr-1"></i>Khách còn nợ tiền sửa: ${fmtVnd(p.repairCustDebt)}</span>` : ''}
            ${p.repairVendorDebt > 0 ? `<span class="px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 font-bold"><i class="fa-solid fa-wrench mr-1"></i>LCL còn nợ thợ ngoài: ${fmtSens(p.repairVendorDebt)}</span>` : ''}
          </div>
        ` : ''}
      </div>
    `;
  }

  window.setRepairReportPeriod = function (p) {
    window._repairReportPeriod = p;
    window.renderRepairsTab();
    window.injectUnifiedSummaryIntoReports();
  };

  window.injectUnifiedSummaryIntoReports = function () {
    const tab = document.getElementById('tab-reports');
    if (!tab || !appState) return;
    let host = document.getElementById('lcl-unified-pnl-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'lcl-unified-pnl-host';
      const header = tab.firstElementChild;
      if (header && header.nextSibling) tab.insertBefore(host, header.nextSibling);
      else tab.appendChild(host);
    }
    const activePeriod = (typeof currentReportPeriod !== 'undefined' && currentReportPeriod) ? currentReportPeriod : window._repairReportPeriod;
    host.innerHTML = buildUnifiedSummaryHtml(activePeriod, false);
  };

  // ---- GIAO DIỆN TAB "DỊCH VỤ & SỬA CHỮA" ----
  function injectNavAndPanel() {
    // 1. Nút menu Sidebar (ngay dưới Bảo Hành)
    if (!document.querySelector('[data-tab="repairs"]')) {
      const warBtn = document.querySelector('button[data-tab="warranty"]');
      if (warBtn && warBtn.parentNode) {
        const btn = document.createElement('button');
        btn.setAttribute('data-tab', 'repairs');
        btn.setAttribute('onclick', "switchTab('repairs')");
        btn.className = 'nav-btn w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-slate-300 hover:bg-slate-800 hover:text-white transition text-xs font-semibold';
        btn.innerHTML = '<i class="fa-solid fa-screwdriver-wrench w-4 text-center text-teal-400"></i><span class="flex-1 text-left">Dịch Vụ &amp; Sửa Chữa</span><span id="nav-repairs-badge" class="hidden px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold text-[10px]">0</span>';
        warBtn.parentNode.insertBefore(btn, warBtn.nextSibling);
      }
    }

    // 2. Section tab-repairs trong <main>
    if (!document.getElementById('tab-repairs')) {
      const main = document.querySelector('main');
      if (main) {
        const sec = document.createElement('section');
        sec.id = 'tab-repairs';
        sec.className = 'tab-panel space-y-4';
        sec.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 class="text-lg sm:text-xl font-extrabold text-slate-900">Dịch Vụ &amp; Sửa Chữa (Tự Làm + Gửi Thợ Ngoài)</h1>
              <p class="text-xs text-slate-500">Không đụng tồn kho • Tự ghi nhận 1–1 sang Sổ Thu/Chi &amp; cộng thẳng vào Doanh thu tổng / Lãi gộp</p>
            </div>
            <button type="button" onclick="openRepairTicketModal()" class="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-xs shadow-sm whitespace-nowrap">
              <i class="fa-solid fa-plus mr-1.5"></i> Lập Phiếu Dịch Vụ / Sửa Chữa
            </button>
          </div>
          <div id="repairs-unified-summary"></div>
          <div class="bg-white p-4 rounded-2xl border border-slate-200 shadow-2xs space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                <input id="repair-search" type="text" oninput="renderRepairsTable()" placeholder="Tìm mã phiếu SC, khách hàng, tên máy, Serial, lỗi, thợ ngoài..." class="flex-1 min-w-[200px] max-w-md px-3 py-1.5 rounded-xl border border-slate-300">
                <select id="repair-type-filter" onchange="renderRepairsTable()" class="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold">
                  <option value="ALL">Tất cả loại ca</option>
                  <option value="IN_HOUSE">Tự làm (tiền công thuần)</option>
                  <option value="OUTSOURCED">Gửi thợ ngoài</option>
                </select>
                <select id="repair-status-filter" onchange="renderRepairsTable()" class="px-2.5 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold">
                  <option value="ALL">Mọi trạng thái</option>
                  <option value="ACTIVE">Đang xử lý (chưa giao)</option>
                  <option value="RECEIVED">Mới nhận</option>
                  <option value="SENT_OUT">Đang gửi thợ ngoài</option>
                  <option value="READY">Đã xong • Chờ giao</option>
                  <option value="DONE">Đã giao • Hoàn tất</option>
                  <option value="CANCELLED">Trả máy / Hủy</option>
                </select>
              </div>
              <span id="repair-count-badge" class="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 font-bold text-[11px]">0 phiếu</span>
            </div>
            <div class="overflow-x-auto border border-slate-200 rounded-xl">
              <table class="w-full text-left border-collapse text-xs min-w-[880px]">
                <thead class="bg-slate-100 text-[10px] uppercase text-slate-600 border-b border-slate-200">
                  <tr>
                    <th class="py-2.5 px-3">Mã / Ngày</th>
                    <th class="py-2.5 px-3">Khách Hàng &amp; Thiết Bị</th>
                    <th class="py-2.5 px-3">Dịch Vụ / Thợ Ngoài</th>
                    <th class="py-2.5 px-3 text-center">Trạng Thái</th>
                    <th class="py-2.5 px-3 text-right">Thu Khách</th>
                    <th class="py-2.5 px-3 text-right">Trả Thợ</th>
                    <th class="py-2.5 px-3 text-right">Lãi Ca</th>
                    <th class="py-2.5 px-3 text-right">Thao Tác</th>
                  </tr>
                </thead>
                <tbody id="repairs-tbody" class="divide-y divide-slate-100"></tbody>
              </table>
            </div>
          </div>
        `;
        main.appendChild(sec);
      }
    }

    // 3. Modal lập/sửa phiếu sửa chữa & dịch vụ
    if (!document.getElementById('modal-repair-ticket')) {
      const m = document.createElement('div');
      m.id = 'modal-repair-ticket';
      m.className = 'app-modal fixed inset-0 z-[125] bg-slate-900/60 backdrop-blur-xs hidden items-center justify-center p-2 sm:p-4 overflow-y-auto';
      m.innerHTML = `
        <div class="bg-white rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 overflow-hidden text-xs my-auto max-h-[94vh] flex flex-col">
          <div class="px-5 py-3.5 bg-gradient-to-r from-teal-800 to-slate-900 text-white flex items-center justify-between shrink-0">
            <div>
              <h3 id="repair-modal-title" class="font-extrabold text-sm"><i class="fa-solid fa-screwdriver-wrench text-amber-300 mr-1.5"></i>Lập Phiếu Dịch Vụ / Sửa Chữa</h3>
              <p class="text-[11px] text-teal-100">Tự động đồng bộ Sổ Thu/Chi (không trùng lặp) &amp; báo cáo doanh thu dịch vụ</p>
            </div>
            <button type="button" onclick="closeModal('modal-repair-ticket')" class="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="p-4 space-y-3 overflow-y-auto flex-1">
            <div id="rep-draft-banner" class="hidden px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-semibold flex flex-wrap items-center justify-between gap-2"></div>
            <div class="flex flex-wrap gap-1.5">
              ${JOB_PRESETS.map((pr, idx) => `<button type="button" onclick="applyRepairPreset(${idx})" class="px-2 py-1 rounded-lg ${pr.mode === 'OUTSOURCED' ? 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900' : 'bg-teal-50 hover:bg-teal-100 border-teal-200 text-teal-800'} border font-bold text-[10px]">${pr.label}</button>`).join('')}
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Loại công việc</label>
                <select id="rep-job-type" onchange="toggleRepairOutsourcedFields()" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold">
                  <option value="IN_HOUSE">Tự làm / Tiền công thuần</option>
                  <option value="OUTSOURCED">Gửi thợ ngoài sửa chữa</option>
                </select>
              </div>
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Ngày nhận</label>
                <input id="rep-date" type="date" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-semibold">
              </div>
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Trạng thái</label>
                <select id="rep-status" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-bold">
                  <option value="RECEIVED">Mới nhận</option>
                  <option value="SENT_OUT">Đang gửi thợ ngoài</option>
                  <option value="READY">Đã xong • Chờ giao khách</option>
                  <option value="DONE">Đã giao • Hoàn tất</option>
                  <option value="CANCELLED">Không sửa được / Trả máy</option>
                </select>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-5">
                <label class="block font-bold text-slate-700 mb-1">Tên khách hàng *</label>
                <input id="rep-cust-name" type="text" list="rep-cust-datalist" onchange="onRepairCustInput()" placeholder="Khách lẻ hoặc chọn từ danh bạ..." class="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold">
                <datalist id="rep-cust-datalist"></datalist>
              </div>
              <div class="sm:col-span-3">
                <label class="block font-bold text-slate-700 mb-1">SĐT khách</label>
                <input id="rep-cust-phone" type="text" placeholder="09xx..." class="w-full px-2.5 py-2 rounded-xl border border-slate-300">
              </div>
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Ngày hẹn trả</label>
                <input id="rep-due-date" type="date" class="w-full px-2.5 py-2 rounded-xl border border-slate-300">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-6">
                <label class="block font-bold text-slate-700 mb-1">Nội dung dịch vụ / lỗi *</label>
                <input id="rep-issue" type="text" placeholder="VD: Cài Win + Office / Sửa bản lề / Đổ mực..." class="w-full px-3 py-2 rounded-xl border border-teal-300 font-semibold">
              </div>
              <div class="sm:col-span-6">
                <label class="block font-bold text-slate-700 mb-1">Tên máy / thiết bị</label>
                <input id="rep-device" type="text" placeholder="VD: Dell Latitude 7400 / Máy in Canon 2900" class="w-full px-3 py-2 rounded-xl border border-slate-300">
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Serial / Service Tag</label>
                <input id="rep-serial" type="text" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 font-mono-code">
              </div>
              <div class="sm:col-span-4">
                <label class="block font-bold text-slate-700 mb-1">Phụ kiện kèm theo</label>
                <input id="rep-accessories" type="text" placeholder="VD: Sạc, túi chống sốc, không" class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200">
              </div>
              <div class="sm:col-span-2">
                <label class="block font-bold text-slate-700 mb-1">Mật khẩu máy</label>
                <input id="rep-device-pass" type="text" placeholder="Tùy chọn" class="w-full px-2 py-1.5 rounded-xl border border-slate-200">
              </div>
              <div class="sm:col-span-2">
                <label class="block font-bold text-slate-700 mb-1">BH (tháng)</label>
                <input id="rep-warranty" type="number" min="0" value="1" class="w-full px-2 py-1.5 rounded-xl border border-slate-200 text-center font-bold">
              </div>
            </div>

            <!-- Khối tài chính THU KHÁCH -->
            <div class="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label class="block text-[10px] font-bold text-emerald-900 uppercase mb-1">Báo giá thu khách (₫)</label>
                <input id="rep-cust-price" type="text" value="0" oninput="formatMoneyInput(this); updateRepairLiveProfit()" class="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white font-extrabold text-emerald-700 text-right">
              </div>
              <div>
                <div class="flex items-center justify-between mb-1">
                  <label class="text-[10px] font-bold text-emerald-900 uppercase">Khách đã trả (₫)</label>
                  <button type="button" onclick="document.getElementById('rep-cust-paid').value = document.getElementById('rep-cust-price').value; updateRepairLiveProfit();" class="text-[10px] font-extrabold text-emerald-700 hover:underline">Đủ</button>
                </div>
                <input id="rep-cust-paid" type="text" value="0" oninput="formatMoneyInput(this); updateRepairLiveProfit()" class="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white font-bold text-emerald-800 text-right">
              </div>
              <div>
                <label class="block text-[10px] font-bold text-emerald-900 uppercase mb-1">Quỹ nhận tiền</label>
                <select id="rep-cust-fund" class="w-full px-2 py-1.5 rounded-xl border border-emerald-300 bg-white font-semibold">
                  <option value="CASH">Tiền mặt</option>
                  <option value="MB_BANK">MB Bank</option>
                  <option value="OTHER_BANK">Ngân hàng khác</option>
                </select>
              </div>
            </div>

            <!-- Khối tài chính GỬI THỢ NGOÀI -->
            <div id="rep-outsourced-box" class="hidden p-3 rounded-xl bg-amber-50/90 border border-amber-300 space-y-2">
              <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <div class="sm:col-span-4">
                  <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Thợ / đơn vị sửa ngoài</label>
                  <input id="rep-vendor-name" type="text" list="rep-vendor-datalist" placeholder="Tên tiệm / anh thợ..." class="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-semibold">
                  <datalist id="rep-vendor-datalist"></datalist>
                </div>
                <div class="sm:col-span-3">
                  <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Chi phí trả thợ (₫)</label>
                  <input id="rep-vendor-cost" type="text" value="0" oninput="formatMoneyInput(this); updateRepairLiveProfit()" class="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-extrabold text-rose-700 text-right">
                </div>
                <div class="sm:col-span-3">
                  <div class="flex items-center justify-between mb-1">
                    <label class="text-[10px] font-bold text-amber-900 uppercase">Đã trả thợ (₫)</label>
                    <button type="button" onclick="document.getElementById('rep-vendor-paid').value = document.getElementById('rep-vendor-cost').value; updateRepairLiveProfit();" class="text-[10px] font-extrabold text-rose-700 hover:underline">Đủ</button>
                  </div>
                  <input id="rep-vendor-paid" type="text" value="0" oninput="formatMoneyInput(this); updateRepairLiveProfit()" class="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white font-bold text-right">
                </div>
                <div class="sm:col-span-2">
                  <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Quỹ chi</label>
                  <select id="rep-vendor-fund" class="w-full px-1.5 py-1.5 rounded-xl border border-amber-300 bg-white font-semibold text-[11px]">
                    <option value="CASH">Tiền mặt</option>
                    <option value="MB_BANK">MB Bank</option>
                    <option value="OTHER_BANK">NH khác</option>
                  </select>
                </div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-100 border border-slate-200">
              <div id="rep-live-profit-lbl" class="font-bold text-slate-800">Lãi dự kiến: <span class="text-emerald-700">0 ₫</span></div>
              <input id="rep-note" type="text" placeholder="Ghi chú thêm..." class="flex-1 min-w-[160px] max-w-xs px-2.5 py-1 rounded-lg border border-slate-300 bg-white">
            </div>
          </div>
          <div class="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2 shrink-0">
            <button type="button" onclick="closeModal('modal-repair-ticket')" class="px-4 py-2 rounded-xl bg-slate-200 font-bold">Đóng</button>
            <button type="button" onclick="saveRepairTicket()" class="px-5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-extrabold"><i class="fa-solid fa-floppy-disk mr-1"></i> Lưu Phiếu &amp; Đồng Bộ Thu/Chi</button>
          </div>
        </div>
      `;
      document.body.appendChild(m);
      // Tự lưu nháp mỗi khi gõ/đổi bất kỳ ô nào trong phiếu sửa chữa mới
      let _repDraftTimer = null;
      const scheduleRepDraft = () => { clearTimeout(_repDraftTimer); _repDraftTimer = setTimeout(saveRepairDraft, 250); };
      m.addEventListener('input', scheduleRepDraft, true);
      m.addEventListener('change', scheduleRepDraft, true);
    }
  }

  window.toggleRepairOutsourcedFields = function () {
    const t = document.getElementById('rep-job-type')?.value || 'IN_HOUSE';
    const box = document.getElementById('rep-outsourced-box');
    if (box) box.classList.toggle('hidden', t !== 'OUTSOURCED');
    window.updateRepairLiveProfit();
  };

  window.updateRepairLiveProfit = function () {
    const el = document.getElementById('rep-live-profit-lbl');
    if (!el) return;
    const isOut = (document.getElementById('rep-job-type')?.value || 'IN_HOUSE') === 'OUTSOURCED';
    const cp = pMoney(document.getElementById('rep-cust-price')?.value);
    const cPaid = pMoney(document.getElementById('rep-cust-paid')?.value);
    const vc = isOut ? pMoney(document.getElementById('rep-vendor-cost')?.value) : 0;
    const vPaid = isOut ? pMoney(document.getElementById('rep-vendor-paid')?.value) : 0;
    const profit = cp - vc;
    const cDebt = Math.max(0, cp - cPaid);
    const vDebt = Math.max(0, vc - vPaid);
    el.innerHTML = `Lãi ca: <strong class="${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${fmtSens(profit)}</strong>`
      + (cDebt > 0 ? ` • <span class="text-amber-700">KH nợ: ${fmtVnd(cDebt)}</span>` : '')
      + (vDebt > 0 ? ` • <span class="text-rose-600">Nợ thợ: ${fmtSens(vDebt)}</span>` : '');
  };

  window.applyRepairPreset = function (idx) {
    const pr = JOB_PRESETS[idx];
    if (!pr) return;
    document.getElementById('rep-job-type').value = pr.mode;
    document.getElementById('rep-issue').value = pr.label;
    document.getElementById('rep-cust-price').value = fmtDots(pr.price);
    document.getElementById('rep-cust-paid').value = pr.mode === 'IN_HOUSE' ? fmtDots(pr.price) : '0';
    document.getElementById('rep-vendor-cost').value = fmtDots(pr.vendor);
    document.getElementById('rep-vendor-paid').value = '0';
    document.getElementById('rep-warranty').value = String(pr.warranty);
    document.getElementById('rep-status').value = pr.mode === 'IN_HOUSE' ? 'DONE' : 'SENT_OUT';
    window.toggleRepairOutsourcedFields();
  };

  window.onRepairCustInput = function () {
    const name = (document.getElementById('rep-cust-name')?.value || '').trim().toLowerCase();
    const matched = safeArr(appState?.customers).find(c => (c.name || '').trim().toLowerCase() === name);
    if (matched && document.getElementById('rep-cust-phone') && !document.getElementById('rep-cust-phone').value) {
      document.getElementById('rep-cust-phone').value = matched.phone || '';
    }
  };

  function populateRepairDatalists() {
    const cDl = document.getElementById('rep-cust-datalist');
    const vDl = document.getElementById('rep-vendor-datalist');
    if (cDl) cDl.innerHTML = safeArr(appState?.customers).map(c => `<option value="${esc(c.name)}"></option>`).join('');
    if (vDl) vDl.innerHTML = safeArr(appState?.customers).filter(c => c.role === 'SUPPLIER' || c.role === 'BOTH').map(c => `<option value="${esc(c.name)}"></option>`).join('');
  }

  window.openRepairTicketModal = function (editId = null) {
    injectNavAndPanel();
    populateRepairDatalists();
    window._editingRepairId = editId || null;
    const t = editId ? ensureRepairArray().find(x => x.id === editId) : null;
    document.getElementById('repair-modal-title').innerHTML = t
      ? `<i class="fa-solid fa-pen text-amber-300 mr-1.5"></i>Sửa Phiếu ${esc(t.id)}`
      : `<i class="fa-solid fa-screwdriver-wrench text-amber-300 mr-1.5"></i>Lập Phiếu Dịch Vụ / Sửa Chữa`;

    document.getElementById('rep-job-type').value = t?.jobType || 'IN_HOUSE';
    document.getElementById('rep-date').value = t?.date || todayStr();
    document.getElementById('rep-status').value = t?.status || 'RECEIVED';
    document.getElementById('rep-cust-name').value = t?.customerName || '';
    document.getElementById('rep-cust-phone').value = t?.customerPhone || '';
    document.getElementById('rep-due-date').value = t?.dueDate || '';
    document.getElementById('rep-issue').value = t?.issue || '';
    document.getElementById('rep-device').value = t?.deviceName || '';
    document.getElementById('rep-serial').value = t?.serial || '';
    document.getElementById('rep-accessories').value = t?.accessories || '';
    document.getElementById('rep-device-pass').value = t?.devicePass || '';
    document.getElementById('rep-warranty').value = String(t?.warrantyMonths ?? 1);
    document.getElementById('rep-cust-price').value = fmtDots(t?.custPrice || 0);
    document.getElementById('rep-cust-paid').value = fmtDots(t?.custPaidAmount || 0);
    document.getElementById('rep-cust-fund').value = t?.custPayFund || 'CASH';
    document.getElementById('rep-vendor-name').value = t?.vendorName || '';
    document.getElementById('rep-vendor-cost').value = fmtDots(t?.vendorCost || 0);
    document.getElementById('rep-vendor-paid').value = fmtDots(t?.vendorPaidAmount || 0);
    document.getElementById('rep-vendor-fund').value = t?.vendorPayFund || 'CASH';
    document.getElementById('rep-note').value = t?.note || '';

    // Nếu lập phiếu MỚI và có bản nháp đang làm dở -> tự động khôi phục!
    if (!t) {
      const draft = readRepairDraft();
      if (draft) {
        REPAIR_DRAFT_FIELDS.forEach(id => {
          const el = document.getElementById(id);
          if (el && draft[id] !== undefined && draft[id] !== null) el.value = draft[id];
        });
      }
    }
    renderRepairDraftBanner();

    window.toggleRepairOutsourcedFields();
    if (typeof openModal === 'function') openModal('modal-repair-ticket');
  };

  window.saveRepairTicket = function () {
    const issue = (document.getElementById('rep-issue')?.value || '').trim();
    const customerName = (document.getElementById('rep-cust-name')?.value || '').trim() || 'Khách lẻ';
    if (!issue) {
      if (typeof showToast === 'function') showToast('Vui lòng nhập nội dung dịch vụ / lỗi cần sửa!', 'error');
      return;
    }
    const jobType = document.getElementById('rep-job-type')?.value || 'IN_HOUSE';
    const matchedCust = safeArr(appState?.customers).find(c => (c.name || '').trim().toLowerCase() === customerName.toLowerCase());
    const vendorName = (document.getElementById('rep-vendor-name')?.value || '').trim();
    const matchedVendor = vendorName ? safeArr(appState?.customers).find(c => (c.name || '').trim().toLowerCase() === vendorName.toLowerCase()) : null;

    const list = ensureRepairArray();
    const editId = window._editingRepairId;
    const prev = editId ? list.find(x => x.id === editId) : null;
    const id = editId || (typeof generateUniqueId === 'function' ? generateUniqueId('SC', list) : 'SC-' + Date.now());
    const ticket = {
      id,
      date: document.getElementById('rep-date')?.value || todayStr(),
      timeStr: prev?.timeStr || new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
      jobType,
      status: document.getElementById('rep-status')?.value || 'RECEIVED',
      customerId: matchedCust?.id || null,
      customerName,
      customerPhone: (document.getElementById('rep-cust-phone')?.value || '').trim(),
      dueDate: document.getElementById('rep-due-date')?.value || '',
      issue,
      deviceName: (document.getElementById('rep-device')?.value || '').trim(),
      serial: (document.getElementById('rep-serial')?.value || '').trim(),
      accessories: (document.getElementById('rep-accessories')?.value || '').trim(),
      devicePass: (document.getElementById('rep-device-pass')?.value || '').trim(),
      warrantyMonths: Math.max(0, parseInt(document.getElementById('rep-warranty')?.value, 10) || 0),
      custPrice: pMoney(document.getElementById('rep-cust-price')?.value),
      custPaidAmount: pMoney(document.getElementById('rep-cust-paid')?.value),
      custPayFund: document.getElementById('rep-cust-fund')?.value || 'CASH',
      paidDate: prev?.paidDate || todayStr(),
      custPayments: Array.isArray(prev?.custPayments) ? prev.custPayments : [],
      vendorId: jobType === 'OUTSOURCED' ? (matchedVendor?.id || null) : null,
      vendorName: jobType === 'OUTSOURCED' ? vendorName : '',
      vendorCost: jobType === 'OUTSOURCED' ? pMoney(document.getElementById('rep-vendor-cost')?.value) : 0,
      vendorPaidAmount: jobType === 'OUTSOURCED' ? pMoney(document.getElementById('rep-vendor-paid')?.value) : 0,
      vendorPayFund: document.getElementById('rep-vendor-fund')?.value || 'CASH',
      vendorPaidDate: prev?.vendorPaidDate || todayStr(),
      vendorPayments: Array.isArray(prev?.vendorPayments) ? prev.vendorPayments : [],
      note: (document.getElementById('rep-note')?.value || '').trim()
    };

    const idx = list.findIndex(x => x.id === id);
    if (idx !== -1) list[idx] = ticket;
    else list.unshift(ticket);

    syncRepairTicketToFinance(ticket);
    if (!editId) clearRepairDraft(false);
    if (typeof appendAuditLog === 'function') {
      appendAuditLog(prev ? 'Sửa phiếu sửa chữa' : 'Lập phiếu sửa chữa', id, `${issue} • Thu: ${fmtVnd(ticket.custPrice)} • Trả thợ: ${fmtVnd(ticket.vendorCost)}`);
    }
    if (typeof saveState === 'function') saveState();
    if (typeof closeModal === 'function') closeModal('modal-repair-ticket');
    window.renderRepairsTab();
    if (typeof renderFinanceTab === 'function') renderFinanceTab();
    if (typeof renderDashboard === 'function') renderDashboard();
    window.injectUnifiedSummaryIntoReports();
    if (typeof showToast === 'function') showToast(`Đã lưu phiếu ${id} & đồng bộ Sổ Thu/Chi (không trùng lặp)!`);
  };

  window.deleteRepairTicket = function (id) {
    const t = ensureRepairArray().find(x => x.id === id);
    if (!t) return;
    const doDel = () => {
      appState.repairTickets = ensureRepairArray().filter(x => x.id !== id);
      removeRepairLinkedFinance(id);
      if (typeof saveState === 'function') saveState();
      window.renderRepairsTab();
      if (typeof renderFinanceTab === 'function') renderFinanceTab();
      if (typeof renderDashboard === 'function') renderDashboard();
      window.injectUnifiedSummaryIntoReports();
      if (typeof showToast === 'function') showToast(`Đã xóa phiếu ${id} & gỡ bản ghi Thu/Chi liên kết!`);
    };
    if (typeof openDeleteConfirmModal === 'function') {
      openDeleteConfirmModal('Xóa Phiếu Sửa Chữa?', `Bạn chắc chắn muốn xóa phiếu <strong>${esc(id)}</strong> (${esc(t.issue)}) và các bút toán Thu/Chi gắn kèm?`, doDel);
    } else doDel();
  };

  window.quickSetRepairStatus = function (id, nextStatus) {
    const t = ensureRepairArray().find(x => x.id === id);
    if (!t) return;
    t.status = nextStatus;
    syncRepairTicketToFinance(t);
    if (typeof saveState === 'function') saveState();
    window.renderRepairsTab();
    if (typeof renderFinanceTab === 'function') renderFinanceTab();
    window.injectUnifiedSummaryIntoReports();
    if (typeof showToast === 'function') showToast(`Đã chuyển trạng thái ${id} → ${STATUS_META[nextStatus]?.label || nextStatus}`);
  };

  // ---- IN BIÊN NHẬN SỬA CHỮA / DỊCH VỤ (HỖ TRỢ ĐỦ A4 / A5 / NHIỆT K80 / K58 + VIETQR) ----
  window.printRepairTicketReceipt = function (id) {
    const t = ensureRepairArray().find(x => x.id === id);
    if (!t) return;
    const debt = Math.max(0, (Number(t.custPrice) || 0) - (Number(t.custPaidAmount) || 0));
    const header = typeof getPrintCompanyHeaderHtml === 'function' ? getPrintCompanyHeaderHtml() : '';
    const words = typeof numberToVietnameseWords === 'function' ? numberToVietnameseWords(t.custPrice || 0) : '';
    const custPayHist = safeArr(t.custPayments);
    const payHistHtml = custPayHist.length > 0
      ? `<div class="pt-1"><div class="font-bold text-[11px] mb-1">Lịch sử thanh toán:</div><ul class="text-[11px] space-y-0.5 text-slate-700">${custPayHist.map(p => `<li>• ${fmtDate(p.date)}: <strong>${fmtVnd(p.amount)}</strong> (${p.fund === 'MB_BANK' ? 'MB Bank' : p.fund === 'OTHER_BANK' ? 'NH khác' : 'Tiền mặt'})${p.note ? ' — ' + esc(p.note) : ''}</li>`).join('')}</ul></div>`
      : '';
    const html = `
      <div class="max-w-2xl mx-auto p-5 bg-white text-slate-900 text-xs space-y-3">
        ${header}
        <div class="text-center border-b border-slate-300 pb-2">
          <h2 class="text-base font-extrabold uppercase text-teal-800">PHIẾU TIẾP NHẬN / BIÊN NHẬN DỊCH VỤ &amp; SỬA CHỮA</h2>
          <div class="text-[11px] text-slate-600">Mã phiếu: <strong>${esc(t.id)}</strong> • Ngày nhận: <strong>${fmtDate(t.date)} ${esc(t.timeStr || '')}</strong></div>
        </div>
        <table class="w-full border-collapse border border-slate-400 text-xs">
          <tr><td class="border border-slate-400 p-2 w-3/5"><strong>Khách hàng:</strong> ${esc(t.customerName)}</td><td class="border border-slate-400 p-2"><strong>SĐT:</strong> ${esc(t.customerPhone || '—')}</td></tr>
          <tr><td class="border border-slate-400 p-2" colspan="2"><strong>Thiết bị:</strong> ${esc(t.deviceName || '—')} ${t.serial ? '• <strong>Serial:</strong> ' + esc(t.serial) : ''}</td></tr>
          <tr><td class="border border-slate-400 p-2" colspan="2"><strong>Nội dung dịch vụ / lỗi:</strong> ${esc(t.issue)}</td></tr>
          <tr><td class="border border-slate-400 p-2"><strong>Phụ kiện kèm theo:</strong> ${esc(t.accessories || 'Không')}</td><td class="border border-slate-400 p-2"><strong>Hẹn trả:</strong> ${t.dueDate ? fmtDate(t.dueDate) : 'Theo thông báo'}</td></tr>
          <tr><td class="border border-slate-400 p-2"><strong>Bảo hành sửa chữa:</strong> ${t.warrantyMonths || 0} tháng</td><td class="border border-slate-400 p-2"><strong>Trạng thái:</strong> ${STATUS_META[t.status]?.label || t.status}</td></tr>
        </table>
        <table class="w-full border-collapse border border-slate-400 text-xs">
          <tr><td class="border border-slate-400 p-2 font-bold">Tổng chi phí dịch vụ:</td><td class="border border-slate-400 p-2 text-right font-extrabold text-sm">${fmtVnd(t.custPrice)}</td></tr>
          <tr><td class="border border-slate-400 p-2">Khách đã thanh toán:</td><td class="border border-slate-400 p-2 text-right font-bold text-emerald-700">${fmtVnd(t.custPaidAmount)}</td></tr>
          <tr class="bg-slate-50"><td class="border border-slate-400 p-2 font-bold">Còn lại cần thanh toán:</td><td class="border border-slate-400 p-2 text-right font-extrabold ${debt > 0 ? 'text-rose-600' : 'text-emerald-700'}">${fmtVnd(debt)}</td></tr>
          ${words ? `<tr><td class="border border-slate-400 p-2 italic text-slate-600" colspan="2">Bằng chữ: <strong>${esc(words)}</strong></td></tr>` : ''}
        </table>
        ${payHistHtml}
        ${t.note ? `<div class="text-[11px] italic text-slate-600">Ghi chú: ${esc(t.note)}</div>` : ''}
        <div class="grid grid-cols-2 gap-8 pt-6 text-center font-bold">
          <div>KHÁCH HÀNG<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
          <div>ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
        </div>
      </div>`;

    const qrUrl = (typeof COMPANY_INFO !== 'undefined' && debt > 0)
      ? `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?amount=${debt}&addInfo=${encodeURIComponent(t.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}`
      : (typeof COMPANY_INFO !== 'undefined'
        ? `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?addInfo=${encodeURIComponent(t.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}`
        : '');

    const detailRows = [
      { label: 'Thiết bị', value: `${t.deviceName || 'Dịch vụ trực tiếp'}${t.serial ? ' (SN: ' + t.serial + ')' : ''}` },
      { label: 'Nội dung', value: t.issue },
      { label: 'Phụ kiện', value: t.accessories || 'Không' },
      { label: 'Bảo hành', value: `${t.warrantyMonths || 0} tháng` }
    ];
    if (t.dueDate) detailRows.push({ label: 'Hẹn trả', value: fmtDate(t.dueDate) });
    if (t.note) detailRows.push({ label: 'Ghi chú', value: t.note });

    if (typeof showManagedPrintPreview === 'function') {
      showManagedPrintPreview({
        type: 'REPAIR_TICKET',
        supportsThermal: true,
        title: `Phiếu Sửa Chữa ${t.id}`,
        standardHtml: html,
        thermalData: {
          docTitle: 'BIÊN NHẬN DỊCH VỤ / SỬA CHỮA',
          docCode: t.id,
          dateTimeText: `${t.timeStr || ''} ${fmtDate(t.date)}`.trim(),
          partnerLabel: 'Khách hàng',
          partnerName: t.customerName || 'Khách lẻ',
          partnerPhone: t.customerPhone || '',
          partnerAddress: '',
          detailRows,
          summaryRows: [
            { label: 'Tổng tiền dịch vụ:', value: `${fmtDots(t.custPrice)} đ`, bold: true },
            { label: 'Đã thanh toán:', value: `${fmtDots(t.custPaidAmount)} đ` },
            { label: debt > 0 ? 'CÒN NỢ:' : 'Còn lại:', value: `${fmtDots(debt)} đ`, strong: true }
          ],
          amountInWords: words,
          showQr: Boolean(qrUrl),
          vietQrUrl: qrUrl,
          warrantyNote: true,
          leftSign: 'Khách hàng',
          rightSign: 'LCL COMPUTECH'
        }
      });
    }
  };

  // ---- MODAL THU NỢ KH / TRẢ NỢ THỢ NGOÀI (NHIỀU ĐỢT, CHỌN QUỸ TM / MB BANK / NH KHÁC) ----
  function ensureRepairPaymentModal() {
    if (document.getElementById('modal-repair-payment')) return;
    const m = document.createElement('div');
    m.id = 'modal-repair-payment';
    m.className = 'app-modal fixed inset-0 z-[130] bg-slate-900/60 backdrop-blur-xs hidden items-center justify-center p-3 sm:p-4';
    m.innerHTML = `
      <div class="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-200 overflow-hidden text-xs">
        <div id="rep-pay-header" class="px-5 py-3.5 bg-gradient-to-r from-emerald-700 to-teal-800 text-white flex items-center justify-between">
          <div>
            <h3 id="rep-pay-title" class="font-extrabold text-sm">Thu Tiền Nợ Dịch Vụ / Sửa Chữa</h3>
            <p id="rep-pay-subtitle" class="text-[11px] text-emerald-100 mt-0.5"></p>
          </div>
          <button type="button" onclick="closeModal('modal-repair-payment')" class="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
        </div>
        <div class="p-4 space-y-3">
          <div id="rep-pay-debt-summary" class="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between"></div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <div class="flex items-center justify-between mb-1">
                <label class="font-bold text-slate-700">Số tiền (₫) *</label>
                <button type="button" onclick="fillFullRepairPayAmount()" class="text-[10px] font-extrabold text-emerald-700 hover:underline">Trả đủ</button>
              </div>
              <input id="rep-pay-amount" type="text" value="0" oninput="formatMoneyInput(this)" class="w-full px-3 py-2 rounded-xl border border-emerald-300 font-extrabold text-emerald-700 text-right">
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Ngày thu / trả</label>
              <input id="rep-pay-date" type="date" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 font-semibold">
            </div>
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <div>
              <label class="block font-bold text-slate-700 mb-1">Hình thức / Quỹ</label>
              <select id="rep-pay-fund" class="w-full px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold">
                <option value="CASH">Tiền mặt tại quầy</option>
                <option value="MB_BANK">Chuyển khoản MB Bank</option>
                <option value="OTHER_BANK">Ngân hàng khác</option>
              </select>
            </div>
            <div>
              <label class="block font-bold text-slate-700 mb-1">Ghi chú</label>
              <input id="rep-pay-note" type="text" placeholder="VD: Khách CK / trả nốt..." class="w-full px-2.5 py-2 rounded-xl border border-slate-300">
            </div>
          </div>
          <div id="rep-pay-history-box" class="space-y-1"></div>
        </div>
        <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button type="button" onclick="closeModal('modal-repair-payment')" class="px-4 py-2 rounded-xl bg-slate-200 font-bold">Đóng</button>
          <button id="rep-pay-submit-btn" type="button" onclick="submitRepairPayment()" class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">Xác Nhận &amp; Đồng Bộ Thu/Chi</button>
        </div>
      </div>
    `;
    document.body.appendChild(m);
  }

  window.openRepairPaymentModal = function (ticketId, kind = 'CUST') {
    const t = ensureRepairArray().find(x => x.id === ticketId);
    if (!t) return;
    ensureRepairPaymentModal();
    const isVendor = kind === 'VENDOR';
    const total = isVendor ? (Number(t.vendorCost) || 0) : (Number(t.custPrice) || 0);
    const paid = isVendor ? (Number(t.vendorPaidAmount) || 0) : (Number(t.custPaidAmount) || 0);
    const debt = Math.max(0, total - paid);
    window._repairPayCtx = { ticketId, kind, debt };

    const hdr = document.getElementById('rep-pay-header');
    if (hdr) hdr.className = isVendor
      ? 'px-5 py-3.5 bg-gradient-to-r from-amber-600 to-orange-700 text-white flex items-center justify-between'
      : 'px-5 py-3.5 bg-gradient-to-r from-emerald-700 to-teal-800 text-white flex items-center justify-between';
    document.getElementById('rep-pay-title').textContent = isVendor ? `Trả Tiền Thợ Sửa Ngoài (${t.id})` : `Thu Nợ Dịch Vụ / Sửa Chữa (${t.id})`;
    document.getElementById('rep-pay-subtitle').textContent = isVendor
      ? `${t.vendorName || 'Thợ ngoài'} • ${t.issue}`
      : `${t.customerName || 'Khách lẻ'} • ${t.issue}`;
    document.getElementById('rep-pay-debt-summary').innerHTML = `
      <div><div class="text-[10px] text-slate-500">Tổng phải ${isVendor ? 'trả thợ' : 'thu khách'}</div><div class="font-bold text-slate-900">${fmtVnd(total)}</div></div>
      <div><div class="text-[10px] text-slate-500">Đã ${isVendor ? 'trả' : 'thu'}</div><div class="font-bold text-emerald-700">${fmtVnd(paid)}</div></div>
      <div class="text-right"><div class="text-[10px] text-rose-600 font-bold">Còn nợ</div><div class="font-black text-rose-600 text-sm">${fmtVnd(debt)}</div></div>
    `;
    document.getElementById('rep-pay-amount').value = fmtDots(debt);
    document.getElementById('rep-pay-date').value = todayStr();
    document.getElementById('rep-pay-fund').value = isVendor ? (t.vendorPayFund || 'CASH') : (t.custPayFund || 'CASH');
    document.getElementById('rep-pay-note').value = '';
    const subBtn = document.getElementById('rep-pay-submit-btn');
    if (subBtn) subBtn.className = isVendor
      ? 'px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold'
      : 'px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold';

    const hist = safeArr(isVendor ? t.vendorPayments : t.custPayments);
    const hBox = document.getElementById('rep-pay-history-box');
    if (hBox) {
      hBox.innerHTML = hist.length === 0 ? '' : `
        <div class="text-[10px] font-bold uppercase text-slate-500 pt-1">Lịch sử các đợt trước (${hist.length} lần)</div>
        <div class="max-h-28 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50">
          ${hist.map(h => `<div class="px-2.5 py-1.5 flex items-center justify-between text-[11px]"><span>${fmtDate(h.date)} • ${h.fund === 'MB_BANK' ? 'MB Bank' : h.fund === 'OTHER_BANK' ? 'NH khác' : 'Tiền mặt'}${h.note ? ' — ' + esc(h.note) : ''}</span><strong class="text-emerald-700 whitespace-nowrap">${fmtVnd(h.amount)}</strong></div>`).join('')}
        </div>`;
    }

    if (typeof openModal === 'function') openModal('modal-repair-payment');
  };

  window.fillFullRepairPayAmount = function () {
    const d = window._repairPayCtx?.debt || 0;
    const el = document.getElementById('rep-pay-amount');
    if (el) el.value = fmtDots(d);
  };

  window.submitRepairPayment = function () {
    const ctx = window._repairPayCtx;
    if (!ctx) return;
    const t = ensureRepairArray().find(x => x.id === ctx.ticketId);
    if (!t) return;
    const amt = pMoney(document.getElementById('rep-pay-amount')?.value);
    const date = document.getElementById('rep-pay-date')?.value || todayStr();
    const fund = document.getElementById('rep-pay-fund')?.value || 'CASH';
    const note = (document.getElementById('rep-pay-note')?.value || '').trim();
    const isVendor = ctx.kind === 'VENDOR';
    if (amt <= 0) {
      if (typeof showToast === 'function') showToast('Vui lòng nhập số tiền lớn hơn 0!', 'error');
      return;
    }
    if (amt > ctx.debt) {
      if (typeof showToast === 'function') showToast(`Số tiền (${fmtVnd(amt)}) lớn hơn số nợ còn lại (${fmtVnd(ctx.debt)})!`, 'error');
      return;
    }

    const rec = {
      id: typeof generateUniqueId === 'function' ? generateUniqueId(isVendor ? 'VSC' : 'TSC') : 'PAY-' + Date.now(),
      date, amount: amt, fund, note
    };
    if (isVendor) {
      if (!Array.isArray(t.vendorPayments)) t.vendorPayments = [];
      t.vendorPayments.unshift(rec);
      t.vendorPaidAmount = Math.min(Number(t.vendorCost) || 0, (Number(t.vendorPaidAmount) || 0) + amt);
      t.vendorPayFund = fund;
      t.vendorPaidDate = date;
    } else {
      if (!Array.isArray(t.custPayments)) t.custPayments = [];
      t.custPayments.unshift(rec);
      t.custPaidAmount = Math.min(Number(t.custPrice) || 0, (Number(t.custPaidAmount) || 0) + amt);
      t.custPayFund = fund;
      t.paidDate = date;
    }

    syncRepairTicketToFinance(t);
    if (typeof appendAuditLog === 'function') {
      appendAuditLog(isVendor ? 'Trả nợ thợ sửa ngoài' : 'Thu nợ sửa chữa DV', t.id, `${fmtVnd(amt)} (${fund === 'MB_BANK' ? 'MB Bank' : fund === 'OTHER_BANK' ? 'NH khác' : 'Tiền mặt'})`);
    }
    if (typeof saveState === 'function') saveState();
    if (typeof closeModal === 'function') closeModal('modal-repair-payment');
    window.renderRepairsTab();
    if (typeof renderFinanceTab === 'function') renderFinanceTab();
    if (typeof renderDashboard === 'function') renderDashboard();
    window.injectUnifiedSummaryIntoReports();
    if (typeof showToast === 'function') {
      showToast(isVendor ? `Đã trả thợ ${fmtVnd(amt)} cho phiếu ${t.id}!` : `Đã thu nợ dịch vụ ${fmtVnd(amt)} cho phiếu ${t.id}!`);
    }
    if (!isVendor) window.printRepairTicketReceipt(t.id);
  };

  // ---- HIỂN THỊ NỢ DỊCH VỤ & SỬA CHỮA NGAY TRONG "LỊCH NHẮC CÔNG NỢ KH & NCC" TRÊN DASHBOARD ----
  window.injectRepairDebtsIntoDashboardReminders = function () {
    const box = document.getElementById('dashboard-debt-reminders');
    if (!box || !appState) return;
    // Gỡ bản render cũ để không bao giờ nhân đôi
    box.querySelectorAll('.lcl-repair-debt-card').forEach(el => el.remove());
    const repairs = ensureRepairArray().filter(r => r.status !== 'CANCELLED');
    const cards = [];
    repairs.forEach(r => {
      const cDebt = Math.max(0, (Number(r.custPrice) || 0) - (Number(r.custPaidAmount) || 0));
      const vDebt = r.jobType === 'OUTSOURCED' ? Math.max(0, (Number(r.vendorCost) || 0) - (Number(r.vendorPaidAmount) || 0)) : 0;
      if (cDebt > 0) {
        cards.push(`
          <div class="lcl-repair-debt-card p-2.5 rounded-xl bg-teal-50/90 border border-teal-200 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0 cursor-pointer" onclick="switchTab('repairs')">
              <div class="font-bold text-slate-900 truncate"><span class="px-1.5 py-0.5 mr-1 rounded bg-teal-600 text-white text-[9px] font-extrabold">DV</span>${esc(r.customerName)} <span class="text-[10px] text-slate-500 font-normal">• ${esc(r.issue)}</span></div>
              <div class="text-[11px] font-bold text-teal-800 mt-0.5">Khách nợ sửa chữa: ${fmtVnd(cDebt)} <span class="font-mono-code text-[10px] text-slate-500">(${esc(r.id)})</span></div>
            </div>
            <button type="button" onclick="openRepairPaymentModal('${esc(r.id)}', 'CUST')" class="px-2.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-extrabold text-[10px] whitespace-nowrap shrink-0">Thu nợ DV</button>
          </div>
        `);
      }
      if (vDebt > 0) {
        cards.push(`
          <div class="lcl-repair-debt-card p-2.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2 text-xs">
            <div class="min-w-0 cursor-pointer" onclick="switchTab('repairs')">
              <div class="font-bold text-slate-900 truncate"><span class="px-1.5 py-0.5 mr-1 rounded bg-amber-600 text-white text-[9px] font-extrabold">Thợ</span>${esc(r.vendorName || 'Thợ sửa ngoài')} <span class="text-[10px] text-slate-500 font-normal">• ${esc(r.issue)}</span></div>
              <div class="text-[11px] font-bold text-amber-900 mt-0.5">LCL nợ thợ ngoài: ${fmtSens(vDebt)} <span class="font-mono-code text-[10px] text-slate-500">(${esc(r.id)})</span></div>
            </div>
            <button type="button" onclick="openRepairPaymentModal('${esc(r.id)}', 'VENDOR')" class="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[10px] whitespace-nowrap shrink-0">Trả thợ</button>
          </div>
        `);
      }
    });
    if (cards.length > 0) {
      // Nếu đang hiện thông báo "không có công nợ" trống thì xóa đi
      const emptyMsg = box.querySelector('div.text-center, p.text-center');
      if (emptyMsg && /chưa có|không có/i.test(emptyMsg.textContent || '')) emptyMsg.remove();
      box.insertAdjacentHTML('afterbegin', cards.join(''));
    }
  };

  window.renderRepairsTable = function () {
    const tbody = document.getElementById('repairs-tbody');
    const badge = document.getElementById('repair-count-badge');
    const navBadge = document.getElementById('nav-repairs-badge');
    if (!tbody) return;
    const list = ensureRepairArray();
    const activeCount = list.filter(r => r.status === 'RECEIVED' || r.status === 'SENT_OUT' || r.status === 'READY').length;
    if (navBadge) {
      navBadge.textContent = String(activeCount);
      navBadge.classList.toggle('hidden', activeCount === 0);
    }

    const q = (document.getElementById('repair-search')?.value || '').trim().toLowerCase();
    const typeF = document.getElementById('repair-type-filter')?.value || 'ALL';
    const stF = document.getElementById('repair-status-filter')?.value || 'ALL';

    const filtered = list.filter(r => {
      if (typeF !== 'ALL' && r.jobType !== typeF) return false;
      if (stF === 'ACTIVE' && !(r.status === 'RECEIVED' || r.status === 'SENT_OUT' || r.status === 'READY')) return false;
      if (stF !== 'ALL' && stF !== 'ACTIVE' && r.status !== stF) return false;
      if (!q) return true;
      const hay = `${r.id} ${r.customerName} ${r.customerPhone} ${r.deviceName} ${r.serial} ${r.issue} ${r.vendorName}`;
      return typeof viMatch === 'function' ? viMatch(hay, q) : hay.toLowerCase().includes(q);
    });

    if (badge) badge.textContent = `${filtered.length} phiếu`;
    tbody.innerHTML = filtered.length === 0
      ? '<tr><td colspan="8" class="py-10 text-center text-slate-400">Chưa có phiếu dịch vụ / sửa chữa nào phù hợp.</td></tr>'
      : filtered.map(r => {
        const sm = STATUS_META[r.status] || STATUS_META.RECEIVED;
        const cp = Number(r.custPrice) || 0;
        const cPaid = Number(r.custPaidAmount) || 0;
        const cDebt = Math.max(0, cp - cPaid);
        const vc = r.jobType === 'OUTSOURCED' ? (Number(r.vendorCost) || 0) : 0;
        const vPaid = r.jobType === 'OUTSOURCED' ? (Number(r.vendorPaidAmount) || 0) : 0;
        const vDebt = Math.max(0, vc - vPaid);
        const profit = cp - vc;
        return `
          <tr class="hover:bg-teal-50/30 align-top">
            <td class="py-2.5 px-3 whitespace-nowrap">
              <div class="font-mono-code font-bold text-teal-800">${esc(r.id)}</div>
              <div class="text-[10px] text-slate-500">${fmtDate(r.date)} ${esc(r.timeStr || '')}</div>
              ${r.dueDate ? `<div class="text-[10px] text-amber-700 font-semibold">Hẹn: ${fmtDate(r.dueDate)}</div>` : ''}
            </td>
            <td class="py-2.5 px-3">
              <div class="font-bold text-slate-900">${esc(r.customerName)} ${r.customerPhone ? `<span class="text-[10px] text-slate-500 font-normal">• ${esc(r.customerPhone)}</span>` : ''}</div>
              <div class="text-[11px] text-slate-600">${esc(r.deviceName || 'Dịch vụ trực tiếp')}${r.serial ? ` <span class="font-mono-code text-[10px] text-blue-700">(${esc(r.serial)})</span>` : ''}</div>
              ${r.accessories ? `<div class="text-[10px] text-slate-400">Phụ kiện: ${esc(r.accessories)}</div>` : ''}
            </td>
            <td class="py-2.5 px-3">
              <div class="font-semibold text-slate-900">${esc(r.issue)}</div>
              ${r.jobType === 'OUTSOURCED'
                ? `<span class="inline-flex mt-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px] whitespace-nowrap">Gửi thợ: ${esc(r.vendorName || 'Ngoài')}</span>`
                : `<span class="inline-flex mt-0.5 px-1.5 py-0.5 rounded bg-teal-50 text-teal-800 font-bold text-[10px] whitespace-nowrap">Tự làm / Tiền công</span>`}
            </td>
            <td class="py-2.5 px-3 text-center whitespace-nowrap">
              <select onchange="quickSetRepairStatus('${esc(r.id)}', this.value)" class="px-2 py-1 rounded-full text-[10px] font-bold border-0 cursor-pointer ${sm.cls}">
                ${Object.entries(STATUS_META).map(([k, v]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${v.label}</option>`).join('')}
              </select>
            </td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap">
              <div class="font-extrabold text-slate-900">${fmtVnd(cp)}</div>
              ${cDebt > 0 ? `<div class="text-[10px] font-bold text-amber-700">Còn nợ: ${fmtVnd(cDebt)}</div>` : `<div class="text-[10px] font-bold text-emerald-700">Đã thu đủ</div>`}
            </td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap">
              ${r.jobType === 'OUTSOURCED'
                ? `<div class="font-bold text-rose-700">${fmtSens(vc)}</div>${vDebt > 0 ? `<div class="text-[10px] font-bold text-rose-600">Nợ thợ: ${fmtSens(vDebt)}</div>` : `<div class="text-[10px] text-emerald-700 font-semibold">Đã trả</div>`}`
                : '<span class="text-slate-300">—</span>'}
            </td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap font-extrabold ${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${fmtSens(profit)}</td>
            <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
              ${cDebt > 0 ? `<button type="button" onclick="openRepairPaymentModal('${esc(r.id)}', 'CUST')" title="Thu nợ dịch vụ từ khách" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]">Thu nợ</button>` : ''}
              ${vDebt > 0 ? `<button type="button" onclick="openRepairPaymentModal('${esc(r.id)}', 'VENDOR')" title="Trả tiền thợ sửa ngoài" class="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px]">Trả thợ</button>` : ''}
              <button type="button" onclick="printRepairTicketReceipt('${esc(r.id)}')" title="In biên nhận A4/A5/nhiệt K80" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-[10px]"><i class="fa-solid fa-print"></i></button>
              <button type="button" onclick="openRepairTicketModal('${esc(r.id)}')" title="Sửa phiếu" class="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-[10px]"><i class="fa-solid fa-pen"></i></button>
              <button type="button" onclick="deleteRepairTicket('${esc(r.id)}')" title="Xóa phiếu" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-[10px]"><i class="fa-solid fa-trash"></i></button>
            </td>
          </tr>`;
      }).join('');
  };

  window.renderRepairsTab = function () {
    injectNavAndPanel();
    const sumEl = document.getElementById('repairs-unified-summary');
    if (sumEl) sumEl.innerHTML = buildUnifiedSummaryHtml(window._repairReportPeriod || 'MONTH', true);
    window.renderRepairsTable();
  };

  // Móc an toàn vào switchTab & renderReportsTab (không đụng file 02 / 08 / 14!)
  if (typeof window.switchTab === 'function' && !window.switchTab._repairsWrapped) {
    const _origSwitch = window.switchTab;
    const wrapped = function (tabId) {
      injectNavAndPanel();
      const res = _origSwitch.apply(this, arguments);
      if (tabId === 'repairs') window.renderRepairsTab();
      if (tabId === 'reports') setTimeout(() => window.injectUnifiedSummaryIntoReports(), 40);
      return res;
    };
    wrapped._repairsWrapped = true;
    window.switchTab = wrapped;
  }

  if (typeof window.renderReportsTab === 'function' && !window.renderReportsTab._repairsWrapped) {
    const _origRep = window.renderReportsTab;
    const wrapped = function () {
      const res = _origRep.apply(this, arguments);
      window.injectUnifiedSummaryIntoReports();
      return res;
    };
    wrapped._repairsWrapped = true;
    window.renderReportsTab = wrapped;
  }

  if (typeof window.renderDashboard === 'function' && !window.renderDashboard._repairsDebtWrapped) {
    const _origDash = window.renderDashboard;
    const wrapped = function () {
      const res = _origDash.apply(this, arguments);
      window.injectRepairDebtsIntoDashboardReminders();
      return res;
    };
    wrapped._repairsDebtWrapped = true;
    window.renderDashboard = wrapped;
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      injectNavAndPanel();
      window.renderRepairsTable();
      window.injectRepairDebtsIntoDashboardReminders();
    }, 300);
  });
})();
