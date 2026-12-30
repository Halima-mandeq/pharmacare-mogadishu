import mongoose, { Schema } from 'mongoose';

const MedicineSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    genericName: { type: String, default: '' },
    dosage: { type: String, required: true },
    category: { type: String, required: true },
    productType: { type: String, enum: ['Medicine', 'Other'], default: 'Medicine' },
    batchNumber: { type: String, required: true },
    rackLocation: { type: String, default: 'A1S01' },
    price: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, required: true, min: 0 },
    stock: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, required: true, min: 0 },
    expiryDate: { type: String, required: true },
    supplierId: { type: String, default: '' },
    supplierName: { type: String, default: '' },
    form: {
      type: String,
      enum: ['Tablet', 'Capsule', 'Syrup', 'Injection', 'Inhaler', 'Ointment', 'Device'],
      default: 'Tablet',
    },
    alternativeIds: { type: [String], default: [] },
    accentTone: {
      type: String,
      enum: ['blue', 'emerald', 'amber', 'slate', 'rose'],
      default: 'blue',
    },
    updatedAt: { type: String, required: true },
  },
  { versionKey: false },
);

const CustomerSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    patientId: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    age: { type: Number, default: 30 },
    gender: { type: String, enum: ['M', 'F', 'Other'], default: 'M' },
    membershipActive: { type: Boolean, default: false },
    totalSpent: { type: Number, default: 0 },
    visits: { type: Number, default: 0 },
    lastVisit: { type: String, default: '' },
    notes: { type: String, default: '' },
  },
  { versionKey: false },
);

const SupplierSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    contactPerson: { type: String, required: true },
    phone: { type: String, required: true },
    email: { type: String, default: '' },
    city: { type: String, default: '' },
    paymentTerms: { type: String, default: 'Net 30' },
    activeOrders: { type: Number, default: 0 },
    totalPurchased: { type: Number, default: 0 },
  },
  { versionKey: false },
);

const SaleItemSchema = new Schema(
  {
    medicineId: { type: String, required: true },
    name: { type: String, required: true },
    dosage: { type: String, default: '' },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    costPrice: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const SaleSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    invoiceNumber: { type: String, required: true, unique: true },
    customerId: { type: String, required: true },
    customerName: { type: String, required: true },
    patientId: { type: String, default: '' },
    cashierId: { type: String, required: true },
    cashierName: { type: String, required: true },
    counter: { type: String, default: 'Pharmacy Counter 1' },
    items: { type: [SaleItemSchema], default: [] },
    subtotal: { type: Number, required: true },
    discountPercent: { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    total: { type: Number, required: true },
    receivedAmount: { type: Number, default: 0 },
    dueAmount: { type: Number, default: 0 },
    paymentMethod: { type: String, enum: ['Cash', 'Card', 'Code'], default: 'Cash' },
    paymentStatus: { type: String, enum: ['Received', 'Pending', 'Overdue'], default: 'Received' },
    createdAt: { type: String, required: true },
  },
  { versionKey: false },
);

const PurchaseItemSchema = new Schema(
  {
    medicineId: { type: String, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitCost: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const PurchaseSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, unique: true },
    supplierId: { type: String, required: true },
    supplierName: { type: String, required: true },
    items: { type: [PurchaseItemSchema], default: [] },
    totalCost: { type: Number, required: true },
    paidAmount: { type: Number, default: 0 },
    dueAmount: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['Paid', 'Partial', 'Unpaid'], default: 'Unpaid' },
    lastPaymentDate: { type: String },
    status: { type: String, enum: ['Ordered', 'Received', 'Cancelled'], default: 'Ordered' },
    orderedDate: { type: String, required: true },
    expectedDate: { type: String, required: true },
    receivedDate: { type: String },
  },
  { versionKey: false },
);

const QueueOrderSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    customerId: { type: String, required: true },
    customerName: { type: String, required: true },
    patientId: { type: String, required: true },
    age: { type: Number, default: 30 },
    gender: { type: String, enum: ['M', 'F', 'Other'], default: 'M' },
    phone: { type: String, default: '' },
    membershipActive: { type: Boolean, default: false },
    department: { type: String, enum: ['OPD', 'IPD', 'OT', 'Walk-In'], default: 'OPD' },
    medicineIds: {
      type: [{ medicineId: String, quantity: Number }],
      default: [],
    },
    createdAt: { type: String, required: true },
  },
  { versionKey: false },
);

const StaffUserSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    role: {
      type: String,
      enum: ['Super Admin', 'Pharmacist', 'Cashier', 'Inventory Manager'],
      default: 'Cashier',
    },
    active: { type: Boolean, default: true },
    counter: { type: String, default: 'Pharmacy Counter 1' },
    lastActive: { type: String, required: true },
    passwordHash: { type: String, default: '' },
  },
  { versionKey: false },
);

const SettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    pharmacyName: { type: String, default: 'PharmaCare Mogadishu' },
    address: { type: String, default: 'Wadada Maka Al-Mukarama, Hodan, Muqdisho, Soomaaliya' },
    phone: { type: String, default: '+252 61 520 4890' },
    email: { type: String, default: 'info@pharmacare.so' },
    currencySymbol: { type: String, default: '$' },
    taxRatePercent: { type: Number, default: 0 },
    defaultLowStockThreshold: { type: Number, default: 25 },
    expiryWarningDays: { type: Number, default: 90 },
    counters: {
      type: [String],
      default: ['Pharmacy Counter 1 (Hodan)', 'Pharmacy Counter 2 (Hamar Weyne)', 'Express Pickup'],
    },
    receiptFooter: {
      type: String,
      default: 'Waad ku mahadsan tahay kalsoonidaada — PharmaCare Mogadishu.',
    },
  },
  { versionKey: false },
);

const LabTestSchema = new Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    testNumber: { type: String, required: true, unique: true },
    customerId: { type: String, default: '' },
    patientName: { type: String, required: true },
    patientId: { type: String, default: '' },
    phone: { type: String, default: '' },
    testType: { type: String, required: true },
    sampleDate: { type: String, required: true, index: true },
    createdAt: { type: String, required: true },
    status: { type: String, enum: ['Pending', 'Ready', 'Collected'], default: 'Pending' },
    resultSummary: { type: String, default: '' },
    notes: { type: String, default: '' },
    fee: { type: Number, default: 0, min: 0 },
    recordedBy: { type: String, default: '' },
    completedAt: { type: String },
  },
  { versionKey: false },
);

export const MedicineModel = mongoose.models.Medicine || mongoose.model('Medicine', MedicineSchema);
export const CustomerModel = mongoose.models.Customer || mongoose.model('Customer', CustomerSchema);
export const SupplierModel = mongoose.models.Supplier || mongoose.model('Supplier', SupplierSchema);
export const SaleModel = mongoose.models.Sale || mongoose.model('Sale', SaleSchema);
export const PurchaseModel = mongoose.models.Purchase || mongoose.model('Purchase', PurchaseSchema);
export const QueueOrderModel = mongoose.models.QueueOrder || mongoose.model('QueueOrder', QueueOrderSchema);
export const LabTestModel = mongoose.models.LabTest || mongoose.model('LabTest', LabTestSchema);
export const StaffUserModel = mongoose.models.StaffUser || mongoose.model('StaffUser', StaffUserSchema);
export const SettingsModel = mongoose.models.Settings || mongoose.model('Settings', SettingsSchema);
