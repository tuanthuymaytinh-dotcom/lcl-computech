/* ==================== 05-sales-orders.js ==================== */
/* Sales cart, PC combo merge, submitSaleOrder, orders table, delete confirm modal */
        // ==================== SALES (BỎ CHỮ FIFO, CLICK THẲNG TÊN SP ĐỂ CHỌN BÁN, RÀNG BUỘC TỒN KHO) ====================
        function getSortedSaleBuyers() {
            return [...appState.customers].sort((a, b) => {
                const aCust = (a.role === 'CUSTOMER' || a.role === 'BOTH') ? 0 : 1;
                const bCust = (b.role === 'CUSTOMER' || b.role === 'BOTH') ? 0 : 1;
                return aCust - bCust;
            });
        }

        function formatBuyerLabel(c) {
            if (!c) return '';
            const tag = c.role === 'SUPPLIER' ? ' [NCC]' : c.role === 'BOTH' ? ' [KH & NCC]' : '';
            return `${c.name}${c.phone ? ' - ' + c.phone : ''}${tag}`;
        }

        function selectSaleCustomer(custId) {
            const hiddenInp = document.getElementById('sale-customer-select');
            const searchInp = document.getElementById('sale-customer-search');
            const dd = document.getElementById('sale-customer-dropdown');
            const c = appState.customers.find(x => x.id === custId);
            if (hiddenInp) hiddenInp.value = c ? c.id : '';
            if (searchInp) searchInp.value = c ? formatBuyerLabel(c) : '';
            if (dd) dd.classList.add('hidden');
        }

        function toggleSaleCustomerDropdown() {
            const dd = document.getElementById('sale-customer-dropdown');
            if (!dd) return;
            if (dd.classList.contains('hidden')) {
                filterSaleCustomerDropdown('', true);
            } else {
                dd.classList.add('hidden');
            }
        }

        function filterSaleCustomerDropdown(query, showAll = false) {
            const dd = document.getElementById('sale-customer-dropdown');
            if (!dd) return;
            const buyers = getSortedSaleBuyers();
            const q = showAll ? '' : String(query || '').trim().toLowerCase();
            const matched = buyers.filter(c =>
                !q || (c.name || '').toLowerCase().includes(q) || (c.phone || '').includes(q) || (c.address || '').toLowerCase().includes(q)
            );
            dd.innerHTML = matched.length === 0
                ? `<div class="p-2.5 text-center text-slate-400">Không tìm thấy khách hàng "${query}". Bấm "+ Khách Hàng Mới" ở góc trên để thêm.</div>`
                : matched.map(c => `
                    <div onclick="selectSaleCustomer('${c.id}')" class="p-2.5 hover:bg-blue-50 cursor-pointer flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="font-bold text-slate-900 truncate">${c.name}</div>
                            <div class="text-[10px] text-slate-500 truncate">${c.phone || 'Chưa có SĐT'}${c.address ? ' • ' + c.address : ''}</div>
                        </div>
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${c.role === 'SUPPLIER' ? 'bg-amber-100 text-amber-800' : c.role === 'BOTH' ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}">
                            ${c.role === 'SUPPLIER' ? 'NCC' : c.role === 'BOTH' ? 'KH & NCC' : 'Khách hàng'}
                        </span>
                    </div>
                `).join('');
            dd.classList.remove('hidden');
        }

        document.addEventListener('click', (e) => {
            const sInp = document.getElementById('sale-customer-search');
            const dd = document.getElementById('sale-customer-dropdown');
            if (sInp && dd && !sInp.contains(e.target) && !dd.contains(e.target) && !e.target.closest('button[onclick="toggleSaleCustomerDropdown()"]')) {
                dd.classList.add('hidden');
            }
        });

        function getUsedQtyInSalesCartForGroup(gKey) {
            if (!gKey) return 0;
            return salesCart
                .filter(c => !c.isService && c.groupKey === gKey)
                .reduce((s, c) => s + Math.max(1, Number(c.qty) || 1), 0);
        }

        function renderSalesTab() {
            const hiddenCust = document.getElementById('sale-customer-select');
            const searchCust = document.getElementById('sale-customer-search');
            const buyers = getSortedSaleBuyers();
            if (hiddenCust) {
                const curId = hiddenCust.value;
                const found = buyers.find(b => b.id === curId) || buyers[0];
                if (found) {
                    hiddenCust.value = found.id;
                    if (searchCust && document.activeElement !== searchCust) {
                        searchCust.value = formatBuyerLabel(found);
                    }
                }
            }

            const dateInp = document.getElementById('sale-date-input');
            if (dateInp && !dateInp.value) dateInp.value = getTodayStr();

            const q = stripViTones(document.getElementById('sales-item-search')?.value || '');

            // v124: Khi đang sửa đơn cũ, cộng thêm các đơn vị vật lý của chính đơn đó vào nguồn chọn tạm để không báo thiếu kho ảo
            const editingOrderUnits = (window._editingOrderIdV95 && Array.isArray(appState.orders))
                ? new Set(((appState.orders.find(o => o.id === window._editingOrderIdV95)?.items) || []).filter(oi => !oi.isService && oi.serial !== 'DICH-VU').map(oi => oi.itemId))
                : new Set();

            // Gom nhóm các sản phẩm cùng loại (cùng tên) để không liệt kê hàng trăm dòng trùng nhau
            const groupMap = new Map();
            appState.items
                .filter(it => it.status === 'AVAILABLE' || editingOrderUnits.has(it.id))
                .sort((a, b) => (a.importDate || '').localeCompare(b.importDate || ''))
                .forEach(it => {
                    const gKey = (it.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                    if (!groupMap.has(gKey)) {
                        groupMap.set(gKey, {
                            groupKey: gKey,
                            sample: it,
                            units: []
                        });
                    }
                    groupMap.get(gKey).units.push(it);
                });

            const allGroups = Array.from(groupMap.values())
                .map(g => {
                    const inCartQty = getUsedQtyInSalesCartForGroup(g.groupKey);
                    const remQty = Math.max(0, g.units.length - inCartQty);
                    return { ...g, inCartQty, remQty };
                })
                // v124: Giữ hiển thị sản phẩm đã chọn hết vào giỏ (mờ + nhãn "Đang trong giỏ") thay vì làm biến mất khiến người dùng tưởng mất hàng
                .filter(g => g.remQty > 0 || g.inCartQty > 0)
                .filter(g => {
                    if (!q) return true;
                    const it = g.sample;
                    const hay = stripViTones(`${it.name} ${it.sku || ''} ${it.barcode || ''} ${getItemFullSpecs(it)} ${g.units.map(u => `${u.serial || ''} ${u.id} ${u.sku || ''} ${u.barcode || ''}`).join(' ')}`);
                    return hay.includes(q);
                });

            window._salesAvailableGroups = allGroups;
            const totalAvailUnits = allGroups.reduce((s, g) => s + g.remQty, 0);

            const badge = document.getElementById('sales-stock-avail-badge');
            if (badge) badge.textContent = `${allGroups.length} mặt hàng (${totalAvailUnits} SP sẵn bán)`;

            const listEl = document.getElementById('sales-available-list');
            if (listEl) {
                listEl.innerHTML = allGroups.length === 0
                    ? `<div class="py-8 text-center text-xs text-slate-400">Không còn sản phẩm phù hợp sẵn bán trong kho.</div>`
                    : allGroups.map((g, gIdx) => {
                        const it = g.sample;
                        // Gộp các lô cùng Giá vốn thành 1 thẻ duy nhất (tránh rải nhiều thẻ vàng cùng giá vốn khác ngày)
                        const costLotsMap = new Map();
                        g.units.forEach(u => {
                            const cVal = getItemTotalCost(u);
                            const lotKey = `${cVal}`;
                            if (!costLotsMap.has(lotKey)) {
                                costLotsMap.set(lotKey, { cost: cVal, count: 0 });
                            }
                            costLotsMap.get(lotKey).count += 1;
                        });
                        const costLots = Array.from(costLotsMap.values()).sort((a, b) => a.cost - b.cost);
                        const hasMultipleCostLots = costLots.length > 1;
                        const lotsBadgeHtml = isMaskedMode()
                            ? ''
                            : costLots.map(lt => `<span class="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 font-semibold text-[10px]">Vốn ${formatDots(lt.cost)}đ (SL ${lt.count})</span>`).join(' ');

                        const isAllInCart = g.remQty <= 0 && g.inCartQty > 0;
                        const serialHint = g.remQty > 1
                            ? `Gồm ${g.remQty} chiếc sẵn kho`
                            : (g.remQty === 1 ? `SN: ${formatSerialDisplay(it)}` : `Đã đưa hết ${g.inCartQty} SP vào giỏ`);
                        return `
                            <div onclick="${isAllInCart ? `showToast('Toàn bộ tồn kho của sản phẩm này đang nằm trong giỏ hàng bên phải!', 'warning')` : `hideProductHoverPreview(); addGroupToSalesCart(${gIdx})`}" onmouseenter="showProductHoverPreview(event, '${it.id}')" onmousemove="moveProductHoverPreview(event)" onmouseleave="hideProductHoverPreview()" title="${isAllInCart ? 'Sản phẩm đã nằm hết trong giỏ hàng' : 'Click để đưa vào phiếu xuất bán'}" class="p-3 rounded-xl border ${isAllInCart ? 'border-indigo-200 bg-indigo-50/40 opacity-75' : (hasMultipleCostLots ? 'border-amber-300 bg-white' : 'border-slate-200 bg-white')} hover:border-red-500 hover:bg-red-50/40 flex items-center justify-between gap-2 text-xs cursor-pointer transition group">
                                <div class="min-w-0 flex-1 space-y-1">
                                    <div class="font-bold text-slate-900 group-hover:text-red-600 truncate">
                                        <i class="fa-solid ${isAllInCart ? 'fa-check-double text-indigo-500' : 'fa-circle-plus text-red-500'} mr-1 text-[11px]"></i>${escapeHtml(it.name)}
                                    </div>
                                    ${getItemFullSpecs(it) ? `<div class="text-[10px] text-indigo-800 font-semibold truncate">${escapeHtml(getItemFullSpecs(it))}</div>` : ''}
                                    <div class="text-[11px] text-slate-500 flex flex-wrap items-center gap-1.5">
                                        <span>${serialHint}</span>
                                        <span>•</span>
                                        ${isAllInCart
                                            ? `<span class="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-[10px]">Đang trong giỏ: ${g.inCartQty}</span>`
                                            : `<span class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">Còn ${g.remQty} SP</span>`}
                                        ${(!isAllInCart && g.inCartQty > 0) ? `<span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px]">Trong giỏ: ${g.inCartQty}</span>` : ''}
                                        ${g.remQty > 1 ? `<button type="button" onclick="event.stopPropagation(); openPickSpecificLotModal(${gIdx})" class="px-2 py-0.5 rounded bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white font-bold text-[10px] transition">Chọn đích danh lô/SN</button>` : ''}
                                    </div>
                                    ${lotsBadgeHtml ? `<div class="flex flex-wrap gap-1 pt-0.5">${lotsBadgeHtml}</div>` : ''}
                                </div>
                                <div class="text-right shrink-0">
                                    <div class="font-extrabold text-red-600">${formatVND(it.sellPrice)}</div>
                                    <div class="text-[10px] ${isAllInCart ? 'text-indigo-600' : 'text-slate-400 group-hover:text-red-600'} font-semibold">${isAllInCart ? 'Đã chọn đủ' : '+ Chọn bán'}</div>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            renderSalesCart();
            renderSalesOrdersTable();
        }

        function openPickSpecificLotModal(gIdx) {
            const grp = (window._salesAvailableGroups || [])[gIdx];
            if (!grp) return;
            const alreadyInCartIds = new Set();
            salesCart.forEach(c => (c.specificUnitIds || []).forEach(id => alreadyInCartIds.add(id)));

            const availUnits = grp.units.filter(u => !alreadyInCartIds.has(u.id));
            document.getElementById('timeline-item-title').textContent = `Chọn Đích Danh Lô Giá / Serial — ${grp.sample.name}`;
            document.getElementById('timeline-item-meta').textContent = `Giá bán: ${formatVND(grp.sample.sellPrice)} • Tích chọn đúng chiếc hoặc lô giá bạn muốn xuất bán`;

            document.getElementById('timeline-item-body').innerHTML = `
                <div class="space-y-3">
                    <div class="overflow-x-auto border border-slate-200 rounded-xl max-h-72 overflow-y-auto">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead class="bg-slate-100 text-[10px] uppercase text-slate-600 sticky top-0">
                                <tr>
                                    <th class="py-2 px-3 w-10 text-center">Chọn</th>
                                    <th class="py-2 px-3">Mã Nội Bộ / Serial</th>
                                    <th class="py-2 px-3">Nhà Cung Cấp</th>
                                    <th class="py-2 px-3">Ngày Nhập</th>
                                    <th class="py-2 px-3 text-right">Giá Vốn Lô</th>
                                </tr>
                            </thead>
                            <tbody class="divide-y divide-slate-100">
                                ${availUnits.map(u => {
                                    const supp = appState.customers.find(s => s.id === u.supplierId);
                                    return `
                                        <tr class="hover:bg-indigo-50/50">
                                            <td class="py-2 px-3 text-center">
                                                <input type="checkbox" class="pick-specific-unit-cb w-4 h-4 accent-indigo-600" value="${u.id}">
                                            </td>
                                            <td class="py-2 px-3 font-mono-code font-bold text-blue-700">${formatSerialDisplay(u)}</td>
                                            <td class="py-2 px-3 text-slate-700">${supp?.name || 'Nhập lẻ'}</td>
                                            <td class="py-2 px-3">${formatDate(u.importDate)}</td>
                                            <td class="py-2 px-3 text-right font-extrabold text-amber-800">${formatSensitiveVND(getItemTotalCost(u))}</td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                    <div class="flex justify-end gap-2">
                        <button type="button" onclick="closeModal('modal-item-timeline')" class="px-4 py-2 rounded-xl bg-slate-100 font-bold">Hủy</button>
                        <button type="button" onclick="confirmPickSpecificUnitsToCart(${gIdx})" class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold">
                            <i class="fa-solid fa-check mr-1"></i> Đưa Các Chiếc Đã Chọn Vào Phiếu Xuất
                        </button>
                    </div>
                </div>
            `;
            openModal('modal-item-timeline');
        }

        function confirmPickSpecificUnitsToCart(gIdx) {
            const grp = (window._salesAvailableGroups || [])[gIdx];
            if (!grp) return;
            const checkedIds = Array.from(document.querySelectorAll('.pick-specific-unit-cb:checked')).map(el => el.value);
            if (checkedIds.length === 0) {
                showToast('Vui lòng tích chọn ít nhất 1 chiếc trong danh sách!', 'warning');
                return;
            }
            const pickedUnits = grp.units.filter(u => checkedIds.includes(u.id));
            const it = pickedUnits[0];
            const isMajorDevice = /laptop|pc|workstation|màn hình|bộ máy/i.test(`${it.category} ${it.name}`);
            const lotLabels = Array.from(new Set(pickedUnits.map(u => `Vốn ${formatDots(getItemTotalCost(u))}đ`))).join(', ');

            salesCart.push({
                groupKey: grp.groupKey,
                itemId: it.id,
                specificUnitIds: checkedIds,
                name: it.name,
                specsText: getItemFullSpecs(it),
                serial: pickedUnits.length === 1 ? (it.serial || it.id) : `${pickedUnits.length} chiếc đích danh`,
                qty: pickedUnits.length,
                maxQty: pickedUnits.length,
                price: Number(it.sellPrice) || 0,
                warrantyMonths: (it.custWarrantyMonths !== undefined && it.custWarrantyMonths !== null) ? Number(it.custWarrantyMonths) : 12,
                note: isMaskedMode() ? '' : `Lô chọn đích danh: ${lotLabels}`,
                showNote: isMajorDevice
            });

            closeModal('modal-item-timeline');
            renderSalesTab();
            showToast(`Đã đưa ${pickedUnits.length} chiếc "${it.name}" chọn đích danh vào phiếu xuất!`);
        }

        function addGroupToSalesCart(gIdx) {
            const grp = (window._salesAvailableGroups || [])[gIdx];
            if (!grp || grp.remQty <= 0) {
                showToast('Sản phẩm này đã hết hàng trong kho!', 'error');
                return;
            }
            const existingIdx = salesCart.findIndex(c => c.groupKey === grp.groupKey);
            if (existingIdx !== -1) {
                const maxAvail = grp.units.length;
                if (salesCart[existingIdx].qty < maxAvail) {
                    salesCart[existingIdx].qty += 1;
                    renderSalesTab();
                } else {
                    showToast(`Trong kho chỉ còn tối đa ${maxAvail} sản phẩm "${grp.sample.name}"!`, 'warning');
                }
                return;
            }
            const it = grp.sample;
            const isMajorDevice = /laptop|pc|workstation|màn hình|bộ máy/i.test(`${it.category} ${it.name}`);
            salesCart.push({
                groupKey: grp.groupKey,
                itemId: it.id,
                name: it.name,
                specsText: getItemFullSpecs(it),
                serial: grp.units.length === 1 ? it.serial : '',
                qty: 1,
                maxQty: grp.units.length,
                price: Number(it.sellPrice) || 0,
                warrantyMonths: (it.custWarrantyMonths !== undefined && it.custWarrantyMonths !== null) ? Number(it.custWarrantyMonths) : 12,
                note: '',
                showNote: isMajorDevice
            });
            renderSalesTab();
        }

        function addItemToSalesCart(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it || it.status !== 'AVAILABLE') {
                showToast('Sản phẩm này hiện không còn sẵn trong kho!', 'error');
                return;
            }
            const gKey = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}`;
            const allUnits = appState.items.filter(x => x.status === 'AVAILABLE' && `${(x.name || '').trim().toLowerCase()}__${Number(x.sellPrice) || 0}` === gKey);
            const existingIdx = salesCart.findIndex(c => c.groupKey === gKey);
            if (existingIdx !== -1) {
                if (salesCart[existingIdx].qty < allUnits.length) {
                    salesCart[existingIdx].qty += 1;
                }
                renderSalesTab();
                return;
            }
            const isMajorDevice = /laptop|pc|workstation|màn hình|bộ máy/i.test(`${it.category} ${it.name}`);
            salesCart.push({
                groupKey: gKey,
                itemId: it.id,
                name: it.name,
                specsText: getItemFullSpecs(it),
                serial: allUnits.length === 1 ? it.serial : '',
                qty: 1,
                maxQty: allUnits.length,
                price: Number(it.sellPrice) || 0,
                warrantyMonths: (it.custWarrantyMonths !== undefined && it.custWarrantyMonths !== null) ? Number(it.custWarrantyMonths) : 12,
                note: '',
                showNote: isMajorDevice
            });
            renderSalesTab();
        }

        function toggleSaleCartItemNote(idx) {
            if (!salesCart[idx]) return;
            salesCart[idx].showNote = !salesCart[idx].showNote;
            renderSalesCart();
        }

        function removeSaleCartItem(idx) {
            const item = salesCart[idx];
            if (!item) return;
            openDeleteConfirmModal(
                'Gỡ Sản Phẩm Khỏi Phiếu Xuất?',
                `Bạn có chắc muốn gỡ <strong>${item.name}</strong> khỏi phiếu xuất bán hiện tại không?`,
                () => {
                    salesCart.splice(idx, 1);
                    renderSalesTab();
                }
            );
        }

        function updateSaleCartField(idx, field, val) {
            if (!salesCart[idx]) return;
            if (field === 'qty') {
                const maxQ = Math.max(1, Number(salesCart[idx].maxQty) || 1);
                const parsedQ = Math.max(1, parseInt(val, 10) || 1);
                if (parsedQ > maxQ) {
                    showToast(`Trong kho chỉ còn tối đa ${maxQ} "${salesCart[idx].name}"!`, 'warning');
                }
                const nextQ = Math.min(maxQ, parsedQ);
                salesCart[idx].qty = nextQ;
                const lineEl = document.getElementById(`sale-cart-line-total-${idx}`);
                if (lineEl) {
                    lineEl.textContent = formatDots(nextQ * (Number(salesCart[idx].price) || 0));
                }
                recalcSalesCartTotals(true);
                if (typeof updateSalesComboPreview === 'function') updateSalesComboPreview();
                return;
            }
            if (field === 'price') salesCart[idx].price = parseMoney(val);
            else if (field === 'warrantyMonths') salesCart[idx].warrantyMonths = Number(val) || 0;
            else if (field === 'note') salesCart[idx].note = val;
            recalcSalesCartTotals(true);
            const lineEl = document.getElementById(`sale-cart-line-total-${idx}`);
            if (lineEl) {
                lineEl.textContent = formatVND((Number(salesCart[idx].qty) || 1) * (Number(salesCart[idx].price) || 0));
            }
        }

        let _saleCartDragIdx = null;
        window.onSaleCartDragStart = (e, idx) => {
            _saleCartDragIdx = idx;
            e.dataTransfer.effectAllowed = 'move';
            e.currentTarget.classList.add('opacity-50', 'bg-indigo-50');
        };
        window.onSaleCartDragOver = (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
        };
        window.onSaleCartDrop = (e, targetIdx) => {
            e.preventDefault();
            if (_saleCartDragIdx === null || _saleCartDragIdx === targetIdx) return;
            const [moved] = salesCart.splice(_saleCartDragIdx, 1);
            salesCart.splice(targetIdx, 0, moved);
            _saleCartDragIdx = null;
            renderSalesCart();
        };
        window.onSaleCartDragEnd = (e) => {
            _saleCartDragIdx = null;
            e.currentTarget.classList.remove('opacity-50', 'bg-indigo-50');
        };
        window.moveSaleCartItem = (idx, dir) => {
            const next = idx + dir;
            if (next < 0 || next >= salesCart.length) return;
            const [moved] = salesCart.splice(idx, 1);
            salesCart.splice(next, 0, moved);
            renderSalesCart();
        };

        function renderSalesCart() {
            const box = document.getElementById('sales-cart-items');
            if (!box) return;
            if (salesCart.length === 0) {
                box.innerHTML = `<div class="py-6 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">Click vào tên sản phẩm bên cột trái (hoặc từ mục Dựng Bộ PC) để đưa vào phiếu xuất.</div>`;
            } else {
                const rows = salesCart.map((c, idx) => {
                    const qty = Math.max(1, Number(c.qty) || 1);
                    const maxQ = Math.max(qty, Number(c.maxQty) || 1);
                    const lineTotal = qty * (Number(c.price) || 0);
                    const hasNote = Boolean((c.note || '').trim()) || Boolean(c.showNote);
                    return `
                        <tr draggable="true"
                            ondragstart="onSaleCartDragStart(event, ${idx})"
                            ondragover="onSaleCartDragOver(event)"
                            ondrop="onSaleCartDrop(event, ${idx})"
                            ondragend="onSaleCartDragEnd(event)"
                            class="border-b border-slate-200/80 hover:bg-indigo-50/40 transition group">
                            <td class="py-1.5 px-1 text-center align-middle whitespace-nowrap select-none">
                                <input type="checkbox" ${c._comboPick !== false ? 'checked' : ''} onchange="salesCart[${idx}]._comboPick = this.checked; updateSalesComboPreview();" title="Tích chọn để gom vào Bộ PC Combo (bỏ tích để tách lẻ)" class="w-3.5 h-3.5 accent-indigo-600 cursor-pointer mr-1 align-middle">
                                <span title="Kéo thả để đổi thứ tự" class="cursor-grab text-slate-400 hover:text-indigo-600 mr-0.5"><i class="fa-solid fa-grip-vertical"></i></span>
                                <span class="text-[11px] font-bold text-slate-500">${idx + 1}</span>
                            </td>
                            <td class="py-1.5 px-1.5 align-middle min-w-[150px]">
                                <div class="font-bold text-slate-900 leading-tight text-[11px]">
                                    ${c.isService ? `<span class="inline-block mr-1 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-extrabold">Dịch vụ</span>` : ''}
                                    ${c.comboGroupId ? `<span class="inline-block mr-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[9px] font-extrabold">Combo</span>` : ''}
                                    ${escapeHtml(c.name)}
                                    ${c.isService
                                        ? `<span class="text-[10px] text-emerald-700 font-normal">(Không trừ kho)</span>`
                                        : (c.serial && qty === 1
                                            ? `<span class="font-mono-code text-[10px] text-blue-700 font-normal">(${escapeHtml(c.serial)})</span>`
                                            : `<span class="text-[10px] text-slate-400 font-normal">(Tồn: ${maxQ})</span>`)}
                                </div>
                                ${hasNote ? `<div class="mt-1"><input type="text" value="${escapeHtml(c.note || '')}" oninput="updateSaleCartField(${idx}, 'note', this.value)" placeholder="Quà tặng / ghi chú BH..." class="w-full px-2 py-0.5 rounded border border-amber-300 bg-amber-50/60 text-[10px]"></div>` : ''}
                            </td>
                            <td class="py-1.5 px-1 align-middle text-center">
                                <input type="number" min="1" max="${maxQ}" value="${qty}" onchange="updateSaleCartField(${idx}, 'qty', this.value)" class="w-12 px-1 py-0.5 rounded border border-indigo-300 bg-white font-extrabold text-center text-indigo-700 text-[11px]">
                            </td>
                            <td class="py-1.5 px-1 align-middle text-right">
                                <input type="text" value="${formatDots(c.price)}" oninput="formatMoneyInput(this); updateSaleCartField(${idx}, 'price', this.value)" class="w-20 px-1.5 py-0.5 rounded border border-slate-300 bg-white font-bold text-red-600 text-right text-[11px]">
                            </td>
                            <td class="py-1.5 px-1 align-middle text-center">
                                <input type="number" min="0" value="${c.warrantyMonths}" onchange="updateSaleCartField(${idx}, 'warrantyMonths', this.value)" class="w-10 px-1 py-0.5 rounded border border-slate-300 bg-white font-bold text-center text-[11px]">
                            </td>
                            <td class="py-1.5 px-1.5 align-middle text-right whitespace-nowrap">
                                <span id="sale-cart-line-total-${idx}" class="font-extrabold text-slate-900 text-[11px]">${formatDots(lineTotal)}</span>
                            </td>
                            <td class="py-1.5 px-1 align-middle text-center whitespace-nowrap">
                                <button type="button" onclick="moveSaleCartItem(${idx}, -1)" title="Lên" class="text-slate-400 hover:text-indigo-600 px-0.5 text-[10px]" ${idx === 0 ? 'disabled' : ''}><i class="fa-solid fa-chevron-up"></i></button>
                                <button type="button" onclick="moveSaleCartItem(${idx}, 1)" title="Xuống" class="text-slate-400 hover:text-indigo-600 px-0.5 text-[10px]" ${idx === salesCart.length - 1 ? 'disabled' : ''}><i class="fa-solid fa-chevron-down"></i></button>
                                <button type="button" onclick="toggleSaleCartItemNote(${idx})" title="Quà tặng / Ghi chú" class="${hasNote ? 'text-amber-600' : 'text-slate-400 hover:text-amber-600'} px-0.5 text-[10px]"><i class="fa-solid fa-gift"></i></button>
                                <button type="button" onclick="removeSaleCartItem(${idx})" title="Gỡ khỏi giỏ" class="text-rose-500 hover:text-rose-700 px-0.5 text-[11px]"><i class="fa-solid fa-xmark"></i></button>
                            </td>
                        </tr>`;
                }).join('');
                box.innerHTML = `
                    <div class="border border-slate-200 rounded-xl overflow-x-auto bg-white max-h-[380px] overflow-y-auto">
                        <table class="w-full text-[11px] border-collapse">
                            <thead class="bg-slate-100 text-slate-600 sticky top-0 z-10 border-b border-slate-200">
                                <tr>
                                    <th class="py-1.5 px-1 text-center w-10">⋮⋮</th>
                                    <th class="py-1.5 px-1.5 text-left">Tên sản phẩm</th>
                                    <th class="py-1.5 px-1 text-center w-12">SL</th>
                                    <th class="py-1.5 px-1 text-right w-22">Đơn giá</th>
                                    <th class="py-1.5 px-1 text-center w-11">BH</th>
                                    <th class="py-1.5 px-1.5 text-right w-20">T.Tiền</th>
                                    <th class="py-1.5 px-1 text-center w-16">Sắp xếp</th>
                                </tr>
                            </thead>
                            <tbody>${rows}</tbody>
                        </table>
                    </div>`;
            }
            syncSalesComboBar();
            // v124: Không tự ghi đè ô "Khách trả" khi đang ở chế độ Sửa đơn cũ (giữ nguyên số tiền đã trả/còn nợ)
            recalcSalesCartTotals(!window._editingOrderIdV95);
        }

        function getSalesCartEstimatedCost() {
            let totalCost = 0;
            salesCart.forEach(c => {
                if (c.isService || c.serial === 'DICH-VU') return;
                const qty = Math.max(1, Number(c.qty) || 1);
                let unitCost = 0;
                if (Array.isArray(c.candidateIds) && c.candidateIds.length > 0) {
                    const picked = c.candidateIds.slice(0, qty);
                    const sumPicked = picked.reduce((s, id) => {
                        const inv = appState.items.find(i => i.id === id);
                        return s + (inv ? getItemTotalCost(inv) : 0);
                    }, 0);
                    totalCost += sumPicked;
                    return;
                }
                const inv = appState.items.find(i => i.id === c.itemId);
                unitCost = inv ? getItemTotalCost(inv) : 0;
                totalCost += unitCost * qty;
            });
            return totalCost;
        }

        function syncSalesComboBar() {
            const bar = document.getElementById('sales-combo-bar');
            if (!bar) return;
            const totalUnits = salesCart.reduce((s, c) => s + Math.max(1, Number(c.qty) || 1), 0);
            const hasCombo = salesCart.some(c => Boolean(c.comboGroupId));
            if (salesCart.length >= 2 || totalUnits >= 2 || hasCombo) {
                bar.classList.remove('hidden');
                const btn = document.getElementById('btn-toggle-combo-form');
                if (btn) {
                    btn.innerHTML = hasCombo
                        ? '<i class="fa-solid fa-pen mr-1"></i> Sửa Bộ PC Combo'
                        : '+ Gom thành Bộ PC Combo';
                }
                updateSalesComboPreview();
            } else {
                bar.classList.add('hidden');
                document.getElementById('sales-combo-form')?.classList.add('hidden');
            }
        }

        function toggleSalesComboBox() {
            const form = document.getElementById('sales-combo-form');
            if (!form) return;
            const isOpening = form.classList.contains('hidden');
            form.classList.toggle('hidden');
            if (isOpening) {
                const sub = salesCart.reduce((s, c) => s + (Math.max(1, Number(c.qty) || 1) * (Number(c.price) || 0)), 0);
                const priceInp = document.getElementById('sales-combo-total-price');
                if (priceInp && parseMoney(priceInp.value) <= 0) {
                    priceInp.value = formatDots(sub);
                }
                const existing = salesCart.find(c => c.comboTitle);
                if (existing) {
                    const tInp = document.getElementById('sales-combo-title');
                    if (tInp) tInp.value = existing.comboTitle;
                }
                updateSalesComboPreview();
                setTimeout(() => document.getElementById('sales-combo-total-price')?.focus(), 60);
            }
        }

        function syncComboPartQuantitiesFromComboQty(rawVal) {
            const comboQty = Math.max(1, parseInt(rawVal, 10) || 1);
            let clamped = [];
            salesCart.forEach((c, idx) => {
                if (c._comboPick === false) return;
                const maxQ = Math.max(1, Number(c.maxQty) || 1);
                const targetQ = Math.min(maxQ, comboQty);
                if (comboQty > maxQ) clamped.push(`${c.name} (tối đa ${maxQ})`);
                c.qty = targetQ;
                const lineEl = document.getElementById(`sale-cart-line-total-${idx}`);
                if (lineEl) lineEl.textContent = formatDots(targetQ * (Number(c.price) || 0));
            });
            // Sync visible qty inputs without re-rendering the whole table
            document.querySelectorAll('#sales-cart-items input[type="number"][onchange*="qty"]').forEach((inp, idx) => {
                if (salesCart[idx] && salesCart[idx]._comboPick !== false) {
                    inp.value = salesCart[idx].qty;
                }
            });
            recalcSalesCartTotals(true);
            updateSalesComboPreview();
            if (clamped.length > 0 && typeof showToast === 'function') {
                showToast(`Một số linh kiện không đủ ${comboQty} cái: ${clamped.slice(0, 2).join(', ')}`, 'warning');
            }
        }

        function updateSalesComboPreview() {
            const el = document.getElementById('sales-combo-margin-preview');
            if (!el) return;
            const comboQty = Math.max(1, parseInt(document.getElementById('sales-combo-qty')?.value, 10) || 1);
            const comboUnitPrice = Math.max(0, parseMoney(document.getElementById('sales-combo-total-price')?.value));
            const comboPrice = comboUnitPrice * comboQty;
            if (isMaskedMode()) {
                el.innerHTML = `Tổng Combo (${comboQty} bộ × ${formatDots(comboUnitPrice)}đ): <strong class="text-red-600">${formatVND(comboPrice)}</strong> • <em>(Giá vốn & lãi chỉ hiển thị cho Quản trị)</em>`;
                return;
            }
            const targetCart = salesCart.filter(c => c._comboPick !== false);
            const totalCost = targetCart.reduce((s, c) => {
                const qty = Math.max(1, Number(c.qty) || 1);
                const inv = appState.items.find(i => i.id === c.itemId);
                return s + (inv ? getItemTotalCost(inv) * qty : 0);
            }, 0);
            const profit = comboPrice - totalCost;
            const margin = comboPrice > 0 ? ((profit / comboPrice) * 100).toFixed(1) : '0.0';
            el.innerHTML = `→ Tổng Combo (${comboQty} bộ × ${formatDots(comboUnitPrice)}đ): <strong class="text-red-600">${formatVND(comboPrice)}</strong> • Giá vốn: <strong>${formatVND(totalCost)}</strong> • Lãi gộp: <strong class="${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${profit >= 0 ? '+' : ''}${formatVND(profit)} (${margin}%)</strong>`;
        }

        function applySalesComboMerge() {
            if (salesCart.length === 0) {
                showToast('Giỏ hàng đang trống!', 'error');
                return;
            }
            const targetCart = salesCart.filter(c => c._comboPick !== false);
            if (targetCart.length === 0) {
                showToast('Vui lòng tích chọn ít nhất 1 sản phẩm để gom thành Combo!', 'error');
                return;
            }
            const title = (document.getElementById('sales-combo-title')?.value || '').trim() || 'Bộ PC LCL Trọn Gói';
            const comboQty = Math.max(1, parseInt(document.getElementById('sales-combo-qty')?.value, 10) || 1);
            const comboUnitPrice = Math.max(0, parseMoney(document.getElementById('sales-combo-total-price')?.value));
            const comboPrice = comboUnitPrice * comboQty;
            if (comboPrice <= 0) {
                showToast('Vui lòng nhập đơn giá 1 bộ lớn hơn 0!', 'error');
                return;
            }

            // Tính giá vốn từng dòng ĐƯỢC TÍCH CHỌN để phân bổ doanh thu theo tỷ trọng giá vốn (Weighted Cost Allocation)
            const lineCosts = targetCart.map(c => {
                const qty = Math.max(1, Number(c.qty) || 1);
                if (Array.isArray(c.candidateIds) && c.candidateIds.length > 0) {
                    return c.candidateIds.slice(0, qty).reduce((s, id) => {
                        const inv = appState.items.find(i => i.id === id);
                        return s + (inv ? getItemTotalCost(inv) : 0);
                    }, 0);
                }
                const inv = appState.items.find(i => i.id === c.itemId);
                return (inv ? getItemTotalCost(inv) : 0) * qty;
            });
            const totalCost = lineCosts.reduce((s, x) => s + x, 0);
            const fallbackTotal = targetCart.reduce((s, c) => s + (Math.max(1, Number(c.qty) || 1) * (Number(c.price) || 0)), 0) || targetCart.length;

            const comboGroupId = 'CB-' + Date.now().toString().slice(-5);
            const summaryParts = targetCart.map(c => `${c.name}${Math.max(1, Number(c.qty) || 1) > 1 ? ' x' + c.qty : ''}`);
            const comboSummary = summaryParts.join(' • ');

            let allocatedSum = 0;
            targetCart.forEach((c, idx) => {
                const qty = Math.max(1, Number(c.qty) || 1);
                const weight = totalCost > 0
                    ? (lineCosts[idx] / totalCost)
                    : ((qty * (Number(c.price) || 1)) / fallbackTotal);
                let lineRev = (idx === targetCart.length - 1)
                    ? Math.max(0, comboPrice - allocatedSum)
                    : Math.round(comboPrice * weight);
                allocatedSum += lineRev;
                const unitAllocated = Math.round(lineRev / qty);
                c.price = unitAllocated;
                c.comboGroupId = comboGroupId;
                c.comboTitle = title;
                c.comboSummary = comboSummary;
            });

            // Các dòng KHÔNG tích chọn giữ nguyên tách lẻ trên hóa đơn
            const checkSum = targetCart.reduce((s, c) => s + (Math.max(1, Number(c.qty) || 1) * (Number(c.price) || 0)), 0);
            const diff = comboPrice - checkSum;
            if (diff !== 0) {
                const singleIdx = targetCart.findIndex(c => Math.max(1, Number(c.qty) || 1) === 1);
                if (singleIdx !== -1) targetCart[singleIdx].price = Math.max(0, targetCart[singleIdx].price + diff);
            }

            const separateCount = salesCart.length - targetCart.length;
            renderSalesCart();
            showToast(`Đã gom ${targetCart.length} dòng thành "${title}" (${formatVND(comboPrice)})${separateCount > 0 ? ` • Giữ tách lẻ ${separateCount} dòng` : ''}!`);
        }

        function ungroupSalesCombo() {
            salesCart.forEach(c => {
                c.comboGroupId = '';
                c.comboTitle = '';
                c.comboSummary = '';
            });
            document.getElementById('sales-combo-form')?.classList.add('hidden');
            renderSalesCart();
            showToast('Đã bỏ gộp Combo, các sản phẩm trở về dạng tách lẻ.');
        }

        function recalcSalesCartTotals(autoFillPaid = false) {
            const sub = salesCart.reduce((s, c) => s + (Math.max(1, Number(c.qty) || 1) * (Number(c.price) || 0)), 0);
            const disc = parseMoney(document.getElementById('sale-discount-input')?.value);
            const grand = Math.max(0, sub - disc);
            const paidInp = document.getElementById('sale-paid-input');
            if (autoFillPaid && paidInp) paidInp.value = formatDots(grand);
            const paid = parseMoney(paidInp?.value);
            const debt = Math.max(0, grand - paid);

            document.getElementById('sale-subtotal-text').textContent = formatVND(sub);
            document.getElementById('sale-grand-total-text').textContent = formatVND(grand);
            document.getElementById('sale-total-words').textContent = 'Bằng chữ: ' + numberToVietnameseWords(grand);
            document.getElementById('sale-debt-text').textContent = formatVND(debt);
        }

        function submitSaleOrder() {
            if (salesCart.length === 0) {
                showToast('Vui lòng chọn ít nhất 1 sản phẩm hoặc dịch vụ để xuất bán!', 'error');
                return false;
            }
            const customerId = document.getElementById('sale-customer-select')?.value;
            if (!customerId) {
                showToast('Vui lòng chọn khách hàng mua hàng!', 'error');
                return false;
            }

            // Kiểm tra đủ số lượng tồn kho cho sản phẩm vật lý (FIFO) & hỗ trợ dòng Dịch vụ / Công thợ (isService)
            const pickedPerCartLine = [];
            const alreadyPickedIds = new Set();

            for (const c of salesCart) {
                const needQty = Math.max(1, Number(c.qty) || 1);
                const isSvc = Boolean(c.isService || c.serial === 'DICH-VU' || String(c.itemId || '').startsWith('SVC-'));
                if (isSvc) {
                    pickedPerCartLine.push({ cartLine: c, isService: true, qty: needQty, units: [] });
                    continue;
                }

                let candidates = [];
                if (Array.isArray(c.specificUnitIds) && c.specificUnitIds.length > 0) {
                    // Ưu tiên lấy đúng các chiếc đích danh trước; nếu tăng thêm SL khi sửa đơn thì nhặt bổ sung từ kho cùng tên
                    const explicitUnits = appState.items.filter(i => i.status === 'AVAILABLE' && !alreadyPickedIds.has(i.id) && c.specificUnitIds.includes(i.id));
                    if (explicitUnits.length >= needQty) {
                        candidates = explicitUnits;
                    } else {
                        const normName = (c.groupKey || c.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                        const explicitIds = new Set(explicitUnits.map(u => u.id));
                        const extras = appState.items
                            .filter(i => i.status === 'AVAILABLE' && !alreadyPickedIds.has(i.id) && !explicitIds.has(i.id))
                            .filter(i => (i.name || '').trim().toLowerCase().replace(/\s+/g, ' ') === normName)
                            .sort((a, b) => (a.importDate || '').localeCompare(b.importDate || ''));
                        candidates = explicitUnits.concat(extras);
                    }
                } else {
                    candidates = appState.items
                        .filter(i => i.status === 'AVAILABLE' && !alreadyPickedIds.has(i.id))
                        .filter(i => {
                            if (c.groupKey) {
                                const normName = (i.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
                                return normName === c.groupKey || `${normName}__${Number(i.sellPrice) || 0}` === c.groupKey;
                            }
                            return i.id === c.itemId;
                        })
                        .sort((a, b) => (a.importDate || '').localeCompare(b.importDate || ''));
                }

                if (candidates.length < needQty) {
                    showToast(`Không đủ tồn kho: "${c.name}" cần xuất ${needQty} nhưng kho chỉ còn ${candidates.length}!`, 'error');
                    return false;
                }
                const picked = candidates.slice(0, needQty);
                picked.forEach(u => alreadyPickedIds.add(u.id));
                pickedPerCartLine.push({ cartLine: c, isService: false, qty: needQty, units: picked });
            }

            const date = document.getElementById('sale-date-input')?.value || getTodayStr();
            const sub = salesCart.reduce((s, c) => s + (Math.max(1, Number(c.qty) || 1) * (Number(c.price) || 0)), 0);
            const discount = parseMoney(document.getElementById('sale-discount-input')?.value);
            const total = Math.max(0, sub - discount);
            const paidAmount = parseMoney(document.getElementById('sale-paid-input')?.value);
            const note = (document.getElementById('sale-note-input')?.value || '').trim();

            const orderId = window._activeEditOrderIdPreserve || generateUniqueId('PX', appState.orders);
            const timeStr = window._activeEditOrderTimePreserve || new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
            const expandedOrderItems = [];

            pickedPerCartLine.forEach(({ cartLine, isService, qty, units }) => {
                if (isService) {
                    for (let k = 0; k < qty; k++) {
                        expandedOrderItems.push({
                            itemId: cartLine.itemId || generateUniqueId('SVC'),
                            name: cartLine.name,
                            specsText: '',
                            serial: 'DICH-VU',
                            isService: true,
                            importPrice: 0,
                            price: Number(cartLine.price) || 0,
                            warrantyMonths: Number(cartLine.warrantyMonths) || 0,
                            note: cartLine.note || 'Dịch vụ / Công thợ (không trừ kho)',
                            comboGroupId: cartLine.comboGroupId || '',
                            comboTitle: cartLine.comboTitle || '',
                            comboSummary: cartLine.comboSummary || ''
                        });
                    }
                    return;
                }
                units.forEach(inv => {
                    inv.status = 'SOLD';
                    inv.customerId = customerId;
                    inv.orderId = orderId;
                    inv.soldDate = date;
                    inv.sellPrice = cartLine.price;
                    inv.custWarrantyMonths = cartLine.warrantyMonths;
                    expandedOrderItems.push({
                        itemId: inv.id,
                        name: inv.name,
                        specsText: getItemFullSpecs(inv),
                        serial: inv.serial || '',
                        price: cartLine.price,
                        warrantyMonths: cartLine.warrantyMonths,
                        note: cartLine.note || '',
                        comboGroupId: cartLine.comboGroupId || '',
                        comboTitle: cartLine.comboTitle || '',
                        comboSummary: cartLine.comboSummary || ''
                    });
                });
            });

            appState.orders.unshift({
                id: orderId,
                date,
                timeStr,
                customerId,
                discount,
                paidAmount,
                total,
                note,
                items: expandedOrderItems
            });

            const wasEditing = Boolean(window._activeEditOrderIdPreserve);
            salesCart = [];
            document.getElementById('sale-discount-input').value = '0';
            document.getElementById('sale-note-input').value = '';
            saveState();
            renderSalesTab();
            renderDashboard();
            if (!wasEditing && window.LCLAutoDraft) window.LCLAutoDraft.clear('SALE_ORDER');
            showToast(wasEditing
                ? `Đã cập nhật thành công phiếu xuất ${orderId} (${expandedOrderItems.length} dòng)!`
                : `Đã lập phiếu xuất ${orderId} (${expandedOrderItems.length} sản phẩm/dịch vụ) thành công!`);
            openInvoicePrintPreview(orderId);
            return true;
        }

        function setOrdersHistoryQuickDate(mode) {
            const dateInp = document.getElementById('orders-history-date');
            const btnAll = document.getElementById('ord-q-all');
            const btnToday = document.getElementById('ord-q-today');
            const btnYest = document.getElementById('ord-q-yesterday');

            [btnAll, btnToday, btnYest].forEach(b => {
                if (!b) return;
                b.className = 'px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]';
            });

            if (mode === 'TODAY') {
                if (dateInp) dateInp.value = getTodayStr();
                if (btnToday) btnToday.className = 'px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold text-[11px]';
            } else if (mode === 'YESTERDAY') {
                if (dateInp) dateInp.value = getOffsetDateStr(-1);
                if (btnYest) btnYest.className = 'px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold text-[11px]';
            } else {
                if (dateInp) dateInp.value = '';
                if (btnAll) btnAll.className = 'px-2.5 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px]';
            }
            renderSalesOrdersTable();
        }

        function onOrdersHistoryDatePick() {
            const dateInp = document.getElementById('orders-history-date');
            const val = dateInp?.value || '';
            const btnAll = document.getElementById('ord-q-all');
            const btnToday = document.getElementById('ord-q-today');
            const btnYest = document.getElementById('ord-q-yesterday');
            [btnAll, btnToday, btnYest].forEach(b => {
                if (b) b.className = 'px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[11px]';
            });
            if (val === getTodayStr() && btnToday) btnToday.className = 'px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold text-[11px]';
            else if (val === getOffsetDateStr(-1) && btnYest) btnYest.className = 'px-2.5 py-1.5 rounded-xl bg-red-600 text-white font-bold text-[11px]';
            else if (!val && btnAll) btnAll.className = 'px-2.5 py-1.5 rounded-xl bg-slate-900 text-white font-bold text-[11px]';
            renderSalesOrdersTable();
        }

        function toggleCustOrderDetailRow(orderId) {
            const row = document.getElementById('cust-ord-detail-' + orderId);
            if (row) row.classList.toggle('hidden');
        }
        function toggleOrderDetailRow(orderId) {
            const row = document.getElementById('ord-detail-row-' + orderId);
            if (row) row.classList.toggle('hidden');
        }
        function closeAllOrderActionMenus() {
            document.querySelectorAll('[id^="ord-menu-"]').forEach(el => el.classList.add('hidden'));
        }
        function toggleOrderActionMenu(e, orderId) {
            e.stopPropagation();
            const menu = document.getElementById('ord-menu-' + orderId);
            if (!menu) return;
            const willOpen = menu.classList.contains('hidden');
            closeAllOrderActionMenus();
            if (willOpen) menu.classList.remove('hidden');
        }
        document.addEventListener('click', closeAllOrderActionMenus);

        function renderSalesOrdersTable() {
            const tbody = document.getElementById('sales-orders-tbody');
            if (!tbody) return;
            const q = (document.getElementById('orders-history-search')?.value || '').trim().toLowerCase();
            const filterDate = (document.getElementById('orders-history-date')?.value || '').trim();

            const list = appState.orders.filter(o => {
                if (filterDate && o.date !== filterDate) return false;
                if (!q) return true;
                const c = appState.customers.find(x => x.id === o.customerId);
                const itemsStr = (o.items || []).map(i => `${i.name} ${i.serial}`).join(' ');
                return `${o.id} ${c?.name || ''} ${itemsStr}`.toLowerCase().includes(q);
            });

            const sumLine = document.getElementById('orders-history-summary-line');
            if (sumLine) {
                const totalFilteredRev = list.reduce((s, o) => s + (Number(o.total) || 0), 0);
                const dateLabel = filterDate ? `ngày ${formatDate(filterDate)}` : 'tất cả các ngày';
                sumLine.innerHTML = `Đang xem <strong>${list.length} phiếu xuất</strong> (${dateLabel}) • Tổng doanh thu lọc: <strong class="text-red-600">${formatVND(totalFilteredRev)}</strong>`;
            }

            tbody.innerHTML = list.length === 0
                ? `<tr><td colspan="6" class="py-8 text-center text-slate-400">Chưa có phiếu xuất bán hàng nào.</td></tr>`
                : list.map(o => {
                    const c = appState.customers.find(x => x.id === o.customerId);
                    const debt = Math.max(0, (o.total || 0) - (o.paidAmount || 0));
                    const orderRets = (appState.returns || []).filter(r => r.sourceOrderId === o.id);
                    const isAllReturned = (o.items || []).length === 0 && orderRets.length > 0;
                    const gMap = new Map();
                    (o.items || []).forEach(oi => {
                        const k = `${(oi.name || '').trim().toLowerCase()}__${Number(oi.price) || 0}__${(oi.note || '').trim()}`;
                        if (!gMap.has(k)) gMap.set(k, { sample: oi, count: 0 });
                        gMap.get(k).count += 1;
                    });
                    const groupedArr = Array.from(gMap.values());
                    const totalQty = (o.items || []).length;
                    const shortName = n => String(n || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
                    let summaryHtml = '';
                    if (isAllReturned) {
                        summaryHtml = `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[10px]"><i class="fa-solid fa-rotate-left"></i> Đã hoàn trả (${orderRets.length} phiếu)</span>`;
                    } else if (groupedArr.length === 1) {
                        const g0 = groupedArr[0];
                        summaryHtml = `<span onclick="openItemTimelineModal('${g0.sample.itemId}')" class="cursor-pointer font-semibold text-slate-800 hover:text-blue-600">${shortName(g0.sample.name)}</span>`;
                    } else if (groupedArr.length > 1) {
                        const previewNames = groupedArr.slice(0, 2).map(g => shortName(g.sample.name)).join(', ');
                        summaryHtml = `
                            <div class="flex flex-wrap items-center gap-1.5">
                                <span class="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 font-extrabold text-[10px] shrink-0">${groupedArr.length} loại SP</span>
                                <span class="text-slate-600 truncate max-w-[210px]" title="${groupedArr.map(g => shortName(g.sample.name)).join(', ')}">${previewNames}${groupedArr.length > 2 ? '...' : ''}</span>
                                <button type="button" onclick="toggleOrderDetailRow('${o.id}')" class="text-[10px] font-bold text-blue-700 hover:underline shrink-0">▾ Xem chi tiết</button>
                            </div>`;
                    } else {
                        summaryHtml = '<span class="text-slate-400">—</span>';
                    }
                    const detailRowsHtml = isAllReturned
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
                                                <span onclick="openItemTimelineModal('${g.sample.itemId}')" class="cursor-pointer hover:text-blue-600">${g.sample.name}</span>
                                                ${g.sample.note ? `<span class="text-[10px] text-indigo-600 italic"> — ${g.sample.note}</span>` : ''}
                                            </td>
                                            <td class="py-1 px-2 text-center font-bold text-indigo-800">${g.count}</td>
                                            <td class="py-1 px-2 text-right text-slate-500 whitespace-nowrap">${formatDots(g.sample.price || 0)}đ</td>
                                            <td class="py-1 pl-2 text-right font-bold text-slate-900 whitespace-nowrap">${formatDots(g.count * (Number(g.sample.price) || 0))}đ</td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>`;
                    return `
                        <tr class="hover:bg-slate-50 align-middle">
                            <td class="py-2.5 px-3 whitespace-nowrap">
                                <div onclick="openInvoicePrintPreview('${o.id}')" title="Click để mở Phiếu Xuất Kho Kiêm Bảo Hành" class="cursor-pointer font-mono-code font-extrabold text-blue-700 hover:underline">${o.id}</div>
                                <div class="text-[10px] text-slate-400">${formatDate(o.date)}</div>
                            </td>
                            <td class="py-2.5 px-3">
                                ${c ? `<div onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600 truncate max-w-[165px]">${c.name}</div>${o.note ? `<div class="text-[10px] text-slate-400 truncate max-w-[165px]">${o.note}</div>` : (c.phone ? `<div class="text-[10px] text-slate-400">${c.phone}</div>` : '')}` : '<span class="text-slate-400">Khách lẻ</span>'}
                            </td>
                            <td class="py-2.5 px-3 text-[11px]">${summaryHtml}</td>
                            <td class="py-2.5 px-2 text-center">
                                <span class="inline-block px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-extrabold text-[11px]">${totalQty}</span>
                            </td>
                            <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                <div class="font-extrabold text-slate-900">${formatVND(o.total)}</div>
                                ${debt > 0
                                    ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded-full bg-rose-50 text-rose-600 font-bold text-[10px]">Nợ: ${formatVND(debt)}</span>`
                                    : `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[10px]">Đã thu đủ</span>`}
                            </td>
                            <td class="py-2.5 px-3 text-right whitespace-nowrap">
                                <div class="inline-flex items-center gap-1 relative">
                                    <button onclick="openInvoicePrintPreview('${o.id}')" class="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[10px]">In HĐ</button>
                                    <button onclick="openEditOrderModal('${o.id}')" class="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-[10px]">Sửa</button>
                                    <button type="button" onclick="toggleOrderActionMenu(event, '${o.id}')" title="Thao tác khác" class="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-[11px]">⋮</button>
                                    <div id="ord-menu-${o.id}" class="hidden absolute right-0 top-full mt-1 w-36 bg-white border border-slate-200 rounded-xl shadow-lg z-30 py-1 text-left">
                                        <button type="button" onclick="openOrderDetailModal('${o.id}'); closeAllOrderActionMenus()" class="w-full px-3 py-1.5 hover:bg-indigo-50 text-indigo-700 font-semibold text-[11px] text-left">NCC / Giá vốn / Lãi</button>
                                        ${isAllReturned
                                            ? `<button type="button" onclick="printReturnReceipt('${orderRets[0].id}'); closeAllOrderActionMenus()" class="w-full px-3 py-1.5 hover:bg-amber-50 text-amber-800 font-semibold text-[11px] text-left">Xem phiếu trả</button>`
                                            : `<button type="button" onclick="openReturnExchangeForOrder('${o.id}'); closeAllOrderActionMenus()" class="w-full px-3 py-1.5 hover:bg-purple-50 text-purple-700 font-semibold text-[11px] text-left">Trả / Đổi hàng</button>`}
                                        <button type="button" onclick="deleteSaleOrder('${o.id}'); closeAllOrderActionMenus()" class="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-600 font-semibold text-[11px] text-left border-t border-slate-100 mt-1 pt-1.5">Xóa đơn hàng</button>
                                    </div>
                                </div>
                            </td>
                        </tr>
                        <tr id="ord-detail-row-${o.id}" class="hidden bg-slate-50/70">
                            <td colspan="6" class="px-4 py-2.5 border-t border-dashed border-slate-200">${detailRowsHtml}</td>
                        </tr>
                    `;
                }).join('');
        }

        // GIẢI PHÁP TRUY VẤN NGUỒN NHẬP TỪNG LINH KIỆN TRONG ĐƠN HÀNG / BỘ PC LẮP RÁP
        function openOrderDetailModal(orderId) {
            const o = appState.orders.find(x => x.id === orderId);
            if (!o) return;
            const c = appState.customers.find(x => x.id === o.customerId);
            document.getElementById('order-detail-title').textContent = `Chi Tiết Đơn Hàng ${o.id} (${formatDate(o.date)}) — Truy Vấn Nguồn Nhập Từng Sản Phẩm`;

            let totalCost = 0;
            const odmGroupMap = new Map();
            (o.items || []).forEach(oi => {
                const inv = appState.items.find(i => i.id === oi.itemId);
                const suppId = inv?.supplierId || '';
                const impDate = inv?.importDate || '';
                const cost = inv ? getItemTotalCost(inv) : 0;
                totalCost += cost;
                const gKey = `${(oi.name || '').trim().toLowerCase()}__${suppId}__${impDate}__${cost}__${Number(oi.price) || 0}`;
                if (!odmGroupMap.has(gKey)) {
                    odmGroupMap.set(gKey, {
                        sampleOi: oi,
                        sampleInv: inv,
                        suppId,
                        impDate,
                        unitCost: cost,
                        unitSell: Number(oi.price) || 0,
                        qty: 0,
                        serials: []
                    });
                }
                const grp = odmGroupMap.get(gKey);
                grp.qty += 1;
                if (oi.serial) grp.serials.push(oi.serial);
            });

            const rowsHtml = Array.from(odmGroupMap.values()).map((grp, idx) => {
                const oi = grp.sampleOi;
                const inv = grp.sampleInv;
                const supp = grp.suppId ? appState.customers.find(s => s.id === grp.suppId) : null;
                const rowCost = grp.unitCost * grp.qty;
                const rowSell = grp.unitSell * grp.qty;
                const profit = rowSell - rowCost;
                const suppExp = inv ? addMonthsToDate(inv.importDate, inv.suppWarrantyMonths) : null;
                const snSub = grp.qty > 1
                    ? `SL: ${grp.qty} chiếc ${grp.serials.length ? '• SN: ' + grp.serials.slice(0, 3).join(', ') + (grp.serials.length > 3 ? '...' : '') : '(Không SN)'}`
                    : `SN: ${oi.serial || 'Không SN'}`;

                return `
                    <tr class="hover:bg-slate-50">
                        <td class="py-2.5 px-3 text-center font-bold text-slate-500">${idx + 1}</td>
                        <td class="py-2.5 px-3">
                            <div onclick="openItemTimelineModal('${oi.itemId}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">
                                ${oi.name} ${grp.qty > 1 ? `<span class="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-800 font-extrabold text-[10px]">SL: ${grp.qty}</span>` : ''}
                            </div>
                            <div class="text-[10px] text-slate-500 font-mono-code">${snSub} ${oi.note ? '• ' + oi.note : ''}</div>
                        </td>
                        <td class="py-2.5 px-3">
                            ${supp
                                ? `<div onclick="openCustomerDebtModal('${supp.id}')" class="cursor-pointer font-bold text-amber-800 hover:underline"><i class="fa-solid fa-truck mr-1"></i>${supp.name}</div>`
                                : '<span class="text-slate-400 italic">Nhập lẻ / Không rõ NCC</span>'}
                            <div class="text-[10px] text-slate-500">Ngày nhập: <strong>${inv ? formatDate(inv.importDate) : '—'}</strong> ${suppExp ? `• BH NCC đến: ${formatDate(suppExp)}` : ''}</div>
                        </td>
                        ${isAdminUser() ? `
                        <td class="py-2.5 px-3 text-right font-semibold text-slate-700 whitespace-nowrap">
                            <div>${formatVND(rowCost)}</div>
                            ${grp.qty > 1 ? `<div class="text-[10px] text-slate-400 whitespace-nowrap">(${formatVND(grp.unitCost)}/SP)</div>` : ''}
                        </td>` : ''}
                        <td class="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            <div>${formatVND(rowSell)}</div>
                            ${grp.qty > 1 ? `<div class="text-[10px] text-slate-400 whitespace-nowrap">(${formatDots(grp.unitSell)} đ/SP)</div>` : ''}
                        </td>
                        ${isAdminUser() ? `<td class="py-2.5 px-3 text-right font-extrabold whitespace-nowrap ${profit >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatVND(profit)}</td>` : ''}
                    </tr>
                `;
            }).join('');

            const netOrderProfit = (Number(o.total) || 0) - totalCost;
            document.getElementById('order-detail-body').innerHTML = `
                <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div class="space-y-0.5">
                        <div>Khách hàng: ${c ? `<strong onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer text-blue-700 hover:underline">${c.name}</strong>` : '<strong>Khách lẻ</strong>'} (${c?.phone || '—'})</div>
                        <div>Đã thu: <strong>${formatVND(o.paidAmount)}</strong> / Tổng đơn: <strong class="text-red-600">${formatVND(o.total)}</strong></div>
                    </div>
                    <div class="flex flex-wrap gap-1.5">
                        <button type="button" onclick="closeModal('modal-order-detail'); openReturnExchangeForOrder('${o.id}')" class="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[11px]">
                            <i class="fa-solid fa-rotate-left mr-1"></i> Khách Trả / Đổi Hàng
                        </button>
                        <button type="button" onclick="openEditOrderModal('${o.id}')" class="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]"><i class="fa-solid fa-pen mr-1"></i>Sửa Đơn</button>
                        <button type="button" onclick="openInvoicePrintPreview('${o.id}')" class="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-[11px]"><i class="fa-solid fa-print mr-1"></i>In Phiếu Xuất / BH</button>
                    </div>
                </div>
                <div class="text-[11px] text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2 font-semibold">
                    <i class="fa-solid fa-circle-info mr-1"></i> Bảng dưới đây bóc tách từng sản phẩm / linh kiện trong đơn (kể cả bộ PC ráp từ nhiều nguồn khác nhau) ${isAdminUser() ? 'để bạn biết rõ từng món nhập từ <strong>Nhà Cung Cấp nào, ngày nào và giá nhập bao nhiêu</strong>.' : 'để bạn biết rõ từng món nhập từ <strong>Nhà Cung Cấp nào và ngày nào</strong>.'} Click vào tên sản phẩm hoặc tên NCC để mở hồ sơ chi tiết.
                </div>
                <div class="overflow-x-auto border border-slate-200 rounded-xl">
                    <table class="w-full text-left border-collapse text-xs">
                        <thead class="bg-slate-100 text-[10px] uppercase text-slate-600">
                            <tr>
                                <th class="py-2 px-3 w-10 text-center">STT</th>
                                <th class="py-2 px-3">Sản Phẩm / Linh Kiện</th>
                                <th class="py-2 px-3">Nguồn Nhập (NCC & Ngày Nhập)</th>
                                ${isAdminUser() ? `<th class="py-2 px-3 text-right">Giá Nhập</th>` : ''}
                                <th class="py-2 px-3 text-right">Giá Bán</th>
                                ${isAdminUser() ? `<th class="py-2 px-3 text-right">Lãi</th>` : ''}
                            </tr>
                        </thead>
                        <tbody class="divide-y divide-slate-100">${rowsHtml}</tbody>
                    </table>
                </div>
                ${isAdminUser() ? `
                <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                    <span class="font-bold text-emerald-900">Tổng Lợi Nhuận Thực Tế Của Đơn Hàng ${o.id}:</span>
                    <span class="text-base font-extrabold text-emerald-700">${formatVND(netOrderProfit)}</span>
                </div>` : ''}
            `;
            openModal('modal-order-detail');
        }

        let editingOrderDraftLines = [];

        function openEditOrderModal(orderId) {
            const o = appState.orders.find(x => x.id === orderId);
            if (!o) return;
            document.getElementById('edit-order-title').textContent = `Sửa Đơn Hàng ${o.id}`;
            document.getElementById('edit-order-id').value = o.id;

            const custSel = document.getElementById('edit-order-customer');
            if (custSel) {
                const buyers = getSortedSaleBuyers();
                custSel.innerHTML = buyers.map(c => `<option value="${c.id}">${formatBuyerLabel(c)}</option>`).join('');
                if (o.customerId) custSel.value = o.customerId;
            }
            const dateEl = document.getElementById('edit-order-date');
            if (dateEl) dateEl.value = o.date || getTodayStr();
            const pkgEl = document.getElementById('edit-order-package-name');
            if (pkgEl) pkgEl.value = o.packageName || o.bundleName || o.customTitle || '';

            // Gom nhóm các dòng sản phẩm hiện có trong đơn hàng (giữ đúng cả BH = 0 tháng)
            const gMap = new Map();
            (o.items || []).forEach(oi => {
                const wVal = (oi.warrantyMonths !== undefined && oi.warrantyMonths !== null && oi.warrantyMonths !== '') ? Number(oi.warrantyMonths) : 12;
                const k = `${(oi.name || '').trim().toLowerCase()}__${Number(oi.price) || 0}__${wVal}__${(oi.note || '').trim()}`;
                if (!gMap.has(k)) {
                    gMap.set(k, {
                        name: oi.name,
                        price: Number(oi.price) || 0,
                        warrantyMonths: wVal,
                        note: oi.note || '',
                        unitIds: []
                    });
                }
                gMap.get(k).unitIds.push(oi.itemId);
            });
            editingOrderDraftLines = Array.from(gMap.values()).map(g => ({
                ...g,
                qty: g.unitIds.length
            }));

            document.getElementById('edit-order-discount').value = formatDots(o.discount || 0);
            document.getElementById('edit-order-paid').value = formatDots(o.paidAmount || 0);
            document.getElementById('edit-order-note').value = o.note || '';

            renderEditingOrderLines();
            openModal('modal-edit-order');
        }

        function getEditingOrderReservedIds() {
            const set = new Set();
            editingOrderDraftLines.forEach(line => {
                (line.unitIds || []).slice(0, line.qty).forEach(uid => set.add(uid));
            });
            return set;
        }

        function renderEditingOrderLines() {
            const box = document.getElementById('edit-order-items-list');
            const addSel = document.getElementById('edit-order-add-stock-select');
            const orderId = document.getElementById('edit-order-id')?.value;
            const reservedIds = getEditingOrderReservedIds();

            if (box) {
                box.innerHTML = editingOrderDraftLines.length === 0
                    ? `<div class="p-4 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">Đơn hàng chưa có sản phẩm nào. Hãy chọn thêm sản phẩm ở khung bên dưới.</div>`
                    : editingOrderDraftLines.map((line, idx) => {
                        const extraAvailCount = appState.items.filter(it =>
                            (it.status === 'AVAILABLE' || (it.orderId === orderId && (it.status === 'SOLD' || it.status === 'WARRANTY'))) &&
                            !reservedIds.has(it.id) &&
                            (it.name || '').trim().toLowerCase() === (line.name || '').trim().toLowerCase()
                        ).length;
                        const maxAllowed = line.qty + extraAvailCount;
                        return `
                            <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-12 gap-2 items-center">
                                <div class="col-span-12 sm:col-span-4">
                                    <div class="font-bold text-slate-900 truncate" title="${line.name}">${idx + 1}. ${line.name}</div>
                                    <div class="text-[10px] text-slate-500">Tối đa có thể xuất: ${maxAllowed} SP</div>
                                </div>
                                <div class="col-span-3 sm:col-span-2">
                                    <label class="block text-[9px] font-bold text-slate-500">SL</label>
                                    <input type="number" min="1" max="${maxAllowed}" value="${line.qty}" onchange="updateEditingOrderLine(${idx}, 'qty', this.value)" class="w-full px-2 py-1 rounded-lg border border-indigo-300 bg-white font-extrabold text-center text-indigo-700">
                                </div>
                                <div class="col-span-4 sm:col-span-3">
                                    <label class="block text-[9px] font-bold text-slate-500">Đơn giá (₫)</label>
                                    <input type="text" value="${formatDots(line.price)}" oninput="formatMoneyInput(this); updateEditingOrderLine(${idx}, 'price', this.value)" class="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-bold text-red-600 text-right">
                                </div>
                                <div class="col-span-3 sm:col-span-2">
                                    <label class="block text-[9px] font-bold text-slate-500">BH (tháng)</label>
                                    <input type="number" min="0" value="${Number(line.warrantyMonths ?? 0)}" onchange="updateEditingOrderLine(${idx}, 'warrantyMonths', this.value)" class="w-full px-2 py-1 rounded-lg border border-amber-300 bg-white font-bold text-center text-slate-800">
                                </div>
                                <div class="col-span-2 sm:col-span-1 text-right">
                                    <button type="button" onclick="removeEditingOrderLine(${idx})" title="Gỡ khỏi đơn & hoàn kho" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash-can"></i></button>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            if (addSel) {
                const availGroups = new Map();
                appState.items.forEach(it => {
                    const isEligible = it.status === 'AVAILABLE' || (it.orderId === orderId && (it.status === 'SOLD' || it.status === 'WARRANTY'));
                    if (!isEligible || reservedIds.has(it.id)) return;
                    const k = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}`;
                    if (!availGroups.has(k)) {
                        availGroups.set(k, { key: k, name: it.name, price: Number(it.sellPrice) || 0, warrantyMonths: (it.custWarrantyMonths !== undefined && it.custWarrantyMonths !== null) ? Number(it.custWarrantyMonths) : 12, count: 0 });
                    }
                    availGroups.get(k).count += 1;
                });
                const gList = Array.from(availGroups.values());
                window._editOrderAvailGroups = gList;
                addSel.innerHTML = gList.length === 0
                    ? '<option value="">-- Không còn sản phẩm sẵn bán trong kho --</option>'
                    : gList.map((g, i) => `<option value="${i}">${g.name} — Còn ${g.count} SP (${formatVND(g.price)})</option>`).join('');
            }

            recalcEditingOrderTotals();
        }

        function updateEditingOrderLine(idx, field, val) {
            const line = editingOrderDraftLines[idx];
            if (!line) return;
            const orderId = document.getElementById('edit-order-id')?.value;
            if (field === 'qty') {
                const newQty = Math.max(1, parseInt(val, 10) || 1);
                if (newQty < line.qty) {
                    line.qty = newQty;
                } else if (newQty > line.qty) {
                    const needMore = newQty - line.qty;
                    const reservedIds = getEditingOrderReservedIds();
                    const candidates = appState.items.filter(it =>
                        (it.status === 'AVAILABLE' || (it.orderId === orderId && (it.status === 'SOLD' || it.status === 'WARRANTY'))) &&
                        !reservedIds.has(it.id) &&
                        (it.name || '').trim().toLowerCase() === (line.name || '').trim().toLowerCase()
                    );
                    const take = candidates.slice(0, needMore);
                    take.forEach(u => {
                        if (!line.unitIds.includes(u.id)) line.unitIds.push(u.id);
                    });
                    line.qty = Math.min(line.unitIds.length, newQty);
                }
                renderEditingOrderLines();
                return;
            }
            if (field === 'price') line.price = parseMoney(val);
            else if (field === 'warrantyMonths') line.warrantyMonths = Math.max(0, parseInt(val, 10) || 0);
            recalcEditingOrderTotals();
        }

        function removeEditingOrderLine(idx) {
            editingOrderDraftLines.splice(idx, 1);
            renderEditingOrderLines();
        }

        function addStockGroupToEditingOrder() {
            const selIdx = document.getElementById('edit-order-add-stock-select')?.value;
            const grp = (window._editOrderAvailGroups || [])[parseInt(selIdx, 10)];
            if (!grp) return;
            const orderId = document.getElementById('edit-order-id')?.value;
            const reservedIds = getEditingOrderReservedIds();
            const candidate = appState.items.find(it =>
                (it.status === 'AVAILABLE' || (it.orderId === orderId && (it.status === 'SOLD' || it.status === 'WARRANTY'))) &&
                !reservedIds.has(it.id) &&
                `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}` === grp.key
            );
            if (!candidate) return;

            const existingLine = editingOrderDraftLines.find(l =>
                (l.name || '').trim().toLowerCase() === (grp.name || '').trim().toLowerCase() &&
                Number(l.price) === Number(grp.price)
            );
            if (existingLine) {
                if (!existingLine.unitIds.includes(candidate.id)) existingLine.unitIds.push(candidate.id);
                existingLine.qty += 1;
            } else {
                editingOrderDraftLines.push({
                    name: grp.name,
                    price: grp.price,
                    warrantyMonths: grp.warrantyMonths,
                    note: '',
                    qty: 1,
                    unitIds: [candidate.id]
                });
            }
            renderEditingOrderLines();
        }

        function recalcEditingOrderTotals() {
            const sub = editingOrderDraftLines.reduce((s, l) => s + (Math.max(1, Number(l.qty) || 1) * (Number(l.price) || 0)), 0);
            const disc = parseMoney(document.getElementById('edit-order-discount')?.value);
            const grand = Math.max(0, sub - disc);
            const prev = document.getElementById('edit-order-total-preview');
            if (prev) prev.textContent = formatVND(grand);
        }

        function saveEditedOrder() {
            const id = document.getElementById('edit-order-id').value;
            const o = appState.orders.find(x => x.id === id);
            if (!o) return;
            if (editingOrderDraftLines.length === 0) {
                showToast('Đơn hàng phải có ít nhất 1 sản phẩm (hoặc hãy dùng nút Xóa đơn hàng)!', 'error');
                return;
            }

            const newCustomerId = document.getElementById('edit-order-customer')?.value || o.customerId;
            const newDate = document.getElementById('edit-order-date')?.value || o.date;
            const newPkgName = (document.getElementById('edit-order-package-name')?.value || '').trim();
            if (newPkgName) { o.packageName = newPkgName; o.bundleName = newPkgName; o.customTitle = newPkgName; }

            // 1. Hoàn các sản phẩm bị gỡ khỏi đơn về kho AVAILABLE
            const finalSelectedIds = new Set();
            editingOrderDraftLines.forEach(line => {
                (line.unitIds || []).slice(0, line.qty).forEach(uid => finalSelectedIds.add(uid));
            });

            (o.items || []).forEach(oldOi => {
                if (!finalSelectedIds.has(oldOi.itemId)) {
                    const inv = appState.items.find(i => i.id === oldOi.itemId);
                    if (inv && inv.orderId === o.id && (inv.status === 'SOLD' || inv.status === 'WARRANTY')) {
                        inv.status = 'AVAILABLE';
                        inv.customerId = null;
                        inv.orderId = null;
                        inv.soldDate = null;
                    }
                }
            });

            // 2. Cập nhật trạng thái SOLD cho toàn bộ sản phẩm trong đơn sau chỉnh sửa
            const updatedOrderItems = [];
            editingOrderDraftLines.forEach(line => {
                const chosenIds = (line.unitIds || []).slice(0, line.qty);
                chosenIds.forEach(uid => {
                    const inv = appState.items.find(i => i.id === uid);
                    if (inv) {
                        inv.status = 'SOLD';
                        inv.customerId = newCustomerId;
                        inv.orderId = o.id;
                        inv.soldDate = newDate;
                        inv.sellPrice = line.price;
                        inv.custWarrantyMonths = line.warrantyMonths;
                        updatedOrderItems.push({
                            itemId: inv.id,
                            name: inv.name,
                            specsText: getItemFullSpecs(inv),
                            serial: inv.serial || '',
                            price: line.price,
                            warrantyMonths: line.warrantyMonths,
                            note: line.note || ''
                        });
                    }
                });
            });

            const sub = updatedOrderItems.reduce((s, i) => s + (Number(i.price) || 0), 0);
            const disc = parseMoney(document.getElementById('edit-order-discount').value);
            const paid = parseMoney(document.getElementById('edit-order-paid').value);
            o.customerId = newCustomerId;
            o.date = newDate;
            o.items = updatedOrderItems;
            o.discount = disc;
            o.total = Math.max(0, sub - disc);
            o.paidAmount = paid;
            o.note = (document.getElementById('edit-order-note').value || '').trim();

            saveState();
            closeModal('modal-edit-order');
            renderSalesTab();
            renderInventory();
            renderDashboard();
            showToast(`Đã cập nhật đơn hàng ${o.id} & đồng bộ tồn kho!`);
        }

        // ==================== SAFE DELETE CONFIRMATION ====================
        function openDeleteConfirmModal(title, htmlMessage, onConfirmCallback) {
            const titleEl = document.getElementById('del-confirm-title');
            const bodyEl = document.getElementById('del-confirm-body');
            const btnEl = document.getElementById('del-confirm-btn');
            if (titleEl) titleEl.textContent = title || 'Xác Nhận Xóa Dữ Liệu?';
            if (bodyEl) bodyEl.innerHTML = htmlMessage || 'Bạn có chắc chắn muốn thực hiện thao tác xóa này không?';
            if (btnEl) {
                btnEl.onclick = () => {
                    closeModal('modal-delete-confirm');
                    if (typeof onConfirmCallback === 'function') onConfirmCallback();
                };
            }
            openModal('modal-delete-confirm');
        }

        function showIntegrityGuardModal(htmlMsg) {
            document.getElementById('integrity-guard-body').innerHTML = htmlMsg;
            document.getElementById('integrity-guard-footer').innerHTML = `<button onclick="closeModal('modal-integrity-guard')" class="px-4 py-2 rounded-xl bg-slate-900 text-white font-bold">Đã Hiểu</button>`;
            openModal('modal-integrity-guard');
        }

        function deleteInventoryItem(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            if (it.status === 'SOLD' || it.orderId || it.customerId) {
                showIntegrityGuardModal(`Không thể xóa sản phẩm <strong>${it.name}</strong> vì đã phát sinh giao dịch bán hàng (Đơn <strong>${it.orderId || 'đã xuất'}</strong>).`);
                return;
            }
            if (it.status === 'WARRANTY') {
                showIntegrityGuardModal(`Không thể xóa sản phẩm <strong>${it.name}</strong> vì đang trong quy trình bảo hành (RMA).`);
                return;
            }
            if (it.status === 'RETURNED_SUPPLIER') {
                showIntegrityGuardModal(`Không thể xóa sản phẩm <strong>${it.name}</strong> vì đã lập phiếu trả hàng Nhà cung cấp.`);
                return;
            }
            const hasSuppPayAlloc = (appState.supplierPayments || []).some(p =>
                Array.isArray(p.allocations) && p.allocations.some(a => a.itemId === itemId)
            );
            if (hasSuppPayAlloc) {
                showIntegrityGuardModal(`Không thể xóa sản phẩm <strong>${it.name}</strong> vì đã phát sinh thanh toán riêng gắn với sản phẩm này.`);
                return;
            }
            openDeleteConfirmModal(
                'Xác Nhận Xóa Sản Phẩm Khỏi Kho?',
                `Bạn có chắc chắn muốn xóa sản phẩm <strong>${it.name}</strong> (<span class="font-mono-code text-blue-700">${formatSerialDisplay(it)}</span>) khỏi kho hàng không?`,
                () => {
                    appState.items = appState.items.filter(i => i.id !== itemId);
                    saveState();
                    renderInventory();
                    renderDashboard();
                    showToast(`Đã xóa sản phẩm "${it.name}" khỏi kho!`);
                }
            );
        }

        function deleteSaleOrder(orderId) {
            const o = appState.orders.find(x => x.id === orderId);
            if (!o) return;
            const c = appState.customers.find(x => x.id === o.customerId);
            openDeleteConfirmModal(
                'Xác Nhận Xóa Phiếu Xuất Bán Hàng?',
                `Bạn có chắc muốn xóa đơn hàng <strong>${o.id}</strong> của khách <strong>${c?.name || 'Khách lẻ'}</strong> (${formatVND(o.total)})? Các sản phẩm trong đơn sẽ tự động hoàn trả về kho.`,
                () => {
                    (o.items || []).forEach(oi => {
                        const inv = appState.items.find(i => i.id === oi.itemId);
                        if (inv && inv.orderId === orderId && (inv.status === 'SOLD' || inv.status === 'WARRANTY')) {
                            inv.status = 'AVAILABLE';
                            inv.customerId = null;
                            inv.orderId = null;
                            inv.soldDate = null;
                        }
                    });
                    appState.orders = appState.orders.filter(x => x.id !== orderId);
                    saveState();
                    renderSalesTab();
                    renderDashboard();
                    showToast(`Đã xóa đơn hàng ${orderId} và hoàn sản phẩm về kho!`);
                }
            );
        }

