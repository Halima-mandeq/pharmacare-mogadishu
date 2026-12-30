import { CheckCircle2, Download, Plus, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import {
  downloadCsv,
  formatCurrency,
  formatDateTime,
  getStatusTextClass,
} from '../lib/format';
import type { ActivePage, Sale } from '../types/pharmacy';

interface SalesViewProps {
  sales: Sale[];
  currencySymbol: string;
  onNavigate: (page: ActivePage) => void;
  onDataChanged: () => Promise<void>;
}

export function SalesView({ sales, currencySymbol, onNavigate, onDataChanged }: SalesViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Received' | 'Pending' | 'Overdue'>('All');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [updating, setUpdating] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sales.filter((s) => {
      const matchQ =
        !q ||
        s.invoiceNumber.toLowerCase().includes(q) ||
        s.customerName.toLowerCase().includes(q) ||
        s.cashierName.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'All' || s.paymentStatus === statusFilter;
      return matchQ && matchStatus;
    });
  }, [sales, query, statusFilter]);

  const handleMarkPaid = async (sale: Sale) => {
    setUpdating(true);
    try {
      const updated = await api.recordPayment(sale.id, { markPaid: true });
      setSelectedSale(updated);
      await onDataChanged();
    } finally {
      setUpdating(false);
    }
  };

  const handleExport = () => {
    downloadCsv(
      'pharmacare-sales.csv',
      ['Invoice', 'Customer', 'Date', 'Method', 'Total', 'Received', 'Due', 'Status'],
      filtered.map((s) => [
        s.invoiceNumber,
        s.customerName,
        s.createdAt,
        s.paymentMethod,
        s.total.toFixed(2),
        s.receivedAmount.toFixed(2),
        s.dueAmount.toFixed(2),
        s.paymentStatus,
      ]),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Sales & Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track completed sales, collect pending balances, and review itemized receipts.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="h-9 px-3.5 rounded-lg border border-[#E5EAF1] bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Sale
          </button>
        </div>
      </div>

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1]">
          <div className="inline-flex items-center p-1 bg-[#F6F8FB] border border-[#E5EAF1] rounded-lg">
            {(['All', 'Received', 'Pending', 'Overdue'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors ${
                  statusFilter === st ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search invoice or customer..."
              className="h-9 pl-9 pr-3 w-56 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Invoice</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Due</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-sm text-slate-500">
                    No invoices match this filter.
                  </td>
                </tr>
              ) : (
                filtered.map((s) => (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900">
                      {s.invoiceNumber}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{s.customerName}</p>
                      <p className="text-[11px] text-slate-500">{s.items.length} line items</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {formatDateTime(s.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{s.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(s.total, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right text-xs tabular-nums text-slate-700">
                      {s.dueAmount > 0 ? formatCurrency(s.dueAmount, currencySymbol) : '—'}
                    </td>
                    <td className={`py-3 px-4 text-xs ${getStatusTextClass(s.paymentStatus)}`}>
                      {s.paymentStatus}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedSale(s)}
                        className="text-xs font-medium text-[#2563EB] hover:underline"
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        open={Boolean(selectedSale)}
        title={`Invoice ${selectedSale?.invoiceNumber ?? ''}`}
        subtitle={selectedSale ? formatDateTime(selectedSale.createdAt) : ''}
        onClose={() => setSelectedSale(null)}
      >
        {selectedSale && (
          <div className="space-y-4 text-xs">
            <div className="bg-[#F6F8FB] rounded-lg p-3.5 space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span className="font-medium text-slate-900">{selectedSale.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Cashier</span>
                <span className="font-medium text-slate-900">{selectedSale.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Method / Status</span>
                <span className={getStatusTextClass(selectedSale.paymentStatus)}>
                  {selectedSale.paymentMethod} · {selectedSale.paymentStatus}
                </span>
              </div>
            </div>

            <div className="divide-y divide-[#F1F5F9]">
              {selectedSale.items.map((item) => (
                <div key={item.medicineId} className="py-2 flex justify-between gap-2">
                  <span>
                    {item.name} {item.dosage} × {item.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(item.lineTotal, currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E5EAF1] pt-3 space-y-1">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatCurrency(selectedSale.subtotal, currencySymbol)}</span>
              </div>
              {selectedSale.discountAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount ({selectedSale.discountPercent}%)</span>
                  <span className="tabular-nums">
                    -{formatCurrency(selectedSale.discountAmount, currencySymbol)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900 pt-1">
                <span>Total</span>
                <span className="tabular-nums">{formatCurrency(selectedSale.total, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Received</span>
                <span className="tabular-nums">
                  {formatCurrency(selectedSale.receivedAmount, currencySymbol)}
                </span>
              </div>
              {selectedSale.dueAmount > 0 && (
                <div className="flex justify-between text-[#DC2626] font-semibold">
                  <span>Outstanding Due</span>
                  <span className="tabular-nums">
                    {formatCurrency(selectedSale.dueAmount, currencySymbol)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {selectedSale.dueAmount > 0 && (
                <button
                  type="button"
                  disabled={updating}
                  onClick={() => handleMarkPaid(selectedSale)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark as Paid
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedSale(null)}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E5EAF1] hover:bg-slate-50 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
