import { useState } from 'react';
import { FolderOpen, HardDrive, X } from 'lucide-react';
import type { DesktopDataInfo } from '../utils/localFileDb';

interface DataLocationDialogProps {
  mode: 'desktop' | 'browser';
  isFirstRun: boolean;
  defaultDataDir?: string;
  currentDataDir?: string;
  hasExistingCurrentData?: boolean;
  fsSupported?: boolean;
  onChooseDesktopFolder?: () => Promise<{ folderPath: string; hasExistingData: boolean } | null>;
  onConfirmDesktopFolder?: (options: {
    folderPath?: string;
    useDefault?: boolean;
    migrateExisting?: boolean;
  }) => Promise<DesktopDataInfo>;
  onCreateBrowserFile?: () => Promise<void>;
  onOpenBrowserFile?: () => Promise<void>;
  onUseBrowserStorage?: () => void;
  onCancel?: () => void;
}

export function DataLocationDialog({
  mode,
  isFirstRun,
  defaultDataDir = 'Documents/DeskBill',
  currentDataDir = '',
  hasExistingCurrentData = false,
  fsSupported = false,
  onChooseDesktopFolder,
  onConfirmDesktopFolder,
  onCreateBrowserFile,
  onOpenBrowserFile,
  onUseBrowserStorage,
  onCancel,
}: DataLocationDialogProps) {
  const [selection, setSelection] = useState<'default' | 'custom'>('default');
  const [customPath, setCustomPath] = useState('');
  const [customHasExisting, setCustomHasExisting] = useState(false);
  const [migrateExisting, setMigrateExisting] = useState(!isFirstRun && hasExistingCurrentData);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleBrowse = async () => {
    if (!onChooseDesktopFolder) return;
    setError('');
    try {
      const picked = await onChooseDesktopFolder();
      if (!picked) return;
      setCustomPath(picked.folderPath);
      setCustomHasExisting(picked.hasExistingData);
      setSelection('custom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open folder picker.');
    }
  };

  const handleDesktopSave = async () => {
    if (!onConfirmDesktopFolder) return;
    if (selection === 'custom' && !customPath) {
      setError('Choose a folder first, or select the default folder.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await onConfirmDesktopFolder({
        useDefault: selection === 'default',
        folderPath: selection === 'custom' ? customPath : undefined,
        migrateExisting: !isFirstRun && migrateExisting && !customHasExisting,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save data location.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowserCreate = async () => {
    if (!onCreateBrowserFile) return;
    setBusy(true);
    setError('');
    try {
      await onCreateBrowserFile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create database file.');
    } finally {
      setBusy(false);
    }
  };

  const handleBrowserOpen = async () => {
    if (!onOpenBrowserFile) return;
    setBusy(true);
    setError('');
    try {
      await onOpenBrowserFile();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not open database file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="data-location-title"
    >
      <div className="w-full max-w-[520px] rounded-lg border border-[#e2e5eb] bg-white p-6 text-[#111827]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="data-location-title"
              className="text-lg font-bold tracking-tight text-[#111827]"
            >
              {isFirstRun ? 'Where should DeskBill save your data?' : 'Change Data Folder'}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#4b5563]">
              All invoices, quotes, clients, settings, and automatic backups will be saved here.
            </p>
          </div>
          {onCancel && !isFirstRun && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close dialog"
              className="rounded-md p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {mode === 'desktop' ? (
          <div className="mt-5 space-y-3">
            <label
              className={`flex cursor-pointer items-start gap-3 rounded-md border p-3.5 transition-colors ${
                selection === 'default'
                  ? 'border-[var(--brand-color)] bg-[var(--brand-tint)]'
                  : 'border-[#e2e5eb] bg-white hover:bg-[#f9fafb]'
              }`}
            >
              <input
                type="radio"
                name="data-location"
                checked={selection === 'default'}
                onChange={() => {
                  setSelection('default');
                  setError('');
                }}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-color)]"
              />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-[#111827]">
                  Default Folder (Recommended)
                </div>
                <div className="mt-0.5 break-all font-mono text-xs text-[#4b5563]">
                  {defaultDataDir}
                </div>
              </div>
            </label>

            <div
              className={`rounded-md border p-3.5 transition-colors ${
                selection === 'custom'
                  ? 'border-[var(--brand-color)] bg-[var(--brand-tint)]'
                  : 'border-[#e2e5eb] bg-white hover:bg-[#f9fafb]'
              }`}
            >
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name="data-location"
                  checked={selection === 'custom'}
                  onChange={() => {
                    setSelection('custom');
                    setError('');
                  }}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[var(--brand-color)]"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#111827]">
                    Choose a Custom Folder
                  </div>
                  <p className="mt-0.5 text-xs text-[#4b5563]">
                    Use OneDrive, Google Drive, Dropbox, an external drive, or any folder on your computer.
                  </p>
                </div>
              </label>

              <div className="mt-3 flex flex-wrap items-center gap-2 pl-7">
                <button
                  type="button"
                  onClick={() => void handleBrowse()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6]"
                >
                  <FolderOpen className="h-3.5 w-3.5 text-[#4b5563]" />
                  <span>{customPath ? 'Change Folder...' : 'Browse Folder...'}</span>
                </button>
                {customPath && (
                  <span className="min-w-0 break-all font-mono text-xs text-[#111827]">
                    {customPath}
                  </span>
                )}
              </div>

              {selection === 'custom' && customHasExisting && (
                <p className="mt-2.5 pl-7 text-xs font-medium text-[#15803d]">
                  An existing DeskBill database was found in this folder and will be loaded.
                </p>
              )}
            </div>

            {!isFirstRun && hasExistingCurrentData && !customHasExisting && (
              <label className="flex cursor-pointer items-start gap-2.5 rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-3 text-xs text-[#374151]">
                <input
                  type="checkbox"
                  checked={migrateExisting}
                  onChange={(e) => setMigrateExisting(e.target.checked)}
                  className="mt-0.5 h-3.5 w-3.5 rounded border-[#d1d5db] accent-[var(--brand-color)]"
                />
                <span>
                  Copy my current database from{' '}
                  <span className="font-mono text-[#111827]">{currentDataDir || defaultDataDir}</span>{' '}
                  into the new folder.
                </span>
              </label>
            )}

            {error && (
              <p className="text-xs font-medium text-[#b91c1c]" role="alert">
                {error}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e5eb] pt-4">
              <span className="text-[11px] text-[#6b7280]">
                You can change this later under Backups.
              </span>
              <div className="flex items-center gap-2">
                {onCancel && !isFirstRun && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onCancel}
                    className="rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6] disabled:opacity-60"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDesktopSave()}
                  className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] disabled:opacity-60"
                >
                  <HardDrive className="h-3.5 w-3.5" />
                  <span>
                    {busy
                      ? 'Saving...'
                      : selection === 'custom' && customHasExisting
                        ? 'Load Existing Data'
                        : 'Save & Continue'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-3">
            {fsSupported ? (
              <>
                <div className="rounded-md border border-[var(--brand-color)] bg-[var(--brand-tint)] p-4">
                  <div className="text-sm font-semibold text-[#111827]">
                    Save to a File on Your Computer (Recommended)
                  </div>
                  <p className="mt-1 text-xs text-[#4b5563]">
                    Choose a folder for your live database file so edits auto-save directly to your hard drive or cloud folder.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBrowserCreate()}
                      className="inline-flex items-center gap-1.5 rounded-md bg-[var(--brand-color)] px-3.5 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] disabled:opacity-60"
                    >
                      <FolderOpen className="h-3.5 w-3.5" />
                      <span>Create Database File...</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBrowserOpen()}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-60"
                    >
                      <span>Open Existing File...</span>
                    </button>
                  </div>
                </div>

                <div className="rounded-md border border-[#e2e5eb] bg-white p-4">
                  <div className="text-sm font-semibold text-[#111827]">
                    Use Browser Storage for Now
                  </div>
                  <p className="mt-1 text-xs text-[#4b5563]">
                    Keep data inside this browser automatically. You can link a file or download backups anytime from the Backups page.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onUseBrowserStorage}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#111827] hover:bg-[#f3f4f6] disabled:opacity-60"
                  >
                    <span>Continue with Browser Storage</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="rounded-md border border-[#e2e5eb] bg-[#f9fafb] p-4">
                <div className="text-sm font-semibold text-[#111827]">
                  Browser Storage Active
                </div>
                <p className="mt-1 text-xs leading-relaxed text-[#4b5563]">
                  Your invoices, quotes, clients, and settings are saved automatically in this browser. Visit the Backups page anytime to save a downloadable copy to your computer.
                </p>
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={onUseBrowserStorage}
                    className="rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
                  >
                    Get Started
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="text-xs font-medium text-[#b91c1c]" role="alert">
                {error}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
