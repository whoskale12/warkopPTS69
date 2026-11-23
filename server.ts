import 'dotenv/config';

import express, { Request, Response, NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { db, getJakartaDate } from './src/server/db.js';
import { runPrdTestSuite } from './src/server/testRunner.js';
import { requireAuth, AuthRequest } from './src/middleware/auth.js';
import {
  persistOrderToPostgres,
  persistProductToPostgres,
  deleteProductFromPostgres,
  persistTableToPostgres,
  persistAuditLogToPostgres,
  hydrateAndSyncDatabase,
  getSupabaseSyncState,
  setExternalSupabaseUrl
} from './src/db/users.js';
import {
  Order,
  OrderItem,
  PaymentRecord,
  PaymentMethod,
  PaymentSplitEntry,
  SalesChannel,
  PosOperationalMode
} from './src/types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MDR_RATES: Record<PaymentMethod, number> = {
  cash: 0,
  qris: 0.7,
  qris_static: 0.7,
  qris_dynamic: 0.7,
  ewallet: 1.5,
  bank_transfer: 0,
  edc_debit: 0.15,
  edc_credit: 1.8,
  deposit: 0,
  credit_ar: 0
};

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const cors = () => {
    return (req: Request, res: Response, next: NextFunction) => {
      const origin = req.headers.origin;

      // Izinkan request tanpa origin (curl, mobile native, dll.)
      if (!origin) {
        next();
        return;
      }

      // Origin lokal & Vercel yang diizinkan secara eksplisit
      const allowedLocalOrigins = [
        'capacitor://localhost',
        'http://localhost',
        'https://localhost',
        'http://localhost:5173',
        'http://localhost:3000',
        'https://warkoppts69-7a766fl4v-kale23.vercel.app'
      ];

      // Validasi origin: lokal/Vercel eksplisit atau semua subdomain *.vercel.app
      const isAllowed =
        allowedLocalOrigins.includes(origin) ||
        origin.endsWith('.vercel.app');

      if (isAllowed) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, x-staff-role, x-staff-id');
      }

      if (req.method === 'OPTIONS') {
        return res.sendStatus(204);
      }

      next();
    };
  };

  app.use(cors());
  app.options('*', cors());

  app.use(express.json({ limit: '5mb' }));

  // Lazy one-time hydration between in-memory POS cache and Cloud SQL PostgreSQL on first API request
  let isDbHydrated = false;
  app.use('/api', async (_req: Request, _res: Response, next: NextFunction) => {
    if (!isDbHydrated) {
      isDbHydrated = true;
      await hydrateAndSyncDatabase(db);
    }
    next();
  });

  const requireStaffRole = (allowedRoles: string[]) => {
    return (req: Request, res: Response, next: NextFunction) => {
      const staffId = req.headers['x-staff-id'] as string;
      const role = req.headers['x-staff-role'] as string;

      if (staffId && db.staff.has(staffId)) {
        const staff = db.staff.get(staffId)!;
        if (!staff.isActive) {
          return res.status(403).json({ error: 'Akun staf tidak aktif.' });
        }
        if (allowedRoles.includes(staff.role) || staff.role === 'owner' || staff.role === 'admin') {
          return next();
        }
      }

      if (role && (allowedRoles.includes(role) || role === 'owner' || role === 'admin')) {
        return next();
      }

      return res.status(403).json({
        error: 'Akses ditolak: Kewenangan tidak mencukupi untuk tindakan ini.'
      });
    };
  };

  // ==========================================
  // 1. PUBLIC CUSTOMER & HEALTH API
  // ==========================================

  app.get('/api/health', (_req: Request, res: Response) => {
    const time = getJakartaDate();
    res.json({
      status: 'ok',
      service: 'Warkop PTS 69 POS & ERP Backend',
      timezone: 'Asia/Jakarta (WIB)',
      time: time.displayTime,
      iso: time.fullIso
    });
  });

  app.post('/api/validateTableQr', (req: Request, res: Response) => {
    const { token } = req.body;
    if (!token || typeof token !== 'string') {
      return res.status(400).json({ valid: false, error: 'Token QR tidak valid.' });
    }

    const table = db.findTableByQrToken(token.trim());
    if (!table) {
      return res.status(404).json({ valid: false, error: 'QR Code meja tidak dikenali atau telah kedaluwarsa.' });
    }

    if (!table.isActive) {
      return res.status(400).json({ valid: false, error: 'Meja ini saat ini sedang dinonaktifkan atau dalam perawatan.' });
    }

    res.json({
      valid: true,
      table: {
        id: table.id,
        number: table.number,
        name: table.name,
        qrToken: table.qrToken
      }
    });
  });

  app.get('/api/menu', (_req: Request, res: Response) => {
    const categories = Array.from(db.categories.values())
      .filter(c => c.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder);

    const products = Array.from(db.products.values());

    res.json({
      categories,
      products
    });
  });

  // Core QR Customer submitCheckout (PRD Section 3.4 & 10)
  app.post('/api/submitCheckout', (req: Request, res: Response) => {
    try {
      const { qrToken, customerName, items, idempotencyKey } = req.body;
      const cleanCustomerName = customerName ? String(customerName).trim().slice(0, 60) : undefined;

      if (!qrToken || typeof qrToken !== 'string') {
        return res.status(400).json({ error: 'Token meja QR wajib disertakan.' });
      }

      const table = db.findTableByQrToken(qrToken.trim());
      if (!table) {
        return res.status(404).json({ error: 'QR Code meja tidak valid.' });
      }

      if (!table.isActive) {
        return res.status(400).json({ error: 'Meja ini sedang tidak aktif dan tidak dapat menerima pesanan.' });
      }

      if (idempotencyKey && typeof idempotencyKey === 'string') {
        if (db.idempotencyRecords.has(idempotencyKey)) {
          const existingOrderId = db.idempotencyRecords.get(idempotencyKey)!;
          const existingOrder = db.orders.get(existingOrderId);
          if (existingOrder) {
            return res.json({
              success: true,
              isDuplicate: true,
              order: {
                id: existingOrder.id,
                orderNumber: existingOrder.orderNumber,
                customerName: existingOrder.customerName,
                total: existingOrder.total,
                tableName: existingOrder.tableName,
                tableNumber: existingOrder.tableNumber,
                createdAt: existingOrder.createdAt
              }
            });
          }
        }
      }

      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Keranjang belanja tidak boleh kosong.' });
      }

      const validatedOrderItems: OrderItem[] = [];
      let calculatedTotal = 0;

      for (const item of items) {
        if (!item.productId || typeof item.productId !== 'string') {
          return res.status(400).json({ error: 'Produk ID tidak valid.' });
        }

        const product = db.products.get(item.productId);
        if (!product) {
          return res.status(400).json({ error: `Produk dengan ID ${item.productId} tidak ditemukan.` });
        }

        if (!product.isAvailable) {
          return res.status(400).json({ error: `Maaf, produk "${product.name}" sedang habis / tidak tersedia.` });
        }

        const quantity = Number(item.quantity);
        if (!Number.isInteger(quantity) || quantity <= 0) {
          return res.status(400).json({ error: `Jumlah pesanan untuk "${product.name}" harus berupa angka bulat positif.` });
        }

        let toppingTotal = 0;
        const validSelectedToppings: { id: string; name: string; price: number }[] = [];

        if (Array.isArray(item.selectedToppings) && product.toppings) {
          for (const topId of item.selectedToppings) {
            const foundTop = product.toppings.find(t => t.id === topId);
            if (foundTop) {
              toppingTotal += foundTop.price;
              validSelectedToppings.push({
                id: foundTop.id,
                name: foundTop.name,
                price: foundTop.price
              });
            }
          }
        }

        const unitPrice = product.price + toppingTotal;
        const subtotal = unitPrice * quantity;
        calculatedTotal += subtotal;

        validatedOrderItems.push({
          productId: product.id,
          sku: product.sku,
          name: product.name,
          price: unitPrice,
          basePrice: product.price,
          quantity,
          unitName: 'PORSI',
          conversionQty: 1,
          selectedToppings: validSelectedToppings,
          subtotal,
          notes: item.notes ? String(item.notes).slice(0, 100) : undefined
        });
      }

      const orderNumber = db.generateOrderNumber();
      const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const nowJakarta = getJakartaDate().fullIso;

      const newOrder: Order = {
        id: orderId,
        orderNumber,
        posMode: 'fnb',
        salesChannel: 'dine_in',
        priceGroupId: 'pg_reguler',
        priceGroupName: 'Harga Reguler',
        customerName: cleanCustomerName,
        tableId: table.id,
        tableName: table.name,
        tableNumber: table.number,
        items: validatedOrderItems,
        subtotal: calculatedTotal,
        total: calculatedTotal,
        paymentStatus: 'pending',
        fulfillmentStatus: 'pending',
        createdAt: nowJakarta,
        updatedAt: nowJakarta,
        idempotencyKey: idempotencyKey || undefined
      };

      db.orders.set(newOrder.id, newOrder);
      table.occupancyStatus = 'occupied';
      table.occupiedSince = table.occupiedSince || nowJakarta;

      if (idempotencyKey) {
        db.idempotencyRecords.set(idempotencyKey, newOrder.id);
      }

      db.recordAuditLog(
        'ORDER_CREATED',
        'customer_session',
        cleanCustomerName ? `${cleanCustomerName} (${table.name})` : `Pelanggan ${table.name}`,
        'customer',
        'order',
        newOrder.id,
        {
          orderNumber: newOrder.orderNumber,
          customerName: cleanCustomerName,
          tableNumber: table.number,
          total: calculatedTotal,
          itemCount: validatedOrderItems.length
        }
      );

      persistOrderToPostgres(newOrder).catch(err => console.error('Postgres sync order error:', err));
      persistTableToPostgres(table).catch(err => console.error('Postgres sync table error:', err));
      if (db.auditLogs[0]) {
        persistAuditLogToPostgres(db.auditLogs[0]).catch(() => {});
      }

      res.status(201).json({
        success: true,
        order: {
          id: newOrder.id,
          orderNumber: newOrder.orderNumber,
          customerName: newOrder.customerName,
          total: newOrder.total,
          tableName: table.name,
          tableNumber: table.number,
          createdAt: newOrder.createdAt
        }
      });
    } catch (err: any) {
      console.error('Checkout error:', err);
      res.status(500).json({ error: 'Terjadi kesalahan sistem saat memproses checkout.' });
    }
  });

  app.get('/api/orders/:orderId', (req: Request, res: Response) => {
    const { orderId } = req.params;
    const order = db.orders.get(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    res.json({
      id: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      total: order.total,
      tableName: order.tableName,
      tableNumber: order.tableNumber,
      paymentStatus: order.paymentStatus,
      fulfillmentStatus: order.fulfillmentStatus,
      createdAt: order.createdAt,
      paidAt: order.paidAt
    });
  });

  // ==========================================
  // 2. STAFF AUTHENTICATION
  // ==========================================

  app.post('/api/staff/login', (req: Request, res: Response) => {
    const { pin } = req.body;
    if (!pin) {
      return res.status(400).json({ error: 'PIN staf wajib diisi.' });
    }
    const normalizedPin = String(pin).replace(/\D/g, '').slice(0, 4);

    for (const s of db.staff.values()) {
      if (s.pin === normalizedPin) {
        if (!s.isActive) {
          return res.status(403).json({ error: 'Akun staf ini dinonaktifkan. Hubungi admin/owner.' });
        }

        db.recordAuditLog('STAFF_LOGIN', s.id, s.displayName, s.role, 'staff', s.id, {
          time: getJakartaDate().displayTime
        });

        return res.json({
          success: true,
          token: `token_${s.id}_${Date.now()}`,
          staff: {
            id: s.id,
            displayName: s.displayName,
            role: s.role,
            email: s.email
          }
        });
      }
    }

    res.status(401).json({ error: 'PIN tidak sesuai. Silakan coba kembali.' });
  });

  app.get('/api/staff/quick-list', (_req: Request, res: Response) => {
    const staffList = Array.from(db.staff.values())
      .filter(s => s.isActive)
      .map(s => ({
        id: s.id,
        displayName: s.displayName,
        role: s.role,
        pin: s.pin
      }));
    res.json(staffList);
  });

  // Cloud SQL & Firebase Auth Sync Route
  app.post('/api/auth/sync', requireAuth as any, (req: AuthRequest, res: Response) => {
    const decoded = req.user;
    if (!decoded) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const requestedRole = req.body?.requestedRole || 'admin';
    const validRole = ['cashier', 'kitchen', 'admin', 'owner'].includes(requestedRole)
      ? requestedRole
      : 'admin';

    const staffId = `usr_${decoded.uid.slice(0, 10)}`;
    const now = getJakartaDate().fullIso;
    const staffObj = {
      id: staffId,
      displayName: decoded.name || decoded.email?.split('@')[0] || 'Staf Cloud Auth',
      email: decoded.email || 'staff@warkoppts69.id',
      pin: '1234',
      role: validRole as any,
      isActive: true,
      createdAt: now,
      updatedAt: now
    };
    db.staff.set(staffId, staffObj);

    res.json({
      success: true,
      staff: {
        id: staffObj.id,
        displayName: staffObj.displayName,
        role: staffObj.role,
        email: staffObj.email
      }
    });
  });

  // ==========================================
  // 3. PILAR 1: OMNICHANNEL DUAL-MODE POS & BILL ENGINE
  // ==========================================

  // Bootstrap endpoint for Offline-First Local Cache
  app.get('/api/pos/bootstrap', (_req: Request, res: Response) => {
    const activeShift = Array.from(db.shifts.values()).find(s => s.status === 'open') || null;
    res.json({
      categories: Array.from(db.categories.values()).sort((a, b) => a.sortOrder - b.sortOrder),
      products: Array.from(db.products.values()),
      priceGroups: Array.from(db.priceGroups.values()),
      tables: Array.from(db.tables.values()),
      staff: Array.from(db.staff.values()).filter(s => s.isActive),
      receiptSettings: db.receiptSettings,
      activeShift,
      serverTime: getJakartaDate()
    });
  });

  // Helper to process a full POS checkout (used by both live POS and Offline Sync Outbox)
  function processPosOrder(payload: any): Order {
    const {
      idempotencyKey,
      posMode = 'fnb',
      salesChannel = 'dine_in',
      priceGroupId = 'pg_reguler',
      tableId = 'tbl_01',
      customerId,
      customerName,
      customerPhone,
      items = [],
      discountPercent = 0,
      discountNominal = 0,
      taxPpnEnabled = false,
      serviceChargeEnabled = false,
      actionType = 'pay_now', // 'hold' | 'fire_kitchen' | 'pay_now' | 'b2b_credit'
      paymentSplits = [],
      b2bConfig,
      cashierId = 'usr_cashier',
      cashierName = 'Siti Rahma (Kasir)',
      isOfflineSynced = false
    } = payload;

    if (idempotencyKey && db.idempotencyRecords.has(idempotencyKey)) {
      const existingId = db.idempotencyRecords.get(idempotencyKey)!;
      const existingOrder = db.orders.get(existingId);
      if (existingOrder) return existingOrder;
    }

    const priceGroup = db.priceGroups.get(priceGroupId) || db.priceGroups.get('pg_reguler')!;
    const table = db.tables.get(tableId) || db.tables.get('tbl_01')!;
    const nowJakarta = getJakartaDate().fullIso;

    let subtotal = 0;
    const processedItems: OrderItem[] = [];

    for (const rawItem of items) {
      const product = db.products.get(rawItem.productId);
      if (!product) {
        throw new Error(`Produk ${rawItem.productId} tidak ditemukan.`);
      }
      const quantity = Math.max(1, parseInt(String(rawItem.quantity), 10) || 1);

      // 1. Resolve Unit of Measure (Multi-UoM)
      const selectedUnitName = rawItem.unitName || (product.units?.[0]?.unitName ?? 'PCS');
      const foundUoM = product.units?.find(u => u.unitName === selectedUnitName);
      const conversionQty = foundUoM ? foundUoM.conversionQty : 1;
      const totalBaseQty = quantity * conversionQty;

      // 2. Resolve Wholesale Tier Pricing (Harga Grosir Bertingkat Otomatis)
      let baseUnitPrice = foundUoM ? foundUoM.price : product.price * conversionQty;
      let wholesaleTierApplied: string | undefined = undefined;

      if (product.wholesaleTiers && product.wholesaleTiers.length > 0) {
        const matchedTier = [...product.wholesaleTiers]
          .sort((a, b) => b.minQty - a.minQty)
          .find(t => totalBaseQty >= t.minQty);
        if (matchedTier && matchedTier.minQty > 1) {
          baseUnitPrice = matchedTier.unitPrice * conversionQty;
          wholesaleTierApplied = matchedTier.label;
        }
      }

      // 3. Apply Price Group / Sales Channel Markup or Discount
      const markupFactor = 1 + (priceGroup.markupPercent || 0) / 100;
      const channelAdjustedUnitPrice = Math.round(baseUnitPrice * markupFactor);

      // 4. Add Toppings / Modifiers
      let toppingSum = 0;
      const selectedToppings: { id: string; name: string; price: number }[] = [];
      if (Array.isArray(rawItem.selectedToppings) && product.toppings) {
        for (const top of rawItem.selectedToppings) {
          const topId = typeof top === 'string' ? top : top.id;
          const officialTop = product.toppings.find(t => t.id === topId);
          if (officialTop) {
            toppingSum += officialTop.price;
            selectedToppings.push({
              id: officialTop.id,
              name: officialTop.name,
              price: officialTop.price
            });
          }
        }
      }

      const finalUnitPrice = channelAdjustedUnitPrice + toppingSum;
      const lineSubtotal = finalUnitPrice * quantity;
      subtotal += lineSubtotal;

      const staffObj = rawItem.serviceStaffId ? db.staff.get(rawItem.serviceStaffId) : undefined;

      processedItems.push({
        productId: product.id,
        sku: product.sku,
        name: product.name,
        price: finalUnitPrice,
        basePrice: product.price,
        quantity,
        unitName: selectedUnitName,
        conversionQty,
        wholesaleTierApplied,
        selectedToppings,
        serviceStaffId: staffObj?.id || rawItem.serviceStaffId,
        serviceStaffName: staffObj?.displayName || rawItem.serviceStaffName,
        serialNumberUsed: rawItem.serialNumberUsed,
        subtotal: lineSubtotal,
        notes: rawItem.notes
      });
    }

    // 5. Tiered Discount (% + Nominal)
    const pctDisc = Math.max(0, Math.min(100, Number(discountPercent) || 0));
    const discFromPct = Math.round((subtotal * pctDisc) / 100);
    const nomDisc = Math.max(0, Math.round(Number(discountNominal) || 0));
    const discountTotal = Math.min(subtotal, discFromPct + nomDisc);

    const afterDiscount = Math.max(0, subtotal - discountTotal);

    // 6. Service Charge (5%) & Tax PPN (11%)
    const serviceChargeAmount = serviceChargeEnabled ? Math.round(afterDiscount * 0.05) : 0;
    const taxBase = afterDiscount + serviceChargeAmount;
    const taxPpnAmount = taxPpnEnabled ? Math.round(taxBase * 0.11) : 0;

    const rawTotal = afterDiscount + serviceChargeAmount + taxPpnAmount;
    // Rounding to nearest Rp 100 if cash / needed
    const remainder = rawTotal % 100;
    const roundingAmount = remainder > 0 ? (remainder >= 50 ? 100 - remainder : -remainder) : 0;
    const grandTotal = rawTotal + roundingAmount;

    const orderNumber = db.generateOrderNumber();
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const isHold = actionType === 'hold';
    const isFireUnpaid = actionType === 'fire_kitchen';
    const isB2BCredit = actionType === 'b2b_credit';
    const isPayNow = actionType === 'pay_now';

    // Process Multi-Payment Splits & MDR
    const processedSplits: PaymentSplitEntry[] = [];
    let mdrTotalFee = 0;
    let totalPaid = 0;

    if (isPayNow || isB2BCredit) {
      const splitsInput =
        Array.isArray(paymentSplits) && paymentSplits.length > 0
          ? paymentSplits
          : isPayNow
          ? [{ method: 'cash', amount: grandTotal }]
          : [];

      for (const sp of splitsInput) {
        const method = (sp.method || 'cash') as PaymentMethod;
        const amt = Math.max(0, Math.round(Number(sp.amount) || 0));
        if (amt <= 0) continue;

        const mdrPercent = MDR_RATES[method] ?? 0;
        const mdrFee = Math.round((amt * mdrPercent) / 100);
        const netAmount = amt - mdrFee;

        mdrTotalFee += mdrFee;
        totalPaid += amt;

        processedSplits.push({
          id: `spl_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
          method,
          amount: amt,
          mdrPercent,
          mdrFee,
          netAmount,
          referenceNo: sp.referenceNo,
          paidAt: nowJakarta
        });
      }
    }

    const paymentStatus = isPayNow
      ? 'paid'
      : isB2BCredit
      ? totalPaid >= grandTotal
        ? 'paid'
        : totalPaid > 0
        ? 'partial'
        : 'pending'
      : 'pending';

    const fulfillmentStatus = isHold
      ? 'held'
      : posMode === 'retail_service' && isPayNow
      ? 'served'
      : 'pending';

    const newOrder: Order = {
      id: orderId,
      orderNumber,
      posMode: posMode as PosOperationalMode,
      salesChannel: salesChannel as SalesChannel,
      priceGroupId: priceGroup.id,
      priceGroupName: priceGroup.name,
      customerId,
      customerName: customerName || b2bConfig?.customerName,
      customerPhone: customerPhone || b2bConfig?.customerPhone,
      tableId: table.id,
      tableName: posMode === 'retail_service' ? 'Kasir Ritel / Counter' : table.name,
      tableNumber: posMode === 'retail_service' ? 'RTL' : table.number,
      items: processedItems,
      subtotal,
      discountPercent: pctDisc,
      discountNominal: nomDisc,
      discountTotal,
      taxPpnEnabled: Boolean(taxPpnEnabled),
      taxPpnAmount,
      serviceChargeEnabled: Boolean(serviceChargeEnabled),
      serviceChargeAmount,
      roundingAmount,
      total: grandTotal,
      mdrTotalFee,
      netRevenue: grandTotal - mdrTotalFee,
      paymentStatus,
      fulfillmentStatus,
      paymentMethod: processedSplits[0]?.method || (isB2BCredit ? 'credit_ar' : undefined),
      paymentSplits: processedSplits,
      isOfflineSynced,
      paidAt: paymentStatus === 'paid' ? nowJakarta : undefined,
      verifiedBy: paymentStatus === 'paid' ? cashierId : undefined,
      verifiedByName: paymentStatus === 'paid' ? cashierName : undefined,
      createdAt: nowJakarta,
      updatedAt: nowJakarta,
      idempotencyKey
    };

    // Attach B2B Commercial Document (SO / DO / Invoice / AR) if requested
    if (isB2BCredit || salesChannel === 'b2b_wholesale' || b2bConfig?.enableB2BDoc) {
      const creditDays = Number(b2bConfig?.creditTermDays) || 30;
      const dueDateObj = new Date(Date.now() + creditDays * 86400000);
      const dueDateStr = dueDateObj.toISOString().split('T')[0];

      newOrder.b2bDoc = {
        soNumber: db.generateDocNumber('SO'),
        doNumber: db.generateDocNumber('DO'),
        invoiceNumber: db.generateDocNumber('INV'),
        customerName: b2bConfig?.customerName || customerName || 'Mitra Korporat B2B',
        customerCompany: b2bConfig?.customerCompany || 'PT Mitra Niaga Nusantara',
        customerPhone: b2bConfig?.customerPhone || customerPhone || '0811-2233-4455',
        customerAddress: b2bConfig?.customerAddress || 'Kawasan Industri Pulo Gadung, Jakarta Timur',
        dueDate: dueDateStr,
        creditTermDays: creditDays,
        totalAmount: grandTotal,
        paidAmount: totalPaid,
        remainingCredit: Math.max(0, grandTotal - totalPaid),
        installments:
          totalPaid > 0
            ? [
                {
                  id: `inst_${Date.now()}`,
                  amount: totalPaid,
                  method: processedSplits[0]?.method || 'bank_transfer',
                  paidAt: nowJakarta,
                  receivedBy: cashierName,
                  note: 'Uang Muka (Down Payment) Saat Penerbitan Invoice'
                }
              ]
            : []
      };
    }

    db.orders.set(newOrder.id, newOrder);
    if (idempotencyKey) {
      db.idempotencyRecords.set(idempotencyKey, newOrder.id);
    }

    if (posMode === 'fnb' && table.id !== 'tbl_99') {
      table.occupancyStatus = 'occupied';
      table.occupiedSince = table.occupiedSince || nowJakarta;
    }

    // If paid or B2B invoice issued, deduct stock, update shift & CRM, and auto-post accounting journal
    if (paymentStatus === 'paid' || isB2BCredit) {
      const totalCogs = db.deductOrderInventory(newOrder);

      // Update active shift drawer if paid
      const activeShift = Array.from(db.shifts.values()).find(s => s.status === 'open');
      for (const sp of processedSplits) {
        if (sp.method === 'cash' && activeShift) {
          activeShift.expectedSystemCash += sp.amount;
        } else if (activeShift) {
          activeShift.nonCashTotal = (activeShift.nonCashTotal || 0) + sp.netAmount;
        }

        // Deduct customer deposit if paid via deposit
        if (sp.method === 'deposit' && customerId && db.customers.has(customerId)) {
          const cust = db.customers.get(customerId)!;
          cust.depositBalance = Math.max(0, cust.depositBalance - sp.amount);
        }

        const payRec: PaymentRecord = {
          id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
          orderId: newOrder.id,
          orderNumber: newOrder.orderNumber,
          method: sp.method,
          amount: sp.amount,
          mdrFee: sp.mdrFee,
          netAmount: sp.netAmount,
          status: 'paid',
          verifiedBy: cashierId,
          verifiedByName: cashierName,
          verifiedAt: nowJakarta,
          createdAt: nowJakarta
        };
        db.payments.set(payRec.id, payRec);
      }

      // Update CRM Loyalty Points (+1 point per Rp 10.000 spent)
      if (customerId && db.customers.has(customerId)) {
        const cust = db.customers.get(customerId)!;
        cust.totalSpent += grandTotal;
        cust.visitCount += 1;
        cust.points += Math.floor(grandTotal / 10000);
        cust.lastVisitAt = nowJakarta;
        if (cust.totalSpent >= 10000000) cust.tier = 'VIP';
        else if (cust.totalSpent >= 2000000) cust.tier = 'Gold';
        else if (cust.totalSpent >= 500000) cust.tier = 'Silver';
      }

      // Auto-post Accounting Journal (CoA)
      const cashReceived = processedSplits
        .filter(s => s.method === 'cash')
        .reduce((a, b) => a + b.amount, 0);
      const bankNetReceived = processedSplits
        .filter(s => s.method !== 'cash' && s.method !== 'deposit' && s.method !== 'credit_ar')
        .reduce((a, b) => a + b.netAmount, 0);
      const depositUsed = processedSplits
        .filter(s => s.method === 'deposit')
        .reduce((a, b) => a + b.amount, 0);
      const arBalance = Math.max(0, grandTotal - totalPaid);

      const journalLines: { accountCode: string; debit: number; credit: number }[] = [];
      if (cashReceived > 0) journalLines.push({ accountCode: '1-1100', debit: cashReceived, credit: 0 });
      if (bankNetReceived > 0) journalLines.push({ accountCode: '1-1200', debit: bankNetReceived, credit: 0 });
      if (depositUsed > 0) journalLines.push({ accountCode: '2-1400', debit: depositUsed, credit: 0 });
      if (arBalance > 0) journalLines.push({ accountCode: '1-1300', debit: arBalance, credit: 0 });
      if (mdrTotalFee > 0) journalLines.push({ accountCode: '6-1100', debit: mdrTotalFee, credit: 0 });

      journalLines.push({ accountCode: '4-1000', debit: 0, credit: afterDiscount + roundingAmount });
      if (taxPpnAmount > 0) journalLines.push({ accountCode: '2-1200', debit: 0, credit: taxPpnAmount });
      if (serviceChargeAmount > 0) journalLines.push({ accountCode: '2-1300', debit: 0, credit: serviceChargeAmount });

      // COGS vs Inventory Journal
      if (totalCogs > 0) {
        journalLines.push({ accountCode: '5-1000', debit: totalCogs, credit: 0 });
        journalLines.push({ accountCode: '1-1400', debit: 0, credit: totalCogs });
      }

      db.postJournalEntry(
        newOrder.orderNumber,
        `Penjualan POS (${newOrder.salesChannel?.toUpperCase()}) - ${newOrder.orderNumber}`,
        journalLines
      );
    }

    db.recordAuditLog(
      isHold ? 'ORDER_HELD' : isB2BCredit ? 'B2B_INVOICE_ISSUED' : 'POS_CHECKOUT',
      cashierId,
      cashierName,
      'cashier',
      'order',
      newOrder.id,
      {
        orderNumber: newOrder.orderNumber,
        posMode,
        salesChannel,
        total: newOrder.total,
        paymentStatus: newOrder.paymentStatus
      }
    );

    persistOrderToPostgres(newOrder, cashierId).catch(err => console.error('Postgres sync POS order error:', err));

    return newOrder;
  }

  // Dual-Mode POS Checkout Endpoint
  app.post('/api/pos/checkout', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    try {
      const order = processPosOrder(req.body);
      res.status(201).json({
        success: true,
        order
      });
    } catch (err: any) {
      res.status(400).json({ error: err.message || 'Gagal memproses transaksi POS.' });
    }
  });

  // Hybrid Offline-First Batch Outbox Sync Endpoint
  app.post('/api/pos/sync-outbox', (req: Request, res: Response) => {
    try {
      const { queue = [] } = req.body;
      const syncedOrders: Order[] = [];

      for (const item of queue) {
        const order = processPosOrder({
          ...item,
          isOfflineSynced: true
        });
        syncedOrders.push(order);
      }

      res.json({
        success: true,
        syncedCount: syncedOrders.length,
        orders: syncedOrders
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'Gagal sinkronisasi data offline.' });
    }
  });

  // Fire Held Order to Kitchen
  app.post('/api/pos/fire-held', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { orderId } = req.body;
    const order = db.orders.get(orderId);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    order.fulfillmentStatus = 'pending';
    order.updatedAt = getJakartaDate().fullIso;

    db.recordAuditLog('ORDER_FIRED_TO_KITCHEN', 'usr_cashier', 'Kasir', 'cashier', 'order', order.id, {
      orderNumber: order.orderNumber
    });
    persistOrderToPostgres(order).catch(() => {});

    res.json({ success: true, order });
  });

  // Split Bill (Equal or By Item)
  app.post('/api/pos/split-bill', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { orderId, splitMode, selectedItemIndices = [], splitCount = 2 } = req.body;
    const original = db.orders.get(orderId);
    if (!original) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    const nowJakarta = getJakartaDate().fullIso;

    if (splitMode === 'by_item') {
      if (!Array.isArray(selectedItemIndices) || selectedItemIndices.length === 0) {
        return res.status(400).json({ error: 'Pilih minimal 1 item untuk dipisahkan ke tagihan baru.' });
      }

      const itemsForNewBill: OrderItem[] = [];
      const remainingItems: OrderItem[] = [];

      original.items.forEach((item, idx) => {
        if (selectedItemIndices.includes(idx)) {
          itemsForNewBill.push(item);
        } else {
          remainingItems.push(item);
        }
      });

      if (remainingItems.length === 0) {
        return res.status(400).json({ error: 'Tidak dapat memindahkan seluruh item. Sisakan minimal 1 item pada tagihan utama.' });
      }

      const newSubtotal = itemsForNewBill.reduce((s, i) => s + i.subtotal, 0);
      const remSubtotal = remainingItems.reduce((s, i) => s + i.subtotal, 0);

      original.items = remainingItems;
      original.subtotal = remSubtotal;
      original.total = remSubtotal;
      original.updatedAt = nowJakarta;

      const splitOrder: Order = {
        ...original,
        id: `ord_${Date.now()}_split`,
        orderNumber: `${original.orderNumber}-B`,
        items: itemsForNewBill,
        subtotal: newSubtotal,
        total: newSubtotal,
        parentOrderId: original.id,
        createdAt: nowJakarta,
        updatedAt: nowJakarta
      };

      db.orders.set(splitOrder.id, splitOrder);
      db.recordAuditLog('BILL_SPLIT_BY_ITEM', 'usr_cashier', 'Kasir', 'cashier', 'order', original.id, {
        originalOrder: original.orderNumber,
        newSplitOrder: splitOrder.orderNumber,
        splitTotal: splitOrder.total
      });

      return res.json({ success: true, originalOrder: original, splitOrder });
    } else {
      // Equal Split into N parts
      const parts = Math.max(2, Math.min(10, parseInt(String(splitCount), 10) || 2));
      const amountPerPart = Math.round(original.total / parts);
      const createdSplits: Order[] = [];

      for (let i = 1; i < parts; i++) {
        const spOrder: Order = {
          ...original,
          id: `ord_${Date.now()}_eq${i}`,
          orderNumber: `${original.orderNumber}-P${i + 1}`,
          items: [
            {
              productId: 'split_share',
              name: `Split Tagihan Merata (Bagian ${i + 1}/${parts} dari ${original.orderNumber})`,
              price: amountPerPart,
              quantity: 1,
              subtotal: amountPerPart
            }
          ],
          subtotal: amountPerPart,
          total: amountPerPart,
          parentOrderId: original.id,
          createdAt: nowJakarta,
          updatedAt: nowJakarta
        };
        db.orders.set(spOrder.id, spOrder);
        createdSplits.push(spOrder);
      }

      const firstPartAmount = original.total - amountPerPart * (parts - 1);
      original.subtotal = firstPartAmount;
      original.total = firstPartAmount;
      original.items = [
        {
          productId: 'split_share',
          name: `Split Tagihan Merata (Bagian 1/${parts} dari ${original.orderNumber})`,
          price: firstPartAmount,
          quantity: 1,
          subtotal: firstPartAmount
        }
      ];
      original.updatedAt = nowJakarta;

      db.recordAuditLog('BILL_SPLIT_EQUAL', 'usr_cashier', 'Kasir', 'cashier', 'order', original.id, {
        parts,
        amountPerPart
      });

      return res.json({ success: true, originalOrder: original, createdSplits });
    }
  });

  // Merge Bills (Gabung Tagihan)
  app.post('/api/pos/merge-bills', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { primaryOrderId, secondaryOrderId } = req.body;
    const primary = db.orders.get(primaryOrderId);
    const secondary = db.orders.get(secondaryOrderId);

    if (!primary || !secondary || primary.id === secondary.id) {
      return res.status(400).json({ error: 'Pilih 2 pesanan berbeda yang valid untuk digabungkan.' });
    }

    primary.items = [...primary.items, ...secondary.items];
    primary.subtotal += secondary.subtotal;
    primary.total += secondary.total;
    primary.mergedFromOrderIds = [...(primary.mergedFromOrderIds || []), secondary.orderNumber];
    primary.updatedAt = getJakartaDate().fullIso;

    db.orders.delete(secondary.id);

    db.recordAuditLog('BILL_MERGED', 'usr_cashier', 'Kasir', 'cashier', 'order', primary.id, {
      primaryOrder: primary.orderNumber,
      mergedOrder: secondary.orderNumber,
      newTotal: primary.total
    });
    persistOrderToPostgres(primary).catch(() => {});

    res.json({ success: true, mergedOrder: primary });
  });

  // Void & Refund with Mandatory Supervisor/Owner PIN Authorization
  app.post('/api/pos/void-refund', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { orderId, actionType, reason, supervisorPin } = req.body;

    if (!supervisorPin) {
      return res.status(400).json({ error: 'PIN Otorisasi Supervisor/Owner wajib diisi!' });
    }

    // Verify supervisor PIN (must be admin or owner)
    const supervisor = Array.from(db.staff.values()).find(
      s => s.pin === String(supervisorPin).trim() && s.isActive && (s.role === 'admin' || s.role === 'owner')
    );

    if (!supervisor) {
      return res.status(403).json({
        error: 'Otorisasi Ditolak: PIN Supervisor/Owner tidak valid! Gunakan PIN Owner/SPV (contoh: 1234).'
      });
    }

    const order = db.orders.get(orderId);
    if (!order) return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });

    const nowJakarta = getJakartaDate().fullIso;
    const mode: 'void' | 'refund' = actionType === 'refund' ? 'refund' : 'void';

    order.paymentStatus = mode === 'refund' ? 'refunded' : 'voided';
    order.fulfillmentStatus = 'served';
    order.voidRefundInfo = {
      type: mode,
      reason: reason || 'Dibatalkan atas persetujuan Supervisor',
      authorizedByPin: supervisor.pin,
      authorizedByName: supervisor.displayName,
      timestamp: nowJakarta
    };
    order.updatedAt = nowJakarta;

    // If refund, post reversal journal entry
    if (mode === 'refund') {
      db.postJournalEntry(
        order.orderNumber,
        `Refund Transaksi ${order.orderNumber} (Otorisasi: ${supervisor.displayName})`,
        [
          { accountCode: '4-2000', debit: order.total, credit: 0 },
          { accountCode: '1-1100', debit: 0, credit: order.total }
        ]
      );
    }

    db.recordAuditLog(
      mode === 'refund' ? 'ORDER_REFUNDED' : 'ORDER_VOIDED',
      supervisor.id,
      supervisor.displayName,
      supervisor.role,
      'order',
      order.id,
      {
        orderNumber: order.orderNumber,
        reason,
        amount: order.total
      }
    );

    persistOrderToPostgres(order, supervisor.id).catch(() => {});

    res.json({
      success: true,
      message: `Pesanan ${order.orderNumber} berhasil di-${mode.toUpperCase()} dengan otorisasi ${supervisor.displayName}.`,
      order
    });
  });

  // B2B Invoice AR Installment Payment (Pembayaran Cicilan Piutang)
  app.post('/api/pos/b2b-installment', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { orderId, amount, method = 'bank_transfer', note, staffName = 'Kasir' } = req.body;
    const order = db.orders.get(orderId);
    if (!order || !order.b2bDoc) {
      return res.status(404).json({ error: 'Dokumen B2B Invoice tidak ditemukan.' });
    }

    const payAmount = Math.min(order.b2bDoc.remainingCredit, Math.max(1, Math.round(Number(amount) || 0)));
    const nowJakarta = getJakartaDate().fullIso;

    order.b2bDoc.paidAmount += payAmount;
    order.b2bDoc.remainingCredit = Math.max(0, order.b2bDoc.totalAmount - order.b2bDoc.paidAmount);
    order.b2bDoc.installments.push({
      id: `inst_${Date.now()}`,
      amount: payAmount,
      method,
      paidAt: nowJakarta,
      receivedBy: staffName,
      note: note || `Pelunasan Termin Piutang (${method.toUpperCase()})`
    });

    if (order.b2bDoc.remainingCredit === 0) {
      order.paymentStatus = 'paid';
      order.paidAt = nowJakarta;
    } else {
      order.paymentStatus = 'partial';
    }
    order.updatedAt = nowJakarta;

    // Post Accounting Journal: Cash/Bank Debit vs Piutang Usaha Credit
    db.postJournalEntry(
      order.b2bDoc.invoiceNumber,
      `Penerimaan Cicilan Piutang B2B ${order.b2bDoc.invoiceNumber} (${order.b2bDoc.customerCompany || order.b2bDoc.customerName})`,
      [
        { accountCode: method === 'cash' ? '1-1100' : '1-1200', debit: payAmount, credit: 0 },
        { accountCode: '1-1300', debit: 0, credit: payAmount }
      ]
    );

    persistOrderToPostgres(order).catch(() => {});

    res.json({ success: true, order });
  });

  // Update Store Receipt Settings
  app.post('/api/pos/receipt-settings', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    db.receiptSettings = {
      ...db.receiptSettings,
      ...req.body
    };
    res.json({ success: true, receiptSettings: db.receiptSettings });
  });

  // ==========================================
  // 4. CASHIER DASHBOARD & PAYMENT CONFIRMATION
  // ==========================================

  app.get('/api/cashier/orders', requireStaffRole(['cashier', 'admin']), (_req: Request, res: Response) => {
    const allOrders = Array.from(db.orders.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    res.json({
      pendingOrders: allOrders.filter(o => o.paymentStatus === 'pending' || o.paymentStatus === 'partial' || o.fulfillmentStatus === 'held'),
      recentPaidOrders: allOrders.filter(o => o.paymentStatus === 'paid' || o.paymentStatus === 'voided' || o.paymentStatus === 'refunded').slice(0, 30),
      b2bOrders: allOrders.filter(o => Boolean(o.b2bDoc))
    });
  });

  // Confirm Payment (Tunai / QRIS / Multi-Payment) - Compatible with PRD Section 4.2 & 4.3 + Extended MDR/Tax
  app.post('/api/cashier/confirmPayment', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const {
      orderId,
      method,
      cashierId,
      cashierName,
      taxPpnEnabled,
      serviceChargeEnabled,
      discountPercent,
      discountNominal,
      paymentSplits
    } = req.body;

    if (!orderId) {
      return res.status(400).json({ error: 'Order ID wajib disertakan.' });
    }

    const allowedMethods = [
      'cash',
      'qris',
      'qris_static',
      'qris_dynamic',
      'ewallet',
      'bank_transfer',
      'edc_debit',
      'edc_credit',
      'deposit'
    ];
    if (!allowedMethods.includes(method)) {
      return res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
    }

    const order = db.orders.get(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    if (order.paymentStatus === 'paid') {
      return res.json({
        success: true,
        alreadyPaid: true,
        order
      });
    }

    const nowJakarta = getJakartaDate().fullIso;
    const staffId = cashierId || 'usr_cashier';
    const staffName = cashierName || (db.staff.get(staffId)?.displayName ?? 'Kasir');

    // Recalculate optional tax, service charge, and discount if toggled during verification
    if (
      typeof taxPpnEnabled === 'boolean' ||
      typeof serviceChargeEnabled === 'boolean' ||
      discountPercent !== undefined ||
      discountNominal !== undefined
    ) {
      const pct = Number(discountPercent) || 0;
      const nom = Number(discountNominal) || 0;
      const discTotal = Math.min(order.subtotal, Math.round((order.subtotal * pct) / 100) + nom);
      const afterDisc = Math.max(0, order.subtotal - discTotal);
      const srvAmt = serviceChargeEnabled ? Math.round(afterDisc * 0.05) : 0;
      const ppnAmt = taxPpnEnabled ? Math.round((afterDisc + srvAmt) * 0.11) : 0;

      order.discountPercent = pct;
      order.discountNominal = nom;
      order.discountTotal = discTotal;
      order.serviceChargeEnabled = Boolean(serviceChargeEnabled);
      order.serviceChargeAmount = srvAmt;
      order.taxPpnEnabled = Boolean(taxPpnEnabled);
      order.taxPpnAmount = ppnAmt;
      order.total = afterDisc + srvAmt + ppnAmt;
    }

    const mdrPct = MDR_RATES[method as PaymentMethod] ?? 0;
    const mdrFee = Math.round((order.total * mdrPct) / 100);
    const netAmount = order.total - mdrFee;

    order.paymentStatus = 'paid';
    order.paymentMethod = method as PaymentMethod;
    order.mdrTotalFee = mdrFee;
    order.netRevenue = netAmount;
    order.paidAt = nowJakarta;
    order.verifiedBy = staffId;
    order.verifiedByName = staffName;
    order.updatedAt = nowJakarta;
    if (order.fulfillmentStatus === 'held') {
      order.fulfillmentStatus = 'pending';
    }

    if (Array.isArray(paymentSplits) && paymentSplits.length > 0) {
      order.paymentSplits = paymentSplits;
    } else {
      order.paymentSplits = [
        {
          id: `spl_${Date.now()}`,
          method: method as PaymentMethod,
          amount: order.total,
          mdrPercent: mdrPct,
          mdrFee,
          netAmount,
          paidAt: nowJakarta
        }
      ];
    }

    const paymentRecord: PaymentRecord = {
      id: `pay_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      orderId: order.id,
      orderNumber: order.orderNumber,
      method: method as PaymentMethod,
      amount: order.total,
      mdrFee,
      netAmount,
      status: 'paid',
      verifiedBy: staffId,
      verifiedByName: staffName,
      verifiedAt: nowJakarta,
      createdAt: nowJakarta
    };
    db.payments.set(paymentRecord.id, paymentRecord);

    // Deduct stock & post journal
    const totalCogs = db.deductOrderInventory(order);
    const activeShift = Array.from(db.shifts.values()).find(s => s.status === 'open');
    if (activeShift) {
      if (method === 'cash') activeShift.expectedSystemCash += order.total;
      else activeShift.nonCashTotal = (activeShift.nonCashTotal || 0) + netAmount;
    }

    db.postJournalEntry(
      order.orderNumber,
      `Verifikasi Pembayaran Kasir (${method.toUpperCase()}) - ${order.orderNumber}`,
      [
        { accountCode: method === 'cash' ? '1-1100' : '1-1200', debit: netAmount, credit: 0 },
        ...(mdrFee > 0 ? [{ accountCode: '6-1100', debit: mdrFee, credit: 0 }] : []),
        {
          accountCode: '4-1000',
          debit: 0,
          credit: order.total - (order.taxPpnAmount || 0) - (order.serviceChargeAmount || 0)
        },
        ...(order.taxPpnAmount ? [{ accountCode: '2-1200', debit: 0, credit: order.taxPpnAmount }] : []),
        ...(order.serviceChargeAmount ? [{ accountCode: '2-1300', debit: 0, credit: order.serviceChargeAmount }] : []),
        ...(totalCogs > 0
          ? [
              { accountCode: '5-1000', debit: totalCogs, credit: 0 },
              { accountCode: '1-1400', debit: 0, credit: totalCogs }
            ]
          : [])
      ]
    );

    db.recordAuditLog(
      'PAYMENT_CONFIRMED',
      staffId,
      staffName,
      'cashier',
      'payment',
      paymentRecord.id,
      {
        orderNumber: order.orderNumber,
        method,
        amount: order.total,
        mdrFee
      }
    );

    persistOrderToPostgres(order, staffId).catch(err => console.error('Postgres confirm payment sync error:', err));

    res.json({
      success: true,
      message: `Pembayaran ${order.orderNumber} berhasil diverifikasi (${method.toUpperCase()}). Pesanan diteruskan ke dapur!`,
      order,
      payment: paymentRecord
    });
  });

  // ==========================================
  // 5. KITCHEN / PRODUCTION MANAGEMENT
  // ==========================================

  app.get('/api/kitchen/queue', requireStaffRole(['kitchen', 'admin']), (_req: Request, res: Response) => {
    const queue = Array.from(db.orders.values())
      .filter(o => o.paymentStatus === 'paid' && o.fulfillmentStatus !== 'served' && o.fulfillmentStatus !== 'held')
      .sort((a, b) => new Date(a.paidAt || a.createdAt).getTime() - new Date(b.paidAt || b.createdAt).getTime());

    const completed = Array.from(db.orders.values())
      .filter(o => o.fulfillmentStatus === 'served')
      .sort((a, b) => new Date(b.servedAt || b.updatedAt).getTime() - new Date(a.servedAt || a.updatedAt).getTime())
      .slice(0, 15);

    res.json({
      queue,
      completed
    });
  });

  app.post('/api/kitchen/updateStatus', requireStaffRole(['kitchen', 'admin']), (req: Request, res: Response) => {
    const { orderId, targetStatus, staffId, staffName } = req.body;

    if (!orderId || !targetStatus) {
      return res.status(400).json({ error: 'Order ID dan targetStatus wajib disertakan.' });
    }

    const order = db.orders.get(orderId);
    if (!order) {
      return res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
    }

    if (order.paymentStatus !== 'paid') {
      return res.status(400).json({
        error: 'Pelanggaran keamanan produksi: Pesanan belum dikonfirmasi lunas oleh kasir!'
      });
    }

    const validTransitions: Record<string, string[]> = {
      pending: ['cooking'],
      cooking: ['ready'],
      ready: ['served'],
      served: []
    };

    const allowedNext = validTransitions[order.fulfillmentStatus] || [];
    if (!allowedNext.includes(targetStatus)) {
      return res.status(400).json({
        error: `Transisi status tidak valid: Tidak dapat mengubah dari "${order.fulfillmentStatus}" menjadi "${targetStatus}".`
      });
    }

    const nowJakarta = getJakartaDate().fullIso;
    order.fulfillmentStatus = targetStatus;
    order.updatedAt = nowJakarta;

    if (targetStatus === 'cooking') {
      order.cookingStartedAt = nowJakarta;
    } else if (targetStatus === 'ready') {
      order.readyAt = nowJakarta;
    } else if (targetStatus === 'served') {
      order.servedAt = nowJakarta;
      const tbl = db.tables.get(order.tableId);
      if (tbl) tbl.occupancyStatus = 'served';
    }

    db.recordAuditLog(
      'PRODUCTION_STATUS_CHANGED',
      staffId || 'usr_kitchen',
      staffName || 'Dapur',
      'kitchen',
      'order',
      order.id,
      {
        orderNumber: order.orderNumber,
        newStatus: targetStatus
      }
    );

    persistOrderToPostgres(order, staffId || 'usr_kitchen').catch(() => {});

    res.json({
      success: true,
      order
    });
  });

  // ==========================================
  // 6. PILAR 2 & 3 ERP & ADMIN ENDPOINTS
  // ==========================================

  app.get('/api/erp/summary', (_req: Request, res: Response) => {
    res.json({
      ingredients: Array.from(db.ingredients.values()),
      purchaseOrders: Array.from(db.purchaseOrders.values()),
      stockOpnames: Array.from(db.stockOpnames.values()),
      shifts: Array.from(db.shifts.values()),
      attendances: db.attendances,
      accountsCoA: Array.from(db.accountsCoA.values()),
      journalEntries: db.journalEntries.slice(0, 50),
      receiptSettings: db.receiptSettings
    });
  });

  app.post('/api/erp/action', requireStaffRole(['cashier', 'admin']), (req: Request, res: Response) => {
    const { module, action, payload } = req.body;
    const nowJakarta = getJakartaDate().fullIso;

    // 1. Shift Management & Blind Cash Count
    if (module === 'shift') {
      const activeShift = Array.from(db.shifts.values()).find(s => s.status === 'open');
      if (action === 'cash_in_out' && activeShift) {
        const amt = Math.max(1, Math.round(Number(payload.amount) || 0));
        const type: 'in' | 'out' = payload.type === 'out' ? 'out' : 'in';
        activeShift.cashInDrawer.push({
          id: `cd_${Date.now()}`,
          type,
          amount: amt,
          reason: payload.reason || 'Mutasi Kas Laci',
          timestamp: nowJakarta
        });
        activeShift.expectedSystemCash += type === 'in' ? amt : -amt;
        return res.json({ success: true, shift: activeShift });
      }

      if (action === 'blind_close_shift' && activeShift) {
        const actualCash = Math.max(0, Math.round(Number(payload.blindActualCashInput) || 0));
        activeShift.blindActualCashInput = actualCash;
        activeShift.cashVariance = actualCash - activeShift.expectedSystemCash;
        activeShift.status = 'closed';
        activeShift.closedAt = nowJakarta;

        db.recordAuditLog('SHIFT_BLIND_CLOSED', activeShift.cashierId, activeShift.cashierName, 'cashier', 'shift', activeShift.id, {
          blindActualCashInput: actualCash,
          expectedSystemCash: activeShift.expectedSystemCash,
          variance: activeShift.cashVariance
        });

        return res.json({ success: true, closedShift: activeShift });
      }

      if (action === 'open_new_shift') {
        const openingCash = Math.max(0, Math.round(Number(payload.openingCash) || 500000));
        const newShift = {
          id: `shift_${Date.now()}`,
          shiftNumber: `SHF-${getJakartaDate().dateStr}-${db.shifts.size + 1}`,
          cashierId: payload.cashierId || 'usr_cashier',
          cashierName: payload.cashierName || 'Siti Rahma (Kasir)',
          status: 'open' as const,
          openingCash,
          cashInDrawer: [],
          expectedSystemCash: openingCash,
          nonCashTotal: 0,
          openedAt: nowJakarta
        };
        db.shifts.set(newShift.id, newShift);
        return res.json({ success: true, shift: newShift });
      }
    }

    // 2. Supply Chain Purchase Order (PO -> Receive & Recalculate Moving Average COGS)
    if (module === 'po') {
      if (action === 'create_po') {
        const po: any = {
          id: `po_${Date.now()}`,
          poNumber: db.generateDocNumber('PO'),
          supplierName: payload.supplierName || 'Supplier Umum',
          warehouseId: 'wh_utama',
          status: 'approved',
          items: payload.items || [],
          totalAmount: (payload.items || []).reduce((s: number, i: any) => s + i.orderedQty * i.buyPrice, 0),
          approvedBy: 'Bang Dimas (Owner/SPV)',
          createdAt: nowJakarta,
          updatedAt: nowJakarta
        };
        db.purchaseOrders.set(po.id, po);
        return res.json({ success: true, po });
      }

      if (action === 'receive_po') {
        const po = db.purchaseOrders.get(payload.poId);
        if (!po) return res.status(404).json({ error: 'PO tidak ditemukan.' });

        for (const item of po.items) {
          item.receivedQty = item.orderedQty;
          if (item.targetType === 'ingredient') {
            const ing = db.ingredients.get(item.targetId);
            if (ing) {
              // Moving Average COGS Formula: ((OldStock * OldAvg) + (NewQty * NewBuyPrice)) / (OldStock + NewQty)
              const totalOldVal = ing.stockQty * ing.averageCost;
              const totalNewVal = item.orderedQty * item.buyPrice;
              const combinedQty = ing.stockQty + item.orderedQty;
              ing.averageCost = combinedQty > 0 ? Math.round((totalOldVal + totalNewVal) / combinedQty) : item.buyPrice;
              ing.stockQty = combinedQty;
              ing.updatedAt = nowJakarta;
            }
          } else {
            const prod = db.products.get(item.targetId);
            if (prod) {
              const oldStock = prod.stockQty || 0;
              const oldCogs = prod.cogsAverage || Math.round(prod.price * 0.5);
              const combinedQty = oldStock + item.orderedQty;
              prod.cogsAverage = combinedQty > 0 ? Math.round((oldStock * oldCogs + item.orderedQty * item.buyPrice) / combinedQty) : item.buyPrice;
              prod.stockQty = combinedQty;
              prod.updatedAt = nowJakarta;
            }
          }
        }

        po.status = 'completed';
        po.invoiceNumber = db.generateDocNumber('INV');
        po.updatedAt = nowJakarta;

        db.postJournalEntry(po.poNumber, `Penerimaan Barang PO ${po.poNumber} (${po.supplierName})`, [
          { accountCode: '1-1400', debit: po.totalAmount, credit: 0 },
          { accountCode: '2-1100', debit: 0, credit: po.totalAmount }
        ]);

        return res.json({ success: true, po });
      }
    }

    // 3. Stock Opname & Waste Adjustment
    if (module === 'opname' && action === 'submit_opname') {
      const { targetId, targetType, physicalQty, reasonType = 'routine_opname', note, performedBy = 'Admin' } = payload;
      let systemQty = 0;
      let unitCost = 0;
      let name = '';

      if (targetType === 'ingredient') {
        const ing = db.ingredients.get(targetId);
        if (!ing) return res.status(404).json({ error: 'Bahan baku tidak ditemukan.' });
        systemQty = ing.stockQty;
        unitCost = ing.averageCost;
        name = ing.name;
        ing.stockQty = Number(physicalQty);
        ing.updatedAt = nowJakarta;
      } else {
        const prod = db.products.get(targetId);
        if (!prod) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
        systemQty = prod.stockQty || 0;
        unitCost = prod.cogsAverage || 5000;
        name = prod.name;
        prod.stockQty = Number(physicalQty);
        prod.updatedAt = nowJakarta;
      }

      const varianceQty = Number(physicalQty) - systemQty;
      const varianceValue = varianceQty * unitCost;

      const opnameRec = {
        id: `opn_${Date.now()}`,
        opnameNumber: db.generateDocNumber('OPN'),
        warehouseId: 'wh_utama',
        reasonType,
        items: [
          {
            targetId,
            targetType,
            name,
            systemQty,
            physicalQty: Number(physicalQty),
            varianceQty,
            unitCost,
            varianceValue,
            note
          }
        ],
        performedBy,
        createdAt: nowJakarta
      };
      db.stockOpnames.set(opnameRec.id, opnameRec);
      return res.json({ success: true, opname: opnameRec });
    }

    // 4. CRM Customer Deposit Top-Up
    if (module === 'crm' && action === 'topup_deposit') {
      const cust = db.customers.get(payload.customerId);
      if (!cust) return res.status(404).json({ error: 'Pelanggan tidak ditemukan.' });
      const amt = Math.max(1000, Math.round(Number(payload.amount) || 0));
      cust.depositBalance += amt;
      db.postJournalEntry(cust.id, `Top-Up Deposit Pelanggan: ${cust.name}`, [
        { accountCode: '1-1100', debit: amt, credit: 0 },
        { accountCode: '2-1400', debit: 0, credit: amt }
      ]);
      return res.json({ success: true, customer: cust });
    }

    // 5. HRD Attendance Check-In (Camera & GPS)
    if (module === 'hrd' && action === 'checkin_gps') {
      const rec = {
        id: `att_${Date.now()}`,
        staffId: payload.staffId || 'usr_cashier',
        staffName: payload.staffName || 'Siti Rahma (Kasir)',
        role: payload.role || 'cashier',
        checkInTime: nowJakarta,
        gpsCoords: payload.gpsCoords || '-6.225014, 106.900447 (Validasi GPS Akurat)',
        photoStatus: 'Swafoto Kamera Terverifikasi',
        shiftNote: payload.shiftNote || 'Hadir Tepat Waktu'
      };
      db.attendances.unshift(rec);
      return res.json({ success: true, attendance: rec });
    }

    // 6. Accounting Daily Operational Expense
    if (module === 'accounting' && action === 'record_expense') {
      const amt = Math.max(1000, Math.round(Number(payload.amount) || 0));
      const desc = payload.description || 'Biaya Operasional Harian';
      const entry = db.postJournalEntry(`EXP-${Date.now()}`, desc, [
        { accountCode: '6-1300', debit: amt, credit: 0 },
        { accountCode: '1-1100', debit: 0, credit: amt }
      ]);
      return res.json({ success: true, journalEntry: entry });
    }

    res.status(400).json({ error: 'Aksi ERP tidak dikenali.' });
  });

  // ==========================================
  // 7. EXISTING ADMIN MANAGEMENT & REPORTING
  // ==========================================

  app.get('/api/admin/overview', requireStaffRole(['admin']), (_req: Request, res: Response) => {
    const orders = Array.from(db.orders.values());
    const totalTransactions = orders.filter(o => o.paymentStatus === 'paid').length;
    const totalRevenue = orders
      .filter(o => o.paymentStatus === 'paid')
      .reduce((acc, curr) => acc + curr.total, 0);

    const pendingPaymentCount = orders.filter(o => o.paymentStatus === 'pending').length;
    const cookingCount = orders.filter(o => o.fulfillmentStatus === 'cooking').length;
    const readyCount = orders.filter(o => o.fulfillmentStatus === 'ready').length;
    const servedCount = orders.filter(o => o.fulfillmentStatus === 'served').length;

    res.json({
      totalRevenue,
      totalTransactions,
      orderCount: orders.length,
      pendingPaymentCount,
      cookingCount,
      readyCount,
      servedCount,
      tablesCount: db.tables.size,
      productsCount: db.products.size
    });
  });

  app.get('/api/admin/tables', (_req: Request, res: Response) => {
    const tables = Array.from(db.tables.values());
    res.json(tables);
  });

  app.post('/api/admin/tables', requireStaffRole(['admin']), (req: Request, res: Response) => {
    const { action, tableId, number, name } = req.body;

    if (action === 'create') {
      const id = `tbl_${String(number).padStart(2, '0')}`;
      const randomToken = `pts_tok_tbl${number}_${Math.random().toString(36).substring(2, 8)}`;
      const now = getJakartaDate().fullIso;

      const newTable = {
        id,
        number: String(number),
        name: name || `Meja ${number}`,
        qrToken: randomToken,
        isActive: true,
        occupancyStatus: 'available' as const,
        createdAt: now,
        updatedAt: now
      };
      db.tables.set(id, newTable);
      db.recordAuditLog('TABLE_CREATED', 'admin', 'Admin', 'admin', 'table', id, newTable);
      persistTableToPostgres(newTable).catch(() => {});
      return res.json({ success: true, table: newTable });
    }

    if (action === 'toggleActive' && tableId) {
      const table = db.tables.get(tableId);
      if (!table) return res.status(404).json({ error: 'Meja tidak ditemukan.' });
      table.isActive = !table.isActive;
      table.updatedAt = getJakartaDate().fullIso;
      db.recordAuditLog('TABLE_STATUS_CHANGED', 'admin', 'Admin', 'admin', 'table', tableId, { isActive: table.isActive });
      persistTableToPostgres(table).catch(() => {});
      return res.json({ success: true, table });
    }

    if (action === 'rotateToken' && tableId) {
      const table = db.tables.get(tableId);
      if (!table) return res.status(404).json({ error: 'Meja tidak ditemukan.' });
      table.qrToken = `pts_tok_tbl${table.number}_${Math.random().toString(36).substring(2, 8)}`;
      table.updatedAt = getJakartaDate().fullIso;
      db.recordAuditLog('TABLE_TOKEN_ROTATED', 'admin', 'Admin', 'admin', 'table', tableId, { newQrToken: table.qrToken });
      persistTableToPostgres(table).catch(() => {});
      return res.json({ success: true, table });
    }

    res.status(400).json({ error: 'Aksi meja tidak valid.' });
  });

  app.get('/api/admin/products', (_req: Request, res: Response) => {
    res.json(Array.from(db.products.values()));
  });

  app.post('/api/admin/products', requireStaffRole(['admin']), async (req: Request, res: Response) => {
    const { action, product } = req.body;

    if (action === 'save' && product) {
      const now = getJakartaDate().fullIso;
      const id = product.id || `prod_${Date.now()}`;
      const existing = db.products.get(id);

      const priceInt = parseInt(product.price, 10);
      if (isNaN(priceInt) || priceInt < 0) {
        return res.status(400).json({ error: 'Harga harus berupa angka bulat (integer IDR) positif.' });
      }

      const updatedProduct = {
        ...existing,
        id,
        sku: product.sku || existing?.sku || `SKU-${Date.now().toString().slice(-4)}`,
        barcode: product.barcode || existing?.barcode || `89970069${Date.now().toString().slice(-5)}`,
        name: product.name,
        description: product.description || '',
        categoryId: product.categoryId || 'cat_kopi',
        price: priceInt,
        cogsAverage: Number(product.cogsAverage) || existing?.cogsAverage || Math.round(priceInt * 0.4),
        stockQty: Number(product.stockQty) ?? existing?.stockQty ?? 100,
        isFavorite: Boolean(product.isFavorite ?? existing?.isFavorite),
        itemType: product.itemType || existing?.itemType || 'fnb',
        image: product.image || existing?.image || 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80',
        isAvailable: product.isAvailable !== false,
        toppings: product.toppings || existing?.toppings || [],
        units: product.units || existing?.units || [{ unitName: 'PORSI', conversionQty: 1, price: priceInt }],
        wholesaleTiers: product.wholesaleTiers || existing?.wholesaleTiers || [],
        createdAt: existing?.createdAt || now,
        updatedAt: now
      };

      try {
        await persistProductToPostgres(updatedProduct);
      } catch (error: any) {
        console.error('Supabase sync product error:', error);
        return res.status(500).json({
          error: 'Produk gagal disimpan ke Supabase.',
          detail: error?.message || 'Kesalahan sinkronisasi Supabase.'
        });
      }

      db.products.set(id, updatedProduct);
      db.recordAuditLog('PRODUCT_SAVED', 'admin', 'Admin', 'admin', 'product', id, { name: updatedProduct.name, price: updatedProduct.price });
      return res.json({ success: true, product: updatedProduct });
    }

    if (action === 'toggleAvailable' && product?.id) {
      const item = db.products.get(product.id);
      if (!item) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
      item.isAvailable = !item.isAvailable;
      item.updatedAt = getJakartaDate().fullIso;
      db.recordAuditLog('PRODUCT_AVAILABILITY_CHANGED', 'admin', 'Admin', 'admin', 'product', item.id, { isAvailable: item.isAvailable });
      persistProductToPostgres(item).catch(() => {});
      return res.json({ success: true, product: item });
    }

    if (action === 'toggleFavorite' && product?.id) {
      const item = db.products.get(product.id);
      if (!item) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
      item.isFavorite = !item.isFavorite;
      item.updatedAt = getJakartaDate().fullIso;
      persistProductToPostgres(item).catch(() => {});
      return res.json({ success: true, product: item });
    }

    if (action === 'delete' && product?.id) {
      const item = db.products.get(product.id);
      if (!item) return res.status(404).json({ error: 'Produk tidak ditemukan.' });
      db.products.delete(product.id);
      db.recordAuditLog('PRODUCT_DELETED', 'admin', 'Admin', 'admin', 'product', product.id, {
        name: item.name,
        sku: item.sku
      });
      deleteProductFromPostgres(product.id).catch(err => console.error('Postgres delete product error:', err));
      if (db.auditLogs[0]) {
        persistAuditLogToPostgres(db.auditLogs[0]).catch(() => {});
      }
      return res.json({ success: true, deletedId: product.id, name: item.name });
    }

    res.status(400).json({ error: 'Aksi produk tidak valid.' });
  });

  app.get('/api/admin/staff', requireStaffRole(['admin']), (_req: Request, res: Response) => {
    res.json(Array.from(db.staff.values()));
  });

  app.post('/api/admin/staff', requireStaffRole(['admin']), (req: Request, res: Response) => {
    const { action, staffMember } = req.body;
    if (action === 'create' && staffMember) {
      const normalizedPin = String(staffMember.pin || '').replace(/\D/g, '').slice(0, 4);
      if (normalizedPin.length !== 4) {
        return res.status(400).json({ error: 'PIN staf harus tepat 4 digit angka.' });
      }
      for (const existing of db.staff.values()) {
        if (existing.pin === normalizedPin) {
          return res.status(400).json({ error: `PIN ${normalizedPin} sudah dipakai oleh ${existing.displayName}. Gunakan PIN lain.` });
        }
      }
      const id = `usr_${Date.now()}`;
      const now = getJakartaDate().fullIso;
      const newStaff = {
        id,
        displayName: staffMember.displayName,
        email: staffMember.email || `${staffMember.displayName.toLowerCase().replace(/\s+/g, '')}@warkoppts69.id`,
        pin: normalizedPin,
        role: staffMember.role || 'cashier',
        isActive: true,
        baseSalary: Number(staffMember.baseSalary) || 3800000,
        allowance: Number(staffMember.allowance) || 500000,
        commissionEarned: 0,
        createdAt: now,
        updatedAt: now
      };
      db.staff.set(id, newStaff);
      db.recordAuditLog('STAFF_CREATED', 'admin', 'Admin', 'admin', 'staff', id, newStaff);
      return res.json({ success: true, staff: newStaff });
    }

    if (action === 'toggleActive' && staffMember?.id) {
      const member = db.staff.get(staffMember.id);
      if (!member) return res.status(404).json({ error: 'Staf tidak ditemukan.' });
      member.isActive = !member.isActive;
      member.updatedAt = getJakartaDate().fullIso;
      db.recordAuditLog('STAFF_STATUS_CHANGED', 'admin', 'Admin', 'admin', 'staff', member.id, { isActive: member.isActive });
      return res.json({ success: true, staff: member });
    }

    if (action === 'delete' && staffMember?.id) {
      const member = db.staff.get(staffMember.id);
      if (!member) return res.status(404).json({ error: 'Staf tidak ditemukan.' });
      if (member.role === 'admin' || member.role === 'owner') {
        const remainingAdmins = Array.from(db.staff.values()).filter(
          s => s.id !== member.id && (s.role === 'admin' || s.role === 'owner') && s.isActive
        );
        if (remainingAdmins.length === 0) {
          return res.status(400).json({ error: 'Tidak dapat menghapus satu-satunya akun Admin/Owner yang aktif.' });
        }
      }
      db.staff.delete(staffMember.id);
      db.attendances = db.attendances.filter(a => a.staffId !== staffMember.id);
      db.recordAuditLog('STAFF_DELETED', 'admin', 'Admin', 'admin', 'staff', staffMember.id, {
        displayName: member.displayName,
        role: member.role
      });
      return res.json({ success: true, deletedId: staffMember.id, displayName: member.displayName });
    }

    res.status(400).json({ error: 'Aksi staf tidak valid.' });
  });

  app.get('/api/admin/transactions', requireStaffRole(['admin']), (_req: Request, res: Response) => {
    const transactions = Array.from(db.orders.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
    res.json(transactions);
  });

  app.get('/api/admin/audit-logs', requireStaffRole(['admin']), (_req: Request, res: Response) => {
    res.json(db.auditLogs);
  });

  app.get('/api/admin/supabase-status', (_req: Request, res: Response) => {
    res.json({
      ...getSupabaseSyncState(),
      totalOrders: db.orders.size
    });
  });

  app.post('/api/admin/supabase-sync', async (req: Request, res: Response) => {
    try {
      const { supabaseUrl } = req.body || {};
      if (typeof supabaseUrl === 'string' && supabaseUrl.trim()) {
        await setExternalSupabaseUrl(supabaseUrl);
      }
      const stateBefore = getSupabaseSyncState();
      if (!stateBefore.isUrlConfigured) {
        return res.status(400).json({
          error: 'Masukkan Link Project URL Supabase Anda terlebih dahulu (contoh: https://xxxx.supabase.co atau link browser dashboard Supabase Anda).'
        });
      }
      if (!stateBefore.isKeyConfigured) {
        return res.status(400).json({
          error: 'Supabase Publishable Key belum dikonfigurasi. Tambahkan SUPABASE_PUBLISHABLE_KEY ke file .env.local atau .env di server, lalu restart server.'
        });
      }

      for (const tbl of db.tables.values()) {
        await persistTableToPostgres(tbl);
      }
      for (const prod of db.products.values()) {
        await persistProductToPostgres(prod);
      }
      for (const ord of db.orders.values()) {
        await persistOrderToPostgres(ord);
      }

      const stateAfter = getSupabaseSyncState();
      res.json({
        success: !stateAfter.lastError,
        ...stateAfter,
        totalOrders: db.orders.size
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Gagal sinkronisasi ke Supabase' });
    }
  });

  // Live SQL Dump Generator (includes DDL + all current live orders, customer orders, products, tables, CoA, and audit logs)
  app.get('/api/admin/export-sql', (_req: Request, res: Response) => {
    const esc = (val: any) => String(val ?? '').replace(/'/g, "''");
    const lines: string[] = [
      '-- ============================================================================',
      `-- WARKOP PTS 69 POS & ERP - LIVE SQL DUMP (${getJakartaDate().fullIso})`,
      '-- Copy & Run langsung di Supabase SQL Editor untuk membuat tabel + isi seluruh data terbaru',
      '-- ============================================================================',
      '',
      'CREATE TABLE IF NOT EXISTS public.users (uid TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, display_name TEXT, role TEXT NOT NULL DEFAULT \'cashier\', pin TEXT DEFAULT \'1234\', base_salary INTEGER DEFAULT 3500000, commission_earned INTEGER DEFAULT 0, is_active BOOLEAN NOT NULL DEFAULT true, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'CREATE TABLE IF NOT EXISTS public.pos_tables (id TEXT PRIMARY KEY, number TEXT NOT NULL, name TEXT NOT NULL, qr_token TEXT NOT NULL UNIQUE, is_active BOOLEAN NOT NULL DEFAULT true, occupancy_status TEXT NOT NULL DEFAULT \'available\', zone TEXT DEFAULT \'Indoor\', capacity INTEGER DEFAULT 4, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'CREATE TABLE IF NOT EXISTS public.pos_products (id TEXT PRIMARY KEY, sku TEXT, barcode TEXT, name TEXT NOT NULL, description TEXT, category_id TEXT NOT NULL, price INTEGER NOT NULL, cogs_average INTEGER NOT NULL DEFAULT 0, stock_qty INTEGER NOT NULL DEFAULT 100, is_favorite BOOLEAN NOT NULL DEFAULT false, is_available BOOLEAN NOT NULL DEFAULT true, payload_json JSONB, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'CREATE TABLE IF NOT EXISTS public.pos_orders (id TEXT PRIMARY KEY, order_number TEXT NOT NULL, customer_name TEXT DEFAULT \'Pelanggan Umum\', user_uid TEXT, table_id TEXT NOT NULL, table_name TEXT NOT NULL, sales_channel TEXT NOT NULL DEFAULT \'dine_in\', subtotal INTEGER NOT NULL, total INTEGER NOT NULL, payment_status TEXT NOT NULL DEFAULT \'pending\', fulfillment_status TEXT NOT NULL DEFAULT \'pending\', payment_method TEXT, payload_json JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'ALTER TABLE public.pos_orders ADD COLUMN IF NOT EXISTS customer_name TEXT DEFAULT \'Pelanggan Umum\';',
      'ALTER TABLE public.pos_orders DROP CONSTRAINT IF EXISTS pos_orders_order_number_key;',
      'CREATE TABLE IF NOT EXISTS public.pos_customer_orders (id TEXT PRIMARY KEY, order_number TEXT NOT NULL, customer_name TEXT NOT NULL DEFAULT \'Pelanggan Umum\', table_id TEXT NOT NULL, table_name TEXT NOT NULL, sales_channel TEXT NOT NULL DEFAULT \'dine_in\', items_summary TEXT NOT NULL, total INTEGER NOT NULL, payment_status TEXT NOT NULL DEFAULT \'pending\', fulfillment_status TEXT NOT NULL DEFAULT \'pending\', created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'ALTER TABLE public.pos_customer_orders DROP CONSTRAINT IF EXISTS pos_customer_orders_order_number_key;',
      'CREATE TABLE IF NOT EXISTS public.pos_ingredients (id TEXT PRIMARY KEY, sku TEXT NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL DEFAULT \'raw\', unit TEXT NOT NULL DEFAULT \'gr\', stock_qty NUMERIC NOT NULL DEFAULT 0, min_stock_alert NUMERIC NOT NULL DEFAULT 100, average_cost NUMERIC NOT NULL DEFAULT 0, updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      'CREATE TABLE IF NOT EXISTS public.pos_accounts_coa (code TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT NOT NULL, balance BIGINT NOT NULL DEFAULT 0);',
      'CREATE TABLE IF NOT EXISTS public.pos_audit_logs (id TEXT PRIMARY KEY, action TEXT NOT NULL, actor_id TEXT NOT NULL, actor_name TEXT NOT NULL, actor_role TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT NOT NULL, details_json JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());',
      '',
      'ALTER TABLE public.pos_orders ENABLE ROW LEVEL SECURITY;',
      'ALTER TABLE public.pos_customer_orders ENABLE ROW LEVEL SECURITY;',
      'DO $$ BEGIN',
      '  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = \'pos_orders\' AND policyname = \'Allow public access pos_orders\') THEN',
      '    CREATE POLICY "Allow public access pos_orders" ON public.pos_orders FOR ALL USING (true) WITH CHECK (true);',
      '  END IF;',
      '  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = \'pos_customer_orders\' AND policyname = \'Allow public access pos_customer_orders\') THEN',
      '    CREATE POLICY "Allow public access pos_customer_orders" ON public.pos_customer_orders FOR ALL USING (true) WITH CHECK (true);',
      '  END IF;',
      'END $$;',
      ''
    ];

    for (const s of db.staff.values()) {
      lines.push(
        `INSERT INTO public.users (uid, email, display_name, role, pin, base_salary, commission_earned, is_active) VALUES ('${esc(s.id)}', '${esc(s.email)}', '${esc(s.displayName)}', '${esc(s.role)}', '${esc(s.pin)}', ${s.baseSalary || 3500000}, ${s.commissionEarned || 0}, ${Boolean(s.isActive)}) ON CONFLICT (uid) DO UPDATE SET display_name = EXCLUDED.display_name, role = EXCLUDED.role, pin = EXCLUDED.pin, commission_earned = EXCLUDED.commission_earned, is_active = EXCLUDED.is_active;`
      );
    }

    for (const t of db.tables.values()) {
      lines.push(
        `INSERT INTO public.pos_tables (id, number, name, qr_token, is_active, occupancy_status, zone, capacity) VALUES ('${esc(t.id)}', '${esc(t.number)}', '${esc(t.name)}', '${esc(t.qrToken)}', ${Boolean(t.isActive)}, '${esc(t.occupancyStatus || 'available')}', '${esc(t.zone || 'Indoor')}', ${t.capacity || 4}) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, qr_token = EXCLUDED.qr_token, is_active = EXCLUDED.is_active, occupancy_status = EXCLUDED.occupancy_status;`
      );
    }

    for (const p of db.products.values()) {
      const jsonStr = esc(JSON.stringify(p));
      lines.push(
        `INSERT INTO public.pos_products (id, sku, barcode, name, description, category_id, price, cogs_average, stock_qty, is_favorite, is_available, payload_json) VALUES ('${esc(p.id)}', '${esc(p.sku)}', '${esc(p.barcode)}', '${esc(p.name)}', '${esc(p.description)}', '${esc(p.categoryId)}', ${p.price}, ${p.cogsAverage || 0}, ${p.stockQty ?? 100}, ${Boolean(p.isFavorite)}, ${Boolean(p.isAvailable)}, '${jsonStr}'::jsonb) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, price = EXCLUDED.price, cogs_average = EXCLUDED.cogs_average, stock_qty = EXCLUDED.stock_qty, is_favorite = EXCLUDED.is_favorite, is_available = EXCLUDED.is_available, payload_json = EXCLUDED.payload_json;`
      );
    }

    for (const ing of db.ingredients.values()) {
      lines.push(
        `INSERT INTO public.pos_ingredients (id, sku, name, type, unit, stock_qty, min_stock_alert, average_cost) VALUES ('${esc(ing.id)}', '${esc(ing.sku)}', '${esc(ing.name)}', '${esc(ing.type)}', '${esc(ing.unit)}', ${ing.stockQty}, ${ing.minStockAlert}, ${ing.averageCost}) ON CONFLICT (id) DO UPDATE SET stock_qty = EXCLUDED.stock_qty, average_cost = EXCLUDED.average_cost;`
      );
    }

    for (const acc of db.accountsCoA.values()) {
      lines.push(
        `INSERT INTO public.pos_accounts_coa (code, name, category, balance) VALUES ('${esc(acc.code)}', '${esc(acc.name)}', '${esc(acc.category)}', ${Math.round(acc.balance)}) ON CONFLICT (code) DO UPDATE SET balance = EXCLUDED.balance;`
      );
    }

    for (const o of db.orders.values()) {
      const jsonStr = esc(JSON.stringify(o));
      const custName = (o.customerName || '').trim() || 'Pelanggan Umum';
      const itemsSummary = (o.items || []).map(item => `${item.quantity}x ${item.name}`).join(', ') || '-';
      lines.push(
        `INSERT INTO public.pos_orders (id, order_number, customer_name, user_uid, table_id, table_name, sales_channel, subtotal, total, payment_status, fulfillment_status, payment_method, payload_json) VALUES ('${esc(o.id)}', '${esc(o.orderNumber)}', '${esc(custName)}', ${o.verifiedBy ? `'${esc(o.verifiedBy)}'` : 'NULL'}, '${esc(o.tableId)}', '${esc(o.tableName)}', '${esc(o.salesChannel || 'dine_in')}', ${o.subtotal}, ${o.total}, '${esc(o.paymentStatus)}', '${esc(o.fulfillmentStatus)}', ${o.paymentMethod ? `'${esc(o.paymentMethod)}'` : 'NULL'}, '${jsonStr}'::jsonb) ON CONFLICT (id) DO UPDATE SET order_number = EXCLUDED.order_number, customer_name = EXCLUDED.customer_name, subtotal = EXCLUDED.subtotal, total = EXCLUDED.total, payment_status = EXCLUDED.payment_status, fulfillment_status = EXCLUDED.fulfillment_status, payment_method = EXCLUDED.payment_method, payload_json = EXCLUDED.payload_json;`
      );
      lines.push(
        `INSERT INTO public.pos_customer_orders (id, order_number, customer_name, table_id, table_name, sales_channel, items_summary, total, payment_status, fulfillment_status) VALUES ('${esc(o.id)}', '${esc(o.orderNumber)}', '${esc(custName)}', '${esc(o.tableId)}', '${esc(o.tableName)}', '${esc(o.salesChannel || 'dine_in')}', '${esc(itemsSummary)}', ${o.total}, '${esc(o.paymentStatus)}', '${esc(o.fulfillmentStatus)}') ON CONFLICT (id) DO UPDATE SET order_number = EXCLUDED.order_number, customer_name = EXCLUDED.customer_name, table_id = EXCLUDED.table_id, table_name = EXCLUDED.table_name, items_summary = EXCLUDED.items_summary, total = EXCLUDED.total, payment_status = EXCLUDED.payment_status, fulfillment_status = EXCLUDED.fulfillment_status;`
      );
    }

    res.setHeader('Content-Type', 'application/sql; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="warkop_pts69_live_supabase_dump.sql"');
    res.send(lines.join('\n'));
  });

  // ==========================================
  // 8. PRD TEST RUNNER API (Section 14)
  // ==========================================

  app.post('/api/run-tests', (_req: Request, res: Response) => {
    const testResults = runPrdTestSuite();
    const passedCount = testResults.filter(t => t.status === 'passed').length;
    res.json({
      total: testResults.length,
      passed: passedCount,
      failed: testResults.length - passedCount,
      allPassed: passedCount === testResults.length,
      results: testResults
    });
  });

  // ==========================================
  // 9. VITE DEV SERVER / STATIC ASSETS
  // ==========================================

  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req: Request, res: Response, next: NextFunction) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Warkop PTS 69] Server running on http://0.0.0.0:${PORT}`);
    console.log(`[Warkop PTS 69] Timezone: Asia/Jakarta (WIB)`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
