/* ==================== 12-internal-ai-assistant.js ==================== */
/* Clean state factory, partner due dates, internal AI chat assistant */
(function () {
  // 1. Dữ liệu khởi tạo sạch thuần mã nguồn
  const cleanStateFactory = function () {
    return {
      authConfig: { adminUser: 'admin', adminPass: '123456', staffUser: 'nhanvien', staffPass: '123456' },
      customLogoDataUrl: null,
      geminiApiKey: '',
      customCategories: [],
      customers: [],
      items: [],
      orders: [],
      quotes: [],
      rmaTickets: [],
      returns: [],
      supplierReturns: [],
      customerPayments: [],
      supplierPayments: [],
      financeRecords: [],
      auditLogs: [],
      stocktakeHistory: [],
      dailySnapshots: [],
      partnerDueDates: {},
      skuCatalog: []
    };
  };
  window.getDefaultState = cleanStateFactory;

  function cleanImportPaidDropdown() {
    const sel = document.getElementById('item-import-paid-status');
    if (!sel) return;
    Array.from(sel.options).forEach(opt => {
      if (opt.value === 'PARTIAL') opt.remove();
    });
  }

  // 2. HÀM LẤY HÀNG TỪ KHO ĐƯA LÊN BÀN QUẦY BÁN HÀNG (GHIM ĐÍCH DANH LÔ / NCC ĐÃ CHỌN)
  window.sendStockItemToSalesCart = function (itemId, specificLotIds = null) {
    const st = (typeof appState !== 'undefined' && appState) ? appState : {};
    const it = (st.items || []).find(x => x.id === itemId);
    if (!it || it.status !== 'AVAILABLE') {
      if (typeof showToast === 'function') showToast('Sản phẩm này không còn ở trạng thái sẵn bán!', 'warning');
      return;
    }
    const lockedIds = Array.isArray(specificLotIds) && specificLotIds.length > 0
      ? specificLotIds.filter(uid => (st.items || []).some(x => x.id === uid && x.status === 'AVAILABLE'))
      : [it.id];
    const supp = (st.customers || []).find(c => c.id === it.supplierId);
    const suppLabel = supp ? supp.name : '';

    if (typeof switchTab === 'function') switchTab('sales');
    setTimeout(() => {
      if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) {
        const gKey = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}`;
        const lockedKey = `${gKey}__SUPP_${it.supplierId || 'NONE'}__${it.importBatchCode || it.id}`;
        const existIdx = salesCart.findIndex(c => c.lockedLotKey === lockedKey);
        if (existIdx !== -1) {
          salesCart[existIdx].qty = Math.min(lockedIds.length, (salesCart[existIdx].qty || 1) + 1);
          salesCart[existIdx].specificUnitIds = lockedIds;
          salesCart[existIdx].maxQty = lockedIds.length;
        } else {
          salesCart.push({
            groupKey: gKey,
            lockedLotKey: lockedKey,
            itemId: it.id,
            specificUnitIds: lockedIds,
            name: it.name,
            specsText: typeof getItemFullSpecs === 'function' ? getItemFullSpecs(it) : '',
            serial: lockedIds.length === 1 ? (it.serial || '') : '',
            qty: 1,
            maxQty: lockedIds.length,
            price: Number(it.sellPrice) || 0,
            warrantyMonths: it.custWarrantyMonths != null ? Number(it.custWarrantyMonths) : 12,
            note: suppLabel ? `Lô NCC: ${suppLabel}` : '',
            showNote: true
          });
        }
        if (typeof renderSalesTab === 'function') renderSalesTab();
      } else if (typeof addItemToSalesCart === 'function') {
        addItemToSalesCart(it.id);
      }
      if (typeof showToast === 'function') {
        showToast(`Đã lấy "${it.name}"${suppLabel ? ' (NCC: ' + suppLabel + ')' : ''} đưa lên bàn quầy Bán Hàng!`);
      }
    }, 60);
  };

  window.sendInventoryGroupToSalesCounter = function (gIdx) {
    const grp = (window._lastInventoryGroups || [])[gIdx];
    if (!grp || !grp.units || grp.units.length === 0) {
      if (typeof showToast === 'function') showToast('Không tìm thấy sản phẩm sẵn bán trong nhóm này!', 'warning');
      return;
    }
    const availUnits = grp.units.filter(u => u.status === 'AVAILABLE');
    if (availUnits.length === 0) {
      if (typeof showToast === 'function') showToast('Sản phẩm này đã hết hàng sẵn bán!', 'warning');
      return;
    }
    window.sendStockItemToSalesCart(availUnits[0].id, availUnits.map(u => u.id));
  };

  // 3. Liên kết ngày hẹn thanh toán công nợ trên bảng KH & NCC
  window.setPartnerDueDate = function (partnerId, dateStr) {
    if (typeof appState === 'undefined' || !appState) return;
    if (!appState.partnerDueDates) appState.partnerDueDates = {};
    appState.partnerDueDates[partnerId] = dateStr;
    if (typeof saveState === 'function') saveState(true);
    if (typeof showToast === 'function') showToast('Đã cập nhật ngày hẹn thanh toán công nợ!');
  };

  function injectPartnerDueDates(tbodySelector) {
    const tbody = document.querySelector(tbodySelector);
    if (!tbody || typeof appState === 'undefined' || !appState) return;
    const today = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
    tbody.querySelectorAll('tr').forEach(tr => {
      if (tr.querySelector('.lcl-due-wrap')) return;
      const rowText = tr.textContent || '';
      const partner = (appState.customers || []).find(p => rowText.includes(p.name));
      if (!partner || typeof getPartnerLedgerStats !== 'function') return;
      const st = getPartnerLedgerStats(partner);
      const debt = tbodySelector.includes('suppliers') ? st.payableDebt : st.receivableDebt;
      const debtCell = tr.children[3];
      if (!debtCell) return;
      const savedDue = (appState.partnerDueDates || {})[partner.id] || '';
      const isOverdue = debt > 0 && savedDue && savedDue < today;
      const wrap = document.createElement('div');
      wrap.className = 'lcl-due-wrap mt-1 flex items-center justify-end gap-1 text-[10px] whitespace-nowrap';
      wrap.innerHTML = `
        <span class="${isOverdue ? 'text-rose-600 font-extrabold' : 'text-slate-400'} whitespace-nowrap">${isOverdue ? 'Quá hạn:' : 'Hẹn TT:'}</span>
        <input type="date" value="${savedDue}" onchange="setPartnerDueDate('${partner.id}', this.value)" class="px-1.5 py-0.5 w-[108px] rounded border ${isOverdue ? 'border-rose-400 bg-rose-50 text-rose-700 font-bold' : 'border-slate-200 text-slate-600'} text-[10px]">
      `;
      debtCell.appendChild(wrap);
    });
  }

  setInterval(() => {
    const itemModal = document.getElementById('modal-item');
    if (itemModal && !itemModal.classList.contains('hidden')) cleanImportPaidDropdown();
    if (document.getElementById('tab-customers')?.classList.contains('active')) injectPartnerDueDates('#customers-tbody');
    if (document.getElementById('tab-suppliers')?.classList.contains('active')) injectPartnerDueDates('#suppliers-tbody');
  }, 2500);

  // 4. TRỢ LÝ AI NỘI BỘ LCL (Bóc tách & Link thẳng sang Phiếu Nhập Kho toàn màn hình hoặc Bàn Quầy Bán Hàng)
  const AI_CHAT_STORAGE_KEY = 'lcl_internal_ai_chat_v6';
  const AI_DRAFTS_STORAGE_KEY = 'lcl_internal_ai_drafts_v6';

  function fixVietnameseText(str) {
    if (!str) return '';
    return typeof decodeLegacyTcvn3Text === 'function' ? decodeLegacyTcvn3Text(String(str)) : String(str);
  }

  const LCLInternalAI = {
    history: [],
    pendingDrafts: {},
    attachedFile: null,

    init() {
      try {
        const raw = localStorage.getItem(AI_CHAT_STORAGE_KEY);
        this.history = raw ? JSON.parse(raw) : [];
      } catch (e) { this.history = []; }
      try {
        const rawDrafts = localStorage.getItem(AI_DRAFTS_STORAGE_KEY);
        this.pendingDrafts = rawDrafts ? JSON.parse(rawDrafts) : {};
      } catch (e) { this.pendingDrafts = {}; }

      if (!this.history.length) {
        this.history.push({
          role: 'bot',
          text: 'Xin chào! Tôi là <strong>Trợ lý AI Nội bộ LCL COMPUTECH</strong>. Bạn có thể bấm <strong>📎 Đính kèm</strong> (hoặc dán ảnh <kbd>Ctrl+V</kbd>) để gửi <strong>ảnh phiếu nhập/xuất, hóa đơn hoặc file Excel (.xlsx, .csv)</strong>. Sau khi bóc tách, tôi sẽ tạo nút chuyển thẳng sang <strong>Phiếu Nhập Kho (màn hình rộng)</strong> hoặc <strong>Bàn Quầy Bán Hàng</strong> để bạn kiểm duyệt & hoàn tất!'
        });
      }
      this.render();
    },

    persistState() {
      try {
        const lightHistory = this.history.map(m => ({
          role: m.role,
          text: m.text.replace(/<img src="data:image[^>]+>/gi, '<span style="font-size:11px;opacity:0.8;">[Ảnh phiếu đính kèm]</span>')
        }));
        localStorage.setItem(AI_CHAT_STORAGE_KEY, JSON.stringify(lightHistory));
        localStorage.setItem(AI_DRAFTS_STORAGE_KEY, JSON.stringify(this.pendingDrafts));
      } catch (e) {}
    },

    toggle() {
      const box = document.getElementById('lcl-ai-drawer');
      if (!box) return;
      box.classList.toggle('open');
      if (box.classList.contains('open')) {
        this.render();
        setTimeout(() => document.getElementById('lcl-ai-input')?.focus(), 50);
      }
    },

    close() {
      const box = document.getElementById('lcl-ai-drawer');
      if (box) box.classList.remove('open');
    },

    toggleExpand() {
      const box = document.getElementById('lcl-ai-drawer');
      const btn = document.getElementById('lcl-ai-expand-btn');
      if (!box) return;
      const isExp = box.classList.toggle('expanded');
      if (btn) btn.textContent = isExp ? '⤡ Thu gọn' : '⤢ Mở rộng';
    },

    clearHistory() {
      this.pendingDrafts = {};
      this.clearAttachment();
      this.history = [{
        role: 'bot',
        text: 'Đã làm mới cuộc trò chuyện. Mời bạn gửi ảnh phiếu nhập/xuất, file Excel hoặc đặt câu hỏi về kho & công nợ LCL!'
      }];
      this.persistState();
      this.render();
    },

    clearAttachment() {
      this.attachedFile = null;
      const bar = document.getElementById('lcl-ai-attachment-bar');
      const inp = document.getElementById('lcl-ai-file-input');
      if (bar) bar.style.display = 'none';
      if (inp) inp.value = '';
    },

    attachImageFile(file) {
      if (!file) return;
      const bar = document.getElementById('lcl-ai-attachment-bar');
      const thumb = document.getElementById('lcl-ai-attach-thumb');
      const icon = document.getElementById('lcl-ai-attach-icon');
      const nameEl = document.getElementById('lcl-ai-attach-name');

      const reader = new FileReader();
      reader.onload = (ev) => {
        const dataUrl = ev.target.result;
        this.attachedFile = {
          kind: 'IMAGE',
          name: file.name || 'Anh_chup_phieu.png',
          mimeType: file.type || 'image/jpeg',
          base64Data: dataUrl.split(',')[1] || '',
          dataUrl
        };
        if (thumb) { thumb.src = dataUrl; thumb.style.display = 'block'; }
        if (icon) icon.style.display = 'none';
        if (nameEl) nameEl.textContent = this.attachedFile.name;
        if (bar) bar.style.display = 'flex';
      };
      reader.readAsDataURL(file);
    },

    handlePaste(event) {
      const items = event?.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type && items[i].type.startsWith('image/')) {
          const blob = items[i].getAsFile();
          if (blob) {
            event.preventDefault();
            this.attachImageFile(blob);
            if (typeof showToast === 'function') showToast('Đã dán ảnh phiếu vào Trợ lý AI!');
            return;
          }
        }
      }
    },

    handleFileSelect(event) {
      const file = event?.target?.files?.[0];
      if (!file) return;
      if (file.type.startsWith('image/')) {
        this.attachImageFile(file);
        return;
      }
      if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
        const bar = document.getElementById('lcl-ai-attachment-bar');
        const thumb = document.getElementById('lcl-ai-attach-thumb');
        const icon = document.getElementById('lcl-ai-attach-icon');
        const nameEl = document.getElementById('lcl-ai-attach-name');
        const reader = new FileReader();
        reader.onload = (ev) => {
          const res = String(ev.target.result || '');
          const base64Data = res.includes(',') ? res.split(',')[1] : res;
          this.attachedFile = {
            kind: 'PDF',
            name: file.name,
            mimeType: 'application/pdf',
            base64Data
          };
          if (thumb) thumb.style.display = 'none';
          if (icon) {
            icon.className = 'fa-solid fa-file-pdf text-rose-600 text-base';
            icon.style.display = 'inline-block';
          }
          if (nameEl) nameEl.textContent = file.name;
          if (bar) bar.style.display = 'flex';
        };
        reader.onerror = () => {
          if (typeof showToast === 'function') showToast('Không đọc được file PDF này!', 'error');
        };
        reader.readAsDataURL(file);
        return;
      }

      const bar = document.getElementById('lcl-ai-attachment-bar');
      const thumb = document.getElementById('lcl-ai-attach-thumb');
      const icon = document.getElementById('lcl-ai-attach-icon');
      const nameEl = document.getElementById('lcl-ai-attach-name');

      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          let rows = [];
          let textSummary = '';
          let wb = null;
          if (typeof XLSX !== 'undefined') {
            wb = XLSX.read(ev.target.result, { type: 'array', cellDates: true });
            const firstSheet = wb.Sheets[wb.SheetNames[0]];
            rows = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
            textSummary = wb.SheetNames.map(sn => '--- SHEET: ' + sn + ' ---\n' + XLSX.utils.sheet_to_csv(wb.Sheets[sn])).join('\n\n');
          } else {
            textSummary = new TextDecoder('utf-8').decode(ev.target.result);
          }
          this.attachedFile = {
            kind: 'EXCEL',
            name: file.name,
            wb,
            rows,
            textSummary: textSummary.slice(0, 18000)
          };
          if (thumb) thumb.style.display = 'none';
          if (icon) icon.style.display = 'inline-block';
          if (nameEl) nameEl.textContent = file.name;
          if (bar) bar.style.display = 'flex';
        } catch (err) {
          if (typeof showToast === 'function') showToast('Không đọc được nội dung file Excel này!', 'error');
        }
      };
      reader.readAsArrayBuffer(file);
    },

    parseExcelLocally(fileObj) {
      if (fileObj.wb && typeof parseVoucherLedgerWorkbook === 'function') {
        try {
          const ledger = parseVoucherLedgerWorkbook(fileObj.wb);
          if (ledger && Array.isArray(ledger.items) && ledger.items.length > 0) {
            return {
              partnerName: fixVietnameseText(ledger.supplierName || fileObj.name.replace(/\.(xlsx|xls|csv)$/i, '')),
              invoiceDate: ledger.latestDate || (typeof getTodayStr === 'function' ? getTodayStr() : ''),
              prepaidAmount: Number(ledger.totalPaidInFile) || 0,
              openingDebt: Number(ledger.openingDebt) || 0,
              note: ledger.openingDebt > 0 ? `Import từ ${fileObj.name} (Dư đầu kỳ: ${Number(ledger.openingDebt).toLocaleString('vi-VN')}đ)` : `Import từ ${fileObj.name}`,
              items: ledger.items.map(x => {
                const cleanName = fixVietnameseText(x.name);
                return {
                  checked: true,
                  category: x.category || (typeof inferCategoryFromProductName === 'function' ? inferCategoryFromProductName(cleanName) : 'Laptop'),
                  name: cleanName,
                  qty: Math.max(1, Number(x.qty) || 1),
                  serial: fixVietnameseText(x.serial || ''),
                  price: Math.max(0, Number(x.importPrice) || 0),
                  warrantyMonths: Number(x.warrantyMonths) || 12
                };
              })
            };
          }
        } catch (e) {}
      }

      const rows = fileObj.rows;
      if (!Array.isArray(rows) || !rows.length) return null;
      let headerIdx = -1;
      let colName = -1, colQty = -1, colPrice = -1, colBh = -1, colSerial = -1;
      let detectedPartner = fileObj.name.replace(/\.(xlsx|xls|csv)$/i, '').trim();

      for (let r = 0; r < Math.min(rows.length, 25); r++) {
        const rowStrs = rows[r].map(c => fixVietnameseText(String(c || '')).trim().toLowerCase());
        const lineJoined = rows[r].map(c => fixVietnameseText(String(c || '')).trim()).filter(Boolean).join(' ');
        if (/nhà cung cấp|ncc|đơn vị bán|công ty|khách hàng/i.test(lineJoined) && lineJoined.length < 120) {
          detectedPartner = lineJoined.replace(/^(nhà cung cấp|ncc|đơn vị bán|khách hàng)\s*[:\-]?\s*/i, '').trim() || detectedPartner;
        }

        const nIdx = rowStrs.findIndex(c => /tên hàng|tên sản phẩm|mặt hàng|hàng hóa|sản phẩm|diễn giải|nội dung/.test(c));
        const pIdx = rowStrs.findIndex(c => /đơn giá|giá nhập|giá bán|giá/.test(c));
        if (nIdx !== -1 && pIdx !== -1) {
          headerIdx = r;
          colName = nIdx;
          colPrice = pIdx;
          colQty = rowStrs.findIndex(c => /^(sl|số lượng|so luong|qty)$/.test(c) || c.includes('số lượng'));
          colBh = rowStrs.findIndex(c => /bảo hành|bh/.test(c));
          colSerial = rowStrs.findIndex(c => /serial|sn|tag/.test(c));
          break;
        }
      }

      if (headerIdx === -1) return null;
      const items = [];
      for (let r = headerIdx + 1; r < rows.length; r++) {
        const row = rows[r];
        const rawName = fixVietnameseText(String(row[colName] || '')).trim();
        if (!rawName || /^(tổng cộng|cộng tiền|thuế|chiết khấu|ghi chú|người lập)/i.test(rawName)) continue;
        const price = Number(String(row[colPrice] || '0').replace(/[^\d]/g, '')) || 0;
        const qty = Math.max(1, Math.round(Number(colQty !== -1 ? String(row[colQty] || '1').replace(/[^\d.]/g, '') : '1') || 1));
        const bh = Number(colBh !== -1 ? String(row[colBh] || '12').replace(/[^\d]/g, '') : '12') || 12;
        const serial = colSerial !== -1 ? fixVietnameseText(String(row[colSerial] || '')).trim() : '';
        if (price > 0 || qty > 0) {
          items.push({
            checked: true,
            category: typeof inferCategoryFromProductName === 'function' ? inferCategoryFromProductName(rawName) : 'Laptop',
            name: rawName,
            qty,
            serial,
            price,
            warrantyMonths: bh
          });
        }
      }
      if (!items.length) return null;
      return {
        partnerName: detectedPartner,
        invoiceDate: typeof getTodayStr === 'function' ? getTodayStr() : '',
        prepaidAmount: 0,
        openingDebt: 0,
        note: `Import từ ${fileObj.name}`,
        items
      };
    },

    render() {
      const box = document.getElementById('lcl-ai-messages');
      if (!box) return;
      box.innerHTML = this.history.map(m =>
        `<div class="${m.role === 'user' ? 'lcl-ai-msg-user' : 'lcl-ai-msg-bot'}">${m.text}</div>`
      ).join('');
      box.scrollTop = box.scrollHeight;
    },

    buildAppContextSnapshot() {
      const st = (typeof appState !== 'undefined' && appState) ? appState : { items: [], orders: [], customers: [] };
      const avail = (st.items || []).filter(i => i.status === 'AVAILABLE');
      const stockMap = {};
      avail.forEach(i => {
        const k = i.name;
        if (!stockMap[k]) stockMap[k] = { name: i.name, qty: 0, sellPrice: i.sellPrice, importPrice: i.importPrice };
        stockMap[k].qty++;
      });
      const partnerSummary = (st.customers || []).map(p => {
        const led = typeof getPartnerLedgerStats === 'function' ? getPartnerLedgerStats(p) : { receivableDebt: 0, payableDebt: 0 };
        return { name: p.name, role: p.role, phone: p.phone, khNoLcl: led.receivableDebt, lclNoNcc: led.payableDebt };
      });
      return JSON.stringify({
        tonKhoSanBan: Object.values(stockMap).slice(0, 60),
        tongSoDonXuat: (st.orders || []).length,
        doiTacCongNo: partnerSummary.slice(0, 50)
      });
    },

    getStockCountForName(name) {
      const q = String(name || '').trim().toLowerCase();
      if (!q || typeof appState === 'undefined' || !appState) return 0;
      return (appState.items || []).filter(i => i.status === 'AVAILABLE' && (i.name || '').toLowerCase().includes(q)).length;
    },

    buildReviewCardHtml(draftId) {
      const d = this.pendingDrafts[draftId];
      if (!d) return '';
      const isImport = d.action === 'IMPORT_STOCK';
      const partnerLabel = isImport ? 'Nhà cung cấp (NCC)' : 'Khách hàng mua';
      const customersList = (typeof appState !== 'undefined' && appState && Array.isArray(appState.customers)) ? appState.customers : [];
      const partnerOptions = customersList.map(c => `<option value="${(c.name || '').replace(/"/g, '&quot;')}">`).join('');
      const cats = typeof getAllProductCategories === 'function'
        ? getAllProductCategories()
        : ['Laptop', 'PC / Workstation', 'Màn hình', 'Máy in', 'Mainboard', 'CPU', 'RAM', 'Ổ cứng SSD / HDD', 'Card đồ họa (VGA)', 'Phím / Chuột / Tai nghe', 'Sạc / Cáp / Phụ kiện'];

      const rowsHtml = d.items.map((it, idx) => {
        const availCount = !isImport ? this.getStockCountForName(it.name) : 0;
        const stockHint = !isImport
          ? (availCount >= (Number(it.qty) || 1)
              ? `<span style="color:#059669;font-size:9.5px;font-weight:700;">✓ Kho còn ${availCount}</span>`
              : `<span style="color:#dc2626;font-size:9.5px;font-weight:700;">⚠ Kho còn ${availCount}</span>`)
          : '';
        return `
          <tr style="border-top:1px solid #e2e8f0;${it.checked === false ? 'opacity:0.45;' : ''}">
            <td style="padding:4px 2px;width:20px;text-align:center;">
              <input type="checkbox" ${it.checked !== false ? 'checked' : ''} onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'checked', this.checked)">
            </td>
            <td style="padding:4px 2px;">
              <input type="text" value="${(it.name || '').replace(/"/g, '&quot;')}" onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'name', this.value)" style="width:100%;font-weight:700;">
              <div style="display:flex;align-items:center;gap:4px;margin-top:2px;">
                ${isImport ? `<select onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'category', this.value)" style="font-size:9.5px;padding:1px 4px;">${cats.map(c => `<option value="${c}" ${it.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select>` : stockHint}
                <input type="text" value="${(it.serial || '').replace(/"/g, '&quot;')}" onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'serial', this.value)" placeholder="Serial (tùy chọn)" style="font-size:9.5px;padding:1px 4px;width:95px;">
              </div>
            </td>
            <td style="padding:4px 2px;width:44px;vertical-align:top;">
              <input type="number" min="1" value="${it.qty || 1}" onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'qty', Number(this.value)||1)" style="width:100%;text-align:center;font-weight:700;">
            </td>
            <td style="padding:4px 2px;width:86px;vertical-align:top;">
              <input type="number" min="0" step="1000" value="${it.price || 0}" onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'price', Number(this.value)||0)" style="width:100%;text-align:right;font-weight:700;">
            </td>
            <td style="padding:4px 2px;width:40px;vertical-align:top;">
              <input type="number" min="0" value="${it.warrantyMonths ?? 12}" onchange="LCLInternalAI.updateDraftItem('${draftId}', ${idx}, 'warrantyMonths', Number(this.value)||0)" style="width:100%;text-align:center;" title="Bảo hành (tháng)">
            </td>
            <td style="padding:4px 2px;width:20px;text-align:center;vertical-align:top;">
              <button type="button" onclick="LCLInternalAI.removeDraftItem('${draftId}', ${idx})" style="color:#dc2626;background:none;border:none;font-weight:800;cursor:pointer;">✕</button>
            </td>
          </tr>
        `;
      }).join('');

      const activeItems = d.items.filter(x => x.checked !== false);
      const totalQty = activeItems.reduce((s, x) => s + (Number(x.qty) || 1), 0);
      const totalVal = activeItems.reduce((s, x) => s + (Number(x.qty) || 1) * (Number(x.price) || 0), 0);

      return `
        <div id="ai-review-${draftId}" class="lcl-ai-review-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px;">
            <span style="font-weight:800;color:#312e81;font-size:11px;">
              <i class="fa-solid fa-clipboard-check mr-1"></i> DỮ LIỆU BÓC TÁCH (${activeItems.length} mã / ${totalQty} SP)
            </span>
            <select onchange="LCLInternalAI.switchDraftType('${draftId}', this.value)" style="font-weight:800;color:${isImport ? '#047857' : '#dc2626'};">
              <option value="IMPORT_STOCK" ${isImport ? 'selected' : ''}>📥 Phiếu Nhập Kho (Từ NCC)</option>
              <option value="CREATE_SALE" ${!isImport ? 'selected' : ''}>📤 Phiếu Xuất Bán (Ra Bàn Quầy)</option>
            </select>
          </div>

          <div style="display:grid;grid-template-columns:1fr 112px;gap:6px;margin-bottom:6px;">
            <div>
              <div style="font-size:10px;font-weight:700;color:#475569;margin-bottom:2px;">${partnerLabel}:</div>
              <input list="dl-${draftId}" type="text" value="${(d.partnerName || '').replace(/"/g, '&quot;')}" onchange="LCLInternalAI.updateDraftMeta('${draftId}', 'partnerName', this.value)" placeholder="Chọn hoặc nhập tên ${partnerLabel}..." style="width:100%;font-weight:700;">
              <datalist id="dl-${draftId}">${partnerOptions}</datalist>
            </div>
            <div>
              <div style="font-size:10px;font-weight:700;color:#475569;margin-bottom:2px;">Ngày chứng từ:</div>
              <input type="date" value="${d.invoiceDate || (typeof getTodayStr === 'function' ? getTodayStr() : '')}" onchange="LCLInternalAI.updateDraftMeta('${draftId}', 'invoiceDate', this.value)" style="width:100%;font-weight:600;">
            </div>
          </div>

          <div style="display:grid;grid-template-columns:1fr 120px;gap:6px;margin-bottom:6px;">
            <div>
              <input type="text" value="${(d.note || '').replace(/"/g, '&quot;')}" onchange="LCLInternalAI.updateDraftMeta('${draftId}', 'note', this.value)" placeholder="Ghi chú phiếu / Số hóa đơn..." style="width:100%;">
            </div>
            <div>
              <input type="number" min="0" step="10000" value="${d.prepaidAmount || 0}" onchange="LCLInternalAI.updateDraftMeta('${draftId}', 'prepaidAmount', Number(this.value)||0)" placeholder="${isImport ? 'Đã trả NCC (₫)' : 'Khách trả (₫)'}" title="${isImport ? 'Số tiền đã trả trước cho NCC (₫)' : 'Số tiền khách thanh toán (₫)'}" style="width:100%;text-align:right;font-weight:700;color:#047857;">
            </div>
          </div>

          <div style="overflow-x:auto;max-height:210px;overflow-y:auto;border:1px solid #e2e8f0;border-radius:8px;">
            <table style="width:100%;border-collapse:collapse;font-size:11px;">
              <thead>
                <tr style="background:#f1f5f9;color:#475569;font-size:10px;position:sticky;top:0;">
                  <th style="padding:3px;">✓</th>
                  <th style="text-align:left;padding:3px;">Tên Sản Phẩm & Serial</th>
                  <th style="text-align:center;padding:3px;">SL</th>
                  <th style="text-align:right;padding:3px;">${isImport ? 'Giá Nhập' : 'Giá Bán'}</th>
                  <th style="text-align:center;padding:3px;">BH</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>

          <div style="display:flex;align-items:center;justify-content:space-between;margin-top:7px;padding-top:6px;border-top:1px dashed #cbd5e1;">
            <button type="button" onclick="LCLInternalAI.addDraftItem('${draftId}')" style="background:#f1f5f9;color:#334155;border:1px solid #cbd5e1;border-radius:6px;padding:3px 8px;font-size:10px;font-weight:700;cursor:pointer;">+ Thêm dòng</button>
            <span style="font-size:11px;font-weight:800;color:#0f172a;">Tổng cộng: ${totalVal.toLocaleString('vi-VN')} ₫</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:5px;margin-top:8px;">
            <button type="button" onclick="LCLInternalAI.approveDraft('${draftId}')" style="width:100%;background:${isImport ? '#4f46e5' : '#dc2626'};color:#fff;border:none;border-radius:9px;padding:8px 10px;font-weight:800;font-size:11.5px;cursor:pointer;box-shadow:0 3px 10px rgba(79,70,229,0.25);">
              <i class="fa-solid fa-up-right-from-square mr-1"></i> ${isImport ? 'Duyệt & Mở Phiếu Nhập Kho (Màn Hình Rộng) →' : 'Duyệt & Chuyển Sang Bàn Quầy Bán Hàng →'}
            </button>
            <button type="button" onclick="LCLInternalAI.rejectDraft('${draftId}')" style="width:100%;background:#f1f5f9;color:#475569;border:1px solid #cbd5e1;border-radius:8px;padding:5px 10px;font-weight:700;font-size:11px;cursor:pointer;">Hủy bỏ phiếu nháp</button>
          </div>
        </div>
      `;
    },

    updateDraftMeta(draftId, field, val) {
      const d = this.pendingDrafts[draftId];
      if (!d) return;
      d[field] = val;
      this.persistState();
    },

    updateDraftItem(draftId, idx, field, val) {
      const d = this.pendingDrafts[draftId];
      if (!d || !d.items[idx]) return;
      d.items[idx][field] = val;
      this.persistState();
      const card = document.getElementById('ai-review-' + draftId);
      if (card) card.outerHTML = this.buildReviewCardHtml(draftId);
    },

    removeDraftItem(draftId, idx) {
      const d = this.pendingDrafts[draftId];
      if (!d) return;
      d.items.splice(idx, 1);
      this.persistState();
      const card = document.getElementById('ai-review-' + draftId);
      if (card) card.outerHTML = this.buildReviewCardHtml(draftId);
    },

    addDraftItem(draftId) {
      const d = this.pendingDrafts[draftId];
      if (!d) return;
      d.items.push({ checked: true, category: 'Laptop', name: 'Sản phẩm mới', qty: 1, serial: '', price: 0, warrantyMonths: 12 });
      this.persistState();
      const card = document.getElementById('ai-review-' + draftId);
      if (card) card.outerHTML = this.buildReviewCardHtml(draftId);
    },

    switchDraftType(draftId, newType) {
      const d = this.pendingDrafts[draftId];
      if (!d) return;
      d.action = newType;
      this.persistState();
      const card = document.getElementById('ai-review-' + draftId);
      if (card) card.outerHTML = this.buildReviewCardHtml(draftId);
    },

    rejectDraft(draftId) {
      delete this.pendingDrafts[draftId];
      this.persistState();
      const card = document.getElementById('ai-review-' + draftId);
      if (card) card.innerHTML = '<div style="color:#64748b;font-style:italic;font-size:11px;">Đã hủy phiếu nháp này (không thay đổi dữ liệu kho).</div>';
    },

    // Đọc dự phòng trực tiếp từ DOM nếu vì lý do nào đó pendingDrafts bị thiếu
    extractDraftFromDomCard(draftId) {
      const card = document.getElementById('ai-review-' + draftId);
      if (!card) return null;
      const selType = card.querySelector('select');
      const action = selType ? selType.value : 'IMPORT_STOCK';
      const metaInputs = card.querySelectorAll('div > input');
      const partnerName = metaInputs[0]?.value || '';
      const invoiceDate = metaInputs[1]?.value || (typeof getTodayStr === 'function' ? getTodayStr() : '');
      const note = metaInputs[2]?.value || '';
      const prepaidAmount = Number(metaInputs[3]?.value) || 0;

      const items = [];
      card.querySelectorAll('tbody tr').forEach(tr => {
        const cb = tr.querySelector('input[type="checkbox"]');
        if (cb && !cb.checked) return;
        const textInps = tr.querySelectorAll('input[type="text"]');
        const numInps = tr.querySelectorAll('input[type="number"]');
        const catSel = tr.querySelector('select');
        const name = (textInps[0]?.value || '').trim();
        if (!name) return;
        items.push({
          checked: true,
          category: catSel ? catSel.value : (typeof inferCategoryFromProductName === 'function' ? inferCategoryFromProductName(name) : 'Laptop'),
          name,
          serial: (textInps[1]?.value || '').trim(),
          qty: Math.max(1, Number(numInps[0]?.value) || 1),
          price: Math.max(0, Number(numInps[1]?.value) || 0),
          warrantyMonths: Number(numInps[2]?.value) || 12
        });
      });
      return { action, partnerName, invoiceDate, note, prepaidAmount, items };
    },

    approveDraft(draftId) {
      let d = this.pendingDrafts[draftId] || this.extractDraftFromDomCard(draftId);
      if (!d) {
        if (typeof showToast === 'function') showToast('Không tìm thấy dữ liệu phiếu nháp để chuyển!', 'error');
        return;
      }
      const selectedRows = (d.items || []).filter(x => x.checked !== false && (x.name || '').trim());
      if (!selectedRows.length) {
        if (typeof showToast === 'function') showToast('Vui lòng tích chọn ít nhất 1 dòng sản phẩm hợp lệ!', 'error');
        return;
      }

      if (d.action === 'IMPORT_STOCK') {
        // ĐẨY TOÀN BỘ DỮ LIỆU SANG PHIẾU NHẬP KHO MÀN HÌNH RỘNG (#modal-ai-scan-receipt) ĐỂ THAO TÁC TIẾP!
        this.close(); // Thu gọn box chat để màn hình Phiếu Nhập Kho hiển thị rộng rãi, không bị che khuất
        if (typeof switchTab === 'function') switchTab('inventory');

        if (typeof aiParsedItems !== 'undefined' && Array.isArray(aiParsedItems)) {
          aiParsedItems.length = 0;
          selectedRows.forEach(row => {
            const impPrice = Math.max(0, Number(row.price) || 0);
            const autoSell = impPrice > 0 ? Math.round((impPrice * 1.15) / 10000) * 10000 : 0;
            const cleanName = fixVietnameseText(row.name.trim());
            aiParsedItems.push({
              category: row.category || (typeof inferCategoryFromProductName === 'function' ? inferCategoryFromProductName(cleanName) : 'Laptop'),
              name: cleanName,
              qty: Math.max(1, Number(row.qty) || 1),
              serial: fixVietnameseText((row.serial || '').trim()),
              importPrice: impPrice,
              sellPrice: autoSell,
              warrantyMonths: Number(row.warrantyMonths) || 12
            });
          });
        }

        const suppInp = document.getElementById('ai-receipt-supplier-name');
        const invDateInp = document.getElementById('ai-receipt-supp-invoice-date');
        const impDateInp = document.getElementById('ai-receipt-date');
        const noteInp = document.getElementById('ai-receipt-note');
        const prepaidInp = document.getElementById('ai-receipt-prepaid');

        if (suppInp) suppInp.value = fixVietnameseText((d.partnerName || '').trim());
        const todayStr = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
        if (invDateInp) invDateInp.value = (d.invoiceDate && /^\d{4}-\d{2}-\d{2}$/.test(d.invoiceDate)) ? d.invoiceDate : todayStr;
        if (impDateInp) impDateInp.value = todayStr;
        if (noteInp) noteInp.value = fixVietnameseText((d.note || '').trim());
        if (prepaidInp) {
          const preVal = Math.max(0, Number(d.prepaidAmount) || 0);
          prepaidInp.value = typeof formatDots === 'function' ? formatDots(preVal) : preVal.toLocaleString('vi-VN');
        }

        if (d.openingDebt > 0) {
          window._excelImportedMeta = { openingDebt: Number(d.openingDebt) || 0, supplierName: d.partnerName || '' };
        }

        if (typeof populateAiSupplierDatalist === 'function') populateAiSupplierDatalist();
        if (typeof renderAiParsedTable === 'function') renderAiParsedTable();
        if (typeof updateAiReceiptSupplierAndTotals === 'function') updateAiReceiptSupplierAndTotals();
        if (typeof setAiScanStatus === 'function') {
          setAiScanStatus(`Đã chuyển ${selectedRows.length} mã hàng từ Trợ lý AI sang Phiếu Nhập Kho! Kiểm tra giá bán, số tiền trả trước rồi bấm "Nhập Toàn Bộ Vào Kho LCL".`, 'ok');
        }
        if (typeof openModal === 'function') openModal('modal-ai-scan-receipt');
        if (typeof showToast === 'function') showToast(`Đã mở Phiếu Nhập Kho toàn màn hình với ${selectedRows.length} mã hàng!`);
      } else {
        // Đẩy sang màn hình Bán Hàng & Đơn Xuất rộng rãi
        this.close();
        this.applySaleDraftToScreen({ ...d, items: selectedRows });
        if (typeof showToast === 'function') showToast(`Đã chuyển ${selectedRows.length} mã hàng sang bàn quầy Bán Hàng!`);
      }
    },

    applySaleDraftToScreen(draft) {
      if (typeof switchTab === 'function') switchTab('sales');
      const st = (typeof appState !== 'undefined' && appState) ? appState : { items: [], customers: [] };
      if (draft.partnerName) {
        const foundCust = (st.customers || []).find(c => (c.name || '').toLowerCase().includes(draft.partnerName.toLowerCase()));
        if (foundCust) {
          const hid = document.getElementById('sale-customer-select');
          const inp = document.getElementById('sale-customer-search');
          if (hid) hid.value = foundCust.id;
          if (inp) inp.value = foundCust.name;
        }
      }
      if (Number(draft.prepaidAmount) > 0) {
        const paidInp = document.getElementById('sale-paid-input');
        if (paidInp) paidInp.value = Number(draft.prepaidAmount).toLocaleString('vi-VN');
      }
      if (draft.note) {
        const noteInp = document.getElementById('sale-note-input');
        if (noteInp) noteInp.value = draft.note;
      }

      let missingList = [];
      if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) {
        draft.items.forEach(req => {
          const reqName = (req.name || '').trim().toLowerCase();
          const needQty = Math.max(1, Number(req.qty) || 1);
          const matchedUnits = (st.items || []).filter(it => it.status === 'AVAILABLE' && (it.name || '').toLowerCase().includes(reqName));
          if (matchedUnits.length === 0) {
            missingList.push(`${req.name} (SL ${needQty})`);
            return;
          }
          const sample = matchedUnits[0];
          const gKey = `${(sample.name || '').trim().toLowerCase()}__${Number(sample.sellPrice) || 0}`;
          const takeQty = Math.min(matchedUnits.length, needQty);
          if (takeQty < needQty) {
            missingList.push(`${req.name} (thiếu ${needQty - takeQty} chiếc)`);
          }
          const existIdx = salesCart.findIndex(x => x.groupKey === gKey || x.itemId === sample.id);
          if (existIdx !== -1) {
            salesCart[existIdx].qty = Math.min(matchedUnits.length, (salesCart[existIdx].qty || 1) + takeQty);
          } else {
            salesCart.push({
              groupKey: gKey,
              itemId: sample.id,
              name: sample.name,
              specsText: typeof getItemFullSpecs === 'function' ? getItemFullSpecs(sample) : '',
              serial: matchedUnits.length === 1 ? (sample.serial || '') : '',
              qty: takeQty,
              maxQty: matchedUnits.length,
              price: Number(req.price) > 0 ? Number(req.price) : (Number(sample.sellPrice) || 0),
              warrantyMonths: req.warrantyMonths != null ? Number(req.warrantyMonths) : (sample.custWarrantyMonths != null ? Number(sample.custWarrantyMonths) : 12),
              note: '',
              showNote: true
            });
          }
        });
        if (typeof renderSalesTab === 'function') renderSalesTab();
      }
      if (missingList.length > 0 && typeof showToast === 'function') {
        showToast(`Lưu ý: Kho chưa đủ hàng cho: ${missingList.join(', ')}`, 'warning');
      }
    },

    async send() {
      const inp = document.getElementById('lcl-ai-input');
      const text = (inp?.value || '').trim();
      const fileObj = this.attachedFile;
      if (!text && !fileObj) return;

      inp.value = '';
      this.clearAttachment();

      let userBubbleHtml = '';
      if (fileObj) {
        if (fileObj.kind === 'IMAGE') {
          userBubbleHtml += `<img src="${fileObj.dataUrl}" style="max-width:170px;max-height:115px;border-radius:8px;margin-bottom:4px;display:block;">`;
        } else {
          userBubbleHtml += `<div style="font-size:11px;background:rgba(255,255,255,0.14);padding:3px 7px;border-radius:6px;margin-bottom:4px;"><i class="fa-solid fa-file-excel mr-1"></i>${fileObj.name}</div>`;
        }
      }
      userBubbleHtml += text ? text.replace(/</g, '&lt;') : 'Phân tích chứng từ đính kèm để kiểm duyệt nhập/xuất kho';

      this.history.push({ role: 'user', text: userBubbleHtml });
      this.history.push({ role: 'bot', text: '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Đang bóc tách dữ liệu & đối chiếu kho LCL...' });
      this.render();

      const apiKey = (
        document.getElementById('ai-gemini-key')?.value ||
        (typeof appState !== 'undefined' && appState?.geminiApiKey) ||
        localStorage.getItem('lcl_gemini_api_key') ||
        ''
      ).trim();

      if (fileObj && fileObj.kind === 'EXCEL') {
        const localParsed = this.parseExcelLocally(fileObj);
        if (localParsed && localParsed.items.length > 0) {
          const isExportIntent = /xuất bán|bán cho|khách hàng|xuất kho/i.test(text);
          const draftId = 'DRAFT-' + Date.now().toString().slice(-6);
          this.pendingDrafts[draftId] = {
            action: isExportIntent ? 'CREATE_SALE' : 'IMPORT_STOCK',
            partnerName: localParsed.partnerName,
            invoiceDate: localParsed.invoiceDate,
            prepaidAmount: localParsed.prepaidAmount,
            openingDebt: localParsed.openingDebt || 0,
            note: localParsed.note,
            items: localParsed.items
          };
          this.history[this.history.length - 1] = {
            role: 'bot',
            text: `Tôi đã đọc xong file Excel <strong>${fileObj.name}</strong> (${localParsed.items.length} mã hàng). Bấm nút màu tím bên dưới để chuyển toàn bộ sang <strong>Phiếu Nhập Kho (màn hình rộng)</strong> kiểm duyệt & nhập kho:` + this.buildReviewCardHtml(draftId)
          };
          this.persistState();
          this.render();
          return;
        }
      }

      if (!apiKey) {
        this.history[this.history.length - 1] = {
          role: 'bot',
          text: 'Để đọc ảnh chụp phiếu hoặc hội thoại AI thông minh, bạn cần dán <strong>Gemini API Key</strong> một lần vào mục <strong>AI Quét Phiếu / Nhập Excel</strong> trên thanh công cụ (hệ thống sẽ tự động lưu lại cho các lần sau).'
        };
        this.persistState();
        this.render();
        return;
      }

      const systemPrompt = `Bạn là Trợ lý AI Nội bộ duy nhất của ứng dụng quản lý bán hàng, kho, bảo hành LCL COMPUTECH.
