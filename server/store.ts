import fs from 'fs';
import mongoose from 'mongoose';
import os from 'os';
import path from 'path';
import type { Medicine, PharmacySettings, StockStatus } from '../src/types/pharmacy.ts';
import {
  CustomerModel,
  LabTestModel,
  MedicineModel,
  PurchaseModel,
  QueueOrderModel,
  SaleModel,
  SettingsModel,
  StaffUserModel,
  SupplierModel,
} from './models.ts';
import { createSeedDatabase, type PharmacyDatabase, type StoredStaffUser } from './seedData.ts';

function resolveDataDir(): string {
  const preferred = path.resolve(process.cwd(), 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.resolve(os.tmpdir(), 'pharmacare-data');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

const DATA_DIR = resolveDataDir();
const DATA_FILE = path.resolve(DATA_DIR, 'pharmacare.json');

let mode: 'mongodb' | 'local-store' = 'local-store';
let cachedDb: PharmacyDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureSafeDataPath(): string {
  const resolved = path.resolve(DATA_FILE);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Resolved data path escaped storage directory');
  }
  return resolved;
}

export function getDatabaseMode(): 'mongodb' | 'local-store' {
  return mode;
}

export function getStockStatus(medicine: Pick<Medicine, 'stock' | 'reorderLevel' | 'expiryDate'>): StockStatus {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(medicine.expiryDate);
  if (!Number.isNaN(exp.getTime()) && exp.getTime() < today.getTime()) {
    return 'Expired';
  }
  if (medicine.stock <= 0) {
    return 'Out of Stock';
  }
  if (medicine.stock <= medicine.reorderLevel) {
    return 'Low Stock';
  }
  return 'In Stock';
}

export function daysUntilExpiry(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  if (Number.isNaN(exp.getTime())) return 999;
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function stripMongoInternal<T extends Record<string, unknown>>(doc: T): Omit<T, '_id'> {
  const copy = { ...doc };
  delete (copy as { _id?: unknown })._id;
  delete (copy as { key?: unknown }).key;
  return copy;
}

async function seedMongoIfEmpty(seed: PharmacyDatabase): Promise<void> {
  const medCount = await MedicineModel.countDocuments();
  if (medCount > 0) return;

  await Promise.all([
    MedicineModel.insertMany(seed.medicines),
    CustomerModel.insertMany(seed.customers),
    SupplierModel.insertMany(seed.suppliers),
    SaleModel.insertMany(seed.sales),
    PurchaseModel.insertMany(seed.purchases),
    QueueOrderModel.insertMany(seed.queue),
    LabTestModel.insertMany(seed.labTests),
    StaffUserModel.insertMany(seed.users),
    SettingsModel.updateOne({ key: 'default' }, { $set: { key: 'default', ...seed.settings } }, { upsert: true }),
  ]);
}

async function loadFromMongo(): Promise<PharmacyDatabase> {
  const [medicines, customers, suppliers, sales, purchases, queue, labTests, users, settingsDoc] = await Promise.all([
    MedicineModel.find().lean(),
    CustomerModel.find().lean(),
    SupplierModel.find().lean(),
    SaleModel.find().lean(),
    PurchaseModel.find().lean(),
    QueueOrderModel.find().lean(),
    LabTestModel.find().lean(),
    StaffUserModel.find().lean(),
    SettingsModel.findOne({ key: 'default' }).lean(),
  ]);

  const seed = createSeedDatabase();
  const settings: PharmacySettings = settingsDoc
    ? (stripMongoInternal(settingsDoc as Record<string, unknown>) as unknown as PharmacySettings)
    : seed.settings;

  return {
    medicines: medicines.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as Medicine),
    customers: customers.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['customers'][number]),
    suppliers: suppliers.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['suppliers'][number]),
    sales: sales.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['sales'][number]),
    purchases: purchases.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['purchases'][number]),
    queue: queue.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['queue'][number]),
    labTests: labTests.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as PharmacyDatabase['labTests'][number]),
    users: users.map((d) => stripMongoInternal(d as Record<string, unknown>) as unknown as StoredStaffUser),
    settings,
  };
}

