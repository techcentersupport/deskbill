import { useEffect, useRef, useState } from 'react';
import {
  FilePlus2,
  FileText,
  HardDrive,
  Menu,
  Settings,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  BackupBundle,
  BusinessProfile,
  Client,
  Invoice,
  NavView,
  ServiceItem,
} from './types';
import {
  formatInvoiceNumber,
  generateId,
  todayISO,
  triggerDownload,
} from './utils/invoiceMath';
import {
  clearFileHandle,
  formatBackupFilename,
  loadFileHandle,
  loadLastBackupAt,
  pickExistingDatabaseFile,
  pickNewDatabaseFile,
  queryReadWritePermission,
  readBundleFromHandle,
  requestReadWritePermission,
  saveLastBackupAt,
  supportsFileSystemAccess,
  writeBundleToHandle,
} from './utils/localFileDb';
import {
  DEFAULT_PROFILE,
  DEFAULT_SERVICES,
  buildBackupBundle,
  clearAllLocalData,
  createBlankInvoice,
  createExampleInvoice,
  loadClients,
  loadInvoices,
  loadProfile,
  loadServices,
  saveClients,
  saveInvoices,
  saveProfile,
  saveServices,
} from './utils/storage';
import { ClientsView } from './components/ClientsView';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicesList } from './components/InvoicesList';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ServicesView } from './components/ServicesView';
import { type LocalFileStatus, SettingsView } from './components/SettingsView';

