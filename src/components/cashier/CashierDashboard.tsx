import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import {
  Order,
  PaymentMethod,
  StoreReceiptSettings,
  CashierShift
} from '../../types';
import { playChime } from '../../lib/sound';
import { ReceiptAndB2BModal } from './ReceiptAndB2BModal';
import {
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  Banknote,
  AlertCircle,
  RefreshCw,
  LogOut,
  PauseCircle,
  Flame,
  Split,
  Merge,
  ShieldAlert,
  FileText,
  Printer,
  Wallet,
  Building2,
  Lock
} from 'lucide-react';

const PAYMENT_METHODS_CONFIG: { id: PaymentMethod; label: string; mdrPercent: number }[] = [
  { id: 'cash', label: 'Tunai (Cash)', mdrPercent: 0 },
  { id: 'qris', label: 'QRIS Statis', mdrPercent: 0.7 },
  { id: 'qris_dynamic', label: 'QRIS Dinamis', mdrPercent: 0.7 },
  { id: 'ewallet', label: 'E-Wallet (GoPay/OVO/Dana)', mdrPercent: 1.5 },
  { id: 'bank_transfer', label: 'Transfer Bank (VA/BCA)', mdrPercent: 0 },
  { id: 'edc_debit', label: 'EDC Kartu Debit', mdrPercent: 0.15 },
  { id: 'edc_credit', label: 'EDC Kartu Kredit', mdrPercent: 1.8 }
];

