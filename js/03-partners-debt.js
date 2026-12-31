/* ==================== 03-partners-debt.js ==================== */
/* Partner ledger stats, supplier batches, customer & supplier debt payments, two-way offset, statements */
        // ==================== PARTNER LEDGER & 3-WAY LINKING ====================
        function getItemImportPaidAmount(it) {
            if (!it) return 0;
            const cost = Math.max(0, Number(it.importPrice) || 0);
            if (it.importPaidAmount !== undefined && it.importPaidAmount !== null) {
                return Math.min(cost, Math.max(0, Number(it.importPaidAmount) || 0));
            }
            return it.importPaid ? cost : 0;
        }

        function getItemImportDebtAmount(it) {
            const cost = Math.max(0, Number(it.importPrice) || 0);
            return Math.max(0, cost - getItemImportPaidAmount(it));
        }

        function syncItemImportPaidFlag(it) {
            if (!it) return;
            const cost = Math.max(0, Number(it.importPrice) || 0);
            const paid = getItemImportPaidAmount(it);
            it.importPaidAmount = paid;
            it.importPaid = (cost - paid) <= 0;
        }

        function getPartnerLedgerStats(partner) {
            if (!partner) return { orderCount: 0, totalBought: 0, totalPaidByCust: 0, openingReceivable: 0, receivableDebt: 0, suppliedCount: 0, totalSupplied: 0, totalPaidToSupp: 0, openingPayable: 0, payableDebt: 0, netBalance: 0 };
            const custOrders = appState.orders.filter(o => o.customerId === partner.id);
            const ordersBought = custOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
            const ordersPaidByCust = custOrders.reduce((s, o) => s + Math.min(Number(o.total) || 0, Math.max(0, Number(o.paidAmount) || 0)), 0);
            const openingReceivable = Math.max(0, Number(partner.openingReceivableDebt) || 0);
            const totalBought = ordersBought + openingReceivable;
            const totalPaidByCust = ordersPaidByCust;
            const receivableDebt = Math.max(0, openingReceivable + (ordersBought - ordersPaidByCust));

            const suppliedItems = appState.items.filter(it => it.supplierId === partner.id && it.status !== 'RETURNED_SUPPLIER');
            const returnedItems = appState.items.filter(it => it.supplierId === partner.id && it.status === 'RETURNED_SUPPLIER');
            const itemsSupplied = suppliedItems.reduce((s, it) => s + (Math.max(0, Number(it.importPrice) || 0)), 0);
            const returnedToSuppTotal = returnedItems.reduce((s, it) => s + (Math.max(0, Number(it.importPrice) || 0)), 0);
            const suppPaySum = (Array.isArray(appState.supplierPayments) ? appState.supplierPayments : [])
                .filter(sp => sp.supplierId === partner.id)
                .reduce((s, sp) => s + (Math.max(0, Number(sp.amount) || 0)), 0);
            const suppRetSum = (Array.isArray(appState.supplierReturns) ? appState.supplierReturns : [])
                .filter(r => r.supplierId === partner.id)
                .reduce((s, r) => s + (Math.max(0, Number(r.totalAmount || r.refundAmount || 0))), 0);
            const itemsPaidToSupp = suppliedItems.reduce((s, it) => s + getItemImportPaidAmount(it), 0);
            const openingPayable = Math.max(0, Number(partner.openingPayableDebt) || 0);
            const totalSupplied = itemsSupplied + openingPayable;
            const totalPaidToSupp = suppPaySum > 0 ? suppPaySum : itemsPaidToSupp;
            const totalReturnedDeduct = suppRetSum > 0 ? suppRetSum : returnedToSuppTotal;
            const payableDebt = Math.max(0, openingPayable + itemsSupplied - totalPaidToSupp - totalReturnedDeduct);

            return {
                orderCount: custOrders.length,
                totalBought,
                totalPaidByCust,
                openingReceivable,
                receivableDebt,
                suppliedCount: suppliedItems.length,
                itemsSupplied,
                returnedToSuppTotal,
                totalSupplied,
                totalPaidToSupp,
                openingPayable,
                payableDebt,
                netBalance: receivableDebt - payableDebt
            };
        }

        function getCustomerVipBadge(totalBought) {
            if (totalBought >= 30000000) return `<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-extrabold">VIP Kim Cương</span>`;
            if (totalBought >= 15000000) return `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-extrabold">Hạng Vàng</span>`;
            if (totalBought >= 5000000) return `<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-800 text-[10px] font-bold">Hạng Bạc</span>`;
            return `<span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[10px] font-semibold">Thành viên</span>`;
        }

        function buildSupplierImportBatches(partnerId) {
            const items = appState.items.filter(it => it.supplierId === partnerId && it.status !== 'RETURNED_SUPPLIER');
            const batchMap = new Map();
            items.forEach(it => {
                const invDate = it.supplierInvoiceDate || it.importDate || getTodayStr();
                const code = (it.importBatchCode || '').trim() || `PN-${invDate.replace(/-/g, '')}-01`;
                if (!batchMap.has(code)) {
                    batchMap.set(code, {
                        batchCode: code,
                        supplierInvoiceDate: invDate,
                        importDate: it.importDate || invDate,
                        items: []
                    });
                }
                batchMap.get(code).items.push(it);
            });

            const batches = Array.from(batchMap.values()).map(b => {
                const distinctModels = new Set(b.items.map(x => `${(x.name || '').trim().toLowerCase()}|${Number(x.importPrice) || 0}`)).size;
                const totalQty = b.items.length;
                const totalAmount = b.items.reduce((s, x) => s + (Math.max(0, Number(x.importPrice) || 0)), 0);
                const paidAmount = b.items.reduce((s, x) => s + getItemImportPaidAmount(x), 0);
                const debtAmount = Math.max(0, totalAmount - paidAmount);
                return {
                    ...b,
                    distinctModels,
                    totalQty,
                    totalAmount,
                    paidAmount,
                    debtAmount
                };
            });

            batches.sort((a, b) => (b.supplierInvoiceDate || '').localeCompare(a.supplierInvoiceDate || '') || b.batchCode.localeCompare(a.batchCode));
            return batches;
        }

        function openImportBatchDetailModal(partnerId, batchCode) {
            window._activeBatchDetailContext = { partnerId, batchCode };
            const p = appState.customers.find(c => c.id === partnerId);
            const batches = buildSupplierImportBatches(partnerId);
            const batch = batches.find(b => b.batchCode === batchCode);
            if (!batch) return;

            document.getElementById('batch-detail-modal-title').textContent = `Chi Tiết Phiếu Nhập ${batch.batchCode} — ${p?.name || 'NCC'}`;
            document.getElementById('batch-detail-modal-meta').innerHTML =
                `Ngày hóa đơn NCC: <strong>${formatDate(batch.supplierInvoiceDate)}</strong> • Ngày nhập kho: <strong>${formatDate(batch.importDate)}</strong> • ${batch.distinctModels} mã hàng (${batch.totalQty} SP)`;

            const groupedMap = new Map();
            batch.items.forEach(it => {
                const key = `${(it.name || '').trim()}|${Number(it.importPrice) || 0}|${Number(it.suppWarrantyMonths) || 0}`;
                if (!groupedMap.has(key)) {
                    groupedMap.set(key, {
                        name: it.name,
                        category: it.category,
                        unitImportPrice: Math.max(0, Number(it.importPrice) || 0),
                        warrantyMonths: Math.max(0, Number(it.suppWarrantyMonths) || 0),
                        qty: 0,
                        totalPaid: 0,
                        serials: [],
                        notes: new Set(),
                        sampleItemId: it.id
                    });
                }
                const g = groupedMap.get(key);
                g.qty += 1;
                g.totalPaid += getItemImportPaidAmount(it);
                const noteTxt = (it.importPayNote || it.specsText || '').trim();
                if (noteTxt) g.notes.add(noteTxt);
                if ((it.serial || '').trim()) g.serials.push(it.serial.trim());
            });

            const rows = Array.from(groupedMap.values());
            document.getElementById('batch-detail-modal-body').innerHTML = `
                <div class="grid grid-cols-3 gap-2.5">
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div class="text-[10px] font-bold text-slate-500 uppercase">Tổng Giá Trị Phiếu</div>
                        <div class="text-sm font-black text-slate-900 mt-0.5">${formatSensitiveVND(batch.totalAmount)}</div>
                    </div>
                    <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div class="text-[10px] font-bold text-emerald-800 uppercase">Đã Thanh Toán</div>
                        <div class="text-sm font-black text-emerald-700 mt-0.5">${formatSensitiveVND(batch.paidAmount)}</div>
                    </div>
                    <div class="p-3 rounded-xl bg-rose-50 border border-rose-200">
                        <div class="text-[10px] font-bold text-rose-800 uppercase">Còn Nợ Trên Phiếu</div>
                        <div class="text-sm font-black text-rose-600 mt-0.5">${formatSensitiveVND(batch.debtAmount)}</div>
                    </div>
                </div>

                <div class="overflow-x-auto border border-slate-200 rounded-xl">
                    <table class="w-full text-left border-collapse text-xs">
                        <thead class="bg-slate-100 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-600">
                            <tr>
                                <th class="py-2 px-3 w-9 text-center">STT</th>
                                <th class="py-2 px-3">Tên Sản Phẩm / Linh Kiện</th>
                                <th class="py-2 px-3 text-center">SL</th>
                                <th class="py-2 px-3 text-right">Đơn Giá Nhập</th>
                                <th class="py-2 px-3 text-right">Thành Tiền</th>
                                <th class="py-2 px-3 text-center">BH NCC</th>
                                <th class="py-2 px-3 text-right">Trạng Thái TT</th>
                                <th class="py-2 px-3 text-left">Ghi Chú</th>
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">
                            ${rows.map((r, i) => {
                                const rowTotal = r.unitImportPrice * r.qty;
                                const rowDebt = Math.max(0, rowTotal - r.totalPaid);
                                return `
                                    <tr class="hover:bg-slate-50">
                                        <td class="py-2 px-3 text-center font-bold text-slate-400">${i + 1}</td>
                                        <td class="py-2 px-3">
                                            <div onclick="openItemTimelineModal('${r.sampleItemId}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">${r.name}</div>
                                            <div class="text-[10px] text-slate-500">${r.category}${r.serials.length ? ' • SN: ' + r.serials.join(', ') : ''}</div>
                                        </td>
                                        <td class="py-2 px-3 text-center font-extrabold text-slate-900">${r.qty}</td>
                                        <td class="py-2 px-3 text-right font-semibold whitespace-nowrap">${formatSensitiveVND(r.unitImportPrice)}</td>
                                        <td class="py-2 px-3 text-right font-extrabold text-slate-900 whitespace-nowrap">${formatSensitiveVND(rowTotal)}</td>
                                        <td class="py-2 px-3 text-center whitespace-nowrap">${r.warrantyMonths > 0 ? r.warrantyMonths + 'T' : '0T'}</td>
                                        <td class="py-2 px-3 text-right font-bold whitespace-nowrap">
                                            ${rowDebt <= 0
                                                ? '<span class="text-emerald-600">Đã trả đủ</span>'
                                                : r.totalPaid > 0
                                                    ? `<span class="text-amber-600">Đã trả ${formatSensitiveVND(r.totalPaid)} (Nợ ${formatSensitiveVND(rowDebt)})</span>`
                                                    : '<span class="text-rose-600">Đang nợ NCC</span>'}
                                        </td>
                                        <td class="py-2 px-3 text-slate-600 text-[11px]">${Array.from(r.notes || []).join('; ') || '—'}</td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `;
            openModal('modal-import-batch-detail');
        }

        let selectedSupplierDebtBatches = new Set();

        function toggleSupplierDebtBatchCheck(partnerId, batchCode, checked) {
            if (checked) selectedSupplierDebtBatches.add(batchCode);
            else selectedSupplierDebtBatches.delete(batchCode);
            recalcSupplierPaymentBox(partnerId);
        }

        function setSupplierPayMode(partnerId, mode) {
            const boxBatch = document.getElementById('supp-pay-mode-batch-hint');
            const boxCustom = document.getElementById('supp-pay-mode-custom-hint');
            const btnBatch = document.getElementById('btn-supp-pay-mode-batch');
            const btnCustom = document.getElementById('btn-supp-pay-mode-custom');
            window._currentSuppPayMode = mode;

            if (mode === 'BATCH') {
                boxBatch?.classList.remove('hidden');
                boxCustom?.classList.add('hidden');
                if (btnBatch) btnBatch.className = 'px-3 py-1.5 rounded-lg bg-amber-600 text-white font-extrabold text-[11px]';
                if (btnCustom) btnCustom.className = 'px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[11px]';
                recalcSupplierPaymentBox(partnerId);
            } else {
                boxBatch?.classList.add('hidden');
                boxCustom?.classList.remove('hidden');
                if (btnCustom) btnCustom.className = 'px-3 py-1.5 rounded-lg bg-amber-600 text-white font-extrabold text-[11px]';
                if (btnBatch) btnBatch.className = 'px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-bold text-[11px]';
            }
        }

        function recalcSupplierPaymentBox(partnerId) {
            const batches = buildSupplierImportBatches(partnerId);
            const selectedSum = batches
                .filter(b => selectedSupplierDebtBatches.has(b.batchCode))
                .reduce((s, b) => s + b.debtAmount, 0);
            const inp = document.getElementById('supp-pay-amount-input');
            const lbl = document.getElementById('supp-selected-batch-summary');
            if (lbl) {
                lbl.textContent = selectedSupplierDebtBatches.size > 0
                    ? `Đã tích chọn ${selectedSupplierDebtBatches.size} phiếu nhập (Tổng nợ các phiếu chọn: ${formatVND(selectedSum)})`
                    : 'Chưa tích chọn phiếu nào ở bảng bên dưới (hoặc chuyển sang nhập số tiền tùy ý)';
            }
            if (inp && window._currentSuppPayMode === 'BATCH') {
                inp.value = formatDots(selectedSum);
            }
        }

        function fillFullSupplierDebtToInput(partnerId) {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const st = getPartnerLedgerStats(p);
            const inp = document.getElementById('supp-pay-amount-input');
            if (inp) inp.value = formatDots(st.payableDebt);
        }

        function executeSupplierDebtPayment(partnerId) {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const st = getPartnerLedgerStats(p);
            const payAmt = parseMoney(document.getElementById('supp-pay-amount-input')?.value);
            const payNote = (document.getElementById('supp-pay-note-input')?.value || '').trim();
            const payDate = document.getElementById('supp-pay-date-input')?.value || getTodayStr();
            const payMethod = document.getElementById('supp-pay-method-input')?.value || 'Chuyển khoản NH';

            if (payAmt <= 0) {
                showToast('Vui lòng tích chọn phiếu cần thanh toán hoặc nhập số tiền trả NCC lớn hơn 0!', 'error');
                return;
            }
            if (payAmt > st.payableDebt) {
                showToast(`Số tiền trả (${formatVND(payAmt)}) đang lớn hơn tổng nợ hiện tại (${formatVND(st.payableDebt)})!`, 'error');
                return;
            }

            const mode = window._currentSuppPayMode || 'CUSTOM';
            const batches = buildSupplierImportBatches(partnerId);
            let targetBatches = [];

            if (mode === 'BATCH' && selectedSupplierDebtBatches.size > 0) {
                targetBatches = batches
                    .filter(b => selectedSupplierDebtBatches.has(b.batchCode) && b.debtAmount > 0)
                    .sort((a, b) => (a.supplierInvoiceDate || '').localeCompare(b.supplierInvoiceDate || '') || a.batchCode.localeCompare(b.batchCode));
            } else {
                targetBatches = batches
                    .filter(b => b.debtAmount > 0)
                    .sort((a, b) => (a.supplierInvoiceDate || '').localeCompare(b.supplierInvoiceDate || '') || a.batchCode.localeCompare(b.batchCode));
            }

            let remPool = payAmt;
            const paidBatchCodes = new Set();
            const allocations = [];

            const isExplicitBatch = (mode === 'BATCH' && selectedSupplierDebtBatches.size > 0);
            if (isExplicitBatch) {
                // Chỉ cấn trừ đích danh các phiếu người dùng CHỦ ĐỘNG tích chọn
                targetBatches.forEach(b => {
                    if (remPool <= 0) return;
                    b.items.forEach(it => {
                        if (remPool <= 0) return;
                        const debtOnItem = getItemImportDebtAmount(it);
                        if (debtOnItem > 0) {
                            const applyAmt = Math.min(debtOnItem, remPool);
                            it.importPaidAmount = getItemImportPaidAmount(it) + applyAmt;
                            syncItemImportPaidFlag(it);
                            remPool -= applyAmt;
                            allocations.push({ itemId: it.id, amount: applyAmt });
                            paidBatchCodes.add(b.batchCode);
                        }
                    });
                });
            } else {
                // Chuẩn kế toán: Thanh toán công nợ chung — GIỮ NGUYÊN số dư đầu kỳ & không tự gạch xóa phiếu cũ
                remPool = 0;
                paidBatchCodes.add('Thanh toán công nợ chung');
            }

            const actualApplied = isExplicitBatch ? (payAmt - remPool) : payAmt;
            if (actualApplied <= 0) {
                showToast('Không tìm thấy khoản nợ hợp lệ để gạch trừ!', 'warning');
                return;
            }

            if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
            const batchArr = Array.from(paidBatchCodes);
            appState.supplierPayments.unshift({
                id: generateUniqueId('TTNCC', appState.supplierPayments),
                date: payDate,
                supplierId: partnerId,
                amount: actualApplied,
                method: payMethod,
                mode: isExplicitBatch ? 'BY_BATCH' : 'GENERAL_LEDGER',
                batchCodes: batchArr,
                allocations,
                note: payNote || (batchArr.length ? `${payMethod} — Phiếu ${batchArr.join(', ')}` : `${payMethod} — Trả công nợ NCC`)
            });

            const newSuppPayRec = appState.supplierPayments[0];
            newSuppPayRec.timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            newSuppPayRec.prevDebt = st.payableDebt;
            newSuppPayRec.remainDebt = Math.max(0, st.payableDebt - actualApplied);

            selectedSupplierDebtBatches.clear();
            saveState();
            openCustomerDebtModal(partnerId);
            renderDashboard();
            renderSuppliersTable();
            renderInventory();
            if (document.getElementById('tab-reports')?.classList.contains('active')) renderReportsTab();
            showToast(`Đã thanh toán ${formatVND(actualApplied)} cho NCC ${p.name}!`);
            printDebtPaymentVoucher('SUPPLIER', newSuppPayRec.id);
        }

        function quickFilterInventoryByBatch(batchCode) {
            closeModal('modal-customer-debt');
            switchTab('inventory');
            const inp = document.getElementById('inv-search');
            const stFilter = document.getElementById('inv-status-filter');
            if (stFilter) stFilter.value = 'ALL';
            if (inp) inp.value = batchCode || '';
            renderInventory();
            showToast(`Đang lọc các sản phẩm thuộc phiếu ${batchCode}`);
        }

        function deleteSupplierImportBatch(partnerId, batchCode) {
            const p = appState.customers.find(c => c.id === partnerId);
            const batchItems = appState.items.filter(it => it.supplierId === partnerId && (((it.importBatchCode || '').trim() || `PN-${(it.supplierInvoiceDate || it.importDate || getTodayStr()).replace(/-/g, '')}-01`) === batchCode));
            if (batchItems.length === 0) {
                showToast(`Không tìm thấy sản phẩm nào thuộc phiếu ${batchCode}!`, 'warning');
                return;
            }
            const locked = batchItems.filter(it => it.status === 'SOLD' || it.orderId || it.customerId || it.status === 'WARRANTY');
            if (locked.length > 0) {
                showIntegrityGuardModal(`Không thể xóa toàn bộ phiếu <strong>${batchCode}</strong> vì có <strong>${locked.length}</strong> sản phẩm đã xuất bán hoặc đang bảo hành.`);
                return;
            }
            openDeleteConfirmModal(
                `Xác Nhận Xóa Toàn Bộ Phiếu ${batchCode}?`,
                `Bạn có chắc chắn muốn xóa toàn bộ <strong>${batchItems.length} sản phẩm</strong> thuộc phiếu nhập <strong>${batchCode}</strong> của NCC <strong>${p?.name || 'NCC'}</strong> không?<br><span class="text-[11px] text-slate-500 mt-1 block">Các dòng thanh toán gắn với riêng phiếu này cũng sẽ được gỡ bỏ để công nợ khớp chính xác.</span>`,
                () => {
                    const delIds = new Set(batchItems.map(x => x.id));
                    appState.items = appState.items.filter(it => !delIds.has(it.id));
                    appState.supplierPayments = (appState.supplierPayments || []).filter(pay => !(Array.isArray(pay.batchCodes) && pay.batchCodes.length === 1 && pay.batchCodes[0] === batchCode));
                    saveState();
                    openCustomerDebtModal(partnerId);
                    renderDashboard();
                    renderSuppliersTable();
                    renderInventory();
                    showToast(`Đã xóa phiếu ${batchCode} (${batchItems.length} SP)!`);
                }
            );
        }

        function editSupplierPaymentRecord(partnerId, payId) {
            if (!Array.isArray(appState.supplierPayments)) return;
            const payRec = appState.supplierPayments.find(x => x.id === payId);
            if (!payRec) return;
            document.getElementById('edit-supp-pay-partner-id').value = partnerId;
            document.getElementById('edit-supp-pay-id').value = payId;
            document.getElementById('edit-supp-pay-meta').textContent = `Giao dịch ngày ${formatDate(payRec.date)} • ${(payRec.batchCodes || []).join(', ') || 'Theo tổng nợ'}`;
            document.getElementById('edit-supp-pay-amount').value = formatDots(payRec.amount || 0);
            document.getElementById('edit-supp-pay-note').value = payRec.note || '';
            openModal('modal-edit-supp-payment');
            setTimeout(() => document.getElementById('edit-supp-pay-amount')?.focus(), 80);
        }

        function saveEditedSupplierPayment() {
            const partnerId = document.getElementById('edit-supp-pay-partner-id').value;
            const payId = document.getElementById('edit-supp-pay-id').value;
            const payRec = (appState.supplierPayments || []).find(x => x.id === payId);
            if (!payRec) return;
            const newAmt = parseMoney(document.getElementById('edit-supp-pay-amount').value);
            if (newAmt <= 0) {
                showToast('Số tiền thanh toán phải lớn hơn 0!', 'error');
                return;
            }
            const newNote = (document.getElementById('edit-supp-pay-note').value || '').trim();
            payRec.amount = newAmt;
            payRec.note = newNote;
            saveState();
            closeModal('modal-edit-supp-payment');
            openCustomerDebtModal(partnerId);
            renderDashboard();
            renderSuppliersTable();
            showToast(`Đã cập nhật giao dịch thanh toán thành ${formatVND(newAmt)}!`);
        }

        function deleteSupplierPaymentRecord(partnerId, payId) {
            if (!Array.isArray(appState.supplierPayments)) return;
            const payRec = appState.supplierPayments.find(x => x.id === payId);
            if (!payRec) return;
            const p = appState.customers.find(c => c.id === partnerId);

            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Thanh Toán NCC?',
                `Bạn có chắc chắn muốn xóa giao dịch trả nợ <strong class="text-rose-600">${formatVND(payRec.amount)}</strong> cho nhà cung cấp <strong>${p?.name || 'NCC'}</strong> ngày <strong>${formatDate(payRec.date)}</strong>?<br><span class="text-[11px] text-slate-500 mt-1 block">Hệ thống sẽ tự động hoàn tác cộng lại đúng <strong>${formatVND(payRec.amount)}</strong> vào công nợ phải trả NCC để sổ sách luôn khớp chính xác.</span>`,
                () => {
                    // Hoàn tác chính xác số tiền đã gạch nợ trên từng sản phẩm
                    let remRollback = Number(payRec.amount) || 0;
                    if (Array.isArray(payRec.allocations) && payRec.allocations.length > 0) {
                        payRec.allocations.forEach(al => {
                            const it = appState.items.find(i => i.id === al.itemId);
                            if (it) {
                                const curPaid = getItemImportPaidAmount(it);
                                const revertAmt = Math.min(curPaid, Number(al.amount) || 0);
                                it.importPaidAmount = Math.max(0, curPaid - revertAmt);
                                syncItemImportPaidFlag(it);
                                remRollback = Math.max(0, remRollback - revertAmt);
                            }
                        });
                    }
                    // Nếu còn dư (với bản ghi cũ chưa lưu allocations), hoàn tác ngược từ các sản phẩm đã trả mới nhất của NCC này
                    if (remRollback > 0) {
                        const suppItems = appState.items.filter(it => it.supplierId === partnerId && getItemImportPaidAmount(it) > 0);
                        suppItems.forEach(it => {
                            if (remRollback <= 0) return;
                            const curPaid = getItemImportPaidAmount(it);
                            const revertAmt = Math.min(curPaid, remRollback);
                            it.importPaidAmount = Math.max(0, curPaid - revertAmt);
                            syncItemImportPaidFlag(it);
                            remRollback -= revertAmt;
                        });
                    }

                    appState.supplierPayments = appState.supplierPayments.filter(x => x.id !== payId);
                    saveState();
                    if (document.getElementById('modal-customer-debt') && !document.getElementById('modal-customer-debt').classList.contains('hidden')) {
                        openCustomerDebtModal(partnerId);
                    }
                    renderDashboard();
                    renderSuppliersTable();
                    renderInventory();
                    showToast(`Đã xóa phiếu thanh toán và hoàn tác ${formatVND(payRec.amount)} vào công nợ NCC!`);
                }
            );
        }

        function deleteCustomerPaymentRecord(partnerId, payId) {
            if (!Array.isArray(appState.customerPayments)) return;
            const payRec = appState.customerPayments.find(x => x.id === payId);
            if (!payRec) return;
            const p = appState.customers.find(c => c.id === partnerId);

            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Thu Nợ Khách Hàng?',
                `Bạn có chắc chắn muốn xóa giao dịch thu nợ <strong class="text-rose-600">${formatVND(payRec.amount)}</strong> của khách hàng <strong>${p?.name || 'Khách hàng'}</strong> ngày <strong>${formatDate(payRec.date)}</strong>?<br><span class="text-[11px] text-slate-500 mt-1 block">Hệ thống sẽ tự động hoàn tác cộng lại <strong>${formatVND(payRec.amount)}</strong> vào công nợ phải thu của khách hàng.</span>`,
                () => {
                    let remRollback = Number(payRec.amount) || 0;
                    // v124: Hoàn tác đúng phần đã trừ vào Dư nợ đầu kỳ (nếu có) trước khi đụng tới các đơn hàng
                    const openRevert = Math.min(remRollback, Math.max(0, Number(payRec.openingRecvApplied) || 0));
                    if (openRevert > 0 && p) {
                        p.openingReceivableDebt = Math.max(0, Number(p.openingReceivableDebt) || 0) + openRevert;
                        remRollback = Math.max(0, remRollback - openRevert);
                    }
                    if (Array.isArray(payRec.allocations) && payRec.allocations.length > 0) {
                        payRec.allocations.forEach(al => {
                            const ord = appState.orders.find(o => o.id === al.orderId);
                            if (ord) {
                                const revertAmt = Math.min(Number(ord.paidAmount) || 0, Number(al.amount) || 0);
                                ord.paidAmount = Math.max(0, (Number(ord.paidAmount) || 0) - revertAmt);
                                remRollback = Math.max(0, remRollback - revertAmt);
                            }
                        });
                    }
                    if (remRollback > 0) {
                        appState.orders.filter(o => o.customerId === partnerId && (Number(o.paidAmount) || 0) > 0).forEach(ord => {
                            if (remRollback <= 0) return;
                            const revertAmt = Math.min(Number(ord.paidAmount) || 0, remRollback);
                            ord.paidAmount = Math.max(0, (Number(ord.paidAmount) || 0) - revertAmt);
                            remRollback -= revertAmt;
                        });
                    }
                    appState.customerPayments = appState.customerPayments.filter(x => x.id !== payId);
                    saveState();
                    if (document.getElementById('modal-customer-debt') && !document.getElementById('modal-customer-debt').classList.contains('hidden')) {
                        openCustomerDebtModal(partnerId);
                    }
                    renderDashboard();
                    renderCustomersTable();
                    showToast(`Đã xóa phiếu thu nợ và hoàn tác ${formatVND(payRec.amount)} vào nợ khách hàng!`);
                }
            );
        }

        function printDebtPaymentVoucher(kind, payId) {
            const isSupp = kind === 'SUPPLIER';
            const rec = isSupp
                ? (appState.supplierPayments || []).find(x => x.id === payId)
                : (appState.customerPayments || []).find(x => x.id === payId);
            if (!rec) return;
            const partnerId = isSupp ? rec.supplierId : rec.customerId;
            const p = appState.customers.find(c => c.id === partnerId);
            const currentStats = p ? getPartnerLedgerStats(p) : { payableDebt: 0, receivableDebt: 0 };
            const remainNow = typeof rec.remainDebt === 'number'
                ? rec.remainDebt
                : (isSupp ? currentStats.payableDebt : currentStats.receivableDebt);
            const prevDebt = typeof rec.prevDebt === 'number'
                ? rec.prevDebt
                : (remainNow + (Number(rec.amount) || 0));
            const timeLabel = rec.timeStr || new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });

            const docTitle = isSupp
                ? `Chứng Từ Thanh Toán Công Nợ NCC — ${rec.id}`
                : `Biên Nhận Thu Tiền Công Nợ Khách Hàng — ${rec.id}`;
            const refDocsText = isSupp
                ? ((rec.batchCodes || []).join(', ') || 'Gạch nợ theo tổng dư nợ NCC')
                : ((rec.orderIds || []).join(', ') || 'Gạch nợ theo tổng dư nợ KH');
            const standardHtml = `
                <div class="max-w-3xl mx-auto p-5 bg-white text-slate-900 text-xs space-y-4">
                    ${getPrintCompanyHeaderHtml()}
                    <div class="text-center">
                        <h2 class="text-lg font-extrabold uppercase ${isSupp ? 'text-amber-700' : 'text-emerald-700'}">
                            ${isSupp ? 'PHIẾU CHI THANH TOÁN CÔNG NỢ NHÀ CUNG CẤP' : 'BIÊN NHẬN XÁC NHẬN THU TIỀN CÔNG NỢ KHÁCH HÀNG'}
                        </h2>
                        <div class="text-[11px] text-slate-600 mt-0.5">
                            Số chứng từ: <strong>${rec.id}</strong> • Thời gian lập: <strong>${timeLabel} ngày ${formatDate(rec.date)}</strong>
                        </div>
                    </div>

                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <tr>
                            <td class="border border-slate-400 p-2.5 w-3/5"><strong>${isSupp ? 'Đơn vị nhận thanh toán (NCC):' : 'Khách hàng thanh toán:'}</strong> ${p?.name || 'Đối tác'}</td>
                            <td class="border border-slate-400 p-2.5 w-2/5"><strong>Điện thoại:</strong> ${p?.phone || '—'}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2.5" colspan="2"><strong>Địa chỉ:</strong> ${p?.address || '—'} ${p?.tax ? '• <strong>MST:</strong> ' + p.tax : ''}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2.5" colspan="2">
                                <strong>Chứng từ / Đơn hàng đối chiếu:</strong>
                                ${isSupp ? ((rec.batchCodes || []).join(', ') || 'Gạch nợ theo tổng dư nợ NCC') : ((rec.orderIds || []).join(', ') || 'Gạch nợ theo tổng dư nợ KH')}
                            </td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2.5" colspan="2"><strong>Nội dung & Hình thức thanh toán:</strong> ${rec.note || 'Tiền mặt / Chuyển khoản'}</td>
                        </tr>
                    </table>

                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <tbody>
                            <tr class="bg-slate-50">
                                <td class="border border-slate-400 p-2.5 font-semibold w-2/3">Tổng dư nợ trước thời điểm thanh toán:</td>
                                <td class="border border-slate-400 p-2.5 text-right font-bold text-slate-800">${formatDots(prevDebt)} đ</td>
                            </tr>
                            <tr class="${isSupp ? 'bg-amber-50' : 'bg-emerald-50'}">
                                <td class="border border-slate-400 p-2.5 font-extrabold text-sm">Số tiền đã ${isSupp ? 'thanh toán cho NCC' : 'thu của khách hàng'} lần này:</td>
                                <td class="border border-slate-400 p-2.5 text-right font-black text-sm ${isSupp ? 'text-amber-700' : 'text-emerald-700'}">${formatDots(rec.amount)} đ</td>
                            </tr>
                            <tr>
                                <td class="border border-slate-400 p-2.5 font-bold">Số dư công nợ còn lại sau khi thanh toán:</td>
                                <td class="border border-slate-400 p-2.5 text-right font-extrabold ${remainNow > 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatDots(remainNow)} đ</td>
                            </tr>
                            <tr>
                                <td class="border border-slate-400 p-2.5 italic text-slate-700" colspan="2">Số tiền thanh toán bằng chữ: <strong>${numberToVietnameseWords(rec.amount)}</strong></td>
                            </tr>
                        </tbody>
                    </table>

                    <div class="grid grid-cols-2 gap-8 pt-6 text-center font-bold">
                        <div>${isSupp ? 'ĐẠI DIỆN NHÀ CUNG CẤP NHẬN TIỀN' : 'KHÁCH HÀNG XÁC NHẬN THANH TOÁN'}<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
                        <div>ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, đóng dấu & ghi rõ họ tên)</span></div>
                    </div>
                </div>
            `;
            const debtQrUrl = (!isSupp && remainNow > 0)
                ? `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?amount=${Math.max(0, remainNow)}&addInfo=${encodeURIComponent(rec.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}`
                : (!isSupp ? `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?addInfo=${encodeURIComponent(rec.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}` : '');

            showManagedPrintPreview({
                type: 'DEBT_PAYMENT',
                supportsThermal: true,
                title: docTitle,
                standardHtml,
                thermalData: {
                    docTitle: isSupp ? 'PHIẾU CHI TRẢ NỢ NCC' : 'BIÊN NHẬN THU NỢ KH',
                    docCode: rec.id,
                    dateTimeText: `${timeLabel} ${formatDate(rec.date)}`,
                    partnerLabel: isSupp ? 'Nhà cung cấp' : 'Khách hàng',
                    partnerName: p?.name || 'Đối tác',
                    partnerPhone: p?.phone || '',
                    partnerAddress: p?.address || '',
                    detailRows: [
                        { label: 'Đối chiếu', value: refDocsText },
                        { label: 'Nội dung / Hình thức', value: rec.note || 'Tiền mặt / Chuyển khoản' }
                    ],
                    summaryRows: [
                        { label: 'Dư nợ trước thanh toán:', value: `${formatDots(prevDebt)} đ` },
                        { label: isSupp ? 'ĐÃ TRẢ NCC LẦN NÀY:' : 'ĐÃ THU LẦN NÀY:', value: `${formatDots(rec.amount)} đ`, bold: true },
                        { label: 'Dư nợ còn lại:', value: `${formatDots(remainNow)} đ`, strong: true }
                    ],
                    amountInWords: numberToVietnameseWords(rec.amount),
                    showQr: !isSupp,
                    vietQrUrl: debtQrUrl,
                    warrantyNote: false,
                    leftSign: isSupp ? 'Đại diện NCC' : 'Khách hàng',
                    rightSign: 'LCL COMPUTECH'
                }
            });
        }

        function printPartnerDebtStatement(partnerId, fromDate = '', toDate = '') {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const fDate = String(fromDate || '').trim();
            const tDate = String(toDate || '').trim();
            const inRange = (dStr) => {
                if (!fDate && !tDate) return true;
                const d = String(dStr || '').trim();
                if (!d) return false;
                if (fDate && d < fDate) return false;
                if (tDate && d > tDate) return false;
                return true;
            };

            const stAll = getPartnerLedgerStats(p);
            const allBatches = buildSupplierImportBatches(p.id);
            const allOrders = appState.orders.filter(o => o.customerId === p.id);
            const allSuppPays = (appState.supplierPayments || []).filter(x => x.supplierId === p.id);
            const allCustPays = (appState.customerPayments || []).filter(x => x.customerId === p.id);
            const allCustReturns = (appState.returns || []).filter(r => r.customerId === p.id || normalizeTextKey(r.customerName) === normalizeTextKey(p.name));
            const allSuppReturns = (appState.supplierReturns || []).filter(r => r.supplierId === p.id || normalizeTextKey(r.supplierName) === normalizeTextKey(p.name));

            const batches = allBatches.filter(b => inRange(b.supplierInvoiceDate || b.importDate));
            const custOrders = allOrders.filter(o => inRange(o.date));
            const suppPays = allSuppPays.filter(x => inRange(x.date));
            const custPays = allCustPays.filter(x => inRange(x.date));
            const custReturns = allCustReturns.filter(r => inRange(r.date));
            const suppReturns = allSuppReturns.filter(r => inRange(r.date));

            const periodLabel = (!fDate && !tDate)
                ? 'Toàn bộ lịch sử giao dịch'
                : `Từ ngày ${fDate ? formatDate(fDate) : 'đầu'} đến ngày ${tDate ? formatDate(tDate) : 'nay'}`;

            // Tổng hợp số liệu trong kỳ lọc
            const periodBought = custOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
            const periodCustPaidOrders = custOrders.reduce((s, o) => s + Math.min(Number(o.total) || 0, Math.max(0, Number(o.paidAmount) || 0)), 0);
            const periodCustDebt = Math.max(0, periodBought - periodCustPaidOrders);
            const periodCustRetVal = custReturns.reduce((s, r) => s + Math.max(0, Number(r.totalReturnValue || r.returnValue) || (r.returnedItems || []).reduce((ss, ri) => ss + Math.max(0, (Number(ri.soldPrice || ri.price) || 0) - (Number(ri.fee) || 0)), 0)), 0);

            const periodSupplied = batches.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);
            const periodSuppPaidBatches = batches.reduce((s, b) => s + (Number(b.paidAmount) || 0), 0);
            const periodSuppDebt = Math.max(0, periodSupplied - periodSuppPaidBatches);
            const periodSuppRetVal = suppReturns.reduce((s, r) => s + (Number(r.totalAmount) || 0), 0);

            const filterBarHtml = `
                <div class="no-print mb-3 p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div class="flex flex-wrap items-center gap-2">
                        <span class="font-extrabold text-indigo-950"><i class="fa-regular fa-calendar-days mr-1 text-indigo-600"></i>Lọc khoảng thời gian in:</span>
                        <label class="inline-flex items-center gap-1">
                            <span class="text-slate-600 font-semibold">Từ:</span>
                            <input id="debt-stmt-from-date" type="date" value="${fDate}" class="px-2 py-1 rounded-lg border border-indigo-300 bg-white font-bold text-slate-800">
                        </label>
                        <label class="inline-flex items-center gap-1">
                            <span class="text-slate-600 font-semibold">Đến:</span>
                            <input id="debt-stmt-to-date" type="date" value="${tDate}" class="px-2 py-1 rounded-lg border border-indigo-300 bg-white font-bold text-slate-800">
                        </label>
                        <button type="button" onclick="printPartnerDebtStatement('${p.id}', document.getElementById('debt-stmt-from-date').value, document.getElementById('debt-stmt-to-date').value)" class="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold">Lọc & Xem Trước</button>
                        <button type="button" onclick="printPartnerDebtStatement('${p.id}', '', '')" class="px-2.5 py-1 rounded-lg bg-white border border-indigo-300 hover:bg-indigo-100 text-indigo-900 font-bold">Toàn bộ lịch sử</button>
                    </div>
                </div>
            `;

            const renderOrderDetailRows = () => custOrders.map(o => {
                const oDebt = Math.max(0, (Number(o.total) || 0) - (Number(o.paidAmount) || 0));
                const oRets = allCustReturns.filter(r => r.sourceOrderId === o.id);
                const gMap = new Map();
                (o.items || []).forEach(oi => {
                    const k = `${(oi.name || '').trim()}|${Number(oi.price) || 0}|${oi.note || ''}`;
                    if (!gMap.has(k)) gMap.set(k, { name: oi.name, unitPrice: Number(oi.price) || 0, qty: 0, note: oi.note || '' });
                    gMap.get(k).qty += 1;
                });
                const gLines = Array.from(gMap.values());
                const itemsDetailHtml = gLines.length > 0
                    ? gLines.map(g => `
                        <div class="py-0.5 leading-snug">
                            • <strong>${g.name}</strong> — SL: <strong>${g.qty}</strong> × ${formatDots(g.unitPrice)} đ = <strong class="text-slate-900">${formatDots(g.qty * g.unitPrice)} đ</strong>${g.note ? ` <span class="text-slate-500 italic">(${g.note})</span>` : ''}
                        </div>
                    `).join('')
                    : (oRets.length > 0
                        ? oRets.map(r => `<div class="text-amber-800 italic">Đã hoàn trả toàn bộ theo phiếu <strong>${r.id}</strong> (${formatDate(r.date)})</div>`).join('')
                        : '<span class="text-slate-400">—</span>');

                return `
                    <tr class="align-top">
                        <td class="border border-slate-400 p-2 whitespace-nowrap">
                            <div class="font-mono-code font-extrabold text-blue-800">${o.id}</div>
                            <div class="text-[10px] text-slate-600">${o.timeStr ? o.timeStr + ' • ' : ''}${formatDate(o.date)}</div>
                        </td>
                        <td class="border border-slate-400 p-2 text-[11px]">${itemsDetailHtml}</td>
                        <td class="border border-slate-400 p-2 text-right font-bold whitespace-nowrap">${formatDots(o.total)} đ</td>
                        <td class="border border-slate-400 p-2 text-right text-emerald-700 font-semibold whitespace-nowrap">${formatDots(o.paidAmount || 0)} đ</td>
                        <td class="border border-slate-400 p-2 text-right font-extrabold whitespace-nowrap ${oDebt > 0 ? 'text-rose-600' : 'text-emerald-700'}">${oDebt > 0 ? formatDots(oDebt) + ' đ' : '0 đ'}</td>
                    </tr>
                `;
            }).join('');

            const renderBatchDetailRows = () => batches.map(b => {
                const gMap = new Map();
                (b.items || []).forEach(it => {
                    const k = `${(it.name || '').trim()}|${Number(it.importPrice) || 0}`;
                    if (!gMap.has(k)) gMap.set(k, { name: it.name, unitPrice: Math.max(0, Number(it.importPrice) || 0), qty: 0 });
                    gMap.get(k).qty += 1;
                });
                const gRows = Array.from(gMap.values());
                if (gRows.length === 0) gRows.push({ name: '—', unitPrice: 0, qty: 0 });
                const rs = gRows.length;
                return gRows.map((g, idx) => `
                    <tr class="align-middle ${idx === 0 ? 'border-t-2 border-slate-500' : ''}">
                        ${idx === 0 ? `<td rowspan="${rs}" class="border border-slate-400 p-1.5 align-top whitespace-nowrap bg-slate-50/60">
                            <div class="font-mono-code font-extrabold text-amber-800">${b.batchCode}</div>
                            <div class="text-[10px] text-slate-600">${formatDate(b.supplierInvoiceDate)}</div>
                        </td>` : ''}
                        <td class="border border-slate-400 p-1.5 text-[11px] font-medium">${g.name}</td>
                        <td class="border border-slate-400 p-1.5 text-center font-bold whitespace-nowrap">${g.qty}</td>
                        <td class="border border-slate-400 p-1.5 text-right whitespace-nowrap">${formatDots(g.unitPrice)} đ</td>
                        <td class="border border-slate-400 p-1.5 text-right font-semibold whitespace-nowrap">${formatDots(g.qty * g.unitPrice)} đ</td>
                        ${idx === 0 ? `<td rowspan="${rs}" class="border border-slate-400 p-1.5 align-top text-right font-bold whitespace-nowrap bg-slate-50/60">${formatDots(b.totalAmount)} đ</td>` : ''}
                        ${idx === 0 ? `<td rowspan="${rs}" class="border border-slate-400 p-1.5 align-top text-right text-emerald-700 font-semibold whitespace-nowrap bg-slate-50/60">${formatDots(b.paidAmount)} đ</td>` : ''}
                        ${idx === 0 ? `<td rowspan="${rs}" class="border border-slate-400 p-1.5 align-top text-right font-extrabold whitespace-nowrap bg-slate-50/60 ${b.debtAmount > 0 ? 'text-rose-600' : 'text-emerald-700'}">${b.debtAmount > 0 ? formatDots(b.debtAmount) + ' đ' : '0 đ'}</td>` : ''}
                    </tr>
                `).join('');
            }).join('');

            const html = `
                <div class="p-4 sm:p-5 max-w-4xl mx-auto text-slate-900 text-xs space-y-4">
                    ${filterBarHtml}
                    <div class="flex justify-between items-start border-b-2 border-slate-900 pb-3">
                        <div>
                            <div class="text-base font-black uppercase text-red-700">${COMPANY_INFO.fullName}</div>
                            <div class="text-[11px] text-slate-700">MST: ${COMPANY_INFO.taxCode} • Hàm Rồng, TP. Thanh Hóa • ${COMPANY_INFO.bankName}: ${COMPANY_INFO.bankAccount}</div>
                        </div>
                        <div class="text-right">
                            <div class="text-base font-black uppercase">BẢNG ĐỐI CHIẾU CÔNG NỢ CHI TIẾT</div>
                            <div class="text-[11px]">Kỳ đối chiếu: <strong>${periodLabel}</strong></div>
                            <div class="text-[10px] text-slate-600">Ngày in: <strong>${formatDate(getTodayStr())}</strong></div>
                        </div>
                    </div>

                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-300 grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                            <div>Đối tác: <strong class="text-sm">${p.name}</strong></div>
                            <div>SĐT: <strong>${p.phone || '—'}</strong> • MST: <strong>${p.tax || '—'}</strong></div>
                            <div>Địa chỉ: ${p.address || '—'}</div>
                        </div>
                        <div class="text-right space-y-0.5">
                            <div>Tổng KH đang nợ LCL (hiện tại): <strong class="text-blue-700">${formatVND(stAll.receivableDebt)}</strong></div>
                            <div>Tổng LCL đang nợ NCC (hiện tại): <strong class="text-rose-600">${formatVND(stAll.payableDebt)}</strong></div>
                            <div class="pt-1 border-t border-slate-300 font-black">
                                Số dư cuối kỳ: ${stAll.netBalance >= 0 ? 'Đối tác nợ LCL ' + formatVND(stAll.netBalance) : 'LCL nợ đối tác ' + formatVND(Math.abs(stAll.netBalance))}
                            </div>
                        </div>
                    </div>

                    ${custOrders.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1 text-blue-900">I. Chi Tiết Lịch Sử Mua Hàng / Xuất Bán Cho Khách Hàng (${custOrders.length} đơn)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-slate-200 text-slate-900">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-left w-28">Mã Đơn / Ngày Giờ</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Chi Tiết Sản Phẩm (Tên • SL • Đơn Giá • Thành Tiền)</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-24">Tổng Đơn</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-24">Đã Thanh Toán</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-24">Còn Nợ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${renderOrderDetailRows()}
                                    <tr class="bg-slate-100 font-extrabold">
                                        <td colspan="2" class="border border-slate-400 p-2 text-right">CỘNG MUA HÀNG TRONG KỲ:</td>
                                        <td class="border border-slate-400 p-2 text-right whitespace-nowrap">${formatDots(periodBought)} đ</td>
                                        <td class="border border-slate-400 p-2 text-right text-emerald-700 whitespace-nowrap">${formatDots(periodCustPaidOrders)} đ</td>
                                        <td class="border border-slate-400 p-2 text-right text-rose-600 whitespace-nowrap">${formatDots(periodCustDebt)} đ</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    ${custPays.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1 text-emerald-900">II. Lịch Sử Các Lần Khách Hàng Thanh Toán / Trả Nợ (${custPays.length} lần)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-emerald-50">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-center w-28">Ngày / Giờ Thu</th>
                                        <th class="border border-slate-400 p-1.5 text-left w-36">Mã Phiếu / Đơn Áp Dụng</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Ghi Chú Thanh Toán</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-28">Số Tiền Đã Thu</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${custPays.map(cp => `
                                        <tr>
                                            <td class="border border-slate-400 p-1.5 text-center whitespace-nowrap">${cp.timeStr ? cp.timeStr + ' ' : ''}${formatDate(cp.date)}</td>
                                            <td class="border border-slate-400 p-1.5 font-mono-code">${cp.id}${(cp.orderIds || []).length ? `<div class="text-[10px] text-slate-600">${cp.orderIds.join(', ')}</div>` : ''}</td>
                                            <td class="border border-slate-400 p-1.5">${cp.note || '—'}</td>
                                            <td class="border border-slate-400 p-1.5 text-right font-bold text-emerald-700 whitespace-nowrap">${formatDots(cp.amount)} đ</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    ${custReturns.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1 text-amber-900">III. Lịch Sử Khách Hàng Đổi / Trả Lại Sản Phẩm (${custReturns.length} phiếu)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-amber-50">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-left w-28">Mã Phiếu / Ngày</th>
                                        <th class="border border-slate-400 p-1.5 text-left w-24">Đơn Gốc</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Chi Tiết Sản Phẩm Trả Lại / Thu Cũ</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-28">Giá Trị Trả Lại</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${custReturns.map(r => {
                                        const rVal = (r.returnedItems || []).reduce((ss, ri) => ss + Math.max(0, (Number(ri.soldPrice || ri.price) || 0) - (Number(ri.fee) || 0)), 0);
                                        const detailHtml = (r.returnedItems || []).map(ri => `<div>• <strong>${ri.name}</strong> — Giá bán: ${formatDots(ri.soldPrice || ri.price || 0)} đ${Number(ri.fee) > 0 ? ` (Khấu hao -${formatDots(ri.fee)} đ)` : ''}</div>`).join('')
                                            + (r.tradeInItems || []).map(ti => `<div>• [Thu cũ] <strong>${ti.name}</strong> — ${formatDots(ti.price || 0)} đ</div>`).join('');
                                        return `
                                            <tr class="align-top">
                                                <td class="border border-slate-400 p-1.5 whitespace-nowrap">
                                                    <div class="font-mono-code font-bold text-indigo-800">${r.id}</div>
                                                    <div class="text-[10px] text-slate-600">${r.timeStr ? r.timeStr + ' ' : ''}${formatDate(r.date)}</div>
                                                </td>
                                                <td class="border border-slate-400 p-1.5 font-mono-code text-blue-800">${r.sourceOrderId || '—'}</td>
                                                <td class="border border-slate-400 p-1.5 text-[11px]">${detailHtml || '—'}${r.reason ? `<div class="text-[10px] italic text-slate-600">Lý do: ${r.reason}</div>` : ''}</td>
                                                <td class="border border-slate-400 p-1.5 text-right font-bold text-amber-800 whitespace-nowrap">-${formatDots(rVal)} đ</td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    ${batches.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1 text-amber-900">IV. Chi Tiết Các Phiếu Nhập Hàng Từ NCC (${batches.length} phiếu)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-slate-200 text-slate-900">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-left w-24">Số Phiếu / Ngày</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Tên Sản Phẩm</th>
                                        <th class="border border-slate-400 p-1.5 text-center w-10">SL</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-20">Đơn Giá</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-20">Thành Tiền</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-22">Giá Trị Phiếu</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-20">Đã Trả NCC</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-22">Còn Nợ NCC</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${renderBatchDetailRows()}
                                    <tr class="bg-slate-100 font-extrabold">
                                        <td colspan="5" class="border border-slate-400 p-2 text-right">CỘNG NHẬP HÀNG TRONG KỲ:</td>
                                        <td class="border border-slate-400 p-2 text-right whitespace-nowrap">${formatDots(periodSupplied)} đ</td>
                                        <td class="border border-slate-400 p-2 text-right text-emerald-700 whitespace-nowrap">${formatDots(periodSuppPaidBatches)} đ</td>
                                        <td class="border border-slate-400 p-2 text-right text-rose-600 whitespace-nowrap">${formatDots(periodSuppDebt)} đ</td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    ${suppPays.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1">V. Lịch Sử Thanh Toán Cho NCC (${suppPays.length} lần)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-slate-100">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-center w-28">Ngày / Giờ Trả</th>
                                        <th class="border border-slate-400 p-1.5 text-left w-36">Phiếu Áp Dụng</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Ghi Chú</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-28">Số Tiền Trả</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${suppPays.map(pay => `
                                        <tr>
                                            <td class="border border-slate-400 p-1.5 text-center whitespace-nowrap">${pay.timeStr ? pay.timeStr + ' ' : ''}${formatDate(pay.date)}</td>
                                            <td class="border border-slate-400 p-1.5 font-mono-code">${(pay.batchCodes || []).join(', ') || 'Tổng nợ'}</td>
                                            <td class="border border-slate-400 p-1.5">${pay.note || '—'}</td>
                                            <td class="border border-slate-400 p-1.5 text-right font-bold whitespace-nowrap">${formatDots(pay.amount)} đ</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    ${suppReturns.length > 0 ? `
                        <div>
                            <div class="font-extrabold uppercase mb-1 text-amber-900">VI. Lịch Sử Trả Hàng Cho NCC (${suppReturns.length} phiếu)</div>
                            <table class="w-full border-collapse border border-slate-400 text-xs">
                                <thead class="bg-amber-50">
                                    <tr>
                                        <th class="border border-slate-400 p-1.5 text-left w-28">Mã Phiếu / Ngày</th>
                                        <th class="border border-slate-400 p-1.5 text-left">Chi Tiết Sản Phẩm Đã Trả NCC</th>
                                        <th class="border border-slate-400 p-1.5 text-right w-28">Giá Trị Trừ Nợ</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${suppReturns.map(sr => `
                                        <tr class="align-top">
                                            <td class="border border-slate-400 p-1.5 whitespace-nowrap">
                                                <div class="font-mono-code font-bold text-amber-800">${sr.code}</div>
                                                <div class="text-[10px] text-slate-600">${formatDate(sr.date)}</div>
                                            </td>
                                            <td class="border border-slate-400 p-1.5 text-[11px]">
                                                ${(sr.items || []).map(si => `<div>• <strong>${si.name}</strong> — SL: ${si.qty || 1} × ${formatDots(si.returnPrice || si.importPrice || 0)} đ</div>`).join('')}
                                                ${sr.reason ? `<div class="text-[10px] italic text-slate-600">Lý do: ${sr.reason}</div>` : ''}
                                            </td>
                                            <td class="border border-slate-400 p-1.5 text-right font-bold text-emerald-700 whitespace-nowrap">${formatDots(sr.totalAmount)} đ</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    ` : ''}

                    <div class="p-3.5 rounded-xl bg-slate-100 border-2 border-slate-400 space-y-1.5 text-xs">
                        <div class="flex flex-wrap justify-between gap-2 font-bold">
                            <span>Tổng cộng phát sinh đã mua / nhập (toàn bộ): <strong>${formatDots(Math.max(stAll.totalBought, stAll.totalSupplied))} đ</strong></span>
                            <span>Tổng đã thanh toán: <strong class="text-emerald-700">${formatDots(Math.max(stAll.totalPaidByCust, stAll.totalPaidToSupp))} đ</strong></span>
                        </div>
                        <div class="flex flex-wrap justify-between items-center gap-2 pt-1.5 border-t border-slate-300 text-sm font-black">
                            <span>TỔNG CÔNG NỢ CÒN LẠI CẦN THANH TOÁN:</span>
                            <span class="${stAll.netBalance >= 0 ? 'text-blue-700' : 'text-rose-700'}">
                                ${stAll.netBalance >= 0
                                    ? `Đối tác còn nợ LCL: ${formatDots(stAll.netBalance)} đ`
                                    : `LCL còn nợ Đối tác: ${formatDots(Math.abs(stAll.netBalance))} đ`}
                            </span>
                        </div>
                        <div class="italic text-slate-700">
                            Bằng chữ: <strong>${numberToVietnameseWords(Math.abs(stAll.netBalance))}</strong>
                        </div>
                    </div>

                    <div class="grid grid-cols-2 gap-8 pt-6 text-center font-bold">
                        <div>ĐẠI DIỆN ĐỐI TÁC<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
                        <div>ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, đóng dấu)</span></div>
                    </div>
                </div>
            `;
            showManagedPrintPreview({
                type: 'STANDARD',
                supportsThermal: false,
                title: `Bảng Đối Chiếu Công Nợ A4 — ${p.name}`,
                standardHtml: html
            });
        }

        function openCustomerDebtModal(partnerId) {
            window._activeCustomerDebtPartnerId = partnerId;
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            selectedSupplierDebtBatches.clear();
            window._currentSuppPayMode = 'BATCH';

            const st = getPartnerLedgerStats(p);
            document.getElementById('debt-modal-name').innerHTML = `${p.name} ${p.role === 'BOTH' ? '<span class="ml-1.5 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px]">Đối tác 2 chiều (KH & NCC)</span>' : ''}`;
            document.getElementById('debt-modal-meta').textContent = `SĐT: ${p.phone || '—'} • Địa chỉ: ${p.address || '—'} ${p.tax ? '• MST: ' + p.tax : ''}`;

            const custOrders = appState.orders.filter(o => o.customerId === p.id);
            const importBatches = buildSupplierImportBatches(p.id);
            const paymentHistory = (appState.supplierPayments || []).filter(x => x.supplierId === p.id);
            const custPaymentHistory = (appState.customerPayments || []).filter(x => x.customerId === p.id);

            let html = `
                <div class="flex flex-wrap items-center justify-between gap-2 pb-1">
                    <span class="text-[11px] font-bold text-slate-500">Sổ chi tiết công nợ & thanh toán đối soát</span>
                    <div class="flex flex-wrap items-center gap-1.5">
                        <button type="button" onclick="openCustomerModal('${p.id}')" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[11px] shadow-2xs">
                            <i class="fa-solid fa-user-pen mr-1"></i> Sửa Thông Tin
                        </button>
                        <button type="button" onclick="toggleOpeningDebtEditorBox()" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] shadow-2xs">
                            <i class="fa-solid fa-pen-to-square mr-1"></i> Nhập / Sửa Dư Nợ Đầu Kỳ
                        </button>
                        <button type="button" onclick="printPartnerDebtStatement('${p.id}')" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]">
                            <i class="fa-solid fa-print mr-1"></i> In Bảng Đối Chiếu Công Nợ A4
                        </button>
                    </div>
                </div>

                <!-- Khung nhập/chỉnh sửa trực tiếp Dư nợ đầu kỳ (v87: Mặc định khóa 🔒 bảo vệ Admin) -->
                <div id="opening-debt-editor-box" class="hidden p-3.5 rounded-2xl bg-indigo-50/90 border border-indigo-200 space-y-2.5">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                        <span class="font-extrabold text-indigo-950 text-xs"><i class="fa-solid fa-lock text-amber-600 mr-1"></i>Chốt Số Dư Công Nợ Đầu Kỳ (Đã Khóa Bảo Vệ):</span>
                        <span class="text-[10px] text-indigo-700 font-semibold">Chỉ Admin mới được mở khóa sửa • Bắt buộc nhập lý do</span>
                    </div>
                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                        <div class="sm:col-span-3">
                            <label class="block text-[10px] font-bold text-blue-900 uppercase mb-1">KH Nợ LCL Đầu Kỳ (₫)</label>
                            <input id="direct-open-recv-input" type="text" readonly value="${formatDots(st.openingReceivable)}" oninput="formatMoneyInput(this)" class="w-full px-3 py-1.5 rounded-xl border border-blue-200 bg-slate-100 font-extrabold text-blue-700 text-right cursor-not-allowed">
                        </div>
                        <div class="sm:col-span-3">
                            <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">LCL Nợ NCC Đầu Kỳ (₫)</label>
                            <input id="direct-open-pay-input" type="text" readonly value="${formatDots(st.openingPayable)}" oninput="formatMoneyInput(this)" class="w-full px-3 py-1.5 rounded-xl border border-amber-200 bg-slate-100 font-extrabold text-rose-600 text-right cursor-not-allowed">
                        </div>
                        <div class="sm:col-span-3">
                            <label class="block text-[10px] font-bold text-slate-700 uppercase mb-1">Lý do điều chỉnh</label>
                            <input id="direct-open-reason-input" type="text" disabled placeholder="VD: Chốt biên bản đối chiếu..." class="w-full px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-100 text-[11px] font-semibold">
                        </div>
                        <div class="sm:col-span-3">
                            <button id="btn-unlock-open-debt" type="button" onclick="unlockOpeningDebtEditor()" class="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold text-[11px] shadow-xs">
                                <i class="fa-solid fa-lock-open mr-1"></i> Mở Khóa Sửa (Admin)
                            </button>
                            <button id="btn-save-open-debt" type="button" onclick="saveDirectOpeningDebtGuarded('${p.id}', ${st.openingReceivable || 0}, ${st.openingPayable || 0})" class="hidden w-full py-2 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-[11px] shadow-xs">
                                <i class="fa-solid fa-floppy-disk mr-1"></i> Xác Nhận Lưu
                            </button>
                        </div>
                    </div>
                </div>

                ${(() => {
                    const showCustSide = (p.role === 'CUSTOMER' || p.role === 'BOTH' || st.orderCount > 0 || st.receivableDebt > 0);
                    const showSuppSide = (p.role === 'SUPPLIER' || p.role === 'BOTH' || st.suppliedCount > 0 || st.payableDebt > 0);
                    const isTwoWay = showCustSide && showSuppSide;
                    return `
                        <div class="grid grid-cols-1 ${isTwoWay ? 'sm:grid-cols-3' : 'sm:grid-cols-1'} gap-3">
                            ${showCustSide ? `
                                <div class="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                                    <div class="text-[11px] font-bold text-blue-800">Khách Đang Nợ LCL (Phải Thu)</div>
                                    <div class="text-base font-extrabold text-blue-900 mt-1">${formatVND(st.receivableDebt)}</div>
                                    <div class="text-[10px] text-blue-700 mt-0.5">Tổng mua: ${formatVND(st.totalBought)} • Đã thu: ${formatVND(st.totalPaidByCust)}</div>
                                </div>
                            ` : ''}
                            ${showSuppSide ? `
                                <div class="p-3.5 rounded-xl bg-amber-50 border border-amber-200">
                                    <div class="text-[11px] font-bold text-amber-800">LCL Đang Nợ NCC (Phải Trả)</div>
                                    <div class="text-base font-extrabold text-amber-900 mt-1">${formatSensitiveVND(st.payableDebt)}</div>
                                    <div class="text-[10px] text-amber-700 mt-0.5">Đầu kỳ: ${formatSensitiveVND(st.openingPayable)} • Nhập mới: ${formatSensitiveVND(st.itemsSupplied || (st.totalSupplied - st.openingPayable))} • Đã trả: ${formatSensitiveVND(st.totalPaidToSupp)}${(st.returnedToSuppTotal || 0) > 0 ? ` • Trả hàng: -${formatSensitiveVND(st.returnedToSuppTotal)}` : ''}</div>
                                </div>
                            ` : ''}
                            ${isTwoWay ? `
                                <div class="p-3.5 rounded-xl bg-slate-100 border border-slate-300">
                                    <div class="text-[11px] font-bold text-slate-700">Số Dư Đối Chiếu 2 Chiều</div>
                                    <div class="text-base font-extrabold ${st.netBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'} mt-1">
                                        ${st.netBalance > 0 ? 'Đối tác nợ LCL: ' + formatVND(st.netBalance) : st.netBalance < 0 ? 'LCL nợ đối tác: ' + formatSensitiveVND(Math.abs(st.netBalance)) : 'Cân bằng (0 ₫)'}
                                    </div>
                                    ${(st.receivableDebt > 0 && st.payableDebt > 0) ? `<button onclick="offsetTwoWayPartnerDebt('${p.id}')" class="mt-1.5 px-2.5 py-1 rounded-lg bg-purple-600 text-white font-bold text-[10px]">Bù Trừ Công Nợ Ngang</button>` : ''}
                                </div>
                            ` : ''}
                        </div>
                    `;
                })()}
            `;

            if (st.receivableDebt > 0) {
                html += `
                    <div class="p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 space-y-2">
                        <div class="font-extrabold text-emerald-950"><i class="fa-solid fa-hand-holding-dollar mr-1.5 text-emerald-700"></i>Thu Tiền Nợ Từ Khách Hàng ${p.name}:</div>
                        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div class="sm:col-span-4">
                                <label class="block text-[10px] font-bold text-emerald-900 uppercase mb-1">Số tiền thu đợt này (₫)</label>
                                <input id="collect-cust-debt-amount" type="text" value="${formatDots(st.receivableDebt)}" oninput="formatMoneyInput(this)" class="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white font-extrabold text-emerald-700 text-right">
                            </div>
                            <div class="sm:col-span-3">
                                <label class="block text-[10px] font-bold text-emerald-900 uppercase mb-1">Ngày thu tiền</label>
                                <input id="collect-cust-debt-date" type="date" value="${getTodayStr()}" class="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white font-semibold">
                            </div>
                            <div class="sm:col-span-5">
                                <label class="block text-[10px] font-bold text-emerald-900 uppercase mb-1">Ghi chú thu nợ (Lưu lịch sử)</label>
                                <input id="collect-cust-debt-note" type="text" placeholder="VD: Khách CK MB Bank, tiền mặt..." class="w-full px-2.5 py-1.5 rounded-xl border border-emerald-300 bg-white">
                            </div>
                        </div>
                        <div class="flex justify-end">
                            <button onclick="collectCustomerDebt('${p.id}')" class="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold">Xác Nhận Thu Nợ & Lưu Lịch Sử</button>
                        </div>
                    </div>
                `;
            }

            if (st.payableDebt > 0 && isAdminUser()) {
                html += `
                    <div class="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300 space-y-2.5">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <span class="font-extrabold text-amber-950"><i class="fa-solid fa-money-check-dollar mr-1.5 text-amber-700"></i>Thanh Toán Công Nợ NCC ${p.name}:</span>
                            <span id="supp-selected-batch-summary" class="text-[11px] text-amber-800 font-semibold">Tích chọn phiếu nợ bên dưới để tự cộng tiền, hoặc nhập số tiền bất kỳ / bấm "Trả hết".</span>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            <div class="sm:col-span-3">
                                <div class="flex items-center justify-between mb-1">
                                    <label class="text-[10px] font-bold text-amber-900 uppercase">Số tiền trả (₫)</label>
                                    <button type="button" onclick="setSupplierPayMode('${p.id}', 'CUSTOM'); fillFullSupplierDebtToInput('${p.id}')" class="text-[10px] font-extrabold text-rose-700 hover:underline">Trả hết</button>
                                </div>
                                <input id="supp-pay-amount-input" type="text" value="0" oninput="formatMoneyInput(this)" class="w-full px-2.5 py-1.5 rounded-xl border border-amber-400 bg-white font-extrabold text-rose-700 text-right">
                            </div>
                            <div class="sm:col-span-2">
                                <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Ngày trả</label>
                                <input id="supp-pay-date-input" type="date" value="${getTodayStr()}" class="w-full px-2 py-1.5 rounded-xl border border-amber-300 bg-white font-semibold">
                            </div>
                            <div class="sm:col-span-3">
                                <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Hình thức</label>
                                <select id="supp-pay-method-input" class="w-full px-2 py-1.5 rounded-xl border border-amber-300 bg-white font-semibold">
                                    <option value="Chuyển khoản NH">Chuyển khoản NH</option>
                                    <option value="Tiền mặt">Tiền mặt tại quầy</option>
                                    <option value="Bù trừ công nợ">Bù trừ công nợ</option>
                                </select>
                            </div>
                            <div class="sm:col-span-4">
                                <label class="block text-[10px] font-bold text-amber-900 uppercase mb-1">Ghi chú thanh toán</label>
                                <input id="supp-pay-note-input" type="text" placeholder="VD: CK MB Bank đợt 1..." class="w-full px-2.5 py-1.5 rounded-xl border border-amber-300 bg-white">
                            </div>
                        </div>

                        <div class="flex justify-end">
                            <button type="button" onclick="executeSupplierDebtPayment('${p.id}')" class="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-extrabold shadow-xs">
                                <i class="fa-solid fa-check mr-1"></i> Xác Nhận Thanh Toán & Lưu Lịch Sử
                            </button>
                        </div>
                    </div>
                `;
            }

            if (importBatches.length > 0 || paymentHistory.length > 0) {
                html += `
                    <div class="space-y-2">
                        ${(() => {
                            const ledgerRows = [];
                            const openBal = Math.max(0, Number(st.openingPayable) || 0);
                            importBatches.forEach(b => {
                                ledgerRows.push({
                                    date: b.supplierInvoiceDate || b.importDate || '',
                                    sortKey: (b.supplierInvoiceDate || b.importDate || '') + '_1_' + b.batchCode,
                                    code: b.batchCode,
                                    type: 'IMPORT',
                                    desc: `Nhập hàng (${b.distinctModels} mã • ${b.totalQty} SP)`,
                                    debtIn: Number(b.totalAmount) || 0,
                                    paidOut: 0
                                });
                            });
                            paymentHistory.forEach(sp => {
                                ledgerRows.push({
                                    date: sp.date || '',
                                    sortKey: (sp.date || '') + '_2_' + (sp.id || ''),
                                    code: sp.id || 'TTNCC',
                                    type: 'PAY',
                                    desc: sp.note || sp.method || 'Thanh toán công nợ NCC',
                                    debtIn: 0,
                                    paidOut: Number(sp.amount) || 0
                                });
                            });
                            (appState.supplierReturns || []).filter(r => r.supplierId === p.id).forEach(r => {
                                const rAmt = Number(r.totalAmount || r.refundAmount || 0);
                                if (rAmt > 0) {
                                    ledgerRows.push({
                                        date: r.date || '',
                                        sortKey: (r.date || '') + '_3_' + (r.id || ''),
                                        code: r.code || r.id || 'TH-NCC',
                                        type: 'RETURN',
                                        desc: `Trả hàng NCC (trừ công nợ)`,
                                        debtIn: 0,
                                        paidOut: rAmt
                                    });
                                }
                            });
                            ledgerRows.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
                            let runBal = openBal;
                            const computedRows = ledgerRows.map(r => {
                                runBal = runBal + r.debtIn - r.paidOut;
                                return { ...r, balanceAfter: runBal };
                            });
                            return `
                            <div class="mb-4 space-y-1.5">
                                <div class="flex flex-wrap items-center justify-between gap-2">
                                    <h4 class="font-extrabold text-slate-900">📘 Sổ Chi Tiết Công Nợ Lũy Kế (Đối chiếu 1–1 theo ngày)</h4>
                                    <span class="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">Giữ nguyên Dư nợ đầu kỳ • Không tự gạch phiếu cũ</span>
                                </div>
                                <div class="overflow-x-auto border border-amber-300 rounded-xl bg-white">
                                    <table class="w-full text-left border-collapse text-xs">
                                        <thead class="bg-amber-50 border-b border-amber-200 text-[10px] uppercase text-amber-900">
                                            <tr>
                                                <th class="py-2 px-3">Ngày</th>
                                                <th class="py-2 px-3">Mã Phiếu</th>
                                                <th class="py-2 px-3">Nội Dung</th>
                                                <th class="py-2 px-3 text-right">Phát Sinh Nợ (+)</th>
                                                <th class="py-2 px-3 text-right">Thanh Toán / Trả (-)</th>
                                                <th class="py-2 px-3 text-right">Tồn Nợ Sau Phiếu</th>
                                            </tr>
                                        </thead>
                                        <tbody class="divide-y divide-slate-100">
                                            <tr class="bg-slate-50 font-bold text-slate-800">
                                                <td class="py-1.5 px-3">—</td>
                                                <td class="py-1.5 px-3 font-mono-code">ĐẦU KỲ</td>
                                                <td class="py-1.5 px-3">Số dư nợ đầu kỳ (cố định, không bị xóa khi trả tiền)</td>
                                                <td class="py-1.5 px-3 text-right">—</td>
                                                <td class="py-1.5 px-3 text-right">—</td>
                                                <td class="py-1.5 px-3 text-right font-extrabold text-amber-900">${formatSensitiveVND(openBal)}</td>
                                            </tr>
                                            ${computedRows.map(r => `
                                                <tr class="hover:bg-amber-50/40">
                                                    <td class="py-1.5 px-3 whitespace-nowrap font-semibold text-slate-700">${formatDate(r.date)}</td>
                                                    <td class="py-1.5 px-3 whitespace-nowrap font-mono-code font-bold ${r.type === 'IMPORT' ? 'text-indigo-700' : r.type === 'PAY' ? 'text-emerald-700' : 'text-amber-700'}">${r.code}</td>
                                                    <td class="py-1.5 px-3 text-slate-700">${r.desc}</td>
                                                    <td class="py-1.5 px-3 text-right whitespace-nowrap font-bold text-rose-600">${r.debtIn > 0 ? formatSensitiveVND(r.debtIn) : '—'}</td>
                                                    <td class="py-1.5 px-3 text-right whitespace-nowrap font-bold text-emerald-700">${r.paidOut > 0 ? formatSensitiveVND(r.paidOut) : '—'}</td>
                                                    <td class="py-1.5 px-3 text-right whitespace-nowrap font-extrabold text-slate-900">${formatSensitiveVND(r.balanceAfter)}</td>
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                            `;
                        })()}
                        <div class="flex flex-wrap items-center justify-between gap-2">
                            <div class="w-full flex flex-wrap items-center justify-between gap-2 mb-1.5 pb-1.5 border-b border-slate-200">
                                <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                                    <span class="font-bold text-slate-600"><i class="fa-solid fa-calendar-days text-amber-600 mr-1"></i>Lọc ngày HĐ:</span>
                                    <input id="ncc-batch-filter-date" type="date" onchange="filterNccBatchesByTime('DATE')" class="px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold">
                                    <span class="font-bold text-slate-600 ml-1">Lọc tháng:</span>
                                    <input id="ncc-batch-filter-month" type="month" onchange="filterNccBatchesByTime('MONTH')" class="px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold">
                                    <button type="button" onclick="document.getElementById('ncc-batch-filter-date').value=''; document.getElementById('ncc-batch-filter-month').value=''; filterNccBatchesByTime('ALL');" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold">Tất cả</button>
                                    <span id="ncc-batch-filter-info" class="text-amber-700 font-bold ml-1"></span>
                                </div>
                            </div>
                            <h4 class="font-extrabold text-slate-800">A. Danh Sách Phiếu Nhập Hàng Từ NCC (${importBatches.length} phiếu • ${st.suppliedCount} sản phẩm)</h4>
                            <span class="text-[11px] text-slate-500">Bấm vào mã phiếu để xem chi tiết gộp gọn sản phẩm</span>
                        </div>
                        <div class="overflow-x-auto border border-slate-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                    <tr>
                                        <th class="py-2 px-2.5 w-9 text-center">Chọn</th>
                                        <th class="py-2 px-3">Số Phiếu / HĐ NCC</th>
                                        <th class="py-2 px-3">Ngày HĐ NCC</th>
                                        <th class="py-2 px-3 text-center">Số Lượng</th>
                                        <th class="py-2 px-3 text-right">Tổng Tiền Phiếu</th>
                                        <th class="py-2 px-3 text-right">Đã Trả</th>
                                        <th class="py-2 px-3 text-right">Còn Nợ</th>
                                        <th class="py-2 px-2.5 text-center w-24">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100">
                                    ${importBatches.map(b => `
                                        <tr class="hover:bg-amber-50/40">
                                            <td class="py-2 px-2.5 text-center">
                                                <input type="checkbox" ${b.debtAmount > 0 ? '' : 'disabled'} onchange="toggleSupplierDebtBatchCheck('${p.id}', '${b.batchCode.replace(/'/g, "\'")}', this.checked)" class="w-4 h-4 accent-amber-600 cursor-pointer disabled:opacity-30">
                                            </td>
                                            <td class="py-2 px-3">
                                                <button type="button" onclick="openImportBatchDetailModal('${p.id}', '${b.batchCode.replace(/'/g, "\'")}')" class="font-mono-code font-extrabold text-indigo-700 hover:underline text-left">
                                                    ${b.batchCode} <i class="fa-solid fa-up-right-from-square text-[9px] ml-1"></i>
                                                </button>
                                                <div class="text-[10px] text-slate-400">Nhập kho: ${formatDate(b.importDate)}</div>
                                            </td>
                                            <td class="py-2 px-3 font-semibold text-slate-700">${formatDate(b.supplierInvoiceDate)}</td>
                                            <td class="py-2 px-3 text-center">
                                                <span class="font-bold text-slate-900">${b.distinctModels} mã</span>
                                                <span class="text-[10px] text-slate-500">(${b.totalQty} SP)</span>
                                            </td>
                                            <td class="py-2 px-3 text-right font-bold text-slate-900 whitespace-nowrap">${formatSensitiveVND(b.totalAmount)}</td>
                                            <td class="py-2 px-3 text-right font-semibold text-emerald-700 whitespace-nowrap">${formatSensitiveVND(b.paidAmount)}</td>
                                            <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap ${b.debtAmount > 0 ? 'text-rose-600' : 'text-emerald-600'}">
                                                ${b.debtAmount > 0 ? formatSensitiveVND(b.debtAmount) : 'Đã trả đủ'}
                                            </td>
                                            <td class="py-2 px-2 text-center whitespace-nowrap">
                                                <div class="inline-flex items-center gap-1">
                                                    <button type="button" onclick="quickFilterInventoryByBatch('${b.batchCode.replace(/'/g, "\'")}')" title="Mở & sửa sản phẩm thuộc phiếu ${b.batchCode} trong Kho" class="px-1.5 py-0.5 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                                    <button type="button" onclick="deleteSupplierImportBatch('${p.id}', '${b.batchCode.replace(/'/g, "\'")}')" title="Xóa toàn bộ phiếu nhập ${b.batchCode}" class="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash-can"></i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="space-y-2">
                        <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="font-extrabold text-slate-800">B. Lịch Sử Thanh Toán Công Nợ Cho NCC (${paymentHistory.length} lần)</h4>
                        ${(appState.supplierReturns || []).filter(r => r.supplierId === p.id).length > 0 ? `<button type="button" onclick="openSupplierReturnModal('${p.id}'); switchSupplierReturnTab('history')" class="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]">Xem phiếu trả hàng NCC (${(appState.supplierReturns || []).filter(r => r.supplierId === p.id).length})</button>` : ''}
                    </div>
                        ${paymentHistory.length === 0 ? '<div class="text-slate-400 italic">Chưa có ghi nhận thanh toán công nợ nào cho NCC này.</div>' : `
                            <div class="overflow-x-auto border border-slate-200 rounded-xl">
                                <table class="w-full text-left border-collapse text-xs">
                                    <thead class="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                        <tr>
                                            <th class="py-2 px-3">Ngày Trả</th>
                                            <th class="py-2 px-3">Phiếu Áp Dụng</th>
                                            <th class="py-2 px-3">Hình Thức & Ghi Chú</th>
                                            <th class="py-2 px-3 text-right">Số Tiền Đã Trả</th>
                                            <th class="py-2 px-2 w-9 text-center">Xóa</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-slate-100">
                                        ${paymentHistory.map(pay => `
                                            <tr class="hover:bg-slate-50">
                                                <td class="py-2 px-3 font-semibold">${formatDate(pay.date)}</td>
                                                <td class="py-2 px-3 font-mono-code text-[11px] text-indigo-700">${(pay.batchCodes || []).join(', ') || 'Theo tổng nợ'}</td>
                                                <td class="py-2 px-3 text-slate-700">
                                                    ${pay.method ? `<span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[10px] mr-1">${pay.method}</span>` : ''}
                                                    ${pay.note || '—'}
                                                </td>
                                                <td class="py-2 px-3 text-right font-extrabold text-emerald-700 whitespace-nowrap">${formatSensitiveVND(pay.amount)}</td>
                                                <td class="py-2 px-2 text-center">
                                                    <div class="inline-flex items-center gap-1"><button type="button" onclick="printDebtPaymentVoucher('SUPPLIER', '${pay.id}')" title="In chứng từ thanh toán NCC" class="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px]"><i class="fa-solid fa-print"></i></button><button type="button" onclick="editSupplierPaymentRecord('${p.id}', '${pay.id}')" title="Sửa số tiền / ghi chú thanh toán" class="p-1 rounded hover:bg-blue-50 text-blue-600"><i class="fa-solid fa-pen"></i></button><button type="button" onclick="deleteSupplierPaymentRecord('${p.id}', '${pay.id}')" title="Xóa phiếu thanh toán & hoàn tác nợ" class="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button></div>
                                                </td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>
                `;
            }

            if (custOrders.length > 0 || custPaymentHistory.length > 0) {
                html += `
                    <div class="space-y-2">
                        <h4 class="font-extrabold text-slate-800">C. Lịch Sử LCL Xuất Bán Cho Khách Hàng (${custOrders.length} đơn)</h4>
                        <div class="overflow-x-auto border border-slate-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                    <tr>
                                        <th class="py-2 px-3 w-32">Mã Đơn</th>
                                        <th class="py-2 px-3">Sản Phẩm</th>
                                        <th class="py-2 px-3 w-36 text-right">Tổng / Nợ</th>
                                        <th class="py-2 px-3 w-48 text-right">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100">
                                    ${custOrders.map(o => {
                                        const debt = Math.max(0, (o.total || 0) - (o.paidAmount || 0));
                                        const orderRets = (appState.returns || []).filter(r => r.sourceOrderId === o.id);
                                        const isAllReturned = (o.items || []).length === 0 && orderRets.length > 0;
                                        const gMap = new Map();
                                        (o.items || []).forEach(oi => {
                                            const k = `${(oi.name || '').trim()}|${Number(oi.price) || 0}|${oi.note || ''}`;
                                            if (!gMap.has(k)) gMap.set(k, { name: oi.name, price: Number(oi.price) || 0, qty: 0, sampleId: oi.itemId, note: oi.note || '' });
                                            gMap.get(k).qty += 1;
                                        });
                                        const groupedArr = Array.from(gMap.values());
                                        const shortName = n => String(n || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
                                        let summaryHtml = '';
                                        if (isAllReturned) {
                                            summaryHtml = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]"><i class="fa-solid fa-rotate-left"></i> Đã trả hàng (${orderRets.length} phiếu)</span>`;
                                        } else if (groupedArr.length === 1) {
                                            const g0 = groupedArr[0];
                                            summaryHtml = `<span onclick="openItemTimelineModal('${g0.sampleId}')" class="cursor-pointer font-semibold text-slate-800 hover:text-blue-600">${shortName(g0.name)} <span class="px-1.5 py-0.5 rounded bg-blue-50 text-blue-800 font-extrabold text-[10px]">SL: ${g0.qty}</span></span>`;
                                        } else if (groupedArr.length > 1) {
                                            const previewNames = groupedArr.slice(0, 2).map(g => shortName(g.name)).join(', ');
                                            const fullTitleAttr = escapeHtml(groupedArr.map(g => shortName(g.name)).join(', '));
                                            summaryHtml = `
                                                <div class="space-y-1">
                                                    <div class="flex items-center gap-1.5 min-w-0">
                                                        <span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-extrabold text-[10px] shrink-0">${groupedArr.length} loại SP</span>
                                                        <span class="text-slate-600 truncate max-w-[230px]" title="${fullTitleAttr}">(${escapeHtml(previewNames)}${groupedArr.length > 2 ? '...' : ''})</span>
                                                    </div>
                                                    <div>
                                                        <button type="button" onclick="toggleCustOrderDetailRow('${o.id}')" class="inline-flex items-center gap-1 text-[10px] font-bold text-blue-700 hover:underline leading-none">▾ Xem chi tiết</button>
                                                    </div>
                                                </div>`;
                                        } else {
                                            summaryHtml = '<span class="text-slate-400">—</span>';
                                        }
                                        const detailHtml = isAllReturned
                                            ? orderRets.map(r => `<div class="text-[11px] text-amber-900">Phiếu trả <span onclick="printReturnReceipt('${r.id}')" class="cursor-pointer font-mono-code font-bold text-indigo-700 hover:underline">${r.id}</span> (${formatDate(r.date)})</div>`).join('')
                                            : `
                                                <table class="w-full text-left border-collapse text-[11px]">
                                                    <thead>
                                                        <tr class="text-[9px] uppercase text-slate-400 border-b border-slate-200">
                                                            <th class="pb-1 pr-2 font-bold">Tên sản phẩm</th>
                                                            <th class="pb-1 px-2 text-center font-bold w-12">SL</th>
                                                            <th class="pb-1 px-2 text-right font-bold w-24">Đơn giá</th>
                                                            <th class="pb-1 pl-2 text-right font-bold w-28">Thành tiền</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        ${groupedArr.map(g => `
                                                            <tr class="border-b border-slate-100 last:border-b-0">
                                                                <td class="py-1 pr-2 text-slate-800 font-medium">
                                                                    <span onclick="openItemTimelineModal('${g.sampleId}')" class="cursor-pointer hover:text-blue-600">${g.name}</span>
                                                                    ${g.note ? `<span class="text-[10px] text-indigo-600 italic"> — ${g.note}</span>` : ''}
                                                                </td>
                                                                <td class="py-1 px-2 text-center font-bold text-indigo-800">${g.qty}</td>
                                                                <td class="py-1 px-2 text-right text-slate-500 whitespace-nowrap">${formatDots(g.price)}đ</td>
                                                                <td class="py-1 pl-2 text-right font-bold text-slate-900 whitespace-nowrap">${formatDots(g.qty * g.price)}đ</td>
                                                            </tr>
                                                        `).join('')}
                                                    </tbody>
                                                </table>`;
                                        return `
                                            <tr class="hover:bg-slate-50 align-middle">
                                                <td class="py-2.5 px-3 whitespace-nowrap">
                                                    <button type="button" onclick="openInvoicePrintPreview('${o.id}')" title="Xem phiếu xuất bán hàng & giá bán" class="cursor-pointer font-mono-code font-bold text-blue-700 hover:text-blue-900 hover:underline flex items-center gap-1">
                                                        <i class="fa-solid fa-file-invoice text-[10px]"></i>${o.id}
                                                    </button>
                                                    <div class="text-[10px] text-slate-400 font-sans mt-0.5">${formatDate(o.date)}</div>
                                                    <button type="button" onclick="openOrderDetailModal('${o.id}')" title="Truy vấn nguồn nhập NCC / giá vốn" class="mt-0.5 text-[10px] font-semibold text-indigo-600 hover:underline">Nguồn nhập</button>
                                                </td>
                                                <td class="py-2.5 px-3 text-[11px]">${summaryHtml}</td>
                                                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                                    <div class="font-extrabold text-slate-900">${formatVND(o.total)}</div>
                                                    ${debt > 0
                                                        ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 font-bold text-[10px]">Còn nợ: ${formatVND(debt)}</span>`
                                                        : `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">Đã trả đủ</span>`}
                                                </td>
                                                <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                                    ${isAllReturned
                                                        ? `<button type="button" onclick="printReturnReceipt('${orderRets[0].id}')" class="px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px]">Đã trả (Xem phiếu)</button>`
                                                        : `<div class="inline-flex items-center justify-end gap-1">
                                                                <button type="button" onclick="closeModal('modal-customer-debt'); openEditOrderModal('${o.id}')" class="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[10px]" title="Sửa đơn hàng này">Sửa phiếu</button>
                                                                <button type="button" onclick="closeModal('modal-customer-debt'); openReturnExchangeForOrder('${o.id}')" class="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px]">Trả hàng</button>
                                                           </div>`}
                                                </td>
                                            </tr>
                                            <tr id="cust-ord-detail-${o.id}" class="hidden bg-slate-50/70">
                                                <td colspan="4" class="px-4 py-2.5 border-t border-dashed border-slate-200">${detailHtml}</td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="space-y-2">
                        <h4 class="font-extrabold text-slate-800">D. Lịch Sử Thu Nợ Từ Khách Hàng (${custPaymentHistory.length} lần)</h4>
                        ${custPaymentHistory.length === 0 ? '<div class="text-slate-400 italic">Chưa có lịch sử thu nợ bổ sung cho khách hàng này.</div>' : `
                            <div class="overflow-x-auto border border-slate-200 rounded-xl">
                                <table class="w-full text-left border-collapse text-xs">
                                    <thead class="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                                        <tr>
                                            <th class="py-2 px-3">Ngày Thu</th>
                                            <th class="py-2 px-3">Đơn Áp Dụng</th>
                                            <th class="py-2 px-3">Ghi Chú Thu Nợ</th>
                                            <th class="py-2 px-3 text-right">Số Tiền Đã Thu</th>
                                            <th class="py-2 px-2 w-9 text-center">Xóa</th>
                                        </tr>
                                    </thead>
                                    <tbody class="divide-y divide-slate-100">
                                        ${custPaymentHistory.map(cp => `
                                            <tr class="hover:bg-slate-50">
                                                <td class="py-2 px-3 font-semibold">${formatDate(cp.date)}</td>
                                                <td class="py-2 px-3 font-mono-code text-[11px] text-blue-700">${(cp.orderIds || []).join(', ') || 'Theo tổng nợ'}</td>
                                                <td class="py-2 px-3 text-slate-700">${cp.note || '—'}</td>
                                                <td class="py-2 px-3 text-right font-extrabold text-emerald-700">${formatVND(cp.amount)}</td>
                                                <td class="py-2 px-2 text-center">
                                                    <div class="inline-flex items-center gap-1"><button type="button" onclick="printDebtPaymentVoucher('CUSTOMER', '${cp.id}')" title="In biên nhận thu nợ khách hàng" class="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]"><i class="fa-solid fa-print"></i></button><button type="button" onclick="deleteCustomerPaymentRecord('${p.id}', '${cp.id}')" title="Xóa phiếu thu nợ & hoàn tác nợ" class="p-1 rounded hover:bg-rose-50 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button></div>
                                                </td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>
                `;
            }

            const suppReturns = (appState.supplierReturns || []).filter(r => r.supplierId === p.id || normalizeTextKey(r.supplierName) === normalizeTextKey(p.name));
            if (suppReturns.length > 0) {
                html += `
                    <div class="space-y-2">
                        <div class="flex items-center justify-between">
                            <h4 class="font-extrabold text-amber-900">B2. Lịch Sử Phiếu Trả Hàng Cho NCC (${suppReturns.length} phiếu)</h4>
                            <span class="text-[11px] text-slate-500">Đã gom gọn theo sản phẩm & tự động giảm trừ công nợ</span>
                        </div>
                        <div class="overflow-x-auto border border-amber-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-amber-50 border-b border-amber-200 text-[10px] uppercase text-amber-900">
                                    <tr>
                                        <th class="py-2 px-3">Mã Phiếu / Ngày</th>
                                        <th class="py-2 px-3">Sản Phẩm Đã Trả NCC</th>
                                        <th class="py-2 px-3 text-center">Hình Thức</th>
                                        <th class="py-2 px-3 text-right">Giá Trị Trừ Nợ / Hoàn</th>
                                        <th class="py-2 px-3 text-right">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-amber-100">
                                    ${suppReturns.map(sr => `
                                        <tr class="hover:bg-amber-50/40">
                                            <td class="py-2 px-3 whitespace-nowrap">
                                                <div class="font-mono-code font-extrabold text-amber-700">${sr.code}</div>
                                                <div class="text-[10px] text-slate-500">${formatDate(sr.date)}</div>
                                            </td>
                                            <td class="py-2 px-3 space-y-0.5">
                                                ${renderGroupedReturnLinesHtml(sr.items || [], 'SUPPLIER', { sensitive: true })}
                                                ${sr.reason ? `<div class="text-[10px] text-slate-500 pt-0.5">Lý do: ${sr.reason}</div>` : ''}
                                            </td>
                                            <td class="py-2 px-3 text-center whitespace-nowrap">
                                                <span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">${sr.method === 'CASH' ? 'Hoàn tiền mặt/CK' : 'Trừ nợ NCC'}</span>
                                            </td>
                                            <td class="py-2 px-3 text-right font-extrabold text-emerald-700 whitespace-nowrap">${formatSensitiveVND(sr.totalAmount)}</td>
                                            <td class="py-2 px-3 text-right whitespace-nowrap">
                                                <div class="inline-flex items-center gap-1">
                                                    <button type="button" onclick="printSupplierReturnReceipt('${sr.id}')" title="In phiếu trả hàng NCC" class="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[10px]"><i class="fa-solid fa-print mr-1"></i>In</button>
                                                    <button type="button" onclick="editSupplierReturnPrompt('${sr.id}', '${p.id}')" title="Sửa ngày / lý do phiếu trả hàng" class="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                                    <button type="button" onclick="deleteSupplierReturnV88('${sr.id}', '${p.id}')" title="Hủy phiếu trả (Hoàn hàng về kho Sẵn bán & cộng lại nợ NCC)" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                                                </div>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }

            const custReturns = (appState.returns || []).filter(r => r.customerId === p.id || normalizeTextKey(r.customerName) === normalizeTextKey(p.name));
            if (custReturns.length > 0) {
                html += `
                    <div class="space-y-2">
                        <h4 class="font-extrabold text-indigo-900">E. Lịch Sử Khách Hàng Đổi / Trả Hàng (${custReturns.length} phiếu)</h4>
                        <div class="overflow-x-auto border border-indigo-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-indigo-50 border-b border-indigo-200 text-[10px] uppercase text-indigo-900">
                                    <tr>
                                        <th class="py-2 px-3">Mã Phiếu / Ngày</th>
                                        <th class="py-2 px-3">Đơn Gốc</th>
                                        <th class="py-2 px-3">Nội Dung Đổi / Trả (Đã Gom Nhóm)</th>
                                        <th class="py-2 px-3 text-right">In Phiếu</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-indigo-100">
                                    ${custReturns.map(cr => `
                                        <tr class="hover:bg-indigo-50/40">
                                            <td class="py-2 px-3 whitespace-nowrap">
                                                <div class="font-mono-code font-extrabold text-indigo-700">${cr.id}</div>
                                                <div class="text-[10px] text-slate-500">${formatDate(cr.date)}</div>
                                            </td>
                                            <td class="py-2 px-3 font-mono-code text-blue-700 font-bold whitespace-nowrap">${cr.sourceOrderId || '—'}</td>
                                            <td class="py-2 px-3 space-y-1">
                                                ${renderCustomerReturnGroupedSummaryHtml(cr)}
                                                ${cr.reason ? `<div class="text-[10px] text-slate-500">Lý do: ${cr.reason}</div>` : ''}
                                            </td>
                                            <td class="py-2 px-3 text-right whitespace-nowrap">
                                                <button type="button" onclick="printReturnReceipt('${cr.id}')" class="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px]"><i class="fa-solid fa-print mr-1"></i>In Phiếu</button>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>
                `;
            }

            if (importBatches.length === 0 && paymentHistory.length === 0 && custOrders.length === 0 && custPaymentHistory.length === 0 && suppReturns.length === 0 && custReturns.length === 0) {
                html += `<div class="py-6 text-center text-slate-400">Đối tác này chưa phát sinh giao dịch nhập hàng hay mua hàng nào.</div>`;
            }

            document.getElementById('debt-modal-content').innerHTML = html;
            openModal('modal-customer-debt');
        }

        function collectCustomerDebt(partnerId) {
            let amt = parseMoney(document.getElementById('collect-cust-debt-amount')?.value);
            const collectDate = document.getElementById('collect-cust-debt-date')?.value || getTodayStr();
            const collectNote = (document.getElementById('collect-cust-debt-note')?.value || '').trim();
            if (amt <= 0) {
                showToast('Vui lòng nhập số tiền thu nợ lớn hơn 0!', 'error');
                return;
            }
            const p = appState.customers.find(c => c.id === partnerId);
            const st = getPartnerLedgerStats(p);
            if (amt > st.receivableDebt) {
                showToast(`Số tiền thu (${formatVND(amt)}) đang lớn hơn tổng nợ khách hàng (${formatVND(st.receivableDebt)})!`, 'error');
                return;
            }

            let remPool = amt;
            const allocations = [];
            const orderIds = [];

            // 1. Ưu tiên gạch trừ số dư nợ đầu kỳ của khách hàng trước (lưu lại openingRecvApplied để hoàn tác chuẩn nếu xóa phiếu thu)
            let openingRecvApplied = 0;
            const openRecv = Math.max(0, Number(p.openingReceivableDebt) || 0);
            if (openRecv > 0 && remPool > 0) {
                const payOpen = Math.min(openRecv, remPool);
                p.openingReceivableDebt = Math.max(0, openRecv - payOpen);
                openingRecvApplied = payOpen;
                remPool -= payOpen;
                orderIds.push('Dư nợ đầu kỳ');
            }

            // 2. Sau đó gạch trừ lần lượt các đơn hàng phát sinh từ cũ đến mới
            appState.orders
                .filter(o => o.customerId === partnerId)
                .sort((a, b) => (a.date || '').localeCompare(b.date || ''))
                .forEach(o => {
                    const remain = Math.max(0, (Number(o.total) || 0) - (Number(o.paidAmount) || 0));
                    if (remain > 0 && remPool > 0) {
                        const pay = Math.min(remain, remPool);
                        o.paidAmount = (Number(o.paidAmount) || 0) + pay;
                        remPool -= pay;
                        allocations.push({ orderId: o.id, amount: pay });
                        orderIds.push(o.id);
                    }
                });

            const actualCollected = amt - remPool;
            if (actualCollected > 0) {
                if (!Array.isArray(appState.customerPayments)) appState.customerPayments = [];
                appState.customerPayments.unshift({
                    id: generateUniqueId('THUKH', appState.customerPayments),
                    date: collectDate,
                    customerId: partnerId,
                    amount: actualCollected,
                    openingRecvApplied,
                    orderIds,
                    allocations,
                    note: collectNote || (orderIds.length ? `Thu nợ đơn: ${orderIds.join(', ')}` : 'Thu công nợ khách hàng')
                });
            }

            const newCustPayRec = (appState.customerPayments || [])[0];
            if (newCustPayRec && actualCollected > 0) {
                newCustPayRec.timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
                newCustPayRec.prevDebt = st.receivableDebt;
                newCustPayRec.remainDebt = Math.max(0, st.receivableDebt - actualCollected);
            }
            saveState();
            openCustomerDebtModal(partnerId);
            renderDashboard();
            renderCustomersTable();
            if (document.getElementById('tab-reports')?.classList.contains('active')) renderReportsTab();
            showToast(`Đã thu ${formatVND(actualCollected)} từ khách hàng ${p?.name || ''}!`);
            if (newCustPayRec && actualCollected > 0) {
                printDebtPaymentVoucher('CUSTOMER', newCustPayRec.id);
            }
        }

        function payAllSupplierDebt(partnerId) {
            openCustomerDebtModal(partnerId);
            setSupplierPayMode(partnerId, 'CUSTOM');
            fillFullSupplierDebtToInput(partnerId);
        }

        function toggleOpeningDebtEditorBox() {
            const box = document.getElementById('opening-debt-editor-box');
            if (box) box.classList.toggle('hidden');
        }

        function saveDirectOpeningDebt(partnerId) {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const openRecv = Math.max(0, parseMoney(document.getElementById('direct-open-recv-input')?.value));
            const openPay = Math.max(0, parseMoney(document.getElementById('direct-open-pay-input')?.value));
            p.openingReceivableDebt = openRecv;
            p.openingPayableDebt = openPay;
            appendAuditLog('Chốt dư nợ đầu kỳ', p.name, `KH nợ LCL: ${formatVND(openRecv)} • LCL nợ NCC: ${formatVND(openPay)}`);
            saveState();
            openCustomerDebtModal(partnerId);
            renderDashboard();
            renderCustomersTable();
            renderSuppliersTable();
            showToast(`Đã lưu số dư công nợ đầu kỳ cho "${p.name}"!`);
        }

        function offsetTwoWayPartnerDebt(partnerId) {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const st = getPartnerLedgerStats(p);
            const offsetAmt = Math.min(st.receivableDebt, st.payableDebt);
            if (offsetAmt <= 0) return;

            let remCust = offsetAmt;
            let openingRecvApplied = 0;
            const custAllocs = [];
            const custOrderIds = [];
            const openRecv = Math.max(0, Number(p.openingReceivableDebt) || 0);
            if (openRecv > 0 && remCust > 0) {
                const takeOpen = Math.min(openRecv, remCust);
                p.openingReceivableDebt = Math.max(0, openRecv - takeOpen);
                openingRecvApplied = takeOpen;
                remCust -= takeOpen;
                custOrderIds.push('Dư nợ đầu kỳ');
            }
            appState.orders.filter(o => o.customerId === partnerId).forEach(o => {
                const debt = (o.total || 0) - (o.paidAmount || 0);
                if (debt > 0 && remCust > 0) {
                    const take = Math.min(debt, remCust);
                    o.paidAmount = (o.paidAmount || 0) + take;
                    remCust -= take;
                    custAllocs.push({ orderId: o.id, amount: take });
                    custOrderIds.push(o.id);
                }
            });

            let remSupp = offsetAmt;
            let openingPayApplied = 0;
            const suppAllocs = [];
            const openPay = Math.max(0, Number(p.openingPayableDebt) || 0);
            if (openPay > 0 && remSupp > 0) {
                // v124: Giữ nguyên p.openingPayableDebt cố định (chuẩn sổ cái NCC) vì getPartnerLedgerStats đã trừ qua appState.supplierPayments — tránh trừ kép!
                const takeOpenPay = Math.min(openPay, remSupp);
                openingPayApplied = takeOpenPay;
                remSupp -= takeOpenPay;
            }
            appState.items.filter(it => it.supplierId === partnerId && getItemImportDebtAmount(it) > 0 && it.status !== 'RETURNED_SUPPLIER').forEach(it => {
                if (remSupp <= 0) return;
                const d = getItemImportDebtAmount(it);
                const take = Math.min(d, remSupp);
                it.importPaidAmount = getItemImportPaidAmount(it) + take;
                syncItemImportPaidFlag(it);
                suppAllocs.push({ itemId: it.id, amount: take });
                remSupp -= take;
            });

            // v124: Ghi nhận chứng từ bù trừ 2 chiều vào cả customerPayments & supplierPayments để đồng bộ tuyệt đối sổ cái
            const todayStr = getTodayStr();
            const timeStr = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            if (!Array.isArray(appState.customerPayments)) appState.customerPayments = [];
            appState.customerPayments.unshift({
                id: generateUniqueId('BTKH', appState.customerPayments),
                date: todayStr,
                timeStr,
                customerId: partnerId,
                amount: offsetAmt,
                openingRecvApplied,
                orderIds: custOrderIds,
                allocations: custAllocs,
                mode: 'OFFSET',
                note: `Bù trừ công nợ 2 chiều với ${p.name}`
            });
            if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
            appState.supplierPayments.unshift({
                id: generateUniqueId('BTNCC', appState.supplierPayments),
                date: todayStr,
                timeStr,
                supplierId: partnerId,
                amount: offsetAmt,
                openingPayApplied,
                method: 'Bù trừ công nợ',
                mode: 'OFFSET',
                batchCodes: ['Bù trừ công nợ 2 chiều'],
                allocations: suppAllocs,
                note: `Bù trừ công nợ 2 chiều với ${p.name}`
            });
            if (typeof appendAuditLog === 'function') {
                appendAuditLog('Bù trừ công nợ 2 chiều', p.name, `Số tiền bù trừ: ${formatVND(offsetAmt)}`);
            }

            saveState();
            openCustomerDebtModal(partnerId);
            renderDashboard();
            showToast(`Đã bù trừ công nợ 2 chiều ${formatVND(offsetAmt)}!`);
        }

        function openItemTimelineModal(itemId) {
            window._activeTimelineItemId = itemId;
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            const supp = appState.customers.find(c => c.id === it.supplierId);
            const cust = appState.customers.find(c => c.id === it.customerId);
            const suppStats = supp ? getPartnerLedgerStats(supp) : null;
            const custStats = cust ? getPartnerLedgerStats(cust) : null;
            const suppExp = addMonthsToDate(it.importDate, it.suppWarrantyMonths);
            const totalCost = getItemTotalCost(it);

            document.getElementById('timeline-item-title').textContent = it.name;
            document.getElementById('timeline-item-meta').textContent = `${it.category} • Serial: ${formatSerialDisplay(it)} • ${it.condition}`;

            let html = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="font-extrabold text-amber-900 uppercase text-[11px]"><i class="fa-solid fa-truck mr-1"></i> Nguồn Nhập (Nhà Cung Cấp)</span>
                            ${supp ? `<button onclick="openCustomerDebtModal('${supp.id}')" class="px-2 py-1 rounded-lg bg-amber-600 text-white font-bold text-[10px]">Mở Sổ NCC →</button>` : ''}
                        </div>
                        <div class="font-bold text-slate-900 text-sm">${supp ? supp.name : 'Nguồn nhập lẻ / Không rõ NCC'}</div>
                        <div class="text-slate-600">Ngày nhập kho: <strong>${formatDate(it.importDate)}</strong></div>
                        ${isAdminUser() ? `<div class="text-slate-600">Giá nhập gốc: <strong class="text-slate-900">${formatVND(it.importPrice)}</strong> (${it.status === 'RETURNED_SUPPLIER' ? '<span class="text-amber-700 font-bold">Đã trả hàng NCC</span>' : it.importPaid ? '<span class="text-emerald-700">Đã trả NCC</span>' : '<span class="text-rose-600">Còn nợ NCC</span>'})</div>` : ''}
                        <div class="text-slate-600">BH từ NCC: <strong>${it.suppWarrantyMonths || 0} tháng</strong> ${suppExp ? `(Đến ${formatDate(suppExp)} - ${isDateExpired(suppExp) ? '<span class="text-rose-600 font-bold">Hết hạn</span>' : '<span class="text-emerald-700 font-bold">Còn hạn</span>'})` : ''}</div>
                        ${suppStats && isAdminUser() ? `<div class="pt-2 border-t border-amber-200/80 text-[11px] text-amber-900">Tổng đã nhập từ NCC này: <strong>${suppStats.suppliedCount} sản phẩm</strong> • LCL còn nợ NCC: <strong>${formatVND(suppStats.payableDebt)}</strong></div>` : (suppStats ? `<div class="pt-2 border-t border-amber-200/80 text-[11px] text-amber-900">Tổng đã nhập từ NCC này: <strong>${suppStats.suppliedCount} sản phẩm</strong></div>` : '')}
                    </div>

                    <div class="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2">
                        <div class="flex items-center justify-between">
                            <span class="font-extrabold text-blue-900 uppercase text-[11px]"><i class="fa-solid fa-user-check mr-1"></i> Đầu Ra (Khách Hàng)</span>
                            ${cust ? `<button onclick="openCustomerDebtModal('${cust.id}')" class="px-2 py-1 rounded-lg bg-blue-600 text-white font-bold text-[10px]">Mở Sổ KH →</button>` : ''}
                        </div>
                        ${it.status === 'SOLD' || it.status === 'WARRANTY' ? `
                            <div class="font-bold text-slate-900 text-sm">${cust ? cust.name : 'Khách lẻ'}</div>
                            <div class="text-slate-600">Mã phiếu xuất: <strong class="font-mono-code text-blue-700">${it.orderId || '—'}</strong> • Ngày bán: <strong>${formatDate(it.soldDate)}</strong></div>
                            <div class="text-slate-600">Giá bán ra: <strong class="text-red-600">${formatVND(it.sellPrice)}</strong>${isAdminUser() ? ` • Lãi gộp SP: <strong class="text-emerald-700">${formatVND((it.sellPrice || 0) - totalCost)}</strong>` : ''}</div>
                            ${custStats ? `<div class="pt-2 border-t border-blue-200/80 text-[11px] text-blue-900">Khách đã mua: <strong>${custStats.orderCount} đơn</strong> • Khách đang nợ LCL: <strong>${formatVND(custStats.receivableDebt)}</strong></div>` : ''}
                        ` : it.status === 'RETURNED_SUPPLIER' ? `
                            <div class="py-4 text-amber-800 font-semibold">Sản phẩm đã được xuất trả lại Nhà cung cấp ngày <strong>${formatDate(it.returnDate)}</strong>.</div>
                        ` : `
                            <div class="py-4 text-slate-500 italic">Sản phẩm hiện đang <strong>Sẵn sàng bán</strong> trong kho với giá niêm yết <strong class="text-red-600">${formatVND(it.sellPrice)}</strong>.</div>
                        `}
                    </div>
                </div>
            `;

            html += `
                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div class="text-[11px] text-slate-500">Thao tác nhanh trên sản phẩm này:</div>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" onclick="printBarcodeLabel('${it.id}')" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]"><i class="fa-solid fa-barcode mr-1"></i>In Tem 58x40mm</button>
                        <button type="button" onclick="printImportSlip('${it.id}')" class="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]"><i class="fa-solid fa-file-lines mr-1"></i>Phiếu Nhập Kho</button>
                        ${it.orderId ? `<button type="button" onclick="openOrderDetailModal('${it.orderId}')" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"><i class="fa-solid fa-receipt mr-1"></i>Xem Đơn ${it.orderId}</button>` : ''}
                        <button type="button" onclick="openItemModal('${it.id}')" class="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]"><i class="fa-solid fa-pen mr-1"></i>Sửa SP</button>
                    </div>
                </div>
            `;
            document.getElementById('timeline-item-body').innerHTML = html;
            openModal('modal-item-timeline');
        }

