import { useEffect, useRef, useState } from 'react';
import {
  FilePlus2,
  FileText,
  HardDrive,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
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
  UserAccount,
} from './types';
import { createDefaultAdminAccount } from './utils/auth';
import { applyBrandTheme, getDisplayBrandName, getEffectiveLogoUrl } from './utils/branding';
import {
  formatInvoiceNumber,
  generateId,
  todayISO,
  triggerDownload,
} from './utils/invoiceMath';
import {
  clearFileHandle,
  formatBackupFilename,
  getDesktopRuntime,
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
  loadUsers,
  parseBackupBundle,
  saveClients,
  saveInvoices,
  saveProfile,
  saveServices,
  saveUsers,
} from './utils/storage';
import { ClientsView } from './components/ClientsView';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicesList } from './components/InvoicesList';
import { LoginView } from './components/LoginView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ServicesView } from './components/ServicesView';
import { type LocalFileStatus, SettingsView } from './components/SettingsView';
import { UsersView } from './components/UsersView';

export default function App() {
  const [profile, setProfile] = useState<BusinessProfile>(() => loadProfile());
  const [clients, setClients] = useState<Client[]>(() => loadClients());
  const [services, setServices] = useState<ServiceItem[]>(() => loadServices());
  const [invoices, setInvoices] = useState<Invoice[]>(() => loadInvoices());
  const [users, setUsers] = useState<UserAccount[]>(() => loadUsers());
  const [usersReady, setUsersReady] = useState(() => loadUsers().length > 0);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [dismissPwPrompt, setDismissPwPrompt] = useState(false);

  const [view, setView] = useState<NavView>('invoices');
  const [activeInvoice, setActiveInvoice] = useState<Invoice | null>(null);
  const [activeIsNew, setActiveIsNew] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pendingPrint, setPendingPrint] = useState(false);

  const desktopRuntime = getDesktopRuntime();
  const isDesktopExe = Boolean(desktopRuntime);
  const fsSupported = !isDesktopExe && supportsFileSystemAccess();
  const [desktopDataPath, setDesktopDataPath] = useState('');
  const [desktopLoaded, setDesktopLoaded] = useState(!isDesktopExe);
  const [fileHandle, setFileHandle] = useState<FileSystemFileHandle | null>(null);
  const [fileStatus, setFileStatus] = useState<LocalFileStatus>('disconnected');
  const [fileLastSavedAt, setFileLastSavedAt] = useState('');
  const [fileError, setFileError] = useState('');
  const [lastBackupAt, setLastBackupAt] = useState(() => loadLastBackupAt());
  const skipNextFileWrite = useRef(true);
  const lastWrittenRef = useRef('');

  const currentUser = users.find((u) => u.id === currentUserId) || null;

  useEffect(() => {
    if (!desktopRuntime) return;
    let active = true;
    void (async () => {
      try {
        const info = await desktopRuntime.getDataInfo();
        if (!active) return;
        setDesktopDataPath(info.dataFilePath);

        if (info.exists) {
          const raw = await desktopRuntime.readData();
          if (!active) return;
          if (raw) {
            const bundle = parseBackupBundle(raw);
            skipNextFileWrite.current = true;
            setProfile(bundle.profile);
            setClients(bundle.clients);
            setServices(bundle.services);
            setInvoices(bundle.invoices);
            if (bundle.users && bundle.users.length > 0) {
              setUsers(bundle.users);
              saveUsers(bundle.users);
              setUsersReady(true);
            }
            lastWrittenRef.current = JSON.stringify({
              profile: bundle.profile,
              clients: bundle.clients,
              services: bundle.services,
              invoices: bundle.invoices,
              users: bundle.users && bundle.users.length > 0 ? bundle.users : users,
            });
            setFileLastSavedAt(bundle.exportedAt || new Date().toISOString());
          }
        }
        setFileStatus('connected');
      } catch (err) {
        if (!active) return;
        setFileStatus('error');
        setFileError(err instanceof Error ? err.message : 'Could not open local data file.');
      } finally {
        if (active) setDesktopLoaded(true);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopRuntime]);

  useEffect(() => {
    if (!desktopLoaded) return;
    if (users.length > 0) {
      setUsersReady(true);
      return;
    }
    let active = true;
    void (async () => {
      try {
        const defaultAdmin = await createDefaultAdminAccount();
        if (!active) return;
        setUsers([defaultAdmin]);
        saveUsers([defaultAdmin]);
      } finally {
        if (active) setUsersReady(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [users.length, desktopLoaded]);

  useEffect(() => {
    saveProfile(profile);
    applyBrandTheme(profile.invoiceAccent, profile.appBrandName);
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
    if (users.length > 0) {
      saveUsers(users);
    }
  }, [users]);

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
          const nextUsers = bundle.users && bundle.users.length > 0 ? bundle.users : users;
          lastWrittenRef.current = JSON.stringify({
            profile: bundle.profile,
            clients: bundle.clients,
            services: bundle.services,
            invoices: bundle.invoices,
            users: nextUsers,
          });
          setProfile(bundle.profile);
          setClients(bundle.clients);
          setServices(bundle.services);
          setInvoices(bundle.invoices);
          if (bundle.users && bundle.users.length > 0) {
            setUsers(bundle.users);
          }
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fsSupported]);

  const isFileWritable = fileStatus === 'connected' || fileStatus === 'saving';

  useEffect(() => {
    if (!desktopRuntime || !desktopLoaded || !usersReady) return;
    const signature = JSON.stringify({ profile, clients, services, invoices, users });
    if (signature === lastWrittenRef.current) return;

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          setFileStatus('saving');
          const bundle = buildBackupBundle(profile, clients, services, invoices, users);
          const result = await desktopRuntime.writeData(JSON.stringify(bundle));
          lastWrittenRef.current = signature;
          setDesktopDataPath(result.dataFilePath);
          setFileStatus('connected');
          setFileLastSavedAt(result.savedAt);
          setFileError('');
        } catch (err) {
          setFileStatus('error');
          setFileError(err instanceof Error ? err.message : 'Failed to write local data file.');
        }
      })();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [desktopRuntime, desktopLoaded, usersReady, profile, clients, services, invoices, users]);

  useEffect(() => {
    if (desktopRuntime || !fileHandle || !isFileWritable) return;
    const signature = JSON.stringify({ profile, clients, services, invoices, users });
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
          const bundle = buildBackupBundle(profile, clients, services, invoices, users);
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
  }, [desktopRuntime, profile, clients, services, invoices, users, fileHandle, isFileWritable]);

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

  const handleSignIn = (user: UserAccount) => {
    const now = new Date().toISOString();
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, lastLoginAt: now } : u))
    );
    setCurrentUserId(user.id);
    setDismissPwPrompt(false);
    setView('invoices');
  };

  const handleSignOut = () => {
    setCurrentUserId(null);
    setActiveInvoice(null);
    setMobileMenuOpen(false);
    setView('invoices');
  };

  const handleAddUser = (user: UserAccount) => {
    if (!currentUser || currentUser.role !== 'admin') return;
    setUsers((prev) => [...prev, user]);
  };

  const handleUpdateUser = (updated: UserAccount) => {
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
  };

  const handleDeleteUser = (id: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
  };

  const handleImportBackup = (bundle: BackupBundle) => {
    setProfile(bundle.profile);
    setClients(bundle.clients);
    setServices(bundle.services);
    setInvoices(bundle.invoices);
    if (bundle.users && bundle.users.some((u) => u.role === 'admin')) {
      setUsers(bundle.users);
    }
  };

  const handleCreateDataFile = async () => {
    try {
      const bundle = buildBackupBundle(profile, clients, services, invoices, users);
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
      if (opened.bundle.users && opened.bundle.users.some((u) => u.role === 'admin')) {
        setUsers(opened.bundle.users);
      }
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
      if (bundle.users && bundle.users.some((u) => u.role === 'admin')) {
        setUsers(bundle.users);
      }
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

  const handleOpenDataFolder = async (target: 'data' | 'backups' = 'data') => {
    if (!desktopRuntime) return;
    await desktopRuntime.openFolder(target);
  };

  const handleDownloadBackup = async () => {
    const now = new Date();
    const bundle = buildBackupBundle(profile, clients, services, invoices, users);
    if (desktopRuntime) {
      const saved = await desktopRuntime.saveBackup(JSON.stringify(bundle));
      saveLastBackupAt(saved.savedAt);
      setLastBackupAt(saved.savedAt);
      return;
    }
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
    setCurrentUserId(null);
    setUsers([]);
    setUsersReady(false);
    setView('invoices');
  };

  if (!usersReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f6f7f9] p-4">
        <div className="text-sm text-[#4b5563]">Preparing DeskBill...</div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <LoginView
        profile={profile}
        users={users}
        onSignIn={handleSignIn}
      />
    );
  }

  const brandName = getDisplayBrandName(profile);
  const logoUrl = getEffectiveLogoUrl(profile);

  const navItems: { id: NavView; label: string; icon: typeof FileText }[] = [
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'editor', label: 'New Invoice', icon: FilePlus2 },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'services', label: 'Services', icon: Wrench },
    ...(currentUser.role === 'admin'
      ? [{ id: 'users' as NavView, label: 'Users', icon: ShieldCheck }]
      : []),
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-2 px-5 py-5">
          <button
            type="button"
            onClick={() => navigate('invoices')}
            className="flex min-w-0 items-center gap-2.5 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <img
              src={logoUrl}
              alt=""
              className="h-8 w-8 shrink-0 rounded-md object-contain mix-blend-multiply"
            />
            <span className="truncate text-lg font-bold tracking-tight text-[#111827]">
              {brandName}
            </span>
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
                className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-md px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] ${
                  active
                    ? 'bg-[var(--brand-tint)] text-[var(--brand-color)]'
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
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-[#111827]">
              {currentUser.displayName}
            </div>
            <div className="truncate text-[11px] text-[#6b7280]">
              {currentUser.role === 'admin' ? 'Administrator' : 'User'}
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="rounded-md p-1.5 text-[#4b5563] hover:bg-[#f3f4f6] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        <PWAInstallButton />
        <button
          type="button"
          onClick={() => navigate('settings')}
          className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left text-[11px] text-[#4b5563] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)]"
        >
          <HardDrive className="h-3.5 w-3.5 shrink-0 text-[#6b7280]" />
          <span className="truncate">
            {isDesktopExe
              ? 'deskbill-data.json · Auto-saved'
              : fileHandle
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
        <header className="no-print flex items-center justify-between gap-3 border-b border-[#e2e5eb] bg-white px-4 py-3 lg:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-[#374151] hover:bg-[#f3f4f6]"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src={logoUrl}
              alt=""
              className="h-7 w-7 shrink-0 rounded-md object-contain mix-blend-multiply"
            />
            <span className="truncate text-base font-bold tracking-tight text-[#111827]">
              {brandName}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleNewInvoice()}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-3 py-1.5 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            <span>New</span>
          </button>
        </header>

        <main className="flex-1 min-w-0">
          {currentUser.mustChangePassword && !dismissPwPrompt && view !== 'settings' && (
            <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e5eb] bg-[var(--brand-tint)] px-4 py-2.5 text-xs text-[#111827] sm:px-8">
              <span>
                You are signed in with the default administrator password. Set your own password in Settings to secure this copy.
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigate('settings')}
                  className="whitespace-nowrap rounded-md bg-[var(--brand-color)] px-3 py-1 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
                >
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={() => setDismissPwPrompt(true)}
                  className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#374151] hover:bg-black/5"
                >
                  Later
                </button>
              </div>
            </div>
          )}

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

          {view === 'users' && (
            <UsersView
              users={users}
              currentUser={currentUser}
              onAddUser={handleAddUser}
              onUpdateUser={handleUpdateUser}
              onDeleteUser={handleDeleteUser}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              profile={profile}
              clients={clients}
              services={services}
              invoices={invoices}
              isDesktopExe={isDesktopExe}
              desktopDataPath={desktopDataPath}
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
              onOpenDataFolder={handleOpenDataFolder}
              onDownloadBackup={handleDownloadBackup}
              onSaveProfile={setProfile}
              onUpdateUser={handleUpdateUser}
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
