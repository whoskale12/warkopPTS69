import dotenv from 'dotenv';

// Load server-only variables before reading Supabase configuration at module scope.
// `.env.local` is intentionally loaded first so local values take precedence.
dotenv.config({ path: '.env.local' });
dotenv.config();

import { desc, eq } from 'drizzle-orm';
import { sqlDb } from './index.ts';
import { users, posOrders, posCustomerOrders, posProducts, posTables, posAuditLogs } from './schema.ts';
import { Order, ProductItem, TableItem, AuditLog } from '../types.ts';

// Runtime & Persisted External Supabase URL state
let runtimeSupabaseUrl: string = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
let lastSupabaseSyncAt: string | null = null;
let lastSupabaseError: string | null = null;

export function getSupabaseConfig() {
  const supabaseUrl = normalizeSupabaseUrl(runtimeSupabaseUrl || process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '');
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY; // Backward-compatible alias; keep server-only in production.
  // No hardcoded fallback key
  return {
    supabaseUrl,
    supabaseKey,
    isUrlConfigured: Boolean(supabaseUrl && !supabaseUrl.includes('your-project-id')),
    isKeyConfigured: Boolean(supabaseKey),
  };
}

export function normalizeSupabaseUrl(rawInput: string): string {
  const trimmed = (rawInput || '').trim();
  if (!trimmed) return '';
  // Match https://supabase.com/dashboard/project/<projectRef>...
  const dashMatch = trimmed.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dashMatch && dashMatch[1]) {
    return `https://${dashMatch[1]}.supabase.co`;
  }
  // Match https://<projectRef>.supabase.co
  const coMatch = trimmed.match(/https?:\/\/([a-z0-9-]+)\.supabase\.co/i);
  if (coMatch && coMatch[1]) {
    return `https://${coMatch[1]}.supabase.co`;
  }
  // Match bare projectRef (e.g., 20-char alphanumeric)
  if (/^[a-z0-9]{12,32}$/i.test(trimmed)) {
    return `https://${trimmed.toLowerCase()}.supabase.co`;
  }
  return trimmed.replace(/\/+$/, '');
}

export function getSupabaseSyncState() {
  const { supabaseUrl, isUrlConfigured, isKeyConfigured } = getSupabaseConfig();
  return {
    configuredUrl: isUrlConfigured ? supabaseUrl : '',
    isConfigured: isUrlConfigured && isKeyConfigured,
    isUrlConfigured,
    isKeyConfigured,
    lastSyncedAt: lastSupabaseSyncAt,
    lastError: lastSupabaseError
  };
}

export async function setExternalSupabaseUrl(rawUrl: string) {
  const normalized = normalizeSupabaseUrl(rawUrl);
  runtimeSupabaseUrl = normalized;
  lastSupabaseError = null;
  try {
    await sqlDb
      .insert(posAuditLogs)
      .values({
        id: 'sys_supabase_config',
        action: 'SUPABASE_URL_CONFIGURED',
        actorId: 'admin',
        actorName: 'Admin',
        actorRole: 'admin',
        targetType: 'system',
        targetId: 'supabase',
        detailsJson: { supabaseUrl: normalized }
      })
      .onConflictDoUpdate({
        target: posAuditLogs.id,
        set: {
          detailsJson: { supabaseUrl: normalized }
        }
      });
  } catch (err) {
    console.error('Failed to persist supabaseUrl config:', err);
  }
  return normalized;
}

