import { useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  Download,
  Plus,
  Printer,
  Save,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  BillingUnit,
  BusinessProfile,
  Client,
  DiscountType,
  Invoice,
  InvoiceStatus,
  LineItem,
  PaymentTerms,
  QuoteStatus,
  ServiceItem,
} from '../types';
import {
  buildStandaloneInvoiceHtml,
  calculateInvoiceTotals,
  computeDueDate,
  formatCurrency,
  generateId,
  isQuoteDocument,
  todayISO,
  triggerDownload,
} from '../utils/invoiceMath';
import { createBlankLineItem } from '../utils/storage';
import { InvoicePaper } from './InvoicePaper';

interface InvoiceEditorProps {
  initialInvoice: Invoice;
  isNew: boolean;
  profile: BusinessProfile;
  clients: Client[];
  services: ServiceItem[];
  onSaveInvoice: (invoice: Invoice, isNew: boolean) => void;
  onSaveClientFromInvoice: (client: Client) => void;
  onConvertToInvoice?: (quote: Invoice, isNew: boolean) => void;
  onOpenInvoice?: (invoiceId: string) => void;
  onBack: () => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

export function InvoiceEditor({
  initialInvoice,
  isNew,
  profile,
  clients,
  services,
  onSaveInvoice,
  onSaveClientFromInvoice,
  onConvertToInvoice,
  onOpenInvoice,
  onBack,
}: InvoiceEditorProps) {
  const [draft, setDraft] = useState<Invoice>(initialInvoice);
  const [mobileMode, setMobileMode] = useState<'edit' | 'preview'>('edit');
  const [savedNotice, setSavedNotice] = useState('');
  const [selectedServiceId, setSelectedServiceId] = useState('');

  const isQuote = isQuoteDocument(draft);
  const currency = profile.currency || 'USD';
  const totals = calculateInvoiceTotals(draft);

  const patch = <K extends keyof Invoice>(field: K, value: Invoice[K]) => {
    setDraft((prev) => ({
      ...prev,
      [field]: value,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleIssueDateChange = (date: string) => {
    setDraft((prev) => ({
      ...prev,
      issueDate: date,
      dueDate: computeDueDate(date, prev.paymentTerms, prev.dueDate),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleTermsChange = (terms: PaymentTerms) => {
    setDraft((prev) => ({
      ...prev,
      paymentTerms: terms,
      dueDate: computeDueDate(prev.issueDate, terms, prev.dueDate),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleStatusChange = (status: InvoiceStatus) => {
    setDraft((prev) => ({
      ...prev,
      status,
      paidDate: status === 'paid' ? prev.paidDate || todayISO() : prev.paidDate,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSelectClient = (clientId: string) => {
    const found = clients.find((c) => c.id === clientId);
    if (!found) {
      patch('clientId', '');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      clientId: found.id,
      clientName: found.name,
      clientCompany: found.company,
      clientEmail: found.email,
      clientPhone: found.phone,
      clientAddress: found.address,
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSaveClientQuick = () => {
    if (!draft.clientName.trim()) return;
    const newClient: Client = {
      id: generateId('cli'),
      name: draft.clientName.trim(),
      company: draft.clientCompany.trim(),
      email: draft.clientEmail.trim(),
      phone: draft.clientPhone.trim(),
      address: draft.clientAddress.trim(),
      notes: '',
      createdAt: todayISO(),
    };
    onSaveClientFromInvoice(newClient);
    patch('clientId', newClient.id);
    flashNotice('Client saved');
  };

  const updateItem = (id: string, changes: Partial<LineItem>) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const addBlankItem = () => {
    setDraft((prev) => ({
      ...prev,
      items: [...prev.items, createBlankLineItem(profile.defaultHourlyRate)],
      updatedAt: new Date().toISOString(),
    }));
  };

  const addServicePreset = (serviceId: string) => {
    const preset = services.find((s) => s.id === serviceId);
    if (!preset) return;
    const newItem: LineItem = {
      id: generateId('li'),
      description: preset.name,
      details: preset.description,
      unit: preset.unit,
      quantity: 1,
      rate: preset.rate,
      taxable: preset.taxable,
    };
    setDraft((prev) => ({
      ...prev,
      items: [...prev.items, newItem],
      taxEnabled: preset.taxable ? true : prev.taxEnabled,
      updatedAt: new Date().toISOString(),
    }));
    setSelectedServiceId('');
  };

  const duplicateItem = (index: number) => {
    setDraft((prev) => {
      const target = prev.items[index];
      if (!target) return prev;
      const copy: LineItem = { ...target, id: generateId('li') };
      const next = [...prev.items];
      next.splice(index + 1, 0, copy);
      return { ...prev, items: next, updatedAt: new Date().toISOString() };
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    setDraft((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.items.length) return prev;
      const next = [...prev.items];
      const [moved] = next.splice(index, 1);
      next.splice(nextIndex, 0, moved);
      return { ...prev, items: next, updatedAt: new Date().toISOString() };
    });
  };

  const removeItem = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
      updatedAt: new Date().toISOString(),
    }));
  };

  const flashNotice = (msg: string) => {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(''), 2200);
  };

  const handleSave = () => {
    onSaveInvoice(draft, isNew);
    flashNotice('Saved locally');
  };

  const handlePrint = () => {
    onSaveInvoice(draft, isNew);
    setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleDownloadHtml = () => {
    onSaveInvoice(draft, isNew);
    const html = buildStandaloneInvoiceHtml(draft, profile);
    const safeName = (draft.invoiceNumber || 'invoice').replace(/[^a-zA-Z0-9_-]/g, '-');
    triggerDownload(html, `${safeName}.html`, 'text/html;charset=utf-8');
    flashNotice('HTML copy downloaded');
  };

  const alreadySavedClient =
    Boolean(draft.clientId) && clients.some((c) => c.id === draft.clientId);

  return (
    <div className="flex min-h-screen flex-col print:block print:min-h-0 print:bg-white">
      <div className="no-print sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e5eb] bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md px-2 py-1.5 text-xs font-medium text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{isQuote ? 'Quotes' : 'Invoices'}</span>
          </button>
          <span className="text-[#d1d5db]" aria-hidden="true">
            /
          </span>
          <span className="font-mono text-sm font-semibold tabular-nums text-[#111827] truncate">
            {draft.invoiceNumber || (isQuote ? 'New Quote' : 'New Invoice')}
          </span>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[#15803d]">
              <Check className="h-3.5 w-3.5" />
              {savedNotice}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center rounded-lg bg-[#e9ecf1] p-0.5 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileMode('edit')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                mobileMode === 'edit' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4b5563]'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobileMode('preview')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                mobileMode === 'preview' ? 'bg-white text-[#111827] shadow-xs' : 'text-[#4b5563]'
              }`}
            >
              Preview
            </button>
          </div>

          <button
            type="button"
            onClick={handleDownloadHtml}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <Download className="h-3.5 w-3.5 text-[#4b5563]" />
            <span>Save HTML</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <Printer className="h-3.5 w-3.5 text-[#4b5563]" />
            <span>Print / PDF</span>
          </button>

          {isQuote && draft.convertedToInvoiceId && onOpenInvoice && (
            <button
              type="button"
              onClick={() => onOpenInvoice(draft.convertedToInvoiceId!)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-[#bbf7d0] bg-[#f0fdf4] px-3 py-1.5 text-xs font-medium text-[#166534] hover:bg-[#dcfce7]"
            >
              <span>Open Invoice</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          {isQuote && !draft.convertedToInvoiceId && onConvertToInvoice && (
            <button
              type="button"
              onClick={() => onConvertToInvoice(draft, isNew)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[#111827] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1f2937]"
            >
              <ArrowRight className="h-3.5 w-3.5" />
              <span>Convert to Invoice</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md bg-[var(--brand-color)] px-3.5 py-1.5 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <Save className="h-3.5 w-3.5" />
            <span>Save</span>
          </button>
        </div>
      </div>

      <div className="grid flex-1 grid-cols-1 lg:grid-cols-[minmax(420px,520px)_1fr] print:block">
        <div
          className={`no-print space-y-6 border-r border-[#e2e5eb] bg-white p-5 sm:p-6 ${
            mobileMode === 'preview' ? 'hidden lg:block' : 'block'
          }`}
        >
          <section className="space-y-4 border-b border-[#e2e5eb] pb-6">
            <h2 className="text-sm font-semibold text-[#111827]">
              {isQuote ? 'Quote Details' : 'Invoice Details'}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="inv-number" className={LABEL_CLASS}>
                  {isQuote ? 'Quote Number' : 'Invoice Number'}
                </label>
                <input
                  id="inv-number"
                  type="text"
                  value={draft.invoiceNumber}
                  onChange={(e) => patch('invoiceNumber', e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="inv-status" className={LABEL_CLASS}>
                  Status
                </label>
                {isQuote ? (
                  <select
                    id="inv-status"
                    value={draft.quoteStatus || 'draft'}
                    onChange={(e) => patch('quoteStatus', e.target.value as QuoteStatus)}
                    className={INPUT_CLASS}
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="approved">Approved</option>
                    <option value="declined">Declined</option>
                  </select>
                ) : (
                  <select
                    id="inv-status"
                    value={draft.status}
                    onChange={(e) => handleStatusChange(e.target.value as InvoiceStatus)}
                    className={INPUT_CLASS}
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="overdue">Overdue</option>
                    <option value="paid">Paid</option>
                  </select>
                )}
              </div>
              <div>
                <label htmlFor="inv-issue" className={LABEL_CLASS}>
                  Issue Date
                </label>
                <input
                  id="inv-issue"
                  type="date"
                  value={draft.issueDate}
                  onChange={(e) => handleIssueDateChange(e.target.value)}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              {!isQuote && (
                <div>
                  <label htmlFor="inv-terms" className={LABEL_CLASS}>
                    Payment Terms
                  </label>
                  <select
                    id="inv-terms"
                    value={draft.paymentTerms}
                    onChange={(e) => handleTermsChange(e.target.value as PaymentTerms)}
                    className={INPUT_CLASS}
                  >
                    <option value="receipt">Due on Receipt</option>
                    <option value="net7">Net 7</option>
                    <option value="net15">Net 15</option>
                    <option value="net30">Net 30</option>
                    <option value="net60">Net 60</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="inv-due" className={LABEL_CLASS}>
                  {isQuote ? 'Valid Until' : 'Due Date'}
                </label>
                <input
                  id="inv-due"
                  type="date"
                  value={draft.dueDate}
                  onChange={(e) => {
                    patch('dueDate', e.target.value);
                    if (!isQuote) patch('paymentTerms', 'custom');
                  }}
                  className={`${INPUT_CLASS} font-mono tabular-nums`}
                />
              </div>
              <div className={isQuote ? 'col-span-2' : ''}>
                <label htmlFor="inv-ref" className={LABEL_CLASS}>
                  PO / Reference
                </label>
                <input
                  id="inv-ref"
                  type="text"
                  value={draft.reference}
                  onChange={(e) => patch('reference', e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 border-b border-[#e2e5eb] pb-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111827]">Bill To</h2>
              {draft.clientName.trim() && !alreadySavedClient && (
                <button
                  type="button"
                  onClick={handleSaveClientQuick}
                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-[var(--brand-color)] hover:underline"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Save to Clients
                </button>
              )}
            </div>

            {clients.length > 0 && (
              <div>
                <label htmlFor="inv-client-pick" className={LABEL_CLASS}>
                  Select Saved Client
                </label>
                <select
                  id="inv-client-pick"
                  value={draft.clientId}
                  onChange={(e) => handleSelectClient(e.target.value)}
                  className={INPUT_CLASS}
                >
                  <option value="">Enter manually...</option>
                  {clients.map((client) => (
                    <option key={client.id} value={client.id}>
                      {client.name}
                      {client.company ? ` (${client.company})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="client-name" className={LABEL_CLASS}>
                  Client Name
                </label>
                <input
                  id="client-name"
                  type="text"
                  value={draft.clientName}
                  onChange={(e) => patch('clientName', e.target.value)}
                  placeholder="Full name"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="client-company" className={LABEL_CLASS}>
                  Company
                </label>
                <input
                  id="client-company"
                  type="text"
                  value={draft.clientCompany}
                  onChange={(e) => patch('clientCompany', e.target.value)}
                  placeholder="Optional"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="client-email" className={LABEL_CLASS}>
                  Email
                </label>
                <input
                  id="client-email"
                  type="email"
                  value={draft.clientEmail}
                  onChange={(e) => patch('clientEmail', e.target.value)}
                  placeholder="client@example.com"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="client-phone" className={LABEL_CLASS}>
                  Phone
                </label>
                <input
                  id="client-phone"
                  type="tel"
                  value={draft.clientPhone}
                  onChange={(e) => patch('clientPhone', e.target.value)}
                  placeholder="(555) 123-4567"
                  className={INPUT_CLASS}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="client-address" className={LABEL_CLASS}>
                  Address
                </label>
                <textarea
                  id="client-address"
                  rows={2}
                  value={draft.clientAddress}
                  onChange={(e) => patch('clientAddress', e.target.value)}
                  placeholder="Street address, city, state, ZIP"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </section>

          <section className="space-y-4 border-b border-[#e2e5eb] pb-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111827]">Line Items</h2>
              {services.length > 0 && (
                <select
                  aria-label="Insert saved service"
                  value={selectedServiceId}
                  onChange={(e) => addServicePreset(e.target.value)}
                  className="rounded-md border border-[#d1d5db] bg-white px-2.5 py-1.5 text-xs text-[#111827] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
                >
                  <option value="">+ Insert saved service...</option>
                  {services.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.name} — {formatCurrency(srv.rate, currency)}/{srv.unit}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="divide-y divide-[#e2e5eb] rounded-lg border border-[#e2e5eb]">
              {draft.items.map((item, idx) => (
                <div key={item.id} className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <input
                      type="text"
                      value={item.description}
                      onChange={(e) => updateItem(item.id, { description: e.target.value })}
                      placeholder="Service or part description"
                      aria-label={`Item ${idx + 1} description`}
                      className="w-full rounded-md border border-[#d1d5db] bg-white px-2.5 py-1.5 text-sm font-medium text-[#111827] placeholder:font-normal placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
                    />
                    <div className="flex items-center gap-0.5 shrink-0 pt-1">
                      <button
                        type="button"
                        onClick={() => moveItem(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move item up"
                        className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827] disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveItem(idx, 1)}
                        disabled={idx === draft.items.length - 1}
                        aria-label="Move item down"
                        className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827] disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => duplicateItem(idx)}
                        aria-label="Duplicate item"
                        className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        aria-label="Remove item"
                        className="rounded p-1 text-[#6b7280] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    rows={1}
                    value={item.details}
                    onChange={(e) => updateItem(item.id, { details: e.target.value })}
                    placeholder="Optional work details (model, serial, notes)"
                    aria-label={`Item ${idx + 1} details`}
                    className="w-full rounded-md border border-[#e5e7eb] bg-[#f9fafb] px-2.5 py-1.5 text-xs text-[#374151] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:bg-white focus:outline-none"
                  />

                  <div className="grid grid-cols-[1fr_76px_1fr_auto] items-end gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#6b7280]">
                        Qty
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.25"
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.id, { quantity: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full rounded-md border border-[#d1d5db] px-2 py-1.5 font-mono text-xs tabular-nums text-[#111827] focus:border-[var(--brand-color)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#6b7280]">
                        Unit
                      </label>
                      <select
                        value={item.unit}
                        onChange={(e) =>
                          updateItem(item.id, { unit: e.target.value as BillingUnit })
                        }
                        className="w-full rounded-md border border-[#d1d5db] bg-white px-1.5 py-1.5 text-xs text-[#111827] focus:border-[var(--brand-color)] focus:outline-none"
                      >
                        <option value="hr">hr</option>
                        <option value="flat">flat</option>
                        <option value="ea">ea</option>
                        <option value="day">day</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#6b7280]">
                        Rate ({currency})
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.rate}
                        onChange={(e) =>
                          updateItem(item.id, { rate: parseFloat(e.target.value) || 0 })
                        }
                        className="w-full rounded-md border border-[#d1d5db] px-2 py-1.5 font-mono text-xs tabular-nums text-[#111827] focus:border-[var(--brand-color)] focus:outline-none"
                      />
                    </div>
                    <label className="inline-flex h-[30px] items-center gap-1.5 text-xs text-[#4b5563] whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={item.taxable}
                        onChange={(e) => updateItem(item.id, { taxable: e.target.checked })}
                        className="h-3.5 w-3.5 rounded border-[#d1d5db] text-[var(--brand-color)] focus:ring-[var(--brand-color)]"
                      />
                      <span>Tax</span>
                    </label>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={addBlankItem}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-[#cbd5e1] bg-[#f9fafb] py-2 text-xs font-medium text-[#374151] transition-colors hover:border-[#94a3b8] hover:bg-[#f3f4f6]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Line Item</span>
            </button>
          </section>

          <section className="space-y-4 border-b border-[#e2e5eb] pb-6">
            <h2 className="text-sm font-semibold text-[#111827]">Tax, Discount & Payments</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="disc-val" className={LABEL_CLASS}>
                  Discount
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="disc-val"
                    type="number"
                    min="0"
                    step="0.01"
                    value={draft.discountValue}
                    onChange={(e) => patch('discountValue', parseFloat(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono tabular-nums`}
                  />
                  <select
                    aria-label="Discount type"
                    value={draft.discountType}
                    onChange={(e) => patch('discountType', e.target.value as DiscountType)}
                    className="w-16 shrink-0 rounded-md border border-[#d1d5db] bg-white px-2 text-xs text-[#111827]"
                  >
                    <option value="fixed">$</option>
                    <option value="percent">%</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="tax-rate" className="text-xs font-medium text-[#374151]">
                    Sales Tax (%)
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] text-[#4b5563]">
                    <input
                      type="checkbox"
                      checked={draft.taxEnabled}
                      onChange={(e) => patch('taxEnabled', e.target.checked)}
                      className="h-3 w-3 rounded border-[#d1d5db]"
                    />
                    On
                  </label>
                </div>
                <input
                  id="tax-rate"
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!draft.taxEnabled}
                  value={draft.taxRate}
                  onChange={(e) => patch('taxRate', parseFloat(e.target.value) || 0)}
                  className={`${INPUT_CLASS} font-mono tabular-nums disabled:bg-[#f3f4f6] disabled:text-[#6b7280]`}
                />
              </div>

              {!isQuote && (
                <div>
                  <label htmlFor="amount-paid" className={LABEL_CLASS}>
                    Deposit / Amount Paid
                  </label>
                  <input
                    id="amount-paid"
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={draft.status === 'paid'}
                    value={draft.status === 'paid' ? totals.total : draft.amountPaid}
                    onChange={(e) => patch('amountPaid', parseFloat(e.target.value) || 0)}
                    className={`${INPUT_CLASS} font-mono tabular-nums disabled:bg-[#f3f4f6]`}
                  />
                </div>
              )}

              <div className={`flex flex-col justify-end rounded-md bg-[#f6f7f9] px-3 py-2 ${isQuote ? 'col-span-2' : ''}`}>
                <span className="text-[11px] text-[#6b7280]">
                  {isQuote ? 'Quote Total' : 'Balance Due'}
                </span>
                <span className="font-mono text-sm font-semibold tabular-nums text-[#111827]">
                  {formatCurrency(isQuote ? totals.total : totals.balanceDue, currency)}
                </span>
              </div>
            </div>
            <p className="text-xs text-[#6b7280]">
              Tax only applies to items marked &ldquo;Tax&rdquo; — useful when charging tax on hardware parts but not labor.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-[#111827]">
              {isQuote ? 'Quote Notes' : 'Notes & Payment Info'}
            </h2>
            {!isQuote && (
              <div>
                <label htmlFor="inv-pay-info" className={LABEL_CLASS}>
                  Payment Instructions
                </label>
                <textarea
                  id="inv-pay-info"
                  rows={3}
                  value={draft.paymentInstructions}
                  onChange={(e) => patch('paymentInstructions', e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            )}
            <div>
              <label htmlFor="inv-notes" className={LABEL_CLASS}>
                Notes
              </label>
              <textarea
                id="inv-notes"
                rows={2}
                value={draft.notes}
                onChange={(e) => patch('notes', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </section>
        </div>

        <div
          className={`bg-white p-4 sm:p-8 lg:sticky lg:top-[57px] lg:max-h-[calc(100vh-57px)] lg:overflow-y-auto print-only-sheet print:static print:max-h-none print:overflow-visible print:bg-white print:p-0 ${
            mobileMode === 'edit' ? 'hidden lg:block' : 'block'
          }`}
        >
          <InvoicePaper invoice={draft} profile={profile} />
        </div>
      </div>
    </div>
  );
}
