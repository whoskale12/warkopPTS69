import React from 'react';
import { useApp } from '../../context/AppContext';
import { CheckCircle2, Clock, AlertTriangle, ArrowLeft, ChefHat } from 'lucide-react';

export const OrderConfirmation: React.FC = () => {
  const { activeCustomerOrder, setActiveCustomerOrder, currentTable } = useApp();

  if (!activeCustomerOrder) return null;

  const isPaid = activeCustomerOrder.paymentStatus === 'paid';
  const fulfillment = activeCustomerOrder.fulfillmentStatus || 'pending';

  return (
    <div className="max-w-md mx-auto px-4 py-8 sm:py-12 animate-in fade-in slide-in-from-bottom-4 duration-200">
      <div className="bg-white border border-stone-200/90 rounded-3xl p-6 sm:p-7 shadow-card text-[#1C1917] relative">
        {/* Header Icon & Title */}
        <div className="text-center pb-5 border-b border-stone-100">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-stone-50 border border-stone-200 mb-3 shadow-subtle">
            {isPaid ? (
              <ChefHat className="w-7 h-7 text-[#E52530]" />
            ) : (
              <Clock className="w-7 h-7 text-amber-600 animate-pulse" />
            )}
          </div>
          <span className="bg-stone-100 text-stone-700 text-[11px] font-semibold px-3 py-1 rounded-full uppercase tracking-wider block mx-auto w-fit mb-1.5">
            {activeCustomerOrder.tableName || currentTable?.name || 'Meja Pelanggan'}
          </span>
          <h2 className="text-xl sm:text-2xl font-bold text-stone-900 tracking-tight">
            {isPaid ? 'Pembayaran Berhasil Diverifikasi!' : 'Pesanan Berhasil Dibuat'}
          </h2>
          <p className="text-xs text-stone-400 mt-1">
            Warkop PTS 69 • Sistem Pesanan Meja
          </p>
        </div>

        {/* PRD Section 3.6 Mandated Display: Nomor Pesanan & Total Pembayaran */}
        <div className="py-6 space-y-4">
          {/* Order Number Box */}
          <div className="bg-stone-50 border border-stone-200/90 rounded-2xl p-5 text-center shadow-subtle">
            <span className="text-xs font-semibold uppercase tracking-wider text-stone-400 block mb-1">
              Nomor Pesanan Anda
            </span>
            <div className="font-anton text-3xl sm:text-4xl text-[#E52530] tracking-wider my-1">
              {activeCustomerOrder.orderNumber}
            </div>
            {activeCustomerOrder.customerName && (
              <div className="text-sm font-bold text-stone-800 mb-1">
                Atas Nama: {activeCustomerOrder.customerName}
              </div>
            )}
            <span className="text-xs text-stone-500 font-medium">
              Tunjukkan nomor ini ke kasir untuk verifikasi
            </span>
          </div>

          {/* Total Payment Box */}
          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 flex items-center justify-between shadow-subtle">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-stone-400 block">
                Total Tagihan
              </span>
              <span className="text-[11px] text-stone-400">
                (Validasi Resmi Backend)
              </span>
            </div>
            <div className="text-xl sm:text-2xl font-bold text-stone-900">
              Rp {activeCustomerOrder.total.toLocaleString('id-ID')}
            </div>
          </div>

          {/* Status Instruction Notice */}
          {!isPaid ? (
            <div className="bg-amber-50/80 border border-amber-200 rounded-2xl p-4 text-xs text-amber-900 shadow-subtle">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block text-amber-950 text-xs sm:text-sm">
                    Langkah Berikutnya: Bayar ke Kasir
                  </strong>
                  <p className="mt-1 text-stone-700 leading-relaxed">
                    Sesuai aturan operasional Warkop PTS 69, pesanan Anda <strong>belum diteruskan ke dapur</strong>. Silakan segera menuju kasir untuk melakukan pembayaran menggunakan <strong>Tunai</strong> atau <strong>QRIS</strong>.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950 shadow-subtle">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-semibold block text-emerald-950 text-xs sm:text-sm">
                    Pembayaran Lunas
                  </strong>
                  <p className="mt-1 text-stone-700 leading-relaxed">
                    Kasir telah memverifikasi pembayaran Anda. Pesanan telah diteruskan ke dapur untuk disiapkan.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Kitchen Status Tracker (if paid) */}
          {isPaid && (
            <div className="border border-stone-200 rounded-2xl p-4 bg-stone-50/80">
              <span className="text-xs font-semibold uppercase text-stone-500 block mb-2.5">
                Progres Produksi Dapur:
              </span>
              <div className="grid grid-cols-3 gap-2 text-center text-xs font-medium">
                <div
                  className={`py-2 px-1.5 rounded-xl border transition-all ${
                    fulfillment === 'pending'
                      ? 'bg-amber-400 text-stone-900 font-bold border-amber-500 shadow-xs'
                      : 'bg-white text-stone-400 border-stone-200'
                  }`}
                >
                  1. Antrean
                </div>
                <div
                  className={`py-2 px-1.5 rounded-xl border transition-all ${
                    fulfillment === 'cooking'
                      ? 'bg-amber-500 text-white font-bold border-amber-600 shadow-xs animate-pulse'
                      : fulfillment === 'ready' || fulfillment === 'served'
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold'
                      : 'bg-white text-stone-400 border-stone-200'
                  }`}
                >
                  2. Dimasak
                </div>
                <div
                  className={`py-2 px-1.5 rounded-xl border transition-all ${
                    fulfillment === 'ready' || fulfillment === 'served'
                      ? 'bg-[#E52530] text-white font-bold border-[#E52530] shadow-xs'
                      : 'bg-white text-stone-400 border-stone-200'
                  }`}
                >
                  3. {fulfillment === 'served' ? 'Disajikan' : 'Siap Saji'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="pt-2 border-t border-stone-100 flex flex-col gap-2">
          <button
            onClick={() => setActiveCustomerOrder(null)}
            className="w-full bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Menu / Pesan Lagi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
