# Warkop PTS 69 — Sistem POS & ERP Omnichannel Hybrid Offline-First

Transformasi menyeluruh aplikasi **Warkop PTS 69** dari sistem pemesanan QR & kasir dasar menjadi platform **Point of Sale (POS) & Enterprise Resource Planning (ERP)** terpadu yang menggabungkan keunggulan **Beefree** (akuntansi otomatis, B2B SO/DO/Invoice, multi-satuan, harga grosir bertingkat, HPP rata-rata bergerak), **Moka POS** (F&B modifier, manajemen meja, split/merge bill, multi-channel markup), dan **Majoo** (hybrid offline-first local queue, shift blind cash count, CRM loyalty/deposit, komisi & payroll SDM).

---

### User Review & Critical Decisions

> [!IMPORTANT]
> **Keputusan Arsitektur & Urutan Eksekusi yang Telah Dikonfirmasi:**
> - **Prioritas Eksekusi Tahap Pertama**: **Pilar 1 (POS Dual-Mode F&B & Ritel, Multi-Channel & Group Harga Spesial, Multi-Satuan & Harga Grosir Bertingkat, Manajemen Bill Hold/Split/Merge/Void/Refund & B2B SO/DO/Invoice, serta Multi-Payment & Distribusi Struk)** beserta **Mesin Sinkronisasi Hybrid Offline-First**.
> - **Arsitektur Penyimpanan Hybrid Offline-First**: Menggunakan penyimpanan lokal di browser (`IndexedDB` / `LocalStorage` persistent store) dengan **Offline Outbox Queue** yang tetap dapat mencatat transaksi saat koneksi terputus dan melakukan *Auto-Sync* secara idempoten ke Server API saat kembali *online*.
> - **Skema Pajak & Service Charge**: **Opsional per transaksi** di mana kasir dapat mengaktifkan/menonaktifkan *toggle* **PPN (11%)** dan **Service Charge (5%)** secara fleksibel maupun mengatur diskon bertingkat (persen + nominal) dan pembulatan kembalian.

> [!NOTE]
> Setelah Anda menekan tombol **Proceed** pada rencana ini, saya akan langsung mengimplementasikan **Fondasi Skema Data ERP + Mesin Hybrid Offline-First + Seluruh Fitur Pilar 1** secara utuh dan *production-ready*, lalu siap dilanjutkan ke Pilar 2 dan Pilar 3 pada giliran berikutnya.

---

### 1. Overview & Core Concept

#### Audit Proyek Saat Ini vs Target Arsitektur POS & ERP

| Area Modul | Status Saat Ini (Existing) | Gap & Pembaruan yang Akan Dibangun (Target ERP) |
| :--- | :--- | :--- |
| **Arsitektur & Offline** | Request langsung ke API in-memory server; gagal jika offline | **Hybrid Offline-First Engine**: Katalog & transaksi tersimpan lokal dengan *Outbox Sync Queue*, indikator status jaringan (Online / Offline / Syncing), dan rekonsiliasi otomatis |
| **Pilar 1: POS & Omnichannel** | Hanya kasir F&B sederhana, 1 harga, Tunai & QRIS manual | **Dual-Mode (F&B vs Ritel/Jasa)**, **6 Saluran Penjualan** (Dine-In, Take Away, GoFood, GrabFood, ShopeeFood, Marketplace) + **Markup/Group Harga Spesial**, **Multi-UoM (PCS/PACK/DUS)**, **Harga Grosir Bertingkat**, **Hold/Fire, Split Bill, Merge Bill, Void/Refund ber-PIN**, **Dokumen B2B (SO/DO/Invoice/Piutang)**, **Multi-Payment (Tunai, QRIS Statis/Dinamis, E-Wallet, Transfer, EDC + MDR)**, **PPN 11% & Service 5% Toggle**, **Cetak Bluetooth Thermal & Kirim Struk WhatsApp/Email** |
| **Pilar 2: Inventaris, Resep & Supply Chain** | Daftar produk sederhana dengan flag `isAvailable` | **Produk Favorit, Import/Export CSV, Generator Barcode SKU**, **Inventaris Bertingkat (Raw, Semi-Finished, Recipe BOM, Modifier Stock)**, **Produksi Stok**, **Valuasi HPP / COGS Moving Average**, **Siklus PO -> Approval -> Receive -> Faktur**, **Stock Opname Stepper + Waste**, **Multi-Gudang & Mutasi**, **Serial Number & Batch/Expiry FIFO** |
| **Pilar 3: Shift, Meja, CRM, SDM & Akuntansi** | Meja QR dasar, KDS dasar, daftar staf PIN sederhana | **Shift Kasir + Cash Drawer + Setoran Buta (Blind Cash Count)**, **Denah Meja Visual + Durasi Meja**, **Reservasi & Treatment Record Jasa**, **CRM (Profil, Loyalty Poin, Tier, Deposit Pelanggan)**, **SDM (Absensi Foto & GPS, Komisi Bertingkat, ePayslip Payroll)**, **Akuntansi (Beban Harian, CoA, Auto-Jurnal, Laba Rugi, Neraca, Arus Kas, Backup/Restore JSON)** |

