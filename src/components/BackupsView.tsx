import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Download,
  FileSpreadsheet,
  FolderOpen,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Save,
  Trash2,
  Unlink,
  Upload,
} from 'lucide-react';
import type {
  BackupBundle,
  Client,
  Invoice,
  ServiceItem,
  UserAccount,
} from '../types';
import { buildInvoicesCsv, triggerDownload } from '../utils/invoiceMath';
import {
  type BackupReminderDays,
  type DesktopBackupEntry,
  formatFileSize,
  formatRelativeBackupAge,
  formatShortTimestamp,
  getDesktopRuntime,
  isBackupOverdue,
} from '../utils/localFileDb';
import { parseBackupBundle } from '../utils/storage';
import type { LocalFileStatus } from './SettingsView';

interface PendingRestore {
  sourceLabel: string;
  bundle: BackupBundle;
}

interface BackupsViewProps {
  invoices: Invoice[];
  clients: Client[];
  services: ServiceItem[];
  users: UserAccount[];
  isDesktopExe: boolean;
  desktopDataPath: string;
  fsSupported: boolean;
  connectedFileName: string;
  fileStatus: LocalFileStatus;
  fileLastSavedAt: string;
  fileError: string;
  lastBackupAt: string;
  reminderDays: BackupReminderDays;
  autoDailyBackup: boolean;
  onChangeReminderDays: (days: BackupReminderDays) => void;
  onChangeAutoDailyBackup: (enabled: boolean) => void;
  onBackupNow: () => Promise<{ filename: string; path?: string; savedAt: string }>;
  onSaveCopyElsewhere: () => Promise<{ filename: string } | null>;
  onImportBackup: (bundle: BackupBundle) => void;
  onCreateDataFile: () => Promise<void>;
  onOpenDataFile: () => Promise<void>;
  onReconnectDataFile: () => Promise<void>;
  onDisconnectDataFile: () => Promise<void>;
  onOpenDataFolder: (target?: 'data' | 'backups') => Promise<void>;
  onChangeDataFolder?: () => void;
}