// Optional External Supabase REST Sync
export async function syncToExternalSupabase(tableName: string, record: Record<string, any>): Promise<boolean> {
  const { supabaseUrl, supabaseKey, isUrlConfigured, isKeyConfigured } = getSupabaseConfig();

  if (!isUrlConfigured || !isKeyConfigured) {
    lastSupabaseError = 'Supabase URL atau key belum dikonfigurasi di environment server.';
    throw new Error(lastSupabaseError);
  }

  const sendPost = async (bodyObj: Record<string, any>) => {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      apikey: supabaseKey!,
      Prefer: 'resolution=merge-duplicates,return=minimal'
    };
    if (supabaseKey!.startsWith('eyJ')) {
      headers.Authorization = `Bearer ${supabaseKey}`;
    }

    let res = await fetch(`${supabaseUrl}/rest/v1/${tableName}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(bodyObj)
    });

    if (!res.ok && !headers.Authorization) {
      res = await fetch(`${supabaseUrl}/rest/v1/${tableName}`, {
        method: 'POST',
        headers: {
          ...headers,
          Authorization: `Bearer ${supabaseKey}`
        },
        body: JSON.stringify(bodyObj)
      });
    }
    return res;
  };

  try {
    let res = await sendPost(record);

    // Fallback: if pos_orders in user's Supabase does not have customer_name column yet, retry without customer_name
    if (!res.ok && tableName === 'pos_orders' && 'customer_name' in record) {
      const fallbackRecord = { ...record };
      delete fallbackRecord.customer_name;
      res = await sendPost(fallbackRecord);
    }

    if (res.ok) {
      lastSupabaseSyncAt = new Date().toISOString();
      lastSupabaseError = null;
      return true;
    } else {
      const errText = await res.text().catch(() => `HTTP ${res.status}`);
      lastSupabaseError = `${tableName}: ${errText.slice(0, 180)}`;
      throw new Error(lastSupabaseError);
    }
  } catch (err: any) {
    lastSupabaseError = err?.message || 'Gagal menghubungi URL Supabase';
    console.error(`External Supabase sync error (${tableName}):`, err);
    throw new Error(lastSupabaseError, { cause: err });
  }
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string, role = 'cashier', pin = '1234') {
  try {
    const nameVal = displayName || email.split('@')[0] || 'Staf Warkop PTS 69';
    const result = await sqlDb
      .insert(users)
      .values({
        uid,
        email,
        displayName: nameVal,
        role,
        pin,
        isActive: true
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: nameVal
        }
      })
      .returning();

    await syncToExternalSupabase('users', {
      uid,
      email,
      display_name: nameVal,
      role,
      pin,
      is_active: true
    });

    return result[0];
  } catch (error) {
    console.error('Database query failed in getOrCreateUser:', error);
    throw new Error('Gagal menyinkronkan profil pengguna ke database PostgreSQL.', { cause: error });
  }
}

export async function persistOrderToPostgres(order: Order, userUid?: string) {
  try {
    const resolvedUid = userUid || order.verifiedBy || null;
    const resolvedCustomerName = (order.customerName || '').trim() || 'Pelanggan Umum';
    const itemsSummary = (order.items || [])
      .map(item => `${item.quantity}x ${item.name}`)
      .join(', ') || '-';

    if (resolvedUid) {
      await sqlDb
        .insert(users)
        .values({
          uid: resolvedUid,
          email: `${resolvedUid}@warkoppts69.id`,
          displayName: order.verifiedByName || 'Staf Kasir',
          role: 'cashier',
          pin: '2222',
          isActive: true
        })
        .onConflictDoNothing();
    }

    await sqlDb
      .insert(posOrders)
      .values({
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: resolvedCustomerName,
        userUid: resolvedUid,
        tableId: order.tableId,
        tableName: order.tableName,
        salesChannel: order.salesChannel || 'dine_in',
        subtotal: order.subtotal,
        total: order.total,
        paymentStatus: order.paymentStatus,
        fulfillmentStatus: order.fulfillmentStatus,
        paymentMethod: order.paymentMethod || null,
        payloadJson: order
      })
      .onConflictDoUpdate({
        target: posOrders.id,
        set: {
          orderNumber: order.orderNumber,
          customerName: resolvedCustomerName,
          subtotal: order.subtotal,
          total: order.total,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          paymentMethod: order.paymentMethod || null,
          payloadJson: order,
          updatedAt: new Date()
        }
      });

    await sqlDb
      .insert(posCustomerOrders)
      .values({
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: resolvedCustomerName,
        tableId: order.tableId,
        tableName: order.tableName,
        salesChannel: order.salesChannel || 'dine_in',
        itemsSummary,
        total: order.total,
        paymentStatus: order.paymentStatus,
        fulfillmentStatus: order.fulfillmentStatus
      })
      .onConflictDoUpdate({
        target: posCustomerOrders.id,
        set: {
          orderNumber: order.orderNumber,
          customerName: resolvedCustomerName,
          tableId: order.tableId,
          tableName: order.tableName,
          itemsSummary,
          total: order.total,
          paymentStatus: order.paymentStatus,
          fulfillmentStatus: order.fulfillmentStatus,
          updatedAt: new Date()
        }
      });

    await syncToExternalSupabase('pos_orders', {
      id: order.id,
      order_number: order.orderNumber,
      customer_name: resolvedCustomerName,
      user_uid: resolvedUid,
      table_id: order.tableId,
      table_name: order.tableName,
      sales_channel: order.salesChannel || 'dine_in',
      subtotal: order.subtotal,
      total: order.total,
      payment_status: order.paymentStatus,
      fulfillment_status: order.fulfillmentStatus,
      payment_method: order.paymentMethod || null,
      payload_json: order,
      updated_at: new Date().toISOString()
    });

    await syncToExternalSupabase('pos_customer_orders', {
      id: order.id,
      order_number: order.orderNumber,
      customer_name: resolvedCustomerName,
      table_id: order.tableId,
      table_name: order.tableName,
      sales_channel: order.salesChannel || 'dine_in',
      items_summary: itemsSummary,
      total: order.total,
      payment_status: order.paymentStatus,
      fulfillment_status: order.fulfillmentStatus,
      updated_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('Database query failed in persistOrderToPostgres:', error);
  }
}

export async function persistProductToPostgres(product: ProductItem) {
  try {
    await sqlDb
      .insert(posProducts)
      .values({
        id: product.id,
        sku: product.sku || null,
        barcode: product.barcode || null,
        name: product.name,
        description: product.description || null,
        categoryId: product.categoryId,
        price: product.price,
        cogsAverage: product.cogsAverage || 0,
        stockQty: product.stockQty ?? 100,
        isFavorite: Boolean(product.isFavorite),
        isAvailable: product.isAvailable,
        payloadJson: product
      })
      .onConflictDoUpdate({
        target: posProducts.id,
        set: {
          sku: product.sku || null,
          barcode: product.barcode || null,
          name: product.name,
          description: product.description || null,
          price: product.price,
          cogsAverage: product.cogsAverage || 0,
          stockQty: product.stockQty ?? 100,
          isFavorite: Boolean(product.isFavorite),
          isAvailable: product.isAvailable,
          payloadJson: product,
          updatedAt: new Date()
        }
      });
  } catch (error) {
    console.warn('Local PostgreSQL product persistence skipped:', error);
  }

  // Supabase is the production source of truth and must be attempted independently.
  await syncToExternalSupabase('pos_products', {
    id: product.id,
    sku: product.sku || null,
    barcode: product.barcode || null,
    name: product.name,
    description: product.description || null,
    category_id: product.categoryId,
    price: product.price,
    cogs_average: product.cogsAverage || 0,
    stock_qty: product.stockQty ?? 100,
    is_favorite: Boolean(product.isFavorite),
    is_available: product.isAvailable,
    payload_json: product,
    updated_at: new Date().toISOString()
  });
}

export async function deleteProductFromPostgres(productId: string) {
  try {
    await sqlDb.delete(posProducts).where(eq(posProducts.id, productId));

    const { supabaseUrl, supabaseKey, isUrlConfigured, isKeyConfigured } = getSupabaseConfig();

    if (isUrlConfigured && isKeyConfigured) {
      const headers: Record<string, string> = {
        apikey: supabaseKey!
      };
      if (supabaseKey!.startsWith('eyJ')) {
        headers.Authorization = `Bearer ${supabaseKey}`;
      }
      await fetch(`${supabaseUrl}/rest/v1/pos_products?id=eq.${encodeURIComponent(productId)}`, {
        method: 'DELETE',
        headers
      }).catch(() => {});
    }
  } catch (error) {
    console.error('Database query failed in deleteProductFromPostgres:', error);
  }
}

export async function persistTableToPostgres(table: TableItem) {
  try {
    await sqlDb
      .insert(posTables)
      .values({
        id: table.id,
        number: table.number,
        name: table.name,
        qrToken: table.qrToken,
        isActive: table.isActive,
        occupancyStatus: table.occupancyStatus || 'available',
        zone: table.zone || 'Indoor',
        capacity: table.capacity || 4
      })
      .onConflictDoUpdate({
        target: posTables.id,
        set: {
          name: table.name,
          qrToken: table.qrToken,
          isActive: table.isActive,
          occupancyStatus: table.occupancyStatus || 'available',
          zone: table.zone || 'Indoor',
          capacity: table.capacity || 4,
          updatedAt: new Date()
        }
      });

    await syncToExternalSupabase('pos_tables', {
      id: table.id,
      number: table.number,
      name: table.name,
      qr_token: table.qrToken,
      is_active: table.isActive,
      occupancy_status: table.occupancyStatus || 'available',
      zone: table.zone || 'Indoor',
      capacity: table.capacity || 4,
      updated_at: new Date().toISOString()
    });
  } catch (error) {
    console.error('Database query failed in persistTableToPostgres:', error);
  }
}

export async function persistAuditLogToPostgres(log: AuditLog) {
  try {
    await sqlDb
      .insert(posAuditLogs)
      .values({
        id: log.id,
        action: log.action,
        actorId: log.actorId,
        actorName: log.actorName,
        actorRole: log.actorRole,
        targetType: log.targetType,
        targetId: log.targetId,
        detailsJson: log.details
      })
      .onConflictDoNothing();

    await syncToExternalSupabase('pos_audit_logs', {
      id: log.id,
      action: log.action,
      actor_id: log.actorId,
      actor_name: log.actorName,
      actor_role: log.actorRole,
      target_type: log.targetType,
      target_id: log.targetId,
      details_json: log.details
    });
  } catch (error) {
    console.error('Database query failed in persistAuditLogToPostgres:', error);
  }
}

export async function hydrateAndSyncDatabase(memoryDb: {
  orders: Map<string, Order>;
  products: Map<string, ProductItem>;
  tables: Map<string, TableItem>;
  auditLogs: AuditLog[];
}) {
  try {
    // 0. Restore saved Supabase Project URL if previously configured
    const existingLogs = await sqlDb.select().from(posAuditLogs).limit(200);
    for (const logRow of existingLogs) {
      if (logRow.id === 'sys_supabase_config' && logRow.detailsJson && typeof logRow.detailsJson === 'object') {
        const savedUrl = (logRow.detailsJson as any).supabaseUrl;
        if (savedUrl) {
          runtimeSupabaseUrl = normalizeSupabaseUrl(savedUrl);
        }
      }
    }

    // 1. Load existing orders from PostgreSQL into memoryDb and deduplicate any colliding order_number
    const existingOrders = await sqlDb.select().from(posOrders).orderBy(desc(posOrders.createdAt)).limit(200);
    const orderedChronologically = [...existingOrders].reverse();
    const seenOrderNumbers = new Set<string>();

    for (const row of orderedChronologically) {
      if (row.payloadJson && typeof row.payloadJson === 'object') {
        const ord = row.payloadJson as Order;
        if (row.customerName && !ord.customerName) {
          ord.customerName = row.customerName;
        }
        if (seenOrderNumbers.has(ord.orderNumber)) {
          const basePrefix = ord.orderNumber.replace(/-\d+$/, '');
          let seq = 1;
          let candidate = `${basePrefix}-${String(seq).padStart(3, '0')}`;
          while (seenOrderNumbers.has(candidate)) {
            seq++;
            candidate = `${basePrefix}-${String(seq).padStart(3, '0')}`;
          }
          ord.orderNumber = candidate;
        }
        seenOrderNumbers.add(ord.orderNumber);
        memoryDb.orders.set(ord.id, ord);
      }
    }
    for (const ord of memoryDb.orders.values()) {
      await persistOrderToPostgres(ord);
    }

    // 2. Load existing products from PostgreSQL into memoryDb (excluding any legacy seed products)
    const removedCategoryIds = new Set(['cat_ritel', 'cat_jasa']);
    const removedProductIds = new Set([
      'prod_kopi_tubruk',
      'prod_kopi_susu',
      'prod_es_teh',
      'prod_mie_dokdok',
      'prod_indomie_goreng',
      'prod_roti_bakar',
      'prod_pisang_crispy',
      'prod_ritel_kopi_bubuk',
      'prod_ritel_grinder',
      'prod_jasa_roasting',
      'prod_habis_test'
    ]);
    const existingProducts = await sqlDb.select().from(posProducts);
    if (existingProducts.length > 0) {
      memoryDb.products.clear();
      for (const row of existingProducts) {
        if (removedProductIds.has(row.id) || removedCategoryIds.has(row.categoryId)) {
          await deleteProductFromPostgres(row.id);
          continue;
        }
        if (row.payloadJson && typeof row.payloadJson === 'object') {
          const p = row.payloadJson as ProductItem;
          if (removedProductIds.has(p.id) || removedCategoryIds.has(p.categoryId)) {
            await deleteProductFromPostgres(row.id);
            continue;
          }
          memoryDb.products.set(row.id, p);
        }
      }
    } else {
      for (const prod of memoryDb.products.values()) {
        await persistProductToPostgres(prod);
      }
    }

    // 3. Load existing tables from PostgreSQL into memoryDb, then push any missing seed tables to PostgreSQL
    const existingTables = await sqlDb.select().from(posTables);
    const dbTableIds = new Set<string>();
    for (const row of existingTables) {
      if (row.id === 'tbl_99') {
        await sqlDb.delete(posTables).where(eq(posTables.id, 'tbl_99'));
        continue;
      }
      dbTableIds.add(row.id);
      const existingMem = memoryDb.tables.get(row.id);
      memoryDb.tables.set(row.id, {
        id: row.id,
        number: row.number,
        name: row.name,
        qrToken: row.qrToken,
        isActive: row.isActive,
        occupancyStatus: (row.occupancyStatus as any) || 'available',
        zone: row.zone || existingMem?.zone || 'Indoor',
        capacity: row.capacity || existingMem?.capacity || 4,
        createdAt: existingMem?.createdAt || new Date().toISOString(),
        updatedAt: row.updatedAt ? row.updatedAt.toISOString() : new Date().toISOString()
      });
    }
    for (const tbl of memoryDb.tables.values()) {
      if (!dbTableIds.has(tbl.id)) {
        await persistTableToPostgres(tbl);
      }
    }
  } catch (error) {
    console.error('Hydrate and sync warning:', error);
  }
}
