import type { BusinessProfile, Invoice } from '../types';
import { getSafeLogoUrl, normalizeHexColor } from '../utils/branding';
import {
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
  getEffectiveStatus,
  getQuoteStatus,
  getQuoteStatusLabel,
  getStatusLabel,
  getTermsLabel,
  getUnitLabel,
  isQuoteDocument,
} from '../utils/invoiceMath';

interface InvoicePaperProps {
  invoice: Invoice;
  profile: BusinessProfile;
}

export function InvoicePaper({ invoice, profile }: InvoicePaperProps) {
  const totals = calculateInvoiceTotals(invoice);
  const currency = profile.currency || 'USD';
  const accent = normalizeHexColor(profile.invoiceAccent);
  const logoUrl = getSafeLogoUrl(profile.logoDataUrl);
  const isQuote = isQuoteDocument(invoice);
  const effectiveStatus = getEffectiveStatus(invoice);
  const qStatus = getQuoteStatus(invoice);
  const statusLabel = isQuote
    ? getQuoteStatusLabel(qStatus, Boolean(invoice.convertedToInvoiceId))
    : getStatusLabel(effectiveStatus);

  const statusTextColor = isQuote
    ? invoice.convertedToInvoiceId || qStatus === 'approved'
      ? 'text-[#15803d]'
      : qStatus === 'declined'
        ? 'text-[#b91c1c]'
        : qStatus === 'sent'
          ? 'text-[#b45309]'
          : 'text-[#4b5563]'
    : effectiveStatus === 'paid'
      ? 'text-[#15803d]'
      : effectiveStatus === 'overdue'
        ? 'text-[#b91c1c]'
        : effectiveStatus === 'sent'
          ? 'text-[#b45309]'
          : 'text-[#4b5563]';

  const summaryLabel = isQuote ? 'Quote Total' : effectiveStatus === 'paid' ? 'Total Paid' : 'Balance Due';
  const summaryAmount = isQuote || effectiveStatus === 'paid' ? totals.total : totals.balanceDue;
  const balanceColor = !isQuote && effectiveStatus === 'paid' ? '#15803d' : accent;

  const senderLines = [
    profile.address,
    [profile.phone, profile.email].filter(Boolean).join('  ·  '),
    [profile.website, profile.taxId ? `Tax ID: ${profile.taxId}` : ''].filter(Boolean).join('  ·  '),
  ].filter(Boolean);

  const clientMeta = [invoice.clientAddress, invoice.clientPhone, invoice.clientEmail]
    .filter(Boolean)
    .join('\n');

  return (
    <article className="print-only-sheet mx-auto w-full max-w-[816px] bg-white p-6 text-[#111827] sm:p-10 print:m-0 print:max-w-none print:border-0 print:p-0 print:shadow-none">
      <header
        className="print-avoid-break flex flex-col justify-between gap-5 border-b-2 pb-5 sm:flex-row sm:items-start print:flex-row print:items-start print:gap-8 print:pb-4"
        style={{ borderColor: accent }}
      >
        <div className="min-w-0 flex-1">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={profile.fullName || 'Business logo'}
              className="mb-3 block h-auto max-h-24 w-auto max-w-[290px] object-contain object-left print:max-h-[88px] print:max-w-[280px]"
            />
          )}
          <h2 className="text-xl font-bold tracking-tight text-[#111827] print:text-[17pt] print:leading-tight">
            {profile.fullName || 'Your Name'}
          </h2>
          {profile.businessSubtitle && (
            <p className="mt-0.5 text-sm font-medium text-[#374151] print:text-[9.5pt]">
              {profile.businessSubtitle}
            </p>
          )}
          {senderLines.length > 0 ? (
            <div className="mt-2.5 space-y-0.5 whitespace-pre-line text-xs leading-relaxed text-[#4b5563] print:text-[8.75pt] print:leading-snug">
              {senderLines.map((line, idx) => (
                <p key={idx}>{line}</p>
              ))}
            </div>
          ) : (
            <p className="no-print mt-2.5 text-xs text-[#6b7280]">
              Add your address, phone, and email in Settings.
            </p>
          )}
        </div>

        <div className="shrink-0 sm:min-w-[190px] sm:text-right print:min-w-[190px] print:text-right">
          <div
            className="text-3xl font-bold tracking-tight print:text-[24pt] print:leading-none"
            style={{ color: accent }}
          >
            {isQuote ? 'Quote' : 'Invoice'}
          </div>
          <div className="mt-1.5 font-mono text-sm font-semibold tabular-nums text-[#111827] print:text-[11pt]">
            {invoice.invoiceNumber || (isQuote ? 'QT-1001' : 'INV-1001')}
          </div>
          <div className={`mt-1 text-xs font-semibold ${statusTextColor} print:text-[9pt]`}>
            {statusLabel}
          </div>
          <div className="mt-3 border-t border-[#e5e7eb] pt-2 print:mt-2.5">
            <div className="text-[11px] text-[#6b7280] print:text-[8pt]">
              {summaryLabel}
            </div>
            <div
              className="font-mono text-lg font-bold tabular-nums print:text-[13.5pt]"
              style={{ color: balanceColor }}
            >
              {formatCurrency(summaryAmount, currency)}
            </div>
          </div>
        </div>
      </header>

      <section className="print-avoid-break my-5 grid grid-cols-1 gap-5 border-b border-[#e5e7eb] pb-5 sm:grid-cols-[1.25fr_1fr] print:my-4 print:grid-cols-[1.25fr_1fr] print:gap-8 print:pb-4">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[#6b7280] print:text-[8.25pt]">
            {isQuote ? 'Prepared For' : 'Bill To'}
          </div>
          <div className="mt-1 text-sm font-semibold text-[#111827] print:text-[10.5pt]">
            {invoice.clientName || 'Client Name'}
          </div>
          {invoice.clientCompany && (
            <div className="text-sm text-[#374151] print:text-[9.5pt]">
              {invoice.clientCompany}
            </div>
          )}
          {clientMeta && (
            <p className="mt-1 whitespace-pre-line text-xs leading-relaxed text-[#4b5563] print:text-[8.75pt] print:leading-snug">
              {clientMeta}
            </p>
          )}
        </div>

        <div className="sm:justify-self-end sm:min-w-[235px] print:justify-self-end print:min-w-[220px]">
          <dl className="space-y-1.5 text-xs print:space-y-1 print:text-[9pt]">
            <div className="flex items-center justify-between gap-6">
              <dt className="text-[#6b7280]">Issue Date</dt>
              <dd className="font-mono tabular-nums text-[#111827]">
                {formatDisplayDate(invoice.issueDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-6">
              <dt className="text-[#6b7280]">{isQuote ? 'Valid Until' : 'Due Date'}</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#111827]">
                {formatDisplayDate(invoice.dueDate)}
              </dd>
            </div>
            {!isQuote && (
              <div className="flex items-center justify-between gap-6">
                <dt className="text-[#6b7280]">Terms</dt>
                <dd className="text-[#111827]">{getTermsLabel(invoice.paymentTerms)}</dd>
              </div>
            )}
            {invoice.sourceQuoteNumber && (
              <div className="flex items-center justify-between gap-6">
                <dt className="text-[#6b7280]">From Quote</dt>
                <dd className="font-mono text-[#111827]">{invoice.sourceQuoteNumber}</dd>
              </div>
            )}
            {invoice.reference && (
              <div className="flex items-center justify-between gap-6">
                <dt className="text-[#6b7280]">Reference</dt>
                <dd className="font-mono text-[#111827] max-w-[165px] truncate print:max-w-none print:whitespace-normal print:text-right">
                  {invoice.reference}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      <section className="overflow-x-auto print:overflow-visible">
        <table className="w-full border-collapse text-left text-xs sm:text-sm print:text-[9.25pt]">
          <thead>
            <tr
              className="border-b-2 text-[11px] font-semibold text-[#111827] print:text-[8.5pt]"
              style={{ borderColor: accent }}
            >
              <th className="w-[54%] py-2 pr-4">Description</th>
              <th className="w-[14%] py-2 px-2 text-right whitespace-nowrap">Qty</th>
              <th className="w-[15%] py-2 px-2 text-right whitespace-nowrap">Rate</th>
              <th className="w-[17%] py-2 pl-2 text-right whitespace-nowrap">Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-xs text-[#6b7280]">
                  No line items added yet.
                </td>
              </tr>
            ) : (
              invoice.items.map((item) => {
                const qty = Number.isFinite(item.quantity) ? Math.max(0, item.quantity) : 0;
                const rate = Number.isFinite(item.rate) ? Math.max(0, item.rate) : 0;
                const lineTotal = Math.round(qty * rate * 100) / 100;
                return (
                  <tr key={item.id} className="border-b border-[#e5e7eb] align-top">
                    <td className="py-2.5 pr-4 print:py-2">
                      <div className="font-semibold text-[#111827]">
                        {item.description || 'Technical Service'}
                        {invoice.taxEnabled && item.taxable && (
                          <span className="ml-1.5 text-[11px] font-normal text-[#6b7280] print:text-[8pt]">
                            (taxable)
                          </span>
                        )}
                      </div>
                      {item.details && (
                        <div className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-[#4b5563] print:text-[8.5pt] print:leading-snug">
                          {item.details}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[#374151] whitespace-nowrap print:py-2 print:text-[8.75pt]">
                      {qty} {getUnitLabel(item.unit)}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono text-xs tabular-nums text-[#374151] whitespace-nowrap print:py-2 print:text-[8.75pt]">
                      {formatCurrency(rate, currency)}
                    </td>
                    <td className="py-2.5 pl-2 text-right font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap print:py-2 print:text-[8.75pt]">
                      {formatCurrency(lineTotal, currency)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <section className="print-avoid-break mt-6 grid grid-cols-1 gap-6 sm:grid-cols-[1.15fr_280px] sm:items-start print:mt-5 print:grid-cols-[1.15fr_260px] print:gap-8">
        <div className="space-y-3 text-xs leading-relaxed text-[#4b5563] print:text-[8.75pt] print:leading-snug">
          {!isQuote && invoice.paymentInstructions && (
            <div>
              <h3 className="font-semibold text-[#111827]">Payment Instructions</h3>
              <p className="mt-0.5 whitespace-pre-line">{invoice.paymentInstructions}</p>
            </div>
          )}
          {invoice.notes && (
            <div>
              <h3 className="font-semibold text-[#111827]">Notes</h3>
              <p className="mt-0.5 whitespace-pre-line">{invoice.notes}</p>
            </div>
          )}
        </div>

        <dl className="w-full space-y-1.5 text-xs sm:text-sm print:space-y-1 print:text-[9.25pt]">
          <div className="flex items-center justify-between gap-4">
            <dt className="text-[#4b5563]">Subtotal</dt>
            <dd className="font-mono tabular-nums text-[#111827]">
              {formatCurrency(totals.subtotal, currency)}
            </dd>
          </div>
          {totals.discountAmount > 0 && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#4b5563]">
                Discount
                {invoice.discountType === 'percent' ? ` (${invoice.discountValue}%)` : ''}
              </dt>
              <dd className="font-mono tabular-nums text-[#111827]">
                -{formatCurrency(totals.discountAmount, currency)}
              </dd>
            </div>
          )}
          {invoice.taxEnabled && invoice.taxRate > 0 && (
            <div className="flex items-center justify-between gap-4">
              <dt className="text-[#4b5563]">Tax ({invoice.taxRate}%)</dt>
              <dd className="font-mono tabular-nums text-[#111827]">
                {formatCurrency(totals.taxAmount, currency)}
              </dd>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 border-t border-[#111827] pt-2 font-semibold text-[#111827]">
            <dt>Total</dt>
            <dd className="font-mono tabular-nums">{formatCurrency(totals.total, currency)}</dd>
          </div>
          {!isQuote && totals.amountPaid > 0 && (
            <div className="flex items-center justify-between gap-4 text-[#15803d]">
              <dt>
                Paid{invoice.paidDate ? ` (${formatDisplayDate(invoice.paidDate)})` : ''}
              </dt>
              <dd className="font-mono tabular-nums">
                -{formatCurrency(totals.amountPaid, currency)}
              </dd>
            </div>
          )}
          <div
            className="flex items-center justify-between gap-4 border-t-2 pt-2 text-base font-bold print:text-[11.5pt]"
            style={{ borderColor: accent, color: balanceColor }}
          >
            <dt>{isQuote ? 'Quote Total' : 'Balance Due'}</dt>
            <dd className="font-mono tabular-nums">
              {formatCurrency(isQuote ? totals.total : totals.balanceDue, currency)}
            </dd>
          </div>
        </dl>
      </section>
    </article>
  );
}
