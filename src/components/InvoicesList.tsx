import { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  Pencil,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import type { BusinessProfile, Invoice, InvoiceStatus } from '../types';
import {
  buildInvoicesCsv,
  calculateInvoiceTotals,
  formatCurrency,
  formatDisplayDate,
  getEffectiveStatus,
  getStatusLabel,
  triggerDownload,
} from '../utils/invoiceMath';

type FilterTab = 'all' | InvoiceStatus;

interface InvoicesListProps {
  invoices: Invoice[];
  profile: BusinessProfile;
  onNewInvoice: () => void;
  onLoadExample: () => void;
  onEditInvoice: (id: string) => void;
  onDuplicateInvoice: (id: string) => void;
  onMarkPaid: (id: string) => void;
  onDeleteInvoice: (id: string) => void;
  onPrintInvoice: (id: string) => void;
  onOpenSettings: () => void;
}

const FILTER_TABS: { id: FilterTab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'draft', label: 'Draft' },
  { id: 'sent', label: 'Sent' },
  { id: 'overdue', label: 'Overdue' },
  { id: 'paid', label: 'Paid' },
];

export function InvoicesList({
  invoices,
  profile,
  onNewInvoice,
  onLoadExample,
  onEditInvoice,
  onDuplicateInvoice,
  onMarkPaid,
  onDeleteInvoice,
  onPrintInvoice,
  onOpenSettings,
}: InvoicesListProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const currency = profile.currency || 'USD';

  const summary = useMemo(() => {
    let collected = 0;
    let outstanding = 0;
    let overdue = 0;
    let draftCount = 0;
    let paidCount = 0;
    let sentCount = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      const status = getEffectiveStatus(inv);
      const totals = calculateInvoiceTotals(inv);
      if (status === 'paid') {
        collected += totals.total;
        paidCount += 1;
      } else if (status === 'draft') {
        draftCount += 1;
      } else {
        collected += totals.amountPaid;
        outstanding += totals.balanceDue;
        if (status === 'overdue') {
          overdue += totals.balanceDue;
          overdueCount += 1;
        } else {
          sentCount += 1;
        }
      }
    }

    return {
      collected,
      outstanding,
      overdue,
      draftCount,
      paidCount,
      sentCount,
      overdueCount,
    };
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...invoices]
      .sort((a, b) => {
        if (a.issueDate !== b.issueDate) return b.issueDate.localeCompare(a.issueDate);
        return b.invoiceNumber.localeCompare(a.invoiceNumber);
      })
      .filter((inv) => {
        if (filter !== 'all' && getEffectiveStatus(inv) !== filter) return false;
        if (!q) return true;
        return (
          inv.invoiceNumber.toLowerCase().includes(q) ||
          inv.clientName.toLowerCase().includes(q) ||
          inv.clientCompany.toLowerCase().includes(q) ||
          inv.reference.toLowerCase().includes(q)
        );
      });
  }, [invoices, filter, search]);

  const handleExportCsv = () => {
    const csv = buildInvoicesCsv(invoices);
    triggerDownload(csv, `deskbill-invoices-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8');
  };

  const statusTextClass = (status: InvoiceStatus) => {
    switch (status) {
      case 'paid':
        return 'text-[#15803d]';
      case 'overdue':
        return 'text-[#b91c1c]';
      case 'sent':
        return 'text-[#b45309]';
      default:
        return 'text-[#4b5563]';
    }
  };

  return (
    <div className="mx-auto max-w-[1160px] space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Invoices</h1>
          <p className="mt-1 text-sm text-[#4b5563]">
            {invoices.length === 0
              ? 'Create, print, and save client invoices locally on your computer.'
              : `${invoices.length} invoice${invoices.length === 1 ? '' : 's'} · Stored on this device`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {invoices.length > 0 && (
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#4b5563]" />
              <span>Export CSV</span>
            </button>
          )}
          <button
            type="button"
            onClick={onNewInvoice}
            className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] focus-visible:ring-offset-2"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>New Invoice</span>
          </button>
        </div>
      </div>

      {!profile.fullName.trim() && (
        <div className="flex flex-col justify-between gap-3 rounded-lg border border-[#e2e5eb] bg-white px-5 py-4 sm:flex-row sm:items-center">
          <div className="text-sm text-[#374151]">
            <span className="font-semibold text-[#111827]">Finish setting up your letterhead.</span>{' '}
            Add your name, contact info, and preferred payment method so every invoice is ready to send.
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="whitespace-nowrap shrink-0 self-start rounded-md border border-[#d1d5db] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#f3f4f6] sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            Open Settings
          </button>
        </div>
      )}

      <section
        className="grid grid-cols-2 divide-y divide-[#e2e5eb] overflow-hidden rounded-lg border border-[#e2e5eb] bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0"
        aria-label="Invoice totals summary"
      >
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Collected</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {formatCurrency(summary.collected, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">
            {summary.paidCount} paid
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Outstanding</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {formatCurrency(summary.outstanding, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">
            {summary.sentCount + summary.overdueCount} unpaid
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Overdue</div>
          <div
            className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
              summary.overdue > 0 ? 'text-[#b91c1c]' : 'text-[#111827]'
            }`}
          >
            {formatCurrency(summary.overdue, currency)}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">
            {summary.overdueCount} past due
          </div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-[#6b7280]">Drafts</div>
          <div className="mt-1.5 font-mono text-xl font-semibold tabular-nums text-[#111827]">
            {summary.draftCount}
          </div>
          <div className="mt-1 text-xs text-[#6b7280]">Ready to finish</div>
        </div>
      </section>

      {invoices.length === 0 ? (
        <section className="rounded-lg border border-[#e2e5eb] bg-white px-6 py-14 text-center">
          <h2 className="text-base font-semibold text-[#111827]">No invoices yet</h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4b5563]">
            Start a blank invoice with your own hourly or flat-rate computer services, or load one sample invoice to preview the layout and PDF printout.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onNewInvoice}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              <span>Create First Invoice</span>
            </button>
            <button
              type="button"
              onClick={onLoadExample}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-4 py-2 text-xs font-medium text-[#111827] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
            >
              <Download className="h-3.5 w-3.5 text-[#4b5563]" />
              <span>Load Sample Invoice</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="inline-flex w-fit items-center gap-0.5 rounded-lg bg-[#e9ecf1] p-1 overflow-x-auto max-w-full">
              {FILTER_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] ${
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
                aria-label="Search invoices"
                className="w-full rounded-md border border-[#d1d5db] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#e2e5eb] bg-white">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e2e5eb] bg-[#f9fafb] text-xs font-medium text-[#6b7280]">
                  <th className="px-4 py-3 whitespace-nowrap">Invoice</th>
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3 whitespace-nowrap">Issued</th>
                  <th className="px-4 py-3 whitespace-nowrap">Due</th>
                  <th className="px-4 py-3 whitespace-nowrap">Status</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Total</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e5eb]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-sm text-[#6b7280]">
                      No invoices match the current filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((inv) => {
                    const status = getEffectiveStatus(inv);
                    const totals = calculateInvoiceTotals(inv);
                    const isDeleting = confirmDeleteId === inv.id;

                    return (
                      <tr
                        key={inv.id}
                        className="transition-colors hover:bg-[#f9fafb]"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onEditInvoice(inv.id)}
                            className="hover:text-[var(--brand-color)] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] rounded-sm"
                          >
                            {inv.invoiceNumber}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#111827]">
                            {inv.clientName || 'Unnamed client'}
                          </div>
                          {(inv.clientCompany || inv.reference) && (
                            <div className="text-xs text-[#6b7280]">
                              {[inv.clientCompany, inv.reference].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#4b5563] whitespace-nowrap">
                          {formatDisplayDate(inv.issueDate)}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs tabular-nums text-[#4b5563] whitespace-nowrap">
                          {formatDisplayDate(inv.dueDate)}
                        </td>
                        <td className={`px-4 py-3 text-xs font-medium whitespace-nowrap ${statusTextClass(status)}`}>
                          {getStatusLabel(status)}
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
                                  onDeleteInvoice(inv.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="rounded px-2 py-1 text-xs font-medium text-white bg-[#b91c1c] hover:bg-[#991b1b]"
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
                              {status !== 'paid' && (
                                <button
                                  type="button"
                                  onClick={() => onMarkPaid(inv.id)}
                                  title="Mark paid"
                                  aria-label={`Mark ${inv.invoiceNumber} as paid`}
                                  className="rounded p-1.5 text-[#4b5563] hover:bg-[#ecfdf5] hover:text-[#15803d] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditInvoice(inv.id)}
                                title="Edit invoice"
                                aria-label={`Edit ${inv.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[var(--brand-tint)] hover:text-[var(--brand-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onPrintInvoice(inv.id)}
                                title="Print or save PDF"
                                aria-label={`Print ${inv.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
                              >
                                <Printer className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDuplicateInvoice(inv.id)}
                                title="Duplicate invoice"
                                aria-label={`Duplicate ${inv.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(inv.id)}
                                title="Delete invoice"
                                aria-label={`Delete ${inv.invoiceNumber}`}
                                className="rounded p-1.5 text-[#4b5563] hover:bg-[#fef2f2] hover:text-[#b91c1c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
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
