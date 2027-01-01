import type { BusinessProfile, Invoice } from '../types';
import { getSafeLogoUrl, normalizeHexColor } from '../utils/branding';
import {
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
  getEffectiveStatus,
  getStatusLabel,
  getTermsLabel,
  getUnitLabel,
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
  const effectiveStatus = getEffectiveStatus(invoice);

  const statusTextColor =
    effectiveStatus === 'paid'
      ? 'text-[#15803d]'
      : effectiveStatus === 'overdue'
        ? 'text-[#b91c1c]'
        : effectiveStatus === 'sent'
          ? 'text-[#b45309]'
          : 'text-[#4b5563]';

  const senderMeta = [
    profile.address,
    profile.phone,
    profile.email,
    profile.website,
    profile.taxId ? `Tax ID: ${profile.taxId}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const clientMeta = [invoice.clientAddress, invoice.clientPhone, invoice.clientEmail]
    .filter(Boolean)
    .join('\n');

  return (
    <article className="print-only-sheet mx-auto w-full max-w-[780px] rounded-lg border border-[#e2e5eb] bg-white p-6 text-[#111827] sm:p-10">
      <header
        className="flex flex-col justify-between gap-6 border-b-2 pb-6 sm:flex-row sm:items-start"
        style={{ borderColor: accent }}
      >
        <div className="min-w-0">
          {logoUrl && (
            <img
              src={logoUrl}
              alt={profile.fullName || 'Business logo'}
              className="mb-3 block max-h-12 max-w-[180px] object-contain"
            />
          )}
          <h2 className="text-xl font-bold tracking-tight text-[#111827]">
            {profile.fullName || 'Your Name'}
          </h2>
          {profile.businessSubtitle && (
            <p className="mt-0.5 text-sm text-[#4b5563]">{profile.businessSubtitle}</p>
          )}
          {senderMeta ? (
            <p className="mt-3 whitespace-pre-line text-xs leading-relaxed text-[#4b5563]">
              {senderMeta}
            </p>
          ) : (
            <p className="mt-3 text-xs text-[#6b7280] no-print">
              Add your address, phone, and email in Settings.
            </p>
          )}
        </div>

        <div className="sm:text-right shrink-0">
          <div
            className="text-2xl font-bold tracking-tight sm:text-3xl"
            style={{ color: accent }}
          >
            Invoice
          </div>
          <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[#111827]">
            {invoice.invoiceNumber || 'INV-0001'}
          </div>
          <div className={`mt-1.5 text-xs font-medium ${statusTextColor}`}>
            {getStatusLabel(effectiveStatus)}
          </div>
        </div>
      </header>

      <section className="my-7 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-[#6b7280]">Bill To</div>
          <div className="mt-1.5 text-sm font-semibold text-[#111827]">
            {invoice.clientName || 'Client Name'}
          </div>
          {invoice.clientCompany && (
            <div className="text-sm text-[#374151]">{invoice.clientCompany}</div>
          )}
          {clientMeta && (
            <p className="mt-1.5 whitespace-pre-line text-xs leading-relaxed text-[#4b5563]">
              {clientMeta}
            </p>
          )}
        </div>

        <div className="sm:justify-self-end sm:min-w-[230px]">
          <dl className="space-y-1.5 text-xs">
            <div className="flex items-center justify-between gap-6">
              <dt className="text-[#6b7280]">Issue Date</dt>
              <dd className="font-mono tabular-nums text-[#111827]">
                {formatDisplayDate(invoice.issueDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-6">
              <dt className="text-[#6b7280]">Due Date</dt>
              <dd className="font-mono font-semibold tabular-nums text-[#111827]">
                {formatDisplayDate(invoice.dueDate)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-6">
              <dt className="text-[#6b7280]">Terms</dt>
              <dd className="text-[#111827]">{getTermsLabel(invoice.paymentTerms)}</dd>
            </div>
            {invoice.reference && (
              <div className="flex items-center justify-between gap-6">
                <dt className="text-[#6b7280]">Reference</dt>
                <dd className="font-mono text-[#111827] truncate max-w-[160px]">
                  {invoice.reference}
                </dd>
              </div>
            )}
          </dl>
        </div>
      </section>

      <section className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-[#111827] text-[11px] font-semibold text-[#4b5563]">
              <th className="pb-2.5 pr-4">Description</th>
              <th className="pb-2.5 px-2 text-right whitespace-nowrap">Qty</th>
              <th className="pb-2.5 px-2 text-right whitespace-nowrap">Rate</th>
              <th className="pb-2.5 pl-2 text-right whitespace-nowrap">Amount</th>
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
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[#111827]">
                        {item.description || 'Technical Service'}
                        {invoice.taxEnabled && item.taxable && (
                          <span className="ml-1.5 text-[11px] font-normal text-[#6b7280]">
                            (taxable)
                          </span>
                        )}
                      </div>
                      {item.details && (
                        <div className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-[#4b5563]">
                          {item.details}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#374151] whitespace-nowrap">
                      {qty} {getUnitLabel(item.unit)}
                    </td>
                    <td className="py-3 px-2 text-right font-mono text-xs tabular-nums text-[#374151] whitespace-nowrap">
                      {formatCurrency(rate, currency)}
                    </td>
                    <td className="py-3 pl-2 text-right font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap">
                      {formatCurrency(lineTotal, currency)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>

      <section className="mt-6 flex justify-end">
        <dl className="w-full max-w-[280px] space-y-2 text-xs sm:text-sm">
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
          <div className="flex items-center justify-between gap-4 border-t border-[#111827] pt-2.5 font-semibold text-[#111827]">
            <dt>Total</dt>
            <dd className="font-mono tabular-nums">{formatCurrency(totals.total, currency)}</dd>
          </div>
          {totals.amountPaid > 0 && (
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
            className="flex items-center justify-between gap-4 border-t border-[#e5e7eb] pt-2.5 text-base font-bold"
            style={{ color: accent }}
          >
            <dt>Balance Due</dt>
            <dd className="font-mono tabular-nums">
              {formatCurrency(totals.balanceDue, currency)}
            </dd>
          </div>
        </dl>
      </section>

      {(invoice.paymentInstructions || invoice.notes) && (
        <footer className="mt-10 grid gap-4 border-t border-[#e5e7eb] pt-5 text-xs leading-relaxed text-[#4b5563]">
          {invoice.paymentInstructions && (
            <div>
              <h3 className="font-semibold text-[#111827]">Payment Instructions</h3>
              <p className="mt-1 whitespace-pre-line">{invoice.paymentInstructions}</p>
            </div>
          )}
          {invoice.notes && (
            <div>
              <h3 className="font-semibold text-[#111827]">Notes</h3>
              <p className="mt-1 whitespace-pre-line">{invoice.notes}</p>
            </div>
          )}
        </footer>
      )}
    </article>
  );
}