---

### 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Alur Kasir Dual-Mode & Omnichannel**: Kasir dapat beralih secara instan antara **Mode F&B** (pilih meja, saluran Dine-In/Take Away/GoFood/GrabFood/ShopeeFood, pilih modifier/topping, Hold & Fire ke KDS) dan **Mode Ritel & Jasa** (input/scan Barcode SKU via scanner fisik atau kamera, pilih satuan PCS/PACK/DUS, kalkulasi otomatis harga grosir bertingkat saat kuantitas bertambah, serta pilih staf pelaksana jasa untuk pencatatan komisi).
  2. **Alur Manajemen Tagihan & B2B**: Kasir dapat menahan pesanan (*Hold Order*), membagi tagihan (*Split Bill* per item atau nominal merata), menggabungkan meja/tagihan (*Merge Bill*), membatalkan/mengembalikan transaksi (*Void / Refund* dengan validasi PIN Supervisor/Owner), atau menerbitkan dokumen **B2B (Sales Order, Delivery Order, Invoice Piutang)** lengkap dengan pencatatan pembayaran termin/cicilan.
  3. **Alur Multi-Payment, Pajak & Struk Digital**: Saat pembayaran, kasir dapat mengaktifkan *toggle* PPN 11% & Service Charge 5%, menambahkan diskon bertingkat (misal 10% + Rp 5.000), memilih metode bayar (Tunai, QRIS Statis/Dinamis, E-Wallet, Transfer Bank, EDC dengan kalkulasi otomatis potongan MDR bank), lalu mencetak ke Printer Thermal (Web Print / Web Bluetooth) atau mengirim nota digital berformat rapi ke **WhatsApp** dan **Email** pelanggan.
  4. **Alur Hybrid Offline-First**: Jika koneksi ke server terputus, banner status berubah menjadi *Offline Mode (Local Storage Active)*; seluruh transaksi tetap tersimpan di penyimpanan lokal dengan nomor antrean lokal dan langsung disinkronkan otomatis ke server begitu koneksi pulih.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: **Warm Contemporary SaaS & POS Workspace** — mempertahankan karakter hangat Warkop PTS 69 (`#F8F5EE` canvas, `#FFFFFF` structural surface, `#1C1917` deep charcoal, `#E52530` crimson action accent) dengan kepadatan informasi (*high-density scannability*) setara aplikasi POS & ERP profesional.
  - *Typography & Tabular Discipline*: Kombinasi font display tegas (`Anton` / `Barlow Condensed`) untuk nomor antrean dan header seksi, dipadukan dengan `DM Sans` untuk keterbacaan antarmuka harian, serta **angka tabular (`font-mono tabular-nums`)** wajib untuk seluruh nominal harga IDR, kuantitas satuan, persentase MDR/pajak, SKU, dan laporan akuntansi agar rata vertikal sempurna.
  - *Single-Elevation Layout*: Panel kerja kasir menggunakan tata letak split-pane responsif (Katalog & Filter Saluran/Barcode di kiri, Keranjang & Kalkulasi Tagihan/Bill Actions di kanan) dengan garis pemisah halus (`1px solid #E7E3D8`) tanpa kartu bertumpuk berlebihan.

