/* ==================== 08-customers-suppliers-finance.js ==================== */
/* Customers, suppliers, finance cashbook, reports & profit charts */
        // ==================== CUSTOMERS & SUPPLIERS ====================
        function openCustomerModal(editId = null, defaultRole = 'CUSTOMER') {
            document.getElementById('modal-cust-title').textContent = editId ? 'Chỉnh Sửa Thông Tin Đối Tác' : 'Thêm Đối Tác (Khách Hàng / NCC)';
            document.getElementById('cust-edit-id').value = editId || '';
            if (editId) {
                const c = appState.customers.find(x => x.id === editId);
                if (!c) return;
                document.getElementById('cust-role').value = c.role || 'CUSTOMER';
                document.getElementById('cust-name').value = c.name || '';
                document.getElementById('cust-phone').value = c.phone || '';
                document.getElementById('cust-tax').value = c.tax || '';
                document.getElementById('cust-address').value = c.address || '';
                if (document.getElementById('cust-opening-receivable')) document.getElementById('cust-opening-receivable').value = formatDots(c.openingReceivableDebt || 0);
                if (document.getElementById('cust-opening-payable')) document.getElementById('cust-opening-payable').value = formatDots(c.openingPayableDebt || 0);
                if (document.getElementById('cust-credit-limit')) document.getElementById('cust-credit-limit').value = formatDots(c.creditLimit || 0);
                if (document.getElementById('cust-credit-days')) document.getElementById('cust-credit-days').value = c.creditTermDays ?? 30;
                document.getElementById('cust-note').value = c.note || '';
            } else {
                document.getElementById('cust-role').value = defaultRole;
                document.getElementById('cust-name').value = '';
                document.getElementById('cust-phone').value = '';
                document.getElementById('cust-tax').value = '';
                document.getElementById('cust-address').value = '';
                if (document.getElementById('cust-opening-receivable')) document.getElementById('cust-opening-receivable').value = '0';
                if (document.getElementById('cust-opening-payable')) document.getElementById('cust-opening-payable').value = '0';
                if (document.getElementById('cust-credit-limit')) document.getElementById('cust-credit-limit').value = '0';
                if (document.getElementById('cust-credit-days')) document.getElementById('cust-credit-days').value = 30;
                document.getElementById('cust-note').value = '';
            }
            openModal('modal-customer');
        }

        function handlePartnerModalNameSuggest(val) {
            const box = document.getElementById('cust-existing-suggest-box');
            const editId = document.getElementById('cust-edit-id')?.value;
            if (!box || editId) {
                if (box) box.classList.add('hidden');
                return;
            }
            const q = String(val || '').trim().toLowerCase();
            const matches = appState.customers.filter(c =>
                !q ? (c.role === 'SUPPLIER' || c.role === 'BOTH') : viMatch(`${c.name || ''} ${c.phone || ''}`, q)
            ).slice(0, 5);

            if (matches.length === 0) {
                box.classList.add('hidden');
                return;
            }
            box.innerHTML = `
                <div class="font-bold text-amber-900">Đã có sẵn trong danh bạ (bấm để chọn & chuyển sang Đối tác 2 chiều):</div>
                ${matches.map(m => `
                    <div onclick="selectExistingPartnerToMerge('${m.id}')" class="p-1.5 rounded-lg bg-white hover:bg-blue-50 border border-amber-200 cursor-pointer flex items-center justify-between gap-2">
                        <span class="font-bold text-slate-900 truncate">${m.name} ${m.phone ? '(' + m.phone + ')' : ''}</span>
                        <span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold text-[10px] shrink-0">${m.role === 'SUPPLIER' ? 'Đang là NCC → Chọn' : m.role === 'BOTH' ? 'KH & NCC' : 'Đang là KH'}</span>
                    </div>
                `).join('')}
            `;
            box.classList.remove('hidden');
        }

        function selectExistingPartnerToMerge(partnerId) {
            const c = appState.customers.find(x => x.id === partnerId);
            if (!c) return;
            document.getElementById('cust-edit-id').value = c.id;
            document.getElementById('cust-role').value = 'BOTH';
            document.getElementById('cust-name').value = c.name || '';
            document.getElementById('cust-phone').value = c.phone || '';
            document.getElementById('cust-tax').value = c.tax || '';
            document.getElementById('cust-address').value = c.address || '';
            document.getElementById('cust-note').value = c.note || '';
            document.getElementById('cust-existing-suggest-box')?.classList.add('hidden');
            showToast(`Đã chọn "${c.name}" và chuyển sang Đối tác 2 chiều (KH & NCC)!`);
        }

        function saveCustomerRecord() {
            const editId = document.getElementById('cust-edit-id').value;
            const role = document.getElementById('cust-role').value;
            const name = (document.getElementById('cust-name').value || '').trim();
            if (!name) {
                showToast('Vui lòng nhập tên Khách hàng / Nhà cung cấp!', 'error');
                return;
            }
            const phone = (document.getElementById('cust-phone').value || '').trim();
            const tax = (document.getElementById('cust-tax').value || '').trim();
            const address = (document.getElementById('cust-address').value || '').trim();
            const openingReceivableDebt = Math.max(0, parseMoney(document.getElementById('cust-opening-receivable')?.value));
            const openingPayableDebt = Math.max(0, parseMoney(document.getElementById('cust-opening-payable')?.value));
            const creditLimit = Math.max(0, parseMoney(document.getElementById('cust-credit-limit')?.value));
            const creditTermDays = Math.max(0, parseInt(document.getElementById('cust-credit-days')?.value, 10) || 0);
            const note = (document.getElementById('cust-note').value || '').trim();

            if (editId) {
                const idx = appState.customers.findIndex(c => c.id === editId);
                if (idx !== -1) {
                    appState.customers[idx] = { ...appState.customers[idx], role, name, phone, tax, address, openingReceivableDebt, openingPayableDebt, creditLimit, creditTermDays, note };
                }
                appendAuditLog('Sửa đối tác', name, `Nợ đầu kỳ KH: ${formatVND(openingReceivableDebt)}, Nợ đầu kỳ NCC: ${formatVND(openingPayableDebt)}`);
                showToast('Đã cập nhật thông tin & số dư đầu kỳ đối tác!');
            } else {
                const existingSame = appState.customers.find(c => (c.name || '').trim().toLowerCase() === name.toLowerCase());
                if (existingSame) {
                    const mergedRole = (existingSame.role !== role) ? 'BOTH' : role;
                    existingSame.role = mergedRole;
                    if (phone) existingSame.phone = phone;
                    if (tax) existingSame.tax = tax;
                    if (address) existingSame.address = address;
                    if (openingReceivableDebt > 0) existingSame.openingReceivableDebt = openingReceivableDebt;
                    if (openingPayableDebt > 0) existingSame.openingPayableDebt = openingPayableDebt;
                    if (note) existingSame.note = note;
                    showToast(`Đã gộp với đối tác có sẵn "${existingSame.name}" thành Đối tác 2 chiều!`);
                } else {
                    appState.customers.unshift({
                        id: generateUniqueId('DT', appState.customers),
                        role, name, phone, tax, address, openingReceivableDebt, openingPayableDebt, creditLimit, creditTermDays, note
                    });
                }
                appendAuditLog('Thêm đối tác', name, `Vai trò: ${role}, Hạn mức nợ: ${formatVND(creditLimit)}`);
                showToast(`Đã thêm "${name}" vào danh bạ!`);
            }
            saveState();
            closeModal('modal-customer');
            const createdOrMerged = appState.customers.find(c => (c.name || '').trim().toLowerCase() === name.toLowerCase());
            if (createdOrMerged && document.getElementById('tab-sales')?.classList.contains('active')) {
                selectSaleCustomer(createdOrMerged.id);
            }
            renderCustomersTable();
            renderSuppliersTable();
            renderSalesTab();
            renderFinanceTab();
        }

        function getPartnerCreditAlert(partner) {
            if (!partner) return { overLimit: false, overdueDays: 0, badgesHtml: '' };
            const st = getPartnerLedgerStats(partner);
            const activeDebt = Math.max(st.receivableDebt, st.payableDebt);
            const limit = Number(partner.creditLimit) || 0;
            const termDays = Number(partner.creditTermDays) || 0;
            const overLimit = limit > 0 && activeDebt > limit;

            let maxOverdueDays = 0;
            if (termDays > 0 && activeDebt > 0) {
                const nowMs = new Date(getTodayStr() + 'T00:00:00').getTime();
                appState.orders.filter(o => o.customerId === partner.id && ((Number(o.total) || 0) - (Number(o.paidAmount) || 0)) > 0).forEach(o => {
                    if (o.date) {
                        const oMs = new Date(o.date + 'T00:00:00').getTime();
                        const elapsed = Math.floor((nowMs - oMs) / 86400000);
                        if (elapsed > termDays) maxOverdueDays = Math.max(maxOverdueDays, elapsed - termDays);
                    }
                });
                appState.items.filter(it => it.supplierId === partner.id && it.status !== 'RETURNED_SUPPLIER' && getItemImportDebtAmount(it) > 0).forEach(it => {
                    const refDate = it.supplierInvoiceDate || it.importDate;
                    if (refDate) {
                        const iMs = new Date(refDate + 'T00:00:00').getTime();
                        const elapsed = Math.floor((nowMs - iMs) / 86400000);
                        if (elapsed > termDays) maxOverdueDays = Math.max(maxOverdueDays, elapsed - termDays);
                    }
                });
            }

            const badges = [];
            if (overLimit) badges.push(`<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[10px] font-extrabold">Vượt hạn mức (${formatVND(limit)})</span>`);
            if (maxOverdueDays > 0) badges.push(`<span class="px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-extrabold">Quá hạn ${maxOverdueDays} ngày</span>`);
            return { overLimit, overdueDays: maxOverdueDays, badgesHtml: badges.join(' ') };
        }

        function renderCustomersTable() {
            const allCusts = appState.customers.filter(c => c.role === 'CUSTOMER' || c.role === 'BOTH');
            const totalBoughtAll = allCusts.reduce((s, c) => s + getPartnerLedgerStats(c).totalBought, 0);
            const totalPaidAll = allCusts.reduce((s, c) => s + getPartnerLedgerStats(c).totalPaidByCust, 0);
            const totalDebtAll = allCusts.reduce((s, c) => s + getPartnerLedgerStats(c).receivableDebt, 0);
            const debtCustCount = allCusts.filter(c => getPartnerLedgerStats(c).receivableDebt > 0).length;

            const kpiEl = document.getElementById('cust-kpi-strip');
            if (kpiEl) {
                kpiEl.innerHTML = `
                    <div class="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-slate-400">Tổng Doanh Số Khách Mua</div>
                        <div class="text-base font-black text-slate-900 mt-0.5">${formatVND(totalBoughtAll)}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white border border-emerald-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-emerald-700">Tổng Đã Thu Từ Khách</div>
                        <div class="text-base font-black text-emerald-700 mt-0.5">${formatVND(totalPaidAll)}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white border border-blue-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-blue-700">Khách Đang Nợ Phải Thu</div>
                        <div class="text-base font-black text-blue-700 mt-0.5">${formatVND(totalDebtAll)}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white border border-amber-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-amber-700">Số Khách Hàng Đang Nợ</div>
                        <div class="text-base font-black text-amber-800 mt-0.5">${debtCustCount} / ${allCusts.length} KH</div>
                    </div>
                `;
            }
            const badge = document.getElementById('cust-pay-count-badge');
            if (badge) badge.textContent = String((appState.customerPayments || []).length);

            const tbody = document.getElementById('customers-tbody');
            if (!tbody) return;
            const q = (document.getElementById('cust-search')?.value || '').trim().toLowerCase();
            const filter = document.getElementById('cust-debt-filter')?.value || 'ALL';

            const list = appState.customers.filter(c => {
                if (c.role !== 'CUSTOMER' && c.role !== 'BOTH') return false;
                const st = getPartnerLedgerStats(c);
                if (filter === 'DEBT' && st.receivableDebt <= 0) return false;
                if (filter === 'TWO_WAY' && c.role !== 'BOTH') return false;
                if (q && !viMatch(`${c.name} ${c.phone} ${c.address}`, q)) return false;
                return true;
            });

            tbody.innerHTML = list.length === 0
                ? `<tr><td colspan="5" class="py-8 text-center text-slate-400">Không tìm thấy khách hàng nào.</td></tr>`
                : list.map(c => {
                    const st = getPartnerLedgerStats(c);
                    return `
                        <tr class="hover:bg-slate-50">
                            <td class="py-3 px-3.5">
                                <div onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">${c.name}</div>
                                <div class="mt-1 flex flex-wrap gap-1">
                                    ${getCustomerVipBadge(st.totalBought)}
                                    ${c.role === 'BOTH' ? `<span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold whitespace-nowrap inline-flex">Kiêm NCC</span>` : ''} ${getPartnerCreditAlert(c).badgesHtml}
                                </div>
                            </td>
                            <td class="py-3 px-3.5">
                                <div class="font-semibold text-slate-700">${c.phone || '—'}</div>
                                <div class="text-[11px] text-slate-500">${c.address || '—'}</div>
                            </td>
                            <td class="py-3 px-3.5 text-right font-bold text-slate-900">${formatVND(st.totalBought)}<div class="text-[10px] text-slate-400 font-normal">${st.orderCount} đơn hàng</div></td>
                            <td class="py-3 px-3.5 text-right font-extrabold ${st.receivableDebt > 0 ? 'text-rose-600' : 'text-emerald-600'}">${formatVND(st.receivableDebt)}</td>
                            <td class="py-3 px-3.5 text-right space-x-1 whitespace-nowrap">
                                <button onclick="startSaleForCustomer('${c.id}')" title="Lập phiếu xuất bán hàng nhanh cho khách hàng này" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-extrabold text-[10px]"><i class="fa-solid fa-cart-plus mr-1"></i>Lập đơn bán</button>
                                <button onclick="openCustomerModal('${c.id}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="deletePartnerRecord('${c.id}')" title="Xóa khách hàng" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
        }

        function switchSupplierSubtab(tab) {
            const listWrap = document.getElementById('supp-subtab-list-wrap');
            const histWrap = document.getElementById('supp-subtab-history-wrap');
            const btnList = document.getElementById('btn-supp-subtab-list');
            const btnHist = document.getElementById('btn-supp-subtab-history');
            if (tab === 'HISTORY') {
                listWrap?.classList.add('hidden');
                histWrap?.classList.remove('hidden');
                if (btnHist) btnHist.className = 'px-3.5 py-1.5 rounded-xl bg-amber-600 text-white font-extrabold text-xs';
                if (btnList) btnList.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs';
                renderAllSupplierPaymentsLedger();
            } else {
                histWrap?.classList.add('hidden');
                listWrap?.classList.remove('hidden');
                if (btnList) btnList.className = 'px-3.5 py-1.5 rounded-xl bg-slate-900 text-white font-extrabold text-xs';
                if (btnHist) btnHist.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs';
            }
        }

        function renderAllSupplierPaymentsLedger() {
            const tbody = document.getElementById('all-supplier-payments-tbody');
            const badge = document.getElementById('supp-pay-count-badge');
            const totalLbl = document.getElementById('supp-pay-history-total-lbl');
            const allPays = Array.isArray(appState.supplierPayments) ? appState.supplierPayments : [];
            if (badge) badge.textContent = String(allPays.length);
            if (!tbody) return;

            const q = (document.getElementById('supp-pay-history-search')?.value || '').trim().toLowerCase();
            const dFrom = (document.getElementById('supp-pay-date-from')?.value || '').trim();
            const dTo = (document.getElementById('supp-pay-date-to')?.value || '').trim();
            const filtered = allPays.filter(pay => {
                if (dFrom && (pay.date || '') < dFrom) return false;
                if (dTo && (pay.date || '') > dTo) return false;
                const p = appState.customers.find(c => c.id === pay.supplierId);
                const text = `${p?.name || ''} ${(pay.batchCodes || []).join(' ')} ${pay.note || ''} ${pay.method || ''} ${pay.id || ''}`.toLowerCase();
                return !q || viMatch(text, q);
            });

            const sumAmt = filtered.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            if (totalLbl) totalLbl.textContent = `Tổng đã chi trả (${filtered.length} giao dịch): ${formatSensitiveVND(sumAmt)}`;

            tbody.innerHTML = filtered.length === 0
                ? `<tr><td colspan="7" class="py-8 text-center text-slate-400">Chưa có giao dịch thanh toán công nợ nào phù hợp.</td></tr>`
                : filtered.map(pay => {
                    const p = appState.customers.find(c => c.id === pay.supplierId);
                    const codes = pay.batchCodes || [];
                    const applyBadges = codes.length > 0
                        ? codes.map(code => {
                            const isOpening = /đầu kỳ|dau ky|OPENING/i.test(code);
                            return `<span class="inline-block px-2 py-0.5 rounded-md font-mono-code font-bold text-[10px] whitespace-nowrap ${isOpening ? 'bg-purple-100 text-purple-800' : 'bg-indigo-50 text-indigo-700 border border-indigo-200'}">${code}</span>`;
                        }).join(' ')
                        : `<span class="inline-block px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-semibold text-[10px] whitespace-nowrap">Theo tổng nợ</span>`;
                    const mStr = String(pay.method || '').trim();
                    const mBadgeCls = /bank|ck|chuyển/i.test(mStr) ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : /bù trừ/i.test(mStr) ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200';
                    return `
                        <tr class="hover:bg-slate-50">
                            <td class="py-2.5 px-3 whitespace-nowrap">
                                <div class="font-bold text-slate-900">${formatDate(pay.date)}</div>
                                <div class="font-mono-code text-[10px] text-slate-400">${pay.id || ''}</div>
                            </td>
                            <td class="py-2.5 px-3">
                                <span onclick="openCustomerDebtModal('${pay.supplierId}')" class="cursor-pointer font-bold text-slate-900 hover:text-amber-700">${p?.name || 'NCC đã xóa'}</span>
                            </td>
                            <td class="py-2.5 px-3 whitespace-nowrap space-x-1">${applyBadges}</td>
                            <td class="py-2.5 px-3 whitespace-nowrap">
                                <span class="inline-block px-2 py-0.5 rounded-full font-bold text-[10px] whitespace-nowrap ${mBadgeCls}">${mStr || 'Tiền mặt'}</span>
                            </td>
                            <td class="py-2.5 px-3 text-slate-600 text-[11px] max-w-[240px]">${pay.note || '—'}</td>
                            <td class="py-2.5 px-3 text-right font-extrabold text-emerald-700 whitespace-nowrap">${formatSensitiveVND(pay.amount)}</td>
                            <td class="py-2.5 px-3 text-center whitespace-nowrap">
                                <button type="button" onclick="openCustomerDebtModal('${pay.supplierId}')" title="Xem hồ sơ & in đối chiếu công nợ NCC" class="p-1.5 rounded-lg hover:bg-blue-50 text-slate-400 hover:text-blue-600"><i class="fa-solid fa-print"></i></button>
                                <button type="button" onclick="deleteSupplierPaymentRecord('${pay.supplierId}', '${pay.id}')" title="Xóa & hoàn tác nợ NCC" class="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
        }

        function switchCustomerSubtab(tab) {
            const listWrap = document.getElementById('cust-subtab-list-wrap');
            const histWrap = document.getElementById('cust-subtab-history-wrap');
            const btnList = document.getElementById('btn-cust-subtab-list');
            const btnHist = document.getElementById('btn-cust-subtab-history');
            if (tab === 'HISTORY') {
                listWrap?.classList.add('hidden');
                histWrap?.classList.remove('hidden');
                if (btnHist) btnHist.className = 'px-3.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs';
                if (btnList) btnList.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs';
                renderAllCustomerPaymentsLedger();
            } else {
                histWrap?.classList.add('hidden');
                listWrap?.classList.remove('hidden');
                if (btnList) btnList.className = 'px-3.5 py-1.5 rounded-xl bg-blue-600 text-white font-extrabold text-xs';
                if (btnHist) btnHist.className = 'px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs';
            }
        }

        function renderAllCustomerPaymentsLedger() {
            const tbody = document.getElementById('all-customer-payments-tbody');
            const badge = document.getElementById('cust-pay-count-badge');
            const totalLbl = document.getElementById('cust-pay-history-total-lbl');
            const allPays = Array.isArray(appState.customerPayments) ? appState.customerPayments : [];
            if (badge) badge.textContent = String(allPays.length);
            if (!tbody) return;

            const q = (document.getElementById('cust-pay-history-search')?.value || '').trim().toLowerCase();
            const filtered = allPays.filter(cp => {
                const p = appState.customers.find(c => c.id === cp.customerId);
                const text = `${p?.name || ''} ${(cp.orderIds || []).join(' ')} ${cp.note || ''}`.toLowerCase();
                return !q || viMatch(text, q);
            });

            const sumAmt = filtered.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            if (totalLbl) totalLbl.textContent = `Tổng đã thu (${filtered.length} giao dịch): ${formatVND(sumAmt)}`;

            tbody.innerHTML = filtered.length === 0
                ? `<tr><td colspan="6" class="py-8 text-center text-slate-400">Chưa có giao dịch thu nợ bổ sung nào của khách hàng.</td></tr>`
                : filtered.map(cp => {
                    const p = appState.customers.find(c => c.id === cp.customerId);
                    return `
                        <tr class="hover:bg-slate-50">
                            <td class="py-2.5 px-3 font-semibold">${formatDate(cp.date)}</td>
                            <td class="py-2.5 px-3">
                                <span onclick="openCustomerDebtModal('${cp.customerId}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">${p?.name || 'Khách hàng'}</span>
                            </td>
                            <td class="py-2.5 px-3 font-mono-code text-[11px] text-blue-700">${(cp.orderIds || []).join(', ') || 'Theo tổng nợ'}</td>
                            <td class="py-2.5 px-3 text-slate-700">${cp.note || '—'}</td>
                            <td class="py-2.5 px-3 text-right font-extrabold text-emerald-700">${formatVND(cp.amount)}</td>
                            <td class="py-2.5 px-3 text-center">
                                <button type="button" onclick="deleteCustomerPaymentRecord('${cp.customerId}', '${cp.id}')" title="Xóa & hoàn tác nợ khách" class="p-1.5 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash-can"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
        }

        function filterSuppliersWithDebtOnly() {
            switchSupplierSubtab('LIST');
            const filterSel = document.getElementById('supp-debt-filter');
            if (filterSel) filterSel.value = 'DEBT';
            renderSuppliersTable();
            document.getElementById('suppliers-tbody')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            showToast('Đang lọc danh sách Nhà cung cấp LCL còn nợ!');
        }

        function openTwoWayDebtOverviewModal() {
            const custDebtors = [];
            const suppCreditors = [];
            appState.customers.forEach(p => {
                const st = getPartnerLedgerStats(p);
                if (st.receivableDebt > 0) custDebtors.push({ partner: p, debt: st.receivableDebt });
                if (st.payableDebt > 0) suppCreditors.push({ partner: p, debt: st.payableDebt });
            });
            const totRecv = custDebtors.reduce((s, x) => s + x.debt, 0);
            const totPay = suppCreditors.reduce((s, x) => s + x.debt, 0);

            document.getElementById('timeline-item-title').textContent = 'Tổng Hợp Công Nợ 2 Chiều (Phải Thu Khách Hàng & Phải Trả NCC)';
            document.getElementById('timeline-item-meta').textContent = `Khách nợ LCL: ${formatVND(totRecv)} (${custDebtors.length} KH) • LCL nợ NCC: ${formatSensitiveVND(totPay)} (${suppCreditors.length} NCC)`;

            document.getElementById('timeline-item-body').innerHTML = `
                <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="p-3.5 rounded-2xl bg-rose-50/60 border border-rose-200 space-y-2.5">
                        <div class="flex items-center justify-between">
                            <span class="font-extrabold text-rose-900 text-xs">1. Khách Hàng Đang Nợ LCL (${custDebtors.length} KH)</span>
                            <span class="font-black text-rose-700">${formatVND(totRecv)}</span>
                        </div>
                        <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
                            ${custDebtors.length === 0
                                ? '<div class="py-4 text-center text-slate-400">Không có khách hàng nào đang nợ.</div>'
                                : custDebtors.map(x => `
                                    <div class="p-2.5 rounded-xl bg-white border border-rose-200 flex items-center justify-between gap-2">
                                        <div class="min-w-0">
                                            <div class="font-bold text-slate-900 truncate">${x.partner.name}</div>
                                            <div class="text-[11px] font-extrabold text-rose-600">Nợ: ${formatVND(x.debt)}</div>
                                        </div>
                                        <button type="button" onclick="openCustomerDebtModal('${x.partner.id}')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold text-[10px] shrink-0">Thu nợ</button>
                                    </div>
                                `).join('')}
                        </div>
                    </div>

                    <div class="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2.5">
                        <div class="flex items-center justify-between">
                            <span class="font-extrabold text-amber-950 text-xs">2. Nhà Cung Cấp LCL Đang Nợ (${suppCreditors.length} NCC)</span>
                            <span class="font-black text-amber-800">${formatSensitiveVND(totPay)}</span>
                        </div>
                        <div class="space-y-2 max-h-72 overflow-y-auto pr-1">
                            ${suppCreditors.length === 0
                                ? '<div class="py-4 text-center text-slate-400">LCL không nợ nhà cung cấp nào.</div>'
                                : suppCreditors.map(x => `
                                    <div class="p-2.5 rounded-xl bg-white border border-amber-200 flex items-center justify-between gap-2">
                                        <div class="min-w-0">
                                            <div class="font-bold text-slate-900 truncate">${x.partner.name}</div>
                                            <div class="text-[11px] font-extrabold text-amber-800">LCL nợ: ${formatSensitiveVND(x.debt)}</div>
                                        </div>
                                        <button type="button" onclick="openCustomerDebtModal('${x.partner.id}')" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[10px] shrink-0">Trả NCC</button>
                                    </div>
                                `).join('')}
                        </div>
                    </div>
                </div>
            `;
            openModal('modal-item-timeline');
        }

        function renderSuppliersTable() {
            const allSupps = appState.customers.filter(c => c.role === 'SUPPLIER' || c.role === 'BOTH').sort((a, b) => {
                const lastTs = (c) => {
                    let t = Number(c.updatedAtTs) || 0;
                    (appState.items || []).forEach(it => {
                        if (it.supplierId === c.id) {
                            const d = Date.parse(it.supplierInvoiceDate || it.importDate || it.date || '');
                            if (!isNaN(d) && d > t) t = d;
                        }
                    });
                    (appState.supplierPayments || []).forEach(pm => {
                        if (pm.supplierId === c.id) {
                            const d = Date.parse(pm.date || '');
                            if (!isNaN(d) && d > t) t = d;
                        }
                    });
                    return t;
                };
                return lastTs(b) - lastTs(a);
            });
            const totalImpAll = allSupps.reduce((s, c) => s + getPartnerLedgerStats(c).totalSupplied, 0);
            const totalPaidLedgerAll = (appState.supplierPayments || []).reduce((s, x) => s + (Number(x.amount) || 0), 0);
            const totalPaidAll = Math.max(totalPaidLedgerAll, allSupps.reduce((s, c) => s + getPartnerLedgerStats(c).totalPaidToSupp, 0));
            const totalOpeningPaidAll = (appState.supplierPayments || []).filter(x => (x.batchCodes || []).some(k => /đầu kỳ|dau ky|OPENING/i.test(k))).reduce((s, x) => s + (Number(x.amount) || 0), 0);
            const totalDebtAll = allSupps.reduce((s, c) => s + getPartnerLedgerStats(c).payableDebt, 0);
            const debtCount = allSupps.filter(c => getPartnerLedgerStats(c).payableDebt > 0).length;

            const kpiEl = document.getElementById('supp-kpi-strip');
            if (kpiEl) {
                if (!isAdminUser()) {
                    kpiEl.classList.add('hidden');
                    kpiEl.innerHTML = '';
                } else {
                    kpiEl.classList.remove('hidden');
                    kpiEl.innerHTML = `
                    <div class="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-slate-400">Tổng Giá Trị Nhập Hàng</div>
                        <div class="text-base font-black text-slate-900 mt-0.5">${formatSensitiveVND(totalImpAll)}</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white border border-emerald-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-emerald-700">Tổng Đã Thanh Toán NCC</div>
                        <div class="text-base font-black text-emerald-700 mt-0.5">${formatSensitiveVND(totalPaidAll)}</div>
                        ${totalOpeningPaidAll > 0 ? `<div class="text-[10px] text-slate-500 mt-0.5 whitespace-nowrap">Đầu kỳ: ${formatSensitiveVND(totalOpeningPaidAll)}</div>` : ''}
                    </div>
                    <div onclick="filterSuppliersWithDebtOnly()" title="Click để lọc & liệt kê ngay các Nhà cung cấp LCL đang còn nợ" class="cursor-pointer p-3.5 rounded-2xl bg-white border border-rose-200 hover:border-rose-500 hover:bg-rose-50/40 shadow-2xs transition">
                        <div class="text-[10px] font-bold uppercase text-rose-700 flex items-center justify-between">
                            <span>LCL Còn Nợ NCC Phải Trả</span>
                            <i class="fa-solid fa-filter text-rose-500"></i>
                        </div>
                        <div class="text-base font-black text-rose-600 mt-0.5">${formatSensitiveVND(totalDebtAll)}</div>
                        <div class="text-[10px] text-rose-600 font-semibold mt-0.5">Click xem DS NCC đang nợ →</div>
                    </div>
                    <div class="p-3.5 rounded-2xl bg-white border border-amber-200 shadow-2xs">
                        <div class="text-[10px] font-bold uppercase text-amber-700">Số NCC Đang Có Dư Nợ</div>
                        <div class="text-base font-black text-amber-800 mt-0.5">${debtCount} / ${allSupps.length} NCC</div>
                    </div>
                `;
                }
            }
            const badge = document.getElementById('supp-pay-count-badge');
            if (badge) badge.textContent = String((appState.supplierPayments || []).length);

            const tbody = document.getElementById('suppliers-tbody');
            if (!tbody) return;
            const q = (document.getElementById('supp-search')?.value || '').trim().toLowerCase();
            const filter = document.getElementById('supp-debt-filter')?.value || 'ALL';

            const _lastSuppTs = (c) => {
                let t = Number(c.updatedAtTs) || 0;
                (appState.items || []).forEach(it => {
                    if (it.supplierId === c.id) {
                        const d = Date.parse(it.supplierInvoiceDate || it.importDate || it.date || '');
                        if (!isNaN(d) && d > t) t = d;
                    }
                });
                (appState.supplierPayments || []).forEach(pm => {
                    if (pm.supplierId === c.id) {
                        const d = Date.parse(pm.date || '');
                        if (!isNaN(d) && d > t) t = d;
                    }
                });
                (appState.supplierReturns || []).forEach(rt => {
                    if (rt.supplierId === c.id) {
                        const d = Date.parse(rt.date || '');
                        if (!isNaN(d) && d > t) t = d;
                    }
                });
                return t;
            };
            const list = appState.customers.filter(c => {
                if (c.role !== 'SUPPLIER' && c.role !== 'BOTH') return false;
                const st = getPartnerLedgerStats(c);
                if (filter === 'DEBT' && st.payableDebt <= 0) return false;
                if (filter === 'TWO_WAY' && c.role !== 'BOTH') return false;
                if (q && !viMatch(`${c.name} ${c.phone} ${c.address}`, q)) return false;
                return true;
            }).sort((a, b) => {
                const diff = _lastSuppTs(b) - _lastSuppTs(a);
                if (diff !== 0) return diff;
                return (getPartnerLedgerStats(b).totalSupplied || 0) - (getPartnerLedgerStats(a).totalSupplied || 0);
            });

            tbody.innerHTML = list.length === 0
                ? `<tr><td colspan="5" class="py-8 text-center text-slate-400">Không tìm thấy nhà cung cấp nào.</td></tr>`
                : list.map(c => {
                    const st = getPartnerLedgerStats(c);
                    return `
                        <tr class="hover:bg-slate-50">
                            <td class="py-3 px-3.5">
                                <div onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-amber-700">${c.name}</div>
                                <div class="mt-1 flex flex-wrap gap-1">
                                    <span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold whitespace-nowrap inline-flex">NCC</span>
                                    ${c.role === 'BOTH' ? `<span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold whitespace-nowrap inline-flex">Kiêm KH</span>` : ''} ${getPartnerCreditAlert(c).badgesHtml}
                                </div>
                            </td>
                            <td class="py-3 px-3.5">
                                <div class="font-semibold text-slate-700">${c.phone || '—'}</div>
                                <div class="text-[11px] text-slate-500">${c.address || '—'}</div>
                            </td>
                            <td class="py-3 px-3.5 text-right font-bold text-slate-900">${formatSensitiveVND(st.totalSupplied)}<div class="text-[10px] text-slate-400 font-normal">${st.suppliedCount} sản phẩm</div></td>
                            <td class="py-3 px-3.5 text-right font-extrabold ${st.payableDebt > 0 ? 'text-rose-600' : 'text-emerald-600'}">${formatSensitiveVND(st.payableDebt)}</td>
                            <td class="py-3 px-3.5 text-right space-x-1 whitespace-nowrap">
                                ${st.payableDebt > 0 ? `<button onclick="openCustomerDebtModal('${c.id}')" title="Thanh toán công nợ NCC (Trả hết hoặc tự nhập số tiền)" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-[10px]"><i class="fa-solid fa-money-bill-wave mr-1"></i>Thanh toán</button>` : ''}
                                <button onclick="openNewImportForSupplier('${c.id}')" title="Nhập hàng mới từ NCC này" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px]"><i class="fa-solid fa-plus mr-1"></i>Nhập hàng</button>
                                <button onclick="openSupplierReturnModal('${c.id}')" title="Trả hàng lỗi / tồn kho cho NCC này" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[10px]"><i class="fa-solid fa-rotate-left mr-1"></i>Trả hàng</button>
                                <button onclick="openCustomerModal('${c.id}')" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="deletePartnerRecord('${c.id}')" title="Xóa nhà cung cấp" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                            </td>
                        </tr>
                    `;
                }).join('');
        }

        function openQuickPaySupplierModal() {
            const debtSupps = appState.customers.filter(c => (c.role === 'SUPPLIER' || c.role === 'BOTH') && getPartnerLedgerStats(c).payableDebt > 0);
            if (debtSupps.length === 0) {
                showToast('Hiện không có nhà cung cấp nào đang còn dư nợ!');
                return;
            }
            openCustomerDebtModal(debtSupps[0].id);
        }

        function deletePartnerRecord(partnerId) {
            const p = appState.customers.find(c => c.id === partnerId);
            if (!p) return;
            const st = getPartnerLedgerStats(p);
            const hasAnyItemHistory = appState.items.some(it => it.supplierId === partnerId || it.customerId === partnerId);
            const hasAnyOrderHistory = appState.orders.some(o => o.customerId === partnerId);
            const hasAnyPayHistory = (appState.supplierPayments || []).some(x => x.supplierId === partnerId) || (appState.customerPayments || []).some(x => x.customerId === partnerId);
            const hasAnyReturnHistory = (appState.supplierReturns || []).some(x => x.supplierId === partnerId) || (appState.returns || []).some(x => x.customerId === partnerId);
            const hasAnyFinanceHistory = (appState.financeRecords || []).some(x => x.customerId === partnerId);

            if (st.orderCount > 0 || st.suppliedCount > 0 || st.receivableDebt > 0 || st.payableDebt > 0 || hasAnyItemHistory || hasAnyOrderHistory || hasAnyPayHistory || hasAnyReturnHistory || hasAnyFinanceHistory) {
                showIntegrityGuardModal(`Không thể xóa đối tác <strong>${p.name}</strong> vì đã phát sinh giao dịch (<strong>${st.orderCount} đơn mua</strong>, <strong>${st.suppliedCount} sản phẩm nhập</strong>, phiếu trả hàng hoặc lịch sử thanh toán công nợ).`);
                return;
            }
            openDeleteConfirmModal(
                'Xác Nhận Xóa Đối Tác / Khách Hàng / NCC?',
                `Bạn có chắc chắn muốn xóa <strong>${p.name}</strong> (${p.phone || 'Chưa có SĐT'}) khỏi danh bạ không?`,
                () => {
                    appState.customers = appState.customers.filter(c => c.id !== partnerId);
                    saveState();
                    renderCustomersTable();
                    renderSuppliersTable();
                    renderSalesTab();
                    showToast(`Đã xóa "${p.name}" khỏi danh bạ!`);
                }
            );
        }

        // ==================== FINANCE (LỌC NHÓM THEO LOẠI PHIẾU THU/CHI + KHÁCH HÀNG) ====================
        function onFinanceTypeChange() {
            const type = document.getElementById('fin-type')?.value || 'EXPENSE';
            const catSel = document.getElementById('fin-category');
            const presetsBox = document.getElementById('fin-service-presets');
            if (!catSel) return;

            if (type === 'INCOME') {
                catSel.innerHTML = `
                    <option value="Thu dịch vụ cài Win / Cài đặt">Thu dịch vụ cài Win / Cài đặt</option>
                    <option value="Thu dịch vụ vệ sinh / Sửa lẻ">Thu dịch vụ vệ sinh / Sửa lẻ</option>
                    <option value="Thu dịch vụ phần mềm / Khác">Thu dịch vụ phần mềm / Khác</option>
                `;
                presetsBox?.classList.remove('hidden');
            } else {
                catSel.innerHTML = `
                    <option value="Tiền thuê nhà / mặt bằng">Tiền thuê nhà / mặt bằng</option>
                    <option value="Thuê nhân công / Lương">Thuê nhân công / Lương</option>
                    <option value="Tiền điện, nước, Internet">Tiền điện, nước, Internet</option>
                    <option value="Vật tư kỹ thuật / Keo tản nhiệt">Vật tư kỹ thuật / Keo tản nhiệt</option>
                    <option value="Cước vận chuyển / Ship">Cước vận chuyển / Ship</option>
                    <option value="Chi phí phát sinh khác">Chi phí phát sinh khác</option>
                `;
                presetsBox?.classList.add('hidden');
            }
        }

        function applyFinServicePreset(titleText, amountVal) {
            const titleInp = document.getElementById('fin-title');
            const amtInp = document.getElementById('fin-amount');
            if (titleInp) titleInp.value = titleText;
            if (amtInp) amtInp.value = formatDots(amountVal);
        }

        function toggleFinQuickCustomerBox() {
            document.getElementById('fin-quick-cust-box')?.classList.toggle('hidden');
        }

        function saveFinQuickCustomer() {
            const name = (document.getElementById('fin-new-cust-name')?.value || '').trim();
            if (!name) {
                showToast('Vui lòng nhập tên khách hàng mới!', 'error');
                return;
            }
            const newCust = {
                id: generateUniqueId('CUST', appState.customers),
                role: 'CUSTOMER',
                name,
                phone: (document.getElementById('fin-new-cust-phone')?.value || '').trim(),
                tax: '',
                address: '',
                note: 'Thêm nhanh từ mục Thu Chi / Dịch vụ lẻ'
            };
            appState.customers.unshift(newCust);
            saveState();
            document.getElementById('fin-new-cust-name').value = '';
            document.getElementById('fin-new-cust-phone').value = '';
            toggleFinQuickCustomerBox();
            populateFinanceCustomerSelect(newCust.id);
            showToast(`Đã thêm khách hàng "${name}"!`);
        }

        function populateFinanceCustomerSelect(selectedId = null) {
            const sel = document.getElementById('fin-customer-select');
            if (!sel) return;
            const cur = selectedId || sel.value;
            const buyers = appState.customers.filter(c => c.role === 'CUSTOMER' || c.role === 'BOTH');
            sel.innerHTML = `<option value="">-- Khách lẻ vãng lai / Không gắn tên KH --</option>` +
                buyers.map(c => `<option value="${c.id}">${c.name} ${c.phone ? '(' + c.phone + ')' : ''}</option>`).join('');
            if (cur) sel.value = cur;
        }

        function computeFundBalances() {
            let cashBal = 0;
            let bankBal = 0;
            const applyToFund = (fundCode, delta) => {
                if (fundCode === 'CASH') cashBal += delta;
                else bankBal += delta;
            };

            (appState.financeRecords || []).forEach(f => {
                const amt = Number(f.amount) || 0;
                const fund = f.fundAccount || ((f.title || '').toLowerCase().includes('ck') || (f.title || '').toLowerCase().includes('mb') ? 'MB_BANK' : 'CASH');
                if (f.type === 'TRANSFER') {
                    // v124.6: Chuyển quỹ nội bộ trừ quỹ nguồn & cộng đúng quỹ đích (không làm bay hơi tiền!)
                    const toFund = f.toFundAccount || (fund === 'CASH' ? 'MB_BANK' : 'CASH');
                    applyToFund(fund, -amt);
                    applyToFund(toFund, amt);
                } else {
                    const sign = f.type === 'INCOME' ? 1 : -1;
                    applyToFund(fund, sign * amt);
                }
            });

            (appState.customerPayments || []).forEach(cp => {
                // v124.6: Bỏ qua chứng từ bù trừ công nợ 2 chiều (không phát sinh tiền mặt / CK thực)
                if (cp.mode === 'OFFSET') return;
                const amt = Number(cp.amount) || 0;
                const noteNorm = typeof stripViTones === 'function' ? stripViTones(cp.note || '') : (cp.note || '').toLowerCase();
                if (noteNorm.includes('tien mat') || /\btm\b/.test(noteNorm)) cashBal += amt;
                else bankBal += amt;
            });

            (appState.supplierPayments || []).forEach(sp => {
                if (sp.mode === 'OFFSET' || (sp.method || '').toLowerCase().includes('bù trừ')) return;
                const amt = Number(sp.amount) || 0;
                const methodNorm = typeof stripViTones === 'function' ? stripViTones(sp.method || '') : (sp.method || '').toLowerCase();
                if (methodNorm.includes('tien mat') || /\btm\b/.test(methodNorm)) cashBal -= amt;
                else bankBal -= amt;
            });

            return { cashBal, bankBal };
        }

        function renderFinanceTab() {
            const catSel = document.getElementById('fin-category');
            if (catSel && catSel.options.length === 0) onFinanceTypeChange();
            populateFinanceCustomerSelect();

            const monthInp = document.getElementById('finance-month-filter');
            if (monthInp && !monthInp.value) monthInp.value = getTodayStr().slice(0, 7);
            const dateInp = document.getElementById('fin-date');
            if (dateInp && !dateInp.value) dateInp.value = getTodayStr();

            const month = monthInp?.value || getTodayStr().slice(0, 7);
            const showAllMonths = !!window._finShowAllMonths;
            const catFilter = document.getElementById('fin-cat-filter')?.value || 'ALL';
            const fundFilter = document.getElementById('fin-fund-filter')?.value || 'ALL';
            const typeFilter = document.getElementById('fin-type-filter')?.value || 'ALL';
            const searchQ = (typeof stripViTones === 'function')
                ? stripViTones(document.getElementById('fin-search-input')?.value || '')
                : (document.getElementById('fin-search-input')?.value || '').trim().toLowerCase();

            const monthFin = showAllMonths
                ? [...appState.financeRecords]
                : appState.financeRecords.filter(f => (f.date || '').startsWith(month));
            const isCustomerRefundFin = (f) => {
                if (!f || f.type !== 'EXPENSE') return false;
                const cat = String(f.category || '').toLowerCase();
                const ttl = String(f.title || '').toLowerCase();
                return cat.includes('hoàn tiền đổi') || ttl.includes('chi hoàn tiền khách');
            };
            const extraIncome = monthFin.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const totalExpense = monthFin.filter(f => f.type === 'EXPENSE' && !isCustomerRefundFin(f)).reduce((s, f) => s + (Number(f.amount) || 0), 0);

            let monthGross = 0;
            appState.orders.filter(o => showAllMonths || (o.date || '').startsWith(month)).forEach(o => {
                let cost = 0;
                (o.items || []).forEach(oi => {
                    const inv = appState.items.find(i => i.id === oi.itemId);
                    if (inv) cost += getItemTotalCost(inv);
                });
                monthGross += (Number(o.total) || 0) - cost;
            });

            const funds = computeFundBalances();
            if (document.getElementById('fin-fund-cash-bal')) document.getElementById('fin-fund-cash-bal').textContent = formatSensitiveVND(funds.cashBal);
            if (document.getElementById('fin-fund-bank-bal')) document.getElementById('fin-fund-bank-bal').textContent = formatSensitiveVND(funds.bankBal);

            document.getElementById('fin-month-income').textContent = formatSensitiveVND(extraIncome);
            document.getElementById('fin-month-expense').textContent = formatSensitiveVND(totalExpense);
            document.getElementById('fin-month-net').textContent = formatSensitiveVND(monthGross + extraIncome - totalExpense);

            const listEl = document.getElementById('finance-records-list');
            if (listEl) {
                const shown = monthFin.filter(f => {
                    if (catFilter !== 'ALL' && f.category !== catFilter) return false;
                    if (typeFilter !== 'ALL' && f.type !== typeFilter) return false;
                    if (fundFilter !== 'ALL' && (f.fundAccount || 'CASH') !== fundFilter && f.toFundAccount !== fundFilter) return false;
                    if (searchQ) {
                        const hay = (typeof stripViTones === 'function')
                            ? stripViTones(`${f.title || ''} ${f.category || ''} ${f.id || ''}`)
                            : `${f.title || ''} ${f.category || ''} ${f.id || ''}`.toLowerCase();
                        if (!hay.includes(searchQ)) return false;
                    }
                    return true;
                });

                const countBadge = document.getElementById('fin-list-count-badge');
                if (countBadge) countBadge.textContent = `${shown.length} phiếu`;

                const fundText = (code) => code === 'MB_BANK'
                    ? '<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[10px] font-bold">MB Bank</span>'
                    : code === 'OTHER_BANK'
                        ? '<span class="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[10px] font-bold">NH Khác</span>'
                        : '<span class="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">Tiền mặt</span>';

                const sumIn = shown.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
                const sumOut = shown.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
                const diffInOut = sumIn - sumOut;

                listEl.innerHTML = shown.length === 0
                    ? `<div class="py-10 text-center text-xs text-slate-400">Chưa có phiếu thu/chi nào khớp bộ lọc${showAllMonths ? '' : ' trong tháng ' + month}.</div>`
                    : `
                        <table class="w-full text-left border-collapse text-xs min-w-[680px]">
                            <thead class="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500 sticky top-0 z-10">
                                <tr>
                                    <th class="py-2.5 px-3">Ngày / Mã</th>
                                    <th class="py-2.5 px-3">Loại & Nhóm</th>
                                    <th class="py-2.5 px-3">Nội Dung / Diễn Giải</th>
                                    <th class="py-2.5 px-3 text-center">Quỹ</th>
                                    <th class="py-2.5 px-3 text-right">Thu (+)</th>
                                    <th class="py-2.5 px-3 text-right">Chi (−)</th>
                                    <th class="py-2.5 px-3 text-center w-16">Sửa/Xóa</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                                ${shown.map(f => {
                                    const cust = f.customerId ? appState.customers.find(c => c.id === f.customerId) : null;
                                    const isInc = f.type === 'INCOME';
                                    const isTr = f.type === 'TRANSFER';
                                    const typeBadge = isTr
                                        ? '<span class="px-1.5 py-0.5 rounded bg-blue-100 text-blue-800 text-[9px] font-extrabold">CHUYỂN QUỸ</span>'
                                        : isInc
                                            ? '<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">THU</span>'
                                            : '<span class="px-1.5 py-0.5 rounded bg-rose-100 text-rose-700 text-[9px] font-extrabold">CHI</span>';
                                    const fundCell = isTr
                                        ? `${fundText(f.fundAccount)} <span class="text-slate-400">→</span> ${fundText(f.toFundAccount || 'MB_BANK')}`
                                        : fundText(f.fundAccount);
                                    return `
                                        <tr class="hover:bg-slate-50/80 transition ${window._editingFinId === f.id ? 'bg-blue-50/70' : ''}">
                                            <td class="py-2.5 px-3 whitespace-nowrap">
                                                <div class="font-bold text-slate-800">${formatDate(f.date)}</div>
                                                <div class="text-[10px] font-mono-code text-slate-400">${f.id}</div>
                                            </td>
                                            <td class="py-2.5 px-3">
                                                <div>${typeBadge}</div>
                                                <div class="text-[11px] font-semibold text-slate-600 mt-0.5">${f.category || (isTr ? 'Chuyển quỹ nội bộ' : 'Khác')}</div>
                                            </td>
                                            <td class="py-2.5 px-3">
                                                <div class="font-bold text-slate-900">${f.title}</div>
                                                ${cust ? `<div class="text-[10px] text-slate-500 mt-0.5">KH: <strong onclick="openCustomerDebtModal('${cust.id}')" class="cursor-pointer text-blue-700 hover:underline">${cust.name}</strong></div>` : ''}
                                            </td>
                                            <td class="py-2.5 px-3 text-center whitespace-nowrap">${fundCell}</td>
                                            <td class="py-2.5 px-3 text-right font-extrabold text-emerald-700 whitespace-nowrap">${isInc ? '+' + formatSensitiveVND(f.amount) : (isTr ? '<span class="text-blue-600 font-bold">' + formatSensitiveVND(f.amount) + '</span>' : '<span class="text-slate-300">—</span>')}</td>
                                            <td class="py-2.5 px-3 text-right font-extrabold text-rose-600 whitespace-nowrap">${!isInc && !isTr ? '-' + formatSensitiveVND(f.amount) : '<span class="text-slate-300">—</span>'}</td>
                                            <td class="py-2.5 px-3 text-center whitespace-nowrap">
                                                <button type="button" onclick="editFinanceRecordV105('${f.id}')" title="Nạp lên form để sửa" class="p-1 text-slate-400 hover:text-blue-600"><i class="fa-solid fa-pen-to-square"></i></button>
                                                <button type="button" onclick="deleteFinanceRecord('${f.id}')" title="Xóa phiếu này" class="p-1 text-slate-400 hover:text-rose-600"><i class="fa-solid fa-trash"></i></button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                            <tfoot class="bg-slate-900 text-white font-extrabold text-xs sticky bottom-0">
                                <tr>
                                    <td colspan="4" class="py-2.5 px-3 text-right uppercase text-[10px] tracking-wide text-slate-300">Tổng cộng theo bộ lọc (Chênh lệch Thu − Chi: <span class="${diffInOut >= 0 ? 'text-emerald-400' : 'text-rose-400'}">${diffInOut >= 0 ? '+' : ''}${formatSensitiveVND(diffInOut)}</span>)</td>
                                    <td class="py-2.5 px-3 text-right text-emerald-400 whitespace-nowrap">+${formatSensitiveVND(sumIn)}</td>
                                    <td class="py-2.5 px-3 text-right text-rose-400 whitespace-nowrap">-${formatSensitiveVND(sumOut)}</td>
                                    <td></td>
                                </tr>
                            </tfoot>
                        </table>
                    `;
            }
        }

        function addFinanceRecord() {
            const type = document.getElementById('fin-type').value;
            const fundAccount = document.getElementById('fin-fund-account')?.value || 'CASH';
            const toFundAccount = type === 'TRANSFER' ? (document.getElementById('fin-to-fund-account')?.value || 'MB_BANK') : null;
            const category = type === 'TRANSFER' ? 'Chuyển quỹ nội bộ' : (document.getElementById('fin-category').value || 'Khác');
            const title = (document.getElementById('fin-title').value || '').trim();
            const amount = parseMoney(document.getElementById('fin-amount').value);
            const date = document.getElementById('fin-date').value || getTodayStr();
            const customerId = type === 'TRANSFER' ? null : (document.getElementById('fin-customer-select')?.value || null);
            if (!title || amount <= 0) {
                showToast('Vui lòng nhập nội dung và số tiền hợp lệ!', 'error');
                return;
            }
            if (type === 'TRANSFER' && fundAccount === toFundAccount) {
                showToast('Quỹ nguồn và Quỹ nhận không được trùng nhau!', 'error');
                return;
            }
            if (window._editingFinId) {
                const idx = appState.financeRecords.findIndex(x => x.id === window._editingFinId);
                if (idx !== -1) {
                    appState.financeRecords[idx] = { ...appState.financeRecords[idx], type, fundAccount, toFundAccount, category, title, amount, date, customerId };
                    appendAuditLog('Sửa phiếu thu/chi', title, `${formatVND(amount)} (${formatDate(date)})`);
                }
                cancelEditFinanceRecord(true);
                showToast('Đã cập nhật phiếu thu/chi!');
            } else {
                appState.financeRecords.unshift({
                    id: generateUniqueId(type === 'INCOME' ? 'PT' : type === 'TRANSFER' ? 'CQ' : 'PC', appState.financeRecords),
                    type, fundAccount, toFundAccount, category, title, amount, date, customerId
                });
                appendAuditLog(
                    type === 'INCOME' ? 'Tạo phiếu thu' : type === 'TRANSFER' ? 'Chuyển quỹ nội bộ' : 'Tạo phiếu chi',
                    title,
                    `${formatVND(amount)} • Quỹ: ${fundAccount === 'CASH' ? 'Tiền mặt' : fundAccount === 'MB_BANK' ? 'MB Bank' : 'NH khác'}`
                );
                showToast(type === 'TRANSFER' ? 'Đã ghi nhận chuyển quỹ nội bộ!' : 'Đã lưu phiếu thu/chi!');
            }
            document.getElementById('fin-title').value = '';
            document.getElementById('fin-amount').value = '0';
            saveState();
            renderFinanceTab();
            renderDashboard();
            if (typeof renderProfitChart === 'function') renderProfitChart();
            if (typeof window.renderPnl3TierReportV92 === 'function') window.renderPnl3TierReportV92();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('FINANCE_DRAFT');
        }

        function deleteFinanceRecord(id) {
            const rec = appState.financeRecords.find(x => x.id === id);
            if (!rec) return;
            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Thu / Chi?',
                `Bạn có chắc chắn muốn xóa phiếu <strong>${rec.title}</strong> (${formatVND(rec.amount)}) ngày <strong>${formatDate(rec.date)}</strong>?`,
                () => {
                    appState.financeRecords = appState.financeRecords.filter(x => x.id !== id);
                    appendAuditLog('Xóa phiếu thu/chi', rec.title, `${formatVND(rec.amount)} (${formatDate(rec.date)})`);
                    saveState();
                    renderFinanceTab();
                    renderDashboard();
                    showToast('Đã xóa phiếu thu/chi!');
                }
            );
        }

        function toggleReportExportMenu(ev) {
            if (ev) ev.stopPropagation();
            const menu = document.getElementById('report-export-menu');
            if (menu) menu.classList.toggle('hidden');
        }

        document.addEventListener('click', (e) => {
            const wrap = document.getElementById('report-export-dropdown-wrap');
            const menu = document.getElementById('report-export-menu');
            if (wrap && menu && !wrap.contains(e.target)) {
                menu.classList.add('hidden');
            }
        });

        function setReportPeriod(period) {
            currentReportPeriod = period || 'DAY';
            if (typeof window.renderPnl3TierReportV92 === 'function') setTimeout(() => window.renderPnl3TierReportV92(), 0);
            document.querySelectorAll('.rep-period-btn').forEach(btn => {
                if (btn.dataset.period === currentReportPeriod) {
                    btn.className = 'rep-period-btn px-3 py-1.5 rounded-lg bg-slate-900 text-white';
                } else {
                    btn.className = 'rep-period-btn px-3 py-1.5 rounded-lg text-slate-600 hover:bg-slate-100';
                }
            });
            // Render Lịch sử Thu nợ Khách hàng & Thanh toán nợ NCC trong tab Báo cáo
            const custPays = Array.isArray(appState.customerPayments) ? appState.customerPayments : [];
            const suppPays = Array.isArray(appState.supplierPayments) ? appState.supplierPayments : [];
            const totCustPay = custPays.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            const totSuppPay = suppPays.reduce((s, x) => s + (Number(x.amount) || 0), 0);
            if (document.getElementById('rep-cust-pay-total')) document.getElementById('rep-cust-pay-total').textContent = formatVND(totCustPay);
            if (document.getElementById('rep-supp-pay-total')) document.getElementById('rep-supp-pay-total').textContent = formatSensitiveVND(totSuppPay);

            const repCustPayBox = document.getElementById('rep-cust-payments-list');
            if (repCustPayBox) {
                repCustPayBox.innerHTML = custPays.length === 0
                    ? `<div class="py-6 text-center text-xs text-slate-400">Chưa có lịch sử thu nợ khách hàng.</div>`
                    : custPays.map(cp => {
                        const cust = appState.customers.find(c => c.id === cp.customerId);
                        return `
                            <div class="p-2.5 rounded-xl bg-emerald-50/50 border border-emerald-200 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <div class="font-bold text-slate-900 truncate">${cust?.name || 'Khách hàng'} <span class="font-normal text-[10px] text-slate-500">• ${formatDate(cp.date)}</span></div>
                                    <div class="text-[10px] text-slate-600 truncate">${cp.note || 'Thu công nợ'}</div>
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0">
                                    <span class="font-extrabold text-emerald-700 whitespace-nowrap">+${formatVND(cp.amount)}</span>
                                    <button type="button" onclick="printDebtPaymentVoucher('CUSTOMER', '${cp.id}')" title="In chứng từ thu nợ" class="px-2 py-1 rounded bg-emerald-600 text-white font-bold text-[10px]"><i class="fa-solid fa-print"></i></button>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            const repSuppPayBox = document.getElementById('rep-supp-payments-list');
            if (repSuppPayBox) {
                repSuppPayBox.innerHTML = suppPays.length === 0
                    ? `<div class="py-6 text-center text-xs text-slate-400">Chưa có lịch sử thanh toán nợ NCC.</div>`
                    : suppPays.map(sp => {
                        const supp = appState.customers.find(c => c.id === sp.supplierId);
                        return `
                            <div class="p-2.5 rounded-xl bg-amber-50/50 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <div class="font-bold text-slate-900 truncate">${supp?.name || 'Nhà cung cấp'} <span class="font-normal text-[10px] text-slate-500">• ${formatDate(sp.date)}</span></div>
                                    <div class="text-[10px] text-slate-600 truncate">${sp.note || 'Thanh toán nợ NCC'}</div>
                                </div>
                                <div class="flex items-center gap-1.5 shrink-0">
                                    <span class="font-extrabold text-amber-800 whitespace-nowrap">-${formatSensitiveVND(sp.amount)}</span>
                                    <button type="button" onclick="printDebtPaymentVoucher('SUPPLIER', '${sp.id}')" title="In chứng từ thanh toán NCC" class="px-2 py-1 rounded bg-amber-600 text-white font-bold text-[10px]"><i class="fa-solid fa-print"></i></button>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            renderProfitChart();
        }

        function scrollToReportSection(sectionId) {
            const el = document.getElementById(sectionId);
            if (el) {
                el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                el.classList.add('ring-2', 'ring-indigo-400');
                setTimeout(() => el.classList.remove('ring-2', 'ring-indigo-400'), 1400);
            }
        }

        function getPeriodBucketKey(dateStr, period) {
            const raw = String(dateStr || getTodayStr()).slice(0, 10);
            if (period === 'YEAR') return raw.slice(0, 4);
            if (period === 'MONTH') return raw.slice(0, 7);
            if (period === 'WEEK') {
                const d = new Date(raw + 'T00:00:00');
                if (isNaN(d.getTime())) return raw;
                const day = d.getDay() || 7;
                d.setDate(d.getDate() - day + 1);
                const yyyy = d.getFullYear();
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const dd = String(d.getDate()).padStart(2, '0');
                return `Tuần ${dd}/${mm}/${yyyy}`;
            }
            return raw;
        }

        function renderReportsTab() {
            const totalRev = appState.orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
            let totalCost = 0;
            const prodProfitMap = new Map();

            const ordersTbody = document.getElementById('report-orders-tbody');
            const orderRowsHtml = appState.orders.map(o => {
                const c = appState.customers.find(x => x.id === o.customerId);
                let orderCost = 0;
                (o.items || []).forEach(oi => {
                    const inv = appState.items.find(i => i.id === oi.itemId);
                    const cCost = inv ? getItemTotalCost(inv) : 0;
                    orderCost += cCost;

                    const pName = oi.name || 'Sản phẩm';
                    if (!prodProfitMap.has(pName)) prodProfitMap.set(pName, { name: pName, count: 0, rev: 0, cost: 0, profit: 0 });
                    const pm = prodProfitMap.get(pName);
                    pm.count++;
                    pm.rev += Number(oi.price) || 0;
                    pm.cost += cCost;
                    pm.profit += (Number(oi.price) || 0) - cCost;
                });
                totalCost += orderCost;
                const gross = (Number(o.total) || 0) - orderCost;
                return `
                    <tr onclick="openOrderDetailModal('${o.id}')" class="cursor-pointer hover:bg-blue-50/60">
                        <td class="py-2.5 px-3 font-mono-code font-bold text-blue-700">${o.id}<div class="text-[10px] text-slate-400 font-sans">${formatDate(o.date)}</div></td>
                        <td class="py-2.5 px-3 font-semibold text-slate-800">${c ? c.name : 'Khách lẻ'}</td>
                        <td class="py-2.5 px-3 text-right font-bold">${formatVND(o.total)}</td>
                        <td class="py-2.5 px-3 text-right text-slate-500">${formatSensitiveVND(orderCost)}</td>
                        <td class="py-2.5 px-3 text-right font-extrabold ${gross >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatSensitiveVND(gross)}</td>
                    </tr>
                `;
            }).join('');

            if (ordersTbody) {
                ordersTbody.innerHTML = orderRowsHtml || `<tr><td colspan="5" class="py-6 text-center text-slate-400">Chưa có dữ liệu đơn hàng.</td></tr>`;
            }

            const grossProfit = totalRev - totalCost;
            const extraInc = appState.financeRecords.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const totalExp = appState.financeRecords.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const netProfit = grossProfit + extraInc - totalExp;

            document.getElementById('rep-kpi-rev').textContent = formatSensitiveVND(totalRev);
            document.getElementById('rep-kpi-gross').textContent = formatSensitiveVND(grossProfit);
            document.getElementById('rep-kpi-exp').textContent = formatSensitiveVND(totalExp);
            document.getElementById('rep-kpi-net').textContent = formatSensitiveVND(netProfit);

            const prodBox = document.getElementById('report-products-list');
            if (prodBox) {
                const prods = Array.from(prodProfitMap.values()).sort((a, b) => b.profit - a.profit);
                prodBox.innerHTML = prods.length === 0
                    ? `<div class="py-6 text-center text-slate-400">Chưa có dữ liệu bán sản phẩm.</div>`
                    : prods.map(p => `
                        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-xs">
                            <div class="min-w-0">
                                <div class="font-bold text-slate-900 truncate">${p.name}</div>
                                <div class="text-[10px] text-slate-500">Đã bán: ${p.count} SP • Doanh thu: ${formatVND(p.rev)}</div>
                            </div>
                            <div class="font-extrabold text-emerald-700 shrink-0">+${formatSensitiveVND(p.profit)}</div>
                        </div>
                    `).join('');
            }

            renderProfitChart();
        }

        function openPeriodOrdersModal(bucketKey, displayLabel) {
            const matchedOrders = appState.orders.filter(o => getPeriodBucketKey(o.date, currentReportPeriod) === bucketKey);
            const periodNames = { DAY: 'Ngày', WEEK: 'Tuần', MONTH: 'Tháng', YEAR: 'Năm' };
            const pName = periodNames[currentReportPeriod] || 'Kỳ';

            document.getElementById('period-orders-modal-title').textContent = `Chi Tiết Tài Chính & Đơn Hàng — ${pName} ${displayLabel}`;

            const totalRev = matchedOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
            const totalPaid = matchedOrders.reduce((s, o) => s + (Number(o.paidAmount) || 0), 0);
            const totalDebt = Math.max(0, totalRev - totalPaid);

            let totalProfit = 0;
            const rowsHtml = matchedOrders.map((o, idx) => {
                const c = appState.customers.find(x => x.id === o.customerId);
                let orderCost = 0;
                const groupedModalItems = new Map();
                (o.items || []).forEach(oi => {
                    const inv = appState.items.find(i => i.id === oi.itemId);
                    const cost = inv ? getItemTotalCost(inv) : 0;
                    orderCost += cost;
                    const gKey = `${(oi.name || '').trim().toLowerCase()}__${Number(oi.price) || 0}`;
                    if (!groupedModalItems.has(gKey)) {
                        groupedModalItems.set(gKey, {
                            itemId: oi.itemId,
                            name: oi.name,
                            serial: oi.serial || '',
                            price: Number(oi.price) || 0,
                            qty: 0
                        });
                    }
                    groupedModalItems.get(gKey).qty += 1;
                });

                const itemRows = Array.from(groupedModalItems.values()).map(g => `
                    <tr class="border-b border-slate-100 last:border-b-0">
                        <td class="py-1 pr-2 text-slate-900 font-semibold leading-snug">
                            <span onclick="openItemTimelineModal('${g.itemId}')" class="cursor-pointer hover:text-blue-600">${g.name}</span>
                            ${g.qty === 1 && g.serial ? `<span class="ml-1 font-mono-code text-[10px] text-slate-400">(${g.serial})</span>` : ''}
                        </td>
                        <td class="py-1 px-1.5 text-center whitespace-nowrap">
                            <span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-extrabold text-[10px]">${g.qty}</span>
                        </td>
                        <td class="py-1 px-1.5 text-right whitespace-nowrap text-[10px] text-slate-500">${formatDots(g.price)}đ</td>
                        <td class="py-1 pl-1.5 text-right whitespace-nowrap text-[11px] font-bold text-slate-800">${formatDots(g.qty * g.price)}đ</td>
                    </tr>
                `).join('');
                const itemsHtml = groupedModalItems.size === 0 ? '' : `
                    <table class="w-full text-left border-collapse text-[11px]">
                        <thead>
                            <tr class="text-[9px] uppercase text-slate-400 border-b border-slate-200">
                                <th class="pb-1 pr-2 font-bold">Tên sản phẩm</th>
                                <th class="pb-1 px-1.5 text-center font-bold">SL</th>
                                <th class="pb-1 px-1.5 text-right font-bold">Đơn giá</th>
                                <th class="pb-1 pl-1.5 text-right font-bold">Thành tiền</th>
                            </tr>
                        </thead>
                        <tbody>${itemRows}</tbody>
                    </table>
                `;

                const profit = (Number(o.total) || 0) - orderCost;
                totalProfit += profit;
                const debt = Math.max(0, (Number(o.total) || 0) - (Number(o.paidAmount) || 0));

                return `
                    <tr class="hover:bg-slate-50 align-top">
                        <td class="py-2.5 px-3 text-center font-bold text-slate-500">${idx + 1}</td>
                        <td class="py-2.5 px-3">
                            <div onclick="openOrderDetailModal('${o.id}')" class="cursor-pointer font-mono-code font-extrabold text-blue-700 hover:underline">${o.id}</div>
                            <div class="text-[10px] text-slate-500">${formatDate(o.date)}</div>
                        </td>
                        <td class="py-2.5 px-3">
                            ${c
                                ? `<div onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">${c.name}</div><div class="text-[10px] text-slate-500">${c.phone || ''}</div>`
                                : '<span class="text-slate-400">Khách lẻ</span>'}
                        </td>
                        <td class="py-2.5 px-3 space-y-1">${itemsHtml || '<span class="text-slate-400">—</span>'}</td>
                        <td class="py-2.5 px-3 text-right whitespace-nowrap">
                            <div class="font-extrabold text-red-600">${formatVND(o.total)}</div>
                            <div class="text-[10px] ${debt > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600'}">${debt > 0 ? 'Nợ: ' + formatVND(debt) : 'Đã thu đủ'}</div>
                        </td>
                        <td class="py-2.5 px-3 text-right font-semibold text-slate-600 whitespace-nowrap">${formatSensitiveVND(orderCost)}</td>
                        <td class="py-2.5 px-3 text-right font-extrabold whitespace-nowrap ${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatSensitiveVND(profit)}</td>
                        <td class="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                            <button onclick="openOrderDetailModal('${o.id}')" class="px-2 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px]">NCC</button>
                            <button onclick="openInvoicePrintPreview('${o.id}')" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-[10px]">In HĐ</button>
                        </td>
                    </tr>
                `;
            }).join('');

            document.getElementById('period-orders-modal-subtitle').innerHTML =
                `Tổng doanh thu kỳ: <strong class="text-red-600">${formatVND(totalRev)}</strong> • Đã thu: <strong class="text-emerald-700">${formatVND(totalPaid)}</strong> • Còn nợ: <strong class="text-rose-600">${formatVND(totalDebt)}</strong> • Tổng lãi gộp: <strong class="text-indigo-700">${formatSensitiveVND(totalProfit)}</strong>`;

            const matchedReturns = (appState.returns || []).filter(r => getPeriodBucketKey(r.date, currentReportPeriod) === bucketKey);
            const returnsBlockHtml = matchedReturns.length === 0 ? '' : `
                <div class="mt-4 space-y-2">
                    <div class="font-extrabold text-amber-900 text-xs flex items-center gap-1.5">
                        <i class="fa-solid fa-rotate-left text-amber-600"></i> Phiếu Khách Hàng Hoàn Trả / Đổi Hàng Trong Kỳ (${matchedReturns.length} phiếu):
                    </div>
                    <div class="overflow-x-auto border border-amber-200 rounded-xl">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead class="bg-amber-50 text-[10px] uppercase text-amber-900">
                                <tr>
                                    <th class="py-2 px-3">Mã Phiếu Trả</th>
                                    <th class="py-2 px-3">Khách Hàng</th>
                                    <th class="py-2 px-3">Nội Dung Hoàn Trả / Đổi</th>
                                    <th class="py-2 px-3 text-right">Giá Trị Hoàn Lại</th>
                                    <th class="py-2 px-3 text-right">In Biên Bản</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-amber-100">
                                ${matchedReturns.map(mr => `
                                    <tr class="hover:bg-amber-50/40">
                                        <td class="py-2 px-3 font-mono-code font-bold text-amber-800">${mr.id}</td>
                                        <td class="py-2 px-3 font-bold text-slate-900">${mr.customerName || 'Khách lẻ'}</td>
                                        <td class="py-2 px-3 text-slate-700">${mr.summaryText}</td>
                                        <td class="py-2 px-3 text-right font-extrabold text-rose-600">-${formatVND(mr.totalReturnCredit || 0)}</td>
                                        <td class="py-2 px-3 text-right">
                                            <button type="button" onclick="printReturnReceipt('${mr.id}')" class="px-2 py-1 rounded bg-amber-600 text-white font-bold text-[10px]">In Biên Bản</button>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;

            const matchedFin = (appState.financeRecords || []).filter(f => getPeriodBucketKey(f.date, currentReportPeriod) === bucketKey);
            const incomeRecs = matchedFin.filter(f => f.type !== 'EXPENSE');
            const expenseRecs = matchedFin.filter(f => f.type === 'EXPENSE' && !(String(f.category || '').toLowerCase().includes('hoàn tiền đổi') || String(f.title || '').toLowerCase().includes('chi hoàn tiền khách')));
            const totalOtherIncome = incomeRecs.reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const totalExpense = expenseRecs.reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const netProfitPeriod = totalProfit + totalOtherIncome - totalExpense;

            document.getElementById('period-orders-modal-subtitle').innerHTML =
                `Doanh thu: <strong class="text-blue-700">${formatVND(totalRev)}</strong> • Lãi gộp: <strong class="text-emerald-700">${formatSensitiveVND(totalProfit)}</strong> • Thu khác: <strong class="text-teal-700">+${formatVND(totalOtherIncome)}</strong> • Chi phí: <strong class="text-rose-600">-${formatVND(totalExpense)}</strong> • Lãi ròng: <strong class="${netProfitPeriod >= 0 ? 'text-indigo-700' : 'text-rose-700'}">${formatSensitiveVND(netProfitPeriod)}</strong>`;

            const renderFinTableRows = (list, isInc) => list.map((f, i) => {
                const fundLbl = f.fundAccount === 'MB_BANK' ? 'MB Bank' : (f.fundAccount === 'OTHER_BANK' ? 'NH Khác' : 'Tiền mặt');
                return `
                    <tr class="hover:bg-slate-50">
                        <td class="py-2 px-3 text-center font-bold text-slate-400">${i + 1}</td>
                        <td class="py-2 px-3 whitespace-nowrap text-slate-600">${formatDate(f.date)}</td>
                        <td class="py-2 px-3 font-semibold text-slate-700">${f.category || 'Khác'}</td>
                        <td class="py-2 px-3 font-bold text-slate-900">${f.title || '-'} <span class="ml-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 text-[10px] font-semibold">${fundLbl}</span></td>
                        <td class="py-2 px-3 text-right font-extrabold whitespace-nowrap ${isInc ? 'text-emerald-700' : 'text-rose-600'}">${isInc ? '+' : '-'}${formatVND(f.amount)}</td>
                    </tr>
                `;
            }).join('');

            const summaryStripHtml = `
                <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div class="p-3 rounded-xl bg-blue-50/70 border border-blue-200">
                        <div class="text-[10px] font-bold uppercase text-blue-700">1. Bán hàng (${matchedOrders.length} đơn)</div>
                        <div class="text-sm font-black text-slate-900 mt-0.5">${formatVND(totalRev)}</div>
                        <div class="text-[10px] text-emerald-700 font-bold">Lãi gộp: ${formatSensitiveVND(totalProfit)}</div>
                    </div>
                    <div class="p-3 rounded-xl bg-teal-50/70 border border-teal-200">
                        <div class="text-[10px] font-bold uppercase text-teal-700">2. Thu khác (${incomeRecs.length} phiếu)</div>
                        <div class="text-sm font-black text-teal-700 mt-0.5">+${formatVND(totalOtherIncome)}</div>
                        <div class="text-[10px] text-slate-500">Dịch vụ, hoàn phí...</div>
                    </div>
                    <div class="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
                        <div class="text-[10px] font-bold uppercase text-rose-700">3. Chi phí (${expenseRecs.length} khoản)</div>
                        <div class="text-sm font-black text-rose-600 mt-0.5">-${formatVND(totalExpense)}</div>
                        <div class="text-[10px] text-slate-500">Xăng xe, lãi NH, ship...</div>
                    </div>
                    <div class="p-3 rounded-xl ${netProfitPeriod >= 0 ? 'bg-slate-900 text-white border border-slate-800' : 'bg-rose-950 text-white border border-rose-900'}">
                        <div class="text-[10px] font-bold uppercase text-slate-300">Lãi / Lỗ Ròng Cuối Kỳ</div>
                        <div class="text-sm font-black mt-0.5 ${netProfitPeriod >= 0 ? 'text-emerald-400' : 'text-rose-300'}">${formatSensitiveVND(netProfitPeriod)}</div>
                        <div class="text-[10px] text-slate-400">Lãi gộp + Thu khác − Chi</div>
                    </div>
                </div>
            `;

            const ordersSectionHtml = `
                <div class="space-y-2">
                    <div class="flex items-center justify-between">
                        <h4 class="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                            <span class="w-5 h-5 rounded-md bg-blue-600 text-white inline-flex items-center justify-center text-[10px] font-black">1</span>
                            Đơn Xuất Bán & Lợi Nhuận Gộp (${matchedOrders.length} đơn)
                        </h4>
                        <span class="text-[11px] font-extrabold text-emerald-700">Tổng lãi gộp: ${formatSensitiveVND(totalProfit)}</span>
                    </div>
                    ${matchedOrders.length === 0
                        ? `<div class="py-4 px-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400">Không có đơn xuất bán nào phát sinh trong kỳ này.</div>`
                        : `<div class="overflow-x-auto border border-slate-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
                                    <tr>
                                        <th class="py-2 px-3 w-9 text-center">STT</th>
                                        <th class="py-2 px-3">Mã Đơn / Ngày</th>
                                        <th class="py-2 px-3">Khách Hàng</th>
                                        <th class="py-2 px-3">Sản Phẩm Đã Bán & Giá Từng Món</th>
                                        <th class="py-2 px-3 text-right">Doanh Thu</th>
                                        <th class="py-2 px-3 text-right">Giá Vốn</th>
                                        <th class="py-2 px-3 text-right">Lãi Gộp</th>
                                        <th class="py-2 px-3 text-right">Thao Tác</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100">${rowsHtml}</tbody>
                            </table>
                        </div>`
                    }
                    ${returnsBlockHtml}
                </div>
            `;

            const incomeSectionHtml = `
                <div class="space-y-2 pt-2 border-t border-slate-100">
                    <div class="flex items-center justify-between">
                        <h4 class="font-extrabold text-teal-900 text-xs flex items-center gap-1.5">
                            <span class="w-5 h-5 rounded-md bg-teal-600 text-white inline-flex items-center justify-center text-[10px] font-black">2</span>
                            Chi Tiết Các Khoản Thu Khác (${incomeRecs.length} khoản)
                        </h4>
                        <span class="text-[11px] font-extrabold text-teal-700">Tổng thu khác: +${formatVND(totalOtherIncome)}</span>
                    </div>
                    ${incomeRecs.length === 0
                        ? `<div class="py-3.5 px-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400">Không có khoản thu dịch vụ / thu khác nào trong kỳ này.</div>`
                        : `<div class="overflow-x-auto border border-teal-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-teal-50 text-[10px] uppercase text-teal-900">
                                    <tr>
                                        <th class="py-2 px-3 w-9 text-center">STT</th>
                                        <th class="py-2 px-3">Ngày</th>
                                        <th class="py-2 px-3">Nhóm Dịch Vụ / Thu</th>
                                        <th class="py-2 px-3">Nội Dung Khoản Thu</th>
                                        <th class="py-2 px-3 text-right">Số Tiền</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-teal-100">${renderFinTableRows(incomeRecs, true)}</tbody>
                            </table>
                        </div>`
                    }
                </div>
            `;

            const expenseSectionHtml = `
                <div class="space-y-2 pt-2 border-t border-slate-100">
                    <div class="flex items-center justify-between">
                        <h4 class="font-extrabold text-rose-900 text-xs flex items-center gap-1.5">
                            <span class="w-5 h-5 rounded-md bg-rose-600 text-white inline-flex items-center justify-center text-[10px] font-black">3</span>
                            Chi Tiết Toàn Bộ Các Khoản Chi Trong Kỳ (${expenseRecs.length} khoản)
                        </h4>
                        <span class="text-[11px] font-extrabold text-rose-600">Tổng chi phí: -${formatVND(totalExpense)}</span>
                    </div>
                    ${expenseRecs.length === 0
                        ? `<div class="py-3.5 px-3 rounded-xl border border-dashed border-slate-200 text-center text-slate-400">Không có khoản chi tiêu vận hành nào phát sinh trong kỳ này.</div>`
                        : `<div class="overflow-x-auto border border-rose-200 rounded-xl">
                            <table class="w-full text-left border-collapse text-xs">
                                <thead class="bg-rose-50 text-[10px] uppercase text-rose-900">
                                    <tr>
                                        <th class="py-2 px-3 w-9 text-center">STT</th>
                                        <th class="py-2 px-3">Ngày</th>
                                        <th class="py-2 px-3">Nhóm Chi Phí</th>
                                        <th class="py-2 px-3">Nội Dung Chi Tiêu (Xăng xe, lãi NH, ship...)</th>
                                        <th class="py-2 px-3 text-right">Số Tiền</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-rose-100">${renderFinTableRows(expenseRecs, false)}</tbody>
                            </table>
                        </div>`
                    }
                </div>
            `;

            document.getElementById('period-orders-modal-body').innerHTML = `
                <div class="space-y-4">
                    ${summaryStripHtml}
                    ${ordersSectionHtml}
                    ${incomeSectionHtml}
                    ${expenseSectionHtml}
                </div>
            `;

            openModal('modal-period-orders');
        }

        function renderProfitChart() {
            const box = document.getElementById('profit-svg-chart-box');
            if (!box) return;

            const showRev = document.getElementById('chart-toggle-rev')?.checked;
            const showGross = document.getElementById('chart-toggle-gross')?.checked;
            const showExp = document.getElementById('chart-toggle-exp')?.checked;
            const showNet = document.getElementById('chart-toggle-net')?.checked;

            const periodNames = { DAY: 'Ngày', WEEK: 'Tuần', MONTH: 'Tháng', YEAR: 'Năm' };
            const titleEl = document.getElementById('rep-period-history-title');
            if (titleEl) titleEl.textContent = `Lịch Sử Doanh Thu & Lợi Nhuận Liệt Kê Theo Từng ${periodNames[currentReportPeriod] || 'Kỳ'}`;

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
                const b = ensureBucket(r.date);
                b.returnCount += 1;
                b.returnVal += Number(r.totalReturnCredit) || 0;
            });

            appState.financeRecords.forEach(f => {
                const b = ensureBucket(f.date);
                if (f.type === 'EXPENSE') b.exp += Number(f.amount) || 0;
                else b.svc += Number(f.amount) || 0;
            });

            const allSorted = Array.from(buckets.values()).sort((a, b) => b.sortKey.localeCompare(a.sortKey));
            allSorted.forEach(d => { d.net = d.gross + d.svc - d.exp; });

            const histTbody = document.getElementById('rep-period-history-tbody');
            if (histTbody) {
                histTbody.innerHTML = allSorted.length === 0
                    ? `<tr><td colspan="8" class="py-5 text-center text-slate-400">Chưa có dữ liệu phát sinh.</td></tr>`
                    : allSorted.map(d => `
                        <tr onclick="openPeriodOrdersModal('${d.sortKey}', '${d.fullLabel.replace(/'/g, "\\'")}')" class="hover:bg-blue-50/70 cursor-pointer transition">
                            <td class="py-2 px-3 font-extrabold text-slate-900">${d.fullLabel}</td>
                            <td class="py-2 px-3 text-center space-y-1">
                                <button type="button" onclick="event.stopPropagation(); openPeriodOrdersModal('${d.sortKey}', '${d.fullLabel.replace(/'/g, "\\'")}')" class="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white font-extrabold text-[11px] transition shadow-2xs">
                                    ${d.orderCount} đơn xuất <i class="fa-solid fa-arrow-up-right-from-square ml-1 text-[9px]"></i>
                                </button>
                                ${d.returnCount > 0 ? `<div><span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[10px]">Hoàn trả: ${d.returnCount} phiếu (-${formatDots(d.returnVal)}đ)</span></div>` : ''}
                            </td>
                            <td class="py-2 px-3 text-right font-bold">${formatSensitiveVND(d.rev)}</td>
                            <td class="py-2 px-3 text-right text-slate-500">${formatSensitiveVND(d.cost)}</td>
                            <td class="py-2 px-3 text-right font-bold text-emerald-700">${formatSensitiveVND(d.gross)}</td>
                            <td class="py-2 px-3 text-right text-teal-700">+${formatSensitiveVND(d.svc)}</td>
                            <td class="py-2 px-3 text-right text-rose-600">-${formatSensitiveVND(d.exp)}</td>
                            <td class="py-2 px-3 text-right font-extrabold ${d.net >= 0 ? 'text-indigo-700' : 'text-rose-600'}">${formatSensitiveVND(d.net)}</td>
                        </tr>
                    `).join('');
            }

            const data = [...allSorted].reverse().slice(-8);

            if (data.length === 0) {
                box.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">Chưa có dữ liệu biểu đồ cho kỳ này.</div>`;
                return;
            }

            const maxVal = Math.max(1000000, ...data.map(d => Math.max(
                showRev ? d.rev : 0,
                showGross ? Math.abs(d.gross) : 0,
                showExp ? d.exp : 0,
                showNet ? Math.abs(d.net) : 0
            )));

            const width = Math.max(560, data.length * 88);
            const height = 220;
            const padL = 55, padB = 34, padT = 20;
            const chartH = height - padB - padT;
            const colGroupW = (width - padL - 20) / data.length;

            let svg = `<svg viewBox="0 0 ${width} ${height}" class="w-full h-56 font-sans">`;
            for (let i = 0; i <= 4; i++) {
                const y = padT + (chartH * i) / 4;
                const valM = Math.round(((maxVal * (4 - i)) / 4) / 1000000 * 10) / 10;
                svg += `<line x1="${padL}" y1="${y}" x2="${width - 10}" y2="${y}" stroke="#e2e8f0" stroke-dasharray="3,3"/>`;
                svg += `<text x="${padL - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${valM}tr</text>`;
            }

            let netPoints = [];
            data.forEach((d, idx) => {
                const baseX = padL + idx * colGroupW + colGroupW * 0.18;
                const barW = Math.min(16, (colGroupW * 0.64) / 3);

                if (showRev) {
                    const h = (d.rev / maxVal) * chartH;
                    svg += `<rect x="${baseX}" y="${padT + chartH - h}" width="${barW}" height="${h}" rx="3" fill="#2563eb"><title>Doanh thu: ${formatVND(d.rev)}</title></rect>`;
                }
                if (showGross) {
                    const h = (Math.max(0, d.gross) / maxVal) * chartH;
                    svg += `<rect x="${baseX + barW + 2}" y="${padT + chartH - h}" width="${barW}" height="${h}" rx="3" fill="#10b981"><title>Lãi gộp: ${formatVND(d.gross)}</title></rect>`;
                }
                if (showExp) {
                    const h = (d.exp / maxVal) * chartH;
                    svg += `<rect x="${baseX + (barW + 2) * 2}" y="${padT + chartH - h}" width="${barW}" height="${h}" rx="3" fill="#f43f5e"><title>Chi phí: ${formatVND(d.exp)}</title></rect>`;
                }

                const centerX = padL + idx * colGroupW + colGroupW / 2;
                const netY = padT + chartH - (Math.max(0, d.net) / maxVal) * chartH;
                netPoints.push({ x: centerX, y: netY, val: d.net });

                svg += `<text x="${centerX}" y="${height - 10}" text-anchor="middle" font-size="10" font-weight="600" fill="#334155">${d.label}</text>`;
            });

            if (showNet && netPoints.length > 0) {
                const poly = netPoints.map(p => `${p.x},${p.y}`).join(' ');
                svg += `<polyline fill="none" stroke="#4f46e5" stroke-width="2.5" points="${poly}"/>`;
                netPoints.forEach(p => {
                    svg += `<circle cx="${p.x}" cy="${p.y}" r="4" fill="#4f46e5" stroke="#fff" stroke-width="1.5"><title>Lợi nhuận ròng: ${formatVND(p.val)}</title></circle>`;
                });
            }
            svg += `</svg>`;
            box.innerHTML = svg;
        }

        // XUẤT EXCEL (.CSV) TẤT CẢ CÁC HẠNG MỤC
        function exportReportExcel(mode) {
            if (!isAdminUser() && mode !== 'INVENTORY') {
                showToast('Tài khoản Nhân viên chỉ được xuất báo cáo Kiểm Kho!', 'error');
                return;
            }

            const xmlEscape = (v) => String(v ?? '')
                .split('&').join('&amp;')
                .split('<').join('&lt;')
                .split('>').join('&gt;')
                .split('"').join('&quot;');

            const buildSheetXml = (sheetName, rows) => {
                const trs = rows.map(r => {
                    const cells = r.map(val => {
                        const isNum = typeof val === 'number' && !Number.isNaN(val);
                        const typeAttr = isNum ? 'Number' : 'String';
                        return `<Cell><Data ss:Type="${typeAttr}">${xmlEscape(val)}</Data></Cell>`;
                    }).join('');
                    return `<Row>${cells}</Row>`;
                }).join('');
                return `<Worksheet ss:Name="${xmlEscape(sheetName.slice(0, 31))}"><Table>${trs}</Table></Worksheet>`;
            };

            const sheets = [];
            let fileName = `BaoCao_LCL_${getTodayStr()}.xls`;

            if (mode === 'INVENTORY') {
                fileName = `KiemKho_LCL_${getTodayStr()}.xls`;
                const invRows = [['Mã SP', 'Danh Mục', 'Tên Sản Phẩm', 'Serial / Tag', 'Nhà Cung Cấp', 'Ngày Nhập', 'Giá Vốn (VND)', 'Giá Bán (VND)', 'Trạng Thái']];
                appState.items.forEach(it => {
                    const supp = appState.customers.find(c => c.id === it.supplierId);
                    invRows.push([
                        it.id, it.category, it.name, formatSerialDisplay(it),
                        supp?.name || 'Nhập lẻ', it.importDate || '',
                        isAdminUser() ? (Number(it.importPrice) || 0) : 0,
                        Number(it.sellPrice) || 0, it.status
                    ]);
                });
                sheets.push(buildSheetXml('KiemKho', invRows));
            } else {
                fileName = `DoanhThu_CongNo_LCL_${getTodayStr()}.xls`;
                const revRows = [['Mã Đơn', 'Ngày Bán', 'Khách Hàng', 'Doanh Thu (VND)', 'Giá Vốn (VND)', 'Lợi Nhuận Gộp (VND)', 'Đã Thu (VND)', 'Còn Nợ (VND)']];
                appState.orders.forEach(o => {
                    const c = appState.customers.find(x => x.id === o.customerId);
                    let cost = 0;
                    (o.items || []).forEach(oi => {
                        const inv = appState.items.find(i => i.id === oi.itemId);
                        if (inv) cost += getItemTotalCost(inv);
                    });
                    const rev = Number(o.total) || 0;
                    const paid = Number(o.paidAmount) || 0;
                    revRows.push([o.id, o.date || '', c?.name || 'Khách lẻ', rev, cost, rev - cost, paid, Math.max(0, rev - paid)]);
                });
                sheets.push(buildSheetXml('DoanhThu_LoiNhuan', revRows));

                const debtRows = [['Mã Đối Tác', 'Tên Đối Tác', 'Vai Trò', 'SĐT', 'Khách Nợ LCL (VND)', 'LCL Nợ NCC (VND)', 'Hạn Mức Nợ (VND)', 'Hạn Nợ (Ngày)']];
                appState.customers.forEach(p => {
                    const st = getPartnerLedgerStats(p);
                    debtRows.push([
                        p.id, p.name, p.role, p.phone || '',
                        st.receivableDebt, st.payableDebt,
                        Number(p.creditLimit) || 0, Number(p.creditTermDays) || 0
                    ]);
                });
                sheets.push(buildSheetXml('CongNo_KH_NCC', debtRows));

                const finRows = [['Mã Phiếu', 'Ngày', 'Loại', 'Quỹ', 'Hạng Mục', 'Nội Dung', 'Số Tiền (VND)']];
                (appState.financeRecords || []).forEach(f => {
                    finRows.push([f.id, f.date || '', f.type, f.fundAccount || 'CASH', f.category || '', f.title || '', Number(f.amount) || 0]);
                });
                sheets.push(buildSheetXml('ThuChi', finRows));
            }

            const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${sheets.join('\n')}
</Workbook>`;

            const blob = new Blob([workbookXml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fileName;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            appendAuditLog('Xuất báo cáo Excel', fileName, `Chế độ: ${mode}`);
            saveState();
            showToast(`Đã xuất file Excel "${fileName}"!`);
        }

