export type StockStatus = 'In Stock' | 'Low Stock' | 'Out of Stock' | 'Expired';
export type PaymentMethod = 'Cash' | 'Card' | 'Code';
export type PaymentStatus = 'Received' | 'Pending' | 'Overdue';
export type QueueDepartment = 'OPD' | 'IPD' | 'OT' | 'Walk-In';
export type UserRole = 'Super Admin' | 'Pharmacist' | 'Cashier' | 'Inventory Manager';
export type ProductType = 'Medicine' | 'Other';

export interface Medicine {
  id: string;
  name: string;
  genericName: string;
  dosage: string;
  category: string;
  productType: ProductType;
  batchNumber: string;
  rackLocation: string;
  price: number;
  costPrice: number;
  stock: number;
  reorderLevel: number;
  expiryDate: string; // YYYY-MM-DD
  supplierId: string;
  supplierName: string;
  form: 'Tablet' | 'Capsule' | 'Syrup' | 'Injection' | 'Inhaler' | 'Ointment' | 'Device';
  alternativeIds: string[];
  accentTone: 'blue' | 'emerald' | 'amber' | 'slate' | 'rose';
  updatedAt: string;
}

export interface Customer {
  id: string;
  patientId: string;
  name: string;
  phone: string;
  email: string;
  age: number;
  gender: 'M' | 'F' | 'Other';
  membershipActive: boolean;
  totalSpent: number;
  visits: number;
  lastVisit: string;
  notes: string;
}

export interface Supplier {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  paymentTerms: string;
  activeOrders: number;
  totalPurchased: number;
}

export interface SaleItem {
  medicineId: string;
  name: string;
  dosage: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  lineTotal: number;
}

export interface Sale {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  patientId: string;
  cashierId: string;
  cashierName: string;
  counter: string;
  items: SaleItem[];
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  taxAmount: number;
  total: number;
  receivedAmount: number;
  dueAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  createdAt: string; // ISO
}

export interface PurchaseItem {
  medicineId: string;
  name: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
}

export type PurchasePaymentStatus = 'Paid' | 'Partial' | 'Unpaid';

export interface Purchase {
  id: string;
  orderNumber: string;
  supplierId: string;
  supplierName: string;
  items: PurchaseItem[];
  totalCost: number;
  paidAmount?: number;
  dueAmount?: number;
  paymentStatus?: PurchasePaymentStatus;
  lastPaymentDate?: string;
  status: 'Ordered' | 'Received' | 'Cancelled';
  orderedDate: string; // YYYY-MM-DD
  expectedDate: string; // YYYY-MM-DD
  receivedDate?: string;
}

export interface QueueOrder {
  id: string;
  customerId: string;
  customerName: string;
  patientId: string;
  age: number;
  gender: 'M' | 'F' | 'Other';
  phone: string;
  membershipActive: boolean;
  department: QueueDepartment;
  medicineIds: Array<{ medicineId: string; quantity: number }>;
  createdAt: string;
}

export interface StaffUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  counter: string;
  lastActive: string;
  hasPassword?: boolean;
}

export interface PharmacySettings {
  pharmacyName: string;
  address: string;
  phone: string;
  email: string;
  currencySymbol: string;
  taxRatePercent: number;
  defaultLowStockThreshold: number;
  expiryWarningDays: number;
  counters: string[];
  receiptFooter: string;
}

export interface DashboardPayload {
  kpis: {
    totalSales: number;
    salesDeltaPercent: number;
    totalPurchases: number;
    purchasesDeltaPercent: number;
    totalProfit: number;
    profitDeltaPercent: number;
    totalCustomers: number;
    customersDeltaPercent: number;
    lowStockCount: number;
    lowStockDelta: number;
    grossMarginPercent: number;
    totalTransactions: number;
  };
  salesOverview: Array<{
    date: string;
    label: string;
    sales: number;
    profit: number;
    orders: number;
  }>;
  topSellingMedicines: Array<{
    medicineId: string;
    name: string;
    dosage: string;
    form: Medicine['form'];
    accentTone: Medicine['accentTone'];
    unitsSold: number;
    revenue: number;
  }>;
  stockSummary: {
    inStock: number;
    lowStock: number;
    outOfStock: number;
    expired: number;
    totalItems: number;
    totalUnits: number;
    medicineTypes: number;
    otherProducts: number;
    lowStockMedicines: number;
    lowStockOther: number;
  };
  expiryAlerts: Array<{
    id: string;
    name: string;
    batchNumber: string;
    expiryDate: string;
    daysLeft: number;
    stock: number;
  }>;
  recentTransactions: Array<{
    id: string;
    reference: string;
    type: 'Sale' | 'Purchase' | 'Payment';
    party: string;
    amount: number;
    status: string;
    date: string;
  }>;
  paymentOverview: {
    received: number;
    pending: number;
    overdue: number;
    total: number;
  };
  databaseMode: 'mongodb' | 'local-store';
}

