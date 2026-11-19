import {
  TableItem,
  ProductItem,
  CategoryItem,
  Order,
  PaymentRecord,
  StaffUser,
  AuditLog,
  PriceGroup,
  StoreReceiptSettings,
  RawIngredient,
  PurchaseOrder,
  StockOpnameRecord,
  CashierShift,
  CustomerCrmProfile,
  ServiceReservation,
  StaffAttendanceRecord,
  AccountCoA,
  JournalEntry
} from '../types.js';

export function getJakartaDate(): { dateStr: string; fullIso: string; displayTime: string } {
  const now = new Date();
  
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const dateStr = formatter.format(now).replace(/-/g, '');

  const timeFormatter = new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  });

  const fullIso = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(now).replace(' ', 'T') + '+07:00';

  return {
    dateStr,
    fullIso,
    displayTime: timeFormatter.format(now) + ' WIB'
  };
}

class WarkopDatabase {
  public tables: Map<string, TableItem> = new Map();
  public categories: Map<string, CategoryItem> = new Map();
  public products: Map<string, ProductItem> = new Map();
  public orders: Map<string, Order> = new Map();
  public payments: Map<string, PaymentRecord> = new Map();
  public staff: Map<string, StaffUser> = new Map();
  public priceGroups: Map<string, PriceGroup> = new Map();
  public ingredients: Map<string, RawIngredient> = new Map();
  public purchaseOrders: Map<string, PurchaseOrder> = new Map();
  public stockOpnames: Map<string, StockOpnameRecord> = new Map();
  public shifts: Map<string, CashierShift> = new Map();
  public customers: Map<string, CustomerCrmProfile> = new Map();
  public reservations: Map<string, ServiceReservation> = new Map();
  public attendances: StaffAttendanceRecord[] = [];
  public accountsCoA: Map<string, AccountCoA> = new Map();
  public journalEntries: JournalEntry[] = [];
  public auditLogs: AuditLog[] = [];
  public idempotencyRecords: Map<string, string> = new Map();
  private dailyCounters: Map<string, number> = new Map();
  private docCounters: Map<string, number> = new Map();

  public receiptSettings: StoreReceiptSettings = {
    storeName: 'WARKOP PTS 69',
    branchName: 'Cabang Pusat — Jakarta',
    address: 'Jl. Pahlawan Revolusi No. 69, Jakarta Timur',
    phone: '0812-8869-0069',
    npwp: '09.234.567.8-009.000',
    logoText: 'PTS 69',
    headerNote: 'Kopi Tubruk, Mie Dok-Dok & Ritel Kopi Nusantara',
    footerNote: 'Terima kasih telah berkunjung! Wifi: WarkopPTS69 / Pass: kopi69mantap',
    defaultPpnPercent: 11,
    defaultServicePercent: 5,
    printerPaperWidth: '80mm'
  };

  constructor() {
    this.seedInitialData();
  }