function loadFromFile(): PharmacyDatabase {
  const filePath = ensureSafeDataPath();
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(filePath)) {
    const seed = createSeedDatabase();
    fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PharmacyDatabase>;
    const seed = createSeedDatabase();
    return {
      medicines: Array.isArray(parsed.medicines) ? parsed.medicines : seed.medicines,
      customers: Array.isArray(parsed.customers) ? parsed.customers : seed.customers,
      suppliers: Array.isArray(parsed.suppliers) ? parsed.suppliers : seed.suppliers,
      sales: Array.isArray(parsed.sales) ? parsed.sales : seed.sales,
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : seed.purchases,
      queue: Array.isArray(parsed.queue) ? parsed.queue : seed.queue,
      labTests: Array.isArray(parsed.labTests) ? parsed.labTests : seed.labTests,
      users: Array.isArray(parsed.users) ? parsed.users : seed.users,
      settings: parsed.settings ? { ...seed.settings, ...parsed.settings } : seed.settings,
    };
  } catch {
    const seed = createSeedDatabase();
    fs.writeFileSync(filePath, JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

export async function initDatabase(): Promise<void> {
  // Always load local store synchronously first so HTTP health checks pass immediately
  mode = 'local-store';
  cachedDb = loadFromFile();

  const uri = process.env.MONGODB_URI?.trim();
  if (uri) {
    void mongoose
      .connect(uri, { serverSelectionTimeoutMS: 4000 })
      .then(async () => {
        await seedMongoIfEmpty(createSeedDatabase());
        cachedDb = await loadFromMongo();
        mode = 'mongodb';
        console.log('Connected to MongoDB via Mongoose.');
      })
      .catch((err) => {
        console.warn(
          'MongoDB connection unavailable; continuing with local persistent store.',
          (err as Error).message,
        );
      });
  } else {
    console.log('Using local persistent JSON store at ./data/pharmacare.json');
  }
}

export function getDb(): PharmacyDatabase {
  if (!cachedDb) {
    cachedDb = loadFromFile();
  }
  return cachedDb;
}

export function persistDb(next: PharmacyDatabase): Promise<void> {
  cachedDb = next;
  writeQueue = writeQueue.then(async () => {
    if (mode === 'mongodb' && mongoose.connection.readyState === 1) {
      // Sync updated snapshot cleanly to MongoDB collections
      await Promise.all([
        syncCollection(MedicineModel, next.medicines),
        syncCollection(CustomerModel, next.customers),
        syncCollection(SupplierModel, next.suppliers),
        syncCollection(SaleModel, next.sales),
        syncCollection(PurchaseModel, next.purchases),
        syncCollection(QueueOrderModel, next.queue),
        syncCollection(LabTestModel, next.labTests),
        syncCollection(StaffUserModel, next.users),
        SettingsModel.updateOne(
          { key: 'default' },
          { $set: { key: 'default', ...next.settings } },
          { upsert: true },
        ),
      ]);
      return;
    }

    const filePath = ensureSafeDataPath();
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = `${filePath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(next, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
  });
  return writeQueue;
}

async function syncCollection<T extends { id: string }>(
  model: mongoose.Model<unknown>,
  docs: T[],
): Promise<void> {
  const ids = docs.map((d) => d.id);
  await model.deleteMany({ id: { $nin: ids } });
  if (docs.length > 0) {
    await model.bulkWrite(
      docs.map((doc) => ({
        updateOne: {
          filter: { id: doc.id },
          update: { $set: doc },
          upsert: true,
        },
      })),
    );
  }
}

export function sanitizeUser(user: StoredStaffUser) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    counter: user.counter,
    lastActive: user.lastActive,
    hasPassword: Boolean(user.passwordHash),
  };
}
