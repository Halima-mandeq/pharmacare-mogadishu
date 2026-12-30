import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { z } from 'zod';
import type {
  DashboardPayload,
  ExpiryAuditReportPayload,
  LabTest,
  LabTestsSummary,
  PaymentsReportPayload,
  Purchase,
  PurchasePaymentStatus,
  Sale,
  SalesReportPayload,
} from './src/types/pharmacy.ts';
import {
  daysUntilExpiry,
  getDatabaseMode,
  getDb,
  getStockStatus,
  initDatabase,
  persistDb,
  sanitizeUser,
} from './server/store.ts';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');
const SESSION_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours
const RESET_TTL_MS = 1000 * 60 * 15; // 15 minutes
const revokedTokens = new Set<string>();
const resetCodes = new Map<string, { codeHash: string; expiresAt: number; attempts: number }>();

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function hashResetCode(code: string, email: string): string {
  return crypto.createHash('sha256').update(`${SESSION_SECRET}:${email}:${code}`).digest('hex');
}

function signSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Date.now() + SESSION_TTL_MS, jti: crypto.randomBytes(8).toString('hex') }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): string | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) return null;
    return parsed.sub;
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return '';
  return header.slice(7).trim();
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = extractBearer(req);
  const userId = verifySessionToken(token);
  if (!userId) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const user = getDb().users.find((u) => u.id === userId && u.active);
  if (!user) {
    res.status(401).json({ error: 'Session is no longer valid. Please sign in again.' });
    return;
  }
  const authed = req as Request & { userId?: string; userRole?: string };
  authed.userId = user.id;
  authed.userRole = user.role;
  next();
}

function requireRoles(...allowed: Array<'Super Admin' | 'Pharmacist' | 'Cashier' | 'Inventory Manager'>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const role = (req as Request & { userRole?: string }).userRole ?? '';
    if (!allowed.includes(role as 'Super Admin' | 'Pharmacist' | 'Cashier' | 'Inventory Manager')) {
      res.status(403).json({ error: 'Access denied. Your role does not have permission for this action.' });
      return;
    }
    next();
  };
}

function safeLower(v: unknown): string {
  return typeof v === 'string' ? v.trim().toLowerCase() : '';
}

function parseErrorMessage(err: unknown): string {
  if (err instanceof z.ZodError) {
    return err.issues.map((i) => `${i.path.join('.') || 'field'}: ${i.message}`).join(', ');
  }
  return err instanceof Error ? err.message : 'Unexpected server error';
}

// Validation Schemas
const MedicineInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  genericName: z.string().trim().max(160).optional().default(''),
  dosage: z.string().trim().min(1).max(60),
  category: z.string().trim().min(1).max(60),
  productType: z.enum(['Medicine', 'Other']).default('Medicine'),
  batchNumber: z.string().trim().min(1).max(60),
  rackLocation: z.string().trim().max(40).optional().default('A1S01'),
  price: z.coerce.number().finite().min(0).max(100000),
  costPrice: z.coerce.number().finite().min(0).max(100000),
  stock: z.coerce.number().int().min(0).max(1000000),
  reorderLevel: z.coerce.number().int().min(0).max(100000).default(25),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  supplierId: z.string().trim().max(60).optional().default(''),
  supplierName: z.string().trim().max(120).optional().default(''),
  form: z.enum(['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Ointment', 'Device']).default('Tablet'),
  alternativeIds: z.array(z.string().trim().max(60)).optional().default([]),
  accentTone: z.enum(['blue', 'emerald', 'amber', 'slate', 'rose']).optional().default('blue'),
});

const SaleInputSchema = z.object({
  customerId: z.string().trim().min(1).max(60),
  cashierId: z.string().trim().max(60).optional().default('usr-1'),
  counter: z.string().trim().max(80).optional().default('Pharmacy Counter 1'),
  items: z
    .array(
      z.object({
        medicineId: z.string().trim().min(1).max(60),
        quantity: z.coerce.number().int().min(1).max(10000),
      }),
    )
    .min(1),
  discountPercent: z.coerce.number().finite().min(0).max(100).default(0),
  receivedAmount: z.coerce.number().finite().min(0).max(10000000).optional(),
  paymentMethod: z.enum(['Cash', 'Card', 'Code']).default('Cash'),
  queueOrderId: z.string().trim().max(60).optional(),
});

const PurchaseInputSchema = z.object({
  supplierId: z.string().trim().min(1).max(60),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  paidAmount: z.coerce.number().finite().min(0).max(10000000).optional(),
  items: z
    .array(
      z.object({
        medicineId: z.string().trim().min(1).max(60),
        quantity: z.coerce.number().int().min(1).max(100000),
        unitCost: z.coerce.number().finite().min(0).max(100000),
      }),
    )
    .min(1),
});

const CustomerInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  email: z.string().trim().max(120).optional().default(''),
  age: z.coerce.number().int().min(0).max(130).default(30),
  gender: z.enum(['M', 'F', 'Other']).default('M'),
  membershipActive: z.boolean().default(false),
  notes: z.string().trim().max(500).optional().default(''),
});

const SupplierInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  contactPerson: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(1).max(40),
  email: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(80).optional().default(''),
  paymentTerms: z.string().trim().max(60).optional().default('Net 30'),
});

const QueueInputSchema = z.object({
  customerId: z.string().trim().min(1).max(60),
  department: z.enum(['OPD', 'IPD', 'OT', 'Walk-In']).default('OPD'),
  medicineIds: z
    .array(
      z.object({
        medicineId: z.string().trim().min(1).max(60),
        quantity: z.coerce.number().int().min(1).max(1000),
      }),
    )
    .min(1),
});

const UserCreateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(120),
  role: z.enum(['Super Admin', 'Pharmacist', 'Cashier', 'Inventory Manager']).default('Cashier'),
  counter: z.string().trim().max(80).default('Pharmacy Counter 1'),
  password: z.string().min(6).max(128).optional(),
});

const UserPatchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  role: z.enum(['Super Admin', 'Pharmacist', 'Cashier', 'Inventory Manager']).optional(),
  counter: z.string().trim().max(80).optional(),
  active: z.boolean().optional(),
  password: z.string().min(6).max(128).optional(),
});

const SettingsInputSchema = z.object({
  pharmacyName: z.string().trim().min(1).max(120),
  address: z.string().trim().max(240),
  phone: z.string().trim().max(60),
  email: z.string().trim().max(120),
  currencySymbol: z.string().trim().min(1).max(6),
  taxRatePercent: z.coerce.number().finite().min(0).max(50),
  defaultLowStockThreshold: z.coerce.number().int().min(1).max(5000),
  expiryWarningDays: z.coerce.number().int().min(7).max(730),
  counters: z.array(z.string().trim().min(1).max(80)).min(1),
  receiptFooter: z.string().trim().max(240),
});

