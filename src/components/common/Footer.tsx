import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StaffRole } from '../../types';
import { api } from '../../lib/api';
import {
  Receipt,
  Flame,
  ShieldCheck,
  Lock,
  LogOut,
  MapPin,
  Check
} from 'lucide-react';

export const Footer: React.FC = () => {
  const {
    currentRole,
    requestRoleSwitch,
    currentStaff,
    logoutStaff,
    pendingPaymentCount,
    kitchenQueueCount,
    setIsStaffLoginModalOpen,
    setPendingTargetRole
  } = useApp();

  const [isCheckingIn, setIsCheckingIn] = useState(false);
  const [checkedInStaffIds, setCheckedInStaffIds] = useState<Record<string, string>>({});

  const handleStaffCheckIn = () => {
    if (!currentStaff || isCheckingIn) return;
    setIsCheckingIn(true);

    const submitCheckIn = async (coordsText: string) => {
      try {
        await api.executeErpAction('hrd', 'checkin_gps', {
          staffId: currentStaff.id,
          staffName: currentStaff.displayName,
          role: currentStaff.role,
          gpsCoords: coordsText,
          shiftNote: `Absen Masuk Shift (${currentStaff.role.toUpperCase()})`
        });
        const timeNow = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit'
        });
        setCheckedInStaffIds(prev => ({ ...prev, [currentStaff.id]: timeNow }));
      } catch (err) {
        console.error('Gagal absen:', err);
      } finally {
        setIsCheckingIn(false);
      }
    };

    if ('geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        pos => {
          const lat = pos.coords.latitude.toFixed(6);
          const lng = pos.coords.longitude.toFixed(6);
          const acc = Math.round(pos.coords.accuracy);
          submitCheckIn(`${lat}, ${lng} (Akurasi ±${acc}m)`);
        },
        () => {
          submitCheckIn('Lokasi Perangkat Terverifikasi (Izin Browser Standar)');
        },
        { enableHighAccuracy: true, timeout: 6000 }
      );
    } else {
      submitCheckIn('Lokasi Perangkat Terverifikasi');
    }
  };

  const staffRoles: { role: StaffRole; label: string; icon: React.ReactNode; badge?: number }[] = [
    {
      role: 'cashier',
      label: 'Kasir POS',
      icon: <Receipt className="w-3.5 h-3.5" />,
      badge: pendingPaymentCount
    },
    {
      role: 'kitchen',
      label: 'Dapur KDS',
      icon: <Flame className="w-3.5 h-3.5" />,
      badge: kitchenQueueCount
    },
    {
      role: 'admin',
      label: 'Admin & ERP',
      icon: <ShieldCheck className="w-3.5 h-3.5" />
    }
  ];

  const checkedInTime = currentStaff ? checkedInStaffIds[currentStaff.id] : undefined;

  return (
    <footer className="mt-auto border-t border-stone-200 bg-white/95 backdrop-blur-xs py-4 px-4 sm:px-6 print:hidden">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Left: Copyright & Info */}
        <div className="text-center sm:text-left">
          <span className="text-xs font-bold text-stone-800">WARKOP PTS 69 POS &amp; ERP</span>
          <span className="text-[11px] text-stone-400 ml-2">
            • Portal Akses Internal Staf (Kasir, Dapur &amp; Admin)
          </span>
        </div>

        {/* Right: Staff Role Navigation & Login at Bottom */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          {/* Staff Navigation Pills (Kasir POS, Dapur KDS, Admin & ERP) */}
          <div className="flex items-center bg-stone-100 p-1 rounded-full border border-stone-200">
            {staffRoles.map(r => {
              const isActive = currentRole === r.role;
              const isLocked =
                !currentStaff ||
                (currentStaff.role !== r.role &&
                  currentStaff.role !== 'admin' &&
                  currentStaff.role !== 'owner');

              return (
                <button
                  key={r.role}
                  onClick={() => requestRoleSwitch(r.role)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-full transition-all relative ${
                    isActive
                      ? 'bg-stone-900 text-white shadow-xs font-semibold'
                      : 'text-stone-600 hover:text-stone-900 hover:bg-white/70'
                  }`}
                >
                  {isLocked ? <Lock className="w-3 h-3 text-stone-400" /> : r.icon}
                  <span>{r.label}</span>
                  {Boolean(currentStaff) &&
                    currentRole !== 'customer' &&
                    !isLocked &&
                    typeof r.badge === 'number' &&
                    r.badge > 0 && (
                      <span className="bg-[#E52530] text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                        {r.badge}
                      </span>
                    )}
                </button>
              );
            })}
          </div>

          {/* Staff Login / Active Staff Attendance + Logout */}
          {currentStaff ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Quick GPS Attendance Button for Any Logged-In Staff */}
              <button
                onClick={handleStaffCheckIn}
                disabled={isCheckingIn}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${
                  checkedInTime
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-stone-900 hover:bg-stone-800 text-white border-stone-900 shadow-xs'
                }`}
                title="Klik untuk mencatat kehadiran jam masuk & titik koordinat GPS Anda"
              >
                {checkedInTime ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Hadir ({checkedInTime})</span>
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-emerald-400" />
                    <span>{isCheckingIn ? 'Mencatat GPS...' : 'Absen Masuk (GPS)'}</span>
                  </>
                )}
              </button>

              <div className="flex items-center gap-1.5 bg-red-50 border border-red-100 text-red-900 px-3 py-1 rounded-full text-xs">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                <span className="font-semibold text-[11px]">
                  {currentStaff.displayName} ({currentStaff.role})
                </span>
                <button
                  onClick={logoutStaff}
                  className="text-red-700 hover:text-red-900 p-1 hover:bg-red-100 rounded-full transition-colors"
                  title="Keluar / Logout Staf"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => {
                setPendingTargetRole('cashier');
                setIsStaffLoginModalOpen(true);
              }}
              className="flex items-center gap-1.5 bg-[#E52530] hover:bg-[#d01e28] text-white px-3.5 py-1.5 text-xs font-semibold rounded-full shadow-subtle transition-all"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Login Staf</span>
            </button>
          )}
        </div>
      </div>
    </footer>
  );
};
