# PharmaCare Mogadishu — Pharmacy Management System

A full-stack MERN-architecture Pharmacy Management System tailored for daily dispensing counters in Somalia (Muqdisho, Hargeysa, Garoowe, and Kismaayo).

## Tech Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Vite 8, Recharts, Lucide Icons
- **Backend:** Node.js, Express 4, Zod validation, salted `scrypt` password hashing, HMAC-signed Bearer tokens
- **Database:** MongoDB (via Mongoose) with automatic local JSON persistence fallback (`./data/pharmacare.json`)

## Key Features

- **Executive Dashboard:** Sales, purchases, profit, customer counts, low-stock alerts, revenue chart, top-selling medicines, and payment breakdown.
- **Point of Sale (POS):** Patient queue checkout, alternative medicine lookup, simulated camera **Barcode Scanner** modal, Cash/Card/Code payment options, and automatic server-side pricing & stock deduction.
- **Inventory Management:** Full SKU tracking by batch number, rack location, cost/selling price, expiry date, reorder level, filtering, and CSV export.
- **Sales & Invoices:** Complete invoice ledger with balance collection and itemized receipt view.
- **Purchases & Suppliers:** Create supplier purchase orders and receive deliveries directly into shelf stock.
- **Customers & Patients:** Patient directory with loyalty membership status, visit history, and total spend.
- **Reports:**
  - **Sales Report:** Date range, medicine group, and staff filters with trend chart and CSV export.
  - **Payments Report:** Admin-only collection ledger by method and status.
  - **Expiry Audit:** Filter by remaining days (`Expired`, `≤ 30`, `≤ 60`, `≤ 90`, `≤ 180` days) and batch number, with risk-value KPIs, window bar chart, and CSV export.
- **Authentication & RBAC:** First-run admin setup, Sign In, 2-step Forgot Password flow, Sign Out, self-lockout protection for Super Admin, and strict Admin vs. User role enforcement on both UI and API routes.
- **Low-Light Dark Mode:** Persistent clinical dark/light theme toggle in the top header bar, Sign In screen, and Settings view.

## Roles & Default Staff Accounts

Passwords are stored hashed (`scrypt`) and are never hardcoded. Configure or reset staff passwords from **User Management** while signed in as **Super Admin**.

| Role | Access Tier | Default Email | Permissions |
| --- | --- | --- | --- |
| **Super Admin** | Admin | `halima@pharmacare.so` | Full access to all modules, Payments Report, User Management, and Settings |
| **Pharmacist** | User | `abdirashid@pharmacare.so` | Dashboard, POS, Sales, Inventory (Add/Edit), Purchases, Customers (Add/Edit), Suppliers (View), Sales & Expiry Reports |
| **Cashier** | User | `layla@pharmacare.so` | POS, Sales, Inventory (View only), Customers (Add/Edit) |
| **Inventory Manager** | User | `daahir@pharmacare.so` | Dashboard, Inventory (Full), Purchases, Suppliers, Sales & Expiry Reports |

## Environment Variables

Copy `.env.example` and configure as needed:

```env
MONGODB_URI=       # Optional: MongoDB connection string (falls back to ./data/pharmacare.json if unset)
SESSION_SECRET=    # Optional: Secret for signing session tokens (defaults to in-memory CSPRNG)
```

## Scripts

```bash
npm install        # Install dependencies
npm run dev        # Start Express + Vite dev server on port 3000
npm run lint       # Run TypeScript check (tsc --noEmit)
npm run build      # Build production frontend bundle
npm start          # Run production server (node server.ts)
```

## Project Structure

```text
├── server.ts                # Express server, auth/RBAC middleware, REST API
├── server/
│   ├── models.ts            # Mongoose schemas
│   ├── seedData.ts          # Somalia-localized seed data
│   └── store.ts             # MongoDB + local JSON persistence layer
├── src/
│   ├── components/          # AppShell, Modal, BarcodeScannerModal, MedicineArt
│   ├── lib/                 # api.ts, rbac.ts, theme.ts, format.ts
│   ├── types/               # Shared TypeScript interfaces
│   └── views/               # Dashboard, POS, Inventory, Sales, Purchases, Customers, Suppliers, Reports, Users, Settings, Auth
└── index.html
```
