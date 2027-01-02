import { RefreshCw, X } from 'lucide-react';

interface UpdateInstallDialogProps {
  version?: string;
  platform?: string;
  isEditingDocument?: boolean;
  isInstalling: boolean;
  error?: string;
  onConfirmInstall: () => void;
  onInstallOnQuit: () => void;
}

export function UpdateInstallDialog({
  version,
  platform = '',
  isEditingDocument = false,
  isInstalling,
  error = '',
  onConfirmInstall,
  onInstallOnQuit,
}: UpdateInstallDialogProps) {
  const isMac = platform === 'darwin';
  const versionLabel = version ? `v${version}` : 'the latest version';

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-install-title"
    >
      <div className="w-full max-w-[460px] rounded-lg border border-[#e2e5eb] bg-white p-6 text-[#111827]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[var(--brand-tint)] text-[var(--brand-color)]">
              <RefreshCw className={`h-4 w-4 ${isInstalling ? 'animate-spin' : ''}`} />
            </div>
            <div>
              <h2
                id="update-install-title"
                className="text-base font-bold tracking-tight text-[#111827]"
              >
                {isInstalling
                  ? `Closing DeskBill to install ${versionLabel}...`
                  : `Close DeskBill to install ${versionLabel}?`}
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#4b5563]">
                {isInstalling
                  ? 'Installing the update in the background. DeskBill will reopen automatically in a moment.'
                  : 'DeskBill needs to close briefly to finish installing this update. Your data is saved automatically, and DeskBill will reopen when the update finishes.'}
              </p>
            </div>
          </div>

          {!isInstalling && (
            <button
              type="button"
              onClick={onInstallOnQuit}
              aria-label="Close dialog"
              className="rounded-md p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!isInstalling && isEditingDocument && (
          <div className="mt-4 rounded-md border border-[#fde68a] bg-[#fffbeb] px-3 py-2.5 text-xs text-[#92400e]">
            You have an invoice or quote open in the editor. Save any changes first before restarting to install.
          </div>
        )}

        {!isInstalling && (
          <p className="mt-4 text-xs text-[#6b7280]">
            Not ready right now? Choose <strong>Install on Next Quit</strong> and the update will install automatically the next time you{' '}
            {isMac ? 'quit DeskBill (Cmd+Q)' : 'close DeskBill'}.
          </p>
        )}

        {error && (
          <p className="mt-3 text-xs font-medium text-[#b91c1c]" role="alert">
            {error}
          </p>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {!isInstalling && (
            <button
              type="button"
              onClick={onInstallOnQuit}
              className="whitespace-nowrap rounded-md border border-[#d1d5db] bg-white px-3.5 py-2 text-xs font-medium text-[#374151] hover:bg-[#f3f4f6]"
            >
              Install on Next Quit
            </button>
          )}
          <button
            type="button"
            disabled={isInstalling}
            onClick={onConfirmInstall}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-4 py-2 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)] disabled:opacity-70"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isInstalling ? 'animate-spin' : ''}`} />
            <span>{isInstalling ? 'Closing & Installing...' : 'Close & Install Now'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
