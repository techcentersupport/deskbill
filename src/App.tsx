import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  ClipboardList,
  Download,
  FilePlus2,
  FileText,
  HardDrive,
  LogOut,
  Menu,
  RefreshCw,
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
import { applyBrandTheme, getDisplayBrandName, getEffectiveLogoUrl, getSafeLogoUrl } from './utils/branding';
import {
  formatInvoiceNumber,
  generateId,
  isQuoteDocument,
  todayISO,
  triggerDownload,
} from './utils/invoiceMath';
import {
  type BackupReminderDays,
  type DesktopDataInfo,
  type DesktopUpdateConfig,
  type DesktopUpdateEvent,
  clearFileHandle,
  formatBackupFilename,
  getDesktopRuntime,
  isBackupOverdue,
  loadAutoDailyBackup,
  loadBackupReminderDays,
  loadBrowserStorageSetupDone,
  loadFileHandle,
  loadLastAutoBackupDay,
  loadLastBackupAt,
  pickExistingDatabaseFile,
  pickNewDatabaseFile,
  queryReadWritePermission,
  readBundleFromHandle,
  requestReadWritePermission,
  saveAutoDailyBackup,
  saveBackupReminderDays,
  saveBrowserStorageSetupDone,
  saveLastAutoBackupDay,
  saveLastBackupAt,
  supportsFileSystemAccess,
  writeBundleToHandle,
} from './utils/localFileDb';
import {
  DEFAULT_PROFILE,
  DEFAULT_SERVICES,
  buildBackupBundle,
  clearAllLocalData,
  convertQuoteToInvoice,
  createBlankInvoice,
  createBlankQuote,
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
import { BackupsView } from './components/BackupsView';
import { ClientsView } from './components/ClientsView';
import { DataLocationDialog } from './components/DataLocationDialog';
import { InvoiceEditor } from './components/InvoiceEditor';
import { InvoicesList } from './components/InvoicesList';
import { LoginView } from './components/LoginView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { QuotesList } from './components/QuotesList';
import { ServicesView } from './components/ServicesView';
import { type LocalFileStatus, SettingsView } from './components/SettingsView';
import { UpdateInstallDialog } from './components/UpdateInstallDialog';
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
  const [reminderDays, setReminderDays] = useState<BackupReminderDays>(() =>
    loadBackupReminderDays()
  );
  const [autoDailyBackup, setAutoDailyBackup] = useState(() => loadAutoDailyBackup());
  const [dismissBackupPrompt, setDismissBackupPrompt] = useState(false);
  const [bannerBackupStatus, setBannerBackupStatus] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [updateConfig, setUpdateConfig] = useState<DesktopUpdateConfig>({
    repo: '',
    autoCheck: true,
    autoDownload: false,
  });
  const [updateState, setUpdateState] = useState<DesktopUpdateEvent>({ status: 'idle' });
  const [dismissUpdateBanner, setDismissUpdateBanner] = useState(false);
  const [showInstallDialog, setShowInstallDialog] = useState(false);
  const [installError, setInstallError] = useState('');
  const [desktopDataDir, setDesktopDataDir] = useState('');
  const [desktopDefaultDir, setDesktopDefaultDir] = useState('');
  const [desktopHasData, setDesktopHasData] = useState(false);
  const [showDataLocationDialog, setShowDataLocationDialog] = useState(false);
  const [dataLocationIsFirstRun, setDataLocationIsFirstRun] = useState(false);
  const [showBrowserLocationPrompt, setShowBrowserLocationPrompt] = useState(
    () => !isDesktopExe && !loadBrowserStorageSetupDone()
  );
  const skipNextFileWrite = useRef(true);
  const lastWrittenRef = useRef('');

  const currentUser = users.find((u) => u.id === currentUserId) || null;
  const realInvoices = invoices.filter((doc) => !isQuoteDocument(doc));
  const quotes = invoices.filter((doc) => isQuoteDocument(doc));

  const applyDesktopBundle = async (info: DesktopDataInfo) => {
    setDesktopDataPath(info.dataFilePath);
    if (info.dataDir) setDesktopDataDir(info.dataDir);
    if (info.defaultDataDir) setDesktopDefaultDir(info.defaultDataDir);
    setDesktopHasData(info.exists);

    if (info.exists && desktopRuntime) {
      const raw = await desktopRuntime.readData();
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
    setFileError('');
  };

  useEffect(() => {
    if (!desktopRuntime) return;
    let active = true;
    void (async () => {
      try {
        const info = await desktopRuntime.getDataInfo();
        if (!active) return;
        setDesktopDataPath(info.dataFilePath);
        if (info.dataDir) setDesktopDataDir(info.dataDir);
        if (info.defaultDataDir) setDesktopDefaultDir(info.defaultDataDir);
        setDesktopHasData(info.exists);

        if (info.needsSetup && desktopRuntime.setDataFolder) {
          setDataLocationIsFirstRun(true);
          setShowDataLocationDialog(true);
          return;
        }

        await applyDesktopBundle(info);
        if (active) setDesktopLoaded(true);
      } catch (err) {
        if (!active) return;
        setFileStatus('error');
        setFileError(err instanceof Error ? err.message : 'Could not open local data file.');
        setDesktopLoaded(true);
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
    if (!desktopRuntime || !desktopLoaded || !usersReady || !autoDailyBackup) return;
    if (invoices.length === 0 && clients.length === 0) return;
    const today = todayISO();
    if (loadLastAutoBackupDay() === today) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const bundle = buildBackupBundle(profile, clients, services, invoices, users);
          const saved = await desktopRuntime.saveBackup(JSON.stringify(bundle));
          if (!active) return;
          saveLastAutoBackupDay(today);
          saveLastBackupAt(saved.savedAt);
          setLastBackupAt(saved.savedAt);
        } catch {
          // Non-fatal; user can still back up manually
        }
      })();
    }, 1500);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [desktopRuntime, desktopLoaded, usersReady, autoDailyBackup, profile, clients, services, invoices, users]);

  useEffect(() => {
    if (!desktopRuntime) return;
    let active = true;
    let startupTimer: number | undefined;
    const unsubscribe = desktopRuntime.onUpdateEvent?.((payload) => {
      if (!active) return;
      setUpdateState(payload);
      if (payload.status === 'error') {
        setInstallError(payload.message || 'Could not install update.');
      }
      if (
        payload.status === 'available' ||
        payload.status === 'downloading' ||
        payload.status === 'downloaded' ||
        payload.status === 'installing'
      ) {
        setDismissUpdateBanner(false);
      }
    });

    void (async () => {
      try {
        if (desktopRuntime.getAppVersion) {
          const ver = await desktopRuntime.getAppVersion();
          if (active && ver) setAppVersion(ver);
        }
        if (desktopRuntime.getUpdateConfig) {
          const cfg = await desktopRuntime.getUpdateConfig();
          if (!active) return;
          setUpdateConfig(cfg);
          if (cfg.autoCheck && (cfg.repo || cfg.hasBuiltInFeed) && desktopRuntime.checkForUpdates) {
            startupTimer = window.setTimeout(() => {
              if (!active) return;
              void desktopRuntime.checkForUpdates?.().catch(() => {
                // Non-fatal background check
              });
            }, 4000);
          }
        }
      } catch {
        // Non-fatal if updater IPC is unavailable
      }
    })();

    return () => {
      active = false;
      if (startupTimer !== undefined) window.clearTimeout(startupTimer);
      unsubscribe?.();
    };
  }, [desktopRuntime]);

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

  const handleNewQuote = (client?: Client) => {
    const blank = createBlankQuote(profile, client);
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
      const quoteDoc = isQuoteDocument(invoice);
      setProfile((prev) => ({
        ...prev,
        nextInvoiceNumber: quoteDoc ? prev.nextInvoiceNumber : prev.nextInvoiceNumber + 1,
        nextQuoteNumber: quoteDoc ? (prev.nextQuoteNumber || 1001) + 1 : prev.nextQuoteNumber || 1001,
      }));
      setActiveIsNew(false);
    }
    setActiveInvoice(invoice);
  };

  const handleDuplicateInvoice = (id: string) => {
    const source = invoices.find((inv) => inv.id === id);
    if (!source) return;
    const isQuote = isQuoteDocument(source);
    const copy: Invoice = {
      ...source,
      id: generateId(isQuote ? 'qt' : 'inv'),
      documentType: isQuote ? 'quote' : 'invoice',
      invoiceNumber: isQuote
        ? formatInvoiceNumber(profile.quotePrefix || 'QT-', profile.nextQuoteNumber || 1001)
        : formatInvoiceNumber(profile.invoicePrefix, profile.nextInvoiceNumber),
      status: 'draft',
      quoteStatus: isQuote ? 'draft' : undefined,
      convertedToInvoiceId: isQuote ? '' : source.convertedToInvoiceId,
      sourceQuoteNumber: isQuote ? '' : source.sourceQuoteNumber,
      issueDate: todayISO(),
      paidDate: '',
      amountPaid: 0,
      items: source.items.map((item) => ({ ...item, id: generateId('li') })),
      updatedAt: new Date().toISOString(),
    };
    setInvoices((prev) => [copy, ...prev]);
    setProfile((prev) => ({
      ...prev,
      nextInvoiceNumber: isQuote ? prev.nextInvoiceNumber : prev.nextInvoiceNumber + 1,
      nextQuoteNumber: isQuote ? (prev.nextQuoteNumber || 1001) + 1 : prev.nextQuoteNumber || 1001,
    }));
  };

  const handleConvertQuote = (quote: Invoice, isNewQuote: boolean) => {
    const newInv = convertQuoteToInvoice(quote, profile);
    const updatedQuote: Invoice = {
      ...quote,
      documentType: 'quote',
      quoteStatus: 'approved',
      convertedToInvoiceId: newInv.id,
      updatedAt: new Date().toISOString(),
    };
    setInvoices((prev) => {
      const exists = prev.some((item) => item.id === updatedQuote.id);
      const nextList = exists
        ? prev.map((item) => (item.id === updatedQuote.id ? updatedQuote : item))
        : [updatedQuote, ...prev];
      return [newInv, ...nextList];
    });
    setProfile((prev) => ({
      ...prev,
      nextInvoiceNumber: prev.nextInvoiceNumber + 1,
      nextQuoteNumber:
        isNewQuote && activeIsNew ? (prev.nextQuoteNumber || 1001) + 1 : prev.nextQuoteNumber || 1001,
    }));
    setActiveInvoice(newInv);
    setActiveIsNew(false);
    setView('editor');
  };

  const handleConvertQuoteById = (id: string) => {
    const found = invoices.find((inv) => inv.id === id);
    if (!found) return;
    if (found.convertedToInvoiceId) {
      handleEditInvoice(found.convertedToInvoiceId);
      return;
    }
    handleConvertQuote(found, false);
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
    const target = invoices.find((inv) => inv.id === id);
    setInvoices((prev) => prev.filter((inv) => inv.id !== id));
    if (activeInvoice?.id === id) {
      setActiveInvoice(null);
      setView(target && isQuoteDocument(target) ? 'quotes' : 'invoices');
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

  const handleChangeReminderDays = (days: BackupReminderDays) => {
    setReminderDays(days);
    saveBackupReminderDays(days);
    setDismissBackupPrompt(false);
  };

  const handleChangeAutoDailyBackup = (enabled: boolean) => {
    setAutoDailyBackup(enabled);
    saveAutoDailyBackup(enabled);
  };

  const handleDownloadBackup = async (): Promise<{
    filename: string;
    path?: string;
    savedAt: string;
  }> => {
    const now = new Date();
    const bundle = buildBackupBundle(profile, clients, services, invoices, users);
    if (desktopRuntime) {
      const saved = await desktopRuntime.saveBackup(JSON.stringify(bundle));
      saveLastBackupAt(saved.savedAt);
      setLastBackupAt(saved.savedAt);
      setDismissBackupPrompt(false);
      return saved;
    }
    const filename = formatBackupFilename(now);
    triggerDownload(JSON.stringify(bundle, null, 2), filename, 'application/json');
    const iso = now.toISOString();
    saveLastBackupAt(iso);
    setLastBackupAt(iso);
    setDismissBackupPrompt(false);
    return { filename, savedAt: iso };
  };

  const handleSaveBackupCopy = async (): Promise<{ filename: string } | null> => {
    const now = new Date();
    const bundle = buildBackupBundle(profile, clients, services, invoices, users);
    if (desktopRuntime) {
      const saved = await desktopRuntime.exportCopy(JSON.stringify(bundle));
      if (!saved) return null;
      const iso = now.toISOString();
      saveLastBackupAt(iso);
      setLastBackupAt(iso);
      setDismissBackupPrompt(false);
      return { filename: saved.filename };
    }
    const filename = formatBackupFilename(now);
    triggerDownload(JSON.stringify(bundle, null, 2), filename, 'application/json');
    const iso = now.toISOString();
    saveLastBackupAt(iso);
    setLastBackupAt(iso);
    setDismissBackupPrompt(false);
    return { filename };
  };

  const handleQuickBannerBackup = async () => {
    setBannerBackupStatus('Saving...');
    try {
      const saved = await handleDownloadBackup();
      setBannerBackupStatus(`Saved ${saved.filename}`);
      window.setTimeout(() => setBannerBackupStatus(''), 3000);
    } catch {
      setBannerBackupStatus('');
      navigate('backups');
    }
  };

  const handleSaveUpdateConfig = async (cfg: DesktopUpdateConfig): Promise<DesktopUpdateConfig> => {
    if (!desktopRuntime?.setUpdateConfig) return cfg;
    const saved = await desktopRuntime.setUpdateConfig(cfg);
    setUpdateConfig(saved);
    return saved;
  };

  const handleCheckForUpdates = async (): Promise<DesktopUpdateEvent> => {
    if (!desktopRuntime?.checkForUpdates) {
      return { status: 'error', message: 'Updates are only available in the desktop app.' };
    }
    setUpdateState({ status: 'checking' });
    const result = await desktopRuntime.checkForUpdates();
    setUpdateState(result);
    if (result.status === 'available' || result.status === 'downloaded') {
      setDismissUpdateBanner(false);
    }
    return result;
  };

  const handleDownloadUpdate = async (): Promise<DesktopUpdateEvent> => {
    if (!desktopRuntime?.downloadUpdate) {
      return { status: 'error', message: 'Updates are only available in the desktop app.' };
    }
    setDismissUpdateBanner(false);
    setUpdateState((prev) => ({ ...prev, status: 'downloading', percent: 0 }));
    const result = await desktopRuntime.downloadUpdate();
    setUpdateState((prev) => (result.status === 'downloading' && prev.status === 'downloading' ? prev : result));
    return result;
  };

  const handleRequestInstallUpdate = () => {
    setInstallError('');
    setShowInstallDialog(true);
  };

  const handleConfirmInstallUpdate = async (): Promise<void> => {
    if (!desktopRuntime?.installUpdate) return;
    setInstallError('');
    try {
      if (desktopLoaded && usersReady) {
        const signature = JSON.stringify({ profile, clients, services, invoices, users });
        if (signature !== lastWrittenRef.current) {
          const bundle = buildBackupBundle(profile, clients, services, invoices, users);
          const saved = await desktopRuntime.writeData(JSON.stringify(bundle));
          lastWrittenRef.current = signature;
          setDesktopDataPath(saved.dataFilePath);
          setFileLastSavedAt(saved.savedAt);
          setFileStatus('connected');
        }
      }
    } catch {
      // Proceed even if flush fails; prior auto-saved file remains intact on disk
    }
    const result = await desktopRuntime.installUpdate();
    if (typeof result === 'object' && result && !result.ok) {
      const msg = result.message || 'Could not restart to install the update.';
      setInstallError(msg);
      return;
    }
    if (result === false) {
      setInstallError('Could not restart to install the update.');
      return;
    }
    setUpdateState((prev) => ({ ...prev, status: 'installing' }));
  };

  const handleInstallOnQuit = () => {
    setShowInstallDialog(false);
    setInstallError('');
    setDismissUpdateBanner(true);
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

  const handleConfirmDesktopFolder = async (options: {
    folderPath?: string;
    useDefault?: boolean;
    migrateExisting?: boolean;
  }): Promise<DesktopDataInfo> => {
    if (!desktopRuntime?.setDataFolder) {
      throw new Error('Folder selection is only available in the desktop app.');
    }
    const saved = await desktopRuntime.setDataFolder(options);
    if (saved.exists) {
      await applyDesktopBundle(saved);
    } else {
      setDesktopDataPath(saved.dataFilePath);
      if (saved.dataDir) setDesktopDataDir(saved.dataDir);
      if (saved.defaultDataDir) setDesktopDefaultDir(saved.defaultDataDir);
      setDesktopHasData(false);
      lastWrittenRef.current = '';
      setFileStatus('connected');
      setFileError('');
    }
    setShowDataLocationDialog(false);
    setDataLocationIsFirstRun(false);
    setDesktopLoaded(true);
    return saved;
  };

  const handleOpenChangeDataFolder = () => {
    setDataLocationIsFirstRun(false);
    setShowDataLocationDialog(true);
  };

  const handleBrowserFirstRunCreate = async () => {
    await handleCreateDataFile();
    saveBrowserStorageSetupDone(true);
    setShowBrowserLocationPrompt(false);
  };

  const handleBrowserFirstRunOpen = async () => {
    await handleOpenDataFile();
    saveBrowserStorageSetupDone(true);
    setShowBrowserLocationPrompt(false);
  };

  const handleUseBrowserStorage = () => {
    saveBrowserStorageSetupDone(true);
    setShowBrowserLocationPrompt(false);
  };

  if (isDesktopExe && showDataLocationDialog && dataLocationIsFirstRun) {
    return (
      <div className="min-h-screen bg-[#f6f7f9]">
        <DataLocationDialog
          mode="desktop"
          isFirstRun={true}
          defaultDataDir={desktopDefaultDir || 'Documents/DeskBill'}
          currentDataDir={desktopDataDir}
          hasExistingCurrentData={desktopHasData}
          onChooseDesktopFolder={desktopRuntime?.chooseDataFolder}
          onConfirmDesktopFolder={handleConfirmDesktopFolder}
        />
      </div>
    );
  }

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
    { id: 'quotes', label: 'Quotes', icon: ClipboardList },
    { id: 'editor', label: 'New Invoice', icon: FilePlus2 },
    { id: 'clients', label: 'Clients', icon: Users },
    { id: 'services', label: 'Services', icon: Wrench },
    ...(currentUser.role === 'admin'
      ? [{ id: 'users' as NavView, label: 'Users', icon: ShieldCheck }]
      : []),
    { id: 'backups', label: 'Backups', icon: Archive },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2 px-5 py-5">
          <button
            type="button"
            onClick={() => navigate('invoices')}
            className={`min-w-0 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand-color)] ${
              getSafeLogoUrl(profile.logoDataUrl)
                ? 'flex flex-col items-start gap-2'
                : 'flex items-center gap-3'
            }`}
          >
            <img
              src={logoUrl}
              alt=""
              className={
                getSafeLogoUrl(profile.logoDataUrl)
                  ? 'block h-auto max-h-14 w-auto max-w-[180px] shrink-0 rounded-md object-contain object-left mix-blend-multiply'
                  : 'h-12 w-12 shrink-0 rounded-md object-contain mix-blend-multiply'
              }
            />
            <span className="truncate text-lg font-bold tracking-tight text-[#111827] max-w-[180px]">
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
            const editingQuote = view === 'editor' && Boolean(activeInvoice && isQuoteDocument(activeInvoice));
            const active =
              item.id === 'quotes'
                ? view === 'quotes' || editingQuote
                : item.id === 'editor'
                  ? view === 'editor' && !editingQuote
                  : view === item.id;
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
          onClick={() => navigate('backups')}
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
    <div className="flex min-h-screen bg-[#f6f7f9] text-[#111827] print:block print:min-h-0 print:bg-white">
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
              className="h-10 w-auto max-w-[140px] shrink-0 rounded-md object-contain mix-blend-multiply"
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

          {fileHandle && fileStatus === 'needs-permission' && view !== 'backups' && (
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

          {!dismissBackupPrompt &&
            view !== 'backups' &&
            (invoices.length > 0 || clients.length > 0) &&
            isBackupOverdue(lastBackupAt, reminderDays) &&
            !(currentUser.mustChangePassword && !dismissPwPrompt && view !== 'settings') && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e5eb] bg-[#fffbeb] px-4 py-2.5 text-xs text-[#92400e] sm:px-8">
                <span>
                  {lastBackupAt
                    ? `It has been over ${reminderDays} days since your last backup. Save a fresh copy to keep your records safe.`
                    : 'Keep your records safe by saving your first backup copy.'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleQuickBannerBackup()}
                    className="whitespace-nowrap rounded-md bg-[#111827] px-3 py-1 text-xs font-medium text-white hover:bg-[#1f2937]"
                  >
                    {bannerBackupStatus || 'Back Up Now'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissBackupPrompt(true)}
                    className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#78350f] hover:bg-black/5"
                  >
                    Later
                  </button>
                </div>
              </div>
            )}

          {isDesktopExe &&
            (!dismissUpdateBanner || updateState.status === 'installing') &&
            (updateState.status === 'available' ||
              updateState.status === 'downloading' ||
              updateState.status === 'downloaded' ||
              updateState.status === 'installing') && (
              <div className="no-print border-b border-[#e2e5eb] bg-[var(--brand-tint)] px-4 py-2.5 text-xs text-[#111827] sm:px-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2">
                    <RefreshCw
                      className={`h-3.5 w-3.5 shrink-0 text-[var(--brand-color)] ${
                        updateState.status === 'downloading' || updateState.status === 'installing'
                          ? 'animate-spin'
                          : ''
                      }`}
                    />
                    <span>
                      {updateState.status === 'installing'
                        ? `Closing DeskBill to install ${updateState.version ? `v${updateState.version}` : 'the update'}... It will reopen automatically.`
                        : updateState.status === 'downloaded'
                          ? `DeskBill ${updateState.version ? `v${updateState.version} ` : ''}is ready. DeskBill will close briefly to finish installing and reopen automatically.`
                          : updateState.status === 'downloading'
                            ? `Downloading ${updateState.version ? `v${updateState.version}` : 'update'}... ${Math.round(updateState.percent || 0)}% — you can keep working while it downloads.`
                            : `DeskBill ${updateState.version ? `v${updateState.version} ` : ''}is available. Download in the background now (you'll confirm before closing to install).`}
                    </span>
                  </span>
                  {updateState.status !== 'installing' && (
                    <div className="flex items-center gap-2 shrink-0">
                      {updateState.status === 'downloaded' ? (
                        <>
                          <button
                            type="button"
                            onClick={handleRequestInstallUpdate}
                            className="whitespace-nowrap rounded-md bg-[var(--brand-color)] px-3 py-1 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
                          >
                            Close & Install Now
                          </button>
                          <button
                            type="button"
                            onClick={() => setDismissUpdateBanner(true)}
                            className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#374151] hover:bg-black/5"
                          >
                            Install on Quit
                          </button>
                        </>
                      ) : updateState.status === 'available' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDownloadUpdate()}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[var(--brand-color)] px-3 py-1 text-xs font-medium text-[var(--brand-fg)] hover:bg-[var(--brand-hover)]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download Update</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDismissUpdateBanner(true)}
                            className="whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#374151] hover:bg-black/5"
                          >
                            Later
                          </button>
                        </>
                      ) : null}
                    </div>
                  )}
                </div>
                {updateState.status === 'downloading' && (
                  <div
                    className="mt-2 h-1.5 w-full overflow-hidden rounded bg-black/10"
                    aria-label="Update download progress"
                  >
                    <div
                      className="h-full bg-[var(--brand-color)] transition-all"
                      style={{
                        width: `${Math.min(100, Math.max(2, Math.round(updateState.percent || 0)))}%`,
                      }}
                    />
                  </div>
                )}
              </div>
            )}

          {view === 'invoices' && (
            <InvoicesList
              invoices={realInvoices}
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

          {view === 'quotes' && (
            <QuotesList
              quotes={quotes}
              allInvoices={invoices}
              profile={profile}
              onNewQuote={() => handleNewQuote()}
              onEditQuote={handleEditInvoice}
              onDuplicateQuote={handleDuplicateInvoice}
              onConvertQuote={handleConvertQuoteById}
              onOpenInvoice={handleEditInvoice}
              onPrintQuote={handlePrintInvoice}
              onDeleteQuote={handleDeleteInvoice}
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
              onConvertToInvoice={handleConvertQuote}
              onOpenInvoice={handleEditInvoice}
              onBack={() => navigate(isQuoteDocument(activeInvoice) ? 'quotes' : 'invoices')}
            />
          )}

          {view === 'clients' && (
            <ClientsView
              clients={clients}
              invoices={realInvoices}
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

          {view === 'backups' && (
            <BackupsView
              invoices={realInvoices}
              clients={clients}
              services={services}
              users={users}
              isDesktopExe={isDesktopExe}
              desktopDataPath={desktopDataPath}
              fsSupported={fsSupported}
              connectedFileName={fileHandle?.name || ''}
              fileStatus={fileStatus}
              fileLastSavedAt={fileLastSavedAt}
              fileError={fileError}
              lastBackupAt={lastBackupAt}
              reminderDays={reminderDays}
              autoDailyBackup={autoDailyBackup}
              onChangeReminderDays={handleChangeReminderDays}
              onChangeAutoDailyBackup={handleChangeAutoDailyBackup}
              onBackupNow={handleDownloadBackup}
              onSaveCopyElsewhere={handleSaveBackupCopy}
              onImportBackup={handleImportBackup}
              onCreateDataFile={handleCreateDataFile}
              onOpenDataFile={handleOpenDataFile}
              onReconnectDataFile={handleReconnectDataFile}
              onDisconnectDataFile={handleDisconnectDataFile}
              onOpenDataFolder={handleOpenDataFolder}
              onChangeDataFolder={desktopRuntime?.setDataFolder ? handleOpenChangeDataFolder : undefined}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              currentUser={currentUser}
              profile={profile}
              clients={clients}
              services={services}
              invoices={realInvoices}
              isDesktopExe={isDesktopExe}
              desktopDataPath={desktopDataPath}
              fsSupported={fsSupported}
              connectedFileName={fileHandle?.name || ''}
              fileStatus={fileStatus}
              fileLastSavedAt={fileLastSavedAt}
              fileError={fileError}
              lastBackupAt={lastBackupAt}
              appVersion={appVersion}
              updateConfig={updateConfig}
              updateState={updateState}
              desktopPlatform={desktopRuntime?.platform || ''}
              onSaveUpdateConfig={handleSaveUpdateConfig}
              onCheckForUpdates={handleCheckForUpdates}
              onDownloadUpdate={handleDownloadUpdate}
              onInstallUpdate={handleRequestInstallUpdate}
              onOpenBackups={() => navigate('backups')}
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

      {isDesktopExe && showDataLocationDialog && !dataLocationIsFirstRun && (
        <DataLocationDialog
          mode="desktop"
          isFirstRun={false}
          defaultDataDir={desktopDefaultDir || 'Documents/DeskBill'}
          currentDataDir={desktopDataDir}
          hasExistingCurrentData={desktopHasData}
          onChooseDesktopFolder={desktopRuntime?.chooseDataFolder}
          onConfirmDesktopFolder={handleConfirmDesktopFolder}
          onCancel={() => setShowDataLocationDialog(false)}
        />
      )}

      {!isDesktopExe &&
        showBrowserLocationPrompt &&
        !fileHandle &&
        invoices.length === 0 &&
        clients.length === 0 && (
          <DataLocationDialog
            mode="browser"
            isFirstRun={true}
            fsSupported={fsSupported}
            onCreateBrowserFile={handleBrowserFirstRunCreate}
            onOpenBrowserFile={handleBrowserFirstRunOpen}
            onUseBrowserStorage={handleUseBrowserStorage}
          />
        )}

      {isDesktopExe && showInstallDialog && (
        <UpdateInstallDialog
          version={updateState.version}
          platform={desktopRuntime?.platform || ''}
          isEditingDocument={view === 'editor'}
          isInstalling={updateState.status === 'installing'}
          error={installError}
          onConfirmInstall={() => void handleConfirmInstallUpdate()}
          onInstallOnQuit={handleInstallOnQuit}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
