# Dokumentasi & Rekapitulasi Database Warkop PTS 69 (POS & ERP)

Dokumen ini menjelaskan arsitektur skema database relasional (**PostgreSQL / Supabase**) pada aplikasi **Warkop PTS 69 POS & ERP**, mencakup fungsi setiap tabel, rincian kolom utama, relasi data, serta alur *real-time trigger* saat aplikasi digunakan oleh Pelanggan, Kasir, Dapur, dan Admin/Owner.

---

## 1. Ringkasan 11 Tabel Utama

| No | Nama Tabel | Modul / Pilar | Fungsi Singkat |
| :--- | :--- | :--- | :--- |
| 1 | **`users`** | Autentikasi & SDM | Menyimpan akun staf (Kasir, Dapur, Admin/Owner), PIN, gaji pokok, dan komisi. |
| 2 | **`pos_tables`** | QR E-Menu & Meja | Menyimpan daftar meja pelanggan, kode token QR unik, kapasitas, dan status meja. |
| 3 | **`pos_products`** | Katalog & Inventaris | Menyimpan daftar menu F&B, barang ritel, harga jual, HPP rata-rata, stok, dan resep. |
| 4 | **`pos_orders`** | Kasir & Transaksi | Menyimpan seluruh pesanan pelanggan, nama pemesan (`customer_name`), status bayar, status dapur, dan dokumen B2B. |
| 5 | **`pos_customer_orders`** | Daftar Nama Pemesan | Tabel khusus rekapitulasi nama pemesan, meja, ringkasan menu pesanan, dan status pesanan pelanggan. |
| 6 | **`pos_ingredients`** | Bahan Baku (BOM) | Menyimpan stok bahan mentah & setengah jadi (kopi, susu, mie, telur) beserta HPP-nya. |
| 7 | **`pos_purchase_orders`** | Supply Chain (PO) | Menyimpan surat pesanan pembelian barang/bahan baku ke *supplier*. |
| 8 | **`pos_stock_opnames`** | Gudang & Audit Stok | Menyimpan riwayat perhitungan stok fisik gudang vs stok sistem (selisih/rusak). |
| 9 | **`pos_accounts_coa`** | Akuntansi & Keuangan | Menyimpan Bagan Akun Standar (*Chart of Accounts*) untuk Neraca & Laba Rugi. |
| 10 | **`pos_journal_entries`** | Buku Besar Jurnal | Menyimpan jurnal akuntansi otomatis (Debit/Kredit) dari setiap transaksi penjualan & biaya. |
| 11 | **`pos_audit_logs`** | Keamanan Sistem | Mencatat rekam jejak (*audit trail*) siapa melakukan apa dan kapan (termasuk Void/Refund). |

---

## 2. Penjelasan Detail Setiap Tabel

### 2.1. Tabel `users` (Akun Staf, Login & Gaji SDM)
* **Fungsi Utama:** Menyimpan data karyawan yang memiliki akses ke sistem internal (Kasir, Dapur, Admin/Owner) sekaligus perhitungan gaji (*payroll*).
* **Kolom Penting:**
  * `uid` (`TEXT PRIMARY KEY`): ID unik staf (contoh: `usr_admin`, `usr_cashier`, `usr_kitchen`).
  * `email` (`TEXT UNIQUE`): Alamat email staf (digunakan untuk integrasi Google Sign-In / Cloud Auth).
  * `display_name` (`TEXT`): Nama lengkap staf.
  * `role` (`TEXT`): Hak akses staf (`cashier`, `kitchen`, `admin`, `owner`).
  * `pin` (`TEXT`): Kode PIN 4 digit untuk login cepat pada tablet kasir/dapur serta otorisasi supervisor saat *Void/Refund*.
  * `base_salary` (`INTEGER`): Gaji pokok bulanan staf dalam Rupiah.
  * `commission_earned` (`INTEGER`): Akumulasi komisi otomatis dari layanan jasa yang dikerjakan staf.
  * `is_active` (`BOOLEAN`): Status aktif/nonaktif akun staf.
