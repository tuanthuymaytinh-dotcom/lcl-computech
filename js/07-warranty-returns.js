/* ==================== 07-warranty-returns.js ==================== */
/* RMA warranty, customer returns/trade-in, supplier returns */
        // ==================== WARRANTY (RMA) ====================
        function renderWarrantyTab() {
            const sel = document.getElementById('rma-item-select');
            if (sel) {
                const sold = appState.items.filter(i => i.status === 'SOLD');
                sel.innerHTML = sold.length === 0
                    ? `<option value="">-- Chưa có sản phẩm đã bán --</option>`
                    : sold.map(it => {
                        const c = appState.customers.find(x => x.id === it.customerId);
                        return `<option value="${it.id}">${it.name} (${formatSerialDisplay(it)}) - Khách: ${c?.name || 'Lẻ'}</option>`;
                    }).join('');
            }
            renderRmaTicketsList();
        }

        function createRmaTicket() {
            const itemId = document.getElementById('rma-item-select')?.value;
            const issue = (document.getElementById('rma-issue-input')?.value || '').trim();
            if (!itemId || !issue) {
                showToast('Vui lòng chọn sản phẩm và nhập tình trạng lỗi!', 'error');
                return;
            }
            const it = appState.items.find(i => i.id === itemId);
            const c = appState.customers.find(x => x.id === it?.customerId);
            it.status = 'WARRANTY';
            const ticket = {
                id: generateUniqueId('BH', appState.rmaTickets),
                date: getTodayStr(),
                itemId: it.id,
                itemName: it.name,
                serial: formatSerialDisplay(it),
                customerName: c?.name || 'Khách lẻ',
                customerPhone: c?.phone || '',
                issue,
                note: (document.getElementById('rma-note-input')?.value || '').trim(),
                status: 'PROCESSING'
            };
            appState.rmaTickets.unshift(ticket);
            document.getElementById('rma-issue-input').value = '';
            document.getElementById('rma-note-input').value = '';
            saveState();
            renderWarrantyTab();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('RMA_DRAFT');
            showToast(`Đã lập phiếu bảo hành ${ticket.id}!`);
            printRmaReceipt(ticket.id);
        }

        function completeRmaTicket(ticketId) {
            const t = appState.rmaTickets.find(x => x.id === ticketId);
            if (!t) return;
            t.status = 'COMPLETED';
            const it = appState.items.find(i => i.id === t.itemId);
            if (it) it.status = 'SOLD';
            saveState();
            renderWarrantyTab();
            showToast(`Đã hoàn tất trả sản phẩm bảo hành ${ticketId}!`);
        }

        function getRmaProcessStatusBadge(t) {
            if (t.status === 'COMPLETED') {
                return `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] whitespace-nowrap">Đã trả khách</span>`;
            }
            const ss = t.supplierSent;
            if (ss && ss.processStatus === 'NCC_RETURNED') {
                return `<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px] whitespace-nowrap">NCC đã trả về</span>`;
            }
            if (ss && ss.processStatus === 'NCC_REPAIRING') {
                return `<span class="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-extrabold text-[10px] whitespace-nowrap">NCC đang sửa</span>`;
            }
            if (ss && ss.supplierName) {
                return `<span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 font-extrabold text-[10px] whitespace-nowrap">Đã gửi BH NCC</span>`;
            }
            return `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-extrabold text-[10px] whitespace-nowrap">Đang xử lý</span>`;
        }

        function openRmaSendSupplierModal(ticketId) {
            const t = appState.rmaTickets.find(x => x.id === ticketId);
            if (!t) return;
            const it = appState.items.find(i => i.id === t.itemId);
            const origSupp = it ? appState.customers.find(c => c.id === it.supplierId) : null;
            const ss = t.supplierSent || {};

            document.getElementById('rma-send-ticket-id').value = t.id;
            document.getElementById('rma-send-subtitle').textContent = `Phiếu ${t.id} • Tiếp nhận ngày ${formatDate(t.date)}`;
            document.getElementById('rma-send-readonly-info').innerHTML = `
                <div><strong>Sản phẩm:</strong> ${t.itemName} <span class="font-mono-code text-blue-700">(${t.serial})</span></div>
                <div><strong>Khách hàng:</strong> ${t.customerName}${t.customerPhone ? ` • SĐT: <strong>${t.customerPhone}</strong>` : ''}</div>
                <div class="text-rose-700"><strong>Tình trạng lỗi:</strong> ${t.issue}</div>
            `;
            document.getElementById('rma-send-supplier-name').value = ss.supplierName || origSupp?.name || '';
            document.getElementById('rma-send-date').value = ss.sentDate || getTodayStr();
            document.getElementById('rma-send-expected-date').value = ss.expectedReturnDate || '';
            document.getElementById('rma-send-tracking').value = ss.trackingCode || '';
            document.getElementById('rma-send-process-status').value = ss.processStatus || 'SENT_NCC';
            document.getElementById('rma-send-accessories').value = ss.accessories || t.note || '';
            document.getElementById('rma-send-note').value = ss.note || '';
            openModal('modal-rma-send-supplier');
        }

        function saveRmaSendSupplier() {
            const ticketId = document.getElementById('rma-send-ticket-id')?.value;
            const t = appState.rmaTickets.find(x => x.id === ticketId);
            if (!t) return;
            const supplierName = (document.getElementById('rma-send-supplier-name')?.value || '').trim();
            if (!supplierName) {
                showToast('Vui lòng nhập tên nhà cung cấp / trung tâm BH nhận!', 'error');
                return;
            }
            const it = appState.items.find(i => i.id === t.itemId);
            t.supplierSent = {
                supplierId: it?.supplierId || '',
                supplierName,
                sentDate: document.getElementById('rma-send-date')?.value || getTodayStr(),
                expectedReturnDate: document.getElementById('rma-send-expected-date')?.value || '',
                trackingCode: (document.getElementById('rma-send-tracking')?.value || '').trim(),
                processStatus: document.getElementById('rma-send-process-status')?.value || 'SENT_NCC',
                accessories: (document.getElementById('rma-send-accessories')?.value || '').trim(),
                note: (document.getElementById('rma-send-note')?.value || '').trim()
            };
            saveState();
            closeModal('modal-rma-send-supplier');
            renderWarrantyTab();
            showToast(`Đã cập nhật thông tin gửi BH NCC cho phiếu ${t.id}!`);
        }

        function renderRmaTicketsList() {
            const box = document.getElementById('rma-tickets-list');
            if (!box) return;
            if (!Array.isArray(appState.rmaTickets) || appState.rmaTickets.length === 0) {
                box.innerHTML = `<div class="py-10 text-center text-xs text-slate-400">Chưa có phiếu tiếp nhận bảo hành nào.</div>`;
                return;
            }
            box.innerHTML = `
                <table class="w-full text-left border-collapse text-xs min-w-[920px]">
                    <thead>
                        <tr class="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
                            <th class="py-2.5 px-3 w-32">Mã RMA / Ngày nhận</th>
                            <th class="py-2.5 px-3">Sản phẩm & Serial / Mã SP</th>
                            <th class="py-2.5 px-3 w-40">Khách hàng & SĐT</th>
                            <th class="py-2.5 px-3 w-44">Tình trạng lỗi khách báo</th>
                            <th class="py-2.5 px-3 w-56">Gửi bảo hành NCC</th>
                            <th class="py-2.5 px-3 w-28 text-center">Trạng thái</th>
                            <th class="py-2.5 px-3 w-48 text-right">Thao tác</th>
                        </tr>
                    </thead>
                    <tbody class="divide-y divide-slate-100">
                        ${appState.rmaTickets.map(t => {
                            const ss = t.supplierSent;
                            const nccHtml = ss && ss.supplierName
                                ? `<div class="space-y-0.5 text-[11px]">
                                    <div class="font-bold text-indigo-800">${ss.supplierName}</div>
                                    <div class="text-slate-600">Gửi: <strong>${formatDate(ss.sentDate)}</strong>${ss.expectedReturnDate ? ` • Hẹn: ${formatDate(ss.expectedReturnDate)}` : ''}</div>
                                    ${ss.trackingCode ? `<div class="font-mono-code text-[10px] text-slate-700">Mã phiếu/VĐ: <strong>${ss.trackingCode}</strong></div>` : ''}
                                    ${ss.note ? `<div class="text-[10px] text-slate-500 italic">${ss.note}</div>` : ''}
                                   </div>`
                                : `<span class="text-[11px] text-slate-400 italic">Chưa gửi NCC</span>`;
                            return `
                                <tr class="hover:bg-slate-50/80 align-top">
                                    <td class="py-3 px-3 whitespace-nowrap">
                                        <div class="font-mono-code font-extrabold text-amber-700">${t.id}</div>
                                        <div class="text-[10px] text-slate-500">${formatDate(t.date)}</div>
                                    </td>
                                    <td class="py-3 px-3">
                                        <div class="font-bold text-slate-900">${t.itemName}</div>
                                        <div class="text-[10px] font-mono-code text-blue-700">SN: ${t.serial || '—'}</div>
                                        ${t.note ? `<div class="text-[10px] text-slate-500 mt-0.5">Phụ kiện/GC: ${t.note}</div>` : ''}
                                    </td>
                                    <td class="py-3 px-3">
                                        <div class="font-bold text-slate-800">${t.customerName || 'Khách lẻ'}</div>
                                        <div class="text-[10px] text-slate-500">${t.customerPhone || '—'}</div>
                                    </td>
                                    <td class="py-3 px-3 text-rose-700 font-semibold">${t.issue || '—'}</td>
                                    <td class="py-3 px-3">${nccHtml}</td>
                                    <td class="py-3 px-3 text-center">${getRmaProcessStatusBadge(t)}</td>
                                    <td class="py-3 px-3 text-right whitespace-nowrap space-x-1">
                                        <button type="button" onclick="openRmaSendSupplierModal('${t.id}')" title="Gửi hoặc cập nhật bảo hành NCC" class="px-2 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px]">${ss && ss.supplierName ? 'Cập nhật NCC' : 'Gửi BH NCC'}</button>
                                        <button type="button" onclick="printRmaReceipt('${t.id}')" title="In biên nhận RMA" class="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-[10px]"><i class="fa-solid fa-print"></i></button>
                                        ${t.status !== 'COMPLETED' ? `<button type="button" onclick="completeRmaTicket('${t.id}')" title="Hoàn tất trả khách" class="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px]">Trả KH</button>` : ''}
                                        <button type="button" onclick="deleteRmaTicket('${t.id}')" title="Xóa phiếu bảo hành" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;
        }

        function deleteRmaTicket(ticketId) {
            const t = appState.rmaTickets.find(x => x.id === ticketId);
            if (!t) return;
            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Bảo Hành (RMA)?',
                `Bạn có chắc chắn muốn xóa phiếu bảo hành <strong>${t.id}</strong> cho sản phẩm <strong>${t.itemName}</strong> của khách <strong>${t.customerName}</strong> không?`,
                () => {
                    const it = appState.items.find(i => i.id === t.itemId);
                    if (it && it.status === 'WARRANTY') it.status = 'SOLD';
                    appState.rmaTickets = appState.rmaTickets.filter(x => x.id !== ticketId);
                    saveState();
                    renderWarrantyTab();
                    showToast(`Đã xóa phiếu bảo hành ${ticketId}!`);
                }
            );
        }

        // ==================== CUSTOMER RETURNS, PARTIAL EXCHANGE & UPGRADE ====================
        let selectedReturnOrderItems = {}; // { itemId: { itemId, name, serial, soldPrice, fee } }
        let selectedReturnExtraItems = []; // [ { itemId, name, serial, price, warrantyMonths } ]

        function renderReturnsTab() {
            const actionDateInp = document.getElementById('return-action-date');
            if (actionDateInp && !actionDateInp.value) actionDateInp.value = getTodayStr();
            renderReturnOrdersDropdown();
            renderReturnExtraItemsDropdown();
            renderReturnsHistoryList();
            const suppWs = document.getElementById('returns-supp-main-workspace');
            if (suppWs && !suppWs.classList.contains('hidden')) {
                if (typeof onInlineSupplierSelectChange === 'function') onInlineSupplierSelectChange();
                if (typeof renderInlineSupplierReturnsHistory === 'function') renderInlineSupplierReturnsHistory();
            }
        }

        function setReturnOrderDateQuick(mode) {
            const dateInp = document.getElementById('ret-ord-date-filter');
            const bAll = document.getElementById('ret-ord-q-all');
            const bToday = document.getElementById('ret-ord-q-today');
            const bYest = document.getElementById('ret-ord-q-yesterday');

            [bAll, bToday, bYest].forEach(b => {
                if (b) b.className = 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold text-[11px] hover:bg-slate-100';
            });

            if (mode === 'TODAY') {
                if (dateInp) dateInp.value = getTodayStr();
                if (bToday) bToday.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]';
            } else if (mode === 'YESTERDAY') {
                if (dateInp) dateInp.value = getOffsetDateStr(-1);
                if (bYest) bYest.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]';
            } else {
                if (dateInp) dateInp.value = '';
                if (bAll) bAll.className = 'px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px]';
            }
            renderReturnOrdersDropdown();
        }

        function onReturnOrderDateChange() {
            const val = document.getElementById('ret-ord-date-filter')?.value || '';
            const bAll = document.getElementById('ret-ord-q-all');
            const bToday = document.getElementById('ret-ord-q-today');
            const bYest = document.getElementById('ret-ord-q-yesterday');
            [bAll, bToday, bYest].forEach(b => {
                if (b) b.className = 'px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700 font-bold text-[11px] hover:bg-slate-100';
            });
            if (val === getTodayStr() && bToday) bToday.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]';
            else if (val === getOffsetDateStr(-1) && bYest) bYest.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-bold text-[11px]';
            else if (!val && bAll) bAll.className = 'px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[11px]';
            renderReturnOrdersDropdown();
        }

        function focusCustomerReturnOrderSearch() {
            switchTab('returns');
            setTimeout(() => {
                const inp = document.getElementById('ret-ord-search-input');
                if (inp) {
                    inp.focus();
                    inp.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
            }, 80);
        }

        function openReturnExchangeForOrder(orderId, preselectedItemId = null) {
            const ord = appState.orders.find(o => o.id === orderId);
            if (!ord) return;
            switchTab('returns');
            const dateFilter = document.getElementById('ret-ord-date-filter');
            const searchInp = document.getElementById('ret-ord-search-input');
            if (dateFilter) dateFilter.value = '';
            if (searchInp) searchInp.value = ord.id;
            renderReturnOrdersDropdown();
            const sel = document.getElementById('ret-order-select');
            if (sel) {
                sel.value = ord.id;
                onSelectOrderForReturn();
            }
            if (preselectedItemId) {
                const matchingOi = (ord.items || []).find(oi => oi.itemId === preselectedItemId);
                if (matchingOi) {
                    toggleReturnOrderItem(ord.id, preselectedItemId, true);
                }
            }
            showToast(`Đã mở phiếu đổi/trả cho hóa đơn ${ord.id}!`);
        }

        function openReturnExchangeForItem(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            if (it.orderId) {
                openReturnExchangeForOrder(it.orderId, it.id);
            } else {
                focusCustomerReturnOrderSearch();
                const searchInp = document.getElementById('ret-ord-search-input');
                if (searchInp) {
                    searchInp.value = it.name;
                    renderReturnOrdersDropdown();
                }
            }
        }

        function selectAllReturnableItemsInOrder() {
            const orderId = document.getElementById('ret-order-select')?.value;
            const order = appState.orders.find(o => o.id === orderId);
            if (!order) return;
            (order.items || []).forEach(oi => {
                const inv = appState.items.find(i => i.id === oi.itemId);
                if (inv && (inv.status === 'SOLD' || inv.status === 'WARRANTY')) {
                    selectedReturnOrderItems[oi.itemId] = {
                        itemId: oi.itemId,
                        name: oi.name,
                        serial: oi.serial || '',
                        soldPrice: Number(oi.price) || 0,
                        fee: 0
                    };
                }
            });
            renderReturnOrderItemsList();
            recalcReturnExchangeTotals();
        }

        function renderReturnOrdersDropdown() {
            const sel = document.getElementById('ret-order-select');
            if (!sel) return;
            const prevVal = sel.value;
            const fDate = (document.getElementById('ret-ord-date-filter')?.value || '').trim();
            const q = (document.getElementById('ret-ord-search-input')?.value || '').trim().toLowerCase();

            const matchingOrders = appState.orders.filter(o => {
                if (fDate && o.date !== fDate) return false;
                if (!q) return true;
                const c = appState.customers.find(x => x.id === o.customerId);
                const itemsStr = (o.items || []).map(i => `${i.name} ${i.serial}`).join(' ');
                return `${o.id} ${c?.name || ''} ${c?.phone || ''} ${itemsStr}`.toLowerCase().includes(q);
            });

            if (matchingOrders.length === 0) {
                sel.innerHTML = '<option value="">-- Không tìm thấy hóa đơn bán hàng nào khớp bộ lọc --</option>';
                selectedReturnOrderItems = {};
                renderReturnOrderItemsList();
                return;
            }

            sel.innerHTML = matchingOrders.map(o => {
                const c = appState.customers.find(x => x.id === o.customerId);
                const itemCount = (o.items || []).length;
                return `<option value="${o.id}">${o.id} • Ngày ${formatDate(o.date)} • KH: ${c?.name || 'Khách lẻ'}${c?.phone ? ' (' + c.phone + ')' : ''} — ${itemCount} SP (${formatVND(o.total)})</option>`;
            }).join('');
            if (prevVal && matchingOrders.some(o => o.id === prevVal)) {
                sel.value = prevVal;
            } else if (matchingOrders.length > 0) {
                sel.value = matchingOrders[0].id;
            }
            onSelectOrderForReturn();
        }

        function onSelectOrderForReturn() {
            selectedReturnOrderItems = {};
            renderReturnOrderItemsList();
        }

        function renderReturnOrderItemsList() {
            const orderId = document.getElementById('ret-order-select')?.value;
            const listBox = document.getElementById('ret-order-items-list');
            const debtBadge = document.getElementById('ret-order-debt-badge');
            if (!listBox) return;

            const order = appState.orders.find(o => o.id === orderId);
            if (!order) {
                listBox.innerHTML = '<div class="py-4 text-center text-slate-400">Vui lòng chọn một hóa đơn ở Bước 1.</div>';
                if (debtBadge) debtBadge.textContent = '';
                recalcReturnExchangeTotals();
                return;
            }

            const orderDebt = Math.max(0, (Number(order.total) || 0) - (Number(order.paidAmount) || 0));
            const custObjForDebt = appState.customers.find(c => c.id === order.customerId);
            const totalCustStats = custObjForDebt ? getPartnerLedgerStats(custObjForDebt) : { receivableDebt: orderDebt };
            const unpaidOrdersCount = custObjForDebt
                ? appState.orders.filter(xo => xo.customerId === custObjForDebt.id && Math.max(0, (Number(xo.total) || 0) - (Number(xo.paidAmount) || 0)) > 0).length
                : (orderDebt > 0 ? 1 : 0);
            if (debtBadge) {
                const thisOrdTxt = orderDebt > 0
                    ? `<span class="text-rose-600">Đơn gốc đang nợ: <strong>${formatVND(orderDebt)}</strong></span>`
                    : `<span class="text-emerald-700">Đơn gốc đã trả đủ</span>`;
                const totalTxt = totalCustStats.receivableDebt > orderDebt
                    ? ` • <span class="text-purple-800">Tổng nợ KH (${unpaidOrdersCount} đơn): <strong>${formatVND(totalCustStats.receivableDebt)}</strong></span>`
                    : '';
                debtBadge.innerHTML = thisOrdTxt + totalTxt;
            }

            const items = order.items || [];
            if (items.length === 0) {
                listBox.innerHTML = '<div class="py-3 text-center text-slate-400">Hóa đơn này không còn sản phẩm nào.</div>';
                recalcReturnExchangeTotals();
                return;
            }

            // Gom nhóm các sản phẩm cùng tên & cùng đơn giá bán trên đơn (VD: 300m dây mạng chỉ hiện 1 dòng kèm ô chọn SL trả!)
            const retGroupMap = new Map();
            items.forEach(oi => {
                const inv = appState.items.find(i => i.id === oi.itemId);
                const canReturn = Boolean(inv && (inv.status === 'SOLD' || inv.status === 'WARRANTY'));
                const gKey = `${(oi.name || '').trim().toLowerCase()}__${Number(oi.price) || 0}__${canReturn ? 'OK' : 'DONE'}`;
                if (!retGroupMap.has(gKey)) {
                    retGroupMap.set(gKey, {
                        key: gKey,
                        name: oi.name,
                        unitPrice: Number(oi.price) || 0,
                        canReturn,
                        units: []
                    });
                }
                retGroupMap.get(gKey).units.push(oi);
            });
            const retGroups = Array.from(retGroupMap.values());
            window._activeReturnOrderGroups = retGroups;

            listBox.innerHTML = retGroups.map((grp, gIdx) => {
                const selectedInGrp = grp.units.filter(u => Boolean(selectedReturnOrderItems[u.itemId]));
                const selQty = selectedInGrp.length;
                const isChecked = selQty > 0;
                const totalGroupFee = selectedInGrp.reduce((s, u) => s + (Number(selectedReturnOrderItems[u.itemId]?.fee) || 0), 0);
                const totalQty = grp.units.length;
                const snInfo = totalQty > 1
                    ? `Số lượng trên đơn: <strong>${totalQty}</strong>`
                    : `SN: <span class="font-mono-code text-blue-700">${grp.units[0]?.serial || 'Không SN'}</span>`;

                return `
                    <div class="p-2.5 rounded-xl border ${isChecked ? 'border-amber-400 bg-amber-50/70' : 'border-slate-200 bg-white'} flex flex-wrap items-center justify-between gap-2">
                        <label class="flex items-start gap-2.5 cursor-pointer flex-1 min-w-[200px]">
                            <input type="checkbox" ${grp.canReturn ? '' : 'disabled'} ${isChecked ? 'checked' : ''} onchange="toggleReturnOrderGroup('${order.id}', ${gIdx}, this.checked)" class="mt-0.5 w-4 h-4 accent-amber-600">
                            <div>
                                <div class="font-bold text-slate-900">
                                    ${grp.name}
                                    ${totalQty > 1 ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-[10px]">SL: ${totalQty}</span>` : ''}
                                </div>
                                <div class="text-[10px] text-slate-500">${snInfo} • Đơn giá: <strong class="text-slate-800">${formatVND(grp.unitPrice)}</strong> ${!grp.canReturn ? '<span class="text-rose-600 font-bold">(Đã hoàn kho trước đó)</span>' : ''}</div>
                            </div>
                        </label>
                        <div class="flex flex-wrap items-center gap-2">
                            ${totalQty > 1 && grp.canReturn ? `
                                <div class="flex items-center gap-1">
                                    <span class="text-[10px] font-bold text-slate-600">SL trả:</span>
                                    <input type="number" min="0" max="${totalQty}" value="${selQty}" onchange="setReturnOrderGroupQty('${order.id}', ${gIdx}, this.value)" class="w-16 px-2 py-1 rounded-lg border border-indigo-300 bg-white text-center font-extrabold text-indigo-700">
                                </div>
                            ` : ''}
                            <div class="flex items-center gap-1.5">
                                <span class="text-[10px] text-slate-500">Phí khấu hao:</span>
                                <input type="text" value="${formatDots(totalGroupFee)}" ${isChecked ? '' : 'disabled'} oninput="formatMoneyInput(this); updateReturnOrderGroupFee(${gIdx}, this.value)" class="w-24 px-2 py-1 rounded-lg border border-slate-300 bg-white text-right font-bold text-rose-600 disabled:bg-slate-100 disabled:text-slate-400">
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            recalcReturnExchangeTotals();
        }

        function toggleReturnOrderGroup(orderId, gIdx, checked) {
            const grp = (window._activeReturnOrderGroups || [])[gIdx];
            if (!grp || !grp.canReturn) return;
            if (checked) {
                grp.units.forEach(oi => {
                    selectedReturnOrderItems[oi.itemId] = {
                        itemId: oi.itemId,
                        name: oi.name,
                        serial: oi.serial || '',
                        soldPrice: Number(oi.price) || 0,
                        fee: 0
                    };
                });
            } else {
                grp.units.forEach(oi => {
                    delete selectedReturnOrderItems[oi.itemId];
                });
            }
            renderReturnOrderItemsList();
        }

        function setReturnOrderGroupQty(orderId, gIdx, qtyStr) {
            const grp = (window._activeReturnOrderGroups || [])[gIdx];
            if (!grp || !grp.canReturn) return;
            const targetQty = Math.min(grp.units.length, Math.max(0, parseInt(qtyStr, 10) || 0));
            grp.units.forEach((oi, idx) => {
                if (idx < targetQty) {
                    if (!selectedReturnOrderItems[oi.itemId]) {
                        selectedReturnOrderItems[oi.itemId] = {
                            itemId: oi.itemId,
                            name: oi.name,
                            serial: oi.serial || '',
                            soldPrice: Number(oi.price) || 0,
                            fee: 0
                        };
                    }
                } else {
                    delete selectedReturnOrderItems[oi.itemId];
                }
            });
            renderReturnOrderItemsList();
        }

        function updateReturnOrderGroupFee(gIdx, valStr) {
            const grp = (window._activeReturnOrderGroups || [])[gIdx];
            if (!grp) return;
            const selectedUnits = grp.units.filter(u => Boolean(selectedReturnOrderItems[u.itemId]));
            if (selectedUnits.length === 0) return;
            const totalFee = parseMoney(valStr);
            const perUnitFee = Math.floor(totalFee / selectedUnits.length);
            const remainder = totalFee - perUnitFee * selectedUnits.length;
            selectedUnits.forEach((u, idx) => {
                selectedReturnOrderItems[u.itemId].fee = perUnitFee + (idx === 0 ? remainder : 0);
            });
            recalcReturnExchangeTotals();
        }

        function toggleReturnOrderItem(orderId, itemId, checked) {
            const order = appState.orders.find(o => o.id === orderId);
            if (!order) return;
            const oi = (order.items || []).find(x => x.itemId === itemId);
            if (!oi) return;

            if (checked) {
                selectedReturnOrderItems[itemId] = {
                    itemId: oi.itemId,
                    name: oi.name,
                    serial: oi.serial || '',
                    soldPrice: Number(oi.price) || 0,
                    fee: 0
                };
            } else {
                delete selectedReturnOrderItems[itemId];
            }
            renderReturnOrderItemsList();
        }

        function updateReturnOrderItemFee(itemId, valStr) {
            if (!selectedReturnOrderItems[itemId]) return;
            selectedReturnOrderItems[itemId].fee = parseMoney(valStr);
            recalcReturnExchangeTotals();
        }

        function renderReturnExtraItemsDropdown() {
            const sel = document.getElementById('ret-add-new-item-select');
            if (!sel) return;
            const avail = appState.items.filter(i => i.status === 'AVAILABLE' && !selectedReturnExtraItems.some(e => e.itemId === i.id));
            const exGroupMap = new Map();
            avail.forEach(it => {
                const k = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}`;
                if (!exGroupMap.has(k)) exGroupMap.set(k, { sample: it, count: 0 });
                exGroupMap.get(k).count += 1;
            });
            sel.innerHTML = '<option value="">-- Chọn SP / Linh kiện từ kho để xuất thêm (RAM, SSD, Máy khác...) --</option>' +
                Array.from(exGroupMap.values()).map(g => {
                    const it = g.sample;
                    const label = g.count > 1 ? `Còn ${g.count} SP` : formatSerialDisplay(it);
                    return `<option value="${it.id}">${it.name} (${label}) — Giá: ${formatVND(it.sellPrice)}</option>`;
                }).join('');
            renderReturnExtraItemsList();
        }

        function addExtraItemToReturnExchange() {
            const sel = document.getElementById('ret-add-new-item-select');
            const itemId = sel?.value;
            if (!itemId) {
                showToast('Vui lòng chọn sản phẩm/linh kiện cần xuất thêm!', 'warning');
                return;
            }
            const it = appState.items.find(i => i.id === itemId && i.status === 'AVAILABLE');
            if (!it) {
                showToast('Sản phẩm này hiện không còn sẵn trong kho!', 'error');
                return;
            }
            selectedReturnExtraItems.push({
                itemId: it.id,
                name: it.name,
                serial: it.serial || '',
                price: Number(it.sellPrice) || 0,
                warrantyMonths: Number(it.custWarrantyMonths) || 12
            });
            renderReturnExtraItemsDropdown();
            recalcReturnExchangeTotals();
        }

        function removeExtraReturnItem(idx) {
            selectedReturnExtraItems.splice(idx, 1);
            renderReturnExtraItemsDropdown();
            recalcReturnExchangeTotals();
        }

        function updateExtraReturnItemPrice(idx, valStr) {
            if (!selectedReturnExtraItems[idx]) return;
            selectedReturnExtraItems[idx].price = parseMoney(valStr);
            recalcReturnExchangeTotals();
        }

        function renderReturnExtraItemsList() {
            const box = document.getElementById('ret-extra-items-list');
            if (!box) return;
            if (selectedReturnExtraItems.length === 0) {
                box.innerHTML = '';
                return;
            }
            box.innerHTML = selectedReturnExtraItems.map((ex, idx) => `
                <div class="p-2 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <div class="font-bold text-slate-900 truncate">+ ${ex.name}</div>
                        <div class="text-[10px] text-slate-500">SN: ${ex.serial || 'Không SN'} • BH: ${ex.warrantyMonths}T</div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                        <input type="text" value="${formatDots(ex.price)}" oninput="formatMoneyInput(this); updateExtraReturnItemPrice(${idx}, this.value)" class="w-28 px-2 py-1 rounded-lg border border-emerald-300 bg-white text-right font-bold text-emerald-800">
                        <button type="button" onclick="removeExtraReturnItem(${idx})" class="text-rose-600 px-1.5"><i class="fa-solid fa-xmark"></i></button>
                    </div>
                </div>
            `).join('');
        }

        function recalcReturnExchangeTotals() {
            const retList = Object.values(selectedReturnOrderItems);
            const totalReturnVal = retList.reduce((s, r) => s + Math.max(0, (Number(r.soldPrice) || 0) - (Number(r.fee) || 0)), 0);
            const totalExtraVal = selectedReturnExtraItems.reduce((s, e) => s + (Number(e.price) || 0), 0);

            const orderId = document.getElementById('ret-order-select')?.value;
            const order = appState.orders.find(o => o.id === orderId);
            const orderOldDebt = order ? Math.max(0, (Number(order.total) || 0) - (Number(order.paidAmount) || 0)) : 0;

            document.getElementById('ret-calc-return-val').textContent = formatVND(totalReturnVal);
            document.getElementById('ret-calc-extra-val').textContent = formatVND(totalExtraVal);

            const offsetRow = document.getElementById('ret-calc-debt-offset-row');
            const offsetEl = document.getElementById('ret-calc-debt-offset');
            const netLabelEl = document.getElementById('ret-calc-net-label');
            const netAmountEl = document.getElementById('ret-calc-net-amount');
            const noteEl = document.getElementById('ret-calc-cashflow-note');

            // Cân đối dòng tiền chuẩn xác:
            // Tiền hoàn trả từ SP trả lại trước tiên dùng để cấn trừ vào khoản nợ cũ trên đơn gốc (nếu đơn gốc khách chưa trả đủ),
            // phần còn lại mới đối trừ với giá trị SP mua thêm / nâng cấp.
            const debtOffsetUsed = Math.min(totalReturnVal, orderOldDebt);
            const remainingCreditAfterDebt = totalReturnVal - debtOffsetUsed;
            const netDiff = totalExtraVal - remainingCreditAfterDebt;

            if (debtOffsetUsed > 0) {
                offsetRow?.classList.remove('hidden');
                if (offsetEl) offsetEl.textContent = '-' + formatVND(debtOffsetUsed);
            } else {
                offsetRow?.classList.add('hidden');
            }

            if (netDiff > 0) {
                netLabelEl.textContent = 'Khách cần thanh toán thêm cho LCL:';
                netAmountEl.textContent = formatVND(netDiff);
                netAmountEl.className = 'font-black text-red-600';
                noteEl.textContent = 'Sẽ lập phiếu xuất bổ sung cho phần linh kiện nâng cấp / mua thêm và cộng doanh thu tương ứng.';
            } else if (netDiff < 0) {
                const cashRefundToCustomer = Math.abs(netDiff);
                netLabelEl.textContent = 'LCL hoàn tiền mặt / CK lại cho khách:';
                netAmountEl.textContent = formatVND(cashRefundToCustomer);
                netAmountEl.className = 'font-black text-emerald-700';
                noteEl.textContent = 'Tự động hoàn sản phẩm về kho sẵn bán và ghi nhận phiếu chi hoàn tiền khách hàng vào Sổ Thu Chi để khớp 100% quỹ tiền.';
            } else {
                netLabelEl.textContent = 'Chênh lệch thanh toán:';
                netAmountEl.textContent = '0 ₫ (Đổi ngang giá)';
                netAmountEl.className = 'font-black text-slate-800';
                noteEl.textContent = 'Hai bên đổi ngang giá trị, không phát sinh thu chi tiền mặt thêm.';
            }
        }

        function processReturnOrExchange() {
            const orderId = document.getElementById('ret-order-select')?.value;
            const order = appState.orders.find(o => o.id === orderId);
            if (!order) {
                showToast('Vui lòng chọn hóa đơn gốc của khách hàng!', 'error');
                return;
            }

            const retList = Object.values(selectedReturnOrderItems);
            if (retList.length === 0 && selectedReturnExtraItems.length === 0) {
                showToast('Vui lòng chọn ít nhất 1 sản phẩm khách trả lại hoặc 1 sản phẩm xuất thêm!', 'error');
                return;
            }

            // Kiểm tra ràng buộc tồn kho của các SP xuất thêm
            for (const ex of selectedReturnExtraItems) {
                const inv = appState.items.find(i => i.id === ex.itemId);
                if (!inv || inv.status !== 'AVAILABLE') {
                    showToast(`Sản phẩm "${ex.name}" không còn sẵn trong kho để xuất thêm!`, 'error');
                    return;
                }
            }

            const actionDate = document.getElementById('return-action-date')?.value || getTodayStr();
            const reason = (document.getElementById('return-reason-input')?.value || '').trim() || 'Đổi trả / Nâng cấp theo thỏa thuận';
            const cust = appState.customers.find(c => c.id === order.customerId);

            // 1. Hoàn các sản phẩm khách trả về kho AVAILABLE & cập nhật lại hóa đơn gốc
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

                // Gỡ SP đã trả khỏi danh sách item đang giữ của đơn gốc
                order.items = (order.items || []).filter(oi => oi.itemId !== r.itemId);
            });

            // Điều chỉnh tổng tiền đơn gốc & hạch toán rõ khoản phí khấu hao vào Sổ Thu Chi (Thu nhập phí khấu hao đổi/trả)
            const totalFeeKept = Math.max(0, totalOriginalSoldReturned - totalReturnCredit);
            if (totalFeeKept > 0) {
                appState.financeRecords.unshift({
                    id: 'FIN-' + Date.now().toString().slice(-5) + 'K',
                    type: 'INCOME',
                    category: 'Phí khấu hao đổi / trả hàng',
                    title: `Thu phí khấu hao trả hàng đơn ${order.id} — KH: ${cust?.name || 'Khách lẻ'}`,
                    amount: totalFeeKept,
                    date: actionDate,
                    customerId: order.customerId || null
                });
            }
            const oldOrderTotal = Number(order.total) || 0;
            const oldOrderPaid = Number(order.paidAmount) || 0;
            const oldOrderDebt = Math.max(0, oldOrderTotal - oldOrderPaid);

            // Tiền hoàn trả trước tiên trừ vào nợ cũ trên đơn gốc
            const debtOffsetUsed = Math.min(totalReturnCredit, oldOrderDebt);
            const remainingCreditAfterDebt = totalReturnCredit - debtOffsetUsed;

            order.total = Math.max(0, oldOrderTotal - totalReturnCredit);
            // Số tiền khách đã trả thực tế cho phần hàng giữ lại trên đơn gốc (sau khi khấu trừ phần hoàn tiền mặt/đổi ngang)
            const cashOrCreditAppliedFromPaid = Math.max(0, totalReturnCredit - debtOffsetUsed);
            order.paidAmount = Math.min(order.total, Math.max(0, oldOrderPaid - cashOrCreditAppliedFromPaid));
            order.note = `${order.note ? order.note + ' | ' : ''}Đã xử lý đổi/trả ngày ${formatDate(actionDate)}`;

            // 2. Nếu có xuất thêm linh kiện nâng cấp (RAM, SSD...) hoặc đổi sang sản phẩm mới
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
                        note: `Xuất đổi/nâng cấp từ đơn ${order.id}`
                    };
                });

                // Nếu tổng giá trị SP mới lớn hơn hoặc bằng phần tiền dư sau trừ nợ -> ghi nhận đơn xuất mới với số tiền đã cấn trừ
                const paidByCredit = Math.min(totalExtraVal, remainingCreditAfterDebt);
                const cashPaidNow = Math.max(0, netDiff);
                appState.orders.unshift({
                    id: newUpgradeOrderId,
                    date: actionDate,
                    customerId: order.customerId || null,
                    discount: 0,
                    paidAmount: paidByCredit + cashPaidNow,
                    total: totalExtraVal,
                    note: `Đổi/Nâng cấp từ hóa đơn ${order.id}${remainingCreditAfterDebt > 0 ? ' (Đã cấn trừ ' + formatVND(paidByCredit) + ' hàng trả lại)' : ''}`,
                    items: newItemsForOrder
                });
            }

            // 3. Nếu sau khi trừ nợ cũ và trừ SP mua thêm mà LCL vẫn phải chi tiền mặt/CK hoàn lại cho khách => Ghi vào Sổ Thu Chi
            let cashRefunded = 0;
            if (netDiff < 0) {
                cashRefunded = Math.abs(netDiff);
                appState.financeRecords.unshift({
                    id: generateUniqueId('FIN', appState.financeRecords),
                    type: 'EXPENSE',
                    category: 'Hoàn tiền đổi / trả hàng',
                    title: `Chi hoàn tiền khách ${cust?.name || 'Khách lẻ'} trả hàng đơn ${order.id}`,
                    amount: cashRefunded,
                    date: actionDate,
                    customerId: order.customerId || null
                });
            }

            const returnedNames = retList.map(r => `${r.name}${r.serial ? ' (' + r.serial + ')' : ''}`).join(', ') || 'Không trả SP cũ';
            const extraNames = selectedReturnExtraItems.map(e => `${e.name}${e.serial ? ' (' + e.serial + ')' : ''}`).join(', ');
            let summaryText = `Trả kho: ${returnedNames} (Hoàn giá trị: ${formatVND(totalReturnCredit)})`;
            if (extraNames) summaryText += ` • Xuất thêm: ${extraNames} (${formatVND(totalExtraVal)})`;
            if (netDiff > 0) summaryText += ` • Khách trả thêm: ${formatVND(netDiff)}`;
            else if (cashRefunded > 0) summaryText += ` • Hoàn tiền khách: ${formatVND(cashRefunded)}`;

            const rec = {
                id: generateUniqueId('DT', appState.returns),
                date: actionDate,
                customerId: order.customerId || null,
                sourceOrderId: order.id,
                upgradeOrderId: newUpgradeOrderId,
                returnedItems: retList.map(r => {
                    const baseP = Number(r.soldPrice ?? r.sellPrice ?? 0);
                    const feeP = Number(r.fee) || 0;
                    return { name: r.name, serial: r.serial || '', soldPrice: baseP, fee: feeP, price: Math.max(0, baseP - feeP) };
                }),
                extraItems: selectedReturnExtraItems.map(e => ({ name: e.name, serial: e.serial || '', price: Number(e.price) || 0 })),
                totalReturnCredit,
                totalExtraVal,
                netDiff,
                returnedItemName: returnedNames,
                returnedSerial: retList.map(r => r.serial || 'Không SN').join(', '),
                extraItemName: extraNames,
                customerName: cust?.name || 'Khách lẻ',
                reason,
                summaryText
            };
            appState.returns.unshift(rec);

            selectedReturnOrderItems = {};
            selectedReturnExtraItems = [];
            document.getElementById('return-reason-input').value = '';

            saveState();
            renderReturnsTab();
            renderDashboard();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('CUST_RETURN_DRAFT');
            showToast(`Đã xử lý đổi/trả & cân đối kho/dòng tiền thành công (${rec.id})!`);
            printReturnReceipt(rec.id);
        }

        // ==================== HÀM GOM NHÓM HIỂN THỊ ĐỔI/TRẢ & CHUẨN HÓA ĐỐI CHIẾU NCC (DÙNG CHUNG TOÀN HỆ THỐNG) ====================
        function normalizeTextKey(str) {
            return String(str || '').trim().replace(/\s+/g, ' ').toLowerCase();
        }

        function getSupReturnItemUnitPrice(it) {
            if (!it) return 0;
            const qty = Math.max(1, Number(it.qty) || 1);
            if (it.refundUnitPrice !== undefined && it.refundUnitPrice !== null && it.refundUnitPrice !== '') {
                return Math.max(0, Number(it.refundUnitPrice) || 0);
            }
            if (it.refundPrice !== undefined && it.refundPrice !== null && it.refundPrice !== '') {
                const rp = Math.max(0, Number(it.refundPrice) || 0);
                const cp = Math.max(0, Number(it.costPrice) || 0);
                if (qty > 1 && cp > 0 && Math.abs(rp - qty * cp) <= Math.abs(rp - cp)) {
                    return Math.round(rp / qty);
                }
                return rp;
            }
            return Math.max(0, Number(it.costPrice) || 0);
        }

        function groupReturnLineItems(lines, kind = 'RETURN') {
            const map = new Map();
            (Array.isArray(lines) ? lines : []).forEach(it => {
                if (!it) return;
                const displayName = String(it.name || it.productName || 'Sản phẩm').trim() || 'Sản phẩm';
                const normName = normalizeTextKey(displayName);
                const qty = Math.max(1, Number(it.qty) || 1);
                let unitPrice = 0;
                let fee = 0;

                if (kind === 'TRADEIN') {
                    unitPrice = Math.max(0, Number(it.tradeInPrice ?? it.price ?? 0));
                } else if (kind === 'EXTRA') {
                    unitPrice = Math.max(0, Number(it.price ?? it.sellPrice ?? 0));
                } else if (kind === 'SUPPLIER') {
                    unitPrice = getSupReturnItemUnitPrice(it);
                } else {
                    unitPrice = Math.max(0, Number(it.soldPrice ?? it.sellPrice ?? it.price ?? 0));
                    fee = Math.max(0, Number(it.fee ?? it.depreciationFee ?? 0));
                }

                const netUnit = Math.max(0, unitPrice - fee);
                const key = `${kind}__${normName}__${unitPrice}__${fee}`;
                if (!map.has(key)) {
                    map.set(key, {
                        kind,
                        name: displayName,
                        category: it.category || '',
                        qty: 0,
                        unitPrice,
                        fee,
                        netUnit,
                        total: 0,
                        serials: []
                    });
                }
                const g = map.get(key);
                g.qty += qty;
                g.total += qty * netUnit;
                const rawSn = String(it.serial || '').trim();
                if (rawSn && !isNoSerial(rawSn)) {
                    rawSn.split(',').map(s => s.trim()).filter(s => s && !isNoSerial(s)).forEach(sn => {
                        if (!g.serials.includes(sn)) g.serials.push(sn);
                    });
                }
            });
            return Array.from(map.values());
        }

        function renderGroupedReturnLinesHtml(lines, kind = 'RETURN', opts = {}) {
            const groups = groupReturnLineItems(lines, kind);
            if (groups.length === 0) return '';
            const fmtPrice = opts.sensitive ? formatSensitiveVND : (v => formatDots(v) + ' ₫');
            return groups.map(g => {
                let prefixHtml = '';
                let nameClass = 'text-slate-900 font-semibold';
                let badgeClass = 'bg-slate-200 text-slate-800';
                if (kind === 'RETURN') {
                    prefixHtml = '<span class="text-amber-800 font-bold">• Trả:</span> ';
                    nameClass = 'text-amber-950 font-semibold';
                    badgeClass = 'bg-amber-200/80 text-amber-950';
                } else if (kind === 'TRADEIN') {
                    prefixHtml = '<span class="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-extrabold text-[10px] mr-1">[Thu cũ]</span>';
                    nameClass = 'text-purple-950 font-semibold';
                    badgeClass = 'bg-purple-200/80 text-purple-950';
                } else if (kind === 'EXTRA') {
                    prefixHtml = '<span class="text-emerald-700 font-bold">• Xuất mới:</span> ';
                    nameClass = 'text-emerald-950 font-semibold';
                    badgeClass = 'bg-emerald-200/80 text-emerald-950';
                } else {
                    prefixHtml = '<span class="text-amber-700 font-bold">•</span> ';
                    nameClass = 'text-slate-900 font-semibold';
                    badgeClass = 'bg-amber-100 text-amber-900';
                }
                const feeNote = g.fee > 0
                    ? ` <span class="text-[10px] text-rose-600 font-semibold whitespace-nowrap">(Khấu hao: -${formatDots(g.fee)} ₫/SP)</span>`
                    : '';
                const snSubline = g.serials.length > 0
                    ? `<div class="text-[10px] font-mono-code text-slate-500 pl-3 break-all">SN: ${g.serials.join(', ')}</div>`
                    : '';
                return `
                    <div class="py-0.5 leading-snug">
                        <div>
                            ${prefixHtml}<span class="${nameClass}">${g.name}</span>
                            <span class="inline-block px-1.5 py-0.5 mx-1 rounded ${badgeClass} font-extrabold text-[10px] whitespace-nowrap">SL: ${g.qty}</span>
                            <span class="text-slate-600 text-[11px] whitespace-nowrap">× ${fmtPrice(g.unitPrice)} = <strong class="text-slate-900">${fmtPrice(g.total)}</strong></span>${feeNote}
                        </div>
                        ${snSubline}
                    </div>
                `;
            }).join('');
        }

        function renderCustomerReturnGroupedSummaryHtml(r) {
            if (!r) return '';
            const retPart = renderGroupedReturnLinesHtml(r.returnedItems || [], 'RETURN');
            const tiPart = renderGroupedReturnLinesHtml(r.tradeInItems || [], 'TRADEIN');
            const extPart = renderGroupedReturnLinesHtml(r.extraItems || [], 'EXTRA');
            const combined = [retPart, tiPart, extPart].filter(Boolean).join('');
            if (combined) return combined;
            return `<div class="font-semibold text-slate-800">${r.summaryText || '—'}</div>`;
        }

        function isItemReturnableToSupplier(it) {
            if (!it) return false;
            const st = String(it.status || '').trim().toUpperCase();
            return st === '' || st === 'AVAILABLE' || st === 'IN_STOCK' || st === 'SẴN BÁN';
        }

        function getItemImportBatchCodeNormalized(it) {
            if (!it) return '';
            const rawCode = String(it.importBatchCode || it.receiptCode || it.lotCode || '').trim();
            if (rawCode) return rawCode;
            const invDate = it.supplierInvoiceDate || it.importDate || getTodayStr();
            return `PN-${String(invDate).replace(/-/g, '')}-01`;
        }

        function getSupplierMatchMeta(supIdOrName) {
            const raw = String(supIdOrName || '').trim();
            const norm = normalizeTextKey(raw);
            if (!raw) return { id: '', name: '', normName: '', allIds: new Set() };
            const customers = Array.isArray(appState?.customers) ? appState.customers : [];
            const byId = customers.find(c => String(c.id || '').trim() === raw);
            const matched = byId || customers.find(c => normalizeTextKey(c.name) === norm);
            const targetName = matched ? matched.name : raw;
            const targetNorm = normalizeTextKey(targetName);
            const allIds = new Set([raw]);
            customers.forEach(c => {
                const cid = String(c.id || '').trim();
                if (cid && (cid === raw || (targetNorm && normalizeTextKey(c.name) === targetNorm))) {
                    allIds.add(cid);
                }
            });
            return { id: matched ? matched.id : raw, name: targetName, normName: targetNorm, allIds };
        }

        function doesItemMatchSupplierFilter(it, supFilter) {
            if (!supFilter) return true;
            const meta = getSupplierMatchMeta(supFilter);
            const itemSupId = String(it.supplierId || '').trim();
            if (itemSupId && meta.allIds.has(itemSupId)) return true;
            const customers = Array.isArray(appState?.customers) ? appState.customers : [];
            const itemSupObj = itemSupId ? customers.find(c => String(c.id || '').trim() === itemSupId) : null;
            const itemSupNameNorm = normalizeTextKey(it.supplierName || it.supplier || itemSupObj?.name || '');
            if (meta.normName && itemSupNameNorm && itemSupNameNorm === meta.normName) return true;
            return false;
        }

        function resolveItemSupplierDisplay(it) {
            const customers = Array.isArray(appState?.customers) ? appState.customers : [];
            const itemSupId = String(it.supplierId || '').trim();
            let supp = itemSupId ? customers.find(c => String(c.id || '').trim() === itemSupId) : null;
            if (!supp) {
                const rawName = normalizeTextKey(it.supplierName || it.supplier || '');
                if (rawName) supp = customers.find(c => normalizeTextKey(c.name) === rawName);
            }
            return {
                supplierId: supp ? supp.id : itemSupId,
                supplierName: supp ? supp.name : (String(it.supplierName || it.supplier || '').trim() || 'Nhập lẻ')
            };
        }

        function getSupplierReturnBatchesList(supId = '') {
            const batchMap = new Map();
            const items = Array.isArray(appState?.items) ? appState.items : [];

            items.forEach(it => {
                if (String(it.status || '').trim().toUpperCase() === 'RETURNED_SUPPLIER') return;
                if (supId && !doesItemMatchSupplierFilter(it, supId)) return;
                const code = getItemImportBatchCodeNormalized(it);
                const codeKey = normalizeTextKey(code);
                const invDate = it.supplierInvoiceDate || it.importDate || getTodayStr();
                const supInfo = resolveItemSupplierDisplay(it);
                if (!batchMap.has(codeKey)) {
                    batchMap.set(codeKey, {
                        batchCode: code,
                        date: invDate,
                        supplierId: supInfo.supplierId,
                        supplierName: supInfo.supplierName,
                        totalQty: 0,
                        availableQty: 0,
                        modelKeys: new Set()
                    });
                }
                const b = batchMap.get(codeKey);
                b.totalQty += 1;
                if (isItemReturnableToSupplier(it)) b.availableQty += 1;
                b.modelKeys.add(`${normalizeTextKey(it.name)}||${Math.max(0, Number(it.importPrice) || 0)}`);
            });

            if (Array.isArray(appState?.importReceipts)) {
                appState.importReceipts.forEach(rc => {
                    const rcSup = rc.supplierId || rc.supplierName || rc.supplier || rc.partnerName || '';
                    if (supId && !doesItemMatchSupplierFilter({ supplierId: rc.supplierId, supplierName: rcSup }, supId)) return;
                    const code = String(rc.code || rc.receiptCode || rc.batchCode || '').trim();
                    if (!code) return;
                    const codeKey = normalizeTextKey(code);
                    if (!batchMap.has(codeKey)) {
                        batchMap.set(codeKey, {
                            batchCode: code,
                            date: rc.date || rc.importDate || getTodayStr(),
                            supplierId: rc.supplierId || '',
                            supplierName: rc.supplierName || rc.supplier || rc.partnerName || 'NCC',
                            totalQty: 0,
                            availableQty: 0,
                            modelKeys: new Set()
                        });
                    }
                });
            }

            return Array.from(batchMap.values())
                .map(b => ({
                    batchCode: b.batchCode,
                    date: b.date,
                    supplierId: b.supplierId,
                    supplierName: b.supplierName,
                    totalQty: b.totalQty,
                    availableQty: b.availableQty,
                    distinctModels: b.modelKeys.size
                }))
                .sort((a, b) => {
                    if ((b.availableQty > 0) !== (a.availableQty > 0)) return b.availableQty > 0 ? 1 : -1;
                    return String(b.date || '').localeCompare(String(a.date || '')) || b.batchCode.localeCompare(a.batchCode);
                });
        }

        function getInlineSupplierReturnGroups(supId = '', batchCode = '', keyword = '') {
            const normBatch = normalizeTextKey(batchCode);
            const q = normalizeTextKey(keyword);
            const items = Array.isArray(appState?.items) ? appState.items : [];

            const avail = items.filter(it => {
                if (!isItemReturnableToSupplier(it)) return false;
                if (supId && !doesItemMatchSupplierFilter(it, supId)) return false;
                const itemBatch = getItemImportBatchCodeNormalized(it);
                if (normBatch && normalizeTextKey(itemBatch) !== normBatch) return false;
                if (q) {
                    const supInfo = resolveItemSupplierDisplay(it);
                    const hay = normalizeTextKey(`${it.name || ''} ${it.serial || ''} ${it.id || ''} ${itemBatch} ${supInfo.supplierName}`);
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            const gMap = new Map();
            avail.forEach(it => {
                const cost = Math.max(0, Number(it.importPrice) || 0);
                const bCode = getItemImportBatchCodeNormalized(it);
                const supInfo = resolveItemSupplierDisplay(it);
                const supKey = supInfo.supplierId || normalizeTextKey(supInfo.supplierName) || 'NONE';
                const key = `${supKey}||${normalizeTextKey(bCode)}||${normalizeTextKey(it.name)}||${cost}`;
                if (!gMap.has(key)) {
                    gMap.set(key, {
                        key,
                        name: String(it.name || '').trim() || 'Sản phẩm',
                        category: it.category || '',
                        supplierId: supInfo.supplierId,
                        supplierName: supInfo.supplierName,
                        batchCode: bCode,
                        importDate: it.supplierInvoiceDate || it.importDate || '',
                        importPrice: cost,
                        lineTotal: (it.lineTotal !== undefined && it.lineTotal !== null && it.lineTotal !== '') ? Math.max(0, Number(String(it.lineTotal).replace(/[^\d]/g, '')) || 0) : null,
                        items: [],
                        serials: []
                    });
                }
                const g = gMap.get(key);
                g.items.push(it);
                const sn = String(it.serial || '').trim();
                if (sn && !isNoSerial(sn) && !g.serials.includes(sn)) g.serials.push(sn);
            });

            return Array.from(gMap.values()).map(g => ({
                ...g,
                maxQty: g.items.length,
                sampleSerials: g.serials
            }));
        }

        function renderReturnsHistoryList() {
            const box = document.getElementById('returns-history-list');
            const badge = document.getElementById('returns-history-badge');
            const q = normalizeTextKey(document.getElementById('returns-history-search')?.value || '');
            const fDate = (document.getElementById('returns-history-date-filter')?.value || '').trim();

            const list = (appState.returns || []).filter(r => {
                if (fDate && r.date !== fDate) return false;
                if (!q) return true;
                const itemNames = [
                    ...(r.returnedItems || []).map(x => `${x.name || ''} ${x.serial || ''}`),
                    ...(r.tradeInItems || []).map(t => t.name || ''),
                    ...(r.extraItems || []).map(e => `${e.name || ''} ${e.serial || ''}`)
                ].join(' ');
                return normalizeTextKey(`${r.id} ${r.sourceOrderId || ''} ${r.customerName || ''} ${r.summaryText || ''} ${r.reason || ''} ${itemNames}`).includes(q);
            });

            if (badge) badge.textContent = `${list.length} phiếu`;
            if (!box) return;

            box.innerHTML = list.length === 0
                ? `<div class="py-10 text-center text-xs text-slate-400">Chưa có phiếu đổi / trả hàng nào khớp điều kiện lọc.</div>`
                : list.map(r => {
                    const retHtml = [
                        renderGroupedReturnLinesHtml(r.returnedItems || [], 'RETURN'),
                        renderGroupedReturnLinesHtml(r.tradeInItems || [], 'TRADEIN')
                    ].filter(Boolean).join('') || '<div class="text-slate-400 italic">Không có hàng trả lại</div>';

                    const extHtml = renderGroupedReturnLinesHtml(r.extraItems || [], 'EXTRA')
                        || '<div class="text-slate-400 italic">Chỉ trả hàng hoàn tiền / trừ nợ</div>';

                    const netBadge = r.netDiff > 0
                        ? `<span class="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-extrabold text-[10px] whitespace-nowrap">Khách trả thêm: ${formatVND(r.netDiff)}</span>`
                        : r.netDiff < 0
                            ? `<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold text-[10px] whitespace-nowrap">Hoàn tiền khách: ${formatVND(Math.abs(r.netDiff))}</span>`
                            : `<span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-extrabold text-[10px] whitespace-nowrap">Đổi ngang / Trừ nợ xong</span>`;

                    return `
                        <div class="p-4 rounded-2xl bg-slate-50/90 hover:bg-indigo-50/40 border border-slate-200 transition grid grid-cols-1 lg:grid-cols-12 gap-3 items-start text-xs">
                            <div class="lg:col-span-3 space-y-1">
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <span onclick="openCustomerReturnDetailModal('${r.id}')" class="cursor-pointer font-mono-code font-black text-indigo-700 hover:underline text-sm">${r.id}</span>
                                    <span class="text-[11px] text-slate-500">${r.timeStr ? r.timeStr + ' • ' : ''}${formatDate(r.date)}</span>
                                </div>
                                <div class="font-extrabold text-slate-900 text-sm">${r.customerName}</div>
                                <div class="text-[11px] text-slate-500">Đơn gốc: <span onclick="openOrderDetailModal('${r.sourceOrderId}')" class="cursor-pointer font-mono-code font-bold text-blue-700 hover:underline">${r.sourceOrderId || '—'}</span> • Lý do: ${r.reason || '—'}</div>
                            </div>

                            <div class="lg:col-span-4 p-2.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1">
                                <div class="text-[10px] font-extrabold uppercase text-amber-800">Hàng Khách Trả / Thu Cũ (${formatVND(r.totalReturnCredit)})</div>
                                ${retHtml}
                            </div>

                            <div class="lg:col-span-3 p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 space-y-1">
                                <div class="text-[10px] font-extrabold uppercase text-emerald-800">Hàng Nâng Cấp / Đổi Mới (${formatVND(r.totalExtraVal)})</div>
                                ${extHtml}
                            </div>

                            <div class="lg:col-span-2 flex flex-col lg:items-end justify-between gap-2">
                                <div class="space-y-1 lg:text-right">
                                    ${netBadge}
                                    ${r.debtOffsetUsed > 0 ? `<div class="text-[10px] font-bold text-purple-700">Đã gạch trừ nợ cũ: ${formatVND(r.debtOffsetUsed)}</div>` : ''}
                                </div>
                                <div class="flex flex-wrap items-center gap-1.5">
                                    <button type="button" onclick="printReturnReceipt('${r.id}')" class="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]"><i class="fa-solid fa-print mr-1"></i>In A5</button>
                                    <button type="button" onclick="editCustomerReturnRecord('${r.id}')" class="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"><i class="fa-solid fa-pen mr-1"></i>Sửa</button>
                                    <button type="button" onclick="deleteReturnRecord('${r.id}')" class="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px]"><i class="fa-solid fa-trash mr-1"></i>Xóa</button>
                                </div>
                            </div>
                        </div>
                    `;
                }).join('');
        }

        function deleteReturnRecord(retId) {
            const r = appState.returns.find(x => x.id === retId);
            if (!r) return;
            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Đổi / Trả?',
                `Bạn có chắc chắn muốn xóa phiếu đổi/trả <strong>${r.id}</strong> (<strong>${r.returnedItemName || ''}</strong> — khách <strong>${r.customerName}</strong>) khỏi lịch sử không?`,
                () => {
                    appState.returns = appState.returns.filter(x => x.id !== retId);
                    saveState();
                    renderReturnsHistoryList();
                    showToast(`Đã xóa phiếu đổi/trả ${retId}!`);
                }
            );
        }

        // ==================== SUPPLIER RETURNS (TRẢ HÀNG NHÀ CUNG CẤP) ====================
        let groupedSupplierReturnMap = {};

        function getGroupedSupplierReturnCandidates(filterSupId = '', keyword = '') {
            const q = normalizeTextKey(keyword);
            const available = (appState.items || []).filter(it => {
                if (!isItemReturnableToSupplier(it)) return false;
                if (filterSupId && !doesItemMatchSupplierFilter(it, filterSupId)) return false;
                if (q) {
                    const supInfo = resolveItemSupplierDisplay(it);
                    const hay = normalizeTextKey(`${it.name || ''} ${it.serial || ''} ${it.id || ''} ${getItemImportBatchCodeNormalized(it)} ${supInfo.supplierName}`);
                    if (!hay.includes(q)) return false;
                }
                return true;
            });

            const map = new Map();
            available.forEach(it => {
                const cost = Math.max(0, Number(it.importPrice) || 0);
                const supInfo = resolveItemSupplierDisplay(it);
                const key = `${supInfo.supplierId || 'NONE'}||${normalizeTextKey(it.name)}||${cost}`;
                if (!map.has(key)) {
                    map.set(key, {
                        key,
                        name: it.name,
                        category: it.category,
                        supplierId: supInfo.supplierId,
                        supplierName: supInfo.supplierName,
                        importPrice: cost,
                        items: []
                    });
                }
                map.get(key).items.push(it);
            });

            return Array.from(map.values()).map(g => ({
                ...g,
                maxQty: g.items.length,
                sampleSerials: g.items.map(x => (x.serial || '').trim()).filter(s => s && !isNoSerial(s))
            }));
        }

        function openSupplierReturnModal(preselectSupplierId = '') {
            appState.items.forEach(it => { delete it._prevPaidBeforeReturn; });
            groupedSupplierReturnMap = {};
            const dateInput = document.getElementById('ret-sup-date');
            const searchInput = document.getElementById('ret-sup-search');
            const reasonInput = document.getElementById('ret-sup-reason');
            const supSelect = document.getElementById('ret-sup-select');

            if (dateInput) dateInput.value = getTodayStr();
            if (searchInput) searchInput.value = '';
            if (reasonInput) reasonInput.value = '';

            if (supSelect) {
                const supps = appState.customers.filter(c => c.role === 'SUPPLIER' || c.role === 'BOTH');
                supSelect.innerHTML = '<option value="">-- Tất cả Nhà Cung Cấp --</option>' +
                    supps.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
                if (preselectSupplierId) supSelect.value = preselectSupplierId;
            }

            switchSupplierReturnTab('create');
            renderSupplierReturnItems();
            renderSupplierReturnHistory();
            openModal('modal-return-supplier');
        }

        function switchSupplierReturnTab(tab) {
            const btnCreate = document.getElementById('ret-tab-create');
            const btnHist = document.getElementById('ret-tab-history');
            const panelCreate = document.getElementById('ret-panel-create');
            const panelHist = document.getElementById('ret-panel-history');
            if (!btnCreate || !btnHist) return;

            if (tab === 'create') {
                btnCreate.className = 'px-3 py-1.5 rounded-lg bg-amber-600 text-white font-extrabold';
                btnHist.className = 'px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200';
                panelCreate.classList.remove('hidden');
                panelHist.classList.add('hidden');
            } else {
                btnHist.className = 'px-3 py-1.5 rounded-lg bg-amber-600 text-white font-extrabold';
                btnCreate.className = 'px-3 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold hover:bg-slate-200';
                panelHist.classList.remove('hidden');
                panelCreate.classList.add('hidden');
                renderSupplierReturnHistory();
            }
        }

        function updateSupplierReturnTotals() {
            const supId = document.getElementById('ret-sup-select')?.value || '';
            const supp = appState.customers.find(c => c.id === supId);
            const debtVal = supp ? getPartnerLedgerStats(supp).payableDebt : 0;

            let totalQtySelected = 0;
            let totalRefund = 0;
            Object.values(groupedSupplierReturnMap).forEach(entry => {
                const q = Math.max(0, Number(entry?.qty) || 0);
                const p = Math.max(0, Number(entry?.refundUnitPrice) || 0);
                if (q > 0) {
                    totalQtySelected += q;
                    totalRefund += q * p;
                }
            });

            const afterDebt = Math.max(0, debtVal - totalRefund);
            const excessRefund = Math.max(0, totalRefund - debtVal);

            const cntEl = document.getElementById('ret-selected-count');
            const debtEl = document.getElementById('ret-current-debt');
            const refEl = document.getElementById('ret-total-refund');
            const afterEl = document.getElementById('ret-after-debt');
            const excessHint = document.getElementById('ret-excess-refund-hint');

            if (cntEl) cntEl.textContent = String(totalQtySelected);
            if (debtEl) debtEl.textContent = supp ? formatSensitiveVND(debtVal) : 'Tất cả NCC';
            if (refEl) refEl.textContent = formatVND(totalRefund);
            if (afterEl) afterEl.textContent = supp ? formatSensitiveVND(afterDebt) : '—';

            if (excessHint) {
                if (supp && excessRefund > 0) {
                    excessHint.classList.remove('hidden');
                    excessHint.textContent = `Giá trị trả (${formatVND(totalRefund)}) lớn hơn nợ hiện tại (${formatVND(debtVal)}): hệ thống sẽ trừ sạch nợ về 0 ₫ và ghi nhận phần dư ${formatVND(excessRefund)} NCC cần hoàn trả.`;
                } else {
                    excessHint.classList.add('hidden');
                    excessHint.textContent = '';
                }
            }
        }

        function renderSupplierReturnItems() {
            const tbody = document.getElementById('ret-sup-tbody');
            if (!tbody) return;
            const filterSupId = document.getElementById('ret-sup-select')?.value || '';
            const keyword = (document.getElementById('ret-sup-search')?.value || '').trim().toLowerCase();

            const groups = getGroupedSupplierReturnCandidates(filterSupId, keyword);
            if (groups.length === 0) {
                tbody.innerHTML = '<tr><td colspan="6" class="p-4 text-center text-slate-400">Không có sản phẩm sẵn bán nào khớp điều kiện lọc.</td></tr>';
                updateSupplierReturnTotals();
                return;
            }

            tbody.innerHTML = groups.map(g => {
                const supp = appState.customers.find(c => c.id === g.supplierId);
                const stateEntry = groupedSupplierReturnMap[g.key];
                const retQty = Math.min(g.maxQty, Math.max(0, Number(stateEntry?.qty) || 0));
                const refundUnit = stateEntry && stateEntry.refundUnitPrice !== undefined ? stateEntry.refundUnitPrice : g.importPrice;
                const isSelected = retQty > 0;

                return `
                    <tr class="${isSelected ? 'bg-amber-50/80' : 'hover:bg-slate-50'}">
                        <td class="p-2">
                            <div class="font-bold text-slate-900 leading-snug">${g.name}</div>
                            <div class="text-[10px] text-slate-500">${g.category}${g.sampleSerials.length ? ' • SN: ' + g.sampleSerials.slice(0, 3).join(', ') + (g.sampleSerials.length > 3 ? '...' : '') : ' • Không Serial'}</div>
                        </td>
                        <td class="p-2 font-semibold text-slate-700">${supp ? supp.name : 'Nhập lẻ'}</td>
                        <td class="p-2 text-center">
                            <span class="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-extrabold text-[11px]">${g.maxQty} SP</span>
                        </td>
                        <td class="p-2 text-center">
                            <div class="inline-flex items-center gap-1">
                                <button type="button" onclick="adjustSupplierReturnQty('${encodeURIComponent(g.key)}', ${g.maxQty}, ${g.importPrice}, -1)" class="w-6 h-6 rounded-md bg-slate-200 hover:bg-slate-300 font-black text-slate-800">-</button>
                                <input type="number" min="0" max="${g.maxQty}" value="${retQty}" onchange="setSupplierReturnQty('${encodeURIComponent(g.key)}', ${g.maxQty}, ${g.importPrice}, this.value)" class="w-12 px-1 py-1 rounded-lg border border-slate-300 text-center font-extrabold text-amber-800 bg-white" />
                                <button type="button" onclick="adjustSupplierReturnQty('${encodeURIComponent(g.key)}', ${g.maxQty}, ${g.importPrice}, 1)" class="w-6 h-6 rounded-md bg-slate-200 hover:bg-slate-300 font-black text-slate-800">+</button>
                                <button type="button" onclick="setSupplierReturnQty('${encodeURIComponent(g.key)}', ${g.maxQty}, ${g.importPrice}, ${g.maxQty})" title="Trả toàn bộ số lượng tồn" class="px-1.5 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold text-[10px]">Hết</button>
                            </div>
                        </td>
                        <td class="p-2 text-right font-semibold text-slate-600">${formatSensitiveVND(g.importPrice)}</td>
                        <td class="p-2 text-right">
                            <input type="text" value="${formatDots(refundUnit)}" ${isSelected ? '' : 'disabled'} oninput="formatMoneyInput(this); updateSupplierReturnGroupPrice('${encodeURIComponent(g.key)}', this.value)" class="w-28 px-2 py-1 rounded-lg border border-slate-300 text-right font-bold text-emerald-700 disabled:bg-slate-100 disabled:text-slate-400" />
                        </td>
                    </tr>
                `;
            }).join('');

            updateSupplierReturnTotals();
        }

        function setSupplierReturnQty(encodedKey, maxQty, defaultPrice, rawVal) {
            const key = decodeURIComponent(encodedKey);
            const nextQty = Math.min(maxQty, Math.max(0, parseInt(rawVal, 10) || 0));
            const supSel = document.getElementById('ret-sup-select');
            const parts = key.split('||');
            if (nextQty <= 0) {
                delete groupedSupplierReturnMap[key];
            } else {
                const prevPrice = groupedSupplierReturnMap[key]?.refundUnitPrice;
                groupedSupplierReturnMap[key] = {
                    qty: nextQty,
                    refundUnitPrice: prevPrice !== undefined ? prevPrice : (Number(defaultPrice) || 0)
                };
                if (supSel && !supSel.value && parts[0] && parts[0] !== 'NONE') {
                    supSel.value = parts[0];
                }
            }
            renderSupplierReturnItems();
        }

        function adjustSupplierReturnQty(encodedKey, maxQty, defaultPrice, delta) {
            const key = decodeURIComponent(encodedKey);
            const curQty = Number(groupedSupplierReturnMap[key]?.qty) || 0;
            setSupplierReturnQty(encodedKey, maxQty, defaultPrice, curQty + delta);
        }

        function updateSupplierReturnGroupPrice(encodedKey, valStr) {
            const key = decodeURIComponent(encodedKey);
            if (!groupedSupplierReturnMap[key]) return;
            groupedSupplierReturnMap[key].refundUnitPrice = parseMoney(valStr);
            updateSupplierReturnTotals();
        }

        function openSupplierReturnDetailModal(retId) {
            const r = (appState.supplierReturns || []).find(x => x.id === retId);
            if (!r) return;
            const availForSupp = appState.items.filter(it => it.status === 'AVAILABLE' && (!r.supplierId || it.supplierId === r.supplierId));
            document.getElementById('timeline-item-title').textContent = `Chi Tiết & Chỉnh Sửa Phiếu Trả NCC — ${r.code}`;
            document.getElementById('timeline-item-meta').textContent = `NCC: ${r.supplierName} • Ngày trả: ${formatDate(r.date)} • Hình thức: ${r.method === 'CASH' ? 'Hoàn tiền mặt/CK' : 'Trừ nợ NCC'}`;

            document.getElementById('timeline-item-body').innerHTML = `
                <div class="space-y-3">
                    <div class="overflow-x-auto border border-slate-200 rounded-xl">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
                                <tr>
                                    <th class="py-2 px-3">STT</th>
                                    <th class="py-2 px-3">Sản Phẩm Đã Trả NCC</th>
                                    <th class="py-2 px-3 text-center">SL</th>
                                    <th class="py-2 px-3 text-right">Đơn Giá Trả</th>
                                    <th class="py-2 px-3 text-right">Thành Tiền</th>
                                    <th class="py-2 px-3 text-center">Bớt SP</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                                ${(r.items || []).map((it, idx) => {
                                    const qty = Math.max(1, Number(it.qty) || 1);
                                    const unitP = Number(it.refundPrice ?? it.costPrice ?? 0);
                                    return `
                                        <tr>
                                            <td class="py-2 px-3">${idx + 1}</td>
                                            <td class="py-2 px-3 font-bold text-slate-900">${it.name}</td>
                                            <td class="py-2 px-3 text-center font-bold">${qty}</td>
                                            <td class="py-2 px-3 text-right">${formatVND(unitP)}</td>
                                            <td class="py-2 px-3 text-right font-extrabold text-amber-700">${formatVND(qty * unitP)}</td>
                                            <td class="py-2 px-3 text-center">
                                                <button type="button" onclick="removeLineFromSupplierReturn('${r.id}', ${idx})" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]">Hoàn lại kho</button>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                        <div class="font-bold text-amber-950">Thêm sản phẩm tồn kho vào phiếu trả NCC này:</div>
                        <div class="flex flex-col sm:flex-row gap-2">
                            <select id="edit-ret-supp-add-item" class="flex-1 px-3 py-1.5 rounded-xl border border-slate-300 bg-white font-semibold">
                                ${availForSupp.length === 0
                                    ? '<option value="">-- Không còn sản phẩm tồn kho của NCC này --</option>'
                                    : availForSupp.map(it => `<option value="${it.id}">${it.name} (${formatSerialDisplay(it)}) — Giá nhập: ${formatVND(it.importPrice)}</option>`).join('')}
                            </select>
                            <button type="button" onclick="addLineToSupplierReturn('${r.id}')" class="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold shrink-0">+ Thêm Vào Phiếu Trả</button>
                        </div>
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-slate-100">
                        <div class="font-extrabold text-sm">Tổng giá trị phiếu trả: <span class="text-emerald-700">${formatVND(r.totalAmount)}</span></div>
                        <button type="button" onclick="printSupplierReturnReceipt('${r.id}')" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold"><i class="fa-solid fa-print mr-1"></i> In Phiếu Trả NCC</button>
                    </div>
                </div>
            `;
            openModal('modal-item-timeline');
        }

        function removeLineFromSupplierReturn(retId, lineIdx) {
            const r = (appState.supplierReturns || []).find(x => x.id === retId);
            if (!r || !r.items || !r.items[lineIdx]) return;
            const removed = r.items.splice(lineIdx, 1)[0];
            const idsToRestore = Array.isArray(removed.itemIds) && removed.itemIds.length > 0 ? removed.itemIds : (removed.id ? [removed.id] : []);
            idsToRestore.forEach(uid => {
                const inv = appState.items.find(i => i.id === uid);
                if (inv) {
                    inv.status = 'AVAILABLE';
                    delete inv.returnDate;
                }
            });
            r.totalAmount = (r.items || []).reduce((s, x) => s + Math.max(1, Number(x.qty) || 1) * Number(x.refundPrice ?? x.costPrice ?? 0), 0);
            saveState();
            renderInventory();
            renderSuppliersTable();
            renderSupplierReturnHistory();
            openSupplierReturnDetailModal(retId);
            showToast(`Đã gỡ "${removed.name}" khỏi phiếu trả & hoàn lại vào kho!`);
        }

        function addLineToSupplierReturn(retId) {
            const r = (appState.supplierReturns || []).find(x => x.id === retId);
            const itemId = document.getElementById('edit-ret-supp-add-item')?.value;
            const inv = appState.items.find(i => i.id === itemId);
            if (!r || !inv || inv.status !== 'AVAILABLE') return;
            inv.status = 'RETURNED_SUPPLIER';
            inv.returnDate = r.date || getTodayStr();
            const unitP = Number(inv.importPrice) || 0;
            r.items.push({
                id: inv.id,
                itemIds: [inv.id],
                name: inv.name,
                qty: 1,
                costPrice: unitP,
                refundPrice: unitP
            });
            r.totalAmount = (r.items || []).reduce((s, x) => s + Math.max(1, Number(x.qty) || 1) * Number(x.refundPrice ?? x.costPrice ?? 0), 0);
            saveState();
            renderInventory();
            renderSuppliersTable();
            renderSupplierReturnHistory();
            openSupplierReturnDetailModal(retId);
            showToast(`Đã thêm "${inv.name}" vào phiếu trả hàng NCC!`);
        }

        function openCustomerReturnDetailModal(retId) {
            const r = (appState.returns || []).find(x => x.id === retId);
            if (!r) return;
            document.getElementById('timeline-item-title').textContent = `Chi Tiết Phiếu Đổi / Trả Hàng — ${r.id}`;
            document.getElementById('timeline-item-meta').textContent = `Khách hàng: ${r.customerName} • Ngày: ${formatDate(r.date)} • Đơn gốc: ${r.sourceOrderId || '—'}`;
            document.getElementById('timeline-item-body').innerHTML = `
                <div class="space-y-3">
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div class="font-extrabold text-slate-800">Nội dung chi tiết (đã gom nhóm theo sản phẩm):</div>
                        <div>${renderCustomerReturnGroupedSummaryHtml(r)}</div>
                        <div class="pt-1 border-t border-slate-200"><strong>Lý do đổi / trả:</strong> ${r.reason || 'Theo thỏa thuận'}</div>
                    </div>
                    <div class="flex justify-end gap-2">
                        <button type="button" onclick="printReturnReceipt('${r.id}')" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"><i class="fa-solid fa-print mr-1"></i> In Biên Bản Đổi / Trả</button>
                    </div>
                </div>
            `;
            openModal('modal-item-timeline');
        }

        function renderSupplierReturnHistory() {
            const countEl = document.getElementById('ret-history-count');
            if (countEl) countEl.textContent = (appState.supplierReturns || []).length;
            const hTbody = document.getElementById('ret-history-tbody');
            if (!hTbody) return;

            if (!appState.supplierReturns || appState.supplierReturns.length === 0) {
                hTbody.innerHTML = '<tr><td colspan="5" class="p-4 text-center text-slate-400">Chưa có phiếu trả hàng nhà cung cấp nào.</td></tr>';
                return;
            }

            hTbody.innerHTML = appState.supplierReturns.map(r => {
                const itemsHtml = renderGroupedReturnLinesHtml(r.items || [], 'SUPPLIER', { sensitive: true }) || '<span class="text-slate-400">—</span>';
                const methodLabel = r.method === 'CASH'
                    ? '<span class="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">Hoàn tiền mặt/CK</span>'
                    : '<span class="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">Trừ nợ NCC</span>';
                return `
                    <tr>
                        <td class="p-2 whitespace-nowrap">
                            <div onclick="openSupplierReturnDetailModal('${r.id}')" title="Click để xem chi tiết & thêm/bớt SP trả hàng NCC" class="cursor-pointer font-mono-code font-extrabold text-amber-700 hover:underline">${r.code}</div>
                            <div class="text-[10px] text-slate-500">${formatDate(r.date)}</div>
                        </td>
                        <td class="p-2 font-bold text-slate-800">${r.supplierName}</td>
                        <td class="p-2 space-y-0.5">
                            ${itemsHtml}
                            ${r.reason ? `<div class="text-[10px] text-slate-500 pt-0.5">Lý do: ${r.reason}</div>` : ''}
                        </td>
                        <td class="p-2 whitespace-nowrap">${methodLabel}</td>
                        <td class="p-2 text-right whitespace-nowrap space-y-1">
                            <div class="font-black text-emerald-700">${formatSensitiveVND(r.totalAmount)}</div>
                            <button type="button" onclick="printSupplierReturnReceipt('${r.id}')" class="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-900 text-white font-bold text-[10px]"><i class="fa-solid fa-print mr-1"></i>In Phiếu</button>
                        </td>
                    </tr>
                `;
            }).join('');
        }

        function printSupplierReturnReceipt(retId) {
            const r = (appState.supplierReturns || []).find(x => x.id === retId);
            if (!r) return;
            const supp = appState.customers.find(c => c.id === r.supplierId);
            const groupedItems = groupReturnLineItems(r.items || [], 'SUPPLIER');
            const rowsHtml = groupedItems.map((g, idx) => {
                const snHtml = g.serials.length ? `<div class="text-[10px] font-mono-code text-slate-500">SN: ${g.serials.join(', ')}</div>` : '';
                return `
                    <tr>
                        <td class="border border-slate-400 py-2 px-1.5 text-center">${String(idx + 1).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2.5"><div class="font-bold leading-snug">${g.name}</div>${snHtml}</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center whitespace-nowrap">${String(g.qty).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap">${formatDots(g.unitPrice)} đ</td>
                        <td class="border border-slate-400 py-2 px-2 text-right font-bold whitespace-nowrap">${formatDots(g.total)} đ</td>
                        <td class="border border-slate-400 py-2 px-2 text-[11px]">${r.reason || 'Trả hàng NCC'}</td>
                    </tr>
                `;
            }).join('');

            const standardHtml = `
                <div class="max-w-4xl mx-auto p-4 bg-white text-slate-900 text-xs">
                    ${getPrintCompanyHeaderHtml()}
                    <div class="text-center mb-4">
                        <h2 class="text-lg font-extrabold text-amber-700 uppercase">PHIẾU XUẤT TRẢ HÀNG NHÀ CUNG CẤP (NCC)</h2>
                        <div class="text-[11px] text-slate-600 mt-0.5">Số phiếu: <strong>${r.code}</strong> | Ngày lập: <strong>${formatDate(r.date)}</strong></div>
                    </div>
                    <table class="w-full border-collapse border border-slate-400 mb-3 text-xs">
                        <tr>
                            <td class="border border-slate-400 p-2 w-3/5"><strong>Nhà cung cấp nhận lại:</strong> ${r.supplierName}</td>
                            <td class="border border-slate-400 p-2 w-2/5"><strong>Điện thoại:</strong> ${supp?.phone || '—'}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2" colspan="2"><strong>Hình thức đối chiếu:</strong> ${r.method === 'CASH' ? 'NCC hoàn tiền mặt / Chuyển khoản' : 'Giảm trừ trực tiếp công nợ LCL nợ NCC'} ${r.reason ? '• <strong>Lý do:</strong> ' + r.reason : ''}</td>
                        </tr>
                    </table>
                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <thead>
                            <tr class="bg-amber-700 text-white">
                                <th class="border border-slate-400 py-2 px-1.5 w-9 text-center">STT</th>
                                <th class="border border-slate-400 py-2 px-2.5">Tên sản phẩm / Linh kiện trả lại</th>
                                <th class="border border-slate-400 py-2 px-1.5 w-10 text-center">SL</th>
                                <th class="border border-slate-400 py-2 px-2 w-28 text-right whitespace-nowrap">Đơn giá trả</th>
                                <th class="border border-slate-400 py-2 px-2 w-32 text-right whitespace-nowrap">Thành tiền</th>
                                <th class="border border-slate-400 py-2 px-2 w-32">Ghi chú / Lý do</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                            <tr>
                                <td colspan="4" class="border border-slate-400 py-1.5 px-2 text-right font-extrabold text-sm">Tổng giá trị trả hàng NCC:</td>
                                <td class="border border-slate-400 py-1.5 px-2 text-right font-extrabold text-sm text-amber-700 whitespace-nowrap">${formatDots(r.totalAmount)} đ</td>
                                <td class="border border-slate-400 py-1.5 px-2"></td>
                            </tr>
                            <tr>
                                <td colspan="6" class="border border-slate-400 py-1.5 px-2 italic text-slate-700">Bằng chữ: <strong>${numberToVietnameseWords(r.totalAmount)}</strong></td>
                            </tr>
                        </tbody>
                    </table>
                    <div class="grid grid-cols-2 gap-8 pt-6 text-center font-bold">
                        <div>ĐẠI DIỆN NHÀ CUNG CẤP<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
                        <div>NGƯỜI LẬP PHIẾU LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
                    </div>
                </div>
            `;
            showManagedPrintPreview({
                type: 'SUPPLIER_RETURN',
                supportsThermal: true,
                title: `Phiếu Trả Hàng Nhà Cung Cấp — ${r.code}`,
                standardHtml,
                thermalData: {
                    docTitle: 'PHIẾU TRẢ HÀNG NCC',
                    docCode: r.code,
                    dateTimeText: formatDate(r.date),
                    partnerLabel: 'Nhà cung cấp',
                    partnerName: r.supplierName || 'NCC',
                    partnerPhone: supp?.phone || '',
                    noteText: `${r.method === 'CASH' ? 'Hoàn tiền mặt / CK' : 'Giảm trừ công nợ NCC'}${r.reason ? ' • ' + r.reason : ''}`,
                    items: groupedItems.map(g => ({
                        name: g.name,
                        qty: g.qty,
                        unitPrice: g.unitPrice,
                        lineTotal: g.total,
                        serials: g.serials || []
                    })),
                    summaryRows: [
                        { label: 'Hình thức:', value: r.method === 'CASH' ? 'Hoàn tiền ngay' : 'Trừ nợ NCC' },
                        { label: 'TỔNG GIÁ TRỊ TRẢ:', value: `${formatDots(r.totalAmount)} đ`, bold: true }
                    ],
                    amountInWords: numberToVietnameseWords(r.totalAmount),
                    showQr: false,
                    warrantyNote: false,
                    leftSign: 'Đại diện NCC',
                    rightSign: 'LCL COMPUTECH'
                }
            });
        }

        function submitSupplierReturn() {
            const activeEntries = Object.entries(groupedSupplierReturnMap).filter(([, v]) => (Number(v?.qty) || 0) > 0);
            if (activeEntries.length === 0) {
                showToast('Vui lòng chọn số lượng ít nhất 1 sản phẩm cần trả nhà cung cấp!', 'error');
                return;
            }

            const method = document.getElementById('ret-sup-method')?.value || 'DEBT';
            const retDate = document.getElementById('ret-sup-date')?.value || getTodayStr();
            const reason = (document.getElementById('ret-sup-reason')?.value || '').trim();
            const selectedSupId = document.getElementById('ret-sup-select')?.value || '';

            const allGroups = getGroupedSupplierReturnCandidates('', '');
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
                const pickedSerials = [];

                pickedItems.forEach(item => {
                    item._prevPaidBeforeReturn = getItemImportPaidAmount(item);
                    item.status = 'RETURNED_SUPPLIER';
                    item.returnDate = retDate;
                    item.returnNote = reason;
                    item.importPaidAmount = Number(item.importPrice) || 0;
                    item.importPaid = true;
                    if ((item.serial || '').trim()) pickedSerials.push(item.serial.trim());
                });

                const lineRefund = takeQty * refundUnit;
                totalRefund += lineRefund;
                totalReturnedUnits += takeQty;

                returnedItems.push({
                    id: pickedItems[0]?.id || '',
                    name: grp.name,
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

            const suppObj = appState.customers.find(c => c.id === detectedSupId);
            const supplierName = suppObj ? suppObj.name : 'Nhà cung cấp lẻ';
            const retCode = generateUniqueId('TH-NCC', appState.supplierReturns);

            if (method === 'DEBT' && suppObj && totalRefund > 0) {
                // Nếu hàng trả lại trước đó đã thanh toán tiền (importPaidAmount > 0), việc cấn trừ vào công nợ NCC
                // sẽ giảm số tiền đã trả trên các sản phẩm còn lại của NCC này để dư nợ phải trả giảm đúng bằng giá trị hàng trả.
                let extraCreditToApply = 0;
                returnedItems.forEach(ri => {
                    const origItem = appState.items.find(x => x.id === ri.id);
                    const prevPaidOnOrig = origItem ? (origItem._prevPaidBeforeReturn || 0) : 0;
                    const unpaidOnOrig = Math.max(0, (Number(ri.costPrice) || 0) - prevPaidOnOrig);
                    extraCreditToApply += Math.max(0, (Number(ri.refundPrice) || 0) - unpaidOnOrig);
                });
                if (extraCreditToApply > 0) {
                    let remEx = extraCreditToApply;
                    appState.items
                        .filter(it => it.supplierId === suppObj.id && it.status !== 'RETURNED_SUPPLIER' && getItemImportPaidAmount(it) > 0)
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
                id: 'RET-' + Date.now(),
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
                    id: generateUniqueId('FIN', appState.financeRecords),
                    type: 'INCOME',
                    category: 'Hoàn tiền trả hàng NCC',
                    title: `NCC ${supplierName} hoàn tiền phiếu trả ${retCode}${reason ? ' (' + reason + ')' : ''}`,
                    amount: totalRefund,
                    date: retDate,
                    customerId: detectedSupId || null
                });
            }

            appState.items.forEach(it => { delete it._prevPaidBeforeReturn; });
            groupedSupplierReturnMap = {};
            saveState();
            renderInventory();
            renderSuppliersTable();
            renderDashboard();
            closeModal('modal-return-supplier');
            refreshOpenStackedModalsAfterItemChange();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('SUPP_RETURN_DRAFT');
            showToast(`Đã lập phiếu trả ${totalReturnedUnits} SP cho ${supplierName} (${formatVND(totalRefund)})!`);
        }

