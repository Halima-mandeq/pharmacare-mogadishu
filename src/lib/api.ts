import type {
  AuthSessionPayload,
  AuthStatusPayload,
  Customer,
  DashboardPayload,
  ExpiryAuditReportPayload,
  LabTest,
  LabTestStatus,
  LabTestsResponsePayload,
  LabTestsSummary,
  Medicine,
  PaymentsReportPayload,
  PharmacySettings,
  Purchase,
  QueueOrder,
  Sale,
  SalesReportPayload,
  SearchResultsPayload,
  StaffUser,
  Supplier,
} from '../types/pharmacy';

let authToken: string | null = null;
let onUnauthorizedHandler: (() => void) | null = null;

export function setAuthToken(token: string | null): void {
  authToken = token;
}

export function getAuthToken(): string | null {
  return authToken;
}

export function setOnUnauthorized(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options?.headers as Record<string, string>) ?? {}),
  };
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/') && onUnauthorizedHandler) {
      authToken = null;
      onUnauthorizedHandler();
    }
    const message = data && typeof data === 'object' && 'error' in data ? String(data.error) : `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export const api = {
  getAuthStatus: () => request<AuthStatusPayload>('/api/auth/status'),
  setupAdmin: (payload: { email: string; password: string }) =>
    request<AuthSessionPayload>('/api/auth/setup', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    request<AuthSessionPayload>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' }),
  getMe: () => request<{ user: StaffUser }>('/api/auth/me'),
  forgotPassword: (email: string) =>
    request<{ sent: boolean; message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  resetPassword: (payload: { email: string; code: string; newPassword: string }) =>
    request<{ reset: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDashboard: (range: 'week' | 'month' | 'quarter' = 'month') =>
    request<DashboardPayload>(`/api/dashboard?range=${encodeURIComponent(range)}`),

  search: (q: string) => request<SearchResultsPayload>(`/api/search?q=${encodeURIComponent(q)}`),

  getMedicines: () => request<Medicine[]>('/api/medicines'),
  createMedicine: (payload: Omit<Medicine, 'id' | 'updatedAt'>) =>
    request<Medicine>('/api/medicines', { method: 'POST', body: JSON.stringify(payload) }),
  updateMedicine: (id: string, payload: Omit<Medicine, 'id' | 'updatedAt'>) =>
    request<Medicine>(`/api/medicines/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMedicine: (id: string) =>
    request<{ deleted: boolean }>(`/api/medicines/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getQueue: () => request<QueueOrder[]>('/api/queue'),
  addQueueOrder: (payload: {
    customerId: string;
    department: QueueOrder['department'];
    medicineIds: Array<{ medicineId: string; quantity: number }>;
  }) => request<QueueOrder>('/api/queue', { method: 'POST', body: JSON.stringify(payload) }),
  deleteQueueOrder: (id: string) =>
    request<{ deleted: boolean }>(`/api/queue/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSales: () => request<Sale[]>('/api/sales'),
  createSale: (payload: {
    customerId: string;
    cashierId?: string;
    counter?: string;
    items: Array<{ medicineId: string; quantity: number }>;
    discountPercent: number;
    receivedAmount?: number;
    paymentMethod: Sale['paymentMethod'];
    queueOrderId?: string;
  }) => request<Sale>('/api/sales', { method: 'POST', body: JSON.stringify(payload) }),
  recordPayment: (id: string, payload: { amount?: number; markPaid?: boolean }) =>
    request<Sale>(`/api/sales/${encodeURIComponent(id)}/payment`, { method: 'PATCH', body: JSON.stringify(payload) }),

  getPurchases: () => request<Purchase[]>('/api/purchases'),
  createPurchase: (payload: {
    supplierId: string;
    expectedDate: string;
    paidAmount?: number;
    items: Array<{ medicineId: string; quantity: number; unitCost: number }>;
  }) => request<Purchase>('/api/purchases', { method: 'POST', body: JSON.stringify(payload) }),
  receivePurchase: (id: string) =>
    request<Purchase>(`/api/purchases/${encodeURIComponent(id)}/receive`, { method: 'PATCH' }),
  recordPurchasePayment: (id: string, payload: { amount?: number; markPaid?: boolean }) =>
    request<Purchase>(`/api/purchases/${encodeURIComponent(id)}/payment`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  getCustomers: () => request<Customer[]>('/api/customers'),
  createCustomer: (payload: Omit<Customer, 'id' | 'patientId' | 'totalSpent' | 'visits' | 'lastVisit'>) =>
    request<Customer>('/api/customers', { method: 'POST', body: JSON.stringify(payload) }),
  updateCustomer: (id: string, payload: Omit<Customer, 'id' | 'patientId' | 'totalSpent' | 'visits' | 'lastVisit'>) =>
    request<Customer>(`/api/customers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCustomer: (id: string) =>
    request<{ deleted: boolean }>(`/api/customers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getLabTests: (params?: { date?: string; status?: string }) => {
    const qs = new URLSearchParams();
    if (params?.date) qs.set('date', params.date);
    if (params?.status) qs.set('status', params.status);
    const suffix = qs.toString();
    return request<LabTestsResponsePayload>(`/api/lab-tests${suffix ? `?${suffix}` : ''}`);
  },
  createLabTest: (payload: {
    customerId?: string;
    patientName: string;
    phone?: string;
    testType: string;
    sampleDate?: string;
    status?: LabTestStatus;
    resultSummary?: string;
    notes?: string;
    fee?: number;
  }) =>
    request<{ item: LabTest; summary: LabTestsSummary }>('/api/lab-tests', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLabTest: (
    id: string,
    payload: Partial<{
      status: LabTestStatus;
      testType: string;
      resultSummary: string;
      notes: string;
      fee: number;
      phone: string;
    }>,
  ) =>
    request<{ item: LabTest; summary: LabTestsSummary }>(`/api/lab-tests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteLabTest: (id: string) =>
    request<{ deleted: boolean; summary: LabTestsSummary }>(`/api/lab-tests/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  getSuppliers: () => request<Supplier[]>('/api/suppliers'),
  createSupplier: (payload: Omit<Supplier, 'id' | 'activeOrders' | 'totalPurchased'>) =>
    request<Supplier>('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) }),
  updateSupplier: (id: string, payload: Omit<Supplier, 'id' | 'activeOrders' | 'totalPurchased'>) =>
    request<Supplier>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSupplier: (id: string) =>
    request<{ deleted: boolean }>(`/api/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSalesReport: (params: { start?: string; end?: string; category?: string; userId?: string }) => {
    const qs = new URLSearchParams();
    if (params.start) qs.set('start', params.start);
    if (params.end) qs.set('end', params.end);
    if (params.category) qs.set('category', params.category);
    if (params.userId) qs.set('userId', params.userId);
    return request<SalesReportPayload>(`/api/reports/sales?${qs.toString()}`);
  },
  getPaymentsReport: (params: { status?: string; method?: string }) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.method) qs.set('method', params.method);
    return request<PaymentsReportPayload>(`/api/reports/payments?${qs.toString()}`);
  },
  getExpiryReport: (params: { maxDays?: string; batch?: string }) => {
    const qs = new URLSearchParams();
    if (params.maxDays) qs.set('maxDays', params.maxDays);
    if (params.batch) qs.set('batch', params.batch);
    return request<ExpiryAuditReportPayload>(`/api/reports/expiry?${qs.toString()}`);
  },

  getUsers: () => request<StaffUser[]>('/api/users'),
  createUser: (payload: {
    name: string;
    email: string;
    role: StaffUser['role'];
    counter: string;
    password?: string;
  }) => request<StaffUser>('/api/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUser: (
    id: string,
    payload: Partial<{ name: string; role: StaffUser['role']; counter: string; active: boolean; password: string }>,
  ) => request<StaffUser>(`/api/users/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteUser: (id: string) =>
    request<{ deleted: boolean }>(`/api/users/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getSettings: () => request<PharmacySettings & { databaseMode: 'mongodb' | 'local-store' }>('/api/settings'),
  updateSettings: (payload: PharmacySettings) =>
    request<PharmacySettings & { databaseMode: 'mongodb' | 'local-store' }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};
