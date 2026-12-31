/* ==================== 09-ai-receipt-scanner.js ==================== */
/* Gemini AI receipt OCR scanner & Excel bulk import */
        // ==================== AI RECEIPT SCANNER ====================
        function setAiScanStatus(msg, type = 'info') {
            const box = document.getElementById('ai-scan-status-banner');
            if (!box) return;
            box.classList.remove('hidden', 'bg-blue-50', 'text-blue-800', 'bg-emerald-50', 'text-emerald-800', 'bg-rose-50', 'text-rose-800');
            if (type === 'ok') box.classList.add('bg-emerald-50', 'text-emerald-800', 'border', 'border-emerald-200');
            else if (type === 'err') box.classList.add('bg-rose-50', 'text-rose-800', 'border', 'border-rose-200');
            else box.classList.add('bg-blue-50', 'text-blue-800', 'border', 'border-blue-200');
            box.textContent = msg;
            try { box.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
        }

        function rotateDataUrl90(dataUrl, deg) {
            return new Promise((resolve) => {
                if (!dataUrl) return resolve(dataUrl);
                const img = new Image();
                img.onload = () => {
                    const normDeg = ((deg % 360) + 360) % 360;
                    const rad = (normDeg * Math.PI) / 180;
                    const swap = Math.abs(normDeg % 180) === 90;
                    const srcW = swap ? img.height : img.width;
                    const srcH = swap ? img.width : img.height;
                    const maxSide = 1400;
                    const scale = Math.min(1, maxSide / Math.max(srcW || 1, srcH || 1));
                    const w = Math.max(1, Math.round(srcW * scale));
                    const h = Math.max(1, Math.round(srcH * scale));
                    const canvas = document.createElement('canvas');
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.fillRect(0, 0, w, h);
                    ctx.translate(w / 2, h / 2);
                    ctx.rotate(rad);
                    const drawW = (swap ? img.height : img.width) * scale;
                    const drawH = (swap ? img.width : img.height) * scale;
                    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
                    resolve(canvas.toDataURL('image/jpeg', 0.82));
                };
                img.onerror = () => resolve(dataUrl);
                img.src = dataUrl;
            });
        }

        async function refreshAiReceiptPreview() {
            if (!aiReceiptRawDataUrl) return;
            aiReceiptRotatedDataUrl = await rotateDataUrl90(aiReceiptRawDataUrl, aiReceiptRotationDeg);
            const img = document.getElementById('ai-receipt-preview-img');
            const ph = document.getElementById('ai-receipt-placeholder');
            if (img) {
                img.src = aiReceiptRotatedDataUrl;
                img.classList.remove('hidden');
            }
            ph?.classList.add('hidden');
        }

        async function rotateAiReceiptImage(deltaDeg) {
            if (!aiReceiptRawDataUrl) {
                showToast('Vui lòng chọn hoặc chụp ảnh phiếu trước!', 'warning');
                return;
            }
            aiReceiptRotationDeg = (aiReceiptRotationDeg + deltaDeg + 360) % 360;
            await refreshAiReceiptPreview();
        }

        function populateAiSupplierDatalist() {
            const dl = document.getElementById('ai-supplier-datalist');
            if (!dl) return;
            const supps = appState.customers.filter(c => c.role === 'SUPPLIER' || c.role === 'BOTH');
            dl.innerHTML = supps.map(s => `<option value="${s.name}">${s.phone ? 'SĐT: ' + s.phone : ''}</option>`).join('');
        }

        function fillFullAiReceiptPrepaid() {
            const totalOrder = aiParsedItems.reduce((s, r) => s + (Math.max(1, Number(r.qty) || 1) * (Number(r.importPrice) || 0)), 0);
            const inp = document.getElementById('ai-receipt-prepaid');
            if (inp) inp.value = formatDots(totalOrder);
            updateAiReceiptSupplierAndTotals();
        }

        function updateAiReceiptSupplierAndTotals() {
            const totalQty = aiParsedItems.reduce((s, r) => s + (Math.max(1, Number(r.qty) || 1)), 0);
            const totalOrder = aiParsedItems.reduce((s, r) => s + (Math.max(1, Number(r.qty) || 1) * (Number(r.importPrice) || 0)), 0);
            const prepaid = parseMoney(document.getElementById('ai-receipt-prepaid')?.value);
            const remainThisOrder = Math.max(0, totalOrder - prepaid);

            const gtEl = document.getElementById('ai-receipt-grand-total');
            const qtyEl = document.getElementById('ai-receipt-total-qty');
            const remEl = document.getElementById('ai-receipt-remain-debt');
            const afterEl = document.getElementById('ai-receipt-after-total-debt');

            if (gtEl) gtEl.textContent = formatSensitiveVND(totalOrder);
            if (qtyEl) qtyEl.textContent = `${totalQty} sản phẩm (${aiParsedItems.length} dòng hàng)`;
            if (remEl) remEl.textContent = formatSensitiveVND(remainThisOrder);

            const suppName = (document.getElementById('ai-receipt-supplier-name')?.value || '').trim();
            const statusEl = document.getElementById('ai-supp-match-status');
            const debtEl = document.getElementById('ai-supp-existing-debt');
            const metaEl = document.getElementById('ai-supp-existing-meta');

            let existingPayable = 0;
            if (!suppName) {
                if (statusEl) statusEl.innerHTML = '<i class="fa-solid fa-circle-info mr-1"></i> Nhập hoặc chọn tên Nhà Cung Cấp để đối chiếu công nợ hiện tại';
                if (debtEl) debtEl.textContent = 'Nợ cũ hiện tại: 0 ₫';
                if (metaEl) metaEl.textContent = '';
            } else {
                const matched = appState.customers.find(c => (c.name || '').trim().toLowerCase() === suppName.toLowerCase());
                if (matched) {
                    const st = getPartnerLedgerStats(matched);
                    existingPayable = st.payableDebt;
                    if (statusEl) statusEl.innerHTML = `<i class="fa-solid fa-building-circle-check text-emerald-700 mr-1"></i> Đã có trong DS NCC: <span class="text-blue-800 underline cursor-pointer" onclick="openCustomerDebtModal('${matched.id}')">${matched.name}</span>`;
                    if (debtEl) debtEl.textContent = `LCL đang nợ cũ NCC này: ${formatSensitiveVND(existingPayable)}`;
                    if (metaEl) metaEl.textContent = `Lịch sử đã nhập: ${st.suppliedCount} SP (Tổng ${formatSensitiveVND(st.totalSupplied)}) • Đã trả trước đó: ${formatSensitiveVND(st.totalSupplied - existingPayable)}`;
                } else {
                    if (statusEl) statusEl.innerHTML = `<i class="fa-solid fa-plus-circle text-indigo-700 mr-1"></i> NCC mới: <strong>${suppName}</strong> (Sẽ tự động lưu vào danh bạ NCC)`;
                    if (debtEl) debtEl.textContent = 'Nợ cũ hiện tại: 0 ₫';
                    if (metaEl) metaEl.textContent = 'Nhà cung cấp lần đầu giao dịch với LCL COMPUTECH.';
                }
            }

            if (afterEl) {
                afterEl.textContent = `Tổng nợ NCC sau khi nhập phiếu: ${formatSensitiveVND(existingPayable + remainThisOrder)}`;
            }

            // Lớp khóa an toàn v81: đối chiếu chéo tổng tiền tính toán với tổng tiền in trên phiếu (printedTotal) và từng dòng (lineTotal)
            const printedTotal = Math.max(0, Number(window.aiReceiptPrintedTotal) || 0);
            const hasRowMismatch = aiParsedItems.some(r => r.lineTotal !== null && r.lineTotal !== undefined && (Math.max(1, Number(r.qty) || 1) * (Number(r.importPrice) || 0)) !== Number(r.lineTotal));
            const totalMismatch = printedTotal > 0 && totalOrder !== printedTotal;
            let bannerEl = document.getElementById('ai-verify-total-banner');
            if (!bannerEl && gtEl && gtEl.parentElement && gtEl.parentElement.parentElement) {
                bannerEl = document.createElement('div');
                bannerEl.id = 'ai-verify-total-banner';
                bannerEl.className = 'mt-2 rounded-xl px-3 py-2 text-xs font-bold border hidden';
                gtEl.parentElement.parentElement.parentElement.appendChild(bannerEl);
            }
            if (bannerEl) {
                if (printedTotal > 0 && totalOrder === printedTotal && !hasRowMismatch) {
                    bannerEl.className = 'mt-2 rounded-xl px-3 py-2 text-xs font-bold border bg-emerald-50 border-emerald-300 text-emerald-800';
                    bannerEl.innerHTML = `<i class="fa-solid fa-circle-check mr-1"></i>Đã đối chiếu khớp 100% tổng tiền trên phiếu (${formatSensitiveVND(printedTotal)})`;
                } else if (totalMismatch || hasRowMismatch) {
                    const diff = totalOrder - printedTotal;
                    const diffText = printedTotal > 0 ? `Lệch ${diff > 0 ? '+' : ''}${formatSensitiveVND(diff)}` : 'Phát hiện dòng lệch Thành tiền';
                    bannerEl.className = 'mt-2 rounded-xl px-3 py-2 text-xs font-bold border bg-rose-50 border-rose-400 text-rose-800';
                    bannerEl.innerHTML = `<i class="fa-solid fa-triangle-exclamation mr-1"></i>CẢNH BÁO LỆCH TIỀN: AI tính <strong>${formatSensitiveVND(totalOrder)}</strong>${printedTotal > 0 ? ` ≠ Tổng trên phiếu <strong>${formatSensitiveVND(printedTotal)}</strong>` : ''} (${diffText}). Đã tạm khóa nút Nhập Kho — hãy kiểm tra các dòng tô đỏ!`;
                } else {
                    bannerEl.className = 'hidden';
                    bannerEl.innerHTML = '';
                }
            }
            const commitBtn = document.getElementById('btn-commit-ai-inventory');
            if (commitBtn) {
                if (totalMismatch || hasRowMismatch) {
                    commitBtn.disabled = true;
                    commitBtn.classList.add('opacity-50', 'cursor-not-allowed');
                    commitBtn.title = 'Đang lệch tiền so với phiếu gốc — vui lòng kiểm tra sửa lại trước khi nhập kho!';
                } else {
                    commitBtn.disabled = false;
                    commitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
                    commitBtn.title = '';
                }
            }
        }

        function openAiScanReceiptModal() {
            const keyInp = document.getElementById('ai-gemini-key');
            if (keyInp) {
                keyInp.value = appState.geminiApiKey || localStorage.getItem('lcl_gemini_api_key') || '';
            }
            const dateInp = document.getElementById('ai-receipt-date');
            if (dateInp && !dateInp.value) dateInp.value = getTodayStr();
            if (aiParsedItems.length === 0) {
                aiParsedItems = [{ category: 'Mainboard', name: '', qty: 1, serial: '', importPrice: 0, sellPrice: 0, warrantyMonths: 36 }];
            }
            populateAiSupplierDatalist();
            if (document.getElementById('ai-receipt-supp-invoice-date')) document.getElementById('ai-receipt-supp-invoice-date').value = getTodayStr();
            if (document.getElementById('ai-receipt-batch-code')) document.getElementById('ai-receipt-batch-code').value = '';
            if (document.getElementById('ai-receipt-note')) document.getElementById('ai-receipt-note').value = '';
            if (document.getElementById('ai-receipt-prepaid')) document.getElementById('ai-receipt-prepaid').value = '0';
            renderAiParsedTable();
            updateAiReceiptSupplierAndTotals();
            openModal('modal-ai-scan-receipt');
        }

        const TCVN3_TO_UNICODE_MAP = {
            '¸':'á','µ':'à','¶':'ả','·':'ã','¹':'ạ','¨':'ă','¾':'ắ','»':'ằ','¼':'ẳ','½':'ẵ','Æ':'ặ',
            '©':'â','Ê':'ấ','Ç':'ầ','È':'ẩ','É':'ẫ','Ë':'ậ','Ð':'é','Ì':'è','Î':'ẻ','Ï':'ẽ','Ñ':'ẹ',
            'ª':'ê','Õ':'ế','Ò':'ề','Ó':'ể','Ô':'ễ','Ö':'ệ','Ý':'í','×':'ì','Ø':'ỉ','Ü':'ĩ','Þ':'ị',
            'ã':'ó','ß':'ò','á':'ỏ','â':'õ','ä':'ọ','«':'ô','è':'ố','å':'ồ','æ':'ổ','ç':'ỗ','é':'ộ',
            '¬':'ơ','í':'ớ','ê':'ờ','ë':'ở','ì':'ỡ','î':'ợ','ó':'ú','ï':'ù','ñ':'ủ','ò':'ũ','ô':'ụ',
            '­':'ư','ø':'ứ','õ':'ừ','ö':'ử','÷':'ữ','ù':'ự','ý':'ý','ú':'ỳ','û':'ỷ','ü':'ỹ','þ':'ỵ',
            '®':'đ','¡':'Ă','¢':'Â','£':'Ê','¤':'Ô','¥':'Ơ','¦':'Ư','§':'Đ'
        };

        function decodeLegacyTcvn3Text(str) {
            if (typeof str !== 'string' || !str) return str;
            // Nhận diện nhanh chuỗi có ký tự đặc trưng của font TCVN3 (.VnTime)
            if (!/[¸µ¶·¹¨¾»¼½Æ©ÊÇÈÉËÐÌÎÏÑªÕÒÓÔÖÝ×ØÜÞãßáâä«èåæçé¬íêëìîóïñòô­øõö÷ùýúûüþ®¡¢£¤¥¦§]/.test(str)) {
                return str;
            }
            let out = '';
            for (let i = 0; i < str.length; i++) {
                const ch = str[i];
                out += TCVN3_TO_UNICODE_MAP[ch] || ch;
            }
            return out;
        }

        function inferCategoryFromProductName(name) {
            const s = String(name || '').toLowerCase();
            if (/main|bo mạch|h510|h610|b660|b760|h81|h110|h310|h410/i.test(s)) return 'Mainboard';
            if (/cpu|intel|core i|ryzen|pentium|celeron|g640/i.test(s)) return 'CPU';
            if (/ram|ddr3|ddr4|ddr5|sodimm/i.test(s)) return 'RAM';
            if (/ssd|hdd|nvme|ổ cứng|thẻ nhớ|usb/i.test(s)) return 'Ổ cứng SSD / HDD';
            if (/vga|rtx|gtx|card đồ họa|radeon/i.test(s)) return 'Card đồ họa (VGA)';
            if (/nguồn|psu|atx-|vk350|centaur|cooler master/i.test(s)) return 'Nguồn (PSU)';
            if (/case|vỏ máy|vỏ case/i.test(s)) return 'Vỏ Case';
            if (/màn hình|monitor|lcd|ips|24 in|27 in/i.test(s)) return 'Màn hình';
            if (/phím|chuột|mouse|keyboard|tai nghe|bút chỉ/i.test(s)) return 'Phím / Chuột / Tai nghe';
            if (/camera|imou|ezviz|dahua|hikvision|đầu ghi|nvr|dvr|bnc|jac dc/i.test(s)) return 'Thiết bị mạng / Văn phòng';
            if (/máy in|xprinter|canon|máy chấm công|giấy in|switch|poe|cáp mạng|dây cáp|hdmi|j45/i.test(s)) return 'Thiết bị mạng / Văn phòng';
            if (/laptop|macbook|thinkpad|latitude|elitebook|precision/i.test(s)) return 'Laptop';
            return 'Sạc / Cáp / Phụ kiện';
        }

        function cleanSupplierProductName(rawName) {
            let n = decodeLegacyTcvn3Text(String(rawName || '')).trim();
            // Bỏ tiền tố mã nội bộ của NCC kiểu "11-1: Main Main H510..." -> "Main H510..."
            n = n.replace(/^\d+-\d+:\s*[A-Za-zÀ-ỹ0-9\s]+?\s+(Main|CPU|SSD|HDD|Nguồn|Màn hình|Bàn phím|Chuột|Ram|Case|Fan|Camera|Đầu ghi|Máy in|Switch|Cáp|Cap)/i, '$1');
            n = n.replace(/^\d+-\d+:\s*/i, '');
            n = n.replace(/\s+/g, ' ').trim();
            return n;
        }

        function parseVoucherLedgerWorkbook(wb) {
            // Bộ phân tích thông minh cho các sổ chi tiết công nợ / bảng kê xuất nhập của NCC (cả Unicode & TCVN3, nhiều sheet)
            let supplierName = '';
            let supplierAddress = '';
            let supplierPhone = '';
            let supplierNote = '';
            let openingDebt = 0;
            let totalPaidInFile = 0;
            let closingDebtInFile = 0;
            let latestDate = '';
            const rawLines = [];

            wb.SheetNames.forEach((sheetName, sIdx) => {
                const ws = wb.Sheets[sheetName];
                const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                if (!matrix || matrix.length < 3) return;

                // Quét 12 dòng đầu để lấy thông tin NCC và Dư đầu kỳ
                for (let r = 0; r < Math.min(14, matrix.length); r++) {
                    const rowTexts = matrix[r].map(c => decodeLegacyTcvn3Text(String(c || '')).trim()).filter(Boolean);
                    const joined = rowTexts.join(' | ');
                    if (!joined) continue;

                    if (r <= 2 && !supplierName) {
                        const firstCell = rowTexts[0] || '';
                        const lines = firstCell.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
                        if (lines.length > 0 && /công ty|cty|nhà phân phối|npp|cửa hàng|tnhh|cp/i.test(lines[0])) {
                            supplierName = lines[0];
                            lines.slice(1).forEach(ln => {
                                if (/địa chỉ|trường thi|nguyễn trãi|phường|tỉnh|hà nội|thanh hóa|hcm/i.test(ln) && !supplierAddress) {
                                    supplierAddress = ln.replace(/^địa chỉ:\s*/i, '');
                                }
                                if (/điện thoại|di động|0\d{8,10}/i.test(ln) && !supplierPhone) {
                                    const m = ln.match(/(0\d[\d\.\s]{7,12}\d)/);
                                    if (m) supplierPhone = m[1].replace(/\s+/g, '');
                                }
                                if (/stk|bank|ngân hàng/i.test(ln)) {
                                    supplierNote = ln;
                                }
                            });
                        }
                    }
                    if (/số dư đầu kỳ|dư đầu kỳ/i.test(joined) && sIdx === 0) {
                        const nums = matrix[r].map(v => typeof v === 'number' ? v : Number(String(v || '').replace(/[^\d.-]/g, ''))).filter(n => !isNaN(n) && n > 0);
                        if (nums.length > 0) openingDebt = nums[0];
                    }
                }

                // Tìm dòng tiêu đề bảng (chứa "Đơn giá" / "Don gia" / "Chi tiết" / "Dien giai")
                let headerRowIdx = -1;
                let colMap = { ma: -1, date: -1, docNo: -1, desc: -1, descAlt: -1, qty: -1, price: -1, total: -1, paid: -1, balance: -1 };
                for (let r = 0; r < Math.min(20, matrix.length); r++) {
                    const cells = matrix[r].map(c => decodeLegacyTcvn3Text(String(c || '')).trim().toLowerCase());
                    if (cells.some(c => c.includes('đơn giá') || c.includes('don gia')) && cells.some(c => c.includes('chi tiết') || c.includes('dien giai') || c.includes('tên') || c.includes('sản phẩm'))) {
                        headerRowIdx = r;
                        cells.forEach((c, idx) => {
                            if (c === 'ma' || c === 'mã') colMap.ma = idx;
                            else if (c.includes('ngày') || c === 'ngay') colMap.date = idx;
                            else if (c === 'so' || c.includes('số phiếu') || c.includes('số ct')) colMap.docNo = idx;
                            else if (c.includes('chi tiết') || c.includes('dien giai') || c.includes('tên') || c.includes('sản phẩm')) {
                                if (colMap.desc === -1) colMap.desc = idx;
                                else colMap.descAlt = idx;
                            }
                            else if (c === 'sl' || c.includes('số lượng') || c.includes('so luong')) colMap.qty = idx;
                            else if (c.includes('đơn giá') || c.includes('don gia')) colMap.price = idx;
                            else if (c.includes('thành tiền') || c.includes('thanh tien')) colMap.total = idx;
                            else if (c.includes('tổng trả') || c.includes('ps co') || c.includes('thanh toán')) colMap.paid = idx;
                            else if (c.includes('tồn nợ') || c.includes('số dư')) colMap.balance = idx;
                        });
                        break;
                    }
                }

                if (headerRowIdx === -1) return;

                let currentDocType = 'HD';
                let currentDocDate = '';

                for (let r = headerRowIdx + 1; r < matrix.length; r++) {
                    const row = matrix[r];
                    const rowJoined = row.map(c => decodeLegacyTcvn3Text(String(c || '')).trim()).join(' ');
                    if (!rowJoined.trim()) continue;

                    const maVal = colMap.ma !== -1 ? decodeLegacyTcvn3Text(String(row[colMap.ma] || '')).trim().toUpperCase() : '';
                    const desc1 = colMap.desc !== -1 ? decodeLegacyTcvn3Text(String(row[colMap.desc] || '')).trim() : '';
                    // Một số mẫu (như Nam Phong) đặt mã phiếu ở cột 7 và tên hàng ở cột 8
                    const desc2 = (colMap.desc !== -1 && row[colMap.desc + 1] !== undefined)
                        ? decodeLegacyTcvn3Text(String(row[colMap.desc + 1] || '')).trim()
                        : '';
                    const combinedDesc = `${desc1} ${desc2}`.trim();

                    if (/dư cuối kỳ|số dư cuối kỳ/i.test(combinedDesc)) {
                        const nums = row.map(v => typeof v === 'number' ? v : Number(String(v || '').replace(/[^\d.-]/g, ''))).filter(n => !isNaN(n) && n > 0);
                        if (nums.length > 0 && sIdx === 0) closingDebtInFile = nums[nums.length - 1];
                        continue;
                    }
                    if (/phát sinh trong kỳ|nợ ban đầu|tổng nợ:|tổng trả:/i.test(combinedDesc)) {
                        if (/tổng trả:/i.test(combinedDesc)) {
                            const nums = row.map(v => typeof v === 'number' ? v : Number(String(v || '').replace(/[^\d.-]/g, ''))).filter(n => !isNaN(n) && n > 0);
                            if (nums.length > 0) totalPaidInFile += nums[nums.length - 1];
                        }
                        continue;
                    }

                    // Nhận diện ngày giao dịch
                    if (colMap.date !== -1 && row[colMap.date]) {
                        const rawD = row[colMap.date];
                        if (rawD instanceof Date && !isNaN(rawD.getTime())) {
                            currentDocDate = rawD.toISOString().slice(0, 10);
                        } else {
                            const sD = String(rawD).trim();
                            const isoM = sD.match(/^(\d{4}-\d{2}-\d{2})/);
                            const vnM = sD.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
                            if (isoM) currentDocDate = isoM[1];
                            else if (vnM) currentDocDate = `${vnM[3]}-${vnM[2].padStart(2,'0')}-${vnM[1].padStart(2,'0')}`;
                        }
                        if (currentDocDate && (!latestDate || currentDocDate > latestDate)) latestDate = currentDocDate;
                    }

                    // Nhận diện phiếu thanh toán (PT hoặc dòng "thanh toán" / "thu ck")
                    const paidNum = colMap.paid !== -1 ? Number(String(row[colMap.paid] || '0').replace(/[^\d.-]/g, '')) : 0;
                    if (maVal === 'PT' || (/thanh toán|thu ck/i.test(combinedDesc) && paidNum > 0)) {
                        if (paidNum > 0) totalPaidInFile += paidNum;
                        continue;
                    }

                    if (maVal === 'PN' || /nhập lại xuất|trả hàng/i.test(combinedDesc)) {
                        currentDocType = 'PN';
                    } else if (maVal === 'HD' || /^X\d+/i.test(desc1)) {
                        currentDocType = 'HD';
                    }

                    const qtyRaw = colMap.qty !== -1 ? Number(String(row[colMap.qty] || '0').replace(/[^\d.-]/g, '')) : 0;
                    const priceRaw = colMap.price !== -1 ? Number(String(row[colMap.price] || '0').replace(/[^\d.-]/g, '')) : 0;
                    const itemNameRaw = desc2 || desc1;

                    if (qtyRaw > 0 && itemNameRaw && !/^(tt cham|tt c-|x0\d+)/i.test(itemNameRaw)) {
                        const cleanName = cleanSupplierProductName(itemNameRaw);
                        rawLines.push({
                            docType: currentDocType,
                            date: currentDocDate,
                            name: cleanName,
                            qty: Math.round(qtyRaw),
                            importPrice: Math.round(priceRaw)
                        });
                    }
                }
            });

            if (rawLines.length === 0) return null;

            // Gom nhóm theo (Tên SP chuẩn + Đơn giá nhập), cộng dồn HD và trừ đi PN (hàng trả lại NCC)
            const grouped = new Map();
            rawLines.forEach(ln => {
                const key = `${ln.name.toLowerCase()}__${ln.importPrice}`;
                if (!grouped.has(key)) {
                    grouped.set(key, {
                        category: inferCategoryFromProductName(ln.name),
                        name: ln.name,
                        qty: 0,
                        serial: '',
                        importPrice: ln.importPrice,
                        sellPrice: ln.importPrice > 0 ? Math.round((ln.importPrice * 1.15) / 10000) * 10000 : 0,
                        warrantyMonths: 12
                    });
                }
                const entry = grouped.get(key);
                if (ln.docType === 'PN') {
                    entry.qty = Math.max(0, entry.qty - ln.qty);
                } else {
                    entry.qty += ln.qty;
                }
            });

            const items = Array.from(grouped.values()).filter(x => x.qty > 0);
            return {
                supplierName,
                supplierAddress,
                supplierPhone,
                supplierNote,
                openingDebt,
                totalPaidInFile,
                closingDebtInFile,
                latestDate,
                rawLineCount: rawLines.length,
                sheetCount: wb.SheetNames.length,
                items
            };
        }

        async function parseExcelViaGeminiSemantic(wb, fileName, apiKey) {
            // Trích xuất văn bản gọn nhẹ (đã giải mã TCVN3) từ các sheet để nhờ Gemini AI bóc tách khi gặp mẫu lạ chưa từng có
            const sheetTexts = wb.SheetNames.map(sName => {
                const ws = wb.Sheets[sName];
                const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
                const cleanedRows = rows
                    .map(r => r.map(c => decodeLegacyTcvn3Text(String(c || '')).trim()).filter(Boolean).join(' | '))
                    .filter(Boolean)
                    .slice(0, 260);
                return `=== SHEET: ${sName} ===
` + cleanedRows.join('\n');
            }).join('\n\n');

            const prompt = `Bạn là trợ lý kế toán kho máy tính. Dưới đây là dữ liệu trích xuất từ file Excel "${fileName}" của Nhà cung cấp gửi cho công ty LCL COMPUTECH.
Hãy phân tích toàn bộ các sheet và trả về DUY NHẤT 1 JSON hợp lệ (không markdown) theo cấu trúc:
{
  "supplierName": "Tên đầy đủ của Nhà cung cấp",
  "supplierAddress": "Địa chỉ NCC nếu có",
  "supplierPhone": "SĐT NCC nếu có",
  "openingDebt": 0,
  "totalPaid": 0,
  "closingDebt": 0,
  "items": [
    {
      "category": "Mainboard | CPU | RAM | Ổ cứng SSD / HDD | Card đồ họa (VGA) | Nguồn (PSU) | Vỏ Case | Màn hình | Phím / Chuột / Tai nghe | Thiết bị mạng / Văn phòng | Laptop | Sạc / Cáp / Phụ kiện",
      "name": "Tên sản phẩm sạch gọn (bỏ mã tiền tố nội bộ như 11-1:)",
      "qty": 1,
      "importPrice": 1650000,
      "warrantyMonths": 12
    }
  ]
}
Lưu ý quan trọng:
1. Tự động gom nhóm các dòng sản phẩm trùng tên và cùng đơn giá nhập thành 1 dòng duy nhất bằng cách cộng dồn "qty". Nếu có phiếu trả lại hàng (PN / nhập lại), hãy trừ bớt số lượng tương ứng.
2. Nếu cùng 1 tên sản phẩm nhưng nhập ở các đợt với đơn giá khác nhau, hãy tách thành 2 mục riêng theo từng mức giá.
3. Không đưa các dòng thanh toán tiền (PT / thu ck / thanh toán) vào danh sách items, mà cộng vào "totalPaid".

DỮ LIỆU FILE EXCEL:
${sheetTexts.slice(0, 28000)}`;

            let candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-2.5-pro'];
            try {
                const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
                if (listRes.ok) {
                    const listJson = await listRes.json();
                    const validNames = (listJson.models || [])
                        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
                        .map(m => (m.name || '').replace(/^models\//, ''))
                        .filter(n => n.includes('gemini') && !n.includes('embedding') && !n.includes('aqa') && !n.includes('tts') && !n.includes('imagen'));
                    if (validNames.length > 0) {
                        const liteModels = validNames.filter(n => n.includes('flash') && n.includes('lite')).sort().reverse();
                        const flashModels = validNames.filter(n => n.includes('flash') && !n.includes('lite')).sort().reverse();
                        const proModels = validNames.filter(n => n.includes('pro')).sort().reverse();
                        candidateModels = Array.from(new Set([...liteModels, ...flashModels, ...proModels, ...candidateModels]));
                    }
                }
            } catch (e) {}

            let lastErr = 'Không gọi được mô hình Gemini AI.';
            for (const modelName of candidateModels) {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{ parts: [{ text: prompt }] }],
                        generationConfig: { temperature: 0.1 }
                    })
                });
                const data = await res.json();
                if (!res.ok) {
                    lastErr = data.error?.message || `HTTP ${res.status}`;
                    continue;
                }
                const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                const jsonMatch = rawText.match(/\{[\s\S]*\}/);
                if (!jsonMatch) {
                    lastErr = 'AI không trả về dữ liệu JSON hợp lệ.';
                    continue;
                }
                return JSON.parse(jsonMatch[0]);
            }
            throw new Error(lastErr);
        }

        async function parsePdfViaGeminiReceipt(file) {
            const apiKey = (document.getElementById('ai-gemini-key')?.value || appState?.geminiApiKey || localStorage.getItem('lcl_gemini_api_key') || '').trim();
            if (!apiKey) {
                setAiScanStatus('Để bóc tách file PDF, vui lòng dán Gemini API Key ở ô bên trái rồi chọn lại file PDF!', 'err');
                return;
            }
            localStorage.setItem('lcl_gemini_api_key', apiKey);
            if (appState && appState.geminiApiKey !== apiKey) {
                appState.geminiApiKey = apiKey;
                saveState();
            }

            setAiScanStatus(`AI đang đọc & bóc tách dữ liệu từ file PDF "${file.name}"...`, 'info');
            const base64Data = await new Promise((resolve, reject) => {
                const r = new FileReader();
                r.onload = () => {
                    const res = String(r.result || '');
                    resolve(res.includes(',') ? res.split(',')[1] : res);
                };
                r.onerror = () => reject(new Error('Không thể đọc file PDF.'));
                r.readAsDataURL(file);
            });

            const prompt = `Đây là file PDF hóa đơn / phiếu xuất kho / báo giá của NHÀ CUNG CẤP giao cho cửa hàng máy tính của tôi.
Hãy bóc tách chuẩn xác từng dòng hàng trong file PDF và trả về DUY NHẤT chuỗi JSON hợp lệ (không markdown, không giải thích) theo cấu trúc:
{
  "supplier": "Tên công ty nhà cung cấp phát hành phiếu (nếu thấy)",
  "invoiceCode": "Số chứng từ / số phiếu trên hóa đơn (nếu thấy, không thì để chuỗi rỗng \"\")",
  "invoiceDate": "Ngày lập hóa đơn/phiếu định dạng YYYY-MM-DD (nếu không thấy để chuỗi rỗng \"\")",
  "items": [
    {
      "category": "Chọn 1 trong: Laptop, PC / Workstation, Màn hình, Mainboard, CPU, RAM, Ổ cứng SSD / HDD, Card đồ họa (VGA), Nguồn (PSU), Vỏ Case, Tản nhiệt, Phím / Chuột / Tai nghe, Sạc / Cáp / Phụ kiện, Thiết bị mạng / Văn phòng, Macbook",
      "name": "Tên đầy đủ mặt hàng đúng như cột Tên hàng/Mặt hàng",
      "qty": 1,
      "serial": "Chỉ điền số Serial / Service Tag riêng nếu file ghi rõ, không có thì để trống \"\"",
      "importPrice": 1550000,
      "warrantyMonths": 0
    }
  ]
}
QUY TẮC:
1. importPrice là đơn giá nhập số nguyên VNĐ (bỏ dấu cách, dấu chấm, dấu phẩy).
2. warrantyMonths: Chỉ điền số tháng khi PDF ghi rõ; nếu ghi 0, "-", "Kbh" hoặc bỏ trống thì trả về 0.`;

            let candidateModels = ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-pro'];
            try {
                const listRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
                if (listRes.ok) {
                    const listJson = await listRes.json();
                    const validNames = (listJson.models || [])
                        .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
                        .map(m => (m.name || '').replace(/^models\//, ''))
                        .filter(n => n.includes('gemini') && !n.includes('embedding') && !n.includes('aqa') && !n.includes('tts') && !n.includes('imagen'));
                    if (validNames.length > 0) {
                        const flashModels = validNames.filter(n => n.includes('flash') && !n.includes('lite')).sort().reverse();
                        const liteModels = validNames.filter(n => n.includes('flash') && n.includes('lite')).sort().reverse();
                        const proModels = validNames.filter(n => n.includes('pro')).sort().reverse();
                        candidateModels = [...new Set([...flashModels, ...liteModels, ...proModels, ...validNames])];
                    }
                }
            } catch (e) {}

            let parsed = null;
            let lastErr = '';
            for (const modelName of candidateModels) {
                const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        contents: [{
                            parts: [
                                { text: prompt },
                                { inline_data: { mime_type: 'application/pdf', data: base64Data } }
                            ]
                        }],
                        generationConfig: {
                            responseMimeType: 'application/json',
                            temperature: 0.1,
                            maxOutputTokens: 4096
                        }
                    })
                });
                const data = await res.json();
                if (!res.ok) {
                    lastErr = data?.error?.message || `HTTP ${res.status}`;
                    continue;
                }
                const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
                const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```\s*$/, '').trim();
                try {
                    parsed = JSON.parse(cleaned);
                    break;
                } catch (e) {
                    lastErr = 'Phản hồi JSON từ AI chưa hợp lệ.';
                }
            }

            if (!parsed || !Array.isArray(parsed.items)) {
                throw new Error(lastErr || 'Không thể bóc tách nội dung từ file PDF.');
            }

            if (parsed.supplier) {
                const supEl = document.getElementById('ai-receipt-supplier-name');
                if (supEl) supEl.value = parsed.supplier;
            }
            if (parsed.invoiceCode) {
                const codeEl = document.getElementById('ai-receipt-batch-code');
                if (codeEl && !codeEl.value) codeEl.value = parsed.invoiceCode;
            }
            if (parsed.invoiceDate && /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.invoiceDate).trim())) {
                const dEl = document.getElementById('ai-receipt-supp-invoice-date');
                if (dEl) dEl.value = String(parsed.invoiceDate).trim();
            }

            const mapped = parsed.items.map(it => {
                const cost = Math.max(0, Number(it.importPrice) || 0);
                return {
                    category: it.category || inferCategoryFromProductName(it.name),
                    name: cleanSupplierProductName(it.name),
                    qty: Math.max(1, Number(it.qty) || 1),
                    serial: String(it.serial || '').trim(),
                    importPrice: cost,
                    sellPrice: cost > 0 ? Math.round((cost * 1.15) / 10000) * 10000 : 0,
                    warrantyMonths: Math.max(0, Number(it.warrantyMonths) || 0)
                };
            }).filter(x => x.name);

            if (window._aiScanAppendMode && Array.isArray(aiParsedItems) && aiParsedItems.length > 0) {
                aiParsedItems = [...aiParsedItems, ...mapped];
            } else {
                aiParsedItems = mapped;
            }
            renderAiParsedTable();
            updateAiReceiptSupplierAndTotals();
            setAiScanStatus(`Gemini AI đã bóc tách thành công ${mapped.length} dòng sản phẩm từ file PDF "${file.name}"! Kiểm tra lại rồi bấm "Nhập Toàn Bộ Vào Kho LCL".`, 'ok');
        }

        function handleReceiptExcelSelect(e) {
            const file = e.target.files?.[0];
            if (!file) return;
            if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
                parsePdfViaGeminiReceipt(file)
                    .catch(err => {
                        console.error(err);
                        setAiScanStatus('Lỗi đọc file PDF: ' + (err.message || 'Không xác định'), 'err');
                    })
                    .finally(() => { if (e.target) e.target.value = ''; });
                return;
            }
            setAiScanStatus(`Đang đọc & giải mã file Excel "${file.name}"...`, 'info');
            const reader = new FileReader();
            reader.onload = async (ev) => {
                try {
                    if (typeof XLSX === 'undefined') {
                        setAiScanStatus('Trình duyệt chưa tải xong thư viện đọc Excel, vui lòng thử lại sau 2 giây.', 'err');
                        return;
                    }
                    const wb = XLSX.read(ev.target.result, { type: 'array', cellDates: true });

                    // Bước 1: Thử bộ phân tích sổ công nợ & phiếu xuất đa sheet (tự giải mã font TCVN3, tách HD/PT/PN, gom SL theo lô giá)
                    const ledgerParsed = parseVoucherLedgerWorkbook(wb);
                    if (ledgerParsed && ledgerParsed.items.length > 0) {
                        window._excelImportedMeta = ledgerParsed;
                        if (ledgerParsed.supplierName) {
                            document.getElementById('ai-receipt-supplier-name').value = ledgerParsed.supplierName;
                        }
                        if (ledgerParsed.latestDate) {
                            document.getElementById('ai-receipt-supp-invoice-date').value = ledgerParsed.latestDate;
                        }
                        if (ledgerParsed.totalPaidInFile > 0) {
                            const paidEl = document.getElementById('ai-receipt-prepaid');
                            if (paidEl) paidEl.value = formatDots(ledgerParsed.totalPaidInFile);
                        }
                        if (ledgerParsed.openingDebt > 0) {
                            const noteEl = document.getElementById('ai-receipt-note');
                            if (noteEl && !noteEl.value) {
                                noteEl.value = `Import từ ${file.name} (Dư đầu kỳ: ${formatDots(ledgerParsed.openingDebt)}đ • Đã trả trong kỳ: ${formatDots(ledgerParsed.totalPaidInFile)}đ)`;
                            }
                        }

                        aiParsedItems = ledgerParsed.items;
                        renderAiParsedTable();
                        updateAiReceiptSupplierAndTotals();
                        const totalUnits = ledgerParsed.items.reduce((s, x) => s + x.qty, 0);
                        setAiScanStatus(
                            `Đã tự động giải mã & gom gọn ${ledgerParsed.rawLineCount} dòng từ ${ledgerParsed.sheetCount} sheet thành ${ledgerParsed.items.length} mã hàng (${totalUnits} SP)` +
                            (ledgerParsed.openingDebt > 0 ? ` • Dư đầu kỳ NCC: ${formatVND(ledgerParsed.openingDebt)}` : '') +
                            (ledgerParsed.totalPaidInFile > 0 ? ` • Đã thanh toán trong file: ${formatVND(ledgerParsed.totalPaidInFile)}` : '') +
                            `. Kiểm tra lại rồi bấm "Nhập Toàn Bộ Vào Kho LCL"!`,
                            'ok'
                        );
                        if (e.target) e.target.value = '';
                        return;
                    }

                    // Bước 2: Thử đọc bảng danh sách hàng đơn giản (1 bảng tiêu chuẩn)
                    const ws = wb.Sheets[wb.SheetNames[0]];
                    const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
                    const simpleMapped = (rows || []).map(r => {
                        const keys = Object.keys(r);
                        const findVal = (patterns) => {
                            const k = keys.find(key => patterns.some(p => decodeLegacyTcvn3Text(key).toLowerCase().includes(p)));
                            return k ? decodeLegacyTcvn3Text(String(r[k] ?? '')) : '';
                        };
                        const name = cleanSupplierProductName(findVal(['tên', 'ten', 'mặt hàng', 'mat hang', 'sản phẩm', 'san pham', 'name', 'hàng', 'chi tiết', 'dien giai']));
                        const catRaw = String(findVal(['danh mục', 'danh muc', 'loại', 'loai', 'category']) || '').trim();
                        const cat = catRaw || inferCategoryFromProductName(name);
                        const qty = Math.max(1, Number(String(findVal(['sl', 'số lượng', 'so luong', 'qty']) || '1').replace(/[^\d]/g, '')) || 1);
                        const serial = String(findVal(['serial', 'sn', 'tag', 'mã', 'ma']) || '').trim();
                        const cost = Number(String(findVal(['giá nhập', 'gia nhap', 'đơn giá', 'don gia', 'giá vốn', 'cost', 'price']) || '0').replace(/[^\d]/g, '')) || 0;
                        const sellRaw = Number(String(findVal(['giá bán', 'gia ban', 'sell']) || '0').replace(/[^\d]/g, '')) || 0;
                        const sell = sellRaw > 0 ? sellRaw : (cost > 0 ? Math.round((cost * 1.15) / 10000) * 10000 : 0);
                        const bh = Number(String(findVal(['bảo hành', 'bao hanh', 'bh', 'warranty']) || '12').replace(/[^\d]/g, '')) || 12;
                        const sup = String(findVal(['nhà cung cấp', 'nha cung cap', 'ncc', 'supplier']) || '').trim();
                        if (sup && !document.getElementById('ai-receipt-supplier-name').value) {
                            document.getElementById('ai-receipt-supplier-name').value = sup;
                        }
                        return { category: cat, name, qty, serial, importPrice: cost, sellPrice: sell, warrantyMonths: bh };
                    }).filter(x => x.name && x.importPrice > 0);

                    if (simpleMapped.length > 0) {
                        // Gom nhóm sản phẩm trùng tên & đơn giá
                        const gMap = new Map();
                        simpleMapped.forEach(m => {
                            const k = `${m.name.toLowerCase()}__${m.importPrice}`;
                            if (!gMap.has(k)) gMap.set(k, { ...m });
                            else gMap.get(k).qty += m.qty;
                        });
                        aiParsedItems = Array.from(gMap.values());
                        renderAiParsedTable();
                        updateAiReceiptSupplierAndTotals();
                        setAiScanStatus(`Đã đọc & gom nhóm ${aiParsedItems.length} mã hàng từ file Excel "${file.name}"!`, 'ok');
                        if (e.target) e.target.value = '';
                        return;
                    }

                    // Bước 3: Nếu là mẫu file Excel tự do chưa theo cột chuẩn -> Gửi sang Gemini AI để bóc tách ngữ nghĩa
                    const apiKey = (document.getElementById('ai-gemini-key')?.value || appState.geminiApiKey || localStorage.getItem('lcl_gemini_api_key') || '').trim();
                    if (!apiKey) {
                        setAiScanStatus('File Excel này có bố cục đặc thù — hãy dán Gemini API Key ở ô bên trái để AI tự động đọc hiểu mọi mẫu Excel!', 'err');
                        if (e.target) e.target.value = '';
                        return;
                    }

                    setAiScanStatus('Đang gửi cấu trúc file Excel sang Gemini AI để bóc tách thông minh...', 'info');
                    const aiRes = await parseExcelViaGeminiSemantic(wb, file.name, apiKey);
                    window._excelImportedMeta = {
                        supplierName: aiRes.supplierName || '',
                        supplierAddress: aiRes.supplierAddress || '',
                        supplierPhone: aiRes.supplierPhone || '',
                        openingDebt: Number(aiRes.openingDebt) || 0,
                        totalPaidInFile: Number(aiRes.totalPaid) || 0,
                        closingDebtInFile: Number(aiRes.closingDebt) || 0
                    };
                    if (aiRes.supplierName) document.getElementById('ai-receipt-supplier-name').value = aiRes.supplierName;
                    if (Number(aiRes.totalPaid) > 0) document.getElementById('ai-receipt-prepaid').value = formatDots(aiRes.totalPaid);

                    aiParsedItems = (aiRes.items || []).map(it => {
                        const cost = Math.max(0, Number(it.importPrice) || 0);
                        return {
                            category: it.category || inferCategoryFromProductName(it.name),
                            name: cleanSupplierProductName(it.name),
                            qty: Math.max(1, Number(it.qty) || 1),
                            serial: '',
                            importPrice: cost,
                            sellPrice: cost > 0 ? Math.round((cost * 1.15) / 10000) * 10000 : 0,
                            warrantyMonths: Number(it.warrantyMonths) || 12
                        };
                    }).filter(x => x.name);

                    renderAiParsedTable();
                    updateAiReceiptSupplierAndTotals();
                    setAiScanStatus(`Gemini AI đã bóc tách thành công ${aiParsedItems.length} mã hàng từ "${file.name}"!`, 'ok');
                } catch (err) {
                    console.error(err);
                    setAiScanStatus('Lỗi đọc file Excel: ' + err.message, 'err');
                }
                if (e.target) e.target.value = '';
            };
            reader.readAsArrayBuffer(file);
        }

        function handleReceiptImageSelect(e) {
            const file = e.target.files?.[0];
            if (!file) return;
            setAiScanStatus('Đang xử lý ảnh chụp từ thiết bị...', 'info');
            const reader = new FileReader();
            reader.onload = async (ev) => {
                aiReceiptRawDataUrl = ev.target.result;
                aiReceiptRotationDeg = 0;
                await refreshAiReceiptPreview();
                const savedKey = (document.getElementById('ai-gemini-key')?.value || appState.geminiApiKey || localStorage.getItem('lcl_gemini_api_key') || '').trim();
                if (savedKey) {
                    setAiScanStatus('Đã tải ảnh phiếu. Đang tự động bóc tách dữ liệu bằng AI...', 'info');
                    await analyzeReceiptWithGemini();
                } else {
                    setAiScanStatus('Đã tải ảnh phiếu. Hãy dán Gemini API Key rồi bấm "Bóc Tách Dữ Liệu Bằng AI" (hoặc xoay 90° nếu ảnh bị ngang).', 'info');
                }
            };
            reader.onerror = () => {
                setAiScanStatus('Không đọc được tệp ảnh vừa chụp/chọn. Hãy thử chụp lại hoặc chọn ảnh từ thư viện.', 'err');
            };
            reader.readAsDataURL(file);
            if (e.target) e.target.value = '';
        }

        function runDemoReceiptOcr() {
            document.getElementById('ai-receipt-supplier-name').value = 'CÔNG TY TNHH LÊ HOÀNG';
            aiParsedItems = [
                { category: 'Mainboard', name: 'Main Board ASUS Prime H510M-K', qty: 1, serial: '526017', importPrice: 1650000, sellPrice: 1950000, warrantyMonths: 36 }
            ];
            renderAiParsedTable();
            updateAiReceiptSupplierAndTotals();
            setAiScanStatus('Đã nạp mẫu phiếu nhập từ CÔNG TY TNHH LÊ HOÀNG. Bấm "Nhập Toàn Bộ Vào Kho LCL" để đưa vào kho!', 'ok');
        }

        function autoSaveGeminiApiKey(val) {
            const key = String(val || '').trim();
            try {
                if (key) localStorage.setItem('lcl_gemini_api_key', key);
                else localStorage.removeItem('lcl_gemini_api_key');
            } catch (e) {}
            if (typeof appState !== 'undefined' && appState) {
                appState.geminiApiKey = key;
                try { saveState(true); } catch (e) {}
            }
        }

        async function analyzeReceiptWithGemini() {
            setAiScanStatus('Đang kiểm tra ảnh phiếu và chuẩn bị bóc tách dữ liệu...', 'info');
            if (!aiReceiptRotatedDataUrl && aiReceiptRawDataUrl) {
                aiReceiptRotatedDataUrl = await rotateDataUrl90(aiReceiptRawDataUrl, aiReceiptRotationDeg);
            }
            if (!aiReceiptRotatedDataUrl) {
                setAiScanStatus('Bạn chưa chọn ảnh phiếu nhập! Hãy bấm "Chụp Ảnh" hoặc "Chọn Ảnh" phiếu bên trên (hoặc bấm "Phiếu Mẫu").', 'err');
                try { document.getElementById('ai-scan-status-banner')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
                return;
            }
            const keyInp = document.getElementById('ai-gemini-key');
            const apiKey = (keyInp?.value || '').trim();
            if (apiKey) {
                localStorage.setItem('lcl_gemini_api_key', apiKey);
                if (appState.geminiApiKey !== apiKey) {
                    appState.geminiApiKey = apiKey;
                    saveState();
                }
            }

            if (!apiKey) {
                setAiScanStatus('Chưa có Gemini API Key! Bạn bấm "Lấy key miễn phí" dán vào ô bên trái để AI tự đọc ảnh thật, hoặc gõ trực tiếp tên hàng vào bảng dưới rồi bấm Nhập Kho.', 'err');
                return;
            }

            try {
                setAiScanStatus('AI đang đọc hóa đơn nhà cung cấp (tự nhận diện cả ảnh xoay ngang)...', 'info');
                const base64Data = await new Promise((resolve) => {
                    const img = new Image();
                    img.onload = () => {
                        const maxDim = 1280;
                        let w = img.width, h = img.height;
                        if (w > maxDim || h > maxDim) {
                            const scale = maxDim / Math.max(w, h);
                            w = Math.round(w * scale);
                            h = Math.round(h * scale);
                        }
                        const cv = document.createElement('canvas');
                        cv.width = w; cv.height = h;
                        const ctx = cv.getContext('2d');
                        ctx.drawImage(img, 0, 0, w, h);
                        resolve(cv.toDataURL('image/jpeg', 0.72).split(',')[1]);
                    };
                    img.onerror = () => resolve(aiReceiptRotatedDataUrl.split(',')[1]);
                    img.src = aiReceiptRotatedDataUrl;
                });
                const prompt = `Đây là ảnh hóa đơn / phiếu xuất kho bán hàng của NHÀ CUNG CẤP giao cho cửa hàng máy tính của tôi (ảnh có thể bị xoay ngang 90 độ hoặc chụp nghiêng, hãy tự đọc đúng chiều).
