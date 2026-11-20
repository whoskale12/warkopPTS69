import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { StaffRole } from '../../types';
import {
  Lock,
  ShieldCheck,
  Receipt,
  Flame,
  Delete,
  AlertCircle,
  KeyRound,
  X,
  LogIn
} from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  targetRole?: StaffRole;
}

export const StaffLoginModal: React.FC<Props> = ({ isOpen, onClose, targetRole = 'cashier' }) => {
  const { loginStaff, loginStaffWithGoogle } = useApp();
  const [selectedRole, setSelectedRole] = useState<StaffRole>(targetRole);
  const [pin, setPin] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  React.useEffect(() => {
    if (targetRole && targetRole !== 'customer') {
      setSelectedRole(targetRole);
    }
    setPin('');
    setErrorMessage(null);
  }, [targetRole, isOpen]);

  const handleKeyPress = React.useCallback((digit: string) => {
    setPin(prev => (prev.length < 4 ? (prev + digit).slice(0, 4) : prev));
    setErrorMessage(null);
  }, []);

  const handleBackspace = React.useCallback(() => {
    setPin(prev => prev.slice(0, -1));
    setErrorMessage(null);
  }, []);

  const handleClear = () => {
    setPin('');
    setErrorMessage(null);
  };

  const handleSubmit = React.useCallback(
    async (pinToSubmit?: string) => {
      const finalPin = (pinToSubmit ?? pin).slice(0, 4);
      if (finalPin.length < 4) {
        setErrorMessage('Masukkan 4 digit PIN staf terlebih dahulu.');
        return;
      }

      setIsLoading(true);
      setErrorMessage(null);

      try {
        const success = await loginStaff(finalPin, selectedRole);
        if (success) {
          onClose();
          setPin('');
        } else {
          setErrorMessage('PIN salah atau akun tidak memiliki hak akses untuk bagian ini.');
        }
      } catch (err: any) {
        setErrorMessage(err.message || 'Login gagal. Periksa kembali PIN Anda.');
      } finally {
        setIsLoading(false);
      }
    },
    [loginStaff, onClose, pin, selectedRole]
  );

  React.useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleKeyPress(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (pin.length === 4 && !isLoading) {
          handleSubmit(pin);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, handleKeyPress, handleBackspace, handleSubmit, pin, isLoading]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const success = await loginStaffWithGoogle(selectedRole);
      if (success) {
        onClose();
        setPin('');
      } else {
        setErrorMessage('Gagal masuk dengan akun Google.');
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Autentikasi Google dibatalkan atau gagal.');
    } finally {
      setIsLoading(false);
    }
  };

  const roleConfigs = [
    {
      role: 'cashier' as StaffRole,
      label: 'Kasir',
      icon: <Receipt className="w-4 h-4" />
    },
    {
      role: 'kitchen' as StaffRole,
      label: 'Dapur / KDS',
      icon: <Flame className="w-4 h-4" />
    },
    {
      role: 'admin' as StaffRole,
      label: 'Admin / Owner',
      icon: <ShieldCheck className="w-4 h-4" />
    }
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-sm w-full p-6 shadow-elevation border border-[#E7E3D8] text-[#1C1917] relative animate-in zoom-in-95 duration-200">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 w-8 h-8 rounded-full flex items-center justify-center text-stone-400 hover:text-stone-700 hover:bg-stone-100 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="text-center mb-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-[#E52530] flex items-center justify-center mx-auto mb-2.5 shadow-subtle border border-red-100">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-stone-900">
            Masuk Akses Staf
          </h2>
          <p className="text-xs text-stone-500 mt-1">
            Area operasional khusus kasir, dapur, dan manajemen.
          </p>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-1 bg-stone-100 rounded-xl mb-4">
          {roleConfigs.map(c => {
            const isSelected = selectedRole === c.role;
            return (
              <button
                key={c.role}
                type="button"
                onClick={() => {
                  setSelectedRole(c.role);
                  setErrorMessage(null);
                }}
                className={`py-2 px-1 text-xs font-medium rounded-lg flex flex-col items-center gap-1 transition-all ${
                  isSelected
                    ? 'bg-white text-stone-900 shadow-sm font-semibold'
                    : 'text-stone-500 hover:text-stone-800'
                }`}
              >
                {c.icon}
                <span className="text-[11px] leading-tight">{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Error Alert */}
        {errorMessage && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* PIN Dots Display (Strictly 4 Digits) */}
        <div className="mb-4 text-center">
          <label className="text-[11px] font-medium uppercase tracking-wider text-stone-400 block mb-1.5">
            Masukkan 4 Digit PIN Staf ({pin.length}/4)
          </label>
          <div className="flex justify-center items-center gap-3 h-8">
            {[0, 1, 2, 3].map(index => {
              const hasDigit = pin.length > index;
              return (
                <div
                  key={index}
                  className={`w-3.5 h-3.5 rounded-full transition-all duration-150 ${
                    hasDigit
                      ? 'bg-[#E52530] scale-110 shadow-sm'
                      : 'bg-stone-200 scale-100'
                  }`}
                />
              );
            })}
          </div>
        </div>

        {/* Sleek Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2 mb-3">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(num => (
            <button
              key={num}
              type="button"
              disabled={pin.length >= 4}
              onClick={() => handleKeyPress(num)}
              className="h-11 rounded-xl bg-stone-50 hover:bg-stone-100 disabled:opacity-50 text-stone-800 font-semibold text-lg active:scale-95 transition-all flex items-center justify-center border border-stone-100"
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            onClick={handleClear}
            className="h-11 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-500 text-xs font-medium active:scale-95 transition-all flex items-center justify-center border border-stone-100"
          >
            Hapus
          </button>
          <button
            type="button"
            disabled={pin.length >= 4}
            onClick={() => handleKeyPress('0')}
            className="h-11 rounded-xl bg-stone-50 hover:bg-stone-100 disabled:opacity-50 text-stone-800 font-semibold text-lg active:scale-95 transition-all flex items-center justify-center border border-stone-100"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            className="h-11 rounded-xl bg-stone-50 hover:bg-stone-100 text-stone-600 active:scale-95 transition-all flex items-center justify-center border border-stone-100"
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>

        {/* Submit PIN Button */}
        <button
          type="button"
          onClick={() => handleSubmit()}
          disabled={isLoading || pin.length < 4}
          className="w-full py-2.5 px-4 rounded-xl bg-[#E52530] hover:bg-[#d01e28] disabled:opacity-50 text-white font-medium text-sm transition-all shadow-sm flex items-center justify-center gap-2 mb-2"
        >
          <KeyRound className="w-4 h-4" />
          <span>{isLoading ? 'Memverifikasi...' : 'Masuk dengan PIN'}</span>
        </button>

        {/* Cloud Auth Google Login Button */}
        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={isLoading}
          className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:opacity-50 text-white font-medium text-xs transition-all flex items-center justify-center gap-2"
        >
          <LogIn className="w-4 h-4" />
          <span>Masuk dengan Akun Google</span>
        </button>
      </div>
    </div>
  );
};
