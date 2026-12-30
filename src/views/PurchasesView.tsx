import { CheckCircle2, Plus } from 'lucide-react';
import { useState } from 'react';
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
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const openCreate = () => {
    setSupplierId(suppliers[0]?.id ?? '');
    const firstMed = medicines[0];
    setMedicineId(firstMed?.id ?? '');
    setUnitCost(firstMed?.costPrice ?? 5);
    setQuantity(50);
    setError(null);
    setModalOpen(true);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createPurchase({
        supplierId,
        expectedDate,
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

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Order #</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Expected</th>
                <th className="py-3 px-4 text-right">Total Cost</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {purchases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    No purchase orders yet.
                  </td>
                </tr>
              ) : (
                purchases.map((p) => (
                  <tr key={p.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5 font-mono text-xs font-semibold text-slate-900">
                      {p.orderNumber}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">{p.supplierName}</td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {p.items.map((i) => `${i.name} (×${i.quantity})`).join(', ')}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {formatDate(p.expectedDate)}
                    </td>
                    <td className="py-3 px-4 text-right font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(p.totalCost, currencySymbol)}
                    </td>
                    <td className={`py-3 px-4 text-xs ${getStatusTextClass(p.status)}`}>
                      {p.status}
                    </td>
                    <td className="py-3 px-5 text-right">
                      {p.status === 'Ordered' ? (
                        canManage ? (
                          <button
                            type="button"
                            onClick={() => handleReceive(p.id)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#ECFDF5] text-[#15803D] hover:bg-[#D1FAE5] text-xs font-semibold transition-colors"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receive Stock
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">Pending</span>
                        )
                      ) : (
                        <span className="text-xs text-slate-400">
                          {p.receivedDate ? formatDate(p.receivedDate) : 'Done'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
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
          <div className="bg-[#F6F8FB] rounded-lg px-3.5 py-2.5 flex justify-between text-xs font-semibold text-slate-900">
            <span>Estimated Order Total</span>
            <span className="tabular-nums">{formatCurrency(quantity * unitCost, currencySymbol)}</span>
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
    </div>
  );
}