export const CashierDashboard: React.FC = () => {
  const { currentStaff, logoutStaff } = useApp();

  // Main Cashier Navigation (Active transaction builder removed per user request)
  const [mainSection, setMainSection] = useState<'orders_bills' | 'b2b_ar' | 'shift_drawer'>('orders_bills');

  // Bootstrap Data
  const [receiptSettings, setReceiptSettings] = useState<StoreReceiptSettings>({
    storeName: 'WARKOP PTS 69 & ROASTERY',
    branchName: 'Cabang Pusat Jakarta',
    address: 'Jl. ПТС Raya No. 69, Jakarta Selatan',
    phone: '0812-6969-6969',
    npwp: '09.123.456.7-012.000',
    headerNote: 'Kopi Nikmat, Ritel Lengkap & Layanan Prima',
    footerNote: 'Terima kasih atas kunjungan Anda!',
    logoText: '69',
    defaultPpnPercent: 11,
    defaultServicePercent: 5,
    printerPaperWidth: '80mm'
  });
  const [activeShift, setActiveShift] = useState<CashierShift | null>(null);

  // Orders & Bills state
  const [pendingOrders, setPendingOrders] = useState<Order[]>([]);
  const [recentPaidOrders, setRecentPaidOrders] = useState<Order[]>([]);
  const [allTransactions, setAllTransactions] = useState<Order[]>([]);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [ordersSubTab, setOrdersSubTab] = useState<'pending' | 'held' | 'paid'>('pending');

  // Modals & Feedback
  const [feedbackBanner, setFeedbackBanner] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // QR Order Payment Verification Modal (with optional PPN 11%, Service 5%, Discount & MDR)
  const [selectedOrderForPayment, setSelectedOrderForPayment] = useState<Order | null>(null);
  const [verifyPaymentMethod, setVerifyPaymentMethod] = useState<PaymentMethod>('cash');
  const [verifyCashReceived, setVerifyCashReceived] = useState<number>(0);
  const [verifyDiscountPercent, setVerifyDiscountPercent] = useState<number>(0);
  const [verifyDiscountNominal, setVerifyDiscountNominal] = useState<number>(0);
  const [verifyTaxPpn, setVerifyTaxPpn] = useState<boolean>(false);
  const [verifyServiceCharge, setVerifyServiceCharge] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);

  // Split Bill Modal
  const [splitTargetOrder, setSplitTargetOrder] = useState<Order | null>(null);
  const [splitMode, setSplitMode] = useState<'equal' | 'by_item'>('equal');
  const [splitWays, setSplitWays] = useState<number>(2);
  const [splitSelectedIndexes, setSplitSelectedIndexes] = useState<number[]>([]);

  // Merge Bill Modal
  const [isMergeModalOpen, setIsMergeModalOpen] = useState<boolean>(false);
  const [mergePrimaryId, setMergePrimaryId] = useState<string>('');
  const [mergeSecondaryId, setMergeSecondaryId] = useState<string>('');

  // Void / Refund PIN Authorization Modal
  const [voidTargetOrder, setVoidTargetOrder] = useState<Order | null>(null);
  const [voidType, setVoidType] = useState<'void' | 'refund'>('void');
  const [supervisorPin, setSupervisorPin] = useState<string>('');
  const [voidReason, setVoidReason] = useState<string>('Permintaan pembatalan / koreksi pesanan');

  // Receipt & B2B Document Viewer Modal
  const [receiptModalOrder, setReceiptModalOrder] = useState<Order | null>(null);
  const [receiptModalInitialMode, setReceiptModalInitialMode] = useState<'receipt' | 'so' | 'do' | 'invoice'>('receipt');

  // B2B Installment Payment Modal
  const [installmentOrder, setInstallmentOrder] = useState<Order | null>(null);
  const [installmentAmount, setInstallmentAmount] = useState<number>(0);
  const [installmentMethod, setInstallmentMethod] = useState<PaymentMethod>('bank_transfer');
  const [installmentNote, setInstallmentNote] = useState<string>('Pembayaran Termin B2B');

  // Shift & Blind Cash Count State
  const [openingCashInput, setOpeningCashInput] = useState<number>(500000);
  const [drawerDirection, setDrawerDirection] = useState<'in' | 'out'>('in');
  const [drawerAmount, setDrawerAmount] = useState<number>(0);
  const [drawerReason, setDrawerReason] = useState<string>('');
  const [blindActualCash, setBlindActualCash] = useState<number>(0);
  const [blindNotes, setBlindNotes] = useState<string>('Setoran akhir shift kasir');
  const [closedShiftResult, setClosedShiftResult] = useState<CashierShift | null>(null);

  const loadAllPosData = useCallback(async () => {
    try {
      const [boot, cashierData, txList] = await Promise.all([
        api.getPosBootstrap(),
        api.getCashierOrders({
          staffId: currentStaff?.id,
          role: currentStaff?.role || 'cashier'
        }),
        api.getTransactions()
      ]);

      if (boot.receiptSettings) setReceiptSettings(boot.receiptSettings);
      setActiveShift(boot.activeShift || null);

      setPendingOrders(cashierData.pendingOrders || []);
      setRecentPaidOrders(cashierData.recentPaidOrders || []);
      setAllTransactions(txList || []);
    } catch (err) {
      console.error('Failed to load POS data:', err);
    }
  }, [currentStaff]);

  useEffect(() => {
    loadAllPosData();
    const interval = setInterval(loadAllPosData, 4000);
    return () => clearInterval(interval);
  }, [loadAllPosData]);

  // Filtered Orders for Bill Management Tab
  const heldOrders = useMemo(
    () => allTransactions.filter(o => o.fulfillmentStatus === 'held'),
    [allTransactions]
  );

  const displayedOrders = useMemo(() => {
    const source =
      ordersSubTab === 'pending'
        ? pendingOrders.filter(o => o.fulfillmentStatus !== 'held')
        : ordersSubTab === 'held'
        ? heldOrders
        : recentPaidOrders;

    return source.filter(o => {
      const q = orderSearchQuery.toLowerCase();
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.tableName.toLowerCase().includes(q) ||
        (o.customerName || '').toLowerCase().includes(q)
      );
    });
  }, [ordersSubTab, pendingOrders, heldOrders, recentPaidOrders, orderSearchQuery]);

  // B2B Orders list
  const b2bOrders = useMemo(
    () => allTransactions.filter(o => Boolean(o.b2bDoc)),
    [allTransactions]
  );

  // Live preview of payment verification calculation
  const verifyCalculation = useMemo(() => {
    if (!selectedOrderForPayment) {
      return {
        subtotal: 0,
        discountTotal: 0,
        serviceAmount: 0,
        ppnAmount: 0,
        grandTotal: 0,
        mdrFee: 0,
        netRevenue: 0
      };
    }
    const sub = selectedOrderForPayment.subtotal || selectedOrderForPayment.total;
    const pctDisc = Math.round((sub * Math.max(0, Math.min(100, verifyDiscountPercent))) / 100);
    const discountTotal = Math.min(sub, pctDisc + Math.max(0, verifyDiscountNominal));
    const afterDisc = Math.max(0, sub - discountTotal);
    const serviceAmount = verifyServiceCharge ? Math.round(afterDisc * 0.05) : 0;
    const ppnAmount = verifyTaxPpn ? Math.round((afterDisc + serviceAmount) * 0.11) : 0;
    const grandTotal = afterDisc + serviceAmount + ppnAmount;

    const mdrCfg = PAYMENT_METHODS_CONFIG.find(m => m.id === verifyPaymentMethod);
    const mdrFee = Math.round((grandTotal * (mdrCfg?.mdrPercent || 0)) / 100);
    const netRevenue = grandTotal - mdrFee;

    return {
      subtotal: sub,
      discountTotal,
      serviceAmount,
      ppnAmount,
      grandTotal,
      mdrFee,
      netRevenue
    };
  }, [
    selectedOrderForPayment,
    verifyDiscountPercent,
    verifyDiscountNominal,
    verifyServiceCharge,
    verifyTaxPpn,
    verifyPaymentMethod
  ]);

  // Handlers for Bill Management Actions
  const handleFireHeldOrder = async (order: Order) => {
    try {
      await api.fireHeldOrder(order.id);
      playChime('order');
      setFeedbackBanner({
        text: `Pesanan Hold ${order.orderNumber} berhasil diteruskan ke Dapur (Fire Order)!`,
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  const handleConfirmSplitBill = async () => {
    if (!splitTargetOrder) return;
    try {
      await api.splitBill({
        orderId: splitTargetOrder.id,
        splitMode,
        splitCount: splitWays,
        selectedItemIndices: splitSelectedIndexes
      });
      setSplitTargetOrder(null);
      setSplitSelectedIndexes([]);
      setFeedbackBanner({
        text: `Tagihan ${splitTargetOrder.orderNumber} berhasil dipecah (Split Bill)!`,
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  const handleConfirmMergeBills = async () => {
    if (!mergePrimaryId || !mergeSecondaryId || mergePrimaryId === mergeSecondaryId) {
      setFeedbackBanner({ text: 'Pilih 2 tagihan berbeda untuk digabung!', type: 'error' });
      return;
    }
    try {
      await api.mergeBills(mergePrimaryId, mergeSecondaryId);
      setIsMergeModalOpen(false);
      setFeedbackBanner({
        text: 'Dua tagihan berhasil digabungkan (Merge Bill)!',
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  const handleConfirmVoidRefund = async () => {
    if (!voidTargetOrder) return;
    try {
      await api.voidOrRefundOrder({
        orderId: voidTargetOrder.id,
        actionType: voidType,
        supervisorPin,
        reason: voidReason
      });
      setVoidTargetOrder(null);
      setSupervisorPin('');
      setFeedbackBanner({
        text: `Otorisasi Supervisor Valid! Pesanan ${voidTargetOrder.orderNumber} berhasil di-${voidType.toUpperCase()}.`,
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  // Order Payment Verification
  const handleConfirmOrderPayment = async () => {
    if (!selectedOrderForPayment) return;
    if (verifyPaymentMethod === 'cash' && verifyCashReceived < verifyCalculation.grandTotal) {
      setFeedbackBanner({ text: 'Uang tunai kurang dari total tagihan!', type: 'error' });
      return;
    }
    setIsProcessing(true);
    try {
      const res = await api.confirmPayment({
        orderId: selectedOrderForPayment.id,
        method: verifyPaymentMethod,
        cashierId: currentStaff?.id || 'usr_cashier',
        cashierName: currentStaff?.displayName || 'Siti Rahma (Kasir)',
        taxPpnEnabled: verifyTaxPpn,
        serviceChargeEnabled: verifyServiceCharge,
        discountPercent: verifyDiscountPercent,
        discountNominal: verifyDiscountNominal
      });
      if (res.success) {
        playChime('cash');
        setSelectedOrderForPayment(null);
        setFeedbackBanner({
          text: `Pembayaran ${res.order.orderNumber} berhasil diverifikasi & diteruskan ke dapur!`,
          type: 'success'
        });
        await loadAllPosData();
        setReceiptModalInitialMode('receipt');
        setReceiptModalOrder(res.order);
      }
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    } finally {
      setIsProcessing(false);
    }
  };

  // B2B Installment Payment Submit
  const handlePayB2BInstallment = async () => {
    if (!installmentOrder || installmentAmount <= 0) return;
    try {
      await api.payB2BInstallment({
        orderId: installmentOrder.id,
        amount: installmentAmount,
        method: installmentMethod,
        note: installmentNote,
        staffName: currentStaff?.displayName || 'Kasir'
      });
      setInstallmentOrder(null);
      setInstallmentAmount(0);
      setFeedbackBanner({
        text: `Cicilan Piutang B2B sebesar Rp ${installmentAmount.toLocaleString('id-ID')} berhasil dicatat ke Jurnal Akuntansi!`,
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  // Open New Shift, Cash In/Out & Blind Cash Count
  const handleOpenNewShift = async () => {
    if (openingCashInput < 0) {
      setFeedbackBanner({ text: 'Modal awal laci tidak boleh negatif.', type: 'error' });
      return;
    }
    try {
      const res = await api.executeErpAction('shift', 'open_new_shift', {
        openingCash: openingCashInput,
        cashierId: currentStaff?.id || 'usr_cashier',
        cashierName: currentStaff?.displayName || 'Siti Rahma (Kasir)'
      });
      if (res.shift) {
        setActiveShift(res.shift);
        setClosedShiftResult(null);
        setBlindActualCash(0);
        playChime('cash');
        setFeedbackBanner({
          text: `Shift Kasir Baru (${res.shift.shiftNumber}) berhasil dibuka dengan modal awal Rp ${res.shift.openingCash.toLocaleString('id-ID')}!`,
          type: 'success'
        });
        await loadAllPosData();
      }
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  const handleRecordCashInOut = async () => {
    if (!activeShift) {
      setFeedbackBanner({ text: 'Tidak ada shift aktif. Silakan klik Buka Shift Baru terlebih dahulu!', type: 'error' });
      return;
    }
    if (drawerAmount <= 0 || !drawerReason) {
      setFeedbackBanner({ text: 'Nominal dan alasan mutasi kas laci wajib diisi.', type: 'error' });
      return;
    }
    try {
      await api.executeErpAction('shift', 'cash_in_out', {
        type: drawerDirection,
        amount: drawerAmount,
        reason: drawerReason
      });
      setDrawerAmount(0);
      setDrawerReason('');
      setFeedbackBanner({
        text: `Kas ${drawerDirection === 'in' ? 'Masuk' : 'Keluar'} laci berhasil dicatat!`,
        type: 'success'
      });
      await loadAllPosData();
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  const handleCloseShiftBlindCount = async () => {
    if (!activeShift) {
      setFeedbackBanner({ text: 'Tidak ada shift yang sedang terbuka untuk ditutup.', type: 'error' });
      return;
    }
    try {
      const res = await api.executeErpAction('shift', 'blind_close_shift', {
        blindActualCashInput: blindActualCash,
        notes: blindNotes
      });
      if (res.closedShift) {
        setClosedShiftResult(res.closedShift);
        setActiveShift(null);
        setFeedbackBanner({
          text: 'Tutup Shift & Setoran Buta (Blind Cash Count) selesai! Struk Laporan Tutup Shift siap dicetak.',
          type: 'success'
        });
        await loadAllPosData();
      }
    } catch (e: any) {
      setFeedbackBanner({ text: e.message, type: 'error' });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F5EE] p-4 sm:p-6 text-[#1C1917]">
      <div className="max-w-7xl mx-auto space-y-5">
        {/* Top Cashier POS Header */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <span className="bg-red-50 text-[#E52530] text-[11px] font-bold px-2.5 py-0.5 rounded-md border border-red-100">
                DASHBOARD KASIR • BILLING & PEMBAYARAN
              </span>
              <span className="text-xs text-stone-500">
                Verifikasi Tagihan QR • Split/Merge Bill • Void/Refund PIN • B2B SO/DO/INV
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900">
              Manajemen Tagihan & Kasir Warkop PTS 69
            </h1>
          </div>

          {/* Primary Sub-Navigation */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex flex-wrap bg-stone-100 p-1 rounded-xl border border-stone-200 gap-1">
              <button
                onClick={() => setMainSection('orders_bills')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  mainSection === 'orders_bills'
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                <span>Tagihan & QR ({pendingOrders.length})</span>
              </button>

              <button
                onClick={() => setMainSection('b2b_ar')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  mainSection === 'b2b_ar'
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Dokumen B2B ({b2bOrders.length})</span>
              </button>

              <button
                onClick={() => setMainSection('shift_drawer')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  mainSection === 'shift_drawer'
                    ? 'bg-stone-900 text-white shadow-xs'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                <span>Shift & Setoran Buta</span>
              </button>
            </div>

            <button
              onClick={loadAllPosData}
              className="p-2 border border-stone-200 rounded-xl bg-white hover:bg-stone-50 text-stone-600"
              title="Refresh Data Kasir"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              onClick={logoutStaff}
              className="p-2 border border-red-200 rounded-xl bg-red-50 hover:bg-red-100 text-[#E52530]"
              title="Logout Kasir"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Global Feedback Banner */}
        {feedbackBanner && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between shadow-xs ${
              feedbackBanner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{feedbackBanner.text}</span>
            </div>
            <button onClick={() => setFeedbackBanner(null)} className="font-bold px-2">
              ✕
            </button>
          </div>
        )}

        {/* =====================================================================
            SECTION 1: MANAJEMEN TAGIHAN, ANTREAN QR MEJA, SPLIT, MERGE & VOID/REFUND
            ===================================================================== */}
        {mainSection === 'orders_bills' && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex p-1 bg-stone-200/80 rounded-xl">
                  <button
                    onClick={() => setOrdersSubTab('pending')}
                    className={`px-3.5 py-2 font-semibold text-xs rounded-lg flex items-center gap-1.5 ${
                      ordersSubTab === 'pending'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5 text-amber-600" />
                    <span>Menunggu Bayar ({pendingOrders.filter(o => o.fulfillmentStatus !== 'held').length})</span>
                  </button>
                  <button
                    onClick={() => setOrdersSubTab('held')}
                    className={`px-3.5 py-2 font-semibold text-xs rounded-lg flex items-center gap-1.5 ${
                      ordersSubTab === 'held'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600'
                    }`}
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-orange-600" />
                    <span>Hold Order ({heldOrders.length})</span>
                  </button>
                  <button
                    onClick={() => setOrdersSubTab('paid')}
                    className={`px-3.5 py-2 font-semibold text-xs rounded-lg flex items-center gap-1.5 ${
                      ordersSubTab === 'paid'
                        ? 'bg-white text-stone-900 shadow-xs'
                        : 'text-stone-600'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Riwayat Lunas ({recentPaidOrders.length})</span>
                  </button>
                </div>

                <button
                  onClick={() => setIsMergeModalOpen(true)}
                  className="px-3.5 py-2 bg-white hover:bg-stone-50 border border-stone-200 rounded-xl text-xs font-semibold text-stone-800 flex items-center gap-1.5 shadow-subtle"
                >
                  <Merge className="w-3.5 h-3.5 text-blue-600" />
                  <span>Gabung Tagihan (Merge Bill)</span>
                </button>
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                <input
                  type="text"
                  value={orderSearchQuery}
                  onChange={e => setOrderSearchQuery(e.target.value)}
                  placeholder="Cari nomor struk / meja / pelanggan..."
                  className="w-full pl-9 pr-3 py-2 bg-white border border-stone-200 rounded-xl text-xs"
                />
              </div>
            </div>

            {displayedOrders.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center">
                <Receipt className="w-10 h-10 text-stone-300 mx-auto mb-2" />
                <p className="font-bold text-base text-stone-700">Tidak Ada Tagihan pada Kategori Ini</p>
                <p className="text-xs text-stone-500 mt-1">
                  Pesanan baru dari pelanggan melalui QR E-Menu akan otomatis tampil di sini.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {displayedOrders.map(order => {
                  const isPaid = order.paymentStatus === 'paid';
                  const isHeld = order.fulfillmentStatus === 'held';
                  const isVoidOrRefund =
                    order.paymentStatus === 'voided' || order.paymentStatus === 'refunded';

                  return (
                    <div
                      key={order.id}
                      className="bg-white border border-stone-200/90 rounded-2xl p-4 flex flex-col justify-between shadow-card"
                    >
                      <div>
                        <div className="flex items-start justify-between border-b border-stone-100 pb-3">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase text-stone-500">
                                {order.tableName}
                              </span>
                              <span className="px-1.5 py-0.2 bg-stone-100 text-stone-600 rounded text-[9px] font-mono uppercase">
                                {order.salesChannel || 'dine_in'}
                              </span>
                            </div>
                            <h3 className="font-bold text-base text-[#E52530] font-mono">
                              {order.orderNumber}
                            </h3>
                            {order.customerName && (
                              <span className="text-xs font-semibold text-stone-800 block mt-0.5">
                                Pemesan: {order.customerName}
                              </span>
                            )}
                          </div>

                          <div className="text-right">
                            <span
                              className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded-md uppercase ${
                                isPaid
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                  : isVoidOrRefund
                                  ? 'bg-red-50 text-red-800 border border-red-200'
                                  : 'bg-amber-50 text-amber-800 border border-amber-200'
                              }`}
                            >
                              {isHeld ? 'HELD' : order.paymentStatus}
                            </span>
                            <span className="text-[10px] text-stone-400 font-mono block mt-1">
                              {new Date(order.createdAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit'
                              })}{' '}
                              WIB
                            </span>
                          </div>
                        </div>

                        <div className="py-3 space-y-1.5 max-h-44 overflow-y-auto">
                          {order.items.map((item, idx) => (
                            <div key={idx} className="text-xs flex justify-between items-baseline">
                              <span className="font-semibold text-stone-800">
                                {item.quantity}x {item.name}{' '}
                                {item.unitName && item.unitName !== 'PCS' ? `[${item.unitName}]` : ''}
                              </span>
                              <span className="font-mono text-[11px] text-stone-600 tabular-nums">
                                Rp {item.subtotal.toLocaleString('id-ID')}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-3 border-t border-stone-100 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase text-stone-400">
                            Total Tagihan
                          </span>
                          <span className="font-mono font-bold text-base text-stone-900 tabular-nums">
                            Rp {order.total.toLocaleString('id-ID')}
                          </span>
                        </div>

                        {/* Action Bar for Order Card */}
                        <div className="flex flex-wrap gap-1.5">
                          {!isPaid && !isVoidOrRefund && (
                            <>
                              <button
                                onClick={() => {
                                  setSelectedOrderForPayment(order);
                                  setVerifyPaymentMethod('cash');
                                  setVerifyCashReceived(order.total);
                                  setVerifyDiscountPercent(order.discountPercent || 0);
                                  setVerifyDiscountNominal(order.discountNominal || 0);
                                  setVerifyTaxPpn(Boolean(order.taxPpnEnabled));
                                  setVerifyServiceCharge(Boolean(order.serviceChargeEnabled));
                                }}
                                className="flex-1 bg-[#E52530] hover:bg-[#d01e28] text-white font-semibold text-xs py-1.5 px-2.5 rounded-xl flex items-center justify-center gap-1"
                              >
                                <Banknote className="w-3.5 h-3.5" />
                                <span>Bayar</span>
                              </button>

                              {isHeld && (
                                <button
                                  onClick={() => handleFireHeldOrder(order)}
                                  className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 rounded-xl text-xs font-semibold flex items-center gap-1"
                                  title="Kirim Pesanan Hold ke Dapur"
                                >
                                  <Flame className="w-3.5 h-3.5" />
                                  <span>Fire</span>
                                </button>
                              )}

                              <button
                                onClick={() => {
                                  setSplitTargetOrder(order);
                                  setSplitMode('equal');
                                  setSplitWays(2);
                                  setSplitSelectedIndexes([]);
                                }}
                                className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-700 rounded-xl text-xs font-semibold flex items-center gap-1"
                                title="Split Bill (Bagi Tagihan)"
                              >
                                <Split className="w-3.5 h-3.5" />
                                <span>Split</span>
                              </button>
                            </>
                          )}

                          <button
                            onClick={() => {
                              setReceiptModalInitialMode('receipt');
                              setReceiptModalOrder(order);
                            }}
                            className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-xl text-xs font-semibold flex items-center gap-1"
                            title="Cetak Struk Thermal / Kirim Email"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Cetak Struk</span>
                          </button>

                          {!isVoidOrRefund && (
                            <button
                              onClick={() => {
                                setVoidTargetOrder(order);
                                setVoidType(isPaid ? 'refund' : 'void');
                                setSupervisorPin('');
                              }}
                              className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-semibold flex items-center gap-1"
                              title="Void / Refund dengan PIN Supervisor"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              <span>{isPaid ? 'Refund' : 'Void'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            SECTION 2: DOKUMEN KOMERSIAL B2B (SO, DO, INVOICE & CICILAN PIUTANG)
            ===================================================================== */}
        {mainSection === 'b2b_ar' && (
          <div className="space-y-4">
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-bold text-base text-stone-900">
                  Manajemen Dokumen B2B (Sales Order, Surat Jalan DO, Invoice & Piutang)
                </h3>
                <p className="text-xs text-stone-500">
                  Kelola penagihan korporat/grosir, cetak surat jalan, dan catat pembayaran cicilan piutang bertahap.
                </p>
              </div>
              <div className="flex items-center gap-2 text-xs text-stone-500">
                <Building2 className="w-4 h-4 text-[#E52530]" />
                <span>Total Faktur B2B: {b2bOrders.length}</span>
              </div>
            </div>

            {b2bOrders.length === 0 ? (
              <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center text-xs text-stone-500">
                Belum ada dokumen B2B diterbitkan.
              </div>
            ) : (
              <div className="bg-white border border-stone-200 rounded-2xl overflow-x-auto shadow-card">
                <table className="w-full text-left text-xs">
                  <thead className="bg-stone-50 text-stone-500 uppercase text-[10px] border-b border-stone-200">
                    <tr>
                      <th className="p-3.5">No. Dokumen (SO / DO / INV)</th>
                      <th className="p-3.5">Perusahaan Mitra</th>
                      <th className="p-3.5">Jatuh Tempo</th>
                      <th className="p-3.5 text-right">Total Faktur</th>
                      <th className="p-3.5 text-right">Terbayar</th>
                      <th className="p-3.5 text-right">Sisa Piutang</th>
                      <th className="p-3.5 text-right">Aksi Dokumen & Cicilan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 font-mono">
                    {b2bOrders.map(o => (
                      <tr key={o.id} className="hover:bg-stone-50/80">
                        <td className="p-3.5">
                          <div className="font-bold text-stone-900">{o.b2bDoc?.invoiceNumber}</div>
                          <div className="text-[10px] text-stone-500">
                            {o.b2bDoc?.soNumber} • {o.b2bDoc?.doNumber}
                          </div>
                        </td>
                        <td className="p-3.5 font-sans">
                          <div className="font-bold text-stone-900">
                            {o.b2bDoc?.customerCompany || o.b2bDoc?.customerName}
                          </div>
                          <div className="text-[11px] text-stone-500">{o.b2bDoc?.customerAddress}</div>
                        </td>
                        <td className="p-3.5">{o.b2bDoc?.dueDate}</td>
                        <td className="p-3.5 text-right font-bold">
                          Rp {o.total.toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 text-right text-emerald-700 font-semibold">
                          Rp {(o.b2bDoc?.paidAmount || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 text-right text-[#E52530] font-bold">
                          Rp {(o.b2bDoc?.remainingCredit || 0).toLocaleString('id-ID')}
                        </td>
                        <td className="p-3.5 text-right font-sans">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setReceiptModalInitialMode('so');
                                setReceiptModalOrder(o);
                              }}
                              className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 rounded-lg text-[11px] font-semibold"
                            >
                              Cetak SO/DO/INV
                            </button>
                            {(o.b2bDoc?.remainingCredit || 0) > 0 && (
                              <button
                                onClick={() => {
                                  setInstallmentOrder(o);
                                  setInstallmentAmount(o.b2bDoc?.remainingCredit || 0);
                                }}
                                className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-semibold"
                              >
                                + Bayar Cicilan
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* =====================================================================
            SECTION 3: SHIFT KASIR, BUKA SHIFT BARU, KAS MASUK/KELUAR & STRUK TUTUP SHIFT
            ===================================================================== */}
        {mainSection === 'shift_drawer' && (
          <div className="space-y-6">
            {/* Top Shift Control Bar: Status Shift Aktif & Tombol Buka Shift Baru */}
            <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                      activeShift
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {activeShift ? `SHIFT AKTIF: ${activeShift.shiftNumber}` : 'TIDAK ADA SHIFT TERBUKA'}
                  </span>
                  {activeShift && (
                    <span className="text-xs text-stone-500 font-mono">
                      Dibuka: {new Date(activeShift.openedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-base text-stone-900">
                  {activeShift
                    ? `Kasir Bertugas: ${activeShift.cashierName} • Modal Awal: Rp ${activeShift.openingCash.toLocaleString('id-ID')}`
                    : 'Silakan Buka Shift Kasir Baru untuk Memulai Pencatatan Laci Kas'}
                </h3>
              </div>

              {/* Open New Shift Controls */}
              <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto bg-stone-50 p-3 rounded-xl border border-stone-200">
                <div className="flex-1 sm:flex-initial">
                  <label className="text-[10px] font-bold uppercase text-stone-500 block mb-0.5">
                    Modal Awal Laci Kasir (Rp)
                  </label>
                  <input
                    type="number"
                    value={openingCashInput}
                    onChange={e => setOpeningCashInput(Number(e.target.value) || 0)}
                    placeholder="500000"
                    className="w-full sm:w-40 bg-white border border-stone-300 rounded-lg px-2.5 py-1.5 font-mono font-bold text-xs"
                  />
                </div>
                <button
                  onClick={handleOpenNewShift}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-subtle flex items-center gap-1.5 transition-all"
                >
                  <Wallet className="w-4 h-4" />
                  <span>{activeShift ? 'Buka Shift Baru (Reset)' : '+ Buka Shift Kasir'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left Column: Cash In/Out & Blind Close Input */}
              <div className="lg:col-span-7 space-y-6">
                {/* Cash Drawer In / Out */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                      Manajemen Kas Laci (Cash Drawer)
                    </span>
                    <h3 className="font-bold text-base text-stone-900">
                      Catat Kas Masuk (Cash In) / Kas Keluar (Cash Out)
                    </h3>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => setDrawerDirection('in')}
                        className={`py-2 rounded-xl font-semibold border ${
                          drawerDirection === 'in'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-stone-50 text-stone-700 border-stone-200'
                        }`}
                      >
                        + Kas Masuk (Cash In)
                      </button>
                      <button
                        onClick={() => setDrawerDirection('out')}
                        className={`py-2 rounded-xl font-semibold border ${
                          drawerDirection === 'out'
                            ? 'bg-amber-600 text-white border-amber-600'
                            : 'bg-stone-50 text-stone-700 border-stone-200'
                        }`}
                      >
                        - Kas Keluar (Cash Out)
                      </button>
                    </div>

                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">Nominal (Rp)</label>
                      <input
                        type="number"
                        value={drawerAmount || ''}
                        onChange={e => setDrawerAmount(Number(e.target.value) || 0)}
                        placeholder="Contoh: 50000"
                        className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Keterangan / Alasan
                      </label>
                      <input
                        type="text"
                        value={drawerReason}
                        onChange={e => setDrawerReason(e.target.value)}
                        placeholder="Contoh: Tambahan uang kembalian receh / beli es batu darurat"
                        className="w-full border border-stone-200 rounded-xl p-2.5"
                      />
                    </div>

                    <button
                      onClick={handleRecordCashInOut}
                      disabled={!activeShift}
                      className="w-full py-2.5 bg-stone-900 hover:bg-stone-800 disabled:opacity-40 text-white rounded-xl font-semibold"
                    >
                      Simpan Mutasi Kas Laci
                    </button>
                  </div>
                </div>

                {/* Blind Cash Count (Setoran Buta) */}
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-4">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                      Anti-Fraud Shift Closing (Standar Beefree & Moka)
                    </span>
                    <h3 className="font-bold text-base text-stone-900">
                      Tutup Shift & Setoran Buta (Blind Cash Count)
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      Nominal uang tunai seharusnya di sistem <strong>disembunyikan</strong> sebelum kasir menginput hasil hitung fisik uang di laci. Setelah ditutup, <strong>Struk Laporan Tutup Shift</strong> akan otomatis tampil di sebelah kanan.
                    </p>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Total Fisik Uang Tunai di Laci Saat Ini (Rp)
                      </label>
                      <input
                        type="number"
                        value={blindActualCash || ''}
                        onChange={e => setBlindActualCash(Number(e.target.value) || 0)}
                        placeholder="Hitung fisik uang di laci lalu ketik di sini..."
                        className="w-full border border-stone-300 rounded-xl p-3 font-mono font-bold text-base"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">Catatan Tutup Shift</label>
                      <input
                        type="text"
                        value={blindNotes}
                        onChange={e => setBlindNotes(e.target.value)}
                        className="w-full border border-stone-200 rounded-xl p-2.5"
                      />
                    </div>

                    <button
                      onClick={handleCloseShiftBlindCount}
                      disabled={!activeShift}
                      className="w-full py-3 bg-[#E52530] hover:bg-[#d01e28] disabled:opacity-40 text-white rounded-xl font-bold shadow-subtle"
                    >
                      Tutup Shift & Cetak Laporan Rekonsiliasi
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column: Struk Laporan Tutup Shift (Z-Report Thermal Preview & Print) */}
              <div className="lg:col-span-5">
                <div className="bg-white border border-stone-200 rounded-2xl p-5 shadow-card space-y-4">
                  <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                    <div>
                      <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                        Z-Report / Rekonsiliasi Kasir
                      </span>
                      <h3 className="font-bold text-base text-stone-900">
                        Struk Laporan Tutup Shift
                      </h3>
                    </div>
                    {(closedShiftResult || activeShift) && (
                      <button
                        onClick={() => window.print()}
                        className="px-3 py-1.5 bg-stone-900 hover:bg-stone-800 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-subtle"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>Cetak Struk Shift</span>
                      </button>
                    )}
                  </div>

                  {(() => {
                    const reportShift = closedShiftResult || activeShift;
                    if (!reportShift) {
                      return (
                        <div className="p-8 text-center text-xs text-stone-400">
                          Belum ada data shift untuk ditampilkan. Silakan klik tombol <strong>+ Buka Shift Kasir</strong> di atas.
                        </div>
                      );
                    }

                    const isClosed = reportShift.status === 'closed';
                    const totalCashIn = (reportShift.cashInDrawer || [])
                      .filter(c => c.type === 'in')
                      .reduce((s, c) => s + c.amount, 0);
                    const totalCashOut = (reportShift.cashInDrawer || [])
                      .filter(c => c.type === 'out')
                      .reduce((s, c) => s + c.amount, 0);
                    const cashSalesFromOrders = Math.max(
                      0,
                      reportShift.expectedSystemCash - reportShift.openingCash - totalCashIn + totalCashOut
                    );
                    const variance = reportShift.cashVariance || 0;

                    return (
                      <div className="w-full max-w-xs mx-auto bg-[#FFFEFA] border border-stone-300 rounded-xl p-5 shadow-xs font-mono text-xs text-stone-800 space-y-3">
                        <div className="text-center border-b border-dashed border-stone-300 pb-3">
                          <div className="font-bold text-sm text-stone-900 uppercase">
                            {receiptSettings.storeName}
                          </div>
                          <div className="text-[10px] text-stone-500">{receiptSettings.address}</div>
                          <div className="mt-1.5 inline-block px-2 py-0.5 rounded bg-stone-900 text-white font-bold text-[10px] uppercase">
                            {isClosed ? 'STRUK LAPORAN TUTUP SHIFT (Z-REPORT)' : 'PREVIEW SHIFT BERJALAN (X-REPORT)'}
                          </div>
                        </div>

                        <div className="space-y-1 text-[11px] border-b border-dashed border-stone-300 pb-2.5">
                          <div className="flex justify-between">
                            <span>No. Shift:</span>
                            <span className="font-bold">{reportShift.shiftNumber}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Kasir:</span>
                            <span className="font-semibold">{reportShift.cashierName}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Status:</span>
                            <span className="font-bold uppercase">{reportShift.status}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Waktu Buka:</span>
                            <span>
                              {new Date(reportShift.openedAt).toLocaleString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit',
                                day: '2-digit',
                                month: 'short'
                              })}
                            </span>
                          </div>
                          {reportShift.closedAt && (
                            <div className="flex justify-between">
                              <span>Waktu Tutup:</span>
                              <span>
                                {new Date(reportShift.closedAt).toLocaleString('id-ID', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                  day: '2-digit',
                                  month: 'short'
                                })}
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Ringkasan Kas & Penjualan */}
                        <div className="space-y-1 text-[11px] border-b border-dashed border-stone-300 pb-2.5 tabular-nums">
                          <div className="flex justify-between">
                            <span>Modal Awal Laci:</span>
                            <span>Rp {reportShift.openingCash.toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex justify-between">
                            <span>Penjualan Tunai (Cash):</span>
                            <span>+Rp {cashSalesFromOrders.toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex justify-between text-emerald-700">
                            <span>Total Kas Masuk (In):</span>
                            <span>+Rp {totalCashIn.toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex justify-between text-amber-700">
                            <span>Total Kas Keluar (Out):</span>
                            <span>-Rp {totalCashOut.toLocaleString('id-ID')}</span>
                          </div>
                          <div className="flex justify-between text-blue-700 pt-1 border-t border-stone-200">
                            <span>Penjualan Non-Tunai (QRIS/EDC):</span>
                            <span>Rp {(reportShift.nonCashTotal || 0).toLocaleString('id-ID')}</span>
                          </div>
                        </div>

                        {/* Mutasi Kas Laci Rinci */}
                        {reportShift.cashInDrawer && reportShift.cashInDrawer.length > 0 && (
                          <div className="space-y-1 text-[10px] border-b border-dashed border-stone-300 pb-2.5">
                            <div className="font-bold uppercase text-stone-500">Rincian Mutasi Kas Laci:</div>
                            {reportShift.cashInDrawer.map(m => (
                              <div key={m.id} className="flex justify-between">
                                <span className="truncate max-w-[150px]">
                                  {m.type === 'in' ? '[IN]' : '[OUT]'} {m.reason}
                                </span>
                                <span>
                                  {m.type === 'in' ? '+' : '-'}Rp {m.amount.toLocaleString('id-ID')}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Rekonsiliasi Setoran Buta */}
                        {isClosed ? (
                          <div className="space-y-1.5 text-[11px] tabular-nums pt-1">
                            <div className="flex justify-between">
                              <span>Saldo Tunai Sistem:</span>
                              <span className="font-bold">
                                Rp {reportShift.expectedSystemCash.toLocaleString('id-ID')}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span>Setoran Fisik Kasir:</span>
                              <span className="font-bold">
                                Rp {(reportShift.blindActualCashInput || 0).toLocaleString('id-ID')}
                              </span>
                            </div>
                            <div className="flex justify-between pt-1.5 border-t border-stone-300 font-bold text-xs">
                              <span>SELISIH KAS:</span>
                              <span
                                className={
                                  variance === 0
                                    ? 'text-emerald-700'
                                    : variance < 0
                                    ? 'text-[#E52530]'
                                    : 'text-blue-700'
                                }
                              >
                                Rp {variance.toLocaleString('id-ID')}{' '}
                                {variance === 0 ? '(BALANCE)' : variance < 0 ? '(KURANG)' : '(LEBIH)'}
                              </span>
                            </div>
                            {blindNotes && (
                              <div className="text-[10px] text-stone-500 pt-1 italic">
                                Catatan: "{blindNotes}"
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-sans text-amber-900 text-center">
                            Saldo Tunai Sistem disembunyikan (Blind Mode) hingga kasir menekan tombol <strong>Tutup Shift</strong>.
                          </div>
                        )}

                        <div className="pt-3 border-t border-dashed border-stone-300 text-center text-[10px] text-stone-400">
                          Dicetak: {new Date().toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' })} WIB
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 1: SPLIT BILL MODAL (BAGI RATA / PER ITEM)
            ===================================================================== */}
        {splitTargetOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevation border border-stone-200 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-stone-100 pb-3">
                <h3 className="font-bold text-base text-stone-900">
                  Split Bill • {splitTargetOrder.orderNumber}
                </h3>
                <button onClick={() => setSplitTargetOrder(null)} className="font-bold">
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSplitMode('equal')}
                  className={`py-2 rounded-xl font-semibold border ${
                    splitMode === 'equal'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-stone-50 text-stone-700 border-stone-200'
                  }`}
                >
                  Bagi Rata Nominal
                </button>
                <button
                  onClick={() => setSplitMode('by_item')}
                  className={`py-2 rounded-xl font-semibold border ${
                    splitMode === 'by_item'
                      ? 'bg-stone-900 text-white border-stone-900'
                      : 'bg-stone-50 text-stone-700 border-stone-200'
                  }`}
                >
                  Pisah Per Item Menu
                </button>
              </div>

              {splitMode === 'equal' ? (
                <div>
                  <label className="block font-semibold mb-1">Dibagi Berapa Tagihan?</label>
                  <input
                    type="number"
                    min={2}
                    max={6}
                    value={splitWays}
                    onChange={e => setSplitWays(Number(e.target.value) || 2)}
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold"
                  />
                  <p className="text-stone-500 mt-2 font-mono">
                    Estimasi per tagihan: Rp{' '}
                    {Math.round(splitTargetOrder.total / Math.max(2, splitWays)).toLocaleString(
                      'id-ID'
                    )}
                  </p>
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  <p className="text-stone-500">Centang item yang ingin dipindahkan ke tagihan baru:</p>
                  {splitTargetOrder.items.map((item, idx) => (
                    <label
                      key={idx}
                      className="flex items-center justify-between p-2 bg-stone-50 rounded-lg border border-stone-200 cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={splitSelectedIndexes.includes(idx)}
                          onChange={e => {
                            if (e.target.checked) {
                              setSplitSelectedIndexes(prev => [...prev, idx]);
                            } else {
                              setSplitSelectedIndexes(prev => prev.filter(i => i !== idx));
                            }
                          }}
                        />
                        <span className="font-semibold">
                          {item.quantity}x {item.name}
                        </span>
                      </div>
                      <span className="font-mono">Rp {item.subtotal.toLocaleString('id-ID')}</span>
                    </label>
                  ))}
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setSplitTargetOrder(null)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmSplitBill}
                  className="flex-1 py-2.5 bg-[#E52530] text-white rounded-xl font-bold"
                >
                  Proses Split Bill
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 2: MERGE BILL MODAL (GABUNG TAGIHAN)
            ===================================================================== */}
        {isMergeModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevation border border-stone-200 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-stone-100 pb-3">
                <h3 className="font-bold text-base text-stone-900">Gabung 2 Tagihan (Merge Bill)</h3>
                <button onClick={() => setIsMergeModalOpen(false)} className="font-bold">
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold mb-1">Tagihan Utama (Tujuan)</label>
                  <select
                    value={mergePrimaryId}
                    onChange={e => setMergePrimaryId(e.target.value)}
                    className="w-full border border-stone-200 rounded-xl p-2.5"
                  >
                    <option value="">-- Pilih Tagihan Utama --</option>
                    {pendingOrders.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} ({o.tableName}) - Rp {o.total.toLocaleString('id-ID')}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold mb-1">Tagihan Kedua (Akan Digabungkan)</label>
                  <select
                    value={mergeSecondaryId}
                    onChange={e => setMergeSecondaryId(e.target.value)}
                    className="w-full border border-stone-200 rounded-xl p-2.5"
                  >
                    <option value="">-- Pilih Tagihan Kedua --</option>
                    {pendingOrders.map(o => (
                      <option key={o.id} value={o.id}>
                        {o.orderNumber} ({o.tableName}) - Rp {o.total.toLocaleString('id-ID')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setIsMergeModalOpen(false)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmMergeBills}
                  className="flex-1 py-2.5 bg-stone-900 text-white rounded-xl font-bold"
                >
                  Gabungkan Tagihan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 3: VOID & REFUND WITH SUPERVISOR PIN AUTHORIZATION
            ===================================================================== */}
        {voidTargetOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-elevation border border-stone-200 space-y-4 text-xs">
              <div className="flex justify-between items-start border-b border-stone-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#E52530] flex items-center gap-1">
                    <Lock className="w-3 h-3" /> Otorisasi Keamanan Supervisor
                  </span>
                  <h3 className="font-bold text-base text-stone-900 mt-0.5">
                    {voidType.toUpperCase()} Pesanan {voidTargetOrder.orderNumber}
                  </h3>
                </div>
                <button onClick={() => setVoidTargetOrder(null)} className="font-bold">
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold mb-1">
                    PIN Supervisor / Owner (4 Digit)
                  </label>
                  <input
                    type="password"
                    maxLength={4}
                    value={supervisorPin}
                    onChange={e => setSupervisorPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="Masukkan 4 Digit PIN Supervisor"
                    className="w-full border border-stone-300 rounded-xl p-2.5 font-mono font-bold text-center text-base tracking-widest"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Alasan {voidType.toUpperCase()}</label>
                  <input
                    type="text"
                    value={voidReason}
                    onChange={e => setVoidReason(e.target.value)}
                    className="w-full border border-stone-200 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setVoidTargetOrder(null)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmVoidRefund}
                  className="flex-1 py-2.5 bg-[#E52530] text-white rounded-xl font-bold"
                >
                  Otorisasi {voidType.toUpperCase()}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 4: ORDER PAYMENT VERIFICATION (WITH PPN 11%, SERVICE 5% & MDR)
            ===================================================================== */}
        {selectedOrderForPayment && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-elevation border border-stone-200 space-y-4 text-xs">
              <div className="flex justify-between items-start border-b border-stone-100 pb-3">
                <div>
                  <span className="text-[10px] font-bold uppercase text-[#E52530] block">
                    Verifikasi Pembayaran Pesanan
                  </span>
                  <h3 className="text-base font-bold text-stone-900">
                    {selectedOrderForPayment.orderNumber} • {selectedOrderForPayment.tableName}
                  </h3>
                </div>
                <button onClick={() => setSelectedOrderForPayment(null)} className="font-bold">
                  ✕
                </button>
              </div>

              {/* Optional Tax, Service Charge & Discount Toggles */}
              <div className="space-y-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next = !verifyTaxPpn;
                      setVerifyTaxPpn(next);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
                      verifyTaxPpn
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    {verifyTaxPpn ? '✓ PPN 11% Aktif' : '+ Toggle PPN 11%'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const next = !verifyServiceCharge;
                      setVerifyServiceCharge(next);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
                      verifyServiceCharge
                        ? 'bg-stone-900 text-white border-stone-900'
                        : 'bg-stone-50 text-stone-600 border-stone-200'
                    }`}
                  >
                    {verifyServiceCharge ? '✓ Service 5% Aktif' : '+ Toggle Service 5%'}
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-semibold text-stone-500 block">
                      Diskon (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={verifyDiscountPercent || ''}
                      onChange={e => setVerifyDiscountPercent(Number(e.target.value) || 0)}
                      placeholder="0%"
                      className="w-full bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-semibold text-stone-500 block">
                      Potongan Nominal (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={verifyDiscountNominal || ''}
                      onChange={e => setVerifyDiscountNominal(Number(e.target.value) || 0)}
                      placeholder="Rp 0"
                      className="w-full bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1.5 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Calculation Breakdown */}
              <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200 space-y-1 font-mono">
                <div className="flex justify-between text-stone-600">
                  <span>Subtotal Pesanan</span>
                  <span>Rp {verifyCalculation.subtotal.toLocaleString('id-ID')}</span>
                </div>
                {verifyCalculation.discountTotal > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Diskon</span>
                    <span>-Rp {verifyCalculation.discountTotal.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {verifyCalculation.serviceAmount > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>Service Charge (5%)</span>
                    <span>Rp {verifyCalculation.serviceAmount.toLocaleString('id-ID')}</span>
                  </div>
                )}
                {verifyCalculation.ppnAmount > 0 && (
                  <div className="flex justify-between text-stone-600">
                    <span>PPN (11%)</span>
                    <span>Rp {verifyCalculation.ppnAmount.toLocaleString('id-ID')}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1.5 border-t border-stone-200 font-bold text-base text-stone-900">
                  <span className="font-sans text-xs uppercase text-stone-500">Grand Total</span>
                  <span className="text-[#E52530]">
                    Rp {verifyCalculation.grandTotal.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block font-semibold mb-1.5 text-stone-700">
                  Pilih Metode Pembayaran
                </label>
                <select
                  value={verifyPaymentMethod}
                  onChange={e => {
                    const m = e.target.value as PaymentMethod;
                    setVerifyPaymentMethod(m);
                    if (m === 'cash') {
                      setVerifyCashReceived(verifyCalculation.grandTotal);
                    }
                  }}
                  className="w-full border border-stone-300 rounded-xl p-2.5 font-semibold bg-white"
                >
                  {PAYMENT_METHODS_CONFIG.map(m => (
                    <option key={m.id} value={m.id}>
                      {m.label} {m.mdrPercent > 0 ? `(MDR ${m.mdrPercent}%)` : ''}
                    </option>
                  ))}
                </select>
                {verifyCalculation.mdrFee > 0 && (
                  <div className="mt-1.5 text-[11px] font-mono text-amber-800 bg-amber-50 px-2.5 py-1 rounded flex justify-between">
                    <span>Potongan MDR: -Rp {verifyCalculation.mdrFee.toLocaleString('id-ID')}</span>
                    <span>Bersih: Rp {verifyCalculation.netRevenue.toLocaleString('id-ID')}</span>
                  </div>
                )}
              </div>

              {verifyPaymentMethod === 'cash' && (
                <div>
                  <label className="block font-semibold mb-1">Uang Tunai Diterima (Rp)</label>
                  <input
                    type="number"
                    value={verifyCashReceived || ''}
                    onChange={e => setVerifyCashReceived(Number(e.target.value) || 0)}
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold text-right text-sm"
                  />
                  <div className="flex justify-between mt-2 font-mono font-bold text-emerald-700">
                    <span>Kembalian:</span>
                    <span>
                      Rp{' '}
                      {Math.max(
                        0,
                        verifyCashReceived - verifyCalculation.grandTotal
                      ).toLocaleString('id-ID')}
                    </span>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setSelectedOrderForPayment(null)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handleConfirmOrderPayment}
                  disabled={isProcessing}
                  className="flex-2 py-2.5 min-h-[44px] bg-[#E52530] text-white rounded-xl font-bold"
                >
                  {isProcessing ? 'Memproses...' : 'Konfirmasi & Kirim ke Dapur'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 5: B2B INSTALLMENT PAYMENT MODAL
            ===================================================================== */}
        {installmentOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
            <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-elevation border border-stone-200 space-y-4 text-xs">
              <div className="flex justify-between items-center border-b border-stone-100 pb-3">
                <h3 className="font-bold text-base text-stone-900">
                  Bayar Cicilan Piutang B2B ({installmentOrder.b2bDoc?.invoiceNumber})
                </h3>
                <button onClick={() => setInstallmentOrder(null)} className="font-bold">
                  ✕
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block font-semibold mb-1">Nominal Pembayaran Cicilan (Rp)</label>
                  <input
                    type="number"
                    value={installmentAmount || ''}
                    onChange={e => setInstallmentAmount(Number(e.target.value) || 0)}
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Metode Pembayaran</label>
                  <select
                    value={installmentMethod}
                    onChange={e => setInstallmentMethod(e.target.value as PaymentMethod)}
                    className="w-full border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    <option value="bank_transfer">Transfer Bank (BCA/Mandiri)</option>
                    <option value="cash">Tunai</option>
                    <option value="qris">QRIS</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Catatan</label>
                  <input
                    type="text"
                    value={installmentNote}
                    onChange={e => setInstallmentNote(e.target.value)}
                    className="w-full border border-stone-200 rounded-xl p-2.5"
                  />
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  onClick={() => setInstallmentOrder(null)}
                  className="flex-1 py-2.5 border border-stone-200 rounded-xl font-semibold"
                >
                  Batal
                </button>
                <button
                  onClick={handlePayB2BInstallment}
                  className="flex-1 py-2.5 bg-emerald-600 text-white rounded-xl font-bold"
                >
                  Simpan Cicilan
                </button>
              </div>
            </div>
          </div>
        )}

        {/* =====================================================================
            MODAL 6: THERMAL RECEIPT & B2B DOCUMENT VIEWER
            ===================================================================== */}
        {receiptModalOrder && (
          <ReceiptAndB2BModal
            order={receiptModalOrder}
            receiptSettings={receiptSettings}
            initialMode={receiptModalInitialMode}
            onClose={() => setReceiptModalOrder(null)}
          />
        )}
      </div>
    </div>
  );
};