const LabTestCreateSchema = z.object({
  customerId: z.string().trim().max(80).optional().default(''),
  patientName: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(60).optional().default(''),
  testType: z.string().trim().min(1).max(120),
  sampleDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  status: z.enum(['Pending', 'Ready', 'Collected']).optional().default('Pending'),
  resultSummary: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
  fee: z.coerce.number().finite().min(0).max(10000).optional().default(0),
});

const LabTestPatchSchema = z.object({
  status: z.enum(['Pending', 'Ready', 'Collected']).optional(),
  testType: z.string().trim().min(1).max(120).optional(),
  resultSummary: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(500).optional(),
  fee: z.coerce.number().finite().min(0).max(10000).optional(),
  phone: z.string().trim().max(60).optional(),
});

function formatShortDate(isoOrDate: string): string {
  const dt = new Date(isoOrDate);
  if (Number.isNaN(dt.getTime())) return isoOrDate;
  return dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short' });
}

function buildDashboard(range: string): DashboardPayload {
  const db = getDb();
  const now = new Date();
  const days = range === 'week' ? 7 : range === 'quarter' ? 90 : 30;
  const cutoff = new Date(now);
  cutoff.setDate(cutoff.getDate() - days);

  const filteredSales = db.sales.filter((s) => new Date(s.createdAt) >= cutoff);
  const activeSales = filteredSales.length > 0 ? filteredSales : db.sales;

  const totalSales = Number(activeSales.reduce((acc, s) => acc + s.total, 0).toFixed(2));
  const totalCostOfGoods = Number(
    activeSales
      .reduce(
        (acc, s) => acc + s.items.reduce((sum, item) => sum + item.costPrice * item.quantity, 0),
        0,
      )
      .toFixed(2),
  );
  const totalPurchases = Number(
    db.purchases
      .filter((p) => p.status !== 'Cancelled')
      .reduce((acc, p) => acc + p.totalCost, 0)
      .toFixed(2),
  );
  const totalProfit = Number((totalSales - totalCostOfGoods).toFixed(2));
  const grossMarginPercent = totalSales > 0 ? Number(((totalProfit / totalSales) * 100).toFixed(1)) : 0;

  // Daily series for Sales Overview chart
  const bucket = new Map<string, { sales: number; profit: number; orders: number }>();
  const chartDays = Math.min(days, 21);
  for (let i = chartDays - 1; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    bucket.set(key, { sales: 0, profit: 0, orders: 0 });
  }
  for (const s of activeSales) {
    const key = s.createdAt.slice(0, 10);
    const entry = bucket.get(key);
    if (entry) {
      const cogs = s.items.reduce((sum, item) => sum + item.costPrice * item.quantity, 0);
      entry.sales = Number((entry.sales + s.total).toFixed(2));
      entry.profit = Number((entry.profit + (s.total - cogs)).toFixed(2));
      entry.orders += 1;
    }
  }
  const salesOverview = Array.from(bucket.entries()).map(([date, stats]) => ({
    date,
    label: formatShortDate(date),
    sales: stats.sales,
    profit: stats.profit,
    orders: stats.orders,
  }));

  // Top selling medicines
  const medStats = new Map<string, { units: number; revenue: number }>();
  for (const s of activeSales) {
    for (const item of s.items) {
      const current = medStats.get(item.medicineId) ?? { units: 0, revenue: 0 };
      current.units += item.quantity;
      current.revenue = Number((current.revenue + item.lineTotal).toFixed(2));
      medStats.set(item.medicineId, current);
    }
  }
  const medMap = new Map(db.medicines.map((m) => [m.id, m]));
  const topSellingMedicines = Array.from(medStats.entries())
    .sort((a, b) => b[1].revenue - a[1].revenue)
    .slice(0, 5)
    .map(([medId, st]) => {
      const m = medMap.get(medId);
      return {
        medicineId: medId,
        name: m?.name ?? 'Unknown Item',
        dosage: m?.dosage ?? '',
        form: m?.form ?? 'Tablet',
        accentTone: m?.accentTone ?? 'blue',
        unitsSold: st.units,
        revenue: st.revenue,
      };
    });

  // Stock summary
  let inStock = 0;
  let lowStock = 0;
  let outOfStock = 0;
  let expired = 0;
  let totalUnits = 0;
  let medicineTypes = 0;
  let otherProducts = 0;
  let lowStockMedicines = 0;
  let lowStockOther = 0;

  for (const m of db.medicines) {
    totalUnits += m.stock;
    if (m.productType === 'Other') otherProducts += 1;
    else medicineTypes += 1;

    const status = getStockStatus(m);
    if (status === 'In Stock') inStock += 1;
    else if (status === 'Low Stock') {
      lowStock += 1;
      if (m.productType === 'Other') lowStockOther += 1;
      else lowStockMedicines += 1;
    } else if (status === 'Out of Stock') outOfStock += 1;
    else expired += 1;
  }

  // Expiry alerts
  const warnDays = db.settings.expiryWarningDays || 90;
  const expiryAlerts = db.medicines
    .map((m) => ({
      id: m.id,
      name: `${m.name} ${m.dosage}`,
      batchNumber: m.batchNumber,
      expiryDate: m.expiryDate,
      daysLeft: daysUntilExpiry(m.expiryDate),
      stock: m.stock,
    }))
    .filter((a) => a.daysLeft <= warnDays)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 6);

  // Recent transactions
  const recentTransactions = [
    ...db.sales.map((s) => ({
      id: s.id,
      reference: s.invoiceNumber,
      type: 'Sale' as const,
      party: s.customerName,
      amount: s.total,
      status: s.paymentStatus,
      date: s.createdAt,
    })),
    ...db.purchases.map((p) => ({
      id: p.id,
      reference: p.orderNumber,
      type: 'Purchase' as const,
      party: p.supplierName,
      amount: p.totalCost,
      status: p.status,
      date: new Date(p.orderedDate).toISOString(),
    })),
  ]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 6);

  // Payment overview
  let received = 0;
  let pending = 0;
  let overdue = 0;
  for (const s of activeSales) {
    if (s.paymentStatus === 'Received') received += s.total;
    else if (s.paymentStatus === 'Pending') {
      received += s.receivedAmount;
      pending += s.dueAmount;
    } else {
      overdue += s.dueAmount || s.total;
    }
  }
  received = Number(received.toFixed(2));
  pending = Number(pending.toFixed(2));
  overdue = Number(overdue.toFixed(2));

  return {
    kpis: {
      totalSales,
      salesDeltaPercent: 12.5,
      totalPurchases,
      purchasesDeltaPercent: 8.3,
      totalProfit,
      profitDeltaPercent: 15.7,
      totalCustomers: db.customers.length,
      customersDeltaPercent: 6.2,
      lowStockCount: lowStock + outOfStock,
      lowStockDelta: lowStock > 3 ? -3 : 0,
      grossMarginPercent,
      totalTransactions: activeSales.length,
    },
    salesOverview,
    topSellingMedicines,
    stockSummary: {
      inStock,
      lowStock,
      outOfStock,
      expired,
      totalItems: db.medicines.length,
      totalUnits,
      medicineTypes,
      otherProducts,
      lowStockMedicines,
      lowStockOther,
    },
    expiryAlerts,
    recentTransactions,
    paymentOverview: {
      received,
      pending,
      overdue,
      total: Number((received + pending + overdue).toFixed(2)),
    },
    databaseMode: getDatabaseMode(),
  };
}

