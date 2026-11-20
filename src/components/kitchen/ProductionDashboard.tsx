import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { Order } from '../../types';
import { playChime } from '../../lib/sound';
import {
  Flame,
  ChefHat,
  BellRing,
  CheckCircle,
  RefreshCw,
  LogOut,
  Clock
} from 'lucide-react';

export const ProductionDashboard: React.FC = () => {
  const { currentStaff, logoutStaff } = useApp();
  const [queue, setQueue] = useState<Order[]>([]);
  const [completed, setCompleted] = useState<Order[]>([]);
  const [filterStatus, setFilterStatus] = useState<string>('active');
  const [isUpdating, setIsUpdating] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    try {
      const data = await api.getKitchenQueue({
        staffId: currentStaff?.id,
        role: currentStaff?.role || 'kitchen'
      });
      setQueue(data.queue);
      setCompleted(data.completed);
    } catch (err) {
      console.error('Failed to load kitchen queue:', err);
    }
  }, [currentStaff]);

  useEffect(() => {
    loadQueue();
    const interval = setInterval(loadQueue, 3000);
    return () => clearInterval(interval);
  }, [loadQueue]);

  const handleUpdateStatus = async (orderId: string, nextStatus: 'cooking' | 'ready' | 'served') => {
    setIsUpdating(orderId);
    try {
      const res = await api.updateKitchenStatus({
        orderId,
        targetStatus: nextStatus,
        staffId: currentStaff?.id || 'usr_kitchen',
        staffName: currentStaff?.displayName || 'Kang Ujang (Dapur)'
      });

      if (res.success) {
        if (nextStatus === 'ready') {
          playChime('ready');
        } else if (nextStatus === 'cooking') {
          playChime('order');
        }
        await loadQueue();
      }
    } catch (err: any) {
      alert(err.message || 'Gagal mengubah status produksi.');
    } finally {
      setIsUpdating(null);
    }
  };

  const filteredQueue = queue.filter(o => {
    if (filterStatus === 'active') return true;
    return o.fulfillmentStatus === filterStatus;
  });

  const countPending = queue.filter(o => o.fulfillmentStatus === 'pending').length;
  const countCooking = queue.filter(o => o.fulfillmentStatus === 'cooking').length;
  const countReady = queue.filter(o => o.fulfillmentStatus === 'ready').length;

  return (
    <div className="min-h-screen bg-[#F8F5EE] p-4 sm:p-6 text-[#1C1917]">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* KDS Header */}
        <div className="bg-white border border-stone-200/90 rounded-2xl p-5 sm:p-6 shadow-card flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-red-50 text-[#E52530] text-[11px] font-semibold px-2.5 py-0.5 rounded-full border border-red-100">
                Kitchen Display System (KDS)
              </span>
              <span className="text-xs text-stone-500">
                Khusus Pesanan Lunas • Warkop PTS 69
              </span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <Flame className="w-6 h-6 text-[#E52530]" />
              <span>Dapur & Produksi Pesanan</span>
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="bg-stone-50 border border-stone-200 px-3.5 py-2 rounded-xl flex items-center gap-2.5 shadow-subtle">
              <div className="w-8 h-8 rounded-lg bg-stone-900 text-white flex items-center justify-center">
                <ChefHat className="w-4 h-4 text-amber-400" />
              </div>
              <div>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-stone-400 block">
                  Koki Bertugas
                </span>
                <span className="text-xs font-bold text-stone-800">
                  {currentStaff?.displayName || 'Kang Ujang (Dapur)'}
                </span>
              </div>
            </div>

            <button
              onClick={loadQueue}
              className="p-2.5 border border-stone-200 rounded-xl bg-white hover:bg-stone-50 shadow-subtle transition-colors text-stone-600"
              title="Refresh Antrean Dapur"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <button
              onClick={logoutStaff}
              className="p-2.5 border border-red-200 rounded-xl bg-red-50 hover:bg-red-100 text-[#E52530] shadow-subtle transition-colors"
              title="Keluar / Logout"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Status Counters & Filters */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            onClick={() => setFilterStatus('active')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              filterStatus === 'active'
                ? 'bg-stone-900 text-white border-stone-900 shadow-sm'
                : 'bg-white text-stone-800 border-stone-200 hover:border-stone-300'
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wider block opacity-70 mb-0.5">
              Semua Antrean Aktif
            </span>
            <span className="text-2xl font-bold">{queue.length} Tiket</span>
          </button>

          <button
            onClick={() => setFilterStatus('pending')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              filterStatus === 'pending'
                ? 'bg-amber-400 text-stone-900 border-amber-500 shadow-sm'
                : 'bg-white text-stone-800 border-stone-200 hover:border-stone-300'
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wider block opacity-70 mb-0.5">
              1. Antrean Baru
            </span>
            <span className="text-2xl font-bold text-amber-700">{countPending} Tiket</span>
          </button>

          <button
            onClick={() => setFilterStatus('cooking')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              filterStatus === 'cooking'
                ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                : 'bg-white text-stone-800 border-stone-200 hover:border-stone-300'
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wider block opacity-70 mb-0.5">
              2. Sedang Dimasak
            </span>
            <span className="text-2xl font-bold text-amber-600">{countCooking} Tiket</span>
          </button>

          <button
            onClick={() => setFilterStatus('ready')}
            className={`p-4 rounded-2xl border text-left transition-all ${
              filterStatus === 'ready'
                ? 'bg-[#E52530] text-white border-[#E52530] shadow-sm'
                : 'bg-white text-stone-800 border-stone-200 hover:border-stone-300'
            }`}
          >
            <span className="text-[11px] font-medium uppercase tracking-wider block opacity-70 mb-0.5">
              3. Siap Diantar
            </span>
            <span className="text-2xl font-bold text-[#E52530]">{countReady} Tiket</span>
          </button>
        </div>

        {/* Live Kitchen Orders Cards */}
        {filteredQueue.length === 0 ? (
          <div className="bg-white border border-stone-200/90 rounded-2xl p-12 text-center shadow-card">
            <ChefHat className="w-10 h-10 text-stone-300 mx-auto mb-2 stroke-1" />
            <p className="font-bold text-lg text-stone-700">
              Tidak Ada Pesanan Di Antrean Dapur
            </p>
            <p className="text-xs text-stone-400 mt-1 max-w-sm mx-auto">
              Hanya pesanan yang pembayarannya <strong>sudah lunas diverifikasi kasir</strong> yang akan masuk ke sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredQueue.map(order => {
              const status = order.fulfillmentStatus;
              const isCooking = status === 'cooking';
              const isReady = status === 'ready';

              return (
                <div
                  key={order.id}
                  className={`bg-white border rounded-2xl p-4 flex flex-col justify-between shadow-card hover:shadow-card-hover transition-all duration-200 ${
                    isReady
                      ? 'border-[#E52530] bg-red-50/10'
                      : isCooking
                      ? 'border-amber-400 bg-amber-50/10'
                      : 'border-stone-200'
                  }`}
                >
                  <div>
                    {/* Header */}
                    <div className="flex items-start justify-between border-b border-stone-100 pb-3">
                      <div>
                        <span className="bg-stone-100 text-stone-700 text-[11px] font-semibold px-2 py-0.5 rounded-md inline-block">
                          {order.tableName}
                        </span>
                        <h3 className="font-bold text-lg text-[#E52530] tracking-tight mt-1">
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
                          className={`inline-block px-2.5 py-0.5 text-[10px] font-semibold rounded-full ${
                            isReady
                              ? 'bg-[#E52530] text-white animate-pulse'
                              : isCooking
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-amber-50 text-amber-800'
                          }`}
                        >
                          {isReady ? 'SIAP DISAJIKAN' : isCooking ? 'SEDANG DIMASAK' : 'ANTREAN BARU'}
                        </span>
                        <span className="text-[10px] text-stone-400 font-mono block mt-1">
                          Lunas:{' '}
                          {order.paidAt
                            ? new Date(order.paidAt).toLocaleTimeString('id-ID', {
                                hour: '2-digit',
                                minute: '2-digit'
                              }) + ' WIB'
                            : '-'}
                        </span>
                      </div>
                    </div>

                    {/* Items List */}
                    <div className="py-3 space-y-2 max-h-56 overflow-y-auto">
                      {order.items.map((item, idx) => (
                        <div
                          key={idx}
                          className="bg-stone-50 border border-stone-100 p-2.5 rounded-xl"
                        >
                          <div className="flex items-baseline justify-between">
                            <span className="font-bold text-sm text-stone-900">
                              {item.quantity}x {item.name}
                            </span>
                          </div>

                          {/* Toppings / Addons */}
                          {item.selectedToppings && item.selectedToppings.length > 0 && (
                            <div className="text-xs text-stone-600 mt-1 pl-2 border-l-2 border-[#E52530]">
                              Topping: {item.selectedToppings.map(t => t.name).join(', ')}
                            </div>
                          )}

                          {/* Customer notes */}
                          {item.notes && (
                            <div className="text-xs bg-amber-50 text-amber-900 font-medium p-1.5 mt-1 rounded-lg border border-amber-200">
                              Catatan Meja: "{item.notes}"
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Workflow Action Button */}
                  <div className="pt-3 border-t border-stone-100 mt-2">
                    {status === 'pending' && (
                      <button
                        onClick={() => handleUpdateStatus(order.id, 'cooking')}
                        disabled={isUpdating === order.id}
                        className="w-full bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs sm:text-sm min-h-[44px] px-3 py-2 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
                      >
                        <Flame className="w-4 h-4" />
                        <span>Mulai Masak</span>
                      </button>
                    )}

                    {status === 'cooking' && (
                      <button
                        onClick={() => handleUpdateStatus(order.id, 'ready')}
                        disabled={isUpdating === order.id}
                        className="w-full bg-[#E52530] hover:bg-[#d01e28] text-white font-semibold text-xs sm:text-sm min-h-[44px] px-3 py-2 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
                      >
                        <BellRing className="w-4 h-4 animate-bounce" />
                        <span>Makanan Siap Saji!</span>
                      </button>
                    )}

                    {status === 'ready' && (
                      <button
                        onClick={() => handleUpdateStatus(order.id, 'served')}
                        disabled={isUpdating === order.id}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs sm:text-sm py-2.5 px-3 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
                      >
                        <CheckCircle className="w-4 h-4" />
                        <span>Sudah Diantar ke Meja (Selesai)</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Completed Orders List */}
        {completed.length > 0 && (
          <div className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-subtle">
            <h4 className="font-semibold text-xs text-stone-500 uppercase tracking-wider mb-2">
              Pesanan Terakhir Disajikan ({completed.length})
            </h4>
            <div className="flex flex-wrap gap-2">
              {completed.slice(0, 10).map(o => (
                <div
                  key={o.id}
                  className="bg-stone-50 border border-stone-200 rounded-lg px-2.5 py-1 text-xs font-mono text-stone-600"
                >
                  <span className="font-bold text-emerald-600">{o.orderNumber}</span> ({o.tableName})
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
