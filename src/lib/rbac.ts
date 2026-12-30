import type { ActivePage, UserRole } from '../types/pharmacy';

export function isAdminRole(role?: UserRole | null): boolean {
  return role === 'Super Admin';
}

export function getAccessTierLabel(role?: UserRole | null): 'Admin' | 'User' {
  return role === 'Super Admin' ? 'Admin' : 'User';
}

export function getDefaultPageForRole(role?: UserRole | null): ActivePage {
  switch (role) {
    case 'Super Admin':
    case 'Pharmacist':
      return 'dashboard';
    case 'Cashier':
      return 'pos';
    case 'Inventory Manager':
      return 'inventory';
    default:
      return 'pos';
  }
}

export const ROLE_PAGES: Record<UserRole, ActivePage[]> = {
  'Super Admin': [
    'dashboard',
    'pos',
    'sales',
    'lab-tests',
    'inventory',
    'purchases',
    'customers',
    'suppliers',
    'reports-sales',
    'reports-payments',
    'reports-expiry',
    'users',
    'settings',
  ],
  Pharmacist: [
    'dashboard',
    'pos',
    'sales',
    'lab-tests',
    'inventory',
    'purchases',
    'customers',
    'suppliers',
    'reports-sales',
    'reports-expiry',
  ],
  Cashier: ['pos', 'sales', 'lab-tests', 'inventory', 'customers'],
  'Inventory Manager': ['dashboard', 'inventory', 'purchases', 'suppliers', 'reports-sales', 'reports-expiry'],
};

export function canAccessPage(role: UserRole | undefined | null, page: ActivePage): boolean {
  if (!role) return false;
  return ROLE_PAGES[role]?.includes(page) ?? false;
}

export function canSell(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Cashier';
}

export function canEditInventory(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Inventory Manager';
}

export function canDeleteInventory(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Inventory Manager';
}

export function canManagePurchases(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Inventory Manager';
}

export function canManageSuppliers(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Inventory Manager';
}

export function canAddEditCustomer(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Cashier';
}

export function canDeleteCustomer(role?: UserRole | null): boolean {
  return role === 'Super Admin';
}

export function canViewDashboard(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Inventory Manager';
}

export function canViewSalesReport(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Inventory Manager';
}

export function canViewPaymentsReport(role?: UserRole | null): boolean {
  return role === 'Super Admin';
}

export function canViewExpiryReport(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist' || role === 'Inventory Manager';
}

export function canDeleteLabTest(role?: UserRole | null): boolean {
  return role === 'Super Admin' || role === 'Pharmacist';
}

export function canManageUsers(role?: UserRole | null): boolean {
  return role === 'Super Admin';
}

export function canManageSettings(role?: UserRole | null): boolean {
  return role === 'Super Admin';
}

export const ROLE_PERMISSION_MATRIX: Array<{
  area: string;
  admin: string;
  pharmacist: string;
  cashier: string;
  inventoryManager: string;
}> = [
  { area: 'Dashboard & KPIs', admin: 'Full', pharmacist: 'View', cashier: 'No access', inventoryManager: 'View' },
  { area: 'Point of Sale (POS)', admin: 'Full', pharmacist: 'Full', cashier: 'Full', inventoryManager: 'No access' },
  { area: 'Sales & Invoices', admin: 'Full', pharmacist: 'Full', cashier: 'View & Collect', inventoryManager: 'No access' },
  { area: 'Lab Tests (Baaritaanno)', admin: 'Full', pharmacist: 'Full', cashier: 'Add / Update', inventoryManager: 'No access' },
  { area: 'Inventory & Stock', admin: 'Add / Edit / Delete', pharmacist: 'Add / Edit', cashier: 'View only', inventoryManager: 'Add / Edit / Delete' },
  { area: 'Purchase Orders', admin: 'Create / Receive', pharmacist: 'Create / Receive', cashier: 'No access', inventoryManager: 'Create / Receive' },
  { area: 'Customers Directory', admin: 'Add / Edit / Delete', pharmacist: 'Add / Edit', cashier: 'Add / Edit', inventoryManager: 'No access' },
  { area: 'Suppliers Directory', admin: 'Add / Edit / Delete', pharmacist: 'View only', cashier: 'No access', inventoryManager: 'Add / Edit / Delete' },
  { area: 'Sales Report', admin: 'Full', pharmacist: 'View & Export', cashier: 'No access', inventoryManager: 'View & Export' },
  { area: 'Payments Report', admin: 'Full', pharmacist: 'No access', cashier: 'No access', inventoryManager: 'No access' },
  { area: 'Expiry Audit Report', admin: 'Full', pharmacist: 'View & Export', cashier: 'No access', inventoryManager: 'View & Export' },
  { area: 'User Management', admin: 'Full', pharmacist: 'No access', cashier: 'No access', inventoryManager: 'No access' },
  { area: 'Pharmacy Settings', admin: 'Full', pharmacist: 'No access', cashier: 'No access', inventoryManager: 'No access' },
];
