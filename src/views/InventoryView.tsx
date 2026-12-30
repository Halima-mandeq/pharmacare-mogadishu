import { Download, Filter, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import {
  downloadCsv,
  formatCurrency,
  formatDate,
  getStatusTextClass,
  getStockStatus,
} from '../lib/format';
import type { Medicine, PharmacySettings, Supplier } from '../types/pharmacy';

interface InventoryViewProps {
  medicines: Medicine[];
  suppliers: Supplier[];
  settings: PharmacySettings;
  highlightId?: string | null;
  canEdit?: boolean;
  canDelete?: boolean;
  onDataChanged: () => Promise<void>;
}

const EMPTY_FORM: Omit<Medicine, 'id' | 'updatedAt'> = {
  name: '',
  genericName: '',
  dosage: '',
  category: 'Analgesics',
  productType: 'Medicine',
  batchNumber: '',
  rackLocation: 'A1S01',
  price: 10,
  costPrice: 5,
  stock: 100,
  reorderLevel: 25,
  expiryDate: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
  supplierId: '',
  supplierName: '',
  form: 'Tablet',
  alternativeIds: [],
  accentTone: 'blue',
};

export function InventoryView({
  medicines,
  suppliers,
  settings,
  highlightId,
  canEdit = true,
  canDelete = true,
  onDataChanged,
}: InventoryViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [filterOpen, setFilterOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Medicine | null>(null);
  const [form, setForm] = useState<Omit<Medicine, 'id' | 'updatedAt'>>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(() => {
    let medicineTypes = 0;
    let otherProducts = 0;
    let totalUnits = 0;
    let lowMedicines = 0;
    let lowOther = 0;
    for (const m of medicines) {
      totalUnits += m.stock;
      const st = getStockStatus(m);
      if (m.productType === 'Other') {
        otherProducts += 1;
        if (st === 'Low Stock' || st === 'Out of Stock') lowOther += 1;
      } else {
        medicineTypes += 1;
        if (st === 'Low Stock' || st === 'Out of Stock') lowMedicines += 1;
      }
    }
    return { medicineTypes, otherProducts, totalUnits, lowMedicines, lowOther };
  }, [medicines]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(medicines.map((m) => m.category))).sort()],
    [medicines],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return medicines.filter((m) => {
      const st = getStockStatus(m);
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.genericName.toLowerCase().includes(q) ||
        m.batchNumber.toLowerCase().includes(q) ||
        m.rackLocation.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || st === statusFilter;
      const matchesCat = categoryFilter === 'All' || m.category === categoryFilter;
      return matchesQuery && matchesStatus && matchesCat;
    });
  }, [medicines, query, statusFilter, categoryFilter]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      supplierId: suppliers[0]?.id ?? '',
      reorderLevel: settings.defaultLowStockThreshold,
    });
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (med: Medicine) => {
    setEditing(med);
    setForm({
      name: med.name,
      genericName: med.genericName,
      dosage: med.dosage,
      category: med.category,
      productType: med.productType,
      batchNumber: med.batchNumber,
      rackLocation: med.rackLocation,
      price: med.price,
      costPrice: med.costPrice,
      stock: med.stock,
      reorderLevel: med.reorderLevel,
      expiryDate: med.expiryDate,
      supplierId: med.supplierId,
      supplierName: med.supplierName,
      form: med.form,
      alternativeIds: med.alternativeIds,
      accentTone: med.accentTone,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (editing) {
        await api.updateMedicine(editing.id, form);
      } else {
        await api.createMedicine(form);
      }
      await onDataChanged();
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save medicine.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (med: Medicine) => {
    if (!window.confirm(`Delete ${med.name} ${med.dosage} from inventory?`)) return;
    try {
      await api.deleteMedicine(med.id);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete item.');
    }
  };

  const handleExport = () => {
    downloadCsv(
      'pharmacare-inventory.csv',
      ['Product', 'Generic', 'Dosage', 'Category', 'Batch', 'Rack', 'Price', 'Cost', 'Stock', 'Expiry', 'Status'],
      filtered.map((m) => [
        m.name,
        m.genericName,
        m.dosage,
        m.category,
        m.batchNumber,
        m.rackLocation,
        m.price.toFixed(2),
        m.costPrice.toFixed(2),
        m.stock,
        m.expiryDate,
        getStockStatus(m),
      ]),
    );
  };

  return (
    <div className="space-y-5">
      {/* Overall Inventory Summary Strip (inspired by Image 3) */}
      <section className="bg-white border border-[#E5EAF1] rounded-xl p-5">
        <h1 className="text-[18px] font-bold text-slate-900 mb-4">Overall Inventory</h1>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 divide-y sm:divide-y-0 sm:divide-x divide-[#E5EAF1]">
          <div className="pt-2 sm:pt-0">
            <p className="text-xs font-semibold text-[#2563EB]">Medicine Types</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{summary.medicineTypes}</p>
            <p className="text-xs text-slate-500 mt-1">Active catalog SKUs</p>
          </div>
          <div className="pt-3 sm:pt-0 sm:pl-6">
            <p className="text-xs font-semibold text-[#15803D]">Total Medicine Stock</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
              {summary.totalUnits.toLocaleString('en-US')}
            </p>
            <p className="text-xs text-slate-500 mt-1">Units on shelves</p>
          </div>
          <div className="pt-3 sm:pt-0 sm:pl-6">
            <p className="text-xs font-semibold text-[#B45309]">Other Products</p>
            <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{summary.otherProducts}</p>
            <p className="text-xs text-slate-500 mt-1">Devices & supplies</p>
          </div>
          <div className="pt-3 sm:pt-0 sm:pl-6">
            <p className="text-xs font-semibold text-[#DC2626]">Low & Out of Stock</p>
            <div className="flex items-baseline gap-6 mt-1">
              <div>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{summary.lowMedicines}</p>
                <p className="text-xs text-slate-500">Medicines</p>
              </div>
              <div>
                <p className="text-2xl font-bold text-slate-900 tabular-nums">{summary.lowOther}</p>
                <p className="text-xs text-slate-500">Other Items</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Products Data Table */}
      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-5 flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF1]">
          <h2 className="text-base font-semibold text-slate-900">All Products ({filtered.length})</h2>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search product or batch..."
                className="h-9 pl-9 pr-3 w-52 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:outline-none"
              />
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={openAdd}
                className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Data
              </button>
            )}
            <button
              type="button"
              onClick={() => setFilterOpen((o) => !o)}
              className={`h-9 px-3 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                filterOpen || statusFilter !== 'All' || categoryFilter !== 'All'
                  ? 'border-[#2563EB] text-[#2563EB] bg-[#EFF6FF]'
                  : 'border-[#E5EAF1] text-slate-700 bg-white hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              Filter
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="h-9 px-3 rounded-lg border border-[#E5EAF1] bg-white hover:bg-slate-50 text-xs font-medium text-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
          </div>
        </div>

        {filterOpen && (
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E5EAF1] flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 p-1 bg-white border border-[#E5EAF1] rounded-lg">
              {['All', 'In Stock', 'Low Stock', 'Out of Stock', 'Expired'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === st ? 'bg-[#2563EB] text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className="h-8 px-2.5 rounded-lg bg-white border border-[#E5EAF1] text-xs text-slate-700"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All Categories' : cat}
                </option>
              ))}
            </select>
            {(statusFilter !== 'All' || categoryFilter !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('All');
                  setCategoryFilter('All');
                }}
                className="text-xs font-medium text-[#2563EB] hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[760px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Product Name</th>
                <th className="py-3 px-4">Batch / Rack</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-right">Available Stock</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Stock Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm text-slate-500">
                    No inventory items match the current search or filters.
                  </td>
                </tr>
              ) : (
                filtered.map((med) => {
                  const status = getStockStatus(med);
                  const isHighlighted = highlightId === med.id;
                  return (
                    <tr
                      key={med.id}
                      className={`hover:bg-[#F8FAFC] transition-colors ${
                        isHighlighted ? 'bg-[#EFF6FF]/60' : ''
                      }`}
                    >
                      <td className="py-3 px-5">
                        <p className="font-medium text-slate-900">
                          {med.name} {med.dosage}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {med.genericName || med.form} · {med.category}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                        <span className="font-mono">{med.batchNumber}</span> · {med.rackLocation}
                      </td>
                      <td className="py-3 px-4 text-right font-medium text-slate-900 tabular-nums">
                        {formatCurrency(med.price, settings.currencySymbol)}
                      </td>
                      <td className="py-3 px-4 text-right text-slate-700 tabular-nums">
                        {med.stock} pcs
                      </td>
                      <td className="py-3 px-4 text-slate-600 tabular-nums">
                        {formatDate(med.expiryDate)}
                      </td>
                      <td className={`py-3 px-4 text-xs ${getStatusTextClass(status)}`}>
                        {status}
                      </td>
                      <td className="py-3 px-5 text-right">
                        {canEdit || canDelete ? (
                          <div className="inline-flex items-center gap-1">
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEdit(med)}
                                aria-label={`Edit ${med.name}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => handleDelete(med)}
                                aria-label={`Delete ${med.name}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">View only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Medicine Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Edit ${editing.name}` : 'Add Medicine or Product'}
        subtitle="Changes persist directly to the backend database."
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Name</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Generic Name</label>
              <input
                type="text"
                value={form.genericName}
                onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dosage / Pack</label>
              <input
                required
                type="text"
                value={form.dosage}
                onChange={(e) => setForm({ ...form, dosage: e.target.value })}
                placeholder="500mg"
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
              <input
                required
                type="text"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Product Type</label>
              <select
                value={form.productType}
                onChange={(e) => setForm({ ...form, productType: e.target.value as Medicine['productType'] })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                <option value="Medicine">Medicine</option>
                <option value="Other">Other Product / Device</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Form</label>
              <select
                value={form.form}
                onChange={(e) => setForm({ ...form, form: e.target.value as Medicine['form'] })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                {(['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Ointment', 'Device'] as const).map(
                  (f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Batch Number</label>
              <input
                required
                type="text"
                value={form.batchNumber}
                onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Rack Location</label>
              <input
                type="text"
                value={form.rackLocation}
                onChange={(e) => setForm({ ...form, rackLocation: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Selling Price</label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={form.price}
                onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Cost Price</label>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={form.costPrice}
                onChange={(e) => setForm({ ...form, costPrice: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Stock Quantity</label>
              <input
                required
                type="number"
                min={0}
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Low Stock Threshold</label>
              <input
                required
                type="number"
                min={0}
                value={form.reorderLevel}
                onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Expiry Date</label>
              <input
                required
                type="date"
                value={form.expiryDate}
                onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Supplier</label>
              <select
                value={form.supplierId}
                onChange={(e) => setForm({ ...form, supplierId: e.target.value })}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                <option value="">— Select supplier —</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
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
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 rounded-lg"
            >
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Product'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
