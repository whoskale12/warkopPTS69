import { Order, ProductItem, CategoryItem, PriceGroup, TableItem, StaffUser, CustomerCrmProfile, StoreReceiptSettings } from '../types';

const CACHE_KEY_BOOTSTRAP = 'pts69_offline_bootstrap_v2_clean';
const CACHE_KEY_OUTBOX = 'pts69_offline_outbox_queue_v2_clean';
const CACHE_KEY_SIMULATE_OFFLINE = 'pts69_simulate_offline_mode';

export interface OfflineBootstrapCache {
  categories: CategoryItem[];
  products: ProductItem[];
  priceGroups: PriceGroup[];
  tables: TableItem[];
  staff: StaffUser[];
  customers: CustomerCrmProfile[];
  receiptSettings: StoreReceiptSettings;
  cachedAt: string;
}

export interface OfflineOutboxItem {
  idempotencyKey: string;
  queuedAt: string;
  localOrderNumber: string;
  payload: any;
}

export const offlineEngine = {
  isSimulatedOffline(): boolean {
    try {
      return localStorage.getItem(CACHE_KEY_SIMULATE_OFFLINE) === 'true';
    } catch {
      return false;
    }
  },

  setSimulatedOffline(offline: boolean): void {
    try {
      localStorage.setItem(CACHE_KEY_SIMULATE_OFFLINE, offline ? 'true' : 'false');
      window.dispatchEvent(new CustomEvent('pts69-network-change'));
    } catch {}
  },

  isEffectivelyOnline(): boolean {
    if (this.isSimulatedOffline()) return false;
    return typeof navigator !== 'undefined' ? navigator.onLine : true;
  },

  saveBootstrapCache(data: Partial<OfflineBootstrapCache>): void {
    try {
      const existing = this.getBootstrapCache();
      const merged = {
        ...existing,
        ...data,
        cachedAt: new Date().toISOString()
      };
      localStorage.setItem(CACHE_KEY_BOOTSTRAP, JSON.stringify(merged));
    } catch {}
  },

  getBootstrapCache(): OfflineBootstrapCache | null {
    try {
      const raw = localStorage.getItem(CACHE_KEY_BOOTSTRAP);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },

  getOutboxQueue(): OfflineOutboxItem[] {
    try {
      const raw = localStorage.getItem(CACHE_KEY_OUTBOX);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  enqueueOfflineOrder(payload: any): { order: Order; outboxLength: number } {
    const queue = this.getOutboxQueue();
    const idempotencyKey = payload.idempotencyKey || `off_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const seq = String(queue.length + 1).padStart(3, '0');
    const localOrderNumber = `PTS-OFF-${dateStr}-${seq}`;
    const nowIso = new Date().toISOString();

    const item: OfflineOutboxItem = {
      idempotencyKey,
      queuedAt: nowIso,
      localOrderNumber,
      payload: {
        ...payload,
        idempotencyKey
      }
    };

    queue.push(item);
    try {
      localStorage.setItem(CACHE_KEY_OUTBOX, JSON.stringify(queue));
      window.dispatchEvent(new CustomEvent('pts69-outbox-change'));
    } catch {}

    // Construct an immediate local Order snapshot so receipt printing & POS continue without interruption
    const localOrder: Order = {
      id: idempotencyKey,
      orderNumber: localOrderNumber,
      posMode: payload.posMode || 'fnb',
      salesChannel: payload.salesChannel || 'dine_in',
      priceGroupId: payload.priceGroupId || 'pg_reguler',
      priceGroupName: payload.priceGroupName || 'Offline Local Price Group',
      customerId: payload.customerId,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      tableId: payload.tableId || 'tbl_01',
      tableName: payload.tableName || 'Meja Offline',
      tableNumber: payload.tableNumber || '01',
      items: payload.items || [],
      subtotal: payload.subtotal || 0,
      discountPercent: payload.discountPercent || 0,
      discountNominal: payload.discountNominal || 0,
      discountTotal: payload.discountTotal || 0,
      taxPpnEnabled: Boolean(payload.taxPpnEnabled),
      taxPpnAmount: payload.taxPpnAmount || 0,
      serviceChargeEnabled: Boolean(payload.serviceChargeEnabled),
      serviceChargeAmount: payload.serviceChargeAmount || 0,
      roundingAmount: payload.roundingAmount || 0,
      total: payload.total || 0,
      paymentStatus: payload.actionType === 'pay_now' ? 'paid' : 'pending',
      fulfillmentStatus: payload.actionType === 'hold' ? 'held' : 'pending',
      paymentMethod: payload.paymentSplits?.[0]?.method || 'cash',
      paymentSplits: payload.paymentSplits || [],
      isOfflineSynced: false,
      createdAt: nowIso,
      updatedAt: nowIso,
      idempotencyKey
    };

    return { order: localOrder, outboxLength: queue.length };
  },

  clearOutboxQueue(): void {
    try {
      localStorage.removeItem(CACHE_KEY_OUTBOX);
      window.dispatchEvent(new CustomEvent('pts69-outbox-change'));
    } catch {}
  }
};
