import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppShell } from './components/AppShell';
import { api, setAuthToken, setOnUnauthorized } from './lib/api';
import { getDaysLeft, getStockStatus } from './lib/format';
import {
  canAccessPage,
  canAddEditCustomer,
  canDeleteCustomer,
  canDeleteInventory,
  canDeleteLabTest,
  canEditInventory,
  canManagePurchases,
  canManageSuppliers,
  canManageUsers,
  canViewDashboard,
  canViewExpiryReport,
  canViewPaymentsReport,
  getDefaultPageForRole,
} from './lib/rbac';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import type {
  ActivePage,
  AuthSessionPayload,
  AuthStatusPayload,
  Customer,
  DashboardPayload,
  LabTest,
  LabTestsSummary,
  Medicine,
  PharmacySettings,
  Purchase,
  QueueOrder,
  Sale,
  StaffUser,
  Supplier,
} from './types/pharmacy';
import { AuthView } from './views/AuthView';
import { CustomersView } from './views/CustomersView';
import { DashboardView } from './views/DashboardView';
import { InventoryView } from './views/InventoryView';
import { LabTestsView } from './views/LabTestsView';
import { PointOfSaleView } from './views/PointOfSaleView';
import { PurchasesView } from './views/PurchasesView';
import { ReportsView } from './views/ReportsView';
import { SalesView } from './views/SalesView';
import { SettingsView } from './views/SettingsView';
import { SuppliersView } from './views/SuppliersView';
import { UsersView } from './views/UsersView';

const DEFAULT_SETTINGS: PharmacySettings = {
  pharmacyName: 'PharmaCare Mogadishu',
  address: 'Wadada Maka Al-Mukarama, Hodan, Muqdisho, Soomaaliya',
  phone: '+252 61 520 4890',
  email: 'info@pharmacare.so',
  currencySymbol: '$',
  taxRatePercent: 0,
  defaultLowStockThreshold: 25,
  expiryWarningDays: 90,
  counters: ['Pharmacy Counter 1 (Hodan)', 'Pharmacy Counter 2 (Hamar Weyne)', 'Express Pickup'],
  receiptFooter: 'Waad ku mahadsan tahay kalsoonidaada — PharmaCare Mogadishu.',
};

