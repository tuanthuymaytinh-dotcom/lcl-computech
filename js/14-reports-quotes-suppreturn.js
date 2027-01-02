/* ==================== 14-reports-quotes-suppreturn.js ==================== */
/* Enhanced reports, print center, quotes A4, inline supplier return workspace */
(function () {
  // 1. Khởi tạo đơn bán nhanh cho khách hàng từ CRM
  window.startSaleForCustomer = function (custId) {
    const cust = (appState?.customers || []).find(c => c.id === custId);
    if (typeof switchTab === 'function') switchTab('sales');
    setTimeout(() => {
      if (cust) {
        const hid = document.getElementById('sale-customer-select');
        const inp = document.getElementById('sale-customer-search');
        if (hid) hid.value = cust.id;
        if (inp) inp.value = cust.name;
      }
      if (typeof showToast === 'function' && cust) {
        showToast(`Đã chọn khách hàng "${cust.name}" trên bàn quầy Bán Hàng!`);
      }
    }, 60);
  };

  // 2. Thêm nhóm Chi phí / Dịch vụ tùy chỉnh bằng nút `+`
  window.saveInlineFinanceCategory = function () {
    const inp = document.getElementById('fin-new-cat-input');
    const name = (inp?.value || '').trim();
    if (!name) return;
    const type = document.getElementById('fin-type')?.value || 'EXPENSE';
    if (!appState.customFinanceCategories) appState.customFinanceCategories = { INCOME: [], EXPENSE: [] };
    if (!Array.isArray(appState.customFinanceCategories[type])) appState.customFinanceCategories[type] = [];
    if (!appState.customFinanceCategories[type].includes(name)) {
      appState.customFinanceCategories[type].push(name);
    }
    inp.value = '';
    if (typeof toggleInlineCategoryBox === 'function') toggleInlineCategoryBox('fin-inline-cat-box');
    if (typeof saveState === 'function') saveState(true);
    if (typeof onFinanceTypeChange === 'function') onFinanceTypeChange();
    const sel = document.getElementById('fin-category');
    if (sel) sel.value = name;
    syncFinanceFilterCategories();
    if (typeof showToast === 'function') showToast(`Đã thêm nhóm "${name}" vào sổ Thu Chi!`);
  };

  function syncFinanceFilterCategories() {
    const filterSel = document.getElementById('fin-cat-filter');
    if (!filterSel || typeof appState === 'undefined' || !appState) return;
    const cur = filterSel.value || 'ALL';
    const baseCats = [
      'Tiền thuê nhà / mặt bằng', 'Thuê nhân công / Lương', 'Tiền điện, nước, Internet',
      'Vật tư kỹ thuật / Keo tản nhiệt', 'Cước vận chuyển / Ship', 'Chi phí phát sinh khác',
      'Thu dịch vụ cài Win / Cài đặt', 'Thu dịch vụ vệ sinh / Sửa lẻ', 'Thu dịch vụ phần mềm / Khác',
      'Phí khấu hao đổi / trả hàng', 'Hoàn tiền trả hàng NCC'
    ];
    const customInc = appState.customFinanceCategories?.INCOME || [];
    const customExp = appState.customFinanceCategories?.EXPENSE || [];
    const usedCats = (appState.financeRecords || []).map(f => f.category).filter(Boolean);
    const allCats = Array.from(new Set([...baseCats, ...customInc, ...customExp, ...usedCats]));
    filterSel.innerHTML = `<option value="ALL">Tất cả nhóm</option>` + allCats.map(c => `<option value="${c}">${c}</option>`).join('');
    filterSel.value = allCats.includes(cur) ? cur : 'ALL';
  }

  const origOnFinanceTypeChange = window.onFinanceTypeChange;
  window.onFinanceTypeChange = function () {
    if (typeof origOnFinanceTypeChange === 'function') origOnFinanceTypeChange.apply(this, arguments);
    const type = document.getElementById('fin-type')?.value || 'EXPENSE';
    const catSel = document.getElementById('fin-category');
    const customList = (appState?.customFinanceCategories || {})[type] || [];
    if (catSel && customList.length > 0) {
      customList.forEach(c => {
        if (!Array.from(catSel.options).some(o => o.value === c)) {
          const opt = document.createElement('option');
          opt.value = c;
          opt.textContent = c;
          catSel.appendChild(opt);
        }
      });
    }
    syncFinanceFilterCategories();
  };

  const origRenderFinanceTab = window.renderFinanceTab;
  window.renderFinanceTab = function () {
    syncFinanceFilterCategories();
    if (typeof origRenderFinanceTab === 'function') origRenderFinanceTab.apply(this, arguments);
  };

  // 3. BÁO CÁO LỢI NHUẬN & DOANH THU: LỌC NGÀY TRÊN LỊCH + TỶ TRỌNG % LỢI NHUẬN + TRUY VẾT NGUỒN GỐC TỪNG DÒNG SP + BIỂU ĐỒ KHOA HỌC
  window._reportExactDateFilter = '';

  window.onReportExactDatePick = function (dateStr) {
    window._reportExactDateFilter = (dateStr || '').trim();
    const inp = document.getElementById('report-exact-date-picker');
    if (inp) inp.value = window._reportExactDateFilter;
    if (window._reportExactDateFilter) {
      currentReportPeriod = 'DAY';
    }
    renderReportsTab();
  };

  window.clearReportExactDatePick = function () {
    window._reportExactDateFilter = '';
    const inp = document.getElementById('report-exact-date-picker');
    if (inp) inp.value = '';
    renderReportsTab();
  };

  window.openProductProfitTraceModal = function (productName) {
    const targetName = String(productName || '').trim();
    if (!targetName) return;

    const allUnits = (appState?.items || []).filter(it => (it.name || '').trim().toLowerCase() === targetName.toLowerCase() && it.status !== 'RETURNED_SUPPLIER');
    const importLotsMap = new Map();
    allUnits.forEach(u => {
      const supp = appState.customers.find(c => c.id === u.supplierId);
      const suppName = supp ? supp.name : 'Nhập lẻ / Không rõ NCC';
      const cost = getItemTotalCost(u);
      const key = `${suppName}__${u.importDate || ''}__${cost}__${u.importBatchCode || ''}`;
      if (!importLotsMap.has(key)) {
        importLotsMap.set(key, {
          suppId: u.supplierId || '',
          suppName,
          importDate: u.importDate || '',
          batchCode: u.importBatchCode || '',
          unitCost: cost,
          totalQty: 0,
          availQty: 0,
          soldQty: 0
        });
      }
      const lot = importLotsMap.get(key);
      lot.totalQty++;
      if (u.status === 'AVAILABLE') lot.availQty++;
      else lot.soldQty++;
    });

    const salesLines = [];
    (appState?.orders || []).forEach(o => {
      const cust = appState.customers.find(c => c.id === o.customerId);
      const custName = cust ? cust.name : 'Khách lẻ';
      (o.items || []).forEach(oi => {
        if ((oi.name || '').trim().toLowerCase() !== targetName.toLowerCase()) return;
        const inv = appState.items.find(i => i.id === oi.itemId);
        const supp = inv?.supplierId ? appState.customers.find(s => s.id === inv.supplierId) : null;
        const cost = inv ? getItemTotalCost(inv) : 0;
        const sell = Number(oi.price) || 0;
        const profit = sell - cost;
        const marginPct = sell > 0 ? ((profit / sell) * 100).toFixed(1) : '0.0';
        salesLines.push({
          orderId: o.id,
          date: o.date,
          custId: o.customerId || '',
          custName,
          suppId: inv?.supplierId || '',
          suppName: supp ? supp.name : 'Nhập lẻ',
          importDate: inv?.importDate || '',
          serial: oi.serial || '',
          cost,
          sell,
          profit,
          marginPct
        });
      });
    });

    const totalSoldQty = salesLines.length;
    const totalSoldRev = salesLines.reduce((s, x) => s + x.sell, 0);
    const totalSoldCost = salesLines.reduce((s, x) => s + x.cost, 0);
    const totalSoldProfit = totalSoldRev - totalSoldCost;
    const avgMargin = totalSoldRev > 0 ? ((totalSoldProfit / totalSoldRev) * 100).toFixed(1) : '0.0';

    document.getElementById('timeline-item-title').textContent = `Truy Vết Nguồn Nhập & Lợi Nhuận: ${targetName}`;
    document.getElementById('timeline-item-meta').innerHTML = `Đã bán <strong>${totalSoldQty} SP</strong> • Doanh thu: <strong>${formatVND(totalSoldRev)}</strong> • Lãi gộp: <strong class="text-emerald-700">${formatSensitiveVND(totalSoldProfit)} (${avgMargin}%)</strong>`;

    const lotsArr = Array.from(importLotsMap.values());
    document.getElementById('timeline-item-body').innerHTML = `
      <div class="space-y-4">
        <div class="space-y-2">
          <h4 class="font-extrabold text-amber-950 text-xs uppercase flex items-center gap-1.5">
            <i class="fa-solid fa-truck text-amber-600"></i> 1. Nguồn Nhập Hàng Theo Từng Nhà Cung Cấp (${lotsArr.length} lô nhập)
          </h4>
          <div class="overflow-x-auto border border-amber-200 rounded-xl">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-amber-50 border-b border-amber-200 text-[10px] font-bold uppercase text-amber-900">
                <tr>
                  <th class="py-2 px-3">Nhà Cung Cấp</th>
                  <th class="py-2 px-3">Ngày Nhập / Phiếu</th>
                  <th class="py-2 px-3 text-center">Tổng Nhập</th>
                  <th class="py-2 px-3 text-center">Tồn / Đã Bán</th>
                  <th class="py-2 px-3 text-right">Đơn Giá Nhập</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-amber-100">
                ${lotsArr.length === 0 ? '<tr><td colspan="5" class="py-4 text-center text-slate-400">Chưa có lịch sử nhập kho.</td></tr>' : lotsArr.map(l => `
                  <tr class="hover:bg-amber-50/40">
                    <td class="py-2 px-3 font-bold text-amber-900">
                      ${l.suppId ? `<span onclick="openCustomerDebtModal('${l.suppId}')" class="cursor-pointer hover:underline">${l.suppName}</span>` : l.suppName}
                    </td>
                    <td class="py-2 px-3 text-slate-600 whitespace-nowrap">${formatDate(l.importDate)} ${l.batchCode ? `• <span class="font-mono-code text-indigo-700">${l.batchCode}</span>` : ''}</td>
                    <td class="py-2 px-3 text-center font-extrabold whitespace-nowrap">${l.totalQty} SP</td>
                    <td class="py-2 px-3 text-center whitespace-nowrap">
                      <span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Tồn: ${l.availQty}</span>
                      <span class="px-2 py-0.5 rounded bg-slate-200 text-slate-700 font-bold text-[10px] ml-1">Bán: ${l.soldQty}</span>
                    </td>
                    <td class="py-2 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">${formatSensitiveVND(l.unitCost)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div class="space-y-2">
          <h4 class="font-extrabold text-blue-950 text-xs uppercase flex items-center gap-1.5">
            <i class="fa-solid fa-users text-blue-600"></i> 2. Chi Tiết Xuất Bán Cho Từng Khách Hàng & Biên Lợi Nhuận Từng Chiếc (${salesLines.length} SP)
          </h4>
          <div class="overflow-x-auto border border-blue-200 rounded-xl max-h-72 overflow-y-auto">
            <table class="w-full text-left border-collapse text-xs">
              <thead class="bg-blue-50 border-b border-blue-200 text-[10px] font-bold uppercase text-blue-900 sticky top-0">
                <tr>
                  <th class="py-2 px-3">Đơn / Ngày Bán</th>
                  <th class="py-2 px-3">Khách Hàng Mua</th>
                  <th class="py-2 px-3">Nguồn Nhập NCC</th>
                  <th class="py-2 px-3 text-right">Giá Nhập</th>
                  <th class="py-2 px-3 text-right">Giá Bán</th>
                  <th class="py-2 px-3 text-right">Lãi Gộp</th>
                  <th class="py-2 px-3 text-right">Tỷ Trọng %</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-blue-100">
                ${salesLines.length === 0 ? '<tr><td colspan="7" class="py-4 text-center text-slate-400">Sản phẩm này chưa phát sinh giao dịch bán ra.</td></tr>' : salesLines.map(s => `
                  <tr class="hover:bg-blue-50/40">
                    <td class="py-2 px-3 whitespace-nowrap">
                      <span onclick="openOrderDetailModal('${s.orderId}')" class="cursor-pointer font-mono-code font-bold text-blue-700 hover:underline">${s.orderId}</span>
                      <div class="text-[10px] text-slate-400">${formatDate(s.date)}</div>
                    </td>
                    <td class="py-2 px-3 font-bold text-slate-900">
                      ${s.custId ? `<span onclick="openCustomerDebtModal('${s.custId}')" class="cursor-pointer hover:text-blue-600">${s.custName}</span>` : s.custName}
                      ${s.serial ? `<div class="text-[10px] font-mono-code text-slate-500">SN: ${s.serial}</div>` : ''}
                    </td>
                    <td class="py-2 px-3 text-amber-800 font-semibold">
                      ${s.suppName}
                      ${s.importDate ? `<div class="text-[10px] text-slate-400">Nhập: ${formatDate(s.importDate)}</div>` : ''}
                    </td>
                    <td class="py-2 px-3 text-right text-slate-600 whitespace-nowrap">${formatSensitiveVND(s.cost)}</td>
                    <td class="py-2 px-3 text-right font-bold text-slate-900 whitespace-nowrap">${formatVND(s.sell)}</td>
                    <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap ${s.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatSensitiveVND(s.profit)}</td>
                    <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap text-indigo-700">${s.marginPct}%</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
    openModal('modal-item-timeline');
  };

  window.renderReportsTab = function () {
    const exactDate = (window._reportExactDateFilter || '').trim();
    const periodMode = (typeof currentReportPeriod !== 'undefined' && currentReportPeriod) ? currentReportPeriod : 'ALL';
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    const matchPeriod = (dStr) => {
      const d = String(dStr || '').slice(0, 10);
      if (exactDate) return d === exactDate;
      if (!periodMode || periodMode === 'ALL') return true;
      if (!d) return false;
      if (periodMode === 'DAY') return d === today;
      if (periodMode === 'MONTH') return d.slice(0, 7) === today.slice(0, 7);
      if (periodMode === 'YEAR') return d.slice(0, 4) === today.slice(0, 4);
      if (periodMode === 'WEEK') {
        const dt = new Date(d + 'T00:00:00');
        const nt = new Date(today + 'T00:00:00');
        if (isNaN(dt.getTime()) || isNaN(nt.getTime())) return false;
        const dow = (nt.getDay() + 6) % 7;
        const start = new Date(nt); start.setDate(nt.getDate() - dow);
        const end = new Date(start); end.setDate(start.getDate() + 6);
        return dt >= start && dt <= end;
      }
      return true;
    };
    const filteredOrders = appState.orders.filter(o => matchPeriod(o.date));
    const filteredFinance = appState.financeRecords.filter(f => f.type !== 'TRANSFER' && matchPeriod(f.date));

    const totalRev = filteredOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    let totalCost = 0;
    const prodProfitMap = new Map();

    const ordersTbody = document.getElementById('report-orders-tbody');
    const orderRowsHtml = filteredOrders.map(o => {
      const c = appState.customers.find(x => x.id === o.customerId);
      let orderCost = 0;
      (o.items || []).forEach(oi => {
        const inv = appState.items.find(i => i.id === oi.itemId);
        const cCost = inv ? getItemTotalCost(inv) : 0;
        orderCost += cCost;

        const pName = oi.name || 'Sản phẩm';
        if (!prodProfitMap.has(pName)) {
          prodProfitMap.set(pName, { name: pName, count: 0, rev: 0, cost: 0, profit: 0, suppliers: new Set(), customers: new Set() });
        }
        const pm = prodProfitMap.get(pName);
        pm.count++;
        pm.rev += Number(oi.price) || 0;
        pm.cost += cCost;
        pm.profit += (Number(oi.price) || 0) - cCost;
        if (inv?.supplierId) {
          const sp = appState.customers.find(x => x.id === inv.supplierId);
          if (sp) pm.suppliers.add(sp.name);
        }
        if (c) pm.customers.add(c.name);
      });
      totalCost += orderCost;
      const rev = Number(o.total) || 0;
      const gross = rev - orderCost;
      const marginPct = rev > 0 ? ((gross / rev) * 100).toFixed(1) : '0.0';
      return `
        <tr onclick="openOrderDetailModal('${o.id}')" class="cursor-pointer hover:bg-blue-50/60">
          <td class="py-2.5 px-3 font-mono-code font-bold text-blue-700 whitespace-nowrap">${o.id}<div class="text-[10px] text-slate-400 font-sans">${formatDate(o.date)}</div></td>
          <td class="py-2.5 px-3 font-semibold text-slate-800">${c ? c.name : 'Khách lẻ'}</td>
          <td class="py-2.5 px-3 text-right font-bold whitespace-nowrap">${formatVND(rev)}</td>
          <td class="py-2.5 px-3 text-right text-slate-500 whitespace-nowrap">${formatSensitiveVND(orderCost)}</td>
          <td class="py-2.5 px-3 text-right font-extrabold whitespace-nowrap ${gross >= 0 ? 'text-emerald-700' : 'text-rose-600'}">
            ${formatSensitiveVND(gross)}
            <span class="ml-1 px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 text-[10px] font-bold">${marginPct}%</span>
          </td>
        </tr>
      `;
    }).join('');

    if (ordersTbody) {
      ordersTbody.innerHTML = orderRowsHtml || `<tr><td colspan="5" class="py-6 text-center text-slate-400">${exactDate ? `Không có đơn xuất bán nào trong ngày ${formatDate(exactDate)}.` : 'Chưa có dữ liệu đơn hàng.'}</td></tr>`;
    }

    const grossProfit = totalRev - totalCost;
    const extraInc = filteredFinance.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
    const totalExp = filteredFinance.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
    const netProfit = grossProfit + extraInc - totalExp;
    const grossMarginPct = totalRev > 0 ? ((grossProfit / totalRev) * 100).toFixed(1) : '0.0';
    const netMarginPct = (totalRev + extraInc) > 0 ? ((netProfit / (totalRev + extraInc)) * 100).toFixed(1) : '0.0';

    document.getElementById('rep-kpi-rev').textContent = formatSensitiveVND(totalRev);
    document.getElementById('rep-kpi-gross').innerHTML = `${formatSensitiveVND(grossProfit)} <span class="text-xs font-bold text-emerald-600">(${grossMarginPct}%)</span>`;
    document.getElementById('rep-kpi-exp').textContent = formatSensitiveVND(totalExp);
    document.getElementById('rep-kpi-net').innerHTML = `${formatSensitiveVND(netProfit)} <span class="text-xs font-bold text-indigo-600">(${netMarginPct}%)</span>`;

    const prodBox = document.getElementById('report-products-list');
    if (prodBox) {
      const prods = Array.from(prodProfitMap.values()).sort((a, b) => b.profit - a.profit);
      const totalAllProdProfit = Math.max(1, prods.reduce((s, x) => s + Math.max(0, x.profit), 0));
      prodBox.innerHTML = prods.length === 0
        ? `<div class="py-6 text-center text-slate-400">Chưa có dữ liệu bán sản phẩm.</div>`
        : prods.map(p => {
          const margin = p.rev > 0 ? ((p.profit / p.rev) * 100).toFixed(1) : '0.0';
          const sharePct = p.profit > 0 ? ((p.profit / totalAllProdProfit) * 100).toFixed(1) : '0.0';
          const suppHint = Array.from(p.suppliers).slice(0, 2).join(', ') || 'Nhập lẻ';
          return `
            <div onclick="openProductProfitTraceModal('${p.name.replace(/'/g, "\\'")}')" title="Click để truy vết chi tiết NCC nhập & Khách hàng mua sản phẩm này" class="cursor-pointer p-3 rounded-xl bg-slate-50 hover:bg-indigo-50/70 border border-slate-200 hover:border-indigo-400 flex items-center justify-between gap-2 text-xs transition">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-slate-900 hover:text-indigo-700 truncate">${p.name} <i class="fa-solid fa-magnifying-glass-chart text-[10px] text-indigo-500 ml-1"></i></div>
                <div class="text-[10px] text-slate-500 mt-0.5 truncate">
                  Đã bán: <strong>${p.count} SP</strong> • NCC: <span class="text-amber-800 font-semibold">${suppHint}</span>
                </div>
              </div>
              <div class="text-right shrink-0 whitespace-nowrap">
                <div class="font-extrabold ${p.profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatSensitiveVND(p.profit)}</div>
                <div class="text-[10px] font-bold text-indigo-700">Biên lãi: ${margin}% • Tỷ trọng: ${sharePct}%</div>
              </div>
            </div>
          `;
        }).join('');
    }

    if (typeof renderReportDebtPaymentsHistory === 'function') renderReportDebtPaymentsHistory();
    renderProfitChart();
  };

  window.renderProfitChart = function () {
    const box = document.getElementById('profit-svg-chart-box');
    if (!box) return;

    const showRev = document.getElementById('chart-toggle-rev')?.checked;
    const showGross = document.getElementById('chart-toggle-gross')?.checked;
    const showExp = document.getElementById('chart-toggle-exp')?.checked;
    const showNet = document.getElementById('chart-toggle-net')?.checked;

    const exactDate = (window._reportExactDateFilter || '').trim();
    const periodNames = { DAY: 'Ngày', WEEK: 'Tuần', MONTH: 'Tháng', YEAR: 'Năm' };
    const titleEl = document.getElementById('rep-period-history-title');
    if (titleEl) {
      titleEl.textContent = exactDate
        ? `Chi Tiết Tài Chính & Đơn Hàng Ngày ${formatDate(exactDate)}`
        : `Lịch Sử Doanh Thu & Lợi Nhuận Liệt Kê Theo Từng ${periodNames[currentReportPeriod] || 'Kỳ'}`;
    }

    const buckets = new Map();
    const ensureBucket = (dateStr) => {
      const k = getPeriodBucketKey(dateStr, currentReportPeriod);
      const displayLabel = currentReportPeriod === 'DAY' ? formatDate(k) : k;
      if (!buckets.has(k)) {
        buckets.set(k, { label: currentReportPeriod === 'DAY' ? k.slice(5) : k, fullLabel: displayLabel, sortKey: k, orderCount: 0, returnCount: 0, returnVal: 0, rev: 0, cost: 0, gross: 0, svc: 0, exp: 0, net: 0 });
      }
      return buckets.get(k);
    };

    appState.orders.forEach(o => {
      if (exactDate && o.date !== exactDate) return;
      const b = ensureBucket(o.date);
      let cost = 0;
      (o.items || []).forEach(oi => {
        const inv = appState.items.find(i => i.id === oi.itemId);
        if (inv) cost += getItemTotalCost(inv);
      });
      b.orderCount++;
      b.rev += Number(o.total) || 0;
      b.cost += cost;
      b.gross += (Number(o.total) || 0) - cost;
    });

    (appState.returns || []).forEach(r => {
      if (exactDate && r.date !== exactDate) return;
      const b = ensureBucket(r.date);
      b.returnCount += 1;
      b.returnVal += Number(r.totalReturnCredit) || 0;
    });

    appState.financeRecords.forEach(f => {
      if (exactDate && f.date !== exactDate) return;
      const b = ensureBucket(f.date);
      if (f.type === 'EXPENSE') b.exp += Number(f.amount) || 0;
      else b.svc += Number(f.amount) || 0;
    });

    const allSorted = Array.from(buckets.values()).sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    allSorted.forEach(d => { d.net = d.gross + d.svc - d.exp; });
    const totalPositiveNetAll = Math.max(1, allSorted.reduce((s, d) => s + Math.max(0, d.net), 0));

    const histTbody = document.getElementById('rep-period-history-tbody');
    if (histTbody) {
      histTbody.innerHTML = allSorted.length === 0
        ? `<tr><td colspan="9" class="py-5 text-center text-slate-400">Chưa có dữ liệu phát sinh trong mốc thời gian đã chọn.</td></tr>`
        : allSorted.map(d => {
          const marginPct = (d.rev + d.svc) > 0 ? ((d.net / (d.rev + d.svc)) * 100).toFixed(1) : '0.0';
          const sharePct = d.net > 0 ? ((d.net / totalPositiveNetAll) * 100).toFixed(1) : '0.0';
          return `
            <tr onclick="openPeriodOrdersModal('${d.sortKey}', '${d.fullLabel.replace(/'/g, "\\'")}')" class="hover:bg-blue-50/70 cursor-pointer transition">
              <td class="py-2.5 px-3 font-extrabold text-slate-900 whitespace-nowrap">${d.fullLabel}</td>
              <td class="py-2.5 px-3 text-center space-y-1 whitespace-nowrap">
                <button type="button" onclick="event.stopPropagation(); openPeriodOrdersModal('${d.sortKey}', '${d.fullLabel.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white font-extrabold text-[11px] transition shadow-2xs">
                  ${d.orderCount} đơn xuất <i class="fa-solid fa-arrow-up-right-from-square ml-1 text-[9px]"></i>
                </button>
                ${d.returnCount > 0 ? `<div><span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px]">Hoàn trả: ${d.returnCount} phiếu (-${formatDots(d.returnVal)} đ)</span></div>` : ''}
              </td>
              <td class="py-2.5 px-3 text-right font-bold whitespace-nowrap">${formatSensitiveVND(d.rev)}</td>
              <td class="py-2.5 px-3 text-right text-slate-500 whitespace-nowrap">${formatSensitiveVND(d.cost)}</td>
              <td class="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">${formatSensitiveVND(d.gross)}</td>
              <td class="py-2.5 px-3 text-right text-teal-700 whitespace-nowrap">+${formatSensitiveVND(d.svc)}</td>
              <td class="py-2.5 px-3 text-right text-rose-600 whitespace-nowrap">-${formatSensitiveVND(d.exp)}</td>
              <td class="py-2.5 px-3 text-right font-extrabold whitespace-nowrap ${d.net >= 0 ? 'text-indigo-700' : 'text-rose-600'}">${formatSensitiveVND(d.net)}</td>
              <td class="py-2.5 px-3 text-right font-bold whitespace-nowrap text-indigo-700">
                <div>Biên lãi: ${marginPct}%</div>
                <div class="text-[10px] text-slate-500">Tỷ trọng: ${sharePct}%</div>
              </td>
            </tr>
          `;
        }).join('');
    }

    const data = [...allSorted].reverse().slice(-10);
    if (data.length === 0) {
      box.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu biểu đồ cho kỳ này.</div>`;
      return;
    }

    const maxBarVal = Math.max(1000000, ...data.map(d => Math.max(
      showRev ? d.rev : 0,
      showGross ? Math.max(0, d.gross) : 0,
      showExp ? d.exp : 0,
      showNet ? Math.abs(d.net) : 0
    )));

    const width = Math.max(660, data.length * 104);
    const height = 275;
    const padL = 62, padR = 24, padB = 40, padT = 30;
    const chartH = height - padB - padT;
    const colGroupW = (width - padL - padR) / data.length;

    const shortM = (v) => {
      if (isMaskedMode()) return '***';
      const abs = Math.abs(v);
      const sign = v < 0 ? '-' : '';
      if (abs >= 1000000) return sign + (abs / 1000000).toFixed(1).replace(/\.0$/, '') + 'tr';
      if (abs >= 1000) return sign + Math.round(abs / 1000) + 'k';
      return sign + Math.round(abs) + 'đ';
    };

    let svg = `<svg viewBox="0 0 ${width} ${height}" class="w-full h-72 font-sans select-none">
      <defs>
        <linearGradient id="gradRev" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.85"/>
        </linearGradient>
        <linearGradient id="gradGross" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#10b981" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#047857" stop-opacity="0.85"/>
        </linearGradient>
        <linearGradient id="gradExp" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f43f5e" stop-opacity="0.95"/>
          <stop offset="100%" stop-color="#be123c" stop-opacity="0.85"/>
        </linearGradient>
        <linearGradient id="gradNetArea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6366f1" stop-opacity="0.22"/>
          <stop offset="100%" stop-color="#6366f1" stop-opacity="0.01"/>
        </linearGradient>
      </defs>`;

    for (let i = 0; i <= 4; i++) {
      const y = padT + (chartH * i) / 4;
      const val = (maxBarVal * (4 - i)) / 4;
      svg += `<line x1="${padL}" y1="${y}" x2="${width - padR}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="${i === 4 ? '0' : '4,4'}" stroke-width="${i === 4 ? '1.5' : '1'}"/>`;
      svg += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" font-weight="600" fill="#64748b">${shortM(val)}</text>`;
    }

    const netPoints = [];
    data.forEach((d, idx) => {
      const cx = padL + colGroupW * idx + colGroupW / 2;
      const barW = Math.min(20, Math.max(12, colGroupW * 0.2));

      if (showRev) {
        const hRev = Math.max(2, (d.rev / maxBarVal) * chartH);
        const yRev = padT + chartH - hRev;
        svg += `<rect x="${cx - barW * 1.6}" y="${yRev}" width="${barW}" height="${hRev}" rx="4" fill="url(#gradRev)"><title>${d.fullLabel} — Doanh thu: ${formatSensitiveVND(d.rev)}</title></rect>`;
        if (d.rev > 0) {
          svg += `<text x="${cx - barW * 1.1}" y="${yRev - 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#1d4ed8">${shortM(d.rev)}</text>`;
        }
      }

      if (showGross) {
        const gVal = Math.max(0, d.gross);
        const hGross = Math.max(2, (gVal / maxBarVal) * chartH);
        const yGross = padT + chartH - hGross;
        svg += `<rect x="${cx - barW * 0.5}" y="${yGross}" width="${barW}" height="${hGross}" rx="4" fill="url(#gradGross)"><title>${d.fullLabel} — Lãi gộp: ${formatSensitiveVND(d.gross)}</title></rect>`;
        if (gVal > 0) {
          svg += `<text x="${cx}" y="${yGross - 4}" text-anchor="middle" font-size="9" font-weight="700" fill="#047857">${shortM(gVal)}</text>`;
        }
      }

      if (showExp) {
        const hExp = Math.max(2, (d.exp / maxBarVal) * chartH);
        const yExp = padT + chartH - hExp;
        svg += `<rect x="${cx + barW * 0.6}" y="${yExp}" width="${barW}" height="${hExp}" rx="4" fill="url(#gradExp)"><title>${d.fullLabel} — Chi phí: ${formatSensitiveVND(d.exp)}</title></rect>`;
      }

      const netClamped = Math.max(0, d.net);
      const yNet = padT + chartH - (netClamped / maxBarVal) * chartH;
      netPoints.push({ x: cx, y: yNet, val: d.net, label: d.fullLabel });

      svg += `<text x="${cx}" y="${height - 18}" text-anchor="middle" font-size="10.5" font-weight="800" fill="#1e293b">${d.label}</text>`;
      svg += `<text x="${cx}" y="${height - 6}" text-anchor="middle" font-size="9" font-weight="600" fill="#64748b">${d.orderCount} đơn</text>`;
    });

    if (showNet && netPoints.length > 0) {
      if (netPoints.length > 1) {
        const polyPts = netPoints.map(p => `${p.x},${p.y}`).join(' ');
        const areaPts = `${netPoints[0].x},${padT + chartH} ${polyPts} ${netPoints[netPoints.length - 1].x},${padT + chartH}`;
        svg += `<polygon points="${areaPts}" fill="url(#gradNetArea)"/>`;
        svg += `<polyline points="${polyPts}" fill="none" stroke="#ffffff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`;
        svg += `<polyline points="${polyPts}" fill="none" stroke="#4f46e5" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`;
      }
      netPoints.forEach(p => {
        const dotColor = p.val >= 0 ? '#4f46e5' : '#e11d48';
        svg += `<circle cx="${p.x}" cy="${p.y}" r="6" fill="${dotColor}" stroke="#ffffff" stroke-width="2.5"><title>${p.label} — Lợi nhuận ròng: ${formatSensitiveVND(p.val)}</title></circle>`;
        const badgeW = 46;
        const badgeY = Math.max(4, p.y - 23);
        svg += `<rect x="${p.x - badgeW / 2}" y="${badgeY}" width="${badgeW}" height="15" rx="4" fill="${dotColor}"/>`;
        svg += `<text x="${p.x}" y="${badgeY + 11}" text-anchor="middle" font-size="9" font-weight="800" fill="#ffffff">${shortM(p.val)}</text>`;
      });
    }

    svg += `</svg>`;
    box.innerHTML = svg;
  };

  // 4. TRUNG TÂM IN ẤN TOÀN DIỆN
  window.renderPrintCenterLists = function () {
    const oq = (document.getElementById('print-center-order-search')?.value || '').trim().toLowerCase();
    const iq = (document.getElementById('print-center-item-search')?.value || '').trim().toLowerCase();
    const pq = (document.getElementById('print-center-partner-search')?.value || '').trim().toLowerCase();

    const ordersBox = document.getElementById('print-center-orders-list');
    if (ordersBox) {
      const orders = appState.orders.filter(o => {
        const c = appState.customers.find(x => x.id === o.customerId);
        return !oq || viMatch(`${o.id} ${c?.name || ''}`, oq);
      }).slice(0, 12);
      ordersBox.innerHTML = orders.length === 0
        ? '<div class="text-slate-400 italic py-2">Không có đơn hàng khớp.</div>'
        : orders.map(o => {
          const c = appState.customers.find(x => x.id === o.customerId);
          return `
            <div class="p-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">${o.id} — ${c?.name || 'Khách lẻ'}</div>
                <div class="text-[10px] text-slate-500 whitespace-nowrap">${formatDate(o.date)} • ${formatVND(o.total)}</div>
              </div>
              <button onclick="openInvoicePrintPreview('${o.id}')" class="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold text-[10px] shrink-0">In HĐ</button>
            </div>
          `;
        }).join('');
    }

    const itemsBox = document.getElementById('print-center-items-list');
    if (itemsBox) {
      const items = appState.items.filter(it => !iq || viMatch(`${it.name} ${it.serial} ${it.id} ${it.sku || ''}`, iq)).slice(0, 12);
      itemsBox.innerHTML = items.length === 0
        ? '<div class="text-slate-400 italic py-2">Không có sản phẩm khớp.</div>'
        : items.map(it => `
          <div class="p-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
            <div class="min-w-0">
              <div class="font-bold text-slate-900 truncate">${it.name}</div>
              <div class="text-[10px] text-slate-500 truncate">${formatSerialDisplay(it)} • ${formatVND(it.sellPrice)}</div>
            </div>
            <div class="flex gap-1 shrink-0">
              <button onclick="printBarcodeLabel('${it.id}')" class="px-2 py-1 rounded-lg bg-slate-800 text-white font-bold text-[10px]">Tem</button>
              <button onclick="printImportSlip('${it.id}')" class="px-2 py-1 rounded-lg bg-amber-100 text-amber-900 font-bold text-[10px]">Phiếu Nhập</button>
            </div>
          </div>
        `).join('');
    }

    const partnersBox = document.getElementById('print-center-partners-list');
    if (partnersBox) {
      const partners = appState.customers.filter(p => !pq || viMatch(`${p.name} ${p.phone || ''}`, pq)).slice(0, 15);
      partnersBox.innerHTML = partners.length === 0
        ? '<div class="text-slate-400 italic py-2">Không tìm thấy đối tác khớp.</div>'
        : partners.map(p => {
          const st = getPartnerLedgerStats(p);
          const roleBadge = p.role === 'BOTH' ? 'KH & NCC' : p.role === 'SUPPLIER' ? 'NCC' : 'Khách hàng';
          return `
            <div class="p-2 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">${p.name} <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[9px]">${roleBadge}</span></div>
                <div class="text-[10px] text-slate-500 whitespace-nowrap">
                  KH nợ LCL: <strong class="text-blue-700">${formatVND(st.receivableDebt)}</strong> • LCL nợ NCC: <strong class="text-rose-600">${formatSensitiveVND(st.payableDebt)}</strong>
                </div>
              </div>
              <button onclick="printPartnerDebtStatement('${p.id}')" class="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px] shrink-0">Đối Chiếu A4</button>
            </div>
          `;
        }).join('');
    }

    const returnsBox = document.getElementById('print-center-returns-list');
    if (returnsBox) {
      const custRets = (appState.returns || []).slice(0, 4).map(r => `
        <div class="p-1.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 text-[11px]">
          <span class="truncate font-semibold">Đổi/Trả KH: <strong>${r.id}</strong> (${r.customerName})</span>
          <button onclick="printReturnReceipt('${r.id}')" class="px-2 py-0.5 rounded bg-indigo-600 text-white font-bold text-[10px] shrink-0">In Phiếu</button>
        </div>
      `);
      const suppRets = (appState.supplierReturns || []).slice(0, 4).map(sr => `
        <div class="p-1.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2 text-[11px]">
          <span class="truncate font-semibold">Trả NCC: <strong>${sr.code}</strong> (${sr.supplierName})</span>
          <button onclick="printSupplierReturnReceipt('${sr.id}')" class="px-2 py-0.5 rounded bg-amber-600 text-white font-bold text-[10px] shrink-0">In Phiếu</button>
        </div>
      `);
      returnsBox.innerHTML = [...custRets, ...suppRets].join('');
    }
  };

  window.printComprehensiveReportA4 = function (reportType) {
    let title = '';
    let bodyHtml = '';

    if (reportType === 'REVENUE_PROFIT') {
      title = 'BÁO CÁO DOANH THU & LỢI NHUẬN TỔNG HỢP';
      let totalRev = 0, totalCost = 0;
      const rows = appState.orders.map((o, idx) => {
        const c = appState.customers.find(x => x.id === o.customerId);
        let cost = 0;
        (o.items || []).forEach(oi => {
          const inv = appState.items.find(i => i.id === oi.itemId);
          if (inv) cost += getItemTotalCost(inv);
        });
        const rev = Number(o.total) || 0;
        const gross = rev - cost;
        const pct = rev > 0 ? ((gross / rev) * 100).toFixed(1) : '0.0';
        totalRev += rev;
        totalCost += cost;
        return `
          <tr>
            <td class="border border-slate-300 p-1.5 text-center">${idx + 1}</td>
            <td class="border border-slate-300 p-1.5 font-bold whitespace-nowrap">${o.id}</td>
            <td class="border border-slate-300 p-1.5 text-center whitespace-nowrap">${formatDate(o.date)}</td>
            <td class="border border-slate-300 p-1.5">${c ? c.name : 'Khách lẻ'}</td>
            <td class="border border-slate-300 p-1.5 text-right whitespace-nowrap">${formatDots(rev)} đ</td>
            <td class="border border-slate-300 p-1.5 text-right whitespace-nowrap">${formatDots(cost)} đ</td>
            <td class="border border-slate-300 p-1.5 text-right font-bold whitespace-nowrap">${formatDots(gross)} đ</td>
            <td class="border border-slate-300 p-1.5 text-right whitespace-nowrap">${pct}%</td>
          </tr>
        `;
      }).join('');
      const grossAll = totalRev - totalCost;
      const extraInc = appState.financeRecords.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
      const totalExp = appState.financeRecords.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
      const netAll = grossAll + extraInc - totalExp;
      bodyHtml = `
        <table class="w-full border-collapse border border-slate-300 text-xs">
          <thead class="bg-slate-100">
            <tr>
              <th class="border border-slate-300 p-1.5 w-8">STT</th>
              <th class="border border-slate-300 p-1.5 text-left">Mã Đơn</th>
              <th class="border border-slate-300 p-1.5">Ngày</th>
              <th class="border border-slate-300 p-1.5 text-left">Khách Hàng</th>
              <th class="border border-slate-300 p-1.5 text-right">Doanh Thu</th>
              <th class="border border-slate-300 p-1.5 text-right">Giá Vốn</th>
              <th class="border border-slate-300 p-1.5 text-right">Lãi Gộp</th>
              <th class="border border-slate-300 p-1.5 text-right">Tỷ Trọng %</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            <tr class="bg-slate-50 font-extrabold">
              <td colspan="4" class="border border-slate-300 p-2 text-right">TỔNG CỘNG BÁN HÀNG:</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(totalRev)} đ</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(totalCost)} đ</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(grossAll)} đ</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${totalRev > 0 ? ((grossAll / totalRev) * 100).toFixed(1) : '0.0'}%</td>
            </tr>
          </tbody>
        </table>
        <div class="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-300 space-y-1 text-xs">
          <div>• Thu dịch vụ lẻ / thu khác: <strong>+${formatDots(extraInc)} đ</strong></div>
          <div>• Tổng chi phí vận hành: <strong>-${formatDots(totalExp)} đ</strong></div>
          <div class="text-sm font-black text-indigo-800 pt-1 border-t border-slate-300">• LỢI NHUẬN RÒNG THỰC TẾ: ${formatDots(netAll)} đ</div>
        </div>
      `;
    } else if (reportType === 'INVENTORY_STOCK') {
      title = 'BÁO CÁO KIỂM KHO & GIÁ TRỊ TỒN KHO HIỆN TẠI';
      const avail = appState.items.filter(i => i.status === 'AVAILABLE');
      const gMap = new Map();
      avail.forEach(it => {
        const k = `${it.name}__${getItemTotalCost(it)}__${it.sellPrice}`;
        if (!gMap.has(k)) gMap.set(k, { name: it.name, category: it.category, qty: 0, cost: getItemTotalCost(it), sell: Number(it.sellPrice) || 0 });
        gMap.get(k).qty++;
      });
      const list = Array.from(gMap.values());
      const sumCost = list.reduce((s, x) => s + x.qty * x.cost, 0);
      const sumSell = list.reduce((s, x) => s + x.qty * x.sell, 0);
      bodyHtml = `
        <table class="w-full border-collapse border border-slate-300 text-xs">
          <thead class="bg-slate-100">
            <tr>
              <th class="border border-slate-300 p-1.5 w-8">STT</th>
              <th class="border border-slate-300 p-1.5 text-left">Danh Mục</th>
              <th class="border border-slate-300 p-1.5 text-left">Tên Sản Phẩm / Cấu Hình</th>
              <th class="border border-slate-300 p-1.5 text-center">SL Tồn</th>
              <th class="border border-slate-300 p-1.5 text-right">Đơn Giá Vốn</th>
              <th class="border border-slate-300 p-1.5 text-right">Tổng Tiền Vốn</th>
              <th class="border border-slate-300 p-1.5 text-right">Giá Bán Lẻ</th>
            </tr>
          </thead>
          <tbody>
            ${list.map((r, i) => `
              <tr>
                <td class="border border-slate-300 p-1.5 text-center">${i + 1}</td>
                <td class="border border-slate-300 p-1.5">${r.category}</td>
                <td class="border border-slate-300 p-1.5 font-bold">${r.name}</td>
                <td class="border border-slate-300 p-1.5 text-center font-extrabold whitespace-nowrap">${r.qty}</td>
                <td class="border border-slate-300 p-1.5 text-right whitespace-nowrap">${formatDots(r.cost)} đ</td>
                <td class="border border-slate-300 p-1.5 text-right font-bold whitespace-nowrap">${formatDots(r.qty * r.cost)} đ</td>
                <td class="border border-slate-300 p-1.5 text-right whitespace-nowrap">${formatDots(r.sell)} đ</td>
              </tr>
            `).join('')}
            <tr class="bg-slate-50 font-extrabold">
              <td colspan="3" class="border border-slate-300 p-2 text-right">TỔNG TỒN KHO (${avail.length} SẢN PHẨM):</td>
              <td class="border border-slate-300 p-2 text-center whitespace-nowrap">${avail.length}</td>
              <td class="border border-slate-300 p-2"></td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(sumCost)} đ</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(sumSell)} đ</td>
            </tr>
          </tbody>
        </table>
      `;
    } else if (reportType === 'DEBT_SUMMARY') {
      title = 'BẢNG TỔNG HỢP CÔNG NỢ KHÁCH HÀNG & NHÀ CUNG CẤP';
      const rows = appState.customers.map(p => ({ p, st: getPartnerLedgerStats(p) }))
        .filter(x => x.st.receivableDebt > 0 || x.st.payableDebt > 0);
      const sumRecv = rows.reduce((s, x) => s + x.st.receivableDebt, 0);
      const sumPay = rows.reduce((s, x) => s + x.st.payableDebt, 0);
      bodyHtml = `
        <table class="w-full border-collapse border border-slate-300 text-xs">
          <thead class="bg-slate-100">
            <tr>
              <th class="border border-slate-300 p-1.5 w-8">STT</th>
              <th class="border border-slate-300 p-1.5 text-left">Đối Tác</th>
              <th class="border border-slate-300 p-1.5">SĐT</th>
              <th class="border border-slate-300 p-1.5 text-right whitespace-nowrap">Khách Nợ LCL (Phải Thu)</th>
              <th class="border border-slate-300 p-1.5 text-right whitespace-nowrap">LCL Nợ NCC (Phải Trả)</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((x, i) => `
              <tr>
                <td class="border border-slate-300 p-1.5 text-center">${i + 1}</td>
                <td class="border border-slate-300 p-1.5 font-bold">${x.p.name}</td>
                <td class="border border-slate-300 p-1.5 text-center whitespace-nowrap">${x.p.phone || '—'}</td>
                <td class="border border-slate-300 p-1.5 text-right font-bold text-blue-700 whitespace-nowrap">${formatDots(x.st.receivableDebt)} đ</td>
                <td class="border border-slate-300 p-1.5 text-right font-bold text-rose-600 whitespace-nowrap">${formatDots(x.st.payableDebt)} đ</td>
              </tr>
            `).join('')}
            <tr class="bg-slate-50 font-extrabold">
              <td colspan="3" class="border border-slate-300 p-2 text-right">TỔNG CÔNG NỢ HAI CHIỀU:</td>
              <td class="border border-slate-300 p-2 text-right text-blue-700 whitespace-nowrap">${formatDots(sumRecv)} đ</td>
              <td class="border border-slate-300 p-2 text-right text-rose-600 whitespace-nowrap">${formatDots(sumPay)} đ</td>
            </tr>
          </tbody>
        </table>
      `;
    } else {
      title = 'SỔ TỔNG HỢP THU CHI & DỊCH VỤ';
      const inc = appState.financeRecords.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
      const exp = appState.financeRecords.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
      bodyHtml = `
        <table class="w-full border-collapse border border-slate-300 text-xs">
          <thead class="bg-slate-100">
            <tr>
              <th class="border border-slate-300 p-1.5 w-8">STT</th>
              <th class="border border-slate-300 p-1.5">Ngày</th>
              <th class="border border-slate-300 p-1.5 text-left">Loại / Nhóm</th>
              <th class="border border-slate-300 p-1.5 text-left">Nội Dung Chi Tiết</th>
              <th class="border border-slate-300 p-1.5 text-right">Số Tiền</th>
            </tr>
          </thead>
          <tbody>
            ${appState.financeRecords.map((f, i) => `
              <tr>
                <td class="border border-slate-300 p-1.5 text-center">${i + 1}</td>
                <td class="border border-slate-300 p-1.5 text-center whitespace-nowrap">${formatDate(f.date)}</td>
                <td class="border border-slate-300 p-1.5">${f.type === 'INCOME' ? 'Thu' : 'Chi'} • ${f.category}</td>
                <td class="border border-slate-300 p-1.5 font-semibold">${f.title}</td>
                <td class="border border-slate-300 p-1.5 text-right font-bold whitespace-nowrap">${f.type === 'INCOME' ? '+' : '-'}${formatDots(f.amount)} đ</td>
              </tr>
            `).join('')}
            <tr class="bg-slate-50 font-extrabold">
              <td colspan="4" class="border border-slate-300 p-2 text-right">TỔNG THU: +${formatDots(inc)} đ • TỔNG CHI: -${formatDots(exp)} đ • CHÊNH LỆCH:</td>
              <td class="border border-slate-300 p-2 text-right whitespace-nowrap">${formatDots(inc - exp)} đ</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    const standardHtml = `
      <div class="max-w-4xl mx-auto p-5 bg-white text-slate-900 text-xs space-y-4">
        ${getPrintCompanyHeaderHtml()}
        <div class="text-center">
          <h2 class="text-lg font-extrabold text-red-700 uppercase">${title}</h2>
          <div class="text-[11px] text-slate-500">Ngày lập báo cáo: <strong>${formatDate(getTodayStr())}</strong></div>
        </div>
        ${bodyHtml}
        <div class="grid grid-cols-2 gap-8 pt-6 text-center font-bold">
          <div>NGƯỜI LẬP BIỂU<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
          <div>GIÁM ĐỐC / ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, đóng dấu)</span></div>
        </div>
      </div>
    `;
    showManagedPrintPreview({
      type: 'STANDARD',
      supportsThermal: false,
      title,
      standardHtml
    });
  };

  // 5. BÁO GIÁ COMBO DỰNG PC + TÙY CHỌN ẨN/HIỆN CỘT HÌNH ẢNH
  window._quoteShowImages = false;

  window.toggleQuoteShowImages = function (checked) {
    window._quoteShowImages = Boolean(checked);
    if (typeof renderQuoteRows === 'function') renderQuoteRows();
  };

  window.exportBuildPcToQuote = function () {
    if (!Array.isArray(buildPcCart) || buildPcCart.length === 0) {
      if (typeof showToast === 'function') showToast('Chưa có linh kiện nào trong cấu hình PC!', 'error');
      return;
    }
    const pcName = (document.getElementById('build-pc-name')?.value || 'Bộ PC LCL Custom').trim();
    const custId = document.getElementById('build-pc-customer')?.value || '';
    const mode = typeof getSelectedBuildPcDisplayMode === 'function' ? getSelectedBuildPcDisplayMode() : 'COMBO';
    const comboGroupId = 'PC-COMBO-' + Date.now().toString().slice(-5);
    const comboTotal = buildPcCart.reduce((s, c) => s + (Number(c.price) || 0), 0);

    if (mode === 'COMBO') {
      quoteRows = buildPcCart.map((c, idx) => ({
        itemId: c.itemId || '',
        imageUrl: c.imageUrl || '',
        name: c.name,
        qty: 1,
        price: idx === 0 ? comboTotal : 0,
        warranty: `${c.warrantyMonths || 12} Tháng`,
        note: c.note || (c.isPlanned ? 'Hàng đặt mới' : (c.isNew ? 'Linh kiện New 100%' : 'Linh kiện cũ chọn lọc')),
        comboGroupId,
        comboTitle: pcName,
        comboTotalPrice: comboTotal,
        comboSize: buildPcCart.length,
        comboIndex: idx
      }));
    } else {
      quoteRows = buildPcCart.map(c => ({
        itemId: c.itemId || '',
        imageUrl: c.imageUrl || '',
        name: `${c.isPlanned ? '[DỰ KIẾN] ' : `[${c.isNew ? 'MỚI' : 'CŨ'}] `}${c.name}`,
        qty: 1,
        price: Number(c.price) || 0,
        warranty: `${c.warrantyMonths || 12} Tháng`,
        note: c.note || ''
      }));
    }

    if (typeof closeModal === 'function') closeModal('modal-build-pc');
    if (typeof switchTab === 'function') switchTab('quotes');
    if (custId) {
      const cObj = appState.customers.find(x => x.id === custId);
      if (cObj) {
        document.getElementById('quote-customer-name').value = cObj.name || '';
        document.getElementById('quote-customer-phone').value = cObj.phone || '';
        document.getElementById('quote-customer-address').value = cObj.address || '';
      }
    }
    if (typeof renderQuoteRows === 'function') renderQuoteRows();
    if (typeof showToast === 'function') {
      showToast(mode === 'COMBO'
        ? `Đã xuất "${pcName}" sang Báo Giá (liệt kê từng linh kiện, gộp chung Đơn giá & Thành tiền)!`
        : 'Đã chuyển cấu hình chi tiết từng linh kiện sang Bảng Báo Giá!');
    }
  };

  window.updateQuoteComboGroupTotal = function (comboGroupId, rawVal) {
    const newTotal = parseMoney(rawVal);
    let firstDone = false;
    quoteRows.forEach(r => {
      if (r.comboGroupId === comboGroupId) {
        r.comboTotalPrice = newTotal;
        r.price = !firstDone ? newTotal : 0;
        firstDone = true;
      }
    });
    if (typeof recalcQuoteTotal === 'function') recalcQuoteTotal();
  };

  const origRenderQuoteRows = window.renderQuoteRows;
  window.renderQuoteRows = function () {
    const box = document.getElementById('quote-rows-container');
    if (!box) return;
    const showImg = Boolean(window._quoteShowImages || document.getElementById('quote-show-images-toggle')?.checked);
    const hasCombo = quoteRows.some(r => r.comboGroupId);

    if (!hasCombo && showImg && typeof origRenderQuoteRows === 'function') {
      origRenderQuoteRows.apply(this, arguments);
      return;
    }

    let html = '';
    const renderedCombos = new Set();

    quoteRows.forEach((r, idx) => {
      if (r.comboGroupId) {
        if (renderedCombos.has(r.comboGroupId)) return;
        renderedCombos.add(r.comboGroupId);
        const members = quoteRows.map((m, mIdx) => ({ m, mIdx })).filter(x => x.m.comboGroupId === r.comboGroupId);
        const comboPrice = Number(members[0]?.m.comboTotalPrice ?? members[0]?.m.price) || 0;

        html += `
          <div class="p-3.5 rounded-2xl bg-indigo-50/60 border-2 border-indigo-300 space-y-2.5">
            <div class="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-indigo-200">
              <div class="flex items-center gap-2 flex-1 min-w-[220px]">
                <span class="px-2 py-0.5 rounded bg-indigo-600 text-white font-extrabold text-[10px]">COMBO BỘ PC</span>
                <input type="text" value="${(r.comboTitle || 'Bộ PC LCL Custom').replace(/"/g, '&quot;')}" oninput="quoteRows.forEach(x => { if(x.comboGroupId==='${r.comboGroupId}') x.comboTitle = this.value; })" class="flex-1 px-2.5 py-1 rounded-lg border border-indigo-300 bg-white font-extrabold text-indigo-950">
              </div>
              <div class="flex items-center gap-2">
                <span class="font-bold text-slate-700">Giá trọn gói cả bộ (₫):</span>
                <input type="text" value="${formatDots(comboPrice)}" oninput="formatMoneyInput(this); updateQuoteComboGroupTotal('${r.comboGroupId}', this.value)" class="w-36 px-2.5 py-1 rounded-lg border border-red-300 bg-white font-black text-red-600 text-right">
              </div>
            </div>
            <div class="space-y-1.5">
              ${members.map(({ m, mIdx }, subI) => `
                <div class="grid grid-cols-12 gap-1.5 items-center bg-white p-2 rounded-xl border border-slate-200">
                  <div class="col-span-1 text-center font-bold text-slate-400">#${subI + 1}</div>
                  <div class="col-span-5">
                    <input type="text" value="${(m.name || '').replace(/"/g, '&quot;')}" onchange="updateQuoteRow(${mIdx}, 'name', this.value)" class="w-full px-2 py-1 rounded border border-slate-200 font-bold text-slate-900">
                  </div>
                  <div class="col-span-1">
                    <input type="number" min="1" value="${m.qty || 1}" onchange="updateQuoteRow(${mIdx}, 'qty', this.value)" class="w-full px-1 py-1 rounded border border-slate-200 text-center font-bold">
                  </div>
                  <div class="col-span-2">
                    <input type="text" value="${(m.warranty || '12 Tháng').replace(/"/g, '&quot;')}" onchange="updateQuoteRow(${mIdx}, 'warranty', this.value)" placeholder="Bảo hành..." class="w-full px-2 py-1 rounded border border-slate-200 text-center font-semibold text-blue-700">
                  </div>
                  <div class="col-span-2">
                    <input type="text" value="${(m.note || '').replace(/"/g, '&quot;')}" onchange="updateQuoteRow(${mIdx}, 'note', this.value)" placeholder="Ghi chú..." class="w-full px-2 py-1 rounded border border-slate-200">
                  </div>
                  <div class="col-span-1 text-center">
                    <button type="button" onclick="removeQuoteRow(${mIdx})" class="text-rose-500 hover:text-rose-700 font-bold"><i class="fa-solid fa-trash"></i></button>
                  </div>
                </div>
              `).join('')}
            </div>
          </div>
        `;
      } else {
        const lineTotal = (Number(r.qty) || 1) * (Number(r.price) || 0);
        html += `
          <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 relative">
            <div class="grid grid-cols-12 gap-2 items-center">
              ${showImg ? `
                <div class="col-span-2 sm:col-span-1 flex flex-col items-center">
                  <span class="text-[9px] font-bold text-slate-400 mb-0.5">#${idx + 1}</span>
                  <img id="quote-img-prev-${idx}" src="${r.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=SP'}" onerror="this.src='https://placehold.co/80x60/f1f5f9/64748b?text=SP'" class="w-11 h-9 object-cover rounded-lg border border-slate-200 bg-white">
                </div>
              ` : `
                <div class="col-span-1 text-center font-extrabold text-slate-400">#${idx + 1}</div>
              `}
              <div class="${showImg ? 'col-span-10 sm:col-span-5' : 'col-span-11 sm:col-span-5'} relative">
                <label class="text-[9px] font-bold text-slate-500 uppercase">Sản phẩm / Cấu hình (Gõ tìm từ kho)</label>
                <input type="text" value="${(r.name || '').replace(/"/g, '&quot;')}" oninput="handleQuoteProductSearch(${idx}, this.value)" onfocus="handleQuoteProductSearch(${idx}, this.value)" placeholder="Gõ tên SP tìm từ kho..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold">
                <div id="quote-sug-${idx}" class="hidden absolute left-0 right-0 top-full mt-1 bg-white rounded-xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto z-40 divide-y divide-slate-100"></div>
              </div>
              <div class="col-span-3 sm:col-span-1">
                <label class="text-[9px] font-bold text-slate-500 uppercase">SL</label>
                <input type="number" value="${r.qty}" min="1" onchange="updateQuoteRow(${idx}, 'qty', this.value)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-center font-bold">
              </div>
              <div class="col-span-5 sm:col-span-2">
                <label class="text-[9px] font-bold text-slate-500 uppercase">Đơn giá (₫)</label>
                <input type="text" value="${formatDots(r.price)}" oninput="formatMoneyInput(this); updateQuoteRow(${idx}, 'price', this.value)" class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-right font-bold text-red-600">
              </div>
              <div class="col-span-4 sm:col-span-2">
                <label class="text-[9px] font-bold text-slate-500 uppercase">Bảo hành</label>
                <input type="text" value="${r.warranty || '12 Tháng'}" onchange="updateQuoteRow(${idx}, 'warranty', this.value)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-center font-semibold">
              </div>
              <div class="col-span-12 sm:col-span-1 flex items-center justify-end gap-1 pt-3">
                <button type="button" onclick="removeQuoteRow(${idx})" class="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600"><i class="fa-solid fa-trash"></i></button>
              </div>
            </div>
            <div class="grid grid-cols-12 gap-2 items-center">
              ${showImg ? `
                <div class="col-span-12 sm:col-span-6">
                  <input type="text" value="${(r.imageUrl || '').replace(/"/g, '&quot;')}" onchange="updateQuoteRow(${idx}, 'imageUrl', this.value)" placeholder="Link ảnh sản phẩm (tùy chọn)..." class="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]">
                </div>
              ` : ''}
              <div class="${showImg ? 'col-span-8 sm:col-span-4' : 'col-span-8 sm:col-span-9'}">
                <input type="text" value="${(r.note || '').replace(/"/g, '&quot;')}" onchange="updateQuoteRow(${idx}, 'note', this.value)" placeholder="Ghi chú cấu hình / quà tặng..." class="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]">
              </div>
              <div class="${showImg ? 'col-span-4 sm:col-span-2' : 'col-span-4 sm:col-span-3'} text-right font-extrabold text-slate-800 whitespace-nowrap">
                ${formatVND(lineTotal)}
              </div>
            </div>
          </div>
        `;
      }
    });

    box.innerHTML = html;
    if (typeof recalcQuoteTotal === 'function') recalcQuoteTotal();
  };

  window.printQuoteA4 = function (quoteId) {
    const q = appState.quotes.find(x => x.id === quoteId);
    if (!q) return;
    const includeImg = Boolean(window._quoteShowImages || document.getElementById('quote-show-images-toggle')?.checked);
    document.getElementById('print-preview-title').textContent = `Bảng Báo Giá A4 — ${q.id}`;

    let tbodyHtml = '';
    let sttCounter = 0;
    const renderedComboIds = new Set();

    (q.items || []).forEach((r) => {
      if (r.comboGroupId) {
        if (renderedComboIds.has(r.comboGroupId)) return;
        renderedComboIds.add(r.comboGroupId);
        const members = q.items.filter(x => x.comboGroupId === r.comboGroupId);
        const comboPrice = Number(members[0]?.comboTotalPrice ?? members[0]?.price) || 0;
        const maxWarr = members.reduce((m, x) => x.warranty || m, '36 tháng');
        sttCounter++;
        const descLines = members.map(m => `<div>- ${m.name}${m.note ? ` <span class="text-slate-600">(${m.note})</span>` : ''}</div>`).join('');
        tbodyHtml += `
          <tr>
            <td class="border border-slate-500 p-2 text-center font-bold align-middle">${sttCounter}</td>
            ${includeImg ? `<td class="border border-slate-500 p-1.5 text-center align-middle"><img src="${r.imageUrl || 'https://placehold.co/120x100/f1f5f9/64748b?text=PC'}" onerror="this.src='https://placehold.co/120x100/f1f5f9/64748b?text=PC'" class="w-24 h-20 object-contain mx-auto"></td>` : ''}
            <td class="border border-slate-500 p-2 align-top leading-snug">
              <div class="font-extrabold text-slate-900">${r.comboTitle || 'Bộ máy vi tính:'}</div>
              <div class="italic text-slate-700 text-[11px] mb-1">Thông tin sản phẩm:</div>
              <div class="space-y-0.5 text-[11px] text-slate-900">${descLines}</div>
            </td>
            <td class="border border-slate-500 p-2 text-right font-semibold whitespace-nowrap align-middle">${formatDots(comboPrice)}</td>
            <td class="border border-slate-500 p-2 text-center whitespace-nowrap align-middle">Bộ</td>
            <td class="border border-slate-500 p-2 text-center font-bold whitespace-nowrap align-middle">1</td>
            <td class="border border-slate-500 p-2 text-right font-extrabold text-slate-900 whitespace-nowrap align-middle">${formatDots(comboPrice)}</td>
            <td class="border border-slate-500 p-2 text-center whitespace-nowrap align-middle">${maxWarr}</td>
          </tr>
        `;
      } else {
        sttCounter++;
        const isFree = Number(r.price) <= 0;
        const unitLabel = /bộ|pc/i.test(r.name || '') ? 'Bộ' : 'C';
        tbodyHtml += `
          <tr>
            <td class="border border-slate-500 p-2 text-center font-bold align-middle">${sttCounter}</td>
            ${includeImg ? `<td class="border border-slate-500 p-1.5 text-center align-middle"><img src="${r.imageUrl || 'https://placehold.co/120x100/f1f5f9/64748b?text=LCL'}" onerror="this.src='https://placehold.co/120x100/f1f5f9/64748b?text=LCL'" class="w-24 h-20 object-contain mx-auto"></td>` : ''}
            <td class="border border-slate-500 p-2 align-middle leading-snug">
              <div class="font-bold text-slate-900">${r.name}</div>
              ${r.note ? `<div class="text-[11px] text-slate-700 mt-0.5">${r.note}</div>` : ''}
            </td>
            <td class="border border-slate-500 p-2 text-right font-semibold whitespace-nowrap align-middle">${isFree ? 'KM' : formatDots(r.price)}</td>
            <td class="border border-slate-500 p-2 text-center whitespace-nowrap align-middle">${unitLabel}</td>
            <td class="border border-slate-500 p-2 text-center font-bold whitespace-nowrap align-middle">${r.qty}</td>
            <td class="border border-slate-500 p-2 text-right font-extrabold text-slate-900 whitespace-nowrap align-middle">${isFree ? 'KM' : formatDots(r.qty * r.price)}</td>
            <td class="border border-slate-500 p-2 text-center whitespace-nowrap align-middle">${isFree ? '' : (r.warranty || '')}</td>
          </tr>
        `;
      }
    });

    const totalColspan = includeImg ? 6 : 5;
    const standardHtml = `
      <div class="max-w-4xl mx-auto p-4 bg-white text-slate-900 text-xs">
        ${getPrintCompanyHeaderHtml()}
        <div class="text-center mb-2">
          <h2 class="text-lg font-extrabold text-slate-900 uppercase tracking-tight">BẢNG BÁO GIÁ MÁY VI TÍNH</h2>
        </div>
        <div class="text-right italic text-[11px] text-slate-700 mb-2">Thanh Hoá, ngày ${formatDate(q.date)}</div>
        <div class="mb-2 text-[11px] leading-relaxed">
          <div class="font-bold underline">Kính gửi: ${q.customerName}${q.customerPhone ? ` — SĐT: ${q.customerPhone}` : ''}</div>
          ${q.customerAddress ? `<div>Địa chỉ: ${q.customerAddress}</div>` : ''}
          <div class="mt-1">Lời đầu tiên, xin trân trọng cảm ơn quý khách hàng đã quan tâm đến sản phẩm của công ty chúng tôi. LCL xin gửi đến quý khách hàng bảng báo giá các sản phẩm máy tính với chi tiết như sau:</div>
        </div>
        <table class="w-full border-collapse border border-slate-500 text-xs">
          <thead class="bg-slate-200 text-slate-900">
            <tr>
              <th class="border border-slate-500 p-2 w-10 text-center">STT</th>
              ${includeImg ? '<th class="border border-slate-500 p-2 w-28 text-center">Tên thiết bị</th>' : ''}
              <th class="border border-slate-500 p-2 text-center">Mô tả chi tiết</th>
              <th class="border border-slate-500 p-2 w-24 text-center whitespace-nowrap">Đơn giá<br>(VND)</th>
              <th class="border border-slate-500 p-2 w-12 text-center whitespace-nowrap">ĐVT</th>
              <th class="border border-slate-500 p-2 w-10 text-center whitespace-nowrap">SL</th>
              <th class="border border-slate-500 p-2 w-28 text-center whitespace-nowrap">Thành tiền<br>(VND)</th>
              <th class="border border-slate-500 p-2 w-24 text-center whitespace-nowrap">Bảo<br>Hành</th>
            </tr>
          </thead>
          <tbody>
            ${tbodyHtml}
            <tr class="font-extrabold">
              <td colspan="${totalColspan}" class="border border-slate-500 p-2 text-right underline">Tổng cộng:</td>
              <td class="border border-slate-500 p-2 text-right text-slate-900 whitespace-nowrap">${formatDots(q.total)}</td>
              <td class="border border-slate-500 p-2"></td>
            </tr>
          </tbody>
        </table>
        <div class="mt-2 italic text-[11px]"><strong>Bằng chữ:</strong> ${numberToVietnameseWords(q.total)}</div>
        <div class="mt-2 italic text-[11px] space-y-0.5 text-slate-800">
          <div><strong class="underline">Lưu ý:</strong> Giá trên đã bao gồm thuế VAT</div>
          <div class="pl-10">Báo giá trên có hiệu lực ${q.validDays || 7} ngày kể từ ngày báo giá, giá trên có thể thay đổi theo từng thời điểm.</div>
        </div>
        <div class="grid grid-cols-2 gap-8 mt-6 text-center font-bold">
          <div>XÁC NHẬN CỦA KHÁCH HÀNG<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
          <div>ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, đóng dấu & ghi rõ họ tên)</span></div>
        </div>
      </div>
    `;
    showManagedPrintPreview({
      type: 'STANDARD',
      supportsThermal: false,
      title: `Bảng Báo Giá A4 — ${q.id}`,
      standardHtml
    });
  };

  // 6. PHÂN HỆ ĐỔI / TRẢ HÀNG 2 TAB ĐỒNG BỘ + TRẢ HÀNG NCC CHUẨN HÓA (SỬA DỨT ĐIỂM LỖI SCOPE, LỌC PHIẾU & GOM NHÓM LỊCH SỬ)
  window._inlineSupReturnMap = window._inlineSupReturnMap || {};

  window.switchReturnsMainWorkspaceTab = function (tab) {
    const custWs = document.getElementById('returns-cust-main-workspace');
    const suppWs = document.getElementById('returns-supp-main-workspace');
    const btnCust = document.getElementById('btn-returns-main-tab-cust');
    const btnSupp = document.getElementById('btn-returns-main-tab-supp');

    if (tab === 'SUPP') {
      custWs?.classList.add('hidden');
      suppWs?.classList.remove('hidden');
      if (btnSupp) btnSupp.className = 'px-4 py-2 rounded-lg bg-amber-600 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5';
      if (btnCust) btnCust.className = 'px-4 py-2 rounded-lg text-slate-700 hover:bg-white font-extrabold text-xs flex items-center gap-1.5';
      populateInlineSupplierSelect();
      onInlineSupplierSelectChange();
      renderInlineSupplierReturnsHistory();
    } else {
      suppWs?.classList.add('hidden');
      custWs?.classList.remove('hidden');
      if (btnCust) btnCust.className = 'px-4 py-2 rounded-lg bg-indigo-600 text-white font-extrabold text-xs shadow-xs flex items-center gap-1.5';
      if (btnSupp) btnSupp.className = 'px-4 py-2 rounded-lg text-slate-700 hover:bg-white font-extrabold text-xs flex items-center gap-1.5';
      if (typeof renderReturnsTab === 'function') renderReturnsTab();
    }
  };

  function populateInlineSupplierSelect() {
    const sel = document.getElementById('inline-ret-sup-select');
    if (!sel) return;
    const cur = sel.value;
    const customers = Array.isArray(appState?.customers) ? appState.customers : [];
    const seenIds = new Set();
    const supps = [];

    customers.forEach(c => {
      if (c && (c.role === 'SUPPLIER' || c.role === 'BOTH')) {
        const cid = String(c.id || '').trim();
        if (cid && !seenIds.has(cid)) {
          seenIds.add(cid);
          supps.push({ id: cid, name: c.name });
        }
      }
    });

    (appState?.items || []).forEach(it => {
      if (String(it.status || '').trim().toUpperCase() === 'RETURNED_SUPPLIER') return;
      const info = resolveItemSupplierDisplay(it);
      if (info.supplierId && !seenIds.has(info.supplierId)) {
        seenIds.add(info.supplierId);
        supps.push({ id: info.supplierId, name: info.supplierName });
      }
    });

    sel.innerHTML = `<option value="">-- Tất cả Nhà Cung Cấp (${supps.length}) --</option>` +
      supps.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    if (cur && supps.some(s => s.id === cur)) sel.value = cur;
    const dInp = document.getElementById('inline-ret-sup-date');
    if (dInp && !dInp.value) dInp.value = getTodayStr();
  }

  window.onInlineSupplierSelectChange = function () {
    const supId = (document.getElementById('inline-ret-sup-select')?.value || '').trim();
    const batchSel = document.getElementById('inline-ret-sup-batch-select');
    if (batchSel) {
      const prevBatch = batchSel.value;
      const batches = getSupplierReturnBatchesList(supId);
      const totalAvailUnits = batches.reduce((s, b) => s + b.availableQty, 0);
      const headerLabel = supId
        ? `-- Tất cả phiếu nhập của NCC này (${batches.length} phiếu • ${totalAvailUnits} SP sẵn trả) --`
        : `-- Tất cả phiếu nhập còn tồn kho (${batches.length} phiếu • ${totalAvailUnits} SP sẵn trả) --`;
      batchSel.innerHTML = `<option value="">${headerLabel}</option>` +
        batches.map(b => {
          const supSuffix = !supId && b.supplierName ? ` • ${b.supplierName}` : '';
          const availLabel = b.availableQty > 0
            ? `${b.availableQty}/${b.totalQty} SP sẵn trả`
            : `0/${b.totalQty} SP (đã xuất hết)`;
          return `<option value="${b.batchCode}">${b.batchCode} • ${formatDate(b.date)}${supSuffix} (${availLabel})</option>`;
        }).join('');
      if (prevBatch && batches.some(b => normalizeTextKey(b.batchCode) === normalizeTextKey(prevBatch))) {
        batchSel.value = prevBatch;
      }
    }
    renderInlineSupplierReturnItems();
  };

  window.renderInlineSupplierReturnItems = function () {
    const tbody = document.getElementById('inline-ret-sup-tbody');
    if (!tbody) return;
    const supId = (document.getElementById('inline-ret-sup-select')?.value || '').trim();
    const batchCode = (document.getElementById('inline-ret-sup-batch-select')?.value || '').trim();
    const q = (document.getElementById('inline-ret-sup-search')?.value || '').trim();

    const groups = getInlineSupplierReturnGroups(supId, batchCode, q);
    window._lastVisibleSupplierReturnGroups = groups;

    if (groups.length === 0) {
      const emptyMsg = batchCode
        ? `Phiếu nhập <strong class="font-mono-code text-indigo-700">${batchCode}</strong> hiện không còn sản phẩm sẵn bán (tồn kho = 0) để trả lại NCC.`
        : supId
          ? 'Nhà cung cấp này hiện chưa có sản phẩm tồn kho sẵn bán nào khớp điều kiện tìm kiếm.'
          : 'Không có sản phẩm tồn kho nào khớp điều kiện lọc.';
      tbody.innerHTML = `<tr><td colspan="6" class="py-6 px-3 text-center text-slate-400">${emptyMsg}</td></tr>`;
      recalcInlineSupplierReturnTotals();
      return;
    }

    tbody.innerHTML = groups.map(g => {
      const entry = window._inlineSupReturnMap[g.key] || { qty: 0, refundUnitPrice: g.importPrice };
      const encKey = encodeURIComponent(g.key);
      const isSelected = (Number(entry.qty) || 0) > 0;
      return `
        <tr class="${isSelected ? 'bg-amber-50/80' : 'hover:bg-amber-50/40'}">
          <td class="p-2 font-bold text-slate-900">
            <div>${g.name}</div>
            <div class="text-[10px] text-slate-500">Phiếu: <span class="font-mono-code text-indigo-700">${g.batchCode}</span>${g.importDate ? ' • ' + formatDate(g.importDate) : ''}${g.serials.length ? ` • SN: ${g.serials.slice(0, 3).join(', ')}${g.serials.length > 3 ? '...' : ''}` : ''}</div>
          </td>
          <td class="p-2 text-amber-800 font-semibold">${g.supplierName}</td>
          <td class="p-2 text-center font-extrabold whitespace-nowrap">${g.items.length}</td>
          <td class="p-2 text-center whitespace-nowrap">
            <input type="number" min="0" max="${g.items.length}" value="${entry.qty}" onchange="setInlineSupReturnQty(decodeURIComponent('${encKey}'), this.value, ${g.items.length}, ${g.importPrice})" class="w-16 px-1.5 py-1 rounded-lg border border-amber-300 text-center font-extrabold text-amber-800 bg-white">
          </td>
          <td class="p-2 text-right text-slate-600 whitespace-nowrap">${formatSensitiveVND(g.importPrice)}</td>
          <td class="p-2 text-right whitespace-nowrap">
            <input type="text" value="${formatDots(entry.refundUnitPrice)}" oninput="formatMoneyInput(this); setInlineSupReturnPrice(decodeURIComponent('${encKey}'), this.value, ${g.importPrice})" class="w-28 px-2 py-1 rounded-lg border border-slate-300 text-right font-bold text-emerald-700 bg-white">
          </td>
        </tr>
      `;
    }).join('');
    recalcInlineSupplierReturnTotals();
  };

  window.setInlineSupReturnQty = function (key, rawQty, maxQty, defaultPrice) {
    const qty = Math.min(maxQty, Math.max(0, parseInt(rawQty, 10) || 0));
    if (!window._inlineSupReturnMap[key]) window._inlineSupReturnMap[key] = { qty: 0, refundUnitPrice: defaultPrice };
    window._inlineSupReturnMap[key].qty = qty;
    if (qty === 0) delete window._inlineSupReturnMap[key];
    recalcInlineSupplierReturnTotals();
  };

  window.setInlineSupReturnPrice = function (key, rawPrice, defaultPrice) {
    const price = Math.max(0, parseMoney(rawPrice));
    if (!window._inlineSupReturnMap[key]) window._inlineSupReturnMap[key] = { qty: 0, refundUnitPrice: defaultPrice };
    window._inlineSupReturnMap[key].refundUnitPrice = price;
    recalcInlineSupplierReturnTotals();
  };

  window.selectAllVisibleSupplierReturnItems = function () {
    const groups = window._lastVisibleSupplierReturnGroups || [];
    if (groups.length === 0) {
      showToast('Không có sản phẩm tồn kho nào đang hiển thị để chọn trả!', 'warning');
      return;
    }
    groups.forEach(g => {
      const prevPrice = window._inlineSupReturnMap[g.key]?.refundUnitPrice;
      window._inlineSupReturnMap[g.key] = {
        qty: g.items.length,
        refundUnitPrice: prevPrice !== undefined ? prevPrice : g.importPrice
      };
    });
    renderInlineSupplierReturnItems();
    const totalUnits = groups.reduce((s, g) => s + g.items.length, 0);
    showToast(`Đã chọn trả toàn bộ ${groups.length} dòng (${totalUnits} SP) đang hiển thị!`);
  };

  window.recalcInlineSupplierReturnTotals = function () {
    let totalUnits = 0;
    let totalRefund = 0;
    Object.values(window._inlineSupReturnMap || {}).forEach(v => {
      const q = Number(v.qty) || 0;
      const p = Number(v.refundUnitPrice) || 0;
      if (q > 0) {
        totalUnits += q;
        totalRefund += q * p;
      }
    });
    const supId = (document.getElementById('inline-ret-sup-select')?.value || '').trim();
    const supp = supId ? appState.customers.find(c => String(c.id || '').trim() === supId) : null;
    const curDebt = supp ? getPartnerLedgerStats(supp).payableDebt : 0;
    const afterDebt = Math.max(0, curDebt - totalRefund);

    if (document.getElementById('inline-ret-selected-count')) document.getElementById('inline-ret-selected-count').textContent = `${totalUnits} SP`;
    if (document.getElementById('inline-ret-current-debt')) document.getElementById('inline-ret-current-debt').textContent = supp ? formatSensitiveVND(curDebt) : 'Chọn NCC';
    if (document.getElementById('inline-ret-total-refund')) document.getElementById('inline-ret-total-refund').textContent = formatVND(totalRefund);
    if (document.getElementById('inline-ret-after-debt')) document.getElementById('inline-ret-after-debt').textContent = supp ? formatSensitiveVND(afterDebt) : '—';
  };

  window.submitInlineSupplierReturn = function () {
    const editId = (document.getElementById('inline-sup-ret-edit-id')?.value || '').trim();
    const activeEntries = Object.entries(window._inlineSupReturnMap || {}).filter(([, v]) => (Number(v?.qty) || 0) > 0);
    if (activeEntries.length === 0) {
      showToast('Vui lòng chọn số lượng ít nhất 1 sản phẩm cần trả nhà cung cấp!', 'error');
      return;
    }

    if (editId) {
      rollbackSupplierReturnRecord(editId, true);
    }

    const method = document.getElementById('inline-ret-sup-method')?.value || 'DEBT';
    const retDate = document.getElementById('inline-ret-sup-date')?.value || getTodayStr();
    const reason = (document.getElementById('inline-ret-sup-reason')?.value || '').trim();
    const selectedSupId = (document.getElementById('inline-ret-sup-select')?.value || '').trim();
    const allGroups = getInlineSupplierReturnGroups('', '', '');
    const groupLookup = new Map(allGroups.map(g => [g.key, g]));

    const returnedItems = [];
    let totalRefund = 0;
    let detectedSupId = selectedSupId;
    let totalReturnedUnits = 0;

    activeEntries.forEach(([key, entry]) => {
      const grp = groupLookup.get(key);
      if (!grp) return;
      const takeQty = Math.min(grp.items.length, Math.max(1, Number(entry.qty) || 1));
      const refundUnit = Math.max(0, Number(entry.refundUnitPrice) || 0);
      if (!detectedSupId && grp.supplierId) detectedSupId = grp.supplierId;

      const sortedCandidates = [...grp.items].sort((a, b) => Number(getItemImportDebtAmount(b)) - Number(getItemImportDebtAmount(a)));
      const pickedItems = sortedCandidates.slice(0, takeQty);
      const pickedIds = [];
      const pickedSerials = [];

      pickedItems.forEach(item => {
        item._prevPaidBeforeReturn = getItemImportPaidAmount(item);
        item.status = 'RETURNED_SUPPLIER';
        item.returnDate = retDate;
        item.returnNote = reason;
        item.importPaidAmount = Number(item.importPrice) || 0;
        item.importPaid = true;
        pickedIds.push(item.id);
        if ((item.serial || '').trim() && !isNoSerial(item.serial)) pickedSerials.push(item.serial.trim());
      });

      const lineRefund = takeQty * refundUnit;
      totalRefund += lineRefund;
      totalReturnedUnits += takeQty;

      returnedItems.push({
        id: pickedItems[0]?.id || '',
        itemIds: pickedIds,
        name: grp.name,
        batchCode: grp.batchCode || '',
        qty: takeQty,
        serial: pickedSerials.join(', '),
        costPrice: grp.importPrice,
        refundUnitPrice: refundUnit,
        refundPrice: lineRefund
      });
    });

    if (totalReturnedUnits === 0) {
      showToast('Không tìm thấy sản phẩm tồn kho hợp lệ để xuất trả!', 'error');
      return;
    }

    const suppObj = appState.customers.find(c => String(c.id || '').trim() === detectedSupId);
    const supplierName = suppObj ? suppObj.name : 'Nhà cung cấp lẻ';
    const retId = editId || ('RET-' + Date.now());
    const retCode = 'TH-NCC-' + Date.now().toString().slice(-6);

    if (method === 'DEBT' && suppObj && totalRefund > 0) {
      let extraCreditToApply = 0;
      returnedItems.forEach(ri => {
        const ids = Array.isArray(ri.itemIds) && ri.itemIds.length ? ri.itemIds : [ri.id];
        let unpaidOnGroup = 0;
        ids.forEach(uid => {
          const origItem = appState.items.find(x => x.id === uid);
          const prevPaid = origItem ? (origItem._prevPaidBeforeReturn || 0) : 0;
          unpaidOnGroup += Math.max(0, (Number(ri.costPrice) || 0) - prevPaid);
        });
        extraCreditToApply += Math.max(0, (Number(ri.refundPrice) || 0) - unpaidOnGroup);
      });
      if (extraCreditToApply > 0) {
        let remEx = extraCreditToApply;
        appState.items
          .filter(it => doesItemMatchSupplierFilter(it, suppObj.id) && it.status !== 'RETURNED_SUPPLIER' && getItemImportPaidAmount(it) > 0)
          .forEach(it => {
            if (remEx <= 0) return;
            const pAmt = getItemImportPaidAmount(it);
            const cut = Math.min(pAmt, remEx);
            it.importPaidAmount = Math.max(0, pAmt - cut);
            syncItemImportPaidFlag(it);
            remEx -= cut;
          });
      }
    }

    if (!Array.isArray(appState.supplierReturns)) appState.supplierReturns = [];
    appState.supplierReturns.unshift({
      id: retId,
      code: retCode,
      date: retDate,
      supplierId: detectedSupId || null,
      supplierName,
      method,
      reason,
      totalAmount: totalRefund,
      items: returnedItems
    });

    if (method === 'CASH' && totalRefund > 0) {
      appState.financeRecords.unshift({
        id: 'FIN-' + Date.now().toString().slice(-5),
        type: 'INCOME',
        category: 'Hoàn tiền trả hàng NCC',
        title: `NCC ${supplierName} hoàn tiền trả hàng (${retCode})`,
        amount: totalRefund,
        date: retDate,
        customerId: detectedSupId || null
      });
    }

    window._inlineSupReturnMap = {};
    cancelEditSupplierReturn(true);
    saveState();
    onInlineSupplierSelectChange();
    renderInlineSupplierReturnsHistory();
    renderInventory();
    renderSuppliersTable();
    renderDashboard();
    showToast(`${editId ? 'Đã cập nhật' : 'Đã lập'} phiếu trả ${totalReturnedUnits} SP cho ${supplierName} (${formatVND(totalRefund)})!`);
    printSupplierReturnReceipt(retId);
  };

  window.editSupplierReturnRecord = function (retId) {
    const rec = (appState.supplierReturns || []).find(r => r.id === retId);
    if (!rec) return;
    switchReturnsMainWorkspaceTab('SUPP');
    document.getElementById('inline-sup-ret-edit-id').value = rec.id;
    document.getElementById('inline-sup-ret-form-title').innerHTML = `<i class="fa-solid fa-pen-to-square text-amber-600 mr-1.5"></i>Đang Sửa Phiếu Trả NCC: <span class="font-mono-code text-red-600">${rec.code}</span>`;
    document.getElementById('btn-cancel-edit-sup-ret')?.classList.remove('hidden');
    document.getElementById('btn-submit-inline-sup-ret').innerHTML = '<i class="fa-solid fa-floppy-disk mr-1"></i> Lưu Thay Đổi Phiếu Trả NCC';

    if (rec.supplierId) {
      const sel = document.getElementById('inline-ret-sup-select');
      if (sel) sel.value = rec.supplierId;
    }
    document.getElementById('inline-ret-sup-method').value = rec.method || 'DEBT';
    document.getElementById('inline-ret-sup-date').value = rec.date || getTodayStr();
    document.getElementById('inline-ret-sup-reason').value = rec.reason || '';

    window._inlineSupReturnMap = {};
    (rec.items || []).forEach(ri => {
      const ids = Array.isArray(ri.itemIds) && ri.itemIds.length ? ri.itemIds : [ri.id];
      ids.forEach(uid => {
        const it = appState.items.find(x => x.id === uid);
        if (it && it.status === 'RETURNED_SUPPLIER') {
          it.status = 'AVAILABLE';
          it.importPaidAmount = it._prevPaidBeforeReturn || 0;
          syncItemImportPaidFlag(it);
        }
      });
      const sample = appState.items.find(x => x.id === ids[0]);
      if (sample) {
        const cost = Math.max(0, Number(sample.importPrice) || 0);
        const bCode = getItemImportBatchCodeNormalized(sample);
        const supInfo = resolveItemSupplierDisplay(sample);
        const supKey = supInfo.supplierId || normalizeTextKey(supInfo.supplierName) || 'NONE';
        const gKey = `${supKey}||${normalizeTextKey(bCode)}||${normalizeTextKey(sample.name)}||${cost}`;
        window._inlineSupReturnMap[gKey] = {
          qty: Number(ri.qty) || ids.length,
          refundUnitPrice: getSupReturnItemUnitPrice(ri)
        };
      }
    });
    onInlineSupplierSelectChange();
    showToast(`Đang mở sửa phiếu ${rec.code} — chỉnh số lượng hoặc đơn giá rồi bấm Lưu Thay Đổi!`);
  };

  window.cancelEditSupplierReturn = function (skipRestore = false) {
    const editId = (document.getElementById('inline-sup-ret-edit-id')?.value || '').trim();
    if (editId && !skipRestore) {
      const rec = (appState.supplierReturns || []).find(r => r.id === editId);
      if (rec) {
        (rec.items || []).forEach(ri => {
          const ids = Array.isArray(ri.itemIds) && ri.itemIds.length ? ri.itemIds : [ri.id];
          ids.forEach(uid => {
            const it = appState.items.find(x => x.id === uid);
            if (it && it.status === 'AVAILABLE') {
              it.status = 'RETURNED_SUPPLIER';
              it.importPaidAmount = Number(it.importPrice) || 0;
              it.importPaid = true;
            }
          });
        });
      }
    }
    if (document.getElementById('inline-sup-ret-edit-id')) document.getElementById('inline-sup-ret-edit-id').value = '';
    if (document.getElementById('inline-sup-ret-form-title')) document.getElementById('inline-sup-ret-form-title').innerHTML = '<i class="fa-solid fa-truck-ramp-box text-amber-600 mr-1.5"></i>Lập Phiếu Trả Hàng Nhà Cung Cấp (NCC)';
    document.getElementById('btn-cancel-edit-sup-ret')?.classList.add('hidden');
    if (document.getElementById('btn-submit-inline-sup-ret')) document.getElementById('btn-submit-inline-sup-ret').innerHTML = '<i class="fa-solid fa-check-double mr-1.5"></i> Xác Nhận Trả Hàng NCC & In Phiếu';
    window._inlineSupReturnMap = {};
    if (!skipRestore) onInlineSupplierSelectChange();
  };

  window.rollbackSupplierReturnRecord = function (retId, silent = false) {
    const rec = (appState.supplierReturns || []).find(r => r.id === retId);
    if (!rec) return;
    (rec.items || []).forEach(ri => {
      const ids = Array.isArray(ri.itemIds) && ri.itemIds.length ? ri.itemIds : [ri.id];
      ids.forEach(uid => {
        const it = appState.items.find(x => x.id === uid);
        if (it) {
          it.status = 'AVAILABLE';
          it.returnDate = null;
          it.returnNote = '';
          it.importPaidAmount = it._prevPaidBeforeReturn || 0;
          syncItemImportPaidFlag(it);
        }
      });
    });
    if (rec.method === 'CASH') {
      appState.financeRecords = appState.financeRecords.filter(f => !(f.title || '').includes(rec.code));
    }
    appState.supplierReturns = appState.supplierReturns.filter(r => r.id !== retId);
    if (!silent) {
      saveState();
      onInlineSupplierSelectChange();
      renderInlineSupplierReturnsHistory();
      renderInventory();
      renderSuppliersTable();
      renderDashboard();
      showToast(`Đã xóa phiếu trả NCC ${rec.code} và hoàn tác sản phẩm về kho!`);
    }
  };

  window.deleteSupplierReturnRecord = function (retId) {
    const rec = (appState.supplierReturns || []).find(r => r.id === retId);
    if (!rec) return;
    openDeleteConfirmModal(
      'Xác Nhận Xóa Phiếu Trả Hàng NCC?',
      `Bạn có chắc chắn muốn xóa phiếu trả hàng <strong>${rec.code}</strong> cho NCC <strong>${rec.supplierName}</strong>? Hệ thống sẽ tự động đưa sản phẩm quay lại tồn kho và hoàn tác công nợ.`,
      () => rollbackSupplierReturnRecord(retId, false)
    );
  };

  window.renderInlineSupplierReturnsHistory = function () {
    const box = document.getElementById('inline-sup-returns-history-list');
    const badge = document.getElementById('inline-sup-returns-badge');
    const list = appState.supplierReturns || [];
    if (badge) badge.textContent = `${list.length} phiếu`;
    if (!box) return;
    box.innerHTML = list.length === 0
      ? '<div class="py-8 text-center text-xs text-slate-400">Chưa có phiếu trả hàng NCC nào.</div>'
      : list.map(sr => {
        const groupedItemsHtml = renderGroupedReturnLinesHtml(sr.items || [], 'SUPPLIER', { sensitive: true }) || '<div class="text-slate-400 italic">Không có sản phẩm</div>';
        const methodBadge = sr.method === 'CASH'
          ? '<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] whitespace-nowrap">NCC hoàn tiền mặt/CK</span>'
          : '<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px] whitespace-nowrap">Trừ công nợ NCC</span>';
        return `
          <div class="p-4 rounded-2xl bg-amber-50/50 hover:bg-amber-50 border border-amber-200 transition grid grid-cols-1 lg:grid-cols-12 gap-3 items-start text-xs">
            <div class="lg:col-span-3 space-y-1">
              <div class="flex flex-wrap items-center gap-1.5">
                <span onclick="openSupplierReturnDetailModal('${sr.id}')" class="cursor-pointer font-mono-code font-black text-amber-800 hover:underline text-sm">${sr.code}</span>
                <span class="text-[11px] text-slate-500">${formatDate(sr.date)}</span>
              </div>
              <div class="font-extrabold text-slate-900">NCC: ${sr.supplierName}</div>
              ${sr.reason ? `<div class="text-[11px] text-slate-500">Lý do: ${sr.reason}</div>` : ''}
            </div>
            <div class="lg:col-span-6 p-2.5 rounded-xl bg-white/90 border border-amber-200/80 space-y-0.5">
              <div class="text-[10px] font-extrabold uppercase text-amber-800">Danh Sách Sản Phẩm Trả Lại (Đã Gom Nhóm)</div>
              ${groupedItemsHtml}
            </div>
            <div class="lg:col-span-3 flex flex-col lg:items-end justify-between gap-2">
              <div class="space-y-1 lg:text-right">
                <div class="text-sm font-black text-emerald-700 whitespace-nowrap">${formatSensitiveVND(sr.totalAmount)}</div>
                <div>${methodBadge}</div>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <button type="button" onclick="printSupplierReturnReceipt('${sr.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]"><i class="fa-solid fa-print mr-1"></i>In Phiếu</button>
                <button type="button" onclick="editSupplierReturnRecord('${sr.id}')" class="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"><i class="fa-solid fa-pen mr-1"></i>Sửa</button>
                <button type="button" onclick="deleteSupplierReturnRecord('${sr.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]"><i class="fa-solid fa-trash mr-1"></i>Xóa</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
  };

  window.openSupplierReturnModal = function (preselectSupId = '') {
    if (typeof switchTab === 'function') switchTab('returns');
    switchReturnsMainWorkspaceTab('SUPP');
    if (preselectSupId) {
      const sel = document.getElementById('inline-ret-sup-select');
      if (sel) {
        const meta = getSupplierMatchMeta(preselectSupId);
        const matchOpt = Array.from(sel.options).find(opt =>
          String(opt.value || '').trim() === String(preselectSupId).trim() ||
          (meta.id && String(opt.value || '').trim() === String(meta.id).trim()) ||
          (meta.normName && normalizeTextKey(opt.textContent) === meta.normName)
        );
        if (matchOpt) sel.value = matchOpt.value;
      }
      onInlineSupplierSelectChange();
    } else if (window.LCLAutoDraft && typeof LCLAutoDraft.restoreDraft === 'function') {
      setTimeout(() => LCLAutoDraft.restoreDraft('SUPP_RETURN_DRAFT'), 30);
    }
  };
})();
