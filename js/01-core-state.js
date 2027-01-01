/* ==================== 01-core-state.js ==================== */
/* Config, security/escapeHtml/generateUniqueId, integrity check, appState, snapshots, auditLogs, auth */
        const STORAGE_KEY = 'lcl_computech_crm_v5_local';
        const SESSION_AUTH_KEY = 'lcl_computech_session_role';

        // === v124: Security, Safe ID & Integrity Helpers ===
        function escapeHtml(val) {
            return String(val ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }
        window.escapeHtml = escapeHtml;

        let _lclIdSeq = 0;
        function generateUniqueId(prefix, existingList = null) {
            const p = String(prefix || 'ID').trim();
            const existing = Array.isArray(existingList)
                ? new Set(existingList.map(x => (typeof x === 'string' ? x : x?.id)).filter(Boolean))
                : null;
            for (let attempt = 0; attempt < 20; attempt++) {
                _lclIdSeq = (_lclIdSeq + 1) % 1296;
                const ts = Date.now().toString(36).toUpperCase().slice(-5);
                const seq = _lclIdSeq.toString(36).toUpperCase().padStart(2, '0');
                const rnd = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
                const id = `${p}-${ts}${seq}${rnd}`;
                if (!existing || !existing.has(id)) return id;
            }
            return `${p}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
        }
        window.generateUniqueId = generateUniqueId;

        function showStorageWarningBanner(msg) {
            let banner = document.getElementById('lcl-storage-quota-banner');
            if (!banner) {
                banner = document.createElement('div');
                banner.id = 'lcl-storage-quota-banner';
                banner.className = 'fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-[200] p-3.5 rounded-2xl bg-rose-700 text-white shadow-2xl border-2 border-rose-300 text-xs font-bold flex items-start gap-2.5';
                document.body.appendChild(banner);
            }
            banner.innerHTML = `<i class="fa-solid fa-triangle-exclamation text-amber-300 text-base mt-0.5 shrink-0"></i><div class="flex-1"><div class="font-extrabold">CẢNH BÁO LƯU DỮ LIỆU!</div><div class="font-normal mt-0.5">${escapeHtml(msg)}</div></div><button type="button" onclick="this.parentElement.remove()" class="text-white/80 hover:text-white px-1"><i class="fa-solid fa-xmark"></i></button>`;
        }
        window.showStorageWarningBanner = showStorageWarningBanner;

        window.runDataIntegrityCheck = function () {
            if (!appState) return null;
            const items = Array.isArray(appState.items) ? appState.items : [];
            const orders = Array.isArray(appState.orders) ? appState.orders : [];
            const customers = Array.isArray(appState.customers) ? appState.customers : [];
            const availItems = items.filter(i => i.status === 'AVAILABLE');
            const availValue = availItems.reduce((s, i) => s + (Math.max(0, Number(i.importPrice) || 0)), 0);
            const totalCustRecv = customers.reduce((s, p) => s + (typeof getPartnerLedgerStats === 'function' ? getPartnerLedgerStats(p).receivableDebt : 0), 0);
            const totalSuppPay = customers.reduce((s, p) => s + (typeof getPartnerLedgerStats === 'function' ? getPartnerLedgerStats(p).payableDebt : 0), 0);

            const findDupIds = (arr) => {
                const seen = new Set();
                const dups = [];
                arr.forEach(x => {
                    if (!x?.id) return;
                    if (seen.has(x.id)) dups.push(x.id);
                    else seen.add(x.id);
                });
                return dups;
            };
            const orderIdSet = new Set(orders.map(o => o.id));
            const orphanSoldItems = items.filter(i => i.status === 'SOLD' && i.orderId && !orderIdSet.has(i.orderId)).map(i => `${i.id}->${i.orderId}`);
            const orphanPayments = (appState.customerPayments || []).filter(cp => (cp.allocations || []).some(al => !orderIdSet.has(al.orderId))).map(cp => cp.id);
            const serialMap = new Map();
            availItems.forEach(i => {
                const sn = String(i.serial || '').trim().toUpperCase();
                if (!sn || sn === 'DICH-VU') return;
                serialMap.set(sn, (serialMap.get(sn) || 0) + 1);
            });
            const dupSerials = Array.from(serialMap.entries()).filter(([, c]) => c > 1).map(([sn, c]) => `${sn} (${c}x)`);

            const report = {
                inventoryAvailableQty: availItems.length,
                inventoryAvailableValue: availValue,
                totalItemsAll: items.length,
                totalOrders: orders.length,
                totalCustomerReceivableDebt: totalCustRecv,
                totalSupplierPayableDebt: totalSuppPay,
                duplicateOrderIds: findDupIds(orders),
                duplicateItemIds: findDupIds(items),
                duplicateCustomerIds: findDupIds(customers),
                duplicateAvailableSerials: dupSerials,
                orphanSoldItems,
                orphanCustomerPayments: orphanPayments
            };
            report.ok = report.duplicateOrderIds.length === 0
                && report.duplicateItemIds.length === 0
                && report.duplicateCustomerIds.length === 0
                && report.orphanSoldItems.length === 0;
            return report;
        };
        const DEFAULT_CATEGORIES = [
            'Laptop', 'PC / Workstation', 'Màn hình', 'Máy in', 'Mainboard', 'CPU', 'RAM',
            'Ổ cứng SSD / HDD', 'Card đồ họa (VGA)', 'Nguồn (PSU)', 'Vỏ Case',
            'Tản nhiệt', 'Phím / Chuột / Tai nghe', 'Sạc / Cáp / Phụ kiện', 'Thiết bị mạng / Văn phòng'
        ];

        const COMPANY_INFO = {
            fullName: 'CÔNG TY TNHH ĐẦU TƯ THƯƠNG MẠI QUỐC TẾ LCL',
            brandName: 'LCL COMPUTECH',
            taxCode: '2803085903',
            address: 'Lô 08-06 Đường Đặng Thí, MB 3037, Phường Hàm Rồng, Tỉnh Thanh Hoá, Việt Nam',
            email: 'hoadondientulcl@gmail.com',
            bankName: 'MB Bank',
            bankBin: '970422',
            bankAccount: '0974258222',
            bankOwner: 'NGUYEN THANH TUAN'
        };

        let appState = null;
        let currentUserRole = 'ADMIN'; // 'ADMIN' | 'STAFF'
        let hideSensitiveValues = false;
        let salesCart = [];
        let buildPcCart = [];
        let quoteRows = [];
        let aiParsedItems = [];
        let currentReportPeriod = 'DAY';
        let aiReceiptRawDataUrl = '';
        let aiReceiptRotatedDataUrl = '';
        let aiReceiptRotationDeg = 0;
        let selectedSupplierReturnPrices = {};

        function getTodayStr() {
            const d = new Date();
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }

        function getOffsetDateStr(daysOffset) {
            const d = new Date();
            d.setDate(d.getDate() + daysOffset);
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }

        function getDefaultState() {
            const today = getTodayStr();
            const d01 = getOffsetDateStr(-1);
            const d02 = getOffsetDateStr(-2);
            const d04 = getOffsetDateStr(-4);
            const d06 = getOffsetDateStr(-6);
            const d07 = getOffsetDateStr(-7);
            const d09 = getOffsetDateStr(-9);
            const d12 = getOffsetDateStr(-12);
            const d15 = getOffsetDateStr(-15);
            const d20 = getOffsetDateStr(-20);

            return {
                authConfig: {
                    adminUser: 'admin',
                    adminPass: '123456',
                    staffUser: 'nhanvien',
                    staffPass: '123456'
                },
                customLogoDataUrl: null,
                geminiApiKey: '',
                customCategories: [],
                customers: [
                    { id: 'CUST-01', role: 'CUSTOMER', name: 'Nguyễn Văn Hùng', phone: '0987654321', tax: '', address: 'Phường Đông Thọ, TP. Thanh Hóa', note: 'Khách quen hay mua laptop Dell' },
                    { id: 'CUST-02', role: 'CUSTOMER', name: 'Trần Thị Mai Lan', phone: '0912345678', tax: '', address: 'Phường Hàm Rồng, TP. Thanh Hóa', note: 'Giáo viên, ưu tiên sản phẩm mỏng nhẹ' },
                    { id: 'CUST-03', role: 'CUSTOMER', name: 'Phạm Quốc Tuấn', phone: '0978112233', tax: '', address: 'Huyện Hoằng Hóa, Thanh Hóa', note: 'Khách build PC đồ họa' },
                    { id: 'CUST-04', role: 'CUSTOMER', name: 'Công ty Kiến Trúc Lam Sơn', phone: '02373888999', tax: '2802991122', address: 'Đại lộ Lê Lợi, TP. Thanh Hóa', note: 'Khách doanh nghiệp xuất hóa đơn VAT' },
                    { id: 'CUST-05', role: 'CUSTOMER', name: 'Phòng Khám Đa Khoa An Bình', phone: '0904556677', tax: '2802776655', address: 'Quảng Xương, Thanh Hóa', note: 'Mua trọn gói PC văn phòng + màn hình' },
                    { id: 'CUST-06', role: 'CUSTOMER', name: 'Trung Tâm Ngoại Ngữ Sao Việt', phone: '0966889900', tax: '', address: 'Bỉm Sơn, Thanh Hóa', note: 'Lắp phòng học viên' },
                    { id: 'SUPP-01', role: 'BOTH', name: 'Kho Laptop Mỹ - Đối tác HN', phone: '0988111222', tax: '', address: 'Cầu Giấy, Hà Nội', note: 'Nguồn laptop Mỹ nguyên zin + Trao đổi hàng 2 chiều' },
                    { id: 'SUPP-02', role: 'BOTH', name: 'Kho Nhật - Đối tác HN', phone: '0977333444', tax: '', address: 'Thanh Xuân, Hà Nội', note: 'Chuyên ThinkPad & Dell hàng Nhật + Bù trừ công nợ' },
                    { id: 'SUPP-03', role: 'SUPPLIER', name: 'Kho Linh Kiện Sài Gòn', phone: '0909222333', tax: '', address: 'Quận 10, TP. HCM', note: 'Chuyên SSD, RAM, Sạc zin giá sỉ' },
                    { id: 'SUPP-04', role: 'SUPPLIER', name: 'NPP Màn Hình & PC Miền Bắc', phone: '0915667788', tax: '0108998877', address: 'Đống Đa, Hà Nội', note: 'Phân phối màn hình Dell, Asus, linh kiện New' },
                    { id: 'BOTH-03', role: 'BOTH', name: 'Lê Hoàng Nam (Sầm Sơn)', phone: '0936445566', tax: '', address: 'TP. Sầm Sơn, Thanh Hóa', note: 'Cửa hàng đối tác trao đổi hàng qua lại' },
                    { id: 'BOTH-04', role: 'BOTH', name: 'Sản Phẩm Tinh Minh Đức (Bỉm Sơn)', phone: '0945778899', tax: '', address: 'TX. Bỉm Sơn, Thanh Hóa', note: 'Đối tác giao lưu linh kiện PC cũ/mới' }
                ],
                items: [
                    { id: 'SP-2612-01', category: 'Laptop', name: 'Laptop Dell Latitude 7400', serial: '4FGK9Y2', condition: 'Đẹp 98%', cpu: 'Core i5-8365U', ram: '8GB DDR4', ssd: '256GB NVMe', gpu: '14" FHD IPS', specsText: '', imageUrl: 'https://placehold.co/240x180/eff6ff/1d4ed8?text=Dell+Latitude+7400', supplierId: 'SUPP-01', importDate: d20, importPrice: 5200000, sellPrice: 6800000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'SOLD', customerId: 'CUST-01', orderId: 'PX-2612-001', soldDate: d06, upgrades: [] },
                    { id: 'SP-2612-02', category: 'Laptop', name: 'Laptop Dell Latitude 7400', serial: '8HKL2Z9', condition: 'Like New 99%', cpu: 'Core i5-8365U', ram: '16GB DDR4', ssd: '512GB NVMe', gpu: '14" FHD IPS', specsText: '', imageUrl: 'https://placehold.co/240x180/eff6ff/1d4ed8?text=Dell+Latitude+7400', supplierId: 'SUPP-01', importDate: d15, importPrice: 5600000, sellPrice: 7400000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-03', category: 'Laptop', name: 'Laptop ThinkPad T490', serial: 'PF2A3XYZ', condition: 'Like New 99%', cpu: 'Core i5-8265U', ram: '16GB DDR4', ssd: '512GB NVMe', gpu: '14" FHD IPS', specsText: '', imageUrl: 'https://placehold.co/240x180/fef2f2/b91c1c?text=ThinkPad+T490', supplierId: 'SUPP-02', importDate: d15, importPrice: 6300000, sellPrice: 8200000, importPaid: false, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'SOLD', customerId: 'CUST-04', orderId: 'PX-2612-002', soldDate: d04, upgrades: [] },
                    { id: 'SP-2612-04', category: 'Laptop', name: 'Laptop ThinkPad T490', serial: 'PF2B8KLM', condition: 'Đẹp 98%', cpu: 'Core i5-8265U', ram: '8GB DDR4', ssd: '256GB NVMe', gpu: '14" FHD IPS', specsText: '', imageUrl: 'https://placehold.co/240x180/fef2f2/b91c1c?text=ThinkPad+T490', supplierId: 'SUPP-02', importDate: d12, importPrice: 5900000, sellPrice: 7700000, importPaid: false, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-05', category: 'Laptop', name: 'Laptop Dell Latitude 5400 (Mất tem đáy)', serial: '', condition: 'Đẹp 98%', cpu: 'Core i5-8365U', ram: '8GB DDR4', ssd: '256GB NVMe', gpu: '14" FHD', specsText: '', imageUrl: 'https://placehold.co/240x180/f1f5f9/334155?text=Dell+5400', supplierId: 'SUPP-01', importDate: d12, importPrice: 4800000, sellPrice: 6300000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 6, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-06', category: 'Laptop', name: 'Laptop HP EliteBook 840 G6', serial: '5CG9421ABC', condition: 'Like New 99%', cpu: 'Core i5-8365U', ram: '16GB DDR4', ssd: '512GB NVMe', gpu: '14" FHD Vỏ Nhôm', specsText: '', imageUrl: 'https://placehold.co/240x180/ecfdf5/047857?text=HP+840+G6', supplierId: 'SUPP-01', importDate: d09, importPrice: 5800000, sellPrice: 7600000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'SOLD', customerId: 'CUST-02', orderId: 'PX-2612-003', soldDate: d02, upgrades: [] },
                    { id: 'SP-2612-07', category: 'Màn hình', name: 'Màn hình Dell UltraSharp U2422H 24" FHD', serial: 'CN-0U2422-881', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: '24 inch FHD IPS 60Hz, 100% sRGB, Type-C, Chân xoay đa hướng', imageUrl: 'https://placehold.co/240x180/eff6ff/1e40af?text=Dell+U2422H', supplierId: 'SUPP-04', importDate: d09, importPrice: 4100000, sellPrice: 4950000, importPaid: false, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-08', category: 'Màn hình', name: 'Màn hình Asus ProArt PA248QV 24.1"', serial: 'M9LMQS04512', condition: 'Like New 99%', cpu: '', ram: '', ssd: '', gpu: '', specsText: '24.1 inch WUXGA IPS 75Hz, 100% sRGB / Rec.709 chuyên đồ họa', imageUrl: 'https://placehold.co/240x180/f8fafc/0f172a?text=Asus+PA248QV', supplierId: 'BOTH-03', importDate: d07, importPrice: 3400000, sellPrice: 4300000, importPaid: true, suppWarrantyMonths: 6, custWarrantyMonths: 12, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-09', category: 'CPU', name: 'CPU Intel Core i5-12400F Box', serial: 'X234K891', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'Socket LGA 1700 • 6 Nhân 12 Luồng • Xung tối đa 4.4GHz', imageUrl: 'https://placehold.co/240x180/eff6ff/2563eb?text=Core+i5-12400F', supplierId: 'SUPP-04', importDate: d07, importPrice: 2550000, sellPrice: 3150000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-10', category: 'Mainboard', name: 'Mainboard ASUS PRIME B760M-A DDR4', serial: 'R5M0KC11298', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'Socket 1700 • Chipset B760 • 4 khe RAM DDR4 • 2 khe M.2 PCIe 4.0', imageUrl: 'https://placehold.co/240x180/f1f5f9/1e293b?text=ASUS+B760M-A', supplierId: 'SUPP-04', importDate: d07, importPrice: 2350000, sellPrice: 2890000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-11', category: 'Card đồ họa (VGA)', name: 'VGA ASUS Dual RTX 3060 12GB GDDR6', serial: 'N3YVCM00921', condition: 'Đẹp 98%', cpu: '', ram: '', ssd: '', gpu: '', specsText: '12GB GDDR6 192-bit • 2 Quạt làm mát • Nguồn khuyến nghị 550W', imageUrl: 'https://placehold.co/240x180/fef2f2/dc2626?text=RTX+3060+12GB', supplierId: 'BOTH-04', importDate: d06, importPrice: 4800000, sellPrice: 5900000, importPaid: false, suppWarrantyMonths: 3, custWarrantyMonths: 6, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-12', category: 'RAM', name: 'RAM Kingston Fury Beast 16GB DDR4 3200MHz', serial: 'KST-998812', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'DDR4 Bus 3200MHz • Tản nhiệt nhôm đen • CL16', imageUrl: 'https://placehold.co/240x180/f8fafc/0f172a?text=RAM+16GB+DDR4', supplierId: 'SUPP-03', importDate: d06, importPrice: 780000, sellPrice: 1050000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-13', category: 'RAM', name: 'RAM Laptop DDR4 16GB Bus 3200 (Tháo sản phẩm)', serial: '', condition: 'Đẹp 98%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'SO-DIMM DDR4 3200MHz • Samsung / SK Hynix tháo sản phẩm nguyên bản', imageUrl: 'https://placehold.co/240x180/ecfdf5/065f46?text=SO-DIMM+16GB', supplierId: 'SUPP-03', importDate: d04, importPrice: 620000, sellPrice: 890000, importPaid: true, suppWarrantyMonths: 6, custWarrantyMonths: 12, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-14', category: 'Ổ cứng SSD / HDD', name: 'SSD Samsung 980 1TB NVMe M.2', serial: 'S649NX0T5512', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'M.2 2280 PCIe Gen 3x4 • Đọc 3500MB/s - Ghi 3000MB/s', imageUrl: 'https://placehold.co/240x180/eff6ff/1d4ed8?text=Samsung+980+1TB', supplierId: 'SUPP-03', importDate: d04, importPrice: 1350000, sellPrice: 1790000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-15', category: 'Nguồn (PSU)', name: 'Nguồn Cooler Master MWE 650 Bronze V2', serial: 'CM650V2-7741', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'Công suất thực 650W • Chuẩn 80 Plus Bronze • Quạt HDB 120mm', imageUrl: 'https://placehold.co/240x180/f1f5f9/334155?text=PSU+650W', supplierId: 'SUPP-04', importDate: d02, importPrice: 1120000, sellPrice: 1450000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-16', category: 'Vỏ Case', name: 'Vỏ Case Xigmatek Gaming X 3FX (Kèm 3 Fan)', serial: '', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'Hỗ trợ Main ATX / mATX • Kính cường lực hông • Sẵn 3 Fan RGB', imageUrl: 'https://placehold.co/240x180/f8fafc/0f172a?text=Case+Gaming+X', supplierId: 'SUPP-04', importDate: d02, importPrice: 650000, sellPrice: 890000, importPaid: true, suppWarrantyMonths: 12, custWarrantyMonths: 12, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-17', category: 'Sạc / Cáp / Phụ kiện', name: 'Sạc Dell Oval 65W Zin Tháo Sản Phẩm', serial: '', condition: 'Đẹp 98%', cpu: '', ram: '', ssd: '', gpu: '', specsText: '19.5V - 3.34A (65W) • Chân kim nhỏ 4.5mm zin chính hãng', imageUrl: 'https://placehold.co/240x180/f1f5f9/475569?text=Sac+Dell+65W', supplierId: 'SUPP-03', importDate: d02, importPrice: 220000, sellPrice: 380000, importPaid: true, suppWarrantyMonths: 6, custWarrantyMonths: 6, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-18', category: 'Phím / Chuột / Tai nghe', name: 'Combo Phím Chuột Không Dây Logitech MK270R', serial: 'LG-MK270-332', condition: 'New Seal 100%', cpu: '', ram: '', ssd: '', gpu: '', specsText: 'Kết nối Wireless 2.4GHz đầu thu Nano • Chống tràn nước • Pin 24 tháng', imageUrl: 'https://placehold.co/240x180/eff6ff/1e3a8a?text=Logitech+MK270R', supplierId: 'SUPP-04', importDate: d01, importPrice: 430000, sellPrice: 590000, importPaid: true, suppWarrantyMonths: 36, custWarrantyMonths: 36, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-19', category: 'Laptop', name: 'MacBook Air M1 2020 8GB/256GB Space Gray', serial: 'FVFG9210Q6L4', condition: 'Like New 99%', cpu: 'Apple M1 8-Core', ram: '8GB Unified', ssd: '256GB SSD', gpu: '13.3" Retina 2K', specsText: '', imageUrl: 'https://placehold.co/240x180/f8fafc/1e293b?text=MacBook+Air+M1', supplierId: 'SUPP-01', importDate: d01, importPrice: 12200000, sellPrice: 14500000, importPaid: false, suppWarrantyMonths: 3, custWarrantyMonths: 6, status: 'AVAILABLE', customerId: null, orderId: null, soldDate: null, upgrades: [] },
                    { id: 'SP-2612-20', category: 'Laptop', name: 'Laptop Dell Precision 5540 Workstation', serial: '9MNB542', condition: 'Đẹp 98%', cpu: 'Core i7-9850H', ram: '32GB DDR4', ssd: '512GB NVMe', gpu: 'Quadro T1000 4GB', specsText: '', imageUrl: 'https://placehold.co/240x180/fef2f2/991b1b?text=Precision+5540', supplierId: 'SUPP-01', importDate: d09, importPrice: 10500000, sellPrice: 13200000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'SOLD', customerId: 'CUST-03', orderId: 'PX-2612-004', soldDate: today, upgrades: [] },
                    { id: 'SP-2612-21', category: 'PC / Workstation', name: 'Bộ PC Văn Phòng LCL Core i5-10400 / 16GB / 256GB', serial: 'LCL-PC-001', condition: 'New Seal 100%', cpu: 'Core i5-10400', ram: '16GB DDR4', ssd: '256GB NVMe', gpu: 'UHD Graphics 630', specsText: '', imageUrl: 'https://placehold.co/240x180/ecfdf5/047857?text=PC+Van+Phong+LCL', supplierId: 'SUPP-04', importDate: d06, importPrice: 5400000, sellPrice: 6900000, importPaid: true, suppWarrantyMonths: 24, custWarrantyMonths: 24, status: 'SOLD', customerId: 'CUST-05', orderId: 'PX-2612-005', soldDate: d01, upgrades: [] },
                    { id: 'SP-2612-22', category: 'Laptop', name: 'Laptop Lenovo ThinkPad X1 Carbon Gen 8', serial: 'PF1X8009', condition: 'Like New 99%', cpu: 'Core i7-10610U', ram: '16GB LPDDR3', ssd: '512GB NVMe', gpu: '14" FHD Touch', specsText: '', imageUrl: 'https://placehold.co/240x180/fef2f2/b91c1c?text=ThinkPad+X1+G8', supplierId: 'SUPP-02', importDate: d15, importPrice: 9200000, sellPrice: 11500000, importPaid: true, suppWarrantyMonths: 3, custWarrantyMonths: 12, status: 'SOLD', customerId: 'CUST-06', orderId: 'PX-2612-006', soldDate: d07, upgrades: [] }
                ],
                orders: [
                    { id: 'PX-2612-001', date: d06, customerId: 'CUST-01', discount: 0, paidAmount: 6800000, total: 6800000, note: 'CK MB Bank đủ', items: [{ itemId: 'SP-2612-01', name: 'Laptop Dell Latitude 7400', serial: '4FGK9Y2', price: 6800000, warrantyMonths: 12, note: 'Tặng chuột + túi chống sốc' }] },
                    { id: 'PX-2612-002', date: d04, customerId: 'CUST-04', discount: 200000, paidAmount: 5000000, total: 8000000, note: 'Công ty hẹn thanh toán nốt sau khi xuất hóa đơn', items: [{ itemId: 'SP-2612-03', name: 'Laptop ThinkPad T490', serial: 'PF2A3XYZ', price: 8200000, warrantyMonths: 12, note: 'Cài sẵn AutoCAD + Office' }] },
                    { id: 'PX-2612-003', date: d02, customerId: 'CUST-02', discount: 100000, paidAmount: 7500000, total: 7500000, note: 'Tiền mặt tại quầy', items: [{ itemId: 'SP-2612-06', name: 'Laptop HP EliteBook 840 G6', serial: '5CG9421ABC', price: 7600000, warrantyMonths: 12, note: 'Bao test 7 ngày' }] },
                    { id: 'PX-2612-004', date: today, customerId: 'CUST-03', discount: 200000, paidAmount: 10000000, total: 13000000, note: 'Còn nợ 3tr hẹn cuối tuần CK', items: [{ itemId: 'SP-2612-20', name: 'Laptop Dell Precision 5540 Workstation', serial: '9MNB542', price: 13200000, warrantyMonths: 12, note: 'Sản phẩm trạm đồ họa' }] },
                    { id: 'PX-2612-005', date: d01, customerId: 'CUST-05', discount: 0, paidAmount: 6900000, total: 6900000, note: 'CK MB Bank', items: [{ itemId: 'SP-2612-21', name: 'Bộ PC Văn Phòng LCL Core i5-10400 / 16GB / 256GB', serial: 'LCL-PC-001', price: 6900000, warrantyMonths: 24, note: 'Lắp đặt tận nơi' }] },
                    { id: 'PX-2612-006', date: d07, customerId: 'CUST-06', discount: 0, paidAmount: 11500000, total: 11500000, note: 'CK MB Bank', items: [{ itemId: 'SP-2612-22', name: 'Laptop Lenovo ThinkPad X1 Carbon Gen 8', serial: 'PF1X8009', price: 11500000, warrantyMonths: 12, note: '' }] }
                ],
                quotes: [],
                rmaTickets: [],
                returns: [],
                supplierReturns: [],
                customerPayments: [],
                supplierPayments: [],
                financeRecords: [
                    { id: 'FIN-01', type: 'EXPENSE', category: 'Tiền thuê nhà / mặt bằng', title: 'Tiền thuê mặt bằng Lô 08-06 Đường Đặng Thí', amount: 6500000, date: d15, customerId: null },
                    { id: 'FIN-02', type: 'EXPENSE', category: 'Thuê nhân công / Lương', title: 'Lương kỹ thuật viên & bán hàng tháng', amount: 8500000, date: d06, customerId: null },
                    { id: 'FIN-03', type: 'EXPENSE', category: 'Tiền điện, nước, Internet', title: 'Tiền điện + Cáp quang Viettel cửa hàng', amount: 1450000, date: d04, customerId: null },
                    { id: 'FIN-04', type: 'EXPENSE', category: 'Vật tư kỹ thuật / Keo tản nhiệt', title: 'Keo tản nhiệt MX-4 + Bộ vệ sinh laptop', amount: 450000, date: d02, customerId: null },
                    { id: 'FIN-05', type: 'INCOME', category: 'Thu dịch vụ cài Win / Cài đặt', title: 'Cài Win + Vệ sinh laptop cho khách lẻ', amount: 150000, date: d01, customerId: 'CUST-01' }
                ]
            };
        }

        function loadState() {
            try {
                const raw = localStorage.getItem(STORAGE_KEY);
                if (!raw) {
                    appState = getDefaultState();
                    saveState();
                    return;
                }
                const parsed = JSON.parse(raw);
                const def = getDefaultState();
                appState = Object.assign({}, def, parsed);
                if (!appState.authConfig) appState.authConfig = def.authConfig;
                if (!Array.isArray(appState.items)) appState.items = def.items;
                if (!Array.isArray(appState.customers)) appState.customers = def.customers;
                if (!Array.isArray(appState.orders)) appState.orders = def.orders;
                if (!Array.isArray(appState.quotes)) appState.quotes = [];
                if (!Array.isArray(appState.rmaTickets)) appState.rmaTickets = [];
                if (!Array.isArray(appState.returns)) appState.returns = [];
                if (!Array.isArray(appState.supplierReturns)) appState.supplierReturns = [];
                if (!Array.isArray(appState.financeRecords)) appState.financeRecords = def.financeRecords;
                if (!Array.isArray(appState.customCategories)) appState.customCategories = [];
                if (!Array.isArray(appState.auditLogs)) appState.auditLogs = [];
                if (!Array.isArray(appState.stocktakeHistory)) appState.stocktakeHistory = [];
                if (!Array.isArray(appState.dailySnapshots)) appState.dailySnapshots = [];
                if (!Array.isArray(appState.customerPayments)) appState.customerPayments = [];
                if (!Array.isArray(appState.supplierPayments)) appState.supplierPayments = [];
                if (!Array.isArray(appState.skuCatalog)) appState.skuCatalog = [];
                if (!Array.isArray(appState.repairTickets)) appState.repairTickets = [];
            } catch (e) {
                appState = getDefaultState();
                saveState();
            }
        }

        function ensureAutoDailySnapshot(forceTag = '') {
            if (!appState || !Array.isArray(appState.items)) return;
            if (!Array.isArray(appState.dailySnapshots)) appState.dailySnapshots = [];
            const today = getTodayStr();
            const nowTime = new Date().toLocaleTimeString('vi-VN', { hour12: false });
            const snapKey = forceTag ? `${today}_${forceTag}_${Date.now().toString().slice(-4)}` : `${today}_AUTO`;

            if (!forceTag && appState.dailySnapshots.some(s => s.date === today && s.isAutoDaily)) {
                return;
            }

            const lightItems = appState.items.map(it => ({ ...it }));
            const snapshotData = {
                items: lightItems,
                orders: appState.orders || [],
                quotes: appState.quotes || [],
                customers: appState.customers || [],
                rmaTickets: appState.rmaTickets || [],
                returns: appState.returns || [],
                warranties: appState.warranties || [],
                returnExchanges: appState.returnExchanges || [],
                supplierReturns: appState.supplierReturns || [],
                supplierPayments: appState.supplierPayments || [],
                customerPayments: appState.customerPayments || [],
                financeRecords: appState.financeRecords || [],
                stocktakeHistory: appState.stocktakeHistory || [],
                customCategories: appState.customCategories || [],
                skuCatalog: appState.skuCatalog || [],
                repairTickets: appState.repairTickets || []
            };

            appState.dailySnapshots.unshift({
                id: 'SNAP-' + snapKey,
                date: today,
                time: nowTime,
                isAutoDaily: !forceTag,
                label: forceTag === 'PRE_RESET'
                    ? `Bản chụp trước khi Reset dữ liệu (${today} ${nowTime})`
                    : forceTag === 'PRE_BULK_IMPORT'
                        ? `Bản chụp trước khi Nhập lô hàng (${today} ${nowTime})`
                        : forceTag === 'PRE_STOCKTAKE'
                            ? `Bản chụp trước khi Cân bằng kiểm kê (${today} ${nowTime})`
                            : `Sao lưu tự động ngày ${formatDate(today)}`,
                itemCount: lightItems.length,
                orderCount: (appState.orders || []).length,
                data: snapshotData
            });

            if (appState.dailySnapshots.length > 10) {
                appState.dailySnapshots = appState.dailySnapshots.slice(0, 10);
            }
        }

        function appendAuditLog(actionType, targetName, detail) {
            if (!appState) return;
            if (!Array.isArray(appState.auditLogs)) appState.auditLogs = [];
            const now = new Date();
            const ts = `${now.toLocaleDateString('vi-VN')} ${now.toLocaleTimeString('vi-VN', { hour12: false })}`;
            const actor = isAdminUser() ? `${appState.authConfig?.adminUser || 'admin'} (Quản trị)` : `${appState.authConfig?.staffUser || 'nhanvien'} (Nhân viên)`;
            appState.auditLogs.unshift({
                id: 'LOG-' + Date.now().toString().slice(-6) + '-' + Math.floor(Math.random() * 90 + 10),
                time: ts,
                actor,
                actionType,
                targetName: targetName || '—',
                detail: detail || ''
            });
            if (appState.auditLogs.length > 300) {
                appState.auditLogs = appState.auditLogs.slice(0, 300);
            }
        }

        function saveState(skipSnapshotCheck = false) {
            try {
                if (!appState) return;
                if (!skipSnapshotCheck) ensureAutoDailySnapshot('');
                if (!window._isApplyingCloudSync) {
                    appState._lastUpdatedAt = Date.now();
                    appState._lastDeviceTag = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? 'Điện thoại / Tablet' : 'Máy tính (PC)';
                    window._hasPendingCloudPush = true;
                }
                // v124.3: Tách dailySnapshots ra khỏi localStorage (đã có bản mirror đầy đủ trong IndexedDB) để chống đầy trần 5MB
                const buildLeanLocalPayload = () => {
                    if (!appState || !Array.isArray(appState.dailySnapshots) || appState.dailySnapshots.length === 0) {
                        return appState;
                    }
                    const lean = Object.assign({}, appState, { dailySnapshots: [] });
                    return lean;
                };
                try {
                    localStorage.setItem(STORAGE_KEY, JSON.stringify(buildLeanLocalPayload()));
                } catch (quotaErr) {
                    const isQuota = quotaErr && (quotaErr.name === 'QuotaExceededError' || quotaErr.code === 22 || quotaErr.code === 1014);
                    if (isQuota && Array.isArray(appState.dailySnapshots) && appState.dailySnapshots.length > 0) {
                        appState.dailySnapshots = [];
                        localStorage.setItem(STORAGE_KEY, JSON.stringify(appState));
                        showStorageWarningBanner('Bộ nhớ trình duyệt đầy (5MB) — đã tạm dọn bản chụp nội bộ để lưu đơn hàng. Dữ liệu vẫn được mirror trong IndexedDB.');
                    } else {
                        throw quotaErr;
                    }
                }
                updateLowStockNavBadge();
                updateSyncStatusIndicator('SYNCED');
                if (!window._suppressGasAutoPush) {
                    scheduleGasCloudPush();
                }
                if (!window._isApplyingCloudSync && !window._suppressFirebaseAutoPush && window.LCLFirebaseSync && typeof window.LCLFirebaseSync.onLocalStateSaved === 'function') {
                    window.LCLFirebaseSync.onLocalStateSaved();
                }
            } catch (e) {
                console.error('Lỗi lưu localStorage:', e);
                updateSyncStatusIndicator('ERROR');
                showStorageWarningBanner('KHÔNG THỂ LƯU dữ liệu vào trình duyệt (' + (e?.message || 'Lỗi bộ nhớ') + '). Đừng tắt tab! Hãy xuất file sao lưu JSON ngay trong Cài Đặt.');
            }
        }

        // ==================== PHÂN QUYỀN BẢO MẬT & ĐĂNG NHẬP ====================
        // v124.4: Băm SHA-256 thuần JS (có muối cố định) để đồng bộ tài khoản PC ↔ ĐT qua Firebase mà KHÔNG lộ mật khẩu chữ thường
        function lclSha256Hex(ascii) {
            const bytes = new TextEncoder ? Array.from(new TextEncoder().encode(String(ascii))) : Array.from(String(ascii)).map(c => c.charCodeAt(0) & 0xff);
            const K = [
                0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
                0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
                0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
                0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
                0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
                0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
                0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
                0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2
            ];
            let H0=0x6a09e667,H1=0xbb67ae85,H2=0x3c6ef372,H3=0xa54ff53a,H4=0x510e527f,H5=0x9b05688c,H6=0x1f83d9ab,H7=0x5be0cd19;
            const rotr = (x, n) => (x >>> n) | (x << (32 - n));
            const bitLen = bytes.length * 8;
            bytes.push(0x80);
            while ((bytes.length % 64) !== 56) bytes.push(0);
            const hi = Math.floor(bitLen / 0x100000000);
            const lo = bitLen >>> 0;
            for (let i = 3; i >= 0; i--) bytes.push((hi >>> (i * 8)) & 0xff);
            for (let i = 3; i >= 0; i--) bytes.push((lo >>> (i * 8)) & 0xff);
            const w = new Array(64);
            for (let i = 0; i < bytes.length; i += 64) {
                for (let t = 0; t < 16; t++) {
                    w[t] = (bytes[i+t*4]<<24)|(bytes[i+t*4+1]<<16)|(bytes[i+t*4+2]<<8)|bytes[i+t*4+3];
                }
                for (let t = 16; t < 64; t++) {
                    const s0 = rotr(w[t-15],7)^rotr(w[t-15],18)^(w[t-15]>>>3);
                    const s1 = rotr(w[t-2],17)^rotr(w[t-2],19)^(w[t-2]>>>10);
                    w[t] = (w[t-16]+s0+w[t-7]+s1)|0;
                }
                let a=H0,b=H1,c=H2,d=H3,e=H4,f=H5,g=H6,h=H7;
                for (let t = 0; t < 64; t++) {
                    const S1 = rotr(e,6)^rotr(e,11)^rotr(e,25);
                    const ch = (e&f)^((~e)&g);
                    const temp1 = (h+S1+ch+K[t]+w[t])|0;
                    const S0 = rotr(a,2)^rotr(a,13)^rotr(a,22);
                    const maj = (a&b)^(a&c)^(b&c);
                    const temp2 = (S0+maj)|0;
                    h=g; g=f; f=e; e=(d+temp1)|0; d=c; c=b; b=a; a=(temp1+temp2)|0;
                }
                H0=(H0+a)|0; H1=(H1+b)|0; H2=(H2+c)|0; H3=(H3+d)|0;
                H4=(H4+e)|0; H5=(H5+f)|0; H6=(H6+g)|0; H7=(H7+h)|0;
            }
            return [H0,H1,H2,H3,H4,H5,H6,H7].map(x => (x >>> 0).toString(16).padStart(8,'0')).join('');
        }
        function lclHashPassword(pwd) {
            return 'v1$' + lclSha256Hex('LCL_CRM_SALT_2027::' + String(pwd ?? ''));
        }
        window.lclHashPassword = lclHashPassword;

        function isAdminUser() {
            return currentUserRole === 'ADMIN';
        }

        function isMaskedMode() {
            return !isAdminUser() || hideSensitiveValues;
        }

        function quickFillLogin(u, p) {
            document.getElementById('login-username').value = u;
            document.getElementById('login-password').value = p;
        }

        function handleAppLogin() {
            const u = (document.getElementById('login-username')?.value || '').trim();
            const uLower = u.toLowerCase();
            const p = (document.getElementById('login-password')?.value || '').trim();
            const errBox = document.getElementById('login-error-msg');
            const auth = (typeof appState !== 'undefined' && appState && appState.authConfig)
                ? appState.authConfig
                : { adminUser: 'admin', adminPass: '123456', staffUser: 'nhanvien', staffPass: '123456' };
            const hc = (typeof appState !== 'undefined' && appState && appState.authHashConfig && typeof appState.authHashConfig === 'object')
                ? appState.authHashConfig
                : null;
            const passHash = lclHashPassword(p);

            // v124.4: Tên đăng nhập KHÔNG phân biệt hoa/thường; khi đã có authHashConfig (SHA-256 đồng bộ PC ↔ ĐT) thì CHỈ chấp nhận mã băm mới (vô hiệu hóa mật khẩu cũ!)
            let matchedRole = '';
            if (hc && hc.adminUser && hc.adminPassHash) {
                if (uLower === String(hc.adminUser).trim().toLowerCase() && passHash === hc.adminPassHash) matchedRole = 'ADMIN';
                else if (hc.staffUser && hc.staffPassHash && uLower === String(hc.staffUser).trim().toLowerCase() && passHash === hc.staffPassHash) matchedRole = 'STAFF';
            } else {
                const adminName = (auth.adminUser || 'admin').trim().toLowerCase();
                const staffName = (auth.staffUser || 'nhanvien').trim().toLowerCase();
                const currentAdminPass = String(auth.adminPass !== undefined && auth.adminPass !== '' ? auth.adminPass : '123456');
                const currentStaffPass = String(auth.staffPass !== undefined && auth.staffPass !== '' ? auth.staffPass : '123456');
                if (uLower === adminName && p === currentAdminPass) matchedRole = 'ADMIN';
                else if (uLower === staffName && p === currentStaffPass) matchedRole = 'STAFF';
            }

            if (matchedRole === 'ADMIN') {
                currentUserRole = 'ADMIN';
                hideSensitiveValues = false;
                try { sessionStorage.setItem(SESSION_AUTH_KEY, 'ADMIN'); } catch (e) {}
            } else if (matchedRole === 'STAFF') {
                currentUserRole = 'STAFF';
                hideSensitiveValues = true;
                try { sessionStorage.setItem(SESSION_AUTH_KEY, 'STAFF'); } catch (e) {}
            } else {
                if (errBox) {
                    errBox.textContent = 'Sai tên đăng nhập hoặc mật khẩu! Vui lòng nhập đúng mật khẩu đang áp dụng.';
                    errBox.classList.remove('hidden');
                }
                return;
            }

            if (errBox) errBox.classList.add('hidden');
            const lockEl = document.getElementById('auth-lock-screen');
            if (lockEl) {
                lockEl.classList.add('hidden');
                lockEl.style.display = 'none';
            }
            try { if (typeof applyRolePermissionsUI === 'function') applyRolePermissionsUI(); } catch (e) {}
            try { if (typeof switchTab === 'function') switchTab('dashboard'); } catch (e) {}
            try { if (typeof showToast === 'function') showToast('Đăng nhập thành công!'); } catch (e) {}
        }

        function forceUnlockAppScreen() {
            // v124: Vô hiệu hóa bỏ khóa không cần mật khẩu để bảo vệ quyền Admin
            const errBox = document.getElementById('login-error-msg');
            if (errBox) {
                errBox.textContent = 'Vì lý do bảo mật, vui lòng đăng nhập bằng tài khoản và mật khẩu hợp lệ.';
                errBox.classList.remove('hidden');
            }
            if (typeof showToast === 'function') showToast('Vui lòng đăng nhập bằng mật khẩu hợp lệ!', 'warning');
            return false;
        }

        function logoutApp() {
            try { sessionStorage.removeItem(SESSION_AUTH_KEY); } catch (e) {}
            const passEl = document.getElementById('login-password');
            if (passEl) passEl.value = '';
            const errBox = document.getElementById('login-error-msg');
            if (errBox) errBox.classList.add('hidden');
            const lockEl = document.getElementById('auth-lock-screen');
            if (lockEl) {
                lockEl.classList.remove('hidden');
                lockEl.style.display = 'flex';
            }
            if (typeof showToast === 'function') showToast('Đã khóa màn hình hệ thống!');
        }

        function toggleSensitiveDataMask() {
            if (!isAdminUser()) {
                showToast('Tài khoản Nhân viên bán hàng không có quyền mở xem Doanh thu, Lợi nhuận và Giá nhập!', 'warning');
                return;
            }
            hideSensitiveValues = !hideSensitiveValues;
            applyRolePermissionsUI();
            const activeBtn = document.querySelector('.nav-btn.bg-red-600');
            switchTab(activeBtn ? activeBtn.dataset.tab : 'dashboard');
        }

        function applyRolePermissionsUI() {
            const nameEl = document.getElementById('sidebar-user-name');
            const roleEl = document.getElementById('sidebar-user-role-badge');
            const repNav = document.getElementById('nav-btn-reports');
            const setNav = document.getElementById('nav-btn-settings');
            const eyeBtn = document.getElementById('btn-toggle-privacy-eye');
            const resetBtn = document.getElementById('btn-header-reset-sample');
            const dashGrid = document.getElementById('dashboard-kpi-grid');
            const cardRev = document.getElementById('kpi-card-revenue');
            const cardProf = document.getElementById('kpi-card-profit');
            const finStrip = document.getElementById('finance-kpi-strip');
            const suppStrip = document.getElementById('supp-kpi-strip');

            if (isAdminUser()) {
                if (nameEl) nameEl.textContent = appState.authConfig?.adminUser || 'Admin';
                if (roleEl) {
                    roleEl.textContent = 'Quản trị (Toàn quyền)';
                    roleEl.className = 'text-[10px] text-emerald-400 font-bold';
                }
                if (repNav) repNav.classList.remove('hidden');
                if (setNav) setNav.classList.remove('hidden');
                if (resetBtn) resetBtn.classList.remove('hidden');
                if (cardRev) cardRev.classList.remove('hidden');
                if (cardProf) cardProf.classList.remove('hidden');
                if (dashGrid) dashGrid.className = 'grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5';
                if (finStrip) finStrip.classList.remove('hidden');
                if (suppStrip) suppStrip.classList.remove('hidden');
                if (eyeBtn) {
                    eyeBtn.classList.remove('hidden');
                    eyeBtn.innerHTML = hideSensitiveValues
                        ? '<i class="fa-solid fa-eye text-amber-600"></i><span>Hiện Số Nhạy Cảm</span>'
                        : '<i class="fa-solid fa-eye-slash"></i><span>Ẩn Số Nhạy Cảm</span>';
                }
            } else {
                if (nameEl) nameEl.textContent = appState.authConfig?.staffUser || 'Nhân viên';
                if (roleEl) {
                    roleEl.textContent = 'Nhân viên bán hàng';
                    roleEl.className = 'text-[10px] text-amber-400 font-bold';
                }
                if (repNav) repNav.classList.add('hidden');
                if (setNav) setNav.classList.add('hidden');
                if (resetBtn) resetBtn.classList.add('hidden');
                if (cardRev) cardRev.classList.add('hidden');
                if (cardProf) cardProf.classList.add('hidden');
                if (dashGrid) dashGrid.className = 'grid grid-cols-1 sm:grid-cols-2 gap-3.5';
                if (finStrip) finStrip.classList.add('hidden');
                if (suppStrip) suppStrip.classList.add('hidden');
                if (eyeBtn) eyeBtn.classList.add('hidden');
            }
        }

        function saveAccountCredentials() {
            if (!isAdminUser()) {
                showToast('Chỉ tài khoản Admin mới được phép thay đổi thông tin đăng nhập!', 'error');
                return;
            }
            const au = (document.getElementById('set-admin-user')?.value || '').trim();
            const ap = (document.getElementById('set-admin-pass')?.value || '').trim();
            const su = (document.getElementById('set-staff-user')?.value || '').trim();
            const sp = (document.getElementById('set-staff-pass')?.value || '').trim();
            if (!au || !ap || !su || !sp) {
                showToast('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu cho cả 2 tài khoản!', 'error');
                return;
            }
            appState.authConfig = { adminUser: au, adminPass: ap, staffUser: su, staffPass: sp };
            appState.authHashConfig = {
                adminUser: au,
                adminPassHash: lclHashPassword(ap),
                staffUser: su,
                staffPassHash: lclHashPassword(sp),
                updatedAt: Date.now()
            };
            saveState();
            applyRolePermissionsUI();
            showToast('Đã lưu & mã hóa tài khoản (tự đồng bộ mã băm SHA-256 sang PC/ĐT qua Firebase)!');
        }

