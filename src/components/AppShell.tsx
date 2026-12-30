import {
  BarChart3,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  CreditCard,
  FlaskConical,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Package,
  Receipt,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Truck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../lib/api';
import { formatCurrency, getInitials } from '../lib/format';
import type { ThemeMode } from '../lib/theme';
import {
  canAccessPage,
  canManageSettings,
  getAccessTierLabel,
  getDefaultPageForRole,
} from '../lib/rbac';
import type { ActivePage, SearchResultsPayload, StaffUser } from '../types/pharmacy';

interface AlertItem {
  id: string;
  title: string;
  detail: string;
  kind: 'expiry' | 'low-stock';
}

interface AppShellProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
  pharmacyName: string;
  currencySymbol: string;
  currentUser: StaffUser | null;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  alerts: AlertItem[];
  onQuickSelectMedicine?: (medicineId: string) => void;
  children: ReactNode;
}

const PAGE_TITLES: Record<ActivePage, string> = {
  dashboard: 'Dashboard',
  pos: 'Point of Sale',
  sales: 'Sales & Invoices',
  'lab-tests': 'Lab Tests',
  inventory: 'Inventory',
  purchases: 'Purchases',
  customers: 'Customers',
  suppliers: 'Suppliers',
  'reports-sales': 'Reports / Sales Report',
  'reports-payments': 'Reports / Payments Report',
  'reports-expiry': 'Reports / Expiry Audit',
  users: 'User Management',
  settings: 'Settings',
};