* **Kapan Data Berubah (Trigger):**
  * Saat Admin menambahkan akun staf baru di menu **SDM, Absensi GPS & Gaji**.
  * Saat staf login menggunakan akun Google (*Cloud Auth*).
  * Saat pesanan yang memuat item jasa telah dibayar lunas (komisi staf otomatis bertambah).

---

### 2.2. Tabel `pos_tables` (Manajemen Meja & QR Code Pelanggan)
* **Fungsi Utama:** Mengatur denah meja di warkop dan memvalidasi QR Code saat pelanggan memesan mandiri (*Self-Order*) dari meja.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`): ID unik meja (contoh: `tbl_01`).
  * `number` (`TEXT`): Nomor meja (contoh: `01`, `02`, `03`).
  * `name` (`TEXT`): Nama dan lokasi meja (contoh: `Meja 01 (Indoor)`).
  * `qr_token` (`TEXT UNIQUE`): Token keamanan unik untuk QR Code meja (contoh: `pts_tok_tbl01_a9f3b2`) agar pesanan tidak dapat dipalsukan dari luar.
  * `is_active` (`BOOLEAN`): Status meja apakah dapat menerima pesanan atau sedang dinonaktifkan/renovasi.
  * `occupancy_status` (`TEXT`): Status meja secara *real-time* (`available` = kosong, `occupied` = terisi pelanggan, `served` = pesanan sudah disajikan).
  * `zone` (`TEXT`) & `capacity` (`INTEGER`): Zona ruangan (Indoor/Outdoor/VIP) dan kapasitas kursi.
* **Kapan Data Berubah (Trigger):**
  * Saat pelanggan melakukan *Checkout* pesanan (status meja otomatis berubah menjadi `occupied`).
  * Saat dapur menyelesaikan penyajian pesanan (status meja berubah menjadi `served`).
  * Saat Admin membuat meja baru, menonaktifkan meja, atau merotasi token QR di menu **Denah Meja & QR**.

---

### 2.3. Tabel `pos_products` (Katalog Menu F&B, Barang Ritel & Jasa)
* **Fungsi Utama:** Menyimpan seluruh item produk yang dijual di menu pelanggan maupun kasir beserta struktur harga dan stoknya.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`): ID produk (contoh: `prod_kopi_tubruk`, `prod_mie_dokdok`).
  * `sku` (`TEXT`) & `barcode` (`TEXT`): Kode SKU inventaris dan nomor Barcode EAN-13 untuk pemindaian *scanner*.
  * `name` (`TEXT`), `description` (`TEXT`), `category_id` (`TEXT`): Nama menu, deskripsi, dan kategori (`cat_kopi`, `cat_makanan`, `cat_cemilan`, `cat_ritel`, `cat_jasa`).
  * `price` (`INTEGER`): Harga jual dasar (dalam Rupiah).
  * `cogs_average` (`INTEGER`): Harga Pokok Penjualan rata-rata bergerak (*Moving Average COGS*).
  * `stock_qty` (`INTEGER`): Jumlah stok tersedia dalam satuan terkecil.
  * `is_favorite` (`BOOLEAN`) & `is_available` (`BOOLEAN`): Penanda produk unggulan dan status ketersediaan (Tersedia / Habis).
  * `payload_json` (`JSONB`): Menyimpan struktur produk lanjutan seperti:
    * Pilihan ekstra *topping* (`toppings`)
    * Konversi multisatuan (`units`: `PORSI`, `PCS`, `PACK`, `DUS`)
    * Harga grosir bertingkat otomatis (`wholesaleTiers`)
    * Resep bahan baku per porsi (`recipe` / Bill of Materials)
    * Pelacakan tanggal kedaluwarsa (`batches` FIFO) dan `serialNumbers`
* **Kapan Data Berubah (Trigger):**
  * Saat pesanan dikonfirmasi lunas oleh kasir (stok otomatis berkurang).
  * Saat barang dari *Purchase Order (PO)* diterima di gudang (stok bertambah dan `cogs_average` dihitung ulang secara otomatis).
  * Saat dilakukan *Stock Opname* atau saat Admin menambah/mengubah produk di menu **Katalog & Barcode**.

---

