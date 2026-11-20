import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useApp } from '../../context/AppContext';
import { Copy, Check, ExternalLink, X, Printer } from 'lucide-react';

export const TableQrModal: React.FC = () => {
  const { isTableQrModalOpen, setIsTableQrModalOpen, tableForQrView, setCurrentTable } = useApp();
  const [copied, setCopied] = React.useState(false);
  const defaultOrigin = React.useMemo(() => {
    // Priority: window.location.origin (current environment)
    const rawOrigin = window.location.origin;
    if (rawOrigin.includes('vercel.app') || rawOrigin.includes('localhost')) return rawOrigin;
    // Fallback
    return 'https://warkoppts69.vercel.app';
  }, []);
  const [customOrigin, setCustomOrigin] = React.useState(defaultOrigin);

  if (!isTableQrModalOpen || !tableForQrView) return null;

  const cleanOrigin = (customOrigin.trim() || defaultOrigin).replace(/\/+$/, '');
  const qrUrl = `${cleanOrigin}/?table=${tableForQrView.qrToken}`;

  const handleCopy = () => {
    navigator.clipboard.writeText(qrUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenTableMenu = () => {
    setCurrentTable(tableForQrView);
    setIsTableQrModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl border border-stone-200 p-6 sm:p-7 max-w-sm w-full shadow-elevation text-[#1C1917] relative animate-in zoom-in-95 duration-200">
        <button
          onClick={() => setIsTableQrModalOpen(false)}
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-500 transition-colors print:hidden"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="text-center mb-5">
          <span className="bg-red-50 text-[#E52530] text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-red-100">
            QR Meja Resmi #{tableForQrView.number}
          </span>
          <h2 className="text-xl font-bold tracking-tight mt-1.5 text-stone-900">
            {tableForQrView.name}
          </h2>
          <p className="text-xs text-stone-500 mt-0.5">
            Scan untuk membuka sesi pemesanan mandiri meja ini
          </p>
        </div>

        {/* Printable/Scannable QR Card */}
        <div className="bg-stone-50 rounded-2xl border border-stone-200/80 p-5 flex flex-col items-center justify-center shadow-subtle">
          <div className="p-3 bg-white rounded-xl shadow-xs border border-stone-100">
            <QRCodeSVG
              value={qrUrl}
              size={170}
              level="H"
              fgColor="#1C1917"
              bgColor="#FFFFFF"
            />
          </div>
          <div className="mt-3.5 text-center">
            <span className="font-bold text-sm text-[#E52530] tracking-wide block">
              WARKOP PTS 69 • MEJA {tableForQrView.number}
            </span>
            <span className="text-[10px] font-mono text-stone-400 break-all block mt-0.5">
              Token: {tableForQrView.qrToken}
            </span>
          </div>
        </div>

        {/* Public Domain Config (Hidden on Print) */}
        <div className="mt-3.5 bg-stone-50 border border-stone-200 rounded-xl p-2.5 text-left print:hidden">
          <label className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block mb-1">
            Domain Web Tujuan QR (Otomatis Link Public/Deploy):
          </label>
          <input
            type="text"
            value={customOrigin}
            onChange={e => setCustomOrigin(e.target.value)}
            placeholder="https://domain-warkop-anda.run.app"
            className="w-full bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-[11px] font-mono text-stone-700 focus:outline-none focus:border-[#E52530]"
          />
          <p className="text-[10px] text-stone-400 mt-1 leading-tight">
            Pastikan aplikasi sudah di-<strong>Deploy / Share Public</strong> agar bisa dibuka dari kamera HP pelanggan.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="mt-3.5 space-y-2 print:hidden">
          <button
            onClick={handleOpenTableMenu}
            className="w-full bg-[#E52530] hover:bg-[#d01e28] text-white font-semibold text-xs sm:text-sm py-3 px-4 rounded-xl shadow-subtle flex items-center justify-center gap-2 transition-all active:scale-95"
          >
            <ExternalLink className="w-4 h-4" />
            <span>Buka Menu Meja Ini</span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={handleCopy}
              className="bg-stone-50 hover:bg-stone-100 text-stone-700 font-semibold text-xs py-2.5 px-3 rounded-xl border border-stone-200 flex items-center justify-center gap-1.5 transition-colors"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Disalin!' : 'Salin Link'}</span>
            </button>

            <button
              onClick={() => window.print()}
              className="bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 transition-colors"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Stiker QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