  private seedInitialData() {
    const nowIso = getJakartaDate().fullIso;

    // 1. Tables with visual floor metadata
    const initialTables: TableItem[] = [
      { id: 'tbl_01', number: '01', name: 'Meja 01 (Indoor)', qrToken: 'pts_tok_tbl01_a9f3b2', isActive: true, occupancyStatus: 'available', capacity: 4, zone: 'Indoor AC', createdAt: nowIso, updatedAt: nowIso },
      { id: 'tbl_02', number: '02', name: 'Meja 02 (Indoor)', qrToken: 'pts_tok_tbl02_c7d8e1', isActive: true, occupancyStatus: 'available', capacity: 4, zone: 'Indoor AC', createdAt: nowIso, updatedAt: nowIso },
      { id: 'tbl_03', number: '03', name: 'Meja 03 (Smoking Area)', qrToken: 'pts_tok_tbl03_k4m9x0', isActive: true, occupancyStatus: 'available', capacity: 6, zone: 'Smoking Deck', createdAt: nowIso, updatedAt: nowIso },
      { id: 'tbl_04', number: '04', name: 'Meja 04 (Outdoor)', qrToken: 'pts_tok_tbl04_w2q5v8', isActive: true, occupancyStatus: 'available', capacity: 4, zone: 'Outdoor Teras', createdAt: nowIso, updatedAt: nowIso },
      { id: 'tbl_05', number: '05', name: 'Meja 05 (Outdoor VIP)', qrToken: 'pts_tok_tbl05_z1y7t3', isActive: true, occupancyStatus: 'available', capacity: 8, zone: 'Outdoor VIP', createdAt: nowIso, updatedAt: nowIso },
    ];
    for (const t of initialTables) {
      this.tables.set(t.id, t);
    }

    // 2. Price Groups (Multi-Channel & Special Pricing)
    const initialPriceGroups: PriceGroup[] = [
      { id: 'pg_reguler', name: 'Harga Reguler (Dine-In / Take Away)', code: 'REG', markupPercent: 0, applicableChannels: ['dine_in', 'take_away'], isActive: true },
      { id: 'pg_ojol', name: 'Harga Ojek Online (+20% Komisi Platform)', code: 'OJOL', markupPercent: 20, applicableChannels: ['gofood', 'grabfood', 'shopeefood'], isActive: true },
      { id: 'pg_vip', name: 'Member VIP Loyalty (-10%)', code: 'VIP', markupPercent: -10, applicableChannels: ['dine_in', 'take_away', 'marketplace'], isActive: true },
      { id: 'pg_b2b', name: 'Mitra B2B / Reseller (-15%)', code: 'B2B', markupPercent: -15, applicableChannels: ['b2b_wholesale', 'marketplace'], isActive: true },
    ];
    for (const pg of initialPriceGroups) {
      this.priceGroups.set(pg.id, pg);
    }

    // 3. Categories
    const initialCategories: CategoryItem[] = [
      { id: 'cat_kopi', name: 'Kopi & Minuman', isActive: true, sortOrder: 1 },
      { id: 'cat_makanan', name: 'Makanan & Mie PTS', isActive: true, sortOrder: 2 },
      { id: 'cat_cemilan', name: 'Cemilan & Roti', isActive: true, sortOrder: 3 },
    ];
    for (const c of initialCategories) {
      this.categories.set(c.id, c);
    }

    // 4. Raw & Semi-Finished Ingredients (Starts Empty for Fresh Launch)
    const initialIngredients: RawIngredient[] = [];
    for (const ing of initialIngredients) {
      this.ingredients.set(ing.id, ing);
    }

    // 5. Products (Starts Empty for Fresh Launch - Admin adds real menu items)
    const initialProducts: ProductItem[] = [];
    for (const p of initialProducts) {
      this.products.set(p.id, p);
    }

    // 6. Staff Users (4-Digit PINs for Production Use)
    const initialStaff: StaffUser[] = [
      { id: 'usr_admin', displayName: 'Bang Dimas (Owner/SPV)', email: 'owner@warkoppts69.id', pin: '1234', role: 'admin', isActive: true, baseSalary: 5500000, allowance: 1000000, commissionEarned: 0, createdAt: nowIso, updatedAt: nowIso },
      { id: 'usr_cashier', displayName: 'Siti Rahma (Kasir)', email: 'kasir@warkoppts69.id', pin: '2222', role: 'cashier', isActive: true, baseSalary: 3800000, allowance: 500000, commissionEarned: 0, createdAt: nowIso, updatedAt: nowIso },
      { id: 'usr_kitchen', displayName: 'Kang Ujang (Barista/Dapur)', email: 'dapur@warkoppts69.id', pin: '3333', role: 'kitchen', isActive: true, baseSalary: 4000000, allowance: 600000, commissionEarned: 0, createdAt: nowIso, updatedAt: nowIso }
    ];
    for (const s of initialStaff) {
      this.staff.set(s.id, s);
    }

    // 7. Chart of Accounts (CoA) & Initial Balances (All 0 for Fresh Launch)
    const initialCoA: AccountCoA[] = [
      { code: '1-1100', name: 'Kas Laci Kasir (Cash on Hand)', category: 'Asset', balance: 0 },
      { code: '1-1200', name: 'Bank / Settlement QRIS & EDC', category: 'Asset', balance: 0 },
      { code: '1-1300', name: 'Piutang Usaha (Accounts Receivable B2B)', category: 'Asset', balance: 0 },
      { code: '1-1400', name: 'Persediaan Bahan Baku & Barang Dagang', category: 'Asset', balance: 0 },
      { code: '2-1100', name: 'Utang Dagang Supplier (Accounts Payable)', category: 'Liability', balance: 0 },
      { code: '2-1200', name: 'Utang Pajak PPN Keluaran (11%)', category: 'Liability', balance: 0 },
      { code: '2-1300', name: 'Titipan Service Charge Karyawan (5%)', category: 'Liability', balance: 0 },
      { code: '2-1400', name: 'Deposit Pelanggan (Customer Liability)', category: 'Liability', balance: 0 },
      { code: '3-1000', name: 'Modal Pemilik Warkop PTS 69', category: 'Equity', balance: 0 },
      { code: '4-1000', name: 'Pendapatan Penjualan F&B', category: 'Revenue', balance: 0 },
      { code: '4-2000', name: 'Potongan / Diskon Penjualan', category: 'Revenue', balance: 0 },
      { code: '5-1000', name: 'Harga Pokok Penjualan (HPP / COGS)', category: 'COGS', balance: 0 },
      { code: '6-1100', name: 'Beban Potongan MDR Payment Gateway/EDC', category: 'Expense', balance: 0 },
      { code: '6-1200', name: 'Beban Komisi Penjualan Staf', category: 'Expense', balance: 0 },
      { code: '6-1300', name: 'Beban Operasional Harian (Listrik/Air/Lainnya)', category: 'Expense', balance: 0 },
    ];
    for (const acc of initialCoA) {
      this.accountsCoA.set(acc.code, acc);
    }
  }

