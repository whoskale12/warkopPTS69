import { relations } from 'drizzle-orm';
import { boolean, integer, jsonb, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

// 1. Users table (linked to Firebase Auth UID + Staff Role)
export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').default('Staf Warkop PTS 69'),
  role: text('role').default('cashier').notNull(),
  pin: text('pin').default('1234'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// 2. POS Tables (Meja & QR Token)
export const posTables = pgTable('pos_tables', {
  id: text('id').primaryKey(),
  number: text('number').notNull(),
  name: text('name').notNull(),
  qrToken: text('qr_token').notNull(),
  isActive: boolean('is_active').default(true).notNull(),
  occupancyStatus: text('occupancy_status').default('available'),
  zone: text('zone').default('Indoor'),
  capacity: integer('capacity').default(4),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 3. POS Products Catalog (Menu F&B & Ritel SKU)
export const posProducts = pgTable('pos_products', {
  id: text('id').primaryKey(),
  sku: text('sku'),
  barcode: text('barcode'),
  name: text('name').notNull(),
  description: text('description'),
  categoryId: text('category_id').notNull(),
  price: integer('price').notNull(),
  cogsAverage: integer('cogs_average').default(0),
  stockQty: integer('stock_qty').default(100),
  isFavorite: boolean('is_favorite').default(false),
  isAvailable: boolean('is_available').default(true).notNull(),
  payloadJson: jsonb('payload_json'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 4. POS Orders (Transaksi Meja QR, Kasir & B2B)
export const posOrders = pgTable('pos_orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull(),
  customerName: text('customer_name').default('Pelanggan Umum'),
  userUid: text('user_uid'),
  tableId: text('table_id').notNull(),
  tableName: text('table_name').notNull(),
  salesChannel: text('sales_channel').default('dine_in'),
  subtotal: integer('subtotal').notNull(),
  total: integer('total').notNull(),
  paymentStatus: text('payment_status').notNull(),
  fulfillmentStatus: text('fulfillment_status').notNull(),
  paymentMethod: text('payment_method'),
  payloadJson: jsonb('payload_json').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 4b. POS Customer Orders (Tabel Daftar Nama Pemesan & Ringkasan Pesanan)
export const posCustomerOrders = pgTable('pos_customer_orders', {
  id: text('id').primaryKey(),
  orderNumber: text('order_number').notNull(),
  customerName: text('customer_name').notNull().default('Pelanggan Umum'),
  tableId: text('table_id').notNull(),
  tableName: text('table_name').notNull(),
  salesChannel: text('sales_channel').default('dine_in'),
  itemsSummary: text('items_summary').notNull(),
  total: integer('total').notNull(),
  paymentStatus: text('payment_status').notNull(),
  fulfillmentStatus: text('fulfillment_status').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

// 5. Audit Trail Logs
export const posAuditLogs = pgTable('pos_audit_logs', {
  id: text('id').primaryKey(),
  action: text('action').notNull(),
  actorId: text('actor_id').notNull(),
  actorName: text('actor_name').notNull(),
  actorRole: text('actor_role').notNull(),
  targetType: text('target_type').notNull(),
  targetId: text('target_id').notNull(),
  detailsJson: jsonb('details_json'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ many }) => ({
  orders: many(posOrders),
}));

export const posOrdersRelations = relations(posOrders, ({ one }) => ({
  cashierUser: one(users, {
    fields: [posOrders.userUid],
    references: [users.uid],
  }),
}));
