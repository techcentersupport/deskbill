import { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { BillingUnit, ServiceItem } from '../types';
import { formatCurrency, generateId, getUnitLabel } from '../utils/invoiceMath';

interface ServicesViewProps {
  services: ServiceItem[];
  currency: string;
  onSaveService: (service: ServiceItem) => void;
  onDeleteService: (id: string) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

export function ServicesView({
  services,
  currency,
  onSaveService,
  onDeleteService,
}: ServicesViewProps) {
  const [editing, setEditing] = useState<ServiceItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const startNew = () => {
    setError('');
    setEditing({
      id: generateId('srv'),
      name: '',
      description: '',
      unit: 'hr',
      rate: 95,
      taxable: false,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) {
      setError('Please enter a service name.');
      return;
    }
    onSaveService({
      ...editing,
      name: editing.name.trim(),
      description: editing.description.trim(),
      rate: Number.isFinite(editing.rate) ? Math.max(0, editing.rate) : 0,
    });
    setEditing(null);
    setError('');
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Services & Rates</h1>
          <p className="mt-1 text-sm text-[#4b5563]">
            Reusable computer work rates you can drop into any invoice line item.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Service</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">
              {services.some((s) => s.id === editing.id) ? 'Edit Service' : 'New Service'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Cancel service form"
              className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && <p className="text-xs font-medium text-[#b91c1c]">{error}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label htmlFor="srv-name" className={LABEL_CLASS}>
                Service or Part Name
              </label>
              <input
                id="srv-name"
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="e.g., Remote Troubleshooting"
                className={INPUT_CLASS}
                autoFocus
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="srv-desc" className={LABEL_CLASS}>
                Default Description
              </label>
              <textarea
                id="srv-desc"
                rows={2}
                value={editing.description}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder="Optional note printed beneath the line item"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="srv-rate" className={LABEL_CLASS}>
                Rate ({currency})
              </label>
              <input
                id="srv-rate"
                type="number"
                min="0"
                step="0.01"
                value={editing.rate}
                onChange={(e) => setEditing({ ...editing, rate: parseFloat(e.target.value) || 0 })}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="srv-unit" className={LABEL_CLASS}>
                Billing Unit
              </label>
              <select
                id="srv-unit"
                value={editing.unit}
                onChange={(e) => setEditing({ ...editing, unit: e.target.value as BillingUnit })}
                className={INPUT_CLASS}
              >
                <option value="hr">Hourly (hr)</option>
                <option value="flat">Flat Fee (flat)</option>
                <option value="ea">Each / Part (ea)</option>
                <option value="day">Daily (day)</option>
              </select>
            </div>
            <div className="flex items-end pb-2">
              <label className="inline-flex items-center gap-2 text-sm text-[#374151]">
                <input
                  type="checkbox"
                  checked={editing.taxable}
                  onChange={(e) => setEditing({ ...editing, taxable: e.target.checked })}
                  className="h-4 w-4 rounded border-[#d1d5db] text-[var(--brand-color)]"
                />
                <span>Taxable by default</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-md border border-[#d1d5db] bg-white px-4 py-2 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
            >
              Save Service
            </button>
          </div>
        </form>
      )}

      <div className="overflow-x-auto rounded-lg border border-[#e2e5eb] bg-white">
        <table className="w-full min-w-[600px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#e2e5eb] bg-[#f9fafb] text-xs font-medium text-[#6b7280]">
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3 whitespace-nowrap">Unit</th>
              <th className="px-4 py-3 whitespace-nowrap">Tax</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Rate</th>
              <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#e2e5eb]">
            {services.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#6b7280]">
                  No services configured. Add your standard hourly or flat-rate items above.
                </td>
              </tr>
            ) : (
              services.map((srv) => {
                const isDeleting = confirmDeleteId === srv.id;
                return (
                  <tr key={srv.id} className="hover:bg-[#f9fafb]">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#111827]">{srv.name}</div>
                      {srv.description && (
                        <div className="text-xs text-[#6b7280]">{srv.description}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4b5563] whitespace-nowrap">
                      {getUnitLabel(srv.unit)}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4b5563] whitespace-nowrap">
                      {srv.taxable ? 'Taxable' : 'Non-taxable'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#111827] whitespace-nowrap">
                      {formatCurrency(srv.rate, currency)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {isDeleting ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteService(srv.id);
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
                          <button
                            type="button"
                            onClick={() => setEditing(srv)}
                            aria-label={`Edit ${srv.name}`}
                            className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(srv.id)}
                            aria-label={`Delete ${srv.name}`}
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
    </div>
  );
}