---

### 3. Key Product Decisions & Trade-Offs

- **Decision 1: Arsitektur Hybrid Offline-First Berbasis Outbox Queue**
  - *Chosen Approach*: Menyimpan *snapshot* katalog produk, aturan harga saluran, serta antrean transaksi (*Outbox Queue*) di penyimpanan lokal browser (`localStorage` terstruktur dengan *event listener* `online`/`offline` dan tombol *Force Sync*). Setiap transaksi memiliki `idempotencyKey` dan `clientTimestamp` Asia/Jakarta.
  - *Why*: Menjamin operasional kasir tidak pernah berhenti meskipun internet mati (seperti Majoo Local Server & Beefree), sekaligus mencegah duplikasi transaksi saat disinkronkan ulang ke server (seperti Moka POS).

- **Decision 2: Mesin Kalkulasi Harga Berlapis (Omnichannel + Multi-UoM + Grosir)**
  - *Chosen Approach*: Urutan resolusi harga dihitung secara deterministik baik di *client preview* maupun divalidasi ulang di *backend*:
    $$\text{Harga Dasar SKU} \times \text{Konversi Satuan (UoM)} \rightarrow \text{Override Harga Grosir (jika qty memenuhi tier)} \rightarrow \text{Markup/Group Harga Saluran (GoFood/GrabFood/VIP)} + \text{Modifier/Topping}$$
  - *Why*: Memungkinkan 1 produk yang sama dijual eceran di meja, dijual per dus di mode ritel, atau dijual melalui ojek online dengan *markup* komisi otomatis tanpa menduplikasi SKU.

- **Decision 3: Otorisasi PIN Supervisor untuk Tindakan Sensitif (Void, Refund, Harga Manual)**
  - *Chosen Approach*: Setiap aksi *Void*, *Refund*, atau *Split/Merge Bill* pada pesanan aktif wajib melewati verifikasi PIN staf ber-role `admin` atau `owner` dan langsung dicatat ke dalam `audit_logs`.
  - *Why*: Mencegah kecurangan kasir (*fraud prevention*) sesuai standar sistem POS enterprise.

---

### 4. Technical Architecture & Data Strategy *(Technical Reference)*

#### Architecture & Component Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                        CLIENT WORKSPACE (React 19 + Tailwind)                       │
│                                                                                     │
│  ┌───────────────────────────────────────────────────────────────────────────────┐  │
│  │               HYBRID OFFLINE-FIRST SYNC ENGINE & LOCAL STORE                  │  │
│  │  • Catalog & Price Group Cache       • Offline Transaction Outbox Queue       │  │
│  │  • Auto-Sync Worker (Online/Offline) • Receipt Formatter (Thermal/WA/Email)   │  │
│  └───────────────┬───────────────────────────────────────────────┬───────────────┘  │
│                  │                                               │                  │
│                  ▼                                               ▼                  │
│  ┌───────────────────────────────┐               ┌───────────────────────────────┐  │
│  │   PILAR 1: DUAL-MODE POS UI   │               │  PILAR 2 & 3: ERP & BACKOFFICE│  │
│  │  • Mode F&B vs Mode Ritel/Jasa│               │  • Inventory, Recipe BOM, HPP │  │
│  │  • Barcode Scanner & SKU Find │               │  • PO, Stock Opname, Gudang   │  │
│  │  • Channel & Price Group Pick │               │  • Shift Blind Count & Drawer │  │
│  │  • Multi-UoM & Wholesale Tier │               │  • Visual Table, KDS, Booking │  │
│  │  • Hold, Split, Merge, Void   │               │  • CRM Loyalty, Tier, Deposit │  │
│  │  • B2B SO / DO / Invoice AR   │               │  • HRD GPS Attendance/Payroll │  │
│  │  • Multi-Payment + MDR + Tax  │               │  • Accounting CoA & FinReport │  │
│  └───────────────┬───────────────┘               └───────────────┬───────────────┘  │
└──────────────────┼───────────────────────────────────────────────┼──────────────────┘
                   │ REST API + Idempotency Key (Batch / Realtime) │
                   ▼                                               ▼
