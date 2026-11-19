import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext';
import { offlineEngine } from '../../lib/offlineSync';
import { api } from '../../lib/api';
import {
  Coffee,
  QrCode,
  Clock,
  ChevronDown,
  RefreshCw,
  CloudUpload
} from 'lucide-react';

export const Header: React.FC = () => {
  const {
    currentRole,
    requestRoleSwitch,
    currentTable,
    setCurrentTable,
    allTables,
    setIsTableQrModalOpen,
    setTableForQrView,
    activeCustomerOrder,
    setActiveCustomerOrder
  } = useApp();

  const [wibTime, setWibTime] = useState('');
  const [isTableDropdownOpen, setIsTableDropdownOpen] = useState(false);
  const [outboxCount, setOutboxCount] = useState<number>(offlineEngine.getOutboxQueue().length);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  const refreshOfflineStatus = useCallback(() => {
    setOutboxCount(offlineEngine.getOutboxQueue().length);
  }, []);

  useEffect(() => {
    // Ensure simulated offline is always disabled in production mode
    offlineEngine.setSimulatedOffline(false);
    refreshOfflineStatus();
    const interval = setInterval(refreshOfflineStatus, 1500);
    window.addEventListener('online', refreshOfflineStatus);
    window.addEventListener('offline', refreshOfflineStatus);
    return () => {
      clearInterval(interval);
      window.removeEventListener('online', refreshOfflineStatus);
      window.removeEventListener('offline', refreshOfflineStatus);
    };
  }, [refreshOfflineStatus]);

  const handleManualSync = async () => {
    offlineEngine.setSimulatedOffline(false);
    setIsSyncing(true);
    try {
      const res = await api.syncOfflineOutbox();
      setSyncNotice(`${res.syncedCount} transaksi lokal disinkronkan ke Cloud Server!`);
      setTimeout(() => setSyncNotice(null), 4000);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSyncing(false);
      refreshOfflineStatus();
    }
  };

  // Live WIB Clock
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const formatted = new Intl.DateTimeFormat('id-ID', {
        timeZone: 'Asia/Jakarta',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      }).format(now);
      setWibTime(`${formatted} WIB`);
    };
    updateTime();
    const timer = setInterval(updateTime, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone-200 shadow-subtle print:hidden">
      {/* Top utility bar */}
      <div className="bg-stone-900 text-stone-300 text-[11px] font-medium px-4 py-1.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400" />
          <span className="font-semibold text-white">WARKOP PTS 69</span>
          <span className="hidden md:inline text-stone-400">
            • Sistem Pemesanan Meja &amp; Kasir Terintegrasi
          </span>
          {syncNotice && (
            <span className="bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 px-2 py-0.5 rounded text-[10px] font-semibold">
              {syncNotice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          {/* Outbox Queue Badge & Sync Trigger */}
          {outboxCount > 0 && (
            <button
              onClick={handleManualSync}
              disabled={isSyncing}
              className="flex items-center gap-1 bg-[#E52530] hover:bg-[#d01e28] text-white px-2.5 py-0.5 rounded text-[10px] font-bold transition-all"
              title="Sinkronkan antrean transaksi ke server Cloud"
            >
              {isSyncing ? (
                <RefreshCw className="w-3 h-3 animate-spin" />
              ) : (
                <CloudUpload className="w-3 h-3" />
              )}
              <span>Outbox ({outboxCount}) • Sync</span>
            </button>
          )}

          <div className="flex items-center gap-1.5 text-stone-400 pl-1">
            <Clock className="w-3 h-3 text-stone-300" />
            <span className="font-mono tabular-nums text-stone-200">{wibTime || 'Asia/Jakarta'}</span>
          </div>
        </div>
      </div>

      {/* Main navigation header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        {/* Brand Logo & Table Selection */}
        <div className="flex items-center gap-3">
          <div
            onClick={() => requestRoleSwitch('customer')}
            className="cursor-pointer group flex items-center gap-2.5"
          >
            <div className="w-9 h-9 rounded-xl bg-[#E52530] text-white flex items-center justify-center font-anton text-xl shadow-sm group-hover:scale-105 transition-transform">
              69
            </div>
            <div>
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-bold text-base tracking-tight text-stone-900">
                  WARKOP PTS 69
                </span>
              </div>
              <p className="text-[11px] text-stone-500 font-medium">
                E-Menu &amp; Pesanan Meja
              </p>
            </div>
          </div>

          {/* Table Indicator Pill */}
          {currentTable && (
            <div className="relative ml-1 sm:ml-2">
              <button
                onClick={() => setIsTableDropdownOpen(!isTableDropdownOpen)}
                className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200/80 text-stone-800 px-3 py-1.5 text-xs font-semibold rounded-full border border-stone-200 transition-colors"
                title="Pilih Nomor Meja"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                <span>{currentTable.name}</span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
              </button>

              {/* Table Switcher Dropdown */}
              {isTableDropdownOpen && (
                <div className="absolute left-0 mt-2 w-64 bg-white border border-stone-200 rounded-2xl shadow-elevation z-50 p-2 text-stone-900 animate-in fade-in zoom-in-95 duration-150">
                  <div className="text-[11px] font-bold text-stone-400 uppercase tracking-wider px-3 py-2 border-b border-stone-100 flex justify-between items-center">
                    <span>Pilih Meja Pemesanan</span>
                    <button
                      onClick={() => setIsTableDropdownOpen(false)}
                      className="text-stone-400 hover:text-stone-700"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="max-h-60 overflow-y-auto space-y-1 p-1">
                    {allTables.map(t => (
                      <div
                        key={t.id}
                        onClick={() => {
                          setCurrentTable(t);
                          setIsTableDropdownOpen(false);
                          if (activeCustomerOrder) {
                            setActiveCustomerOrder(null);
                          }
                        }}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer text-xs transition-colors ${
                          currentTable.id === t.id
                            ? 'bg-red-50 text-[#E52530] font-semibold'
                            : 'hover:bg-stone-50 text-stone-700'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2 h-2 rounded-full ${
                              t.isActive ? 'bg-emerald-500' : 'bg-red-400'
                            }`}
                          />
                          <span>{t.name}</span>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setTableForQrView(t);
                            setIsTableQrModalOpen(true);
                            setIsTableDropdownOpen(false);
                          }}
                          className="p-1 hover:bg-stone-200 rounded text-stone-500 hover:text-stone-900"
                          title="Lihat QR Code Meja"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Action Controls & Customer Navigation (Top Header) */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Table QR Button */}
          {currentTable && (
            <button
              onClick={() => {
                setTableForQrView(currentTable);
                setIsTableQrModalOpen(true);
              }}
              className="flex items-center gap-1.5 bg-stone-100 hover:bg-stone-200/80 text-stone-800 px-3 py-1.5 text-xs font-semibold rounded-full border border-stone-200 transition-all"
              title="Lihat QR Meja Ini"
            >
              <QrCode className="w-3.5 h-3.5 text-stone-600" />
              <span className="hidden sm:inline">QR Meja</span>
            </button>
          )}

          {/* Pelanggan Meja Pill (Always at Top) */}
          <button
            onClick={() => requestRoleSwitch('customer')}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-full border transition-all ${
              currentRole === 'customer'
                ? 'bg-stone-900 text-white border-stone-900 shadow-xs'
                : 'bg-stone-100 text-stone-700 border-stone-200 hover:bg-stone-200/80'
            }`}
          >
            <Coffee className="w-3.5 h-3.5" />
            <span>Pelanggan Meja</span>
          </button>
        </div>
      </div>
    </header>
  );
};