export function BackupsView({
  invoices,
  clients,
  services,
  users,
  isDesktopExe,
  desktopDataPath,
  fsSupported,
  connectedFileName,
  fileStatus,
  fileLastSavedAt,
  fileError,
  lastBackupAt,
  reminderDays,
  autoDailyBackup,
  onChangeReminderDays,
  onChangeAutoDailyBackup,
  onBackupNow,
  onSaveCopyElsewhere,
  onImportBackup,
  onCreateDataFile,
  onOpenDataFile,
  onReconnectDataFile,
  onDisconnectDataFile,
  onOpenDataFolder,
  onChangeDataFolder,
}: BackupsViewProps) {
  const desktopRuntime = getDesktopRuntime();
  const canListDesktopBackups = Boolean(desktopRuntime?.listBackups && desktopRuntime?.readBackup);
  const canDeleteDesktopBackups = Boolean(desktopRuntime?.deleteBackup);

  const [snapshots, setSnapshots] = useState<DesktopBackupEntry[]>([]);
  const [loadingSnapshots, setLoadingSnapshots] = useState(false);
  const [busyBackup, setBusyBackup] = useState(false);
  const [busyCopy, setBusyCopy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [confirmDeleteName, setConfirmDeleteName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const refreshSnapshots = useCallback(async () => {
    if (!desktopRuntime?.listBackups) return;
    setLoadingSnapshots(true);
    try {
      const list = await desktopRuntime.listBackups();
      setSnapshots(list);
    } catch {
      // Non-fatal if backups folder cannot be enumerated
    } finally {
      setLoadingSnapshots(false);
    }
  }, [desktopRuntime]);

  useEffect(() => {
    if (canListDesktopBackups) {
      void refreshSnapshots();
    }
  }, [canListDesktopBackups, refreshSnapshots]);

  const overdue =
    (invoices.length > 0 || clients.length > 0) && isBackupOverdue(lastBackupAt, reminderDays);

  const handleBackupClick = async () => {
    setBusyBackup(true);
    setError('');
    setNotice('');
    try {
      const saved = await onBackupNow();
      setNotice(
        isDesktopExe
          ? `Backup saved as ${saved.filename}.`
          : `Backup downloaded as ${saved.filename}.`
      );
      if (canListDesktopBackups) {
        await refreshSnapshots();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save backup.');
    } finally {
      setBusyBackup(false);
    }
  };

  const handleCopyClick = async () => {
    setBusyCopy(true);
    setError('');
    setNotice('');
    try {
      const saved = await onSaveCopyElsewhere();
      if (saved) {
        setNotice(`Backup copy saved as ${saved.filename}.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save backup copy.');
    } finally {
      setBusyCopy(false);
    }
  };

  const loadPendingFromText = (raw: string, filename: string) => {
    try {
      const bundle = parseBackupBundle(raw);
      setPendingRestore({ sourceLabel: filename, bundle });
      setError('');
      setNotice('');
    } catch (err) {
      setPendingRestore(null);
      setError(err instanceof Error ? err.message : 'That file is not a valid DeskBill backup.');
      setNotice('');
    }
  };

  const handleBrowserFileSelected = (file: File | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type && file.type !== 'application/json') {
      setError('Please choose a DeskBill backup file ending in .json.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      loadPendingFromText(String(reader.result || ''), file.name);
      if (fileInputRef.current) fileInputRef.current.value = '';
    };
    reader.onerror = () => {
      setError('Could not read that file. Please try again.');
    };
    reader.readAsText(file);
  };

  const handleChooseRestoreFile = async () => {
    setError('');
    setNotice('');
    if (desktopRuntime?.importFile) {
      try {
        const picked = await desktopRuntime.importFile();
        if (!picked) return;
        loadPendingFromText(picked.content, picked.filename);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not open backup file.');
      }
      return;
    }
    fileInputRef.current?.click();
  };

  const handlePickSnapshot = async (filename: string) => {
    if (!desktopRuntime?.readBackup) return;
    setError('');
    setNotice('');
    try {
      const result = await desktopRuntime.readBackup(filename);
      loadPendingFromText(result.content, result.filename);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open that saved backup.');
    }
  };

  const handleDeleteSnapshot = async (filename: string) => {
    if (!desktopRuntime?.deleteBackup) return;
    setError('');
    try {
      await desktopRuntime.deleteBackup(filename);
      setConfirmDeleteName(null);
      setNotice(`Removed ${filename}.`);
      await refreshSnapshots();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete that backup.');
    }
  };

  const handleConfirmRestore = () => {
    if (!pendingRestore) return;
    const { bundle, sourceLabel } = pendingRestore;
    onImportBackup(bundle);
    setPendingRestore(null);
    setNotice(
      `Restored ${bundle.invoices.length} invoice${bundle.invoices.length === 1 ? '' : 's'}, ${bundle.clients.length} client${bundle.clients.length === 1 ? '' : 's'}, and ${bundle.services.length} service${bundle.services.length === 1 ? '' : 's'} from ${sourceLabel}.`
    );
    setError('');
  };

  const handleExportCsv = () => {
    const csv = buildInvoicesCsv(invoices);
    triggerDownload(
      csv,
      `deskbill-invoices-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8'
    );
    setNotice('Exported invoices spreadsheet (.csv).');
    setError('');
  };

  return (
    <div className="mx-auto max-w-[920px] space-y-6 p-4 sm:p-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">Backups</h1>
        <p className="mt-1 text-sm text-[#4b5563]">
          Save safe copies of your invoices, clients, services, and accounts, or restore from an earlier backup.
        </p>
      </div>

      {(notice || error) && (
        <div
          role="status"
          className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
            error
              ? 'border-[#fecaca] bg-[#fef2f2] text-[#991b1b]'
              : 'border-[#bbf7d0] bg-[#f0fdf4] text-[#166534]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {!error && <Check className="h-4 w-4 shrink-0" />}
            <span>{error || notice}</span>
          </span>
          {!error && isDesktopExe && (
            <button
              type="button"
              onClick={() => void onOpenDataFolder('backups')}
              className="whitespace-nowrap font-semibold underline-offset-2 hover:underline"
            >
              Open Backups Folder
            </button>
          )}
        </div>
      )}

      <section className="rounded-lg border border-[#e2e5eb] bg-white">
        <div className="flex flex-col justify-between gap-5 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#111827]">
                Last backup: {formatRelativeBackupAge(lastBackupAt)}
              </span>
              {lastBackupAt && (
                <>
                  <span aria-hidden="true" className="text-[#9ca3af]">·</span>
                  <span className="font-mono tabular-nums text-[#6b7280]">
                    {formatShortTimestamp(lastBackupAt)}
                  </span>
                </>
              )}
            </div>
            <p className="text-xs text-[#4b5563]">
              {overdue ? (
                <span className="font-medium text-[#b45309]">
                  Backup recommended — keep a recent copy in case your computer has trouble.
                </span>
              ) : lastBackupAt ? (
                <span className="font-medium text-[#15803d]">
                  Up to date — your latest backup is ready if you ever need to restore.
                </span>
              ) : (
                <span>Save a backup anytime with one click.</span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleBackupClick()}
              disabled={busyBackup}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2.5 text-sm font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] disabled:opacity-60"
            >
              <Download className="h-4 w-4" />
              <span>{busyBackup ? 'Saving...' : 'Back Up Now'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyClick()}
              disabled={busyCopy}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-4 py-2.5 text-sm font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-60"
            >
              <Save className="h-4 w-4 text-[#4b5563]" />
              <span>{busyCopy ? 'Saving...' : 'Save Copy to...'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 divide-y divide-[#e2e5eb] border-t border-[#e2e5eb] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            { label: 'Invoices', value: invoices.length },
            { label: 'Clients', value: clients.length },
            { label: 'Services', value: services.length },
            { label: 'User Accounts', value: users.length },
          ].map((stat) => (
            <div key={stat.label} className="px-5 py-3.5 sm:px-6">
              <div className="text-xs text-[#6b7280]">{stat.label}</div>
              <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#111827]">
                {stat.value}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#111827]">Restore from a Backup</h2>
            <p className="mt-1 text-xs text-[#4b5563]">
              Drop a backup file below or pick one from your computer. You will see a summary before anything changes.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleChooseRestoreFile()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
          >
            <Upload className="h-3.5 w-3.5 text-[#4b5563]" />
            <span>Choose Backup File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => handleBrowserFileSelected(e.target.files?.[0])}
            className="sr-only"
          />
        </div>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            handleBrowserFileSelected(e.dataTransfer.files?.[0]);
          }}
          className={`flex flex-col items-center justify-center rounded-md border border-dashed px-4 py-7 text-center transition-colors ${
            dragActive
              ? 'border-[var(--brand-color)] bg-[var(--brand-tint)]'
              : 'border-[#cbd5e1] bg-[#f9fafb]'
          }`}
        >
          <Upload className="h-5 w-5 text-[#6b7280]" />
          <p className="mt-2 text-xs font-medium text-[#111827]">
            Drag and drop a DeskBill backup (.json) file here
          </p>
          <p className="mt-0.5 text-[11px] text-[#6b7280]">
            Nothing is overwritten until you review and confirm.
          </p>
        </div>

        {pendingRestore && (
          <div className="space-y-4 rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#111827]">Ready to restore</h3>
                <p className="mt-0.5 font-mono text-xs text-[#4b5563] break-all">
                  {pendingRestore.sourceLabel}
                </p>
              </div>
              <span className="font-mono text-xs tabular-nums text-[#6b7280]">
                Saved {formatShortTimestamp(pendingRestore.bundle.exportedAt)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#374151] font-mono tabular-nums">
              <span>{pendingRestore.bundle.invoices.length} invoices</span>
              <span aria-hidden="true" className="text-[#9ca3af]">·</span>
              <span>{pendingRestore.bundle.clients.length} clients</span>
              <span aria-hidden="true" className="text-[#9ca3af]">·</span>
              <span>{pendingRestore.bundle.services.length} services</span>
              {pendingRestore.bundle.users && pendingRestore.bundle.users.length > 0 && (
                <>
                  <span aria-hidden="true" className="text-[#9ca3af]">·</span>
                  <span>{pendingRestore.bundle.users.length} accounts</span>
                </>
              )}
            </div>

            <p className="text-xs text-[#92400e]">
              Restoring replaces your current invoices, clients, services, and settings with the data in this backup. Save a fresh backup first if you want to keep today&apos;s version.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleConfirmRestore}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Restore This Backup</span>
              </button>
              <button
                type="button"
                onClick={() => setPendingRestore(null)}
                className="whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {canListDesktopBackups && (
        <section className="rounded-lg border border-[#e2e5eb] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e2e5eb] px-5 py-4 sm:px-6">
            <div>
              <h2 className="text-sm font-semibold text-[#111827]">Saved Backup History</h2>
              <p className="mt-0.5 text-xs text-[#6b7280]">
                Copies stored automatically in your DeskBill backups folder.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void refreshSnapshots()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
              >
                <RefreshCw className={`h-3.5 w-3.5 text-[#4b5563] ${loadingSnapshots ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                onClick={() => void onOpenDataFolder('backups')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#4b5563]" />
                <span>Open Folder</span>
              </button>
            </div>
          </div>

          {snapshots.length === 0 ? (
            <div className="px-5 py-8 text-center text-xs text-[#6b7280] sm:px-6">
              No saved snapshots yet. Click <strong className="text-[#111827]">Back Up Now</strong> to create your first copy.
            </div>
          ) : (
            <ul className="divide-y divide-[#e2e5eb]">
              {snapshots.map((item) => (
                <li
                  key={item.filename}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 hover:bg-[#f9fafb] sm:px-6"
                >
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-medium text-[#111827]">
                      {item.filename}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums text-[#6b7280]">
                      <span>{formatShortTimestamp(item.modifiedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatFileSize(item.sizeBytes)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handlePickSnapshot(item.filename)}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
                    >
                      <RotateCcw className="h-3.5 w-3.5 text-[#4b5563]" />
                      <span>Restore</span>
                    </button>
                    {canDeleteDesktopBackups && (
                      confirmDeleteName === item.filename ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSnapshot(item.filename)}
                            className="whitespace-nowrap rounded-md bg-[#b91c1c] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#991b1b]"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteName(null)}
                            className="whitespace-nowrap rounded-md px-2 py-1.5 text-xs font-medium text-[#4b5563] hover:bg-[#e5e7eb]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteName(item.filename)}
                          aria-label={`Delete ${item.filename}`}
                          className="rounded-md p-1.5 text-[#6b7280] hover:bg-[#fee2e2] hover:text-[#b91c1c]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-[#111827]">Automatic Backups & Reminders</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="backup-reminder-select" className="mb-1 block text-xs font-medium text-[#374151]">
              Remind me to back up
            </label>
            <select
              id="backup-reminder-select"
              value={reminderDays}
              onChange={(e) => onChangeReminderDays(Number(e.target.value) as BackupReminderDays)}
              className="w-full rounded-md border border-[#d1d5db] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[var(--brand-color)] focus:outline-none focus:ring-1 focus:ring-[var(--brand-color)]"
            >
              <option value={7}>Every 7 days (Recommended)</option>
              <option value={30}>Every 30 days</option>
              <option value={0}>Never</option>
            </select>
          </div>

          <div className="flex flex-col justify-end">
            {isDesktopExe ? (
              <label className="flex cursor-pointer items-start gap-2.5 py-2 text-xs text-[#374151]">
                <input
                  type="checkbox"
                  checked={autoDailyBackup}
                  onChange={(e) => onChangeAutoDailyBackup(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#d1d5db] accent-[var(--brand-color)]"
                />
                <span>
                  <span className="block font-medium text-[#111827]">
                    Save a daily automatic backup
                  </span>
                  <span className="text-[#6b7280]">
                    Creates one dated snapshot per day when DeskBill opens.
                  </span>
                </span>
              </label>
            ) : (
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={invoices.length === 0}
                className="inline-flex w-fit items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-50"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-[#4b5563]" />
                <span>Export Invoices (.csv)</span>
              </button>
            )}
          </div>
        </div>

        {isDesktopExe && (
          <div className="border-t border-[#e2e5eb] pt-4">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={invoices.length === 0}
              className="inline-flex items-center gap-2 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-[#4b5563]" />
              <span>Export Invoices Spreadsheet (.csv)</span>
            </button>
          </div>
        )}
      </section>

      <section className="space-y-4 rounded-lg border border-[#e2e5eb] bg-white p-5 sm:p-6">
        <div>
          <h2 className="text-sm font-semibold text-[#111827]">Where Your Live Data Lives</h2>
          <p className="mt-1 text-xs text-[#4b5563]">
            Your working database saves automatically so you don&apos;t lose edits between sessions.
          </p>
        </div>

        {isDesktopExe ? (
          <div className="flex flex-col justify-between gap-3 rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-4 sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5 min-w-0">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-[#4b5563]" />
              <div className="min-w-0">
                <div className="font-mono text-xs font-semibold text-[#111827] break-all">
                  {desktopDataPath || 'Documents/DeskBill/deskbill-data.json'}
                </div>
                <div className="mt-0.5 text-xs text-[#4b5563]">
                  {fileStatus === 'saving' && <span>Saving to local file...</span>}
                  {fileStatus === 'error' && (
                    <span className="text-[#b91c1c]">
                      {fileError || 'Could not write to local data file.'}
                    </span>
                  )}
                  {fileStatus !== 'saving' && fileStatus !== 'error' && (
                    <span className="text-[#15803d]">
                      Auto-saving locally
                      {fileLastSavedAt ? ` · Last saved ${formatShortTimestamp(fileLastSavedAt)}` : ''}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onChangeDataFolder && (
                <button
                  type="button"
                  onClick={onChangeDataFolder}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
                >
                  <HardDrive className="h-3.5 w-3.5 text-[#4b5563]" />
                  <span>Change Folder</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void onOpenDataFolder('data')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
              >
                <FolderOpen className="h-3.5 w-3.5 text-[#4b5563]" />
                <span>Open Folder</span>
              </button>
            </div>
          </div>
        ) : fsSupported ? (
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
                  {(fileStatus === 'needs-permission' || fileStatus === 'error') && (
                    <button
                      type="button"
                      onClick={() => void onReconnectDataFile()}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-3 py-1.5 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                      <span>Reconnect</span>
                    </button>
                  )}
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
            In this browser, DeskBill saves locally to browser storage. Use <strong className="text-[#111827]">Back Up Now</strong> above anytime to save a permanent file to your computer, or open DeskBill in Chrome, Edge, or Brave for automatic hard-drive saving.
          </div>
        )}
      </section>
    </div>
  );
}
