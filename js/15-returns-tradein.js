/* ==================== 15-returns-tradein.js ==================== */
/* v39 returns, trade-in, supplier batch return & real-time sync helpers */
(function () {
  // 1. Mở nhanh modal Nhập Hàng từ NCC cụ thể (thay cho nút thừa ở bảng NCC)
  window.openNewImportForSupplier = function (suppId) {
    if (typeof openItemModal === 'function') openItemModal(null);
    setTimeout(() => {
      const sel = document.getElementById('item-supplier-select');
      if (sel && suppId) {
        sel.value = suppId;
        if (typeof onItemSupplierChange === 'function') onItemSupplierChange();
      }
    }, 50);
  };

  // 2. Hiển thị giờ:phút thực tế (HH:MM) trong bảng Lịch sử Phiếu Xuất Bán Hàng
  const origRenderSalesOrdersTable = window.renderSalesOrdersTable;
  window.renderSalesOrdersTable = function () {
    if (typeof origRenderSalesOrdersTable === 'function') origRenderSalesOrdersTable.apply(this, arguments);
    const tbody = document.getElementById('sales-orders-tbody');
    if (!tbody || !appState?.orders) return;
    tbody.querySelectorAll('tr').forEach(tr => {
      const codeEl = tr.querySelector('.font-mono-code');
      if (!codeEl) return;
      const ordId = (codeEl.textContent || '').trim();
      const ord = appState.orders.find(o => o.id === ordId);
      if (ord && ord.timeStr && !tr.dataset.timeInjected) {
        tr.dataset.timeInjected = '1';
        const dateDiv = codeEl.parentElement?.querySelector('div');
        if (dateDiv && !dateDiv.textContent.includes(':')) {
          dateDiv.textContent = `${ord.timeStr} • ${formatDate(ord.date)}`;
        }
      }
    });
  };

  // 3. Ô gõ tìm kiếm thông minh cho Bước 3 (Linh kiện nâng cấp / đổi mới xuất kèm)
  window.filterReturnUpgradeSearch = function (query, forceOpen = false) {
    const box = document.getElementById('ret-upgrade-sug-box');
    if (!box) return;
    const q = String(query || '').trim().toLowerCase();
    if (!q && !forceOpen) {
      box.classList.add('hidden');
      return;
    }
    const alreadyPicked = new Set((selectedReturnExtraItems || []).map(x => x.itemId));
    const avail = (appState?.items || []).filter(it => {
      if (it.status !== 'AVAILABLE' || alreadyPicked.has(it.id)) return false;
      if (!q) return true;
      return viMatch(`${it.name} ${it.serial || ''} ${it.sku || ''} ${getItemFullSpecs(it)} ${it.category || ''}`, q);
    });

    // Gom nhóm theo dòng SP để hiển thị gọn tồn kho & giá bán
    const gMap = new Map();
    avail.forEach(it => {
      const k = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}`;
      if (!gMap.has(k)) gMap.set(k, { sample: it, qty: 0 });
      gMap.get(k).qty++;
    });
    const list = Array.from(gMap.values()).slice(0, 15);

    box.innerHTML = list.length === 0
      ? `<div class="p-3 text-center text-slate-400 text-xs">Không tìm thấy sản phẩm sẵn bán khớp "${query}"</div>`
      : list.map(g => `
        <div onclick="pickUpgradeItemFromSearch('${g.sample.id}')" class="p-2.5 hover:bg-emerald-50 cursor-pointer flex items-center justify-between gap-2 text-xs">
          <div class="min-w-0">
            <div class="font-bold text-slate-900 truncate">${g.sample.name}</div>
            <div class="text-[10px] text-slate-500 truncate">${getItemFullSpecs(g.sample) || g.sample.category} • Kho còn: <strong class="text-emerald-700">${g.qty} SP</strong></div>
          </div>
          <span class="font-extrabold text-red-600 whitespace-nowrap">${formatVND(g.sample.sellPrice)}</span>
        </div>
      `).join('');
    box.classList.remove('hidden');
  };

  window.pickUpgradeItemFromSearch = function (itemId) {
    const inv = (appState?.items || []).find(i => i.id === itemId && i.status === 'AVAILABLE');
    if (!inv) return;
    selectedReturnExtraItems.push({
      itemId: inv.id,
      name: inv.name,
      serial: inv.serial || '',
      price: Number(inv.sellPrice) || 0,
      warrantyMonths: inv.custWarrantyMonths != null ? Number(inv.custWarrantyMonths) : 12
    });
    const inp = document.getElementById('ret-upgrade-search-input');
    const box = document.getElementById('ret-upgrade-sug-box');
    if (inp) inp.value = '';
    if (box) box.classList.add('hidden');
    if (typeof renderReturnExtraItemsList === 'function') renderReturnExtraItemsList();
    recalcReturnExchangeTotals();
  };

  document.addEventListener('click', (e) => {
    const inp = document.getElementById('ret-upgrade-search-input');
    const box = document.getElementById('ret-upgrade-sug-box');
    if (inp && box && !inp.contains(e.target) && !box.contains(e.target)) {
      box.classList.add('hidden');
    }
  });

  // 4. Tính năng Thu mua / Nhập lại linh kiện cũ của khách (Trade-in) ngay trong Đổi / Trả
  window.selectedTradeInOldItems = [];

  window.toggleTradeInOldItemBox = function () {
    const box = document.getElementById('ret-tradein-box');
    if (box) box.classList.toggle('hidden');
  };

  window.addTradeInOldItemToReturn = function () {
    const cat = document.getElementById('ret-tradein-cat')?.value || 'RAM';
    const name = (document.getElementById('ret-tradein-name')?.value || '').trim();
    const price = Math.max(0, parseMoney(document.getElementById('ret-tradein-price')?.value));
    if (!name) {
      showToast('Vui lòng nhập tên linh kiện cũ thu mua của khách!', 'error');
      return;
    }
    window.selectedTradeInOldItems.push({
      tempId: 'TI-' + Date.now().toString().slice(-5),
      category: cat,
      name,
      tradeInPrice: price
    });
    document.getElementById('ret-tradein-name').value = '';
    document.getElementById('ret-tradein-price').value = '0';
    renderTradeInOldItemsList();
    recalcReturnExchangeTotals();
    showToast(`Đã thêm "${name}" (${formatVND(price)}) vào danh sách thu cũ trừ tiền!`);
  };

  window.removeTradeInOldItem = function (idx) {
    window.selectedTradeInOldItems.splice(idx, 1);
    renderTradeInOldItemsList();
    recalcReturnExchangeTotals();
  };

  function renderTradeInOldItemsList() {
    const box = document.getElementById('ret-tradein-added-list');
    if (!box) return;
    box.innerHTML = window.selectedTradeInOldItems.map((ti, idx) => `
      <div class="p-2.5 rounded-xl bg-purple-50 border border-purple-300 flex items-center justify-between gap-2 text-xs">
        <div>
          <span class="px-1.5 py-0.5 rounded bg-purple-600 text-white font-extrabold text-[10px] mr-1">THU CŨ NHẬP KHO</span>
          <strong class="text-slate-900">${ti.name}</strong> <span class="text-slate-500">(${ti.category})</span>
        </div>
        <div class="flex items-center gap-2 whitespace-nowrap">
          <span class="font-extrabold text-purple-800">-${formatVND(ti.tradeInPrice)}</span>
          <button type="button" onclick="removeTradeInOldItem(${idx})" class="text-rose-600 font-bold"><i class="fa-solid fa-xmark"></i></button>
        </div>
      </div>
    `).join('');
  }

  // 5. Tính toán cân đối công nợ & dòng tiền chính xác tuyệt đối (hỗ trợ cả khách trả thêm ngay hoặc ghi nợ phần chênh lệch)
  window.recalcReturnExchangeTotals = function () {
    const orderId = document.getElementById('ret-order-select')?.value;
    const order = appState.orders.find(o => o.id === orderId);
    const oldOrderDebt = order ? Math.max(0, (Number(order.total) || 0) - (Number(order.paidAmount) || 0)) : 0;

    let totalReturnCredit = 0;
    Object.values(selectedReturnOrderItems || {}).forEach(r => {
      totalReturnCredit += Math.max(0, (Number(r.soldPrice) || 0) - (Number(r.fee) || 0));
    });
    const totalTradeInVal = (window.selectedTradeInOldItems || []).reduce((s, t) => s + (Number(t.tradeInPrice) || 0), 0);
    const totalAllReturnVal = totalReturnCredit + totalTradeInVal;

    const totalExtraVal = (selectedReturnExtraItems || []).reduce((s, e) => s + (Number(e.price) || 0), 0);

    // Phần hàng trả lại từ đơn gốc ưu tiên trừ vào nợ cũ của đơn gốc trước
    const debtOffsetUsed = Math.min(totalReturnCredit, oldOrderDebt);
    const remainingCreditAfterDebt = (totalReturnCredit - debtOffsetUsed) + totalTradeInVal;
    const netDiff = totalExtraVal - remainingCreditAfterDebt;

    document.getElementById('ret-calc-return-val').textContent = formatVND(totalAllReturnVal);
    document.getElementById('ret-calc-extra-val').textContent = formatVND(totalExtraVal);

    const offsetRow = document.getElementById('ret-calc-debt-offset-row');
    if (debtOffsetUsed > 0) {
      offsetRow?.classList.remove('hidden');
      document.getElementById('ret-calc-debt-offset').textContent = '-' + formatVND(debtOffsetUsed);
    } else {
      offsetRow?.classList.add('hidden');
    }

    const netLabel = document.getElementById('ret-calc-net-label');
    const netAmtEl = document.getElementById('ret-calc-net-amount');
    const noteEl = document.getElementById('ret-calc-cashflow-note');
    const paidWrap = document.getElementById('ret-actual-paid-wrap');
    const paidNowInp = document.getElementById('ret-customer-paid-now');

    if (netDiff > 0) {
      if (netLabel) netLabel.textContent = 'Chênh lệch khách cần trả thêm:';
      if (netAmtEl) { netAmtEl.textContent = formatVND(netDiff); netAmtEl.className = 'font-black text-red-600 whitespace-nowrap'; }
      paidWrap?.classList.remove('hidden');
      if (paidNowInp && !paidNowInp.dataset.userEdited) {
        paidNowInp.value = formatDots(netDiff);
      }
      if (noteEl) noteEl.textContent = debtOffsetUsed > 0
        ? `Hàng trả (${formatVND(totalReturnCredit)}) đã xóa sạch ${formatVND(debtOffsetUsed)} nợ cũ đơn gốc; khách thanh toán phần bộ mới / nâng cấp ở trên.`
        : 'Khách thanh toán phần chênh lệch nâng cấp / mua thêm.';
    } else if (netDiff < 0) {
      if (netLabel) netLabel.textContent = 'LCL cần hoàn tiền lại cho khách:';
      if (netAmtEl) { netAmtEl.textContent = formatVND(Math.abs(netDiff)); netAmtEl.className = 'font-black text-emerald-700 whitespace-nowrap'; }
      paidWrap?.classList.add('hidden');
      if (paidNowInp) paidNowInp.value = '0';
      if (noteEl) noteEl.textContent = 'Tự động ghi khoản chi hoàn tiền mặt/CK cho khách vào Sổ Thu Chi.';
    } else {
      if (netLabel) netLabel.textContent = 'Chênh lệch thanh toán:';
      if (netAmtEl) { netAmtEl.textContent = '0 ₫ (Đổi ngang / Trừ hết nợ)'; netAmtEl.className = 'font-black text-slate-700 whitespace-nowrap'; }
      paidWrap?.classList.add('hidden');
      if (paidNowInp) paidNowInp.value = '0';
      if (noteEl) noteEl.textContent = 'Đã cân đối xong công nợ, không phát sinh thu/chi tiền mặt.';
    }
    updateReturnRemainingDebtPreview();
  };

  window.updateReturnRemainingDebtPreview = function () {
    const paidNowInp = document.getElementById('ret-customer-paid-now');
    if (paidNowInp) paidNowInp.dataset.userEdited = '1';
    const netText = document.getElementById('ret-calc-net-amount')?.textContent || '0';
    const isPayMore = (document.getElementById('ret-calc-net-label')?.textContent || '').includes('trả thêm');
    const netNeeded = isPayMore ? parseMoney(netText) : 0;
    const paidNow = parseMoney(paidNowInp?.value);
    const remainNewDebt = Math.max(0, netNeeded - paidNow);
    const previewEl = document.getElementById('ret-new-debt-preview');
    if (previewEl) {
      previewEl.textContent = (isPayMore && remainNewDebt > 0)
        ? `Khách còn nợ lại trên phiếu nâng cấp mới: ${formatVND(remainNewDebt)}`
        : '';
    }
  };

  // 6. Xử lý Xác nhận Đổi / Trả (Lưu kèm snapshot đơn gốc để Sửa / Xóa hoàn tác 100% sạch sẽ, không bao giờ để lại đơn rác!)
  window.processReturnOrExchange = function () {
    const editReturnId = (document.getElementById('cust-return-edit-id')?.value || '').trim();
    if (editReturnId) {
      rollbackCustomerReturnVoucher(editReturnId, true);
    }

    const orderId = document.getElementById('ret-order-select')?.value;
    const order = appState.orders.find(o => o.id === orderId);
    if (!order) {
      showToast('Vui lòng chọn hóa đơn gốc của khách hàng!', 'error');
      return;
    }

    const retList = Object.values(selectedReturnOrderItems || {});
    const tradeInList = [...(window.selectedTradeInOldItems || [])];
    if (retList.length === 0 && tradeInList.length === 0 && selectedReturnExtraItems.length === 0) {
      showToast('Vui lòng chọn sản phẩm khách trả, linh kiện thu cũ hoặc linh kiện nâng cấp xuất thêm!', 'error');
      return;
    }

    for (const ex of selectedReturnExtraItems) {
      const inv = appState.items.find(i => i.id === ex.itemId);
      if (!inv || inv.status !== 'AVAILABLE') {
        showToast(`Sản phẩm "${ex.name}" không còn sẵn trong kho để xuất thêm!`, 'error');
        return;
      }
    }

    const actionDate = document.getElementById('return-action-date')?.value || getTodayStr();
    const actionTime = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const reason = (document.getElementById('return-reason-input')?.value || '').trim() || 'Đổi trả / Nâng cấp theo thỏa thuận';
    const cust = appState.customers.find(c => c.id === order.customerId);

    // Lưu bản chụp nguyên trạng đơn gốc trước khi đổi trả để Sửa / Xóa hoàn tác chính xác 100%
    const orderSnapshotBefore = JSON.parse(JSON.stringify(order));
    const returnVoucherId = editReturnId || generateUniqueId('DT', appState.returns);

    // A. Hoàn kho sản phẩm khách trả từ đơn gốc
    let totalReturnCredit = 0;
    let totalOriginalSoldReturned = 0;
    retList.forEach(r => {
      const inv = appState.items.find(i => i.id === r.itemId);
      if (inv) {
        inv.status = 'AVAILABLE';
        inv.customerId = null;
        inv.orderId = null;
        inv.soldDate = null;
      }
      totalOriginalSoldReturned += Number(r.soldPrice) || 0;
      totalReturnCredit += Math.max(0, (Number(r.soldPrice) || 0) - (Number(r.fee) || 0));
      order.items = (order.items || []).filter(oi => oi.itemId !== r.itemId);
    });

    // B. Nhập kho các linh kiện cũ thu mua lại từ khách (Trade-in)
    let totalTradeInCredit = 0;
    const createdTradeInIds = [];
    tradeInList.forEach((ti, idx) => {
      const newInvId = generateUniqueId('SP-TC', appState.items);
      createdTradeInIds.push(newInvId);
      totalTradeInCredit += Number(ti.tradeInPrice) || 0;
      appState.items.unshift({
        id: newInvId,
        category: ti.category || 'RAM',
        name: ti.name,
        serial: '',
        condition: 'Đẹp 98%',
        cpu: '', ram: '', ssd: '', gpu: '', screen: '',
        specsText: `Thu cũ đổi mới từ KH ${cust?.name || 'Khách lẻ'} (${returnVoucherId})`,
        imageUrl: '',
        supplierId: order.customerId || '',
        importDate: actionDate,
        importTime: actionTime,
        supplierInvoiceDate: actionDate,
        importBatchCode: returnVoucherId,
        importPrice: Number(ti.tradeInPrice) || 0,
        importPaidAmount: Number(ti.tradeInPrice) || 0,
        sellPrice: Math.round((Number(ti.tradeInPrice) || 0) * 1.25 / 10000) * 10000,
        importPaid: true,
        suppWarrantyMonths: 0,
        custWarrantyMonths: 3,
        status: 'AVAILABLE',
        customerId: null, orderId: null, soldDate: null, upgrades: []
      });
    });

    const totalFeeKept = Math.max(0, totalOriginalSoldReturned - totalReturnCredit);
    if (totalFeeKept > 0) {
      appState.financeRecords.unshift({
        id: 'FIN-' + Date.now().toString().slice(-5) + 'K',
        type: 'INCOME',
        category: 'Phí khấu hao đổi / trả hàng',
        title: `Thu phí khấu hao trả hàng (${returnVoucherId} - Đơn ${order.id})`,
        amount: totalFeeKept,
        date: actionDate,
        customerId: order.customerId || null
      });
    }

    const oldOrderTotal = Number(order.total) || 0;
    const oldOrderPaid = Number(order.paidAmount) || 0;
    const oldOrderDebt = Math.max(0, oldOrderTotal - oldOrderPaid);

    const debtOffsetUsed = Math.min(totalReturnCredit, oldOrderDebt);
    const remainingCreditAfterDebt = (totalReturnCredit - debtOffsetUsed) + totalTradeInCredit;

    order.total = Math.max(0, oldOrderTotal - totalReturnCredit);
    const cashOrCreditAppliedFromPaid = Math.max(0, totalReturnCredit - debtOffsetUsed);
    order.paidAmount = Math.min(order.total, Math.max(0, oldOrderPaid - cashOrCreditAppliedFromPaid));
    order.note = `${order.note ? order.note + ' | ' : ''}Đổi/trả (${returnVoucherId}) ngày ${formatDate(actionDate)}`;

    // C. Xuất linh kiện nâng cấp / bộ mới nếu có
    const totalExtraVal = selectedReturnExtraItems.reduce((s, e) => s + (Number(e.price) || 0), 0);
    const netDiff = totalExtraVal - remainingCreditAfterDebt;
    let newUpgradeOrderId = '';

    if (selectedReturnExtraItems.length > 0) {
      newUpgradeOrderId = generateUniqueId('PX-NC', appState.orders);
      const newItemsForOrder = selectedReturnExtraItems.map(ex => {
        const inv = appState.items.find(i => i.id === ex.itemId);
        if (inv) {
          inv.status = 'SOLD';
          inv.customerId = order.customerId || null;
          inv.orderId = newUpgradeOrderId;
          inv.soldDate = actionDate;
          inv.sellPrice = ex.price;
          inv.custWarrantyMonths = ex.warrantyMonths;
        }
        return {
          itemId: ex.itemId,
          name: ex.name,
          serial: ex.serial,
          price: ex.price,
          warrantyMonths: ex.warrantyMonths,
          note: `Đổi/Nâng cấp kèm phiếu ${returnVoucherId} (Đơn gốc ${order.id})`
        };
      });

      const paidByCredit = Math.min(totalExtraVal, remainingCreditAfterDebt);
      const paidNowInput = parseMoney(document.getElementById('ret-customer-paid-now')?.value);
      const actualCashPaid = netDiff > 0 ? Math.min(netDiff, Math.max(0, paidNowInput)) : 0;

      appState.orders.unshift({
        id: newUpgradeOrderId,
        date: actionDate,
        timeStr: actionTime,
        customerId: order.customerId || null,
        discount: 0,
        paidAmount: paidByCredit + actualCashPaid,
        total: totalExtraVal,
        linkedReturnId: returnVoucherId,
        note: `Phiếu xuất đổi/nâng cấp thuộc biên bản ${returnVoucherId} (Đơn gốc ${order.id})`,
        items: newItemsForOrder
      });
    }

    let cashRefunded = 0;
    if (netDiff < 0) {
      cashRefunded = Math.abs(netDiff);
      appState.financeRecords.unshift({
        id: 'FIN-' + Date.now().toString().slice(-5),
        type: 'EXPENSE',
        category: 'Chi phí phát sinh khác',
        title: `Chi hoàn tiền khách ${cust?.name || 'Khách lẻ'} (${returnVoucherId} - Đơn ${order.id})`,
        amount: cashRefunded,
        date: actionDate,
        customerId: order.customerId || null
      });
    }

    const returnedNames = [
      ...retList.map(r => `${r.name}${r.serial ? ' (' + r.serial + ')' : ''}`),
      ...tradeInList.map(t => `[Thu cũ] ${t.name}`)
    ].join(', ') || 'Không trả SP cũ';
    const extraNames = selectedReturnExtraItems.map(e => `${e.name}${e.serial ? ' (' + e.serial + ')' : ''}`).join(', ');
    const summaryText = extraNames
      ? `Trả/Thu cũ: ${returnedNames} ⇄ Đổi/Nâng cấp: ${extraNames}`
      : `Trả hàng hoàn kho: ${returnedNames}`;

    const rec = {
      id: returnVoucherId,
      date: actionDate,
      timeStr: actionTime,
      sourceOrderId: order.id,
      newUpgradeOrderId,
      customerId: order.customerId || null,
      customerName: cust ? cust.name : 'Khách lẻ',
      returnedItems: retList,
      tradeInItems: tradeInList,
      createdTradeInIds,
      extraItems: [...selectedReturnExtraItems],
      orderSnapshotBefore,
      totalReturnCredit: totalReturnCredit + totalTradeInCredit,
      totalExtraVal,
      debtOffsetUsed,
      netDiff,
      cashRefunded,
      reason,
      summaryText
    };
    appState.returns.unshift(rec);

    // Reset form
    selectedReturnOrderItems = {};
    selectedReturnExtraItems = [];
    window.selectedTradeInOldItems = [];
    renderTradeInOldItemsList();
    document.getElementById('return-reason-input').value = '';
    const paidNowInp = document.getElementById('ret-customer-paid-now');
    if (paidNowInp) { paidNowInp.value = '0'; delete paidNowInp.dataset.userEdited; }
    cancelEditCustomerReturn(true);

    if (window.LCLAutoDraft) window.LCLAutoDraft.clear('CUST_RETURN_DRAFT');
    saveState();
    renderReturnsTab();
    renderDashboard();
    showToast(`${editReturnId ? 'Đã cập nhật' : 'Đã xử lý'} phiếu đổi/trả ${rec.id} & cân đối kho/công nợ!`);
    printReturnReceipt(rec.id);
  };

  // Hoàn tác 100% phiếu đổi/trả của khách hàng (dùng chung cho cả Xóa và Sửa)
  window.rollbackCustomerReturnVoucher = function (retId, silent = false) {
    const rec = (appState.returns || []).find(r => r.id === retId);
    if (!rec) return;

    // 1. Hoàn tác các SP xuất nâng cấp về kho AVAILABLE & xóa phiếu xuất nâng cấp PX-NC đi kèm (không bao giờ để lại đơn rác!)
    (rec.extraItems || []).forEach(ex => {
      const inv = appState.items.find(i => i.id === ex.itemId);
      if (inv) {
        inv.status = 'AVAILABLE';
        inv.customerId = null;
        inv.orderId = null;
        inv.soldDate = null;
      }
    });
    if (rec.newUpgradeOrderId) {
      appState.orders = appState.orders.filter(o => o.id !== rec.newUpgradeOrderId && o.linkedReturnId !== retId);
    }

    // 2. Xóa các SP thu cũ (Trade-in) đã thêm vào kho từ phiếu này
    if (Array.isArray(rec.createdTradeInIds) && rec.createdTradeInIds.length > 0) {
      const tiSet = new Set(rec.createdTradeInIds);
      appState.items = appState.items.filter(it => !tiSet.has(it.id));
    }

    // 3. Khôi phục nguyên trạng hóa đơn gốc & các sản phẩm đã trả trên hóa đơn gốc
    const ordIdx = appState.orders.findIndex(o => o.id === rec.sourceOrderId);
    if (rec.orderSnapshotBefore && ordIdx !== -1) {
      appState.orders[ordIdx] = JSON.parse(JSON.stringify(rec.orderSnapshotBefore));
    }
    const restoredOrd = ordIdx !== -1 ? appState.orders[ordIdx] : null;
    (rec.returnedItems || []).forEach(ri => {
      const inv = appState.items.find(i => i.id === ri.itemId);
      if (inv && restoredOrd) {
        inv.status = 'SOLD';
        inv.customerId = restoredOrd.customerId;
        inv.orderId = restoredOrd.id;
        inv.soldDate = restoredOrd.date;
      }
    });

    // 4. Xóa các bản ghi thu/chi phát sinh từ phiếu đổi/trả này
    appState.financeRecords = appState.financeRecords.filter(f => !(f.title || '').includes(rec.id));
    appState.returns = appState.returns.filter(r => r.id !== retId);

    if (!silent) {
      saveState();
      renderReturnsTab();
      renderDashboard();
      renderInventory();
      showToast(`Đã xóa phiếu đổi/trả ${rec.id} và khôi phục nguyên trạng hóa đơn gốc & kho hàng!`);
    }
  };

  window.deleteReturnRecord = function (retId) {
    const r = (appState.returns || []).find(x => x.id === retId);
    if (!r) return;
    openDeleteConfirmModal(
      'Xác Nhận Xóa Phiếu Đổi / Trả Hàng?',
      `Bạn có chắc chắn muốn xóa phiếu <strong>${r.id}</strong> (KH: <strong>${r.customerName}</strong>)?<br><span class="text-[11px] text-slate-500 mt-1 block">Hệ thống sẽ tự động hoàn tác hàng nâng cấp về kho, xóa phiếu xuất phụ đi kèm (nếu có) và khôi phục nguyên trạng hóa đơn gốc <strong>${r.sourceOrderId}</strong>.</span>`,
      () => rollbackCustomerReturnVoucher(retId, false)
    );
  };

  window.editCustomerReturnRecord = function (retId) {
    const rec = (appState.returns || []).find(r => r.id === retId);
    if (!rec) return;
    switchReturnsMainWorkspaceTab('CUST');

    // Khôi phục trạng thái đơn gốc & kho nhưng giữ lại bản ghi trong bộ nhớ tạm cho tới khi bấm Lưu (hoặc Hủy sửa)
    window._backupEditingReturnVoucher = JSON.parse(JSON.stringify(rec));
    rollbackCustomerReturnVoucher(retId, true);

    document.getElementById('cust-return-edit-id').value = rec.id;
    document.getElementById('cust-return-editing-code').textContent = `${rec.id} (Đơn gốc: ${rec.sourceOrderId})`;
    document.getElementById('cust-return-editing-banner')?.classList.remove('hidden');
    document.getElementById('btn-process-cust-return').innerHTML = '<i class="fa-solid fa-floppy-disk mr-1.5"></i> Lưu Cập Nhật Phiếu Đổi / Trả & In Biên Bản';

    renderReturnsTab();
    if (rec.sourceOrderId) {
      const sel = document.getElementById('ret-order-select');
      if (sel) sel.value = rec.sourceOrderId;
      if (typeof onSelectOrderForReturn === 'function') onSelectOrderForReturn();
    }

    // Nạp lại các sản phẩm đã chọn trả, thu cũ và linh kiện nâng cấp
    selectedReturnOrderItems = {};
    (rec.returnedItems || []).forEach(ri => {
      selectedReturnOrderItems[ri.itemId] = { ...ri };
    });
    window.selectedTradeInOldItems = (rec.tradeInItems || []).map(t => ({ ...t }));
    selectedReturnExtraItems = (rec.extraItems || []).map(e => ({ ...e }));

    document.getElementById('return-reason-input').value = rec.reason || '';
    if (rec.date) document.getElementById('return-action-date').value = rec.date;

    if (typeof renderReturnOrderItemsList === 'function') renderReturnOrderItemsList();
    renderTradeInOldItemsList();
    if (typeof renderReturnExtraItemsList === 'function') renderReturnExtraItemsList();
    recalcReturnExchangeTotals();
    showToast(`Đang chỉnh sửa phiếu ${rec.id} — thêm/bớt sản phẩm rồi bấm Lưu Cập Nhật!`);
  };

  window.cancelEditCustomerReturn = function (skipRestore = false) {
    if (!skipRestore && window._backupEditingReturnVoucher) {
      // Nếu người dùng bấm Hủy sửa giữa chừng -> khôi phục lại phiếu gốc như cũ
      const backup = window._backupEditingReturnVoucher;
      window._backupEditingReturnVoucher = null;
      appState.returns.unshift(backup);
      // Áp dụng lại trạng thái của phiếu backup
      (backup.returnedItems || []).forEach(ri => {
        const inv = appState.items.find(i => i.id === ri.itemId);
        if (inv) { inv.status = 'AVAILABLE'; inv.customerId = null; inv.orderId = null; inv.soldDate = null; }
      });
      (backup.extraItems || []).forEach(ex => {
        const inv = appState.items.find(i => i.id === ex.itemId);
        if (inv) { inv.status = 'SOLD'; inv.customerId = backup.customerId; inv.orderId = backup.newUpgradeOrderId; inv.soldDate = backup.date; }
      });
      saveState();
      renderReturnsTab();
    }
    window._backupEditingReturnVoucher = null;
    if (document.getElementById('cust-return-edit-id')) document.getElementById('cust-return-edit-id').value = '';
    document.getElementById('cust-return-editing-banner')?.classList.add('hidden');
    const btn = document.getElementById('btn-process-cust-return');
    if (btn) btn.innerHTML = '<i class="fa-solid fa-check-double mr-1.5"></i> Xác Nhận Hoàn Kho, Cập Nhật Công Nợ & In Biên Bản A5';
  };

})();
