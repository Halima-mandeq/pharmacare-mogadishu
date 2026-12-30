import { Download, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../lib/api';
import {
  downloadCsv,
  formatCurrency,
  formatDate,
  formatDateTime,
  getStatusTextClass,
} from '../lib/format';
import type {
  ActivePage,
  ExpiryAuditReportPayload,
  PaymentsReportPayload,
  SalesReportPayload,
} from '../types/pharmacy';

interface ReportsViewProps {
  mode: 'sales' | 'payments' | 'expiry';
  currencySymbol: string;
  canViewPayments?: boolean;
  canViewExpiry?: boolean;
  onNavigate: (page: ActivePage) => void;
}

const EXPIRY_BUCKET_COLORS: Record<'red' | 'amber' | 'blue' | 'slate', string> = {
  red: '#DC2626',
  amber: '#D97706',
  blue: '#2563EB',
  slate: '#64748B',
};

export function ReportsView({
  mode,
  currencySymbol,
  canViewPayments = true,
  canViewExpiry = true,
  onNavigate,
}: ReportsViewProps) {
  const defaultEnd = new Date().toISOString().slice(0, 10);
  const defaultStart = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [category, setCategory] = useState('');
  const [userId, setUserId] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [methodFilter, setMethodFilter] = useState('');
  const [maxDaysFilter, setMaxDaysFilter] = useState('all');
  const [batchFilter, setBatchFilter] = useState('');

  const [salesReport, setSalesReport] = useState<SalesReportPayload | null>(null);
  const [paymentsReport, setPaymentsReport] = useState<PaymentsReportPayload | null>(null);
  const [expiryReport, setExpiryReport] = useState<ExpiryAuditReportPayload | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    if (mode === 'sales') {
      api
        .getSalesReport({ start: startDate, end: endDate, category, userId })
        .then((res) => {
          if (!cancelled) setSalesReport(res);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else if (mode === 'payments') {
      api
        .getPaymentsReport({ status: statusFilter, method: methodFilter })
        .then((res) => {
          if (!cancelled) setPaymentsReport(res);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    } else {
      api
        .getExpiryReport({ maxDays: maxDaysFilter, batch: batchFilter.trim() })
        .then((res) => {
          if (!cancelled) setExpiryReport(res);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [mode, startDate, endDate, category, userId, statusFilter, methodFilter, maxDaysFilter, batchFilter]);

  const handleDownload = () => {
    if (mode === 'sales' && salesReport) {
      downloadCsv(
        'pharmacare-sales-report.csv',
        ['Order ID', 'Date & Time', 'Customer', 'Staff', 'Category', 'Method', 'Status', 'Total'],
        salesReport.orders.map((o) => [
          o.invoiceNumber,
          o.createdAt,
          o.customerName,
          o.cashierName,
          o.categorySummary,
          o.paymentMethod,
          o.paymentStatus,
          o.total.toFixed(2),
        ]),
      );
    } else if (mode === 'payments' && paymentsReport) {
      downloadCsv(
        'pharmacare-payments-report.csv',
        ['Invoice', 'Customer', 'Date & Time', 'Method', 'Status', 'Total', 'Received', 'Due'],
        paymentsReport.transactions.map((t) => [
          t.invoiceNumber,
          t.customerName,
          t.createdAt,
          t.paymentMethod,
          t.paymentStatus,
          t.total.toFixed(2),
          t.receivedAmount.toFixed(2),
          t.dueAmount.toFixed(2),
        ]),
      );
    } else if (mode === 'expiry' && expiryReport) {
      downloadCsv(
        'pharmacare-expiry-audit.csv',
        ['Product', 'Dosage', 'Batch Number', 'Rack', 'Supplier', 'Expiry Date', 'Days Left', 'Stock', 'Cost Value At Risk', 'Risk Status'],
        expiryReport.items.map((item) => [
          item.name,
          item.dosage,
          item.batchNumber,
          item.rackLocation,
          item.supplierName,
          item.expiryDate,
          item.daysLeft,
          item.stock,
          item.valueAtRisk.toFixed(2),
          item.riskStatus,
        ]),
      );
    }
  };

  const titleLabel =
    mode === 'sales' ? 'Sales Report' : mode === 'payments' ? 'Payments Report' : 'Expiry Audit';
  const subtitleLabel =
    mode === 'sales'
      ? 'Sales related performance and order history of the pharmacy.'
      : mode === 'payments'
        ? 'Collection summary across cash, card, and digital code payments.'
        : 'Audit batch expiry windows, remaining shelf life, and stock value at risk.';

  return (
    <div className="space-y-5">
      {/* Header matching Image 4 */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
            <span className="text-slate-400 font-semibold">Reports</span>
            <span className="mx-2 text-slate-300 font-normal">›</span>
            <span>{titleLabel}</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">{subtitleLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(canViewPayments || canViewExpiry) && (
            <div className="inline-flex items-center p-1 bg-white border border-[#E5EAF1] rounded-lg">
              <button
                type="button"
                onClick={() => onNavigate('reports-sales')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  mode === 'sales' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Sales Report
              </button>
              {canViewPayments && (
                <button
                  type="button"
                  onClick={() => onNavigate('reports-payments')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'payments' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Payments Report
                </button>
              )}
              {canViewExpiry && (
                <button
                  type="button"
                  onClick={() => onNavigate('reports-expiry')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    mode === 'expiry' ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Expiry Audit
                </button>
              )}
            </div>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="h-9 px-3.5 rounded-lg border border-[#E5EAF1] bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Download Report
          </button>
        </div>
      </div>

      {mode === 'sales' ? (
        <>
          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-[#E5EAF1] rounded-xl p-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Medicine Group</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
              >
                <option value="">All Groups</option>
                {(salesReport?.categories ?? []).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Staff Member</label>
              <select
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
              >
                <option value="">All Staff</option>
                {(salesReport?.users ?? []).map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Summary KPI Strip */}
          {salesReport && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Total Revenue', value: formatCurrency(salesReport.summary.totalRevenue, currencySymbol) },
                { label: 'Orders Completed', value: String(salesReport.summary.totalOrders) },
                { label: 'Average Order', value: formatCurrency(salesReport.summary.averageOrderValue, currencySymbol) },
                { label: 'Units Dispensed', value: salesReport.summary.totalUnits.toLocaleString('en-US') },
              ].map((stat) => (
                <div key={stat.label} className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                  <p className="text-xs text-slate-500">{stat.label}</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">{stat.value}</p>
                </div>
              ))}
            </div>
          )}

          {/* Split Chart + Order ID Table (Image 4 layout) */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <section className="xl:col-span-7 bg-white border border-[#E5EAF1] rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900">Sales Made</h2>
                {loading && <span className="text-xs text-slate-400">Updating...</span>}
              </div>
              <div className="h-[320px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={salesReport?.series ?? []}
                    margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="reportSalesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0EA5E9" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#0EA5E9" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF2F7" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${currencySymbol}${v}`}
                    />
                    <Tooltip
                      formatter={(val) => [
                        formatCurrency(Number(val ?? 0), currencySymbol),
                        'Sales',
                      ]}
                      contentStyle={{
                        borderRadius: '10px',
                        border: '1px solid #E5EAF1',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="sales"
                      stroke="#0EA5E9"
                      strokeWidth={2.2}
                      fill="url(#reportSalesFill)"
                      activeDot={{ r: 5, fill: '#0EA5E9', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="xl:col-span-5 bg-white border border-[#E5EAF1] rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Order History</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {salesReport?.orders.length ?? 0} orders
                </span>
              </div>
              <div className="overflow-y-auto max-h-[340px]">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#FAFCFF]">
                    <tr className="text-xs font-semibold text-slate-600 border-b border-[#E5EAF1]">
                      <th className="py-2.5 px-5">Order ID</th>
                      <th className="py-2.5 px-3">Date & Time</th>
                      <th className="py-2.5 px-5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-xs">
                    {(salesReport?.orders ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={3} className="py-10 text-center text-slate-500">
                          No sales found in the selected range.
                        </td>
                      </tr>
                    ) : (
                      (salesReport?.orders ?? []).map((o) => (
                        <tr key={o.id} className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-5">
                            <div className="font-mono font-medium text-slate-900">{o.invoiceNumber}</div>
                            <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                              {o.customerName}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateTime(o.createdAt)}
                          </td>
                          <td className="py-2.5 px-5 text-right font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(o.total, currencySymbol)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : mode === 'payments' ? (
        <>
          {/* Payments Report Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-[#E5EAF1] rounded-xl p-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payment Status</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
              >
                <option value="">All Statuses</option>
                <option value="Received">Received</option>
                <option value="Pending">Pending</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payment Method</label>
              <select
                value={methodFilter}
                onChange={(e) => setMethodFilter(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
              >
                <option value="">All Methods</option>
                <option value="Cash">Cash</option>
                <option value="Card">Card</option>
                <option value="Code">Code</option>
              </select>
            </div>
          </div>

          {paymentsReport && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-slate-500">Total Billed</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(paymentsReport.summary.total, currencySymbol)}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#15803D] font-medium">Received</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(paymentsReport.summary.received, currencySymbol)}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#B45309] font-medium">Pending</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(paymentsReport.summary.pending, currencySymbol)}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#DC2626] font-medium">Overdue</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(paymentsReport.summary.overdue, currencySymbol)}
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <section className="xl:col-span-5 bg-white border border-[#E5EAF1] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">Collection by Method</h2>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={paymentsReport?.byMethod ?? []}
                    margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF2F7" />
                    <XAxis dataKey="method" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `${currencySymbol}${v}`}
                    />
                    <Tooltip
                      formatter={(val) => formatCurrency(Number(val ?? 0), currencySymbol)}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E5EAF1', fontSize: '12px' }}
                    />
                    <Bar dataKey="amount" fill="#2563EB" radius={[6, 6, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="xl:col-span-7 bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5EAF1]">
                <h2 className="text-sm font-semibold text-slate-900">Payment Ledger</h2>
              </div>
              <div className="overflow-x-auto max-h-[340px]">
                <table className="w-full text-left border-collapse min-w-[540px]">
                  <thead className="sticky top-0 bg-[#FAFCFF]">
                    <tr className="text-xs font-semibold text-slate-600 border-b border-[#E5EAF1]">
                      <th className="py-2.5 px-5">Invoice</th>
                      <th className="py-2.5 px-4">Method</th>
                      <th className="py-2.5 px-4 text-right">Received</th>
                      <th className="py-2.5 px-4 text-right">Due</th>
                      <th className="py-2.5 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-xs">
                    {(paymentsReport?.transactions ?? []).map((tx) => (
                      <tr key={tx.id} className="hover:bg-[#F8FAFC]">
                        <td className="py-2.5 px-5">
                          <div className="font-mono font-medium text-slate-900">{tx.invoiceNumber}</div>
                          <div className="text-[11px] text-slate-400">{tx.customerName}</div>
                        </td>
                        <td className="py-2.5 px-4 text-slate-600">{tx.paymentMethod}</td>
                        <td className="py-2.5 px-4 text-right font-medium tabular-nums text-slate-900">
                          {formatCurrency(tx.receivedAmount, currencySymbol)}
                        </td>
                        <td className="py-2.5 px-4 text-right tabular-nums text-slate-600">
                          {tx.dueAmount > 0 ? formatCurrency(tx.dueAmount, currencySymbol) : '—'}
                        </td>
                        <td className={`py-2.5 px-5 text-right ${getStatusTextClass(tx.paymentStatus)}`}>
                          {tx.paymentStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      ) : (
        <>
          {/* Expiry Audit Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-[#E5EAF1] rounded-xl p-4">
            <div>
              <label htmlFor="expiry-days-filter" className="block text-xs font-medium text-slate-600 mb-1">
                Remaining Days
              </label>
              <select
                id="expiry-days-filter"
                value={maxDaysFilter}
                onChange={(e) => setMaxDaysFilter(e.target.value)}
                className="w-full h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
              >
                <option value="all">All Shelf Life</option>
                <option value="expired">Expired Only (&lt; 0 days)</option>
                <option value="30">30 Days or Less</option>
                <option value="60">60 Days or Less</option>
                <option value="90">90 Days or Less</option>
                <option value="180">180 Days or Less</option>
              </select>
            </div>
            <div>
              <label htmlFor="expiry-batch-filter" className="block text-xs font-medium text-slate-600 mb-1">
                Batch Number
              </label>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="expiry-batch-filter"
                  type="search"
                  list="expiry-batch-options"
                  value={batchFilter}
                  onChange={(e) => setBatchFilter(e.target.value)}
                  placeholder="e.g. AMX-2401"
                  className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs font-mono"
                />
                <datalist id="expiry-batch-options">
                  {(expiryReport?.batches ?? []).map((b) => (
                    <option key={b} value={b} />
                  ))}
                </datalist>
              </div>
            </div>
            <div className="sm:col-span-2 flex items-end justify-between gap-3">
              <div className="text-xs text-slate-500">
                {loading
                  ? 'Updating expiry audit...'
                  : `${expiryReport?.items.length ?? 0} batches matching current filters`}
              </div>
              {(maxDaysFilter !== 'all' || batchFilter.trim() !== '') && (
                <button
                  type="button"
                  onClick={() => {
                    setMaxDaysFilter('all');
                    setBatchFilter('');
                  }}
                  className="h-9 px-3 rounded-lg text-xs font-medium text-[#2563EB] hover:bg-[#EFF6FF] transition-colors whitespace-nowrap"
                >
                  Reset Filters
                </button>
              )}
            </div>
          </div>

          {/* Expiry KPI Strip */}
          {expiryReport && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#DC2626] font-medium">Expired Batches</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {expiryReport.summary.expiredCount}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#B45309] font-medium">Expiring ≤ 30 Days</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {expiryReport.summary.expiring30Count}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-[#2563EB] font-medium">Expiring 31–90 Days</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {expiryReport.summary.expiring90Count}
                </p>
              </div>
              <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
                <p className="text-xs text-slate-500">Cost Value at Risk (≤90d)</p>
                <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                  {formatCurrency(expiryReport.summary.atRiskValue, currencySymbol)}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                  {expiryReport.summary.atRiskUnits.toLocaleString('en-US')} units on shelf
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <section className="xl:col-span-4 bg-white border border-[#E5EAF1] rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 mb-4">Batches by Expiry Window</h2>
              <div className="h-[260px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={expiryReport?.buckets ?? []}
                    margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF2F7" />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fontSize: 11, fill: '#64748B' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      formatter={(val) => [`${Number(val ?? 0)} batches`, 'Count']}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #E5EAF1', fontSize: '12px' }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]} maxBarSize={48}>
                      {(expiryReport?.buckets ?? []).map((entry) => (
                        <Cell key={entry.label} fill={EXPIRY_BUCKET_COLORS[entry.tone]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </section>

            <section className="xl:col-span-8 bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Batch Expiry Ledger</h2>
                <span className="text-xs text-slate-500 tabular-nums">
                  {expiryReport?.items.length ?? 0} batches
                </span>
              </div>
              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead className="sticky top-0 bg-[#FAFCFF]">
                    <tr className="text-xs font-semibold text-slate-600 border-b border-[#E5EAF1]">
                      <th className="py-2.5 px-5">Product</th>
                      <th className="py-2.5 px-4">Batch / Rack</th>
                      <th className="py-2.5 px-4">Expiry Date</th>
                      <th className="py-2.5 px-4 text-right">Days Left</th>
                      <th className="py-2.5 px-4 text-right">Stock</th>
                      <th className="py-2.5 px-4 text-right">Risk Value</th>
                      <th className="py-2.5 px-5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F5F9] text-xs">
                    {(expiryReport?.items ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-10 text-center text-slate-500">
                          No batches match the selected expiry window or batch number.
                        </td>
                      </tr>
                    ) : (
                      (expiryReport?.items ?? []).map((item) => {
                        const statusClass =
                          item.daysLeft < 0
                            ? 'text-[#DC2626] font-semibold'
                            : item.daysLeft <= 30
                              ? 'text-[#B45309] font-semibold'
                              : item.daysLeft <= 90
                                ? 'text-[#2563EB] font-medium'
                                : 'text-slate-600';
                        return (
                          <tr key={item.id} className="hover:bg-[#F8FAFC]">
                            <td className="py-2.5 px-5">
                              <div className="font-medium text-slate-900">
                                {item.name} {item.dosage}
                              </div>
                              <div className="text-[11px] text-slate-400 truncate max-w-[180px]">
                                {item.supplierName || item.category}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 tabular-nums">
                              <span className="font-mono font-medium text-slate-900">
                                {item.batchNumber}
                              </span>
                              <span className="text-slate-400"> · {item.rackLocation}</span>
                            </td>
                            <td className="py-2.5 px-4 text-slate-600 tabular-nums whitespace-nowrap">
                              {formatDate(item.expiryDate)}
                            </td>
                            <td className={`py-2.5 px-4 text-right tabular-nums whitespace-nowrap ${statusClass}`}>
                              {item.daysLeft < 0 ? `${Math.abs(item.daysLeft)}d ago` : `${item.daysLeft}d`}
                            </td>
                            <td className="py-2.5 px-4 text-right text-slate-700 tabular-nums">
                              {item.stock} pcs
                            </td>
                            <td className="py-2.5 px-4 text-right font-medium text-slate-900 tabular-nums">
                              {formatCurrency(item.valueAtRisk, currencySymbol)}
                            </td>
                            <td className={`py-2.5 px-5 text-right whitespace-nowrap ${statusClass}`}>
                              {item.riskStatus}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
