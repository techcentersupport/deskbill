import type {
  BillingUnit,
  BusinessProfile,
  ComputedTotals,
  Invoice,
  InvoiceStatus,
  PaymentTerms,
} from '../types';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseISO: string, days: number): string {
  const parts = baseISO.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return todayISO();
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  date.setDate(date.getDate() + days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function computeDueDate(issueDate: string, terms: PaymentTerms, currentDueDate: string): string {
  switch (terms) {
    case 'receipt':
      return issueDate;
    case 'net7':
      return addDaysISO(issueDate, 7);
    case 'net15':
      return addDaysISO(issueDate, 15);
    case 'net30':
      return addDaysISO(issueDate, 30);
    case 'net60':
      return addDaysISO(issueDate, 60);
    case 'custom':
    default:
      return currentDueDate || issueDate;
  }
}

export function getTermsLabel(terms: PaymentTerms): string {
  switch (terms) {
    case 'receipt':
      return 'Due on Receipt';
    case 'net7':
      return 'Net 7';
    case 'net15':
      return 'Net 15';
    case 'net30':
      return 'Net 30';
    case 'net60':
      return 'Net 60';
    case 'custom':
      return 'Custom';
  }
}

export function getUnitLabel(unit: BillingUnit): string {
  switch (unit) {
    case 'hr':
      return 'hr';
    case 'ea':
      return 'ea';
    case 'flat':
      return 'flat';
    case 'day':
      return 'day';
  }
}

export function formatDisplayDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return iso;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatCurrency(amount: number, currency = 'USD'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(safe);
  } catch {
    return `$${safe.toFixed(2)}`;
  }
}

export function formatInvoiceNumber(prefix: string, seq: number): string {
  const cleanPrefix = prefix.trim();
  const padded = String(Math.max(1, Math.floor(seq || 1))).padStart(4, '0');
  return cleanPrefix ? `${cleanPrefix}${padded}` : padded;
}

export function isInvoiceOverdue(invoice: Invoice): boolean {
  if (invoice.status === 'paid' || invoice.status === 'draft') return false;
  if (!invoice.dueDate) return false;
  return invoice.dueDate < todayISO();
}

export function getEffectiveStatus(invoice: Invoice): InvoiceStatus {
  if (invoice.status === 'paid') return 'paid';
  if (invoice.status === 'overdue' || isInvoiceOverdue(invoice)) return 'overdue';
  return invoice.status;
}

export function getStatusLabel(status: InvoiceStatus): string {
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'sent':
      return 'Sent';
    case 'paid':
      return 'Paid';
    case 'overdue':
      return 'Overdue';
  }
}

export function calculateInvoiceTotals(invoice: Invoice): ComputedTotals {
  const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

  let subtotal = 0;
  let taxableRaw = 0;

  for (const item of invoice.items) {
    const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
    const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
    const lineTotal = round2(qty * rate);
    subtotal += lineTotal;
    if (item.taxable) {
      taxableRaw += lineTotal;
    }
  }

  subtotal = round2(subtotal);

  let discountAmount = 0;
  const rawDisc = Number.isFinite(invoice.discountValue) ? Math.max(0, invoice.discountValue) : 0;
  if (invoice.discountType === 'percent') {
    discountAmount = round2(subtotal * (Math.min(100, rawDisc) / 100));
  } else {
    discountAmount = round2(Math.min(subtotal, rawDisc));
  }

  const ratio = subtotal > 0 ? Math.max(0, (subtotal - discountAmount) / subtotal) : 0;
  const taxableSubtotal = round2(taxableRaw * ratio);

  const safeTaxRate =
    invoice.taxEnabled && Number.isFinite(invoice.taxRate) ? Math.max(0, invoice.taxRate) : 0;
  const taxAmount = round2(taxableSubtotal * (safeTaxRate / 100));
  const total = round2(Math.max(0, subtotal - discountAmount) + taxAmount);

  const paid =
    invoice.status === 'paid'
      ? total
      : round2(Math.min(total, Number.isFinite(invoice.amountPaid) ? Math.max(0, invoice.amountPaid) : 0));
  const balanceDue = round2(Math.max(0, total - paid));

  return {
    subtotal,
    discountAmount,
    taxableSubtotal,
    taxAmount,
    total,
    amountPaid: paid,
    balanceDue,
  };
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeImageDataUrl(url: string): string {
  if (!url) return '';
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(url)) {
    return url;
  }
  return '';
}

