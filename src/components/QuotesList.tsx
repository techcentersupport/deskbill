import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Copy,
  FilePlus2,
  Pencil,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type { BusinessProfile, Invoice, QuoteStatus } from '../types';
import {
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
  getQuoteStatus,
  getQuoteStatusLabel,
} from '../utils/invoiceMath';

type QuoteFilterTab = 'all' | QuoteStatus | 'converted';

interface QuotesListProps {
  quotes: Invoice[];
  allInvoices: Invoice[];
  profile: BusinessProfile;
  onNewQuote: () => void;
  onEditQuote: (id: string) => void;
  onDuplicateQuote: (id: string) => void;
  onConvertQuote: (id: string) => void;
  onOpenInvoice: (id: string) => void;
  onPrintQuote: (id: string) => void;
  onDeleteQuote: (id: string) => void;
}

const FILTER_TABS: { id: QuoteFilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'sent', label: 'Sent' },
  { id: 'approved', label: 'Approved' },
  { id: 'converted', label: 'Converted' },
  { id: 'declined', label: 'Declined' },
];

export function QuotesList({
  quotes,
  allInvoices,
  profile,
  onNewQuote,
  onEditQuote,
  onDuplicateQuote,
  onConvertQuote,
  onOpenInvoice,
  onPrintQuote,
  onDeleteQuote,
}: QuotesListProps) {
  const [filter, setFilter] = useState<QuoteFilterTab>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const currency = profile.currency || 'USD';

  const invoiceNumberMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const inv of allInvoices) {
      map.set(inv.id, inv.invoiceNumber);
    }
    return map;
  }, [allInvoices]);

  const summary = useMemo(() => {
    let openValue = 0;
    let openCount = 0;
    let approvedValue = 0;
    let approvedCount = 0;
    let convertedCount = 0;
    let totalQuoted = 0;

    for (const qt of quotes) {
      const status = getQuoteStatus(qt);
      const total = calculateInvoiceTotals(qt).total;
      totalQuoted += total;
      if (qt.convertedToInvoiceId) {
        convertedCount += 1;
      } else if (status === 'approved') {
        approvedValue += total;
        approvedCount += 1;
      } else if (status === 'draft' || status === 'sent') {
        openValue += total;
        openCount += 1;
      }
    }

    return {
      openValue,
      openCount,
      approvedValue,
      approvedCount,
      convertedCount,
      totalQuoted,
    };
  }, [quotes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...quotes]
      .sort((a, b) => {
        if (a.issueDate !== b.issueDate) return b.issueDate.localeCompare(a.issueDate);
        return b.invoiceNumber.localeCompare(a.invoiceNumber);
      })
      .filter((qt) => {
        const isConverted = Boolean(qt.convertedToInvoiceId);
        const status = getQuoteStatus(qt);
        if (filter === 'converted' && !isConverted) return false;
        if (filter !== 'all' && filter !== 'converted') {
          if (isConverted || status !== filter) return false;
        }
        if (!q) return true;
        return (
          qt.invoiceNumber.toLowerCase().includes(q) ||
          qt.clientName.toLowerCase().includes(q) ||
          qt.clientCompany.toLowerCase().includes(q) ||
          qt.reference.toLowerCase().includes(q)
        );
      });
  }, [quotes, filter, search]);

  const statusTextClass = (status: QuoteStatus, converted: boolean) => {
    if (converted || status === 'approved') return 'text-[#15803d]';
    if (status === 'declined') return 'text-[#b91c1c]';
    if (status === 'sent') return 'text-[#b45309]';
    return 'text-[#4b5563]';
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Quotes</h1>
          <p className="mt-1 text-sm text-[#4b5563]">
            {quotes.length === 0
              ? 'Send repair or project estimates and convert approved quotes to invoices in one click.'
              : `${quotes.length} quote${quotes.length === 1 ? '' : 's'} · Convert approved quotes straight into invoices`}
          </p>
        </div>

        <button
          type="button"
          onClick={onNewQuote}
          className="inline-flex shrink-0 items-center gap-2 self-start whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] sm:self-auto"
        >
          <FilePlus2 className="h-3.5 w-3.5" />
          <span>New Quote</span>
        </button>
      </div>

      <section
        className="grid grid-cols-2 divide-y divide-[#e2e5eb] overflow-hidden rounded-lg border border-[#e2e5eb] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
        aria-label="Quote totals summary"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Open Quotes</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {formatCurrency(summary.openValue, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">{summary.openCount} pending</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Approved</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#15803d]">
            {formatCurrency(summary.approvedValue, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">{summary.approvedCount} ready to bill</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Converted</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {summary.convertedCount}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">Turned into invoices</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Total Quoted</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {formatCurrency(summary.totalQuoted, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">{quotes.length} total</div>
        </div>
      </section>

      {quotes.length === 0 ? (
        <section className="rounded-lg border border-[#e2e5eb] bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-[#111827]">No quotes yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4b5563]">
            Create a parts and labor estimate for a client. When they approve it, convert the quote into a numbered invoice in a single click without re-typing anything.
          </p>
          <button
            type="button"
            onClick={onNewQuote}
            className="mt-6 inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>Create First Quote</span>
          </button>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex w-fit max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-[#e9ecf1] p-1">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? 'bg-white text-[#111827] shadow-xs'
                      : 'text-[#4b5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search number or client..."
                aria-label="Search quotes"
                className="w-full rounded-md border border-[#d1d5db] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#e2e5eb] bg-white">
            <table className="w-full min-w-[740px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e2e5eb] bg-[#f9fafb] text-xs font-medium text-[#6b7280]">
                  <th className="px-4 py-3 whitespace-nowrap">Quote</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 whitespace-nowrap">Issued</th>
                  <th className="px-4 py-3 whitespace-nowrap">Valid Until</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Total</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e5eb]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#6b7280]">
                      No quotes match the current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((qt) => {
                    const status = getQuoteStatus(qt);
                    const isConverted = Boolean(qt.convertedToInvoiceId);
                    const linkedNumber = qt.convertedToInvoiceId
                      ? invoiceNumberMap.get(qt.convertedToInvoiceId)
                      : undefined;
                    const totals = calculateInvoiceTotals(qt);
                    const isDeleting = confirmDeleteId === qt.id;

                    return (
                      <tr key={qt.id} className="transition-colors hover:bg-[#f9fafb]">
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onEditQuote(qt.id)}
                            className="rounded-sm hover:text-[var(--brand-color)] hover:underline"
                          >
                            {qt.invoiceNumber}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#111827]">
                            {qt.clientName || 'Unnamed client'}
                          </div>
                          {(qt.clientCompany || qt.reference) && (
                            <div className="text-xs text-[#6b7280]">
                              {[qt.clientCompany, qt.reference].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#4b5563] whitespace-nowrap">
                          {formatDisplayDate(qt.issueDate)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#4b5563] whitespace-nowrap">
                          {formatDisplayDate(qt.dueDate)}
                        </td>
                        <td
                          className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextClass(status, isConverted)}`}
                        >
                          {getQuoteStatusLabel(status, isConverted)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap">
                          {formatCurrency(totals.total, currency)}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          {isDeleting ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteQuote(qt.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded bg-[#b91c1c] px-2 py-1 text-xs font-medium text-white hover:bg-[#991b1b]"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded border border-[#d1d5db] px-2 py-1 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {isConverted && qt.convertedToInvoiceId ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenInvoice(qt.convertedToInvoiceId!)}
                                  className="mr-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#bbf7d0] bg-[#f0fdf4] px-2 py-1 font-mono text-[11px] font-medium text-[#166534] hover:bg-[#dcfce7]"
                                >
                                  <span>{linkedNumber || 'Open Invoice'}</span>
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onConvertQuote(qt.id)}
                                  title="Convert to invoice"
                                  className="mr-1 inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1f2937]"
                                >
                                  <span>To Invoice</span>
                                  <ArrowRight className="h-3 w-3" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditQuote(qt.id)}
                                title="Edit quote"
                                aria-label={`Edit ${qt.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-color)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onPrintQuote(qt.id)}
                                title="Print or save PDF"
                                aria-label={`Print ${qt.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateQuote(qt.id)}
                                title="Duplicate quote"
                                aria-label={`Duplicate ${qt.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(qt.id)}
                                title="Delete quote"
                                aria-label={`Delete ${qt.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
