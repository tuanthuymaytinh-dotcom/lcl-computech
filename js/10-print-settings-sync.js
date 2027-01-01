/* ==================== 10-print-settings-sync.js ==================== */
/* Logo, A4/A5/thermal K80/K58 print engine, settings, backup, bootstrap, GAS cloud sync */
        // ==================== LOGO & PRINT TEMPLATES (PHIẾU BÁO GIÁ CÓ CỘT HÌNH ẢNH + ĐÚNG THỨ TỰ CỘT) ====================
        function getCompanyLogoHtml(customClass = 'w-20 h-16') {
            if (appState?.customLogoDataUrl) {
                return `<img src="${appState.customLogoDataUrl}" alt="LCL COMPUTECH" class="${customClass} object-contain">`;
            }
            return `
                <svg viewBox="0 0 120 95" class="${customClass}">
                    <path d="M12 12 H76 Q84 12 86 20 L96 68 H112 Q116 68 116 72 Q116 76 112 76 H26 Q18 76 16 68 L6 20 Q4 12 12 12 Z" fill="none" stroke="#dc2626" stroke-width="7" stroke-linejoin="round"/>
                    <text x="50" y="53" text-anchor="middle" fill="#dc2626" font-family="Arial Black, sans-serif" font-weight="900" font-size="25" letter-spacing="1">LCL</text>
                    <text x="60" y="90" text-anchor="middle" fill="#dc2626" font-family="Arial, sans-serif" font-weight="800" font-style="italic" font-size="13" letter-spacing="1">COMPUTECH</text>
                </svg>
            `;
        }

        function getPrintCompanyHeaderHtml() {
            return `
                <div class="flex items-start gap-4 border-b-2 border-red-600 pb-3 mb-4">
                    <div class="w-24 h-20 border border-red-200 rounded-xl p-1.5 flex items-center justify-center shrink-0 bg-white">
                        ${getCompanyLogoHtml('w-full h-full')}
                    </div>
                    <div class="flex-1 text-xs space-y-0.5">
                        <div class="text-base font-extrabold text-slate-900 uppercase tracking-tight">${COMPANY_INFO.fullName}</div>
                        <div class="font-bold text-red-600">${COMPANY_INFO.brandName} — THẾ GIỚI LAPTOP, PC & LINH KIỆN CŨ - MỚI</div>
                        <div><strong>MST:</strong> ${COMPANY_INFO.taxCode} • <strong>Email:</strong> ${COMPANY_INFO.email}</div>
                        <div><strong>Địa chỉ:</strong> ${COMPANY_INFO.address}</div>
                        <div><strong>Số TK:</strong> <span class="font-bold text-blue-800">${COMPANY_INFO.bankName} ${COMPANY_INFO.bankAccount}</span> (${COMPANY_INFO.fullName})</div>
                    </div>
                </div>
            `;
        }

        function openPrintCenterModal() {
            renderPrintCenterLists();
            openModal('modal-print-center');
        }

        function renderPrintCenterLists() {
            const oq = (document.getElementById('print-center-order-search')?.value || '').trim().toLowerCase();
            const iq = (document.getElementById('print-center-item-search')?.value || '').trim().toLowerCase();

            const ordersBox = document.getElementById('print-center-orders-list');
            if (ordersBox) {
                const orders = appState.orders.filter(o => {
                    const c = appState.customers.find(x => x.id === o.customerId);
                    return !oq || `${o.id} ${c?.name || ''}`.toLowerCase().includes(oq);
                }).slice(0, 10);
                ordersBox.innerHTML = orders.map(o => {
                    const c = appState.customers.find(x => x.id === o.customerId);
                    return `
                        <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                            <div>
                                <div class="font-bold text-slate-900">${o.id} — ${c?.name || 'Khách lẻ'}</div>
                                <div class="text-[10px] text-slate-500">${formatDate(o.date)} • ${formatVND(o.total)}</div>
                            </div>
                            <button onclick="openInvoicePrintPreview('${o.id}')" class="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold text-[10px]">In Hóa Đơn</button>
                        </div>
                    `;
                }).join('');
            }

            const itemsBox = document.getElementById('print-center-items-list');
            if (itemsBox) {
                const items = appState.items.filter(it => !iq || `${it.name} ${it.serial} ${it.id}`.toLowerCase().includes(iq)).slice(0, 10);
                itemsBox.innerHTML = items.map(it => `
                    <div class="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                        <div class="min-w-0">
                            <div class="font-bold text-slate-900 truncate">${it.name}</div>
                            <div class="text-[10px] text-slate-500">${formatSerialDisplay(it)}</div>
                        </div>
                        <div class="flex gap-1 shrink-0">
                            <button onclick="printBarcodeLabel('${it.id}')" class="px-2 py-1 rounded-lg bg-slate-800 text-white font-bold text-[10px]">In Tem</button>
                            <button onclick="printImportSlip('${it.id}')" class="px-2 py-1 rounded-lg bg-amber-600 text-white font-bold text-[10px]">Phiếu Nhập</button>
                        </div>
                    </div>
                `).join('');
            }
        }

        // ==================== QUẢN LÝ KHỔ GIẤY IN ĐA NĂNG (A4 / A5 / NHIỆT K80 XPRINTER 360B / K58 / TEM 58x40) ====================
        const PRINT_PAPER_STORAGE_KEY = 'lcl_print_paper_size';

        function getSavedPrintPaperSize() {
            try {
                const v = (localStorage.getItem(PRINT_PAPER_STORAGE_KEY) || 'A4').trim().toUpperCase();
                if (['A4', 'A5', 'K80', 'K58'].includes(v)) return v;
            } catch (e) {}
            return 'A4';
        }

        function measureThermalPageHeightMm(el) {
            const px = el ? Math.max(el.scrollHeight || 0, Math.ceil(el.getBoundingClientRect().height || 0)) : 0;
            if (!px) return 260;
            return Math.max(90, Math.ceil(px / 3.7795) + 16);
        }

        function updateDynamicPrintPageStyle(paperSize, customHeightMm = 0) {
            let styleEl = document.getElementById('lcl-dynamic-page-style');
            if (!styleEl) {
                styleEl = document.createElement('style');
                styleEl.id = 'lcl-dynamic-page-style';
                document.head.appendChild(styleEl);
            }
            if (paperSize === 'K80') {
                const hMm = customHeightMm > 0 ? customHeightMm : 297;
                styleEl.textContent = `@page { size: 80mm ${hMm}mm; margin: 0mm; }`;
            } else if (paperSize === 'K58') {
                const hMm = customHeightMm > 0 ? customHeightMm : 297;
                styleEl.textContent = `@page { size: 58mm ${hMm}mm; margin: 0mm; }`;
            } else if (paperSize === 'A5') {
                styleEl.textContent = '@page { size: A5 portrait; margin: 6mm; }';
            } else if (paperSize === 'LABEL_58x40') {
                styleEl.textContent = '@page { size: 58mm 40mm; margin: 1mm; }';
            } else {
                styleEl.textContent = '@page { size: A4 portrait; margin: 8mm; }';
            }
        }

        function syncThermalDynamicPageHeight() {
            const pSize = window._activePrintPaperSize;
            if (pSize !== 'K80' && pSize !== 'K58') return;
            const receiptEl = document.querySelector('#print-area-container .lcl-thermal-receipt');
            if (!receiptEl) return;
            const hMm = measureThermalPageHeightMm(receiptEl);
            updateDynamicPrintPageStyle(pSize, hMm);
        }

        function syncPrintPaperToolbarUI(paperSize, supportsThermal, fixedLabelText = '') {
            const bar = document.getElementById('print-paper-size-bar');
            const fixedBadge = document.getElementById('print-paper-fixed-badge');
            const tip = document.getElementById('print-thermal-tip');
            const tipSize = document.getElementById('print-thermal-tip-size');

            if (paperSize === 'LABEL_58x40') {
                if (bar) bar.classList.add('hidden');
                if (fixedBadge) {
                    fixedBadge.textContent = fixedLabelText || 'Tem nhiệt 58×40mm';
                    fixedBadge.classList.remove('hidden');
                }
                if (tip) tip.classList.add('hidden');
                return;
            }

            if (bar) bar.classList.remove('hidden');
            if (fixedBadge) fixedBadge.classList.add('hidden');

            if (bar) {
                bar.querySelectorAll('.print-paper-btn').forEach(btn => {
                    const p = btn.dataset.paper;
                    const isThermalBtn = (p === 'K80' || p === 'K58');
                    if (isThermalBtn && !supportsThermal) {
                        btn.classList.add('hidden');
                        return;
                    }
                    btn.classList.remove('hidden');
                    if (p === paperSize) {
                        btn.className = 'print-paper-btn px-2.5 py-1 rounded-lg bg-slate-900 text-white shadow-2xs transition';
                    } else {
                        btn.className = 'print-paper-btn px-2.5 py-1 rounded-lg text-slate-700 hover:bg-white transition';
                    }
                });
            }

            if (tip) {
                if (paperSize === 'K80' || paperSize === 'K58') {
                    tip.classList.remove('hidden');
                    if (tipSize) tipSize.textContent = paperSize === 'K80' ? 'K80 — 80mm' : 'K58 — 58mm';
                } else {
                    tip.classList.add('hidden');
                }
            }
        }

        function renderThermalReceiptHtml(context, paperSize) {
            const isK58 = paperSize === 'K58';
            const sizeClass = isK58 ? 'lcl-thermal-k58' : 'lcl-thermal-k80';
            const qrSize = isK58 ? '88px' : '104px';
            const d = context?.thermalData || {};

            const headerHtml = `
                <div style="text-align:center;margin-bottom:4px;">
                    <div style="font-size:${isK58 ? '13px' : '15px'};font-weight:900;letter-spacing:0.3px;">${COMPANY_INFO.brandName}</div>
                    <div style="font-size:${isK58 ? '9px' : '10px'};font-weight:700;">${COMPANY_INFO.fullName}</div>
                    <div style="font-size:${isK58 ? '9px' : '10px'};">MST: ${COMPANY_INFO.taxCode}</div>
                    <div style="font-size:${isK58 ? '8.5px' : '9.5px'};line-height:1.25;">Lô 08-06 Đặng Thí, Hàm Rồng, Thanh Hoá</div>
                    <div style="font-size:${isK58 ? '8.5px' : '9.5px'};">Email: ${COMPANY_INFO.email}</div>
                </div>
                <hr class="lcl-thermal-hr-solid">
                <div style="text-align:center;margin:4px 0;">
                    <div style="font-size:${isK58 ? '11.5px' : '13px'};font-weight:900;text-transform:uppercase;">${d.docTitle || 'PHIẾU GIAO DỊCH'}</div>
                    <div style="font-size:${isK58 ? '9.5px' : '10.5px'};">Số: <strong>${d.docCode || '—'}</strong></div>
                    <div style="font-size:${isK58 ? '9px' : '10px'};">Ngày: ${d.dateTimeText || formatDate(getTodayStr())}</div>
                    ${d.subMeta ? `<div style="font-size:${isK58 ? '9px' : '10px'};">${d.subMeta}</div>` : ''}
                </div>
                <hr class="lcl-thermal-hr">
                <div style="font-size:${isK58 ? '9.5px' : '10.5px'};margin-bottom:4px;">
                    <div><strong>${d.partnerLabel || 'Khách hàng'}:</strong> ${d.partnerName || 'Khách lẻ'}</div>
                    ${d.partnerPhone ? `<div><strong>SĐT:</strong> ${d.partnerPhone}</div>` : ''}
                    ${d.partnerAddress ? `<div style="line-height:1.25;"><strong>ĐC:</strong> ${d.partnerAddress}</div>` : ''}
                    ${d.noteText ? `<div style="line-height:1.25;"><strong>Ghi chú:</strong> ${d.noteText}</div>` : ''}
                </div>
                <hr class="lcl-thermal-hr-solid">
            `;

            let bodyHtml = '';
            if (Array.isArray(d.items) && d.items.length > 0) {
                bodyHtml += d.items.map((it, idx) => {
                    const metaParts = [];
                    if (it.warrantyText) metaParts.push(`BH: ${it.warrantyText}`);
                    if (it.serials && it.serials.length) metaParts.push(`SN: ${it.serials.join(', ')}`);
                    if (it.subInfo) metaParts.push(it.subInfo);
                    const tagPrefix = it.tag ? `[${it.tag}] ` : '';
                    const feeSuffix = it.feePerUnit > 0 ? ` (KH -${formatDots(it.feePerUnit)})` : '';
                    const signPrefix = it.sign || '';
                    return `
                        <div style="padding:3px 0;border-bottom:1px dotted #000;">
                            <div style="font-weight:700;line-height:1.25;word-break:break-word;">${idx + 1}. ${tagPrefix}${it.name}</div>
                            ${metaParts.length ? `<div style="font-size:${isK58 ? '8.5px' : '9.5px'};line-height:1.2;word-break:break-word;">${metaParts.join(' • ')}</div>` : ''}
                            <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;margin-top:1px;">
                                <span style="font-size:${isK58 ? '9.5px' : '10.5px'};">${it.qty} × ${formatDots(it.unitPrice)} đ${feeSuffix}</span>
                                <span style="font-weight:800;white-space:nowrap;">${signPrefix}${formatDots(it.lineTotal)} đ</span>
                            </div>
                        </div>
                    `;
                }).join('');
            } else if (Array.isArray(d.detailRows) && d.detailRows.length > 0) {
                bodyHtml += d.detailRows.map(row => `
                    <div style="padding:2.5px 0;border-bottom:1px dotted #000;word-break:break-word;">
                        <strong>${row.label}:</strong> ${row.value}
                    </div>
                `).join('');
            }

            let totalsHtml = '';
            if (Array.isArray(d.summaryRows) && d.summaryRows.length > 0) {
                totalsHtml += '<div style="margin-top:5px;">';
                d.summaryRows.forEach(row => {
                    const boldStyle = row.bold ? `font-weight:900;font-size:${isK58 ? '11.5px' : '12.5px'};padding-top:3px;border-top:1px solid #000;margin-top:3px;` : `font-weight:${row.strong ? '700' : '500'};padding:1.5px 0;`;
                    totalsHtml += `
                        <div style="display:flex;justify-content:space-between;align-items:baseline;gap:6px;${boldStyle}">
                            <span>${row.label}</span>
                            <span style="white-space:nowrap;">${row.value}</span>
                        </div>
                    `;
                });
                if (d.amountInWords) {
                    totalsHtml += `<div style="font-size:${isK58 ? '8.5px' : '9.5px'};font-style:italic;margin-top:4px;line-height:1.25;">Bằng chữ: ${d.amountInWords}</div>`;
                }
                totalsHtml += '</div>';
            }

            let qrHtml = '';
            if (d.showQr && d.vietQrUrl) {
                const thermalQrUrl = String(d.vietQrUrl).replace('-compact2.png', '-qr_only.png');
                qrHtml = `
                    <hr class="lcl-thermal-hr">
                    <div style="text-align:center;margin:3px 0;">
                        <img src="${thermalQrUrl}" onload="if(typeof syncThermalDynamicPageHeight==='function') syncThermalDynamicPageHeight()" onerror="if(this.src!=='${d.vietQrUrl}'){this.src='${d.vietQrUrl}';}else{this.style.display='none';}" alt="VietQR MB Bank" style="width:${qrSize};height:${qrSize};object-fit:contain;margin:0 auto;display:block;border:1px solid #000;padding:2px;background:#fff;">
                        <div style="font-size:${isK58 ? '9px' : '10px'};font-weight:800;margin-top:2px;">${COMPANY_INFO.bankName}: ${COMPANY_INFO.bankAccount}</div>
                        <div style="font-size:${isK58 ? '8px' : '9px'};">${COMPANY_INFO.bankOwner}</div>
                    </div>
                `;
            }

            const footerHtml = `
                <hr class="lcl-thermal-hr">
                ${d.warrantyNote !== false ? `
                    <div style="font-size:${isK58 ? '8.5px' : '9px'};line-height:1.25;margin-bottom:4px;">
                        <strong>Lưu ý BH:</strong> Giữ phiếu &amp; nguyên tem BH trên SP. Chỉ BH phần cứng, không BH dữ liệu, rơi vỡ, ẩm ướt, cháy nổ.
                    </div>
                ` : ''}
                ${d.extraFooterNote ? `<div style="font-size:${isK58 ? '8.5px' : '9.5px'};line-height:1.25;margin-bottom:4px;">${d.extraFooterNote}</div>` : ''}
                <div style="display:flex;justify-content:space-between;text-align:center;font-size:${isK58 ? '9px' : '10px'};font-weight:700;margin-top:6px;">
                    <div style="width:48%;">${d.leftSign || 'Khách hàng'}<div style="height:26px;"></div></div>
                    <div style="width:48%;">${d.rightSign || 'LCL COMPUTECH'}<div style="height:26px;"></div></div>
                </div>
                <div style="text-align:center;font-size:${isK58 ? '9px' : '10px'};font-weight:700;margin-top:4px;">Cảm ơn Quý khách đã tin tưởng LCL!</div>
            `;

            return `<div class="lcl-thermal-receipt ${sizeClass}">${headerHtml}${bodyHtml}${totalsHtml}${qrHtml}${footerHtml}</div>`;
        }

        function applyActivePrintPreview(paperSize) {
            const ctx = window._activePrintContext;
            if (!ctx) return;

            let effectiveSize = paperSize;
            if (ctx.type === 'LABEL_58x40') {
                effectiveSize = 'LABEL_58x40';
            } else if (!ctx.supportsThermal && (effectiveSize === 'K80' || effectiveSize === 'K58')) {
                effectiveSize = 'A4';
            }

            window._activePrintPaperSize = effectiveSize;
            updateDynamicPrintPageStyle(effectiveSize);
            syncPrintPaperToolbarUI(effectiveSize, Boolean(ctx.supportsThermal), ctx.fixedLabelText || '');

            const titleEl = document.getElementById('print-preview-title');
            if (titleEl && ctx.title) titleEl.textContent = ctx.title;

            const container = document.getElementById('print-area-container');
            if (!container) return;

            if (effectiveSize === 'K80' || effectiveSize === 'K58') {
                container.innerHTML = renderThermalReceiptHtml(ctx, effectiveSize);
                requestAnimationFrame(() => syncThermalDynamicPageHeight());
                setTimeout(() => syncThermalDynamicPageHeight(), 180);
            } else {
                const rawHtml = typeof ctx.renderStandardHtml === 'function' ? ctx.renderStandardHtml(effectiveSize) : (ctx.standardHtml || '');
                container.innerHTML = effectiveSize === 'A5'
                    ? `<div class="lcl-paper-a5">${rawHtml}</div>`
                    : rawHtml;
            }
        }

        function triggerManagedPrint() {
            const pSize = window._activePrintPaperSize || 'A4';
            const ctx = window._activePrintContext;
            if ((pSize !== 'K80' && pSize !== 'K58') || !ctx) {
                window.print();
                return;
            }

            const paperWidthMm = pSize === 'K58' ? 58 : 80;
            const padCss = pSize === 'K58' ? '1.5mm 2mm 6mm 2mm' : '2mm 3mm 6mm 3mm';
            const receiptHtml = renderThermalReceiptHtml(ctx, pSize);

            const oldFrame = document.getElementById('lcl-thermal-print-iframe');
            if (oldFrame) oldFrame.remove();

            const iframe = document.createElement('iframe');
            iframe.id = 'lcl-thermal-print-iframe';
            iframe.style.position = 'fixed';
            iframe.style.left = '-9999px';
            iframe.style.top = '0';
            iframe.style.width = `${paperWidthMm}mm`;
            iframe.style.height = '10px';
            iframe.style.border = '0';
            iframe.style.visibility = 'hidden';
            document.body.appendChild(iframe);

            const doc = iframe.contentDocument || iframe.contentWindow.document;
            doc.open();
            doc.write(`<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="UTF-8">
<title>${ctx.title || 'Hóa đơn LCL COMPUTECH'}</title>
<style id="iframe-page-style">@page { size: ${paperWidthMm}mm 297mm; margin: 0mm; }</style>
<style>
  * { box-sizing: border-box; }
  html, body {
    margin: 0 !important;
    padding: 0 !important;
    width: ${paperWidthMm}mm !important;
    background: #ffffff !important;
    color: #000000 !important;
    font-family: Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact !important;
    print-color-adjust: exact !important;
  }
  .lcl-thermal-receipt {
    width: ${paperWidthMm}mm !important;
    max-width: ${paperWidthMm}mm !important;
    margin: 0 !important;
    padding: ${padCss} !important;
    border: none !important;
    border-radius: 0 !important;
    background: #ffffff !important;
    color: #000000 !important;
    line-height: 1.32;
    font-size: ${pSize === 'K58' ? '10px' : '11px'};
  }
  .lcl-thermal-hr { border: 0; border-top: 1px dashed #000000; margin: 4px 0; }
  .lcl-thermal-hr-solid { border: 0; border-top: 1.5px solid #000000; margin: 4px 0; }
  img { filter: contrast(1.25); }
</style>
</head>
<body>${receiptHtml}
</body>
</html>`);
            doc.close();

            let printed = false;
            const executeIframePrint = () => {
                if (printed) return;
                printed = true;
                try {
                    const bodyEl = doc.querySelector('.lcl-thermal-receipt') || doc.body;
                    const measuredPx = Math.max(bodyEl.scrollHeight || 0, Math.ceil(bodyEl.getBoundingClientRect().height || 0));
                    const exactHeightMm = Math.max(85, Math.ceil(measuredPx / 3.7795) + 12);
                    const pStyle = doc.getElementById('iframe-page-style');
                    if (pStyle) {
                        pStyle.textContent = `@page { size: ${paperWidthMm}mm ${exactHeightMm}mm; margin: 0mm; }`;
                    }
                    iframe.style.height = `${exactHeightMm}mm`;
                    iframe.contentWindow.focus();
                    iframe.contentWindow.print();
                } catch (err) {
                    console.error('Lỗi in nhiệt iframe, chuyển về window.print():', err);
                    syncThermalDynamicPageHeight();
                    window.print();
                }
                setTimeout(() => {
                    const f = document.getElementById('lcl-thermal-print-iframe');
                    if (f) f.remove();
                }, 4000);
            };

            const imgs = Array.from(doc.querySelectorAll('img'));
            if (imgs.length === 0) {
                setTimeout(executeIframePrint, 80);
            } else {
                let pending = imgs.length;
                const onDone = () => {
                    pending -= 1;
                    if (pending <= 0) setTimeout(executeIframePrint, 60);
                };
                imgs.forEach(img => {
                    if (img.complete) onDone();
                    else {
                        img.addEventListener('load', onDone, { once: true });
                        img.addEventListener('error', onDone, { once: true });
                    }
                });
                setTimeout(executeIframePrint, 1500);
            }
        }

        function setPrintPaperSize(paperSize) {
            const normalized = ['A4', 'A5', 'K80', 'K58'].includes(paperSize) ? paperSize : 'A4';
            try { localStorage.setItem(PRINT_PAPER_STORAGE_KEY, normalized); } catch (e) {}
            applyActivePrintPreview(normalized);
        }

        function showManagedPrintPreview(context) {
            window._activePrintContext = context;
            const saved = getSavedPrintPaperSize();
            const initialSize = context.type === 'LABEL_58x40'
                ? 'LABEL_58x40'
                : (context.supportsThermal ? saved : (saved === 'A5' ? 'A5' : 'A4'));
            applyActivePrintPreview(initialSize);
            openModal('modal-print-preview');
            if (initialSize === 'K80' || initialSize === 'K58') {
                setTimeout(() => syncThermalDynamicPageHeight(), 120);
            }
        }

        function openInvoicePrintPreview(orderId) {
            const o = appState.orders.find(x => x.id === orderId);
            if (!o) return;
            const c = appState.customers.find(x => x.id === o.customerId);
            const debt = Math.max(0, (o.total || 0) - (o.paidAmount || 0));
            const vietQrUrl = `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?amount=${Math.max(0, o.total)}&addInfo=${encodeURIComponent(o.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}`;

            const groupedPrintMap = new Map();
            (o.items || []).forEach(oi => {
                const oiWarr = (oi.warrantyMonths !== undefined && oi.warrantyMonths !== null && oi.warrantyMonths !== '') ? Number(oi.warrantyMonths) : 0;
                const invRef = appState.items.find(x => x.id === oi.itemId);
                const rawSpecs = (oi.specsText || (invRef ? getItemFullSpecs(invRef) : '') || '').trim();
                const resolvedSpecs = /(ghi chú nhập|import từ|dư đầu kỳ|đã trả trong kỳ)/i.test(rawSpecs) ? '' : rawSpecs;
                const oiSn = String(oi.serial || invRef?.serial || '').trim();

                if (oi.comboGroupId) {
                    const cKey = `COMBO__${oi.comboGroupId}`;
                    if (!groupedPrintMap.has(cKey)) {
                        groupedPrintMap.set(cKey, {
                            isCombo: true,
                            name: oi.comboTitle || 'Bộ PC Lắp Ráp Trọn Gói LCL',
                            subDesc: '',
                            qty: 1,
                            price: 0,
                            warrantyMonths: 0,
                            note: 'Trọn bộ',
                            partsMap: new Map()
                        });
                    }
                    const entry = groupedPrintMap.get(cKey);
                    entry.price += Number(oi.price) || 0;
                    const partKey = `${(oi.name || '').trim()}__${oiWarr}`;
                    if (!entry.partsMap.has(partKey)) {
                        entry.partsMap.set(partKey, {
                            name: oi.name || 'Linh kiện',
                            qty: 0,
                            warrantyMonths: oiWarr
                        });
                    }
                    entry.partsMap.get(partKey).qty += 1;
                    return;
                }

                const pKey = `${(oi.name || '').trim()}__${resolvedSpecs}__${Number(oi.price) || 0}__${oiWarr}__${(oi.note || '').trim()}`;
                if (!groupedPrintMap.has(pKey)) {
                    groupedPrintMap.set(pKey, {
                        isCombo: false,
                        name: oi.name,
                        subDesc: resolvedSpecs,
                        qty: 0,
                        price: Number(oi.price) || 0,
                        warrantyMonths: oiWarr,
                        note: oi.note || '',
                        serials: []
                    });
                }
                const gEntry = groupedPrintMap.get(pKey);
                gEntry.qty += 1;
                if (oiSn && !isNoSerial(oiSn) && !gEntry.serials.includes(oiSn)) gEntry.serials.push(oiSn);
            });

            const groupedLines = Array.from(groupedPrintMap.values());
            const rowsHtml = groupedLines.map((line, idx) => {
                if (line.isCombo) {
                    const parts = Array.from(line.partsMap.values());
                    const rowSpan = 1 + parts.length;
                    const headerRow = `
                        <tr class="bg-slate-50 font-bold">
                            <td rowspan="${rowSpan}" class="border border-slate-400 py-2 px-1.5 text-center align-middle bg-white">${idx + 1}</td>
                            <td class="border border-slate-400 py-2 px-2.5 text-slate-900">${line.name}</td>
                            <td class="border border-slate-400 py-2 px-1.5 text-center whitespace-nowrap">${line.qty}</td>
                            <td rowspan="${rowSpan}" class="border border-slate-400 py-2 px-2 text-right align-middle whitespace-nowrap bg-white">${formatDots(line.price)}</td>
                            <td rowspan="${rowSpan}" class="border border-slate-400 py-2 px-2 text-right align-middle whitespace-nowrap bg-white">${formatDots(line.qty * line.price)}</td>
                            <td class="border border-slate-400 py-2 px-1.5 text-center whitespace-nowrap"></td>
                        </tr>`;
                    const partRows = parts.map(pt => `
                        <tr>
                            <td class="border border-slate-400 py-1 px-2.5 pl-6 text-slate-800">• ${pt.name}</td>
                            <td class="border border-slate-400 py-1 px-1.5 text-center whitespace-nowrap">${pt.qty}</td>
                            <td class="border border-slate-400 py-1 px-1.5 text-center whitespace-nowrap font-semibold text-slate-800">${Number(pt.warrantyMonths) > 0 ? pt.warrantyMonths + ' tháng' : ''}</td>
                        </tr>`).join('');
                    return headerRow + partRows;
                }
                return `
                    <tr>
                        <td class="border border-slate-400 py-2 px-1.5 text-center">${idx + 1}</td>
                        <td class="border border-slate-400 py-2 px-2.5">
                            <div class="font-bold leading-snug">${line.name}</div>
                            ${line.subDesc ? `<div class="text-[10px] text-slate-600 mt-0.5 leading-snug">${line.subDesc}</div>` : ''}
                        </td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center whitespace-nowrap font-bold">${line.qty}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap">${formatDots(line.price)}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right font-bold whitespace-nowrap">${formatDots(line.qty * line.price)}</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center whitespace-nowrap font-semibold text-slate-800">${Number(line.warrantyMonths) > 0 ? line.warrantyMonths + ' tháng' : ''}</td>
                    </tr>`;
            }).join('');

            const subtotalVal = groupedLines.reduce((s, l) => s + (Number(l.qty) || 1) * (Number(l.price) || 0), 0);
            const discountVal = Math.max(0, Number(o.discount) || 0);
            const standardHtml = `
                <div class="max-w-4xl mx-auto p-4 bg-white text-slate-900 text-xs">
                    ${getPrintCompanyHeaderHtml()}
                    <div class="text-center mb-4">
                        <h2 class="text-lg font-extrabold text-red-700 uppercase">PHIẾU XUẤT KHO KIÊM BẢO HÀNH</h2>
                        <div class="font-bold text-slate-700">(HÓA ĐƠN BÁN HÀNG & PHIẾU GIAO NHẬN)</div>
                        <div class="text-[11px] text-slate-600 mt-0.5">Số phiếu: <strong>${o.id}</strong> | Ngày xuất: <strong>${formatDate(o.date)}</strong></div>
                    </div>

                    <table class="w-full border-collapse border border-slate-400 mb-3 text-xs">
                        <tr>
                            <td class="border border-slate-400 p-2 w-3/5"><strong>Khách hàng:</strong> ${c?.name || 'Khách lẻ'}</td>
                            <td class="border border-slate-400 p-2 w-2/5"><strong>Điện thoại:</strong> ${c?.phone || '—'}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2" colspan="2"><strong>Địa chỉ:</strong> ${c?.address || '—'} ${c?.tax ? '• <strong>MST:</strong> ' + c.tax : ''}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2" colspan="2"><strong>Ghi chú thanh toán:</strong> ${o.note || 'Tiền mặt / Chuyển khoản MB Bank'}</td>
                        </tr>
                    </table>

                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <thead>
                            <tr class="bg-slate-100 text-slate-900 font-extrabold uppercase text-[11px]">
                                <th class="border border-slate-400 py-2 px-1.5 w-10 text-center">STT</th>
                                <th class="border border-slate-400 py-2 px-2.5 text-center">TÊN SẢN PHẨM, HÀNG HOÁ</th>
                                <th class="border border-slate-400 py-2 px-1.5 w-10 text-center">SL</th>
                                <th class="border border-slate-400 py-2 px-2 w-28 text-center whitespace-nowrap">ĐƠN GIÁ<br>(VND)</th>
                                <th class="border border-slate-400 py-2 px-2 w-28 text-center whitespace-nowrap">THÀNH TIỀN<br>(VND)</th>
                                <th class="border border-slate-400 py-2 px-1.5 w-24 text-center whitespace-nowrap">BẢO HÀNH</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml}
                            <tr>
                                <td colspan="4" class="border border-slate-400 py-1.5 px-2 text-right font-semibold">Tổng tiền hàng:</td>
                                <td class="border border-slate-400 py-1.5 px-2 text-right font-bold whitespace-nowrap">${formatDots(subtotalVal)}</td>
                                <td class="border border-slate-400 py-1.5 px-2"></td>
                            </tr>
                            ${discountVal > 0 ? `<tr>
                                <td colspan="4" class="border border-slate-400 py-1.5 px-2 text-right font-semibold">Chiết khấu / Giảm giá:</td>
                                <td class="border border-slate-400 py-1.5 px-2 text-right whitespace-nowrap">-${formatDots(discountVal)}</td>
                                <td class="border border-slate-400 py-1.5 px-2"></td>
                            </tr>` : ''}
                            <tr>
                                <td colspan="4" class="border border-slate-400 py-1.5 px-2 text-right font-semibold">Đã thanh toán:</td>
                                <td class="border border-slate-400 py-1.5 px-2 text-right font-bold text-emerald-700 whitespace-nowrap">${formatDots(o.paidAmount || 0)}</td>
                                <td class="border border-slate-400 py-1.5 px-2"></td>
                            </tr>
                            <tr>
                                <td colspan="4" class="border border-slate-400 py-1.5 px-2 text-right font-extrabold">Còn lại:</td>
                                <td class="border border-slate-400 py-1.5 px-2 text-right font-extrabold ${debt > 0 ? 'text-rose-700' : 'text-emerald-700'} whitespace-nowrap">${formatDots(debt)}</td>
                                <td class="border border-slate-400 py-1.5 px-2"></td>
                            </tr>
                            <tr>
                                <td colspan="6" class="border border-slate-400 py-2 px-2.5 italic text-center">Tổng số tiền (viết bằng chữ): <strong>${numberToVietnameseWords(o.total)}</strong></td>
                            </tr>
                        </tbody>
                    </table>

                    <div class="mt-3 p-3 rounded-xl border border-slate-300 flex items-start justify-between gap-4">
                        <div class="text-[11px] space-y-1 leading-relaxed">
                            <div class="font-extrabold uppercase text-slate-900">LƯU Ý: CHÍNH SÁCH BẢO HÀNH</div>
                            <div class="font-bold text-slate-800">1. Điều kiện được bảo hành:</div>
                            <div class="pl-2">• Phiếu bảo hành, tem bảo hành trên sản phẩm còn nguyên vẹn, không rách rời, tẩy xoá. Thời hạn ghi trên tem hoặc Phiếu bảo hành sản phẩm vẫn còn trong thời gian bảo hành.</div>
                            <div class="font-bold text-slate-800">2. Các trường hợp không được bảo hành:</div>
                            <div class="pl-2">• Sản phẩm đã hết hạn bảo hành hoặc mất phiếu bảo hành.</div>
                            <div class="pl-2">• Sản phẩm không còn nguyên tem, bị chắp vá, bị di dời không còn niêm phong.</div>
                            <div class="pl-2">• Sản phẩm bị hư hỏng do thiên tai, hoả hoạn, lũ lụt, sét đánh, cháy nổ, do côn trùng.</div>
                            <div class="pl-2">• Sản phẩm bị cong vênh do va đập, rơi vỡ, bị hỏng do ẩm ướt, hoen rỉ, động vật xâm nhập vào, oxy hoá.</div>
                            <div class="pl-2">• Chỉ bảo hành phần cứng, Không bảo hành các dữ liệu, tài liệu, văn bản, phần mềm lưu trữ kèm theo sản phẩm.</div>
                        </div>
                        <div class="text-center shrink-0">
                            <img src="${vietQrUrl}" onerror="this.style.display='none'" alt="VietQR MB Bank" class="w-24 h-24 mx-auto border border-slate-200 rounded-lg">
                            <div class="text-[9px] font-bold text-slate-600 mt-0.5">Quét QR MB Bank 2995577777</div>
                        </div>
                    </div>

                    <div class="grid grid-cols-3 text-center mt-6 pt-2">
                        <div><strong>Người lập phiếu</strong><div class="italic text-[11px] text-slate-500 mt-10">(Ký, ghi rõ họ tên)</div></div>
                        <div><strong>Người giao hàng</strong><div class="italic text-[11px] text-slate-500 mt-10">(Ký, ghi rõ họ tên)</div></div>
                        <div><strong>Khách hàng</strong><div class="italic text-[11px] text-slate-500 mt-10">(Ký, ghi rõ họ tên)</div></div>
                    </div>
                </div>
            `;
            const summaryRows = [
                { label: 'Tổng tiền hàng:', value: `${formatDots(subtotalVal)} đ` }
            ];
            if (discountVal > 0) summaryRows.push({ label: 'Chiết khấu:', value: `-${formatDots(discountVal)} đ` });
            summaryRows.push({ label: 'TỔNG THANH TOÁN:', value: `${formatDots(o.total)} đ`, bold: true });
            summaryRows.push({ label: 'Đã thanh toán:', value: `${formatDots(o.paidAmount || 0)} đ`, strong: true });
            if (debt > 0) summaryRows.push({ label: 'Còn nợ lại:', value: `${formatDots(debt)} đ`, strong: true });

            showManagedPrintPreview({
                type: 'SALE_ORDER',
                supportsThermal: true,
                title: `Phiếu Xuất Kho Kiêm Bảo Hành — ${o.id}`,
                standardHtml,
                thermalData: {
                    docTitle: 'HÓA ĐƠN BÁN HÀNG & BH',
                    docCode: o.id,
                    dateTimeText: `${o.timeStr ? o.timeStr + ' ' : ''}${formatDate(o.date)}`,
                    partnerLabel: 'Khách hàng',
                    partnerName: c?.name || 'Khách lẻ',
                    partnerPhone: c?.phone || '',
                    partnerAddress: c?.address || '',
                    noteText: o.note || '',
                    items: groupedLines.map(line => ({
                        name: line.name,
                        qty: line.qty,
                        unitPrice: line.price,
                        lineTotal: line.qty * line.price,
                        warrantyText: Number(line.warrantyMonths) > 0 ? `${line.warrantyMonths}T` : '0T',
                        serials: line.serials || [],
                        subInfo: line.note || ''
                    })),
                    summaryRows,
                    amountInWords: numberToVietnameseWords(o.total),
                    showQr: true,
                    vietQrUrl,
                    warrantyNote: true
                }
            });
        }

        function printBarcodeLabel(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            const codeText = isNoSerial(it.serial) ? it.id : it.serial;
            const labelHtml = `
                <div class="lcl-label-58x40 w-[240px] mx-auto border-2 border-slate-900 rounded-xl p-3 text-center space-y-1.5 bg-white">
                    <div class="font-extrabold text-xs text-red-600 tracking-tight">LCL COMPUTECH • 2803085903</div>
                    <div class="font-bold text-[11px] text-slate-900 leading-tight">${it.name}</div>
                    <div class="text-[9px] text-slate-600">${getItemFullSpecs(it) || it.condition}</div>
                    <div class="py-1.5 px-2 bg-slate-100 rounded border border-slate-300 font-mono-code font-extrabold text-xs tracking-widest">
                        |||| ||| || |||| |||<br>${codeText}
                    </div>
                    <div class="text-[10px] font-bold">${isNoSerial(it.serial) ? 'Không có SN • Mã nội bộ' : 'SN: ' + it.serial} • BH: ${it.custWarrantyMonths || 12}T</div>
                </div>
            `;
            showManagedPrintPreview({
                type: 'LABEL_58x40',
                supportsThermal: false,
                fixedLabelText: 'Tem nhiệt 58×40mm',
                title: `Tem Nhiệt Mã Vạch 58x40mm — ${it.name}`,
                standardHtml: labelHtml
            });
        }

        function printImportSlip(itemId) {
            const it = appState.items.find(i => i.id === itemId);
            if (!it) return;
            const supp = appState.customers.find(c => c.id === it.supplierId);
            const standardHtml = `
                <div class="max-w-3xl mx-auto p-4 bg-white text-slate-900 text-xs">
                    ${getPrintCompanyHeaderHtml()}
                    <h2 class="text-center text-base font-extrabold text-slate-900 uppercase mb-3">PHIẾU NHẬP KHO SẢN PHẨM & LINH KIỆN</h2>
                    <div class="mb-3 space-y-1">
                        <div><strong>Nhà cung cấp:</strong> ${supp?.name || 'Nhập lẻ'} • <strong>SĐT:</strong> ${supp?.phone || '—'}</div>
                        <div><strong>Ngày nhập kho:</strong> ${formatDate(it.importDate)} • <strong>Mã phiếu:</strong> ${it.id}</div>
                    </div>
                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <thead class="bg-slate-100">
                            <tr>
                                <th class="border border-slate-400 p-2">Tên Sản Phẩm</th>
                                <th class="border border-slate-400 p-2">Serial / Tag</th>
                                <th class="border border-slate-400 p-2">BH NCC</th>
                                <th class="border border-slate-400 p-2 text-right">Giá Nhập</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td class="border border-slate-400 p-2 font-bold">${it.name}<div class="font-normal text-[11px]">${getItemFullSpecs(it)}</div></td>
                                <td class="border border-slate-400 p-2 text-center font-mono-code">${formatSerialDisplay(it)}</td>
                                <td class="border border-slate-400 p-2 text-center">${it.suppWarrantyMonths || 0} Tháng</td>
                                <td class="border border-slate-400 p-2 text-right font-bold">${formatSensitiveVND(it.importPrice)}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            `;
            showManagedPrintPreview({
                type: 'STANDARD',
                supportsThermal: false,
                title: `Phiếu Nhập Kho Sản Phẩm — ${it.id}`,
                standardHtml
            });
        }

        // BẢNG BÁO GIÁ A4: CỘT HÌNH ẢNH KẸP GIỮA STT VÀ THIẾT BỊ/CẤU HÌNH + THỨ TỰ CỘT: ĐƠN GIÁ / THÀNH TIỀN / BẢO HÀNH / GHI CHÚ
        function printQuoteA4(quoteId) {
            const q = appState.quotes.find(x => x.id === quoteId);
            if (!q) return;
            const standardHtml = `
                <div class="max-w-4xl mx-auto p-4 bg-white text-slate-900 text-xs">
                    ${getPrintCompanyHeaderHtml()}
                    <div class="text-center mb-4">
                        <h2 class="text-lg font-extrabold text-red-700 uppercase">BẢNG BÁO GIÁ SẢN PHẨM & GIẢI PHÁP CÔNG NGHỆ</h2>
                        <div>Số báo giá: <strong>${q.id}</strong> • Ngày: <strong>${formatDate(q.date)}</strong> • Hiệu lực: <strong>${q.validDays} ngày</strong></div>
                    </div>
                    <table class="w-full border-collapse border border-slate-400 mb-3 text-xs">
                        <tr>
                            <td class="border border-slate-400 p-2 w-3/5" style="text-decoration:none"><strong>Kính gửi:</strong> <span class="font-bold no-underline" style="text-decoration:none">${q.customerName}</span></td>
                            <td class="border border-slate-400 p-2 w-2/5"><strong>Điện thoại:</strong> ${q.customerPhone || '—'}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2" colspan="2"><strong>Địa chỉ khách hàng:</strong> ${q.customerAddress || '—'}</td>
                        </tr>
                    </table>
                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <thead class="bg-red-700 text-white">
                            <tr>
                                <th class="border border-slate-400 p-2 w-9 text-center">STT</th>
                                <th class="border border-slate-400 p-2 w-16 text-center">Hình Ảnh</th>
                                <th class="border border-slate-400 p-2">Thiết Bị / Cấu Hình</th>
                                <th class="border border-slate-400 p-2 w-10 text-center">SL</th>
                                <th class="border border-slate-400 p-2 w-28 text-right whitespace-nowrap">Đơn Giá</th>
                                <th class="border border-slate-400 p-2 w-32 text-right whitespace-nowrap">Thành Tiền</th>
                                <th class="border border-slate-400 p-2 w-20 text-center whitespace-nowrap">Bảo Hành</th>
                                <th class="border border-slate-400 p-2 w-28">Ghi Chú</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${q.items.map((r, i) => `
                                <tr>
                                    <td class="border border-slate-400 p-2 text-center">${i + 1}</td>
                                    <td class="border border-slate-400 p-1.5 text-center">
                                        <img src="${r.imageUrl || 'https://placehold.co/80x60/f1f5f9/64748b?text=LCL'}" onerror="this.src='https://placehold.co/80x60/f1f5f9/64748b?text=LCL'" class="w-12 h-10 object-cover rounded mx-auto border border-slate-200">
                                    </td>
                                    <td class="border border-slate-400 p-2 font-bold">${r.name}</td>
                                    <td class="border border-slate-400 p-2 text-center whitespace-nowrap">${r.qty}</td>
                                    <td class="border border-slate-400 p-2 text-right whitespace-nowrap">${formatDots(r.price)} đ</td>
                                    <td class="border border-slate-400 p-2 text-right font-bold whitespace-nowrap">${formatDots(r.qty * r.price)} đ</td>
                                    <td class="border border-slate-400 p-2 text-center whitespace-nowrap">${r.warranty}</td>
                                    <td class="border border-slate-400 p-2">${r.note || ''}</td>
                                </tr>
                            `).join('')}
                            <tr>
                                <td colspan="5" class="border border-slate-400 p-2 text-right font-extrabold">Tổng cộng thanh toán:</td>
                                <td class="border border-slate-400 p-2 text-right font-extrabold text-red-700 whitespace-nowrap">${formatDots(q.total)} đ</td>
                                <td colspan="2" class="border border-slate-400 p-2"></td>
                            </tr>
                        </tbody>
                    </table>
                    <div class="mt-2 italic"><strong>Bằng chữ:</strong> ${numberToVietnameseWords(q.total)}</div>
                    <div class="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-300 text-[11px] space-y-1 text-slate-800">
                        <div class="font-bold">Ghi chú báo giá:</div>
                        <div>• Báo giá đã gồm VAT nhưng không bao gồm công thợ.</div>
                        <div>• Báo giá trên có hiệu lực trong vòng ${q.validDays || 7} ngày kể từ ngày báo giá.</div>
                        <div>• Giá sản phẩm có thể thay đổi tùy thời điểm báo giá.</div>
                    </div>
                </div>
            `;
            showManagedPrintPreview({
                type: 'STANDARD',
                supportsThermal: false,
                title: `Bảng Báo Giá A4 — ${q.id}`,
                standardHtml
            });
        }

        function printRmaReceipt(ticketId) {
            const t = appState.rmaTickets.find(x => x.id === ticketId);
            if (!t) return;
            const standardHtml = `
                <div class="max-w-2xl mx-auto p-4 bg-white text-slate-900 text-xs">
                    ${getPrintCompanyHeaderHtml()}
                    <h2 class="text-center text-base font-extrabold text-amber-700 uppercase mb-3">PHIẾU TIẾP NHẬN BẢO HÀNH & SỬA CHỮA (RMA)</h2>
                    <div class="space-y-1.5 border border-slate-300 rounded-xl p-3">
                        <div><strong>Mã phiếu RMA:</strong> ${t.id} • <strong>Ngày nhận:</strong> ${formatDate(t.date)}</div>
                        <div><strong>Khách hàng:</strong> ${t.customerName} (${t.customerPhone || '—'})</div>
                        <div><strong>Sản phẩm tiếp nhận:</strong> ${t.itemName} • <strong>Serial:</strong> ${t.serial}</div>
                        <div><strong>Tình trạng lỗi:</strong> ${t.issue}</div>
                        <div><strong>Phụ kiện / Ghi chú:</strong> ${t.note || '—'}</div>
                        ${t.supplierSent && t.supplierSent.supplierName ? `<div class="pt-1.5 mt-1.5 border-t border-slate-200"><strong>Gửi BH NCC:</strong> ${t.supplierSent.supplierName} • <strong>Ngày gửi:</strong> ${formatDate(t.supplierSent.sentDate)}${t.supplierSent.trackingCode ? ` • <strong>Mã phiếu/VĐ:</strong> ${t.supplierSent.trackingCode}` : ''}${t.supplierSent.expectedReturnDate ? ` • <strong>Hẹn trả:</strong> ${formatDate(t.supplierSent.expectedReturnDate)}` : ''}</div>` : ''}
                    </div>
                </div>
            `;
            showManagedPrintPreview({
                type: 'RMA',
                supportsThermal: true,
                title: `Biên Nhận Bảo Hành RMA — ${t.id}`,
                standardHtml,
                thermalData: {
                    docTitle: 'BIÊN NHẬN BẢO HÀNH (RMA)',
                    docCode: t.id,
                    dateTimeText: formatDate(t.date),
                    partnerLabel: 'Khách hàng',
                    partnerName: t.customerName || 'Khách lẻ',
                    partnerPhone: t.customerPhone || '',
                    detailRows: [
                        { label: 'Sản phẩm', value: t.itemName || '—' },
                        { label: 'Serial / Mã', value: t.serial || 'Không có SN' },
                        { label: 'Tình trạng lỗi', value: t.issue || '—' },
                        { label: 'Phụ kiện / Ghi chú', value: t.note || 'Không có' }
                    ],
                    showQr: false,
                    warrantyNote: false,
                    extraFooterNote: 'Quý khách vui lòng mang theo phiếu này khi đến nhận lại thiết bị sau bảo hành.'
                }
            });
        }

        function printReturnReceipt(retId) {
            const r = appState.returns.find(x => x.id === retId);
            if (!r) return;
            const cust = appState.customers.find(c => c.id === r.customerId);
            const retItems = Array.isArray(r.returnedItems) ? r.returnedItems : [];
            const tradeInItems = Array.isArray(r.tradeInItems) ? r.tradeInItems : [];
            const extItems = Array.isArray(r.extraItems) ? r.extraItems : [];

            let rowIdx = 0;
            let sumReturnedNet = 0;
            let sumTradeInNet = 0;
            let sumExtraNet = 0;

            // 1. Các sản phẩm khách trả lại từ đơn gốc (Gom nhóm chuẩn hóa + Serial bên dưới)
            const groupedRetPrint = groupReturnLineItems(retItems, 'RETURN');
            const retRowsHtml = groupedRetPrint.map(g => {
                rowIdx++;
                sumReturnedNet += g.total;
                const snHtml = g.serials.length ? `<div class="text-[10px] font-mono-code text-slate-500">SN: ${g.serials.join(', ')}</div>` : '';
                return `
                    <tr>
                        <td class="border border-slate-400 py-2 px-1.5 text-center">${String(rowIdx).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2.5"><div class="font-bold leading-snug">${g.name}</div>${snHtml}</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold text-amber-700 whitespace-nowrap">Khách trả lại</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold">${String(g.qty).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap">${formatDots(g.unitPrice)} đ</td>
                        <td class="border border-slate-400 py-2 px-2 text-right text-rose-600 whitespace-nowrap">${g.fee > 0 ? '-' + formatDots(g.fee * g.qty) + ' đ' : '0 đ'}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right font-bold text-amber-800 whitespace-nowrap">-${formatDots(g.total)} đ</td>
                    </tr>
                `;
            }).join('');

            // 2. Các linh kiện / máy cũ thu mua lại từ khách (Trade-in — đã gom nhóm)
            const groupedTradeInPrint = groupReturnLineItems(tradeInItems, 'TRADEIN');
            const tradeInRowsHtml = groupedTradeInPrint.map(g => {
                rowIdx++;
                sumTradeInNet += g.total;
                const snHtml = g.serials.length ? `<div class="text-[10px] font-mono-code text-slate-500">SN: ${g.serials.join(', ')}</div>` : '';
                return `
                    <tr class="bg-purple-50/40">
                        <td class="border border-slate-400 py-2 px-1.5 text-center">${String(rowIdx).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2.5"><div class="font-bold leading-snug">[Thu cũ] ${g.name}</div><div class="text-[10px] text-purple-700">Danh mục: ${g.category || 'Linh kiện cũ'}</div>${snHtml}</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold text-purple-700 whitespace-nowrap">Thu cũ nhập kho</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold">${String(g.qty).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap">${formatDots(g.unitPrice)} đ</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap text-slate-400">—</td>
                        <td class="border border-slate-400 py-2 px-2 text-right font-bold text-purple-800 whitespace-nowrap">-${formatDots(g.total)} đ</td>
                    </tr>
                `;
            }).join('');

            // 3. Các sản phẩm / linh kiện mới xuất đổi hoặc nâng cấp kèm theo (đã gom nhóm)
            const groupedExtraPrint = groupReturnLineItems(extItems, 'EXTRA');
            const extRowsHtml = groupedExtraPrint.map(g => {
                rowIdx++;
                sumExtraNet += g.total;
                const snHtml = g.serials.length ? `<div class="text-[10px] font-mono-code text-slate-500">SN: ${g.serials.join(', ')}</div>` : '';
                return `
                    <tr>
                        <td class="border border-slate-400 py-2 px-1.5 text-center">${String(rowIdx).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2.5"><div class="font-bold leading-snug">${g.name}</div>${snHtml}</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold text-blue-700 whitespace-nowrap">Xuất đổi / Nâng cấp</td>
                        <td class="border border-slate-400 py-2 px-1.5 text-center font-bold">${String(g.qty).padStart(2, '0')}</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap">${formatDots(g.unitPrice)} đ</td>
                        <td class="border border-slate-400 py-2 px-2 text-right whitespace-nowrap text-slate-400">—</td>
                        <td class="border border-slate-400 py-2 px-2 text-right font-bold text-blue-700 whitespace-nowrap">+${formatDots(g.total)} đ</td>
                    </tr>
                `;
            }).join('');

            const totalAllCredit = sumReturnedNet + sumTradeInNet;
            const debtOffset = Math.max(0, Number(r.debtOffsetUsed) || 0);
            const netAfterOffset = sumExtraNet - (totalAllCredit - debtOffset);

            const standardHtml = `
                <div class="max-w-4xl mx-auto p-4 bg-white text-slate-900 text-xs space-y-3">
                    ${getPrintCompanyHeaderHtml()}
                    <div class="text-center">
                        <h2 class="text-lg font-extrabold text-indigo-700 uppercase">BIÊN BẢN ĐỔI / TRẢ SẢN PHẨM, THU CŨ & HOÀN KHO</h2>
                        <div class="text-[11px] text-slate-600 mt-0.5">Số phiếu: <strong>${r.id}</strong> | Ngày lập: <strong>${r.timeStr ? r.timeStr + ' ' : ''}${formatDate(r.date)}</strong> | Đơn gốc: <strong>${r.sourceOrderId || '—'}</strong></div>
                    </div>
                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <tr>
                            <td class="border border-slate-400 p-2 w-3/5"><strong>Khách hàng:</strong> ${r.customerName}</td>
                            <td class="border border-slate-400 p-2 w-2/5"><strong>Điện thoại:</strong> ${cust?.phone || '—'}</td>
                        </tr>
                        <tr>
                            <td class="border border-slate-400 p-2" colspan="2"><strong>Lý do & Ghi chú phiếu:</strong> ${r.reason || 'Đổi trả / Nâng cấp theo thỏa thuận'}</td>
                        </tr>
                    </table>
                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <thead>
                            <tr class="bg-indigo-700 text-white">
                                <th class="border border-slate-400 py-2 px-1.5 w-9 text-center">STT</th>
                                <th class="border border-slate-400 py-2 px-2.5 text-left">Tên sản phẩm / Linh kiện</th>
                                <th class="border border-slate-400 py-2 px-1.5 w-28 text-center whitespace-nowrap">Nghiệp vụ</th>
                                <th class="border border-slate-400 py-2 px-1.5 w-10 text-center">SL</th>
                                <th class="border border-slate-400 py-2 px-2 w-28 text-right whitespace-nowrap">Giá lúc bán</th>
                                <th class="border border-slate-400 py-2 px-2 w-24 text-right whitespace-nowrap">Khấu hao</th>
                                <th class="border border-slate-400 py-2 px-2 w-32 text-right whitespace-nowrap">Giá trị thu về / TT</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${retRowsHtml}
                            ${tradeInRowsHtml}
                            ${extRowsHtml}
                        </tbody>
                    </table>

                    <table class="w-full border-collapse border border-slate-400 text-xs">
                        <tbody>
                            <tr class="bg-amber-50/60">
                                <td class="border border-slate-400 p-2 font-semibold w-2/3">1. Tổng giá trị hàng khách trả lại (sau khấu hao) + Thu cũ:</td>
                                <td class="border border-slate-400 p-2 text-right font-extrabold text-amber-800 whitespace-nowrap">-${formatDots(totalAllCredit)} đ</td>
                            </tr>
                            ${debtOffset > 0 ? `
                            <tr class="bg-purple-50/60">
                                <td class="border border-slate-400 p-2 font-semibold">2. Đã gạch trừ công nợ cũ của đơn gốc (${r.sourceOrderId}):</td>
                                <td class="border border-slate-400 p-2 text-right font-bold text-purple-800 whitespace-nowrap">+${formatDots(debtOffset)} đ</td>
                            </tr>` : ''}
                            <tr class="bg-blue-50/60">
                                <td class="border border-slate-400 p-2 font-semibold">${debtOffset > 0 ? '3' : '2'}. Tổng giá trị sản phẩm / linh kiện mới xuất đổi / nâng cấp:</td>
                                <td class="border border-slate-400 p-2 text-right font-extrabold text-blue-700 whitespace-nowrap">+${formatDots(sumExtraNet)} đ</td>
                            </tr>
                            <tr class="bg-slate-100">
                                <td class="border border-slate-400 p-2 font-extrabold text-sm">KẾT QUẢ CÂN ĐỐI THANH TOÁN CUỐI CÙNG:</td>
                                <td class="border border-slate-400 p-2 text-right font-black text-sm whitespace-nowrap ${netAfterOffset > 0 ? 'text-red-700' : netAfterOffset < 0 ? 'text-emerald-700' : 'text-slate-800'}">
                                    ${netAfterOffset > 0 ? 'Khách trả thêm: ' + formatDots(netAfterOffset) + ' đ' : netAfterOffset < 0 ? 'Hoàn trả khách: ' + formatDots(Math.abs(netAfterOffset)) + ' đ' : '0 đ (Cân bằng)'}
                                </td>
                            </tr>
                            <tr>
                                <td class="border border-slate-400 p-2 italic text-slate-700" colspan="2">Bằng chữ: <strong>${numberToVietnameseWords(Math.abs(netAfterOffset))}</strong></td>
                            </tr>
                        </tbody>
                    </table>

                    <div class="grid grid-cols-2 gap-8 pt-4 text-center font-bold">
                        <div>KHÁCH HÀNG XÁC NHẬN<br><span class="font-normal italic text-[11px]">(Ký, ghi rõ họ tên)</span></div>
                        <div>ĐẠI DIỆN LCL COMPUTECH<br><span class="font-normal italic text-[11px]">(Ký, đóng dấu & ghi rõ họ tên)</span></div>
                    </div>
                </div>
            `;
            const thermalItems = [
                ...groupedRetPrint.map(g => ({
                    tag: 'Trả lại',
                    name: g.name,
                    qty: g.qty,
                    unitPrice: g.unitPrice,
                    feePerUnit: g.fee,
                    lineTotal: g.total,
                    sign: '-',
                    serials: g.serials || []
                })),
                ...groupedTradeInPrint.map(g => ({
                    tag: 'Thu cũ',
                    name: g.name,
                    qty: g.qty,
                    unitPrice: g.unitPrice,
                    lineTotal: g.total,
                    sign: '-',
                    serials: g.serials || []
                })),
                ...groupedExtraPrint.map(g => ({
                    tag: 'Đổi mới',
                    name: g.name,
                    qty: g.qty,
                    unitPrice: g.unitPrice,
                    lineTotal: g.total,
                    sign: '+',
                    serials: g.serials || []
                }))
            ];
            const retSummaryRows = [
                { label: 'Hàng trả lại / Thu cũ:', value: `-${formatDots(totalAllCredit)} đ` }
            ];
            if (debtOffset > 0) retSummaryRows.push({ label: 'Gạch trừ nợ đơn gốc:', value: `+${formatDots(debtOffset)} đ` });
            if (sumExtraNet > 0) retSummaryRows.push({ label: 'Hàng đổi mới / nâng cấp:', value: `+${formatDots(sumExtraNet)} đ` });
            retSummaryRows.push({
                label: netAfterOffset > 0 ? 'KHÁCH TRẢ THÊM:' : netAfterOffset < 0 ? 'HOÀN TRẢ KHÁCH:' : 'CÂN ĐỐI CUỐI:',
                value: netAfterOffset === 0 ? '0 đ (Cân bằng)' : `${formatDots(Math.abs(netAfterOffset))} đ`,
                bold: true
            });
            const retQrUrl = netAfterOffset > 0
                ? `https://img.vietqr.io/image/${COMPANY_INFO.bankBin}-${COMPANY_INFO.bankAccount}-compact2.png?amount=${Math.max(0, netAfterOffset)}&addInfo=${encodeURIComponent(r.id)}&accountName=${encodeURIComponent(COMPANY_INFO.bankOwner)}`
                : '';

            showManagedPrintPreview({
                type: 'CUSTOMER_RETURN',
                supportsThermal: true,
                title: `Phiếu Đổi / Trả Hàng — ${r.id}`,
                standardHtml,
                thermalData: {
                    docTitle: 'PHIẾU ĐỔI / TRẢ & THU CŨ',
                    docCode: r.id,
                    dateTimeText: `${r.timeStr ? r.timeStr + ' ' : ''}${formatDate(r.date)}`,
                    subMeta: r.sourceOrderId ? `Đơn gốc: ${r.sourceOrderId}` : '',
                    partnerLabel: 'Khách hàng',
                    partnerName: r.customerName || 'Khách lẻ',
                    partnerPhone: cust?.phone || '',
                    noteText: r.reason || '',
                    items: thermalItems,
                    summaryRows: retSummaryRows,
                    amountInWords: numberToVietnameseWords(Math.abs(netAfterOffset)),
                    showQr: netAfterOffset > 0,
                    vietQrUrl: retQrUrl,
                    warrantyNote: sumExtraNet > 0
                }
            });
        }
        // ==================== SETTINGS, PWA & BACKUP ====================
        function renderSettingsTab() {
            const box = document.getElementById('settings-logo-preview');
            if (box) box.innerHTML = getCompanyLogoHtml('w-full h-full');
            const auth = appState.authConfig || { adminUser: 'admin', adminPass: '123456', staffUser: 'nhanvien', staffPass: '123456' };
            if (document.getElementById('set-admin-user')) {
                document.getElementById('set-admin-user').value = auth.adminUser;
                document.getElementById('set-admin-pass').value = isAdminUser() ? auth.adminPass : '••••••';
                document.getElementById('set-staff-user').value = auth.staffUser;
                document.getElementById('set-staff-pass').value = isAdminUser() ? auth.staffPass : '••••••';
            }
            populateGasSyncForm();
            if (typeof renderSettingsExtras === 'function') renderSettingsExtras();
        }

        function updateSidebarLogo() {
            const box = document.getElementById('sidebar-logo-box');
            if (box) box.innerHTML = getCompanyLogoHtml('w-full h-full');
            const loginBox = document.getElementById('login-logo-box');
            if (loginBox) loginBox.innerHTML = getCompanyLogoHtml('w-full h-full');
        }

        function handleLogoUpload(e) {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                appState.customLogoDataUrl = ev.target.result;
                saveState();
                updateSidebarLogo();
                renderSettingsTab();
                showToast('Đã cập nhật Logo LCL COMPUTECH mới!');
            };
            reader.readAsDataURL(file);
        }

        function resetDefaultLogo() {
            appState.customLogoDataUrl = null;
            saveState();
            updateSidebarLogo();
            renderSettingsTab();
            showToast('Đã khôi phục Logo SVG LCL COMPUTECH chuẩn!');
        }

        function exportBackupJson() {
            // v124: Tự động ẩn Gemini API Key khỏi file sao lưu tải về để tránh lộ khóa bí mật khi chia sẻ file
            const safeClone = JSON.parse(JSON.stringify(appState || {}));
            if ('geminiApiKey' in safeClone) safeClone.geminiApiKey = '';
            const blob = new Blob([JSON.stringify(safeClone, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `LCL_Computech_Backup_${getTodayStr()}.json`;
            a.click();
            URL.revokeObjectURL(url);
            showToast('Đã tải xuống file sao lưu JSON (đã tự ẩn Gemini API Key để bảo mật)!');
        }

        function importBackupJson(e) {
            const inputEl = e && e.target ? e.target : null;
            const file = inputEl && inputEl.files ? inputEl.files[0] : null;
            if (!file) return;
            const reader = new FileReader();
            reader.onload = (ev) => {
                try {
                    const text = String(ev.target.result || '').replace(/^\uFEFF/, '').trim();
                    const parsed = JSON.parse(text);
                    const candidate = (parsed && Array.isArray(parsed.items))
                        ? parsed
                        : (parsed && parsed.data && typeof parsed.data === 'object' && Array.isArray(parsed.data.items))
                            ? parsed.data
                            : (parsed && parsed.state && typeof parsed.state === 'object' && Array.isArray(parsed.state.items))
                                ? parsed.state
                                : (parsed && parsed.appState && typeof parsed.appState === 'object' && Array.isArray(parsed.appState.items))
                                    ? parsed.appState
                                    : null;
                    if (!candidate) {
                        showToast('File JSON không đúng định dạng LCL Computech (thiếu danh sách sản phẩm items)!', 'error');
                        return;
                    }
                    const def = getDefaultState();
                    appState = Object.assign({}, def, candidate);
                    appState.items = Array.isArray(candidate.items) ? candidate.items : [];
                    appState.orders = Array.isArray(candidate.orders) ? candidate.orders : [];
                    appState.customers = Array.isArray(candidate.customers) ? candidate.customers : [];
                    appState.quotes = Array.isArray(candidate.quotes) ? candidate.quotes : [];
                    appState.rmaTickets = Array.isArray(candidate.rmaTickets) ? candidate.rmaTickets : [];
                    appState.returns = Array.isArray(candidate.returns) ? candidate.returns : [];
                    appState.supplierReturns = Array.isArray(candidate.supplierReturns) ? candidate.supplierReturns : [];
                    appState.financeRecords = Array.isArray(candidate.financeRecords) ? candidate.financeRecords : [];
                    appState.customCategories = Array.isArray(candidate.customCategories) ? candidate.customCategories : [];
                    appState.auditLogs = Array.isArray(candidate.auditLogs) ? candidate.auditLogs : [];
                    appState.stocktakeHistory = Array.isArray(candidate.stocktakeHistory) ? candidate.stocktakeHistory : [];
                    appState.dailySnapshots = Array.isArray(candidate.dailySnapshots) ? candidate.dailySnapshots.slice(0, 4) : [];
                    appState.customerPayments = Array.isArray(candidate.customerPayments)
                        ? candidate.customerPayments
                        : (Array.isArray(candidate.customerDebtPayments) ? candidate.customerDebtPayments : []);
                    appState.supplierPayments = Array.isArray(candidate.supplierPayments)
                        ? candidate.supplierPayments
                        : (Array.isArray(candidate.supplierDebtPayments) ? candidate.supplierDebtPayments : []);
                    const existingKey = localStorage.getItem('lcl_gemini_api_key') || '';
                    if (!appState.geminiApiKey && existingKey) {
                        appState.geminiApiKey = existingKey;
                    }
                    if (!appState.authConfig || typeof appState.authConfig !== 'object') {
                        appState.authConfig = def.authConfig;
                    }

                    window._suppressGasAutoPush = true;
                    try {
                        saveState(true);
                    } catch (errStore) {
                        try {
                            appState.dailySnapshots = [];
                            localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
                        } catch (e2) {}
                    }
                    window._suppressGasAutoPush = false;

                    updateSidebarLogo();
                    updateLowStockNavBadge();
                    applyRolePermissionsUI();
                    switchTab('dashboard');
                    showToast(`Đã khôi phục thành công ${appState.items.length} sản phẩm & ${appState.orders.length} đơn hàng!`);
                } catch (err) {
                    console.error('Import JSON error:', err);
                    showToast('Lỗi đọc file JSON: ' + (err.message || 'Tệp không hợp lệ'), 'error');
                } finally {
                    if (inputEl) inputEl.value = '';
                }
            };
            reader.onerror = () => {
                showToast('Không thể đọc tệp JSON đã chọn!', 'error');
                if (inputEl) inputEl.value = '';
            };
            reader.readAsText(file, 'utf-8');
        }

        function openResetModal() {
            if (!isAdminUser()) {
                showToast('Tài khoản Nhân viên không có quyền Reset dữ liệu!', 'error');
                return;
            }
            const inp = document.getElementById('reset-admin-password-input');
            const err = document.getElementById('reset-pass-error');
            if (inp) inp.value = '';
            if (err) err.classList.add('hidden');
            openModal('modal-reset-confirm');
            setTimeout(() => inp?.focus(), 60);
        }

        function confirmResetData() {
            if (!isAdminUser()) {
                showToast('Chỉ tài khoản Admin mới được phép Reset dữ liệu!', 'error');
                return;
            }
            const enteredPass = (document.getElementById('reset-admin-password-input')?.value || '').trim();
            const actualAdminPass = String(appState?.authConfig?.adminPass !== undefined && appState?.authConfig?.adminPass !== '' ? appState.authConfig.adminPass : '123456');
            const hc = appState?.authHashConfig;
            const passOk = (hc && hc.adminPassHash && typeof lclHashPassword === 'function')
                ? (lclHashPassword(enteredPass) === hc.adminPassHash)
                : (enteredPass === actualAdminPass);
            const err = document.getElementById('reset-pass-error');
            if (!passOk) {
                if (err) {
                    err.textContent = 'Mật khẩu Admin không chính xác! Không thể thực hiện Reset.';
                    err.classList.remove('hidden');
                }
                return;
            }
            if (err) err.classList.add('hidden');
            ensureAutoDailySnapshot('PRE_RESET');
            localStorage.removeItem(STORAGE_KEY);
            if (window.LCLAutoDraft) window.LCLAutoDraft.clearAll();
            salesCart = [];
            buildPcCart = [];
            quoteRows = [];
            loadState();
            updateSidebarLogo();
            closeModal('modal-reset-confirm');
            switchTab('dashboard');
            showToast('Đã xác thực Admin và làm sạch dữ liệu hệ thống!');
        }

        let deferredPwaPrompt = null;
        window.addEventListener('beforeinstallprompt', (e) => {
            e.preventDefault();
            deferredPwaPrompt = e;
            const box = document.getElementById('pwa-direct-install-box');
            if (box) box.classList.remove('hidden');
        });

        async function triggerPwaInstallPrompt() {
            if (!deferredPwaPrompt) return;
            deferredPwaPrompt.prompt();
            await deferredPwaPrompt.userChoice;
            deferredPwaPrompt = null;
            closeModal('modal-install-app');
        }

        function setupPwaManifestAndIcons() {
            try {
                function createIcon(size) {
                    const c = document.createElement('canvas');
                    c.width = size; c.height = size;
                    const ctx = c.getContext('2d');
                    ctx.fillStyle = '#ffffff';
                    ctx.beginPath();
                    ctx.roundRect(0, 0, size, size, size * 0.22);
                    ctx.fill();
                    ctx.strokeStyle = '#e2e8f0';
                    ctx.lineWidth = Math.max(2, size * 0.02);
                    ctx.stroke();

                    const s = size / 120;
                    ctx.save(); ctx.scale(s, s);
                    ctx.strokeStyle = '#dc2626'; ctx.lineWidth = 7; ctx.lineJoin = 'round';
                    ctx.beginPath();
                    ctx.moveTo(14, 18); ctx.lineTo(76, 18);
                    ctx.quadraticCurveTo(84, 18, 86, 26); ctx.lineTo(95, 70); ctx.lineTo(110, 70);
                    ctx.moveTo(95, 78); ctx.lineTo(26, 78);
                    ctx.quadraticCurveTo(18, 78, 16, 70); ctx.lineTo(7, 26);
                    ctx.stroke();
                    ctx.fillStyle = '#dc2626'; ctx.textAlign = 'center';
                    ctx.font = '900 24px Arial, sans-serif'; ctx.fillText('LCL', 50, 57);
                    ctx.font = 'italic 800 12px Arial, sans-serif'; ctx.fillText('COMPUTECH', 60, 96);
                    ctx.restore();
                    return c.toDataURL('image/png');
                }
                const icon192 = createIcon(192);
                const icon512 = createIcon(512);
                const metaTags = [
                    { name: 'apple-mobile-web-app-capable', content: 'yes' },
                    { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
                    { name: 'apple-mobile-web-app-title', content: 'LCL COMPUTECH' },
                    { name: 'mobile-web-app-capable', content: 'yes' },
                    { name: 'theme-color', content: '#0f172a' }
                ];
                metaTags.forEach(m => {
                    const el = document.createElement('meta');
                    el.name = m.name; el.content = m.content;
                    document.head.appendChild(el);
                });
                const appleIcon = document.createElement('link');
                appleIcon.rel = 'apple-touch-icon'; appleIcon.href = icon192;
                document.head.appendChild(appleIcon);

                const manifest = {
                    name: 'LCL COMPUTECH — Quản Lý Kho & Bán Hàng',
                    short_name: 'LCL COMPUTECH',
                    start_url: window.location.href,
                    scope: './',
                    display: 'standalone',
                    background_color: '#0f172a',
                    theme_color: '#0f172a',
                    icons: [
                        { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any maskable' },
                        { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
                    ]
                };
                const blob = new Blob([JSON.stringify(manifest)], { type: 'application/manifest+json' });
                const mLink = document.createElement('link');
                mLink.rel = 'manifest'; mLink.href = URL.createObjectURL(blob);
                document.head.appendChild(mLink);
            } catch (e) {}
        }

        // ==================== APP BOOTSTRAP ====================
        window.addEventListener('DOMContentLoaded', () => {
            loadState();
            updateSidebarLogo();
            updateLowStockNavBadge();
            setupPwaManifestAndIcons();

            // Kiểm tra phiên đăng nhập hiện tại
            const savedRole = sessionStorage.getItem(SESSION_AUTH_KEY);
            if (savedRole === 'ADMIN' || savedRole === 'STAFF') {
                currentUserRole = savedRole;
                hideSensitiveValues = (savedRole === 'STAFF');
                document.getElementById('auth-lock-screen')?.classList.add('hidden');
            }
            applyRolePermissionsUI();
            switchTab('dashboard');
            populateGasSyncForm();
            const initGasCfg = getGasSyncConfig();
            if (initGasCfg.url && initGasCfg.autoSync) {
                pullStateFromGasCloud(false);
                startGasCloudPolling();
            }
        });
        function createManualSnapshotNow() {
            ensureAutoDailySnapshot('MANUAL');
            saveState(true);
            renderSettingsExtras();
            showToast('Đã tạo bản chụp sao lưu dữ liệu hiện tại!');
        }

        function restoreSnapshotById(snapId) {
            const snaps = appState.dailySnapshots || [];
            const snap = snaps.find(s => s.id === snapId);
            if (!snap || !snap.data) return;
            openDeleteConfirmModal(
                'Xác Nhận Khôi Phục Bản Sao Lưu?',
                `Bạn có chắc chắn muốn khôi phục toàn bộ dữ liệu về thời điểm <strong>${snap.label}</strong> (${snap.itemCount} SP, ${snap.orderCount} đơn)?`,
                () => {
                    const keepSnaps = appState.dailySnapshots;
                    appState = {
                        ...appState,
                        ...JSON.parse(JSON.stringify(snap.data)),
                        dailySnapshots: keepSnaps
                    };
                    appendAuditLog('Khôi phục bản sao lưu', snap.label, `Khôi phục ${appState.items.length} SP, ${appState.orders.length} đơn`);
                    saveState(true);
                    renderAll();
                    showToast(`Đã khôi phục dữ liệu từ "${snap.label}"!`);
                }
            );
        }

        function renderSettingsExtras() {
            if (!appState) return;
            if (!Array.isArray(appState.dailySnapshots) || appState.dailySnapshots.length === 0) {
                ensureAutoDailySnapshot('INIT');
            }

            const snapBox = document.getElementById('daily-snapshots-list');
            if (snapBox) {
                const snaps = appState.dailySnapshots || [];
                snapBox.innerHTML = snaps.length === 0
                    ? '<div class="p-4 text-center text-slate-400">Chưa có bản chụp tự động nào.</div>'
                    : snaps.map(s => `
                        <div class="p-3 bg-white flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <div class="font-bold text-slate-900">${s.label}</div>
                                <div class="text-[10px] text-slate-500">Lưu lúc ${s.time || ''} • ${s.itemCount || 0} SP • ${s.orderCount || 0} đơn hàng</div>
                            </div>
                            <button type="button" onclick="restoreSnapshotById('${s.id}')" class="px-3 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-extrabold text-[11px]">
                                <i class="fa-solid fa-rotate-left mr-1"></i> Khôi phục
                            </button>
                        </div>
                    `).join('');
            }

            const logTbody = document.getElementById('audit-log-tbody');
            if (logTbody) {
                const logs = appState.auditLogs || [];
                logTbody.innerHTML = logs.length === 0
                    ? '<tr><td colspan="5" class="py-6 text-center text-slate-400">Chưa có nhật ký thao tác nào.</td></tr>'
                    : logs.slice(0, 80).map(l => `
                        <tr class="hover:bg-slate-50">
                            <td class="py-2 px-3 font-mono-code text-[11px] text-slate-500 whitespace-nowrap">${l.time}</td>
                            <td class="py-2 px-3 font-bold text-slate-800 whitespace-nowrap">${l.actor}</td>
                            <td class="py-2 px-3"><span class="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-bold text-[10px]">${l.actionType}</span></td>
                            <td class="py-2 px-3 font-semibold text-slate-900">${l.targetName}</td>
                            <td class="py-2 px-3 text-slate-600">${l.detail}</td>
                        </tr>
                    `).join('');
            }
        }

        function updateSyncStatusIndicator(state) {
            const el = document.getElementById('sync-status-text');
            if (!el) return;
            if (state === 'CONFLICT') el.textContent = 'Có bản mới';
            else if (state === 'ERROR') el.textContent = 'Lỗi lưu';
            else el.textContent = 'Đã lưu';
        }

        let _pendingExternalStateRaw = null;

        window.addEventListener('storage', (e) => {
            if (e.key === STORAGE_KEY && e.newValue) {
                try {
                    const incoming = JSON.parse(e.newValue);
                    if (incoming && incoming._lastUpdatedAt && incoming._lastUpdatedAt !== appState?._lastUpdatedAt) {
                        _pendingExternalStateRaw = e.newValue;
                        updateSyncStatusIndicator('CONFLICT');
                        const banner = document.getElementById('sync-conflict-banner');
                        const msg = document.getElementById('sync-conflict-msg');
                        if (banner) banner.classList.remove('hidden');
                        if (msg) msg.textContent = `Dữ liệu vừa được cập nhật từ một tab / thiết bị khác (${incoming._lastDeviceTag || 'thiết bị khác'}). Bạn muốn tải dữ liệu mới nhất hay giữ bản đang làm việc?`;
                    }
                } catch (err) {}
            }
        });

        function applyLatestExternalSync() {
            if (!_pendingExternalStateRaw) return;
            try {
                appState = JSON.parse(_pendingExternalStateRaw);
                _pendingExternalStateRaw = null;
                document.getElementById('sync-conflict-banner')?.classList.add('hidden');
                updateSyncStatusIndicator('SYNCED');
                renderAll();
                showToast('Đã cập nhật dữ liệu mới nhất!');
            } catch (err) {}
        }

        function dismissSyncConflictBanner() {
            _pendingExternalStateRaw = null;
            document.getElementById('sync-conflict-banner')?.classList.add('hidden');
        }

        document.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.altKey) && (e.key === 'k' || e.key === 'K')) {
                e.preventDefault();
                const qInp = document.getElementById('global-quick-search');
                if (qInp) {
                    qInp.focus();
                    qInp.select();
                }
            }
        });


        // ==================== GOOGLE APPS SCRIPT TWO-WAY CLOUD SYNC ====================
        const GAS_SYNC_CFG_KEY = 'lcl_computech_gas_sync_cfg_v1';
        let _gasPushTimer = null;
        let _gasPollTimer = null;
        let _gasSyncInFlight = false;

        function getGasSyncConfig() {
            try {
                const raw = localStorage.getItem(GAS_SYNC_CFG_KEY);
                const parsed = raw ? JSON.parse(raw) : {};
                return {
                    url: (parsed.url || appState?.gasSyncConfig?.url || '').trim(),
                    token: (parsed.token || appState?.gasSyncConfig?.token || '').trim(),
                    autoSync: parsed.autoSync !== undefined ? Boolean(parsed.autoSync) : true
                };
            } catch (e) {
                return { url: '', token: '', autoSync: true };
            }
        }

        function populateGasSyncForm() {
            const cfg = getGasSyncConfig();
            const urlEl = document.getElementById('set-gas-sync-url');
            const tokEl = document.getElementById('set-gas-sync-token');
            const autoEl = document.getElementById('set-gas-auto-sync');
            if (urlEl) urlEl.value = cfg.url;
            if (tokEl) tokEl.value = cfg.token;
            if (autoEl) autoEl.checked = cfg.autoSync;
            updateGasSyncBadge(cfg.url ? 'READY' : 'UNCONFIGURED', cfg.url ? 'Sẵn sàng đồng bộ Drive' : 'Chưa cấu hình URL');
        }

        let _gasConsecutiveErrors = 0;
        let _gasPausedDueToError = false;

        function updateGasSyncBadge(status, text) {
            const badge = document.getElementById('gas-sync-badge');
            const line = document.getElementById('gas-sync-status-line');
            const topText = document.getElementById('sync-status-text');
            if (badge) {
                badge.className = 'px-2.5 py-1 rounded-full font-bold text-[11px] ';
                if (status === 'OK' || status === 'READY') badge.className += 'bg-emerald-100 text-emerald-800';
                else if (status === 'SYNCING') badge.className += 'bg-blue-100 text-blue-800';
                else if (status === 'PAUSED') badge.className += 'bg-amber-100 text-amber-800';
                else if (status === 'ERR') badge.className += 'bg-rose-100 text-rose-700';
                else badge.className += 'bg-slate-100 text-slate-600';
                badge.textContent = text;
            }
            if (line && text) {
                const nowStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });
                line.textContent = `[${nowStr}] ${text}`;
            }
            if (topText && (status === 'OK' || status === 'SYNCING' || status === 'ERR' || status === 'PAUSED' || status === 'UNCONFIGURED')) {
                topText.textContent = status === 'SYNCING' ? 'Đang đồng bộ...'
                    : status === 'PAUSED' ? 'Tạm dừng Drive'
                    : status === 'ERR' ? 'Lỗi Drive'
                    : status === 'UNCONFIGURED' ? 'Lưu nội bộ'
                    : 'Đã đồng bộ';
            }
        }

        function handleGasSyncFailure(err, actionLabel, isManual) {
            const msg = String(err?.message || 'Không kết nối được');
            const isPermanent = /\b404\b|Failed to fetch|NetworkError|CORS/i.test(msg);
            _gasConsecutiveErrors += 1;
            if (!isManual && (isPermanent || _gasConsecutiveErrors >= 3)) {
                _gasPausedDueToError = true;
                clearInterval(_gasPollTimer);
                clearTimeout(_gasPushTimer);
                updateGasSyncBadge('PAUSED', 'Tạm dừng đồng bộ Drive (URL 404 / chặn CORS từ file://). Hãy kiểm tra URL trong Cài Đặt rồi bấm Lưu & Kết Nối.');
                return;
            }
            if (isManual) console.error(`GAS ${actionLabel} Error:`, err);
            updateGasSyncBadge('ERR', `Lỗi ${actionLabel} Drive: ${msg}`);
            if (isManual) showToast(`Không ${actionLabel} được với Drive: ${msg}`, 'error');
        }

        function saveGasSyncConfig() {
            const url = (document.getElementById('set-gas-sync-url')?.value || '').trim();
            const token = (document.getElementById('set-gas-sync-token')?.value || '').trim();
            const autoSync = Boolean(document.getElementById('set-gas-auto-sync')?.checked);
            if (url && !/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec/i.test(url)) {
                showToast('URL Apps Script phải có dạng https://script.google.com/macros/s/.../exec', 'error');
                return;
            }
            _gasConsecutiveErrors = 0;
            _gasPausedDueToError = false;
            const cfg = { url, token, autoSync };
            localStorage.setItem(GAS_SYNC_CFG_KEY, JSON.stringify(cfg));
            if (appState) {
                appState.gasSyncConfig = cfg;
                window._suppressGasAutoPush = true;
                saveState(true);
                window._suppressGasAutoPush = false;
            }
            startGasCloudPolling();
            if (url) {
                updateGasSyncBadge('SYNCING', 'Đang kiểm tra kết nối Google Drive...');
                pullStateFromGasCloud(true);
            } else {
                updateGasSyncBadge('UNCONFIGURED', 'Đã tắt đồng bộ đám mây');
                showToast('Đã xóa URL đồng bộ Google Drive!');
            }
        }

        function scheduleGasCloudPush() {
            if (window.LCLFirebaseSync && typeof window.LCLFirebaseSync.isConnected === 'function' && window.LCLFirebaseSync.isConnected()) return;
            const cfg = getGasSyncConfig();
            if (!cfg.url || !cfg.autoSync || _gasPausedDueToError) return;
            clearTimeout(_gasPushTimer);
            _gasPushTimer = setTimeout(() => {
                pushStateToGasCloud(false);
            }, 300);
        }

        function flushPendingGasCloudPush() {
            const cfg = getGasSyncConfig();
            if (!cfg.url || !cfg.autoSync || _gasPausedDueToError || !window._hasPendingCloudPush) return;
            clearTimeout(_gasPushTimer);
            pushStateToGasCloud(false);
        }

        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                flushPendingGasCloudPush();
            } else if (document.visibilityState === 'visible') {
                const cfg = getGasSyncConfig();
                if (cfg.url && cfg.autoSync && !_gasPausedDueToError) {
                    if (window._hasPendingCloudPush) flushPendingGasCloudPush();
                    else pullStateFromGasCloud(false);
                }
            }
        });
        window.addEventListener('pagehide', flushPendingGasCloudPush);
        window.addEventListener('online', () => {
            const cfg = getGasSyncConfig();
            if (cfg.url && cfg.autoSync) {
                _gasConsecutiveErrors = 0;
                _gasPausedDueToError = false;
                if (window._hasPendingCloudPush) flushPendingGasCloudPush();
                else pullStateFromGasCloud(false);
            }
        });

        function buildCloudSyncPayloadState() {
            const copy = JSON.parse(JSON.stringify(appState || {}));
            delete copy.dailySnapshots;
            return copy;
        }

        async function pushStateToGasCloud(isManual = false) {
            const cfg = getGasSyncConfig();
            if (!cfg.url) {
                if (isManual) showToast('Vui lòng nhập URL Google Apps Script trước!', 'warning');
                return;
            }
            if (_gasSyncInFlight && !isManual) {
                // Nếu đang bận đồng bộ, xếp lịch thử lại ngay sau 800ms để không bao giờ bỏ sót thao tác vừa lưu trên ĐT!
                clearTimeout(_gasPushTimer);
                _gasPushTimer = setTimeout(() => pushStateToGasCloud(false), 800);
                return;
            }
            _gasSyncInFlight = true;
            updateGasSyncBadge('SYNCING', 'Đang đẩy dữ liệu lên Google Drive...');
            try {
                const pushTs = Number(appState?._lastUpdatedAt) || Date.now();
                const payload = {
                    action: 'push',
                    token: cfg.token,
                    updatedAt: pushTs,
                    deviceTag: appState?._lastDeviceTag || 'LCL Client',
                    state: buildCloudSyncPayloadState()
                };
                const bodyJson = JSON.stringify(payload);
                const fetchOpts = {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: bodyJson
                };
                if (bodyJson.length < 60000) fetchOpts.keepalive = true;
                const res = await fetch(cfg.url, fetchOpts);
                const text = await res.text();
                let data = {};
                try { data = JSON.parse(text); } catch (e) {}
                if (!res.ok || data.ok === false) {
                    throw new Error(data.error || `HTTP ${res.status}`);
                }
                if (isManual) { _gasConsecutiveErrors = 0; _gasPausedDueToError = false; }
                window._hasPendingCloudPush = false;
                _gasConsecutiveErrors = 0;
                _gasPausedDueToError = false;
                if (data.status === 'STALE' && data.state) {
                    applyCloudIncomingState(data.state, false);
                    updateGasSyncBadge('OK', 'Đã nhận bản mới hơn từ thiết bị khác');
                    if (isManual) showToast('Trên Drive có bản mới hơn, đã tự cập nhật về máy!');
                } else {
                    updateGasSyncBadge('OK', 'Đã đồng bộ lên Google Drive');
                    if (isManual) showToast('Đã đẩy toàn bộ dữ liệu lên Google Drive thành công!');
                }
            } catch (err) {
                handleGasSyncFailure(err, 'đẩy', isManual);
            } finally {
                _gasSyncInFlight = false;
            }
        }

        function applyCloudIncomingState(remoteState, silent = false) {
            if (!remoteState || typeof remoteState !== 'object' || !Array.isArray(remoteState.items)) return;
            const keepSnaps = appState?.dailySnapshots || [];
            const keepGasCfg = getGasSyncConfig();
            const def = getDefaultState();
            const preservedTs = Number(remoteState._lastUpdatedAt) || Date.now();
            appState = Object.assign({}, def, remoteState, {
                _lastUpdatedAt: preservedTs,
                dailySnapshots: keepSnaps,
                gasSyncConfig: keepGasCfg,
                customerPayments: Array.isArray(remoteState.customerPayments) ? remoteState.customerPayments : (Array.isArray(remoteState.customerDebtPayments) ? remoteState.customerDebtPayments : []),
                supplierPayments: Array.isArray(remoteState.supplierPayments) ? remoteState.supplierPayments : (Array.isArray(remoteState.supplierDebtPayments) ? remoteState.supplierDebtPayments : [])
            });
            window._isApplyingCloudSync = true;
            window._suppressGasAutoPush = true;
            saveState(true);
            window._suppressGasAutoPush = false;
            window._isApplyingCloudSync = false;
            window._hasPendingCloudPush = false;
            renderAll();
            if (!silent) {
                showToast(`Đã tự động đồng bộ dữ liệu mới nhất từ ${remoteState._lastDeviceTag || 'Google Drive'}!`);
            }
        }

        async function pullStateFromGasCloud(isManual = false) {
            if (!isManual && window.LCLFirebaseSync && typeof window.LCLFirebaseSync.isConnected === 'function' && window.LCLFirebaseSync.isConnected()) return;
            const cfg = getGasSyncConfig();
            if (!cfg.url) {
                if (isManual) showToast('Vui lòng nhập URL Google Apps Script trước!', 'warning');
                return;
            }
            if (window._hasPendingCloudPush && !isManual) {
                // Nếu máy hiện tại đang có thay đổi chưa đẩy xong thì ưu tiên đẩy lên trước, không ghi đè mất dữ liệu mới!
                await pushStateToGasCloud(false);
                return;
            }
            if (_gasSyncInFlight && !isManual) return;
            _gasSyncInFlight = true;
            if (isManual) updateGasSyncBadge('SYNCING', 'Đang tải dữ liệu từ Google Drive...');
            try {
                const sep = cfg.url.includes('?') ? '&' : '?';
                const reqUrl = `${cfg.url}${sep}action=pull&token=${encodeURIComponent(cfg.token || '')}&t=${Date.now()}`;
                const res = await fetch(reqUrl, { method: 'GET', cache: 'no-store' });
                const text = await res.text();
                let data = {};
                try { data = JSON.parse(text); } catch (e) {
                    throw new Error('Phản hồi không phải JSON (kiểm tra quyền truy cập Web App = Bất kỳ ai)');
                }
                if (!res.ok || data.ok === false) {
                    throw new Error(data.error || `HTTP ${res.status}`);
                }

                const remoteState = data.state;
                const remoteTs = Number(remoteState?._lastUpdatedAt || data.updatedAt || 0);
                const localTs = Number(appState?._lastUpdatedAt || 0);

                _gasConsecutiveErrors = 0;
                _gasPausedDueToError = false;
                if (remoteState && Array.isArray(remoteState.items) && remoteTs > localTs) {
                    applyCloudIncomingState(remoteState, false);
                    updateGasSyncBadge('OK', 'Đã cập nhật bản mới từ Google Drive');
                } else if (!remoteState && localTs > 0) {
                    _gasSyncInFlight = false;
                    await pushStateToGasCloud(isManual);
                    return;
                } else {
                    updateGasSyncBadge('OK', 'Dữ liệu đã khớp mới nhất với Drive');
                    if (isManual) showToast('Dữ liệu trên máy đang là bản mới nhất!');
                }
            } catch (err) {
                handleGasSyncFailure(err, 'tải', isManual);
            } finally {
                _gasSyncInFlight = false;
            }
        }

        function startGasCloudPolling() {
            clearInterval(_gasPollTimer);
            const cfg = getGasSyncConfig();
            if (!cfg.url || !cfg.autoSync || _gasPausedDueToError) return;
            _gasPollTimer = setInterval(() => {
                if (document.visibilityState === 'visible' && !_gasPausedDueToError) {
                    pullStateFromGasCloud(false);
                }
            }, 6000);
        }

        function renderAll() {
            try {
                updateSidebarLogo();
                updateLowStockNavBadge();
                applyRolePermissionsUI();
                const activeTab = document.querySelector('.tab-panel.active');
                const tabId = activeTab ? activeTab.id.replace('tab-', '') : 'dashboard';
                switchTab(tabId);
            } catch (e) {}
        }

