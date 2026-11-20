import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { ShoppingCart, Trash2, Plus, Minus, ArrowRight, Loader2, AlertCircle, X, User } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const CartDrawer: React.FC<Props> = ({ isOpen, onClose }) => {
  const {
    cart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    cartTotal,
    currentTable,
    setActiveCustomerOrder
  } = useApp();

  const [customerName, setCustomerName] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCheckout = async () => {
    if (!currentTable) {
      setErrorMessage('Sesi meja tidak valid. Silakan scan QR code meja terlebih dahulu.');
      return;
    }

    if (cart.length === 0) {
      setErrorMessage('Keranjang belanja kosong.');
      return;
    }

    if (!customerName.trim()) {
      setErrorMessage('Mohon isi Nama Pemesan terlebih dahulu agar pesanan mudah dipanggil.');
      return;
    }
    
    const cleanName = customerName.trim();
    if (cleanName.length === 0) {
      setErrorMessage('Nama pemesan tidak boleh kosong.');
      return;
    }

    setIsLoading(true);
    setErrorMessage(null);

    try {
      const idempotencyKey = `idem_${currentTable.id}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      const payload = {
        qrToken: currentTable.qrToken,
        customerName: customerName.trim(),
        idempotencyKey,
        items: cart.map(item => ({
          productId: item.product.id,
          quantity: item.quantity,
          selectedToppings: item.selectedToppings.map(t => t.id),
          notes: item.notes
        }))
      };

      const res = await api.submitCheckout(payload);

      if (res.success && res.order) {
        clearCart();
        setCustomerName('');
        onClose();
        setActiveCustomerOrder(res.order);
      } else {
        throw new Error(res.error || 'Gagal memproses checkout.');
      }
    } catch (err: any) {
      console.error('Checkout failure:', err);
      setErrorMessage(err.message || 'Terjadi kesalahan sistem saat checkout.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-[#FAF7F2] w-full max-w-md h-full flex flex-col shadow-elevation text-[#1C1917] border-l border-stone-200 animate-in slide-in-from-right duration-200">
        {/* Drawer Header */}
        <div className="p-4 sm:p-5 border-b border-stone-200/80 bg-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-50 text-[#E52530] flex items-center justify-center">
              <ShoppingCart className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-base text-stone-900">Keranjang Pesanan</h3>
              <span className="text-[11px] text-stone-500 font-medium">
                {currentTable?.name || 'Meja Belum Dipilih'}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="m-3 p-3 bg-red-50 border border-red-200 rounded-xl text-red-800 text-xs flex items-start gap-2 shadow-subtle">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <strong>Gagal Checkout:</strong> {errorMessage}
            </div>
          </div>
        )}

        {/* Items List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center p-6 text-stone-400">
              <ShoppingCart className="w-12 h-12 stroke-1 mb-2 text-stone-300" />
              <p className="font-semibold text-base text-stone-600">Keranjang Masih Kosong</p>
              <p className="text-xs text-stone-400 mt-1 max-w-xs">
                Pilih menu kopi atau makanan favorit Anda untuk mulai memesan.
              </p>
            </div>
          ) : (
            cart.map((item, idx) => {
              const toppingsTotal = item.selectedToppings.reduce((s, t) => s + t.price, 0);
              const unitPrice = item.product.price + toppingsTotal;
              const subtotal = unitPrice * item.quantity;

              return (
                <div
                  key={idx}
                  className="bg-white border border-stone-200/90 rounded-2xl p-3.5 shadow-subtle flex flex-col gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm text-stone-900">
                        {item.product.name}
                      </h4>
                      <span className="text-xs font-semibold text-[#E52530]">
                        Rp {unitPrice.toLocaleString('id-ID')}
                      </span>
                    </div>
                    <button
                      onClick={() => removeFromCart(idx)}
                      className="text-stone-400 hover:text-red-600 p-1 transition-colors"
                      title="Hapus"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Toppings list */}
                  {item.selectedToppings.length > 0 && (
                    <div className="text-[11px] text-stone-600 bg-stone-50 p-2 rounded-lg border border-stone-100">
                      <span className="font-semibold text-[10px] text-stone-400 uppercase block mb-0.5">
                        Topping:
                      </span>
                      {item.selectedToppings.map(t => (
                        <div key={t.id} className="flex justify-between">
                          <span>• {t.name}</span>
                          <span className="font-medium">+Rp {t.price.toLocaleString('id-ID')}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Item note */}
                  {item.notes && (
                    <div className="text-[11px] italic text-stone-600 bg-amber-50/60 px-2.5 py-1 rounded-lg border border-amber-100">
                      Catatan: "{item.notes}"
                    </div>
                  )}

                  {/* Quantity and Subtotal */}
                  <div className="flex items-center justify-between pt-1 border-t border-stone-100">
                    <div className="flex items-center gap-2 bg-stone-50 p-1 rounded-lg border border-stone-200">
                      <button
                        onClick={() => updateCartQuantity(idx, item.quantity - 1)}
                        className="w-6 h-6 rounded bg-white flex items-center justify-center hover:bg-stone-100 text-stone-700 shadow-xs"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="font-bold text-xs w-5 text-center">{item.quantity}</span>
                      <button
                        onClick={() => updateCartQuantity(idx, item.quantity + 1)}
                        className="w-6 h-6 rounded bg-white flex items-center justify-center hover:bg-stone-100 text-stone-700 shadow-xs"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-400 block">Subtotal</span>
                      <span className="font-bold text-sm text-stone-900">
                        Rp {subtotal.toLocaleString('id-ID')}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Checkout Summary */}
        {cart.length > 0 && (
          <div className="p-4 sm:p-5 border-t border-stone-200/80 bg-white space-y-3">
            {/* Customer Name Input (No WhatsApp Number) */}
            <div>
              <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5 mb-1.5">
                <User className="w-3.5 h-3.5 text-[#E52530]" />
                <span>Nama Pemesan <span className="text-[#E52530]">*</span></span>
              </label>
              <input
                type="text"
                value={customerName}
                onChange={e => setCustomerName(e.target.value)}
                placeholder="Masukkan nama Anda (contoh: Budi)..."
                maxLength={60}
                className="w-full bg-stone-50 border border-stone-200 focus:border-[#E52530] focus:bg-white rounded-xl px-3.5 py-2.5 text-xs font-semibold text-stone-900 outline-none transition-all"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <span className="text-xs font-semibold text-stone-500 uppercase tracking-wide block">
                  Total Tagihan
                </span>
                <span className="text-[10px] text-stone-400">
                  Dihitung resmi oleh backend
                </span>
              </div>
              <span className="font-bold text-xl text-[#E52530]">
                Rp {cartTotal.toLocaleString('id-ID')}
              </span>
            </div>

            <div className="bg-stone-50 border border-stone-200/80 rounded-xl p-2.5 text-[11px] text-stone-600 leading-relaxed">
              <strong>Info Pembayaran:</strong> Setelah checkout, harap tunjukkan nomor pesanan & atas nama Anda ke Kasir untuk pembayaran Tunai atau QRIS. Dapur hanya memproses pesanan setelah pembayaran dikonfirmasi.
            </div>

            <button
              onClick={handleCheckout}
              disabled={isLoading}
              className="w-full bg-[#E52530] hover:bg-[#d01e28] disabled:opacity-50 text-white font-semibold text-sm py-3.5 px-4 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses Pesanan...</span>
                </>
              ) : (
                <>
                  <span>Checkout Pesanan</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