export function AppShell({
  activePage,
  onNavigate,
  pharmacyName,
  currencySymbol,
  currentUser,
  theme,
  onToggleTheme,
  onLogout,
  alerts,
  onQuickSelectMedicine,
  children,
}: AppShellProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [reportsExpanded, setReportsExpanded] = useState(
    activePage === 'reports-sales' || activePage === 'reports-payments' || activePage === 'reports-expiry',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchResultsPayload | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (
      activePage === 'reports-sales' ||
      activePage === 'reports-payments' ||
      activePage === 'reports-expiry'
    ) {
      setReportsExpanded(true);
    }
  }, [activePage]);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await api.search(trimmed);
        setSearchResults(res);
      } catch {
        setSearchResults(null);
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (alertsRef.current && !alertsRef.current.contains(target)) setAlertsOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const role = currentUser?.role;
  const accessTier = getAccessTierLabel(role);
  const canSeeSalesReport = canAccessPage(role, 'reports-sales');
  const canSeePaymentsReport = canAccessPage(role, 'reports-payments');
  const canSeeExpiryReport = canAccessPage(role, 'reports-expiry');
  const canSeeAnyReport = canSeeSalesReport || canSeePaymentsReport || canSeeExpiryReport;
  const canSeeUsers = canAccessPage(role, 'users');
  const canSeeSettings = canManageSettings(role);
  const defaultPage = getDefaultPageForRole(role);

  const navItems: Array<{ id: ActivePage; label: string; icon: typeof LayoutDashboard }> = (
    [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'pos', label: 'Point of Sale', icon: ShoppingBag },
      { id: 'sales', label: 'Sales', icon: Receipt },
      { id: 'lab-tests', label: 'Lab Tests', icon: FlaskConical },
      { id: 'inventory', label: 'Inventory', icon: Package },
      { id: 'purchases', label: 'Purchases', icon: ShoppingCart },
      { id: 'customers', label: 'Customers', icon: Users },
      { id: 'suppliers', label: 'Suppliers', icon: Truck },
    ] as Array<{ id: ActivePage; label: string; icon: typeof LayoutDashboard }>
  ).filter((item) => canAccessPage(role, item.id));

  const handleNavClick = (page: ActivePage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const hasSearchHits =
    searchResults &&
    ((searchResults.medicines.length > 0 && canAccessPage(role, 'inventory')) ||
      (searchResults.invoices.length > 0 && canAccessPage(role, 'sales')) ||
      (searchResults.customers.length > 0 && canAccessPage(role, 'customers')));

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E5EAF1]">
      {/* Brand mark */}
      <div className="h-16 flex items-center gap-3 px-5 border-b border-[#E5EAF1] shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick(defaultPage)}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <span className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center shrink-0">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" aria-hidden="true">
              <path d="M12 5V19M5 12H19" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
            </svg>
          </span>
          {!sidebarCollapsed && (
            <span className="font-display font-bold text-[17px] tracking-tight text-slate-900 truncate whitespace-nowrap">
              PharmaCare
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="ml-auto p-1 rounded-md text-slate-400 hover:text-slate-700 lg:hidden"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5" aria-label="Primary">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              title={sidebarCollapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
              }`}
            >
              <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#2563EB]' : 'text-slate-400'}`} />
              {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}

        {/* Reports group */}
        {canSeeAnyReport && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => {
                if (sidebarCollapsed) {
                  handleNavClick(
                    canSeeSalesReport
                      ? 'reports-sales'
                      : canSeeExpiryReport
                        ? 'reports-expiry'
                        : 'reports-payments',
                  );
                } else {
                  setReportsExpanded((prev) => !prev);
                }
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                activePage === 'reports-sales' ||
                activePage === 'reports-payments' ||
                activePage === 'reports-expiry'
                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                  : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
              }`}
            >
              <BarChart3
                className={`w-[18px] h-[18px] shrink-0 ${
                  activePage === 'reports-sales' ||
                  activePage === 'reports-payments' ||
                  activePage === 'reports-expiry'
                    ? 'text-[#2563EB]'
                    : 'text-slate-400'
                }`}
              />
              {!sidebarCollapsed && (
                <>
                  <span className="truncate flex-1 text-left">Reports</span>
                  {reportsExpanded ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </>
              )}
            </button>
            {!sidebarCollapsed && reportsExpanded && (
              <div className="mt-0.5 ml-8 space-y-0.5">
                {canSeeSalesReport && (
                  <button
                    type="button"
                    onClick={() => handleNavClick('reports-sales')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap ${
                      activePage === 'reports-sales'
                        ? 'text-[#2563EB] font-semibold bg-[#EFF6FF]/60'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    Sales Report
                  </button>
                )}
                {canSeePaymentsReport && (
                  <button
                    type="button"
                    onClick={() => handleNavClick('reports-payments')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap flex items-center gap-2 ${
                      activePage === 'reports-payments'
                        ? 'text-[#2563EB] font-semibold bg-[#EFF6FF]/60'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <CreditCard className="w-3.5 h-3.5 opacity-70" />
                    Payments Report
                  </button>
                )}
                {canSeeExpiryReport && (
                  <button
                    type="button"
                    onClick={() => handleNavClick('reports-expiry')}
                    className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors whitespace-nowrap flex items-center gap-2 ${
                      activePage === 'reports-expiry'
                        ? 'text-[#2563EB] font-semibold bg-[#EFF6FF]/60'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                    }`}
                  >
                    <CalendarClock className="w-3.5 h-3.5 opacity-70" />
                    Expiry Audit
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {(canSeeUsers || canSeeSettings) && (
          <div className="pt-3 mt-3 border-t border-[#E5EAF1] space-y-0.5">
            {canSeeUsers && (
              <button
                type="button"
                onClick={() => handleNavClick('users')}
                title={sidebarCollapsed ? 'User Management' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                  activePage === 'users'
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <UserCog
                  className={`w-[18px] h-[18px] shrink-0 ${activePage === 'users' ? 'text-[#2563EB]' : 'text-slate-400'}`}
                />
                {!sidebarCollapsed && <span className="truncate">User Management</span>}
              </button>
            )}
            {canSeeSettings && (
              <button
                type="button"
                onClick={() => handleNavClick('settings')}
                title={sidebarCollapsed ? 'Settings' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-colors whitespace-nowrap ${
                  activePage === 'settings'
                    ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900 font-medium'
                }`}
              >
                <Settings
                  className={`w-[18px] h-[18px] shrink-0 ${
                    activePage === 'settings' ? 'text-[#2563EB]' : 'text-slate-400'
                  }`}
                />
                {!sidebarCollapsed && <span className="truncate">Settings</span>}
              </button>
            )}
          </div>
        )}
      </nav>

      {/* Quiet pharmacy footer card */}
      {!sidebarCollapsed ? (
        <div className="p-4 border-t border-[#E5EAF1] space-y-2.5">
          <div>
            <p className="text-xs font-semibold text-slate-900 truncate">{pharmacyName}</p>
            <p className="text-[12px] text-slate-500 mt-0.5 truncate">
              {currentUser?.counter ?? 'Pharmacy Counter 1 (Hodan)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>Sign Out</span>
          </button>
        </div>
      ) : (
        <div className="p-3 border-t border-[#E5EAF1] flex justify-center">
          <button
            type="button"
            onClick={onLogout}
            title="Sign Out"
            aria-label="Sign Out"
            className="p-2 rounded-lg text-slate-500 hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8FB] text-[#0F172A]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-200 ${
          sidebarCollapsed ? 'w-[72px]' : 'w-[244px]'
        } sticky top-0 h-screen`}
      >
        {sidebarContent}
      </aside>

      {/* Mobile sidebar drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-[260px] max-w-[85vw] h-full">{sidebarContent}</div>
        </div>
      )}

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top bar */}
        <header className="h-16 bg-white border-b border-[#E5EAF1] sticky top-0 z-30 flex items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (window.innerWidth < 1024) setMobileOpen(true);
                else setSidebarCollapsed((c) => !c);
              }}
              aria-label="Toggle sidebar"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0"
            >
              <Menu className="w-[18px] h-[18px]" />
            </button>
            <span className="hidden md:block text-sm text-slate-500 truncate whitespace-nowrap">
              {PAGE_TITLES[activePage]}
            </span>
          </div>

          {/* Search bar */}
          <div ref={searchRef} className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search medicine, invoice, customer..."
              className="w-full h-9 pl-9 pr-3 text-sm bg-[#F6F8FB] border border-[#E5EAF1] rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#2563EB] focus:outline-none transition-colors"
            />
            {searchOpen && searchQuery.trim().length > 0 && (
              <div className="absolute top-11 left-0 right-0 bg-white border border-[#E5EAF1] rounded-xl shadow-lg p-2 z-40 max-h-80 overflow-y-auto">
                {!hasSearchHits ? (
                  <p className="px-3 py-4 text-xs text-slate-500 text-center">No matching records found.</p>
                ) : (
                  <div className="space-y-2">
                    {searchResults.medicines.length > 0 && canAccessPage(role, 'inventory') && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400">Medicines</p>
                        {searchResults.medicines.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              onQuickSelectMedicine?.(m.id);
                              onNavigate('inventory');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 text-xs"
                          >
                            <span className="font-medium text-slate-900 truncate">
                              {m.name} {m.dosage}
                            </span>
                            <span className="text-slate-500 tabular-nums shrink-0 ml-2">
                              {m.stock} pcs · {formatCurrency(m.price, currencySymbol)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.invoices.length > 0 && canAccessPage(role, 'sales') && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400">Invoices</p>
                        {searchResults.invoices.map((inv) => (
                          <button
                            key={inv.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              onNavigate('sales');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 text-xs"
                          >
                            <span className="font-mono font-medium text-slate-900">{inv.invoiceNumber}</span>
                            <span className="text-slate-500 truncate ml-2">
                              {inv.customerName} · {formatCurrency(inv.total, currencySymbol)}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {searchResults.customers.length > 0 && canAccessPage(role, 'customers') && (
                      <div>
                        <p className="px-2 py-1 text-[11px] font-semibold text-slate-400">Customers</p>
                        {searchResults.customers.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setSearchQuery('');
                              onNavigate('customers');
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left hover:bg-slate-50 text-xs"
                          >
                            <span className="font-medium text-slate-900">{c.name}</span>
                            <span className="text-slate-500 tabular-nums">{c.patientId}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right controls */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px] text-[#FBBF24]" />
              ) : (
                <Moon className="w-[18px] h-[18px]" />
              )}
            </button>
            <div ref={alertsRef} className="relative">
              <button
                type="button"
                onClick={() => setAlertsOpen((o) => !o)}
                aria-label="Stock and expiry alerts"
                className="relative w-9 h-9 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <Bell className="w-[18px] h-[18px]" />
                {alerts.length > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#DC2626] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {alerts.length > 9 ? '9+' : alerts.length}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute right-0 top-11 w-80 max-w-[90vw] bg-white border border-[#E5EAF1] rounded-xl shadow-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E5EAF1]">
                    <span className="text-xs font-semibold text-slate-900">Alerts ({alerts.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        setAlertsOpen(false);
                        onNavigate('inventory');
                      }}
                      className="text-xs font-medium text-[#2563EB] hover:underline"
                    >
                      Open Inventory
                    </button>
                  </div>
                  {alerts.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">No active stock or expiry alerts.</p>
                  ) : (
                    <div className="space-y-2 max-h-72 overflow-y-auto">
                      {alerts.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => {
                            setAlertsOpen(false);
                            onNavigate('inventory');
                          }}
                          className="w-full text-left p-2 rounded-lg hover:bg-slate-50 transition-colors"
                        >
                          <p className="text-xs font-medium text-slate-900 truncate">{a.title}</p>
                          <p
                            className={`text-[11px] mt-0.5 ${
                              a.kind === 'expiry' ? 'text-[#DC2626]' : 'text-[#B45309]'
                            }`}
                          >
                            {a.detail}
                          </p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((o) => !o)}
                className="flex items-center gap-2.5 pl-2 pr-2 py-1 rounded-lg hover:bg-slate-50 transition-colors"
              >
                <span className="w-8 h-8 rounded-full bg-[#EFF6FF] text-[#2563EB] text-xs font-semibold flex items-center justify-center shrink-0">
                  {getInitials(currentUser?.name ?? 'Admin')}
                </span>
                <span className="hidden sm:flex flex-col text-left leading-tight">
                  <span className="text-xs font-semibold text-slate-900 whitespace-nowrap">
                    {currentUser?.name ?? 'Admin'}
                  </span>
                  <span className="text-[11px] whitespace-nowrap">
                    <span className={accessTier === 'Admin' ? 'text-[#2563EB] font-medium' : 'text-slate-600 font-medium'}>
                      {accessTier}
                    </span>
                    <span className="text-slate-400"> · {currentUser?.role ?? 'Staff'}</span>
                  </span>
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block shrink-0" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 top-11 w-64 bg-white border border-[#E5EAF1] rounded-xl shadow-lg p-2 z-40">
                  <div className="px-2.5 py-2">
                    <p className="text-xs font-semibold text-slate-900 truncate">{currentUser?.name ?? 'User'}</p>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5">{currentUser?.email ?? ''}</p>
                    <p className="text-[11px] mt-1.5">
                      <span className={accessTier === 'Admin' ? 'text-[#2563EB] font-semibold' : 'text-slate-700 font-semibold'}>
                        {accessTier} Access
                      </span>
                      <span className="text-slate-400"> · {currentUser?.role ?? 'Staff'}</span>
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 truncate">{currentUser?.counter ?? ''}</p>
                  </div>
                  <div className="border-t border-[#E5EAF1] mt-1.5 pt-1.5 space-y-0.5">
                    {canSeeSettings && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onNavigate('settings');
                        }}
                        className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-slate-700 hover:bg-slate-50"
                      >
                        Pharmacy Settings
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        onLogout();
                      }}
                      className="w-full flex items-center gap-2 text-left px-2.5 py-2 rounded-lg text-xs font-medium text-[#DC2626] hover:bg-[#FEF2F2]"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main page content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
