import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatCurrency, formatDate } from '../lib/format';
import type { Customer } from '../types/pharmacy';

interface CustomersViewProps {
  customers: Customer[];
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
  currencySymbol,
  canEdit = true,
  canDelete = true,
  onDataChanged,
}: CustomersViewProps) {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.patientId.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q),
    );
  }, [customers, query]);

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

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5EAF1] flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900">Directory ({filtered.length})</span>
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
          <table className="w-full text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Patient</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Membership</th>
                <th className="py-3 px-4 text-right">Visits</th>
                <th className="py-3 px-4 text-right">Total Spent</th>
                <th className="py-3 px-4">Last Visit</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {filtered.map((c) => (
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
                  <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                    {c.lastVisit ? formatDate(c.lastVisit) : '—'}
                  </td>
                  <td className="py-3 px-5 text-right">
                    {canEdit || canDelete ? (
                      <div className="inline-flex items-center gap-1">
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
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400">View only</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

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