### 2.4. Tabel `pos_orders` & `pos_customer_orders` (Transaksi Penjualan, Nama Pemesan, Kasir & Dapur)
* **Fungsi Utama:**
  * `pos_orders`: Tabel inti yang menampung seluruh pesanan pelanggan dari meja QR, nama pemesan (`customer_name`), status pembayaran di kasir, antrean produksi dapur, hingga dokumen piutang B2B.
  * `pos_customer_orders`: Tabel khusus daftar nama pemesan (`customer_name`), nomor struk (`order_number`), meja (`table_name`), ringkasan menu (`items_summary`), dan status pesanan agar mudah dilihat langsung di *Table Editor* Supabase.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`): ID unik transaksi.
  * `order_number` (`TEXT UNIQUE`): Nomor struk berurutan harian (format: `PTS-YYYYMMDD-XXX`, contoh: `PTS-20261111-001`).
  * `customer_name` (`TEXT`): Nama pelanggan/pemesan yang diinput saat *checkout* pesanan (contoh: `Budi Santoso`).
  * `user_uid` (`TEXT`): ID staf kasir/admin yang memverifikasi transaksi.
  * `table_id` (`TEXT`) & `table_name` (`TEXT`): Identitas meja pemesan.
  * `sales_channel` (`TEXT`): Saluran penjualan (`dine_in`, `take_away`, `gofood`, `grabfood`, `shopeefood`, `marketplace`, `b2b_wholesale`).
  * `items_summary` (`TEXT` pada `pos_customer_orders`): Ringkasan teks menu yang dipesan pelanggan (contoh: `2x Mie Dok-Dok Spesial PTS`).
  * `subtotal` (`INTEGER`) & `total` (`INTEGER`): Total belanja sebelum dan sesudah diskon, *Service Charge* (5%), serta PPN (11%).
  * `payment_status` (`TEXT`): Status pembayaran (`pending` = menunggu bayar, `paid` = lunas, `partial` = cicilan B2B, `voided` = dibatalkan, `refunded` = dikembalikan).
  * `fulfillment_status` (`TEXT`): Status antrean dapur (`held` = ditahan sementara, `pending` = menunggu dimasak, `cooking` = sedang dimasak, `ready` = siap disajikan, `served` = telah disajikan ke meja).
  * `payment_method` (`TEXT`): Metode pembayaran (`cash`, `qris`, `qris_dynamic`, `ewallet`, `bank_transfer`, `edc_debit`, `edc_credit`, `credit_ar`).
  * `payload_json` (`JSONB`): Menyimpan rincian item pesanan (`items`), *topping* terpilih, catatan pelanggan, rincian potongan biaya MDR bank, informasi otorisasi *Void/Refund*, dan dokumen komersial B2B (`soNumber`, `doNumber`, `invoiceNumber`, riwayat cicilan `installments`).
* **Kapan Data Berubah (Trigger):**
  * Saat pelanggan menginput **Nama Pemesan** dan menekan tombol **Checkout / Pesan Sekarang** di halaman E-Menu.
  * Saat kasir memverifikasi pembayaran, melakukan *Hold/Fire Order*, *Split Bill*, *Merge Bill*, cicilan B2B, atau *Void/Refund*.
  * Saat bagian Dapur / KDS menekan tombol **Mulai Masak**, **Siap Saji**, dan **Selesai Disajikan**.

---

### 2.5. Tabel `pos_ingredients` (Stok Bahan Baku & Resep BOM)
* **Fungsi Utama:** Mengelola inventaris bahan mentah (*Raw Ingredients*) dan bahan setengah jadi (*Semi-Finished*) untuk kebutuhan produksi F&B.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`), `sku` (`TEXT`), `name` (`TEXT`): Identitas bahan baku (contoh: Biji Kopi Robusta Lampung, Susu Kental Manis, Telur Ayam).
  * `type` (`TEXT`): Kategori bahan (`raw` = mentah, `semi_finished` = setengah jadi).
  * `unit` (`TEXT`): Satuan takaran resep (`gram`, `ml`, `pcs`, `porsi`).
  * `stock_qty` (`NUMERIC`): Jumlah stok bahan baku saat ini.
  * `min_stock_alert` (`NUMERIC`): Batas minimum stok untuk memicu indikator peringatan *Low Stock*.
  * `average_cost` (`NUMERIC`): HPP rata-rata bergerak per satuan (`gram`/`ml`/`pcs`).