  // Atomic daily sequential order number generator: PTS-YYYYMMDD-001
  public generateOrderNumber(): string {
    const { dateStr } = getJakartaDate();
    const prefix = `PTS-${dateStr}-`;
    let maxExisting = this.dailyCounters.get(dateStr) || 0;
    const usedNumbers = new Set<string>();

    for (const ord of this.orders.values()) {
      if (ord.orderNumber) {
        usedNumbers.add(ord.orderNumber);
        if (ord.orderNumber.startsWith(prefix)) {
          const tail = parseInt(ord.orderNumber.slice(prefix.length), 10);
          if (!isNaN(tail) && tail > maxExisting) {
            maxExisting = tail;
          }
        }
      }
    }

    let nextSeq = maxExisting + 1;
    let candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
    while (usedNumbers.has(candidate)) {
      nextSeq++;
      candidate = `${prefix}${String(nextSeq).padStart(3, '0')}`;
    }

    this.dailyCounters.set(dateStr, nextSeq);
    return candidate;
  }

  public generateDocNumber(prefix: 'SO' | 'DO' | 'INV' | 'JRN' | 'PO' | 'OPN'): string {
    const { dateStr } = getJakartaDate();
    const key = `${prefix}-${dateStr}`;
    const seq = (this.docCounters.get(key) || 0) + 1;
    this.docCounters.set(key, seq);
    return `${prefix}-${dateStr}-${String(seq).padStart(3, '0')}`;
  }

