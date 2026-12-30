import {
  AlertCircle,
  ArrowLeftRight,
  CheckCircle2,
  Minus,
  Plus,
  ScanBarcode,
  Search,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal';
import { MedicineArt } from '../components/MedicineArt';
import { Modal } from '../components/Modal';
import { api } from '../lib/api';
import { formatCurrency, getInitials, getStockStatus } from '../lib/format';
import type {
  Customer,
  Medicine,
  PaymentMethod,
  PharmacySettings,
  QueueOrder,
  Sale,
  StaffUser,
} from '../types/pharmacy';

interface CartEntry {
  medicineId: string;
  quantity: number;
}

interface PointOfSaleViewProps {
  medicines: Medicine[];
  customers: Customer[];
  queue: QueueOrder[];
  settings: PharmacySettings;
  currentUser: StaffUser | null;
  onDataChanged: () => Promise<void>;
}

export function PointOfSaleView({
  medicines,
  customers,
  queue,
  settings,
  currentUser,
  onDataChanged,
}: PointOfSaleViewProps) {
  const initialQueue = queue[0] ?? null;
  const [selectedQueueId, setSelectedQueueId] = useState<string | null>(initialQueue?.id ?? null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    initialQueue?.customerId ?? customers[0]?.id ?? '',
  );
  const [cart, setCart] = useState<CartEntry[]>(
    initialQueue
      ? initialQueue.medicineIds.map((m) => ({ medicineId: m.medicineId, quantity: m.quantity }))
      : [],
  );
  const [discountPercent, setDiscountPercent] = useState<string>('0');
  const [receivedInput, setReceivedInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [counter, setCounter] = useState<string>(settings.counters[0] ?? 'Pharmacy Counter 1');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [pickerQuery, setPickerQuery] = useState('');
  const [pickerCategory, setPickerCategory] = useState('All');
  const [alternativeForMed, setAlternativeForMed] = useState<Medicine | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [customerModalOpen, setCustomerModalOpen] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerPhone, setNewCustomerPhone] = useState('');

  const medMap = useMemo(() => new Map(medicines.map((m) => [m.id, m])), [medicines]);
  const customer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null,
    [customers, selectedCustomerId],
  );
  const categories = useMemo(
    () => ['All', ...Array.from(new Set(medicines.map((m) => m.category))).sort()],
    [medicines],
  );

  const loadQueueOrder = (order: QueueOrder) => {
    setSelectedQueueId(order.id);
    setSelectedCustomerId(order.customerId);
    setCart(order.medicineIds.map((m) => ({ medicineId: m.medicineId, quantity: m.quantity })));
    setDiscountPercent('0');
    setReceivedInput('');
    setError(null);
  };

  const startWalkIn = () => {
    const walkIn = customers.find((c) => c.name.toLowerCase().includes('walk-in')) ?? customers[0];
    setSelectedQueueId(null);
    if (walkIn) setSelectedCustomerId(walkIn.id);
    setCart([]);
    setDiscountPercent('0');
    setReceivedInput('');
    setError(null);
  };

  const addToCart = (medicineId: string, qty = 1) => {
    setError(null);
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.medicineId === medicineId);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { medicineId, quantity: qty }];
    });
  };

  const updateCartQty = (medicineId: string, nextQty: number) => {
    setError(null);
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.medicineId !== medicineId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.medicineId === medicineId ? { ...i, quantity: nextQty } : i)),
    );
  };

  const replaceWithAlternative = (oldId: string, newId: string) => {
    setCart((prev) =>
      prev.map((i) => (i.medicineId === oldId ? { ...i, medicineId: newId } : i)),
    );
    setAlternativeForMed(null);
    setError(null);
  };

  const subtotal = useMemo(() => {
    return Number(
      cart
        .reduce((sum, entry) => {
          const med = medMap.get(entry.medicineId);
          return sum + (med ? med.price * entry.quantity : 0);
        }, 0)
        .toFixed(2),
    );
  }, [cart, medMap]);

  const parsedDiscount = Math.min(100, Math.max(0, Number(discountPercent) || 0));
  const discountAmount = Number(((subtotal * parsedDiscount) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxable * (settings.taxRatePercent || 0)) / 100).toFixed(2));
  const receivable = Number((taxable + taxAmount).toFixed(2));
  const receivedValue = receivedInput === '' ? receivable : Math.max(0, Number(receivedInput) || 0);
  const totalDue = Number(Math.max(0, receivable - receivedValue).toFixed(2));

  const outOfStockInCart = cart.filter((entry) => {
    const med = medMap.get(entry.medicineId);
    return !med || med.stock < entry.quantity;
  });

  const handleCheckout = async () => {
    if (!customer) {
      setError('Select a patient or customer before completing checkout.');
      return;
    }
    if (cart.length === 0) {
      setError('Add at least one medicine to the order.');
      return;
    }
    if (outOfStockInCart.length > 0) {
      const first = medMap.get(outOfStockInCart[0].medicineId);
      setError(
        `${first?.name ?? 'An item'} does not have enough stock. Use Change Alternative or adjust quantity.`,
      );
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createSale({
        customerId: customer.id,
        cashierId: currentUser?.id,
        counter,
        items: cart,
        discountPercent: parsedDiscount,
        receivedAmount: receivedValue,
        paymentMethod,
        queueOrderId: selectedQueueId ?? undefined,
      });
      setReceiptSale(created);
      setCart([]);
      setSelectedQueueId(null);
      setDiscountPercent('0');
      setReceivedInput('');
      await onDataChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save sale.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickCreateCustomer = async () => {
    if (!newCustomerName.trim() || !newCustomerPhone.trim()) return;
    try {
      const created = await api.createCustomer({
        name: newCustomerName.trim(),
        phone: newCustomerPhone.trim(),
        email: '',
        age: 30,
        gender: 'M',
        membershipActive: false,
        notes: 'Added from POS counter.',
      });
      await onDataChanged();
      setSelectedCustomerId(created.id);
      setNewCustomerName('');
      setNewCustomerPhone('');
      setCustomerModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add customer.');
    }
  };

  const pickerFiltered = medicines.filter((m) => {
    const q = pickerQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.genericName.toLowerCase().includes(q) ||
      m.rackLocation.toLowerCase().includes(q);
    const matchesCat = pickerCategory === 'All' || m.category === pickerCategory;
    return matchesQuery && matchesCat;
  });

  const alternativeCandidates = alternativeForMed
    ? medicines.filter(
        (m) =>
          m.id !== alternativeForMed.id &&
          m.stock > 0 &&
          (alternativeForMed.alternativeIds.includes(m.id) ||
            m.category === alternativeForMed.category),
      )
    : [];

  return (
    <div className="space-y-5">
      {/* Page Title */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-slate-900">
            Pharmacy Point of Sale
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Queue prescriptions, check rack locations, substitute out-of-stock items, and complete invoices.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={startWalkIn}
            className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E5EAF1] hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
          >
            New Walk-In Sale
          </button>
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-[#2563EB] bg-[#EFF6FF] border border-[#BFDBFE] hover:bg-[#DBEAFE] rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <ScanBarcode className="w-3.5 h-3.5" />
            Scan Barcode
          </button>
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Medicine
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Queue + Patient Banner + Medicine Cards */}
        <div className="xl:col-span-8 space-y-4">
          {/* Next Orders Strip */}
          <div className="bg-white border border-[#E5EAF1] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-semibold text-slate-500">
                Next Orders ({queue.length})
              </span>
              {selectedQueueId && (
                <button
                  type="button"
                  onClick={startWalkIn}
                  className="text-xs font-medium text-[#2563EB] hover:underline"
                >
                  Clear queue selection
                </button>
              )}
            </div>
            {queue.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No queued prescription orders. Use Add Medicine for a walk-in checkout.
              </p>
            ) : (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                {queue.map((order) => {
                  const active = selectedQueueId === order.id;
                  return (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => loadQueueOrder(order)}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors shrink-0 ${
                        active
                          ? 'bg-[#EFF6FF] border-[#2563EB] text-slate-900'
                          : 'bg-[#F8FAFC] border-[#E5EAF1] text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className={`w-7 h-7 rounded-full text-[11px] font-semibold flex items-center justify-center shrink-0 ${
                          active ? 'bg-[#2563EB] text-white' : 'bg-slate-200 text-slate-700'
                        }`}
                      >
                        {getInitials(order.customerName)}
                      </span>
                      <span className="leading-tight">
                        <span className="block text-xs font-semibold whitespace-nowrap">
                          {order.customerName.split(' ')[0]}
                        </span>
                        <span className="block text-[11px] text-slate-500 whitespace-nowrap">
                          {order.department} · {order.medicineIds.length} items
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Patient Banner */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1 min-w-[260px] flex flex-wrap items-center justify-between gap-3 bg-[#0F172A] text-white rounded-xl px-4 py-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-full bg-white/15 text-xs font-semibold flex items-center justify-center shrink-0">
                  {getInitials(customer?.name ?? 'WC')}
                </span>
                <div className="min-w-0">
                  <select
                    aria-label="Select patient or customer"
                    value={selectedCustomerId}
                    onChange={(e) => {
                      setSelectedCustomerId(e.target.value);
                      setSelectedQueueId(null);
                    }}
                    className="bg-transparent text-sm font-semibold text-white focus:outline-none cursor-pointer pr-2"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id} className="text-slate-900">
                        {c.name} ({c.patientId})
                      </option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-300 tabular-nums mt-0.5">
                    {customer?.age ? `${customer.age} Y/${customer.gender}` : 'Counter Walk-In'} ·{' '}
                    {customer?.phone}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCustomerModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                New Patient
              </button>
            </div>
            <div className="bg-white border border-[#E5EAF1] rounded-xl px-4 py-3.5 flex items-center gap-2 text-xs font-medium">
              {customer?.membershipActive ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                  <span className="text-[#15803D]">Membership active</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-[#B45309] shrink-0" />
                  <span className="text-[#B45309]">Membership not active</span>
                </>
              )}
            </div>
          </div>

          {/* Selected Medicine Visual Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {cart.map((entry) => {
              const med = medMap.get(entry.medicineId);
              if (!med) return null;
              const status = getStockStatus(med);
              const insufficient = med.stock < entry.quantity;
              return (
                <div
                  key={entry.medicineId}
                  className={`bg-white border rounded-xl p-3 flex flex-col transition-colors ${
                    insufficient ? 'border-[#DC2626]' : 'border-[#E5EAF1]'
                  }`}
                >
                  <div className="relative">
                    <MedicineArt form={med.form} accentTone={med.accentTone} />
                    <button
                      type="button"
                      onClick={() => updateCartQty(med.id, 0)}
                      aria-label={`Remove ${med.name}`}
                      className="absolute top-2 right-2 w-7 h-7 rounded-lg bg-white/90 border border-[#E5EAF1] flex items-center justify-center text-slate-400 hover:text-[#DC2626] transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="mt-3 text-center flex-1 flex flex-col">
                    <h3 className="text-sm font-semibold text-slate-900 truncate">{med.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">{med.dosage}</p>
                    <p className="text-base font-bold text-slate-900 tabular-nums mt-1.5">
                      {formatCurrency(med.price, settings.currencySymbol)}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums mt-1">
                      <span
                        className={
                          insufficient || status === 'Out of Stock'
                            ? 'text-[#DC2626] font-semibold'
                            : status === 'Low Stock'
                            ? 'text-[#B45309] font-semibold'
                            : 'text-[#15803D] font-medium'
                        }
                      >
                        {med.stock} in stock
                      </span>
                      {' · '}
                      Rack {med.rackLocation}
                    </p>
                    {insufficient && (
                      <button
                        type="button"
                        onClick={() => setAlternativeForMed(med)}
                        className="mt-3 w-full py-1.5 px-3 rounded-lg bg-[#FEF3C7] text-[#92400E] hover:bg-[#FDE68A] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ArrowLeftRight className="w-3.5 h-3.5" />
                        Change Alternative
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Add Medicine Dashed Card */}
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="min-h-[246px] border-2 border-dashed border-slate-300 hover:border-[#2563EB] hover:bg-[#EFF6FF]/40 rounded-xl flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-[#2563EB] transition-colors p-6"
            >
              <span className="w-10 h-10 rounded-full bg-slate-100 flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </span>
              <span className="text-sm font-semibold">Add Medicine</span>
              <span className="text-xs text-slate-400">Browse catalog & racks</span>
            </button>
          </div>
        </div>

        {/* Right: Order Cart & Payment Summary */}
        <aside className="xl:col-span-4 bg-white border border-[#E5EAF1] rounded-xl p-5 xl:sticky xl:top-20 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#E5EAF1]">
            <h2 className="text-sm font-semibold text-slate-900">Order Cart</h2>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              {cart.length} {cart.length === 1 ? 'item' : 'items'}
            </span>
          </div>

          {/* Cart items */}
          <div className="py-3 divide-y divide-[#F1F5F9] max-h-[280px] overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                No medicines selected yet. Click Add Medicine or pick a queued order.
              </p>
            ) : (
              cart.map((entry) => {
                const med = medMap.get(entry.medicineId);
                if (!med) return null;
                const lineTotal = med.price * entry.quantity;
                return (
                  <div key={entry.medicineId} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] font-medium text-slate-900 truncate">{med.name}</p>
                      <p className="text-[11px] text-slate-500">{med.dosage}</p>
                    </div>
                    <div className="flex items-center gap-1 bg-[#F6F8FB] border border-[#E5EAF1] rounded-lg px-1 py-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(med.id, entry.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-white"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-6 text-center text-xs font-semibold tabular-nums text-slate-900">
                        {entry.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(med.id, entry.quantity + 1)}
                        aria-label="Increase quantity"
                        className="w-6 h-6 flex items-center justify-center rounded text-slate-600 hover:bg-white"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-xs font-semibold text-slate-900 tabular-nums w-16 text-right shrink-0">
                      {formatCurrency(lineTotal, settings.currencySymbol)}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(med.id, 0)}
                      aria-label={`Remove ${med.name}`}
                      className="text-slate-300 hover:text-[#DC2626] p-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Dark Summary Box inspired by POS reference */}
          <div className="mt-2 bg-[#0F172A] text-white rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Sub Total</span>
              <span className="font-semibold tabular-nums">
                {formatCurrency(subtotal, settings.currencySymbol)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Discount (%)</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  value={discountPercent}
                  onChange={(e) => setDiscountPercent(e.target.value)}
                  className="w-16 h-7 px-2 rounded bg-white text-slate-900 text-right font-semibold tabular-nums text-xs"
                />
                <span className="tabular-nums text-slate-300 w-16 text-right">
                  -{formatCurrency(discountAmount, settings.currencySymbol)}
                </span>
              </div>
            </div>
            {settings.taxRatePercent > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-slate-300">Tax ({settings.taxRatePercent}%)</span>
                <span className="font-semibold tabular-nums">
                  {formatCurrency(taxAmount, settings.currencySymbol)}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-2 border-t border-white/15">
              <span className="font-semibold text-[#93C5FD]">Receivable</span>
              <span className="text-sm font-bold tabular-nums text-[#93C5FD]">
                {formatCurrency(receivable, settings.currencySymbol)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-300">Received</span>
              <input
                type="number"
                min={0}
                step="0.01"
                placeholder={receivable.toFixed(2)}
                value={receivedInput}
                onChange={(e) => setReceivedInput(e.target.value)}
                className="w-28 h-7 px-2 rounded bg-white text-slate-900 text-right font-semibold tabular-nums text-xs"
              />
            </div>
            <div className="flex items-center justify-between">
              <span className={totalDue > 0 ? 'text-[#FCA5A5] font-medium' : 'text-slate-300'}>
                Total Due
              </span>
              <span
                className={`font-bold tabular-nums ${
                  totalDue > 0 ? 'text-[#FCA5A5]' : 'text-emerald-300'
                }`}
              >
                {formatCurrency(totalDue, settings.currencySymbol)}
              </span>
            </div>
          </div>

          {/* Payment method toggle */}
          <div className="mt-4 grid grid-cols-3 gap-2">
            {(['Cash', 'Card', 'Code'] as const).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setPaymentMethod(method)}
                className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                  paymentMethod === method
                    ? 'bg-[#2563EB] text-white border-[#2563EB]'
                    : 'bg-white text-slate-700 border-[#E5EAF1] hover:bg-slate-50'
                }`}
              >
                {method}
              </button>
            ))}
          </div>

          {/* Deposit counter */}
          <div className="mt-3 flex items-center justify-between gap-3">
            <label htmlFor="pos-counter" className="text-xs font-medium text-slate-600 shrink-0">
              Deposit To
            </label>
            <select
              id="pos-counter"
              value={counter}
              onChange={(e) => setCounter(e.target.value)}
              className="flex-1 h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs font-medium text-slate-900"
            >
              {settings.counters.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p className="mt-3 text-xs text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={saving || cart.length === 0}
            onClick={handleCheckout}
            className="mt-4 w-full py-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-300 text-white text-sm font-semibold transition-colors"
          >
            {saving ? 'Completing Sale...' : 'Complete Sale'}
          </button>
        </aside>
      </div>

      {/* Add Medicine Picker Modal */}
      <Modal
        open={pickerOpen}
        title="Add Medicine to Order"
        subtitle="Select available stock by product name, generic name, or rack code."
        onClose={() => setPickerOpen(false)}
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={pickerQuery}
                onChange={(e) => setPickerQuery(e.target.value)}
                placeholder="Search medicine or rack..."
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-sm"
              />
            </div>
            <select
              value={pickerCategory}
              onChange={(e) => setPickerCategory(e.target.value)}
              className="h-9 px-3 rounded-lg bg-[#F6F8FB] border border-[#E5EAF1] text-xs font-medium text-slate-700"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <div className="divide-y divide-[#F1F5F9] max-h-96 overflow-y-auto">
            {pickerFiltered.map((med) => {
              const status = getStockStatus(med);
              return (
                <div key={med.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <MedicineArt form={med.form} accentTone={med.accentTone} compact />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {med.name} {med.dosage}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {med.category} · Rack {med.rackLocation} ·{' '}
                        <span
                          className={
                            status === 'Out of Stock' || status === 'Expired'
                              ? 'text-[#DC2626]'
                              : status === 'Low Stock'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                          }
                        >
                          {med.stock} pcs ({status})
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-semibold tabular-nums text-slate-900">
                      {formatCurrency(med.price, settings.currencySymbol)}
                    </span>
                    <button
                      type="button"
                      disabled={med.stock <= 0 || status === 'Expired'}
                      onClick={() => {
                        addToCart(med.id, 1);
                        setPickerOpen(false);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:bg-slate-200 disabled:text-slate-400 text-white text-xs font-semibold transition-colors"
                    >
                      Add
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </Modal>

      {/* Change Alternative Modal */}
      <Modal
        open={Boolean(alternativeForMed)}
        title={`Alternatives for ${alternativeForMed?.name ?? ''}`}
        subtitle="Substitute with an in-stock item from the same therapeutic group."
        onClose={() => setAlternativeForMed(null)}
      >
        {alternativeCandidates.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">
            No in-stock alternatives found in this category.
          </p>
        ) : (
          <div className="divide-y divide-[#F1F5F9]">
            {alternativeCandidates.map((cand) => (
              <div key={cand.id} className="flex items-center justify-between gap-3 py-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MedicineArt form={cand.form} accentTone={cand.accentTone} compact />
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {cand.name} {cand.dosage}
                    </p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {cand.stock} in stock · Rack {cand.rackLocation}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-semibold tabular-nums">
                    {formatCurrency(cand.price, settings.currencySymbol)}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      alternativeForMed && replaceWithAlternative(alternativeForMed.id, cand.id)
                    }
                    className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold"
                  >
                    Use
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Modal>

      {/* Quick Create Customer Modal */}
      <Modal
        open={customerModalOpen}
        title="Quick Add Patient"
        onClose={() => setCustomerModalOpen(false)}
      >
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={newCustomerName}
              onChange={(e) => setNewCustomerName(e.target.value)}
              placeholder="Patient full name"
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Phone Number</label>
            <input
              type="tel"
              value={newCustomerPhone}
              onChange={(e) => setNewCustomerPhone(e.target.value)}
              placeholder="+252 61 500 0000"
              className="w-full h-9 px-3 rounded-lg border border-[#E5EAF1] text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCustomerModalOpen(false)}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleQuickCreateCustomer}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
            >
              Save Patient
            </button>
          </div>
        </div>
      </Modal>

      {/* Receipt Success Modal */}
      <Modal
        open={Boolean(receiptSale)}
        title={`Invoice ${receiptSale?.invoiceNumber ?? ''}`}
        subtitle="Sale recorded and inventory updated."
        onClose={() => setReceiptSale(null)}
      >
        {receiptSale && (
          <div className="space-y-4 text-sm">
            <div className="bg-[#F6F8FB] rounded-lg p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-500">Customer</span>
                <span className="font-medium text-slate-900">{receiptSale.customerName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Payment</span>
                <span className="font-medium text-slate-900">
                  {receiptSale.paymentMethod} · {receiptSale.paymentStatus}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Counter</span>
                <span className="font-medium text-slate-900">{receiptSale.counter}</span>
              </div>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {receiptSale.items.map((item) => (
                <div key={item.medicineId} className="py-2 flex justify-between text-xs">
                  <span>
                    {item.name} {item.dosage} × {item.quantity}
                  </span>
                  <span className="font-semibold tabular-nums">
                    {formatCurrency(item.lineTotal, settings.currencySymbol)}
                  </span>
                </div>
              ))}
            </div>
            <div className="border-t border-[#E5EAF1] pt-3 space-y-1 text-xs">
              <div className="flex justify-between font-bold text-sm text-slate-900">
                <span>Total</span>
                <span className="tabular-nums">
                  {formatCurrency(receiptSale.total, settings.currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Received</span>
                <span className="tabular-nums">
                  {formatCurrency(receiptSale.receivedAmount, settings.currencySymbol)}
                </span>
              </div>
              {receiptSale.dueAmount > 0 && (
                <div className="flex justify-between text-[#DC2626] font-semibold">
                  <span>Balance Due</span>
                  <span className="tabular-nums">
                    {formatCurrency(receiptSale.dueAmount, settings.currencySymbol)}
                  </span>
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-[#E5EAF1] hover:bg-slate-50 rounded-lg"
              >
                Print Receipt
              </button>
              <button
                type="button"
                onClick={() => setReceiptSale(null)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Simulated Camera Barcode Scanner Modal */}
      <BarcodeScannerModal
        open={scannerOpen}
        medicines={medicines}
        currencySymbol={settings.currencySymbol}
        onClose={() => setScannerOpen(false)}
        onAddMedicine={(medicineId, qty) => addToCart(medicineId, qty)}
        onPickAlternative={(med) => setAlternativeForMed(med)}
      />
    </div>
  );
}
