import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  DollarSign,
  Percent,
  Receipt,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { MedicineArt } from '../components/MedicineArt';
import { formatCurrency, formatDate, getStatusTextClass } from '../lib/format';
import type { ActivePage, DashboardPayload } from '../types/pharmacy';

interface DashboardViewProps {
  data: DashboardPayload | null;
  loading: boolean;
  range: 'week' | 'month' | 'quarter';
  currencySymbol: string;
  onRangeChange: (range: 'week' | 'month' | 'quarter') => void;
  onNavigate: (page: ActivePage) => void;
}

export function DashboardView({
  data,
  loading,
  range,
  currencySymbol,
  onRangeChange,
  onNavigate,
}: DashboardViewProps) {
  if (loading && !data) {
    return (
      <div className="space-y-5">
        <div className="h-8 w-44 bg-slate-200/70 rounded-lg animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 bg-white border border-[#E5EAF1] rounded-xl animate-pulse" />
          ))}
        </div>
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <div className="xl:col-span-5 h-72 bg-white border border-[#E5EAF1] rounded-xl animate-pulse" />
          <div className="xl:col-span-4 h-72 bg-white border border-[#E5EAF1] rounded-xl animate-pulse" />
          <div className="xl:col-span-3 h-72 bg-white border border-[#E5EAF1] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="bg-white border border-[#E5EAF1] rounded-xl p-10 text-center">
        <p className="text-sm text-slate-600">Unable to load dashboard metrics right now.</p>
      </div>
    );
  }

  const stockSegments = [
    { name: 'In Stock', value: data.stockSummary.inStock, color: '#16A34A' },
    { name: 'Low Stock', value: data.stockSummary.lowStock, color: '#D97706' },
    { name: 'Out of Stock', value: data.stockSummary.outOfStock, color: '#DC2626' },
    { name: 'Expired', value: data.stockSummary.expired, color: '#7C3AED' },
  ].filter((s) => s.value > 0);

  const paymentSegments = [
    { name: 'Total Received', value: data.paymentOverview.received, color: '#16A34A' },
    { name: 'Total Pending', value: data.paymentOverview.pending, color: '#D97706' },
    { name: 'Total Overdue', value: data.paymentOverview.overdue, color: '#DC2626' },
  ].filter((s) => s.value > 0);

  const kpiCards = [
    {
      label: 'Total Sales',
      value: formatCurrency(data.kpis.totalSales, currencySymbol),
      delta: `+${data.kpis.salesDeltaPercent}% from last period`,
      positive: true,
      icon: ShoppingCart,
      iconBg: 'bg-[#EFF6FF] text-[#2563EB]',
      target: 'sales' as ActivePage,
    },
    {
      label: 'Total Purchases',
      value: formatCurrency(data.kpis.totalPurchases, currencySymbol),
      delta: `+${data.kpis.purchasesDeltaPercent}% from last period`,
      positive: true,
      icon: ShoppingBag,
      iconBg: 'bg-[#ECFDF5] text-[#15803D]',
      target: 'purchases' as ActivePage,
    },
    {
      label: 'Total Profit',
      value: formatCurrency(data.kpis.totalProfit, currencySymbol),
      delta: `+${data.kpis.profitDeltaPercent}% from last period`,
      positive: true,
      icon: TrendingUp,
      iconBg: 'bg-[#EEF2FF] text-[#4F46E5]',
      target: 'reports-sales' as ActivePage,
    },
    {
      label: 'Total Customers',
      value: data.kpis.totalCustomers.toLocaleString('en-US'),
      delta: `+${data.kpis.customersDeltaPercent}% from last period`,
      positive: true,
      icon: Users,
      iconBg: 'bg-[#FFFBEB] text-[#B45309]',
      target: 'customers' as ActivePage,
    },
    {
      label: 'Low Stock Items',
      value: String(data.kpis.lowStockCount),
      delta: `${data.stockSummary.outOfStock} out of stock`,
      positive: data.kpis.lowStockCount === 0,
      icon: AlertTriangle,
      iconBg: 'bg-[#FEF2F2] text-[#DC2626]',
      target: 'inventory' as ActivePage,
    },
  ];

  const businessMetrics = [
    {
      label: 'Total Revenue',
      value: formatCurrency(data.kpis.totalSales, currencySymbol),
      sub: `${range === 'week' ? 'Last 7 days' : range === 'quarter' ? 'Last 90 days' : 'Last 30 days'}`,
      icon: DollarSign,
      tint: 'bg-[#EFF6FF] text-[#2563EB]',
    },
    {
      label: 'Total Expenses',
      value: formatCurrency(data.kpis.totalPurchases, currencySymbol),
      sub: 'Purchase orders',
      icon: ShoppingBag,
      tint: 'bg-[#ECFDF5] text-[#15803D]',
    },
    {
      label: 'Net Profit',
      value: formatCurrency(data.kpis.totalProfit, currencySymbol),
      sub: 'After cost of goods',
      icon: TrendingUp,
      tint: 'bg-[#EEF2FF] text-[#4F46E5]',
    },
    {
      label: 'Gross Margin',
      value: `${data.kpis.grossMarginPercent.toFixed(1)}%`,
      sub: 'Weighted margin',
      icon: Percent,
      tint: 'bg-[#FFFBEB] text-[#B45309]',
    },
    {
      label: 'Total Transactions',
      value: String(data.kpis.totalTransactions),
      sub: 'Completed invoices',
      icon: Receipt,
      tint: 'bg-[#F0FDFA] text-[#0F766E]',
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            {formatDate(new Date().toISOString())}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center p-1 bg-white border border-[#E5EAF1] rounded-lg">
            {(
              [
                { id: 'week', label: '7 Days' },
                { id: 'month', label: '30 Days' },
                { id: 'quarter', label: '90 Days' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onRangeChange(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  range === opt.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            New Sale (POS)
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-start gap-3">
                <span className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${card.iconBg}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500 truncate">{card.label}</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5 tracking-tight">
                    {card.value}
                  </p>
                </div>
              </div>
              <p
                className={`mt-3 text-[12px] flex items-center gap-1 font-medium ${
                  card.positive ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {card.positive ? (
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="truncate">{card.delta}</span>
              </p>
            </button>
          );
        })}
      </div>

      {/* Middle Analytics Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Sales Overview */}
        <section className="xl:col-span-5 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="text-sm font-semibold text-slate-900">Sales Overview</h2>
            <span className="text-xs text-slate-500">
              {range === 'week' ? 'Last 7 days' : range === 'quarter' ? 'Last 90 days' : 'Last 30 days'}
            </span>
          </div>
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.salesOverview} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashSalesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#EDF2F7" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${currencySymbol}${v}`}
                />
                <Tooltip
                  formatter={(value) => [
                    formatCurrency(Number(value ?? 0), currencySymbol),
                    'Sales',
                  ]}
                  contentStyle={{
                    borderRadius: '10px',
                    border: '1px solid #E5EAF1',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15,23,42,0.06)',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  stroke="#2563EB"
                  strokeWidth={2}
                  fill="url(#dashSalesFill)"
                  activeDot={{ r: 5, fill: '#2563EB', stroke: '#FFFFFF', strokeWidth: 2 }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Top Selling Medicines */}
        <section className="xl:col-span-4 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Top Selling Medicines</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 pb-2 border-b border-[#E5EAF1]">
            <span>Medicine</span>
            <span>Sales</span>
          </div>
          <div className="divide-y divide-[#F1F5F9] flex-1">
            {data.topSellingMedicines.map((item) => (
              <div key={item.medicineId} className="flex items-center justify-between gap-3 py-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <MedicineArt form={item.form} accentTone={item.accentTone} compact />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-slate-900 truncate">
                      {item.name} {item.dosage}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {item.unitsSold} units sold
                    </p>
                  </div>
                </div>
                <span className="text-[13px] font-semibold text-slate-900 tabular-nums shrink-0">
                  {formatCurrency(item.revenue, currencySymbol)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Stock Summary Donut */}
        <section className="xl:col-span-3 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 mb-3">Stock Summary</h2>
          <div className="relative h-[160px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={stockSegments}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={70}
                  paddingAngle={2}
                  stroke="none"
                >
                  {stockSegments.map((seg) => (
                    <Cell key={seg.name} fill={seg.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E5EAF1',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[11px] text-slate-500">Total</span>
              <span className="text-xl font-bold text-slate-900 tabular-nums leading-tight">
                {data.stockSummary.totalItems}
              </span>
              <span className="text-[10px] text-slate-400">SKUs</span>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {[
              { label: 'In Stock', value: data.stockSummary.inStock, color: '#16A34A' },
              { label: 'Low Stock', value: data.stockSummary.lowStock, color: '#D97706' },
              { label: 'Out of Stock', value: data.stockSummary.outOfStock, color: '#DC2626' },
              { label: 'Expired', value: data.stockSummary.expired, color: '#7C3AED' },
            ].map((row) => {
              const pct =
                data.stockSummary.totalItems > 0
                  ? Math.round((row.value / data.stockSummary.totalItems) * 100)
                  : 0;
              return (
                <div key={row.label} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: row.color }} />
                    {row.label}
                  </span>
                  <span className="font-medium text-slate-900 tabular-nums">
                    {row.value} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Bottom Operational Row */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Expiry Alerts */}
        <section className="xl:col-span-4 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Expiry Alerts</h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              View All
            </button>
          </div>
          {data.expiryAlerts.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No batches approaching expiry.</p>
          ) : (
            <div className="divide-y divide-[#F1F5F9]">
              {data.expiryAlerts.map((alert) => {
                const isExpired = alert.daysLeft < 0;
                const isUrgent = alert.daysLeft <= 30;
                return (
                  <div key={alert.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-slate-900 truncate">{alert.name}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        Batch {alert.batchNumber} · {formatDate(alert.expiryDate)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold tabular-nums shrink-0 ${
                        isExpired || isUrgent ? 'text-[#DC2626]' : 'text-[#B45309]'
                      }`}
                    >
                      {isExpired ? 'Expired' : `${alert.daysLeft}d left`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Transactions */}
        <section className="xl:col-span-5 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="text-[11px] font-medium text-slate-400 border-b border-[#E5EAF1]">
                  <th className="pb-2 pr-3 font-medium">Reference</th>
                  <th className="pb-2 pr-3 font-medium">Type</th>
                  <th className="pb-2 pr-3 font-medium text-right">Amount</th>
                  <th className="pb-2 font-medium text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
                {data.recentTransactions.map((tx) => (
                  <tr key={`${tx.type}-${tx.id}`} className="hover:bg-slate-50/60">
                    <td className="py-2.5 pr-3">
                      <span className="font-mono text-xs font-medium text-slate-900">{tx.reference}</span>
                      <div className="text-[11px] text-slate-500 truncate max-w-[140px]">{tx.party}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-slate-600">{tx.type}</td>
                    <td className="py-2.5 pr-3 text-right font-medium text-slate-900 tabular-nums">
                      {formatCurrency(tx.amount, currencySymbol)}
                    </td>
                    <td className={`py-2.5 text-right text-xs ${getStatusTextClass(tx.status)}`}>
                      {tx.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Payment Overview Donut */}
        <section className="xl:col-span-3 bg-white border border-[#E5EAF1] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">Payment Overview</h2>
            <button
              type="button"
              onClick={() => onNavigate('reports-payments')}
              className="text-xs font-medium text-[#2563EB] hover:underline"
            >
              Report
            </button>
          </div>
          <div className="relative h-[160px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentSegments}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={70}
                  paddingAngle={2}
                  stroke="none"
                >
                  {paymentSegments.map((seg) => (
                    <Cell key={seg.name} fill={seg.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => formatCurrency(Number(value ?? 0), currencySymbol)}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E5EAF1',
                    fontSize: '12px',
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-[11px] text-slate-500">Received</span>
              <span className="text-base font-bold text-slate-900 tabular-nums leading-tight">
                {formatCurrency(data.paymentOverview.received, currencySymbol)}
              </span>
            </div>
          </div>
          <div className="mt-3 space-y-2 text-xs">
            {[
              { label: 'Total Received', value: data.paymentOverview.received, color: '#16A34A' },
              { label: 'Total Pending', value: data.paymentOverview.pending, color: '#D97706' },
              { label: 'Total Overdue', value: data.paymentOverview.overdue, color: '#DC2626' },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-600">
                  <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: row.color }} />
                  {row.label}
                </span>
                <span className="font-medium text-slate-900 tabular-nums">
                  {formatCurrency(row.value, currencySymbol)}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Business Summary Strip */}
      <section className="bg-white border border-[#E5EAF1] rounded-xl p-5">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">Business Summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {businessMetrics.map((m) => {
            const Icon = m.icon;
            return (
              <div key={m.label} className="flex items-center gap-3 p-3.5 rounded-lg bg-[#F8FAFC]">
                <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${m.tint}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-medium text-slate-500 truncate">{m.label}</p>
                  <p className="text-base font-bold text-slate-900 tabular-nums">{m.value}</p>
                  <p className="text-[11px] text-slate-400 truncate">{m.sub}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
