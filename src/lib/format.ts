import type { Medicine, StockStatus } from '../types/pharmacy';

export function formatCurrency(amount: number, symbol = '$'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(isoOrDate: string): string {
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return isoOrDate;
  return d.toLocaleDateString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getStockStatus(medicine: Pick<Medicine, 'stock' | 'reorderLevel' | 'expiryDate'>): StockStatus {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(medicine.expiryDate);
  if (!Number.isNaN(exp.getTime()) && exp.getTime() < today.getTime()) {
    return 'Expired';
  }
  if (medicine.stock <= 0) return 'Out of Stock';
  if (medicine.stock <= medicine.reorderLevel) return 'Low Stock';
  return 'In Stock';
}

export function getStatusTextClass(status: string): string {
  switch (status) {
    case 'In Stock':
    case 'Received':
    case 'Active':
    case 'Ready':
    case 'Paid':
      return 'text-[#15803D] font-medium';
    case 'Collected':
      return 'text-[#2563EB] font-medium';
    case 'Low Stock':
    case 'Pending':
    case 'Ordered':
    case 'Partial':
      return 'text-[#B45309] font-medium';
    case 'Out of Stock':
    case 'Expired':
    case 'Overdue':
    case 'Cancelled':
    case 'Inactive':
    case 'Unpaid':
      return 'text-[#DC2626] font-medium';
    default:
      return 'text-slate-700 font-medium';
  }
}

export function getDaysLeft(expiryDate: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  exp.setHours(0, 0, 0, 0);
  if (Number.isNaN(exp.getTime())) return 999;
  return Math.ceil((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>): void {
  const escapeCell = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function getInitials(name: string): string {
  return name
    .replace(/^Dr\.\s*/i, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}
