import { useMemo, useState } from 'react';
import { FilePlus2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Client, Invoice } from '../types';
import { calculateInvoiceTotals, formatCurrency, generateId, todayISO } from '../utils/invoiceMath';

interface ClientsViewProps {
  clients: Client[];
  invoices: Invoice[];
  currency: string;
  onSaveClient: (client: Client) => void;
  onDeleteClient: (id: string) => void;
  onNewInvoiceForClient: (client: Client) => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

export function ClientsView({
  clients,
  invoices,
  currency,
  onSaveClient,
  onDeleteClient,
  onNewInvoiceForClient,
}: ClientsViewProps) {
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Client | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const totalsByClient = useMemo(() => {
    const map = new Map<string, { count: number; total: number }>();
    for (const inv of invoices) {
      if (!inv.clientId) continue;
      const prev = map.get(inv.clientId) || { count: 0, total: 0 };
      const t = calculateInvoiceTotals(inv);
      map.set(inv.clientId, { count: prev.count + 1, total: prev.total + t.total });
    }
    return map;
  }, [invoices]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...clients]
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((c) => {
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          c.company.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q)
        );
      });
  }, [clients, search]);

  const startNew = () => {
    setError('');
    setEditing({
      id: generateId('cli'),
      name: '',
      company: '',
      email: '',
      phone: '',
      address: '',
      notes: '',
      createdAt: todayISO(),
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) {
      setError('Please enter a client name.');
      return;
    }
    onSaveClient({
      ...editing,
      name: editing.name.trim(),
      company: editing.company.trim(),
      email: editing.email.trim(),
      phone: editing.phone.trim(),
      address: editing.address.trim(),
      notes: editing.notes.trim(),
    });
    setEditing(null);
    setError('');
  };

  return (
    <div className="mx-auto max-w-[1040px] space-y-6 p-4 sm:p-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Clients</h1>
          <p className="mt-1 text-sm text-[#4b5563]">
            Save repeat customers and businesses so you can bill them in one click.
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] sm:self-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Client</span>
        </button>
      </div>

      {editing && (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#111827]">
              {clients.some((c) => c.id === editing.id) ? 'Edit Client' : 'New Client'}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Cancel client form"
              className="rounded p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {error && <p className="text-xs font-medium text-[#b91c1c]">{error}</p>}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cli-name" className={LABEL_CLASS}>
                Full Name
              </label>
              <input
                id="cli-name"
                type="text"
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Jane Doe"
                className={INPUT_CLASS}
                autoFocus
              />
            </div>
            <div>
              <label htmlFor="cli-company" className={LABEL_CLASS}>
                Company (Optional)
              </label>
              <input
                id="cli-company"
                type="text"
                value={editing.company}
                onChange={(e) => setEditing({ ...editing, company: e.target.value })}
                placeholder="Business name"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="cli-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="cli-email"
                type="email"
                value={editing.email}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                placeholder="client@example.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="cli-phone" className={LABEL_CLASS}>
                Phone
              </label>
              <input
                id="cli-phone"
                type="tel"
                value={editing.phone}
                onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                placeholder="(555) 123-4567"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cli-address" className={LABEL_CLASS}>
                Address
              </label>
              <textarea
                id="cli-address"
                rows={2}
                value={editing.address}
                onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                placeholder="Street address, city, state, ZIP"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="cli-notes" className={LABEL_CLASS}>
                Private Notes
              </label>
              <input
                id="cli-notes"
                type="text"
                value={editing.notes}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                placeholder="Hardware notes, printer IP, preferred hours (not printed on invoices)"
                className={INPUT_CLASS}
              />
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
              Save Client
            </button>
          </div>
        </form>
      )}

      {clients.length === 0 ? (
        !editing && (
          <div className="rounded-lg border border-[#e2e5eb] bg-white px-6 py-14 text-center">
            <h2 className="text-base font-semibold text-[#111827]">No saved clients yet</h2>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#4b5563]">
              Add clients here, or save them directly while typing a new invoice.
            </p>
            <button
              type="button"
              onClick={startNew}
              className="mt-6 inline-flex items-center gap-2 rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add First Client</span>
            </button>
          </div>
        )
      ) : (
        <div className="space-y-4">
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6b7280]" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search clients..."
              aria-label="Search clients"
              className="w-full rounded-md border border-[#d1d5db] bg-white py-1.5 pl-8 pr-3 text-xs text-[#111827] placeholder:text-[#6b7280] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
            />
          </div>

          <div className="overflow-x-auto rounded-lg border border-[#e2e5eb] bg-white">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#e2e5eb] bg-[#f9fafb] text-xs font-medium text-[#6b7280]">
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Invoices</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Billed</th>
                  <th className="px-4 py-3 text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2e5eb]">
                {filtered.map((client) => {
                  const stats = totalsByClient.get(client.id) || { count: 0, total: 0 };
                  const isDeleting = confirmDeleteId === client.id;
                  return (
                    <tr key={client.id} className="hover:bg-[#f9fafb]">
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#111827]">{client.name}</div>
                        {(client.company || client.notes) && (
                          <div className="text-xs text-[#6b7280]">
                            {[client.company, client.notes].filter(Boolean).join(' · ')}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#4b5563]">
                        {[client.email, client.phone].filter(Boolean).join(' · ') || '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs tabular-nums text-[#4b5563]">
                        {stats.count}
                      </td>
                      <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums text-[#111827]">
                        {formatCurrency(stats.total, currency)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        {isDeleting ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteClient(client.id);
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
                              onClick={() => onNewInvoiceForClient(client)}
                              title="Create invoice for this client"
                              aria-label={`New invoice for ${client.name}`}
                              className="inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium text-[var(--brand-color)] hover:bg-[var(--brand-tint)]"
                            >
                              <FilePlus2 className="h-3.5 w-3.5" />
                              <span>Bill</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditing(client)}
                              aria-label={`Edit ${client.name}`}
                              className="rounded p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(client.id)}
                              aria-label={`Delete ${client.name}`}
                              className="rounded p-1.5 text-[#4b5563] hover:bg-[#fef2f2] hover:text-[#b91c1c]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
