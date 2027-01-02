import type {
  BillingUnit,
  BusinessProfile,
  ComputedTotals,
  Invoice,
  InvoiceStatus,
  PaymentTerms,
  QuoteStatus,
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

export function isQuoteDocument(doc: Invoice): boolean {
  return doc.documentType === 'quote';
}

export function getQuoteStatus(doc: Invoice): QuoteStatus {
  return doc.quoteStatus || 'draft';
}

export function getQuoteStatusLabel(status: QuoteStatus, converted = false): string {
  if (converted) return 'Converted';
  switch (status) {
    case 'draft':
      return 'Draft';
    case 'sent':
      return 'Sent';
    case 'approved':
      return 'Approved';
    case 'declined':
      return 'Declined';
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
  const isQuote = isQuoteDocument(invoice);
  const status = getEffectiveStatus(invoice);
  const qStatus = getQuoteStatus(invoice);
  const statusText = isQuote
    ? getQuoteStatusLabel(qStatus, Boolean(invoice.convertedToInvoiceId))
    : getStatusLabel(status);
  const statusColor = isQuote
    ? invoice.convertedToInvoiceId || qStatus === 'approved'
      ? '#15803d'
      : qStatus === 'declined'
        ? '#b91c1c'
        : qStatus === 'sent'
          ? '#b45309'
          : '#4b5563'
    : status === 'paid'
      ? '#15803d'
      : status === 'overdue'
        ? '#b91c1c'
        : status === 'sent'
          ? '#b45309'
          : '#4b5563';
  const docLabel = isQuote ? 'Quote' : 'Invoice';
  const dueLabel = isQuote ? 'Valid Until' : 'Due Date';
  const summaryLabel = isQuote ? 'Quote Total' : status === 'paid' ? 'Total Paid' : 'Balance Due';
  const summaryAmount = isQuote || status === 'paid' ? totals.total : totals.balanceDue;
  const safeLogo = sanitizeImageDataUrl(profile.logoDataUrl);
  const balanceColor = !isQuote && status === 'paid' ? '#15803d' : accent;

  const senderLines = [
    profile.address,
    [profile.phone, profile.email].filter(Boolean).join('  ·  '),
    [profile.website, profile.taxId ? `Tax ID: ${profile.taxId}` : ''].filter(Boolean).join('  ·  '),
  ]
    .filter(Boolean)
    .map((line) => `<div>${escapeHtml(line)}</div>`)
    .join('');

  const rowsHtml = invoice.items
    .map((item) => {
      const qty = Number.isFinite(item.quantity) ? item.quantity : 0;
      const rate = Number.isFinite(item.rate) ? item.rate : 0;
      const lineTotal = Math.round(qty * rate * 100) / 100;
      return `
        <tr>
          <td style="padding:10px 14px 10px 0;border-bottom:1px solid #e5e7eb;vertical-align:top;">
            <div style="font-weight:600;color:#111827;">${escapeHtml(item.description || 'Service')}${invoice.taxEnabled && item.taxable ? ` <span style="font-weight:400;font-size:11px;color:#6b7280;">(taxable)</span>` : ''}</div>
            ${item.details ? `<div style="margin-top:2px;font-size:12px;color:#4b5563;white-space:pre-line;">${escapeHtml(item.details)}</div>` : ''}
          </td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(String(qty))} ${escapeHtml(getUnitLabel(item.unit))}</td>
          <td style="padding:10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(formatCurrency(rate, currency))}</td>
          <td style="padding:10px 0 10px 8px;border-bottom:1px solid #e5e7eb;text-align:right;font-weight:600;font-family:'JetBrains Mono',ui-monospace,monospace;font-variant-numeric:tabular-nums;vertical-align:top;white-space:nowrap;">${escapeHtml(formatCurrency(lineTotal, currency))}</td>
        </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${docLabel} ${escapeHtml(invoice.invoiceNumber)}</title>
  <style>
    body { margin: 0; padding: 32px 16px; background: #ffffff; color: #111827; font-family: 'Manrope', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.45; }
    .sheet { max-width: 816px; margin: 0 auto; background: #ffffff; padding: 44px; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    .avoid-break { break-inside: avoid; page-break-inside: avoid; }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    @media print {
      @page { size: letter; margin: 0.45in 0.5in; background: #ffffff; }
      body { margin: 0 !important; padding: 0 !important; background: #ffffff !important; font-size: 11pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      .sheet { border: none !important; outline: none !important; box-shadow: none !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
    }
  </style>
</head>
<body>
  <main class="sheet">
    <header class="avoid-break" style="display:flex;justify-content:space-between;align-items:flex-start;gap:28px;padding-bottom:20px;border-bottom:2px solid ${accent};">
      <div style="min-width:0;flex:1;">
        ${safeLogo ? `<img src="${safeLogo}" alt="Logo" style="height:auto;max-height:88px;width:auto;max-width:280px;object-fit:contain;object-position:left;margin-bottom:12px;display:block;" />` : ''}
        <div style="font-size:22px;font-weight:700;letter-spacing:-0.02em;line-height:1.2;">${escapeHtml(profile.fullName || 'Your Name')}</div>
        ${profile.businessSubtitle ? `<div style="font-size:13px;font-weight:500;color:#374151;margin-top:2px;">${escapeHtml(profile.businessSubtitle)}</div>` : ''}
        ${senderLines ? `<div style="font-size:12px;color:#4b5563;margin-top:8px;white-space:pre-line;">${senderLines}</div>` : ''}
      </div>
      <div style="text-align:right;min-width:190px;flex-shrink:0;">
        <div style="font-size:30px;font-weight:700;letter-spacing:-0.03em;line-height:1;color:${accent};">${docLabel}</div>
        <div class="mono" style="font-size:14px;font-weight:600;margin-top:6px;">${escapeHtml(invoice.invoiceNumber)}</div>
        <div style="font-size:12px;font-weight:600;color:${statusColor};margin-top:4px;">${escapeHtml(statusText)}</div>
        <div style="margin-top:12px;padding-top:8px;border-top:1px solid #e5e7eb;">
          <div style="font-size:11px;color:#6b7280;">${summaryLabel}</div>
          <div class="mono" style="font-size:18px;font-weight:700;color:${balanceColor};">${escapeHtml(formatCurrency(summaryAmount, currency))}</div>
        </div>
      </div>
    </header>

    <section class="avoid-break" style="display:grid;grid-template-columns:1.25fr 1fr;gap:28px;margin:20px 0;padding-bottom:20px;border-bottom:1px solid #e5e7eb;">
      <div>
        <div style="font-size:11px;font-weight:600;color:#6b7280;margin-bottom:4px;">${isQuote ? 'Prepared For' : 'Bill To'}</div>
        <div style="font-size:14px;font-weight:600;">${escapeHtml(invoice.clientName || 'Client Name')}</div>
        ${invoice.clientCompany ? `<div style="font-size:13px;color:#374151;">${escapeHtml(invoice.clientCompany)}</div>` : ''}
        <div style="font-size:12px;color:#4b5563;margin-top:4px;white-space:pre-line;">${escapeHtml(
          [invoice.clientAddress, invoice.clientPhone, invoice.clientEmail].filter(Boolean).join('\n')
        )}</div>
      </div>
      <div style="justify-self:end;min-width:220px;">
        <table style="width:100%;font-size:12px;border-collapse:collapse;">
          <tr><td style="padding:3px 18px 3px 0;color:#6b7280;">Issue Date</td><td class="mono" style="text-align:right;padding:3px 0;">${escapeHtml(formatDisplayDate(invoice.issueDate))}</td></tr>
          <tr><td style="padding:3px 18px 3px 0;color:#6b7280;">${dueLabel}</td><td class="mono" style="text-align:right;padding:3px 0;font-weight:600;">${escapeHtml(formatDisplayDate(invoice.dueDate))}</td></tr>
          ${!isQuote ? `<tr><td style="padding:3px 18px 3px 0;color:#6b7280;">Terms</td><td style="text-align:right;padding:3px 0;">${escapeHtml(getTermsLabel(invoice.paymentTerms))}</td></tr>` : ''}
          ${invoice.sourceQuoteNumber ? `<tr><td style="padding:3px 18px 3px 0;color:#6b7280;">From Quote</td><td class="mono" style="text-align:right;padding:3px 0;">${escapeHtml(invoice.sourceQuoteNumber)}</td></tr>` : ''}
          ${invoice.reference ? `<tr><td style="padding:3px 18px 3px 0;color:#6b7280;">Reference</td><td class="mono" style="text-align:right;padding:3px 0;">${escapeHtml(invoice.reference)}</td></tr>` : ''}
        </table>
      </div>
    </section>

    <table style="width:100%;border-collapse:collapse;font-size:13px;">
      <thead>
        <tr>
          <th style="width:54%;text-align:left;padding:0 14px 8px 0;border-bottom:2px solid ${accent};font-size:11px;font-weight:600;color:#111827;">Description</th>
          <th style="width:14%;text-align:right;padding:0 8px 8px;border-bottom:2px solid ${accent};font-size:11px;font-weight:600;color:#111827;">Qty</th>
          <th style="width:15%;text-align:right;padding:0 8px 8px;border-bottom:2px solid ${accent};font-size:11px;font-weight:600;color:#111827;">Rate</th>
          <th style="width:17%;text-align:right;padding:0 0 8px 8px;border-bottom:2px solid ${accent};font-size:11px;font-weight:600;color:#111827;">Amount</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <section class="avoid-break" style="display:grid;grid-template-columns:1.15fr 260px;gap:28px;align-items:start;margin-top:24px;">
      <div style="font-size:12px;color:#4b5563;display:grid;gap:12px;">
        ${!isQuote && invoice.paymentInstructions ? `<div><div style="font-weight:600;color:#111827;margin-bottom:2px;">Payment Instructions</div><div style="white-space:pre-line;">${escapeHtml(invoice.paymentInstructions)}</div></div>` : ''}
        ${invoice.notes ? `<div><div style="font-weight:600;color:#111827;margin-bottom:2px;">Notes</div><div style="white-space:pre-line;">${escapeHtml(invoice.notes)}</div></div>` : ''}
      </div>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        <tr><td style="padding:4px 0;color:#4b5563;">Subtotal</td><td class="mono" style="text-align:right;padding:4px 0;">${escapeHtml(formatCurrency(totals.subtotal, currency))}</td></tr>
        ${totals.discountAmount > 0 ? `<tr><td style="padding:4px 0;color:#4b5563;">Discount${invoice.discountType === 'percent' ? ` (${escapeHtml(String(invoice.discountValue))}%)` : ''}</td><td class="mono" style="text-align:right;padding:4px 0;">-${escapeHtml(formatCurrency(totals.discountAmount, currency))}</td></tr>` : ''}
        ${invoice.taxEnabled && invoice.taxRate > 0 ? `<tr><td style="padding:4px 0;color:#4b5563;">Tax (${escapeHtml(String(invoice.taxRate))}%)</td><td class="mono" style="text-align:right;padding:4px 0;">${escapeHtml(formatCurrency(totals.taxAmount, currency))}</td></tr>` : ''}
        <tr><td style="padding:8px 0 6px;border-top:1px solid #111827;font-weight:700;">Total</td><td class="mono" style="text-align:right;padding:8px 0 6px;border-top:1px solid #111827;font-weight:700;">${escapeHtml(formatCurrency(totals.total, currency))}</td></tr>
        ${!isQuote && totals.amountPaid > 0 ? `<tr><td style="padding:4px 0;color:#15803d;">Paid${invoice.paidDate ? ` (${escapeHtml(formatDisplayDate(invoice.paidDate))})` : ''}</td><td class="mono" style="text-align:right;padding:4px 0;color:#15803d;">-${escapeHtml(formatCurrency(totals.amountPaid, currency))}</td></tr>` : ''}
        <tr><td style="padding:8px 0 0;border-top:2px solid ${accent};font-weight:700;font-size:15px;color:${balanceColor};">${isQuote ? 'Quote Total' : 'Balance Due'}</td><td class="mono" style="text-align:right;padding:8px 0 0;border-top:2px solid ${accent};font-weight:700;font-size:15px;color:${balanceColor};">${escapeHtml(formatCurrency(isQuote ? totals.total : totals.balanceDue, currency))}</td></tr>
      </table>
    </section>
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

  const rows = invoices
    .filter((inv) => !isQuoteDocument(inv))
    .map((inv) => {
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