* **Kapan Data Berubah (Trigger):**
  * Otomatis terpotong secara *real-time* sesuai takaran resep (BOM) setiap kali menu makanan/minuman terjual.
  * Bertambah dan memperbarui nilai `average_cost` saat menerima barang *Purchase Order (PO)* dari supplier.

---

### 2.6. Tabel `pos_purchase_orders` (Pembelian Stok ke Supplier / PO)
* **Fungsi Utama:** Mencatat dokumen pengadaan barang/bahan baku ke pemasok (*Supplier*).
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`) & `po_number` (`TEXT UNIQUE`): Nomor referensi PO (`PO-YYYYMMDD-XXX`).
  * `supplier_name` (`TEXT`): Nama perusahaan supplier.
  * `warehouse_id` (`TEXT`): Gudang tujuan penerima barang.
  * `status` (`TEXT`): Status siklus PO (`approved` = disetujui, `completed` = barang diterima penuh).
  * `total_amount` (`INTEGER`) & `items_json` (`JSONB`): Nilai total pembelian dan daftar item beserta harga beli barunya.
* **Kapan Data Berubah (Trigger):**
  * Saat Admin membuat PO baru atau menekan tombol **Terima Barang & Hitung COGS** pada tab *PO, Opname & Batch/SN*.

---

### 2.7. Tabel `pos_stock_opnames` (Pemeriksaan Fisik Gudang)
* **Fungsi Utama:** Mencatat hasil audit pencocokan jumlah stok fisik aktual di gudang dengan jumlah stok di sistem komputer.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`) & `opname_number` (`TEXT UNIQUE`): Nomor dokumen opname (`OPN-YYYYMMDD-XXX`).
  * `reason_type` (`TEXT`) & `performed_by` (`TEXT`): Alasan penyesuaian (`routine_opname`, barang rusak/*waste*) dan nama petugas pemeriksa.
  * `items_json` (`JSONB`): Rincian stok sistem (`systemQty`), stok fisik (`physicalQty`), selisih (`varianceQty`), dan nilai finansial selisihnya (`varianceValue`).
* **Kapan Data Berubah (Trigger):**
  * Saat Admin menyimpan hasil perhitungan fisik di form **Stock Opname Terstruktur**.

---

### 2.8. Tabel `pos_accounts_coa` (Bagan Akun Standar / Chart of Accounts)
* **Fungsi Utama:** Menyimpan saldo buku besar untuk setiap akun keuangan yang menjadi sumber pembuatan **Laporan Laba Rugi (Profit & Loss)** dan **Neraca (Balance Sheet)** secara otomatis.
* **Kolom Penting:**
  * `code` (`TEXT PRIMARY KEY`): Kode akun standar akuntansi:
    * `1-1100`: Kas Laci Kasir (*Asset*)
    * `1-1200`: Bank / Settlement QRIS & EDC (*Asset*)
    * `1-1300`: Piutang Usaha B2B (*Asset*)
    * `1-1400`: Persediaan Bahan Baku & Barang Dagang (*Asset*)
    * `2-1100`: Utang Dagang Supplier (*Liability*)
    * `2-1200`: Utang Pajak PPN Keluaran 11% (*Liability*)
    * `2-1300`: Titipan Service Charge 5% (*Liability*)
    * `3-1000`: Modal Pemilik Warkop PTS 69 (*Equity*)
    * `4-1000`: Pendapatan Penjualan F&B & Ritel (*Revenue*)
    * `5-1000`: Harga Pokok Penjualan / HPP (*COGS*)
    * `6-1100`: Beban Potongan MDR Payment Gateway (*Expense*)
    * `6-1300`: Beban Operasional Harian (*Expense*)
  * `name` (`TEXT`) & `category` (`TEXT`): Nama akun dan klasifikasi akuntansinya.
  * `balance` (`BIGINT`): Saldo akun saat ini dalam Rupiah.
* **Kapan Data Berubah (Trigger):**
  * Diperbarui secara otomatis setiap kali ada penjurnalan transaksi penjualan, pemotongan HPP, penerimaan barang PO, pembayaran piutang B2B, maupun pencatatan biaya operasional.

---

### 2.9. Tabel `pos_journal_entries` (Buku Besar Jurnal Umum Otomatis)
* **Fungsi Utama:** Menyimpan riwayat jurnal akuntansi berpasangan (*Double-Entry Bookkeeping*: Debit = Kredit) dari setiap aktivitas keuangan toko.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`) & `journal_number` (`TEXT UNIQUE`): Nomor jurnal (`JRN-YYYYMMDD-XXX`).
  * `reference_no` (`TEXT`): Nomor transaksi sumber (nomor struk pesanan, nomor PO, atau nomor pengeluaran).
  * `description` (`TEXT`): Keterangan transaksi jurnal.
  * `lines_json` (`JSONB`): Daftar baris akun yang di-Debit dan di-Kredit beserta nominalnya.
* **Kapan Data Berubah (Trigger):**
  * Otomatis dibuat setiap kali terjadi transaksi lunas di kasir, penerimaan PO supplier, pelunasan cicilan B2B, *Refund* pesanan, atau input pengeluaran operasional harian.

---

### 2.10. Tabel `pos_audit_logs` (Keamanan & Audit Trail)
* **Fungsi Utama:** Mencatat rekam jejak keamanan (*Anti-Fraud*) yang tidak dapat diubah untuk memantau seluruh tindakan pengguna di dalam sistem.
* **Kolom Penting:**
  * `id` (`TEXT PRIMARY KEY`): ID log aktivitas.
  * `action` (`TEXT`): Jenis aksi (contoh: `ORDER_CREATED`, `PAYMENT_CONFIRMED`, `ORDER_VOIDED`, `ORDER_REFUNDED`, `BILL_SPLIT_EQUAL`, `BILL_MERGED`, `SHIFT_BLIND_CLOSED`, `PRODUCTION_STATUS_CHANGED`).
  * `actor_id`, `actor_name`, `actor_role`: Identitas pelaku aksi (Pelanggan, Kasir, Dapur, atau Supervisor/Owner).
  * `target_type` & `target_id`: Objek data yang diakses/diubah (`order`, `payment`, `table`, `product`, `shift`, `staff`).
  * `details_json` (`JSONB`) & `created_at` (`TIMESTAMPTZ`): Rincian data perubahan dan waktu kejadian secara presisi.
* **Kapan Data Berubah (Trigger):**
  * Otomatis tercatat secara *real-time* pada setiap aksi penting di seluruh modul aplikasi.

---

## 3. Alur Masuknya Data Pesanan Secara Real-Time

```text
[1. Pelanggan Scan QR Meja, Input Nama Pemesan & Checkout]
       │
       ├──► INSERT ke tabel `pos_orders` & `pos_customer_orders` (customer_name, payment_status: 'pending')
       ├──► UPDATE tabel `pos_tables` (occupancy_status: 'occupied')
       └──► INSERT ke tabel `pos_audit_logs` (action: 'ORDER_CREATED')
       │
       ▼
[2. Kasir Klik "Bayar" & Konfirmasi Pembayaran]
       │
       ├──► UPDATE tabel `pos_orders` & `pos_customer_orders` (payment_status: 'paid', payment_method)
       ├──► UPDATE tabel `pos_products` & `pos_ingredients` (Potong stok produk & bahan resep BOM)
       ├──► INSERT ke tabel `pos_journal_entries` & UPDATE `pos_accounts_coa` (Jurnal Kas/Bank, Pendapatan, HPP)
       └──► INSERT ke tabel `pos_audit_logs` (action: 'PAYMENT_CONFIRMED')
       │
       ▼
[3. Dapur / KDS Memasak & Menyajikan Pesanan]
       │
       ├──► UPDATE tabel `pos_orders` & `pos_customer_orders` (fulfillment_status: 'cooking' ──► 'ready' ──► 'served')
       ├──► UPDATE tabel `pos_tables` (occupancy_status: 'served')
       └──► INSERT ke tabel `pos_audit_logs` (action: 'PRODUCTION_STATUS_CHANGED')
```
