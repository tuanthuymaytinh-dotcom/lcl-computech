/* ==================== 06-buildpc-quotes.js ==================== */
/* Build PC configurator & Quote builder */
        // ==================== BUILD PC (CHỐT SANG MÀN HÌNH BÁN HÀNG ĐỂ CHỈNH SỬA TỪNG MÓN / KHÁCH HÀNG) ====================
        function renderBuildPcInventoryList() {
            const custSel = document.getElementById('build-pc-customer');
            if (custSel) {
                const buyers = [...appState.customers];
                custSel.innerHTML = buyers.map(c => `<option value="${c.id}">${c.name}${c.role === 'SUPPLIER' ? ' [NCC]' : c.role === 'BOTH' ? ' [KH & NCC]' : ''}</option>`).join('');
            }
            const q = (document.getElementById('build-pc-search')?.value || '').trim().toLowerCase();
            const cond = document.getElementById('build-pc-cond-filter')?.value || 'ALL';

            const avail = appState.items.filter(it => {
                if (it.status !== 'AVAILABLE') return false;
                if (buildPcCart.some(c => c.itemId === it.id)) return false;
                const isNew = (it.condition || '').toLowerCase().includes('new');
                if (cond === 'NEW' && !isNew) return false;
                if (cond === 'USED' && isNew) return false;
                if (q && !`${it.name} ${it.category} ${it.serial} ${getItemFullSpecs(it)}`.toLowerCase().includes(q)) return false;
                return true;
            });

            const bpcGroupMap = new Map();
            avail.forEach(it => {
                const k = `${(it.name || '').trim().toLowerCase()}__${Number(it.sellPrice) || 0}__${(it.condition || '').toLowerCase().includes('new') ? 'NEW' : 'USED'}`;
                if (!bpcGroupMap.has(k)) bpcGroupMap.set(k, { sample: it, count: 0 });
                bpcGroupMap.get(k).count += 1;
            });
            const bpcGroups = Array.from(bpcGroupMap.values());

            const box = document.getElementById('build-pc-available-list');
            if (!box) return;
            box.innerHTML = bpcGroups.length === 0
                ? `<div class="py-6 text-center text-slate-400">Không tìm thấy linh kiện phù hợp.</div>`
                : bpcGroups.map(g => {
                    const it = g.sample;
                    const isNew = (it.condition || '').toLowerCase().includes('new');
                    return `
                        <div onclick="addItemToBuildPc('${it.id}')" class="p-2.5 rounded-xl border border-slate-200 hover:border-amber-500 hover:bg-amber-50/40 flex items-center justify-between gap-2 cursor-pointer">
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold ${isNew ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}">${isNew ? 'MỚI' : 'CŨ'}</span>
                                    <span class="font-bold text-slate-900 truncate">${it.name}</span>
                                </div>
                                <div class="text-[10px] text-slate-500">${it.category} • ${formatVND(it.sellPrice)}</div>
                            </div>
                            <span class="px-2.5 py-1 rounded-lg bg-slate-900 text-white font-bold text-[10px] shrink-0">+ Lắp</span>
                        </div>
                    `;
                }).join('');
        }

        function addItemToBuildPc(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it || it.status !== 'AVAILABLE') {
                showToast('Sản phẩm này hiện không còn sẵn trong kho!', 'error');
                return;
            }
            if (buildPcCart.some(c => c.itemId === itemId)) return;
            const isNew = (it.condition || '').toLowerCase().includes('new');
            buildPcCart.push({
                itemId: it.id,
                name: it.name,
                serial: it.serial,
                imageUrl: it.imageUrl,
                isNew,
                price: Number(it.sellPrice) || 0,
                warrantyMonths: isNew ? 24 : 6,
                note: isNew ? 'Mới 100%' : (it.condition || 'Like New / Cũ')
            });
            renderBuildPcInventoryList();
            renderBuildPcCart();
        }

        function updateBuildPcItemField(idx, field, val) {
            if (!buildPcCart[idx]) return;
            if (field === 'isNew') {
                buildPcCart[idx].isNew = val === 'NEW';
                buildPcCart[idx].warrantyMonths = buildPcCart[idx].isNew ? 24 : 6;
                renderBuildPcCart();
                return;
            }
            if (field === 'price') buildPcCart[idx].price = parseMoney(val);
            else if (field === 'warrantyMonths') buildPcCart[idx].warrantyMonths = Number(val) || 0;
            else if (field === 'note') buildPcCart[idx].note = val;
            const total = buildPcCart.reduce((s, c) => s + (Number(c.price) || 0), 0);
            document.getElementById('build-pc-total-text').textContent = formatVND(total);
        }

        function removeBuildPcItem(idx) {
            const item = buildPcCart[idx];
            if (!item) return;
            openDeleteConfirmModal(
                'Gỡ Linh Kiện Khỏi Bộ PC?',
                `Bạn muốn gỡ <strong>${item.name}</strong> khỏi cấu hình bộ PC đang dựng?`,
                () => {
                    buildPcCart.splice(idx, 1);
                    renderBuildPcInventoryList();
                    renderBuildPcCart();
                }
            );
        }

        function clearBuildPcCart() {
            if (buildPcCart.length === 0) return;
            openDeleteConfirmModal(
                'Làm Mới Toàn Bộ Cấu Hình PC?',
                `Bạn có chắc muốn xóa toàn bộ <strong>${buildPcCart.length} linh kiện</strong> đang chọn trong cấu hình bộ PC này không?`,
                () => {
                    buildPcCart = [];
                    renderBuildPcInventoryList();
                    renderBuildPcCart();
                    showToast('Đã làm mới cấu hình bộ PC!');
                }
            );
        }

        function renderBuildPcCart() {
            const box = document.getElementById('build-pc-cart-list');
            if (!box) return;
            box.innerHTML = buildPcCart.length === 0
                ? `<div class="py-8 text-center text-slate-400 border border-dashed border-slate-200 rounded-xl">Click vào từng linh kiện Mới / Cũ bên trái để lắp ráp thành bộ PC hoàn chỉnh.</div>`
                : buildPcCart.map((c, idx) => `
                    <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div class="flex items-center justify-between gap-2">
                            <div class="font-bold text-slate-900 truncate">${idx + 1}. ${c.name}</div>
                            <button onclick="removeBuildPcItem(${idx})" class="text-rose-600 font-bold"><i class="fa-solid fa-trash-can"></i></button>
                        </div>
                        <div class="grid grid-cols-12 gap-1.5">
                            <div class="col-span-3">
                                <select onchange="updateBuildPcItemField(${idx}, 'isNew', this.value)" class="w-full px-1.5 py-1 rounded-lg border border-slate-300 bg-white font-bold text-[10px]">
                                    <option value="NEW" ${c.isNew ? 'selected' : ''}>MỚI 100%</option>
                                    <option value="USED" ${!c.isNew ? 'selected' : ''}>HÀNG CŨ</option>
                                </select>
                            </div>
                            <div class="col-span-3">
                                <input type="text" value="${formatDots(c.price)}" oninput="formatMoneyInput(this); updateBuildPcItemField(${idx}, 'price', this.value)" class="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-bold text-red-600">
                            </div>
                            <div class="col-span-2">
                                <input type="number" value="${c.warrantyMonths}" onchange="updateBuildPcItemField(${idx}, 'warrantyMonths', this.value)" class="w-full px-1.5 py-1 rounded-lg border border-slate-300 bg-white font-bold">
                            </div>
                            <div class="col-span-4">
                                <input type="text" value="${c.note}" oninput="updateBuildPcItemField(${idx}, 'note', this.value)" placeholder="Ghi chú linh kiện..." class="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white">
                            </div>
                        </div>
                    </div>
                `).join('');
            const total = buildPcCart.reduce((s, c) => s + (Number(c.price) || 0), 0);
            document.getElementById('build-pc-total-text').textContent = formatVND(total);
        }

        function addPlannedItemToBuildPc() {
            const nameEl = document.getElementById('bpc-planned-name');
            const priceEl = document.getElementById('bpc-planned-price');
            const bhEl = document.getElementById('bpc-planned-bh');
            const noteEl = document.getElementById('bpc-planned-note');
            const name = (nameEl?.value || '').trim();
            if (!name) {
                showToast('Vui lòng nhập tên linh kiện dự kiến!', 'error');
                nameEl?.focus();
                return;
            }
            const price = parseMoney(priceEl?.value || '0');
            const warrantyMonths = Math.max(0, Number(bhEl?.value) || 36);
            const note = (noteEl?.value || '').trim() || 'Linh kiện dự kiến (Đặt NCC khi chốt đơn)';
            buildPcCart.push({
                itemId: '',
                isPlanned: true,
                name,
                serial: '',
                imageUrl: 'https://placehold.co/80x60/fef3c7/92400e?text=DU+KIEN',
                isNew: true,
                price,
                warrantyMonths,
                note
            });
            if (nameEl) nameEl.value = '';
            if (priceEl) priceEl.value = '';
            if (noteEl) noteEl.value = '';
            renderBuildPcCart();
            showToast('Đã thêm linh kiện dự kiến vào cấu hình PC!');
        }

        function getSelectedBuildPcDisplayMode() {
            const checked = document.querySelector('input[name="bpc-display-mode"]:checked');
            return checked ? checked.value : 'COMBO';
        }

        function exportBuildPcToQuote() {
            if (buildPcCart.length === 0) {
                showToast('Chưa có linh kiện nào trong cấu hình PC!', 'error');
                return;
            }
            const pcName = (document.getElementById('build-pc-name')?.value || 'Bộ PC LCL Custom').trim();
            const mode = getSelectedBuildPcDisplayMode();

            if (mode === 'COMBO') {
                const comboTotal = buildPcCart.reduce((s, c) => s + (Number(c.price) || 0), 0);
                const maxBh = Math.max(...buildPcCart.map(c => Number(c.warrantyMonths) || 12));
                const firstImg = buildPcCart.find(c => c.imageUrl)?.imageUrl || 'https://placehold.co/80x60/eff6ff/1d4ed8?text=PC+COMBO';
                const shortSpecs = buildPcCart.map(c => c.name).join(' / ');
                quoteRows = [{
                    itemId: '',
                    imageUrl: firstImg,
                    name: `${pcName} (${shortSpecs})`,
                    qty: 1,
                    price: comboTotal,
                    warranty: `${maxBh} Tháng`,
                    note: 'Trọn bộ PC lắp ráp hoàn chỉnh & cài sẵn phần mềm'
                }];
            } else {
                quoteRows = buildPcCart.map(c => ({
                    itemId: c.itemId || '',
                    imageUrl: c.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL',
                    name: `${c.isPlanned ? '[DỰ KIẾN] ' : `[${c.isNew ? 'MỚI' : 'CŨ'}] `}${c.name}`,
                    qty: 1,
                    price: c.price,
                    warranty: `${c.warrantyMonths} Tháng`,
                    note: c.note || pcName
                }));
            }
            closeModal('modal-build-pc');
            switchTab('quotes');
            renderQuoteRows();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('BUILD_PC_DRAFT');
            showToast(mode === 'COMBO'
                ? 'Đã tạo báo giá gộp 1 dòng cho cả Bộ PC trọn gói!'
                : 'Đã chuyển cấu hình chi tiết từng linh kiện sang Bảng Báo Giá!');
        }

        // Chuyển bộ PC lắp ráp sang màn hình Bán Hàng (Hỗ trợ cả chế độ Gộp 1 Bộ PC trọn gói lẫn Liệt kê từng linh kiện, vẫn trừ đủ tồn kho & tính đúng giá vốn kế toán)
        function checkoutBuildPcOrder() {
            if (buildPcCart.length === 0) {
                showToast('Chưa có linh kiện nào trong cấu hình PC!', 'error');
                return;
            }
            const pcName = (document.getElementById('build-pc-name')?.value || 'Bộ PC LCL Custom').trim();
            const customerId = document.getElementById('build-pc-customer')?.value;
            const mode = getSelectedBuildPcDisplayMode();

            const plannedItems = buildPcCart.filter(c => c.isPlanned || !c.itemId);
            if (plannedItems.length > 0) {
                showToast(`Có ${plannedItems.length} linh kiện dự kiến chưa nhập kho! Hãy bấm "Xuất Sang Báo Giá" hoặc nhập kho NCC trước khi xuất đơn.`, 'warning');
                return;
            }

            const comboGroupId = (mode === 'COMBO') ? ('COMBO-' + Date.now().toString().slice(-5)) : '';
            const comboSummary = buildPcCart.map(c => c.name).join(' / ');

            buildPcCart.forEach(c => {
                if (!salesCart.some(s => s.itemId === c.itemId)) {
                    salesCart.push({
                        itemId: c.itemId,
                        name: `[${c.isNew ? 'MỚI' : 'CŨ'}] ${c.name}`,
                        serial: c.serial,
                        qty: 1,
                        maxQty: 1,
                        price: c.price,
                        warrantyMonths: c.warrantyMonths,
                        note: mode === 'COMBO' ? `Thuộc bộ: ${pcName}` : `${pcName}${c.note ? ' • ' + c.note : ''}`,
                        showNote: false,
                        comboGroupId,
                        comboTitle: pcName,
                        comboSummary
                    });
                }
            });

            buildPcCart = [];
            closeModal('modal-build-pc');
            switchTab('sales');
            if (customerId) {
                selectSaleCustomer(customerId);
            }
            const noteInp = document.getElementById('sale-note-input');
            if (noteInp && !noteInp.value) noteInp.value = `Lắp ráp trọn bộ: ${pcName}`;
            renderSalesTab();
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('BUILD_PC_DRAFT');
            showToast(mode === 'COMBO'
                ? `Đã chuyển "${pcName}" sang Bán Hàng ở chế độ Gộp Bộ PC (Phiếu xuất chỉ hiện 1 dòng tổng bộ PC, hệ thống vẫn tự trừ kho & tính giá vốn từng linh kiện)!`
                : 'Đã chuyển bộ PC sang màn hình Bán Hàng!');
        }

        // ==================== QUOTES (TÌM KIẾM TỪ KHO, THÊM MỚI TẠI CHỖ, THỨ TỰ CỘT & CỘT HÌNH ẢNH SP) ====================
        function renderQuotesTab() {
            if (quoteRows.length === 0) {
                quoteRows = [{
                    itemId: '',
                    imageUrl: 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP',
                    name: '',
                    qty: 1,
                    price: 0,
                    warranty: '12 Tháng',
                    note: ''
                }];
            }
            renderQuoteRows();
            renderSavedQuotesList();
        }

        function addQuoteRow() {
            quoteRows.push({ itemId: '', imageUrl: 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP', name: '', qty: 1, price: 0, warranty: '12 Tháng', note: '' });
            renderQuoteRows();
        }

        function handleQuoteProductSearch(idx, val) {
            if (!quoteRows[idx]) return;
            quoteRows[idx].name = val;
            const sugBox = document.getElementById(`quote-sug-${idx}`);
            if (!sugBox) return;

            const q = String(val || '').trim().toLowerCase();
            // Gom nhóm sản phẩm trong kho theo tên
            const map = new Map();
            appState.items.forEach(it => {
                if (!q || it.name.toLowerCase().includes(q) || (it.serial || '').toLowerCase().includes(q) || getItemFullSpecs(it).toLowerCase().includes(q)) {
                    const k = it.name.toLowerCase();
                    if (!map.has(k)) map.set(k, { item: it, avail: 0 });
                    if (it.status === 'AVAILABLE') map.get(k).avail++;
                }
            });

            const matches = Array.from(map.values()).slice(0, 6);
            let html = matches.map(m => `
                <div onclick="selectInventoryItemForQuote(${idx}, '${m.item.id}')" class="p-2 hover:bg-blue-50 cursor-pointer flex items-center justify-between gap-2">
                    <div class="flex items-center gap-2 min-w-0">
                        <img src="${m.item.imageUrl || 'https://placehold.co/60x45/f1f5f9/64748b?text=SP'}" class="w-8 h-6 rounded object-cover border border-slate-200 shrink-0">
                        <div class="min-w-0">
                            <div class="font-bold text-slate-900 truncate">${m.item.name}</div>
                            <div class="text-[10px] text-slate-500 truncate">${getItemFullSpecs(m.item)} • Tồn kho: ${m.avail} SP</div>
                        </div>
                    </div>
                    <span class="font-extrabold text-red-600 shrink-0">${formatVND(m.item.sellPrice)}</span>
                </div>
            `).join('');

            html += `
                <div onclick="quoteRows[${idx}].itemId=''; document.getElementById('quote-sug-${idx}').classList.add('hidden');" class="p-2 bg-emerald-50 hover:bg-emerald-100 cursor-pointer text-emerald-900 font-extrabold flex items-center gap-1.5">
                    <i class="fa-solid fa-check-circle text-emerald-600"></i> Dùng tên giả định "${val || 'thiết bị mới'}" để báo giá (Chưa cần có trong kho)
                </div>
            `;

            sugBox.innerHTML = html;
            sugBox.classList.remove('hidden');
        }

        function selectInventoryItemForQuote(idx, itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it || !quoteRows[idx]) return;
            const specs = getItemFullSpecs(it);
            quoteRows[idx].itemId = it.id;
            quoteRows[idx].imageUrl = it.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP';
            quoteRows[idx].name = specs ? `${it.name} (${specs})` : it.name;
            quoteRows[idx].price = Number(it.sellPrice) || 0;
            quoteRows[idx].warranty = `${it.custWarrantyMonths || 12} Tháng`;
            renderQuoteRows();
        }

        function updateQuoteRow(idx, field, val) {
            if (!quoteRows[idx]) return;
            if (field === 'qty') quoteRows[idx].qty = Math.max(1, Number(val) || 1);
            else if (field === 'price') quoteRows[idx].price = parseMoney(val);
            else quoteRows[idx][field] = val;
            recalcQuoteTotal();
            const lineEl = document.getElementById(`quote-line-total-${idx}`);
            if (lineEl) lineEl.textContent = formatDots((Number(quoteRows[idx].qty) || 1) * (Number(quoteRows[idx].price) || 0));
        }

        function removeQuoteRow(idx) {
            openDeleteConfirmModal(
                'Xóa Dòng Báo Giá?',
                `Bạn muốn xóa dòng <strong>${quoteRows[idx]?.name || 'trống'}</strong> khỏi bảng báo giá?`,
                () => {
                    quoteRows.splice(idx, 1);
                    renderQuoteRows();
                }
            );
        }

        function renderQuoteRows() {
            const box = document.getElementById('quote-rows-container');
            if (!box) return;
            box.innerHTML = quoteRows.map((r, idx) => {
                const lineTotal = (Number(r.qty) || 1) * (Number(r.price) || 0);
                return `
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 relative">
                        <div class="grid grid-cols-12 gap-2 items-center">
                            <div class="col-span-2 sm:col-span-1 flex flex-col items-center">
                                <span class="text-[9px] font-bold text-slate-400 mb-0.5">#${idx + 1}</span>
                                <img id="quote-img-prev-${idx}" src="${r.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=SP'}" onerror="this.src='https://placehold.co/80x60/f1f5f9/64748b?text=SP'" class="w-11 h-9 object-cover rounded-lg border border-slate-200 bg-white">
                            </div>
                            <div class="col-span-10 sm:col-span-5 relative">
                                <label class="text-[9px] font-bold text-slate-500 uppercase">Sản phẩm / Cấu hình (Gõ tìm từ kho)</label>
                                <input type="text" value="${(r.name || '').replace(/"/g, '&quot;')}" oninput="handleQuoteProductSearch(${idx}, this.value)" onfocus="handleQuoteProductSearch(${idx}, this.value)" placeholder="Gõ tên SP tìm từ kho..." class="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold">
                                <div id="quote-sug-${idx}" class="hidden absolute left-0 right-0 top-full mt-1 bg-white rounded-xl border border-slate-200 shadow-xl max-h-56 overflow-y-auto z-40 divide-y divide-slate-100"></div>
                            </div>
                            <div class="col-span-3 sm:col-span-1">
                                <label class="text-[9px] font-bold text-slate-500 uppercase">SL</label>
                                <input type="number" value="${r.qty}" min="1" onchange="updateQuoteRow(${idx}, 'qty', this.value)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white text-center font-bold">
                            </div>
                            <div class="col-span-5 sm:col-span-2">
                                <label class="text-[9px] font-bold text-slate-500 uppercase">Đơn giá (đ)</label>
                                <input type="text" value="${formatDots(r.price)}" oninput="formatMoneyInput(this); updateQuoteRow(${idx}, 'price', this.value)" class="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-bold text-red-600 text-right">
                            </div>
                            <div class="col-span-4 sm:col-span-3 flex items-end justify-between gap-1">
                                <div class="flex-1 text-right">
                                    <div class="text-[9px] font-bold text-slate-500 uppercase">Thành tiền</div>
                                    <div id="quote-line-total-${idx}" class="py-1.5 font-extrabold text-slate-900">${formatDots(lineTotal)}</div>
                                </div>
                                <button type="button" onclick="removeQuoteRow(${idx})" class="p-1.5 text-rose-600 hover:bg-rose-100 rounded-lg mb-0.5"><i class="fa-solid fa-trash"></i></button>
                            </div>
                        </div>
                        <div class="grid grid-cols-12 gap-2">
                            <div class="col-span-12 sm:col-span-5">
                                <input type="text" value="${(r.imageUrl || '').replace(/"/g, '&quot;')}" oninput="updateQuoteRow(${idx}, 'imageUrl', this.value); const im=document.getElementById('quote-img-prev-${idx}'); if(im) im.src=this.value||'https://placehold.co/80x60/f1f5f9/64748b?text=SP';" placeholder="Link URL hình ảnh sản phẩm (https://...)" class="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] text-blue-700">
                            </div>
                            <div class="col-span-5 sm:col-span-3">
                                <input type="text" value="${r.warranty}" oninput="updateQuoteRow(${idx}, 'warranty', this.value)" placeholder="Bảo hành (VD: 12 Tháng)" class="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]">
                            </div>
                            <div class="col-span-7 sm:col-span-4">
                                <input type="text" value="${r.note}" oninput="updateQuoteRow(${idx}, 'note', this.value)" placeholder="Ghi chú / Quà tặng kèm..." class="w-full px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px]">
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
            recalcQuoteTotal();
        }

        document.addEventListener('click', (e) => {
            if (!e.target.closest('[id^="quote-sug-"]') && !e.target.closest('#quote-rows-container input')) {
                document.querySelectorAll('[id^="quote-sug-"]').forEach(el => el.classList.add('hidden'));
            }
        });

        function recalcQuoteTotal() {
            const total = quoteRows.reduce((s, r) => s + (Number(r.qty) || 1) * (Number(r.price) || 0), 0);
            const el = document.getElementById('quote-total-display');
            if (el) el.textContent = formatVND(total);
        }

        function editSavedQuote(quoteId) {
            const q = appState.quotes.find(x => x.id === quoteId);
            if (!q) return;
            document.getElementById('quote-edit-id').value = q.id;
            document.getElementById('quote-customer-name').value = q.customerName || '';
            document.getElementById('quote-customer-phone').value = q.customerPhone || '';
            if (document.getElementById('quote-customer-address')) {
                document.getElementById('quote-customer-address').value = q.customerAddress || '';
            }
            document.getElementById('quote-valid-days').value = q.validDays || 7;

            const srcItems = Array.isArray(q.items) && q.items.length > 0 ? q.items : (Array.isArray(q.rows) ? q.rows : []);
            quoteRows = srcItems.map(r => ({
                itemId: r.itemId || '',
                imageUrl: r.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP',
                name: r.name || '',
                qty: Math.max(1, Number(r.qty) || 1),
                price: Number(r.price) || 0,
                warranty: r.warranty || '12 Tháng',
                note: r.note || ''
            }));
            if (quoteRows.length === 0) {
                quoteRows = [{ itemId: '', imageUrl: 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP', name: '', qty: 1, price: 0, warranty: '12 Tháng', note: '' }];
            }

            const banner = document.getElementById('quote-editing-banner');
            const codeEl = document.getElementById('quote-editing-code');
            const saveBtn = document.getElementById('btn-save-print-quote');
            if (banner) banner.classList.remove('hidden');
            if (codeEl) codeEl.textContent = q.id;
            if (saveBtn) saveBtn.innerHTML = '<i class="fa-solid fa-floppy-disk mr-1.5"></i> Cập Nhật & In Bảng Báo Giá A4';

            renderQuoteRows();
            document.getElementById('tab-quotes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            showToast(`Đang sửa báo giá ${q.id} — chỉnh sửa xong bấm "Cập Nhật & In Bảng Báo Giá A4"!`);
        }

        function cancelEditQuote() {
            document.getElementById('quote-edit-id').value = '';
            document.getElementById('quote-customer-name').value = '';
            document.getElementById('quote-customer-phone').value = '';
            if (document.getElementById('quote-customer-address')) {
                document.getElementById('quote-customer-address').value = '';
            }
            document.getElementById('quote-valid-days').value = '7';
            quoteRows = [{ itemId: '', imageUrl: 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL+SP', name: '', qty: 1, price: 0, warranty: '12 Tháng', note: '' }];

            const banner = document.getElementById('quote-editing-banner');
            const saveBtn = document.getElementById('btn-save-print-quote');
            if (banner) banner.classList.add('hidden');
            if (saveBtn) saveBtn.innerHTML = '<i class="fa-solid fa-print mr-1.5"></i> Lưu & In Bảng Báo Giá A4';
            renderQuoteRows();
        }

        function saveAndPrintQuote() {
            const editId = (document.getElementById('quote-edit-id')?.value || '').trim();
            const customerName = (document.getElementById('quote-customer-name')?.value || '').trim() || 'Quý Khách Hàng';
            const customerPhone = (document.getElementById('quote-customer-phone')?.value || '').trim();
            const customerAddress = (document.getElementById('quote-customer-address')?.value || '').trim();
            const validDays = Number(document.getElementById('quote-valid-days')?.value) || 7;
            const validRows = quoteRows.filter(r => (r.name || '').trim());
            if (validRows.length === 0) {
                showToast('Vui lòng nhập ít nhất 1 dòng thiết bị báo giá!', 'error');
                return;
            }
            const total = validRows.reduce((s, r) => s + (Number(r.qty) || 1) * (Number(r.price) || 0), 0);

            let targetQuoteId = editId;
            if (editId) {
                const idx = appState.quotes.findIndex(x => x.id === editId);
                if (idx !== -1) {
                    appState.quotes[idx] = {
                        ...appState.quotes[idx],
                        customerName,
                        customerPhone,
                        customerAddress,
                        validDays,
                        total,
                        items: validRows.map(r => ({ ...r }))
                    };
                }
                showToast(`Đã cập nhật báo giá ${editId}!`);
            } else {
                targetQuoteId = generateUniqueId('BG', appState.quotes);
                const quoteObj = {
                    id: targetQuoteId,
                    date: getTodayStr(),
                    customerName,
                    customerPhone,
                    customerAddress,
                    validDays,
                    total,
                    items: validRows.map(r => ({ ...r }))
                };
                appState.quotes.unshift(quoteObj);
                showToast(`Đã lưu báo giá ${targetQuoteId}!`);
            }

            if (!editId && window.LCLAutoDraft) window.LCLAutoDraft.clear('QUOTE_DRAFT');
            saveState();
            renderSavedQuotesList();
            printQuoteA4(targetQuoteId);
        }

        function renderSavedQuotesList() {
            const listEl = document.getElementById('saved-quotes-list');
            if (!listEl) return;
            listEl.innerHTML = appState.quotes.length === 0
                ? `<div class="py-8 text-center text-xs text-slate-400">Chưa có báo giá nào được lưu.</div>`
                : appState.quotes.map(q => `
                    <div class="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
                        <div>
                            <div class="font-bold text-slate-900">${q.customerName} <span class="font-mono-code text-[10px] text-blue-700">(${q.id})</span></div>
                            ${(q.customerPhone || q.customerAddress) ? `<div class="text-[10px] text-slate-500 truncate">${q.customerPhone ? 'SĐT: ' + q.customerPhone : ''}${q.customerPhone && q.customerAddress ? ' • ' : ''}${q.customerAddress || ''}</div>` : ''}
                            <div class="text-[11px] text-slate-500">${formatDate(q.date)} • Tổng: <strong class="text-red-600">${formatVND(q.total)}</strong></div>
                        </div>
                        <div class="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-slate-200/70">
                            <button type="button" onclick="editSavedQuote('${q.id}')" class="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[10px]"><i class="fa-solid fa-pen mr-0.5"></i>Sửa</button>
                            <button type="button" onclick="convertQuoteToSalesOrder('${q.id}')" class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-[10px]">Chốt Xuất Đơn</button>
                            <button type="button" onclick="printQuoteA4('${q.id}')" class="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold text-[10px]">In A4</button>
                            <button type="button" onclick="deleteSavedQuote('${q.id}')" title="Xóa báo giá" class="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold text-[10px]"><i class="fa-solid fa-trash"></i></button>
                        </div>
                    </div>
                `).join('');
        }

        function convertQuoteToSalesOrder(quoteId) {
            const q = appState.quotes.find(x => x.id === quoteId);
            if (!q) return;
            const rowsToCheck = q.rows || q.items || [];
            const missingItems = [];
            rowsToCheck.forEach(r => {
                const needQty = Math.max(1, Number(r.qty) || 1);
                const availCount = appState.items.filter(it =>
                    it.status === 'AVAILABLE' &&
                    ((r.itemId && it.id === r.itemId) || (it.name || '').trim().toLowerCase() === (r.name || '').trim().toLowerCase())
                ).length;
                if (availCount < needQty) {
                    missingItems.push(`${r.name} (cần ${needQty}, kho có ${availCount})`);
                }
            });
            if (missingItems.length > 0) {
                showIntegrityGuardModal(`Chưa thể chốt xuất đơn vì các hạng mục báo giá giả định sau chưa nhập đủ vào kho:<br><br>• <strong>${missingItems.join('</strong><br>• <strong>')}</strong><br><br>Vui lòng nhập hàng từ Nhà cung cấp vào kho trước khi bấm Chốt Xuất Đơn để tránh sai lệch tồn kho.`);
                return;
            }

            let custObj = null;
            if ((q.customerName || '').trim()) {
                const qNameClean = q.customerName.trim().toLowerCase();
                custObj = appState.customers.find(c => (c.name || '').trim().toLowerCase() === qNameClean);
                if (!custObj) {
                    custObj = {
                        id: 'KH-' + Date.now().toString().slice(-5),
                        role: 'CUSTOMER',
                        name: q.customerName.trim(),
                        phone: (q.customerPhone || '').trim(),
                        tax: '',
                        address: '',
                        creditLimit: 0,
                        creditTermDays: 30,
                        note: `Tạo tự động từ báo giá ${q.id}`
                    };
                    appState.customers.unshift(custObj);
                }
            }

            const orderId = generateUniqueId('PX', appState.orders);
            const today = getTodayStr();
            const orderItems = [];
            let computedTotal = 0;

            (q.rows || []).forEach(r => {
                const qty = Math.max(1, Number(r.qty) || 1);
                const unitPrice = Math.max(0, Number(r.price) || 0);
                const wm = Number(r.warrantyMonths) || 12;

                const matchedAvail = appState.items.filter(it =>
                    it.status === 'AVAILABLE' &&
                    ((r.itemId && it.id === r.itemId) || (it.name || '').trim().toLowerCase() === (r.name || '').trim().toLowerCase())
                );

                for (let k = 0; k < qty; k++) {
                    const inv = matchedAvail[k];
                    if (inv) {
                        inv.status = 'SOLD';
                        inv.customerId = custObj?.id || null;
                        inv.orderId = orderId;
                        inv.soldDate = today;
                        inv.sellPrice = unitPrice;
                        inv.custWarrantyMonths = wm;
                        orderItems.push({
                            itemId: inv.id,
                            name: inv.name,
                            serial: inv.serial || '',
                            price: unitPrice,
                            warrantyMonths: wm,
                            note: `Chốt từ báo giá ${q.id}`
                        });
                    } else {
                        orderItems.push({
                            itemId: r.itemId || ('BG-' + Date.now().toString().slice(-4) + '-' + (k + 1)),
                            name: r.name || 'Hạng mục báo giá',
                            serial: '',
                            price: unitPrice,
                            warrantyMonths: wm,
                            note: `Hạng mục từ báo giá ${q.id}`
                        });
                    }
                    computedTotal += unitPrice;
                }
            });

            const finalTotal = computedTotal > 0 ? computedTotal : (Number(q.total) || 0);
            appState.orders.unshift({
                id: orderId,
                date: today,
                customerId: custObj?.id || null,
                discount: 0,
                paidAmount: finalTotal,
                total: finalTotal,
                note: `Chuyển đổi từ báo giá ${q.id}${q.note ? ' • ' + q.note : ''}`,
                items: orderItems
            });

            appendAuditLog('Chốt báo giá thành đơn', orderId, `Từ báo giá ${q.id} (${q.customerName || 'Khách lẻ'}) • ${formatVND(finalTotal)}`);
            saveState();
            renderInventory();
            renderSalesOrdersTable();
            renderCustomersTable();
            renderDashboard();
            switchTab('sales');
            openOrderDetailModal(orderId);
            showToast(`Đã chốt báo giá ${q.id} thành đơn xuất bán ${orderId}!`);
        }

        function deleteSavedQuote(quoteId) {
            const q = appState.quotes.find(x => x.id === quoteId);
            if (!q) return;
            openDeleteConfirmModal(
                'Xác Nhận Xóa Bảng Báo Giá?',
                `Bạn có chắc chắn muốn xóa bảng báo giá <strong>${q.id}</strong> của khách <strong>${q.customerName}</strong> (${formatVND(q.total)}) không?`,
                () => {
                    appState.quotes = appState.quotes.filter(x => x.id !== quoteId);
                    saveState();
                    renderSavedQuotesList();
                    showToast(`Đã xóa báo giá ${quoteId}!`);
                }
            );
        }