QUY TẮC BẮT BUỘC:
1. CHỈ hỗ trợ các nghiệp vụ trong App LCL (bóc tách phiếu nhập kho, phiếu xuất bán hàng, tra cứu tồn kho, công nợ KH/NCC, hướng dẫn sử dụng App).
2. Khi người dùng gửi ảnh phiếu nhập/xuất, file Excel, file PDF hoặc yêu cầu nhập/xuất hàng:
   - Xác định đây là phiếu NHẬP KHO ("IMPORT_STOCK" - mua vào của NCC) hay phiếu XUẤT BÁN ("CREATE_SALE" - bán ra cho khách hàng).
   - Trả lời ngắn gọn tóm tắt chứng từ, và BẮT BUỘC đính kèm đúng 1 khối JSON chuẩn ở cuối để hệ thống hiển thị Bảng Kiểm Duyệt cho người dùng xác nhận:
\`\`\`json
{"action":"IMPORT_STOCK","partnerName":"Tên NCC hoặc Khách hàng","invoiceDate":"YYYY-MM-DD","prepaidAmount":0,"note":"","items":[{"category":"Laptop","name":"Tên sản phẩm đầy đủ","qty":1,"serial":"","price":0,"warrantyMonths":12}]}
\`\`\`
3. Nếu người dùng hỏi chủ đề ngoài phạm vi App LCL, từ chối lịch sự.
Dữ liệu hiện tại của App LCL: ${this.buildAppContextSnapshot()}`;

      const parts = [{ text: systemPrompt + '\n\nYêu cầu người dùng: ' + (text || 'Hãy bóc tách toàn bộ sản phẩm, số lượng, đơn giá, đối tác từ chứng từ đính kèm này.') }];
      if (fileObj) {
        if (fileObj.kind === 'IMAGE') {
          parts.push({ inline_data: { mime_type: fileObj.mimeType, data: fileObj.base64Data } });
        } else if (fileObj.kind === 'EXCEL') {
          parts.push({ text: '\n\nNội dung bảng Excel/CSV đính kèm:\n' + fileObj.textSummary });
        } else if (fileObj.kind === 'PDF') {
          parts.push({ inline_data: { mime_type: 'application/pdf', data: fileObj.base64Data } });
        }
      }

      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts }] })
        });
        const data = await res.json();
        const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text || 'Không nhận được phản hồi từ Gemini API. Vui lòng kiểm tra lại API Key.';

        let reviewCardHtml = '';
        const jsonMatch = reply.match(/```json\s*([\s\S]*?)```/i);
        if (jsonMatch) {
          try {
            const cmd = JSON.parse(jsonMatch[1]);
            if ((cmd.action === 'IMPORT_STOCK' || cmd.action === 'CREATE_SALE') && Array.isArray(cmd.items) && cmd.items.length > 0) {
              const draftId = 'DRAFT-' + Date.now().toString().slice(-6);
              this.pendingDrafts[draftId] = {
                action: cmd.action,
                partnerName: fixVietnameseText(cmd.partnerName || cmd.customerName || ''),
                invoiceDate: cmd.invoiceDate || (typeof getTodayStr === 'function' ? getTodayStr() : ''),
                prepaidAmount: Number(cmd.prepaidAmount) || 0,
                openingDebt: 0,
                note: fixVietnameseText(cmd.note || ''),
                items: cmd.items.map(x => {
                  const cleanName = fixVietnameseText(x.name || '');
                  return {
                    checked: true,
                    category: x.category || (typeof inferCategoryFromProductName === 'function' ? inferCategoryFromProductName(cleanName) : 'Laptop'),
                    name: cleanName,
                    qty: Math.max(1, Number(x.qty) || 1),
                    serial: fixVietnameseText(x.serial || ''),
                    price: Math.max(0, Number(x.price) || 0),
                    warrantyMonths: Number(x.warrantyMonths) || 12
                  };
                })
              };
              reviewCardHtml = this.buildReviewCardHtml(draftId);
            }
          } catch (e) {}
        }

        const cleanHtml = reply.replace(/```json[\s\S]*?```/gi, '').trim().replace(/\n/g, '<br>');
        this.history[this.history.length - 1] = {
          role: 'bot',
          text: (cleanHtml || 'Tôi đã bóc tách xong dữ liệu từ chứng từ. Bấm nút bên dưới để mở Phiếu trên màn hình rộng:') + reviewCardHtml
        };
      } catch (err) {
        this.history[this.history.length - 1] = { role: 'bot', text: 'Lỗi kết nối Gemini API: ' + (err.message || 'Kiểm tra mạng internet.') };
      }

      this.persistState();
      this.render();
    }
  };

  window.LCLInternalAI = LCLInternalAI;
  document.addEventListener('DOMContentLoaded', () => {
    cleanImportPaidDropdown();
    LCLInternalAI.init();
  });
  setTimeout(() => {
    cleanImportPaidDropdown();
    if (!document.getElementById('lcl-ai-messages')?.innerHTML) LCLInternalAI.init();
  }, 350);
})();
