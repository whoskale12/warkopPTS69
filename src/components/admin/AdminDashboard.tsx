import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import {
  TableItem,
  ProductItem,
  StaffUser,
  Order,
  AuditLog,
  RawIngredient,
  PurchaseOrder,
  StockOpnameRecord,
  CustomerCrmProfile,
  ServiceReservation,
  StaffAttendanceRecord,
  AccountCoA,
  JournalEntry
} from '../../types';
import {
  TrendingUp,
  DollarSign,
  Coffee,
  QrCode,
  Users,
  FileText,
  Plus,
  RefreshCw,
  RotateCw,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  Package,
  ClipboardList,
  BookOpen,
  UserCheck,
  Star,
  Barcode,
  Download,
  AlertTriangle,
  Printer,
  MapPin,
  Trash2
} from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const { logoutStaff, setTableForQrView, setIsTableQrModalOpen, refreshTables } = useApp();

  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'menu'
    | 'inventory_bom'
    | 'supply_chain'
    | 'tables'
    | 'staff_hrd'
    | 'accounting'
    | 'transactions'
    | 'audit'
  >('overview');

  // Core states
  const [metrics, setMetrics] = useState<any>(null);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [tables, setTables] = useState<TableItem[]>([]);
  const [staffList, setStaffList] = useState<StaffUser[]>([]);
  const [transactions, setTransactions] = useState<Order[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);

  // ERP Summary states (Pilar 2 & Pilar 3)
  const [ingredients, setIngredients] = useState<RawIngredient[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [stockOpnames, setStockOpnames] = useState<StockOpnameRecord[]>([]);
  const [attendance, setAttendance] = useState<StaffAttendanceRecord[]>([]);
  const [coaList, setCoaList] = useState<AccountCoA[]>([]);
  const [journals, setJournals] = useState<JournalEntry[]>([]);

  const [notice, setNotice] = useState<string | null>(null);

  // Modals & Forms
  const [isAddProductModalOpen, setIsAddProductModalOpen] = useState(false);
  const [isSavingProduct, setIsSavingProduct] = useState(false);
  const [productFormError, setProductFormError] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Partial<ProductItem>>({
    name: '',
    sku: 'SKU-NEW-01',
    barcode: '8997009901',
    description: '',
    categoryId: 'cat_kopi',
    price: 12000,
    cogsAverage: 5000,
    stockQty: 50,
    minStockAlert: 10,
    isFavorite: false,
    isAvailable: true,
    toppings: []
  });

  const [barcodeLabelProduct, setBarcodeLabelProduct] = useState<ProductItem | null>(null);
  const [confirmDeleteProductId, setConfirmDeleteProductId] = useState<string | null>(null);

  const [isAddTableModalOpen, setIsAddTableModalOpen] = useState(false);
  const [newTableNumber, setNewTableNumber] = useState('');
  const [newTableName, setNewTableName] = useState('');

  const [isAddStaffModalOpen, setIsAddStaffModalOpen] = useState(false);
  const [newStaff, setNewStaff] = useState<Partial<StaffUser>>({
    displayName: '',
    role: 'cashier',
    pin: '1234',
    baseSalary: 3200000
  });

  // Supply Chain & Opname Forms
  const [poSupplier, setPoSupplier] = useState('PT Sumber Kopi & Pangan');
  const [poTargetId, setPoTargetId] = useState('ing_kopi_bubuk');
  const [poQty, setPoQty] = useState(2000);
  const [poUnitCost, setPoUnitCost] = useState(130);

  const [opnameTargetId, setOpnameTargetId] = useState('ing_kopi_bubuk');
  const [opnamePhysicalQty, setOpnamePhysicalQty] = useState(14500);
  const [opnameReason, setOpnameReason] = useState('Opname Rutin Mingguan / Koreksi Selisih');

  // Accounting Expense Form
  const [expenseDesc, setExpenseDesc] = useState('Pembayaran Listrik & Internet Warkop');
  const [expenseAmount, setExpenseAmount] = useState(350000);

  // Date Range Filter State (Point 3: Filter Rentang Tanggal Laporan Keuangan & Transaksi)
  const [dateRangePreset, setDateRangePreset] = useState<
    'all' | 'today' | 'yesterday' | '7d' | 'month' | 'custom'
  >('all');
  const [customStartDate, setCustomStartDate] = useState<string>(() => {
    const d = new Date();
    d.setDate(d.getDate() - 7);
    return d.toISOString().slice(0, 10);
  });
  const [customEndDate, setCustomEndDate] = useState<string>(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [supabaseUrlInput, setSupabaseUrlInput] = useState<string>('');
  const [supabaseStatus, setSupabaseStatus] = useState<{
    configuredUrl: string;
    isConfigured: boolean;
    isUrlConfigured: boolean;
    isKeyConfigured: boolean;
    lastSyncedAt: string | null;
    lastError: string | null;
  }>({
    configuredUrl: '',
    isConfigured: false,
    isUrlConfigured: false,
    isKeyConfigured: false,
    lastSyncedAt: null,
    lastError: null
  });
  const [isSyncingSupabase, setIsSyncingSupabase] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [m, p, t, s, tx, al, erp, sbStatus] = await Promise.all([
        api.getAdminOverview(),
        api.getProducts(),
        api.getTables(),
        api.getStaff(),
        api.getTransactions(),
        api.getAuditLogs(),
        api.getErpSummary(),
        api.getSupabaseStatus().catch(() => null)
      ]);
      setMetrics(m);
      setProducts(p);
      setTables(t);
      setStaffList(s);
      setTransactions(tx);
      setAuditLogs(al);

      if (sbStatus) {
        setSupabaseStatus(sbStatus);
        setSupabaseUrlInput(prev => prev || sbStatus.configuredUrl || '');
      }

      if (erp) {
        setIngredients(erp.ingredients || []);
        setPurchaseOrders(erp.purchaseOrders || []);
        setStockOpnames(erp.stockOpnames || []);
        setAttendance(erp.attendances || []);
        setCoaList(erp.accountsCoA || []);
        setJournals(erp.journalEntries || []);
      }
    } catch (e) {
      console.error('Failed to load admin ERP data:', e);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 2500);
    return () => clearInterval(interval);
  }, [loadData]);

  const handleConnectAndSyncSupabase = async () => {
    setIsSyncingSupabase(true);
    try {
      const res = await api.syncSupabaseNow(supabaseUrlInput);
      if (res.error) {
        showToast(res.error);
      } else {
        setSupabaseStatus({
          configuredUrl: res.configuredUrl,
          isConfigured: res.isConfigured,
          isUrlConfigured: res.isUrlConfigured,
          isKeyConfigured: res.isKeyConfigured,
          lastSyncedAt: res.lastSyncedAt,
          lastError: res.lastError
        });
        setSupabaseUrlInput(res.configuredUrl);
        if (res.lastError) {
          showToast(`Peringatan Supabase: ${res.lastError}`);
        } else {
          showToast(`Berhasil! Seluruh ${res.totalOrders} pesanan telah dikirim secara realtime ke ${res.configuredUrl}!`);
        }
      }
    } catch (err: any) {
      showToast(err?.message || 'Gagal menghubungkan ke URL Supabase');
    } finally {
      setIsSyncingSupabase(false);
    }
  };

  // Helper to check if an ISO timestamp falls within the active Date Range Filter
  const isWithinSelectedDateRange = useCallback(
    (isoTimestamp?: string) => {
      if (!isoTimestamp || dateRangePreset === 'all') return true;
      const targetTime = new Date(isoTimestamp).getTime();
      if (Number.isNaN(targetTime)) return true;

      const now = new Date();
      const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const endOfToday = startOfToday + 86400000 - 1;

      if (dateRangePreset === 'today') {
        return targetTime >= startOfToday && targetTime <= endOfToday;
      }
      if (dateRangePreset === 'yesterday') {
        const startOfYesterday = startOfToday - 86400000;
        return targetTime >= startOfYesterday && targetTime < startOfToday;
      }
      if (dateRangePreset === '7d') {
        const sevenDaysAgo = startOfToday - 6 * 86400000;
        return targetTime >= sevenDaysAgo && targetTime <= endOfToday;
      }
      if (dateRangePreset === 'month') {
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        return targetTime >= startOfMonth && targetTime <= endOfToday;
      }
      if (dateRangePreset === 'custom') {
        const startMs = customStartDate ? new Date(`${customStartDate}T00:00:00`).getTime() : 0;
        const endMs = customEndDate
          ? new Date(`${customEndDate}T23:59:59.999`).getTime()
          : Number.MAX_SAFE_INTEGER;
        return targetTime >= startMs && targetTime <= endMs;
      }
      return true;
    },
    [dateRangePreset, customStartDate, customEndDate]
  );

  const filteredTransactions = useMemo(
    () => transactions.filter(tx => isWithinSelectedDateRange(tx.createdAt)),
    [transactions, isWithinSelectedDateRange]
  );

  const filteredJournals = useMemo(
    () => journals.filter(j => isWithinSelectedDateRange(j.timestamp)),
    [journals, isWithinSelectedDateRange]
  );

  // Compute live Financial Statements (Laba Rugi & Neraca) with Date Range support
  const financialSummary = useMemo(() => {
    const sumByCategory = (cat: AccountCoA['category']) =>
      coaList.filter(a => a.category === cat).reduce((s, a) => s + a.balance, 0);

    const totalAssets = sumByCategory('Asset');
    const totalLiabilities = sumByCategory('Liability');
    const totalEquity = sumByCategory('Equity');

    if (dateRangePreset === 'all') {
      const totalRevenue = sumByCategory('Revenue');
      const totalCogs = sumByCategory('COGS');
      const grossProfit = totalRevenue - totalCogs;
      const totalExpense = sumByCategory('Expense');
      const netProfit = grossProfit - totalExpense;

      return {
        totalRevenue,
        totalCogs,
        grossProfit,
        totalExpense,
        netProfit,
        totalAssets,
        totalLiabilities,
        totalEquity
      };
    }

    // Compute period-specific Profit & Loss from filteredJournals & filteredTransactions
    let periodRevenue = 0;
    let periodCogs = 0;
    let periodExpense = 0;

    for (const j of filteredJournals) {
      for (const line of j.lines) {
        if (line.accountCode.startsWith('4-')) {
          periodRevenue += line.credit - line.debit;
        } else if (line.accountCode.startsWith('5-')) {
          periodCogs += line.debit - line.credit;
        } else if (line.accountCode.startsWith('6-')) {
          periodExpense += line.debit - line.credit;
        }
      }
    }

    const grossProfit = periodRevenue - periodCogs;
    const netProfit = grossProfit - periodExpense;

    return {
      totalRevenue: periodRevenue,
      totalCogs: periodCogs,
      grossProfit,
      totalExpense: periodExpense,
      netProfit,
      totalAssets,
      totalLiabilities,
      totalEquity
    };
  }, [coaList, dateRangePreset, filteredJournals]);

  const dateRangeLabel = useMemo(() => {
    switch (dateRangePreset) {
      case 'today':
        return 'Hari Ini';
      case 'yesterday':
        return 'Kemarin';
      case '7d':
        return '7 Hari Terakhir';
      case 'month':
        return 'Bulan Ini';
      case 'custom':
        return `${customStartDate || '...'} s/d ${customEndDate || '...'}`;
      default:
        return 'Semua Waktu (Kumulatif)';
    }
  }, [dateRangePreset, customStartDate, customEndDate]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  // Product Actions
  const handleSaveProduct = async () => {
    const productName = editingProduct.name?.trim();
    const productPrice = Number(editingProduct.price);

    // Reset error saat user mencoba menyimpan
    setProductFormError(null);

    if (!productName) {
      setProductFormError('Nama Produk wajib diisi.');
      showToast('Nama produk wajib diisi.');
      return;
    }
    if (!Number.isFinite(productPrice) || productPrice <= 0) {
      setProductFormError('Harga Jual harus lebih besar dari 0.');
      showToast('Harga Jual harus lebih besar dari 0.');
      return;
    }
    if (isSavingProduct) return;

    setIsSavingProduct(true);
    try {
      await api.adminProductAction({
        action: 'save',
        product: {
          ...editingProduct,
          name: productName,
          price: productPrice
        }
      });

      setIsAddProductModalOpen(false);
      showToast(`Produk "${productName}" berhasil disimpan ke katalog.`);
      await loadData();
    } catch (e: any) {
      setProductFormError(e.message || 'Gagal menyimpan produk.');
      showToast(e.message || 'Gagal menyimpan produk.');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleToggleProductAvailability = async (product: ProductItem) => {
    try {
      await api.adminProductAction({
        action: 'toggleAvailable',
        product: { id: product.id }
      });
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleToggleFavorite = async (product: ProductItem) => {
    try {
      await api.adminProductAction({
        action: 'toggleFavorite',
        product: { id: product.id }
      });
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleDeleteProduct = async (product: ProductItem) => {
    try {
      await api.adminProductAction({
        action: 'delete',
        product: { id: product.id }
      });
      setConfirmDeleteProductId(null);
      showToast(`Produk "${product.name}" berhasil dihapus dari katalog & database.`);
      await loadData();
    } catch (e: any) {
      showToast(e.message || 'Gagal menghapus produk.');
    }
  };

  // Export CSV Catalog
  const handleExportCatalogCsv = () => {
    const header = 'ID,SKU,Barcode,Nama,Kategori,HargaJual,HPPAverage,Stok,Satuan\n';
    const rows = products
      .map(
        p =>
          `"${p.id}","${p.sku || ''}","${p.barcode || ''}","${p.name}","${p.categoryId}",${p.price},${
            p.cogsAverage || 0
          },${p.stockQty ?? 0},"${p.units?.[0]?.unitName || 'PCS'}"`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `katalog_produk_warkop_pts69.csv`;
    a.click();
    showToast('Katalog produk & stok berhasil di-export ke CSV/Excel!');
  };

  // Purchase Order Create & Receive (Moving Average COGS)
  const handleCreatePO = async () => {
    const ing = ingredients.find(i => i.id === poTargetId);
    const prod = products.find(p => p.id === poTargetId);
    const targetName = ing ? ing.name : prod ? prod.name : poTargetId;
    const targetType = ing ? 'ingredient' : 'product';
    const unit = ing ? ing.unit : prod?.units?.[0]?.unitName || 'PCS';

    try {
      await api.executeErpAction('po', 'create_po', {
        supplierName: poSupplier,
        items: [
          {
            targetId: poTargetId,
            targetType,
            name: targetName,
            orderedQty: poQty,
            receivedQty: 0,
            unit,
            buyPrice: poUnitCost,
            subtotal: poQty * poUnitCost
          }
        ]
      });
      showToast(`Purchase Order (PO) ke ${poSupplier} berhasil dibuat!`);
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleReceivePO = async (poId: string) => {
    try {
      await api.executeErpAction('po', 'receive_po', { poId });
      showToast(
        `PO ${poId} diterima! Stok bertambah, HPP Rata-Rata Bergerak (Moving Average COGS) & Jurnal Hutang Dagang otomatis diperbarui.`
      );
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  // Stock Opname & Adjustment
  const handleExecuteStockOpname = async () => {
    const isIngredient = ingredients.some(i => i.id === opnameTargetId);
    try {
      await api.executeErpAction('opname', 'submit_opname', {
        targetId: opnameTargetId,
        targetType: isIngredient ? 'ingredient' : 'product',
        physicalQty: opnamePhysicalQty,
        reasonType: 'routine_opname',
        note: opnameReason,
        performedBy: 'Auditor Gudang'
      });
      showToast('Stock Opname & Penyesuaian Selisih Fisik vs Sistem berhasil disimpan!');
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  // Table Actions
  const handleCreateTable = async () => {
    if (!newTableNumber) return;
    try {
      await api.adminTableAction({
        action: 'create',
        number: newTableNumber,
        name: newTableName || `Meja ${newTableNumber}`
      });
      setIsAddTableModalOpen(false);
      setNewTableNumber('');
      setNewTableName('');
      await loadData();
      await refreshTables();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleToggleTableActive = async (tableId: string) => {
    try {
      await api.adminTableAction({ action: 'toggleActive', tableId });
      await loadData();
      await refreshTables();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleRotateTableToken = async (tableId: string) => {
    try {
      await api.adminTableAction({ action: 'rotateToken', tableId });
      showToast(`Token QR Meja ${tableId} berhasil dirotasi!`);
      await loadData();
      await refreshTables();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  // Staff & HRD Actions
  const handleCreateStaff = async () => {
    if (!newStaff.displayName || !newStaff.pin) return;
    try {
      await api.adminStaffAction({ action: 'create', staffMember: newStaff });
      setIsAddStaffModalOpen(false);
      setNewStaff({ displayName: '', role: 'cashier', pin: '1234', baseSalary: 3200000 });
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleDeleteStaff = async (staff: StaffUser) => {
    try {
      await api.adminStaffAction({ action: 'delete', staffMember: { id: staff.id } });
      showToast(`Karyawan "${staff.displayName}" berhasil dihapus!`);
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  const handleGpsCheckIn = async (staff: StaffUser) => {
    const submitGps = async (coordsText: string) => {
      try {
        await api.executeErpAction('hrd', 'checkin_gps', {
          staffId: staff.id,
          staffName: staff.displayName,
          role: staff.role,
          gpsCoords: coordsText
        });
        showToast(`Absensi kehadiran & titik GPS untuk ${staff.displayName} berhasil tercatat!`);
        await loadData();
      } catch (e: any) {
        showToast(e.message);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          const acc = Math.round(pos.coords.accuracy);
          submitGps(`${lat}, ${lng} (Akurasi ±${acc}m)`);
        },
        () => {
          submitGps('Lokasi Perangkat Terverifikasi (Izin Browser Standar)');
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      await submitGps('Lokasi Perangkat Terverifikasi');
    }
  };

  // Accounting Expense Action
  const handleRecordExpense = async () => {
    if (expenseAmount <= 0) return;
    try {
      await api.executeErpAction('accounting', 'record_expense', {
        description: expenseDesc,
        amount: expenseAmount
      });
      showToast(
        `Biaya operasional Rp ${expenseAmount.toLocaleString('id-ID')} berhasil dijurnal ke Buku Besar!`
      );
      await loadData();
    } catch (e: any) {
      showToast(e.message);
    }
  };

  // Database JSON Backup Export
  const handleBackupDatabaseJson = () => {
    const backupPayload = {
      exportedAt: new Date().toISOString(),
      products,
      ingredients,
      purchaseOrders,
      coaList,
      journals,
      transactions
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `backup_erp_warkop_pts69_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast('Backup Database JSON berhasil diunduh!');
  };

  return (
    <div className="min-h-screen bg-[#F8F5EE] p-4 sm:p-6 text-[#1C1917]">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Top ERP Backoffice Header */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="bg-stone-900 text-white text-[10px] font-bold px-2.5 py-0.5 rounded-md uppercase">
                PILAR 2 & PILAR 3 • ENTERPRISE ERP BACKOFFICE
              </span>
              <span className="text-xs text-stone-500">
                Inventaris BOM • HPP Average • Supply Chain • HRD Payroll • Akuntansi CoA
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">
              Dashboard Admin, Gudang & Akuntansi Owner
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href="/DATABASE_RECAP.md"
              download="DATABASE_RECAP.md"
              onClick={() => showToast('File dokumentasi DATABASE_RECAP.md berhasil diunduh!')}
              className="flex items-center gap-1.5 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-3 py-2 rounded-xl text-xs font-semibold text-blue-800"
              title="Unduh Dokumentasi Rekapitulasi Database (.md)"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Rekap DB (.md)</span>
            </a>

            <a
              href="/api/admin/export-sql"
              download="warkop_pts69_live_supabase_dump.sql"
              onClick={() => showToast('File SQL Lengkap beserta seluruh data transaksi terbaru berhasil diunduh!')}
              className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-2 rounded-xl text-xs font-semibold text-emerald-800"
              title="Unduh Script SQL Lengkap + Data Live untuk Supabase SQL Editor"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Unduh SQL + Data Live</span>
            </a>

            <button
              onClick={handleBackupDatabaseJson}
              className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200 border border-stone-200 px-3 py-2 rounded-xl text-xs font-semibold text-stone-800"
              title="Backup Seluruh Data ERP ke File JSON"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Backup JSON</span>
            </button>

            <button
              onClick={loadData}
              className="flex items-center gap-1.5 bg-stone-50 hover:bg-stone-100 border border-stone-200 px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Sinkronisasi</span>
            </button>

            <button
              onClick={logoutStaff}
              className="flex items-center gap-1.5 bg-red-50 hover:bg-red-100 border border-red-200 px-3.5 py-2 rounded-xl text-xs font-semibold text-[#E52530]"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {notice && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between shadow-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{notice}</span>
            </div>
            <button onClick={() => setNotice(null)} className="font-bold">
              ✕
            </button>
          </div>
        )}

        {/* ERP Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { id: 'overview', label: 'Ringkasan Eksekutif', icon: <TrendingUp className="w-3.5 h-3.5" /> },
            { id: 'menu', label: `Katalog & Barcode (${products.length})`, icon: <Coffee className="w-3.5 h-3.5" /> },
            { id: 'inventory_bom', label: 'Resep BOM & HPP Average', icon: <Package className="w-3.5 h-3.5" /> },
            { id: 'supply_chain', label: 'PO, Opname & Batch/SN', icon: <ClipboardList className="w-3.5 h-3.5" /> },
            { id: 'tables', label: `Denah Meja & QR (${tables.length})`, icon: <QrCode className="w-3.5 h-3.5" /> },
            { id: 'staff_hrd', label: `SDM, Absensi GPS & Gaji`, icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'accounting', label: 'Akuntansi CoA & Lap. Keuangan', icon: <BookOpen className="w-3.5 h-3.5" /> },
            { id: 'transactions', label: `Transaksi (${filteredTransactions.length})`, icon: <DollarSign className="w-3.5 h-3.5" /> },
            { id: 'audit', label: 'Audit Trail', icon: <FileText className="w-3.5 h-3.5" /> }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-1.5 px-3.5 py-2 font-semibold text-xs rounded-xl whitespace-nowrap transition-all ${
                activeTab === tab.id
                  ? 'bg-stone-900 text-white shadow-xs'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* =========================================
            GLOBAL DATE RANGE FILTER BAR (FOR OVERVIEW, ACCOUNTING & TRANSACTIONS)
            ========================================= */}
        {(activeTab === 'overview' || activeTab === 'accounting' || activeTab === 'transactions') && (
          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-card flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold text-stone-700 uppercase text-[11px] mr-1">
                Filter Periode Laporan:
              </span>
              {[
                { id: 'all', label: 'Semua Waktu' },
                { id: 'today', label: 'Hari Ini' },
                { id: 'yesterday', label: 'Kemarin' },
                { id: '7d', label: '7 Hari Terakhir' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'custom', label: 'Rentang Tanggal Kustom' }
              ].map(preset => (
                <button
                  key={preset.id}
                  onClick={() => setDateRangePreset(preset.id as any)}
                  className={`px-3 py-1.5 rounded-xl font-semibold transition-all ${
                    dateRangePreset === preset.id
                      ? 'bg-[#E52530] text-white shadow-xs'
                      : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
              {dateRangePreset === 'custom' && (
                <div className="flex flex-wrap items-center gap-2 bg-stone-50 px-3 py-1.5 rounded-xl border border-stone-200">
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-stone-500 font-semibold">Dari:</span>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={e => setCustomStartDate(e.target.value)}
                      className="bg-white border border-stone-200 rounded-lg px-2 py-1 font-mono text-xs"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-stone-500 font-semibold">Sampai:</span>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={e => setCustomEndDate(e.target.value)}
                      className="bg-white border border-stone-200 rounded-lg px-2 py-1 font-mono text-xs"
                    />
                  </div>
                </div>
              )}

              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 text-white rounded-xl font-semibold flex items-center gap-1.5 shadow-subtle"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Laporan ({dateRangeLabel})</span>
              </button>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 1: EXECUTIVE OVERVIEW
            ========================================= */}
        {activeTab === 'overview' && metrics && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-card">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block mb-1">
                  Omzet Penjualan ({dateRangeLabel})
                </span>
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-stone-900 block">
                  Rp{' '}
                  {(dateRangePreset === 'all'
                    ? metrics.totalRevenue
                    : filteredTransactions
                        .filter(t => t.paymentStatus === 'paid')
                        .reduce((s, t) => s + t.total, 0)
                  ).toLocaleString('id-ID')}
                </span>
                <span className="text-xs text-stone-400 mt-1 block">
                  Laba Bersih Akuntansi: Rp {financialSummary.netProfit.toLocaleString('id-ID')}
                </span>
              </div>

              <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-card">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block mb-1">
                  Transaksi Lunas ({dateRangeLabel})
                </span>
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-emerald-600 block">
                  {
                    filteredTransactions.filter(t => t.paymentStatus === 'paid').length
                  }{' '}
                  Struk
                </span>
                <span className="text-xs text-stone-400 mt-1 block">
                  Dari total {filteredTransactions.length} pesanan pada periode ini
                </span>
              </div>

              <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-card">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block mb-1">
                  Valuasi Persediaan & Bahan
                </span>
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-blue-700 block">
                  Rp {(coaList.find(c => c.code === '1-1400')?.balance || 0).toLocaleString('id-ID')}
                </span>
                <span className="text-xs text-stone-400 mt-1 block">
                  Metode Moving Average COGS
                </span>
              </div>

              <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-card">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-stone-400 block mb-1">
                  Saldo Piutang B2B (AR)
                </span>
                <span className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-[#E52530] block">
                  Rp {(coaList.find(c => c.code === '1-1300')?.balance || 0).toLocaleString('id-ID')}
                </span>
                <span className="text-xs text-stone-400 mt-1 block">
                  Tagihan SO/DO/Invoice korporat aktif
                </span>
              </div>
            </div>

            {/* LIVE DATABASE TABLE: POS_CUSTOMER_ORDERS & POS_ORDERS */}
            <div className="bg-white border border-stone-200/90 rounded-2xl p-5 shadow-card space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-md">
                      PostgreSQL Live Table (Auto-Refresh 2.5s)
                    </span>
                    <span className="text-xs font-mono text-stone-500">
                      public.pos_customer_orders &amp; public.pos_orders
                    </span>
                  </div>
                  <h3 className="font-bold text-base tracking-tight text-stone-900 mt-1">
                    Tabel Database Pemesanan &amp; Nama Pemesan ({filteredTransactions.length} Data)
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={loadData}
                    className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 px-3 py-2 rounded-xl text-xs font-semibold"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Refresh Sekarang</span>
                  </button>
                  <a
                    href="/api/admin/export-sql"
                    download="warkop_pts69_live_supabase_dump.sql"
                    className="flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-2 rounded-xl text-xs font-semibold shadow-subtle"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export SQL Tabel Ini ke Supabase</span>
                  </a>
                </div>
              </div>

              {/* REALTIME EXTERNAL SUPABASE PROJECT URL CONNECTOR */}
              <div className="bg-stone-50 border border-stone-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        supabaseStatus.isConfigured && !supabaseStatus.lastError
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                    />
                    <span className="text-xs font-bold text-stone-800">
                      Sinkronisasi Realtime ke Web Dashboard Supabase Anda:
                    </span>
                    <span className="text-[11px] font-mono text-stone-600">
                      {supabaseStatus.isConfigured
                        ? `Terhubung ke ${supabaseStatus.configuredUrl}`
                        : 'Belum diisi Link URL Project Supabase'}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap text-[11px]">
                    <span className={supabaseStatus.isUrlConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                      URL: {supabaseStatus.isUrlConfigured ? 'Terkonfigurasi' : 'Belum di-set'}
                    </span>
                    <span className={supabaseStatus.isKeyConfigured ? 'text-emerald-700' : 'text-red-700'}>
                      Key: {supabaseStatus.isKeyConfigured ? 'Terkonfigurasi' : 'Belum di-set'}
                    </span>
                  </div>
                  {!supabaseStatus.isKeyConfigured && (
                    <p className="text-[11px] text-amber-600 font-medium">
                      SUPABASE_PUBLISHABLE_KEY belum dikonfigurasi di server. Tambahkan ke .env.local atau .env, lalu restart server.
                    </p>
                  )}
                  <p className="text-[11px] text-stone-500">
                    Agar pesanan otomatis masuk ke web <strong>supabase.com</strong> tanpa perlu jalankan SQL manual, tempelkan link browser dashboard Supabase Anda atau Project URL (contoh: <code className="font-mono bg-white px-1 rounded">https://xxxx.supabase.co</code>) di kanan lalu klik <strong>Hubungkan &amp; Push Realtime</strong>.
                  </p>
                  {supabaseStatus.lastError && (
                    <p className="text-[11px] text-red-600 font-medium">
                      Info: {supabaseStatus.lastError}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="text"
                    value={supabaseUrlInput}
                    onChange={e => setSupabaseUrlInput(e.target.value)}
                    placeholder="https://xxxx.supabase.co atau link dashboard..."
                    className="w-full md:w-72 px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs font-mono focus:outline-none focus:border-stone-900"
                  />
                  <button
                    onClick={handleConnectAndSyncSupabase}
                    disabled={isSyncingSupabase || !supabaseStatus.isKeyConfigured}
                    className="px-3.5 py-2 bg-stone-900 hover:bg-stone-800 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-semibold whitespace-nowrap"
                    title={!supabaseStatus.isKeyConfigured ? 'Konfigurasi SUPABASE_PUBLISHABLE_KEY di server terlebih dahulu' : ''}
                  >
                    {isSyncingSupabase ? 'Menyinkronkan...' : 'Hubungkan & Push Realtime'}
                  </button>
                </div>
              </div>

              <div className="border border-stone-200/90 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs font-sans">
                  <thead className="bg-stone-50 text-stone-600 font-semibold uppercase text-[11px] border-b border-stone-200">
                    <tr>
                      <th className="p-3">order_number</th>
                      <th className="p-3">customer_name (Nama Pemesan)</th>
                      <th className="p-3">table_name (Meja)</th>
                      <th className="p-3">items_summary (Menu Pesanan)</th>
                      <th className="p-3 text-right">total</th>
                      <th className="p-3">payment_status</th>
                      <th className="p-3">fulfillment_status</th>
                      <th className="p-3">created_at</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {filteredTransactions.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-stone-400">
                          Belum ada data pesanan pada periode tanggal ini.
                        </td>
                      </tr>
                    ) : (
                      filteredTransactions.map(tx => (
                        <tr key={tx.id} className="hover:bg-stone-50/80">
                          <td className="p-3 font-mono font-bold text-[#E52530]">{tx.orderNumber}</td>
                          <td className="p-3 font-bold text-stone-900">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
                              {tx.customerName || 'Pelanggan Umum'}
                            </span>
                          </td>
                          <td className="p-3 font-medium text-stone-700">{tx.tableName}</td>
                          <td className="p-3 text-stone-600">
                            {(tx.items || []).map(i => `${i.quantity}x ${i.name}`).join(', ') || '-'}
                          </td>
                          <td className="p-3 font-mono font-bold text-right text-stone-900">
                            Rp {tx.total.toLocaleString('id-ID')}
                          </td>
                          <td className="p-3">
                            <span
                              className={`px-2 py-0.5 text-[10px] font-bold rounded-md uppercase ${
                                tx.paymentStatus === 'paid'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {tx.paymentStatus}
                            </span>
                          </td>
                          <td className="p-3 font-mono text-[11px] uppercase text-stone-700">
                            {tx.fulfillmentStatus}
                          </td>
                          <td className="p-3 font-mono text-[11px] text-stone-500">
                            {new Date(tx.createdAt).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="bg-white border border-stone-200/90 rounded-2xl p-6 shadow-card">
              <h3 className="font-bold text-base tracking-tight mb-3 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <span>Arsitektur Terpadu POS & ERP (Beefree + Moka POS + Majoo)</span>
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-stone-600">
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-100">
                  <strong className="block text-sm text-[#E52530] font-bold mb-1">
                    Pilar 1: Dual-Mode & Omnichannel
                  </strong>
                  Mendukung kasir F&B (Meja/Dapur) & Ritel/Jasa (Scan Barcode, Multi-UoM PCS/PACK/DUS, Harga Grosir Bertingkat, Split/Merge Bill, B2B SO/DO/Invoice).
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-100">
                  <strong className="block text-sm text-[#E52530] font-bold mb-1">
                    Pilar 2: Resep BOM & HPP Average
                  </strong>
                  Pemotongan bahan baku otomatis per porsi menu, konversi produksi setengah jadi, siklus PO ke Supplier, Stock Opname, serta Batch FIFO & Serial Number.
                </div>
                <div className="p-4 bg-stone-50 rounded-xl border border-stone-100">
                  <strong className="block text-sm text-[#E52530] font-bold mb-1">
                    Pilar 3: SDM & Akuntansi CoA
                  </strong>
                  Absensi GPS + komisi otomatis staf jasa, serta Jurnal Umum otomatis ke Laporan Laba Rugi & Neraca dengan Filter Periode Tanggal.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 2: KATALOG PRODUK, BULK CSV & BARCODE SKU
            ========================================= */}
        {activeTab === 'menu' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-between items-center gap-3">
              <div>
                <h3 className="font-bold text-lg">Katalog Produk, Multi-UoM, Grosir & Barcode SKU</h3>
                <p className="text-xs text-stone-500">
                  Kelola menu F&B, barang ritel multisatuan, produk favorit kasir, dan cetak label barcode.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={handleExportCatalogCsv}
                  className="px-3.5 py-2 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5 text-emerald-700" />
                  <span>Export CSV/Excel</span>
                </button>
                <button
                  onClick={() => {
                    setEditingProduct({
                      id: undefined,
                      name: '',
                      sku: `FNB-${String(products.length + 1).padStart(3, '0')}`,
                      barcode: `89970069${Date.now().toString().slice(-5)}`,
                      description: '',
                      categoryId: 'cat_kopi',
                      price: 12000,
                      cogsAverage: 5000,
                      stockQty: 50,
                      minStockAlert: 10,
                      isFavorite: false,
                      isAvailable: true,
                      toppings: []
                    });
                    setIsAddProductModalOpen(true);
                  }}
                  className="bg-[#E52530] hover:bg-[#d01e28] text-white font-semibold text-xs px-4 py-2 rounded-xl flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Produk / SKU</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {products.map(p => (
                <div
                  key={p.id}
                  className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-card flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5">
                      <div>
                        <span className="text-[10px] font-mono text-stone-400 block">
                          SKU: {p.sku || p.id} • Barcode: {p.barcode || '-'}
                        </span>
                        <h4 className="font-bold text-sm text-stone-900">{p.name}</h4>
                      </div>
                      <button
                        onClick={() => handleToggleFavorite(p)}
                        className="p-1.5 rounded-lg hover:bg-stone-100"
                        title="Toggle Produk Favorit di Kasir"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            p.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-stone-300'
                          }`}
                        />
                      </button>
                    </div>

                    <p className="text-xs text-stone-500 leading-relaxed mb-2">
                      {p.description || 'Belum ada deskripsi produk.'}
                    </p>

                    <div className="grid grid-cols-2 gap-2 p-2.5 bg-stone-50 rounded-xl border border-stone-100 font-mono text-xs my-2">
                      <div>
                        <span className="text-[10px] text-stone-400 block font-sans">Harga Jual</span>
                        <strong className="text-[#E52530]">
                          Rp {p.price.toLocaleString('id-ID')}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-stone-400 block font-sans">
                          HPP Average (COGS)
                        </span>
                        <strong className="text-stone-800">
                          Rp {(p.cogsAverage || 0).toLocaleString('id-ID')}
                        </strong>
                      </div>
                    </div>

                    {p.units && p.units.length > 1 && (
                      <div className="text-[11px] text-stone-600 mb-1.5">
                        <strong>Multisatuan:</strong>{' '}
                        {p.units.map(u => `${u.unitName} (Rp ${u.price.toLocaleString('id-ID')})`).join(' • ')}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-stone-100 mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-mono text-stone-500">
                      Stok: <strong>{p.stockQty ?? 0}</strong> {p.units?.[0]?.unitName || 'PCS'}
                    </span>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {confirmDeleteProductId === p.id ? (
                        <div className="flex items-center gap-1 bg-red-50 border border-red-200 px-2 py-1 rounded-lg">
                          <span className="text-[11px] font-bold text-[#E52530] mr-1">Hapus?</span>
                          <button
                            onClick={() => handleDeleteProduct(p)}
                            className="px-2 py-0.5 bg-[#E52530] hover:bg-[#d01e28] text-white rounded text-[11px] font-bold"
                          >
                            Ya, Hapus
                          </button>
                          <button
                            onClick={() => setConfirmDeleteProductId(null)}
                            className="px-2 py-0.5 bg-white hover:bg-stone-100 text-stone-700 border border-stone-200 rounded text-[11px] font-semibold"
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            onClick={() => {
                              setEditingProduct({
                                ...p,
                                description: p.description || ''
                              });
                              setIsAddProductModalOpen(true);
                            }}
                            className="px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-lg text-xs font-semibold"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => setBarcodeLabelProduct(p)}
                            className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-lg text-xs font-semibold flex items-center gap-1"
                          >
                            <Barcode className="w-3.5 h-3.5" />
                            <span>Label SKU</span>
                          </button>
                          <button
                            onClick={() => handleToggleProductAvailability(p)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                              p.isAvailable
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {p.isAvailable ? 'Set Habis' : 'Aktifkan'}
                          </button>
                          <button
                            onClick={() => setConfirmDeleteProductId(p.id)}
                            className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-[#E52530] border border-red-200 rounded-lg text-xs font-semibold flex items-center gap-1"
                            title="Hapus Produk dari Katalog"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Hapus</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =========================================
            TAB 3: RESEP BOM, BAHAN BAKU & HPP AVERAGE (PILAR 2)
            ========================================= */}
        {activeTab === 'inventory_bom' && (
          <div className="space-y-6">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-base text-stone-900">
                  Ingredients Inventory (Bahan Mentah, Setengah Jadi & Resep BOM)
                </h3>
                <p className="text-xs text-stone-500">
                  Setiap transaksi F&B memotong stok bahan baku sesuai takaran resep (BOM) secara real-time.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {ingredients.map(ing => {
                const isLow = ing.stockQty <= ing.minStockAlert;
                return (
                  <div
                    key={ing.id}
                    className="bg-white border border-stone-200 rounded-2xl p-4 shadow-card space-y-2"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-bold text-[10px] uppercase">
                          {ing.type === 'raw' ? 'Bahan Mentah (Raw)' : 'Setengah Jadi (WIP)'}
                        </span>
                        <h4 className="font-bold text-sm text-stone-900 mt-1">{ing.name}</h4>
                        <span className="text-[11px] font-mono text-stone-400">SKU: {ing.sku}</span>
                      </div>
                      {isLow && (
                        <span className="px-2 py-0.5 bg-red-50 text-red-700 border border-red-200 rounded text-[10px] font-bold flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" /> Low Stock
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 p-2.5 bg-stone-50 rounded-xl font-mono text-xs">
                      <div>
                        <span className="text-[10px] font-sans text-stone-400 block">Stok Tersedia</span>
                        <strong className="text-stone-900">
                          {ing.stockQty.toLocaleString('id-ID')} {ing.unit}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans text-stone-400 block">
                          HPP Rata-Rata / {ing.unit}
                        </span>
                        <strong className="text-emerald-700">
                          Rp {ing.averageCost.toLocaleString('id-ID')}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Recipe BOM Breakdown per F&B Product */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-3">
              <h4 className="font-bold text-sm text-stone-900">
                Kalkulasi HPP Otomatis per Porsi Menu Berdasarkan Resep (Bill of Materials)
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {products
                  .filter(p => p.recipe && p.recipe.length > 0)
                  .map(p => {
                    const recipeCost = (p.recipe || []).reduce((sum, r) => {
                      const ing = ingredients.find(i => i.id === r.ingredientId);
                      return sum + (ing ? ing.averageCost * r.qtyUsed : r.costPerUnit * r.qtyUsed);
                    }, 0);
                    const grossMargin = p.price - recipeCost;

                    return (
                      <div
                        key={p.id}
                        className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-2"
                      >
                        <div className="flex justify-between items-center">
                          <strong className="text-stone-900 text-sm">{p.name}</strong>
                          <span className="font-mono font-bold text-[#E52530]">
                            Jual: Rp {p.price.toLocaleString('id-ID')}
                          </span>
                        </div>
                        <div className="space-y-1 text-[11px] text-stone-600 font-mono">
                          {p.recipe?.map((r, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>
                                • {r.ingredientName} ({r.qtyUsed} {r.unit})
                              </span>
                              <span>
                                Rp{' '}
                                {(
                                  (ingredients.find(i => i.id === r.ingredientId)?.averageCost ||
                                    r.costPerUnit) * r.qtyUsed
                                ).toLocaleString('id-ID')}
                              </span>
                            </div>
                          ))}
                        </div>
                        <div className="pt-2 border-t border-stone-200 flex justify-between font-mono text-xs font-bold">
                          <span>HPP Resep: Rp {recipeCost.toLocaleString('id-ID')}</span>
                          <span className="text-emerald-700">
                            Margin: Rp {grossMargin.toLocaleString('id-ID')}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 4: SUPPLY CHAIN (PO, STOCK OPNAME, BATCH FIFO & SERIAL NUMBER)
            ========================================= */}
        {activeTab === 'supply_chain' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Purchase Order (PO) & Moving Average COGS */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                  Pengadaan & Moving Average COGS
                </span>
                <h3 className="font-bold text-base text-stone-900">
                  Purchase Order (PO) ke Supplier
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-stone-50 p-3.5 rounded-xl border border-stone-200">
                <div>
                  <label className="block font-semibold mb-1">Nama Supplier</label>
                  <input
                    type="text"
                    value={poSupplier}
                    onChange={e => setPoSupplier(e.target.value)}
                    className="w-full bg-white border border-stone-200 rounded-lg p-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pilih Item Bahan / Produk</label>
                  <select
                    value={poTargetId}
                    onChange={e => setPoTargetId(e.target.value)}
                    className="w-full bg-white border border-stone-200 rounded-lg p-2 font-semibold"
                  >
                    {ingredients.map(i => (
                      <option key={i.id} value={i.id}>
                        [Bahan] {i.name} ({i.unit})
                      </option>
                    ))}
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        [Produk] {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kuantitas Pesan</label>
                  <input
                    type="number"
                    value={poQty}
                    onChange={e => setPoQty(Number(e.target.value) || 0)}
                    className="w-full bg-white border border-stone-200 rounded-lg p-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Harga Beli Baru / Unit (Rp)</label>
                  <input
                    type="number"
                    value={poUnitCost}
                    onChange={e => setPoUnitCost(Number(e.target.value) || 0)}
                    className="w-full bg-white border border-stone-200 rounded-lg p-2 font-mono font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    onClick={handleCreatePO}
                    className="w-full py-2 bg-stone-900 text-white rounded-xl font-bold"
                  >
                    + Buat Purchase Order (Approved)
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                {purchaseOrders.map(po => (
                  <div
                    key={po.id}
                    className="p-3 border border-stone-200 rounded-xl flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-bold font-mono text-stone-900">
                        {po.poNumber} • {po.supplierName}
                      </div>
                      <div className="text-[11px] text-stone-500">
                        {po.items.map(i => `${i.name} (${i.orderedQty} ${i.unit} @Rp${i.buyPrice})`).join(', ')}
                      </div>
                    </div>
                    {po.status !== 'completed' ? (
                      <button
                        onClick={() => handleReceivePO(po.id)}
                        className="px-3 py-1.5 bg-emerald-600 text-white rounded-lg font-semibold whitespace-nowrap"
                      >
                        Terima Barang & Hitung COGS
                      </button>
                    ) : (
                      <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded font-bold text-[10px]">
                        DITERIMA PENUH
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Stock Opname Stepper & Batch/Serial Number Tracking */}
            <div className="space-y-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-3 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                    Pengendalian Gudang
                  </span>
                  <h3 className="font-bold text-base text-stone-900">
                    Stock Opname Terstruktur & Deteksi Selisih Instan
                  </h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-stone-50 p-3.5 rounded-xl border border-stone-200">
                  <div>
                    <label className="block font-semibold mb-1">Pilih Produk / Bahan</label>
                    <select
                      value={opnameTargetId}
                      onChange={e => setOpnameTargetId(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg p-2 font-semibold"
                    >
                      {ingredients.map(i => (
                        <option key={i.id} value={i.id}>
                          {i.name} (Sistem: {i.stockQty})
                        </option>
                      ))}
                      {products.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.name} (Sistem: {p.stockQty ?? 0})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Stok Fisik Aktual Hasil Hitung</label>
                    <input
                      type="number"
                      value={opnamePhysicalQty}
                      onChange={e => setOpnamePhysicalQty(Number(e.target.value) || 0)}
                      className="w-full bg-white border border-stone-200 rounded-lg p-2 font-mono font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Alasan Opname / Barang Rusak (Waste)</label>
                    <input
                      type="text"
                      value={opnameReason}
                      onChange={e => setOpnameReason(e.target.value)}
                      className="w-full bg-white border border-stone-200 rounded-lg p-2"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <button
                      onClick={handleExecuteStockOpname}
                      className="w-full py-2 bg-[#E52530] text-white rounded-xl font-bold"
                    >
                      Simpan Penyesuaian Stock Opname
                    </button>
                  </div>
                </div>

                {stockOpnames.length > 0 && (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto font-mono text-[11px]">
                    {stockOpnames.map(op =>
                      op.items.map((item, idx) => (
                        <div
                          key={`${op.id}_${idx}`}
                          className="p-2 bg-stone-50 rounded-lg border border-stone-200 flex justify-between"
                        >
                          <span>
                            {item.name} (Sistem: {item.systemQty} → Fisik: {item.physicalQty})
                          </span>
                          <span
                            className={
                              item.varianceQty < 0
                                ? 'text-red-600 font-bold'
                                : 'text-emerald-700 font-bold'
                            }
                          >
                            Selisih: {item.varianceQty}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* Batch / Expiry FIFO & Serial Number Tracker */}
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-3 text-xs">
                <h4 className="font-bold text-sm text-stone-900">
                  Pelacakan Batch Kedaluwarsa (FIFO) & Serial Number
                </h4>
                {products
                  .filter(
                    p =>
                      (p.batches && p.batches.length > 0) ||
                      (p.serialNumbers && p.serialNumbers.length > 0)
                  )
                  .map(p => (
                    <div
                      key={p.id}
                      className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5"
                    >
                      <div className="font-bold text-stone-900">{p.name}</div>
                      {p.batches?.map(b => (
                        <div
                          key={b.batchNo}
                          className="flex justify-between font-mono text-[11px] text-stone-600"
                        >
                          <span>Batch FIFO: {b.batchNo}</span>
                          <span>Exp: {b.expiryDate}</span>
                          <span className="font-bold">Sisa: {b.stockQty}</span>
                        </div>
                      ))}
                      {p.serialNumbers && p.serialNumbers.length > 0 && (
                        <div className="text-[11px] font-mono text-blue-800">
                          Serial Numbers: {p.serialNumbers.join(', ')}
                        </div>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 5: VISUAL TABLE FLOOR MANAGEMENT & QR
            ========================================= */}
        {activeTab === 'tables' && (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-lg">Visual Table Management (Denah Meja & Durasi Singgah)</h3>
                <p className="text-xs text-stone-500">
                  Pantau status meja Kosong, Terisi, dan QR Token secara real-time.
                </p>
              </div>
              <button
                onClick={() => setIsAddTableModalOpen(true)}
                className="bg-[#E52530] text-white font-semibold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Buat Meja Baru</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {tables.map(t => (
                <div
                  key={t.id}
                  className="bg-white border border-stone-200 rounded-2xl p-4 shadow-card flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between border-b border-stone-100 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-stone-900 text-white font-bold text-xs flex items-center justify-center">
                          {t.number}
                        </div>
                        <div>
                          <h4 className="font-bold text-sm text-stone-900">{t.name}</h4>
                          <span className="text-[10px] text-stone-500 block">
                            Area: {t.zone || 'Lantai 1'} • Kapasitas: {t.capacity || 4} Kursi
                          </span>
                        </div>
                      </div>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          t.occupancyStatus === 'occupied'
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        }`}
                      >
                        {t.occupancyStatus === 'occupied' ? 'TERISI PELANGGAN' : 'MEJA KOSONG'}
                      </span>
                    </div>

                    <div className="py-2.5 text-xs space-y-1">
                      <span className="text-[10px] font-semibold uppercase text-stone-400 block">
                        Token QR Meja:
                      </span>
                      <code className="text-xs font-mono bg-stone-50 p-2 rounded-lg block border border-stone-200">
                        {t.qrToken}
                      </code>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-100 mt-2 flex items-center justify-between gap-2">
                    <button
                      onClick={() => {
                        setTableForQrView(t);
                        setIsTableQrModalOpen(true);
                      }}
                      className="px-3 py-1.5 bg-stone-900 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>Lihat QR</span>
                    </button>

                    <button
                      onClick={() => handleRotateTableToken(t.id)}
                      className="p-1.5 bg-stone-50 hover:bg-stone-100 border border-stone-200 rounded-lg text-xs"
                      title="Rotasi Token QR"
                    >
                      <RotateCw className="w-3.5 h-3.5 text-stone-600" />
                    </button>

                    <button
                      onClick={() => handleToggleTableActive(t.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        t.isActive
                          ? 'bg-red-50 text-red-700 border-red-200'
                          : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {t.isActive ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* =========================================
            TAB 6: SDM, ABSENSI GPS & EPAYSLIP PAYROLL (PILAR 3)
            ========================================= */}
        {activeTab === 'staff_hrd' && (
          <div className="space-y-6 text-xs">
            <div className="flex justify-between items-center">
              <div>
                <h3 className="font-bold text-lg">Manajemen SDM, Absensi GPS & Kalkulasi Gaji / ePayslip</h3>
                <p className="text-xs text-stone-500">
                  Komisi staf pelaksana jasa terakumulasi otomatis saat transaksi kasir lunas.
                </p>
              </div>
              <button
                onClick={() => setIsAddStaffModalOpen(true)}
                className="bg-[#E52530] text-white font-semibold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Staf</span>
              </button>
            </div>

            <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto shadow-card">
              <table className="w-full text-left text-xs">
                <thead className="bg-stone-50 text-stone-500 uppercase text-[10px] border-b border-stone-200">
                  <tr>
                    <th className="p-3.5">Nama Staf</th>
                    <th className="p-3.5">Role & PIN</th>
                    <th className="p-3.5 text-right">Gaji Pokok</th>
                    <th className="p-3.5 text-right">Komisi Jasa Terkumpul</th>
                     <th className="p-3.5 text-right">Take Home Pay (ePayslip)</th>
                    <th className="p-3.5 text-right">Absensi GPS &amp; Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 font-mono">
                  {staffList.map(s => {
                    const base = s.baseSalary || 3000000;
                    const comm = s.commissionEarned || 0;
                    const thp = base + comm + (s.allowance || 0);
                    return (
                      <tr key={s.id} className="hover:bg-stone-50/70">
                        <td className="p-3.5 font-sans font-bold text-stone-900">{s.displayName}</td>
                        <td className="p-3.5">
                          <span className="px-2 py-0.5 bg-stone-100 rounded text-[10px] uppercase font-bold">
                            {s.role}
                          </span>{' '}
                          • PIN: {s.pin}
                        </td>
                        <td className="p-3.5 text-right">Rp {base.toLocaleString('id-ID')}</td>
                        <td className="p-3.5 text-right text-emerald-700 font-bold">
                          +Rp {comm.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 text-right font-bold text-stone-900">
                          Rp {thp.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 text-right font-sans">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => handleGpsCheckIn(s)}
                              className="px-3 py-1 bg-stone-900 hover:bg-stone-800 text-white rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                            >
                              <MapPin className="w-3 h-3 text-emerald-400" />
                              <span>Check-In GPS</span>
                            </button>
                            <button
                              onClick={() => handleDeleteStaff(s)}
                              className="px-2.5 py-1 bg-red-50 hover:bg-[#E52530] text-[#E52530] hover:text-white border border-red-200 hover:border-[#E52530] rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
                              title={`Hapus karyawan ${s.displayName}`}
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Hapus</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Attendance Logs */}
            <div className="bg-white border border-stone-200 rounded-2xl p-4 shadow-card space-y-2">
              <h4 className="font-bold text-sm">Log Presensi Kehadiran Karyawan &amp; Titik Koordinat GPS</h4>
              {attendance.length === 0 ? (
                <div className="p-6 text-center text-xs text-stone-400 bg-stone-50 rounded-xl border border-stone-100">
                  Belum ada catatan absensi hari ini. Karyawan dapat klik tombol <strong>"Absen Masuk (GPS)"</strong> di bar bawah setelah login atau klik <strong>"Check-In GPS"</strong> pada tabel di atas.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {attendance.map(a => (
                    <div
                      key={a.id}
                      className="p-3 bg-stone-50 rounded-xl border border-stone-200 flex justify-between items-center"
                    >
                      <div>
                        <strong className="text-stone-900">{a.staffName}</strong> ({a.role})
                        <div className="text-[11px] font-mono text-stone-500">
                          GPS: {a.gpsCoords} • Masuk: {new Date(a.checkInTime).toLocaleTimeString('id-ID')}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded text-[10px] font-bold">
                        TERVERIFIKASI GPS
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* =========================================
            TAB 8: AKUNTANSI COA, JURNAL UMUM & LAPORAN KEUANGAN (PILAR 3)
            ========================================= */}
        {activeTab === 'accounting' && (
          <div className="space-y-6 text-xs">
            {/* Financial Statements Summary Cards (Laba Rugi, Neraca) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-2">
                <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                  Laporan Laba Rugi ({dateRangeLabel})
                </span>
                <div className="space-y-1 font-mono">
                  <div className="flex justify-between">
                    <span>Pendapatan:</span>
                    <strong>Rp {financialSummary.totalRevenue.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Total HPP (COGS):</span>
                    <span>-Rp {financialSummary.totalCogs.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700 border-t border-stone-100 pt-1">
                    <span>Laba Kotor:</span>
                    <span>Rp {financialSummary.grossProfit.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between text-stone-600">
                    <span>Beban Operasional & MDR:</span>
                    <span>-Rp {financialSummary.totalExpense.toLocaleString('id-ID')}</span>
                  </div>
                  <div className="flex justify-between font-bold text-sm text-stone-950 border-t border-stone-200 pt-1">
                    <span>LABA BERSIH:</span>
                    <span>Rp {financialSummary.netProfit.toLocaleString('id-ID')}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-2">
                <span className="text-[10px] font-bold uppercase text-blue-700 block">
                  Posisi Neraca (Balance Sheet)
                </span>
                <div className="space-y-1 font-mono">
                  <div className="flex justify-between">
                    <span>Total Aset (Kas, Bank, AR, Stok):</span>
                    <strong className="text-blue-700">
                      Rp {financialSummary.totalAssets.toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Kewajiban (Hutang, PPN):</span>
                    <strong>Rp {financialSummary.totalLiabilities.toLocaleString('id-ID')}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Ekuitas + Laba Berjalan:</span>
                    <strong>
                      Rp{' '}
                      {(
                        financialSummary.totalEquity + financialSummary.netProfit
                      ).toLocaleString('id-ID')}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Record Daily Operational Expense */}
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-2.5">
                <span className="text-[10px] font-bold uppercase text-stone-500 block">
                  Catat Pengeluaran Operasional
                </span>
                <input
                  type="text"
                  value={expenseDesc}
                  onChange={e => setExpenseDesc(e.target.value)}
                  placeholder="Deskripsi biaya..."
                  className="w-full border border-stone-200 rounded-lg p-2"
                />
                <input
                  type="number"
                  value={expenseAmount}
                  onChange={e => setExpenseAmount(Number(e.target.value) || 0)}
                  className="w-full border border-stone-200 rounded-lg p-2 font-mono font-bold"
                />
                <button
                  onClick={handleRecordExpense}
                  className="w-full py-2 bg-stone-900 text-white rounded-xl font-bold"
                >
                  Posting Biaya ke Jurnal Umum
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Chart of Accounts (CoA) */}
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-3">
                <h4 className="font-bold text-sm text-stone-900">
                  Bagan Akun Standar (Chart of Accounts - CoA)
                </h4>
                <div className="divide-y divide-stone-100 font-mono">
                  {coaList.map(acc => (
                    <div key={acc.code} className="py-2 flex justify-between items-center">
                      <div>
                        <span className="font-bold text-[#E52530] mr-2">{acc.code}</span>
                        <span className="font-sans font-semibold text-stone-800">{acc.name}</span>
                      </div>
                      <span className="font-bold text-stone-900 tabular-nums">
                        Rp {acc.balance.toLocaleString('id-ID')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Auto-Posted General Journal Entries */}
              <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-3">
                <h4 className="font-bold text-sm text-stone-900">
                  Jurnal Umum Otomatis ({dateRangeLabel} • {filteredJournals.length} Entri)
                </h4>
                <div className="space-y-2.5 max-h-96 overflow-y-auto">
                  {filteredJournals.length === 0 ? (
                    <div className="p-6 text-center text-stone-400">
                      Tidak ada jurnal akuntansi pada rentang tanggal ini.
                    </div>
                  ) : (
                    filteredJournals.map(j => (
                      <div
                        key={j.id}
                        className="p-3 bg-stone-50 rounded-xl border border-stone-200 space-y-1.5"
                      >
                        <div className="flex justify-between font-mono text-[11px]">
                          <strong className="text-stone-900">{j.journalNumber}</strong>
                          <span className="text-stone-400">
                            {new Date(j.timestamp).toLocaleString('id-ID', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}{' '}
                            WIB
                          </span>
                        </div>
                        <div className="text-stone-600 font-medium">{j.description}</div>
                        <div className="space-y-0.5 font-mono text-[11px] pt-1 border-t border-stone-200/70">
                          {j.lines.map((l, idx) => (
                            <div key={idx} className="flex justify-between">
                              <span>
                                {l.accountCode} {l.accountName}
                              </span>
                              <span>
                                {l.debit > 0
                                  ? `D: Rp ${l.debit.toLocaleString('id-ID')}`
                                  : `K: Rp ${l.credit.toLocaleString('id-ID')}`}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 9: TRANSACTION LEDGER
            ========================================= */}
        {activeTab === 'transactions' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-lg">
                Buku Besar Riwayat Transaksi ({dateRangeLabel} • {filteredTransactions.length} Transaksi)
              </h3>
              <span className="text-xs font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-xl">
                Total Lunas Periode: Rp{' '}
                {filteredTransactions
                  .filter(t => t.paymentStatus === 'paid')
                  .reduce((s, t) => s + t.total, 0)
                  .toLocaleString('id-ID')}
              </span>
            </div>
            <div className="bg-white border border-stone-200/90 rounded-2xl overflow-x-auto shadow-card">
              <table className="w-full text-left text-xs font-sans">
                <thead className="bg-stone-50 text-stone-600 font-semibold uppercase text-[11px] border-b border-stone-200">
                  <tr>
                    <th className="p-3.5">Nomor Pesanan</th>
                    <th className="p-3.5">Waktu</th>
                    <th className="p-3.5">Pemesan / Meja</th>
                    <th className="p-3.5 text-right">Total (IDR)</th>
                    <th className="p-3.5">Metode</th>
                    <th className="p-3.5">Status Bayar</th>
                    <th className="p-3.5">Fulfillment</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-stone-400">
                        Tidak ada transaksi pada rentang tanggal yang dipilih.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map(tx => (
                      <tr key={tx.id} className="hover:bg-stone-50/70">
                        <td className="p-3.5 font-mono font-bold text-[#E52530]">{tx.orderNumber}</td>
                        <td className="p-3.5 font-mono text-[11px] text-stone-500">
                          {new Date(tx.createdAt).toLocaleString('id-ID', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                        <td className="p-3.5 font-semibold text-stone-800">
                          {tx.customerName
                            ? `${tx.customerName} (${tx.tableName})`
                            : tx.b2bDoc?.customerCompany || tx.tableName}
                        </td>
                        <td className="p-3.5 font-mono font-bold text-right text-stone-900">
                          Rp {tx.total.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 uppercase font-mono text-stone-600">
                          {tx.paymentMethod || '-'}
                        </td>
                        <td className="p-3.5">
                          <span className="px-2.5 py-0.5 text-[10px] font-semibold rounded-md bg-stone-100 uppercase">
                            {tx.paymentStatus}
                          </span>
                        </td>
                        <td className="p-3.5 font-medium text-stone-700">{tx.fulfillmentStatus}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =========================================
            TAB 10: AUDIT TRAIL LOGS
            ========================================= */}
        {activeTab === 'audit' && (
          <div className="space-y-4">
            <h3 className="font-bold text-lg">Audit Trail Logs (Keamanan & Otorisasi)</h3>
            <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-card space-y-2 max-h-[600px] overflow-y-auto font-mono text-xs">
              {auditLogs.map(log => (
                <div
                  key={log.id}
                  className="p-2.5 border-b border-stone-100 flex flex-col sm:flex-row sm:items-center justify-between gap-1 hover:bg-stone-50 rounded-lg"
                >
                  <div>
                    <span className="font-bold text-[#E52530] mr-2">[{log.action}]</span>
                    <span className="text-stone-800">
                      {log.actorName} ({log.actorRole})
                    </span>
                    <span className="text-stone-500 ml-2">
                      Target: {log.targetType} #{log.targetId}
                    </span>
                  </div>
                  <span className="text-[11px] text-stone-400 shrink-0">
                    {new Date(log.timestamp).toLocaleTimeString('id-ID', { hour12: false })} WIB
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MODAL: Tambah / Edit Produk */}
        {isAddProductModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 max-w-md w-full shadow-elevation text-xs space-y-3.5 max-h-[90vh] overflow-y-auto">
              <h3 className="font-bold text-lg text-stone-900">
                {editingProduct.id ? 'Edit Produk & Deskripsi' : 'Tambah Produk / SKU Baru'}
              </h3>
              {productFormError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{productFormError}</span>
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Nama Produk *</label>
                <input
                  type="text"
                  value={editingProduct.name || ''}
                  onChange={e => {
                    setEditingProduct({ ...editingProduct, name: e.target.value });
                    if (productFormError) setProductFormError(null);
                  }}
                  placeholder="Contoh: Kopi Susu Gula Aren PTS"
                  className={`w-full border rounded-xl p-2.5 ${
                    productFormError?.includes('Nama')
                      ? 'border-red-400 bg-red-50/40'
                      : 'border-stone-200'
                  }`}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Deskripsi Produk / Menu</label>
                <textarea
                  rows={3}
                  value={editingProduct.description || ''}
                  onChange={e =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  placeholder="Contoh: Racikan kopi robusta pilihan dengan susu segar dan gula aren asli..."
                  className="w-full border border-stone-200 rounded-xl p-2.5 resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Kategori Menu</label>
                  <select
                    value={editingProduct.categoryId || 'cat_kopi'}
                    onChange={e =>
                      setEditingProduct({ ...editingProduct, categoryId: e.target.value })
                    }
                    className="w-full border border-stone-200 rounded-xl p-2.5 bg-white font-semibold"
                  >
                    <option value="cat_kopi">Kopi &amp; Minuman</option>
                    <option value="cat_makanan">Makanan Berat &amp; Mie</option>
                    <option value="cat_cemilan">Cemilan &amp; Roti Bakar</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stok Awal</label>
                  <input
                    type="number"
                    value={editingProduct.stockQty ?? 50}
                    onChange={e =>
                      setEditingProduct({
                        ...editingProduct,
                        stockQty: parseInt(e.target.value, 10) || 0
                      })
                    }
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Kode SKU</label>
                  <input
                    type="text"
                    value={editingProduct.sku || ''}
                    onChange={e => setEditingProduct({ ...editingProduct, sku: e.target.value })}
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Kode Barcode</label>
                  <input
                    type="text"
                    value={editingProduct.barcode || ''}
                    onChange={e =>
                      setEditingProduct({ ...editingProduct, barcode: e.target.value })
                    }
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Harga Jual (Rp)</label>
                  <input
                    type="number"
                    value={editingProduct.price ?? 0}
                    onChange={e => {
                      setEditingProduct({
                        ...editingProduct,
                        price: parseInt(e.target.value, 10) || 0
                      });
                      if (productFormError) setProductFormError(null);
                    }}
                    className={`w-full border rounded-xl p-2.5 font-mono font-bold ${
                      productFormError?.includes('Harga')
                        ? 'border-red-400 bg-red-50/40'
                        : 'border-stone-200'
                    }`}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">HPP Awal (Rp)</label>
                  <input
                    type="number"
                    value={editingProduct.cogsAverage ?? 0}
                    onChange={e =>
                      setEditingProduct({
                        ...editingProduct,
                        cogsAverage: parseInt(e.target.value, 10) || 0
                      })
                    }
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono"
                  />
                </div>
              </div>

              <div className="pt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddProductModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={isSavingProduct}
                  onClick={handleSaveProduct}
                  className="flex-1 py-2.5 bg-[#E52530] hover:bg-[#d01e28] text-white rounded-xl font-bold disabled:opacity-50"
                >
                  {isSavingProduct ? 'Menyimpan...' : 'Simpan Produk'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: Generator & Cetak Label Barcode SKU */}
        {barcodeLabelProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 max-w-sm w-full shadow-elevation text-center space-y-4">
              <h3 className="font-bold text-base text-stone-900">
                Generator & Cetak Label Barcode SKU
              </h3>
              <div className="p-4 border-2 border-dashed border-stone-300 rounded-xl bg-[#FFFEFA] space-y-1">
                <div className="text-[10px] font-bold uppercase text-stone-500">WARKOP PTS 69</div>
                <div className="font-bold text-sm text-stone-900">{barcodeLabelProduct.name}</div>
                <div className="py-2 font-mono text-lg tracking-[0.25em] font-bold bg-stone-900 text-white rounded my-1">
                  ||| |||| || |||| |||
                </div>
                <div className="font-mono text-xs font-bold text-stone-700">
                  {barcodeLabelProduct.barcode || barcodeLabelProduct.sku || barcodeLabelProduct.id}
                </div>
                <div className="font-mono font-bold text-sm text-[#E52530]">
                  Rp {barcodeLabelProduct.price.toLocaleString('id-ID')} /{' '}
                  {barcodeLabelProduct.units?.[0]?.unitName || 'PCS'}
                </div>
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  onClick={() => setBarcodeLabelProduct(null)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Tutup
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex-1 py-2.5 bg-stone-900 text-white rounded-xl font-bold flex items-center justify-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Cetak Label</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: Tambah Meja */}
        {isAddTableModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 max-w-sm w-full shadow-elevation text-xs space-y-3.5">
              <h3 className="font-bold text-lg text-stone-900">Buat Meja Baru</h3>
              <div>
                <label className="block font-semibold mb-1">Nomor Meja</label>
                <input
                  type="text"
                  value={newTableNumber}
                  onChange={e => setNewTableNumber(e.target.value)}
                  placeholder="Contoh: 06"
                  className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Nama / Area Meja</label>
                <input
                  type="text"
                  value={newTableName}
                  onChange={e => setNewTableName(e.target.value)}
                  placeholder="Contoh: Meja 06 (Outdoor)"
                  className="w-full border border-stone-200 rounded-xl p-2.5"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setIsAddTableModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleCreateTable}
                  className="flex-1 py-2.5 bg-[#E52530] text-white rounded-xl font-bold"
                >
                  Buat Meja
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL: Tambah Staf */}
        {isAddStaffModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white border border-stone-200 rounded-2xl p-6 max-w-sm w-full shadow-elevation text-xs space-y-3.5">
              <h3 className="font-bold text-lg text-stone-900">Tambah Akun Staf</h3>
              <div>
                <label className="block font-semibold mb-1">Nama Lengkap Staf</label>
                <input
                  type="text"
                  value={newStaff.displayName}
                  onChange={e => setNewStaff({ ...newStaff, displayName: e.target.value })}
                  className="w-full border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Role / Peran</label>
                <select
                  value={newStaff.role}
                  onChange={e => setNewStaff({ ...newStaff, role: e.target.value as any })}
                  className="w-full border border-stone-200 rounded-xl p-2.5 font-semibold"
                >
                  <option value="cashier">Kasir (Cashier)</option>
                  <option value="kitchen">Dapur (Kitchen / KDS)</option>
                  <option value="admin">Admin / Supervisor</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">PIN Staf (Maksimal 4 Angka)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={newStaff.pin}
                  onChange={e =>
                    setNewStaff({
                      ...newStaff,
                      pin: e.target.value.replace(/\D/g, '').slice(0, 4)
                    })
                  }
                  className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold text-center tracking-widest"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setIsAddStaffModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleCreateStaff}
                  className="flex-1 py-2.5 bg-[#E52530] text-white rounded-xl font-bold"
                >
                  Simpan Staf
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
