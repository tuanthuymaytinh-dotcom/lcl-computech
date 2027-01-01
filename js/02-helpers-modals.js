/* ==================== 02-helpers-modals.js ==================== */
/* Formatting helpers, hover image preview, tab navigation, stacked modal manager */
        // ==================== FORMATTING & HELPERS ====================
        function stripViTones(str) {
            return String(str || '')
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd')
                .replace(/Đ/g, 'D')
                .toLowerCase()
                .trim();
        }
        // v124.5: Tìm kiếm tiếng Việt KHÔNG phân biệt dấu, hoa/thường & cho phép gõ từ khóa rời nhau (VD: "do muc canon", "nguyen hung")
        function viMatch(hay, q) {
            const nq = stripViTones(q);
            if (!nq) return true;
            const nh = stripViTones(hay);
            if (nh.includes(nq)) return true;
            const tokens = nq.split(/\s+/).filter(Boolean);
            return tokens.every(t => nh.includes(t));
        }
        window.stripViTones = stripViTones;
        window.viMatch = viMatch;

        function formatVND(num) {
            const n = Math.round(Number(num) || 0);
            return n.toLocaleString('vi-VN') + ' ₫';
        }

        function formatSensitiveVND(num) {
            if (isMaskedMode()) return '•••••••• ₫';
            return formatVND(num);
        }

        function formatDots(num) {
            const n = Math.round(Number(num) || 0);
            return n.toLocaleString('vi-VN');
        }

        function parseMoney(val) {
            if (typeof val === 'number') return val;
            if (!val) return 0;
            const cleaned = String(val).replace(/[^\d-]/g, '');
            return Number(cleaned) || 0;
        }

        function formatMoneyInput(inputEl) {
            if (!inputEl) return;
            const raw = String(inputEl.value || '').replace(/[^\d]/g, '');
            inputEl.value = raw ? Number(raw).toLocaleString('vi-VN') : '0';
        }

        function numberToVietnameseWords(number) {
            let num = Math.floor(Math.abs(Number(number) || 0));
            if (num === 0) return 'Không đồng chẵn.';
            const units = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
            const scales = ['', 'nghìn', 'triệu', 'tỷ', 'nghìn tỷ', 'triệu tỷ'];

            function readThreeDigits(n, showZeroHundred) {
                const h = Math.floor(n / 100);
                const t = Math.floor((n % 100) / 10);
                const u = n % 10;
                let res = '';
                if (h > 0 || showZeroHundred) res += units[h] + ' trăm ';
                if (t === 0 && u > 0 && (h > 0 || showZeroHundred)) res += 'lẻ ';
                else if (t === 1) res += 'mười ';
                else if (t > 1) res += units[t] + ' mươi ';
                if (u > 0) {
                    if (u === 1 && t > 1) res += 'mốt';
                    else if (u === 5 && t > 0) res += 'lăm';
                    else if (u === 4 && t > 1) res += 'tư';
                    else res += units[u];
                }
                return res.trim();
            }

            let parts = [];
            let scaleIdx = 0;
            while (num > 0) {
                const chunk = num % 1000;
                if (chunk > 0) {
                    const hasHigher = Math.floor(num / 1000) > 0;
                    const text = readThreeDigits(chunk, hasHigher);
                    parts.unshift(text + (scales[scaleIdx] ? ' ' + scales[scaleIdx] : ''));
                }
                num = Math.floor(num / 1000);
                scaleIdx++;
            }
            const sentence = parts.join(' ').replace(/\s+/g, ' ').trim();
            return sentence.charAt(0).toUpperCase() + sentence.slice(1) + ' đồng chẵn.';
        }

        function formatDate(dateStr) {
            if (!dateStr) return '—';
            const parts = String(dateStr).split('-');
            if (parts.length !== 3) return dateStr;
            return `${parts[2]}/${parts[1]}/${parts[0]}`;
        }

        function isNoSerial(sn) {
            if (!sn) return true;
            const s = String(sn).trim().toLowerCase();
            return s === '' || s === 'không có' || s === 'khong co' || s === 'n/a' || s === 'no sn';
        }

        function formatSerialDisplay(item) {
            if (!item || isNoSerial(item.serial)) return `Không có SN (${item?.id || 'Nội bộ'})`;
            return item.serial;
        }

        function getItemTotalCost(item) {
            if (!item) return 0;
            const base = Number(item.importPrice) || 0;
            const upg = (item.upgrades || []).reduce((sum, u) => sum + (Number(u.cost) || 0), 0);
            return base + upg;
        }

        function getItemFullSpecs(item) {
            if (!item) return '';
            const parts = [item.cpu, item.ram, item.ssd, item.gpu, item.screen, item.specsText]
                .map(x => String(x || '').trim())
                .filter(Boolean);
            return Array.from(new Set(parts)).join(' / ');
        }

        function addMonthsToDate(dateStr, months) {
            if (!dateStr) return null;
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return null;
            d.setMonth(d.getMonth() + (Number(months) || 0));
            return d.toISOString().slice(0, 10);
        }

        function isDateExpired(expiryDateStr) {
            if (!expiryDateStr) return false;
            return expiryDateStr < getTodayStr();
        }

        // ==================== HOVER IMAGE PREVIEW FOR PRODUCTS ====================
        function showProductHoverPreview(e, itemId) {
            const it = appState.items.find(i => i.id === itemId);
            const card = document.getElementById('floating-sp-hover-card');
            if (!it || !card) return;
            const img = document.getElementById('floating-sp-hover-img');
            const title = document.getElementById('floating-sp-hover-title');
            const meta = document.getElementById('floating-sp-hover-meta');
            img.src = it.imageUrl || 'https://placehold.co/240x180/f1f5f9/64748b?text=LCL+SP';
            title.textContent = it.name;
            meta.textContent = `${formatSerialDisplay(it)} • Giá bán: ${formatVND(it.sellPrice)}`;
            card.classList.remove('hidden');
            moveProductHoverPreview(e);
        }

        function moveProductHoverPreview(e) {
            const card = document.getElementById('floating-sp-hover-card');
            if (!card || card.classList.contains('hidden')) return;
            const pad = 16;
            const cardW = 248;
            const cardH = 220;
            let left = e.clientX + pad;
            let top = e.clientY + pad;
            if (left + cardW > window.innerWidth) left = Math.max(10, e.clientX - cardW - pad);
            if (top + cardH > window.innerHeight) top = Math.max(10, e.clientY - cardH - pad);
            card.style.left = left + 'px';
            card.style.top = top + 'px';
        }

        function hideProductHoverPreview() {
            const card = document.getElementById('floating-sp-hover-card');
            if (card) card.classList.add('hidden');
        }

        // ==================== UI NAVIGATION & ĐÓNG MODAL BẰNG ESC / CLICK RA NGOÀI ====================
        function showToast(msg, type = 'success') {
            const box = document.getElementById('toast-container');
            if (!box) return;
            const el = document.createElement('div');
            const bg = type === 'error' ? 'bg-rose-600' : type === 'warning' ? 'bg-amber-600' : 'bg-slate-900';
            el.className = `${bg} text-white px-4 py-2.5 rounded-xl shadow-lg text-xs font-bold flex items-center gap-2 pointer-events-auto`;
            el.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : 'fa-circle-check'}"></i><span>${msg}</span>`;
            box.appendChild(el);
            setTimeout(() => { el.remove(); }, 3400);
        }

        // ==================== HỆ THỐNG HỘP THOẠI XẾP CHỒNG & NÚT QUAY LẠI THÔNG MINH ====================
        let modalNavStack = []; // Lưu thứ tự các modal đang mở chồng lên nhau

        function getModalFriendlyTitle(modalEl) {
            if (!modalEl) return 'Bảng trước';
            const h3 = modalEl.querySelector('h3');
            if (!h3) return 'Bảng trước';
            const txt = (h3.textContent || '').trim();
            return txt.length > 26 ? txt.slice(0, 26) + '…' : txt;
        }

        function syncModalBackButtons() {
            modalNavStack.forEach((mId, idx) => {
                const el = document.getElementById(mId);
                if (!el) return;
                // Xếp tầng z-index tăng dần để modal mở sau luôn nằm nổi rõ trên modal trước
                el.style.zIndex = String(55 + idx * 5);
                const headerRow = el.querySelector(':scope > div > div:first-child');
                if (!headerRow) return;

                let backBtn = headerRow.querySelector('.lcl-modal-back-btn');
                if (idx > 0) {
                    const prevEl = document.getElementById(modalNavStack[idx - 1]);
                    const prevTitle = getModalFriendlyTitle(prevEl);
                    if (!backBtn) {
                        backBtn = document.createElement('button');
                        backBtn.type = 'button';
                        backBtn.className = 'lcl-modal-back-btn mr-2 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-indigo-600 text-slate-700 hover:text-white font-extrabold text-[11px] inline-flex items-center gap-1 transition shrink-0 shadow-2xs';
                        headerRow.prepend(backBtn);
                    }
                    backBtn.title = `Quay lại: ${prevTitle}`;
                    backBtn.innerHTML = `<i class="fa-solid fa-arrow-left"></i><span>Quay lại</span>`;
                    backBtn.onclick = (ev) => {
                        ev.stopPropagation();
                        closeTopModal();
                    };
                } else if (backBtn) {
                    backBtn.remove();
                }
            });
        }

        function openModal(id) {
            const el = document.getElementById(id);
            if (!el) return;
            // Đưa id lên đỉnh ngăn xếp & nâng z-index theo tầng để luôn nằm trên modal trước
            modalNavStack = modalNavStack.filter(x => x !== id);
            modalNavStack.push(id);
            el.style.zIndex = String(50 + modalNavStack.length * 5);
            el.classList.remove('hidden');
            el.classList.add('flex');
            syncModalBackButtons();
            if (typeof injectModalBreadcrumbBar === 'function') injectModalBreadcrumbBar();
        }

        function closeModal(id) {
            const el = document.getElementById(id);
            if (!el) return;
            el.classList.add('hidden');
            el.classList.remove('flex');
            el.style.zIndex = '';
            modalNavStack = modalNavStack.filter(x => x !== id);
            syncModalBackButtons();
            if (typeof injectModalBreadcrumbBar === 'function') injectModalBreadcrumbBar();
        }

        function goBackModalTo(targetId) {
            const idx = modalNavStack.indexOf(targetId);
            if (idx === -1) return;
            const toClose = modalNavStack.slice(idx + 1);
            toClose.forEach(mid => {
                const el = document.getElementById(mid);
                if (el) {
                    el.classList.add('hidden');
                    el.classList.remove('flex');
                    el.style.zIndex = '';
                }
            });
            modalNavStack = modalNavStack.slice(0, idx + 1);
            syncModalBackButtons();
            if (typeof injectModalBreadcrumbBar === 'function') injectModalBreadcrumbBar();
        }

        const MODAL_FRIENDLY_LABELS = {
            'modal-customer-debt': 'Đối tác / Công nợ',
            'modal-supplier-receipt': 'Phiếu nhập NCC',
            'modal-order-detail': 'Chi tiết phiếu xuất',
            'modal-print-preview': 'Xem trước bản in',
            'modal-item-timeline': 'Chi tiết sản phẩm',
            'modal-ai-scan-receipt': 'AI Quét phiếu',
            'modal-return-exchange': 'Đổi / Trả hàng',
            'modal-warranty': 'Bảo hành (RMA)',
            'modal-import-batch-detail': 'Chi tiết phiếu nhập',
            'modal-supplier-return': 'Phiếu trả hàng NCC',
            'modal-pc-builder': 'Dựng bộ PC',
            'modal-quote-preview': 'Xem trước báo giá',
            'modal-integrity-guard': 'Bảo vệ dữ liệu',
            'modal-edit-order': 'Sửa đơn hàng'
        };

        function injectModalBreadcrumbBar() {
            const existing = document.getElementById('lcl-global-breadcrumb-bar');
            if (modalNavStack.length <= 1) {
                if (existing) existing.remove();
                return;
            }
            const topId = modalNavStack[modalNavStack.length - 1];
            const topEl = document.getElementById(topId);
            if (!topEl) return;
            const card = topEl.querySelector('.bg-white') || topEl.firstElementChild;
            if (!card) return;
            if (existing && existing.parentElement !== card) existing.remove();
            let bar = document.getElementById('lcl-global-breadcrumb-bar');
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'lcl-global-breadcrumb-bar';
                bar.className = 'flex flex-wrap items-center gap-1.5 px-3 py-1.5 mb-2 rounded-xl bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-600 no-print';
                card.insertBefore(bar, card.firstChild);
            }
            const trail = modalNavStack.map((mid, i) => {
                const label = MODAL_FRIENDLY_LABELS[mid] || mid.replace(/^modal-/, '').replace(/-/g, ' ');
                const isLast = i === modalNavStack.length - 1;
                return isLast
                    ? `<span class="text-indigo-700">${label}</span>`
                    : `<button type="button" onclick="goBackModalTo('${mid}')" class="hover:text-indigo-700 hover:underline">${label}</button>`;
            }).join(' <span class="text-slate-400">›</span> ');
            bar.innerHTML = `${trail}`;
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modalNavStack.length > 0) {
                if (e.defaultPrevented) return;
                e.preventDefault();
                e.stopPropagation();
                closeTopModal();
            } else if (e.altKey && e.key === 'ArrowLeft' && modalNavStack.length > 0) {
                e.preventDefault();
                closeTopModal();
            }
        });


