/* ==================== 11-order-edit-patches.js ==================== */
/* Order edit atomic wrapper, service lines, formatMoneyInput cursor guard, v84-v105 enhancements */
        // --- v84: Quản lý nhiều bản nháp Báo giá / Cấu hình PC ---














        // --- v105: Xóa/Bớt nhóm Thu-Chi + Sửa khoản Thu-Chi + Bảng Chi Tiết Thu/Chi trong Modal Kỳ/Ngày ---
        window.deleteSelectedFinanceCategoryV105 = () => {
            const sel = document.getElementById('fin-category');
            const type = document.getElementById('fin-type')?.value || 'EXPENSE';
            if (!sel || !sel.value) return;
            const catName = sel.value;
            if (!confirm(`Bạn có chắc muốn xóa/bớt nhóm "${catName}" khỏi danh sách?`)) return;
            if (!appState.customFinanceCategories) appState.customFinanceCategories = { INCOME: [], EXPENSE: [] };
            if (!appState.hiddenFinanceCategories) appState.hiddenFinanceCategories = { INCOME: [], EXPENSE: [] };
            if (Array.isArray(appState.customFinanceCategories[type])) {
                appState.customFinanceCategories[type] = appState.customFinanceCategories[type].filter(c => c !== catName);
            }
            if (!Array.isArray(appState.hiddenFinanceCategories[type])) appState.hiddenFinanceCategories[type] = [];
            if (!appState.hiddenFinanceCategories[type].includes(catName)) {
                appState.hiddenFinanceCategories[type].push(catName);
            }
            Array.from(sel.options).forEach(o => { if (o.value === catName) o.remove(); });
            if (typeof saveState === 'function') saveState(true);
            if (typeof showToast === 'function') showToast(`Đã xóa nhóm "${catName}"!`);
        };

        window.switchFinTypeTab = (type) => {
            const sel = document.getElementById('fin-type');
            if (sel) sel.value = type;
            ['EXPENSE', 'INCOME', 'TRANSFER'].forEach(t => {
                const btn = document.getElementById('fin-tab-btn-' + t);
                if (!btn) return;
                if (t === type) {
                    btn.className = t === 'EXPENSE'
                        ? 'py-1.5 rounded-lg bg-rose-600 text-white shadow-2xs transition'
                        : t === 'INCOME'
                            ? 'py-1.5 rounded-lg bg-emerald-600 text-white shadow-2xs transition'
                            : 'py-1.5 rounded-lg bg-blue-600 text-white shadow-2xs transition';
                } else {
                    btn.className = 'py-1.5 rounded-lg text-slate-600 hover:bg-white transition';
                }
            });
            const isTr = type === 'TRANSFER';
            const isExp = type === 'EXPENSE';
            document.getElementById('fin-to-fund-wrap')?.classList.toggle('hidden', !isTr);
            document.getElementById('fin-cat-wrap')?.classList.toggle('hidden', isTr);
            document.getElementById('fin-cust-wrap')?.classList.toggle('hidden', isTr);
            document.getElementById('fin-expense-presets')?.classList.toggle('hidden', !isExp);
            document.getElementById('fin-service-presets')?.classList.toggle('hidden', type !== 'INCOME');
            const fundLbl = document.getElementById('fin-fund-label');
            if (fundLbl) fundLbl.textContent = isTr ? 'Chuyển từ Quỹ' : 'Quỹ / Tài khoản';
            const submitBtn = document.getElementById('btn-fin-submit');
            if (submitBtn && !window._editingFinId) {
                submitBtn.textContent = isTr ? 'Lưu Chuyển Quỹ Nội Bộ' : (isExp ? 'Lưu Phiếu Chi Vào Sổ Quỹ' : 'Lưu Phiếu Thu Vào Sổ Quỹ');
                submitBtn.className = `w-full py-2.5 rounded-xl text-white font-extrabold shadow-sm transition ${isTr ? 'bg-blue-600 hover:bg-blue-700' : isExp ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'}`;
            }
            if (!isTr && typeof onFinanceTypeChange === 'function') onFinanceTypeChange();
        };

        window.setFinFundFilter = (fund) => {
            const el = document.getElementById('fin-fund-filter');
            if (el) el.value = (el.value === fund) ? 'ALL' : fund;
            if (typeof renderFinanceTab === 'function') renderFinanceTab();
        };

        window.setFinTypeFilter = (type) => {
            const el = document.getElementById('fin-type-filter');
            if (el) el.value = (el.value === type) ? 'ALL' : type;
            if (typeof renderFinanceTab === 'function') renderFinanceTab();
        };

        window.toggleFinAllMonths = () => {
            window._finShowAllMonths = !window._finShowAllMonths;
            const btn = document.getElementById('btn-fin-all-months');
            if (btn) {
                btn.className = window._finShowAllMonths
                    ? 'px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold'
                    : 'px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 font-bold text-slate-700';
            }
            if (typeof renderFinanceTab === 'function') renderFinanceTab();
        };

        window.cancelEditFinanceRecord = (silent) => {
            window._editingFinId = null;
            const h = document.getElementById('fin-form-heading');
            if (h) h.textContent = 'Lập Phiếu Thu / Chi Nhanh';
            document.getElementById('btn-fin-cancel-edit')?.classList.add('hidden');
            window.switchFinTypeTab(document.getElementById('fin-type')?.value || 'EXPENSE');
            if (!silent && typeof renderFinanceTab === 'function') renderFinanceTab();
        };

        window.editFinanceRecordV105 = (id) => {
            const rec = (appState.financeRecords || []).find(f => f.id === id);
            if (!rec) return;
            window._editingFinId = id;
            window.switchFinTypeTab(rec.type || 'EXPENSE');
            const fundEl = document.getElementById('fin-fund-account');
            if (fundEl) fundEl.value = rec.fundAccount || 'CASH';
            const toFundEl = document.getElementById('fin-to-fund-account');
            if (toFundEl && rec.toFundAccount) toFundEl.value = rec.toFundAccount;
            const catEl = document.getElementById('fin-category');
            if (catEl && rec.category) catEl.value = rec.category;
            const titleEl = document.getElementById('fin-title');
            if (titleEl) titleEl.value = rec.title || '';
            const amtEl = document.getElementById('fin-amount');
            if (amtEl) amtEl.value = typeof formatDots === 'function' ? formatDots(rec.amount || 0) : String(rec.amount || 0);
            const dateEl = document.getElementById('fin-date');
            if (dateEl && rec.date) dateEl.value = rec.date;
            const custEl = document.getElementById('fin-customer-select');
            if (custEl) custEl.value = rec.customerId || '';
            const h = document.getElementById('fin-form-heading');
            if (h) h.innerHTML = `<span class="text-blue-700">Đang sửa phiếu ${rec.id}</span>`;
            document.getElementById('btn-fin-cancel-edit')?.classList.remove('hidden');
            const submitBtn = document.getElementById('btn-fin-submit');
            if (submitBtn) {
                submitBtn.textContent = 'Lưu Cập Nhật Phiếu';
                submitBtn.className = 'w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold shadow-sm transition';
            }
            if (typeof renderFinanceTab === 'function') renderFinanceTab();
        };


        // --- v100: Click mã đơn hàng trong Thẻ Kho để mở ngay chi tiết đơn + Đồng bộ tìm kiếm kho (#inv-search) cho cả SP đã hết hàng ---
        document.addEventListener('click', (e) => {
            const btn = e.target && e.target.closest ? e.target.closest('[data-open-order-from-sc]') : null;
            if (!btn) return;
            const raw = btn.getAttribute('data-open-order-from-sc') || '';
            let orderId = '';
            try { orderId = decodeURIComponent(raw); } catch (_) { orderId = raw; }
            if (!orderId) return;
            e.preventDefault();
            e.stopPropagation();
            const scModal = document.getElementById('modal-stock-card-v92');
            if (scModal) {
                scModal.classList.add('hidden');
                scModal.classList.remove('flex');
            }
            if (typeof window.openOrderDetailModal === 'function') {
                window.openOrderDetailModal(orderId);
            } else if (typeof openOrderDetailModal === 'function') {
                openOrderDetailModal(orderId);
            }
        });
        document.addEventListener('input', (e) => {
            if (e.target && e.target.id === 'inv-search') {
                if (typeof renderInventoryStockSummary === 'function') {
                    renderInventoryStockSummary();
                }
            }
        });

        // --- v99: Đóng modal Thẻ Kho khi bấm nền tối bên ngoài hoặc nhấn phím ESC ---
        document.addEventListener('click', (e) => {
            if (e.target && e.target.id === 'modal-stock-card-v92') {
                e.target.classList.add('hidden');
                e.target.classList.remove('flex');
            }
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (e.defaultPrevented) return;
                const m = document.getElementById('modal-stock-card-v92');
                if (m && !m.classList.contains('hidden')) {
                    e.preventDefault();
                    e.stopPropagation();
                    m.classList.add('hidden');
                    m.classList.remove('flex');
                }
            }
        });

        // --- v98: Click ảnh hoặc tên SP (kể cả đã hết hàng) để mở Thẻ Kho 2 chiều Nhập - Xuất ---
        document.addEventListener('click', (e) => {
            const target = e.target && e.target.closest ? e.target.closest('[data-stock-card-name]') : null;
            if (!target) return;
            const raw = target.getAttribute('data-stock-card-name') || '';
            let name = '';
            try { name = decodeURIComponent(raw); } catch (_) { name = raw; }
            if (name && typeof window.openStockCardModalV92 === 'function') {
                e.preventDefault();
                e.stopPropagation();
                window.openStockCardModalV92(name);
            }
        });

        // --- v96: Sửa lỗi Lưu Cập Nhật Đơn Hàng (hoàn kho tạm đơn cũ) + Đồng bộ toggle Báo giá dựng PC ---
        if (typeof window.submitSaleOrder === 'function' && !window.submitSaleOrder._v96Patched) {
            const _origSubmitSale = window.submitSaleOrder;
            const wrappedSubmit = function(...args) {
                const editId = window._editingOrderIdV95;
                if (editId && typeof appState !== 'undefined' && Array.isArray(appState.orders)) {
                    const oldIdx = appState.orders.findIndex(o => o.id === editId);
                    if (oldIdx !== -1) {
                        const oldOrder = appState.orders[oldIdx];
                        // Chụp bản sao hoàn nguyên đầy đủ trước khi kiểm tra/cập nhật (đảm bảo KHÔNG BAO GIỜ mất đơn gốc)
                        const oldOrderBackup = JSON.parse(JSON.stringify(oldOrder));
                        const releasedItemsBackup = [];
                        (oldOrder.items || []).forEach(oi => {
                            if (oi.isService || oi.serial === 'DICH-VU' || !oi.itemId) return;
                            const inv = (appState.items || []).find(i => i.id === oi.itemId);
                            if (inv) {
                                releasedItemsBackup.push({ ref: inv, snapshot: JSON.parse(JSON.stringify(inv)) });
                                inv.status = 'AVAILABLE';
                                delete inv.soldOrderId;
                                delete inv.soldDate;
                                delete inv.orderId;
                                delete inv.customerId;
                            }
                        });

                        // Giữ nguyên mã đơn gốc (PX-...) và thời gian lập để không đứt liên kết thu nợ / trả hàng / bảo hành
                        window._activeEditOrderIdPreserve = editId;
                        window._activeEditOrderTimePreserve = oldOrder.timeStr || '';
                        appState.orders.splice(oldIdx, 1);

                        const restoreOriginalOrder = () => {
                            releasedItemsBackup.forEach(({ ref, snapshot }) => {
                                Object.keys(ref).forEach(k => delete ref[k]);
                                Object.assign(ref, snapshot);
                            });
                            const exists = appState.orders.some(o => o.id === editId);
                            if (!exists) appState.orders.splice(Math.min(oldIdx, appState.orders.length), 0, oldOrderBackup);
                            window._editingOrderIdV95 = editId;
                        };

                        let ok = false;
                        try {
                            ok = _origSubmitSale.apply(this, args);
                        } catch (err) {
                            console.error('Lỗi cập nhật đơn hàng:', err);
                            restoreOriginalOrder();
                            if (typeof showToast === 'function') showToast('Lỗi khi cập nhật đơn hàng — đã tự hoàn nguyên đơn gốc ' + editId + '!', 'error');
                            return false;
                        } finally {
                            window._activeEditOrderIdPreserve = null;
                            window._activeEditOrderTimePreserve = '';
                        }

                        if (!ok) {
                            // Validation không đạt (thiếu kho, thiếu KH, giỏ trống...) -> hoàn nguyên nguyên vẹn đơn gốc!
                            restoreOriginalOrder();
                            if (typeof renderSalesTab === 'function') renderSalesTab();
                            return false;
                        }

                        window._editingOrderIdV95 = null;
                        window._editingOrderOriginalBackup = null;
                        const banner = document.getElementById('sales-edit-banner');
                        if (banner) banner.classList.add('hidden');
                        const submitBtn = document.querySelector('#tab-sales button[onclick*="submitSaleOrder"]');
                        if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-check-circle mr-1.5"></i> Hoàn Tất Xuất Kho & In Phiếu Bảo Hành';
                        if (typeof appendAuditLog === 'function') {
                            const updatedOrder = appState.orders.find(o => o.id === editId);
                            appendAuditLog('Sửa phiếu xuất', editId, `Tổng cũ: ${formatVND(oldOrderBackup.total || 0)} → mới: ${formatVND(updatedOrder?.total || 0)}`);
                            if (typeof saveState === 'function') saveState(true);
                        }
                        return true;
                    }
                }
                return _origSubmitSale.apply(this, args);
            };
            wrappedSubmit._v96Patched = true;
            wrappedSubmit._v124Atomic = true;
            window.submitSaleOrder = wrappedSubmit;
        }

        // Gắn sự kiện lưu & đồng bộ ngay khi bật/tắt nút "Hiển thị cột Tình trạng" trong Dựng Bộ PC
        window.v96GetBuildPcQuoteOptions = () => {
            const showCond = document.getElementById('bpc-show-condition-toggle')?.checked !== false;
            const customNote = (document.getElementById('bpc-quote-custom-note')?.value || '').trim();
            return { showCond, customNote };
        };
        document.addEventListener('change', (e) => {
            if (e.target && e.target.id === 'bpc-show-condition-toggle') {
                if (typeof showToast === 'function') {
                    showToast(e.target.checked ? 'Đã bật cột Tình trạng trên báo giá PC.' : 'Đã ẩn cột Tình trạng trên báo giá PC.');
                }
            }
        });

        // --- v95: Sửa đơn hàng trên tab Bán Hàng + Dịch vụ/Công thợ + Toggle cột Tình trạng ---
        window._editingOrderIdV95 = null;

        window.openAddServiceLineModalV95 = () => {
            const name = prompt('Nhập tên dịch vụ / công thợ (VD: Đổ mực máy in, Công thay trống/gạt, Cài Win...):', 'Đổ mực máy in laser');
            if (!name || !name.trim()) return;
            const rawPrice = prompt('Nhập số tiền dịch vụ / công thợ (₫):', '100000');
            if (rawPrice === null) return;
            const price = Number(String(rawPrice).replace(/\D/g, '')) || 0;
            const svcId = generateUniqueId('SVC');
            if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) {
                salesCart.push({
                    itemId: svcId,
                    name: name.trim(),
                    serial: 'DICH-VU',
                    qty: 1,
                    maxQty: 9999,
                    price: price,
                    importPrice: 0,
                    warrantyMonths: 0,
                    isService: true,
                    note: 'Dịch vụ / Công thợ (không trừ kho)'
                });
                if (typeof renderSalesCart === 'function') renderSalesCart();
                if (typeof recalcSalesCartTotals === 'function') recalcSalesCartTotals();
                if (typeof showToast === 'function') showToast(`Đã thêm dịch vụ "${name.trim()}" vào đơn!`);
            }
        };

        window.cancelEditOrderInSalesTabV95 = () => {
            window._editingOrderIdV95 = null;
            window._editingOrderOriginalBackup = null;
            const banner = document.getElementById('sales-edit-banner');
            if (banner) banner.classList.add('hidden');
            const submitBtn = document.querySelector('#tab-sales button[onclick*="submitSaleOrder"]');
            if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-check-circle mr-1.5"></i> Hoàn Tất Xuất Kho & In Phiếu Bảo Hành';
            if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) salesCart.length = 0;
            const discEl = document.getElementById('sale-discount-input');
            const paidEl = document.getElementById('sale-paid-input');
            const noteEl = document.getElementById('sale-note-input');
            if (discEl) discEl.value = '0';
            if (paidEl) paidEl.value = '0';
            if (noteEl) noteEl.value = '';
            if (typeof renderSalesTab === 'function') renderSalesTab();
            if (typeof showToast === 'function') showToast('Đã hủy sửa đơn hàng (giữ nguyên đơn cũ).');
        };

        // Chuyển nút Sửa đơn hàng về thẳng tab Bán Hàng thay vì mở popup modal-edit-order
        if (typeof window.openEditOrderModal === 'function' && !window.openEditOrderModal._v95Patched) {
            const _origEditOrder = window.openEditOrderModal;
            const wrappedEdit = function(orderId) {
                const o = (typeof appState !== 'undefined' && appState.orders) ? appState.orders.find(x => x.id === orderId) : null;
                if (!o) return _origEditOrder(orderId);
                window._editingOrderIdV95 = o.id;
                window._editingOrderOriginalBackup = JSON.parse(JSON.stringify(o));
                if (typeof switchTab === 'function') switchTab('sales');
                setTimeout(() => { window.scrollTo({ top: 0, behavior: 'smooth' }); const mc = document.querySelector('main'); if (mc) mc.scrollTop = 0; }, 30);
                const banner = document.getElementById('sales-edit-banner');
                const idEl = document.getElementById('sales-edit-order-id');
                if (banner && idEl) {
                    idEl.textContent = o.id;
                    banner.classList.remove('hidden');
                }
                const custSel = document.getElementById('sale-customer-select');
                const custSearch = document.getElementById('sale-customer-search');
                if (custSel && o.customerId) {
                    custSel.value = o.customerId;
                    const c = (appState.customers || []).find(x => x.id === o.customerId);
                    if (custSearch && c) custSearch.value = c.name || '';
                }
                const dateEl = document.getElementById('sale-date-input');
                if (dateEl && o.date) dateEl.value = o.date;
                const discEl = document.getElementById('sale-discount-input');
                if (discEl && typeof formatDots === 'function') discEl.value = formatDots(o.discount || 0);
                const paidEl = document.getElementById('sale-paid-input');
                if (paidEl && typeof formatDots === 'function') paidEl.value = formatDots(o.paidAmount || 0);
                const noteEl = document.getElementById('sale-note-input');
                if (noteEl) noteEl.value = o.note || '';
                if (typeof salesCart !== 'undefined' && Array.isArray(salesCart)) {
                    salesCart.length = 0;
                    const gMap = new Map();
                    const qtyByNormName = new Map();
                    (o.items || []).forEach(oi => {
                        const isSvc = Boolean(oi.isService || oi.serial === 'DICH-VU' || String(oi.itemId || '').startsWith('SVC-'));
                        const wVal = (oi.warrantyMonths !== undefined && oi.warrantyMonths !== null && oi.warrantyMonths !== '') ? Number(oi.warrantyMonths) : (isSvc ? 0 : 12);
                        const normName = (oi.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                        const k = `${isSvc ? 'SVC' : 'PHY'}__${normName}__${Number(oi.price) || 0}__${wVal}__${(oi.note || '').trim()}__${oi.comboGroupId || ''}`;
                        if (!gMap.has(k)) {
                            gMap.set(k, {
                                ...oi,
                                isService: isSvc,
                                groupKey: isSvc ? '' : normName,
                                qty: 0,
                                maxQty: isSvc ? 9999 : 0,
                                warrantyMonths: wVal,
                                specificUnitIds: []
                            });
                        }
                        const g = gMap.get(k);
                        g.qty += 1;
                        if (!isSvc) {
                            qtyByNormName.set(normName, (qtyByNormName.get(normName) || 0) + 1);
                            if (oi.itemId && !g.specificUnitIds.includes(oi.itemId)) g.specificUnitIds.push(oi.itemId);
                        }
                    });
                    // Tính đúng maxQty: chỉ cộng phần AVAILABLE thực có trong kho cho mỗi dòng mà không nhân đôi quá tổng kho + đơn cũ
                    gMap.forEach(g => {
                        if (g.isService) {
                            g.maxQty = 9999;
                        } else {
                            const extraAvail = (appState.items || []).filter(it =>
                                it.status === 'AVAILABLE' &&
                                (it.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === g.groupKey
                            ).length;
                            // Không cộng thêm ID thuộc chính đơn cũ nếu đã nằm trong specificUnitIds
                            const totalInOrderSameName = qtyByNormName.get(g.groupKey) || g.qty;
                            g.maxQty = Math.max(g.qty, g.qty + extraAvail);
                            g._orderGroupTotal = totalInOrderSameName;
                        }
                        salesCart.push(g);
                    });
                    // Giữ nguyên số tiền đã trả của đơn cũ (KHÔNG để renderSalesCart tự điền full tiền)
                    if (typeof renderSalesCart === 'function') renderSalesCart();
                    if (paidEl && typeof formatDots === 'function') paidEl.value = formatDots(o.paidAmount || 0);
                    if (typeof recalcSalesCartTotals === 'function') recalcSalesCartTotals(false);
                }
                const submitBtn = document.querySelector('#tab-sales button[onclick*="submitSaleOrder"]');
                if (submitBtn) submitBtn.innerHTML = '<i class="fa-solid fa-floppy-disk mr-1.5"></i> Lưu Cập Nhật Đơn Hàng (' + o.id + ')';
                if (typeof showToast === 'function') showToast(`Đã nạp đơn ${o.id} lên màn hình Bán Hàng để chỉnh sửa.`);
            };
            wrappedEdit._v95Patched = true;
            wrappedEdit._v124Safe = true;
            window.openEditOrderModal = wrappedEdit;
        }

        // --- v94: Ưu tiên tìm chữ cái đầu (đã gỡ MutationObserver rỗng tốn CPU từ v120) ---
        (function initV94Enhancements() {
            // Mục #5: Hàm sắp xếp ưu tiên từ khóa bắt đầu ở đầu chuỗi (dùng cho tìm kiếm SP)
            window.v94RankByPrefix = (items, query, getName) => {
                const q = (query || '').trim().toLowerCase();
                if (!q) return items;
                return [...items].sort((a, b) => {
                    const na = (getName(a) || '').toLowerCase();
                    const nb = (getName(b) || '').toLowerCase();
                    const score = (n) => n.startsWith(q) ? 0 : (n.includes(' ' + q) ? 1 : 2);
                    return score(na) - score(nb);
                });
            };
        })();

        // --- v93: Giữ con trỏ khi sửa giá + Ưu tiên tìm chữ đầu + Click cả dòng NCC ---
        (function initV93Enhancements() {
            // Mục #3: Giữ vị trí con trỏ khi định dạng dấu chấm hàng nghìn ở ô giá
            if (typeof window.formatMoneyInput === 'function' && !window.formatMoneyInput._v93Patched) {
                const _origFmt = window.formatMoneyInput;
                const wrapped = function(el) {
                    if (!el || typeof el.value !== 'string') return _origFmt(el);
                    const selStart = el.selectionStart || 0;
                    const digitsBefore = el.value.slice(0, selStart).replace(/\D/g, '').length;
                    const res = _origFmt(el);
                    let pos = 0, seen = 0;
                    while (pos < el.value.length && seen < digitsBefore) {
                        if (/\d/.test(el.value[pos])) seen++;
                        pos++;
                    }
                    try { el.setSelectionRange(pos, pos); } catch (_) {}
                    return res;
                };
                wrapped._v93Patched = true;
                window.formatMoneyInput = wrapped;
            }

            // Mục #8: Click vào bất kỳ khoảng trống nào trên dòng NCC đều mở chi tiết công nợ NCC
            document.addEventListener('click', (e) => {
                const tr = e.target.closest('#suppliers-tbody tr');
                if (!tr) return;
                if (e.target.closest('button, a, input, select, textarea, label')) return;
                const link = tr.querySelector('a, button[onclick*="openCustomerDebtModal"], [onclick*="openCustomerDebtModal"]');
                if (link) link.click();
            });
            const style = document.createElement('style');
            style.textContent = '#suppliers-tbody tr { cursor: pointer; } #suppliers-tbody tr:hover { background-color: #f8fafc; }';
            document.head.appendChild(style);
        })();

        // --- v92: P&L 3 Tầng + Thẻ Kho Vòng Đời Sản Phẩm ---
        window.renderPnl3TierReportV92 = () => {
            const tbody = document.getElementById('pnl-3tier-tbody');
            if (!tbody || typeof appState === 'undefined') return;
            const exactDate = (document.getElementById('report-exact-date-picker')?.value || window._reportExactDateFilter || '').trim();
            const periodMode = (typeof currentReportPeriod !== 'undefined' && currentReportPeriod) ? currentReportPeriod : 'MONTH';
            const fmt = (n) => (typeof formatDots === 'function' ? formatDots(Math.round(n)) : Math.round(n).toLocaleString('vi-VN')) + ' ₫';

            // v124.6: Dùng chung 1 nguồn số liệu chuẩn duy nhất (computeUnifiedServiceAndSalesPnL) khi không lọc 1 ngày rời
            if (!exactDate && typeof window.computeUnifiedServiceAndSalesPnL === 'function') {
                const u = window.computeUnifiedServiceAndSalesPnL(periodMode);
                const lbl = periodMode === 'DAY' ? 'Hôm nay' : periodMode === 'WEEK' ? 'Tuần này' : periodMode === 'MONTH' ? 'Tháng này' : periodMode === 'YEAR' ? 'Năm nay' : 'Tất cả';
                tbody.innerHTML = `
                    <tr class="bg-blue-50/40"><td class="py-2 px-3 font-bold text-slate-800">1. Doanh thu thuần bán hàng</td><td class="py-2 px-3 text-right font-extrabold text-blue-700">${fmt(u.salesGoodsRev)}</td><td class="py-2 px-3 text-[11px] text-slate-500">${u.orderCount} đơn xuất bán (${lbl})</td></tr>
                    <tr><td class="py-2 px-3 font-bold text-slate-800">2. (+) Doanh thu dịch vụ / sửa chữa</td><td class="py-2 px-3 text-right font-extrabold text-emerald-700">${fmt(u.totalServiceRev)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Tự làm + Gửi thợ ngoài + DV trong đơn (${u.repairCount} ca SC)</td></tr>
                    <tr><td class="py-2 px-3 font-bold text-slate-800">3. (−) Giá vốn hàng bán (COGS)</td><td class="py-2 px-3 text-right font-bold text-rose-600">−${fmt(u.goodsCost)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Giá vốn gốc + chi phí nâng cấp (getItemTotalCost)</td></tr>
                    <tr><td class="py-2 px-3 font-bold text-slate-800">4. (−) Chi phí thuê thợ sửa ngoài</td><td class="py-2 px-3 text-right font-bold text-rose-600">−${fmt(u.totalServiceCost)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Giá vốn dịch vụ sửa ngoài (đã tách khỏi chi vận hành)</td></tr>
                    <tr class="bg-emerald-50 border-t-2 border-emerald-200"><td class="py-2.5 px-3 font-black text-emerald-900">TẦNG 1: LỢI NHUẬN GỘP TỔNG</td><td class="py-2.5 px-3 text-right font-black text-emerald-700 text-sm">${fmt(u.grossProfitTotal)}</td><td class="py-2.5 px-3 text-[11px] text-emerald-800 font-semibold">(1) + (2) − (3) − (4)</td></tr>
                    <tr><td class="py-2 px-3 font-bold text-slate-800">5. (+) Thu nhập khác</td><td class="py-2 px-3 text-right font-bold text-emerald-700">${fmt(u.otherIncome)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Hoàn phí ship, phí đổi trả, thu khác...</td></tr>
                    <tr><td class="py-2 px-3 font-bold text-slate-800">6. (−) Chi phí vận hành (OPEX)</td><td class="py-2 px-3 text-right font-bold text-rose-600">−${fmt(u.operatingExpenses)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Tiền nhà, lương, điện nước, vật tư, ship...</td></tr>
                    <tr class="bg-slate-900 text-white"><td class="py-3 px-3 font-black text-sm">TẦNG 3: LỢI NHUẬN RÒNG THỰC NHẬN</td><td class="py-3 px-3 text-right font-black text-base ${u.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmt(u.netProfit)}</td><td class="py-3 px-3 text-[11px] text-slate-300">Lợi nhuận gộp + (5) − (6)</td></tr>
                `;
                return;
            }

            const now = typeof getTodayStr === 'function' ? getTodayStr() : new Date().toISOString().slice(0, 10);
            const curYear = now.slice(0, 4);
            const curMonth = now.slice(0, 7);
            const matchDate = (d) => {
                const s = String(d || '').slice(0, 10);
                if (!s) return false;
                if (exactDate) return s === exactDate;
                if (periodMode === 'DAY') return s === now;
                if (periodMode === 'YEAR') return s.startsWith(curYear);
                if (periodMode === 'MONTH') return s.startsWith(curMonth);
                if (periodMode === 'ALL') return true;
                return true;
            };

            // Tầng 1: Bán hàng + Giá vốn (dùng getItemTotalCost bao gồm cả chi phí nâng cấp!)
            let salesRev = 0, cogs = 0, serviceRev = 0;
            (appState.orders || []).forEach(o => {
                if (!matchDate(o.date)) return;
                salesRev += Number(o.total || o.totalAmount || o.finalTotal || 0);
                (o.items || []).forEach(oi => {
                    if (oi.isService || oi.serial === 'DICH-VU') return;
                    const inv = (appState.items || []).find(i => i.id === oi.itemId);
                    cogs += inv ? (typeof getItemTotalCost === 'function' ? getItemTotalCost(inv) : (Number(inv.importPrice) || 0)) : 0;
                });
            });

            // Phân loại Thu/Chi từ Sổ Quỹ (loại trừ trả nợ NCC, thu nợ cũ, nạp/rút quỹ, chuyển quỹ)
            let opex = 0, otherIncome = 0;
            const excludeKw = /trả nợ|thu nợ|ncc|nạp quỹ|rút quỹ|đầu kỳ/i;
            const serviceKw = /sửa chữa|dịch vụ|cài win|vệ sinh|lắp đặt|bảo trì|tiền công/i;
            const cashEntries = appState.financeRecords || [];
            cashEntries.forEach(t => {
                if (!matchDate(t.date || t.createdAt)) return;
                if (t.type === 'TRANSFER') return;
                const amt = Number(t.amount || 0);
                const cat = `${t.category || ''} ${t.note || ''} ${t.description || ''} ${t.type || ''}`;
                if (excludeKw.test(cat)) return;
                const isIn = (t.type === 'IN' || t.type === 'INCOME' || t.type === 'THU' || t.kind === 'THU');
                if (isIn) {
                    if (serviceKw.test(cat)) serviceRev += amt;
                    else otherIncome += amt;
                } else {
                    opex += amt;
                }
            });

            const grossProfit = (salesRev + serviceRev) - cogs;
            const netProfit = grossProfit + otherIncome - opex;

            tbody.innerHTML = `
                <tr class="bg-blue-50/40"><td class="py-2 px-3 font-bold text-slate-800">1. Doanh thu thuần bán hàng</td><td class="py-2 px-3 text-right font-extrabold text-blue-700">${fmt(salesRev)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Tổng đơn xuất bán (${exactDate || 'Tất cả'})</td></tr>
                <tr><td class="py-2 px-3 font-bold text-slate-800">2. (+) Thu dịch vụ / sửa chữa</td><td class="py-2 px-3 text-right font-extrabold text-emerald-700">${fmt(serviceRev)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Cài Win, sửa máy, bảo trì, lắp đặt</td></tr>
                <tr><td class="py-2 px-3 font-bold text-slate-800">3. (−) Giá vốn hàng bán (COGS)</td><td class="py-2 px-3 text-right font-bold text-rose-600">−${fmt(cogs)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Giá nhập gốc + chi phí nâng cấp</td></tr>
                <tr class="bg-emerald-50 border-t-2 border-emerald-200"><td class="py-2.5 px-3 font-black text-emerald-900">TẦNG 1: LỢI NHUẬN GỘP</td><td class="py-2.5 px-3 text-right font-black text-emerald-700 text-sm">${fmt(grossProfit)}</td><td class="py-2.5 px-3 text-[11px] text-emerald-800 font-semibold">(1) + (2) − (3)</td></tr>
                <tr><td class="py-2 px-3 font-bold text-slate-800">4. (+) Thu nhập khác</td><td class="py-2 px-3 text-right font-bold text-emerald-700">${fmt(otherIncome)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Hoàn phí ship, thu khác...</td></tr>
                <tr><td class="py-2 px-3 font-bold text-slate-800">5. (−) Chi phí vận hành (OPEX)</td><td class="py-2 px-3 text-right font-bold text-rose-600">−${fmt(opex)}</td><td class="py-2 px-3 text-[11px] text-slate-500">Xăng xe, ship, điện nước, lương...</td></tr>
                <tr class="bg-slate-900 text-white"><td class="py-3 px-3 font-black text-sm">TẦNG 3: LỢI NHUẬN RÒNG THỰC NHẬN</td><td class="py-3 px-3 text-right font-black text-base ${netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${fmt(netProfit)}</td><td class="py-3 px-3 text-[11px] text-slate-300">Lợi nhuận gộp + (4) − (5)</td></tr>
            `;
        };

        window.openStockCardModalV92 = (productName) => {
            const modal = document.getElementById('modal-stock-card-v92');
            const body = document.getElementById('scv92-body');
            const title = document.getElementById('scv92-title');
            if (!modal || !body) return;
            const target = (productName || '').trim().toLowerCase();
            const units = (appState.items || []).filter(i => (i.name || '').trim().toLowerCase() === target);
            const fmt = (n) => (typeof formatDots === 'function' ? formatDots(Math.round(n || 0)) : (n || 0).toLocaleString('vi-VN')) + ' ₫';
            title.innerHTML = `<i class="fa-solid fa-boxes-stacked text-amber-400 mr-1.5"></i>Thẻ Kho: ${productName}`;

            const inGroupMap = new Map();
            units.forEach(u => {
                const supp = (appState.customers || []).find(c => c.id === u.supplierId);
                const suppName = supp ? supp.name : 'Nhập lẻ';
                const batch = u.importBatchCode || '-';
                const impDate = u.importDate || '-';
                const price = Number(u.importPrice) || 0;
                const gKey = `${batch}__${impDate}__${u.supplierId || 'LE'}__${price}`;
                if (!inGroupMap.has(gKey)) {
                    inGroupMap.set(gKey, { batch, impDate, suppName, price, total: 0, avail: 0, sold: 0, other: 0 });
                }
                const g = inGroupMap.get(gKey);
                g.total++;
                if (u.status === 'AVAILABLE') g.avail++;
                else if (u.status === 'SOLD') g.sold++;
                else g.other++;
            });
            const inRows = Array.from(inGroupMap.values()).map(g => {
                let statusHtml = '';
                if (g.avail === g.total) {
                    statusHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Sẵn bán (${g.avail})</span>`;
                } else if (g.sold === g.total) {
                    statusHtml = `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">Đã bán (${g.sold})</span>`;
                } else {
                    const parts = [];
                    if (g.avail > 0) parts.push(`<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Sẵn: ${g.avail}</span>`);
                    if (g.sold > 0) parts.push(`<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-200 text-slate-700">Bán: ${g.sold}</span>`);
                    if (g.other > 0) parts.push(`<span class="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">Khác: ${g.other}</span>`);
                    statusHtml = `<div class="flex flex-wrap justify-center gap-1">${parts.join('')}</div>`;
                }
                return `<tr class="border-b border-slate-100"><td class="py-1.5 px-2 font-semibold">${g.batch}</td><td class="py-1.5 px-2">${g.impDate}</td><td class="py-1.5 px-2">${g.suppName}</td><td class="py-1.5 px-2 text-center font-extrabold text-slate-900">${g.total}</td><td class="py-1.5 px-2 text-right font-bold">${fmt(g.price)}</td><td class="py-1.5 px-2 text-center">${statusHtml}</td></tr>`;
            }).join('');

            const outRows = [];
            (appState.orders || []).forEach(o => {
                const matched = (o.items || []).filter(oi => (oi.name || '').trim().toLowerCase() === target);
                if (!matched.length) return;
                const cust = (appState.customers || []).find(c => c.id === o.customerId);
                outRows.push(`<tr class="border-b border-slate-100 hover:bg-blue-50/60 transition"><td class="py-1.5 px-2 font-bold text-blue-700"><button type="button" data-open-order-from-sc="${encodeURIComponent(o.id)}" class="underline decoration-dotted hover:text-blue-900 font-extrabold cursor-pointer" title="Click để mở chi tiết đơn hàng ${o.id}">${o.id}</button></td><td class="py-1.5 px-2">${o.date || '-'}</td><td class="py-1.5 px-2 font-semibold">${cust ? cust.name : 'Khách lẻ'}</td><td class="py-1.5 px-2 text-center font-bold">${matched.length}</td><td class="py-1.5 px-2 text-right font-bold text-emerald-700">${fmt(matched[0].price)}</td></tr>`);
            });

            body.innerHTML = `
                <div class="grid grid-cols-3 gap-2.5 text-center">
                    <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200"><div class="text-[10px] font-bold text-slate-500">Tổng đã nhập</div><div class="text-base font-black text-slate-900">${units.length} SP</div></div>
                    <div class="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200"><div class="text-[10px] font-bold text-emerald-700">Còn sẵn bán</div><div class="text-base font-black text-emerald-700">${units.filter(u => u.status === 'AVAILABLE').length} SP</div></div>
                    <div class="p-2.5 rounded-xl bg-amber-50 border border-amber-200"><div class="text-[10px] font-bold text-amber-700">Đã xuất bán</div><div class="text-base font-black text-amber-700">${units.filter(u => u.status === 'SOLD').length} SP</div></div>
                </div>
                <div>
                    <div class="font-extrabold text-slate-800 mb-1.5"><i class="fa-solid fa-arrow-down-to-bracket text-blue-600 mr-1"></i>Lịch sử nhập hàng</div>
                    <table class="w-full text-left border-collapse text-[11px] bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <thead class="bg-slate-50 font-bold text-slate-500"><tr><th class="py-1.5 px-2">Mã PN</th><th class="py-1.5 px-2">Ngày nhập</th><th class="py-1.5 px-2">Nhà cung cấp</th><th class="py-1.5 px-2 text-center">SL</th><th class="py-1.5 px-2 text-right">Giá nhập</th><th class="py-1.5 px-2 text-center">Trạng thái</th></tr></thead>
                        <tbody>${inRows || '<tr><td colspan="6" class="py-3 text-center text-slate-400">Chưa có dữ liệu nhập</td></tr>'}</tbody>
                    </table>
                </div>
                <div>
                    <div class="font-extrabold text-slate-800 mb-1.5"><i class="fa-solid fa-arrow-up-from-bracket text-emerald-600 mr-1"></i>Lịch sử xuất bán</div>
                    <table class="w-full text-left border-collapse text-[11px] bg-white border border-slate-200 rounded-xl overflow-hidden">
                        <thead class="bg-slate-50 font-bold text-slate-500"><tr><th class="py-1.5 px-2">Mã đơn</th><th class="py-1.5 px-2">Ngày bán</th><th class="py-1.5 px-2">Khách hàng</th><th class="py-1.5 px-2 text-center">SL</th><th class="py-1.5 px-2 text-right">Giá bán</th></tr></thead>
                        <tbody>${outRows.join('') || '<tr><td colspan="5" class="py-3 text-center text-slate-400">Chưa có đơn bán sản phẩm này</td></tr>'}</tbody>
                    </table>
                </div>
            `;
            modal.classList.remove('hidden');
            modal.classList.add('flex');
        };

        // Tự động cập nhật bảng P&L 3 tầng khi vào tab Báo Cáo hoặc đổi ngày
        document.addEventListener('click', (e) => {
            if (e.target.closest('[data-tab="reports"]') || (e.target.closest('button')?.innerText || '').includes('Báo Cáo')) {
                setTimeout(renderPnl3TierReportV92, 120);
            }
        });
        document.addEventListener('change', (e) => {
            if (e.target.id === 'report-exact-date-picker') setTimeout(renderPnl3TierReportV92, 80);
        });

        // --- v91: Reset sạch form SP mới, chuẩn hóa hiển thị bảng & đảm bảo Ghi chú/Quà tặng khi in ---
        (function initV91Enhancements() {
            // Đảm bảo khi mở modal thêm sản phẩm mới luôn sạch ghi chú / thông số
            document.addEventListener('click', (e) => {
                const btn = e.target.closest('button');
                if (!btn) return;
                const txt = (btn.innerText || '').trim();
                if (txt.includes('Thêm SP') || txt.includes('Nhập hàng mới')) {
                    setTimeout(() => {
                        const s = document.getElementById('item-supplier-select');
                        if (s && !s.dataset.lockSupplier && !txt.includes('Nhập hàng')) s.value = '';
                    }, 80);
                }
            });

            // Làm rõ đường phân tách giữa các đơn trong bảng Lịch Sử Phiếu Xuất Bán Hàng
            const tbody = document.getElementById('sales-orders-tbody');
            if (tbody) {
                tbody.classList.add('divide-y-2', 'divide-slate-200');
            }
        })();

        // --- v90: Auto-dedupe duplicate back buttons, ESC/blur unit price guard ---
        (function initV90Enhancements() {
            // 1) Guard ESC / blur on price inputs in sale cart so mistyped 0/tiny values restore cleanly
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') {
                    const el = document.activeElement;
                    if (el && el.tagName === 'INPUT' && el.dataset && el.dataset.defaultPrice) {
                        e.stopPropagation();
                        const defVal = Number(el.dataset.defaultPrice) || 0;
                        if (defVal > 0 && typeof formatDots === 'function') {
                            el.value = formatDots(defVal);
                            el.dispatchEvent(new Event('input', { bubbles: true }));
                            el.blur();
                            if (typeof showToast === 'function') showToast('Đã khôi phục đơn giá mặc định (+15% giá nhập).');
                        }
                    }
                }
            }, true);

            // v124.2: Đã gỡ MutationObserver(dedupeBackBtns) chết (phần tử #modal-breadcrumb-bar không tồn tại trong HTML)
        })();

        // --- v89: Lọc tức thì sản phẩm trong kho ở bảng Sửa Đơn Hàng 2 cột ---
        window.filterEditOrderStockSelectV89 = () => {
            const q = (document.getElementById('edit-order-stock-search')?.value || '').trim().toLowerCase();
            const sel = document.getElementById('edit-order-add-stock-select');
            if (!sel) return;
            Array.from(sel.options).forEach(opt => {
                const txt = (opt.text || '').toLowerCase();
                const match = !q || viMatch(txt, q);
                opt.hidden = !match;
                opt.style.display = match ? '' : 'none';
            });
            const firstVisible = Array.from(sel.options).find(o => !o.hidden);
            if (firstVisible) sel.value = firstVisible.value;
        };

        // --- v87: Toàn bộ 6 nâng cấp (Bảng A4 8 cột, 3 Tab NCC, Lọc ngày/tháng, Sửa/Xóa trả hàng, Bỏ nút Quay lại trùng, Khóa đầu kỳ) ---
        window.unlockOpeningDebtEditor = () => {
            if (typeof isAdminUser === 'function' && !isAdminUser()) {
                showToast('Chỉ tài khoản Admin mới được phép mở khóa sửa Dư Nợ Đầu Kỳ!', 'error');
                return;
            }
            const r = document.getElementById('direct-open-recv-input');
            const p = document.getElementById('direct-open-pay-input');
            const rs = document.getElementById('direct-open-reason-input');
            const btnU = document.getElementById('btn-unlock-open-debt');
            const btnS = document.getElementById('btn-save-open-debt');
            if (!r || !p) return;
            r.readOnly = false; p.readOnly = false;
            r.classList.remove('bg-slate-100', 'cursor-not-allowed'); r.classList.add('bg-white');
            p.classList.remove('bg-slate-100', 'cursor-not-allowed'); p.classList.add('bg-white');
            if (rs) {
                rs.disabled = false;
                rs.classList.remove('bg-slate-100'); rs.classList.add('bg-white');
                rs.focus();
            }
            if (btnU) btnU.classList.add('hidden');
            if (btnS) btnS.classList.remove('hidden');
            showToast('Đã mở khóa tạm thời. Nhập lý do điều chỉnh trước khi nhấn Xác Nhận Lưu.');
        };

        window.saveDirectOpeningDebtGuarded = (partnerId, oldRecv, oldPay) => {
            const rs = (document.getElementById('direct-open-reason-input')?.value || '').trim();
            if (!rs) {
                showToast('Vui lòng nhập LÝ DO điều chỉnh dư nợ đầu kỳ để lưu vết!', 'error');
                document.getElementById('direct-open-reason-input')?.focus();
                return;
            }
            const safeParseMoney = (v) => (typeof parseMoneyInput === 'function' ? parseMoneyInput(v) : (Number(String(v || '0').replace(/[^0-9]/g, '')) || 0));
            const newRecv = safeParseMoney(document.getElementById('direct-open-recv-input')?.value || '0');
            const newPay = safeParseMoney(document.getElementById('direct-open-pay-input')?.value || '0');
            let cm = document.getElementById('modal-confirm-open-debt-v113');
            if (cm) cm.remove();
            cm = document.createElement('div');
            cm.id = 'modal-confirm-open-debt-v113';
            cm.className = 'fixed inset-0 z-[120] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4';
            cm.innerHTML = `
                <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden">
                    <div class="bg-amber-50 border-b border-amber-200 px-5 py-3.5 flex items-center justify-between">
                        <h3 class="font-extrabold text-amber-900 text-sm flex items-center gap-2">
                            <i class="fa-solid fa-shield-halved text-amber-600"></i> Xác nhận cập nhật Dư nợ đầu kỳ
                        </h3>
                        <button type="button" onclick="document.getElementById('modal-confirm-open-debt-v113')?.remove()" class="text-slate-400 hover:text-slate-700 font-bold"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div class="p-5 space-y-2.5 text-xs text-slate-700">
                        <div class="flex justify-between p-2.5 rounded-xl bg-blue-50 border border-blue-100">
                            <span class="font-bold text-blue-900">KH nợ LCL:</span>
                            <span class="font-extrabold text-blue-700">${formatDots(oldRecv)} ₫ → ${formatDots(newRecv)} ₫</span>
                        </div>
                        <div class="flex justify-between p-2.5 rounded-xl bg-rose-50 border border-rose-100">
                            <span class="font-bold text-rose-900">LCL nợ NCC:</span>
                            <span class="font-extrabold text-rose-700">${formatDots(oldPay)} ₫ → ${formatDots(newPay)} ₫</span>
                        </div>
                        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                            <div class="text-[10px] font-bold uppercase text-slate-500 mb-0.5">Lý do điều chỉnh</div>
                            <div class="font-semibold text-slate-800">${rs}</div>
                        </div>
                    </div>
                    <div class="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
                        <button type="button" onclick="document.getElementById('modal-confirm-open-debt-v113')?.remove()" class="px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-bold text-xs">Hủy bỏ</button>
                        <button type="button" id="btn-confirm-open-debt-yes-v113" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-sm">
                            <i class="fa-solid fa-check mr-1"></i> Xác Nhận Lưu
                        </button>
                    </div>
                </div>
            `;
            document.body.appendChild(cm);
            document.getElementById('btn-confirm-open-debt-yes-v113')?.addEventListener('click', () => {
                cm.remove();
                saveDirectOpeningDebt(partnerId);
                if (Array.isArray(appState.auditLogs)) {
                    appState.auditLogs.unshift({
                        id: 'LOG-' + Date.now(),
                        time: new Date().toLocaleString('vi-VN'),
                        action: 'Điều chỉnh Dư nợ đầu kỳ',
                        detail: `Partner ${partnerId}: KH nợ ${formatDots(oldRecv)}→${formatDots(newRecv)}, Nợ NCC ${formatDots(oldPay)}→${formatDots(newPay)} | Lý do: ${rs}`
                    });
                    saveState();
                }
            });
        };

        window.editSupplierReturnPrompt = (returnId, supplierId) => {
            const sr = (appState.supplierReturns || []).find(x => x.id === returnId);
            if (!sr) { showToast('Không tìm thấy phiếu trả hàng!', 'error'); return; }
            let m = document.getElementById('modal-edit-supp-return-v88');
            if (m) m.remove();
            m = document.createElement('div');
            m.id = 'modal-edit-supp-return-v88';
            m.className = 'fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4';
            m.innerHTML = `
                <div class="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-md overflow-hidden">
                    <div class="px-5 py-3.5 bg-amber-600 text-white flex items-center justify-between">
                        <div class="font-extrabold text-sm"><i class="fa-solid fa-pen-to-square mr-1.5"></i>Sửa Phiếu Trả Hàng ${sr.code}</div>
                        <button type="button" onclick="document.getElementById('modal-edit-supp-return-v88')?.remove()" class="w-7 h-7 rounded-lg bg-white/20 hover:bg-white/30 flex items-center justify-center"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                    <div class="p-5 space-y-3 text-xs">
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Ngày trả hàng</label>
                            <input id="esr-date" type="date" value="${(sr.date || '').slice(0,10)}" class="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold">
                        </div>
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Hình thức xử lý công nợ</label>
                            <select id="esr-method" class="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold bg-white">
                                <option value="DEBT" ${sr.method !== 'CASH' ? 'selected' : ''}>Trừ nợ NCC</option>
                                <option value="CASH" ${sr.method === 'CASH' ? 'selected' : ''}>Hoàn tiền mặt / Chuyển khoản</option>
                            </select>
                        </div>
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Tổng giá trị trừ nợ / hoàn (₫)</label>
                            <input id="esr-amount" type="text" value="${formatDots(sr.totalAmount || 0)}" oninput="formatMoneyInput(this)" class="w-full px-3 py-2 rounded-xl border border-slate-300 font-extrabold text-emerald-700 text-right">
                        </div>
                        <div>
                            <label class="block font-bold text-slate-700 mb-1">Lý do trả hàng</label>
                            <textarea id="esr-reason" rows="2" class="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium">${sr.reason || ''}</textarea>
                        </div>
                    </div>
                    <div class="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
                        <button type="button" onclick="document.getElementById('modal-edit-supp-return-v88')?.remove()" class="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs">Hủy</button>
                        <button type="button" onclick="saveEditSupplierReturnV88('${returnId}', '${supplierId}')" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-xs"><i class="fa-solid fa-floppy-disk mr-1"></i>Lưu thay đổi</button>
                    </div>
                </div>
            `;
            document.body.appendChild(m);
        };

        window.saveEditSupplierReturnV88 = (returnId, supplierId) => {
            const sr = (appState.supplierReturns || []).find(x => x.id === returnId);
            if (!sr) return;
            const d = (document.getElementById('esr-date')?.value || '').trim();
            const method = document.getElementById('esr-method')?.value || 'DEBT';
            const amt = parseMoneyInput(document.getElementById('esr-amount')?.value || '0');
            const reason = (document.getElementById('esr-reason')?.value || '').trim();
            if (/^\d{4}-\d{2}-\d{2}$/.test(d)) sr.date = d;
            sr.method = method;
            if (amt > 0) sr.totalAmount = amt;
            sr.reason = reason;
            const supp = (appState.customers || []).find(c => c.id === supplierId);
            if (supp) supp.updatedAtTs = Date.now();
            saveState();
            document.getElementById('modal-edit-supp-return-v88')?.remove();
            if (typeof openCustomerDebtModal === 'function') openCustomerDebtModal(supplierId);
            if (typeof renderSuppliersTable === 'function') renderSuppliersTable();
            if (typeof renderDashboard === 'function') renderDashboard();
            showToast(`Đã lưu cập nhật phiếu trả hàng ${sr.code}!`);
        };

        window.deleteSupplierReturnV88 = (returnId, supplierId) => {
            const sr = (appState.supplierReturns || []).find(x => x.id === returnId);
            if (!sr) { showToast('Không tìm thấy phiếu trả hàng!', 'error'); return; }
            const count = (sr.items || []).length;
            const amt = Number(sr.totalAmount) || 0;
            const doDelete = () => {
                // Hoàn từng sản phẩm về kho Sẵn bán
                const ids = new Set((sr.items || []).map(it => it.id || it.itemId).filter(Boolean));
                (appState.items || []).forEach(it => {
                    if (ids.has(it.id)) {
                        it.status = 'AVAILABLE';
                        delete it.returnedToSupplierDate;
                        delete it.supplierReturnId;
                        delete it.supplierReturnCode;
                    }
                });
                appState.supplierReturns = (appState.supplierReturns || []).filter(x => x.id !== returnId);
                const supp = (appState.customers || []).find(c => c.id === supplierId);
                if (supp) supp.updatedAtTs = Date.now();
                saveState();
                if (typeof openCustomerDebtModal === 'function') openCustomerDebtModal(supplierId);
                if (typeof renderSuppliersTable === 'function') renderSuppliersTable();
                if (typeof renderInventory === 'function') renderInventory();
                if (typeof renderDashboard === 'function') renderDashboard();
                showToast(`Đã hủy phiếu ${sr.code}, hoàn ${count} SP về Sẵn bán & cộng lại ${formatDots(amt)} đ công nợ NCC!`);
            };
            if (typeof openDeleteConfirmModal === 'function') {
                openDeleteConfirmModal(
                    `Hủy Phiếu Trả Hàng ${sr.code}?`,
                    `Khi hủy phiếu trả <strong>${sr.code}</strong>:<br>• <strong>${count}</strong> sản phẩm sẽ quay về trạng thái <strong>Sẵn bán</strong> trong kho.<br>• Công nợ NCC sẽ tự động cộng lại <strong>+${formatDots(amt)} ₫</strong>.`,
                    doDelete
                );
            } else if (confirm(`Hủy phiếu trả ${sr.code}? Hoàn ${count} SP về kho Sẵn bán và cộng lại ${formatDots(amt)} đ nợ NCC.`)) {
                doDelete();
            }
        };

        window.filterNccBatchesByTime = (mode) => {
            const dEl = document.getElementById('ncc-batch-filter-date');
            const mEl = document.getElementById('ncc-batch-filter-month');
            if (mode === 'DATE' && mEl) mEl.value = '';
            if (mode === 'MONTH' && dEl) dEl.value = '';
            const dateVal = (dEl?.value || '').trim();
            const monthVal = (mEl?.value || '').trim();
            const root = document.getElementById('debt-modal-content') || document.getElementById('modal-customer-debt') || document;
            const rows = root.querySelectorAll('table tbody tr');
            let shown = 0;
            let matchedTable = false;
            rows.forEach(tr => {
                const txt = tr.innerText || '';
                if (!/PN-\d+/i.test(txt)) return;
                matchedTable = true;
                const matches = txt.match(/\d{2}\/\d{2}\/\d{4}/g) || [];
                const isos = matches.map(s => {
                    const p = s.split('/');
                    return `${p[2]}-${p[1]}-${p[0]}`;
                });
                let ok = true;
                if (mode === 'DATE' && dateVal) ok = isos.includes(dateVal);
                if (mode === 'MONTH' && monthVal) ok = isos.some(i => i.startsWith(monthVal));
                if (mode === 'ALL') ok = true;
                tr.style.display = ok ? '' : 'none';
                if (ok) shown++;
            });
            const info = document.getElementById('ncc-batch-filter-info');
            if (info) {
                if (mode === 'ALL' || (!dateVal && !monthVal)) info.textContent = '';
                else info.textContent = matchedTable ? `Đang lọc: ${shown} phiếu` : 'Không có dữ liệu khớp';
            }
        };

        // --- v85: Bảo vệ chống nhân đôi phiếu nhập NCC khi sửa ---
        window.checkDuplicateImportBatch = (supplierId, invoiceDate, totalValue, excludeBatchCode) => {
            if (!supplierId || !invoiceDate) return null;
            const byBatch = new Map();
            (appState.items || []).forEach(it => {
                const code = it.importBatchCode || it.batchCode || '';
                if (!code || code === excludeBatchCode) return;
                if (it.supplierId !== supplierId) return;
                const d = (it.supplierInvoiceDate || it.importDate || '').slice(0, 10);
                if (d !== String(invoiceDate).slice(0, 10)) return;
                byBatch.set(code, (byBatch.get(code) || 0) + (Number(it.importPrice) || 0));
            });
            for (const [code, sum] of byBatch.entries()) {
                if (totalValue > 0 && Math.abs(sum - totalValue) < 1000) return code;
            }
            return null;
        };

        const LCL_MULTI_QUOTE_DRAFTS_KEY = 'lcl_multi_quote_drafts_v84';
        window.loadMultiQuoteDrafts = () => {
            try { return JSON.parse(localStorage.getItem(LCL_MULTI_QUOTE_DRAFTS_KEY) || '[]'); } catch { return []; }
        };
        window.saveMultiQuoteDraftItem = (draftObj) => {
            const list = loadMultiQuoteDrafts();
            const id = draftObj.id || ('DRAFT-' + Date.now());
            const entry = {
                id,
                customerName: draftObj.customerName || 'Khách lẻ',
                date: draftObj.date || new Date().toISOString().slice(0, 10),
                title: draftObj.title || ('Nháp ' + (draftObj.customerName || 'PC')),
                items: draftObj.items || [],
                updatedAt: new Date().toLocaleString('vi-VN')
            };
            const idx = list.findIndex(x => x.id === id);
            if (idx >= 0) list[idx] = entry;
            else list.unshift(entry);
            localStorage.setItem(LCL_MULTI_QUOTE_DRAFTS_KEY, JSON.stringify(list));
            return entry;
        };
        window.deleteMultiQuoteDraftItem = (id) => {
            const list = loadMultiQuoteDrafts().filter(x => x.id !== id);
            localStorage.setItem(LCL_MULTI_QUOTE_DRAFTS_KEY, JSON.stringify(list));
            return list;
        };

        function closeTopModal() {
            if (modalNavStack.length > 0) {
                const topId = modalNavStack[modalNavStack.length - 1];
                closeModal(topId);
                return;
            }
            const openModals = Array.from(document.querySelectorAll('.app-modal')).filter(m => !m.classList.contains('hidden'));
            if (openModals.length > 0) {
                closeModal(openModals[openModals.length - 1].id);
            }
        }

        function closeAllModals() {
            [...modalNavStack].forEach(id => closeModal(id));
        }

        // Phím ESC đóng bảng thông báo trên cùng; phím Enter kích hoạt nút xác nhận chính trên bảng thông báo đang mở
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (e.defaultPrevented) return;
                e.preventDefault();
                closeTopModal();
                return;
            }
            if (e.key === 'Enter') {
                // Bỏ qua nếu đang đứng ở màn hình đăng nhập (đã có xử lý riêng) hoặc đang gõ trong ô nhiều dòng (textarea)
                const lockEl = document.getElementById('auth-lock-screen');
                if (lockEl && !lockEl.classList.contains('hidden')) return;
                const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
                if (tag === 'TEXTAREA') return;

                const openModals = Array.from(document.querySelectorAll('.app-modal')).filter(m => !m.classList.contains('hidden'));
                if (openModals.length === 0) return;

                const topModal = openModals[openModals.length - 1];
                // Ưu tiên nút xác nhận chính theo thứ tự rõ ràng:
                // 1) Nút xóa trong hộp thoại xác nhận xóa (#del-confirm-btn)
                // 2) Nút submit/xác nhận nổi bật trong modal đang mở (tránh bấm nhầm nút hủy/đóng/quay lại)
                const confirmBtn =
                    topModal.querySelector('#del-confirm-btn') ||
                    topModal.querySelector('button.bg-red-600, button.bg-emerald-600, button.bg-amber-600, button.bg-blue-600, button.bg-indigo-600');

                if (confirmBtn && !confirmBtn.disabled) {
                    e.preventDefault();
                    confirmBtn.click();
                }
            }
        });

        // Đóng bảng thông báo trên cùng khi bấm ra vùng tối bên ngoài hộp thoại
        document.addEventListener('mousedown', (e) => {
            if (e.target && e.target.classList && e.target.classList.contains('app-modal')) {
                closeModal(e.target.id);
            }
        });

        function toggleMobileLayoutPreview() {
            toggleMobileSidebar(false);
            const backdrop = document.getElementById('sidebar-backdrop');
            if (backdrop) backdrop.classList.add('hidden');
            if (window.innerWidth < 1024) {
                document.body.classList.remove('force-mobile-view');
                showToast('Ứng dụng đã tự động nhận diện và tối ưu cho màn hình Điện Thoại rồi!');
                return;
            }
            const body = document.body;
            const btn = document.getElementById('btn-toggle-mobile-layout');
            const isMobileMode = body.classList.toggle('force-mobile-view');
            if (btn) {
                btn.innerHTML = isMobileMode
                    ? '<i class="fa-solid fa-desktop"></i><span>Giao diện PC</span>'
                    : '<i class="fa-solid fa-mobile-screen"></i><span>Giao diện ĐT</span>';
            }
            currentInventoryViewMode = 'CARDS';
            if (document.getElementById('tab-inventory')?.classList.contains('active')) {
                renderInventory();
            }
            showToast(isMobileMode ? 'Đang bật xem thử khung Điện Thoại trên PC!' : 'Đã quay về giao diện Máy Tính đầy đủ!');
        }

        function toggleMobileSidebar(show) {
            const sidebar = document.getElementById('app-sidebar');
            const backdrop = document.getElementById('sidebar-backdrop');
            if (!sidebar || !backdrop) return;
            if (show) {
                sidebar.classList.remove('-translate-x-full');
                sidebar.classList.add('mobile-drawer-open');
                sidebar.style.transform = '';
                backdrop.classList.remove('hidden');
            } else {
                sidebar.classList.add('-translate-x-full');
                sidebar.classList.remove('mobile-drawer-open');
                sidebar.style.transform = '';
                backdrop.classList.add('hidden');
            }
        }

        function switchTab(tabName) {
            if ((tabName === 'reports' || tabName === 'settings') && !isAdminUser()) {
                showToast('Tài khoản Nhân viên không được phép truy cập mục này!', 'error');
                return;
            }
            document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
            const target = document.getElementById('tab-' + tabName);
            if (target) target.classList.add('active');

            document.querySelectorAll('.nav-btn').forEach(btn => {
                if (btn.dataset.tab === tabName) {
                    btn.classList.add('bg-red-600', 'text-white', 'shadow-xs');
                    btn.classList.remove('text-slate-300', 'hover:bg-slate-800');
                } else {
                    btn.classList.remove('bg-red-600', 'text-white', 'shadow-xs');
                    btn.classList.add('text-slate-300', 'hover:bg-slate-800');
                }
            });

            document.querySelectorAll('.m-nav-btn').forEach(b => {
                if (b.dataset.mTab === tabName) {
                    b.classList.add('text-red-400');
                    b.classList.remove('text-slate-300');
                } else {
                    b.classList.remove('text-red-400');
                    b.classList.add('text-slate-300');
                }
            });

            toggleMobileSidebar(false);

            if (tabName === 'dashboard') renderDashboard();
            else if (tabName === 'inventory') renderInventory();
            else if (tabName === 'sales') renderSalesTab();
            else if (tabName === 'quotes') renderQuotesTab();
            else if (tabName === 'warranty') renderWarrantyTab();
            else if (tabName === 'returns') renderReturnsTab();
            else if (tabName === 'customers') renderCustomersTable();
            else if (tabName === 'suppliers') renderSuppliersTable();
            else if (tabName === 'finance') renderFinanceTab();
            else if (tabName === 'reports') renderReportsTab();
            else if (tabName === 'settings') renderSettingsTab();
        }

        function handleGlobalQuickSearch(query) {
            const box = document.getElementById('global-search-results');
            if (!box) return;
            const q = String(query || '').trim().toLowerCase();
            if (!q) {
                box.classList.add('hidden');
                return;
            }

            const matchedItems = appState.items.filter(it =>
                viMatch(`${it.name} ${it.serial || ''} ${it.id} ${it.sku || ''} ${it.barcode || ''}`, q)
            ).slice(0, 5);

            const matchedPartners = appState.customers.filter(c =>
                viMatch(`${c.name} ${c.phone || ''} ${c.address || ''}`, q)
            ).slice(0, 4);

            const matchedOrders = appState.orders.filter(o =>
                viMatch(o.id, q)
            ).slice(0, 3);

            let html = '';
            matchedItems.forEach(it => {
                html += `
                    <div onclick="document.getElementById('global-search-results').classList.add('hidden'); openItemTimelineModal('${it.id}')" class="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between">
                        <div>
                            <div class="font-bold text-slate-900"><i class="fa-solid fa-laptop text-blue-600 mr-1"></i> ${it.name}</div>
                            <div class="text-[11px] text-slate-500">SN: ${formatSerialDisplay(it)} • ${it.status === 'AVAILABLE' ? 'Sẵn bán' : it.status === 'RETURNED_SUPPLIER' ? 'Đã trả NCC' : 'Đã bán'}</div>
                        </div>
                        <span class="font-bold text-red-600">${formatVND(it.sellPrice)}</span>
                    </div>
                `;
            });
            matchedPartners.forEach(p => {
                html += `
                    <div onclick="document.getElementById('global-search-results').classList.add('hidden'); openCustomerDebtModal('${p.id}')" class="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between">
                        <div>
                            <div class="font-bold text-slate-900"><i class="fa-solid fa-user text-emerald-600 mr-1"></i> ${p.name}</div>
                            <div class="text-[11px] text-slate-500">${p.phone || 'Chưa có SĐT'} • ${p.role === 'BOTH' ? 'Khách hàng & NCC' : p.role === 'SUPPLIER' ? 'Nhà cung cấp' : 'Khách hàng'}</div>
                        </div>
                        <span class="text-[11px] font-bold text-blue-600">Xem sổ →</span>
                    </div>
                `;
            });
            matchedOrders.forEach(o => {
                html += `
                    <div onclick="document.getElementById('global-search-results').classList.add('hidden'); openOrderDetailModal('${o.id}')" class="p-2.5 hover:bg-slate-50 cursor-pointer flex items-center justify-between">
                        <div class="font-bold text-indigo-700"><i class="fa-solid fa-receipt mr-1"></i> Đơn hàng ${o.id} (${formatDate(o.date)})</div>
                        <span class="font-bold text-slate-900">${formatVND(o.total)}</span>
                    </div>
                `;
            });

            box.innerHTML = html || `<div class="p-3 text-center text-slate-400">Không tìm thấy kết quả khớp "${query}"</div>`;
            box.classList.remove('hidden');
        }

        document.addEventListener('click', (e) => {
            const searchInput = document.getElementById('global-quick-search');
            const searchBox = document.getElementById('global-search-results');
            if (searchInput && searchBox && !searchInput.contains(e.target) && !searchBox.contains(e.target)) {
                searchBox.classList.add('hidden');
            }
        });

