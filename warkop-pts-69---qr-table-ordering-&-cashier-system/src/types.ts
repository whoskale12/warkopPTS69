export type PaymentStatus = 'pending' | 'paid' | 'partial' | 'failed' | 'cancelled' | 'voided' | 'refunded';
export type FulfillmentStatus = 'held' | 'pending' | 'cooking' | 'ready' | 'served';
export type StaffRole = 'customer' | 'cashier' | 'kitchen' | 'admin' | 'owner';
export type PaymentMethod =
  | 'cash'
  | 'qris'
  | 'qris_static'
  | 'qris_dynamic'
  | 'ewallet'
  | 'bank_transfer'
  | 'edc_debit'
  | 'edc_credit'
  | 'deposit'
  | 'credit_ar';

export type PosOperationalMode = 'fnb' | 'retail_service';

export type SalesChannel =
  | 'dine_in'
  | 'take_away'
  | 'gofood'
  | 'grabfood'
  | 'shopeefood'
  | 'marketplace'
  | 'b2b_wholesale';

export interface PriceGroup {
  id: string;
  name: string;
  code: string;
  markupPercent: number; // positive for markup (e.g. +20% Ojol), negative for discount (e.g. -10% VIP)
  applicableChannels: SalesChannel[];
  isActive: boolean;
}

export interface ProductUnitUoM {
  unitName: 'PCS' | 'PACK' | 'DUS' | 'PORSI' | 'LAYANAN';
  conversionQty: number; // e.g., PCS = 1, PACK = 10, DUS = 40
  price: number; // IDR integer base price for this unit
  barcode?: string;
}

export interface WholesaleTier {
  minQty: number;
  maxQty?: number;
  unitPrice: number; // IDR integer per base unit when quantity >= minQty
  label: string;
}

export interface RecipeIngredientItem {
  ingredientId: string;
  ingredientName: string;
  qtyUsed: number;
  unit: string;
  costPerUnit: number;
}

export interface ProductBatchInfo {
  batchNo: string;
  expiryDate: string;
  stockQty: number;
  receivedAt: string;
}