export function buildStandaloneInvoiceHtml(invoice: Invoice, profile: BusinessProfile): string {
  const totals = calculateInvoiceTotals(invoice);
  const currency = profile.currency || 'USD';
  const accent = /^#[0-9a-fA-F]{6}$/.test(profile.invoiceAccent) ? profile.invoiceAccent : '#1d4ed8';
  const status = getEffectiveStatus(invoice);
  const safeLogo = sanitizeImageDataUrl(profile.logoDataUrl);

  const rowsHtml = invoice.items
    .map((item) => {
      const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
      const rate = Number.isFinite(item.rate) ? item.rate : 0;
      const lineTotal = Math.round(qty * rate * 100) / 100;
      return `
        <tr>
          <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;vertical-align:top;">
            <div style="font-weight:600;color:#111827;">${escapeHtml(item.description || 'Service')}</div>
            ${item.details ? `<div style="margin-top:3px;font-size:12px;color:#4b5563;white-space:pre-line;">${escapeHtml(item.details)}</div>` : ''}
          </td>
          <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(String(qty))} ${escapeHtml(getUnitLabel(item.unit))}</td>
          <td style="padding:12px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(formatCurrency(rate, currency))}</td>
          <td style="padding:12px 0;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(formatCurrency(lineTotal, currency))}</td>
        </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Invoice ${escapeHtml(invoice.invoiceNumber)}</title>
  <style>
    body { margin: 0; padding: 32px 16px; background: #f6f7f9; color: #111827; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.5; }
    .sheet { max-width: 780px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e5eb; padding: 48px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    @media print {
      @page { margin: 0.45in; }
      body { padding: 0; background: #fff; }
      .sheet { border: none; padding: 0; max-width: none; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <header style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:28px;border-bottom:2px solid ${accent};">
      <div>
        ${safeLogo ? `<img src="${safeLogo}" alt="Logo" style="max-height:48px;max-width:180px;object-fit:contain;margin-bottom:10px;display:block;" />` : ''}
        <div style="font-size:22px;font-weight:700;letter-spacing:-0.02em;">${escapeHtml(profile.fullName || 'Your Name')}</div>
        ${profile.businessSubtitle ? `<div style="font-size:13px;color:#4b5563;margin-top:2px;">${escapeHtml(profile.businessSubtitle)}</div>` : ''}
        <div style="font-size:12px;color:#4b5563;margin-top:10px;white-space:pre-line;">${escapeHtml(
          [profile.address, profile.phone, profile.email, profile.website, profile.taxId ? `Tax ID: ${profile.taxId}` : '']
            .filter(Boolean)
            .join('\n')
        )}</div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:28px;font-weight:700;letter-spacing:-0.03em;color:${accent};">Invoice</div>
        <div class="mono" style="font-size:14px;font-weight:600;margin-top:4px;">${escapeHtml(invoice.invoiceNumber)}</div>
        <div style="font-size:12px;color:#4b5563;margin-top:6px;">Status: ${escapeHtml(getStatusLabel(status))}</div>
      </div>
    </header>

    <section style="display:flex;justify-content:space-between;gap:24px;margin:28px 0 32px;flex-wrap:wrap;">
      <div style="min-width:220px;">
        <div style="font-size:11px;font-weight:600;color:#6b7280;margin-bottom:6px;">Bill To</div>
        <div style="font-size:15px;font-weight:600;">${escapeHtml(invoice.clientName || 'Client Name')}</div>
        ${invoice.clientCompany ? `<div style="font-size:13px;color:#374151;">${escapeHtml(invoice.clientCompany)}</div>` : ''}
        <div style="font-size:13px;color:#4b5563;margin-top:4px;white-space:pre-line;">${escapeHtml(
          [invoice.clientAddress, invoice.clientPhone, invoice.clientEmail].filter(Boolean).join('\n')
        )}</div>
      </div>
      <div style="min-width:220px;">
        <table style="width:100%;font-size:13px;border-collapse:collapse;">
          <tr><td style="padding:3px 16px 3px 0;color:#6b7280;">Issue Date</td><td class="mono" style="text-align:right;padding:3px 0;">${escapeHtml(formatDisplayDate(invoice.issueDate))}</td></tr>
          <tr><td style="padding:3px 16px 3px 0;color:#6b7280;">Due Date</td><td class="mono" style="text-align:right;padding:3px 0;font-weight:600;">${escapeHtml(formatDisplayDate(invoice.dueDate))}</td></tr>
          <tr><td style="padding:3px 16px 3px 0;color:#6b7280;">Terms</td><td style="text-align:right;padding:3px 0;">${escapeHtml(getTermsLabel(invoice.paymentTerms))}</td></tr>
          ${invoice.reference ? `<tr><td style="padding:3px 16px 3px 0;color:#6b7280;">Reference</td><td class="mono" style="text-align:right;padding:3px 0;">${escapeHtml(invoice.reference)}</td></tr>` : ''}
        </table>
      </div>
    </section>

    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th style="text-align:left;padding:0 0 10px;border-bottom:1px solid #111827;font-size:11px;font-weight:600;color:#4b5563;">Description</th>
          <th style="text-align:right;padding:0 8px 10px;border-bottom:1px solid #111827;font-size:11px;font-weight:600;color:#4b5563;">Qty</th>
          <th style="text-align:right;padding:0 8px 10px;border-bottom:1px solid #111827;font-size:11px;font-weight:600;color:#4b5563;">Rate</th>
          <th style="text-align:right;padding:0 0 10px;border-bottom:1px solid #111827;font-size:11px;font-weight:600;color:#4b5563;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <section style="display:flex;justify-content:flex-end;margin-top:24px;">
      <table style="width:280px;border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:5px 0;color:#4b5563;">Subtotal</td><td class="mono" style="text-align:right;padding:5px 0;">${escapeHtml(formatCurrency(totals.subtotal, currency))}</td></tr>
        ${totals.discountAmount > 0 ? `<tr><td style="padding:5px 0;color:#4b5563;">Discount${invoice.discountType === 'percent' ? ` (${escapeHtml(String(invoice.discountValue))}%)` : ''}</td><td class="mono" style="text-align:right;padding:5px 0;">-${escapeHtml(formatCurrency(totals.discountAmount, currency))}</td></tr>` : ''}
        ${invoice.taxEnabled && invoice.taxRate > 0 ? `<tr><td style="padding:5px 0;color:#4b5563;">Tax (${escapeHtml(String(invoice.taxRate))}%)</td><td class="mono" style="text-align:right;padding:5px 0;">${escapeHtml(formatCurrency(totals.taxAmount, currency))}</td></tr>` : ''}
        <tr><td style="padding:10px 0 6px;border-top:1px solid #111827;font-weight:700;font-size:14px;">Total</td><td class="mono" style="text-align:right;padding:10px 0 6px;border-top:1px solid #111827;font-weight:700;font-size:14px;">${escapeHtml(formatCurrency(totals.total, currency))}</td></tr>
        ${totals.amountPaid > 0 ? `<tr><td style="padding:4px 0;color:#15803d;">Paid${invoice.paidDate ? ` (${escapeHtml(formatDisplayDate(invoice.paidDate))})` : ''}</td><td class="mono" style="text-align:right;padding:4px 0;color:#15803d;">-${escapeHtml(formatCurrency(totals.amountPaid, currency))}</td></tr>` : ''}
        <tr><td style="padding:10px 0 0;border-top:1px solid #e5e7eb;font-weight:700;font-size:15px;color:${accent};">Balance Due</td><td class="mono" style="text-align:right;padding:10px 0 0;border-top:1px solid #e5e7eb;font-weight:700;font-size:15px;color:${accent};">${escapeHtml(formatCurrency(totals.balanceDue, currency))}</td></tr>
      </table>
    </section>

    ${(invoice.paymentInstructions || invoice.notes) ? `
    <footer style="margin-top:40px;padding-top:20px;border-top:1px solid #e5e7eb;font-size:12px;color:#4b5563;display:grid;gap:14px;">
      ${invoice.paymentInstructions ? `<div><div style="font-weight:600;color:#111827;margin-bottom:4px;">Payment Instructions</div><div style="white-space:pre-line;">${escapeHtml(invoice.paymentInstructions)}</div></div>` : ''}
      ${invoice.notes ? `<div><div style="font-weight:600;color:#111827;margin-bottom:4px;">Notes</div><div style="white-space:pre-line;">${escapeHtml(invoice.notes)}</div></div>` : ''}
    </footer>` : ''}
  </main>
</body>
</html>`;
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildInvoicesCsv(invoices: Invoice[]): string {
  const header = [
    'Invoice Number',
    'Status',
    'Issue Date',
    'Due Date',
    'Paid Date',
    'Client Name',
    'Company',
    'Client Email',
    'Reference',
    'Subtotal',
    'Discount',
    'Tax',
    'Total',
    'Amount Paid',
    'Balance Due',
  ];

  const rows = invoices.map((inv) => {
    const totals = calculateInvoiceTotals(inv);
    return [
      inv.invoiceNumber,
      getStatusLabel(getEffectiveStatus(inv)),
      inv.issueDate,
      inv.dueDate,
      inv.paidDate || '',
      inv.clientName,
      inv.clientCompany,
      inv.clientEmail,
      inv.reference,
      totals.subtotal.toFixed(2),
      totals.discountAmount.toFixed(2),
      totals.taxAmount.toFixed(2),
      totals.total.toFixed(2),
      totals.amountPaid.toFixed(2),
      totals.balanceDue.toFixed(2),
    ].map(escapeCsvCell);
  });

  return [header.map(escapeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
