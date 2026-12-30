import { CheckCircle2, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { ThemeMode } from '../lib/theme';
import type { PharmacySettings } from '../types/pharmacy';

interface SettingsViewProps {
  settings: PharmacySettings;
  databaseMode: 'mongodb' | 'local-store';
  theme: ThemeMode;
  onThemeChange: (theme: ThemeMode) => void;
  onDataChanged: () => Promise<void>;
}

export function SettingsView({
  settings,
  databaseMode,
  theme,
  onThemeChange,
  onDataChanged,
}: SettingsViewProps) {
  const [form, setForm] = useState<PharmacySettings>(settings);
  const [countersText, setCountersText] = useState(settings.counters.join('\n'));
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setForm(settings);
    setCountersText(settings.counters.join('\n'));
  }, [settings]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setError(null);
    const counters = countersText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    try {
      await api.updateSettings({
        ...form,
        counters: counters.length > 0 ? counters : ['Pharmacy Counter 1'],
      });
      await onDataChanged();
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Settings</h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Configure appearance, pharmacy identity, tax rate, alert thresholds, and checkout counters.
        </p>
      </div>

      {/* Appearance / Low-Light Clinical Mode */}
      <section className="bg-white border border-[#E5EAF1] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1 max-w-md">
          <h2 className="text-sm font-semibold text-slate-900">Appearance</h2>
          <p className="text-xs text-slate-500">
            Switch between bright daytime mode and low-light dark mode designed for night shifts and clinical rooms.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1]">
            <button
              type="button"
              onClick={() => onThemeChange('light')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'light'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              Light
            </button>
            <button
              type="button"
              onClick={() => onThemeChange('dark')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                theme === 'dark'
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              Dark
            </button>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={theme === 'dark'}
            aria-label="Toggle dark mode"
            onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              theme === 'dark' ? 'bg-[#2563EB]' : 'bg-slate-200'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full !bg-white shadow-sm transition-transform absolute top-1 ${
                theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E5EAF1] rounded-xl p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Pharmacy Name</label>
            <input
              required
              type="text"
              value={form.pharmacyName}
              onChange={(e) => setForm({ ...form, pharmacyName: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Street Address</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Currency Symbol</label>
            <input
              required
              type="text"
              maxLength={4}
              value={form.currencySymbol}
              onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tax Rate (%)</label>
            <input
              type="number"
              min={0}
              max={50}
              step="0.1"
              value={form.taxRatePercent}
              onChange={(e) => setForm({ ...form, taxRatePercent: Number(e.target.value) })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Default Low Stock Threshold
            </label>
            <input
              type="number"
              min={1}
              value={form.defaultLowStockThreshold}
              onChange={(e) => setForm({ ...form, defaultLowStockThreshold: Number(e.target.value) })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Expiry Warning Window (Days)
            </label>
            <input
              type="number"
              min={7}
              max={730}
              value={form.expiryWarningDays}
              onChange={(e) => setForm({ ...form, expiryWarningDays: Number(e.target.value) })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              POS Counters (one per line)
            </label>
            <textarea
              rows={3}
              value={countersText}
              onChange={(e) => setCountersText(e.target.value)}
              className="w-full p-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">Receipt Footer Message</label>
            <input
              type="text"
              value={form.receiptFooter}
              onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
        </div>

        <div className="pt-3 border-t border-[#E5EAF1] text-xs text-slate-500">
          Database mode:{' '}
          <span className="font-medium text-slate-800">
            {databaseMode === 'mongodb' ? 'Connected to MongoDB' : 'Local persistent store (set MONGODB_URI in server environment to connect MongoDB)'}
          </span>
        </div>

        {error && (
          <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            {saved && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                <CheckCircle2 className="w-4 h-4" />
                Settings saved
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
