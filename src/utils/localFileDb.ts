import type { BackupBundle } from '../types';
import { parseBackupBundle } from './storage';

const IDB_NAME = 'deskbill_local_fs_v1';
const IDB_STORE = 'handles';
const IDB_KEY = 'database_file';
const LAST_BACKUP_KEY = 'deskbill_v1_last_backup';

interface FilePickerOptions {
  suggestedName?: string;
  multiple?: boolean;
  excludeAcceptAllOption?: boolean;
  types?: Array<{
    description?: string;
    accept: Record<string, string[]>;
  }>;
}

interface FsWindow extends Window {
  showSaveFilePicker?: (options?: FilePickerOptions) => Promise<FileSystemFileHandle>;
  showOpenFilePicker?: (options?: FilePickerOptions) => Promise<FileSystemFileHandle[]>;
}

interface PermissionCapableHandle extends FileSystemFileHandle {
  queryPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (descriptor?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
}

const JSON_FILE_TYPES: FilePickerOptions['types'] = [
  {
    description: 'DeskBill Database (.json)',
    accept: {
      'application/json': ['.json'],
    },
  },
];

export interface DesktopDataInfo {
  dataFilePath: string;
  dataFileName: string;
  dataDir?: string;
  defaultDataDir?: string;
  backupsDir: string;
  exists: boolean;
  needsSetup?: boolean;
  isCustomLocation?: boolean;
}

export interface DesktopBackupEntry {
  filename: string;
  sizeBytes: number;
  modifiedAt: string;
}

export interface DesktopUpdateConfig {
  repo: string;
  autoCheck: boolean;
  autoDownload: boolean;
  hasBuiltInFeed?: boolean;
  builtInRepo?: string;
}

export interface DesktopUpdateEvent {
  status:
    | 'idle'
    | 'checking'
    | 'available'
    | 'up-to-date'
    | 'downloading'
    | 'downloaded'
    | 'installing'
    | 'needs-repo'
    | 'error';
  version?: string;
  percent?: number;
  message?: string;
}

export interface DesktopInstallResult {
  ok: boolean;
  message?: string;
}

export interface DeskbillDesktopRuntime {
  isDesktopExe: true;
  platform: string;
  getDataInfo: () => Promise<DesktopDataInfo>;
  chooseDataFolder?: () => Promise<{ folderPath: string; hasExistingData: boolean } | null>;
  setDataFolder?: (options: {
    folderPath?: string;
    useDefault?: boolean;
    migrateExisting?: boolean;
  }) => Promise<DesktopDataInfo>;
  readData: () => Promise<string | null>;
  writeData: (raw: string) => Promise<{ dataFilePath: string; savedAt: string }>;
  saveBackup: (raw: string) => Promise<{ path: string; filename: string; savedAt: string }>;
  openFolder: (target?: 'data' | 'backups') => Promise<boolean>;
  exportCopy: (raw: string) => Promise<{ path: string; filename: string } | null>;
  importFile: () => Promise<{ content: string; filename: string } | null>;
  listBackups?: () => Promise<DesktopBackupEntry[]>;
  readBackup?: (filename: string) => Promise<{ filename: string; content: string }>;
  deleteBackup?: (filename: string) => Promise<boolean>;
  getAppVersion?: () => Promise<string>;
  getUpdateConfig?: () => Promise<DesktopUpdateConfig>;
  setUpdateConfig?: (cfg: DesktopUpdateConfig) => Promise<DesktopUpdateConfig>;
  checkForUpdates?: () => Promise<DesktopUpdateEvent>;
  downloadUpdate?: () => Promise<DesktopUpdateEvent>;
  installUpdate?: () => Promise<DesktopInstallResult | boolean>;
  onUpdateEvent?: (callback: (payload: DesktopUpdateEvent) => void) => () => void;
}

export function getDesktopRuntime(): DeskbillDesktopRuntime | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as unknown as { deskbillRuntime?: Partial<DeskbillDesktopRuntime> })
    .deskbillRuntime;
  if (candidate && candidate.isDesktopExe && typeof candidate.getDataInfo === 'function') {
    return candidate as DeskbillDesktopRuntime;
  }
  return null;
}

export function supportsFileSystemAccess(): boolean {
  if (typeof window === 'undefined') return false;
  const w = window as FsWindow;
  return typeof w.showSaveFilePicker === 'function' && typeof w.showOpenFilePicker === 'function';
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Could not open local handle store.'));
  });
}

export async function saveFileHandle(handle: FileSystemFileHandle): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // IndexedDB unavailable
  }
}

export async function loadFileHandle(): Promise<FileSystemFileHandle | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return null;
  try {
    const db = await openHandleDb();
    const result = await new Promise<FileSystemFileHandle | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemFileHandle) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function clearFileHandle(): Promise<void> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) return;
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

