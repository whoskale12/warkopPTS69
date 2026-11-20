import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { ProductItem, CategoryItem } from '../../types';
import { ProductDetailModal } from './ProductDetailModal';
import { CartDrawer } from './CartDrawer';
import { OrderConfirmation } from './OrderConfirmation';
import {
  Search,
  ShoppingCart,
  Plus,
  AlertCircle,
  Coffee,
  Sparkles,
  QrCode,
  ArrowRight
} from 'lucide-react';

export const CustomerView: React.FC = () => {
  const {
    currentTable,
    cart,
    addToCart,
    cartTotal,
    activeCustomerOrder,
    setIsTableQrModalOpen,
    setTableForQrView
  } = useApp();

  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProductForDetail, setSelectedProductForDetail] = useState<ProductItem | null>(null);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  // Load menu
  useEffect(() => {
    async function loadMenu() {
      setIsLoading(true);
      try {
        const data = await api.getMenu();
        setCategories(data.categories);
        setProducts(data.products);
      } catch (err) {
        console.error('Failed to load menu:', err);
      } finally {
        setIsLoading(false);
      }
    }
    loadMenu();
  }, []);

  // If customer has an active submitted order, show the PRD-mandated Order Confirmation Page
  if (activeCustomerOrder) {
    return <OrderConfirmation />;
  }

  // Filter products
  const filteredProducts = products.filter(p => {
    const matchesCategory = selectedCategory === 'all' || p.categoryId === selectedCategory;
    const matchesSearch =
      p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const cartItemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen pb-32 w-full max-w-full overflow-x-hidden">
      {/* Warm Minimalist Welcome Banner */}
      <div className="bg-white border-b border-stone-200/80 px-4 py-6 sm:py-8">
        <div className="max-w-4xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 bg-red-50 text-[#E52530] text-[11px] font-semibold px-2.5 py-1 rounded-full mb-2 border border-red-100">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E52530]" />
              <span>Pemesanan Meja Mandiri</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900">
              Warkop PTS 69
            </h1>
            <p className="text-xs sm:text-sm text-stone-500 mt-1 max-w-lg">
              Pesan kopi, mie dok-dok, dan cemilan favorit langsung dari smartphone Anda tanpa antre.
            </p>
          </div>

          {/* Active Table Pill */}
          {currentTable ? (
            <div className="bg-stone-50 border border-stone-200/80 p-3 rounded-2xl flex items-center gap-3 shrink-0 shadow-subtle">
              <div className="w-10 h-10 rounded-xl bg-stone-900 text-white flex items-center justify-center font-bold text-base">
                {currentTable.number}
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 block">
                  Meja Anda
                </span>
                <span className="text-xs font-bold text-stone-800 block">
                  {currentTable.name}
                </span>
                <span className="text-[10px] text-emerald-600 font-medium">
                  ● Token Terverifikasi
                </span>
              </div>
            </div>
          ) : (
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl text-xs text-amber-800 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600" />
              <span>Silakan pilih nomor meja di menu atas.</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-4xl mx-auto px-4 py-6 space-y-6">
        {/* Search Bar & Category Filter Pills */}
        <div className="space-y-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="Cari kopi tubruk, indomie dok-dok, roti bakar..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-stone-200 rounded-xl text-xs sm:text-sm text-stone-900 placeholder:text-stone-400 shadow-subtle focus:outline-hidden focus:ring-2 focus:ring-[#E52530]/20 focus:border-[#E52530] transition-all"
            />
          </div>

          {/* Category Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
            <button
              onClick={() => setSelectedCategory('all')}
              className={`px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap transition-all ${
                selectedCategory === 'all'
                  ? 'bg-stone-900 text-white shadow-sm'
                  : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
              }`}
            >
              Semua Menu ({products.length})
            </button>
            {categories.map(c => {
              const count = products.filter(p => p.categoryId === c.id).length;
              const isActive = selectedCategory === c.id;
              return (
                <button
                  key={c.id}
                  onClick={() => setSelectedCategory(c.id)}
                  className={`px-4 py-2 text-xs font-semibold rounded-full whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-[#E52530] text-white shadow-sm'
                      : 'bg-white text-stone-600 border border-stone-200 hover:bg-stone-50'
                  }`}
                >
                  {c.name} ({count})
                </button>
              );
            })}
          </div>
        </div>

        {/* Product Cards Grid */}
        {isLoading ? (
          <div className="text-center py-16 text-stone-400 font-medium text-sm animate-pulse">
            Memuat daftar menu resmi Warkop PTS 69...
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="text-center py-16 bg-white border border-stone-200 rounded-2xl p-8 shadow-subtle">
            <Coffee className="w-10 h-10 text-stone-300 mx-auto mb-2 stroke-1" />
            <p className="font-bold text-base text-stone-700">
              {products.length === 0 ? 'Belum Ada Menu yang Ditambahkan' : 'Tidak ada menu yang sesuai'}
            </p>
            <p className="text-xs text-stone-500 mt-1">
              {products.length === 0
                ? 'Silakan tambahkan menu baru melalui panel Admin & ERP → Katalog & Barcode.'
                : 'Coba kata kunci lain atau pilih kategori yang berbeda.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredProducts.map(product => {
              const isAvailable = product.isAvailable !== false;

              return (
                <div
                  key={product.id}
                  className={`bg-white border border-stone-200/90 rounded-2xl p-4 flex flex-col justify-between shadow-card hover:shadow-card-hover transition-all duration-200 relative ${
                    !isAvailable ? 'opacity-60 bg-stone-50' : ''
                  }`}
                >
                  <div className="flex gap-3.5">
                    {/* Thumbnail */}
                    {product.image && (
                      <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl bg-stone-100 border border-stone-100 shrink-0 overflow-hidden relative">
                        <img
                          src={product.image}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                        {!isAvailable && (
                          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center">
                            <span className="font-semibold text-white text-[11px] bg-red-600 px-2 py-0.5 rounded-full">
                              Habis
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Details */}
                    <div className="flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-bold text-sm sm:text-base text-stone-900 leading-snug">
                          {product.name}
                        </h3>
                        {product.description && (
                          <p className="text-xs text-stone-500 font-normal line-clamp-2 mt-1">
                            {product.description}
                          </p>
                        )}
                      </div>

                      {/* Price & Topping info */}
                      <div className="mt-2">
                        <div className="text-base sm:text-lg font-bold text-[#E52530]">
                          Rp {product.price.toLocaleString('id-ID')}
                        </div>
                        {product.toppings && product.toppings.length > 0 && (
                          <span className="text-[10px] text-stone-400 font-medium block">
                            +{product.toppings.length} pilihan topping
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Add to Cart button */}
                  <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-stone-400">
                      {isAvailable ? 'Tersedia' : 'Stok Kosong'}
                    </span>
                    <button
                      onClick={() => {
                        if (isAvailable) {
                          setSelectedProductForDetail(product);
                        }
                      }}
                      disabled={!isAvailable}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all ${
                        isAvailable
                          ? 'bg-[#E52530] hover:bg-[#d01e28] text-white shadow-subtle active:scale-95'
                          : 'bg-stone-100 text-stone-400 cursor-not-allowed'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{isAvailable ? 'Tambah' : 'Habis'}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Floating Bottom Cart Bar */}
      {cartItemCount > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-30 p-4 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto">
            <div
              onClick={() => setIsCartOpen(true)}
              className="bg-stone-900/95 backdrop-blur-md text-white p-3.5 sm:p-4 rounded-2xl flex items-center justify-between shadow-elevation cursor-pointer hover:bg-stone-900 transition-all border border-stone-800"
            >
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-10 h-10 rounded-xl bg-[#E52530] flex items-center justify-center">
                    <ShoppingCart className="w-5 h-5 text-white" />
                  </div>
                  <span className="absolute -top-1.5 -right-1.5 bg-white text-[#E52530] font-bold text-xs w-5 h-5 rounded-full flex items-center justify-center shadow-xs">
                    {cartItemCount}
                  </span>
                </div>
                <div>
                  <span className="text-[11px] font-medium text-stone-400 block">
                    Total Pesanan ({cartItemCount} item)
                  </span>
                  <span className="font-bold text-base sm:text-lg text-white">
                    Rp {cartTotal.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              <button className="bg-white text-stone-900 font-semibold text-xs px-4 py-2.5 rounded-xl shadow-xs flex items-center gap-1 hover:bg-stone-100 transition-colors">
                <span>Lihat Keranjang</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProductForDetail}
        onClose={() => setSelectedProductForDetail(null)}
        onAddToCart={addToCart}
      />

      {/* Cart Drawer */}
      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />
    </div>
  );
};
