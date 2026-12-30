import { Banknote, Pencil, Plus, Search, Trash2, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatCurrency, formatDate, getStatusTextClass } from '../lib/format';
import type { Customer, Sale } from '../types/pharmacy';

interface CustomersViewProps {
  customers: Customer[];
  sales: Sale[];
  currencySymbol: string;
  canEdit?: boolean;
  canDelete?: boolean;
  onDataChanged: () => Promise<void>;
}

const EMPTY_FORM = {
  name: '',
  phone: '',
  email: '',
  age: 30,
  gender: 'M' as Customer['gender'],
  membershipActive: false,
  notes: '',
};

export function CustomersView({
  customers,
  sales,
  currencySymbol,
  canEdit = true,
  canDelete = true,
  onDataChanged,
}: CustomersViewProps) {
  const [query, setQuery] = useState('');
  const [debtFilter, setDebtFilter] = useState<'all' | 'debt'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Customer debt payment modal
  const [debtCustomer, setDebtCustomer] = useState<Customer | null>(null);
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const debtByCustomer = useMemo(() => {
    const map = new Map<string, { due: number; unpaidSales: Sale[] }>();
    for (const s of sales) {
      if (s.dueAmount > 0.005) {
        const entry = map.get(s.customerId) ?? { due: 0, unpaidSales: [] };
        entry.due = Number((entry.due + s.dueAmount).toFixed(2));
        entry.unpaidSales.push(s);
        map.set(s.customerId, entry);
      }
    }
    return map;
  }, [sales]);

  const totalCustomerDebt = useMemo(() => {
    let sum = 0;
    for (const entry of debtByCustomer.values()) sum += entry.due;
    return Number(sum.toFixed(2));
  }, [debtByCustomer]);

  const customersWithDebtCount = debtByCustomer.size;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter((c) => {
      if (debtFilter === 'debt' && !(debtByCustomer.get(c.id)?.due ?? 0)) return false;
      return (
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.patientId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });
  }, [customers, query, debtFilter, debtByCustomer]);

  const openDebtModal = (c: Customer) => {
    const unpaid = debtByCustomer.get(c.id)?.unpaidSales ?? [];
    const defaults: Record<string, string> = {};
    for (const s of unpaid) defaults[s.id] = s.dueAmount.toFixed(2);
    setPayAmounts(defaults);
    setPayError(null);
    setDebtCustomer(c);
  };

  const handleCollectPayment = async (sale: Sale, markPaid: boolean) => {
    setPayBusyId(sale.id);
    setPayError(null);
    try {
      const amount = Number(payAmounts[sale.id] ?? 0);
      if (!markPaid && (!Number.isFinite(amount) || amount <= 0)) {
        setPayError('Enter a payment amount greater than zero.');
        setPayBusyId(null);
        return;
      }
      await api.recordPayment(sale.id, markPaid ? { markPaid: true } : { amount });
      await onDataChanged();
      const remaining = markPaid ? 0 : Math.max(0, sale.dueAmount - amount);
      setPayAmounts((prev) => ({ ...prev, [sale.id]: remaining.toFixed(2) }));
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to record payment.');
    } finally {
      setPayBusyId(null);
    }
  };

  const openAdd = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name,
      phone: c.phone,
      email: c.email,
      age: c.age,
      gender: c.gender,
      membershipActive: c.membershipActive,
      notes: c.notes,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) await api.updateCustomer(editing.id, form);
      else await api.createCustomer(form);
      await onDataChanged();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Customer) => {
    if (!window.confirm(`Remove ${c.name} from the directory?`)) return;
    await api.deleteCustomer(c.id);
    await onDataChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Customers & Patients</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Patient profiles, membership status, visit history, and dispensing notes.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAdd}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Customer
          </button>
        )}
      </div>

      {/* Customer Debt KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setDebtFilter('all')}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Customers</span>
            <Users className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{customers.length}</p>
        </button>
        <button
          type="button"
          onClick={() => setDebtFilter('debt')}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Customers with Debt</span>
            <Banknote className="w-4 h-4 text-[#B45309]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#B45309] tabular-nums">{customersWithDebtCount}</p>
        </button>
        <button
          type="button"
          onClick={() => setDebtFilter('debt')}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Balance Due (Dayn)</span>
            <Banknote className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#DC2626] tabular-nums">
            {formatCurrency(totalCustomerDebt, currencySymbol)}
          </p>
        </button>
      </div>

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-slate-900">Directory ({filtered.length})</span>
            <div className="inline-flex items-center rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setDebtFilter('all')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  debtFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => setDebtFilter('debt')}
                className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                  debtFilter === 'debt' ? 'bg-white text-[#DC2626] shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Has Debt ({customersWithDebtCount})
              </button>
            </div>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, ID, phone..."
              className="h-9 pl-9 pr-3 w-56 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[840px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Patient</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Membership</th>
                <th className="py-3 px-4 text-right">Visits</th>
                <th className="py-3 px-4 text-right">Total Spent</th>
                <th className="py-3 px-4 text-right">Balance Due</th>
                <th className="py-3 px-4">Last Visit</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    No customers match the current filter.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => {
                  const debtInfo = debtByCustomer.get(c.id);
                  const due = debtInfo?.due ?? 0;
                  return (
                    <tr key={c.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">{c.name}</p>
                        <p className="text-[11px] text-slate-500 font-mono">
                          {c.patientId}
                          {c.age ? ` · ${c.age} Y/${c.gender}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div>{c.phone}</div>
                        {c.email && <div className="text-slate-400">{c.email}</div>}
                      </td>
                      <td
                        className={`py-3 px-4 text-xs font-medium ${
                          c.membershipActive ? 'text-[#15803D]' : 'text-slate-500'
                        }`}
                      >
                        {c.membershipActive ? 'Active' : 'Standard'}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-700">{c.visits}</td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900">
                        {formatCurrency(c.totalSpent, currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {due > 0 ? (
                          <div className="inline-flex flex-col items-end">
                            <span className="font-semibold text-[#DC2626]">
                              {formatCurrency(due, currencySymbol)}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {debtInfo?.unpaidSales.length ?? 0} unpaid
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-[#15803D] font-medium">Settled</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        {c.lastVisit ? formatDate(c.lastVisit) : '—'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {due > 0 && canEdit && (
                            <button
                              type="button"
                              onClick={() => openDebtModal(c)}
                              className="text-xs font-semibold text-[#2563EB] hover:underline mr-1"
                            >
                              Collect
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              aria-label={`Edit ${c.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => handleDelete(c)}
                              aria-label={`Delete ${c.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {!canEdit && !canDelete && due === 0 && (
                            <span className="text-xs text-slate-400">View only</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Customer Debt Collection Modal */}
      <Modal
        open={Boolean(debtCustomer)}
        title={debtCustomer ? `Collect Balance — ${debtCustomer.name}` : 'Collect Balance'}
        subtitle="Record partial or full payments against unpaid invoices."
        onClose={() => setDebtCustomer(null)}
      >
        {debtCustomer && (
          <div className="space-y-4">
            {payError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {payError}
              </p>
            )}
            {(debtByCustomer.get(debtCustomer.id)?.unpaidSales ?? []).length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[#15803D]">All balances settled!</p>
                <p className="text-xs text-slate-500">This customer has no remaining unpaid invoices.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                {(debtByCustomer.get(debtCustomer.id)?.unpaidSales ?? []).map((inv) => {
                  const busy = payBusyId === inv.id;
                  return (
                    <div
                      key={inv.id}
                      className="border border-[#E5EAF1] rounded-lg p-3.5 space-y-2.5 bg-[#FAFCFF]"
                    >
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-slate-900">{inv.invoiceNumber}</p>
                          <p className="text-slate-500 mt-0.5 tabular-nums">{formatDate(inv.createdAt)}</p>
                        </div>
                        <div className="text-right tabular-nums">
                          <span className={`text-xs ${getStatusTextClass(inv.paymentStatus)}`}>
                            {inv.paymentStatus}
                          </span>
                          <p className="text-sm font-semibold text-[#DC2626] mt-0.5">
                            Due: {formatCurrency(inv.dueAmount, currencySymbol)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Paid {formatCurrency(inv.receivedAmount, currencySymbol)} of{' '}
                            {formatCurrency(inv.total, currencySymbol)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={inv.dueAmount}
                          value={payAmounts[inv.id] ?? ''}
                          onChange={(e) =>
                            setPayAmounts((prev) => ({ ...prev, [inv.id]: e.target.value }))
                          }
                          aria-label={`Payment amount for ${inv.invoiceNumber}`}
                          className="h-8 flex-1 px-2.5 text-xs rounded-lg border border-[#E5EAF1] bg-white tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCollectPayment(inv, false)}
                          className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {busy ? 'Saving...' : 'Pay'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleCollectPayment(inv, true)}
                          className="h-8 px-3 rounded-lg bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5] text-xs font-semibold disabled:opacity-50"
                        >
                          Pay Full
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setDebtCustomer(null)}
                className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Customer'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                required
                type="tel"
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Age</label>
              <input
                type="number"
                min={0}
                max={130}
                value={form.age}
                onChange={(e) => setForm({ ...form, age: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
              <select
                value={form.gender}
                onChange={(e) => setForm({ ...form, gender: e.target.value as Customer['gender'] })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                <option value="M">Male</option>
                <option value="F">Female</option>
                <option value="Other">Other</option>
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.membershipActive}
              onChange={(e) => setForm({ ...form, membershipActive: e.target.checked })}
              className="rounded border-slate-300"
            />
            Active loyalty membership
          </label>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="w-full p-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          {error && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
            >
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
