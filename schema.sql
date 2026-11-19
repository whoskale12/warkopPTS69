-- Warkop PTS 69 Database Schema (Manual Migration)
-- Generated from src/db/schema.ts

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  uid TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL,
  display_name TEXT DEFAULT 'Staf Warkop PTS 69',
  role TEXT DEFAULT 'cashier' NOT NULL,
  pin TEXT DEFAULT '1234',
  is_active BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_tables (
  id TEXT PRIMARY KEY,
  number TEXT NOT NULL,
  name TEXT NOT NULL,
  qr_token TEXT NOT NULL,
  is_active BOOLEAN DEFAULT true NOT NULL,
  occupancy_status TEXT DEFAULT 'available',
  zone TEXT DEFAULT 'Indoor',
  capacity INTEGER DEFAULT 4,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_products (
  id TEXT PRIMARY KEY,
  sku TEXT,
  barcode TEXT,
  name TEXT NOT NULL,
  description TEXT,
  category_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  cogs_average INTEGER DEFAULT 0,
  stock_qty INTEGER DEFAULT 100,
  is_favorite BOOLEAN DEFAULT false,
  is_available BOOLEAN DEFAULT true NOT NULL,
  payload_json JSONB,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  customer_name TEXT DEFAULT 'Pelanggan Umum',
  user_uid TEXT,
  table_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  sales_channel TEXT DEFAULT 'dine_in',
  subtotal INTEGER NOT NULL,
  total INTEGER NOT NULL,
  payment_status TEXT NOT NULL,
  fulfillment_status TEXT NOT NULL,
  payment_method TEXT,
  payload_json JSONB NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_customer_orders (
  id TEXT PRIMARY KEY,
  order_number TEXT NOT NULL,
  customer_name TEXT NOT NULL DEFAULT 'Pelanggan Umum',
  table_id TEXT NOT NULL,
  table_name TEXT NOT NULL,
  sales_channel TEXT DEFAULT 'dine_in',
  items_summary TEXT NOT NULL,
  total INTEGER NOT NULL,
  payment_status TEXT NOT NULL,
  fulfillment_status TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pos_audit_logs (
  id TEXT PRIMARY KEY,
  action TEXT NOT NULL,
  actor_id TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  details_json JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);
