/* ==================== 04-dashboard-inventory.js ==================== */
/* Dashboard KPIs, inventory table/cards, item modal, lots, upgrades */
        // ==================== DASHBOARD ====================
        function updateLowStockNavBadge() {
            const summary = computeStockSummaryByModel();
            const lowCount = summary.filter(s => s.availableCount <= 1).length;
            const badge = document.getElementById('nav-low-stock-badge');
            if (!badge) return;
            if (lowCount > 0) {
                badge.textContent = lowCount;
                badge.classList.remove('hidden');
            } else {
                badge.classList.add('hidden');
            }
        }

        function computeStockSummaryByModel() {
            const map = new Map();
            appState.items.forEach(it => {
                if (it.status === 'RETURNED_SUPPLIER') return;
                const key = (it.name || '').trim().toLowerCase();
                if (!map.has(key)) {
                    map.set(key, {
                        name: it.name,
                        category: it.category,
                        availableCount: 0,
                        soldCount: 0,
                        totalValue: 0,
                        lastImportPrice: it.importPrice,
                        lastSellPrice: it.sellPrice,
                        lastSupplierId: it.supplierId
                    });
                }
                const entry = map.get(key);
                if (it.status === 'AVAILABLE') {
                    entry.availableCount++;
                    entry.totalValue += getItemTotalCost(it);
                } else {
                    entry.soldCount++;
                }
                entry.lastImportPrice = it.importPrice;
                entry.lastSellPrice = it.sellPrice;
                if (it.supplierId) entry.lastSupplierId = it.supplierId;
            });
            return Array.from(map.values()).sort((a, b) => a.availableCount - b.availableCount);
        }

        function renderDashboard() {
            const todayBadge = document.getElementById('dashboard-today-badge');
            if (todayBadge) todayBadge.textContent = `Hôm nay: ${formatDate(getTodayStr())}`;

            const totalRevenue = appState.orders.reduce((s, o) => s + (Number(o.total) || 0), 0);
            let totalCogs = 0;
            appState.orders.forEach(o => {
                (o.items || []).forEach(oi => {
                    const inv = appState.items.find(i => i.id === oi.itemId);
                    if (inv) totalCogs += getItemTotalCost(inv);
                });
            });
            const grossProfit = totalRevenue - totalCogs;
            const extraIncome = appState.financeRecords.filter(f => f.type === 'INCOME').reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const totalExpense = appState.financeRecords.filter(f => f.type === 'EXPENSE').reduce((s, f) => s + (Number(f.amount) || 0), 0);
            const netProfit = grossProfit + extraIncome - totalExpense;

            const availItems = appState.items.filter(i => i.status === 'AVAILABLE');
            const stockValue = availItems.reduce((s, i) => s + getItemTotalCost(i), 0);

            const totalReceivable = appState.customers.reduce((s, p) => s + getPartnerLedgerStats(p).receivableDebt, 0);
            const totalPayable = appState.customers.reduce((s, p) => s + getPartnerLedgerStats(p).payableDebt, 0);
            // v124.6: Hiển thị rõ nợ Dịch vụ / Sửa chữa & nợ thợ sửa ngoài trên Dashboard (không trộn vào số gốc đơn hàng!)
            const activeRepairs = (appState.repairTickets || []).filter(r => r.status !== 'CANCELLED');
            const repairCustDebt = activeRepairs.reduce((s, r) => s + Math.max(0, (Number(r.custPrice) || 0) - (Number(r.custPaidAmount) || 0)), 0);
            const repairVendorDebt = activeRepairs.reduce((s, r) => s + (r.jobType === 'OUTSOURCED' ? Math.max(0, (Number(r.vendorCost) || 0) - (Number(r.vendorPaidAmount) || 0)) : 0), 0);

            document.getElementById('kpi-revenue').textContent = formatSensitiveVND(totalRevenue);
            document.getElementById('kpi-orders-count').textContent = `${appState.orders.length} phiếu xuất bán`;
            document.getElementById('kpi-gross-profit').textContent = formatSensitiveVND(grossProfit);
            document.getElementById('kpi-net-profit-sub').textContent = `Lãi ròng: ${formatSensitiveVND(netProfit)}`;
            document.getElementById('kpi-stock-value').textContent = formatSensitiveVND(stockValue);
            document.getElementById('kpi-stock-count').textContent = `${availItems.length} sản phẩm sẵn bán`;
            document.getElementById('kpi-receivable').textContent = formatVND(totalReceivable + repairCustDebt);
            document.getElementById('kpi-payable-sub').textContent = `LCL nợ NCC: ${formatVND(totalPayable)}${repairVendorDebt > 0 ? ` • Thợ DV: ${formatVND(repairVendorDebt)}` : ''}${repairCustDebt > 0 ? ` (gồm DV: ${formatVND(repairCustDebt)})` : ''}`;
            applyRolePermissionsUI();

            const recentBox = document.getElementById('dashboard-recent-sales');
            if (recentBox) {
                const sortedOrders = [...appState.orders].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 6);
                recentBox.innerHTML = sortedOrders.length === 0
                    ? `<div class="py-8 text-center text-xs text-slate-400">Chưa có giao dịch bán hàng nào.</div>`
                    : sortedOrders.map(o => {
                        const c = appState.customers.find(x => x.id === o.customerId);
                        const debt = Math.max(0, (o.total || 0) - (o.paidAmount || 0));
                        return `
                            <div class="py-2.5 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0 flex-1">
                                    <div class="flex items-center gap-2">
                                        <span onclick="openOrderDetailModal('${o.id}')" class="cursor-pointer font-mono-code font-extrabold text-blue-700 hover:underline">${o.id}</span>
                                        <span class="text-[11px] text-slate-400">${formatDate(o.date)}</span>
                                        ${c ? `<span onclick="openCustomerDebtModal('${c.id}')" class="cursor-pointer font-bold text-slate-800 hover:text-blue-600 truncate">• ${c.name}</span>` : ''}
                                    </div>
                                    <div class="text-[11px] text-slate-500 truncate mt-0.5">
                                        ${(o.items || []).map(oi => `<span onclick="openItemTimelineModal('${oi.itemId}')" class="cursor-pointer hover:text-blue-600">${oi.name}</span>`).join(', ')}
                                    </div>
                                </div>
                                <div class="text-right shrink-0 flex items-center gap-2">
                                    <div>
                                        <div class="font-extrabold text-slate-900">${formatVND(o.total)}</div>
                                        <div class="text-[10px] ${debt > 0 ? 'text-rose-600 font-bold' : 'text-emerald-600'}">${debt > 0 ? 'Nợ: ' + formatVND(debt) : 'Đã trả đủ'}</div>
                                    </div>
                                    <button onclick="openInvoicePrintPreview('${o.id}')" class="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]">In HĐ</button> <button type="button" onclick="openReturnExchangeForOrder('${o.id}')" class="px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]">Trả / Đổi</button>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            const debtBox = document.getElementById('dashboard-debt-reminders');
            if (debtBox) {
                let itemsHtml = '';
                appState.customers.forEach(p => {
                    const st = getPartnerLedgerStats(p);
                    if (st.receivableDebt > 0) {
                        itemsHtml += `
                            <div class="p-3 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <div onclick="openCustomerDebtModal('${p.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600 truncate">${p.name}</div>
                                    <div class="text-[11px] text-rose-700 font-semibold">Khách nợ LCL: ${formatVND(st.receivableDebt)}</div>
                                </div>
                                <button onclick="openCustomerDebtModal('${p.id}')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold text-[10px] shrink-0">Thu nợ</button>
                            </div>
                        `;
                    }
                    if (st.payableDebt > 0 && isAdminUser()) {
                        itemsHtml += `
                            <div class="p-3 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center justify-between gap-2 text-xs">
                                <div class="min-w-0">
                                    <div onclick="openCustomerDebtModal('${p.id}')" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600 truncate">${p.name}</div>
                                    <div class="text-[11px] text-amber-800 font-semibold">LCL nợ NCC: ${formatSensitiveVND(st.payableDebt)}</div>
                                </div>
                                <button onclick="openCustomerDebtModal('${p.id}')" class="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[10px] shrink-0">Trả NCC</button>
                            </div>
                        `;
                    }
                });
                debtBox.innerHTML = itemsHtml || `<div class="py-8 text-center text-xs text-slate-400">Hiện không có khoản công nợ tồn đọng nào!</div>`;
            }
        }

        // ==================== INVENTORY (ƯU TIÊN LIST TỒN KHO HIỆN CÓ + CẢNH BÁO TỒN GỌN TRONG Ô TRẠNG THÁI) ====================
        function getAllProductCategories() {
            const set = new Set([...DEFAULT_CATEGORIES, ...(appState.customCategories || [])]);
            appState.items.forEach(i => { if (i.category) set.add(i.category); });
            return Array.from(set);
        }

        function toggleInlineCategoryBox(boxId) {
            const el = document.getElementById(boxId);
            if (el) el.classList.toggle('hidden');
        }

        function saveInlineCategory(inputId, boxId) {
            const inp = document.getElementById(inputId);
            const name = (inp?.value || '').trim();
            if (!name) return;
            if (!appState.customCategories.includes(name) && !DEFAULT_CATEGORIES.includes(name)) {
                appState.customCategories.push(name);
                saveState();
            }
            inp.value = '';
            toggleInlineCategoryBox(boxId);
            populateCategoryDropdowns(name);
            onItemCategoryChange();
            showToast(`Đã thêm danh mục "${name}"!`);
        }

        function populateCategoryDropdowns(selectedVal = null) {
            const cats = getAllProductCategories();
            const filterSel = document.getElementById('inv-cat-filter');
            if (filterSel) {
                const cur = filterSel.value || 'ALL';
                filterSel.innerHTML = `<option value="ALL">Tất cả danh mục (${cats.length})</option>` + cats.map(c => `<option value="${c}">${c}</option>`).join('');
                filterSel.value = cats.includes(cur) ? cur : 'ALL';
            }
            const itemSel = document.getElementById('item-category');
            if (itemSel) {
                const cur = selectedVal || itemSel.value || 'Laptop';
                itemSel.innerHTML = cats.map(c => `<option value="${c}">${c}</option>`).join('');
                itemSel.value = cats.includes(cur) ? cur : cats[0];
            }
        }

        function onItemCategoryChange() {
            const cat = document.getElementById('item-category')?.value || 'Laptop';
            const fourGroup = document.getElementById('specs-laptop-pc-group');
            const singleLabel = document.getElementById('specs-single-label');
            const singleInput = document.getElementById('item-single-spec');
            fourGroup?.classList.remove('hidden');
            if (singleLabel) singleLabel.textContent = `Thông số kỹ thuật (${cat}) / Ghi chú cấu hình`;
            if (singleInput) {
                singleInput.placeholder = (cat === 'Laptop' || cat === 'PC / Workstation')
                    ? 'VD: Pin 4h, phím LED, Win 11 Pro bản quyền...'
                    : `Nhập thông số kỹ thuật chi tiết cho ${cat}...`;
            }
        }

        function renderInventoryStockSummary() {
            const grid = document.getElementById('inventory-stock-summary-grid');
            if (!grid) return;
            const lowOnly = document.getElementById('filter-low-stock-only')?.checked;
            const searchRaw = (document.getElementById('inv-search')?.value || '').trim();
            const searchQ = (typeof stripViTones === 'function') ? stripViTones(searchRaw) : searchRaw.toLowerCase();
            let list = computeStockSummaryByModel();
            if (lowOnly && !searchQ) list = list.filter(m => m.availableCount <= 1);
            if (searchQ) {
                const terms = searchQ.split(/\s+/).filter(Boolean);
                list = list.filter(m => {
                    const nName = (typeof stripViTones === 'function') ? stripViTones(m.name || '') : (m.name || '').toLowerCase();
                    return terms.every(t => nName.includes(t));
                });
            }

            grid.innerHTML = list.length === 0
                ? `<div class="col-span-full py-4 text-center text-xs text-slate-400">Không có dòng sản phẩm nào khớp điều kiện lọc.</div>`
                : list.map(m => {
                    const isOut = m.availableCount === 0;
                    const isLow = m.availableCount === 1;
                    const badge = isOut
                        ? `<span class="px-2 py-0.5 rounded-full bg-rose-600 text-white font-extrabold text-[10px]">ĐÃ HẾT HÀNG (0)</span>`
                        : isLow
                        ? `<span class="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold text-[10px]">SẮP HẾT • CÒN 1 SP</span>`
                        : `<span class="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">Còn ${m.availableCount} SP</span>`;
                    const sampleItem = (appState.items || []).find(i => (i.name || '').trim().toLowerCase() === (m.name || '').trim().toLowerCase() && i.imageUrl) || (appState.items || []).find(i => (i.name || '').trim().toLowerCase() === (m.name || '').trim().toLowerCase());
                    const imgUrl = m.imageUrl || (sampleItem && sampleItem.imageUrl) || '';
                    const encodedName = encodeURIComponent(m.name || '');
                    const thumbHtml = imgUrl
                        ? `<img src="${imgUrl}" alt="" data-stock-card-name="${encodedName}" title="Click để xem Thẻ Kho (Nhập - Xuất)" class="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white shrink-0 cursor-pointer hover:ring-2 hover:ring-amber-400 transition">`
                        : `<div data-stock-card-name="${encodedName}" title="Click để xem Thẻ Kho (Nhập - Xuất)" class="w-10 h-10 rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400 shrink-0 cursor-pointer hover:bg-amber-50 hover:text-amber-600 transition"><i class="fa-solid fa-box text-xs"></i></div>`;
                    return `
                        <div class="p-3 rounded-xl border ${isOut ? 'border-rose-300 bg-rose-50/40' : isLow ? 'border-amber-300 bg-amber-50/40' : 'border-slate-200 bg-slate-50/60'} flex items-center justify-between gap-2.5 text-xs">
                            <div class="flex items-center gap-2.5 min-w-0">
                                ${thumbHtml}
                                <div class="min-w-0">
                                    <div data-stock-card-name="${encodedName}" class="font-bold text-slate-900 truncate cursor-pointer hover:text-amber-700 underline decoration-dotted" title="Click để xem Thẻ Kho (Nhập - Xuất): ${m.name}">${m.name}</div>
                                    <div class="mt-1 flex items-center gap-2">${badge}<span class="text-[10px] text-slate-500">Đã bán: ${m.soldCount}</span></div>
                                </div>
                            </div>
                            <button type="button" onclick="openItemModalWithTemplate('${m.name.replace(/'/g, "\\'")}')" class="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 hover:bg-slate-100 font-bold text-[10px] shrink-0">
                                + Nhập thêm
                            </button>
                        </div>
                    `;
                }).join('');
        }

        let currentInventoryViewMode = (window.innerWidth < 1024) ? 'CARDS' : 'CARDS';

        function applyInventoryViewModeVisibility() {
            const cardsEl = document.getElementById('inventory-cards-grid');
            const tableEl = document.getElementById('inventory-table-wrap');
            const btnCards = document.getElementById('btn-inv-view-cards');
            const btnTable = document.getElementById('btn-inv-view-table');
            if (!cardsEl || !tableEl) return;

            if (currentInventoryViewMode === 'CARDS') {
                cardsEl.classList.remove('hidden');
                tableEl.classList.add('hidden');
                if (btnCards) btnCards.className = 'px-2.5 py-1 rounded-lg bg-white text-slate-900 shadow-2xs';
                if (btnTable) btnTable.className = 'px-2.5 py-1 rounded-lg text-slate-600 hover:bg-white';
            } else {
                cardsEl.classList.add('hidden');
                tableEl.classList.remove('hidden');
                if (btnTable) btnTable.className = 'px-2.5 py-1 rounded-lg bg-white text-slate-900 shadow-2xs';
                if (btnCards) btnCards.className = 'px-2.5 py-1 rounded-lg text-slate-600 hover:bg-white';
            }
        }

        function setInventoryViewMode(mode) {
            currentInventoryViewMode = mode;
            applyInventoryViewModeVisibility();
        }

        function renameSelectedInventoryCategory() {
            const sel = document.getElementById('inv-cat-filter');
            const oldName = (sel?.value || '').trim();
            if (!oldName || oldName === 'ALL' || oldName === 'Tất cả danh mục') {
                showToast('Vui lòng chọn một danh mục cụ thể để sửa tên!', 'error');
                return;
            }
            const nextName = (prompt(`Nhập tên mới cho danh mục "${oldName}":`, oldName) || '').trim();
            if (!nextName || nextName === oldName) return;
            if (Array.isArray(appState.categories)) {
                appState.categories = appState.categories.map(c => c === oldName ? nextName : c);
                appState.categories = Array.from(new Set(appState.categories));
            }
            let updatedCount = 0;
            (appState.items || []).forEach(it => {
                if (it.category === oldName) {
                    it.category = nextName;
                    updatedCount++;
                }
            });
            saveState();
            if (typeof populateCategorySelects === 'function') populateCategorySelects();
            if (sel) sel.value = nextName;
            if (typeof renderInventory === 'function') renderInventory();
            showToast(`Đã đổi tên danh mục "${oldName}" → "${nextName}" (${updatedCount} sản phẩm).`, 'success');
        }

        function renderInventory() {
            populateCategoryDropdowns();
            renderInventoryStockSummary();

            const allAvail = appState.items.filter(it => it.status === 'AVAILABLE');
            const totalCostAvail = allAvail.reduce((s, it) => s + getItemTotalCost(it), 0);
            const totalSellAvail = allAvail.reduce((s, it) => s + (Number(it.sellPrice) || 0), 0);
            if (document.getElementById('inv-bar-qty')) document.getElementById('inv-bar-qty').textContent = `${allAvail.length} sản phẩm sẵn bán`;
            if (document.getElementById('inv-bar-cost')) document.getElementById('inv-bar-cost').textContent = formatSensitiveVND(totalCostAvail);
            if (document.getElementById('inv-bar-sell')) document.getElementById('inv-bar-sell').textContent = formatVND(totalSellAvail);

            // Đếm tồn kho theo từng dòng sản phẩm để gắn cảnh báo gọn vào cột Trạng Thái Kho
            const modelCountMap = new Map();
            appState.items.forEach(it => {
                if (it.status === 'AVAILABLE') {
                    const k = (it.name || '').trim().toLowerCase();
                    modelCountMap.set(k, (modelCountMap.get(k) || 0) + 1);
                }
            });

            const q = stripViTones(document.getElementById('inv-search')?.value || '');
            const cat = document.getElementById('inv-cat-filter')?.value || 'ALL';
            const status = document.getElementById('inv-status-filter')?.value || 'AVAILABLE';

            const filtered = appState.items.filter(it => {
                if (cat !== 'ALL' && it.category !== cat) return false;
                const availQty = modelCountMap.get((it.name || '').trim().toLowerCase()) || 0;
                if (!q) {
                    if (status === 'LOW_STOCK') {
                        if (it.status !== 'AVAILABLE' || availQty > 1) return false;
                    } else if (status === 'AGING_30') {
                        if (it.status !== 'AVAILABLE' || !it.importDate) return false;
                        const ageDays = Math.floor((new Date(getTodayStr() + 'T00:00:00').getTime() - new Date(it.importDate + 'T00:00:00').getTime()) / 86400000);
                        if (ageDays < 30) return false;
                    } else if (status !== 'ALL' && it.status !== status) {
                        return false;
                    }
                } else if (status === 'SOLD' || status === 'WARRANTY' || status === 'RETURNED_SUPPLIER') {
                    if (it.status !== status) return false;
                }
                if (q) {
                    const supp = appState.customers.find(c => c.id === it.supplierId);
                    const hay = stripViTones(`${it.name} ${it.serial} ${it.id} ${it.importBatchCode || ''} ${getItemFullSpecs(it)} ${supp?.name || ''}`);
                    const qTerms = q.split(/\s+/).filter(Boolean);
                    if (!qTerms.every(t => hay.includes(t))) return false;
                }
                return true;
            }).sort((a, b) => {
                // Ưu tiên hàng sẵn bán lên trên cùng
                if (a.status === 'AVAILABLE' && b.status !== 'AVAILABLE') return -1;
                if (a.status !== 'AVAILABLE' && b.status === 'AVAILABLE') return 1;
                // Khi có từ khóa tìm kiếm, ưu tiên SP khớp ở Tên / Danh mục lên trước SP chỉ khớp trong mô tả
                if (q) {
                    const aName = stripViTones(a.name || '');
                    const bName = stripViTones(b.name || '');
                    const aCat = stripViTones(a.category || '');
                    const bCat = stripViTones(b.category || '');
                    const aScore = (aName.startsWith(q) ? 4 : aName.includes(q) ? 3 : aCat.includes(q) ? 2 : 1);
                    const bScore = (bName.startsWith(q) ? 4 : bName.includes(q) ? 3 : bCat.includes(q) ? 2 : 1);
                    if (aScore !== bScore) return bScore - aScore;
                }
                return (b.importDate || '').localeCompare(a.importDate || '');
            });

            const countLbl = document.getElementById('inv-filter-count-label');
            if (countLbl) countLbl.innerHTML = `Tìm thấy <strong class="text-slate-900">${filtered.length} sản phẩm</strong> khớp điều kiện`;

            // Tự động dùng Dạng Thẻ khi ở màn hình điện thoại hoặc bật Giao diện ĐT
            const isMobileActive = window.innerWidth < 1024 || document.body.classList.contains('force-mobile-view');
            if (isMobileActive) {
                currentInventoryViewMode = 'CARDS';
            }
            applyInventoryViewModeVisibility();

            // Gom nhóm các bản ghi cùng loại (cùng tên + trạng thái + giá vốn + giá bán) thành 1 dòng/thẻ gọn gàng
            const groupedMap = new Map();
            filtered.forEach(it => {
                const gKey = `${(it.name || '').trim().toLowerCase()}__${it.status}__${getItemTotalCost(it)}__0`;
                if (!groupedMap.has(gKey)) {
                    groupedMap.set(gKey, {
                        key: gKey,
                        sample: it,
                        units: []
                    });
                }
                groupedMap.get(gKey).units.push(it);
            });
            const groupedList = Array.from(groupedMap.values());
            window._lastInventoryGroups = groupedList;

            if (countLbl) {
                countLbl.innerHTML = `Hiển thị <strong class="text-slate-900">${groupedList.length} dòng sản phẩm</strong> (tổng <strong class="text-red-600">${filtered.length} chiếc</strong>)`;
            }

            // Render Dạng Thẻ Sản Phẩm Trực Quan (#inventory-cards-grid)
            const cardsGrid = document.getElementById('inventory-cards-grid');
            const otherStatusMatches = q
                ? appState.items.filter(it => viMatch(`${it.name} ${it.serial} ${it.id} ${it.sku || ''} ${it.barcode || ''} ${getItemFullSpecs(it)}`, q) && it.status !== status).length
                : 0;
            const emptyHintHtml = otherStatusMatches > 0
                ? `<div class="col-span-full py-8 text-center text-xs text-slate-500 space-y-2">
                    <div>Không có sản phẩm khớp "<strong>${q}</strong>" ở trạng thái đang lọc, nhưng có <strong>${otherStatusMatches} SP</strong> ở trạng thái khác (VD: Đã xuất bán).</div>
                    <button type="button" onclick="document.getElementById('inv-status-filter').value='ALL'; renderInventory();" class="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs">Xem tất cả trạng thái kho</button>
                   </div>`
                : `<div class="col-span-full py-8 text-center text-slate-400">Không tìm thấy sản phẩm nào trong kho khớp điều kiện lọc.</div>`;

            if (cardsGrid) {
                cardsGrid.innerHTML = groupedList.length === 0
                    ? emptyHintHtml
                    : groupedList.map((grp, gIdx) => {
                        const it = grp.sample;
                        const qty = grp.units.length;
                        const supp = appState.customers.find(c => c.id === it.supplierId);
                        const cust = appState.customers.find(c => c.id === it.customerId);
                        const availQty = modelCountMap.get((it.name || '').trim().toLowerCase()) || 0;

                        let statusPill = '';
                        if (it.status === 'AVAILABLE') {
                            statusPill = availQty <= 1
                                ? `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold text-[10px] whitespace-nowrap">Sẵn bán • Còn ${qty} SP (Sắp hết)</span>`
                                : `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] whitespace-nowrap">Sẵn bán • SL: ${qty} SP</span>`;
                        } else if (it.status === 'WARRANTY') {
                            statusPill = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px] whitespace-nowrap">Đang BH (RMA) • SL: ${qty}</span>`;
                        } else if (it.status === 'RETURNED_SUPPLIER') {
                            statusPill = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold text-[10px] whitespace-nowrap">Đã trả NCC • SL: ${qty}</span>`;
                        } else {
                            statusPill = `<span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px] whitespace-nowrap">Đã bán (${qty} SP) ${cust ? '→ ' + cust.name : ''}</span>`;
                        }

                        const serialPreview = qty > 1
                            ? `Gồm ${qty} chiếc (${grp.units.slice(0, 2).map(u => formatSerialDisplay(u)).join(', ')}${qty > 2 ? '...' : ''})`
                            : formatSerialDisplay(it);

                        return `
                            <div class="p-3.5 rounded-2xl border ${it.status === 'AVAILABLE' && availQty <= 1 ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200 bg-white'} hover:border-red-400 shadow-2xs transition flex flex-col justify-between gap-2.5">
                                <div class="flex items-start gap-3">
                                    <img onclick="openProductDetailModal(${gIdx})" title="Xem chi tiết sản phẩm" src="${it.imageUrl || 'https://placehold.co/120x90/f1f5f9/64748b?text=LCL'}" onerror="this.src='https://placehold.co/120x90/f1f5f9/64748b?text=LCL'" class="w-16 h-14 rounded-xl object-cover border border-slate-200 cursor-pointer shrink-0 bg-slate-50">
                                    <div class="min-w-0 flex-1 space-y-1">
                                        <div class="flex flex-wrap items-center gap-1">
                                            <span class="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 font-bold text-[9px] uppercase">${it.category}</span>
                                            ${statusPill}
                                        </div>
                                        <div onclick="openProductDetailModal(${gIdx})" title="Xem chi tiết sản phẩm" class="cursor-pointer font-extrabold text-slate-900 hover:text-blue-600 text-xs leading-snug line-clamp-2">${it.name}</div>
                                        <div class="text-[11px] text-slate-500 line-clamp-1">${getItemFullSpecs(it) || it.condition}</div>
                                    </div>
                                </div>

                                <div class="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-[11px]">
                                    <div onclick="${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemTimelineModal('${it.id}')`}" title="${qty > 1 ? `Bấm để xem đầy đủ ${qty} chiếc & Serial` : 'Bấm để truy vấn nguồn nhập NCC & lịch sử 3 chiều'}" class="cursor-pointer group">
                                        <div class="text-[10px] text-slate-400">Mã / Serial <i class="fa-solid fa-up-right-from-square text-[8px] ml-0.5 text-blue-500"></i></div>
                                        <div class="font-mono-code font-bold text-blue-700 group-hover:underline truncate">${serialPreview}</div>
                                        <div class="text-[10px] text-slate-600 font-semibold mt-0.5"><i class="fa-regular fa-clock mr-1 text-slate-400"></i>${formatDate(it.importDate)}${it.importTime ? ' ' + it.importTime : ''}</div>
                                    </div>
                                    <div class="text-right">
                                        <div class="text-[10px] text-slate-400">${isAdminUser() ? 'Đơn giá bán / Vốn' : 'Đơn giá bán'}</div>
                                        <div class="font-black text-red-600 text-xs">${formatVND(it.sellPrice)}</div>
                                        ${isAdminUser() ? `<div class="text-[10px] text-slate-500">Vốn: ${formatVND(getItemTotalCost(it))}</div>` : ''}
                                    </div>
                                </div>

                                <div class="p-2 rounded-xl bg-slate-50/80 border border-slate-100 space-y-1 text-[11px]">
                                    <div class="flex items-center justify-between gap-2">
                                        <div class="min-w-0 truncate">
                                            <span class="text-slate-400">Từ NCC:</span>
                                            ${supp ? `<span onclick="openCustomerDebtModal('${supp.id}')" class="cursor-pointer font-bold text-amber-800 hover:underline">${supp.name}</span>` : '<span class="text-slate-500">Nhập lẻ</span>'}
                                        </div>
                                        ${isAdminUser() ? `<span class="text-[10px] shrink-0 font-bold ${it.status === 'RETURNED_SUPPLIER' ? 'text-amber-700' : it.importPaid ? 'text-emerald-600' : 'text-rose-600'}">${it.status === 'RETURNED_SUPPLIER' ? 'Đã trả NCC' : it.importPaid ? 'Đã TT NCC' : 'Đang nợ NCC'}</span>` : ''}
                                    </div>
                                    ${(it.status === 'SOLD' || it.status === 'WARRANTY') ? `
                                        <div class="text-[10px] text-blue-800 font-semibold pt-0.5 border-t border-slate-200/70">
                                            <i class="fa-solid fa-arrow-right-from-bracket text-blue-600 mr-1"></i>Đã xuất cho:
                                            ${cust ? `<span onclick="openCustomerDebtModal('${cust.id}')" class="cursor-pointer font-extrabold underline">${cust.name}</span>` : 'Khách lẻ'}
                                            ${it.orderId ? `• Đơn <span onclick="openOrderDetailModal('${it.orderId}')" class="cursor-pointer font-mono-code font-bold underline">${it.orderId}</span>` : ''}
                                            ${it.soldDate ? `(${formatDate(it.soldDate)})` : ''}
                                            ${it.specsText ? `<div class="text-slate-600 font-normal truncate" title="${it.specsText}">Vị trí/Ghi chú: ${it.specsText}</div>` : ''}
                                        </div>
                                    ` : it.status === 'AVAILABLE' ? `
                                        <div class="text-[10px] text-emerald-700 font-semibold pt-0.5 border-t border-slate-200/70">
                                            <i class="fa-solid fa-warehouse mr-1"></i>Đang sẵn tại kho LCL
                                        </div>
                                    ` : ''}
                                </div>

                                <div class="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
                                    <div class="flex items-center gap-1">
                                        ${it.status === 'AVAILABLE'
                                            ? `<button type="button" onclick="sendInventoryGroupToSalesCounter(${gIdx})" title="Lấy hàng từ kho đưa lên bàn quầy Bán Hàng" class="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-extrabold text-[10px] inline-flex items-center gap-1 shadow-2xs cursor-pointer"><i class="fa-solid fa-cart-arrow-down"></i> Xuất bán</button>`
                                            : ''}

                                    </div>
                                    <div class="flex items-center gap-1">
                                        <button onclick="printBarcodeLabel('${it.id}')" title="In tem 58x40mm" class="px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]"><i class="fa-solid fa-barcode"></i></button>
                                        ${it.status === 'AVAILABLE' && qty === 1 ? `<button onclick="openUpgradeModal('${it.id}')" title="Nâng cấp cấu hình" class="px-2 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[10px]">+Nâng cấp</button>` : ''}
                                        <button onclick="${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemModal('${it.id}')`}" title="${qty > 1 ? 'Mở danh sách lô để sửa cả lô' : 'Sửa thông tin'}" class="px-2 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                        ${qty === 1 ? `<button onclick="deleteInventoryItem('${it.id}')" title="Xóa sản phẩm" class="px-2 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>` : ''}
                                    </div>
                                </div>
                            </div>
                        `;
                    }).join('');
            }

            const thPriceEl = document.getElementById('inv-th-price');
            if (thPriceEl) thPriceEl.textContent = isAdminUser() ? 'Giá Bán / Giá Vốn' : 'Giá Bán';

            const tbody = document.getElementById('inventory-tbody');
            if (!tbody) return;
            tbody.innerHTML = groupedList.length === 0
                ? `<tr><td colspan="6" class="py-8 text-center text-slate-400">Không tìm thấy sản phẩm nào trong kho khớp điều kiện lọc.</td></tr>`
                : groupedList.map((grp, gIdx) => {
                    const it = grp.sample;
                    const qty = grp.units.length;
                    const supp = appState.customers.find(c => c.id === it.supplierId);
                    const cust = appState.customers.find(c => c.id === it.customerId);
                    const availQty = modelCountMap.get((it.name || '').trim().toLowerCase()) || 0;

                    let statusBadge = '';
                    if (it.status === 'AVAILABLE') {
                        statusBadge = `
                            <div class="flex flex-col items-start gap-1 whitespace-nowrap">
                                <span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px] whitespace-nowrap">Sẵn bán • SL: ${qty} SP</span>
                                ${availQty <= 1 ? '<span class="px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-extrabold text-[9px] whitespace-nowrap"><i class="fa-solid fa-triangle-exclamation mr-0.5"></i>Sắp hết hàng (Còn 1)</span>' : ''}
                            </div>
                        `;
                    } else if (it.status === 'WARRANTY') {
                        statusBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">Đang BH (RMA) • SL: ${qty}</span>`;
                    } else if (it.status === 'RETURNED_SUPPLIER') {
                        statusBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold text-[10px]">Đã trả NCC • SL: ${qty}</span>`;
                    } else {
                        statusBadge = `
                            <div class="flex flex-col items-start gap-1">
                                <span class="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[10px]">Đã bán (${qty} SP)</span>
                                <div class="text-[10px] text-blue-800 font-semibold">
                                    → ${cust ? `<span onclick="openCustomerDebtModal('${cust.id}')" class="cursor-pointer underline font-bold">${cust.name}</span>` : 'Khách lẻ'}
                                    ${it.orderId ? `• <span onclick="openOrderDetailModal('${it.orderId}')" class="cursor-pointer font-mono-code underline">${it.orderId}</span>` : ''}
                                </div>
                                ${availQty === 0 ? '<span class="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-bold text-[9px]">Kho đã hết mẫu này</span>' : ''}
                            </div>
                        `;
                    }

                    return `
                        <tr class="hover:bg-slate-50/80">
                            <td class="py-3 px-3" onmouseenter="showProductHoverPreview(event, '${it.id}')" onmousemove="moveProductHoverPreview(event)" onmouseleave="hideProductHoverPreview()">
                                <div class="flex items-center gap-2.5">
                                    <img onclick="openProductDetailModal(${gIdx})" title="Xem chi tiết sản phẩm" src="${it.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL'}" onerror="this.src='https://placehold.co/80x60/f1f5f9/64748b?text=LCL'" class="w-11 h-9 rounded-lg object-cover border border-slate-200 cursor-pointer shrink-0">
                                    <div>
                                        <div onclick="openProductDetailModal(${gIdx})" title="Xem chi tiết sản phẩm" class="cursor-pointer font-bold text-slate-900 hover:text-blue-600">${it.name}</div>
                                        <div class="text-[11px] text-slate-500">${it.category} • ${getItemFullSpecs(it) || it.condition}</div>
                                    </div>
                                </div>
                            </td>
                            <td onclick="${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemTimelineModal('${it.id}')`}" title="${qty > 1 ? `Bấm để xem đầy đủ ${qty} chiếc & Serial` : 'Bấm để truy vấn nguồn nhập NCC & lịch sử 3 chiều'}" class="py-3 px-3 cursor-pointer">
                                <div class="font-mono-code font-bold text-blue-700 hover:underline">${qty > 1 ? `Lô gồm ${qty} chiếc (Bấm xem SN)` : formatSerialDisplay(it)}</div>
                                <div class="text-[10px] text-slate-600 font-semibold">Nhập: ${formatDate(it.importDate)}${it.importTime ? ' • ' + it.importTime : ''}</div>
                            </td>
                            <td class="py-3 px-3">
                                ${supp ? `<div onclick="openCustomerDebtModal('${supp.id}')" class="cursor-pointer font-semibold text-amber-800 hover:underline">${supp.name}</div>` : '<span class="text-slate-400">Nhập lẻ</span>'}
                                ${isAdminUser() ? `<div class="text-[10px] ${it.status === 'RETURNED_SUPPLIER' ? 'text-amber-700 font-bold' : it.importPaid ? 'text-emerald-600' : 'text-rose-600 font-bold'}">${it.status === 'RETURNED_SUPPLIER' ? 'Đã trả hàng NCC' : it.importPaid ? 'Đã trả NCC' : 'Nợ NCC'}</div>` : ''}
                            </td>
                            <td class="py-3 px-3 text-right whitespace-nowrap">
                                <div class="font-extrabold text-red-600 whitespace-nowrap">${formatVND(it.sellPrice)}</div>
                                ${isAdminUser() ? `<div class="text-[10px] text-slate-500 whitespace-nowrap">Vốn: ${formatVND(getItemTotalCost(it))}</div>` : ''}
                            </td>
                            <td class="py-3 px-3">${statusBadge}</td>
                            <td class="py-3 px-3 whitespace-nowrap"><div class="flex items-center justify-end gap-1">
                                ${it.status === 'AVAILABLE'
                                    ? `<button type="button" onclick="sendInventoryGroupToSalesCounter(${gIdx})" title="Lấy hàng từ kho đưa lên bàn quầy Bán Hàng" class="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white font-extrabold text-[10px] inline-flex items-center gap-1 shadow-2xs cursor-pointer"><i class="fa-solid fa-cart-arrow-down"></i> Xuất bán</button>`
                                    : `<span class="w-[68px] shrink-0"></span>`}
                                <button onclick="printBarcodeLabel('${it.id}')" title="In tem 58x40mm" class="w-7 h-6 inline-flex items-center justify-center rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-[10px]"><i class="fa-solid fa-barcode"></i></button>
                                ${it.status === 'AVAILABLE'
                                    ? (qty === 1
                                        ? `<button onclick="openUpgradeModal('${it.id}')" title="Nâng cấp cấu hình" class="w-[68px] h-6 inline-flex items-center justify-center rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-[10px]">+Nâng cấp</button>`
                                        : `<button onclick="openInventoryGroupModal(${gIdx})" title="Chọn chiếc trong lô để nâng cấp" class="w-[68px] h-6 inline-flex items-center justify-center rounded-lg bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 font-bold text-[10px]">+Nâng cấp</button>`)
                                    : `<span class="w-[68px] shrink-0"></span>`}
                                <button onclick="${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemModal('${it.id}')`}" title="${qty > 1 ? 'Mở danh sách lô để sửa' : 'Sửa thông tin'}" class="w-7 h-6 inline-flex items-center justify-center rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px]"><i class="fa-solid fa-pen"></i></button>
                                <button onclick="${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `deleteInventoryItem('${it.id}')`}" title="${qty > 1 ? 'Mở danh sách lô để xóa' : 'Xóa sản phẩm'}" class="w-7 h-6 inline-flex items-center justify-center rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                            </div></td>
                        </tr>
                    `;
                }).join('');
        }

        function openImageLightbox(url, caption = '') {
            if (!url) return;
            const imgEl = document.getElementById('lightbox-img');
            const capEl = document.getElementById('lightbox-caption');
            if (imgEl) imgEl.src = url;
            if (capEl) capEl.textContent = caption || '';
            openModal('modal-image-lightbox');
        }

        function openProductDetailModal(gIdx) {
            const grp = (window._lastInventoryGroups || [])[gIdx];
            if (!grp || !grp.sample) return;
            const it = grp.sample;
            const qty = grp.units.length;
            const supp = appState.customers.find(c => c.id === it.supplierId);
            const imgUrl = it.imageUrl || 'https://placehold.co/480x320/f1f5f9/64748b?text=LCL+COMPUTECH';
            const totalCost = getItemTotalCost(it);
            const profitEst = (Number(it.sellPrice) || 0) - totalCost;
            const specRows = [
                { label: 'CPU (Vi xử lý)', val: it.cpu },
                { label: 'RAM', val: it.ram },
                { label: 'Ổ cứng (SSD / HDD)', val: it.ssd },
                { label: 'Card đồ họa (VGA)', val: it.gpu },
                { label: 'Màn hình', val: it.screen },
                { label: 'Ghi chú / Thông số khác', val: it.specsText }
            ].filter(r => String(r.val || '').trim() !== '');

            const statusBadge = it.status === 'AVAILABLE'
                ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">Sẵn bán • SL: ${qty} SP</span>`
                : it.status === 'WARRANTY'
                    ? `<span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px]">Đang BH (RMA) • SL: ${qty}</span>`
                    : it.status === 'RETURNED_SUPPLIER'
                        ? `<span class="px-2.5 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold text-[11px]">Đã trả NCC • SL: ${qty}</span>`
                        : `<span class="px-2.5 py-0.5 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px]">Đã bán • SL: ${qty}</span>`;

            document.getElementById('prod-detail-title').textContent = it.name;
            document.getElementById('prod-detail-meta').innerHTML = `${it.category} • ${it.condition || 'Tiêu chuẩn'} • ${statusBadge}`;

            document.getElementById('prod-detail-body').innerHTML = `
                <div class="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                    <div class="sm:col-span-5">
                        <div onclick="openImageLightbox('${imgUrl.replace(/'/g, "\'")}', '${(it.name || '').replace(/'/g, "\'")}')" class="relative group cursor-zoom-in rounded-2xl overflow-hidden border border-slate-200 bg-slate-50">
                            <img src="${imgUrl}" onerror="this.src='https://placehold.co/480x320/f1f5f9/64748b?text=LCL'" alt="${it.name}" class="w-full h-48 object-contain bg-white">
                            <div class="absolute bottom-2 right-2 px-2 py-1 rounded-lg bg-slate-900/75 text-white text-[10px] font-bold flex items-center gap-1 opacity-90 group-hover:opacity-100">
                                <i class="fa-solid fa-magnifying-glass-plus"></i> Phóng to
                            </div>
                        </div>
                    </div>
                    <div class="sm:col-span-7 space-y-2.5">
                        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                            <div class="flex items-center justify-between">
                                <span class="text-slate-500 font-semibold">Giá bán lẻ:</span>
                                <span class="text-lg font-black text-red-600">${formatVND(it.sellPrice)}</span>
                            </div>
                            ${isAdminUser() ? `
                                <div class="flex items-center justify-between pt-1 border-t border-slate-200/70">
                                    <span class="text-slate-500 font-semibold">Giá vốn:</span>
                                    <span class="font-bold text-slate-800">${formatVND(totalCost)}</span>
                                </div>
                                <div class="flex items-center justify-between">
                                    <span class="text-slate-500 font-semibold">Lãi dự kiến:</span>
                                    <span class="font-extrabold ${profitEst >= 0 ? 'text-emerald-700' : 'text-rose-600'}">${formatVND(profitEst)}</span>
                                </div>
                            ` : ''}
                        </div>
                        <div class="grid grid-cols-2 gap-2 text-[11px]">
                            <div class="p-2.5 rounded-xl bg-blue-50/70 border border-blue-100">
                                <div class="text-slate-500 text-[10px]">Số lượng trong nhóm</div>
                                <div class="font-extrabold text-blue-900 text-sm">${qty} SP</div>
                            </div>
                            <div class="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-100">
                                <div class="text-slate-500 text-[10px]">Bảo hành khách hàng</div>
                                <div class="font-extrabold text-emerald-800 text-sm">${it.custWarrantyMonths || 0} Tháng</div>
                            </div>
                        </div>
                        <div class="text-[11px] text-slate-600">
                            <strong>Tình trạng:</strong> ${it.condition || '—'} • <strong>Ngày nhập:</strong> ${formatDate(it.importDate)}
                            ${supp ? ` • <strong>NCC:</strong> <span onclick="openCustomerDebtModal('${supp.id}')" class="cursor-pointer font-bold text-amber-800 hover:underline">${supp.name}</span>` : ''}
                        </div>
                    </div>
                </div>

                <div class="space-y-2">
                    <div class="font-extrabold text-slate-800 text-xs flex items-center gap-1.5">
                        <i class="fa-solid fa-microchip text-indigo-600"></i> Cấu hình & Thông số kỹ thuật
                    </div>
                    ${specRows.length > 0 ? `
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            ${specRows.map(r => `
                                <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                                    <div class="text-[10px] font-bold text-slate-500 uppercase">${r.label}</div>
                                    <div class="font-bold text-slate-900 mt-0.5">${r.val}</div>
                                </div>
                            `).join('')}
                        </div>
                    ` : `<div class="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-400 italic">Chưa ghi thông số kỹ thuật chi tiết.</div>`}
                </div>

                <div class="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onclick="closeModal('modal-product-detail'); ${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemTimelineModal('${it.id}')`}" class="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[11px]">
                        <i class="fa-solid fa-barcode mr-1"></i>${qty > 1 ? `Xem ${qty} chiếc & Serial` : 'Lịch sử & Nguồn NCC'}
                    </button>
                    <div class="flex flex-wrap gap-1.5">
                        ${it.status === 'AVAILABLE' ? `<button type="button" onclick="closeModal('modal-product-detail'); sendInventoryGroupToSalesCounter(${gIdx})" class="px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-[11px]"><i class="fa-solid fa-cart-arrow-down mr-1"></i>Xuất bán</button>` : ''}
                        <button type="button" onclick="printBarcodeLabel('${it.id}')" class="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-[11px]"><i class="fa-solid fa-barcode mr-1"></i>In tem 58×40</button>
                        ${it.status === 'AVAILABLE' && qty === 1 ? `<button type="button" onclick="closeModal('modal-product-detail'); openUpgradeModal('${it.id}')" class="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px]">+Nâng cấp</button>` : ''}
                        <button type="button" onclick="closeModal('modal-product-detail'); ${qty > 1 ? `openInventoryGroupModal(${gIdx})` : `openItemModal('${it.id}')`}" class="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px]"><i class="fa-solid fa-pen mr-1"></i>${qty > 1 ? 'Sửa cả lô' : 'Sửa'}</button>
                    </div>
                </div>
            `;
            openModal('modal-product-detail');
        }

        function openInventoryGroupModal(gIdx) {
            const grp = (window._lastInventoryGroups || [])[gIdx];
            if (!grp) return;
            window._activeInventoryGroupIdx = gIdx;
            const it = grp.sample;
            document.getElementById('timeline-item-title').textContent = `${it.name} — Chi tiết lô hàng (${grp.units.length} SP)`;
            document.getElementById('timeline-item-meta').textContent = isAdminUser()
                ? `${it.category} • Giá bán: ${formatVND(it.sellPrice)} • Giá vốn: ${formatVND(getItemTotalCost(it))}`
                : `${it.category} • Giá bán: ${formatVND(it.sellPrice)}`;

            const subRows = [];
            const noSnLotMap = new Map();

            grp.units.forEach(u => {
                if (isNoSerial(u.serial)) {
                    const lotKey = `${getItemTotalCost(u)}__${u.supplierId || ''}__${u.status}__${u.orderId || ''}`;
                    if (!noSnLotMap.has(lotKey)) {
                        noSnLotMap.set(lotKey, {
                            isLot: true,
                            sample: u,
                            units: []
                        });
                    }
                    noSnLotMap.get(lotKey).units.push(u);
                } else {
                    subRows.push({
                        isLot: false,
                        sample: u,
                        units: [u]
                    });
                }
            });

            const combinedRows = [...Array.from(noSnLotMap.values()), ...subRows];
            window._activeGroupSubRows = combinedRows;

            document.getElementById('timeline-item-body').innerHTML = `
                <div class="space-y-2.5">
                    ${combinedRows.length > 8 ? `
                        <input type="text" oninput="filterInventoryGroupModalRows(this.value)" placeholder="Gõ tìm nhanh Serial, mã phiếu nhập hoặc tên NCC..." class="w-full px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
                    ` : ''}
                    <div class="overflow-x-auto border border-slate-200 rounded-xl max-h-[60vh] overflow-y-auto">
                        <table class="w-full text-left border-collapse text-xs">
                            <thead class="bg-slate-100 text-[10px] uppercase text-slate-600 sticky top-0">
                                <tr>
                                    <th class="py-2 px-3 w-10 text-center">STT</th>
                                    <th class="py-2 px-3">Lô Hàng / Serial</th>
                                    <th class="py-2 px-3 text-center">SL</th>
                                    <th class="py-2 px-3">Nguồn NCC & Ngày Nhập</th>
                                    <th class="py-2 px-3">Trạng Thái</th>
                                    <th class="py-2 px-3 text-right">Thao Tác</th>
                                </tr>
                            </thead>
                            <tbody id="inv-group-modal-tbody" class="divide-y divide-slate-100">
                                ${combinedRows.map((row, rIdx) => {
                                    const u = row.sample;
                                    const qty = row.units.length;
                                    const supp = appState.customers.find(c => c.id === u.supplierId);
                                    const cust = appState.customers.find(c => c.id === u.customerId);
                                    const importTimeLabel = `${formatDate(u.importDate)}${u.importTime ? ' • ' + u.importTime : ''}`;
                                    const batchCodeToOpen = (u.importBatchCode || '').trim() || `PN-${(u.supplierInvoiceDate || u.importDate || getTodayStr()).replace(/-/g, '')}-01`;
                                    const safeBatchEsc = batchCodeToOpen.replace(/'/g, "\\'");
                                    const labelHtml = row.isLot
                                        ? `<div onclick="${u.supplierId ? `openImportBatchDetailModal('${u.supplierId}', '${safeBatchEsc}')` : `openItemTimelineModal('${u.id}')`}" title="Bấm để mở chi tiết phiếu nhập ${batchCodeToOpen}" class="cursor-pointer group">
                                            <div class="font-bold text-slate-900 group-hover:text-indigo-700">Lô hàng không Serial <span class="font-mono-code text-[11px] text-indigo-700 group-hover:underline">(${u.importBatchCode || batchCodeToOpen}) <i class="fa-solid fa-up-right-from-square text-[9px] ml-0.5"></i></span></div>
                                           </div>`
                                        : `<div onclick="${u.supplierId ? `openImportBatchDetailModal('${u.supplierId}', '${safeBatchEsc}')` : `openItemTimelineModal('${u.id}')`}" title="Bấm để mở chi tiết phiếu nhập ${batchCodeToOpen}" class="cursor-pointer font-mono-code font-bold text-blue-700 hover:underline">${formatSerialDisplay(u)}</div>`;

                                    const statusHtml = u.status === 'AVAILABLE'
                                        ? `<span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px] whitespace-nowrap"><span class="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>Sẵn bán</span>`
                                        : u.status === 'SOLD'
                                            ? `<span class="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-200 text-slate-700 font-bold text-[11px] whitespace-nowrap">Đã bán ${cust ? '→ ' + cust.name : ''}</span>`
                                            : `<span class="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 font-bold text-[11px] whitespace-nowrap">${u.status}</span>`;

                                    return `
                                        <tr class="inv-grp-row hover:bg-slate-50" data-search="${(`${u.serial || ''} ${u.id} ${u.importBatchCode || ''} ${supp?.name || ''}`).toLowerCase()}">
                                            <td class="py-3 px-3 text-center font-bold text-slate-400">${rIdx + 1}</td>
                                            <td class="py-3 px-3">${labelHtml}</td>
                                            <td class="py-3 px-3 text-center whitespace-nowrap">
                                                <span class="px-2.5 py-1 rounded-lg bg-indigo-100 text-indigo-900 font-black text-xs">${formatDots(qty)}</span>
                                            </td>
                                            <td class="py-3 px-3">
                                                <div class="font-bold text-amber-800">${supp ? supp.name : 'Nhập lẻ'}</div>
                                                <div class="text-[11px] text-slate-500 mt-0.5"><i class="fa-regular fa-clock mr-1 text-slate-400"></i>Nhập kho: <strong>${importTimeLabel}</strong></div>
                                            </td>
                                            <td class="py-3 px-3 whitespace-nowrap">${statusHtml}</td>
                                            <td class="py-2.5 px-3 text-right space-x-1 whitespace-nowrap">
                                                ${u.status === 'AVAILABLE' ? `<button type="button" onclick="closeModal('modal-item-timeline'); sendStockItemToSalesCart('${u.id}', ${JSON.stringify(row.units.filter(x => x.status === 'AVAILABLE').map(x => x.id)).replace(/"/g, "'")})" class="px-2 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-extrabold text-[10px] cursor-pointer"><i class="fa-solid fa-cart-arrow-down mr-0.5"></i>Xuất bán</button>` : ''}
                                                <button type="button" onclick="openItemTimelineModal('${u.id}')" class="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-[10px]">Truy vấn</button>
                                                <button type="button" onclick="openEditInventoryLot(${rIdx})" class="px-2 py-1 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-[10px]">${row.isLot && qty > 1 ? 'Sửa cả lô' : 'Sửa'}</button>
                                                ${row.isLot && qty > 1
                                                    ? `<button type="button" onclick="promptReduceOrDeleteLot(${rIdx})" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]">Xóa lô</button>`
                                                    : `<button type="button" onclick="deleteInventoryItem('${u.id}'); closeModal('modal-item-timeline');" class="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]">Xóa</button>`
                                                }
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `;
            openModal('modal-item-timeline');
        }

        function filterInventoryGroupModalRows(val) {
            const q = String(val || '').trim().toLowerCase();
            document.querySelectorAll('#inv-group-modal-tbody .inv-grp-row').forEach(tr => {
                const hay = tr.getAttribute('data-search') || '';
                tr.style.display = (!q || viMatch(hay, q)) ? '' : 'none';
            });
        }

        function openEditInventoryLot(rIdx) {
            const row = (window._activeGroupSubRows || [])[rIdx];
            if (!row) return;
            window._editingLotUnitIds = row.isLot && row.units.length > 1 ? row.units.map(u => u.id) : null;
            window._fromOpenEditInventoryLot = Boolean(window._editingLotUnitIds);
            closeModal('modal-item-timeline');
            openItemModal(row.sample.id);
            if (window._editingLotUnitIds) {
                const lotLen = window._editingLotUnitIds.length;
                document.getElementById('modal-item-title').textContent = `Chỉnh Sửa Cả Lô (${lotLen} SP) — ${row.sample.name}`;
                const qtyInp = document.getElementById('item-qty');
                const qtyEditHint = document.getElementById('item-qty-edit-hint');
                if (qtyInp) {
                    qtyInp.disabled = false;
                    qtyInp.max = '5000';
                    qtyInp.value = String(lotLen);
                }
                if (qtyEditHint) {
                    qtyEditHint.textContent = `(Đang có ${lotLen} SP)`;
                    qtyEditHint.classList.remove('hidden');
                }
                // Hiển thị tổng tiền đã trả & công nợ của cả lô
                const lotUnits = appState.items.filter(i => window._editingLotUnitIds.includes(i.id));
                const totalLotPaid = lotUnits.reduce((s, u) => s + getItemImportPaidAmount(u), 0);
                if (document.getElementById('item-import-paid-amount')) {
                    document.getElementById('item-import-paid-amount').value = formatDots(totalLotPaid);
                }
                updateItemPriceWords();
                syncItemImportDebtPreview();
            }
        }

        function promptReduceOrDeleteLot(rIdx) {
            const row = (window._activeGroupSubRows || [])[rIdx];
            if (!row || !row.units.length) return;
            const u = row.sample;
            if (u.status !== 'AVAILABLE') {
                showIntegrityGuardModal(`Không thể xóa lô hàng <strong>${u.name}</strong> vì lô này đã phát sinh giao dịch (${u.status}).`);
                return;
            }
            if (u.supplierId) {
                const supp = appState.customers.find(c => c.id === u.supplierId);
                const totalInLot = row.units.length;
                const totalLotCost = row.units.reduce((s, x) => s + (Number(x.importPrice) || 0), 0);
                openDeleteConfirmModal(
                    `Xóa ${totalInLot} SP Chưa Bán Khỏi Phiếu ${u.importBatchCode || 'Nhập NCC'}?`,
                    `Lô <strong>${u.name}</strong> (gồm <strong>${totalInLot}</strong> chiếc đang <strong>Sẵn bán</strong>, chưa phát sinh bán hàng hay bảo hành) đang gắn NCC <strong>${supp?.name || u.supplierId}</strong>.<br><br>Khi xóa, hệ thống sẽ <strong>tự động trừ ${formatVND(totalLotCost)}</strong> ra khỏi tổng phiếu nhập và công nợ NCC mà <strong>không tạo phiếu trả hàng ảo</strong>.`,
                    () => {
                        const idSet = new Set(row.units.map(x => x.id));
                        appState.items = appState.items.filter(i => !idSet.has(i.id));
                        if (supp) supp.updatedAtTs = Date.now();
                        saveState();
                        closeModal('modal-item-timeline');
                        renderInventory();
                        renderDashboard();
                        if (typeof renderSuppliersTable === 'function') renderSuppliersTable();
                        showToast(`Đã xóa ${totalInLot} "${u.name}" và tự trừ ${formatVND(totalLotCost)} khỏi công nợ NCC!`);
                    }
                );
                return;
            }
            const totalInLot = row.units.length;
            openDeleteConfirmModal(
                `Xóa Cả Lô ${totalInLot} Sản Phẩm Khỏi Kho?`,
                `Bạn có chắc chắn muốn xóa toàn bộ lô <strong>${u.name}</strong> (gồm <strong>${totalInLot}</strong> đơn vị nhập lẻ chưa gắn NCC) khỏi kho hàng không?`,
                () => {
                    const idSet = new Set(row.units.map(x => x.id));
                    appState.items = appState.items.filter(i => !idSet.has(i.id));
                    saveState();
                    closeModal('modal-item-timeline');
                    renderInventory();
                    renderDashboard();
                    showToast(`Đã xóa lô ${totalInLot} "${u.name}" khỏi kho!`);
                }
            );
        }

        function populateItemSupplierSelect(selectedId = null) {
            const sel = document.getElementById('item-supplier-select');
            if (!sel) return;
            const supps = appState.customers.filter(c => c.role === 'SUPPLIER' || c.role === 'BOTH');
            sel.innerHTML = `<option value="">-- Nhập lẻ / Không gắn NCC --</option>` +
                supps.map(s => `<option value="${s.id}">${s.name} ${s.phone ? '(' + s.phone + ')' : ''}</option>`).join('');
            if (selectedId) sel.value = selectedId;
            onItemSupplierChange();
        }

        function onItemSupplierChange() {
            const suppId = document.getElementById('item-supplier-select')?.value;
            const infoBox = document.getElementById('item-supplier-debt-info');
            if (!infoBox) return;
            if (!suppId) {
                infoBox.classList.add('hidden');
                return;
            }
            const supp = appState.customers.find(c => c.id === suppId);
            if (!supp) return;
            const st = getPartnerLedgerStats(supp);
            infoBox.classList.remove('hidden');
            infoBox.innerHTML = `
                <div class="flex flex-wrap items-center justify-between gap-2 text-amber-950">
                    <span>Đã nhập: <strong>${st.suppliedCount} SP</strong> (${formatSensitiveVND(st.totalSupplied)}) • LCL đang nợ NCC: <strong class="${st.payableDebt > 0 ? 'text-rose-600' : 'text-emerald-700'}">${formatSensitiveVND(st.payableDebt)}</strong></span>
                    <button type="button" onclick="openCustomerDebtModal('${supp.id}')" class="font-bold text-blue-700 hover:underline">Xem sổ NCC →</button>
                </div>
            `;
        }

        function toggleInlineSupplierBox() {
            const box = document.getElementById('modal-inline-supp-box');
            if (box) box.classList.toggle('hidden');
        }

        function saveInlineSupplier() {
            const name = (document.getElementById('new-supp-name')?.value || '').trim();
            if (!name) {
                showToast('Vui lòng nhập tên Nhà cung cấp!', 'error');
                return;
            }
            const newSupp = {
                id: generateUniqueId('SUPP', appState.customers),
                role: 'SUPPLIER',
                name,
                phone: (document.getElementById('new-supp-phone')?.value || '').trim(),
                tax: '',
                address: (document.getElementById('new-supp-address')?.value || '').trim(),
                note: 'Thêm nhanh từ phiếu nhập kho'
            };
            appState.customers.unshift(newSupp);
            saveState();
            document.getElementById('new-supp-name').value = '';
            document.getElementById('new-supp-phone').value = '';
            document.getElementById('new-supp-address').value = '';
            toggleInlineSupplierBox();
            populateItemSupplierSelect(newSupp.id);
            showToast(`Đã thêm NCC "${name}"!`);
        }

        function handleItemNameTypeahead(val) {
            const box = document.getElementById('item-name-suggestions');
            if (!box) return;
            const q = String(val || '').trim().toLowerCase();
            const seen = new Map();
            appState.items.forEach(it => {
                if (!q || viMatch(`${it.name} ${it.sku || ''} ${it.barcode || ''}`, q)) {
                    if (!seen.has(it.name)) seen.set(it.name, it);
                }
            });
            const list = Array.from(seen.values()).slice(0, 6);
            if (list.length === 0) {
                box.classList.add('hidden');
                return;
            }
            box.innerHTML = list.map(it => `
                <div onclick="applyExistingTemplateToItemForm('${it.id}')" class="p-2.5 hover:bg-blue-50 cursor-pointer flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <img src="${it.imageUrl || 'https://placehold.co/60x45/f1f5f9/64748b?text=SP'}" class="w-9 h-7 rounded object-cover border border-slate-200 shrink-0">
                        <div class="min-w-0">
                            <div class="font-bold text-slate-900 truncate">${it.name}</div>
                            <div class="text-[10px] text-slate-500 truncate">${it.category} • ${getItemFullSpecs(it)}</div>
                        </div>
                    </div>
                    <span class="text-[10px] font-bold text-blue-700 shrink-0">Chọn mẫu</span>
                </div>
            `).join('');
            box.classList.remove('hidden');
        }

        if (!window._itemNameSuggestOutsideBound) {
            window._itemNameSuggestOutsideBound = true;
            document.addEventListener('click', function (ev) {
                const box = document.getElementById('item-name-suggestions');
                const input = document.getElementById('item-name');
                if (!box || box.classList.contains('hidden')) return;
                if (!box.contains(ev.target) && ev.target !== input) {
                    box.classList.add('hidden');
                }
            });
            document.addEventListener('keydown', function (ev) {
                if (ev.key === 'Escape') {
                    document.getElementById('item-name-suggestions')?.classList.add('hidden');
                }
            });
        }

        function applyExistingTemplateToItemForm(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            document.getElementById('item-name-suggestions')?.classList.add('hidden');
            if (!it) return;
            populateCategoryDropdowns(it.category);
            onItemCategoryChange();
            document.getElementById('item-name').value = it.name;
            document.getElementById('item-condition').value = it.condition || 'Like New 99%';
            document.getElementById('item-cpu').value = it.cpu || '';
            document.getElementById('item-ram').value = it.ram || '';
            document.getElementById('item-ssd').value = it.ssd || '';
            document.getElementById('item-gpu').value = it.gpu || '';
            document.getElementById('item-single-spec').value = it.specsText || '';
            document.getElementById('item-image-url').value = it.imageUrl || '';
            previewItemImageUrl(it.imageUrl);
            document.getElementById('item-import-price').value = isMaskedMode() ? '0' : formatDots(it.importPrice);
            document.getElementById('item-sell-price').value = formatDots(it.sellPrice);
            if (it.supplierId) populateItemSupplierSelect(it.supplierId);
            updateItemPriceWords();
            showToast('Đã điền sẵn cấu hình & giá từ mẫu có sẵn trong kho!');
        }

        function parseSmartSpecsFromProductName(rawName, currentCategory) {
            const name = String(rawName || '').trim();
            const low = name.toLowerCase();
            let detectedCategory = currentCategory || 'Laptop';
            let cpu = '', ram = '', ssd = '', gpu = '', singleSpec = '';

            // 1. Kiểm tra mẫu đã từng có trong kho lịch sử để tái sử dụng thông số chuẩn
            const existingSame = (appState?.items || []).find(it => (it.name || '').trim().toLowerCase() === low && (it.cpu || it.ram || it.ssd || it.gpu || it.specsText));
            if (existingSame) {
                detectedCategory = existingSame.category || detectedCategory;
                cpu = existingSame.cpu || '';
                ram = existingSame.ram || '';
                ssd = existingSame.ssd || '';
                gpu = existingSame.gpu || '';
                singleSpec = existingSame.specsText || '';
            }

            // 2. Nhận diện ngành hàng & thông số chuyên biệt theo model thực tế
            if (low.includes('máy in') || low.includes('xprinter') || low.includes('canon lbp') || low.includes('brother hl') || low.includes('epson l')) {
                detectedCategory = 'Máy in';
                if (low.includes('365b')) {
                    singleSpec = 'In nhiệt trực tiếp không dùng mực • Khổ giấy 58mm (in tem nhãn mã vạch & hóa đơn) • Cổng kết nối USB + LAN';
                } else if (low.includes('80t') || low.includes('xp-80')) {
                    singleSpec = 'Máy in hóa đơn nhiệt khổ 80mm • Tự động cắt giấy • Tốc độ 200mm/s • Cổng USB + LAN';
                } else if (low.includes('2366dw')) {
                    singleSpec = 'Máy in Laser đen trắng • In đảo mặt tự động (Duplex) • Khổ A4/A5 • Tốc độ 30 trang/phút • USB, LAN, WiFi';
                } else if (low.includes('243dw')) {
                    singleSpec = 'Máy in Laser đen trắng chính hãng • In đảo mặt tự động • Khổ A4/A5 • Tốc độ 36 trang/phút • USB, LAN, WiFi';
                } else if (low.includes('2900')) {
                    singleSpec = 'Máy in Laser đen trắng quốc dân • Khổ A4, A5 • Độ phân giải 2400 x 600 dpi • Kết nối USB 2.0 • Hộp mực 12A';
                } else if (low.includes('l3250')) {
                    singleSpec = 'Máy in phun màu đa năng (In, Scan, Copy) • Khổ A4 • Hệ thống mực liên tục chính hãng • Kết nối USB + WiFi';
                } else if (!singleSpec) {
                    singleSpec = 'Máy in văn phòng / tem nhãn • Khổ A4/A5 hoặc K58/K80 • Kết nối USB / LAN / WiFi';
                }
            } else if (low.includes('màn hình') || low.includes('great wall') || low.includes('greatwall') || low.includes('ultrasharp') || low.includes('proart') || low.includes('monitor')) {
                detectedCategory = 'Màn hình';
                const sizeMatch = name.match(/(\d{2}(?:\.\d)?)\s*(?:inch|"|'')/i);
                const hzMatch = name.match(/(\d{2,3})\s*hz/i);
                const sizeStr = sizeMatch ? `${sizeMatch[1]} inch` : (low.includes('2225124') ? '23.8 inch' : '24 inch');
                const hzStr = hzMatch ? `${hzMatch[1]}Hz` : (low.includes('2225124') ? '100Hz' : '75Hz');
                const panelStr = low.includes('va') ? 'VA' : 'IPS';
                const resStr = low.includes('4k') ? '4K UHD (3840x2160)' : (low.includes('2k') || low.includes('qhd')) ? '2K QHD (2560x1440)' : 'Full HD (1920x1080)';
                if (!singleSpec) {
                    singleSpec = `${sizeStr} • Tấm nền ${panelStr} • Tần số quét ${hzStr} • Độ phân giải ${resStr} • Cổng HDMI + VGA/DP`;
                }
            } else if (low.includes('mainboard') || low.includes('h510') || low.includes('b760') || low.includes('h610') || low.includes('b550')) {
                detectedCategory = 'Mainboard';
                if (low.includes('h510')) singleSpec = 'Socket LGA 1200 (Hỗ trợ CPU Intel Gen 10/11) • 2 khe RAM DDR4 • Khe M.2 NVMe • Xuất hình HDMI + VGA';
                else if (low.includes('b760')) singleSpec = 'Socket LGA 1700 (Hỗ trợ CPU Intel Gen 12/13/14) • Chipset B760 • Khe M.2 PCIe 4.0 • Cổng HDMI/DP';
                else if (!singleSpec) singleSpec = 'Bo mạch chủ mATX • Hỗ trợ RAM DDR4/DDR5 • Khe cắm M.2 NVMe tốc độ cao';
            } else if (low.includes('ram ') || low.startsWith('ram')) {
                detectedCategory = 'RAM';
                const capM = name.match(/(\d{1,3})\s*gb/i);
                const busM = name.match(/(2400|2666|3200|3600|4800|5200|5600)/);
                const ddr = low.includes('ddr5') ? 'DDR5' : low.includes('ddr3') ? 'DDR3' : 'DDR4';
                const form = (low.includes('laptop') || low.includes('so-dimm')) ? 'SO-DIMM (Laptop)' : 'UDIMM (PC Desktop)';
                if (!singleSpec) singleSpec = `Dung lượng ${capM ? capM[1] + 'GB' : '8GB/16GB'} • Chuẩn ${ddr} ${form} • Bus ${busM ? busM[1] + 'MHz' : '3200MHz'}`;
            } else if (low.includes('ssd') || low.includes('nvme') || low.includes('hdd') || low.includes('usb')) {
                detectedCategory = 'Ổ cứng SSD / HDD';
                const capM = name.match(/(\d{1,4}\s*(?:gb|tb))/i);
                if (low.includes('usb')) singleSpec = `USB Flash Drive ${capM ? capM[1].toUpperCase() : '32GB'} • Chuẩn USB 3.2 tốc độ cao • Vỏ bền gọn nhẹ`;
                else if (!singleSpec) singleSpec = `Dung lượng ${capM ? capM[1].toUpperCase() : '256GB'} • Chuẩn ${low.includes('nvme') || low.includes('m.2') ? 'M.2 2280 NVMe PCIe' : '2.5 inch SATA III'} • Tốc độ đọc/ghi cao`;
            } else if (low.includes('vga') || low.includes('rtx') || low.includes('gtx') || low.includes('quadro')) {
                detectedCategory = 'Card đồ họa (VGA)';
                const vramM = name.match(/(\d{1,2})\s*gb/i);
                if (!singleSpec) singleSpec = `Bộ nhớ ${vramM ? vramM[1] + 'GB GDDR6' : '8GB/12GB GDDR6'} • Cổng xuất hình HDMI + DisplayPort • Hỗ trợ đồ họa & gaming`;
            } else if (low.includes('nguồn') || low.includes('psu')) {
                detectedCategory = 'Nguồn (PSU)';
                const wattM = name.match(/(\d{3,4})\s*w/i);
                if (!singleSpec) singleSpec = `Công suất thực ${wattM ? wattM[1] + 'W' : '550W'} • Quạt làm mát 120mm êm ái • Đầy đủ đầu cấp nguồn Main/CPU/VGA`;
            } else {
                // Laptop hoặc Bộ PC / Workstation
                if (low.includes('bộ máy') || low.includes('bộ pc') || low.includes('workstation') || low.includes('case')) {
                    detectedCategory = 'PC / Workstation';
                } else if (low.includes('laptop') || low.includes('latitude') || low.includes('thinkpad') || low.includes('elitebook') || low.includes('macbook') || low.includes('precision') || low.includes('dell ') || low.includes('hp ') || low.includes('lenovo') || low.includes('asus ')) {
                    detectedCategory = 'Laptop';
                }

                // Tách CPU
                if (!cpu) {
                    const cpuMatch = name.match(/(core\s*i[3579][-\s]*\d{4,5}[a-z]*|pentium\s*g\d{4}|ryzen\s*[3579]\s*\d{4}[a-z]*|apple\s*m[1234](?:\s*pro|\s*max)?|xeon\s*[a-z0-9-]+)/i);
                    if (cpuMatch) cpu = cpuMatch[1].replace(/\s+/g, ' ').trim();
                    else if (low.includes('latitude 7400') || low.includes('latitude 5400') || low.includes('840 g6')) cpu = 'Intel Core i5-8365U (4 Nhân 8 Luồng)';
                    else if (low.includes('t490')) cpu = 'Intel Core i5-8265U (4 Nhân 8 Luồng)';
                    else if (low.includes('x1 carbon gen 8')) cpu = 'Intel Core i7-10610U';
                    else if (low.includes('macbook air m1')) cpu = 'Apple M1 8-Core CPU';
                }
                // Tách RAM
                if (!ram) {
                    const ramMatch = name.match(/(?:ram\s*)?(\d{1,2}\s*gb)(?:\s*(?:ddr[345]|unified|lpddr\d))?/i);
                    if (ramMatch) ram = ramMatch[0].replace(/^ram\s*/i, '').toUpperCase().trim();
                    else ram = '8GB DDR4';
                }
                // Tách SSD
                if (!ssd) {
                    const ssdMatch = name.match(/(?:ssd\s*)?(\d{3,4}\s*gb|\d\s*tb)(?:\s*(?:nvme|ssd))?/i);
                    if (ssdMatch) ssd = ssdMatch[0].replace(/^ssd\s*/i, '').toUpperCase().trim() + (ssdMatch[0].toLowerCase().includes('nvme') || ssdMatch[0].toLowerCase().includes('ssd') ? '' : ' NVMe');
                    else ssd = '256GB NVMe';
                }
                // Tách Màn hình / VGA
                if (!gpu) {
                    const scrMatch = name.match(/(\d{2}(?:\.\d)?"?\s*(?:fhd|2k|4k|retina|ips|touch)[^/]*)/i);
                    if (scrMatch) gpu = scrMatch[1].trim();
                    else if (low.includes('7400') || low.includes('5400') || low.includes('t490') || low.includes('840 g6')) gpu = '14.0" Full HD IPS Chống chói';
                    else if (low.includes('macbook air m1')) gpu = '13.3" Retina 2K IPS';
                    else if (detectedCategory === 'PC / Workstation') gpu = 'Intel UHD Graphics / Màn 23.8" IPS';
                }
            }

            return { detectedCategory, cpu, ram, ssd, gpu, singleSpec };
        }

        async function lookupRealSpecAndImages() {
            const name = (document.getElementById('item-name')?.value || '').trim();
            if (!name) {
                showToast('Hãy nhập tên sản phẩm trước khi tra thông số!', 'warning');
                return;
            }
            const btn = document.getElementById('btn-lookup-spec-img');
            const statusLbl = document.getElementById('lookup-spec-status-text');
            if (btn) {
                btn.disabled = true;
                btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin mr-1"></i> Đang tra cứu...';
            }

            try {
                const curCat = document.getElementById('item-category')?.value || 'Laptop';
                const parsed = parseSmartSpecsFromProductName(name, curCat);

                // Cập nhật danh mục nếu nhận diện chuẩn xác hơn
                if (parsed.detectedCategory && parsed.detectedCategory !== curCat) {
                    populateCategoryDropdowns(parsed.detectedCategory);
                    onItemCategoryChange();
                }

                // Điền thông số vào các ô tương ứng
                if (parsed.detectedCategory === 'Laptop' || parsed.detectedCategory === 'PC / Workstation') {
                    if (parsed.cpu && !document.getElementById('item-cpu').value.trim()) document.getElementById('item-cpu').value = parsed.cpu;
                    if (parsed.ram && !document.getElementById('item-ram').value.trim()) document.getElementById('item-ram').value = parsed.ram;
                    if (parsed.ssd && !document.getElementById('item-ssd').value.trim()) document.getElementById('item-ssd').value = parsed.ssd;
                    if (parsed.gpu && !document.getElementById('item-gpu').value.trim()) document.getElementById('item-gpu').value = parsed.gpu;
                } else {
                    if (parsed.singleSpec && !document.getElementById('item-single-spec').value.trim()) {
                        document.getElementById('item-single-spec').value = parsed.singleSpec;
                    }
                }

                // Nếu có Gemini API Key, gọi thêm Gemini AI để tra cứu thông số kỹ thuật chuẩn xác cho model lạ
                const apiKey = (appState?.geminiApiKey || localStorage.getItem('lcl_gemini_api_key') || '').trim();
                if (apiKey) {
                    try {
                        const prompt = `Tra thông số kỹ thuật chuẩn ngắn gọn cho thiết bị IT: "${name}". Trả về DUY NHẤT 1 JSON: {"cpu":"","ram":"","ssd":"","gpu":"","singleSpec":""}. Nếu là Laptop/PC thì điền 4 ô đầu; nếu là linh kiện/máy in/màn hình thì điền tóm tắt kỹ thuật chuẩn vào singleSpec.`;
                        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${encodeURIComponent(apiKey)}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.1 } })
                        });
                        if (res.ok) {
                            const data = await res.json();
                            const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                            const jm = txt.match(/\{[\s\S]*\}/);
                            if (jm) {
                                const aiSpec = JSON.parse(jm[0]);
                                if (parsed.detectedCategory === 'Laptop' || parsed.detectedCategory === 'PC / Workstation') {
                                    if (aiSpec.cpu) document.getElementById('item-cpu').value = aiSpec.cpu;
                                    if (aiSpec.ram) document.getElementById('item-ram').value = aiSpec.ram;
                                    if (aiSpec.ssd) document.getElementById('item-ssd').value = aiSpec.ssd;
                                    if (aiSpec.gpu) document.getElementById('item-gpu').value = aiSpec.gpu;
                                } else if (aiSpec.singleSpec) {
                                    document.getElementById('item-single-spec').value = aiSpec.singleSpec;
                                }
                            }
                        }
                    } catch (e) {}
                }

                // Tự động nạp ảnh sản phẩm thật theo tên model vào ô Link ảnh & khung Preview
                const cleanQuery = name.replace(/\(.*?\)/g, '').trim() || name;
                const realImageUrl = `https://tse2.mm.bing.net/th?q=${encodeURIComponent(cleanQuery)}&w=400&h=300&c=7&rs=1&p=0`;
                const curImg = (document.getElementById('item-image-url').value || '').trim();
                if (!curImg || curImg.includes('placehold.co')) {
                    document.getElementById('item-image-url').value = realImageUrl;
                    previewItemImageUrl(realImageUrl);
                }

                if (statusLbl) {
                    statusLbl.innerHTML = `<i class="fa-solid fa-circle-check text-emerald-600 mr-1"></i>Đã điền thông số chuẩn & tải ảnh mẫu cho <strong>${name}</strong>!`;
                }
                showToast(`Đã tự động điền thông số kỹ thuật & ảnh thực tế cho "${name}"!`);
            } finally {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fa-solid fa-wand-magic-sparkles mr-1"></i> Tra Thông Số & Ảnh';
                }
            }
        }

        function openGoogleImagesForCurrentItem() {
            const name = (document.getElementById('item-name')?.value || '').trim();
            if (!name) {
                showToast('Hãy nhập tên sản phẩm trước!', 'warning');
                return;
            }
            window.open(`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(name)}`, '_blank', 'noopener');
        }

        function previewItemImageUrl(url) {
            const img = document.getElementById('item-image-preview');
            if (!img) return;
            img.src = url && url.trim() ? url.trim() : 'https://placehold.co/120x90/f1f5f9/64748b?text=LCL+SP';
        }

        function handlePasteImageIntoItem(e) {
            const items = e.clipboardData?.items;
            if (!items) return;
            for (const item of items) {
                if (item.type.indexOf('image') !== -1) {
                    const blob = item.getAsFile();
                    const reader = new FileReader();
                    reader.onload = (ev) => {
                        document.getElementById('item-image-url').value = ev.target.result;
                        previewItemImageUrl(ev.target.result);
                        showToast('Đã dán ảnh từ bộ nhớ tạm!');
                    };
                    reader.readAsDataURL(blob);
                    e.preventDefault();
                    break;
                }
            }
        }

        function getModalItemQty() {
            const editId = document.getElementById('item-edit-id')?.value;
            const isBulkLotEdit = Array.isArray(window._editingLotUnitIds) && window._editingLotUnitIds.length > 1;
            if (editId && !isBulkLotEdit) return 1;
            const raw = parseInt(document.getElementById('item-qty')?.value, 10);
            return (!isNaN(raw) && raw >= 1) ? Math.min(5000, raw) : 1;
        }

        function autoCalcItemSellPrice15() {
            const imp = parseMoney(document.getElementById('item-import-price')?.value);
            const sellEl = document.getElementById('item-sell-price');
            if (!sellEl || imp <= 0) return;
            const suggested = Math.round((imp * 1.15) / 1000) * 1000;
            sellEl.value = formatDots(suggested);
        }

        function onItemQtyOrPriceChange() {
            updateItemPriceWords();
            onItemImportPaidStatusChange();
        }

        function updateItemPriceWords() {
            const qty = getModalItemQty();
            const imp = parseMoney(document.getElementById('item-import-price')?.value);
            const sell = parseMoney(document.getElementById('item-sell-price')?.value);
            const totalLotImp = imp * qty;
            const impEl = document.getElementById('item-import-price-words');
            const sellEl = document.getElementById('item-sell-price-words');
            if (impEl) {
                impEl.innerHTML = qty > 1
                    ? `<span class="not-italic font-extrabold text-blue-700">Tổng lô (${qty} SP): ${formatVND(totalLotImp)}</span> • ${numberToVietnameseWords(totalLotImp)}`
                    : numberToVietnameseWords(imp);
            }
            if (sellEl) sellEl.textContent = numberToVietnameseWords(sell);
        }

        function generateImportBatchCode(dateStr) {
            const cleanDate = (dateStr || getTodayStr()).replace(/-/g, '');
            const prefix = `PN-${cleanDate}-`;
            const existingCodes = new Set(
                appState.items
                    .map(it => (it.importBatchCode || '').trim())
                    .filter(code => code.startsWith(prefix))
            );
            let seq = existingCodes.size + 1;
            let candidate = `${prefix}${String(seq).padStart(2, '0')}`;
            while (existingCodes.has(candidate)) {
                seq++;
                candidate = `${prefix}${String(seq).padStart(2, '0')}`;
            }
            return candidate;
        }

        function onItemImportPaidStatusChange() {
            const status = document.getElementById('item-import-paid-status')?.value || 'PAID';
            const qty = getModalItemQty();
            const impPrice = parseMoney(document.getElementById('item-import-price')?.value);
            const totalLotCost = impPrice * qty;
            const paidInp = document.getElementById('item-import-paid-amount');
            if (!paidInp) return;
            if (status === 'PAID') {
                paidInp.value = formatDots(totalLotCost);
            } else if (status === 'UNPAID') {
                paidInp.value = '0';
            }
            syncItemImportDebtPreview();
        }

        function syncItemImportDebtPreview() {
            const qty = getModalItemQty();
            const impPrice = parseMoney(document.getElementById('item-import-price')?.value);
            const totalLotCost = impPrice * qty;
            let paidAmt = parseMoney(document.getElementById('item-import-paid-amount')?.value);
            if (paidAmt > totalLotCost) {
                paidAmt = totalLotCost;
                const paidInp = document.getElementById('item-import-paid-amount');
                if (paidInp) paidInp.value = formatDots(paidAmt);
            }
            const statusSel = document.getElementById('item-import-paid-status');
            if (statusSel) {
                if (totalLotCost > 0 && paidAmt >= totalLotCost) statusSel.value = 'PAID';
                else if (paidAmt <= 0) statusSel.value = 'UNPAID';
                else statusSel.value = 'PARTIAL';
            }
            const remain = Math.max(0, totalLotCost - paidAmt);
            const prevEl = document.getElementById('item-import-debt-preview');
            if (prevEl) {
                prevEl.textContent = remain > 0 ? formatVND(remain) : '0 ₫ (Đã trả đủ)';
                prevEl.className = remain > 0
                    ? 'px-3 py-1.5 rounded-xl bg-white border border-rose-200 font-extrabold text-rose-600 text-right'
                    : 'px-3 py-1.5 rounded-xl bg-white border border-emerald-200 font-extrabold text-emerald-700 text-right';
            }
        }

        function openItemModal(editId = null) {
            populateCategoryDropdowns();
            populateItemSupplierSelect();
            document.getElementById('item-name-suggestions')?.classList.add('hidden');
            document.getElementById('modal-item-title').textContent = editId ? 'Chỉnh Sửa Thông Tin Sản Phẩm' : 'Nhập Kho Sản Phẩm Mới';
            document.getElementById('item-edit-id').value = editId || '';

            const impWrap = document.getElementById('item-import-price-wrap');
            if (impWrap) {
                if (isMaskedMode() && editId) impWrap.classList.add('hidden');
                else impWrap.classList.remove('hidden');
            }

            if (!window._fromOpenEditInventoryLot) window._editingLotUnitIds = null;
            window._fromOpenEditInventoryLot = false;
            const qtyInp = document.getElementById('item-qty');
            const qtyEditHint = document.getElementById('item-qty-edit-hint');
            if (qtyInp) {
                qtyInp.value = '1';
                qtyInp.disabled = !!editId;
            }
            if (qtyEditHint) {
                if (editId) {
                    qtyEditHint.textContent = '(1 SP)';
                    qtyEditHint.classList.remove('hidden');
                } else {
                    qtyEditHint.classList.add('hidden');
                }
            }

            if (!editId) {
                ['item-name', 'item-serial', 'item-cpu', 'item-ram', 'item-ssd', 'item-gpu', 'item-screen', 'item-single-spec', 'item-image-url', 'item-supplier-note', 'item-notes', 'item-spec-note', 'item-import-batch-code'].forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.value = '';
                });
                const impEl = document.getElementById('item-import-price');
                if (impEl) impEl.value = '0';
                const sellEl = document.getElementById('item-sell-price');
                if (sellEl) sellEl.value = '0';
                const suppSel = document.getElementById('item-supplier-select');
                if (suppSel && !suppSel.dataset.lockSupplier) suppSel.value = '';
            }
            if (editId) {
                const it = appState.items.find(i => i.id === editId);
                if (!it) return;
                populateCategoryDropdowns(it.category);
                onItemCategoryChange();
                document.getElementById('item-name').value = it.name || '';
                document.getElementById('item-serial').value = it.serial || '';
                document.getElementById('item-condition').value = it.condition || 'Like New 99%';
                document.getElementById('item-import-date').value = it.importDate || getTodayStr();
                if (document.getElementById('item-supp-invoice-date')) document.getElementById('item-supp-invoice-date').value = it.supplierInvoiceDate || it.importDate || getTodayStr();
                if (document.getElementById('item-import-batch-code')) document.getElementById('item-import-batch-code').value = it.importBatchCode || '';
                document.getElementById('item-cpu').value = it.cpu || '';
                document.getElementById('item-ram').value = it.ram || '';
                document.getElementById('item-ssd').value = it.ssd || '';
                document.getElementById('item-gpu').value = it.gpu || '';
                if (document.getElementById('item-screen')) document.getElementById('item-screen').value = it.screen || '';
                document.getElementById('item-single-spec').value = it.specsText || '';
                document.getElementById('item-image-url').value = it.imageUrl || '';
                previewItemImageUrl(it.imageUrl);
                populateItemSupplierSelect(it.supplierId || '');
                document.getElementById('item-import-price').value = formatDots(it.importPrice);
                document.getElementById('item-sell-price').value = formatDots(it.sellPrice);
                document.getElementById('item-supp-warranty').value = it.suppWarrantyMonths ?? 3;
                document.getElementById('item-cust-warranty').value = it.custWarrantyMonths ?? 12;
                const skuRec = (typeof findSkuCatalogEntry === 'function') ? findSkuCatalogEntry(it.sku, it.name) : null;
                if (document.getElementById('item-sku')) document.getElementById('item-sku').value = it.sku || skuRec?.sku || '';
                if (document.getElementById('item-barcode')) document.getElementById('item-barcode').value = it.barcode || skuRec?.barcode || '';
                if (document.getElementById('item-dealer-price')) document.getElementById('item-dealer-price').value = formatDots(it.dealerPrice ?? skuRec?.dealerPrice ?? 0);
                if (document.getElementById('item-min-stock')) document.getElementById('item-min-stock').value = it.minStock ?? skuRec?.minStock ?? 0;
                const existingPaidAmt = getItemImportPaidAmount(it);
                const existingCost = Math.max(0, Number(it.importPrice) || 0);
                const stVal = existingCost > 0 && existingPaidAmt >= existingCost ? 'PAID' : (existingPaidAmt > 0 ? 'PARTIAL' : 'UNPAID');
                document.getElementById('item-import-paid-status').value = stVal;
                if (document.getElementById('item-import-paid-amount')) document.getElementById('item-import-paid-amount').value = formatDots(existingPaidAmt);
                if (document.getElementById('item-import-pay-method')) document.getElementById('item-import-pay-method').value = it.importPayMethod || 'Chuyển khoản NH';
                if (document.getElementById('item-import-pay-note')) document.getElementById('item-import-pay-note').value = it.importPayNote || '';
                syncItemImportDebtPreview();
            } else {
                onItemCategoryChange();
                document.getElementById('item-name').value = '';
                document.getElementById('item-serial').value = '';
                document.getElementById('item-condition').value = 'Like New 99%';
                document.getElementById('item-import-date').value = getTodayStr();
                if (document.getElementById('item-supp-invoice-date')) document.getElementById('item-supp-invoice-date').value = getTodayStr();
                if (document.getElementById('item-import-batch-code')) document.getElementById('item-import-batch-code').value = '';
                document.getElementById('item-import-paid-status').value = 'PAID';
                if (document.getElementById('item-import-paid-amount')) document.getElementById('item-import-paid-amount').value = '0';
                if (document.getElementById('item-import-pay-method')) document.getElementById('item-import-pay-method').value = 'Chuyển khoản NH';
                if (document.getElementById('item-import-pay-note')) document.getElementById('item-import-pay-note').value = '';
                syncItemImportDebtPreview();
                document.getElementById('item-cpu').value = '';
                document.getElementById('item-ram').value = '';
                document.getElementById('item-ssd').value = '';
                document.getElementById('item-gpu').value = '';
                if (document.getElementById('item-screen')) document.getElementById('item-screen').value = '';
                document.getElementById('item-single-spec').value = '';
                document.getElementById('item-image-url').value = '';
                previewItemImageUrl('');
                document.getElementById('item-import-price').value = '0';
                document.getElementById('item-sell-price').value = '0';
                document.getElementById('item-supp-warranty').value = '3';
                document.getElementById('item-cust-warranty').value = '12';
                document.getElementById('item-import-paid-status').value = 'PAID';
                if (document.getElementById('item-sku')) document.getElementById('item-sku').value = '';
                if (document.getElementById('item-barcode')) document.getElementById('item-barcode').value = '';
                if (document.getElementById('item-dealer-price')) document.getElementById('item-dealer-price').value = '0';
                if (document.getElementById('item-min-stock')) document.getElementById('item-min-stock').value = '0';
            }
            updateItemPriceWords();
            openModal('modal-item');
        }

        function openItemModalWithTemplate(modelName) {
            openItemModal(null);
            const sample = appState.items.find(i => i.name === modelName);
            if (sample) applyExistingTemplateToItemForm(sample.id);
            else document.getElementById('item-name').value = modelName;
        }

        function refreshOpenStackedModalsAfterItemChange(changedItemId) {
            // 1. Làm mới Hồ sơ liên kết 3 chiều sản phẩm nếu đang mở bên dưới
            const timelineModal = document.getElementById('modal-item-timeline');
            if (timelineModal && !timelineModal.classList.contains('hidden')) {
                const targetId = changedItemId || window._activeTimelineItemId;
                if (targetId) openItemTimelineModal(targetId);
            }
            // 2. Làm mới Chi tiết phiếu nhập hàng NCC nếu đang mở bên dưới
            const batchModal = document.getElementById('modal-import-batch-detail');
            if (batchModal && !batchModal.classList.contains('hidden') && window._activeBatchDetailContext) {
                openImportBatchDetailModal(window._activeBatchDetailContext.partnerId, window._activeBatchDetailContext.batchCode);
            }
            // 3. Làm mới Hồ sơ công nợ Đối tác (KH / NCC) nếu đang mở bên dưới
            const debtModal = document.getElementById('modal-customer-debt');
            if (debtModal && !debtModal.classList.contains('hidden') && window._activeCustomerDebtPartnerId) {
                openCustomerDebtModal(window._activeCustomerDebtPartnerId);
            }
        }

        let itemDraftQueue = [];
        let editingDraftIndex = -1;

        function getCurrentModalItemFormData() {
            const category = document.getElementById('item-category').value;
            const name = (document.getElementById('item-name').value || '').trim();
            const serial = (document.getElementById('item-serial').value || '').trim();
            const condition = document.getElementById('item-condition').value;
            const importDate = document.getElementById('item-import-date').value || getTodayStr();
            const supplierInvoiceDate = document.getElementById('item-supp-invoice-date')?.value || importDate;
            const rawBatchCode = (document.getElementById('item-import-batch-code')?.value || '').trim();
            const importBatchCode = rawBatchCode || generateImportBatchCode(supplierInvoiceDate);
            const cpu = (document.getElementById('item-cpu').value || '').trim();
            const ram = (document.getElementById('item-ram').value || '').trim();
            const ssd = (document.getElementById('item-ssd').value || '').trim();
            const gpu = (document.getElementById('item-gpu').value || '').trim();
            const screen = (document.getElementById('item-screen')?.value || '').trim();
            const specsText = (document.getElementById('item-single-spec').value || '').trim();
            const imageUrl = (document.getElementById('item-image-url').value || '').trim() || `https://placehold.co/240x180/f1f5f9/334155?text=${encodeURIComponent((name || 'LCL').slice(0, 16))}`;
            const supplierId = document.getElementById('item-supplier-select').value || null;
            const qty = getModalItemQty();
            const importPrice = Math.max(0, parseMoney(document.getElementById('item-import-price').value));
            const sellPrice = Math.max(0, parseMoney(document.getElementById('item-sell-price').value));
            const suppWarrantyMonths = Number(document.getElementById('item-supp-warranty').value) || 0;
            const custWarrantyMonths = Number(document.getElementById('item-cust-warranty').value) || 0;
            return { category, name, serial, condition, importDate, supplierInvoiceDate, importBatchCode, cpu, ram, ssd, gpu, screen, specsText, imageUrl, supplierId, qty, importPrice, sellPrice, suppWarrantyMonths, custWarrantyMonths };
        }

        function resetItemFormForNextDraft() {
            editingDraftIndex = -1;
            const nameEl = document.getElementById('item-name');
            if (nameEl) { nameEl.value = ''; nameEl.focus(); }
            const serialEl = document.getElementById('item-serial');
            if (serialEl) serialEl.value = '';
            const qtyEl = document.getElementById('item-qty');
            if (qtyEl) qtyEl.value = '1';
            const impEl = document.getElementById('item-import-price');
            if (impEl) impEl.value = '0';
            const sellEl = document.getElementById('item-sell-price');
            if (sellEl) sellEl.value = '0';
            ['item-cpu', 'item-ram', 'item-ssd', 'item-gpu', 'item-screen', 'item-single-spec', 'item-image-url', 'item-supplier-note', 'item-notes', 'item-spec-note'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.value = '';
            });
            // v93: Giữ nguyên NCC, Ngày HĐ, Mã PN khi đang thêm dần SP trong cùng 1 phiếu nhập
            updateItemPriceWords();
        }

        function addItemFormToDraftQueue() {
            const d = getCurrentModalItemFormData();
            if (!d.name) {
                showToast('Vui lòng nhập tên sản phẩm / linh kiện!', 'error');
                document.getElementById('item-name')?.focus();
                return;
            }
            if (editingDraftIndex >= 0 && editingDraftIndex < itemDraftQueue.length) {
                itemDraftQueue[editingDraftIndex] = d;
                editingDraftIndex = -1;
                showToast(`Đã cập nhật dòng "${d.name}" trong phiếu nháp!`);
            } else {
                itemDraftQueue.push(d);
                showToast(`Đã thêm "${d.name}" (${d.qty} SP) vào phiếu đang soạn!`);
            }
            renderItemDraftQueue();
            resetItemFormForNextDraft();
        }

        function editItemDraftRow(idx) {
            const r = itemDraftQueue[idx];
            if (!r) return;
            editingDraftIndex = idx;
            document.getElementById('item-category').value = r.category;
            document.getElementById('item-name').value = r.name;
            document.getElementById('item-qty').value = r.qty;
            document.getElementById('item-import-price').value = formatDots(r.importPrice);
            document.getElementById('item-sell-price').value = formatDots(r.sellPrice);
            document.getElementById('item-supp-warranty').value = r.suppWarrantyMonths;
            document.getElementById('item-cust-warranty').value = r.custWarrantyMonths;
            document.getElementById('item-serial').value = r.serial || '';
            document.getElementById('item-condition').value = r.condition || 'New Seal 100%';
            document.getElementById('item-cpu').value = r.cpu || '';
            document.getElementById('item-ram').value = r.ram || '';
            document.getElementById('item-ssd').value = r.ssd || '';
            document.getElementById('item-gpu').value = r.gpu || '';
            if (document.getElementById('item-screen')) document.getElementById('item-screen').value = r.screen || '';
            document.getElementById('item-single-spec').value = r.specsText || '';
            document.getElementById('item-image-url').value = r.imageUrl || '';
            updateItemPriceWords();
            document.getElementById('item-name')?.focus();
            showToast(`Đang nạp lại dòng #${idx + 1} (${r.name}) để sửa — bấm "+ Thêm Vào Phiếu Đang Soạn" để lưu!`);
        }

        function removeItemDraftRow(idx) {
            if (idx < 0 || idx >= itemDraftQueue.length) return;
            const removed = itemDraftQueue.splice(idx, 1)[0];
            if (editingDraftIndex === idx) editingDraftIndex = -1;
            else if (editingDraftIndex > idx) editingDraftIndex--;
            renderItemDraftQueue();
            showToast(`Đã xóa "${removed.name}" khỏi phiếu nháp!`);
        }

        function clearItemDraftQueue() {
            itemDraftQueue = [];
            editingDraftIndex = -1;
            if (typeof LCLAutoDraft !== 'undefined' && typeof LCLAutoDraft.clear === 'function') {
                LCLAutoDraft.clear('NEW_ITEM_IMPORT', false);
            }
            renderItemDraftQueue();
            if (typeof showToast === 'function') showToast('Đã xóa sạch phiếu nháp!');
        }

        function renderItemDraftQueue() {
            const panel = document.getElementById('item-draft-queue-panel');
            const tbody = document.getElementById('item-draft-queue-tbody');
            if (!panel || !tbody) return;
            if (itemDraftQueue.length === 0) {
                panel.classList.add('hidden');
                return;
            }
            panel.classList.remove('hidden');
            const batchCode = (document.getElementById('item-import-batch-code')?.value || '').trim() || itemDraftQueue[0].importBatchCode;
            const totalQty = itemDraftQueue.reduce((s, x) => s + (Number(x.qty) || 1), 0);
            const totalAmt = itemDraftQueue.reduce((s, x) => s + (Number(x.importPrice) || 0) * (Number(x.qty) || 1), 0);
            document.getElementById('item-draft-batch-lbl').textContent = batchCode;
            document.getElementById('item-draft-count-lbl').textContent = String(itemDraftQueue.length);
            document.getElementById('item-draft-qty-lbl').textContent = String(totalQty);
            document.getElementById('item-draft-total-lbl').textContent = formatVND(totalAmt);

            tbody.innerHTML = itemDraftQueue.map((r, i) => `
                <tr class="hover:bg-indigo-50/40">
                    <td class="py-1.5 px-2 text-center font-bold text-slate-400">${i + 1}</td>
                    <td class="py-1.5 px-2 font-bold text-slate-900">${r.name}</td>
                    <td class="py-1.5 px-2 text-center font-extrabold text-blue-700">${r.qty}</td>
                    <td class="py-1.5 px-2 text-right font-semibold whitespace-nowrap">${formatDots(r.importPrice)}</td>
                    <td class="py-1.5 px-2 text-right font-extrabold text-slate-900 whitespace-nowrap">${formatDots(r.importPrice * r.qty)}</td>
                    <td class="py-1.5 px-2 text-center whitespace-nowrap">${r.suppWarrantyMonths}T</td>
                    <td class="py-1.5 px-2 text-center whitespace-nowrap">
                        <button type="button" onclick="editItemDraftRow(${i})" title="Nạp lại vào form để sửa" class="px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold mr-1"><i class="fa-solid fa-pen"></i></button>
                        <button type="button" onclick="removeItemDraftRow(${i})" title="Xóa dòng này khỏi phiếu nháp" class="px-1.5 py-0.5 rounded bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold"><i class="fa-solid fa-trash-can"></i></button>
                    </td>
                </tr>
            `).join('');
        }

        function commitItemDraftQueue() {
            if (itemDraftQueue.length === 0) {
                showToast('Chưa có sản phẩm nào trong phiếu đang soạn!', 'warning');
                return;
            }
            const supplierId = document.getElementById('item-supplier-select').value || null;
            const importDate = document.getElementById('item-import-date').value || getTodayStr();
            const supplierInvoiceDate = document.getElementById('item-supp-invoice-date')?.value || importDate;
            const importBatchCode = (document.getElementById('item-import-batch-code')?.value || '').trim() || generateImportBatchCode(supplierInvoiceDate);
            const paidStatusMode = document.getElementById('item-import-paid-status').value;
            const importPayMethod = document.getElementById('item-import-pay-method')?.value || 'Chuyển khoản NH';
            const importPayNote = (document.getElementById('item-import-pay-note')?.value || '').trim();

            const grandTotal = itemDraftQueue.reduce((s, x) => s + (Number(x.importPrice) || 0) * (Number(x.qty) || 1), 0);
            let totalPaidBudget = 0;
            if (paidStatusMode === 'PAID') totalPaidBudget = grandTotal;
            else if (paidStatusMode === 'UNPAID') totalPaidBudget = 0;
            else totalPaidBudget = Math.min(grandTotal, Math.max(0, parseMoney(document.getElementById('item-import-paid-amount')?.value)));

            const stamp = Date.now().toString().slice(-4);
            let seq = 1;
            let remainingPaid = totalPaidBudget;
            const allocations = [];
            let createdCount = 0;

            itemDraftQueue.forEach(r => {
                const qty = Math.max(1, Number(r.qty) || 1);
                const snList = (r.serial || '').split(',').map(s => s.trim()).filter(Boolean);
                for (let q = 0; q < qty; q++) {
                    const unitCost = Math.max(0, Number(r.importPrice) || 0);
                    const unitPaid = Math.min(unitCost, remainingPaid);
                    remainingPaid = Math.max(0, remainingPaid - unitPaid);
                    const newId = `SP-${stamp}-${String(seq++).padStart(2, '0')}`;
                    appState.items.unshift({
                        id: newId,
                        category: r.category,
                        name: r.name,
                        serial: snList[q] || '',
                        condition: r.condition || 'New Seal 100%',
                        importDate,
                        supplierInvoiceDate,
                        importBatchCode,
                        cpu: r.cpu || '',
                        ram: r.ram || '',
                        ssd: r.ssd || '',
                        gpu: r.gpu || '',
                        screen: r.screen || '',
                        specsText: r.specsText || '',
                        imageUrl: r.imageUrl || `https://placehold.co/240x180/f1f5f9/334155?text=${encodeURIComponent(r.name.slice(0, 16))}`,
                        supplierId,
                        importPrice: unitCost,
                        sellPrice: Math.max(0, Number(r.sellPrice) || 0),
                        importPaidAmount: unitPaid,
                        importPaid: (unitCost - unitPaid) <= 0,
                        importPayMethod,
                        importPayNote,
                        suppWarrantyMonths: Number(r.suppWarrantyMonths) || 0,
                        custWarrantyMonths: Number(r.custWarrantyMonths) || 0,
                        status: 'AVAILABLE',
                        customerId: null,
                        orderId: null,
                        soldDate: null,
                        upgrades: []
                    });
                    if (unitPaid > 0) allocations.push({ itemId: newId, amount: unitPaid });
                    createdCount++;
                }
            });

            const actualPaid = totalPaidBudget - remainingPaid;
            if (actualPaid > 0 && supplierId) {
                if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
                appState.supplierPayments.unshift({
                    id: generateUniqueId('TTNCC', appState.supplierPayments),
                    date: supplierInvoiceDate,
                    supplierId,
                    amount: actualPaid,
                    method: importPayMethod,
                    mode: 'DRAFT_BATCH_COMMIT',
                    batchCodes: [importBatchCode],
                    allocations,
                    note: importPayNote || `${importPayMethod} — Nhập phiếu ${importBatchCode} (${createdCount} SP)`
                });
            }

            const modelCount = itemDraftQueue.length;
            clearItemDraftQueue();
            saveState();
            renderInventory();
            renderSuppliersTable();
            renderDashboard();
            closeModal('modal-item');
            showToast(`Đã chốt & nhập kho phiếu ${importBatchCode}: ${modelCount} mã (${createdCount} SP) • Tổng ${formatVND(grandTotal)}!`);
        }

        function saveInventoryItem(keepOpenForSameInvoice = false) {
            const editId = document.getElementById('item-edit-id').value;
            if (!editId && !keepOpenForSameInvoice && Array.isArray(itemDraftQueue) && itemDraftQueue.length > 0) {
                commitItemDraftQueue();
                return;
            }
            const category = document.getElementById('item-category').value;
            const name = (document.getElementById('item-name').value || '').trim();
            if (!name) {
                showToast('Vui lòng nhập tên sản phẩm / linh kiện!', 'error');
                return;
            }
            const serial = (document.getElementById('item-serial').value || '').trim();
            const condition = document.getElementById('item-condition').value;
            const importDate = document.getElementById('item-import-date').value || getTodayStr();
            const supplierInvoiceDate = document.getElementById('item-supp-invoice-date')?.value || importDate;
            const rawBatchCode = (document.getElementById('item-import-batch-code')?.value || '').trim();
            const existingItemForBatch = editId ? appState.items.find(i => i.id === editId) : null;
            const importBatchCode = rawBatchCode || (existingItemForBatch && existingItemForBatch.importBatchCode) || generateImportBatchCode(supplierInvoiceDate);
            const cpu = (document.getElementById('item-cpu').value || '').trim();
            const ram = (document.getElementById('item-ram').value || '').trim();
            const ssd = (document.getElementById('item-ssd').value || '').trim();
            const gpu = (document.getElementById('item-gpu').value || '').trim();
            const screen = (document.getElementById('item-screen')?.value || '').trim();
            const specsText = (document.getElementById('item-single-spec').value || '').trim();
            const imageUrl = (document.getElementById('item-image-url').value || '').trim() || `https://placehold.co/240x180/f1f5f9/334155?text=${encodeURIComponent(name.slice(0, 16))}`;
            const supplierId = document.getElementById('item-supplier-select').value || null;
            const importPrice = Math.max(0, parseMoney(document.getElementById('item-import-price').value));
            const sellPrice = Math.max(0, parseMoney(document.getElementById('item-sell-price').value));
            const suppWarrantyMonths = Number(document.getElementById('item-supp-warranty').value) || 0;
            const custWarrantyMonths = Number(document.getElementById('item-cust-warranty').value) || 0;
            const sku = (document.getElementById('item-sku')?.value || '').trim().toUpperCase();
            const barcode = (document.getElementById('item-barcode')?.value || '').trim();
            const dealerPrice = Math.max(0, parseMoney(document.getElementById('item-dealer-price')?.value));
            const minStock = Math.max(0, parseInt(document.getElementById('item-min-stock')?.value, 10) || 0);
            const paidStatusMode = document.getElementById('item-import-paid-status').value;
            const importPayMethod = document.getElementById('item-import-pay-method')?.value || 'Chuyển khoản NH';
            const importPayNote = (document.getElementById('item-import-pay-note')?.value || '').trim();

            let targetItemId = editId;

            if (editId) {
                const idx = appState.items.findIndex(i => i.id === editId);
                if (idx !== -1) {
                    const prevItem = appState.items[idx];
                    const finalImportPrice = isMaskedMode() ? (Number(prevItem.importPrice) || 0) : importPrice;
                    const prevPaidAmt = getItemImportPaidAmount(prevItem);
                    const prevImportPrice = Math.max(0, Number(prevItem.importPrice) || 0);
                    let newPaidAmt = 0;
                    if (paidStatusMode === 'PAID') {
                        // Khi chỉ sửa tăng giá nhập của phiếu đã trả đủ trước đó, giữ nguyên số tiền thực tế đã trả để phần chênh tự ghi nhận vào Còn nợ
                        newPaidAmt = (finalImportPrice > prevImportPrice && prevPaidAmt > 0)
                            ? prevPaidAmt
                            : finalImportPrice;
                    } else if (paidStatusMode === 'UNPAID') {
                        newPaidAmt = 0;
                    } else {
                        newPaidAmt = Math.min(finalImportPrice, Math.max(0, parseMoney(document.getElementById('item-import-paid-amount')?.value)));
                    }

                    const importPaid = (finalImportPrice - newPaidAmt) <= 0;
                    appState.items[idx] = {
                        ...prevItem,
                        category, name, serial, condition, importDate, supplierInvoiceDate, importBatchCode,
                        cpu, ram, ssd, gpu, screen, specsText, imageUrl, supplierId,
                        importPrice: finalImportPrice,
                        importPaidAmount: newPaidAmt,
                        importPaid,
                        importPayMethod,
                        importPayNote,
                        sellPrice, suppWarrantyMonths, custWarrantyMonths,
                        sku, barcode, dealerPrice, minStock
                    };

                    // Đã tắt tự động sinh dòng ITEM_EDIT_PREPAID khi chỉ sửa thông tin SP trong Kho (tránh nhầm lịch sử công nợ NCC).
                }
                if (Array.isArray(window._editingLotUnitIds) && window._editingLotUnitIds.length > 1) {
                    const lotIds = [...window._editingLotUnitIds];
                    const lotSet = new Set(lotIds);
                    const updatedTemplate = appState.items[idx];
                    const targetQty = getModalItemQty();
                    const currentQty = lotIds.length;

                    // 1. Đồng bộ thuộc tính chung cho toàn bộ các đơn vị đang có trong lô
                    appState.items.forEach((item, iPos) => {
                        if (lotSet.has(item.id) && item.id !== editId) {
                            appState.items[iPos] = {
                                ...item,
                                category: updatedTemplate.category,
                                name: updatedTemplate.name,
                                condition: updatedTemplate.condition,
                                importDate: updatedTemplate.importDate,
                                supplierInvoiceDate: updatedTemplate.supplierInvoiceDate,
                                importBatchCode: updatedTemplate.importBatchCode,
                                cpu: updatedTemplate.cpu,
                                ram: updatedTemplate.ram,
                                ssd: updatedTemplate.ssd,
                                gpu: updatedTemplate.gpu,
                                specsText: updatedTemplate.specsText,
                                imageUrl: updatedTemplate.imageUrl,
                                supplierId: updatedTemplate.supplierId,
                                importPrice: updatedTemplate.importPrice,
                                importPayMethod: updatedTemplate.importPayMethod,
                                importPayNote: updatedTemplate.importPayNote,
                                sellPrice: updatedTemplate.sellPrice,
                                suppWarrantyMonths: updatedTemplate.suppWarrantyMonths,
                                custWarrantyMonths: updatedTemplate.custWarrantyMonths
                            };
                        }
                    });

                    // 2. Điều chỉnh tăng / giảm số lượng của lô theo `targetQty`
                    let finalLotIds = [...lotIds];
                    if (targetQty > currentQty) {
                        const addNeed = targetQty - currentQty;
                        const tsAdd = Date.now().toString().slice(-6);
                        for (let a = 0; a < addNeed; a++) {
                            const extraId = `SP-${tsAdd}-${currentQty + a + 1}`;
                            appState.items.unshift({
                                ...updatedTemplate,
                                id: extraId,
                                serial: '',
                                status: 'AVAILABLE',
                                customerId: null,
                                orderId: null,
                                soldDate: null,
                                upgrades: []
                            });
                            finalLotIds.push(extraId);
                        }
                    } else if (targetQty < currentQty) {
                        const removeNeed = currentQty - targetQty;
                        const removableIds = appState.items
                            .filter(it => lotSet.has(it.id) && it.status === 'AVAILABLE')
                            .map(it => it.id);
                        if (removableIds.length < removeNeed) {
                            showToast(`Chỉ có thể giảm tối đa ${removableIds.length} SP đang sẵn bán (các SP còn lại đã xuất bán)!`, 'warning');
                        }
                        const toRemoveSet = new Set(removableIds.slice(0, removeNeed));
                        appState.items = appState.items.filter(it => !toRemoveSet.has(it.id));
                        finalLotIds = finalLotIds.filter(uid => !toRemoveSet.has(uid));
                    }

                    // 3. Phân bổ lại số tiền đã thanh toán trên toàn bộ lô sau khi đổi số lượng
                    const finalCount = finalLotIds.length;
                    const unitCostFinal = updatedTemplate.importPrice;
                    const totalLotCostFinal = unitCostFinal * finalCount;
                    let totalLotPaidFinal = 0;
                    if (paidStatusMode === 'PAID') totalLotPaidFinal = totalLotCostFinal;
                    else if (paidStatusMode === 'UNPAID') totalLotPaidFinal = 0;
                    else totalLotPaidFinal = Math.min(totalLotCostFinal, Math.max(0, parseMoney(document.getElementById('item-import-paid-amount')?.value)));

                    let remLotPaid = totalLotPaidFinal;
                    const finalSet = new Set(finalLotIds);
                    appState.items.forEach((item, iPos) => {
                        if (finalSet.has(item.id)) {
                            const uPaid = Math.min(unitCostFinal, Math.max(0, remLotPaid));
                            remLotPaid = Math.max(0, remLotPaid - uPaid);
                            appState.items[iPos].importPaidAmount = uPaid;
                            appState.items[iPos].importPaid = (unitCostFinal - uPaid) <= 0;
                        }
                    });

                    window._editingLotUnitIds = null;
                    appendAuditLog('Sửa lô hàng', `${name} (SL: ${finalCount})`, `Điều chỉnh từ ${currentQty} → ${finalCount} SP • Đơn giá: ${formatVND(unitCostFinal)}`);
                    showToast(`Đã cập nhật cả lô "${name}" thành ${finalCount} SP & đồng bộ công nợ!`);
                } else {
                    window._editingLotUnitIds = null;
                    showToast('Đã cập nhật thông tin sản phẩm & đồng bộ sổ công nợ!');
                }
            } else {
                const qty = getModalItemQty();
                const totalLotCost = importPrice * qty;
                let totalInitPaidAmt = 0;
                if (paidStatusMode === 'PAID') totalInitPaidAmt = totalLotCost;
                else if (paidStatusMode === 'UNPAID') totalInitPaidAmt = 0;
                else totalInitPaidAmt = Math.min(totalLotCost, Math.max(0, parseMoney(document.getElementById('item-import-paid-amount')?.value)));

                // Hỗ trợ nhập danh sách nhiều Serial cách nhau bởi dấu phẩy hoặc chấm phẩy khi nhập lô nhiều chiếc
                const serialList = serial
                    ? serial.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean)
                    : [];

                const baseTs = Date.now().toString().slice(-6);
                const createdAllocations = [];
                let remPaidPool = totalInitPaidAmt;

                for (let k = 0; k < qty; k++) {
                    const unitId = qty === 1 ? `SP-${baseTs}` : `SP-${baseTs}-${k + 1}`;
                    if (k === 0) targetItemId = unitId;
                    const unitSerial = serialList[k] || (qty === 1 ? serial : '');
                    const unitPaid = (k === qty - 1)
                        ? Math.min(importPrice, Math.max(0, remPaidPool))
                        : Math.min(importPrice, Math.floor(totalInitPaidAmt / qty));
                    remPaidPool = Math.max(0, remPaidPool - unitPaid);

                    if (unitPaid > 0) {
                        createdAllocations.push({ itemId: unitId, amount: unitPaid });
                    }

                    appState.items.unshift({
                        id: unitId,
                        category,
                        name,
                        serial: unitSerial,
                        condition,
                        importDate,
                        importTime: new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
                        supplierInvoiceDate,
                        importBatchCode,
                        cpu,
                        ram,
                        ssd,
                        gpu,
                        screen,
                        specsText,
                        imageUrl,
                        supplierId,
                        importPrice,
                        importPaidAmount: unitPaid,
                        importPaid: (importPrice - unitPaid) <= 0,
                        importPayMethod,
                        importPayNote,
                        sellPrice,
                        suppWarrantyMonths,
                        custWarrantyMonths,
                        sku,
                        barcode,
                        dealerPrice,
                        minStock,
                        status: 'AVAILABLE',
                        customerId: null,
                        orderId: null,
                        soldDate: null,
                        upgrades: []
                    });
                }

                if (totalInitPaidAmt > 0 && supplierId) {
                    if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
                    appState.supplierPayments.unshift({
                        id: generateUniqueId('TTNCC', appState.supplierPayments),
                        date: supplierInvoiceDate,
                        supplierId,
                        amount: totalInitPaidAmt,
                        method: importPayMethod,
                        mode: 'PREPAID_ON_IMPORT',
                        batchCodes: [importBatchCode],
                        allocations: createdAllocations,
                        note: importPayNote || `${importPayMethod} — Trả trước khi nhập ${qty} × "${name}" (${importBatchCode})`
                    });
                }
                appendAuditLog('Nhập kho thủ công', `${name} (SL: ${qty})`, `Đơn giá: ${formatVND(importPrice)} • Tổng: ${formatVND(totalLotCost)} • Phiếu: ${importBatchCode}`);
                showToast(qty > 1 ? `Đã nhập kho ${qty} chiếc "${name}" (Tổng ${formatVND(totalLotCost)})!` : `Đã nhập kho "${name}"!`);
            }

            if (!editId && window.LCLAutoDraft) window.LCLAutoDraft.clear('NEW_ITEM_IMPORT');
            if ((sku || barcode || dealerPrice > 0 || minStock > 0) && typeof upsertSkuCatalogEntry === 'function') {
                upsertSkuCatalogEntry({ sku, barcode, name, category, sellPrice, dealerPrice, minStock, suppWarrantyMonths, custWarrantyMonths });
            }
            saveState();
            if (keepOpenForSameInvoice) {
                const batchCodeEl = document.getElementById('item-import-batch-code');
                if (batchCodeEl && !batchCodeEl.value.trim()) batchCodeEl.value = importBatchCode;
                document.getElementById('item-edit-id').value = '';
                document.getElementById('item-name').value = '';
                document.getElementById('item-qty').value = '1';
                document.getElementById('item-serial').value = '';
                document.getElementById('item-import-price').value = '0';
                document.getElementById('item-sell-price').value = '0';
                document.getElementById('item-cpu').value = '';
                document.getElementById('item-ram').value = '';
                document.getElementById('item-ssd').value = '';
                document.getElementById('item-gpu').value = '';
                document.getElementById('item-screen').value = '';
                document.getElementById('item-single-spec').value = '';
                document.getElementById('item-image-url').value = '';
                previewItemImageUrl('');
                updateItemPriceWords();
                syncItemImportDebtPreview();
                document.getElementById('item-name').focus();
                showToast(`Đã lưu SP vào phiếu ${importBatchCode}! Tiếp tục nhập SP tiếp theo cùng hóa đơn.`);
            } else {
                closeModal('modal-item');
            }
            renderInventory();
            renderSuppliersTable();
            renderCustomersTable();
            renderDashboard();
            refreshOpenStackedModalsAfterItemChange(targetItemId);
        }

        function openUpgradeModal(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            document.getElementById('upg-item-id').value = it.id;
            document.getElementById('upg-item-name').textContent = `${it.name} (${formatSerialDisplay(it)})`;
            document.getElementById('upg-desc').value = '';
            document.getElementById('upg-cost').value = '0';
            document.getElementById('upg-new-sell').value = formatDots(it.sellPrice);
            openModal('modal-upgrade');
        }

        function saveItemUpgrade() {
            const id = document.getElementById('upg-item-id').value;
            const it = appState.items.find(i => i.id === id);
            if (!it) return;
            const desc = (document.getElementById('upg-desc').value || '').trim();
            if (!desc) {
                showToast('Vui lòng nhập nội dung nâng cấp!', 'error');
                return;
            }
            const cost = parseMoney(document.getElementById('upg-cost').value);
            const newSell = parseMoney(document.getElementById('upg-new-sell').value);
            if (!Array.isArray(it.upgrades)) it.upgrades = [];
            it.upgrades.push({ date: getTodayStr(), desc, cost });
            if (newSell > 0) it.sellPrice = newSell;
            if (it.specsText) it.specsText += ` • ${desc}`;
            else it.gpu = it.gpu ? `${it.gpu} (${desc})` : desc;
            saveState();
            closeModal('modal-upgrade');
            renderInventory();
            showToast('Đã lưu lịch sử nâng cấp & giá mới!');
        }