  // Auto-post Accounting Journal Entry and update Chart of Accounts balances
  public postJournalEntry(
    referenceId: string,
    description: string,
    lines: { accountCode: string; debit: number; credit: number }[]
  ): JournalEntry {
    const formattedLines = lines.map(l => {
      const acc = this.accountsCoA.get(l.accountCode);
      if (acc) {
        if (acc.category === 'Asset' || acc.category === 'COGS' || acc.category === 'Expense') {
          acc.balance += l.debit - l.credit;
        } else {
          acc.balance += l.credit - l.debit;
        }
      }
      return {
        accountCode: l.accountCode,
        accountName: acc?.name || l.accountCode,
        debit: Math.round(l.debit),
        credit: Math.round(l.credit)
      };
    });

    const entry: JournalEntry = {
      id: `jrn_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      journalNumber: this.generateDocNumber('JRN'),
      referenceId,
      description,
      lines: formattedLines,
      timestamp: getJakartaDate().fullIso
    };
    this.journalEntries.unshift(entry);
    return entry;
  }

  // Deduct stock & BOM ingredients automatically when order is paid
  public deductOrderInventory(order: Order): number {
    let totalOrderCogs = 0;

    for (const item of order.items) {
      const product = this.products.get(item.productId);
      if (!product) continue;

      const convQty = item.conversionQty || 1;
      const baseUnitsDeducted = item.quantity * convQty;

      // Deduct product stock
      if (typeof product.stockQty === 'number') {
        product.stockQty = Math.max(0, product.stockQty - baseUnitsDeducted);
      }

      // Deduct FIFO batch if applicable
      if (product.trackingType === 'batch_fifo' && product.batches && product.batches.length > 0) {
        let remaining = baseUnitsDeducted;
        for (const batch of product.batches) {
          if (batch.stockQty > 0 && remaining > 0) {
            const take = Math.min(batch.stockQty, remaining);
            batch.stockQty -= take;
            remaining -= take;
            if (!item.batchNoUsed) item.batchNoUsed = batch.batchNo;
          }
        }
      }

      // Deduct Serial Number if applicable
      if (product.trackingType === 'serial_number' && product.serialNumbers && product.serialNumbers.length > 0) {
        if (!item.serialNumberUsed) {
          item.serialNumberUsed = product.serialNumbers.shift();
        }
      }

      // Deduct Recipe BOM ingredients
      let unitRecipeCogs = product.cogsAverage || Math.round(product.price * 0.4);
      if (product.recipe && product.recipe.length > 0) {
        let calculatedBomCost = 0;
        for (const r of product.recipe) {
          const ing = this.ingredients.get(r.ingredientId);
          if (ing) {
            const totalIngUsed = r.qtyUsed * baseUnitsDeducted;
            ing.stockQty = Math.max(0, ing.stockQty - totalIngUsed);
            calculatedBomCost += r.qtyUsed * ing.averageCost;
          } else {
            calculatedBomCost += r.qtyUsed * r.costPerUnit;
          }
        }
        unitRecipeCogs = calculatedBomCost;
      }

      const lineCogs = unitRecipeCogs * baseUnitsDeducted;
      item.cogsUnit = unitRecipeCogs;
      totalOrderCogs += lineCogs;

      // Staff commission calculation if serviceStaffId is assigned
      if (item.serviceStaffId) {
        const staffMember = this.staff.get(item.serviceStaffId);
        const commPct = product.serviceCommissionPercent || 10;
        const commAmt = Math.round((item.subtotal * commPct) / 100);
        item.commissionAmount = commAmt;
        if (staffMember) {
          staffMember.commissionEarned = (staffMember.commissionEarned || 0) + commAmt;
        }
      }
    }

    order.totalCogs = totalOrderCogs;
    return totalOrderCogs;
  }

  public recordAuditLog(
    action: string,
    actorId: string,
    actorName: string,
    actorRole: string,
    targetType: AuditLog['targetType'],
    targetId: string,
    details: Record<string, any>
  ): void {
    const log: AuditLog = {
      id: `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      action,
      actorId,
      actorName,
      actorRole,
      targetType,
      targetId,
      details,
      timestamp: getJakartaDate().fullIso
    };
    this.auditLogs.unshift(log);
    if (this.auditLogs.length > 500) {
      this.auditLogs.pop();
    }
  }

  public findTableByQrToken(token: string): TableItem | undefined {
    for (const tbl of this.tables.values()) {
      if (tbl.qrToken === token) {
        return tbl;
      }
    }
    return undefined;
  }
}

export const db = new WarkopDatabase();