Hãy bóc tách chuẩn xác từng dòng hàng trong bảng và trả về DUY NHẤT chuỗi JSON hợp lệ (không markdown, không giải thích) theo cấu trúc:
{
  "supplier": "Tên công ty nhà cung cấp phát hành phiếu ở góc trên (VD: CÔNG TY TNHH ĐẦU TƯ QUỐC TẾ NAM PHONG)",
  "invoiceCode": "Số chứng từ / số phiếu trên hóa đơn (VD: X031215)",
  "invoiceDate": "Ngày lập hóa đơn/phiếu trên ảnh định dạng YYYY-MM-DD (VD: 2026-12-13, nếu không thấy ghi rõ thì để chuỗi rỗng \"\")",
  "printedTotal": 37650000,
  "items": [
    {
      "category": "Chọn 1 trong: Laptop, PC / Workstation, Màn hình, Mainboard, CPU, RAM, Ổ cứng SSD / HDD, Card đồ họa (VGA), Nguồn (PSU), Vỏ Case, Tản nhiệt, Phím / Chuột / Tai nghe, Sạc / Cáp / Phụ kiện, Thiết bị mạng / Văn phòng, Macbook",
      "name": "Tên đầy đủ mặt hàng đúng như cột Tên hàng/Mặt hàng",
      "qty": 1,
      "serial": "Chỉ điền số Serial / Service Tag riêng của sản phẩm nếu trên phiếu có ghi rõ. Nếu trên phiếu KHÔNG có số Serial thì BẮT BUỘC để trống \"\" (tuyệt đối KHÔNG lấy số chứng từ/số phiếu điền vào cột serial)",
      "importPrice": 1550000,
      "lineTotal": 1550000,
      "warrantyMonths": 0
    }
  ]
}
QUY TẮC BẮT BUỘC ĐỌC ĐÚNG HÀNG NGANG & CHỐNG TRƯỢT GIÁ:
1. Đọc CHÍNH XÁC từng dòng theo đúng đường kẻ ngang của bảng (tuyệt đối KHÔNG lấy đơn giá của dòng trên đắp xuống dòng dưới).
2. importPrice là đơn giá nhập số nguyên VNĐ; lineTotal là cột Thành tiền của đúng dòng đó trên phiếu.
3. Hàng khuyến mãi / tặng kèm: nếu cột Đơn giá hoặc Thành tiền ghi 0, "-", hoặc để trống thì BẮT BUỘC trả về importPrice: 0 và lineTotal: 0.
4. Tự kiểm tra phép nhân qty * importPrice === lineTotal cho TỪNG DÒNG trước khi xuất JSON.
5. printedTotal là Tổng tiền hàng / Tổng cộng riêng của phiếu này (KHÔNG cộng Tiền nợ cũ). Nếu không thấy ghi rõ thì để 0.
6. warrantyMonths: Đọc ĐÚNG cột Bảo hành (BH) trên phiếu. Nếu ghi 0, để trống, gạch ngang "-", hoặc "Kbh" thì BẮT BUỘC trả về 0.`;

                // Tự động thử lần lượt các model Flash mới nhất, ghi lại LỖI THẬT của TẤT CẢ các model (không giấu lỗi khi rơi xuống model cuối)
                const candidateModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash', 'gemini-2.0-flash'];
                let json = null;
                const modelErrors = [];
                for (const modelName of candidateModels) {
                    setAiScanStatus(`AI đang đọc hóa đơn bằng ${modelName}...`, 'info');
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 30000);
                    try {
                        const genCfg = {
                            responseMimeType: 'application/json',
                            temperature: 0.05,
                            maxOutputTokens: 4096
                        };
                        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            signal: ctrl.signal,
                            body: JSON.stringify({
                                contents: [{
                                    parts: [
                                        { text: prompt },
                                        { inline_data: { mime_type: 'image/jpeg', data: base64Data } }
                                    ]
                                }],
                                generationConfig: genCfg
                            })
                        });
                        const data = await res.json();
                        if (res.ok) {
                            json = data;
                            break;
                        }
                        modelErrors.push(`[${modelName}: HTTP ${res.status}] ${data.error?.message || 'Lỗi không rõ'}`);
                    } catch (err) {
                        const reason = err.name === 'AbortError' ? 'Quá thời gian chờ (30s)' : (err.message || String(err));
                        modelErrors.push(`[${modelName}] ${reason}`);
                    } finally {
                        clearTimeout(timer);
                    }
                }
                if (!json) throw new Error(modelErrors.join(' | ') || 'Không thể kết nối Gemini API');
                const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text || '';
                let cleaned = rawText.replace(/```json|```/gi, '').trim();
                const firstBrace = cleaned.indexOf('{');
                const lastBrace = cleaned.lastIndexOf('}');
                if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
                    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
                }
                // Chuẩn hóa lỗi JSON phổ biến (dấu phẩy thừa, xuống dòng thừa, khóa thiếu dấu ngoặc kép)
                cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');
                let parsed;
                try {
                    parsed = JSON.parse(cleaned);
                } catch (e1) {
                    const repaired = cleaned
                        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
                        .replace(/\}\s*\{/g, '},{')
                        .replace(/,\s*([}\]])/g, '$1');
                    parsed = JSON.parse(repaired);
                }

                const invCode = (parsed.invoiceCode || '').trim();
                const isAppendMode = Boolean(window._aiScanAppendMode);
                window._aiScanAppendMode = false;

                if (!isAppendMode || !document.getElementById('ai-receipt-supplier-name').value.trim()) {
                    document.getElementById('ai-receipt-supplier-name').value = parsed.supplier || 'Nhà cung cấp mới';
                }
                const batchInp = document.getElementById('ai-receipt-batch-code');
                if (batchInp && invCode && (!isAppendMode || !batchInp.value.trim())) {
                    batchInp.value = invCode;
                }
                const invDateStr = (parsed.invoiceDate || '').trim();
                const invDateInp = document.getElementById('ai-receipt-supp-invoice-date');
                if (invDateInp && /^\d{4}-\d{2}-\d{2}$/.test(invDateStr) && (!isAppendMode || !invDateInp.value)) {
                    invDateInp.value = invDateStr;
                }
                const noteInp = document.getElementById('ai-receipt-note');
                if (noteInp && invCode) {
                    const curNote = noteInp.value.trim();
                    if (!curNote) noteInp.value = `Phiếu ${invCode}`;
                    else if (!curNote.includes(invCode)) noteInp.value = `${curNote}, ${invCode}`;
                }

                const newMappedItems = (Array.isArray(parsed.items) && parsed.items.length ? parsed.items : [{ category: 'Mainboard', name: '', qty: 1, serial: '', importPrice: 0, warrantyMonths: 0 }]).map(it => {
                    const cost = Number(it.importPrice) || 0;
                    const suggestSell = cost > 0 ? Math.round((cost * 1.15) / 10000) * 10000 : 0;
                    let rawSn = String(it.serial || '').trim();
                    if (invCode && rawSn.toLowerCase() === invCode.toLowerCase()) rawSn = '';
                    return {
                        category: it.category || 'Mainboard',
                        name: it.name || '',
                        qty: Math.max(1, Number(it.qty) || 1),
                        serial: rawSn,
                        importPrice: cost,
                        sellPrice: suggestSell,
                        warrantyMonths: (it.warrantyMonths !== undefined && it.warrantyMonths !== null && it.warrantyMonths !== '') ? Math.max(0, Number(it.warrantyMonths) || 0) : 0
                    };
                });

                if (isAppendMode && aiParsedItems.length > 0 && aiParsedItems.some(x => (x.name || '').trim())) {
                    aiParsedItems = [...aiParsedItems, ...newMappedItems];
                } else {
                    aiParsedItems = newMappedItems;
                }

                renderAiParsedTable();
                updateAiReceiptSupplierAndTotals();
                setAiScanStatus(`AI đã bóc tách xong ${newMappedItems.length} dòng hàng từ "${parsed.supplier || 'NCC'}"! Kiểm tra lại rồi bấm "Nhập Toàn Bộ Vào Kho LCL".`, 'ok');
            } catch (err) {
                console.error(err);
                setAiScanStatus('Không đọc được tự động: ' + err.message + '. Bạn thử xoay thẳng chiều ảnh hoặc nhập nhanh vào bảng dưới.', 'err');
            }
        }

        function addEmptyAiParsedRow() {
            aiParsedItems.push({ category: 'Mainboard', name: '', qty: 1, serial: '', importPrice: 0, sellPrice: 0, warrantyMonths: 0 });
            renderAiParsedTable();
            updateAiReceiptSupplierAndTotals();
        }

        function updateAiParsedRow(idx, field, val) {
            if (!aiParsedItems[idx]) return;
            if (field === 'importPrice' || field === 'sellPrice') aiParsedItems[idx][field] = parseMoney(val);
            else if (field === 'qty') aiParsedItems[idx][field] = Math.max(1, Number(val) || 1);
            else if (field === 'warrantyMonths') aiParsedItems[idx][field] = Math.max(0, Number(val) || 0);
            else aiParsedItems[idx][field] = val;
            updateAiReceiptSupplierAndTotals();
        }

        function removeAiParsedRow(idx) {
            aiParsedItems.splice(idx, 1);
            renderAiParsedTable();
            updateAiReceiptSupplierAndTotals();
        }

        let showAiSerialColumn = false;

        function toggleAiSerialColumn() {
            showAiSerialColumn = !showAiSerialColumn;
            const btn = document.getElementById('btn-toggle-ai-serial-col');
            if (btn) {
                btn.innerHTML = showAiSerialColumn
                    ? '<i class="fa-solid fa-eye-slash mr-1"></i>Ẩn cột Serial'
                    : '<i class="fa-solid fa-barcode mr-1"></i>Hiện cột Serial';
            }
            document.querySelectorAll('.ai-serial-col').forEach(el => {
                if (showAiSerialColumn) el.classList.remove('hidden');
                else el.classList.add('hidden');
            });
        }

        function renderAiParsedTable() {
            const tbody = document.getElementById('ai-parsed-tbody');
            if (!tbody) return;
            if (aiParsedItems.some(x => (x.serial || '').trim())) {
                showAiSerialColumn = true;
            }
            document.querySelectorAll('.ai-serial-col').forEach(el => {
                if (showAiSerialColumn) el.classList.remove('hidden');
                else el.classList.add('hidden');
            });
            const btn = document.getElementById('btn-toggle-ai-serial-col');
            if (btn) {
                btn.innerHTML = showAiSerialColumn
                    ? '<i class="fa-solid fa-eye-slash mr-1"></i>Ẩn cột Serial'
                    : '<i class="fa-solid fa-barcode mr-1"></i>Hiện cột Serial';
            }

            // Datalist gợi ý tên sản phẩm có sẵn trong kho (kèm danh sách chuẩn hóa để tự khớp gần đúng)
            const oldDl = document.getElementById('ai-existing-item-names');
            if (oldDl) oldDl.remove();
            const existingStockMap = new Map();
            (appState.items || []).forEach(it => {
                const nm = (it.name || '').trim();
                if (!nm) return;
                if (!existingStockMap.has(nm)) {
                    existingStockMap.set(nm, { name: nm, category: it.category || '', count: 0 });
                }
                const st = String(it.status || '').toUpperCase();
                if (st === 'IN_STOCK' || st === 'AVAILABLE' || st === 'SẴN HÀNG' || (!st && Number(it.qty || 1) > 0)) {
                    existingStockMap.get(nm).count += Math.max(1, Number(it.qty || 1));
                }
            });
            const uniqueStockList = Array.from(existingStockMap.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));


            const normTokens = (s) => String(s || '')
                .toLowerCase()
                .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
                .replace(/đ/g, 'd')
                .replace(/ddram4/g, 'ddr4')
                .replace(/kingmaxx/g, 'kingmax')
                .replace(/fulllhen|fullhen/g, 'fuhlen')
                .replace(/[^a-z0-9]+/g, ' ')
                .trim()
                .split(/\s+/)
                .filter(t => t.length >= 2);

            const findClosestExistingItem = (rawName) => {
                const clean = String(rawName || '').trim();
                if (!clean) return null;
                const exact = existingStockMap.get(clean);
                if (exact) return { exact: true, match: exact };
                const tA = new Set(normTokens(clean));
                if (tA.size === 0) return null;
                let best = null;
                let bestScore = 0;
                uniqueStockList.forEach(cand => {
                    const tB = new Set(normTokens(cand.name));
                    if (tB.size === 0) return;
                    let inter = 0;
                    tA.forEach(t => { if (tB.has(t)) inter++; });
                    const score = (2 * inter) / (tA.size + tB.size);
                    if (score > bestScore) {
                        bestScore = score;
                        best = cand;
                    }
                });
                if (best && bestScore >= 0.55) return { exact: false, match: best, score: bestScore };
                return null;
            };

            window._aiStockSuggestList = uniqueStockList;
            window.applyAiMatchedStockItem = (idx, encodedName, encodedCat) => {
                if (!aiParsedItems[idx]) return;
                aiParsedItems[idx].name = decodeURIComponent(encodedName);
                const cat = decodeURIComponent(encodedCat || '');
                if (cat) aiParsedItems[idx].category = cat;
                renderAiParsedTable();
                showToast(`Đã khớp đúng tên kho: ${aiParsedItems[idx].name}`);
            };
            window.openAiStockSuggestDropdown = (idx, query) => {
                const dd = document.getElementById(`ai-suggest-dd-${idx}`);
                if (!dd) return;
                const qNorm = String(query || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').trim();
                const words = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
                const list = (window._aiStockSuggestList || []).filter(item => {
                    if (words.length === 0) return true;
                    const hay = `${item.name} ${item.category}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
                    return words.every(w => hay.includes(w));
                }).slice(0, 25);
                if (list.length === 0) {
                    dd.innerHTML = `<div class="px-3 py-2 text-[11px] text-slate-400 italic">Không có sản phẩm trùng khớp trong kho (sẽ tạo mới).</div>`;
                } else {
                    dd.innerHTML = list.map(item => `
                        <button type="button" onmousedown="event.preventDefault(); applyAiMatchedStockItem(${idx}, '${encodeURIComponent(item.name)}', '${encodeURIComponent(item.category || '')}')"
                            class="w-full text-left px-3 py-2 hover:bg-indigo-50 flex items-center justify-between gap-2 transition">
                            <div class="min-w-0">
                                <div class="text-xs font-bold text-slate-900 truncate">${item.name}</div>
                                <div class="text-[10px] text-slate-500">${item.category || 'Chưa phân loại'}</div>
                            </div>
                            <span class="shrink-0 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">Tồn: ${item.count}</span>
                        </button>
                    `).join('');
                }
                dd.classList.remove('hidden');
            };
            window.closeAiStockSuggestDropdown = (idx) => {
                const dd = document.getElementById(`ai-suggest-dd-${idx}`);
                if (dd) dd.classList.add('hidden');
            };

            const cats = getAllProductCategories();
            tbody.innerHTML = aiParsedItems.map((r, idx) => {
                const matchInfo = findClosestExistingItem(r.name);
                const hintHtml = matchInfo
                    ? (matchInfo.exact
                        ? `<div class="mt-1 text-[10px] font-bold text-emerald-700"><i class="fa-solid fa-circle-check mr-1"></i>Đã khớp kho (Tồn: ${matchInfo.match.count} SP)</div>`
                        : `<div class="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                               <button type="button" onclick="applyAiMatchedStockItem(${idx}, '${encodeURIComponent(matchInfo.match.name)}', '${encodeURIComponent(matchInfo.match.category)}')" class="px-2 py-0.5 rounded-md bg-amber-100 hover:bg-amber-200 border border-amber-300 text-amber-900 font-bold text-left">
                                   <i class="fa-solid fa-wand-magic-sparkles mr-1"></i>Khớp SP kho: ${matchInfo.match.name} (Tồn ${matchInfo.match.count})
                               </button>
                           </div>`)
                    : '';
                return `
                <tr class="hover:bg-blue-50/40">
                    <td class="p-1.5 text-center font-bold text-slate-400">${idx + 1}</td>
                    <td class="p-1.5">
                        <select onchange="updateAiParsedRow(${idx}, 'category', this.value)" class="w-full px-1.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-medium">
                            ${cats.map(c => `<option value="${c}" ${r.category === c ? 'selected' : ''}>${c}</option>`).join('')}
                        </select>
                    </td>
                    <td class="p-1.5 relative">
                        <div class="relative">
                            <input type="text" autocomplete="off" value="${(r.name || '').replace(/"/g, '&quot;')}" title="${(r.name || '').replace(/"/g, '&quot;')}"
                                onfocus="openAiStockSuggestDropdown(${idx}, this.value)"
                                oninput="updateAiParsedRow(${idx}, 'name', this.value); openAiStockSuggestDropdown(${idx}, this.value)"
                                onblur="setTimeout(() => closeAiStockSuggestDropdown(${idx}), 180)"
                                placeholder="Gõ từ khóa (VD: màn hình, nguồn, ram...) để lọc SP kho..."
                                class="w-full min-w-[300px] px-2.5 py-1.5 rounded-lg border border-slate-300 focus:border-indigo-500 focus:outline-none font-bold text-slate-900">
                            <div id="ai-suggest-dd-${idx}" class="hidden absolute left-0 right-0 top-full mt-1 z-[80] max-h-60 overflow-y-auto bg-white border border-indigo-200 rounded-xl shadow-2xl divide-y divide-slate-100"></div>
                        </div>
                        ${hintHtml}
                    </td>
                    <td class="p-1.5">
                        <input type="number" min="1" value="${r.qty || 1}" onchange="updateAiParsedRow(${idx}, 'qty', this.value)" class="w-14 px-1 py-1.5 rounded-lg border border-slate-200 text-center font-extrabold text-slate-900">
                    </td>
                    <td class="p-1.5 ai-serial-col ${showAiSerialColumn ? '' : 'hidden'}">
                        <input type="text" value="${r.serial || ''}" oninput="updateAiParsedRow(${idx}, 'serial', this.value)" placeholder="Mã SN..." class="w-28 px-2 py-1.5 rounded-lg border border-slate-200 font-mono-code">
                    </td>
                    <td class="p-1.5">
                        <input type="text" value="${formatDots(r.importPrice)}" oninput="formatMoneyInput(this); updateAiParsedRow(${idx}, 'importPrice', this.value)" class="w-28 px-2 py-1.5 rounded-lg border border-slate-200 font-bold text-right">
                    </td>
                    <td class="p-1.5">
                        <input type="text" value="${formatDots(r.sellPrice)}" oninput="formatMoneyInput(this); updateAiParsedRow(${idx}, 'sellPrice', this.value)" class="w-28 px-2 py-1.5 rounded-lg border border-slate-200 font-bold text-red-600 text-right">
                    </td>
                    <td class="p-1.5">
                        <input type="number" min="0" value="${r.warrantyMonths ?? 0}" onchange="updateAiParsedRow(${idx}, 'warrantyMonths', this.value)" class="w-14 px-1 py-1.5 rounded-lg border border-slate-200 text-center font-semibold">
                    </td>
                    <td class="p-1.5 text-center">
                        <button type="button" onclick="removeAiParsedRow(${idx})" title="Xóa dòng này" class="text-rose-600 hover:bg-rose-50 rounded-lg p-1.5"><i class="fa-solid fa-xmark"></i></button>
                    </td>
                </tr>
                `;
            }).join('');
            updateAiReceiptSupplierAndTotals();
        }

        function commitAiParsedItemsToInventory() {
            const valid = aiParsedItems.filter(r => (r.name || '').trim());
            if (valid.length === 0) {
                showToast('Chưa có dòng sản phẩm hợp lệ để nhập kho!', 'error');
                return;
            }
            const supplierName = (document.getElementById('ai-receipt-supplier-name')?.value || '').trim() || 'Nhà cung cấp lẻ';
            const importDate = document.getElementById('ai-receipt-date')?.value || getTodayStr();
            const supplierInvoiceDate = document.getElementById('ai-receipt-supp-invoice-date')?.value || importDate;
            const rawAiBatch = (document.getElementById('ai-receipt-batch-code')?.value || '').trim();
            const importBatchCode = rawAiBatch || generateImportBatchCode(supplierInvoiceDate);
            const receiptNote = (document.getElementById('ai-receipt-note')?.value || '').trim();
            const prepaidInputAmt = parseMoney(document.getElementById('ai-receipt-prepaid')?.value);
            let remainingPrepaidPool = prepaidInputAmt;

            const excelMeta = window._excelImportedMeta || null;
            let suppObj = appState.customers.find(c => (c.name || '').trim().toLowerCase() === supplierName.toLowerCase());
            if (!suppObj) {
                suppObj = {
                    id: generateUniqueId('SUPP', appState.customers),
                    role: 'SUPPLIER',
                    name: supplierName,
                    phone: excelMeta?.supplierPhone || '',
                    tax: '',
                    address: excelMeta?.supplierAddress || '',
                    note: excelMeta?.supplierNote || 'Tự động tạo từ AI Quét Phiếu / Excel'
                };
                appState.customers.unshift(suppObj);
            } else {
                if (suppObj.role === 'CUSTOMER') suppObj.role = 'BOTH';
                if (excelMeta?.supplierPhone && !suppObj.phone) suppObj.phone = excelMeta.supplierPhone;
                if (excelMeta?.supplierAddress && !suppObj.address) suppObj.address = excelMeta.supplierAddress;
            }

            // Nếu file Excel sổ công nợ có "Dư đầu kỳ" > 0, ghi thẳng vào số dư đầu kỳ của NCC (không tạo mã SP ảo)
            if (excelMeta && Number(excelMeta.openingDebt) > 0) {
                const openAmt = Math.round(Number(excelMeta.openingDebt));
                const paidOpen = Math.min(openAmt, Math.max(0, remainingPrepaidPool));
                remainingPrepaidPool = Math.max(0, remainingPrepaidPool - paidOpen);
                suppObj.openingPayableDebt = Math.max(0, openAmt - paidOpen);
            }
            window._excelImportedMeta = null;

            let totalAdded = 0;
            valid.forEach((r, idx) => {
                const qty = Math.max(1, Number(r.qty) || 1);
                for (let q = 0; q < qty; q++) {
                    const unitCost = Math.max(0, Number(r.importPrice) || 0);
                    const paidForThisUnit = Math.min(unitCost, Math.max(0, remainingPrepaidPool));
                    remainingPrepaidPool = Math.max(0, remainingPrepaidPool - paidForThisUnit);
                    const isUnitPaid = (unitCost - paidForThisUnit) <= 0;
                    const newItemId = 'SP-' + Date.now().toString().slice(-5) + '-' + (idx + 1) + (qty > 1 ? '-' + (q + 1) : '');
                    if (paidForThisUnit > 0) {
                        if (!window._aiPrepaidAllocations) window._aiPrepaidAllocations = [];
                        window._aiPrepaidAllocations.push({ itemId: newItemId, amount: paidForThisUnit });
                    }
                    appState.items.unshift({
                        id: newItemId,
                        category: r.category || 'Mainboard',
                        name: r.name.trim(),
                        serial: (r.serial || '').trim(),
                        condition: 'New Seal 100%',
                        cpu: '', ram: '', ssd: '', gpu: '',
                        specsText: receiptNote ? `Ghi chú nhập: ${receiptNote}` : '',
                        imageUrl: `https://placehold.co/240x180/eff6ff/1d4ed8?text=${encodeURIComponent(r.name.slice(0, 16))}`,
                        supplierId: suppObj.id,
                        importDate,
                        supplierInvoiceDate,
                        importBatchCode,
                        importPrice: unitCost,
                        importPaidAmount: paidForThisUnit,
                        sellPrice: Number(r.sellPrice) || 0,
                        importPaid: isUnitPaid,
                        suppWarrantyMonths: Math.max(0, Number(r.warrantyMonths ?? 0)),
                        custWarrantyMonths: Math.max(0, Number(r.warrantyMonths ?? 0)),
                        status: 'AVAILABLE',
                        customerId: null,
                        orderId: null,
                        soldDate: null,
                        upgrades: []
                    });
                    totalAdded++;
                }
            });

            const actualPrepaidApplied = (window._aiPrepaidAllocations || []).reduce((s, a) => s + a.amount, 0);
            if (actualPrepaidApplied > 0) {
                if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
                appState.supplierPayments.unshift({
                    id: generateUniqueId('TTNCC', appState.supplierPayments),
                    date: supplierInvoiceDate,
                    supplierId: suppObj.id,
                    amount: actualPrepaidApplied,
                    mode: 'PREPAID_ON_IMPORT',
                    batchCodes: [importBatchCode],
                    allocations: window._aiPrepaidAllocations || [],
                    note: receiptNote ? `Trả trước khi nhập phiếu ${importBatchCode} (${receiptNote})` : `Trả trước khi nhập phiếu ${importBatchCode}`
                });
            }
            window._aiPrepaidAllocations = [];
            aiParsedItems = [];
            if (window.LCLAutoDraft) window.LCLAutoDraft.clear('AI_IMPORT_RECEIPT');
            saveState();
            closeModal('modal-ai-scan-receipt');
            renderInventory();
            renderSuppliersTable();
            renderDashboard();
            showToast(`Đã nhập ${totalAdded} sản phẩm (Phiếu ${importBatchCode}) từ ${suppObj.name} vào Kho!`);
        }