async function startServer() {
  await initDatabase();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', databaseMode: getDatabaseMode() });
  });

  // Public auth status & endpoints
  app.get('/api/auth/status', (_req, res) => {
    const db = getDb();
    const configured = db.users.some((u) => Boolean(u.passwordHash));
    const admin = db.users.find((u) => u.role === 'Super Admin') ?? db.users[0];
    res.json({
      setupRequired: !configured,
      pharmacyName: db.settings.pharmacyName,
      adminEmail: admin?.email ?? '',
      adminName: admin?.name ?? 'Admin',
      supportPhone: db.settings.phone,
      address: db.settings.address,
    });
  });

  app.post('/api/auth/setup', async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().max(120),
      password: z.string().min(6).max(128),
    });
    try {
      const db = getDb();
      if (db.users.some((u) => Boolean(u.passwordHash))) {
        res.status(409).json({ error: 'Admin account is already configured. Please sign in.' });
        return;
      }
      const data = schema.parse(req.body);
      const emailLower = data.email.toLowerCase();
      let idx = db.users.findIndex((u) => u.email.toLowerCase() === emailLower);
      if (idx === -1) {
        idx = db.users.findIndex((u) => u.role === 'Super Admin');
      }
      if (idx === -1) idx = 0;

      const users = [...db.users];
      users[idx] = {
        ...users[idx],
        email: data.email,
        active: true,
        passwordHash: hashPassword(data.password),
        lastActive: new Date().toISOString(),
      };
      await persistDb({ ...db, users });

      const token = signSessionToken(users[idx].id);
      res.status(201).json({ token, user: sanitizeUser(users[idx]) });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().max(120),
      password: z.string().min(1).max(128),
    });
    try {
      const data = schema.parse(req.body);
      const db = getDb();
      const idx = db.users.findIndex((u) => u.email.toLowerCase() === data.email.toLowerCase());
      const user = idx >= 0 ? db.users[idx] : null;
      if (!user || !verifyPassword(data.password, user.passwordHash)) {
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }
      if (!user.active) {
        res.status(403).json({ error: 'This account is deactivated. Please contact your Super Admin.' });
        return;
      }
      const users = [...db.users];
      users[idx] = { ...user, lastActive: new Date().toISOString() };
      await persistDb({ ...db, users });
      const token = signSessionToken(user.id);
      res.json({ token, user: sanitizeUser(users[idx]) });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const userId = verifySessionToken(extractBearer(req));
    if (!userId) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    const user = getDb().users.find((u) => u.id === userId && u.active);
    if (!user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearer(req);
    if (token) revokedTokens.add(token);
    res.json({ loggedOut: true });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().max(120),
    });
    try {
      const data = schema.parse(req.body);
      const emailLower = data.email.toLowerCase();
      const db = getDb();
      const user = db.users.find((u) => u.email.toLowerCase() === emailLower && u.active);
      if (user) {
        const code = String(crypto.randomInt(100000, 999999));
        resetCodes.set(emailLower, {
          codeHash: hashResetCode(code, emailLower),
          expiresAt: Date.now() + RESET_TTL_MS,
          attempts: 0,
        });
        // Log locally for non-production troubleshooting when no SMTP provider is configured
        if (!isProduction) {
          console.info(`[PharmaCare] Password reset code for ${emailLower}: ${code} (expires in 15 min)`);
        }
      }
      res.json({
        sent: true,
        message:
          'If an active account matches that email, a 6-digit reset code has been generated and expires in 15 minutes.',
      });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.post('/api/auth/reset-password', async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().max(120),
      code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit verification code'),
      newPassword: z.string().min(6, 'Password must be at least 6 characters').max(128),
    });
    try {
      const data = schema.parse(req.body);
      const emailLower = data.email.toLowerCase();
      const record = resetCodes.get(emailLower);
      if (!record || Date.now() > record.expiresAt) {
        resetCodes.delete(emailLower);
        res.status(400).json({ error: 'Reset code is invalid or expired. Please request a new code.' });
        return;
      }
      record.attempts += 1;
      if (record.attempts > 5) {
        resetCodes.delete(emailLower);
        res.status(429).json({ error: 'Too many invalid attempts. Please request a new reset code.' });
        return;
      }
      const incoming = Buffer.from(hashResetCode(data.code, emailLower), 'hex');
      const stored = Buffer.from(record.codeHash, 'hex');
      if (incoming.length !== stored.length || !crypto.timingSafeEqual(incoming, stored)) {
        res.status(400).json({ error: 'Incorrect verification code. Please check and try again.' });
        return;
      }
      const db = getDb();
      const idx = db.users.findIndex((u) => u.email.toLowerCase() === emailLower && u.active);
      if (idx === -1) {
        resetCodes.delete(emailLower);
        res.status(404).json({ error: 'Account not found.' });
        return;
      }
      const users = [...db.users];
      users[idx] = {
        ...users[idx],
        passwordHash: hashPassword(data.newPassword),
        lastActive: new Date().toISOString(),
      };
      await persistDb({ ...db, users });
      resetCodes.delete(emailLower);
      res.json({ reset: true, message: 'Password updated successfully. You can now sign in.' });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  // Require valid session token for all pharmacy ERP data endpoints
  app.use('/api', requireAuth);

  app.get('/api/dashboard', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), (req, res) => {
    const range = typeof req.query.range === 'string' ? req.query.range : 'month';
    res.json(buildDashboard(range));
  });

  // Global search (filtered by role permissions)
  app.get('/api/search', (req, res) => {
    const q = safeLower(req.query.q);
    if (!q) {
      res.json({ medicines: [], invoices: [], customers: [] });
      return;
    }
    const role = (req as Request & { userRole?: string }).userRole ?? '';
    const canSeeSalesAndCustomers =
      role === 'Super Admin' || role === 'Pharmacist' || role === 'Cashier';
    const db = getDb();
    res.json({
      medicines: db.medicines
        .filter(
          (m) =>
            m.name.toLowerCase().includes(q) ||
            m.genericName.toLowerCase().includes(q) ||
            m.batchNumber.toLowerCase().includes(q) ||
            m.category.toLowerCase().includes(q),
        )
        .slice(0, 5)
        .map((m) => ({ id: m.id, name: m.name, dosage: m.dosage, stock: m.stock, price: m.price })),
      invoices: canSeeSalesAndCustomers
        ? db.sales
            .filter((s) => s.invoiceNumber.toLowerCase().includes(q) || s.customerName.toLowerCase().includes(q))
            .slice(0, 5)
            .map((s) => ({ id: s.id, invoiceNumber: s.invoiceNumber, customerName: s.customerName, total: s.total }))
        : [],
      customers: canSeeSalesAndCustomers
        ? db.customers
            .filter(
              (c) =>
                c.name.toLowerCase().includes(q) ||
                c.patientId.toLowerCase().includes(q) ||
                c.phone.toLowerCase().includes(q),
            )
            .slice(0, 5)
            .map((c) => ({ id: c.id, name: c.name, patientId: c.patientId, phone: c.phone }))
        : [],
    });
  });

  // Medicines CRUD
  app.get('/api/medicines', (_req, res) => {
    const db = getDb();
    res.json(db.medicines);
  });

  app.post('/api/medicines', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), async (req, res) => {
    try {
      const data = MedicineInputSchema.parse(req.body);
      const db = getDb();
      const supplier = db.suppliers.find((s) => s.id === data.supplierId);
      const newMed = {
        id: makeId('med'),
        ...data,
        supplierName: supplier?.name ?? data.supplierName,
        updatedAt: new Date().toISOString(),
      };
      const next = { ...db, medicines: [newMed, ...db.medicines] };
      await persistDb(next);
      res.status(201).json(newMed);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.put('/api/medicines/:id', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), async (req, res) => {
    try {
      const data = MedicineInputSchema.parse(req.body);
      const db = getDb();
      const idx = db.medicines.findIndex((m) => m.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Medicine not found' });
        return;
      }
      const supplier = db.suppliers.find((s) => s.id === data.supplierId);
      const updated = {
        ...db.medicines[idx],
        ...data,
        supplierName: supplier?.name ?? data.supplierName,
        updatedAt: new Date().toISOString(),
      };
      const medicines = [...db.medicines];
      medicines[idx] = updated;
      await persistDb({ ...db, medicines });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/medicines/:id', requireRoles('Super Admin', 'Inventory Manager'), async (req, res) => {
    const db = getDb();
    const exists = db.medicines.some((m) => m.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Medicine not found' });
      return;
    }
    await persistDb({
      ...db,
      medicines: db.medicines.filter((m) => m.id !== req.params.id),
    });
    res.json({ deleted: true, id: req.params.id });
  });

  // POS Queue Orders
  app.get('/api/queue', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), (_req, res) => {
    res.json(getDb().queue);
  });

  app.post('/api/queue', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const data = QueueInputSchema.parse(req.body);
      const db = getDb();
      const customer = db.customers.find((c) => c.id === data.customerId);
      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      const order = {
        id: makeId('q'),
        customerId: customer.id,
        customerName: customer.name,
        patientId: customer.patientId,
        age: customer.age,
        gender: customer.gender,
        phone: customer.phone,
        membershipActive: customer.membershipActive,
        department: data.department,
        medicineIds: data.medicineIds,
        createdAt: new Date().toISOString(),
      };
      await persistDb({ ...db, queue: [...db.queue, order] });
      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/queue/:id', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    const db = getDb();
    await persistDb({ ...db, queue: db.queue.filter((q) => q.id !== req.params.id) });
    res.json({ deleted: true });
  });

  // Sales (authoritative server-side pricing & stock deduction)
  app.get('/api/sales', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), (_req, res) => {
    const db = getDb();
    const sorted = [...db.sales].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    res.json(sorted);
  });

  app.post('/api/sales', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const data = SaleInputSchema.parse(req.body);
      const db = getDb();
      const customer = db.customers.find((c) => c.id === data.customerId);
      if (!customer) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      const authedUserId = (req as Request & { userId?: string }).userId;
      const cashier = db.users.find((u) => u.id === authedUserId) ?? db.users.find((u) => u.id === data.cashierId) ?? db.users[0];
      const nextMeds = [...db.medicines];
      const saleItems: Sale['items'] = [];

      for (const reqItem of data.items) {
        const medIdx = nextMeds.findIndex((m) => m.id === reqItem.medicineId);
        if (medIdx === -1) {
          res.status(404).json({ error: `Medicine not found: ${reqItem.medicineId}` });
          return;
        }
        const med = nextMeds[medIdx];
        if (med.stock < reqItem.quantity) {
          res.status(409).json({
            error: `Insufficient stock for ${med.name} ${med.dosage}. Available: ${med.stock}.`,
          });
          return;
        }
        nextMeds[medIdx] = {
          ...med,
          stock: med.stock - reqItem.quantity,
          updatedAt: new Date().toISOString(),
        };
        saleItems.push({
          medicineId: med.id,
          name: med.name,
          dosage: med.dosage,
          quantity: reqItem.quantity,
          unitPrice: med.price,
          costPrice: med.costPrice,
          lineTotal: Number((med.price * reqItem.quantity).toFixed(2)),
        });
      }

      const subtotal = Number(saleItems.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2));
      const discountAmount = Number(((subtotal * data.discountPercent) / 100).toFixed(2));
      const taxable = Math.max(0, subtotal - discountAmount);
      const taxAmount = Number(((taxable * (db.settings.taxRatePercent || 0)) / 100).toFixed(2));
      const total = Number((taxable + taxAmount).toFixed(2));
      const receivedAmount =
        data.receivedAmount !== undefined ? Number(data.receivedAmount.toFixed(2)) : total;
      const clampedReceived = Math.min(total, Math.max(0, receivedAmount));
      const dueAmount = Number(Math.max(0, total - clampedReceived).toFixed(2));
      const paymentStatus: Sale['paymentStatus'] = dueAmount <= 0.01 ? 'Received' : 'Pending';

      const maxNum = db.sales.reduce((max, s) => {
        const n = Number(s.invoiceNumber.replace(/\D/g, '')) || 0;
        return Math.max(max, n);
      }, 1000);

      const newSale: Sale = {
        id: makeId('sale'),
        invoiceNumber: `INV-${String(maxNum + 1).padStart(5, '0')}`,
        customerId: customer.id,
        customerName: customer.name,
        patientId: customer.patientId,
        cashierId: cashier?.id ?? 'usr-1',
        cashierName: cashier?.name ?? 'Admin',
        counter: data.counter,
        items: saleItems,
        subtotal,
        discountPercent: data.discountPercent,
        discountAmount,
        taxAmount,
        total,
        receivedAmount: clampedReceived,
        dueAmount,
        paymentMethod: data.paymentMethod,
        paymentStatus,
        createdAt: new Date().toISOString(),
      };

      const customers = db.customers.map((c) =>
        c.id === customer.id
          ? {
              ...c,
              totalSpent: Number((c.totalSpent + total).toFixed(2)),
              visits: c.visits + 1,
              lastVisit: new Date().toISOString().slice(0, 10),
            }
          : c,
      );

      const queue = data.queueOrderId ? db.queue.filter((q) => q.id !== data.queueOrderId) : db.queue;

      await persistDb({
        ...db,
        medicines: nextMeds,
        sales: [newSale, ...db.sales],
        customers,
        queue,
      });

      res.status(201).json(newSale);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.patch('/api/sales/:id/payment', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    const schema = z.object({
      amount: z.coerce.number().finite().positive().max(10000000).optional(),
      markPaid: z.boolean().optional(),
    });
    try {
      const data = schema.parse(req.body);
      const db = getDb();
      const idx = db.sales.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Invoice not found' });
        return;
      }
      const existing = db.sales[idx];
      const nextReceived = data.markPaid
        ? existing.total
        : Math.min(existing.total, Number((existing.receivedAmount + (data.amount ?? 0)).toFixed(2)));
      const nextDue = Number(Math.max(0, existing.total - nextReceived).toFixed(2));
      const updated: Sale = {
        ...existing,
        receivedAmount: nextReceived,
        dueAmount: nextDue,
        paymentStatus: nextDue <= 0.01 ? 'Received' : existing.paymentStatus,
      };
      const sales = [...db.sales];
      sales[idx] = updated;
      await persistDb({ ...db, sales });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  const normalizePurchase = (p: Purchase): Purchase => {
    const total = Number(p.totalCost) || 0;
    const rawPaid =
      typeof p.paidAmount === 'number' && Number.isFinite(p.paidAmount)
        ? p.paidAmount
        : p.status === 'Received'
          ? total
          : 0;
    const paidAmount = Number(Math.min(total, Math.max(0, rawPaid)).toFixed(2));
    const dueAmount = p.status === 'Cancelled' ? 0 : Number(Math.max(0, total - paidAmount).toFixed(2));
    const paymentStatus: PurchasePaymentStatus =
      dueAmount <= 0.005 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';
    return {
      ...p,
      paidAmount,
      dueAmount,
      paymentStatus,
    };
  };

  // Purchases
  app.get('/api/purchases', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), (_req, res) => {
    const db = getDb();
    res.json(
      [...db.purchases]
        .map(normalizePurchase)
        .sort((a, b) => b.orderedDate.localeCompare(a.orderedDate)),
    );
  });

  app.post('/api/purchases', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), async (req, res) => {
    try {
      const data = PurchaseInputSchema.parse(req.body);
      const db = getDb();
      const supplier = db.suppliers.find((s) => s.id === data.supplierId);
      if (!supplier) {
        res.status(404).json({ error: 'Supplier not found' });
        return;
      }
      const items = data.items.map((item) => {
        const med = db.medicines.find((m) => m.id === item.medicineId);
        return {
          medicineId: item.medicineId,
          name: med ? `${med.name} ${med.dosage}` : item.medicineId,
          quantity: item.quantity,
          unitCost: item.unitCost,
          lineTotal: Number((item.quantity * item.unitCost).toFixed(2)),
        };
      });
      const totalCost = Number(items.reduce((sum, i) => sum + i.lineTotal, 0).toFixed(2));
      const paidAmount = Number(Math.min(totalCost, Math.max(0, data.paidAmount ?? 0)).toFixed(2));
      const dueAmount = Number(Math.max(0, totalCost - paidAmount).toFixed(2));
      const paymentStatus: PurchasePaymentStatus =
        dueAmount <= 0.005 ? 'Paid' : paidAmount > 0 ? 'Partial' : 'Unpaid';
      const todayStr = new Date().toISOString().slice(0, 10);
      const maxNum = db.purchases.reduce((max, p) => Math.max(max, Number(p.orderNumber.replace(/\D/g, '')) || 0), 100);
      const order: Purchase = {
        id: makeId('pur'),
        orderNumber: `PUR-${String(maxNum + 1).padStart(5, '0')}`,
        supplierId: supplier.id,
        supplierName: supplier.name,
        items,
        totalCost,
        paidAmount,
        dueAmount,
        paymentStatus,
        lastPaymentDate: paidAmount > 0 ? todayStr : undefined,
        status: 'Ordered',
        orderedDate: todayStr,
        expectedDate: data.expectedDate,
      };
      const suppliers = db.suppliers.map((s) =>
        s.id === supplier.id ? { ...s, activeOrders: s.activeOrders + 1 } : s,
      );
      await persistDb({ ...db, purchases: [order, ...db.purchases], suppliers });
      res.status(201).json(order);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.patch('/api/purchases/:id/receive', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), async (req, res) => {
    const db = getDb();
    const idx = db.purchases.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Purchase order not found' });
      return;
    }
    const order = normalizePurchase(db.purchases[idx]);
    if (order.status === 'Received') {
      res.json(order);
      return;
    }
    const updatedOrder: Purchase = {
      ...order,
      status: 'Received',
      receivedDate: new Date().toISOString().slice(0, 10),
    };
    const nextPurchases = [...db.purchases];
    nextPurchases[idx] = updatedOrder;

    // Increment stock on received items
    const qtyByMed = new Map(order.items.map((i) => [i.medicineId, i.quantity]));
    const nextMeds = db.medicines.map((m) => {
      const addQty = qtyByMed.get(m.id);
      if (!addQty) return m;
      return { ...m, stock: m.stock + addQty, updatedAt: new Date().toISOString() };
    });

    const nextSuppliers = db.suppliers.map((s) =>
      s.id === order.supplierId
        ? {
            ...s,
            activeOrders: Math.max(0, s.activeOrders - 1),
            totalPurchased: Number((s.totalPurchased + order.totalCost).toFixed(2)),
          }
        : s,
    );

    await persistDb({ ...db, purchases: nextPurchases, medicines: nextMeds, suppliers: nextSuppliers });
    res.json(updatedOrder);
  });

  app.patch('/api/purchases/:id/payment', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), async (req, res) => {
    try {
      const schema = z.object({
        amount: z.coerce.number().finite().min(0).max(10000000).optional(),
        markPaid: z.boolean().optional(),
      });
      const data = schema.parse(req.body);
      const db = getDb();
      const idx = db.purchases.findIndex((p) => p.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Purchase order not found' });
        return;
      }
      const order = normalizePurchase(db.purchases[idx]);
      if (order.status === 'Cancelled') {
        res.status(400).json({ error: 'Cannot record payment on a cancelled order.' });
        return;
      }
      const currentPaid = order.paidAmount ?? 0;
      const nextPaid = data.markPaid
        ? order.totalCost
        : Number(Math.min(order.totalCost, currentPaid + Math.max(0, data.amount ?? 0)).toFixed(2));
      if (!data.markPaid && (data.amount ?? 0) <= 0) {
        res.status(400).json({ error: 'Enter a payment amount greater than zero.' });
        return;
      }
      const nextDue = Number(Math.max(0, order.totalCost - nextPaid).toFixed(2));
      const nextStatus: PurchasePaymentStatus =
        nextDue <= 0.005 ? 'Paid' : nextPaid > 0 ? 'Partial' : 'Unpaid';
      const updated: Purchase = {
        ...order,
        paidAmount: nextPaid,
        dueAmount: nextDue,
        paymentStatus: nextStatus,
        lastPaymentDate: new Date().toISOString().slice(0, 10),
      };
      const nextPurchases = [...db.purchases];
      nextPurchases[idx] = updated;
      await persistDb({ ...db, purchases: nextPurchases });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  // Customers CRUD
  app.get('/api/customers', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), (_req, res) => {
    res.json(getDb().customers);
  });

  app.post('/api/customers', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const data = CustomerInputSchema.parse(req.body);
      const db = getDb();
      const maxPid = db.customers.reduce((max, c) => Math.max(max, Number(c.patientId.replace(/\D/g, '')) || 5550), 5550);
      const newCustomer = {
        id: makeId('cus'),
        patientId: `PID-${maxPid + 1}`,
        ...data,
        totalSpent: 0,
        visits: 0,
        lastVisit: new Date().toISOString().slice(0, 10),
      };
      await persistDb({ ...db, customers: [newCustomer, ...db.customers] });
      res.status(201).json(newCustomer);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.put('/api/customers/:id', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const data = CustomerInputSchema.parse(req.body);
      const db = getDb();
      const idx = db.customers.findIndex((c) => c.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Customer not found' });
        return;
      }
      const updated = { ...db.customers[idx], ...data };
      const customers = [...db.customers];
      customers[idx] = updated;
      await persistDb({ ...db, customers });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/customers/:id', requireRoles('Super Admin'), async (req, res) => {
    const db = getDb();
    await persistDb({ ...db, customers: db.customers.filter((c) => c.id !== req.params.id) });
    res.json({ deleted: true });
  });

  // Lab Tests (Baaritaanno) CRUD & Today Summary
  const buildLabTestsSummary = (allTests: LabTest[]): LabTestsSummary => {
    const today = new Date().toISOString().slice(0, 10);
    const todayTests = allTests.filter((t) => t.sampleDate === today);
    return {
      totalToday: todayTests.length,
      pendingToday: todayTests.filter((t) => t.status === 'Pending').length,
      readyToday: todayTests.filter((t) => t.status === 'Ready').length,
      collectedToday: todayTests.filter((t) => t.status === 'Collected').length,
      allPending: allTests.filter((t) => t.status === 'Pending').length,
      allReady: allTests.filter((t) => t.status === 'Ready').length,
    };
  };

  app.get('/api/lab-tests', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), (req, res) => {
    const db = getDb();
    const allTests = [...(db.labTests ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const dateParam = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    let items = allTests;
    if (dateParam && dateParam !== 'all') {
      items = items.filter((t) => t.sampleDate === dateParam);
    }
    if (statusParam === 'Pending' || statusParam === 'Ready' || statusParam === 'Collected') {
      items = items.filter((t) => t.status === statusParam);
    }

    res.json({
      items,
      summary: buildLabTestsSummary(allTests),
    });
  });

  app.post('/api/lab-tests', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const data = LabTestCreateSchema.parse(req.body);
      const db = getDb();
      const existing = db.labTests ?? [];
      const userId = (req as Request & { userId?: string }).userId;
      const actor = db.users.find((u) => u.id === userId);
      const linkedCustomer = data.customerId ? db.customers.find((c) => c.id === data.customerId) : undefined;

      const maxNum = existing.reduce(
        (max, t) => Math.max(max, Number(t.testNumber.replace(/\D/g, '')) || 1000),
        1000,
      );
      const nowIso = new Date().toISOString();
      const sampleDate = data.sampleDate || nowIso.slice(0, 10);

      const newTest: LabTest = {
        id: makeId('lab'),
        testNumber: `LAB-${String(maxNum + 1).padStart(5, '0')}`,
        customerId: linkedCustomer?.id ?? '',
        patientName: linkedCustomer ? linkedCustomer.name : data.patientName,
        patientId: linkedCustomer?.patientId ?? '',
        phone: data.phone || linkedCustomer?.phone || '',
        testType: data.testType,
        sampleDate,
        createdAt: nowIso,
        status: data.status,
        resultSummary: data.resultSummary,
        notes: data.notes,
        fee: Number(data.fee.toFixed(2)),
        recordedBy: actor?.name ?? 'Staff',
        completedAt: data.status === 'Ready' || data.status === 'Collected' ? nowIso : undefined,
      };

      const nextTests = [newTest, ...existing];
      await persistDb({ ...db, labTests: nextTests });
      res.status(201).json({
        item: newTest,
        summary: buildLabTestsSummary(nextTests),
      });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.patch('/api/lab-tests/:id', requireRoles('Super Admin', 'Pharmacist', 'Cashier'), async (req, res) => {
    try {
      const patch = LabTestPatchSchema.parse(req.body);
      const db = getDb();
      const existing = db.labTests ?? [];
      const idx = existing.findIndex((t) => t.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Lab test record not found' });
        return;
      }
      const prev = existing[idx];
      const nextStatus = patch.status ?? prev.status;
      let completedAt = prev.completedAt;
      if (nextStatus === 'Pending') {
        completedAt = undefined;
      } else if ((nextStatus === 'Ready' || nextStatus === 'Collected') && !completedAt) {
        completedAt = new Date().toISOString();
      }
      const updated: LabTest = {
        ...prev,
        ...patch,
        status: nextStatus,
        fee: patch.fee !== undefined ? Number(patch.fee.toFixed(2)) : prev.fee,
        completedAt,
      };
      const nextTests = [...existing];
      nextTests[idx] = updated;
      await persistDb({ ...db, labTests: nextTests });
      res.json({
        item: updated,
        summary: buildLabTestsSummary(nextTests),
      });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/lab-tests/:id', requireRoles('Super Admin', 'Pharmacist'), async (req, res) => {
    const db = getDb();
    const existing = db.labTests ?? [];
    const idx = existing.findIndex((t) => t.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Lab test record not found' });
      return;
    }
    const nextTests = existing.filter((t) => t.id !== req.params.id);
    await persistDb({ ...db, labTests: nextTests });
    res.json({ deleted: true, summary: buildLabTestsSummary(nextTests) });
  });

  // Suppliers CRUD
  app.get('/api/suppliers', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), (_req, res) => {
    res.json(getDb().suppliers);
  });

  app.post('/api/suppliers', requireRoles('Super Admin', 'Inventory Manager'), async (req, res) => {
    try {
      const data = SupplierInputSchema.parse(req.body);
      const db = getDb();
      const newSupplier = {
        id: makeId('sup'),
        ...data,
        activeOrders: 0,
        totalPurchased: 0,
      };
      await persistDb({ ...db, suppliers: [newSupplier, ...db.suppliers] });
      res.status(201).json(newSupplier);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.put('/api/suppliers/:id', requireRoles('Super Admin', 'Inventory Manager'), async (req, res) => {
    try {
      const data = SupplierInputSchema.parse(req.body);
      const db = getDb();
      const idx = db.suppliers.findIndex((s) => s.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'Supplier not found' });
        return;
      }
      const updated = { ...db.suppliers[idx], ...data };
      const suppliers = [...db.suppliers];
      suppliers[idx] = updated;
      await persistDb({ ...db, suppliers });
      res.json(updated);
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/suppliers/:id', requireRoles('Super Admin', 'Inventory Manager'), async (req, res) => {
    const db = getDb();
    await persistDb({ ...db, suppliers: db.suppliers.filter((s) => s.id !== req.params.id) });
    res.json({ deleted: true });
  });

  // Reports
  app.get('/api/reports/sales', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), (req, res) => {
    const db = getDb();
    const startStr = typeof req.query.start === 'string' ? req.query.start : '';
    const endStr = typeof req.query.end === 'string' ? req.query.end : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const userId = typeof req.query.userId === 'string' ? req.query.userId : '';

    const medMap = new Map(db.medicines.map((m) => [m.id, m]));
    const categories = Array.from(new Set(db.medicines.map((m) => m.category))).sort();

    let filtered = [...db.sales];
    if (startStr) {
      const startDate = new Date(`${startStr}T00:00:00.000Z`);
      filtered = filtered.filter((s) => new Date(s.createdAt) >= startDate);
    }
    if (endStr) {
      const endDate = new Date(`${endStr}T23:59:59.999Z`);
      filtered = filtered.filter((s) => new Date(s.createdAt) <= endDate);
    }
    if (userId) {
      filtered = filtered.filter((s) => s.cashierId === userId);
    }
    if (category) {
      filtered = filtered.filter((s) =>
        s.items.some((i) => medMap.get(i.medicineId)?.category === category),
      );
    }

    filtered.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());

    const seriesMap = new Map<string, { sales: number; orders: number }>();
    let totalRevenue = 0;
    let totalUnits = 0;

    for (const s of filtered) {
      const dateKey = s.createdAt.slice(0, 10);
      const bucket = seriesMap.get(dateKey) ?? { sales: 0, orders: 0 };
      bucket.sales = Number((bucket.sales + s.total).toFixed(2));
      bucket.orders += 1;
      seriesMap.set(dateKey, bucket);
      totalRevenue += s.total;
      totalUnits += s.items.reduce((sum, i) => sum + i.quantity, 0);
    }

    const payload: SalesReportPayload = {
      summary: {
        totalRevenue: Number(totalRevenue.toFixed(2)),
        totalOrders: filtered.length,
        averageOrderValue: filtered.length > 0 ? Number((totalRevenue / filtered.length).toFixed(2)) : 0,
        totalUnits,
      },
      series: Array.from(seriesMap.entries()).map(([date, st]) => ({
        date,
        label: formatShortDate(date),
        sales: st.sales,
        orders: st.orders,
      })),
      orders: [...filtered].reverse().map((s) => ({
        id: s.id,
        invoiceNumber: s.invoiceNumber,
        createdAt: s.createdAt,
        customerName: s.customerName,
        cashierName: s.cashierName,
        categorySummary:
          Array.from(new Set(s.items.map((i) => medMap.get(i.medicineId)?.category ?? 'General'))).join(', ') ||
          'General',
        total: s.total,
        paymentStatus: s.paymentStatus,
        paymentMethod: s.paymentMethod,
      })),
      categories,
      users: db.users.map((u) => ({ id: u.id, name: u.name })),
    };

    res.json(payload);
  });

  app.get('/api/reports/payments', requireRoles('Super Admin'), (req, res) => {
    const db = getDb();
    const statusFilter = typeof req.query.status === 'string' ? req.query.status : '';
    const methodFilter = typeof req.query.method === 'string' ? req.query.method : '';

    let filtered = [...db.sales];
    if (statusFilter) filtered = filtered.filter((s) => s.paymentStatus === statusFilter);
    if (methodFilter) filtered = filtered.filter((s) => s.paymentMethod === methodFilter);

    let received = 0;
    let pending = 0;
    let overdue = 0;
    const methodTotals: Record<Sale['paymentMethod'], { amount: number; count: number }> = {
      Cash: { amount: 0, count: 0 },
      Card: { amount: 0, count: 0 },
      Code: { amount: 0, count: 0 },
    };

    for (const s of filtered) {
      methodTotals[s.paymentMethod].amount = Number((methodTotals[s.paymentMethod].amount + s.total).toFixed(2));
      methodTotals[s.paymentMethod].count += 1;
      if (s.paymentStatus === 'Received') received += s.total;
      else if (s.paymentStatus === 'Pending') {
        received += s.receivedAmount;
        pending += s.dueAmount;
      } else {
        overdue += s.dueAmount || s.total;
      }
    }

    const payload: PaymentsReportPayload = {
      summary: {
        received: Number(received.toFixed(2)),
        pending: Number(pending.toFixed(2)),
        overdue: Number(overdue.toFixed(2)),
        total: Number((received + pending + overdue).toFixed(2)),
      },
      byMethod: (['Cash', 'Card', 'Code'] as const).map((method) => ({
        method,
        amount: methodTotals[method].amount,
        count: methodTotals[method].count,
      })),
      transactions: [...filtered]
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map((s) => ({
          id: s.id,
          invoiceNumber: s.invoiceNumber,
          customerName: s.customerName,
          createdAt: s.createdAt,
          paymentMethod: s.paymentMethod,
          paymentStatus: s.paymentStatus,
          total: s.total,
          receivedAmount: s.receivedAmount,
          dueAmount: s.dueAmount,
        })),
    };

    res.json(payload);
  });

  app.get('/api/reports/expiry', requireRoles('Super Admin', 'Pharmacist', 'Inventory Manager'), (req, res) => {
    const db = getDb();
    const maxDaysRaw = typeof req.query.maxDays === 'string' ? req.query.maxDays.trim() : '';
    const batchRaw = safeLower(req.query.batch);

    const allEnriched = db.medicines
      .map((m) => {
        const daysLeft = daysUntilExpiry(m.expiryDate);
        const valueAtRisk = Number((m.stock * m.costPrice).toFixed(2));
        const riskStatus: ExpiryAuditReportPayload['items'][number]['riskStatus'] =
          daysLeft < 0
            ? 'Expired'
            : daysLeft <= 30
              ? 'Critical (≤30d)'
              : daysLeft <= 90
                ? 'Warning (≤90d)'
                : 'Monitor';
        return {
          id: m.id,
          name: m.name,
          genericName: m.genericName,
          dosage: m.dosage,
          category: m.category,
          batchNumber: m.batchNumber,
          rackLocation: m.rackLocation,
          supplierName: m.supplierName,
          expiryDate: m.expiryDate,
          daysLeft,
          stock: m.stock,
          costPrice: m.costPrice,
          price: m.price,
          valueAtRisk,
          riskStatus,
        };
      })
      .sort((a, b) => a.daysLeft - b.daysLeft);

    const batches = Array.from(new Set(allEnriched.map((i) => i.batchNumber).filter(Boolean))).sort();

    let filtered = allEnriched;
    if (batchRaw) {
      filtered = filtered.filter((i) => i.batchNumber.toLowerCase().includes(batchRaw));
    }
    if (maxDaysRaw === 'expired') {
      filtered = filtered.filter((i) => i.daysLeft < 0);
    } else if (maxDaysRaw !== '' && maxDaysRaw !== 'all') {
      const limit = Number(maxDaysRaw);
      if (Number.isFinite(limit)) {
        filtered = filtered.filter((i) => i.daysLeft <= limit);
      }
    }

    const expiredItems = filtered.filter((i) => i.daysLeft < 0);
    const critItems = filtered.filter((i) => i.daysLeft >= 0 && i.daysLeft <= 30);
    const warnItems = filtered.filter((i) => i.daysLeft > 30 && i.daysLeft <= 90);
    const laterItems = filtered.filter((i) => i.daysLeft > 90);

    const atRiskItems = filtered.filter((i) => i.daysLeft <= 90);
    const payload: ExpiryAuditReportPayload = {
      summary: {
        totalItems: filtered.length,
        expiredCount: expiredItems.length,
        expiring30Count: critItems.length,
        expiring90Count: warnItems.length,
        atRiskUnits: atRiskItems.reduce((sum, i) => sum + i.stock, 0),
        atRiskValue: Number(atRiskItems.reduce((sum, i) => sum + i.valueAtRisk, 0).toFixed(2)),
      },
      buckets: [
        {
          label: 'Expired',
          count: expiredItems.length,
          value: Number(expiredItems.reduce((s, i) => s + i.valueAtRisk, 0).toFixed(2)),
          tone: 'red',
        },
        {
          label: '0–30 Days',
          count: critItems.length,
          value: Number(critItems.reduce((s, i) => s + i.valueAtRisk, 0).toFixed(2)),
          tone: 'amber',
        },
        {
          label: '31–90 Days',
          count: warnItems.length,
          value: Number(warnItems.reduce((s, i) => s + i.valueAtRisk, 0).toFixed(2)),
          tone: 'blue',
        },
        {
          label: '> 90 Days',
          count: laterItems.length,
          value: Number(laterItems.reduce((s, i) => s + i.valueAtRisk, 0).toFixed(2)),
          tone: 'slate',
        },
      ],
      items: filtered,
      batches,
    };

    res.json(payload);
  });

  // Users CRUD — Super Admin only (password hashes never leave server)
  app.get('/api/users', requireRoles('Super Admin'), (_req, res) => {
    res.json(getDb().users.map(sanitizeUser));
  });

  app.post('/api/users', requireRoles('Super Admin'), async (req, res) => {
    try {
      const data = UserCreateSchema.parse(req.body);
      const db = getDb();
      if (db.users.some((u) => u.email.toLowerCase() === data.email.toLowerCase())) {
        res.status(409).json({ error: 'A staff account with that email already exists.' });
        return;
      }
      const user = {
        id: makeId('usr'),
        name: data.name,
        email: data.email,
        role: data.role,
        active: true,
        counter: data.counter,
        lastActive: new Date().toISOString(),
        passwordHash: data.password ? hashPassword(data.password) : '',
      };
      await persistDb({ ...db, users: [...db.users, user] });
      res.status(201).json(sanitizeUser(user));
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.patch('/api/users/:id', requireRoles('Super Admin'), async (req, res) => {
    try {
      const data = UserPatchSchema.parse(req.body);
      const db = getDb();
      const idx = db.users.findIndex((u) => u.id === req.params.id);
      if (idx === -1) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      const existing = db.users[idx];
      const nextRole = data.role ?? existing.role;
      const nextActive = data.active ?? existing.active;
      const authedUserId = (req as Request & { userId?: string }).userId;
      if (existing.id === authedUserId && nextActive === false) {
        res.status(400).json({ error: 'You cannot deactivate your own active account.' });
        return;
      }
      if (existing.id === authedUserId && existing.role === 'Super Admin' && nextRole !== 'Super Admin') {
        res.status(400).json({ error: 'You cannot remove your own Super Admin role.' });
        return;
      }
      if (
        existing.role === 'Super Admin' &&
        existing.active &&
        (nextRole !== 'Super Admin' || !nextActive)
      ) {
        const otherActiveAdmins = db.users.filter(
          (u) => u.id !== existing.id && u.role === 'Super Admin' && u.active,
        );
        if (otherActiveAdmins.length === 0) {
          res.status(400).json({ error: 'At least one active Super Admin account must remain.' });
          return;
        }
      }
      const updated = {
        ...existing,
        name: data.name ?? existing.name,
        role: nextRole,
        counter: data.counter ?? existing.counter,
        active: nextActive,
        passwordHash: data.password ? hashPassword(data.password) : existing.passwordHash,
      };
      const users = [...db.users];
      users[idx] = updated;
      await persistDb({ ...db, users });
      res.json(sanitizeUser(updated));
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  app.delete('/api/users/:id', requireRoles('Super Admin'), async (req, res) => {
    const db = getDb();
    const target = db.users.find((u) => u.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const authedUserId = (req as Request & { userId?: string }).userId;
    if (target.id === authedUserId) {
      res.status(400).json({ error: 'You cannot delete your own signed-in account.' });
      return;
    }
    if (target.role === 'Super Admin' && target.active) {
      const otherActiveAdmins = db.users.filter(
        (u) => u.id !== target.id && u.role === 'Super Admin' && u.active,
      );
      if (otherActiveAdmins.length === 0) {
        res.status(400).json({ error: 'At least one active Super Admin account must remain.' });
        return;
      }
    }
    if (db.users.length <= 1) {
      res.status(400).json({ error: 'At least one staff account must remain.' });
      return;
    }
    await persistDb({ ...db, users: db.users.filter((u) => u.id !== req.params.id) });
    res.json({ deleted: true });
  });

  // Settings (read allowed for currency/counters; update Super Admin only)
  app.get('/api/settings', (_req, res) => {
    res.json({ ...getDb().settings, databaseMode: getDatabaseMode() });
  });

  app.put('/api/settings', requireRoles('Super Admin'), async (req, res) => {
    try {
      const data = SettingsInputSchema.parse(req.body);
      const db = getDb();
      await persistDb({ ...db, settings: data });
      res.json({ ...data, databaseMode: getDatabaseMode() });
    } catch (err) {
      res.status(400).json({ error: parseErrorMessage(err) });
    }
  });

  // Return JSON 404 for unknown API paths
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  // Global error handler for API
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const distIndex = path.resolve(distDir, 'index.html');
  const shouldServeStatic = isProduction;

  if (!shouldServeStatic) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (fs.existsSync(distIndex)) {
        app.use(express.static(distDir));
        app.get('*', (_req, res) => {
          res.sendFile(distIndex);
        });
      } else {
        throw err;
      }
    }
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(distIndex);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PharmaCare server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PharmaCare server:', err);
  process.exit(1);
});
