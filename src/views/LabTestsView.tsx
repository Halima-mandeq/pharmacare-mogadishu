import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FlaskConical,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { api } from '../lib/api';
import { downloadCsv, formatCurrency, formatDateTime, getStatusTextClass } from '../lib/format';
import type { Customer, LabTest, LabTestStatus, LabTestsSummary, PharmacySettings } from '../types/pharmacy';

interface LabTestsViewProps {
  labTests: LabTest[];
  summary: LabTestsSummary;
  customers: Customer[];
  settings: PharmacySettings;
  currencySymbol: string;
  canDelete: boolean;
  onDataChanged: () => Promise<void> | void;
}

const COMMON_TEST_TYPES = [
  'Malaria RDT',
  'Typhoid (Widal)',
  'Blood Sugar (Glucose)',
  'CBC (Complete Blood Count)',
  'Urinalysis',
  'H. Pylori',
  'Pregnancy Test (hCG)',
  'Blood Pressure Check',
  'Blood Group',
  'Hepatitis B (HBsAg)',
];

const STATUS_OPTIONS: Array<{ value: 'All' | LabTestStatus; label: string }> = [
  { value: 'All', label: 'All' },
  { value: 'Pending', label: 'Pending' },
  { value: 'Ready', label: 'Ready' },
  { value: 'Collected', label: 'Collected' },
];

