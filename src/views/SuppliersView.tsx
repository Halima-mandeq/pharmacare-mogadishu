import { Banknote, Pencil, Plus, Trash2, Truck } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatCurrency, formatDate, getStatusTextClass } from '../lib/format';
import type { Purchase, Supplier } from '../types/pharmacy';

interface SuppliersViewProps {
  suppliers: Supplier[];
  purchases: Purchase[];
  currencySymbol: string;
  canManage?: boolean;
  canPay?: boolean;
  onDataChanged: () => Promise<void>;
}

const EMPTY_FORM = {
  name: '',
  contactPerson: '',
  phone: '',
  email: '',
  city: '',
  paymentTerms: 'Net 30',
};

export function SuppliersView({
  suppliers,
  purchases,
  currencySymbol,
  canManage = true,
  canPay = true,
  onDataChanged,
}: SuppliersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [paySupplier, setPaySupplier] = useState<Supplier | null>(null);
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [payBusyId, setPayBusyId] = useState<string | null>(null);
  const [payError, setPayError] = useState<string | null>(null);

  const payableBySupplier = useMemo(() => {
    const map = new Map<string, { owed: number; unpaidOrders: Purchase[] }>();
    for (const p of purchases) {
      if (p.status === 'Cancelled') continue;
      const paid = typeof p.paidAmount === 'number' ? p.paidAmount : p.status === 'Received' ? p.totalCost : 0;
      const due = typeof p.dueAmount === 'number' ? p.dueAmount : Math.max(0, p.totalCost - paid);
      if (due > 0.005) {
        const entry = map.get(p.supplierId) ?? { owed: 0, unpaidOrders: [] };
        entry.owed = Number((entry.owed + due).toFixed(2));
        entry.unpaidOrders.push({ ...p, paidAmount: paid, dueAmount: due });
        map.set(p.supplierId, entry);
      }
    }
    return map;
  }, [purchases]);

  const totalPurchasedAll = useMemo(
    () => Number(suppliers.reduce((sum, s) => sum + s.totalPurchased, 0).toFixed(2)),
    [suppliers],
  );

  const totalOwedAll = useMemo(() => {
    let sum = 0;
    for (const entry of payableBySupplier.values()) sum += entry.owed;
    return Number(sum.toFixed(2));
  }, [payableBySupplier]);

  const openPayModal = (s: Supplier) => {
    const orders = payableBySupplier.get(s.id)?.unpaidOrders ?? [];
    const defaults: Record<string, string> = {};
    for (const o of orders) defaults[o.id] = (o.dueAmount ?? 0).toFixed(2);
    setPayAmounts(defaults);
    setPayError(null);
    setPaySupplier(s);
  };

  const handlePayOrder = async (order: Purchase, markPaid: boolean) => {
    setPayBusyId(order.id);
    setPayError(null);
    try {
      const amount = Number(payAmounts[order.id] ?? 0);
      if (!markPaid && (!Number.isFinite(amount) || amount <= 0)) {
        setPayError('Enter a payment amount greater than zero.');
        setPayBusyId(null);
        return;
      }
      await api.recordPurchasePayment(order.id, markPaid ? { markPaid: true } : { amount });
      await onDataChanged();
      const due = order.dueAmount ?? 0;
      const remaining = markPaid ? 0 : Math.max(0, due - amount);
      setPayAmounts((prev) => ({ ...prev, [order.id]: remaining.toFixed(2) }));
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

  const openEdit = (s: Supplier) => {
    setEditing(s);
    setForm({
      name: s.name,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      city: s.city,
      paymentTerms: s.paymentTerms,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) await api.updateSupplier(editing.id, form);
      else await api.createSupplier(form);
      await onDataChanged();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (s: Supplier) => {
    if (!window.confirm(`Delete supplier ${s.name}?`)) return;
    await api.deleteSupplier(s.id);
    await onDataChanged();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Suppliers</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Pharmaceutical distributors, contact persons, payment terms, and purchase totals.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Supplier
          </button>
        )}
      </div>

      {/* Payables Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Total Suppliers</span>
            <Truck className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">{suppliers.length}</p>
        </div>
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500">Total Purchased</span>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(totalPurchasedAll, currencySymbol)}
          </p>
        </div>
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Owed to Suppliers (Dayn)</span>
            <Banknote className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#DC2626] tabular-nums">
            {formatCurrency(totalOwedAll, currencySymbol)}
          </p>
        </div>
      </div>

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Supplier</th>
                <th className="py-3 px-4">Contact Person</th>
                <th className="py-3 px-4">Phone / Email</th>
                <th className="py-3 px-4">Terms</th>
                <th className="py-3 px-4 text-right">Open Orders</th>
                <th className="py-3 px-4 text-right">Total Purchased</th>
                <th className="py-3 px-4 text-right">Balance Owed</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {suppliers.map((s) => {
                const payable = payableBySupplier.get(s.id);
                const owed = payable?.owed ?? 0;
                return (
                  <tr key={s.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5">
                      <p className="font-medium text-slate-900">{s.name}</p>
                      <p className="text-[11px] text-slate-500">{s.city || '—'}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{s.contactPerson}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      <div>{s.phone}</div>
                      <div className="text-slate-400">{s.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-700">{s.paymentTerms}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-700">{s.activeOrders}</td>
                    <td className="py-3 px-4 text-right font-semibold tabular-nums text-slate-900">
                      {formatCurrency(s.totalPurchased, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      {owed > 0 ? (
                        <div className="inline-flex flex-col items-end">
                          <span className="font-semibold text-[#DC2626]">
                            {formatCurrency(owed, currencySymbol)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {payable?.unpaidOrders.length ?? 0} unpaid
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs text-[#15803D] font-medium">Paid</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {owed > 0 && canPay && (
                          <button
                            type="button"
                            onClick={() => openPayModal(s)}
                            className="text-xs font-semibold text-[#2563EB] hover:underline mr-1"
                          >
                            Pay
                          </button>
                        )}
                        {canManage ? (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(s)}
                              aria-label={`Edit ${s.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF]"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(s)}
                              aria-label={`Delete ${s.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        ) : (
                          owed === 0 && <span className="text-xs text-slate-400">View only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supplier Payment Modal */}
      <Modal
        open={Boolean(paySupplier)}
        title={paySupplier ? `Pay Supplier — ${paySupplier.name}` : 'Pay Supplier'}
        subtitle="Record partial or full payments against open purchase orders."
        onClose={() => setPaySupplier(null)}
      >
        {paySupplier && (
          <div className="space-y-4">
            {payError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {payError}
              </p>
            )}
            {(payableBySupplier.get(paySupplier.id)?.unpaidOrders ?? []).length === 0 ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-semibold text-[#15803D]">All balances paid!</p>
                <p className="text-xs text-slate-500">This supplier has no remaining unpaid purchase orders.</p>
              </div>
            ) : (
              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                {(payableBySupplier.get(paySupplier.id)?.unpaidOrders ?? []).map((order) => {
                  const busy = payBusyId === order.id;
                  const payStatus = order.paymentStatus ?? 'Unpaid';
                  return (
                    <div
                      key={order.id}
                      className="border border-[#E5EAF1] rounded-lg p-3.5 space-y-2.5 bg-[#FAFCFF]"
                    >
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <div>
                          <p className="font-mono font-semibold text-slate-900">{order.orderNumber}</p>
                          <p className="text-slate-500 mt-0.5 tabular-nums">
                            Ordered {formatDate(order.orderedDate)} · {order.status}
                          </p>
                        </div>
                        <div className="text-right tabular-nums">
                          <span className={`text-xs ${getStatusTextClass(payStatus)}`}>{payStatus}</span>
                          <p className="text-sm font-semibold text-[#DC2626] mt-0.5">
                            Owed: {formatCurrency(order.dueAmount ?? 0, currencySymbol)}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Paid {formatCurrency(order.paidAmount ?? 0, currencySymbol)} of{' '}
                            {formatCurrency(order.totalCost, currencySymbol)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0.01"
                          step="0.01"
                          max={order.dueAmount ?? order.totalCost}
                          value={payAmounts[order.id] ?? ''}
                          onChange={(e) =>
                            setPayAmounts((prev) => ({ ...prev, [order.id]: e.target.value }))
                          }
                          aria-label={`Payment amount for ${order.orderNumber}`}
                          className="h-8 flex-1 px-2.5 text-xs rounded-lg border border-[#E5EAF1] bg-white tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayOrder(order, false)}
                          className="h-8 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {busy ? 'Saving...' : 'Pay'}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handlePayOrder(order, true)}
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
                onClick={() => setPaySupplier(null)}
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
        title={editing ? `Edit ${editing.name}` : 'Add Supplier'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Company Name</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Contact Person</label>
              <input
                required
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Payment Terms</label>
              <select
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                <option value="Due on Receipt">Due on Receipt</option>
                <option value="Net 15">Net 15</option>
                <option value="Net 30">Net 30</option>
                <option value="Net 45">Net 45</option>
              </select>
            </div>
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
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
