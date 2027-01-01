import { useState } from 'react';
import { Download, Monitor, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export function PWAInstallButton({ compact = false }: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          compact
            ? 'inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md border border-[#d1d5db] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition-colors hover:bg-[#f3f4f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]'
            : 'inline-flex w-full items-center justify-center gap-2 whitespace-nowrap shrink-0 rounded-md bg-[var(--brand-color)] px-3.5 py-2 text-xs font-medium text-[var(--brand-fg)] transition-colors hover:bg-[var(--brand-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] focus-visible:ring-offset-2'
        }
      >
        <Download className="h-3.5 w-3.5 shrink-0" />
        <span>{isInstallable ? 'Install App' : 'Install on Computer'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[#e2e5eb] bg-white p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-2.5">
                <Monitor className="h-5 w-5 text-[var(--brand-color)] shrink-0" />
                <h2 id="install-guide-title" className="text-base font-semibold text-[#111827]">
                  {isIOS ? 'Install on iPhone or iPad' : 'Install DeskBill on Your Computer'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="rounded-md p-1 text-[#6b7280] hover:bg-[#f3f4f6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2.5 text-sm text-[#374151] list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Scroll down and choose <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch DeskBill offline like a standalone app.</li>
              </ol>
            ) : (
              <div className="mt-4 space-y-3 text-sm text-[#374151]">
                <p>
                  DeskBill runs completely offline and stores every invoice, client, and service on your own device.
                </p>
                <ol className="space-y-2 list-decimal list-inside">
                  <li>Open DeskBill in <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong>, or <strong>Brave</strong> in its own browser tab.</li>
                  <li>Click the <strong>Install</strong> icon on the right side of the address bar, or open the browser menu and select <strong>Save and share &rarr; Install DeskBill</strong>.</li>
                  <li>It will open in its own desktop window with a taskbar / Dock shortcut and work offline.</li>
                </ol>
                <p className="text-xs text-[#6b7280]">
                  Tip: Open <strong>Settings</strong> anytime to export a JSON backup file of all your records or save individual invoices as HTML/PDF files.
                </p>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="whitespace-nowrap rounded-md bg-[#111827] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#1f2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-40 inline-flex items-center gap-2 rounded-md border border-[#e2e5eb] bg-white px-3 py-2 text-xs font-medium text-[#374151] shadow-sm no-print"
      role="status"
      aria-live="polite"
    >
      <WifiOff className="h-3.5 w-3.5 text-[#b45309] shrink-0" />
      <span>Working offline — saved locally</span>
    </div>
  );
}
