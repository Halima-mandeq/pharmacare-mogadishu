import { KeyRound, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatDate, getInitials, getStatusTextClass } from '../lib/format';
import { getAccessTierLabel, ROLE_PERMISSION_MATRIX } from '../lib/rbac';
import type { StaffUser, UserRole } from '../types/pharmacy';

interface UsersViewProps {
  users: StaffUser[];
  counters: string[];
  currentUserId?: string;
  onDataChanged: () => Promise<void>;
}

export function UsersView({ users, counters, currentUserId, onDataChanged }: UsersViewProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('Cashier');
  const [counter, setCounter] = useState(counters[0] ?? 'Pharmacy Counter 1');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<StaffUser | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await api.createUser({
        name,
        email,
        role,
        counter,
        password: password || undefined,
      });
      await onDataChanged();
      setName('');
      setEmail('');
      setPassword('');
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add staff account.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (user: StaffUser) => {
    try {
      setError(null);
      await api.updateUser(user.id, { active: !user.active });
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update staff status.');
    }
  };

  const handleChangeRole = async (user: StaffUser, nextRole: UserRole) => {
    if (nextRole === user.role) return;
    try {
      setError(null);
      await api.updateUser(user.id, { role: nextRole });
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update staff role.');
    }
  };

  const handleDelete = async (user: StaffUser) => {
    if (!window.confirm(`Remove staff account ${user.name}?`)) return;
    try {
      setNotice(null);
      await api.deleteUser(user.id);
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete user.');
    }
  };

  const openPasswordModal = (user: StaffUser) => {
    setPasswordTarget(user);
    setNewPassword('');
    setConfirmPassword('');
    setError(null);
    setNotice(null);
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget) return;
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSavingPassword(true);
    setError(null);
    try {
      await api.updateUser(passwordTarget.id, { password: newPassword });
      await onDataChanged();
      setNotice(`Password updated for ${passwordTarget.name} (${passwordTarget.email}).`);
      setPasswordTarget(null);
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">User Management</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Manage pharmacy staff accounts, roles, and assigned dispensing counters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setModalOpen(true);
          }}
          className="h-9 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center gap-1.5"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Staff Account
        </button>
      </div>

      {error && (
        <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
      {notice && (
        <p className="text-xs text-[#15803D] bg-[#ECFDF5] border border-[#A7F3D0] rounded-lg px-4 py-2.5">
          {notice}
        </p>
      )}

      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Staff Member</th>
                <th className="py-3 px-4">Access Level</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Counter</th>
                <th className="py-3 px-4">Last Active</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-[13px]">
              {users.map((u) => {
                const tier = getAccessTierLabel(u.role);
                const isSelf = Boolean(currentUserId && u.id === currentUserId);
                return (
                  <tr key={u.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-3 px-5">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold flex items-center justify-center shrink-0">
                          {getInitials(u.name)}
                        </span>
                        <div>
                          <p className="font-medium text-slate-900">
                            {u.name}
                            {isSelf && <span className="text-[11px] text-[#2563EB] font-normal ml-1.5">(You)</span>}
                          </p>
                          <p className="text-[11px] text-slate-500">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className={tier === 'Admin' ? 'text-[#2563EB] font-semibold' : 'text-slate-600 font-medium'}>
                        {tier}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <select
                        value={u.role}
                        disabled={isSelf}
                        aria-label={`Change role for ${u.name}`}
                        onChange={(e) => handleChangeRole(u, e.target.value as UserRole)}
                        className="h-8 px-2 rounded-lg border border-[#E5EAF1] bg-white disabled:bg-slate-50 disabled:text-slate-500 text-xs text-slate-700 focus:border-[#2563EB] focus:outline-none"
                      >
                        <option value="Super Admin">Super Admin</option>
                        <option value="Pharmacist">Pharmacist</option>
                        <option value="Cashier">Cashier</option>
                        <option value="Inventory Manager">Inventory Manager</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">{u.counter}</td>
                    <td className="py-3 px-4 text-xs text-slate-600 tabular-nums">
                      {formatDate(u.lastActive)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className={getStatusTextClass(u.active ? 'Active' : 'Inactive')}>
                        {u.active ? 'Active' : 'Inactive'}
                      </span>
                      {u.hasPassword === false && (
                        <span className="block text-[11px] text-[#B45309] mt-0.5">No password set</span>
                      )}
                    </td>
                    <td className="py-3 px-5 text-right">
                      <div className="inline-flex items-center gap-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openPasswordModal(u)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#2563EB]"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          {u.hasPassword === false ? 'Set Password' : 'Reset Password'}
                        </button>
                        {!isSelf && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              className="text-xs font-medium text-[#2563EB] hover:underline"
                            >
                              {u.active ? 'Deactivate' : 'Activate'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(u)}
                              aria-label={`Remove ${u.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#DC2626] hover:bg-[#FEF2F2]"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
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

      {/* Role Permissions Comparison (Admin vs User) */}
      <section className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5EAF1]">
          <h2 className="text-sm font-semibold text-slate-900">Role Permissions (Admin vs. User)</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Permissions are enforced on both the interface and the backend API.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="text-xs font-semibold text-slate-700 border-b border-[#E5EAF1] bg-[#FAFCFF]">
                <th className="py-3 px-5">Module</th>
                <th className="py-3 px-4">
                  <span className="text-[#2563EB]">Admin</span> · Super Admin
                </th>
                <th className="py-3 px-4">User · Pharmacist</th>
                <th className="py-3 px-4">User · Cashier</th>
                <th className="py-3 px-5">User · Inventory Mgr</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-xs">
              {ROLE_PERMISSION_MATRIX.map((row) => {
                const cellClass = (val: string) =>
                  val === 'No access'
                    ? 'text-slate-400'
                    : val === 'Full' || val.includes('Delete')
                      ? 'text-slate-900 font-medium'
                      : 'text-slate-700';
                return (
                  <tr key={row.area} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-5 font-medium text-slate-900">{row.area}</td>
                    <td className={`py-2.5 px-4 ${cellClass(row.admin)}`}>{row.admin}</td>
                    <td className={`py-2.5 px-4 ${cellClass(row.pharmacist)}`}>{row.pharmacist}</td>
                    <td className={`py-2.5 px-4 ${cellClass(row.cashier)}`}>{row.cashier}</td>
                    <td className={`py-2.5 px-5 ${cellClass(row.inventoryManager)}`}>{row.inventoryManager}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <Modal open={modalOpen} title="Add Staff Account" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              required
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Role</label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                <option value="Super Admin">Super Admin (Admin)</option>
                <option value="Pharmacist">Pharmacist (User)</option>
                <option value="Cashier">Cashier (User)</option>
                <option value="Inventory Manager">Inventory Manager (User)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Assigned Counter</label>
              <select
                value={counter}
                onChange={(e) => setCounter(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm bg-white"
              >
                {counters.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Password (optional, stored hashed)
            </label>
            <input
              type="password"
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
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
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
            >
              {saving ? 'Adding...' : 'Create Account'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(passwordTarget)}
        title={passwordTarget ? `Set Password — ${passwordTarget.name}` : 'Set Password'}
        subtitle={passwordTarget ? `${passwordTarget.email} · ${passwordTarget.role}` : undefined}
        onClose={() => setPasswordTarget(null)}
      >
        <form onSubmit={handleSavePassword} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">New Password</label>
            <input
              required
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 6 characters"
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Confirm Password</label>
            <input
              required
              type="password"
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          {error && (
            <p className="text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setPasswordTarget(null)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPassword}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
            >
              {savingPassword ? 'Saving...' : 'Save Password'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