┌─────────────────────────────────────────────────────────────────────────────────────┐
│                     EXPRESS FULL-STACK BACKEND & ERP ENGINE                         │
│                                                                                     │
│  ┌─────────────────────────┐  ┌─────────────────────────┐  ┌─────────────────────┐  │
│  │  POS & BILL CONTROLLER  │  │ INVENTORY & COGS ENGINE │  │ ACCOUNTING & HRD    │  │
│  │  • Pricing & Tier Calc  │  │  • Auto Recipe Deduct   │  │  • Auto Journal CoA │  │
│  │  • Split / Merge / Hold │  │  • Moving Avg HPP Calc  │  │  • Shift Blind Check│  │
│  │  • PIN Void / Refund    │  │  • PO & Opname Ledger   │  │  • Commission/Pay   │  │
│  │  • B2B Invoice & Credit │  │  • Batch FIFO & Serial  │  │  • P&L, Balance, CF │  │
│  └─────────────────────────┘  └─────────────────────────┘  └─────────────────────┘  │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

#### Desain Skema Database (ERD) Terpadu (Mencakup Pilar 1, 2, dan 3)

Skema data dirancang secara komprehensif di `src/types.ts` dan `src/server/db.ts` agar mendukung seluruh kebutuhan ketiga pilar tanpa perubahan destruktif di tahap berikutnya:

```
┌──────────────────────────┐       ┌──────────────────────────┐
│        PRODUCTS          │       │    SALES_ORDERS (POS)    │
├──────────────────────────┤       ├──────────────────────────┤
│ id, sku, barcode, name   │1     *│ id, orderNumber, mode    │
│ categoryId, basePrice    │──────<│ channel (DineIn/Ojol/B2B)│
│ cogsAverage (HPP)        │       │ priceGroupId, customerId │
│ isFavorite, trackType    │       │ tableId, status, billType│
│ units: MultiUoM[]        │       │ items: OrderLineItem[]   │
│ wholesaleTiers: Tier[]   │       │ subtotal, discountAmount │
│ channelPrices: Map       │       │ taxPpn (11%), service(5%)│
│ recipe: RecipeItem[]     │       │ rounding, grandTotal     │
│ batches: BatchItem[]     │       │ payments: PaymentSplit[] │
│ serialNumbers: string[]  │       │ mdrTotal, netReceived    │
└──────────────────────────┘       │ b2bDoc: SO/DO/Invoice/AR │
             │                     └──────────────────────────┘
             │1                                  │1
             ▼*                                  ▼*
┌──────────────────────────┐       ┌──────────────────────────┐
│   INVENTORY & SUPPLY     │       │  ACCOUNTING & SHIFT ERP  │
├──────────────────────────┤       ├──────────────────────────┤
│ Raw & Semi Ingredients   │       │ CashierShift (BlindCnt)  │
│ Warehouses & StockLevels │       │ CashDrawerMutation       │
│ PurchaseOrders (PO/Faktur│       │ ChartOfAccounts (CoA)    │
│ StockOpname & WasteLogs  │       │ JournalEntries (AutoPost)│
│ StockTransfers (Mutasi)  │       │ CRM Customer, Point, Dep │
└──────────────────────────┘       │ HRD Attendance, Payroll  │
                                   └──────────────────────────┘
```

