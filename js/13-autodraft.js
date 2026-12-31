/* ==================== 13-autodraft.js ==================== */
/* LCLAutoDraft auto-save draft engine */
(function () {
  const DRAFT_KEY = 'lcl_computech_auto_drafts_v36';

  function readAllDrafts() {
    try {
      const raw = localStorage.getItem(DRAFT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  }

  function writeAllDrafts(obj) {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify(obj || {}));
    } catch (e) {}
  }

  function nowTimeLabel() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el && val !== undefined && val !== null) el.value = val;
  }

  function getVal(id) {
    const el = document.getElementById(id);
    return el ? el.value : '';
  }

  const LCLAutoDraft = {
    _isRestoring: false,

    get(key) {
      return readAllDrafts()[key] || null;
    },

    set(key, payload) {
      if (this._isRestoring) return;
      const all = readAllDrafts();
      all[key] = { ...payload, _savedAt: nowTimeLabel(), _ts: Date.now() };
      writeAllDrafts(all);
      this.renderBadge(key);
    },

    clear(key, resetUi = false) {
      // v124: Khóa bảo vệ ngay trong lõi hàm clear() — tuyệt đối không cho xóa nháp/form khi đang ở chế độ Sửa đơn
      if (key === 'SALE_ORDER' && window._editingOrderIdV95) {
        if (typeof showToast === 'function') {
          showToast('Đang ở chế độ Sửa đơn ' + window._editingOrderIdV95 + ' — hãy bấm Hủy sửa hoặc Lưu cập nhật, không được Xóa nháp để tránh mất đơn!', 'error');
        }
        return false;
      }
      const all = readAllDrafts();
      if (all[key]) {
        delete all[key];
        writeAllDrafts(all);
      }
      this.removeBadge(key);
      if (resetUi) this.resetFormUi(key);
      return true;
    },

    clearAll() {
      writeAllDrafts({});
      Object.keys(this.badgeTargets).forEach(k => this.removeBadge(k));
    },

    badgeTargets: {
      SALE_ORDER: { selector: '#tab-sales .lg\\:col-span-7 > div:first-child', label: 'Nháp Phiếu Xuất Bán' },
      NEW_ITEM_IMPORT: { selector: '#modal-item > div > div:first-child', label: 'Nháp Phiếu Nhập Kho' },
      AI_IMPORT_RECEIPT: { selector: '#modal-ai-scan-receipt .lg\\:col-span-9 > div:first-child', label: 'Nháp Lô Nhập AI/Excel' },
      QUOTE_DRAFT: { selector: '#tab-quotes .lg\\:col-span-8 > div:nth-child(3)', label: 'Nháp Báo Giá' },
      BUILD_PC_DRAFT: { selector: '#modal-build-pc > div > div:first-child', label: 'Nháp Cấu Hình PC' },
      RMA_DRAFT: { selector: '#tab-warranty > div:nth-child(2) > h3', label: 'Nháp Phiếu Bảo Hành' },
      CUST_RETURN_DRAFT: { selector: '#tab-returns .xl\\:col-span-5 > div:first-child > div:first-child', label: 'Nháp Đổi/Trả Hàng' },
      SUPP_RETURN_DRAFT: { selector: '#modal-return-supplier > div > div:first-child', label: 'Nháp Trả Hàng NCC' },
      FINANCE_DRAFT: { selector: '#tab-finance .lg\\:col-span-5 > h3', label: 'Nháp Phiếu Thu/Chi' }
    },

    renderBadge(key) {
      const cfg = this.badgeTargets[key];
      const draft = this.get(key);
      if (!cfg) return;
      const host = document.querySelector(cfg.selector);
      if (!host) return;
      let pill = document.getElementById('lcl-draft-pill-' + key);
      if (!draft) {
        if (pill) pill.remove();
        return;
      }
      if (!pill) {
        pill = document.createElement('span');
        pill.id = 'lcl-draft-pill-' + key;
        pill.className = 'lcl-draft-pill inline-flex items-center gap-1.5 whitespace-nowrap px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold';
        host.appendChild(pill);
      }
      pill.innerHTML = `<i class="fa-solid fa-floppy-disk"></i><span>Đã lưu ${cfg.label} (${draft._savedAt})</span><button type="button" class="lcl-draft-clear-btn" onclick="if('${key}'==='SALE_ORDER' && window._editingOrderIdV95){ if(typeof showToast==='function') showToast('Đang ở chế độ Sửa đơn ' + window._editingOrderIdV95 + ' — hãy bấm Hủy sửa hoặc Lưu cập nhật, không được Xóa nháp để tránh mất đơn!', 'error'); return; } LCLAutoDraft.clear('${key}', true); if(typeof showToast==='function') showToast('Đã xóa bản nháp!');">Xóa nháp</button>`;
    },

    removeBadge(key) {
      const pill = document.getElementById('lcl-draft-pill-' + key);
      if (pill) pill.remove();
    },

    resetFormUi(key) {
      this._isRestoring = true;
      try {
        if (key === 'SALE_ORDER') {
          if (typeof salesCart !== 'undefined') salesCart.length = 0;
          setVal('sale-customer-select', '');
          setVal('sale-customer-search', '');
          setVal('sale-discount-input', '0');
          setVal('sale-paid-input', '0');
          setVal('sale-note-input', '');
          if (typeof renderSalesTab === 'function') renderSalesTab();
        } else if (key === 'NEW_ITEM_IMPORT') {
          if (typeof openItemModal === 'function') openItemModal(null);
        } else if (key === 'AI_IMPORT_RECEIPT') {
          if (typeof aiParsedItems !== 'undefined') {
            aiParsedItems.length = 0;
            aiParsedItems.push({ category: 'Mainboard', name: '', qty: 1, serial: '', importPrice: 0, sellPrice: 0, warrantyMonths: 36 });
          }
          setVal('ai-receipt-supplier-name', '');
          setVal('ai-receipt-batch-code', '');
          setVal('ai-receipt-note', '');
          setVal('ai-receipt-prepaid', '0');
          if (typeof renderAiParsedTable === 'function') renderAiParsedTable();
          if (typeof updateAiReceiptSupplierAndTotals === 'function') updateAiReceiptSupplierAndTotals();
        } else if (key === 'QUOTE_DRAFT') {
          if (typeof quoteRows !== 'undefined') {
            quoteRows.length = 0;
            quoteRows.push({ name: '', specs: '', qty: 1, price: 0, warrantyMonths: 12, imageUrl: '' });
          }
          setVal('quote-customer-name', '');
          setVal('quote-customer-phone', '');
          setVal('quote-customer-address', '');
          setVal('quote-valid-days', '7');
          if (typeof renderQuoteRows === 'function') renderQuoteRows();
        } else if (key === 'BUILD_PC_DRAFT') {
          if (typeof buildPcCart !== 'undefined') buildPcCart.length = 0;
          setVal('build-pc-name', 'Bộ PC Đồ Họa / Gaming LCL Custom');
          setVal('build-pc-customer', '');
          if (typeof renderBuildPcCart === 'function') renderBuildPcCart();
        } else if (key === 'RMA_DRAFT') {
          setVal('rma-issue-input', '');
          setVal('rma-note-input', '');
        } else if (key === 'CUST_RETURN_DRAFT') {
          if (typeof selectedReturnOrderItems !== 'undefined') {
            Object.keys(selectedReturnOrderItems).forEach(k => delete selectedReturnOrderItems[k]);
          }
          if (typeof selectedReturnExtraItems !== 'undefined') selectedReturnExtraItems.length = 0;
          setVal('return-reason-input', '');
          if (typeof renderReturnsTab === 'function') renderReturnsTab();
        } else if (key === 'SUPP_RETURN_DRAFT') {
          if (typeof selectedSupplierReturnPrices !== 'undefined') {
            Object.keys(selectedSupplierReturnPrices).forEach(k => delete selectedSupplierReturnPrices[k]);
          }
          setVal('ret-sup-reason', '');
          if (typeof renderSupplierReturnItems === 'function') renderSupplierReturnItems();
        } else if (key === 'FINANCE_DRAFT') {
          setVal('fin-title', '');
          setVal('fin-amount', '0');
        }
      } finally {
        this._isRestoring = false;
      }
    },

    // Chụp trạng thái hiện tại của tất cả các phiếu đang nhập liệu dở
    captureActiveForms() {
      if (this._isRestoring || typeof appState === 'undefined' || !appState) return;

      // 1. Phiếu Xuất Bán Hàng (v124: Không ghi đè nháp bán mới khi đang ở chế độ Sửa đơn cũ)
      if (!window._editingOrderIdV95) {
        const custId = getVal('sale-customer-select');
        const custSearch = getVal('sale-customer-search');
        const saleNote = getVal('sale-note-input');
        const saleDisc = getVal('sale-discount-input');
        const salePaid = getVal('sale-paid-input');
        const hasCart = typeof salesCart !== 'undefined' && Array.isArray(salesCart) && salesCart.length > 0;
        if (hasCart || custId || custSearch.trim() || saleNote.trim() || (saleDisc && saleDisc !== '0') || (salePaid && salePaid !== '0')) {
          this.set('SALE_ORDER', {
            cart: hasCart ? JSON.parse(JSON.stringify(salesCart)) : [],
            customerId: custId,
            customerSearch: custSearch,
            date: getVal('sale-date-input'),
            discount: saleDisc,
            paid: salePaid,
            note: saleNote
          });
        }
      }

      // 2. Phiếu Nhập Sản Phẩm Mới (#modal-item khi đang mở và không phải chế độ sửa SP cũ)
      const modalItem = document.getElementById('modal-item');
      const editItemId = getVal('item-edit-id');
      if (modalItem && !modalItem.classList.contains('hidden') && !editItemId) {
        const iName = getVal('item-name');
        const iSerial = getVal('item-serial');
        const iImpPrice = getVal('item-import-price');
        const iSellPrice = getVal('item-sell-price');
        const iBatch = getVal('item-import-batch-code');
        const iNote = getVal('item-import-pay-note');
        if (iName.trim() || iSerial.trim() || (iImpPrice && iImpPrice !== '0') || (iSellPrice && iSellPrice !== '0') || iBatch.trim() || iNote.trim()) {
          this.set('NEW_ITEM_IMPORT', {
            category: getVal('item-category'),
            name: iName,
            qty: getVal('item-qty'),
            serial: iSerial,
            condition: getVal('item-condition'),
            importDate: getVal('item-import-date'),
            suppInvoiceDate: getVal('item-supp-invoice-date'),
            batchCode: iBatch,
            cpu: getVal('item-cpu'),
            ram: getVal('item-ram'),
            ssd: getVal('item-ssd'),
            gpu: getVal('item-gpu'),
            screen: getVal('item-screen'),
            singleSpec: getVal('item-single-spec'),
            imageUrl: getVal('item-image-url'),
            supplierId: getVal('item-supplier-select'),
            importPrice: iImpPrice,
            sellPrice: iSellPrice,
            suppWarranty: getVal('item-supp-warranty'),
            custWarranty: getVal('item-cust-warranty'),
            paidStatus: getVal('item-import-paid-status'),
            paidAmount: getVal('item-import-paid-amount'),
            payMethod: getVal('item-import-pay-method'),
            payNote: iNote
          });
        }
      }

      // 3. Phiếu Nhập Kho Lô Lớn AI / Excel (#modal-ai-scan-receipt)
      const modalAi = document.getElementById('modal-ai-scan-receipt');
      if (modalAi && !modalAi.classList.contains('hidden') && typeof aiParsedItems !== 'undefined' && Array.isArray(aiParsedItems)) {
        const validAi = aiParsedItems.filter(r => (r.name || '').trim() || Number(r.importPrice) > 0);
        const aiSupp = getVal('ai-receipt-supplier-name');
        const aiNote = getVal('ai-receipt-note');
        if (validAi.length > 0 || aiSupp.trim() || aiNote.trim()) {
          this.set('AI_IMPORT_RECEIPT', {
            items: JSON.parse(JSON.stringify(aiParsedItems)),
            supplierName: aiSupp,
            suppInvoiceDate: getVal('ai-receipt-supp-invoice-date'),
            batchCode: getVal('ai-receipt-batch-code'),
            importDate: getVal('ai-receipt-date'),
            note: aiNote,
            prepaid: getVal('ai-receipt-prepaid')
          });
        }
      }

      // 4. Phiếu Báo Giá (#tab-quotes khi không phải sửa báo giá cũ)
      const editQuoteId = getVal('quote-edit-id');
      if (!editQuoteId && typeof quoteRows !== 'undefined' && Array.isArray(quoteRows)) {
        const qCust = getVal('quote-customer-name');
        const qPhone = getVal('quote-customer-phone');
        const qAddr = getVal('quote-customer-address');
        const hasQRows = quoteRows.some(r => (r.name || '').trim() || Number(r.price) > 0);
        if (hasQRows || qCust.trim() || qPhone.trim() || qAddr.trim()) {
          this.set('QUOTE_DRAFT', {
            customerName: qCust,
            customerPhone: qPhone,
            customerAddress: qAddr,
            validDays: getVal('quote-valid-days'),
            rows: JSON.parse(JSON.stringify(quoteRows))
          });
        }
      }

      // 5. Dựng Bộ PC (#modal-build-pc)
      if (typeof buildPcCart !== 'undefined' && Array.isArray(buildPcCart) && buildPcCart.length > 0) {
        this.set('BUILD_PC_DRAFT', {
          pcName: getVal('build-pc-name'),
          customerId: getVal('build-pc-customer'),
          cart: JSON.parse(JSON.stringify(buildPcCart))
        });
      }

      // 6. Phiếu Bảo Hành RMA (#tab-warranty)
      const rmaIssue = getVal('rma-issue-input');
      const rmaNote = getVal('rma-note-input');
      if (rmaIssue.trim() || rmaNote.trim()) {
        this.set('RMA_DRAFT', {
          itemId: getVal('rma-item-select'),
          issue: rmaIssue,
          note: rmaNote
        });
      }

      // 7. Phiếu Đổi / Trả Khách Hàng (#tab-returns)
      const hasRetSel = typeof selectedReturnOrderItems !== 'undefined' && Object.keys(selectedReturnOrderItems).length > 0;
      const hasRetExt = typeof selectedReturnExtraItems !== 'undefined' && Array.isArray(selectedReturnExtraItems) && selectedReturnExtraItems.length > 0;
      const retReason = getVal('return-reason-input');
      if (hasRetSel || hasRetExt || retReason.trim()) {
        this.set('CUST_RETURN_DRAFT', {
          orderId: getVal('ret-order-select'),
          returnItems: hasRetSel ? JSON.parse(JSON.stringify(selectedReturnOrderItems)) : {},
          extraItems: hasRetExt ? JSON.parse(JSON.stringify(selectedReturnExtraItems)) : [],
          reason: retReason,
          date: getVal('return-action-date')
        });
      }

      // 8. Phiếu Trả Hàng Nhà Cung Cấp (#modal-return-supplier)
      const modalSupRet = document.getElementById('modal-return-supplier');
      if (modalSupRet && !modalSupRet.classList.contains('hidden')) {
        const hasSupPrices = typeof selectedSupplierReturnPrices !== 'undefined' && Object.keys(selectedSupplierReturnPrices).length > 0;
        const supReason = getVal('ret-sup-reason');
        if (hasSupPrices || supReason.trim()) {
          this.set('SUPP_RETURN_DRAFT', {
            supplierId: getVal('ret-sup-select'),
            method: getVal('ret-sup-method'),
            date: getVal('ret-sup-date'),
            reason: supReason,
            prices: hasSupPrices ? JSON.parse(JSON.stringify(selectedSupplierReturnPrices)) : {}
          });
        }
      }

      // 9. Phiếu Thu / Chi (#tab-finance)
      const finTitle = getVal('fin-title');
      const finAmt = getVal('fin-amount');
      if (finTitle.trim() || (finAmt && finAmt !== '0')) {
        this.set('FINANCE_DRAFT', {
          type: getVal('fin-type'),
          fundAccount: getVal('fin-fund-account'),
          category: getVal('fin-category'),
          customerId: getVal('fin-customer-select'),
          title: finTitle,
          amount: finAmt,
          date: getVal('fin-date')
        });
      }
    },

    // Khôi phục bản nháp cho từng phiếu khi mở trang hoặc mở hộp thoại
    restoreDraft(key) {
      const d = this.get(key);
      if (!d) return false;
      this._isRestoring = true;
      try {
        if (key === 'SALE_ORDER') {
          if (typeof salesCart !== 'undefined' && Array.isArray(d.cart) && salesCart.length > 0) {
            // Chỉ giữ lại các sản phẩm vẫn còn trạng thái AVAILABLE trong kho
            const availIds = new Set((appState?.items || []).filter(i => i.status === 'AVAILABLE').map(i => i.id));
            salesCart.length = 0;
            d.cart.forEach(c => {
              if (!c.itemId || availIds.has(c.itemId)) salesCart.push(c);
            });
          }
          setVal('sale-customer-select', d.customerId);
          setVal('sale-customer-search', d.customerSearch);
          if (d.date) setVal('sale-date-input', d.date);
          if (d.discount !== undefined) setVal('sale-discount-input', d.discount);
          if (d.paid !== undefined) setVal('sale-paid-input', d.paid);
          if (d.note !== undefined) setVal('sale-note-input', d.note);
          if (typeof renderSalesCart === 'function') renderSalesCart();
        } else if (key === 'NEW_ITEM_IMPORT') {
          if (d.category) { setVal('item-category', d.category); if (typeof onItemCategoryChange === 'function') onItemCategoryChange(); }
          setVal('item-name', d.name);
          if (d.qty) setVal('item-qty', d.qty);
          setVal('item-serial', d.serial);
          if (d.condition) setVal('item-condition', d.condition);
          if (d.importDate) setVal('item-import-date', d.importDate);
          if (d.suppInvoiceDate) setVal('item-supp-invoice-date', d.suppInvoiceDate);
          setVal('item-import-batch-code', d.batchCode);
          setVal('item-cpu', d.cpu);
          setVal('item-ram', d.ram);
          setVal('item-ssd', d.ssd);
          setVal('item-gpu', d.gpu);
          setVal('item-screen', d.screen);
          setVal('item-single-spec', d.singleSpec);
          setVal('item-image-url', d.imageUrl);
          if (d.imageUrl && typeof previewItemImageUrl === 'function') previewItemImageUrl(d.imageUrl);
          if (d.supplierId) setVal('item-supplier-select', d.supplierId);
          if (d.importPrice !== undefined) setVal('item-import-price', d.importPrice);
          if (d.sellPrice !== undefined) setVal('item-sell-price', d.sellPrice);
          if (d.suppWarranty !== undefined) setVal('item-supp-warranty', d.suppWarranty);
          if (d.custWarranty !== undefined) setVal('item-cust-warranty', d.custWarranty);
          if (d.paidStatus) setVal('item-import-paid-status', d.paidStatus);
          if (d.paidAmount !== undefined) setVal('item-import-paid-amount', d.paidAmount);
          if (d.payMethod) setVal('item-import-pay-method', d.payMethod);
          setVal('item-import-pay-note', d.payNote);
          if (typeof updateItemPriceWords === 'function') updateItemPriceWords();
          if (typeof syncItemImportDebtPreview === 'function') syncItemImportDebtPreview();
        } else if (key === 'AI_IMPORT_RECEIPT') {
          if (typeof aiParsedItems !== 'undefined' && Array.isArray(d.items) && d.items.length > 0) {
            aiParsedItems.length = 0;
            d.items.forEach(x => aiParsedItems.push(x));
          }
          setVal('ai-receipt-supplier-name', d.supplierName);
          if (d.suppInvoiceDate) setVal('ai-receipt-supp-invoice-date', d.suppInvoiceDate);
          setVal('ai-receipt-batch-code', d.batchCode);
          if (d.importDate) setVal('ai-receipt-date', d.importDate);
          setVal('ai-receipt-note', d.note);
          if (d.prepaid !== undefined) setVal('ai-receipt-prepaid', d.prepaid);
          if (typeof renderAiParsedTable === 'function') renderAiParsedTable();
          if (typeof updateAiReceiptSupplierAndTotals === 'function') updateAiReceiptSupplierAndTotals();
        } else if (key === 'QUOTE_DRAFT') {
          setVal('quote-customer-name', d.customerName);
          setVal('quote-customer-phone', d.customerPhone);
          setVal('quote-customer-address', d.customerAddress);
          if (d.validDays) setVal('quote-valid-days', d.validDays);
          if (typeof quoteRows !== 'undefined' && Array.isArray(d.rows) && d.rows.length > 0) {
            quoteRows.length = 0;
            d.rows.forEach(r => quoteRows.push(r));
            if (typeof renderQuoteRows === 'function') renderQuoteRows();
          }
        } else if (key === 'BUILD_PC_DRAFT') {
          if (d.pcName) setVal('build-pc-name', d.pcName);
          if (d.customerId) setVal('build-pc-customer', d.customerId);
          if (typeof buildPcCart !== 'undefined' && Array.isArray(d.cart) && d.cart.length > 0) {
            buildPcCart.length = 0;
            d.cart.forEach(x => buildPcCart.push(x));
            if (typeof renderBuildPcCart === 'function') renderBuildPcCart();
          }
        } else if (key === 'RMA_DRAFT') {
          if (d.itemId) setVal('rma-item-select', d.itemId);
          setVal('rma-issue-input', d.issue);
          setVal('rma-note-input', d.note);
        } else if (key === 'CUST_RETURN_DRAFT') {
          if (d.orderId) {
            setVal('ret-order-select', d.orderId);
            if (typeof onSelectOrderForReturn === 'function') onSelectOrderForReturn();
          }
          if (typeof selectedReturnOrderItems !== 'undefined' && d.returnItems) {
            Object.assign(selectedReturnOrderItems, d.returnItems);
          }
          if (typeof selectedReturnExtraItems !== 'undefined' && Array.isArray(d.extraItems)) {
            selectedReturnExtraItems.length = 0;
            d.extraItems.forEach(x => selectedReturnExtraItems.push(x));
          }
          setVal('return-reason-input', d.reason);
          if (d.date) setVal('return-action-date', d.date);
          if (typeof renderReturnOrderItemsList === 'function') renderReturnOrderItemsList();
          if (typeof renderReturnExtraItemsList === 'function') renderReturnExtraItemsList();
          if (typeof recalcReturnExchangeTotals === 'function') recalcReturnExchangeTotals();
        } else if (key === 'SUPP_RETURN_DRAFT') {
          if (d.supplierId) setVal('ret-sup-select', d.supplierId);
          if (d.method) setVal('ret-sup-method', d.method);
          if (d.date) setVal('ret-sup-date', d.date);
          setVal('ret-sup-reason', d.reason);
          if (typeof selectedSupplierReturnPrices !== 'undefined' && d.prices) {
            Object.assign(selectedSupplierReturnPrices, d.prices);
          }
          if (typeof renderSupplierReturnItems === 'function') renderSupplierReturnItems();
        } else if (key === 'FINANCE_DRAFT') {
          if (d.type) { setVal('fin-type', d.type); if (typeof onFinanceTypeChange === 'function') onFinanceTypeChange(); }
          if (d.fundAccount) setVal('fin-fund-account', d.fundAccount);
          if (d.category) setVal('fin-category', d.category);
          if (d.customerId) setVal('fin-customer-select', d.customerId);
          setVal('fin-title', d.title);
          if (d.amount !== undefined) setVal('fin-amount', d.amount);
          if (d.date) setVal('fin-date', d.date);
        }
        this.renderBadge(key);
        return true;
      } finally {
        this._isRestoring = false;
      }
    },

    restoreAllOnStartup() {
      const keys = ['SALE_ORDER', 'QUOTE_DRAFT', 'BUILD_PC_DRAFT', 'RMA_DRAFT', 'CUST_RETURN_DRAFT', 'FINANCE_DRAFT'];
      let restoredCount = 0;
      keys.forEach(k => {
        if (this.restoreDraft(k)) restoredCount++;
      });
      if (restoredCount > 0 && typeof showToast === 'function') {
        showToast(`Đã tự động khôi phục ${restoredCount} phiếu nháp đang nhập dở của bạn!`);
      }
    }
  };

  window.LCLAutoDraft = LCLAutoDraft;

  // Bọc các hàm mở modal nhập hàng / trả hàng NCC / AI để tự khôi phục bản nháp khi mở lại
  const origOpenItemModal = window.openItemModal;
  if (typeof origOpenItemModal === 'function') {
    window.openItemModal = function (editId = null) {
      origOpenItemModal.apply(this, arguments);
      if (!editId) {
        setTimeout(() => LCLAutoDraft.restoreDraft('NEW_ITEM_IMPORT'), 30);
      }
    };
  }

  const origOpenAiScan = window.openAiScanReceiptModal;
  if (typeof origOpenAiScan === 'function') {
    window.openAiScanReceiptModal = function () {
      const hadItemsBefore = typeof aiParsedItems !== 'undefined' && aiParsedItems.some(x => (x.name || '').trim());
      origOpenAiScan.apply(this, arguments);
      if (!hadItemsBefore) {
        setTimeout(() => LCLAutoDraft.restoreDraft('AI_IMPORT_RECEIPT'), 30);
      }
    };
  }

  const origOpenSupRet = window.openSupplierReturnModal;
  if (typeof origOpenSupRet === 'function') {
    window.openSupplierReturnModal = function () {
      origOpenSupRet.apply(this, arguments);
      setTimeout(() => LCLAutoDraft.restoreDraft('SUPP_RETURN_DRAFT'), 30);
    };
  }

  // Lắng nghe mọi thao tác gõ phím, chọn dropdown, click thêm/bớt dòng để tự động lưu nháp ngay lập tức
  let _draftDebounceTimer = null;
  function scheduleCapture() {
    clearTimeout(_draftDebounceTimer);
    _draftDebounceTimer = setTimeout(() => LCLAutoDraft.captureActiveForms(), 350);
  }

  document.addEventListener('input', scheduleCapture, true);
  document.addEventListener('change', scheduleCapture, true);
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('button')) {
      setTimeout(() => LCLAutoDraft.captureActiveForms(), 120);
    }
  }, true);

  // Tự khôi phục khi vừa mở trang
  setTimeout(() => {
    LCLAutoDraft.restoreAllOnStartup();
  }, 550);
})();