export interface SalesReportPayload {
  summary: {
    totalRevenue: number;
    totalOrders: number;
    averageOrderValue: number;
    totalUnits: number;
  };
  series: Array<{
    date: string;
    label: string;
    sales: number;
    orders: number;
  }>;
  orders: Array<{
    id: string;
    invoiceNumber: string;
    createdAt: string;
    customerName: string;
    cashierName: string;
    categorySummary: string;
    total: number;
    paymentStatus: PaymentStatus;
    paymentMethod: PaymentMethod;
  }>;
  categories: string[];
  users: Array<{ id: string; name: string }>;
}

export interface PaymentsReportPayload {
  summary: {
    received: number;
    pending: number;
    overdue: number;
    total: number;
  };
  byMethod: Array<{
    method: PaymentMethod;
    amount: number;
    count: number;
  }>;
  transactions: Array<{
    id: string;
    invoiceNumber: string;
    customerName: string;
    createdAt: string;
    paymentMethod: PaymentMethod;
    paymentStatus: PaymentStatus;
    total: number;
    receivedAmount: number;
    dueAmount: number;
  }>;
}

export interface ExpiryAuditReportPayload {
  summary: {
    totalItems: number;
    expiredCount: number;
    expiring30Count: number;
    expiring90Count: number;
    atRiskUnits: number;
    atRiskValue: number;
  };
  buckets: Array<{
    label: string;
    count: number;
    value: number;
    tone: 'red' | 'amber' | 'blue' | 'slate';
  }>;
  items: Array<{
    id: string;
    name: string;
    genericName: string;
    dosage: string;
    category: string;
    batchNumber: string;
    rackLocation: string;
    supplierName: string;
    expiryDate: string;
    daysLeft: number;
    stock: number;
    costPrice: number;
    price: number;
    valueAtRisk: number;
    riskStatus: 'Expired' | 'Critical (≤30d)' | 'Warning (≤90d)' | 'Monitor';
  }>;
  batches: string[];
}

export interface SearchResultsPayload {
  medicines: Array<{ id: string; name: string; dosage: string; stock: number; price: number }>;
  invoices: Array<{ id: string; invoiceNumber: string; customerName: string; total: number }>;
  customers: Array<{ id: string; name: string; patientId: string; phone: string }>;
}

export interface AuthStatusPayload {
  setupRequired: boolean;
  pharmacyName: string;
  adminEmail: string;
  adminName: string;
  supportPhone: string;
  address: string;
}

export interface AuthSessionPayload {
  token: string;
  user: StaffUser;
}

export type LabTestStatus = 'Pending' | 'Ready' | 'Collected';

export interface LabTest {
  id: string;
  testNumber: string;
  customerId: string;
  patientName: string;
  patientId: string;
  phone: string;
  testType: string;
  sampleDate: string; // YYYY-MM-DD
  createdAt: string; // ISO
  status: LabTestStatus;
  resultSummary: string;
  notes: string;
  fee: number;
  recordedBy: string;
  completedAt?: string;
}

export interface LabTestsSummary {
  totalToday: number;
  pendingToday: number;
  readyToday: number;
  collectedToday: number;
  allPending: number;
  allReady: number;
}

export interface LabTestsResponsePayload {
  items: LabTest[];
  summary: LabTestsSummary;
}

export type ActivePage =
  | 'dashboard'
  | 'pos'
  | 'sales'
  | 'lab-tests'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'suppliers'
  | 'reports-sales'
  | 'reports-payments'
  | 'reports-expiry'
  | 'users'
  | 'settings';