1. **Entitas Pilar 1 (POS, Omnichannel, Multi-UoM, Grosir, Bill & B2B)**:
   - `SalesChannel`: `'dine_in' | 'take_away' | 'gofood' | 'grabfood' | 'shopeefood' | 'marketplace' | 'b2b_wholesale'`
   - `PriceGroup`: Konfigurasi grup harga spesial (Reguler, Ojek Online Markup +20%, Member VIP Diskon 10%, Reseller B2B).
   - `ProductUnit (Multi-UoM)`: `{ unitName: 'PCS' | 'PACK' | 'DUS', conversionQty: number, price: number, barcode?: string }`
   - `WholesaleTier`: `{ minQty: number, maxQty?: number, unitPrice: number }` (otomatis aktif saat qty item memenuhi batas).
   - `ExtendedOrder`: Mendukung status `'held'` (Hold Order), `'active'`, `'split'`, `'merged'`, `'voided'`, `'refunded'`, serta pencatatan staf pelaksana jasa (`serviceStaffId`, `serviceStaffName`) per baris item.
   - `B2BDocument`: Menyimpan nomor `soNumber` (Sales Order), `doNumber` (Delivery Order / Surat Jalan), `invoiceNumber`, `dueDate` (Jatuh Tempo), `paidAmount`, `remainingCredit` (Piutang), dan riwayat pembayaran termin (`installments`).
   - `PaymentEntry`: Mendukung *Multi-Payment* / bayar sebagian dengan metode `'cash' | 'qris_static' | 'qris_dynamic' | 'ewallet' | 'bank_transfer' | 'edc_debit' | 'edc_credit' | 'deposit' | 'credit_ar'`, lengkap dengan persentase `mdrRate`, `mdrFee`, dan `netAmount`.
   - `StoreReceiptConfig`: Kustomisasi nama usaha, logo/inisial, alamat, NPWP, header & footer struk, serta template pengiriman WhatsApp & Email.

2. **Entitas Pilar 2 (Inventaris, Resep BOM, HPP Moving Average, Supply Chain)**:
   - `Ingredient`: Bahan mentah (`raw`) & setengah jadi (`semi_finished`) beserta stok, satuan (`gram`, `ml`, `pcs`), dan `averageCost` (HPP rata-rata bergerak).
   - `RecipeBOM`: Komposisi bahan per produk/menu dan modifier untuk pemotongan stok otomatis & perhitungan HPP per porsi.
   - `PurchaseOrder`, `StockOpnameSession`, `WarehouseTransfer`, serta pelacakan `SerialNumberRecord` & `BatchExpiryRecord` (FIFO).

3. **Entitas Pilar 3 (Shift Blind Count, Meja Visual, Reservasi Jasa, CRM, SDM, Akuntansi)**:
   - `CashierShift`: Saldo awal, mutasi kas masuk/keluar laci, input kas fisik buta (`actualCashInput` sebelum sistem membuka `expectedSystemCash`), dan selisih (*variance*).
   - `ServiceReservation`: Booking jadwal layanan & rekam jejak tindakan (*treatment record*).
   - `CustomerProfile`: Poin loyalitas, *tier* (`Silver`, `Gold`, `VIP`), saldo `depositBalance`, dan status favorit.
   - `StaffAttendance` (foto & koordinat GPS), `CommissionRule` (komisi bertingkat), `PayslipRecord`, serta `AccountCoA` & `JournalEntry` untuk laporan Laba Rugi, Neraca, dan Arus Kas.

---

#### Rencana Implementasi Bertahap (Roadmap 3 Tahap)