export interface TableItem {
  id: string;
  number: string;
  name: string;
  qrToken: string;
  isActive: boolean;
  occupancyStatus?: 'available' | 'occupied' | 'served';
  occupiedSince?: string;
  capacity?: number;
  zone?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProductTopping {
  id: string;
  name: string;
  price: number; // IDR integer
  stockQty?: number;
  cogs?: number;
}

export interface ProductItem {
  id: string;
  sku?: string;
  barcode?: string;
  name: string;
  description?: string;
  categoryId: string;
  price: number; // IDR integer base price
  cogsAverage?: number; // Moving average HPP (IDR integer)
  stockQty?: number; // Base unit stock
  minStockAlert?: number;
  isFavorite?: boolean;
  itemType?: 'fnb' | 'retail' | 'service';
  trackingType?: 'none' | 'batch_fifo' | 'serial_number';
  units?: ProductUnitUoM[];
  wholesaleTiers?: WholesaleTier[];
  channelPrices?: Partial<Record<SalesChannel, number>>;
  recipe?: RecipeIngredientItem[];
  batches?: ProductBatchInfo[];
  serialNumbers?: string[];
  serviceCommissionPercent?: number;
  image?: string;
  isAvailable: boolean;
  toppings?: ProductTopping[];
  createdAt: string;
  updatedAt: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  isActive: boolean;
  sortOrder: number;
}

export interface OrderItem {
  productId: string;
  sku?: string;
  name: string;
  price: number; // Snapshot final unit price (IDR integer)
  basePrice?: number;
  cogsUnit?: number;
  quantity: number;
  unitName?: string; // PCS, PACK, DUS, PORSI
  conversionQty?: number;
  wholesaleTierApplied?: string;
  selectedToppings?: {
    id: string;
    name: string;
    price: number;
  }[];
  serviceStaffId?: string;
  serviceStaffName?: string;
  commissionAmount?: number;
  serialNumberUsed?: string;
  batchNoUsed?: string;
  subtotal: number;
  notes?: string;
}

export interface PaymentSplitEntry {
  id: string;
  method: PaymentMethod;
  amount: number; // Gross amount paid by customer
  mdrPercent: number; // e.g., 0.7% QRIS, 1.8% Credit Card
  mdrFee: number; // IDR integer fee
  netAmount: number; // amount - mdrFee
  referenceNo?: string;
  paidAt: string;
}

export interface B2BCommercialDoc {
  soNumber: string; // Sales Order: SO-YYYYMMDD-001
  doNumber: string; // Delivery Order / Surat Jalan: DO-YYYYMMDD-001
  invoiceNumber: string; // Invoice: INV-YYYYMMDD-001
  customerName: string;
  customerCompany?: string;
  customerPhone?: string;
  customerAddress?: string;
  dueDate: string;
  creditTermDays: number;
  totalAmount: number;
  paidAmount: number;
  remainingCredit: number; // Piutang
  installments: {
    id: string;
    amount: number;
    method: PaymentMethod;
    paidAt: string;
    receivedBy: string;
    note?: string;
  }[];
}

export interface Order {
  id: string;
  orderNumber: string; // PTS-YYYYMMDD-001 format in Asia/Jakarta
  posMode?: PosOperationalMode;
  salesChannel?: SalesChannel;
  priceGroupId?: string;
  priceGroupName?: string;
  customerId?: string;
  customerName?: string;
  customerPhone?: string;
  tableId: string;
  tableName: string;
  tableNumber: string;
  items: OrderItem[];
  subtotal: number;
  discountPercent?: number;
  discountNominal?: number;
  discountTotal?: number;
  taxPpnEnabled?: boolean;
  taxPpnAmount?: number; // 11%
  serviceChargeEnabled?: boolean;
  serviceChargeAmount?: number; // 5%
  roundingAmount?: number;
  total: number; // Grand Total IDR integer
  totalCogs?: number;
  mdrTotalFee?: number;
  netRevenue?: number;
  paymentStatus: PaymentStatus;
  fulfillmentStatus: FulfillmentStatus;
  paymentMethod?: PaymentMethod;
  paymentSplits?: PaymentSplitEntry[];
  b2bDoc?: B2BCommercialDoc;
  voidRefundInfo?: {
    type: 'void' | 'refund';
    reason: string;
    authorizedByPin: string;
    authorizedByName: string;
    timestamp: string;
  };
  parentOrderId?: string; // If created from Split Bill
  mergedFromOrderIds?: string[]; // If created from Merge Bill
  isOfflineSynced?: boolean;
  paidAt?: string;
  verifiedBy?: string;
  verifiedByName?: string;
  cookingStartedAt?: string;
  readyAt?: string;
  servedAt?: string;
  createdAt: string;
  updatedAt: string;
  idempotencyKey?: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  orderNumber: string;
  method: PaymentMethod;
  amount: number; // IDR integer
  mdrFee?: number;
  netAmount?: number;
  status: 'paid' | 'failed' | 'refunded';
  verifiedBy: string;
  verifiedByName: string;
  verifiedAt: string;
  createdAt: string;
}

export interface StoreReceiptSettings {
  storeName: string;
  branchName: string;
  address: string;
  phone: string;
  npwp: string;
  logoText: string;
  headerNote: string;
  footerNote: string;
  defaultPpnPercent: number;
  defaultServicePercent: number;
  printerPaperWidth: '58mm' | '80mm';
}

// ==========================================
// PILAR 2 & 3 ERP ENTITIES
// ==========================================

export interface RawIngredient {
  id: string;
  sku: string;
  name: string;
  type: 'raw' | 'semi_finished' | 'modifier';
  unit: 'gram' | 'ml' | 'pcs' | 'porsi';
  stockQty: number;
  minStockAlert: number;
  averageCost: number; // Moving Average COGS per unit
  warehouseId: string;
  batchNo?: string;
  expiryDate?: string;
  updatedAt: string;
}

export interface PurchaseOrder {
  id: string;
  poNumber: string;
  supplierName: string;
  warehouseId: string;
  status: 'draft' | 'approved' | 'partial_received' | 'completed';
  items: {
    targetId: string; // ingredientId or productId
    targetType: 'ingredient' | 'product';
    name: string;
    orderedQty: number;
    receivedQty: number;
    unit: string;
    buyPrice: number;
    subtotal: number;
    batchNo?: string;
    expiryDate?: string;
  }[];
  totalAmount: number;
  invoiceNumber?: string;
  approvedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface StockOpnameRecord {
  id: string;
  opnameNumber: string;
  warehouseId: string;
  reasonType: 'routine_opname' | 'adjustment' | 'waste_damaged';
  items: {
    targetId: string;
    targetType: 'ingredient' | 'product';
    name: string;
    systemQty: number;
    physicalQty: number;
    varianceQty: number;
    unitCost: number;
    varianceValue: number;
    note?: string;
  }[];
  performedBy: string;
  createdAt: string;
}

export interface CashierShift {
  id: string;
  shiftNumber: string;
  cashierId: string;
  cashierName: string;
  status: 'open' | 'closed';
  openingCash: number;
  cashInDrawer: {
    id: string;
    type: 'in' | 'out';
    amount: number;
    reason: string;
    timestamp: string;
  }[];
  expectedSystemCash: number; // Hidden during Blind Cash Count!
  blindActualCashInput?: number;
  cashVariance?: number;
  nonCashTotal?: number;
  openedAt: string;
  closedAt?: string;
}

export interface CustomerCrmProfile {
  id: string;
  name: string;
  phone: string;
  email?: string;
  tier: 'Reguler' | 'Silver' | 'Gold' | 'VIP';
  points: number;
  depositBalance: number;
  totalSpent: number;
  visitCount: number;
  isFavorite: boolean;
  lastVisitAt: string;
}

export interface ServiceReservation {
  id: string;
  bookingCode: string;
  customerName: string;
  customerPhone: string;
  serviceName: string;
  staffId: string;
  staffName: string;
  scheduledAt: string;
  status: 'booked' | 'in_progress' | 'completed' | 'cancelled';
  treatmentNotes: string;
  createdAt: string;
}

export interface StaffUser {
  id: string;
  displayName: string;
  email?: string;
  pin: string; // 4 or 6 digit PIN
  role: StaffRole;
  isActive: boolean;
  baseSalary?: number;
  allowance?: number;
  commissionEarned?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StaffAttendanceRecord {
  id: string;
  staffId: string;
  staffName: string;
  role: string;
  checkInTime: string;
  checkOutTime?: string;
  gpsCoords: string;
  photoStatus: string;
  shiftNote?: string;
}

export interface AccountCoA {
  code: string;
  name: string;
  category: 'Asset' | 'Liability' | 'Equity' | 'Revenue' | 'COGS' | 'Expense';
  balance: number; // IDR integer
}

export interface JournalEntry {
  id: string;
  journalNumber: string;
  referenceId: string;
  description: string;
  lines: {
    accountCode: string;
    accountName: string;
    debit: number;
    credit: number;
  }[];
  timestamp: string;
}

export interface AuditLog {
  id: string;
  action: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  targetType: 'order' | 'payment' | 'table' | 'product' | 'category' | 'staff' | 'system' | 'inventory' | 'shift' | 'accounting';
  targetId: string;
  details: Record<string, any>;
  timestamp: string;
}

export interface TestCaseResult {
  id: number;
  title: string;
  description: string;
  status: 'passed' | 'failed' | 'pending';
  expected: string;
  actual: string;
  details?: string;
  durationMs?: number;
}
