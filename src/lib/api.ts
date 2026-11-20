import {
  TableItem,
  ProductItem,
  CategoryItem,
  Order,
  PaymentRecord,
  StaffUser,
  AuditLog,
  TestCaseResult,
  PriceGroup,
  CustomerCrmProfile,
  StoreReceiptSettings,
  CashierShift
} from '../types';
import { offlineEngine } from './offlineSync';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');

const apiFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' && input.startsWith('/api/')
    ? `${API_BASE_URL}${input}`
    : input;
  
  try {
    const res = await globalThis.fetch(url, init);
    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || `Request gagal: ${res.statusText}`);
    }
    return res;
  } catch (err) {
    console.error(`API Fetch Error [${url}]:`, err);
    throw err;
  }
};

const fetch = apiFetch;

export const api = {
  // Validate table QR token
  async validateTableQr(token: string): Promise<{ valid: boolean; table?: TableItem; error?: string }> {
    const res = await fetch('/api/validateTableQr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token })
    });
    return res.json();
  },

  // Get active menu
  async getMenu(): Promise<{ categories: CategoryItem[]; products: ProductItem[] }> {
    if (!offlineEngine.isEffectivelyOnline()) {
      const cached = offlineEngine.getBootstrapCache();
      if (cached) return { categories: cached.categories, products: cached.products };
    }
    const res = await fetch('/api/menu');
    const data = await res.json();
    offlineEngine.saveBootstrapCache(data);
    return data;
  },

  // Bootstrap full POS & Offline Cache
  async getPosBootstrap(): Promise<{
    categories: CategoryItem[];
    products: ProductItem[];
    priceGroups: PriceGroup[];
    tables: TableItem[];
    staff: StaffUser[];
    customers: CustomerCrmProfile[];
    receiptSettings: StoreReceiptSettings;
    activeShift: CashierShift | null;
  }> {
    if (!offlineEngine.isEffectivelyOnline()) {
      const cached = offlineEngine.getBootstrapCache();
      if (cached) {
        return {
          ...cached,
          activeShift: null
        };
      }
    }
    const res = await fetch('/api/pos/bootstrap');
    if (!res.ok) throw new Error('Gagal memuat bootstrap POS');
    const data = await res.json();
    offlineEngine.saveBootstrapCache(data);
    return data;
  },

  // Submit Customer QR checkout
  async submitCheckout(params: {
    qrToken: string;
    customerName?: string;
    items: Array<{
      productId: string;
      quantity: number;
      selectedToppings?: string[];
      notes?: string;
    }>;
    idempotencyKey?: string;
  }): Promise<{
    success: boolean;
    order: {
      id: string;
      orderNumber: string;
      customerName?: string;
      total: number;
      tableName: string;
      tableNumber: string;
      createdAt: string;
    };
    error?: string;
  }> {
    const res = await fetch('/api/submitCheckout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Gagal membuat pesanan');
    }
    return data;
  },

  // Dual-Mode Omnichannel POS Checkout (with automatic Offline Outbox fallback!)
  async submitPosCheckout(payload: any): Promise<{
    success: boolean;
    order: Order;
    queuedOffline?: boolean;
    outboxCount?: number;
  }> {
    if (!offlineEngine.isEffectivelyOnline()) {
      const { order, outboxLength } = offlineEngine.enqueueOfflineOrder(payload);
      return {
        success: true,
        order,
        queuedOffline: true,
        outboxCount: outboxLength
      };
    }

    try {
      const res = await fetch('/api/pos/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-staff-role': 'cashier',
          'x-staff-id': payload.cashierId || 'usr_cashier'
        },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memproses checkout POS');
      return data;
    } catch (err: any) {
      // If network error occurs mid-flight, fallback to offline outbox
      if (err.name === 'TypeError' || !offlineEngine.isEffectivelyOnline()) {
        const { order, outboxLength } = offlineEngine.enqueueOfflineOrder(payload);
        return {
          success: true,
          order,
          queuedOffline: true,
          outboxCount: outboxLength
        };
      }
      throw err;
    }
  },

  // Sync Offline Outbox Queue to Cloud/Server
  async syncOfflineOutbox(): Promise<{ syncedCount: number; orders: Order[] }> {
    const queueItems = offlineEngine.getOutboxQueue();
    if (queueItems.length === 0) return { syncedCount: 0, orders: [] };

    const res = await fetch('/api/pos/sync-outbox', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        queue: queueItems.map(q => q.payload)
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal sinkronisasi offline outbox');
    offlineEngine.clearOutboxQueue();
    return data;
  },

  // Fire Held Order to Kitchen
  async fireHeldOrder(orderId: string): Promise<{ success: boolean; order: Order }> {
    const res = await fetch('/api/pos/fire-held', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'cashier' },
      body: JSON.stringify({ orderId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal meneruskan pesanan ke dapur');
    return data;
  },

  // Split Bill (Equal or By Item)
  async splitBill(params: {
    orderId: string;
    splitMode: 'equal' | 'by_item';
    selectedItemIndices?: number[];
    splitCount?: number;
  }): Promise<any> {
    const res = await fetch('/api/pos/split-bill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'cashier' },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal membagi tagihan');
    return data;
  },

  // Merge Bills
  async mergeBills(primaryOrderId: string, secondaryOrderId: string): Promise<{ success: boolean; mergedOrder: Order }> {
    const res = await fetch('/api/pos/merge-bills', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'cashier' },
      body: JSON.stringify({ primaryOrderId, secondaryOrderId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal menggabungkan tagihan');
    return data;
  },

  // Void / Refund with Supervisor PIN
  async voidOrRefundOrder(params: {
    orderId: string;
    actionType: 'void' | 'refund';
    reason: string;
    supervisorPin: string;
  }): Promise<{ success: boolean; message: string; order: Order }> {
    const res = await fetch('/api/pos/void-refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'cashier' },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Otorisasi Void/Refund gagal');
    return data;
  },

  // B2B Installment Payment (Cicilan Piutang)
  async payB2BInstallment(params: {
    orderId: string;
    amount: number;
    method: string;
    note?: string;
    staffName?: string;
  }): Promise<{ success: boolean; order: Order }> {
    const res = await fetch('/api/pos/b2b-installment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'cashier' },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal mencatat pembayaran piutang');
    return data;
  },

  // Save Receipt Settings
  async saveReceiptSettings(settings: Partial<StoreReceiptSettings>): Promise<{ success: boolean; receiptSettings: StoreReceiptSettings }> {
    const res = await fetch('/api/pos/receipt-settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'admin' },
      body: JSON.stringify(settings)
    });
    return res.json();
  },

  // ERP Summary & Actions (Pilar 2 & Pilar 3)
  async getErpSummary(): Promise<any> {
    const res = await fetch('/api/erp/summary');
    return res.json();
  },

  async executeErpAction(module: string, action: string, payload: any): Promise<any> {
    const res = await fetch('/api/erp/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-staff-role': 'admin' },
      body: JSON.stringify({ module, action, payload })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Gagal memproses aksi ERP');
    return data;
  },

  // Get order by ID
  async getOrder(orderId: string): Promise<Order> {
    const res = await fetch(`/api/orders/${orderId}`);
    if (!res.ok) throw new Error('Pesanan tidak ditemukan');
    return res.json();
  },

  // Staff PIN Login
  async staffLogin(pin: string): Promise<{ success: boolean; token: string; staff: StaffUser }> {
    const res = await fetch('/api/staff/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin })
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Login gagal');
    }
    return data;
  },

  // Quick staff list
  async getStaffQuickList(): Promise<Array<{ id: string; displayName: string; role: string; pin: string }>> {
    const res = await fetch('/api/staff/quick-list');
    return res.json();
  },

  // Cashier: get orders
  async getCashierOrders(staffHeaders: { staffId?: string; role?: string }): Promise<{
    pendingOrders: Order[];
    recentPaidOrders: Order[];
    b2bOrders?: Order[];
  }> {
    const res = await fetch('/api/cashier/orders', {
      headers: {
        'x-staff-id': staffHeaders.staffId || '',
        'x-staff-role': staffHeaders.role || 'cashier'
      }
    });
    if (!res.ok) throw new Error('Gagal memuat pesanan kasir');
    return res.json();
  },

  // Cashier: confirm payment
  async confirmPayment(params: {
    orderId: string;
    method: string;
    cashierId?: string;
    cashierName?: string;
    taxPpnEnabled?: boolean;
    serviceChargeEnabled?: boolean;
    discountPercent?: number;
    discountNominal?: number;
  }): Promise<{ success: boolean; message: string; order: Order; payment: PaymentRecord }> {
    const res = await fetch('/api/cashier/confirmPayment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-staff-role': 'cashier',
        'x-staff-id': params.cashierId || ''
      },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Gagal mengonfirmasi pembayaran');
    }
    return data;
  },

  // Kitchen: get queue
  async getKitchenQueue(staffHeaders: { staffId?: string; role?: string }): Promise<{
    queue: Order[];
    completed: Order[];
  }> {
    const res = await fetch('/api/kitchen/queue', {
      headers: {
        'x-staff-id': staffHeaders.staffId || '',
        'x-staff-role': staffHeaders.role || 'kitchen'
      }
    });
    if (!res.ok) throw new Error('Gagal memuat antrean dapur');
    return res.json();
  },

  // Kitchen: update production status
  async updateKitchenStatus(params: {
    orderId: string;
    targetStatus: 'cooking' | 'ready' | 'served';
    staffId?: string;
    staffName?: string;
  }): Promise<{ success: boolean; order: Order }> {
    const res = await fetch('/api/kitchen/updateStatus', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-staff-role': 'kitchen',
        'x-staff-id': params.staffId || ''
      },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Gagal memperbarui status produksi');
    }
    return data;
  },

  // Admin: Overview
  async getAdminOverview(): Promise<{
    totalRevenue: number;
    totalTransactions: number;
    orderCount: number;
    pendingPaymentCount: number;
    cookingCount: number;
    readyCount: number;
    servedCount: number;
    tablesCount: number;
    productsCount: number;
  }> {
    const res = await fetch('/api/admin/overview', {
      headers: { 'x-staff-role': 'admin' }
    });
    return res.json();
  },

  // Admin: Tables
  async getTables(): Promise<TableItem[]> {
    const res = await fetch('/api/admin/tables');
    return res.json();
  },

  async adminTableAction(params: any): Promise<any> {
    const res = await fetch('/api/admin/tables', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-staff-role': 'admin'
      },
      body: JSON.stringify(params)
    });
    return res.json();
  },

  // Admin: Products
  async getProducts(): Promise<ProductItem[]> {
    const res = await fetch('/api/admin/products');
    return res.json();
  },

  async adminProductAction(params: any): Promise<any> {
    const res = await fetch('/api/admin/products', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-staff-role': 'admin'
      },
      body: JSON.stringify(params)
    });
    return res.json();
  },

  // Admin: Staff
  async getStaff(): Promise<StaffUser[]> {
    const res = await fetch('/api/admin/staff', {
      headers: { 'x-staff-role': 'admin' }
    });
    return res.json();
  },

  async adminStaffAction(params: any): Promise<any> {
    const res = await fetch('/api/admin/staff', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-staff-role': 'admin'
      },
      body: JSON.stringify(params)
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error || 'Gagal memproses data staf.');
    }
    return data;
  },

  // Admin: Transactions
  async getTransactions(): Promise<Order[]> {
    const res = await fetch('/api/admin/transactions', {
      headers: { 'x-staff-role': 'admin' }
    });
    return res.json();
  },

  // Admin: Audit Logs
  async getAuditLogs(): Promise<AuditLog[]> {
    const res = await fetch('/api/admin/audit-logs', {
      headers: { 'x-staff-role': 'admin' }
    });
    return res.json();
  },

  async getSupabaseStatus(): Promise<{
    configuredUrl: string;
    isConfigured: boolean;
    isUrlConfigured: boolean;
    isKeyConfigured: boolean;
    lastSyncedAt: string | null;
    lastError: string | null;
    totalOrders: number;
  }> {
    const res = await fetch('/api/admin/supabase-status');
    return res.json();
  },

  async syncSupabaseNow(supabaseUrl?: string): Promise<{
    success: boolean;
    configuredUrl: string;
    isConfigured: boolean;
    isUrlConfigured: boolean;
    isKeyConfigured: boolean;
    lastSyncedAt: string | null;
    lastError: string | null;
    totalOrders: number;
    error?: string;
  }> {
    const res = await fetch('/api/admin/supabase-sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ supabaseUrl })
    });
    return res.json();
  },

  // Run PRD 20 Test Suite
  async runTests(): Promise<{
    total: number;
    passed: number;
    failed: number;
    allPassed: boolean;
    results: TestCaseResult[];
  }> {
    const res = await fetch('/api/run-tests', {
      method: 'POST'
    });
    return res.json();
  }
};