- **TAHAP 1 — Fondasi Hybrid Offline-First & PILAR 1 (Eksekusi Sekarang)**:
  1. Pembaruan skema data menyeluruh (`src/types.ts` & `src/server/db.ts`) dan pembangunan **Hybrid Offline-First Sync Engine** (`src/lib/offlineSync.ts`) dengan indikator status Online/Offline, simulasi mode offline, dan sinkronisasi antrean lokal otomatis.
  2. **Kasir Dual-Mode (Mode F&B vs Mode Ritel & Jasa)**:
     - *Mode F&B*: Pilihan meja, modifier/topping, catatan dapur, *Hold & Fire to Kitchen*.
     - *Mode Ritel & Jasa*: Pemindai Barcode SKU (input scanner fisik + simulasi kamera scanner), pencarian SKU instan, pemilihan staf pelaksana jasa per item.
  3. **Multi-Channel Order & Group Harga Spesial**: Selector saluran (*Dine-In*, *Take Away*, *GoFood*, *GrabFood*, *ShopeeFood*, *Marketplace*) dan grup harga (*Reguler*, *Markup Ojol*, *Member VIP*) yang otomatis menyesuaikan harga di keranjang.
  4. **Skema Harga Ritel Lanjutan (Multi-UoM & Harga Grosir Bertingkat)**: Pemilihan satuan (`PCS`, `PACK`, `DUS`) dengan konversi otomatis dan indikator aktifnya diskon Harga Grosir Bertingkat ketika kuantitas melewati batas tier.
  5. **Manajemen Tagihan (Hold, Split Bill, Merge Bill, Void & Refund ber-PIN) & Dokumen B2B (SO, DO, Invoice, Cicilan Piutang)**: Modal interaktif lengkap untuk membagi tagihan (per item atau rata), menggabungkan tagihan meja, otorisasi PIN Supervisor untuk Void/Refund, serta pembuatan & pencetakan dokumen B2B dan pelunasan piutang bertahap.
  6. **Multi-Payment, Kalkulasi PPN/Service/Diskon/Pembulatan, MDR, & Distribusi Struk**: Pembayaran kombinasi/tunggal (Tunai, QRIS Statis/Dinamis, E-Wallet, Transfer, EDC dengan simulasi potongan MDR), *toggle* PPN 11% & Service Charge 5%, diskon bertingkat (% + Rp), pembulatan kembalian, cetak struk Thermal, dan kirim nota ke WhatsApp / Email dengan kustomisasi Header/Footer toko.

- **TAHAP 2 — PILAR 2: Manajemen Inventaris, Resep Bahan Baku, HPP Otomatis & Rantai Pasok (Tahap Berikutnya)**:
  - Katalog produk favorit, Import/Export CSV, Generator & Cetak Label Barcode SKU.
  - Inventaris bahan baku (*Raw*, *Semi-Finished*, *Recipe BOM*, *Modifier Stock*), fitur Produksi Stok, dan kalkulasi **COGS Moving Average** otomatis.
  - Siklus Purchase Order (PO -> Approval -> Partial/Full Receive -> Faktur), Stock Opname Stepper + Waste, Multi-Gudang & Mutasi Stok, serta pelacakan Serial Number & Batch Expiry (FIFO).

- **TAHAP 3 — PILAR 3: Operasional Harian, Shift Blind Count, CRM, SDM & Akuntansi CoA (Tahap Akhir)**:
  - Manajemen Shift Kasir, Kas Masuk/Keluar Laci, dan **Setoran Buta (Blind Cash Count)**.
  - Denah Meja Visual dengan durasi meja, KDS terintegrasi, serta modul Reservasi & Treatment Record Jasa.
  - CRM & Loyalitas (Profil, Tier, Poin, Deposit Pelanggan).
  - SDM (Absensi Kamera & GPS, Komisi Bertingkat, Payroll & ePayslip).
  - Akuntansi Terintegrasi (Pengeluaran Harian, Chart of Accounts, Auto-Posting Jurnal, Laporan Laba Rugi, Neraca, Arus Kas, dan Backup/Restore Database).
