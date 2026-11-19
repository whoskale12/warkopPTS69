-- ============================================================================
-- WARKOP PTS 69 POS & ERP - SUPABASE / POSTGRESQL COMPLETE SCHEMA & SEED SQL
-- Jalankan script SQL ini langsung di menu "SQL Editor" pada Dashboard Supabase
-- ============================================================================

-- 1. TABEL USERS (STAF & CLOUD AUTH)
CREATE TABLE IF NOT EXISTS public.users (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT,
  role TEXT NOT NULL DEFAULT 'cashier',
  pin TEXT DEFAULT '1234',
  base_salary INTEGER DEFAULT 3500000,
  commission_earned INTEGER DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. TABEL MEJA & QR TOKEN (POS TABLES)
CREATE TABLE IF NOT EXISTS public.pos_tables (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL,
  name TEXT NOT NULL,
  qr_token TEXT NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  occupancy_status TEXT NOT NULL DEFAULT 'available',
  zone TEXT DEFAULT 'Indoor',
  capacity INTEGER DEFAULT 4,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. TABEL KATALOG PRODUK, RESEP BOM & MULTISATUAN (POS PRODUCTS)
CREATE TABLE IF NOT EXISTS public.pos_products (
  id TEXT PRIMARY KEY,
  sku TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  description TEXT,
  category_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  cogs_average INTEGER NOT NULL DEFAULT 0,
  stock_qty INTEGER NOT NULL DEFAULT 100,
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  is_available BOOLEAN NOT NULL DEFAULT true,
  payload_json JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. TABEL TRANSAKSI PESANAN & DOKUMEN B2B (POS ORDERS)
CREATE TABLE IF NOT EXISTS public.pos_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  customer_name TEXT DEFAULT 'Pelanggan Umum',
  user_uid TEXT,
  table_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  sales_channel TEXT NOT NULL DEFAULT 'dine_in',
  subtotal INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  fulfillment_status TEXT NOT NULL DEFAULT 'pending',
  payment_method TEXT,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pastikan kolom customer_name otomatis ditambahkan & constraint UNIQUE pada order_number dihapus agar tidak bentrok
ALTER TABLE public.pos_orders ADD COLUMN IF NOT EXISTS customer_name TEXT DEFAULT 'Pelanggan Umum';
ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS pos_orders_order_number_key;

-- 4b. TABEL DAFTAR NAMA PEMESAN & RINGKASAN PESANAN (POS CUSTOMER ORDERS)
CREATE TABLE IF NOT EXISTS public.pos_customer_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Pelanggan Umum',
  table_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  sales_channel TEXT NOT NULL DEFAULT 'dine_in',
  items_summary TEXT NOT NULL,
  total INTEGER NOT NULL,
  payment_status TEXT NOT NULL DEFAULT 'pending',
  fulfillment_status TEXT NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.pos_customer_orders DROP CONSTRAINT IF EXISTS pos_customer_orders_order_number_key;

-- 5. TABEL BAHAN BAKU & INVENTARIS RESEP (RAW INGREDIENTS)
CREATE TABLE IF NOT EXISTS public.pos_ingredients (
  id TEXT PRIMARY KEY,
  sku TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'raw',
  unit TEXT NOT NULL DEFAULT 'gr',
  stock_qty NUMERIC NOT NULL DEFAULT 0,
  min_stock_alert NUMERIC NOT NULL DEFAULT 100,
  average_cost NUMERIC NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. TABEL PURCHASE ORDER SUPPLIER (SUPPLY CHAIN PO)
CREATE TABLE IF NOT EXISTS public.pos_purchase_orders (
  id TEXT PRIMARY KEY,
  po_number TEXT NOT NULL UNIQUE,
  supplier_name TEXT NOT NULL,
  warehouse_id TEXT NOT NULL DEFAULT 'wh_utama',
  status TEXT NOT NULL DEFAULT 'approved',
  total_amount INTEGER NOT NULL DEFAULT 0,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. TABEL STOCK OPNAME GUDANG
CREATE TABLE IF NOT EXISTS public.pos_stock_opnames (
  id TEXT PRIMARY KEY,
  opname_number TEXT NOT NULL UNIQUE,
  warehouse_id TEXT NOT NULL DEFAULT 'wh_utama',
  reason_type TEXT NOT NULL DEFAULT 'routine_opname',
  performed_by TEXT NOT NULL,
  items_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. TABEL BAGAN AKUN STANDAR (CHART OF ACCOUNTS - COA)
CREATE TABLE IF NOT EXISTS public.pos_accounts_coa (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL,
  balance BIGINT NOT NULL DEFAULT 0
);

-- 9. TABEL JURNAL UMUM AKUNTANSI OTOMATIS
CREATE TABLE IF NOT EXISTS public.pos_journal_entries (
  id TEXT PRIMARY KEY,
  journal_number TEXT NOT NULL UNIQUE,
  reference_no TEXT,
  description TEXT NOT NULL,
  lines_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 10. TABEL AUDIT TRAIL LOGS
CREATE TABLE IF NOT EXISTS public.pos_audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES UNTUK SUPABASE PUBLISHABLE KEY
-- ============================================================================
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_tables ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_customer_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_stock_opnames ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_accounts_coa ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_journal_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_audit_logs ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = 'Allow public access users') THEN
    CREATE POLICY "Allow public access users" ON public.users FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_tables' AND policyname = 'Allow public access pos_tables') THEN
    CREATE POLICY "Allow public access pos_tables" ON public.pos_tables FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_products' AND policyname = 'Allow public access pos_products') THEN
    CREATE POLICY "Allow public access pos_products" ON public.pos_products FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_orders' AND policyname = 'Allow public access pos_orders') THEN
    CREATE POLICY "Allow public access pos_orders" ON public.pos_orders FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_customer_orders' AND policyname = 'Allow public access pos_customer_orders') THEN
    CREATE POLICY "Allow public access pos_customer_orders" ON public.pos_customer_orders FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_ingredients' AND policyname = 'Allow public access pos_ingredients') THEN
    CREATE POLICY "Allow public access pos_ingredients" ON public.pos_ingredients FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_purchase_orders' AND policyname = 'Allow public access pos_purchase_orders') THEN
    CREATE POLICY "Allow public access pos_purchase_orders" ON public.pos_purchase_orders FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_stock_opnames' AND policyname = 'Allow public access pos_stock_opnames') THEN
    CREATE POLICY "Allow public access pos_stock_opnames" ON public.pos_stock_opnames FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_accounts_coa' AND policyname = 'Allow public access pos_accounts_coa') THEN
    CREATE POLICY "Allow public access pos_accounts_coa" ON public.pos_accounts_coa FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_journal_entries' AND policyname = 'Allow public access pos_journal_entries') THEN
    CREATE POLICY "Allow public access pos_journal_entries" ON public.pos_journal_entries FOR ALL USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'pos_audit_logs' AND policyname = 'Allow public access pos_audit_logs') THEN
    CREATE POLICY "Allow public access pos_audit_logs" ON public.pos_audit_logs FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- ============================================================================
-- DATA AWAL (SEED DATA) LENGKAP SEMUA TABEL
-- ============================================================================
INSERT INTO public.users (uid, email, display_name, role, pin, base_salary)
VALUES
  ('usr_admin', 'owner@warkoppts69.id', 'Bang Dimas (Owner/SPV)', 'admin', '1234', 5500000),
  ('usr_cashier', 'kasir@warkoppts69.id', 'Siti Rahma (Kasir)', 'cashier', '2222', 3800000),
  ('usr_kitchen', 'dapur@warkoppts69.id', 'Kang Ujang (Barista/Dapur)', 'kitchen', '3333', 4000000)
ON CONFLICT (uid) DO UPDATE SET
  display_name = EXCLUDED.display_name,
  role = EXCLUDED.role,
  pin = EXCLUDED.pin;

INSERT INTO public.pos_tables (id, number, name, qr_token, is_active, occupancy_status, zone, capacity)
VALUES
  ('tbl_01', '01', 'Meja 01 (Indoor)', 'pts_tok_tbl01_a9f3b2', true, 'available', 'Indoor AC', 4),
  ('tbl_02', '02', 'Meja 02 (Indoor)', 'pts_tok_tbl02_c7d8e1', true, 'available', 'Indoor AC', 4),
  ('tbl_03', '03', 'Meja 03 (Smoking Area)', 'pts_tok_tbl03_k4m9x0', true, 'available', 'Smoking Deck', 6),
  ('tbl_04', '04', 'Meja 04 (Outdoor)', 'pts_tok_tbl04_w2q5v8', true, 'available', 'Outdoor Teras', 4),
  ('tbl_05', '05', 'Meja 05 (Outdoor VIP)', 'pts_tok_tbl05_z1y7t3', true, 'available', 'Outdoor VIP', 8),
  ('tbl_99', '99', 'Meja 99 (Nonaktif/Renovasi)', 'pts_tok_tbl99_inactive', false, 'available', 'Renovasi', 2)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  qr_token = EXCLUDED.qr_token,
  is_active = EXCLUDED.is_active;

INSERT INTO public.pos_products (id, sku, barcode, name, description, category_id, price, cogs_average, stock_qty, is_favorite, is_available)
VALUES
  ('prod_kopi_tubruk', 'FNB-001', '8997006900011', 'Kopi Tubruk PTS 69', 'Kopi hitam robusta racikan khas warkop, diseduh panas dengan aroma kuat.', 'cat_kopi', 8000, 2800, 500, true, true),
  ('prod_kopi_susu', 'FNB-002', '8997006900028', 'Kopi Susu Tradisional', 'Perpaduan kopi hitam kental dan kental manis legendaris.', 'cat_kopi', 10000, 3900, 450, true, true),
  ('prod_es_teh', 'FNB-003', '8997006900035', 'Es Teh Manis Jumbo', 'Teh melati wangi, disajikan dingin segar porsi gelas jumbo.', 'cat_kopi', 5000, 1400, 600, true, true),
  ('prod_mie_dokdok', 'FNB-004', '8997006900042', 'Mie Dok-Dok Spesial PTS', 'Mie kuah kental gurih dengan bumbu rahasia warkop, sayuran sawi segar dan telur.', 'cat_makanan', 18000, 6900, 180, true, true),
  ('prod_indomie_goreng', 'FNB-005', '8997006900059', 'Indomie Goreng Dobel Komplit', 'Dua porsi Indomie goreng dengan bawang goreng melimpah dan cabai rawit.', 'cat_makanan', 16000, 6100, 200, true, true),
  ('prod_roti_bakar', 'FNB-006', '8997006900066', 'Roti Bakar Cokelat Keju Susu', 'Roti tawar tebal dipanggang renyah dengan isian cokelat meses dan keju.', 'cat_cemilan', 15000, 5200, 90, false, true),
  ('prod_pisang_crispy', 'FNB-007', '8997006900073', 'Pisang Goreng Brown Sugar', 'Pisang kepok pilihan balut tepung renyah bertabur gula aren bubuk.', 'cat_cemilan', 14000, 4800, 110, false, true)
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  price = EXCLUDED.price,
  stock_qty = EXCLUDED.stock_qty;

INSERT INTO public.pos_ingredients (id, sku, name, type, unit, stock_qty, min_stock_alert, average_cost)
VALUES
  ('ing_biji_robusta', 'ING-001', 'Biji Kopi Robusta Lampung', 'raw', 'gram', 25000, 3000, 120),
  ('ing_skm', 'ING-002', 'Susu Kental Manis Krimer', 'raw', 'ml', 15000, 2000, 45),
  ('ing_gula_aren', 'ING-003', 'Sirup Gula Aren Cair (Semi-Finished)', 'semi_finished', 'ml', 8000, 1000, 65),
  ('ing_mie_instan', 'ING-004', 'Mie Instan Mentah', 'raw', 'pcs', 240, 40, 2800),
  ('ing_telur', 'ING-005', 'Telur Ayam Negeri Segar', 'raw', 'pcs', 180, 30, 1900),
  ('ing_bumbu_dokdok', 'ING-006', 'Bumbu Racik Dok-Dok (Semi-Finished)', 'semi_finished', 'porsi', 120, 25, 2200),
  ('ing_roti_tawar', 'ING-007', 'Roti Tawar Tebal Bandung', 'raw', 'porsi', 90, 15, 3500)
ON CONFLICT (id) DO UPDATE SET
  stock_qty = EXCLUDED.stock_qty,
  average_cost = EXCLUDED.average_cost;

INSERT INTO public.pos_accounts_coa (code, name, category, balance)
VALUES
  ('1-1100', 'Kas Laci Kasir (Cash on Hand)', 'Asset', 565000),
  ('1-1200', 'Bank / Settlement QRIS & EDC', 'Asset', 12450000),
  ('1-1300', 'Piutang Usaha (Accounts Receivable B2B)', 'Asset', 0),
  ('1-1400', 'Persediaan Bahan Baku & Barang Dagang', 'Asset', 18500000),
  ('2-1100', 'Utang Dagang Supplier (Accounts Payable)', 'Liability', 2130000),
  ('2-1200', 'Utang Pajak PPN Keluaran (11%)', 'Liability', 0),
  ('2-1300', 'Titipan Service Charge Karyawan (5%)', 'Liability', 0),
  ('3-1000', 'Modal Pemilik Warkop PTS 69', 'Equity', 26635000),
  ('4-1000', 'Pendapatan Penjualan F&B & Ritel', 'Revenue', 0),
  ('5-1000', 'Harga Pokok Penjualan (HPP / COGS)', 'COGS', 0),
  ('6-1100', 'Beban Potongan MDR Payment Gateway/EDC', 'Expense', 0),
  ('6-1300', 'Beban Operasional Harian (Listrik/Air/Lainnya)', 'Expense', 500000)
ON CONFLICT (code) DO UPDATE SET
  balance = EXCLUDED.balance;

INSERT INTO public.pos_orders (id, order_number, customer_name, user_uid, table_id, table_name, sales_channel, subtotal, total, payment_status, fulfillment_status, payment_method, payload_json)
VALUES
  (
    'ord_seed_001',
    'PTS-20261111-001',
    'Budi Santoso',
    'usr_cashier',
    'tbl_01',
    'Meja 01 (Indoor)',
    'dine_in',
    36000,
    36000,
    'paid',
    'cooking',
    'qris',
    '{"id":"ord_seed_001","orderNumber":"PTS-20261111-001","customerName":"Budi Santoso","posMode":"fnb","salesChannel":"dine_in","tableId":"tbl_01","tableName":"Meja 01 (Indoor)","tableNumber":"01","subtotal":36000,"total":36000,"paymentStatus":"paid","fulfillmentStatus":"cooking","paymentMethod":"qris","items":[{"productId":"prod_mie_dokdok","name":"Mie Dok-Dok Spesial PTS","price":18000,"quantity":2,"subtotal":36000}]}'::jsonb
  )
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  payload_json = EXCLUDED.payload_json;

INSERT INTO public.pos_customer_orders (id, order_number, customer_name, table_id, table_name, sales_channel, items_summary, total, payment_status, fulfillment_status)
VALUES
  (
    'ord_seed_001',
    'PTS-20261111-001',
    'Budi Santoso',
    'tbl_01',
    'Meja 01 (Indoor)',
    'dine_in',
    '2x Mie Dok-Dok Spesial PTS',
    36000,
    'paid',
    'cooking'
  )
ON CONFLICT (id) DO UPDATE SET
  customer_name = EXCLUDED.customer_name,
  items_summary = EXCLUDED.items_summary;