export default function App() {
  const [profile, setProfile] = useState<BusinessProfile>(() => loadProfile());
  const [clients, setClients] = useState<Client[]>(() => loadClients());
  const [services, setServices] = useState<ServiceItem[]>(() => loadServices());
  const [invoices, setInvoices] = useState<Invoice[]>(() => loadInvoices());

  const [view, setView] = useState<NavView>('invoices');
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [activeIsNew, setActiveIsNew] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);

  const fsSupported = supportsFileSystemAccess();
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [fileStatus, setFileStatus] = useState<LocalFileStatus>('disconnected');
  const [fileLastSavedAt, setFileLastSavedAt] = useState('');
  const [fileError, setFileError] = useState('');
  const [lastBackupAt, setLastBackupAt] = useState(() => loadLastBackupAt());
  const skipNextFileWrite = useRef(true);
  const lastWrittenRef = useRef('');

  useEffect(() => {
    saveProfile(profile);
  }, [profile]);

  useEffect(() => {
    saveClients(clients);
  }, [clients]);

  useEffect(() => {
    saveServices(services);
  }, [services]);

  useEffect(() => {
    saveInvoices(invoices);
  }, [invoices]);

  useEffect(() => {
    if (!fsSupported) return;
    let active = true;
    void (async () => {
      const remembered = await loadFileHandle();
      if (!active || !remembered) return;
      setFileHandle(remembered);
      const perm = await queryReadWritePermission(remembered);
      if (!active) return;
      if (perm === 'granted') {
        try {
          const bundle = await readBundleFromHandle(remembered);
          if (!active) return;
          skipNextFileWrite.current = true;
          lastWrittenRef.current = JSON.stringify({
            profile: bundle.profile,
            clients: bundle.clients,
            services: bundle.services,
            invoices: bundle.invoices,
          });
          setProfile(bundle.profile);
          setClients(bundle.clients);
          setServices(bundle.services);
          setInvoices(bundle.invoices);
          setFileStatus('connected');
          setFileLastSavedAt(bundle.exportedAt || new Date().toISOString());
        } catch (err) {
          if (!active) return;
          setFileStatus('error');
          setFileError(err instanceof Error ? err.message : 'Could not read linked file.');
        }
      } else {
        setFileStatus('needs-permission');
      }
    })();
    return () => {
      active = false;
    };
  }, [fsSupported]);

  const isFileWritable = fileStatus === 'connected' || fileStatus === 'saving';

  useEffect(() => {
    if (!fileHandle || !isFileWritable) return;
    const signature = JSON.stringify({ profile, clients, services, invoices });
    if (skipNextFileWrite.current) {
      skipNextFileWrite.current = false;
      lastWrittenRef.current = signature;
      return;
    }
    if (signature === lastWrittenRef.current) return;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setFileStatus('saving');
          const bundle = buildBackupBundle(profile, clients, services, invoices);
          await writeBundleToHandle(fileHandle, bundle);
          lastWrittenRef.current = signature;
          setFileStatus('connected');
          setFileLastSavedAt(new Date().toISOString());
          setFileError('');
        } catch (err) {
          setFileStatus('error');
          setFileError(err instanceof Error ? err.message : 'Failed to write to local file.');
        }
      })();
    }, 450);
    return () => window.clearTimeout(timer);
  }, [profile, clients, services, invoices, fileHandle, isFileWritable]);

  useEffect(() => {
    if (!pendingPrint || view !== 'editor' || !activeInvoice) return;
    const timer = window.setTimeout(() => {
      window.print();
      setPendingPrint(false);
    }, 120);
    return () => window.clearTimeout(timer);
  }, [pendingPrint, view, activeInvoice]);

  const navigate = (next: NavView) => {
    setMobileMenuOpen(false);
    if (next === 'editor') {
      const blank = createBlankInvoice(profile);
      setActiveInvoice(blank);
      setActiveIsNew(true);
      setView('editor');
      return;
    }
    setView(next);
  };

  const handleNewInvoice = (client?: Client) => {
    const blank = createBlankInvoice(profile, client);
    setActiveInvoice(blank);
    setActiveIsNew(true);
    setMobileMenuOpen(false);
    setView('editor');
  };

  const handleLoadExample = () => {
    const sample = createExampleInvoice(profile);
    setInvoices((prev) => [sample, ...prev]);
    setProfile((prev) => ({
      ...prev,
      nextInvoiceNumber: prev.nextInvoiceNumber + 1,
    }));
    setActiveInvoice(sample);
    setActiveIsNew(false);
    setView('editor');
  };

  const handleEditInvoice = (id: string) => {
    const found = invoices.find((inv) => inv.id === id);
    if (!found) return;
    setActiveInvoice(found);
    setActiveIsNew(false);
    setView('editor');
  };

  const handlePrintInvoice = (id: string) => {
    const found = invoices.find((inv) => inv.id === id);
    if (!found) return;
    setActiveInvoice(found);
    setActiveIsNew(false);
    setView('editor');
    setPendingPrint(true);
  };

  const handleSaveInvoice = (invoice: Invoice, isNew: boolean) => {
    setInvoices((prev) => {
      const exists = prev.some((item) => item.id === invoice.id);
      if (exists) {
        return prev.map((item) => (item.id === invoice.id ? invoice : item));
      }
      return [invoice, ...prev];
    });
    if (isNew && activeIsNew) {
      setProfile((prev) => ({
        ...prev,
        nextInvoiceNumber: prev.nextInvoiceNumber + 1,
      }));
      setActiveIsNew(false);
    }
    setActiveInvoice(invoice);
  };

  const handleDuplicateInvoice = (id: string) => {
    const source = invoices.find((inv) => inv.id === id);
    if (!source) return;
    const copy: Invoice = {
      ...source,
      id: generateId('inv'),
      invoiceNumber: formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceNumber),
      status: 'draft',
      issueDate: todayISO(),
      paidDate: '',
      amountPaid: 0,
      items: source.items.map((item) => ({ ...item, id: generateId('li') })),
      updatedAt: new Date().toISOString(),
    };
    setInvoices((prev) => [copy, ...prev]);
    setProfile((prev) => ({
      ...prev,
      nextInvoiceNumber: prev.nextInvoiceNumber + 1,
    }));
  };

  const handleMarkPaid = (id: string) => {
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.id === id
          ? {
              ...inv,
              status: 'paid',
              paidDate: todayISO(),
              updatedAt: new Date().toISOString(),
            }
          : inv
      )
    );
  };

  const handleDeleteInvoice = (id: string) => {
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
    if (activeInvoice?.id === id) {
      setActiveInvoice(null);
      setView('invoices');
    }
  };

  const handleSaveClient = (client: Client) => {
    setClients((prev) => {
      const exists = prev.some((c) => c.id === client.id);
      return exists ? prev.map((c) => (c.id === client.id ? client : c)) : [...prev, client];
    });
  };

  const handleDeleteClient = (id: string) => {
    setClients((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSaveService = (service: ServiceItem) => {
    setServices((prev) => {
      const exists = prev.some((s) => s.id === service.id);
      return exists ? prev.map((s) => (s.id === service.id ? service : s)) : [...prev, service];
    });
  };

  const handleDeleteService = (id: string) => {
    setServices((prev) => prev.filter((s) => s.id !== id));
  };

  const handleImportBackup = (bundle: BackupBundle) => {
    setProfile(bundle.profile);
    setClients(bundle.clients);
    setServices(bundle.services);
    setInvoices(bundle.invoices);
  };

  const handleCreateDataFile = async () => {
    try {
      const bundle = buildBackupBundle(profile, clients, services, invoices);
      const handle = await pickNewDatabaseFile(bundle);
      if (!handle) return;
      skipNextFileWrite.current = true;
      setFileHandle(handle);
      setFileStatus('connected');
      setFileLastSavedAt(new Date().toISOString());
      setFileError('');
    } catch (err) {
      setFileStatus('error');
      setFileError(err instanceof Error ? err.message : 'Could not create database file.');
    }
  };

  const handleOpenDataFile = async () => {
    try {
      const opened = await pickExistingDatabaseFile();
      if (!opened) return;
      skipNextFileWrite.current = true;
      setFileHandle(opened.handle);
      setProfile(opened.bundle.profile);
      setClients(opened.bundle.clients);
      setServices(opened.bundle.services);
      setInvoices(opened.bundle.invoices);
      setFileStatus('connected');
      setFileLastSavedAt(opened.bundle.exportedAt || new Date().toISOString());
      setFileError('');
    } catch (err) {
      setFileStatus('error');
      setFileError(err instanceof Error ? err.message : 'Could not open database file.');
    }
  };

  const handleReconnectDataFile = async () => {
    if (!fileHandle) return;
    try {
      const granted = await requestReadWritePermission(fileHandle);
      if (!granted) {
        setFileStatus('needs-permission');
        setFileError('Permission was denied. Click Reconnect to try again.');
        return;
      }
      const bundle = await readBundleFromHandle(fileHandle);
      skipNextFileWrite.current = true;
      setProfile(bundle.profile);
      setClients(bundle.clients);
      setServices(bundle.services);
      setInvoices(bundle.invoices);
      setFileStatus('connected');
      setFileLastSavedAt(bundle.exportedAt || new Date().toISOString());
      setFileError('');
    } catch (err) {
      setFileStatus('error');
      setFileError(err instanceof Error ? err.message : 'Could not reconnect to local file.');
    }
  };

  const handleDisconnectDataFile = async () => {
    await clearFileHandle();
    setFileHandle(null);
    setFileStatus('disconnected');
    setFileLastSavedAt('');
    setFileError('');
  };

  const handleDownloadBackup = () => {
    const now = new Date();
    const bundle = buildBackupBundle(profile, clients, services, invoices);
    triggerDownload(
      JSON.stringify(bundle, null, 2),
      formatBackupFilename(now),
      'application/json'
    );
    const iso = now.toISOString();
    saveLastBackupAt(iso);
    setLastBackupAt(iso);
  };

  const handleResetAllData = () => {
    void clearFileHandle();
    clearAllLocalData();
    setFileHandle(null);
    setFileStatus('disconnected');
    setFileLastSavedAt('');
    setFileError('');
    setLastBackupAt('');
    setProfile(DEFAULT_PROFILE);
    setClients([]);
    setServices(DEFAULT_SERVICES);
    setInvoices([]);
    setActiveInvoice(null);
    setView('invoices');
  };

  const navItems: { id: NavView; label: string; icon: typeof FileText }[] = [
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'editor', label: 'New Invoice', icon: FilePlus2 },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'services', label: 'Services', icon: Wrench },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between px-5 py-5">
          <button
            type="button"
            onClick={() => navigate('invoices')}
            className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] rounded"
          >
            DeskBill
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="rounded-md p-1 text-[#6b7280] hover:bg-[#f3f4f6] lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-0.5 px-3" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8] ${
                  active
                    ? 'bg-[#eff6ff] text-[#1d4ed8]'
                    : 'text-[#374151] hover:bg-[#f3f4f6] hover:text-[#111827]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-[#e2e5eb] p-4">
        <PWAInstallButton />
        <button
          type="button"
          onClick={() => navigate('settings')}
          className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[11px] text-[#4b5563] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1d4ed8]"
        >
          <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
          <span className="truncate">
            {fileHandle
              ? fileStatus === 'needs-permission'
                ? `Reconnect ${fileHandle.name}`
                : fileHandle.name
              : 'Local storage · Set up file'}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#f6f7f9] text-[#111827]">
      <aside className="no-print hidden w-[240px] shrink-0 border-r border-[#e2e5eb] bg-white lg:sticky lg:top-0 lg:block lg:h-screen">
        {renderSidebarContent()}
      </aside>

      {mobileMenuOpen && (
        <div
          className="no-print fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
        >
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 h-full w-[260px] max-w-[82vw] border-r border-[#e2e5eb] bg-white">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print flex items-center justify-between border-b border-[#e2e5eb] bg-white px-4 py-3 lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-[#374151] hover:bg-[#f3f4f6]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-base font-bold tracking-tight text-[#111827] whitespace-nowrap">
              DeskBill
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleNewInvoice()}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md bg-[#1d4ed8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1e40af]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </header>

        <main className="flex-1 min-w-0">
          {fileHandle && fileStatus === 'needs-permission' && view !== 'settings' && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e5eb] bg-[#fffbeb] px-4 py-2.5 text-xs text-[#92400e] sm:px-8">
              <span>
                Your local database file <strong>{fileHandle.name}</strong> is ready to reconnect so changes auto-save.
              </span>
              <button
                type="button"
                onClick={() => void handleReconnectDataFile()}
                className="whitespace-nowrap rounded-md bg-[#111827] px-3 py-1 text-xs font-medium text-white hover:bg-[#1f2937]"
              >
                Reconnect File
              </button>
            </div>
          )}

          {view === 'invoices' && (
            <InvoicesList
              invoices={invoices}
              profile={profile}
              onNewInvoice={() => handleNewInvoice()}
              onLoadExample={handleLoadExample}
              onEditInvoice={handleEditInvoice}
              onDuplicateInvoice={handleDuplicateInvoice}
              onMarkPaid={handleMarkPaid}
              onDeleteInvoice={handleDeleteInvoice}
              onPrintInvoice={handlePrintInvoice}
              onOpenSettings={() => navigate('settings')}
            />
          )}

          {view === 'editor' && activeInvoice && (
            <InvoiceEditor
              key={activeInvoice.id}
              initialInvoice={activeInvoice}
              isNew={activeIsNew}
              profile={profile}
              clients={clients}
              services={services}
              onSaveInvoice={handleSaveInvoice}
              onSaveClientFromInvoice={handleSaveClient}
              onBack={() => navigate('invoices')}
            />
          )}

          {view === 'clients' && (
            <ClientsView
              clients={clients}
              invoices={invoices}
              currency={profile.currency || 'USD'}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
              onNewInvoiceForClient={(client) => handleNewInvoice(client)}
            />
          )}

          {view === 'services' && (
            <ServicesView
              services={services}
              currency={profile.currency || 'USD'}
              onSaveService={handleSaveService}
              onDeleteService={handleDeleteService}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              profile={profile}
              clients={clients}
              services={services}
              invoices={invoices}
              fsSupported={fsSupported}
              connectedFileName={fileHandle?.name || ''}
              fileStatus={fileStatus}
              fileLastSavedAt={fileLastSavedAt}
              fileError={fileError}
              lastBackupAt={lastBackupAt}
              onCreateDataFile={handleCreateDataFile}
              onOpenDataFile={handleOpenDataFile}
              onReconnectDataFile={handleReconnectDataFile}
              onDisconnectDataFile={handleDisconnectDataFile}
              onDownloadBackup={handleDownloadBackup}
              onSaveProfile={setProfile}
              onImportBackup={handleImportBackup}
              onResetAllData={handleResetAllData}
            />
          )}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
}
