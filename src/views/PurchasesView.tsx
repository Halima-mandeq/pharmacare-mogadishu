import { Banknote, CheckCircle2, Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatCurrency, formatDate, getStatusTextClass } from '../lib/format';
import type { Medicine, Purchase, Supplier } from '../types/pharmacy';

interface PurchasesViewProps {
  purchases: Purchase[];
  suppliers: Supplier[];
  medicines: Medicine[];
  currencySymbol: string;
  canManage?: boolean;
  onDataChanged: () => Promise<void>;
}

export function PurchasesView({
  purchases,
  suppliers,
  medicines,
  currencySymbol,
  canManage = true,
  onDataChanged,
}: PurchasesViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [expectedDate, setExpectedDate] = useState(
    new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
  );
  const [medicineId, setMedicineId] = useState(medicines[0]?.id ?? '');
  const [quantity, setQuantity] = useState(50);
  const [unitCost, setUnitCost] = useState(medicines[0]?.costPrice ?? 5);
  const [initialPaid, setInitialPaid] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [payFilter, setPayFilter] = useState<'all' | 'due'>('all');
  const [payingOrder, setPayingOrder] = useState<Purchase | null>(null);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paySaving, setPaySaving] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let totalCost = 0;
    let totalPaid = 0;
    let totalDue = 0;
    for (const p of purchases) {
      if (p.status === 'Cancelled') continue;
      totalCost += p.totalCost;
      const paid = typeof p.paidAmount === 'number' ? p.paidAmount : p.status === 'Received' ? p.totalCost : 0;
      const due = typeof p.dueAmount === 'number' ? p.dueAmount : Math.max(0, p.totalCost - paid);
      totalPaid += paid;
      totalDue += due;
    }
    return {
      totalCost: Number(totalCost.toFixed(2)),
      totalPaid: Number(totalPaid.toFixed(2)),
      totalDue: Number(totalDue.toFixed(2)),
    };
  }, [purchases]);

  const visiblePurchases = useMemo(() => {
    if (payFilter === 'all') return purchases;
    return purchases.filter((p) => {
      if (p.status === 'Cancelled') return false;
      const paid = typeof p.paidAmount === 'number' ? p.paidAmount : p.status === 'Received' ? p.totalCost : 0;
      const due = typeof p.dueAmount === 'number' ? p.dueAmount : Math.max(0, p.totalCost - paid);
      return due > 0.005;
    });
  }, [purchases, payFilter]);

  const openCreate = () => {
    setSupplierId(suppliers[0]?.id ?? '');
    const firstMed = medicines[0];
    setMedicineId(firstMed?.id ?? '');
    setUnitCost(firstMed?.costPrice ?? 5);
    setQuantity(50);
    setInitialPaid('0');
    setError(null);
    setModalOpen(true);
  };

  const openPaymentModal = (order: Purchase) => {
    const paid = typeof order.paidAmount === 'number' ? order.paidAmount : order.status === 'Received' ? order.totalCost : 0;
    const due = typeof order.dueAmount === 'number' ? order.dueAmount : Math.max(0, order.totalCost - paid);
    setPayingOrder(order);
    setPaymentAmount(due.toFixed(2));
    setPayError(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createPurchase({
        supplierId,
        expectedDate,
        paidAmount: Math.max(0, Number(initialPaid) || 0),
        items: [{ medicineId, quantity: Number(quantity), unitCost: Number(unitCost) }],
      });
      await onDataChanged();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const handleReceive = async (id: string) => {
    await api.receivePurchase(id);
    await onDataChanged();
  };

  const handleRecordPayment = async (markPaid: boolean) => {
    if (!payingOrder) return;
    setPaySaving(true);
    setPayError(null);
    try {
      const amount = Number(paymentAmount);
      if (!markPaid && (!Number.isFinite(amount) || amount <= 0)) {
        setPayError('Enter a payment amount greater than zero.');
        setPaySaving(false);
        return;
      }
      await api.recordPurchasePayment(payingOrder.id, markPaid ? { markPaid: true } : { amount });
      await onDataChanged();
      setPayingOrder(null);
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Unable to record supplier payment.');
    } finally {
      setPaySaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">Purchase Orders</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Create supplier restock orders and receive deliveries directly into shelf inventory.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={openCreate}
            className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            New Purchase Order
          </button>
        )}
      </div>

      {/* Supplier Payables Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => setPayFilter('all')}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <span className="text-xs font-medium text-slate-500">Total Purchase Value</span>
          <p className="mt-2 text-2xl font-semibold text-slate-900 tabular-nums">
            {formatCurrency(summary.totalCost, currencySymbol)}
          </p>
        </button>
        <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
          <span className="text-xs font-medium text-slate-500">Total Paid to Suppliers</span>
          <p className="mt-2 text-2xl font-semibold text-[#15803D] tabular-nums">
            {formatCurrency(summary.totalPaid, currencySymbol)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setPayFilter('due')}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-4 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Supplier Balance Due (Dayn)</span>
            <Banknote className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[#DC2626] tabular-nums">
            {formatCurrency(summary.totalDue, currencySymbol)}
          </p>
        </button>
      </div>

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5EAF1] flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900">Orders ({visiblePurchases.length})</span>
          <div className="inline-flex items-center rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setPayFilter('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                payFilter === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setPayFilter('due')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                payFilter === 'due' ? 'bg-white text-[#DC2626] shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unpaid / Partial
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[900px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Order #</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Expected</th>
                <th className="py-3 px-4 text-right">Total Cost</th>
                <th className="py-3 px-4 text-right">Paid / Due</th>
                <th className="py-3 px-4">Delivery</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {visiblePurchases.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-sm text-slate-500">
                    No purchase orders match this filter.
                  </td>
                </tr>
              ) : (
                visiblePurchases.map((p) => {
                  const paid =
                    typeof p.paidAmount === 'number'
                      ? p.paidAmount
                      : p.status === 'Received'
                        ? p.totalCost
                        : 0;
                  const due =
                    typeof p.dueAmount === 'number' ? p.dueAmount : Math.max(0, p.totalCost - paid);
                  const payStatus =
                    p.paymentStatus ?? (due <= 0.005 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid');
                  return (
                    <tr key={p.id} className="hover:bg-[#F8FAFC]">
                      <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900">
                        {p.orderNumber}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">{p.supplierName}</td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-[200px] truncate">
                        {p.items.map((i) => `${i.name} (×${i.quantity})`).join(', ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(p.expectedDate)}
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(p.totalCost, currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right text-xs tabular-nums whitespace-nowrap">
                        <div className="text-[#15803D] font-medium">
                          {formatCurrency(paid, currencySymbol)}
                        </div>
                        {due > 0.005 && (
                          <div className="text-[#DC2626] font-semibold">
                            Due: {formatCurrency(due, currencySymbol)}
                          </div>
                        )}
                      </td>
                      <td className={`py-3 px-4 text-xs whitespace-nowrap ${getStatusTextClass(p.status)}`}>
                        {p.status}
                      </td>
                      <td className={`py-3 px-4 text-xs whitespace-nowrap ${getStatusTextClass(payStatus)}`}>
                        {payStatus}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {due > 0.005 && canManage && p.status !== 'Cancelled' && (
                            <button
                              type="button"
                              onClick={() => openPaymentModal(p)}
                              className="text-xs font-semibold text-[#2563EB] hover:underline"
                            >
                              Pay
                            </button>
                          )}
                          {p.status === 'Ordered' ? (
                            canManage ? (
                              <button
                                type="button"
                                onClick={() => handleReceive(p.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5] text-xs font-semibold transition-colors"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Receive
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">Pending</span>
                            )
                          ) : (
                            <span className="text-xs text-slate-400">
                              {p.receivedDate ? formatDate(p.receivedDate) : 'Done'}
                            </span>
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

      <Modal
        open={modalOpen}
        title="New Purchase Order"
        subtitle="Receiving this order will automatically increment product stock."
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
            <select
              required
              value={supplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
            >
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Medicine / Product</label>
            <select
              required
              value={medicineId}
              onChange={(e) => {
                const id = e.target.value;
                setMedicineId(id);
                const found = medicines.find((m) => m.id === id);
                if (found) setUnitCost(found.costPrice);
              }}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
            >
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} {m.dosage} (Current stock: {m.stock})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Quantity</label>
              <input
                required
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Unit Cost</label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={unitCost}
                onChange={(e) => setUnitCost(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expected Delivery Date</label>
              <input
                required
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Initial Deposit Paid ({currencySymbol})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={initialPaid}
                onChange={(e) => setInitialPaid(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="bg-[#F6F8FB] rounded-lg px-3.5 py-2.5 space-y-1 text-xs text-slate-700">
            <div className="flex justify-between font-semibold text-slate-900">
              <span>Estimated Order Total</span>
              <span className="tabular-nums">{formatCurrency(quantity * unitCost, currencySymbol)}</span>
            </div>
            <div className="flex justify-between text-[#DC2626] font-medium">
              <span>Remaining Balance Due</span>
              <span className="tabular-nums">
                {formatCurrency(Math.max(0, quantity * unitCost - (Number(initialPaid) || 0)), currencySymbol)}
              </span>
            </div>
          </div>
          {error && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-1">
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
              {saving ? 'Submitting...' : 'Create Order'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Record Supplier Payment Modal */}
      <Modal
        open={Boolean(payingOrder)}
        title={payingOrder ? `Pay Supplier — ${payingOrder.orderNumber}` : 'Pay Supplier'}
        subtitle={payingOrder?.supplierName}
        onClose={() => setPayingOrder(null)}
      >
        {payingOrder && (
          <div className="space-y-4">
            <div className="bg-[#FAFCFF] border border-[#E5EAF1] rounded-lg p-3.5 text-xs space-y-1.5 tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span>Order Total</span>
                <span className="font-semibold text-slate-900">
                  {formatCurrency(payingOrder.totalCost, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-[#15803D]">
                <span>Already Paid</span>
                <span className="font-medium">
                  {formatCurrency(payingOrder.paidAmount ?? 0, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-[#DC2626] font-semibold border-t border-[#E5EAF1] pt-1.5">
                <span>Balance Due (Dayn)</span>
                <span>
                  {formatCurrency(
                    payingOrder.dueAmount ?? Math.max(0, payingOrder.totalCost - (payingOrder.paidAmount ?? 0)),
                    currencySymbol,
                  )}
                </span>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Payment Amount ({currencySymbol})
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            {payError && (
              <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
                {payError}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                disabled={paySaving}
                onClick={() => void handleRecordPayment(true)}
                className="px-3.5 py-2 text-xs font-semibold bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5] rounded-lg disabled:opacity-50"
              >
                Mark Fully Paid
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPayingOrder(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={paySaving}
                  onClick={() => void handleRecordPayment(false)}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg disabled:opacity-50"
                >
                  {paySaving ? 'Saving...' : 'Record Payment'}
                </button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
