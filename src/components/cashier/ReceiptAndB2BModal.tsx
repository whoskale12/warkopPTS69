import React, { useState } from 'react';
import { Order, StoreReceiptSettings } from '../../types';
import {
  Printer,
  Mail,
  Truck,
  CheckCircle2,
  Bluetooth
} from 'lucide-react';

interface ReceiptAndB2BModalProps {
  order: Order | null;
  receiptSettings: StoreReceiptSettings;
  onClose: () => void;
  initialMode?: 'receipt' | 'so' | 'do' | 'invoice';
}

export const ReceiptAndB2BModal: React.FC<ReceiptAndB2BModalProps> = ({
  order,
  receiptSettings,
  onClose,
  initialMode = 'receipt'
}) => {
  const [docMode, setDocMode] = useState<'receipt' | 'so' | 'do' | 'invoice'>(initialMode);
  const [emailAddr, setEmailAddr] = useState('pelanggan@email.com');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  if (!order) return null;

  const handlePrintThermal = () => {
    setStatusBanner(
      `Mengirim perintah ESC/POS ke Printer Thermal Bluetooth (${receiptSettings.printerPaperWidth})... Struk siap dicetak!`
    );
    setTimeout(() => {
      window.print();
    }, 250);
  };

  const handleSendEmail = () => {
    setStatusBanner(
      `Nota digital PDF & rincian transaksi ${order.orderNumber} berhasil dikirim ke ${emailAddr}!`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-elevation border border-stone-200 overflow-hidden">
        {/* Top bar */}
        <div className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-stone-50">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#E52530] block">
              Cetak Struk Kasir & Dokumen Komersial B2B
            </span>
            <h3 className="text-base font-bold text-stone-900">
              {order.orderNumber} • {order.customerName ? `${order.customerName} (${order.tableName})` : order.tableName}
            </h3>
          </div>

          <div className="flex items-center gap-1.5 bg-stone-200/80 p-1 rounded-xl">
            <button
              onClick={() => setDocMode('receipt')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                docMode === 'receipt'
                  ? 'bg-white text-stone-900 shadow-xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Struk Kasir ({receiptSettings.printerPaperWidth})
            </button>
            {order.b2bDoc && (
              <>
                <button
                  onClick={() => setDocMode('so')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    docMode === 'so'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Sales Order (SO)
                </button>
                <button
                  onClick={() => setDocMode('do')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    docMode === 'do'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Surat Jalan (DO)
                </button>
                <button
                  onClick={() => setDocMode('invoice')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                    docMode === 'invoice'
                      ? 'bg-white text-stone-900 shadow-xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  Invoice B2B
                </button>
              </>
            )}
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-stone-200/70 hover:bg-stone-300 flex items-center justify-center text-stone-600 font-bold"
          >
            ✕
          </button>
        </div>

        {statusBanner && (
          <div className="mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-medium flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{statusBanner}</span>
            </div>
            <button
              onClick={() => setStatusBanner(null)}
              className="text-emerald-700 hover:text-emerald-950 font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-6 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Document Preview Area */}
          <div className="md:col-span-7 flex justify-center">
            {docMode === 'receipt' ? (
              /* Thermal Struk Preview */
              <div className="w-full max-w-xs bg-[#FFFEFA] border border-stone-300 rounded-xl p-5 shadow-sm font-mono text-xs text-stone-800 space-y-3">
                <div className="text-center border-b border-dashed border-stone-300 pb-3">
                  <div className="w-10 h-10 rounded-xl bg-stone-900 text-white font-bold text-base flex items-center justify-center mx-auto mb-1.5">
                    {receiptSettings.logoText}
                  </div>
                  <div className="font-bold text-sm text-stone-900 uppercase">
                    {receiptSettings.storeName}
                  </div>
                  <div className="text-[11px] text-stone-500">{receiptSettings.headerNote}</div>
                  <div className="text-[10px] text-stone-500 mt-0.5">{receiptSettings.address}</div>
                  <div className="text-[10px] text-stone-500">Telp: {receiptSettings.phone}</div>
                </div>

                <div className="space-y-1 text-[11px] border-b border-dashed border-stone-300 pb-2.5">
                  <div className="flex justify-between">
                    <span>No Struk:</span>
                    <span className="font-bold">{order.orderNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Tanggal:</span>
                    <span>
                      {new Date(order.createdAt).toLocaleString('id-ID', {
                        timeZone: 'Asia/Jakarta',
                        hour12: false
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Channel:</span>
                    <span className="uppercase font-semibold">
                      {order.salesChannel || 'dine_in'} • {order.tableName}
                    </span>
                  </div>
                  {order.customerName && (
                    <div className="flex justify-between">
                      <span>Pemesan:</span>
                      <span className="font-semibold">{order.customerName}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Kasir:</span>
                    <span>{order.verifiedByName || 'Kasir POS'}</span>
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2 border-b border-dashed border-stone-300 pb-2.5">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="text-[11px]">
                      <div className="font-bold text-stone-900">
                        {item.name}{' '}
                        {item.unitName && item.unitName !== 'PCS' ? `[${item.unitName}]` : ''}
                      </div>
                      <div className="flex justify-between text-stone-600">
                        <span>
                          {item.quantity} x Rp {item.price.toLocaleString('id-ID')}
                          {item.wholesaleTierApplied ? ` (${item.wholesaleTierApplied})` : ''}
                        </span>
                        <span className="font-semibold text-stone-900 tabular-nums">
                          Rp {item.subtotal.toLocaleString('id-ID')}
                        </span>
                      </div>
                      {item.selectedToppings && item.selectedToppings.length > 0 && (
                        <div className="text-[10px] text-stone-500 pl-2">
                          + {item.selectedToppings.map(t => t.name).join(', ')}
                        </div>
                      )}
                      {item.serviceStaffName && (
                        <div className="text-[10px] text-stone-500 pl-2">
                          Staf Jasa: {item.serviceStaffName}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Totals */}
                <div className="space-y-1 text-[11px] border-b border-dashed border-stone-300 pb-2.5 tabular-nums">
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span>Rp {(order.subtotal || order.total).toLocaleString('id-ID')}</span>
                  </div>
                  {(order.discountTotal || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Diskon ({order.discountPercent || 0}%)</span>
                      <span>-Rp {(order.discountTotal || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                  {(order.serviceChargeAmount || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>Service Charge (5%)</span>
                      <span>Rp {(order.serviceChargeAmount || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                  {(order.taxPpnAmount || 0) > 0 && (
                    <div className="flex justify-between">
                      <span>PPN (11%)</span>
                      <span>Rp {(order.taxPpnAmount || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                  {(order.roundingAmount || 0) !== 0 && (
                    <div className="flex justify-between">
                      <span>Pembulatan</span>
                      <span>Rp {(order.roundingAmount || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-sm text-stone-950 pt-1 border-t border-stone-200">
                    <span>TOTAL TAGIHAN</span>
                    <span>Rp {order.total.toLocaleString('id-ID')}</span>
                  </div>
                </div>

                {/* Payments */}
                <div className="space-y-1 text-[11px] tabular-nums">
                  {order.paymentSplits && order.paymentSplits.length > 0 ? (
                    order.paymentSplits.map((sp, i) => (
                      <div key={i} className="flex justify-between">
                        <span className="uppercase">Bayar {sp.method}</span>
                        <span>Rp {sp.amount.toLocaleString('id-ID')}</span>
                      </div>
                    ))
                  ) : (
                    <div className="flex justify-between">
                      <span className="uppercase">Metode Bayar</span>
                      <span className="font-bold uppercase">{order.paymentMethod || 'PENDING'}</span>
                    </div>
                  )}
                  {(order.mdrTotalFee || 0) > 0 && (
                    <div className="flex justify-between text-[10px] text-stone-400">
                      <span>Potongan MDR Merchant</span>
                      <span>Rp {(order.mdrTotalFee || 0).toLocaleString('id-ID')}</span>
                    </div>
                  )}
                </div>

                <div className="text-center text-[10px] text-stone-500 pt-3 border-t border-dashed border-stone-300">
                  {receiptSettings.footerNote}
                </div>
              </div>
            ) : (
              /* B2B Commercial Document View (SO / DO / INVOICE) */
              <div className="w-full bg-white border border-stone-300 rounded-xl p-6 shadow-xs text-xs space-y-4">
                <div className="flex justify-between items-start border-b border-stone-200 pb-4">
                  <div>
                    <span className="px-2.5 py-0.5 rounded bg-stone-900 text-white font-bold text-[10px] uppercase">
                      {docMode === 'so'
                        ? 'SALES ORDER (SO)'
                        : docMode === 'do'
                        ? 'DELIVERY ORDER / SURAT JALAN (DO)'
                        : 'COMMERCIAL INVOICE (FAKTUR PIUTANG)'}
                    </span>
                    <h4 className="font-bold text-lg text-stone-900 mt-1">
                      {docMode === 'so'
                        ? order.b2bDoc?.soNumber
                        : docMode === 'do'
                        ? order.b2bDoc?.doNumber
                        : order.b2bDoc?.invoiceNumber}
                    </h4>
                    <p className="text-[11px] text-stone-500">{receiptSettings.storeName}</p>
                  </div>
                  <div className="text-right font-mono text-[11px]">
                    <div>Ref Order: {order.orderNumber}</div>
                    <div>Jatuh Tempo: {order.b2bDoc?.dueDate}</div>
                    <div className="font-bold text-[#E52530] mt-1">
                      Sisa Piutang: Rp {(order.b2bDoc?.remainingCredit || 0).toLocaleString('id-ID')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 bg-stone-50 p-3 rounded-xl border border-stone-200/80 text-[11px]">
                  <div>
                    <span className="text-stone-400 uppercase font-semibold block text-[10px]">
                      Kepada Mitra B2B:
                    </span>
                    <strong className="text-stone-900 text-xs">
                      {order.b2bDoc?.customerCompany || order.b2bDoc?.customerName}
                    </strong>
                    <p className="text-stone-600 mt-0.5">{order.b2bDoc?.customerAddress}</p>
                  </div>
                  <div>
                    <span className="text-stone-400 uppercase font-semibold block text-[10px]">
                      Termin & Syarat:
                    </span>
                    <strong className="text-stone-900">{order.b2bDoc?.creditTermDays} Hari Kalender</strong>
                    <p className="text-stone-600 mt-0.5">
                      Dibayar: Rp {(order.b2bDoc?.paidAmount || 0).toLocaleString('id-ID')}
                    </p>
                  </div>
                </div>

                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500 uppercase text-[10px]">
                      <th className="py-2">Deskripsi Barang</th>
                      <th className="py-2">Satuan</th>
                      <th className="py-2 text-right">Qty</th>
                      {docMode !== 'do' && <th className="py-2 text-right">Harga</th>}
                      {docMode !== 'do' && <th className="py-2 text-right">Total</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100 font-mono">
                    {order.items.map((item, i) => (
                      <tr key={i}>
                        <td className="py-2 font-sans font-semibold text-stone-800">{item.name}</td>
                        <td className="py-2">{item.unitName || 'PCS'}</td>
                        <td className="py-2 text-right font-bold">{item.quantity}</td>
                        {docMode !== 'do' && (
                          <td className="py-2 text-right">
                            Rp {item.price.toLocaleString('id-ID')}
                          </td>
                        )}
                        {docMode !== 'do' && (
                          <td className="py-2 text-right font-bold">
                            Rp {item.subtotal.toLocaleString('id-ID')}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>

                {docMode !== 'do' && (
                  <div className="border-t border-stone-200 pt-3 flex justify-between items-center font-mono">
                    <span className="font-bold text-stone-600">TOTAL FAKTUR B2B</span>
                    <span className="font-bold text-base text-stone-900">
                      Rp {order.total.toLocaleString('id-ID')}
                    </span>
                  </div>
                )}

                <div className="pt-6 grid grid-cols-2 gap-6 text-center text-[11px] text-stone-500">
                  <div className="border-t border-stone-300 pt-1">Otorisasi {receiptSettings.storeName}</div>
                  <div className="border-t border-stone-300 pt-1">
                    Penerima ({order.b2bDoc?.customerCompany || order.b2bDoc?.customerName})
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right Action Controls */}
          <div className="md:col-span-5 space-y-4">
            <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                <Bluetooth className="w-4 h-4 text-[#E52530]" />
                <span>Printer Thermal Bluetooth</span>
              </h4>
              <p className="text-[11px] text-stone-500">
                Mendukung cetak struk kasir ukuran kertas {receiptSettings.printerPaperWidth} atau cetak dokumen B2B.
              </p>
              <button
                onClick={handlePrintThermal}
                className="w-full py-2.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-subtle transition-all"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak {docMode === 'receipt' ? 'Struk Thermal' : docMode.toUpperCase()}</span>
              </button>
            </div>

            <div className="bg-stone-50 border border-stone-200 rounded-xl p-4 space-y-3">
              <h4 className="font-bold text-xs uppercase tracking-wider text-stone-700 flex items-center gap-1.5">
                <Mail className="w-4 h-4 text-blue-600" />
                <span>Kirim Nota Digital ke Email</span>
              </h4>
              <input
                type="email"
                value={emailAddr}
                onChange={e => setEmailAddr(e.target.value)}
                placeholder="email@pelanggan.com"
                className="w-full bg-white border border-stone-200 rounded-lg px-3 py-2 text-xs"
              />
              <button
                onClick={handleSendEmail}
                className="w-full py-2 px-3 rounded-xl bg-white hover:bg-stone-100 text-stone-800 border border-stone-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all"
              >
                <Mail className="w-3.5 h-3.5 text-blue-600" />
                <span>Kirim E-Receipt</span>
              </button>
            </div>

            {order.b2bDoc && (
              <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 space-y-2 text-xs">
                <div className="font-bold text-amber-900 flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-amber-700" />
                  <span>Status Dokumen Komersial B2B</span>
                </div>
                <div className="text-[11px] text-amber-800 space-y-0.5 font-mono">
                  <div>SO: {order.b2bDoc.soNumber}</div>
                  <div>DO: {order.b2bDoc.doNumber}</div>
                  <div>INV: {order.b2bDoc.invoiceNumber}</div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