export async function queryReadWritePermission(
  handle: FileSystemFileHandle
): Promise<PermissionState> {
  const permHandle = handle as PermissionCapableHandle;
  if (typeof permHandle.queryPermission !== 'function') return 'granted';
  try {
    return await permHandle.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
}

export async function requestReadWritePermission(
  handle: FileSystemFileHandle
): Promise<boolean> {
  const permHandle = handle as PermissionCapableHandle;
  if (typeof permHandle.requestPermission !== 'function') return true;
  try {
    const state = await permHandle.requestPermission({ mode: 'readwrite' });
    return state === 'granted';
  } catch {
    return false;
  }
}

export async function writeBundleToHandle(
  handle: FileSystemFileHandle,
  bundle: BackupBundle
): Promise<void> {
  const writable = await handle.createWritable();
  await writable.write(JSON.stringify(bundle, null, 2));
  await writable.close();
}

export async function readBundleFromHandle(
  handle: FileSystemFileHandle
): Promise<BackupBundle> {
  const file = await handle.getFile();
  const text = await file.text();
  return parseBackupBundle(text);
}

export async function pickNewDatabaseFile(
  initialBundle: BackupBundle
): Promise<FileSystemFileHandle | null> {
  const w = window as FsWindow;
  if (!w.showSaveFilePicker) {
    throw new Error('This browser does not support direct file saving. Use Chrome, Edge, or Brave.');
  }
  try {
    const handle = await w.showSaveFilePicker({
      suggestedName: 'deskbill-data.json',
      types: JSON_FILE_TYPES,
    });
    await writeBundleToHandle(handle, initialBundle);
    await saveFileHandle(handle);
    return handle;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export async function pickExistingDatabaseFile(): Promise<{
  handle: FileSystemFileHandle;
  bundle: BackupBundle;
} | null> {
  const w = window as FsWindow;
  if (!w.showOpenFilePicker) {
    throw new Error('This browser does not support direct file access. Use Chrome, Edge, or Brave.');
  }
  try {
    const [handle] = await w.showOpenFilePicker({
      multiple: false,
      types: JSON_FILE_TYPES,
    });
    if (!handle) return null;
    const granted = await requestReadWritePermission(handle);
    if (!granted) {
      throw new Error('Read/write permission was denied for the selected file.');
    }
    const bundle = await readBundleFromHandle(handle);
    await saveFileHandle(handle);
    return { handle, bundle };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') return null;
    throw err;
  }
}

export function loadLastBackupAt(): string {
  try {
    return window.localStorage.getItem(LAST_BACKUP_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastBackupAt(iso: string): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_KEY, iso);
  } catch {
    // Ignore storage failure
  }
}

export function formatBackupFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `deskbill-backup-${y}-${m}-${d}-${hh}${mm}.json`;
}

export function formatShortTimestamp(iso: string): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export type BackupReminderDays = 0 | 7 | 30;

const REMINDER_DAYS_KEY = 'deskbill_v1_backup_reminder_days';
const AUTO_DAILY_BACKUP_KEY = 'deskbill_v1_auto_daily_backup';
const LAST_AUTO_BACKUP_DAY_KEY = 'deskbill_v1_last_auto_backup_day';

export function loadBackupReminderDays(): BackupReminderDays {
  try {
    const raw = window.localStorage.getItem(REMINDER_DAYS_KEY);
    if (raw === '0' || raw === '7' || raw === '30') {
      return Number(raw) as BackupReminderDays;
    }
    return 7;
  } catch {
    return 7;
  }
}

export function saveBackupReminderDays(days: BackupReminderDays): void {
  try {
    window.localStorage.setItem(REMINDER_DAYS_KEY, String(days));
  } catch {
    // Ignore storage failure
  }
}

export function loadAutoDailyBackup(): boolean {
  try {
    const raw = window.localStorage.getItem(AUTO_DAILY_BACKUP_KEY);
    if (raw === '0') return false;
    return true;
  } catch {
    return true;
  }
}

export function saveAutoDailyBackup(enabled: boolean): void {
  try {
    window.localStorage.setItem(AUTO_DAILY_BACKUP_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage failure
  }
}

export function loadLastAutoBackupDay(): string {
  try {
    return window.localStorage.getItem(LAST_AUTO_BACKUP_DAY_KEY) || '';
  } catch {
    return '';
  }
}

export function saveLastAutoBackupDay(day: string): void {
  try {
    window.localStorage.setItem(LAST_AUTO_BACKUP_DAY_KEY, day);
  } catch {
    // Ignore storage failure
  }
}

export function isBackupOverdue(lastBackupAt: string, reminderDays: BackupReminderDays): boolean {
  if (reminderDays === 0) return false;
  if (!lastBackupAt) return true;
  const lastMs = new Date(lastBackupAt).getTime();
  if (Number.isNaN(lastMs)) return true;
  const elapsedDays = (Date.now() - lastMs) / (1000 * 60 * 60 * 24);
  return elapsedDays >= reminderDays;
}

export function formatRelativeBackupAge(iso: string): string {
  if (!iso) return 'No backup saved yet';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'No backup saved yet';
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin} min ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hour${diffHr === 1 ? '' : 's'} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'Yesterday';
  return `${diffDay} days ago`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 1024) return `${Math.max(0, Math.round(bytes))} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

const BROWSER_SETUP_DONE_KEY = 'deskbill_v1_storage_setup_done';

export function loadBrowserStorageSetupDone(): boolean {
  try {
    return window.localStorage.getItem(BROWSER_SETUP_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveBrowserStorageSetupDone(done = true): void {
  try {
    if (done) {
      window.localStorage.setItem(BROWSER_SETUP_DONE_KEY, '1');
    } else {
      window.localStorage.removeItem(BROWSER_SETUP_DONE_KEY);
    }
  } catch {
    // Ignore storage failure
  }
}