function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function LabTestsView({
  labTests,
  summary,
  customers,
  settings,
  currencySymbol,
  canDelete,
  onDataChanged,
}: LabTestsViewProps) {
  const todayStr = getTodayIsoDate();

  const [dateFilterMode, setDateFilterMode] = useState<'today' | 'all' | 'custom'>('today');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [statusFilter, setStatusFilter] = useState<'All' | LabTestStatus>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [editingTest, setEditingTest] = useState<LabTest | null>(null);
  const [printingTest, setPrintingTest] = useState<LabTest | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [formSaving, setFormSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create form state
  const [patientMode, setPatientMode] = useState<'walkin' | 'customer'>('walkin');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [patientName, setPatientName] = useState('');
  const [phone, setPhone] = useState('');
  const [testType, setTestType] = useState('');
  const [sampleDate, setSampleDate] = useState(todayStr);
  const [fee, setFee] = useState('5');
  const [initialStatus, setInitialStatus] = useState<LabTestStatus>('Pending');
  const [initialResult, setInitialResult] = useState('');
  const [notes, setNotes] = useState('');

  // Edit/Result modal state
  const [editStatus, setEditStatus] = useState<LabTestStatus>('Ready');
  const [editResult, setEditResult] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editFee, setEditFee] = useState('0');

  const olderPendingCount = Math.max(0, summary.allPending - summary.pendingToday);

  const filteredTests = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return labTests
      .filter((t) => {
        if (dateFilterMode === 'today' && t.sampleDate !== todayStr) return false;
        if (dateFilterMode === 'custom' && selectedDate && t.sampleDate !== selectedDate) return false;
        if (statusFilter !== 'All' && t.status !== statusFilter) return false;
        if (q) {
          const hay = `${t.testNumber} ${t.patientName} ${t.patientId} ${t.phone} ${t.testType} ${t.resultSummary}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [labTests, dateFilterMode, selectedDate, statusFilter, searchQuery, todayStr]);

  const resetCreateForm = () => {
    setPatientMode('walkin');
    setSelectedCustomerId('');
    setPatientName('');
    setPhone('');
    setTestType('');
    setSampleDate(todayStr);
    setFee('5');
    setInitialStatus('Pending');
    setInitialResult('');
    setNotes('');
    setErrorMsg(null);
  };

  const openCreateModal = () => {
    resetCreateForm();
    setCreateOpen(true);
  };

  const openEditModal = (test: LabTest) => {
    setEditingTest(test);
    setEditStatus(test.status === 'Pending' ? 'Ready' : test.status);
    setEditResult(test.resultSummary);
    setEditNotes(test.notes);
    setEditFee(String(test.fee));
    setErrorMsg(null);
  };

  const handleCreateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const linkedCustomer =
      patientMode === 'customer' ? customers.find((c) => c.id === selectedCustomerId) : undefined;
    const resolvedName = linkedCustomer ? linkedCustomer.name : patientName.trim();
    if (!resolvedName) {
      setErrorMsg('Please enter or select a patient name.');
      return;
    }
    if (!testType.trim()) {
      setErrorMsg('Please enter the test type.');
      return;
    }

    setFormSaving(true);
    try {
      await api.createLabTest({
        customerId: linkedCustomer?.id ?? '',
        patientName: resolvedName,
        phone: phone.trim() || linkedCustomer?.phone || '',
        testType: testType.trim(),
        sampleDate: sampleDate || todayStr,
        status: initialStatus,
        resultSummary: initialResult.trim(),
        notes: notes.trim(),
        fee: Math.max(0, Number(fee) || 0),
      });
      setCreateOpen(false);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register lab test.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleEditSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingTest) return;
    setErrorMsg(null);
    setFormSaving(true);
    try {
      await api.updateLabTest(editingTest.id, {
        status: editStatus,
        resultSummary: editResult.trim(),
        notes: editNotes.trim(),
        fee: Math.max(0, Number(editFee) || 0),
      });
      setEditingTest(null);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update lab test.');
    } finally {
      setFormSaving(false);
    }
  };

  const handleQuickStatus = async (test: LabTest, nextStatus: LabTestStatus) => {
    setBusyId(test.id);
    setErrorMsg(null);
    try {
      await api.updateLabTest(test.id, { status: nextStatus });
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (test: LabTest) => {
    setBusyId(test.id);
    setErrorMsg(null);
    try {
      await api.deleteLabTest(test.id);
      await onDataChanged();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete record.');
    } finally {
      setBusyId(null);
    }
  };

  const handleExportCsv = () => {
    downloadCsv(
      `lab-tests-${dateFilterMode === 'today' ? todayStr : dateFilterMode === 'custom' ? selectedDate : 'all'}.csv`,
      ['Test #', 'Patient', 'Patient ID', 'Phone', 'Test Type', 'Sample Date', 'Status', 'Result', 'Fee', 'Recorded By'],
      filteredTests.map((t) => [
        t.testNumber,
        t.patientName,
        t.patientId || '-',
        t.phone || '-',
        t.testType,
        t.sampleDate,
        t.status,
        t.resultSummary || '-',
        t.fee.toFixed(2),
        t.recordedBy || '-',
      ]),
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900">
            Lab Tests (Baaritaanno)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Daily test registrations, pending lab results, and ready reports for patient pickup.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-9 px-3.5 rounded-lg border border-[#E5EAF1] bg-white text-slate-700 hover:bg-slate-50 text-xs font-medium inline-flex items-center gap-2 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Register Test
          </button>
        </div>
      </div>

      {/* Global inline error banner */}
      {errorMsg && !createOpen && !editingTest && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="p-0.5 hover:opacity-75">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Today's KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => {
            setDateFilterMode('today');
            setStatusFilter('All');
          }}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Today&apos;s Tests</span>
            <FlaskConical className="w-4 h-4 text-slate-400" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-slate-900 tabular-nums">{summary.totalToday}</p>
          <p className="mt-1.5 text-xs text-slate-500">Recorded on {todayStr}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilterMode('today');
            setStatusFilter('Pending');
          }}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Pending Results</span>
            <Clock className="w-4 h-4 text-[#B45309]" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#B45309] tabular-nums">{summary.pendingToday}</p>
          <p className="mt-1.5 text-xs text-slate-500">
            {olderPendingCount > 0
              ? `Wali aan soo bixin · +${olderPendingCount} older`
              : 'Wali jawaabtu ma soo bixin'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilterMode('today');
            setStatusFilter('Ready');
          }}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Results Ready</span>
            <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#15803D] tabular-nums">{summary.readyToday}</p>
          <p className="mt-1.5 text-xs text-slate-500">
            {summary.allReady > summary.readyToday
              ? `Natiijo diyaar ah · ${summary.allReady} total ready`
              : 'Natiijooyin diyaar u ah bukaanka'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilterMode('today');
            setStatusFilter('Collected');
          }}
          className="text-left bg-white border border-[#E5EAF1] rounded-xl p-5 hover:border-slate-300 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Collected</span>
            <ClipboardCheck className="w-4 h-4 text-[#2563EB]" />
          </div>
          <p className="mt-3 text-3xl font-semibold text-[#2563EB] tabular-nums">{summary.collectedToday}</p>
          <p className="mt-1.5 text-xs text-slate-500">Picked up by patients today</p>
        </button>
      </div>

      {/* Filter Toolbar & Table */}
      <div className="bg-white border border-[#E5EAF1] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#E5EAF1] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Date & Status controls */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setDateFilterMode('today');
                  setSelectedDate(todayStr);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  dateFilterMode === 'today' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDateFilterMode('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  dateFilterMode === 'all' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Dates
              </button>
            </div>

            <input
              type="date"
              value={selectedDate}
              aria-label="Filter by sample date"
              onChange={(e) => {
                setSelectedDate(e.target.value);
                setDateFilterMode(e.target.value === todayStr ? 'today' : 'custom');
              }}
              className="h-8 px-2.5 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-700 focus:border-[#2563EB] focus:outline-none"
            />

            <div className="flex items-center gap-1 border-l border-[#E5EAF1] pl-3">
              {STATUS_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                      active
                        ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Search */}
          <div className="relative w-full lg:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search patient, test #, phone..."
              className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-[#E5EAF1] bg-[#F8FAFC] text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:outline-none"
            />
          </div>
        </div>

        {/* Helpful reminder when older pending tests exist */}
        {dateFilterMode === 'today' && olderPendingCount > 0 && (
          <div className="px-4 py-2.5 bg-[#FFFBEB] border-b border-[#E5EAF1] flex flex-wrap items-center justify-between gap-2 text-xs text-[#B45309]">
            <span>
              {olderPendingCount} older lab {olderPendingCount === 1 ? 'test is' : 'tests are'} still pending results from earlier days.
            </span>
            <button
              type="button"
              onClick={() => {
                setDateFilterMode('all');
                setStatusFilter('Pending');
              }}
              className="font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Show all {summary.allPending} pending
            </button>
          </div>
        )}

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#FAFCFF] border-b border-[#E5EAF1] text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-4">Test #</th>
                <th className="py-3 px-4">Patient</th>
                <th className="py-3 px-4">Test Type</th>
                <th className="py-3 px-4">Date &amp; Time</th>
                <th className="py-3 px-4">Result</th>
                <th className="py-3 px-4 text-right">Fee</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9] text-sm">
              {filteredTests.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center text-sm text-slate-500">
                    No lab tests match the current filter.
                  </td>
                </tr>
              ) : (
                filteredTests.map((t) => {
                  const isBusy = busyId === t.id;
                  return (
                    <tr key={t.id} className="hover:bg-[#FAFCFF] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                        {t.testNumber}
                      </td>
                      <td className="py-3.5 px-4 min-w-[180px]">
                        <div className="font-medium text-slate-900 text-xs">{t.patientName}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          {t.patientId ? `${t.patientId} · ` : ''}
                          {t.phone || 'No phone'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-800 whitespace-nowrap">{t.testType}</td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                        <div>{t.sampleDate}</div>
                        <div className="text-[11px] text-slate-400">{formatDateTime(t.createdAt).split(',')[1]?.trim() || ''}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-[240px]">
                        {t.resultSummary ? (
                          <span className="line-clamp-2">{t.resultSummary}</span>
                        ) : (
                          <span className="text-slate-400 italic">Awaiting result</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                        {formatCurrency(t.fee, currencySymbol)}
                      </td>
                      <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                        <span className={getStatusTextClass(t.status)}>{t.status}</span>
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {t.status === 'Pending' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditModal(t)}
                              className="text-xs font-semibold text-[#15803D] hover:underline disabled:opacity-50"
                            >
                              Enter Result
                            </button>
                          )}
                          {t.status === 'Ready' && (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleQuickStatus(t, 'Collected')}
                                className="text-xs font-semibold text-[#2563EB] hover:underline disabled:opacity-50"
                              >
                                Mark Collected
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openEditModal(t)}
                                className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-50"
                              >
                                Edit
                              </button>
                            </>
                          )}
                          {t.status === 'Collected' && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditModal(t)}
                              className="text-xs font-medium text-slate-600 hover:text-slate-900 hover:underline disabled:opacity-50"
                            >
                              View / Edit
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setPrintingTest(t)}
                            title={`Print lab slip for ${t.testNumber}`}
                            aria-label={`Print ${t.testNumber}`}
                            className="p-1 text-slate-400 hover:text-[#2563EB] transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handleDelete(t)}
                              aria-label={`Delete ${t.testNumber}`}
                              className="p-1 text-slate-400 hover:text-[#DC2626] transition-colors disabled:opacity-50"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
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

        <div className="px-4 py-3 border-t border-[#E5EAF1] bg-[#FAFCFF] flex items-center justify-between text-xs text-slate-500">
          <span className="tabular-nums">Showing {filteredTests.length} record{filteredTests.length === 1 ? '' : 's'}</span>
          <span className="tabular-nums">
            Total fees shown:{' '}
            <strong className="text-slate-900">
              {formatCurrency(
                filteredTests.reduce((acc, t) => acc + t.fee, 0),
                currencySymbol,
              )}
            </strong>
          </span>
        </div>
      </div>

      {/* Register Lab Test Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/45" onClick={() => setCreateOpen(false)} />
          <div className="relative bg-white border border-[#E5EAF1] rounded-xl shadow-xl max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between">
              <h2 className="text-base font-semibold text-slate-900">Register Lab Test (Diiwaangeli Baaritaan)</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreateSubmit(e)} className="p-5 space-y-4">
              {errorMsg && (
                <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-lg px-3 py-2 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              {/* Patient Type Toggle */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPatientMode('walkin')}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    patientMode === 'walkin'
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                      : 'border-[#E5EAF1] text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Walk-in Patient
                </button>
                <button
                  type="button"
                  onClick={() => setPatientMode('customer')}
                  className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-colors ${
                    patientMode === 'customer'
                      ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                      : 'border-[#E5EAF1] text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Existing Customer
                </button>
              </div>

              {patientMode === 'customer' ? (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Select Customer</label>
                  <select
                    required
                    value={selectedCustomerId}
                    onChange={(e) => {
                      setSelectedCustomerId(e.target.value);
                      const c = customers.find((item) => item.id === e.target.value);
                      if (c) setPhone(c.phone);
                    }}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="">Choose a patient...</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.patientId})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Patient Name</label>
                    <input
                      type="text"
                      required
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="e.g. Axmed Cali Nuur"
                      className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                    <input
                      type="text"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+252 61 ..."
                      className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Test Type (Nooca Baaritaanka)</label>
                <input
                  type="text"
                  required
                  list="lab-test-types"
                  value={testType}
                  onChange={(e) => setTestType(e.target.value)}
                  placeholder="Select or type test name..."
                  className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
                <datalist id="lab-test-types">
                  {COMMON_TEST_TYPES.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Sample Date</label>
                  <input
                    type="date"
                    required
                    value={sampleDate}
                    onChange={(e) => setSampleDate(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fee ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={fee}
                    onChange={(e) => setFee(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Initial Status</label>
                  <select
                    value={initialStatus}
                    onChange={(e) => setInitialStatus(e.target.value as LabTestStatus)}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  >
                    <option value="Pending">Pending</option>
                    <option value="Ready">Ready</option>
                    <option value="Collected">Collected</option>
                  </select>
                </div>
              </div>

              {(initialStatus === 'Ready' || initialStatus === 'Collected') && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Result Summary</label>
                  <textarea
                    rows={2}
                    value={initialResult}
                    onChange={(e) => setInitialResult(e.target.value)}
                    placeholder="Enter lab result summary..."
                    className="w-full p-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Notes (Optional)</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Symptoms, fasting note, or instructions..."
                  className="w-full p-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="h-9 px-4 rounded-lg border border-[#E5EAF1] text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {formSaving ? 'Saving...' : 'Save Lab Test'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Result & Status Modal */}
      {editingTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/45" onClick={() => setEditingTest(null)} />
          <div className="relative bg-white border border-[#E5EAF1] rounded-xl shadow-xl max-w-md w-full">
            <div className="px-5 py-4 border-b border-[#E5EAF1] flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Update Result ({editingTest.testNumber})</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {editingTest.patientName} · {editingTest.testType}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingTest(null)}
                className="p-1 rounded-md text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleEditSubmit(e)} className="p-5 space-y-4">
              {errorMsg && (
                <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] rounded-lg px-3 py-2 text-xs font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Result Status</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Pending', 'Ready', 'Collected'] as LabTestStatus[]).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditStatus(st)}
                      className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                        editStatus === st
                          ? st === 'Ready'
                            ? 'border-[#15803D] bg-[#ECFDF5] text-[#15803D]'
                            : st === 'Collected'
                              ? 'border-[#2563EB] bg-[#EFF6FF] text-[#2563EB]'
                              : 'border-[#B45309] bg-[#FFFBEB] text-[#B45309]'
                          : 'border-[#E5EAF1] text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Result Summary (Natiijada Baaritaanka)
                </label>
                <textarea
                  rows={3}
                  value={editResult}
                  onChange={(e) => setEditResult(e.target.value)}
                  placeholder="e.g. Negative, or Hb: 12.8 g/dL (Normal)"
                  className="w-full p-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Optional clinical note..."
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fee ({currencySymbol})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={editFee}
                    onChange={(e) => setEditFee(e.target.value)}
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[#E5EAF1] bg-white text-slate-900 tabular-nums focus:border-[#2563EB] focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const current = editingTest;
                    setEditingTest(null);
                    setPrintingTest(current);
                  }}
                  className="h-9 px-3 rounded-lg border border-[#E5EAF1] text-xs font-medium text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Slip
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingTest(null)}
                    className="h-9 px-4 rounded-lg border border-[#E5EAF1] text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={formSaving}
                    className="h-9 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {formSaving ? 'Saving...' : 'Update Result'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Lab Result Slip Modal */}
      {printingTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/50 print-hidden" onClick={() => setPrintingTest(null)} />
          <div className="relative bg-white border border-[#E5EAF1] rounded-xl shadow-xl max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            {/* Modal toolbar (hidden when printing) */}
            <div className="px-5 py-3.5 border-b border-[#E5EAF1] flex items-center justify-between print-hidden">
              <div className="text-sm font-semibold text-slate-900">
                Lab Result Slip · <span className="font-mono">{printingTest.testNumber}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="h-8 px-3.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print Slip
                </button>
                <button
                  type="button"
                  onClick={() => setPrintingTest(null)}
                  className="p-1.5 rounded-md text-slate-400 hover:text-slate-700"
                  aria-label="Close print preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Printable paper sheet */}
            <div className="printable-lab-slip p-8 bg-white text-slate-900 space-y-6">
              {/* Letterhead */}
              <div className="flex items-start justify-between gap-4 border-b border-[#E5EAF1] pb-5">
                <div>
                  <h2 className="font-display text-xl font-bold tracking-tight text-slate-900">
                    {settings.pharmacyName}
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">{settings.address}</p>
                  <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                    {settings.phone} · {settings.email}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Laboratory Report
                  </p>
                  <p className="font-mono text-sm font-bold text-slate-900 mt-1 tabular-nums">
                    {printingTest.testNumber}
                  </p>
                  <p className={`text-xs mt-1 ${getStatusTextClass(printingTest.status)}`}>
                    {printingTest.status === 'Pending'
                      ? 'Pending (Wali Ma Soo Bixin)'
                      : printingTest.status === 'Ready'
                        ? 'Ready (Diyaar)'
                        : 'Collected (La Qaatay)'}
                  </p>
                </div>
              </div>

              {/* Patient & Test Metadata */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Patient Information
                  </p>
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-900">{printingTest.patientName}</p>
                    <p className="text-slate-600 tabular-nums">
                      Patient ID: <span className="font-mono font-medium text-slate-900">{printingTest.patientId || 'Walk-in'}</span>
                    </p>
                    <p className="text-slate-600 tabular-nums">
                      Phone: <span className="font-medium text-slate-900">{printingTest.phone || '—'}</span>
                    </p>
                  </div>
                </div>
                <div className="space-y-2 sm:text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Test Details
                  </p>
                  <div className="space-y-1">
                    <p className="text-slate-600">
                      Sample Date: <span className="font-medium text-slate-900 tabular-nums">{printingTest.sampleDate}</span>
                    </p>
                    <p className="text-slate-600">
                      Recorded: <span className="font-medium text-slate-900 tabular-nums">{formatDateTime(printingTest.createdAt)}</span>
                    </p>
                    <p className="text-slate-600">
                      Test Fee: <span className="font-semibold text-slate-900 tabular-nums">{formatCurrency(printingTest.fee, currencySymbol)}</span>
                    </p>
                  </div>
                </div>
              </div>

              {/* Investigation & Result Box */}
              <div className="border border-[#E5EAF1] rounded-lg overflow-hidden">
                <div className="px-4 py-2.5 bg-[#FAFCFF] border-b border-[#E5EAF1] flex items-center justify-between text-xs font-semibold text-slate-700">
                  <span>Investigation / Test Type</span>
                  <span>Result</span>
                </div>
                <div className="p-4 space-y-3">
                  <p className="text-sm font-semibold text-slate-900">{printingTest.testType}</p>
                  <div className="border-t border-[#F1F5F9] pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                      Result Summary (Natiijada Baaritaanka)
                    </p>
                    {printingTest.resultSummary ? (
                      <p className="text-sm font-medium text-slate-900 whitespace-pre-wrap leading-relaxed">
                        {printingTest.resultSummary}
                      </p>
                    ) : (
                      <p className="text-sm italic text-slate-500">
                        Result pending — wali natiijadu ma soo bixin.
                      </p>
                    )}
                  </div>
                  {printingTest.notes && (
                    <div className="border-t border-[#F1F5F9] pt-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Clinical Notes
                      </p>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap">{printingTest.notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Signatures & Footer */}
              <div className="pt-6 grid grid-cols-2 gap-8 text-xs">
                <div>
                  <div className="border-b border-slate-300 h-10 mb-1.5" />
                  <p className="font-medium text-slate-900">{printingTest.recordedBy || 'Laboratory Staff'}</p>
                  <p className="text-[11px] text-slate-500">Recorded / Verified By</p>
                </div>
                <div className="text-right">
                  <div className="border-b border-slate-300 h-10 mb-1.5" />
                  <p className="font-medium text-slate-900 tabular-nums">
                    {printingTest.completedAt ? formatDateTime(printingTest.completedAt) : formatDateTime(new Date().toISOString())}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {printingTest.completedAt ? 'Result Completed At' : 'Printed At'}
                  </p>
                </div>
              </div>

              <div className="border-t border-[#E5EAF1] pt-3 text-center text-[11px] text-slate-500">
                {settings.receiptFooter}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
