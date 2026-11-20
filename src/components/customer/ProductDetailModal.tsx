import React, { useState } from 'react';
import { ProductItem, ProductTopping } from '../../types';
import { Plus, Minus, ShoppingBag, X } from 'lucide-react';

interface Props {
  product: ProductItem | null;
  onClose: () => void;
  onAddToCart: (
    product: ProductItem,
    quantity: number,
    toppings: { id: string; name: string; price: number }[],
    notes?: string
  ) => void;
}

export const ProductDetailModal: React.FC<Props> = ({ product, onClose, onAddToCart }) => {
  const [quantity, setQuantity] = useState(1);
  const [selectedToppings, setSelectedToppings] = useState<{ id: string; name: string; price: number }[]>([]);
  const [notes, setNotes] = useState('');

  if (!product) return null;

  const toggleTopping = (topping: ProductTopping) => {
    setSelectedToppings(prev => {
      const exists = prev.some(t => t.id === topping.id);
      if (exists) {
        return prev.filter(t => t.id !== topping.id);
      } else {
        return [...prev, { id: topping.id, name: topping.name, price: topping.price }];
      }
    });
  };

  const toppingsTotal = selectedToppings.reduce((acc, curr) => acc + curr.price, 0);
  const unitPrice = product.price + toppingsTotal;
  const totalPrice = unitPrice * quantity;

  const handleConfirm = () => {
    onAddToCart(product, quantity, selectedToppings, notes.trim() || undefined);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl border border-stone-200/80 w-full max-w-lg shadow-elevation max-h-[95vh] sm:max-h-[90vh] flex flex-col text-[#1C1917] animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-stone-100">
          <div>
            <span className="text-[10px] font-semibold tracking-wider uppercase text-[#E52530] bg-red-50 px-2.5 py-0.5 rounded-full border border-red-100">
              Pilihan Menu
            </span>
            <h3 className="text-lg font-bold tracking-tight text-stone-900 mt-1">
              {product.name}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {product.image && (
            <div className="h-44 w-full bg-stone-100 rounded-xl overflow-hidden border border-stone-100">
              <img
                src={product.image}
                alt={product.name}
                className="w-full h-full object-cover"
              />
            </div>
          )}

          <div>
            <div className="flex items-baseline justify-between">
              <span className="text-xl font-bold text-[#E52530]">
                Rp {product.price.toLocaleString('id-ID')}
              </span>
              <span className="text-xs text-stone-400 font-medium">
                Harga Dasar
              </span>
            </div>
            {product.description && (
              <p className="text-xs text-stone-600 mt-1 leading-relaxed">
                {product.description}
              </p>
            )}
          </div>

          {/* Toppings / Add-ons if available */}
          {product.toppings && product.toppings.length > 0 && (
            <div className="p-3.5 bg-stone-50 rounded-xl border border-stone-200/80">
              <h4 className="font-semibold text-xs text-stone-800 mb-2.5 flex items-center justify-between">
                <span>Pilihan Tambahan / Topping</span>
                <span className="text-[10px] text-stone-400 font-normal">Opsional</span>
              </h4>
              <div className="space-y-1.5">
                {product.toppings.map(t => {
                  const isChecked = selectedToppings.some(st => st.id === t.id);
                  return (
                    <label
                      key={t.id}
                      onClick={() => toggleTopping(t)}
                      className={`flex items-center justify-between p-2.5 rounded-lg border cursor-pointer transition-all ${
                        isChecked
                          ? 'border-[#E52530] bg-white text-stone-900 shadow-xs font-semibold'
                          : 'border-stone-200 bg-white hover:border-stone-300 text-stone-700'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => {}}
                          className="w-4 h-4 rounded text-[#E52530] focus:ring-[#E52530]"
                        />
                        <span className="text-xs">{t.name}</span>
                      </div>
                      <span className="text-xs font-medium text-stone-600">
                        +Rp {t.price.toLocaleString('id-ID')}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Catatan untuk Dapur (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              placeholder="Contoh: jangan pakai micin, manis sedang, pedas banget..."
              maxLength={80}
              className="w-full border border-stone-200 rounded-xl p-2.5 bg-white text-xs text-stone-800 placeholder:text-stone-400 focus:outline-hidden focus:ring-2 focus:ring-[#E52530]/20 focus:border-[#E52530]"
            />
          </div>

          {/* Quantity selector */}
          <div className="flex items-center justify-between p-3 bg-stone-50 rounded-xl border border-stone-200/80">
            <span className="font-semibold text-xs text-stone-700">
              Jumlah Pesanan
            </span>
            <div className="flex items-center gap-2.5 bg-white p-1 rounded-lg border border-stone-200">
              <button
                onClick={() => setQuantity(Math.max(1, quantity - 1))}
                className="w-7 h-7 rounded-md bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-700"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-bold text-sm w-6 text-center">{quantity}</span>
              <button
                onClick={() => setQuantity(quantity + 1)}
                className="w-7 h-7 rounded-md bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-700"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Footer with subtotal and add button */}
        <div className="p-4 sm:p-5 border-t border-stone-100 bg-white flex items-center gap-3">
          <div className="flex-1">
            <span className="text-[10px] uppercase font-semibold text-stone-400 block">
              Subtotal
            </span>
            <span className="text-lg font-bold text-stone-900">
              Rp {totalPrice.toLocaleString('id-ID')}
            </span>
          </div>
          <button
            onClick={handleConfirm}
            className="flex-2 bg-[#E52530] hover:bg-[#d01e28] text-white font-semibold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Tambah ke Keranjang</span>
          </button>
        </div>
      </div>
    </div>
  );
};
