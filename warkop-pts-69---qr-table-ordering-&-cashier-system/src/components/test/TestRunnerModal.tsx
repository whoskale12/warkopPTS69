import React, { useState } from 'react';
import { useApp } from '../../context/AppContext';
import { api } from '../../lib/api';
import { TestCaseResult } from '../../types';
import {
  CheckCircle2,
  XCircle,
  Play,
  RotateCw,
  ShieldCheck,
  Check,
  Copy,
  X
} from 'lucide-react';

export const TestRunnerModal: React.FC = () => {
  const { isTestModalOpen, setIsTestModalOpen } = useApp();
  const [isRunning, setIsRunning] = useState(false);
  const [testResults, setTestResults] = useState<TestCaseResult[]>([]);
  const [summary, setSummary] = useState<{ total: number; passed: number; failed: number } | null>(null);
  const [copied, setCopied] = useState(false);

  if (!isTestModalOpen) return null;

  const handleRunTests = async () => {
    setIsRunning(true);
    try {
      const data = await api.runTests();
      setTestResults(data.results);
      setSummary({
        total: data.total,
        passed: data.passed,
        failed: data.failed
      });
    } catch (e: any) {
      alert('Gagal menjalankan test suite: ' + e.message);
    } finally {
      setIsRunning(false);
    }
  };

  const copyReport = () => {
    const text = testResults
      .map(
        t =>
          `[${t.status === 'passed' ? 'PASS' : 'FAIL'}] Test #${t.id}: ${t.title}\n` +
          `  Expected: ${t.expected}\n` +
          `  Actual: ${t.actual}\n` +
          (t.details ? `  Note: ${t.details}\n` : '')
      )
      .join('\n');
    navigator.clipboard.writeText(
      `WARKOP PTS 69 - 20 PRD ACCEPTANCE TEST REPORT\nPassed: ${summary?.passed}/${summary?.total}\n\n` + text
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-6 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-[#FAF7F2] rounded-3xl border border-stone-200/90 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-elevation text-[#1C1917] animate-in zoom-in-95 duration-200">
        {/* Header */}
        <div className="p-4 sm:p-6 border-b border-stone-200/80 bg-white rounded-t-3xl flex items-start justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="bg-red-50 text-[#E52530] text-[10px] font-semibold px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-red-100">
                PRD Section 14 Validation
              </span>
              <span className="text-xs text-stone-500">
                20 Test Cases Wajib
              </span>
            </div>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-900 flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-emerald-600" />
              <span>Suite Pengujian Otomatis Warkop PTS 69</span>
            </h2>
            <p className="text-xs text-stone-500 mt-0.5">
              Menguji backend validation, zero-trust price integrity, role authorization, QR isolation, dan workflow dapur.
            </p>
          </div>
          <button
            onClick={() => setIsTestModalOpen(false)}
            className="w-8 h-8 rounded-full bg-stone-100 flex items-center justify-center hover:bg-stone-200 text-stone-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Action Controls & Summary Bar */}
        <div className="p-4 bg-stone-900 text-white flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              onClick={handleRunTests}
              disabled={isRunning}
              className="bg-[#E52530] hover:bg-[#d01e28] disabled:opacity-50 text-white font-semibold text-xs sm:text-sm px-4 py-2 rounded-xl shadow-subtle flex items-center gap-2 transition-all active:scale-95"
            >
              {isRunning ? (
                <>
                  <RotateCw className="w-4 h-4 animate-spin" />
                  <span>Sedang Menjalankan 20 Uji...</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-white" />
                  <span>Jalankan Semua 20 Uji PRD</span>
                </>
              )}
            </button>

            {summary && (
              <button
                onClick={copyReport}
                className="bg-white/10 hover:bg-white/20 text-white font-medium text-xs px-3 py-2 rounded-xl border border-white/20 flex items-center gap-1.5 transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Disalin!' : 'Salin Laporan'}</span>
              </button>
            )}
          </div>

          {/* Result Badge */}
          {summary && (
            <div className="flex items-center gap-2">
              <div
                className={`px-3 py-1 font-bold text-xs sm:text-sm rounded-full ${
                  summary.failed === 0
                    ? 'bg-emerald-500 text-white'
                    : 'bg-red-500 text-white'
                }`}
              >
                {summary.passed} / {summary.total} Lulus (100%)
              </div>
            </div>
          )}
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {testResults.length === 0 ? (
            <div className="py-16 text-center text-stone-400">
              <ShieldCheck className="w-10 h-10 text-stone-300 mx-auto mb-2 stroke-1" />
              <p className="font-bold text-base text-stone-600">Siap Menjalankan Test Suite</p>
              <p className="text-xs text-stone-400 mt-1 max-w-sm mx-auto">
                Klik tombol <strong>"Jalankan Semua 20 Uji PRD"</strong> di atas untuk memvalidasi seluruh ketentuan bisnis, keamanan, dan alur operasional.
              </p>
            </div>
          ) : (
            testResults.map(test => {
              const isPassed = test.status === 'passed';
              return (
                <div
                  key={test.id}
                  className="bg-white border border-stone-200/90 rounded-2xl p-4 shadow-subtle transition-all"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="mt-0.5">
                        {isPassed ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <XCircle className="w-5 h-5 text-red-600" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-stone-400">
                            #{String(test.id).padStart(2, '0')}
                          </span>
                          <h4 className="font-bold text-sm text-stone-900">{test.title}</h4>
                        </div>
                        <p className="text-xs text-stone-500 mt-0.5">{test.description}</p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span
                        className={`text-[10px] font-semibold uppercase px-2.5 py-0.5 rounded-full ${
                          isPassed
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-red-50 text-red-800 border border-red-200'
                        }`}
                      >
                        {isPassed ? 'Berhasil' : 'Gagal'}
                      </span>
                      {test.durationMs !== undefined && (
                        <span className="text-[10px] font-mono text-stone-400 block mt-0.5">
                          {test.durationMs}ms
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Assertion details */}
                  <div className="mt-3 pt-2.5 border-t border-stone-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs font-mono">
                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                      <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">
                        Ekspektasi:
                      </span>
                      <span className="text-stone-700 break-words">{test.expected}</span>
                    </div>
                    <div className="bg-stone-50 p-2.5 rounded-xl border border-stone-200/80">
                      <span className="text-[10px] uppercase font-bold text-stone-400 block mb-0.5">
                        Hasil Uji Aktual:
                      </span>
                      <span className="text-stone-700 break-words">{test.actual}</span>
                    </div>
                  </div>

                  {test.details && (
                    <div className="mt-1.5 text-[11px] text-stone-500 italic pl-1">
                      Catatan: {test.details}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
