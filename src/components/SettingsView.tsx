import { useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  RefreshCw,
  Save,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import type {
  BackupBundle,
  BusinessProfile,
  Client,
  Invoice,
  InvoiceAccent,
  PaymentTerms,
  ServiceItem,
} from '../types';
import { buildInvoicesCsv, formatInvoiceNumber, triggerDownload } from '../utils/invoiceMath';
import { formatShortTimestamp } from '../utils/localFileDb';
import { parseBackupBundle } from '../utils/storage';
import { PWAInstallButton } from './PWAInstallButton';

export type LocalFileStatus = 'disconnected' | 'needs-permission' | 'connected' | 'saving' | 'error';

interface SettingsViewProps {
  profile: BusinessProfile;
  clients: Client[];
  services: ServiceItem[];
  invoices: Invoice[];
  fsSupported: boolean;
  connectedFileName: string;
  fileStatus: LocalFileStatus;
  fileLastSavedAt: string;
  fileError: string;
  lastBackupAt: string;
  onCreateDataFile: () => Promise<void>;
  onOpenDataFile: () => Promise<void>;
  onReconnectDataFile: () => Promise<void>;
  onDisconnectDataFile: () => Promise<void>;
  onDownloadBackup: () => void;
  onSaveProfile: (profile: BusinessProfile) => void;
  onImportBackup: (bundle: BackupBundle) => void;
  onResetAllData: () => void;
}

const INPUT_CLASS =
  'w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#6b7280] focus:border-[#1d4ed8] focus:outline-none focus:ring-1 focus:ring-[#1d4ed8]';

const LABEL_CLASS = 'mb-1 block text-xs font-medium text-[#374151]';

const ACCENT_OPTIONS: { value: InvoiceAccent; label: string }[] = [
  { value: '#1d4ed8', label: 'Cobalt' },
  { value: '#0f172a', label: 'Slate' },
  { value: '#0f766e', label: 'Teal' },
  { value: '#4338ca', label: 'Indigo' },
  { value: '#b45309', label: 'Amber' },
];

export function SettingsView({
  profile,
  invoices,
  fsSupported,
  connectedFileName,
  fileStatus,
  fileLastSavedAt,
  fileError,
  lastBackupAt,
  onCreateDataFile,
  onOpenDataFile,
  onReconnectDataFile,
  onDisconnectDataFile,
  onDownloadBackup,
  onSaveProfile,
  onImportBackup,
  onResetAllData,
}: SettingsViewProps) {
  const [form, setForm] = useState<BusinessProfile>(profile);
  const [savedNotice, setSavedNotice] = useState('');
  const [backupNotice, setBackupNotice] = useState('');
  const [backupError, setBackupError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const patch = <K extends keyof BusinessProfile>(field: K, value: BusinessProfile[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile({
      ...form,
      nextInvoiceNumber: Math.max(1, Math.floor(form.nextInvoiceNumber || 1)),
      defaultHourlyRate: Math.max(0, form.defaultHourlyRate || 0),
      defaultTaxRate: Math.max(0, form.defaultTaxRate || 0),
    });
    setSavedNotice('Settings saved locally');
    setTimeout(() => setSavedNotice(''), 2500);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBackupError('Please choose a PNG, JPEG, or WebP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 360;
        const maxH = 120;
        let w = img.width;
        let h = img.height;
        const ratio = Math.min(maxW / w, maxH / h, 1);
        w = Math.max(1, Math.round(w * ratio));
        h = Math.max(1, Math.round(h * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        patch('logoDataUrl', canvas.toDataURL('image/png'));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleExportBackup = () => {
    onDownloadBackup();
    setBackupNotice('Dated backup file downloaded.');
    setBackupError('');
    setTimeout(() => setBackupNotice(''), 3000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const bundle = parseBackupBundle(String(reader.result || ''));
        onImportBackup(bundle);
        setForm(bundle.profile);
        setBackupNotice(
          `Restored ${bundle.invoices.length} invoice${bundle.invoices.length === 1 ? '' : 's'} and ${bundle.clients.length} client${bundle.clients.length === 1 ? '' : 's'}.`
        );
        setBackupError('');
      } catch (err) {
        setBackupError(err instanceof Error ? err.message : 'Could not read backup file.');
        setBackupNotice('');
      }
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.readAsText(file);
  };

  const handleExportCsv = () => {
    const csv = buildInvoicesCsv(invoices);
    triggerDownload(
      csv,
      `deskbill-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-6 p-4 sm:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Settings & Backup</h1>
        <p className="mt-1 text-sm text-[#4b5563]">
          Set your name, contact details, default rates, and keep backups right on your computer.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <section className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#111827]">Your Letterhead</h2>
          <p className="text-xs text-[#6b7280]">
            These details appear at the top of every invoice you print or download.
          </p>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className={LABEL_CLASS}>
                Your Name (or Business Name)
              </label>
              <input
                id="prof-name"
                type="text"
                value={form.fullName}
                onChange={(e) => patch('fullName', e.target.value)}
                placeholder="Alex Morgan"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="prof-sub" className={LABEL_CLASS}>
                Service Line / Title
              </label>
              <input
                id="prof-sub"
                type="text"
                value={form.businessSubtitle}
                onChange={(e) => patch('businessSubtitle', e.target.value)}
                placeholder="Independent Computer Services & IT Support"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="prof-email" className={LABEL_CLASS}>
                Email
              </label>
              <input
                id="prof-email"
                type="email"
                value={form.email}
                onChange={(e) => patch('email', e.target.value)}
                placeholder="you@example.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="prof-phone" className={LABEL_CLASS}>
                Phone
              </label>
              <input
                id="prof-phone"
                type="tel"
                value={form.phone}
                onChange={(e) => patch('phone', e.target.value)}
                placeholder="(555) 123-4567"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="prof-addr" className={LABEL_CLASS}>
                Mailing Address
              </label>
              <textarea
                id="prof-addr"
                rows={2}
                value={form.address}
                onChange={(e) => patch('address', e.target.value)}
                placeholder="Street address, city, state, ZIP"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="prof-web" className={LABEL_CLASS}>
                Website (Optional)
              </label>
              <input
                id="prof-web"
                type="text"
                value={form.website}
                onChange={(e) => patch('website', e.target.value)}
                placeholder="yourdomain.com"
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="prof-taxid" className={LABEL_CLASS}>
                Tax ID / EIN (Optional)
              </label>
              <input
                id="prof-taxid"
                type="text"
                value={form.taxId}
                onChange={(e) => patch('taxId', e.target.value)}
                placeholder="Optional"
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-2">
              <span className={LABEL_CLASS}>Logo (Optional, stored locally)</span>
              <div className="flex flex-wrap items-center gap-3">
                {form.logoDataUrl && (
                  <img
                    src={form.logoDataUrl}
                    alt="Uploaded logo preview"
                    className="h-10 max-w-[160px] rounded border border-[#e2e5eb] bg-white object-contain p-1"
                  />
                )}
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]">
                  <Upload className="h-3.5 w-3.5 text-[#4b5563]" />
                  <span>{form.logoDataUrl ? 'Replace Logo' : 'Upload Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                </label>
                {form.logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => patch('logoDataUrl', '')}
                    className="text-xs font-medium text-[#b91c1c] hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
          <h2 className="text-sm font-semibold text-[#111827]">Invoice Defaults</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="prof-prefix" className={LABEL_CLASS}>
                Number Prefix
              </label>
              <input
                id="prof-prefix"
                type="text"
                value={form.invoicePrefix}
                onChange={(e) => patch('invoicePrefix', e.target.value)}
                placeholder="INV-"
                className={`${INPUT_CLASS} font-mono`}
              />
            </div>
            <div>
              <label htmlFor="prof-next" className={LABEL_CLASS}>
                Next Number
              </label>
              <input
                id="prof-next"
                type="number"
                min="1"
                step="1"
                value={form.nextInvoiceNumber}
                onChange={(e) => patch('nextInvoiceNumber', parseInt(e.target.value, 10) || 1)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
              <span className="mt-1 block font-mono text-[11px] text-[#6b7280]">
                Preview: {formatInvoiceNumber(form.invoicePrefix, form.nextInvoiceNumber)}
              </span>
            </div>
            <div>
              <label htmlFor="prof-currency" className={LABEL_CLASS}>
                Currency
              </label>
              <select
                id="prof-currency"
                value={form.currency}
                onChange={(e) => patch('currency', e.target.value)}
                className={INPUT_CLASS}
              >
                <option value="USD">USD ($)</option>
                <option value="CAD">CAD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="AUD">AUD ($)</option>
              </select>
            </div>
            <div>
              <label htmlFor="prof-rate" className={LABEL_CLASS}>
                Default Hourly Rate
              </label>
              <input
                id="prof-rate"
                type="number"
                min="0"
                step="0.01"
                value={form.defaultHourlyRate}
                onChange={(e) => patch('defaultHourlyRate', parseFloat(e.target.value) || 0)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="prof-tax" className={LABEL_CLASS}>
                Default Tax Rate (%)
              </label>
              <input
                id="prof-tax"
                type="number"
                min="0"
                step="0.01"
                value={form.defaultTaxRate}
                onChange={(e) => patch('defaultTaxRate', parseFloat(e.target.value) || 0)}
                className={`${INPUT_CLASS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="prof-terms" className={LABEL_CLASS}>
                Default Payment Terms
              </label>
              <select
                id="prof-terms"
                value={form.defaultTerms}
                onChange={(e) => patch('defaultTerms', e.target.value as PaymentTerms)}
                className={INPUT_CLASS}
              >
                <option value="receipt">Due on Receipt</option>
                <option value="net7">Net 7</option>
                <option value="net15">Net 15</option>
                <option value="net30">Net 30</option>
                <option value="net60">Net 60</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <span className={LABEL_CLASS}>Invoice Accent Color</span>
              <div className="flex flex-wrap items-center gap-2">
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => patch('invoiceAccent', opt.value)}
                    className={`inline-flex items-center gap-2 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                      form.invoiceAccent === opt.value
                        ? 'border-[#111827] bg-[#f9fafb] text-[#111827]'
                        : 'border-[#e2e5eb] bg-white text-[#4b5563] hover:bg-[#f9fafb]'
                    }`}
                  >
                    <span
                      className="h-3 w-3 rounded-sm shrink-0"
                      style={{ backgroundColor: opt.value }}
                      aria-hidden="true"
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="prof-pay" className={LABEL_CLASS}>
                Default Payment Instructions
              </label>
              <textarea
                id="prof-pay"
                rows={3}
                value={form.paymentInstructions}
                onChange={(e) => patch('paymentInstructions', e.target.value)}
                placeholder="Check payable to..., Zelle email/phone, bank details, etc."
                className={INPUT_CLASS}
              />
            </div>
            <div className="sm:col-span-3">
              <label htmlFor="prof-notes" className={LABEL_CLASS}>
                Default Invoice Notes
              </label>
              <textarea
                id="prof-notes"
                rows={2}
                value={form.defaultNotes}
                onChange={(e) => patch('defaultNotes', e.target.value)}
                className={INPUT_CLASS}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {savedNotice && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803d]">
                <Check className="h-3.5 w-3.5" />
                {savedNotice}
              </span>
            )}
            <button
              type="submit"
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#1d4ed8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1e40af] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Save Settings</span>
            </button>
          </div>
        </section>
      </form>

      <section className="space-y-5 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">Local Data File</h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[#4b5563]">
              Keep your database in a real file inside any folder on your computer (such as Documents or a USB drive). Every change auto-saves directly to that file.
            </p>
          </div>
          <div className="shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>

        {fsSupported ? (
          <div className="space-y-3 rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-4">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="flex items-start gap-2.5 min-w-0">
                <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#4b5563]" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#111827] truncate">
                    {connectedFileName || 'Not connected to a file yet'}
                  </div>
                  <div className="mt-0.5 text-xs text-[#4b5563]">
                    {fileStatus === 'connected' && (
                      <span className="text-[#15803d]">
                        Auto-saving locally
                        {fileLastSavedAt ? ` · Last saved ${formatShortTimestamp(fileLastSavedAt)}` : ''}
                      </span>
                    )}
                    {fileStatus === 'saving' && <span>Saving to file...</span>}
                    {fileStatus === 'needs-permission' && (
                      <span className="text-[#b45309]">
                        Click Reconnect to resume saving to this file.
                      </span>
                    )}
                    {fileStatus === 'error' && (
                      <span className="text-[#b91c1c]">
                        {fileError || 'Could not write to this file. Try reconnecting or picking a new location.'}
                      </span>
                    )}
                    {fileStatus === 'disconnected' && (
                      <span>Currently saved in browser storage only.</span>
                    )}
                  </div>
                </div>
              </div>

              {connectedFileName && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {fileStatus === 'needs-permission' || fileStatus === 'error' ? (
                    <button
                      type="button"
                      onClick={() => void onReconnectDataFile()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#1d4ed8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e40af]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Reconnect</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void onDisconnectDataFile()}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
                  >
                    <Unlink className="h-3.5 w-3.5" />
                    <span>Disconnect</span>
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[#e2e5eb] pt-3">
              <button
                type="button"
                onClick={() => void onCreateDataFile()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
              >
                <Save className="h-3.5 w-3.5 text-[#4b5563]" />
                <span>{connectedFileName ? 'Save As New File' : 'Create Data File'}</span>
              </button>
              <button
                type="button"
                onClick={() => void onOpenDataFile()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#4b5563]" />
                <span>Open Existing File</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-4 text-xs leading-relaxed text-[#4b5563]">
            Direct hard-drive auto-saving requires <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>Brave</strong> on desktop. In this browser, DeskBill saves locally to browser storage and you can download/restore full JSON backup files below anytime.
          </div>
        )}

        <div className="space-y-3 border-t border-[#e2e5eb] pt-5">
          <div className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
            <h3 className="text-sm font-semibold text-[#111827]">Backups & Export</h3>
            <span className="font-mono text-[11px] tabular-nums text-[#6b7280]">
              Last backup: {formatShortTimestamp(lastBackupAt)}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-[#4b5563]">
            Each backup saves a dated snapshot containing your letterhead, clients, services, and every invoice.
          </p>

          {(backupNotice || backupError) && (
            <p
              className={`text-xs font-medium ${backupError ? 'text-[#b91c1c]' : 'text-[#15803d]'}`}
              role="status"
            >
              {backupError || backupNotice}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[#111827] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1f2937]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save Backup Snapshot (.json)</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
            >
              <Upload className="h-3.5 w-3.5 text-[#4b5563]" />
              <span>Restore Backup</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              className="sr-only"
            />

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={invoices.length === 0}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#4b5563]" />
              <span>Export Invoices (.csv)</span>
            </button>
          </div>
        </div>

        <div className="border-t border-[#e2e5eb] pt-4">
          {confirmReset ? (
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-medium text-[#b91c1c]">
                Clear all local browser data and disconnect any linked file?
              </span>
              <button
                type="button"
                onClick={() => {
                  onResetAllData();
                  setConfirmReset(false);
                  setBackupNotice('All local data cleared. Any file on your hard drive was left untouched.');
                }}
                className="rounded-md bg-[#b91c1c] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#991b1b]"
              >
                Yes, Clear Everything
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6b7280] hover:text-[#b91c1c]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear all local data</span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
