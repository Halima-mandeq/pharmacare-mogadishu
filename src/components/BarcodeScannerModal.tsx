import {
  AlertTriangle,
  CheckCircle2,
  Plus,
  RefreshCw,
  ScanBarcode,
  Search,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { MedicineArt } from './MedicineArt';
import { Modal } from './Modal';
import { formatCurrency, getStockStatus } from '../lib/format';
import type { Medicine } from '../types/pharmacy';

interface BarcodeScannerModalProps {
  open: boolean;
  medicines: Medicine[];
  currencySymbol: string;
  onClose: () => void;
  onAddMedicine: (medicineId: string, qty?: number) => void;
  onPickAlternative: (medicine: Medicine) => void;
}

function getBarcodeForMedicine(med: Medicine, index: number): string {
  const digits = `${med.batchNumber}-${med.id}`
    .split('')
    .reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) % 90000000, 10000000);
  return `8901${String(Math.abs(digits + index * 17)).slice(0, 8).padStart(8, '0')}`;
}

function playScanBeep(success: boolean): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = success ? 980 : 280;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (success ? 0.09 : 0.18));
    osc.onended = () => {
      void ctx.close();
    };
  } catch {
    // Ignore audio errors if blocked by browser policy
  }
}

export function BarcodeScannerModal({
  open,
  medicines,
  currencySymbol,
  onClose,
  onAddMedicine,
  onPickAlternative,
}: BarcodeScannerModalProps) {
  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [matchedMed, setMatchedMed] = useState<Medicine | null>(null);
  const [lastCode, setLastCode] = useState<string>('');
  const [notFoundCode, setNotFoundCode] = useState<string | null>(null);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);
  const scanTimerRef = useRef<number | null>(null);

  const catalog = useMemo(
    () =>
      medicines.map((med, idx) => ({
        med,
        barcode: getBarcodeForMedicine(med, idx),
      })),
    [medicines],
  );

  const sampleButtons = useMemo(() => {
    const preferred = catalog.filter(
      (entry) =>
        ['med-1', 'med-2', 'med-3', 'med-4', 'med-7', 'med-12'].includes(entry.med.id),
    );
    return preferred.length > 0 ? preferred : catalog.slice(0, 6);
  }, [catalog]);

  useEffect(() => {
    if (!open) {
      if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);
      setScanning(false);
      setManualCode('');
      setNotFoundCode(null);
      setMatchedMed(null);
      setLastCode('');
      setAddedFeedbackId(null);
    }
  }, [open]);

  const performLookup = (rawCode: string, simulateDelay = true) => {
    const code = rawCode.trim();
    if (!code) return;

    if (scanTimerRef.current) window.clearTimeout(scanTimerRef.current);
    setScanning(true);
    setNotFoundCode(null);
    setAddedFeedbackId(null);
    setLastCode(code);

    const resolve = () => {
      const q = code.toLowerCase();
      const found = catalog.find(
        (entry) =>
          entry.barcode.toLowerCase() === q ||
          entry.med.batchNumber.toLowerCase() === q ||
          entry.med.rackLocation.toLowerCase() === q ||
          entry.med.name.toLowerCase() === q,
      );

      setScanning(false);
      if (found) {
        setMatchedMed(found.med);
        setNotFoundCode(null);
        setRecentIds((prev) => [found.med.id, ...prev.filter((id) => id !== found.med.id)].slice(0, 4));
        if (soundEnabled) playScanBeep(true);
      } else {
        setMatchedMed(null);
        setNotFoundCode(code);
        if (soundEnabled) playScanBeep(false);
      }
    };

    if (simulateDelay) {
      scanTimerRef.current = window.setTimeout(resolve, 420);
    } else {
      resolve();
    }
  };

  const handleRandomScan = () => {
    if (catalog.length === 0) return;
    const picked = catalog[Math.floor(Math.random() * catalog.length)];
    setManualCode(picked.barcode);
    performLookup(picked.barcode, true);
  };

  const handleAddMatched = (med: Medicine, closeAfter = false) => {
    onAddMedicine(med.id, 1);
    setAddedFeedbackId(med.id);
    if (closeAfter) {
      onClose();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLookup(manualCode, true);
  };

  const matchedStatus = matchedMed ? getStockStatus(matchedMed) : null;
  const matchedUnavailable =
    matchedMed && (matchedMed.stock <= 0 || matchedStatus === 'Expired');

  const recentMeds = recentIds
    .map((id) => catalog.find((c) => c.med.id === id))
    .filter((item): item is { med: Medicine; barcode: string } => Boolean(item));

  return (
    <Modal
      open={open}
      title="Scan Medicine Barcode"
      subtitle="Simulated camera viewfinder for fast barcode, batch, or rack lookup."
      onClose={onClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        {/* Simulated Camera Viewfinder */}
        <div className="relative rounded-xl bg-[#0F172A] overflow-hidden h-[196px] flex flex-col items-center justify-center px-6">
          {/* Subtle grid backdrop simulating camera lens */}
          <div
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{
              backgroundImage:
                'linear-gradient(to right, rgba(148,163,184,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.22) 1px, transparent 1px)',
              backgroundSize: '28px 28px',
            }}
          />

          {/* Audio toggle */}
          <button
            type="button"
            onClick={() => setSoundEnabled((s) => !s)}
            aria-label={soundEnabled ? 'Mute scan sound' : 'Enable scan sound'}
            className="absolute top-3 right-3 z-10 w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          {/* Animated scan line */}
          <div
            className={`absolute left-8 right-8 top-4 h-0.5 rounded-full pointer-events-none barcode-scan-line ${
              notFoundCode
                ? 'bg-[#EF4444]'
                : matchedMed
                ? 'bg-[#22C55E]'
                : 'bg-[#38BDF8]'
            }`}
            style={{
              boxShadow: notFoundCode
                ? '0 0 12px rgba(239,68,68,0.85)'
                : matchedMed
                ? '0 0 12px rgba(34,197,94,0.85)'
                : '0 0 12px rgba(56,189,248,0.85)',
            }}
          />

          {/* Corner alignment frame */}
          <div className="relative w-64 max-w-full h-28 flex flex-col items-center justify-center">
            <span className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-white/80 rounded-tl-md" />
            <span className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-white/80 rounded-tr-md" />
            <span className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-white/80 rounded-bl-md" />
            <span className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-white/80 rounded-br-md" />

            {/* Stylized barcode silhouette inside frame */}
            <div className="flex items-center justify-center gap-1 h-12 opacity-60" aria-hidden="true">
              {[3, 1, 2, 4, 1, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 1, 3, 2, 4, 1].map((w, idx) => (
                <span
                  key={idx}
                  className="bg-white rounded-[1px] h-full"
                  style={{ width: `${w * 1.6}px` }}
                />
              ))}
            </div>
            <p className="mt-2.5 text-xs font-mono tracking-wider text-slate-200 tabular-nums">
              {scanning
                ? 'Reading barcode...'
                : lastCode
                ? lastCode
                : 'Align barcode inside frame'}
            </p>
          </div>
        </div>

        {/* Manual Barcode / Batch Entry */}
        <form onSubmit={handleManualSubmit} className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter barcode, batch (e.g. PAR-402A), or rack..."
              className="w-full h-10 pl-9 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm font-mono text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={scanning || !manualCode.trim()}
            className="h-10 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-xs font-semibold transition-colors whitespace-nowrap"
          >
            Lookup
          </button>
          <button
            type="button"
            disabled={scanning}
            onClick={handleRandomScan}
            className="h-10 px-3.5 rounded-lg bg-white border border-[#E5EAF1] hover:bg-slate-50 text-slate-700 text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? 'animate-spin' : ''}`} />
            Simulate Scan
          </button>
        </form>

        {/* Scan Result Card */}
        {matchedMed && (
          <div
            className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
              matchedUnavailable
                ? 'bg-[#FEF2F2] border-[#FECACA]'
                : 'bg-[#F8FAFC] border-[#E5EAF1]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <MedicineArt form={matchedMed.form} accentTone={matchedMed.accentTone} compact />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-slate-900 truncate flex items-center gap-1.5">
                  {matchedUnavailable ? (
                    <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  )}
                  <span className="truncate">
                    {matchedMed.name} {matchedMed.dosage}
                  </span>
                </p>
                <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                  Batch {matchedMed.batchNumber} · Rack {matchedMed.rackLocation} ·{' '}
                  <span
                    className={
                      matchedUnavailable
                        ? 'text-[#DC2626] font-semibold'
                        : matchedStatus === 'Low Stock'
                        ? 'text-[#B45309] font-semibold'
                        : 'text-[#15803D] font-medium'
                    }
                  >
                    {matchedMed.stock} pcs ({matchedStatus})
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-sm font-bold text-slate-900 tabular-nums mr-1">
                {formatCurrency(matchedMed.price, currencySymbol)}
              </span>
              {matchedUnavailable ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onPickAlternative(matchedMed);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] text-xs font-semibold transition-colors"
                >
                  Find Alternative
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => handleAddMatched(matchedMed, false)}
                    className="px-3 py-2 rounded-lg bg-white border border-[#E5EAF1] hover:bg-slate-50 text-slate-800 text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {addedFeedbackId === matchedMed.id ? 'Added (+1)' : 'Add & Continue'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddMatched(matchedMed, true)}
                    className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors"
                  >
                    Add & Close
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {notFoundCode && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#DC2626] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              No medicine matched code <span className="font-mono font-semibold">{notFoundCode}</span>. Try a batch number like <span className="font-mono">PAR-402A</span> or click a sample below.
            </span>
          </div>
        )}

        {/* Quick Sample Barcodes */}
        <div>
          <p className="text-xs font-semibold text-slate-500 mb-2.5 flex items-center gap-1.5">
            <ScanBarcode className="w-3.5 h-3.5" />
            Quick Sample Barcodes (click to simulate scan)
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {sampleButtons.map(({ med, barcode }) => {
              const status = getStockStatus(med);
              return (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => {
                    setManualCode(barcode);
                    performLookup(barcode, true);
                  }}
                  className="text-left px-3 py-2.5 rounded-lg bg-white border border-[#E5EAF1] hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      {med.name} {med.dosage}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                      {barcode} · {med.batchNumber}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-medium shrink-0 tabular-nums ${
                      status === 'Out of Stock' || status === 'Expired'
                        ? 'text-[#DC2626]'
                        : status === 'Low Stock'
                        ? 'text-[#B45309]'
                        : 'text-[#15803D]'
                    }`}
                  >
                    {med.stock} pcs
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Recent Scans */}
        {recentMeds.length > 0 && (
          <div className="pt-3 border-t border-[#E5EAF1]">
            <p className="text-xs font-medium text-slate-400 mb-2">Recent Scans</p>
            <div className="flex flex-wrap gap-2">
              {recentMeds.map(({ med }) => (
                <button
                  key={med.id}
                  type="button"
                  onClick={() => onAddMedicine(med.id, 1)}
                  disabled={med.stock <= 0 || getStockStatus(med) === 'Expired'}
                  className="px-2.5 py-1.5 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] hover:border-[#2563EB] disabled:opacity-50 text-xs text-slate-700 transition-colors"
                >
                  + {med.name} {med.dosage}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