export default function App() {
  const [authStatus, setAuthStatus] = useState<AuthStatusPayload | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [authenticatedUser, setAuthenticatedUser] = useState<StaffUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const [activePage, setActivePage] = useState<ActivePage>('dashboard');
  const [dashboardRange, setDashboardRange] = useState<'week' | 'month' | 'quarter'>('month');
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [medicines, setMedicines] = useState<Medicine[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [sales, setSales] = useState<Sale[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [queue, setQueue] = useState<QueueOrder[]>([]);
  const [labTests, setLabTests] = useState<LabTest[]>([]);
  const [labSummary, setLabSummary] = useState<LabTestsSummary>({
    totalToday: 0,
    pendingToday: 0,
    readyToday: 0,
    collectedToday: 0,
    allPending: 0,
    allReady: 0,
  });
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [settings, setSettings] = useState<PharmacySettings>(DEFAULT_SETTINGS);
  const [databaseMode, setDatabaseMode] = useState<'mongodb' | 'local-store'>('local-store');
  const [loading, setLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [highlightMedicineId, setHighlightMedicineId] = useState<string | null>(null);

  const fetchAuthStatus = useCallback(async () => {
    try {
      const status = await api.getAuthStatus();
      setAuthStatus(status);
      setBootError(null);
    } catch (err) {
      setBootError(err instanceof Error ? err.message : 'Unable to reach pharmacy server.');
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    void fetchAuthStatus();
  }, [fetchAuthStatus]);

  useEffect(() => {
    setOnUnauthorized(() => {
      setAuthenticatedUser(null);
      setDashboard(null);
      setSessionMessage('Your session expired. Please sign in again.');
      void fetchAuthStatus();
    });
    return () => setOnUnauthorized(null);
  }, [fetchAuthStatus]);

  const loadAll = useCallback(
    async (range: 'week' | 'month' | 'quarter' = dashboardRange) => {
      if (!authenticatedUser) return;
      const role = authenticatedUser.role;
      try {
        const [dashRes, medRes, cusRes, supRes, saleRes, purRes, qRes, labRes, usrRes, setRes] =
          await Promise.all([
            canViewDashboard(role) ? api.getDashboard(range) : Promise.resolve(null),
            api.getMedicines(),
            canAccessPage(role, 'customers') ? api.getCustomers() : Promise.resolve([]),
            canAccessPage(role, 'suppliers') ? api.getSuppliers() : Promise.resolve([]),
            canAccessPage(role, 'sales') ? api.getSales() : Promise.resolve([]),
            canAccessPage(role, 'purchases') ? api.getPurchases() : Promise.resolve([]),
            canAccessPage(role, 'pos') ? api.getQueue() : Promise.resolve([]),
            canAccessPage(role, 'lab-tests')
              ? api.getLabTests({ date: 'all' })
              : Promise.resolve({
                  items: [],
                  summary: {
                    totalToday: 0,
                    pendingToday: 0,
                    readyToday: 0,
                    collectedToday: 0,
                    allPending: 0,
                    allReady: 0,
                  },
                }),
            canManageUsers(role) ? api.getUsers() : Promise.resolve([authenticatedUser]),
            api.getSettings(),
          ]);
        setDashboard(dashRes);
        setMedicines(medRes);
        setCustomers(cusRes);
        setSuppliers(supRes);
        setSales(saleRes);
        setPurchases(purRes);
        setQueue(qRes);
        setLabTests(labRes.items);
        setLabSummary(labRes.summary);
        setUsers(usrRes);
        setSettings({
          pharmacyName: setRes.pharmacyName,
          address: setRes.address,
          phone: setRes.phone,
          email: setRes.email,
          currencySymbol: setRes.currencySymbol,
          taxRatePercent: setRes.taxRatePercent,
          defaultLowStockThreshold: setRes.defaultLowStockThreshold,
          expiryWarningDays: setRes.expiryWarningDays,
          counters: setRes.counters,
          receiptFooter: setRes.receiptFooter,
        });
        setDatabaseMode(setRes.databaseMode);
        setBootError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach pharmacy server.';
        if (message.toLowerCase().includes('authentication required') || message.toLowerCase().includes('session')) {
          setAuthToken(null);
          setAuthenticatedUser(null);
          return;
        }
        setBootError(message);
      } finally {
        setLoading(false);
      }
    },
    [authenticatedUser, dashboardRange],
  );

  useEffect(() => {
    if (authenticatedUser) {
      setLoading(true);
      void loadAll(dashboardRange);
    }
  }, [authenticatedUser, loadAll, dashboardRange]);

  const handleAuthenticated = (session: AuthSessionPayload) => {
    setAuthToken(session.token);
    setAuthenticatedUser(session.user);
    setActivePage(getDefaultPageForRole(session.user.role));
    setSessionMessage(null);
    setBootError(null);
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setAuthenticatedUser(null);
    setDashboard(null);
    setUsers([]);
    setSessionMessage(null);
    await fetchAuthStatus();
  };

  const currentUser = authenticatedUser;
  const currentRole = currentUser?.role;
  const safeActivePage: ActivePage = canAccessPage(currentRole, activePage)
    ? activePage
    : getDefaultPageForRole(currentRole);

  const alerts = useMemo(() => {
    const items: Array<{ id: string; title: string; detail: string; kind: 'expiry' | 'low-stock' }> = [];
    for (const m of medicines) {
      const days = getDaysLeft(m.expiryDate);
      const st = getStockStatus(m);
      if (days < 0) {
        items.push({
          id: `exp-${m.id}`,
          title: `${m.name} ${m.dosage}`,
          detail: `Expired (${m.batchNumber})`,
          kind: 'expiry',
        });
      } else if (days <= settings.expiryWarningDays) {
        items.push({
          id: `exp-${m.id}`,
          title: `${m.name} ${m.dosage}`,
          detail: `Expires in ${days} days · Batch ${m.batchNumber}`,
          kind: 'expiry',
        });
      }
      if (st === 'Out of Stock' || st === 'Low Stock') {
        items.push({
          id: `stk-${m.id}`,
          title: `${m.name} ${m.dosage}`,
          detail: `${st} · ${m.stock} pcs remaining`,
          kind: 'low-stock',
        });
      }
    }
    return items.slice(0, 12);
  }, [medicines, settings.expiryWarningDays]);

  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB]">
        <div className="w-8 h-8 rounded-full border-2 border-[#2563EB] border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!authenticatedUser) {
    if (bootError && !authStatus) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] p-6">
          <div className="max-w-md w-full bg-white border border-[#E5EAF1] rounded-xl p-6 text-center space-y-3">
            <h1 className="text-base font-semibold text-slate-900">Connection Issue</h1>
            <p className="text-sm text-slate-600">{bootError}</p>
            <button
              type="button"
              onClick={() => {
                setAuthLoading(true);
                void fetchAuthStatus();
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
            >
              Retry
            </button>
          </div>
        </div>
      );
    }

    return (
      <AuthView
        status={
          authStatus ?? {
            setupRequired: false,
            pharmacyName: DEFAULT_SETTINGS.pharmacyName,
            adminEmail: 'halima@pharmacare.so',
            adminName: 'Dr. Xaliimo Warsame',
            supportPhone: DEFAULT_SETTINGS.phone,
            address: DEFAULT_SETTINGS.address,
          }
        }
        sessionMessage={sessionMessage}
        theme={theme}
        onToggleTheme={toggleTheme}
        onAuthenticated={handleAuthenticated}
        onRefreshStatus={fetchAuthStatus}
      />
    );
  }

  if (bootError && medicines.length === 0 && !dashboard) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8FB] p-6">
        <div className="max-w-md w-full bg-white border border-[#E5EAF1] rounded-xl p-6 text-center space-y-3">
          <h1 className="text-base font-semibold text-slate-900">Connection Issue</h1>
          <p className="text-sm text-slate-600">{bootError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void loadAll(dashboardRange);
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <AppShell
      activePage={safeActivePage}
      onNavigate={(page) => {
        if (!canAccessPage(currentRole, page)) return;
        setActivePage(page);
        if (page !== 'inventory') setHighlightMedicineId(null);
      }}
      pharmacyName={settings.pharmacyName}
      currencySymbol={settings.currencySymbol}
      currentUser={currentUser}
      theme={theme}
      onToggleTheme={toggleTheme}
      onLogout={() => {
        void handleLogout();
      }}
      alerts={alerts}
      onQuickSelectMedicine={(id) => setHighlightMedicineId(id)}
    >
      {safeActivePage === 'dashboard' && (
        <DashboardView
          data={dashboard}
          loading={loading}
          range={dashboardRange}
          currencySymbol={settings.currencySymbol}
          onRangeChange={setDashboardRange}
          onNavigate={setActivePage}
        />
      )}
      {safeActivePage === 'pos' && (
        <PointOfSaleView
          medicines={medicines}
          customers={customers}
          queue={queue}
          settings={settings}
          currentUser={currentUser}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'sales' && (
        <SalesView
          sales={sales}
          currencySymbol={settings.currencySymbol}
          onNavigate={setActivePage}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'lab-tests' && (
        <LabTestsView
          labTests={labTests}
          summary={labSummary}
          customers={customers}
          settings={settings}
          currencySymbol={settings.currencySymbol}
          canDelete={canDeleteLabTest(currentRole)}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'inventory' && (
        <InventoryView
          medicines={medicines}
          suppliers={suppliers}
          settings={settings}
          highlightId={highlightMedicineId}
          canEdit={canEditInventory(currentRole)}
          canDelete={canDeleteInventory(currentRole)}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'purchases' && (
        <PurchasesView
          purchases={purchases}
          suppliers={suppliers}
          medicines={medicines}
          currencySymbol={settings.currencySymbol}
          canManage={canManagePurchases(currentRole)}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'customers' && (
        <CustomersView
          customers={customers}
          sales={sales}
          currencySymbol={settings.currencySymbol}
          canEdit={canAddEditCustomer(currentRole)}
          canDelete={canDeleteCustomer(currentRole)}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'suppliers' && (
        <SuppliersView
          suppliers={suppliers}
          purchases={purchases}
          currencySymbol={settings.currencySymbol}
          canManage={canManageSuppliers(currentRole)}
          canPay={canManagePurchases(currentRole)}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'reports-sales' && (
        <ReportsView
          mode="sales"
          currencySymbol={settings.currencySymbol}
          canViewPayments={canViewPaymentsReport(currentRole)}
          canViewExpiry={canViewExpiryReport(currentRole)}
          onNavigate={setActivePage}
        />
      )}
      {safeActivePage === 'reports-payments' && (
        <ReportsView
          mode="payments"
          currencySymbol={settings.currencySymbol}
          canViewPayments={canViewPaymentsReport(currentRole)}
          canViewExpiry={canViewExpiryReport(currentRole)}
          onNavigate={setActivePage}
        />
      )}
      {safeActivePage === 'reports-expiry' && (
        <ReportsView
          mode="expiry"
          currencySymbol={settings.currencySymbol}
          canViewPayments={canViewPaymentsReport(currentRole)}
          canViewExpiry={canViewExpiryReport(currentRole)}
          onNavigate={setActivePage}
        />
      )}
      {safeActivePage === 'users' && (
        <UsersView
          users={users}
          counters={settings.counters}
          currentUserId={currentUser?.id}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
      {safeActivePage === 'settings' && (
        <SettingsView
          settings={settings}
          databaseMode={databaseMode}
          theme={theme}
          onThemeChange={setTheme}
          onDataChanged={() => loadAll(dashboardRange)}
        />
      )}
    </AppShell>
  );
}
