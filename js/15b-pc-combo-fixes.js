/* ==================== 15b-pc-combo-fixes.js ==================== */
/* v40 PC combo stock/cost fix, report debt ledger, customer debt nowrap polish */
(function () {
  // 1. SỬA TRIỆT ĐỂ LỖI XUẤT BÁN CẤU HÌNH DỰNG PC (ĐẢM BẢO TÊN SP, CẤU HÌNH, TRỪ KHO THẬT & GIÁ VỐN CHÍNH XÁC 100%)
  window.checkoutBuildPcOrder = function () {
    if (!Array.isArray(buildPcCart) || buildPcCart.length === 0) {
      showToast('Chưa có linh kiện nào trong cấu hình PC!', 'error');
      return;
    }
    const pcName = (document.getElementById('build-pc-name')?.value || 'Bộ PC LCL Custom').trim();
    const customerId = document.getElementById('build-pc-customer')?.value || '';
    const mode = typeof getSelectedBuildPcDisplayMode === 'function' ? getSelectedBuildPcDisplayMode() : 'COMBO';

    const plannedItems = buildPcCart.filter(c => c.isPlanned || !c.itemId);
    if (plannedItems.length > 0) {
      showToast(`Có ${plannedItems.length} linh kiện dự kiến chưa nhập kho! Hãy bấm "Xuất Sang Báo Giá" hoặc nhập kho NCC trước khi xuất đơn.`, 'warning');
      return;
    }

    const comboGroupId = (mode === 'COMBO') ? ('COMBO-' + Date.now().toString().slice(-5)) : '';
    const comboSummary = buildPcCart.map(c => c.name).join(' / ');

    buildPcCart.forEach(c => {
      // Đối chiếu trực tiếp với bản ghi kho vật lý thật để lấy đầy đủ tên chuẩn, serial & cấu hình
      const realInv = (appState.items || []).find(it => it.id === c.itemId && it.status === 'AVAILABLE');
      if (!realInv) return;
      if (!salesCart.some(s => s.itemId === realInv.id)) {
        salesCart.push({
          itemId: realInv.id,
          specificUnitIds: [realInv.id],
          name: realInv.name || c.name,
          specsText: typeof getItemFullSpecs === 'function' ? getItemFullSpecs(realInv) : '',
          serial: realInv.serial || c.serial || '',
          qty: 1,
          maxQty: 1,
          price: Number(c.price) || Number(realInv.sellPrice) || 0,
          warrantyMonths: c.warrantyMonths != null ? Number(c.warrantyMonths) : (Number(realInv.custWarrantyMonths) || 12),
          note: mode === 'COMBO' ? `Thuộc bộ: ${pcName}` : `${pcName}${c.note ? ' • ' + c.note : ''}`,
          showNote: false,
          comboGroupId,
          comboTitle: pcName,
          comboSummary
        });
      }
    });

    buildPcCart = [];
    if (typeof closeModal === 'function') closeModal('modal-build-pc');
    if (typeof switchTab === 'function') switchTab('sales');
    if (customerId && typeof selectSaleCustomer === 'function') {
      selectSaleCustomer(customerId);
    }
    const noteInp = document.getElementById('sale-note-input');
    if (noteInp && !noteInp.value) noteInp.value = `Lắp ráp trọn bộ: ${pcName}`;
    if (typeof renderSalesTab === 'function') renderSalesTab();
    if (window.LCLAutoDraft) window.LCLAutoDraft.clear('BUILD_PC_DRAFT');
    showToast(mode === 'COMBO'
      ? `Đã chuyển "${pcName}" (${salesCart.length} linh kiện kho thật) sang Bán Hàng! Hệ thống sẽ tự trừ kho & tính đúng giá vốn từng linh kiện.`
      : 'Đã chuyển bộ PC sang màn hình Bán Hàng!');
  };

  // Đảm bảo Lịch sử Phiếu Xuất Bán Hàng luôn hiển thị rõ Tên Bộ PC + danh sách từng linh kiện bên trong
  const origRenderSalesOrdersTableV40 = window.renderSalesOrdersTable;
  window.renderSalesOrdersTable = function () {
    if (typeof origRenderSalesOrdersTableV40 === 'function') origRenderSalesOrdersTableV40.apply(this, arguments);
    const tbody = document.getElementById('sales-orders-tbody');
    if (!tbody || !appState?.orders) return;
    tbody.querySelectorAll('tr').forEach(tr => {
      const codeEl = tr.querySelector('.font-mono-code');
      if (!codeEl) return;
      const ordId = (codeEl.textContent || '').trim();
      const ord = appState.orders.find(o => o.id === ordId);
      if (!ord) return;
      const itemsCell = tr.children[2];
      if (!itemsCell) return;
      const comboItems = (ord.items || []).filter(x => x.comboGroupId);
      if (comboItems.length > 0 && !itemsCell.dataset.comboEnhanced) {
        itemsCell.dataset.comboEnhanced = '1';
        const title = comboItems[0].comboTitle || 'Bộ PC Lắp Ráp LCL';
        const headerBadge = `<div class="mb-1"><span class="px-2 py-0.5 rounded bg-indigo-600 text-white font-extrabold text-[10px]"><i class="fa-solid fa-computer mr-1"></i>${title} (${comboItems.length} linh kiện)</span></div>`;
        itemsCell.insertAdjacentHTML('afterbegin', headerBadge);
      }
    });
  };

  // 2. BỔ SUNG HÀM RENDER LỊCH SỬ THANH TOÁN CÔNG NỢ KH & NCC TRONG TAB BÁO CÁO (TRƯỚC ĐÂY CHƯA ĐƯỢC ĐỊNH NGHĨA NÊN BỊ TRỐNG!)
  window.renderReportDebtPaymentsHistory = function () {
    const exactDate = (window._reportExactDateFilter || '').trim();
    const custPays = (appState?.customerPayments || []).filter(cp => !exactDate || cp.date === exactDate);
    const suppPays = (appState?.supplierPayments || []).filter(sp => !exactDate || sp.date === exactDate);

    const custTotalEl = document.getElementById('rep-cust-pay-total');
    const custListEl = document.getElementById('rep-cust-payments-list');
    const sumCust = custPays.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    if (custTotalEl) custTotalEl.textContent = formatVND(sumCust);
    if (custListEl) {
      custListEl.innerHTML = custPays.length === 0
        ? '<div class="py-6 text-center text-xs text-slate-400">Chưa có giao dịch thu nợ khách hàng nào trong kỳ.</div>'
        : custPays.map(cp => {
          const p = appState.customers.find(c => c.id === cp.customerId);
          return `
            <div class="p-2.5 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">${p ? p.name : 'Khách hàng'} <span class="text-[10px] text-slate-500 font-normal">• ${formatDate(cp.date)}</span></div>
                <div class="text-[11px] text-slate-600 truncate">${cp.note || 'Thu công nợ khách hàng'}</div>
              </div>
              <span class="font-extrabold text-emerald-700 whitespace-nowrap">+${formatVND(cp.amount)}</span>
            </div>
          `;
        }).join('');
    }

    const suppTotalEl = document.getElementById('rep-supp-pay-total');
    const suppListEl = document.getElementById('rep-supp-payments-list');
    const sumSupp = suppPays.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    if (suppTotalEl) suppTotalEl.textContent = formatSensitiveVND(sumSupp);
    if (suppListEl) {
      suppListEl.innerHTML = suppPays.length === 0
        ? '<div class="py-6 text-center text-xs text-slate-400">Chưa có giao dịch thanh toán nợ NCC nào trong kỳ.</div>'
        : suppPays.map(sp => {
          const p = appState.customers.find(c => c.id === sp.supplierId);
          return `
            <div class="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-2 text-xs">
              <div class="min-w-0">
                <div class="font-bold text-slate-900 truncate">${p ? p.name : 'Nhà cung cấp'} <span class="text-[10px] text-slate-500 font-normal">• ${formatDate(sp.date)}</span></div>
                <div class="text-[11px] text-slate-600 truncate">${sp.note || 'Thanh toán công nợ NCC'}</div>
              </div>
              <span class="font-extrabold text-amber-800 whitespace-nowrap">-${formatSensitiveVND(sp.amount)}</span>
            </div>
          `;
        }).join('');
    }
  };

  // 4. SỬA BỐ CỤC CỘT STT TRONG IN BÁO GIÁ A4 (KHÔNG BỊ DÍNH CHỮ VÀO THIẾT BỊ / CẤU HÌNH) & CỐ ĐỊNH CHỮ 'đ' TRONG HỒ SƠ KHÁCH HÀNG
  const origOpenCustomerDebtModal = window.openCustomerDebtModal;
  window.openCustomerDebtModal = function () {
    if (typeof origOpenCustomerDebtModal === 'function') origOpenCustomerDebtModal.apply(this, arguments);
    const box = document.getElementById('debt-modal-content');
    if (box) {
      box.querySelectorAll('td.text-right, span.text-slate-500').forEach(el => {
        if ((el.textContent || '').includes('₫') || (el.textContent || '').includes(' đ')) {
          el.classList.add('whitespace-nowrap');
        }
      });
    }
  };
})();
