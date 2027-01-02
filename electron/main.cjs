const { app, BrowserWindow, Menu, dialog, ipcMain, protocol, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const APP_SCHEME = 'app';
const APP_HOST = 'deskbill';
const DIST_DIR = path.join(__dirname, 'dist');
const MAX_DATA_BYTES = 10 * 1024 * 1024; // 10 MB safety limit

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_SCHEME,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

function getStorageConfigPath() {
  return path.join(app.getPath('userData'), 'storage-config.json');
}

function getDefaultBaseDir() {
  try {
    return path.join(app.getPath('documents'), 'DeskBill');
  } catch {
    return path.join(app.getPath('userData'), 'DeskBill');
  }
}

function readStorageConfig() {
  try {
    const cfgPath = getStorageConfigPath();
    if (!fs.existsSync(cfgPath)) {
      return { dataDir: '', configured: false };
    }
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    const rawDir = typeof parsed.dataDir === 'string' ? parsed.dataDir.trim() : '';
    const dataDir = rawDir && path.isAbsolute(rawDir) ? path.resolve(rawDir) : '';
    return {
      dataDir,
      configured: Boolean(parsed.configured && dataDir),
    };
  } catch {
    return { dataDir: '', configured: false };
  }
}

function writeStorageConfig(dataDir) {
  const payload = {
    dataDir: path.resolve(dataDir),
    configured: true,
    updatedAt: new Date().toISOString(),
  };
  atomicWriteFile(getStorageConfigPath(), JSON.stringify(payload, null, 2));
  return payload;
}

function getDataPaths() {
  const cfg = readStorageConfig();
  const defaultDir = getDefaultBaseDir();
  const isCustomLocation = Boolean(cfg.configured && cfg.dataDir && path.resolve(cfg.dataDir) !== path.resolve(defaultDir));
  const baseDir = cfg.configured && cfg.dataDir ? path.resolve(cfg.dataDir) : defaultDir;
  const backupsDir = path.join(baseDir, 'backups');
  const dataFilePath = path.join(baseDir, 'deskbill-data.json');
  const needsSetup = !cfg.configured && !fs.existsSync(path.join(defaultDir, 'deskbill-data.json'));
  return { baseDir, defaultDir, backupsDir, dataFilePath, isCustomLocation, needsSetup };
}

function validateBundleText(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Data payload must be a JSON string.');
  }
  if (Buffer.byteLength(raw, 'utf8') > MAX_DATA_BYTES) {
    throw new Error('Database payload exceeds the 10 MB limit.');
  }
  const parsed = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || parsed.app !== 'DeskBill') {
    throw new Error('File is not a valid DeskBill database.');
  }
  return JSON.stringify(parsed, null, 2);
}

function atomicWriteFile(filePath, content) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function ensureLocalDataFile() {
  const { baseDir, backupsDir, dataFilePath } = getDataPaths();
  fs.mkdirSync(backupsDir, { recursive: true });
  return { baseDir, backupsDir, dataFilePath, exists: fs.existsSync(dataFilePath) };
}

function formatBackupFilename(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `deskbill-backup-${y}-${m}-${d}-${hh}${mm}${ss}.json`;
}

function registerDesktopIpc() {
  ipcMain.handle('desktop:get-info', () => {
    const info = getDataPaths();
    if (!info.needsSetup) {
      fs.mkdirSync(info.backupsDir, { recursive: true });
    }
    return {
      dataFilePath: info.dataFilePath,
      dataFileName: path.basename(info.dataFilePath),
      dataDir: info.baseDir,
      defaultDataDir: info.defaultDir,
      backupsDir: info.backupsDir,
      exists: fs.existsSync(info.dataFilePath),
      needsSetup: info.needsSetup,
      isCustomLocation: info.isCustomLocation,
    };
  });

  ipcMain.handle('desktop:choose-data-folder', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const current = getDataPaths();
    const startDir = fs.existsSync(current.baseDir) ? current.baseDir : app.getPath('documents');
    const result = await dialog.showOpenDialog(win || undefined, {
      title: 'Choose Where to Save DeskBill Data',
      defaultPath: startDir,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null;
    const folderPath = path.resolve(result.filePaths[0]);
    const hasExistingData = fs.existsSync(path.join(folderPath, 'deskbill-data.json'));
    return {
      folderPath,
      hasExistingData,
    };
  });

  ipcMain.handle('desktop:set-data-folder', (_event, options) => {
    const opts = options && typeof options === 'object' ? options : {};
    const prev = getDataPaths();
    const useDefault = Boolean(opts.useDefault);
    let targetDir;
    if (useDefault) {
      targetDir = prev.defaultDir;
    } else {
      if (typeof opts.folderPath !== 'string' || !path.isAbsolute(opts.folderPath.trim())) {
        throw new Error('Please choose a valid folder on your computer.');
      }
      targetDir = path.resolve(opts.folderPath.trim());
    }

    const nextBackupsDir = path.join(targetDir, 'backups');
    const nextDataFilePath = path.join(targetDir, 'deskbill-data.json');

    try {
      fs.mkdirSync(nextBackupsDir, { recursive: true });
      const probePath = path.join(targetDir, `.deskbill-write-check-${process.pid}.tmp`);
      fs.writeFileSync(probePath, 'ok', 'utf8');
      fs.unlinkSync(probePath);
    } catch {
      throw new Error('DeskBill does not have permission to save files in that folder. Choose another folder.');
    }

    if (
      opts.migrateExisting &&
      path.resolve(prev.baseDir) !== targetDir &&
      fs.existsSync(prev.dataFilePath) &&
      !fs.existsSync(nextDataFilePath)
    ) {
      const existingRaw = fs.readFileSync(prev.dataFilePath, 'utf8');
      atomicWriteFile(nextDataFilePath, validateBundleText(existingRaw));
    }

    writeStorageConfig(targetDir);
    const updated = getDataPaths();
    return {
      dataFilePath: updated.dataFilePath,
      dataFileName: path.basename(updated.dataFilePath),
      dataDir: updated.baseDir,
      defaultDataDir: updated.defaultDir,
      backupsDir: updated.backupsDir,
      exists: fs.existsSync(updated.dataFilePath),
      needsSetup: false,
      isCustomLocation: updated.isCustomLocation,
    };
  });

  ipcMain.handle('desktop:read-data', () => {
    const { dataFilePath, exists } = ensureLocalDataFile();
    if (!exists) return null;
    const raw = fs.readFileSync(dataFilePath, 'utf8');
    return validateBundleText(raw);
  });

  ipcMain.handle('desktop:write-data', (_event, raw) => {
    const { dataFilePath } = ensureLocalDataFile();
    const formatted = validateBundleText(raw);
    atomicWriteFile(dataFilePath, formatted);
    return {
      dataFilePath,
      savedAt: new Date().toISOString(),
    };
  });

  ipcMain.handle('desktop:save-backup', (_event, raw) => {
    const { backupsDir } = ensureLocalDataFile();
    const formatted = validateBundleText(raw);
    const filename = formatBackupFilename();
    const backupPath = path.join(backupsDir, filename);
    atomicWriteFile(backupPath, formatted);
    return {
      path: backupPath,
      filename,
      savedAt: new Date().toISOString(),
    };
  });

  ipcMain.handle('desktop:open-folder', async (_event, target) => {
    const { baseDir, backupsDir } = ensureLocalDataFile();
    const dir = target === 'backups' ? backupsDir : baseDir;
    await shell.openPath(dir);
    return true;
  });

  ipcMain.handle('desktop:export-copy', async (event, raw) => {
    const formatted = validateBundleText(raw);
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showSaveDialog(win || undefined, {
      title: 'Save DeskBill Backup Copy',
      defaultPath: path.join(app.getPath('documents'), formatBackupFilename()),
      filters: [{ name: 'DeskBill Database', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePath) return null;
    atomicWriteFile(result.filePath, formatted);
    return {
      path: result.filePath,
      filename: path.basename(result.filePath),
    };
  });

  ipcMain.handle('desktop:import-file', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const result = await dialog.showOpenDialog(win || undefined, {
      title: 'Open DeskBill Backup File',
      defaultPath: getDataPaths().baseDir,
      properties: ['openFile'],
      filters: [{ name: 'DeskBill Database', extensions: ['json'] }],
    });
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) return null;
    const raw = fs.readFileSync(result.filePaths[0], 'utf8');
    return {
      content: validateBundleText(raw),
      filename: path.basename(result.filePaths[0]),
    };
  });

  function resolveSafeBackupPath(filename) {
    if (typeof filename !== 'string' || !filename.endsWith('.json')) {
      throw new Error('Invalid backup filename.');
    }
    const base = path.basename(filename);
    if (base !== filename || base.includes('..')) {
      throw new Error('Invalid backup filename.');
    }
    const { backupsDir } = ensureLocalDataFile();
    const resolved = path.normalize(path.join(backupsDir, base));
    if (!resolved.startsWith(backupsDir + path.sep)) {
      throw new Error('Invalid backup path.');
    }
    return { resolved, base };
  }

  ipcMain.handle('desktop:list-backups', () => {
    const { backupsDir } = ensureLocalDataFile();
    const entries = fs.readdirSync(backupsDir, { withFileTypes: true });
    const items = [];
    for (const entry of entries) {
      if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.json')) continue;
      const fullPath = path.join(backupsDir, entry.name);
      try {
        const stat = fs.statSync(fullPath);
        items.push({
          filename: entry.name,
          sizeBytes: stat.size,
          modifiedAt: stat.mtime.toISOString(),
        });
      } catch {
        // Skip unreadable entry
      }
    }
    items.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    return items;
  });

  ipcMain.handle('desktop:read-backup', (_event, filename) => {
    const { resolved, base } = resolveSafeBackupPath(filename);
    if (!fs.existsSync(resolved)) {
      throw new Error('Backup file was not found.');
    }
    const raw = fs.readFileSync(resolved, 'utf8');
    return {
      filename: base,
      content: validateBundleText(raw),
    };
  });

  ipcMain.handle('desktop:delete-backup', (_event, filename) => {
    const { resolved } = resolveSafeBackupPath(filename);
    if (fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    return true;
  });

  // --- Automatic Updates (electron-updater via GitHub Releases) ---
  let autoUpdater = null;
  try {
    ({ autoUpdater } = require('electron-updater'));
  } catch {
    autoUpdater = null;
  }

  const UPDATE_CONFIG_PATH = path.join(app.getPath('userData'), 'update-config.json');
  const REPO_PATTERN = /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/;

  function readBuiltInUpdateFeed() {
    if (!app.isPackaged || !process.resourcesPath) {
      return { hasBuiltInFeed: false, builtInRepo: '' };
    }
    try {
      const feedPath = path.join(process.resourcesPath, 'app-update.yml');
      if (!fs.existsSync(feedPath)) {
        return { hasBuiltInFeed: false, builtInRepo: '' };
      }
      const raw = fs.readFileSync(feedPath, 'utf8');
      const ownerMatch = raw.match(/^\s*owner:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m);
      const repoMatch = raw.match(/^\s*repo:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m);
      const candidate = ownerMatch && repoMatch ? `${ownerMatch[1]}/${repoMatch[1]}` : '';
      const builtInRepo = REPO_PATTERN.test(candidate) ? candidate : '';
      return { hasBuiltInFeed: true, builtInRepo };
    } catch {
      return { hasBuiltInFeed: false, builtInRepo: '' };
    }
  }

  function readUpdateConfig() {
    const builtIn = readBuiltInUpdateFeed();
    try {
      if (fs.existsSync(UPDATE_CONFIG_PATH)) {
        const parsed = JSON.parse(fs.readFileSync(UPDATE_CONFIG_PATH, 'utf8'));
        const repo =
          typeof parsed.repo === 'string' && REPO_PATTERN.test(parsed.repo.trim())
            ? parsed.repo.trim()
            : '';
        return {
          repo,
          autoCheck: parsed.autoCheck !== false,
          autoDownload: Boolean(parsed.autoDownload),
          hasBuiltInFeed: builtIn.hasBuiltInFeed,
          builtInRepo: builtIn.builtInRepo,
        };
      }
    } catch {
      // Return defaults if config file is missing or corrupt
    }
    return {
      repo: '',
      autoCheck: true,
      autoDownload: false,
      hasBuiltInFeed: builtIn.hasBuiltInFeed,
      builtInRepo: builtIn.builtInRepo,
    };
  }

  function writeUpdateConfig(next) {
    const builtIn = readBuiltInUpdateFeed();
    const cleanRepo =
      typeof next.repo === 'string' && next.repo.trim()
        ? next.repo.trim()
        : '';
    if (cleanRepo && !REPO_PATTERN.test(cleanRepo)) {
      throw new Error('Use the format owner/repository (for example: yourname/DeskBill).');
    }
    const stored = {
      repo: cleanRepo,
      autoCheck: next.autoCheck !== false,
      autoDownload: Boolean(next.autoDownload),
    };
    atomicWriteFile(UPDATE_CONFIG_PATH, JSON.stringify(stored, null, 2));
    return {
      ...stored,
      hasBuiltInFeed: builtIn.hasBuiltInFeed,
      builtInRepo: builtIn.builtInRepo,
    };
  }

  function sendUpdateEvent(payload) {
    const [win] = BrowserWindow.getAllWindows();
    if (win && !win.isDestroyed()) {
      win.webContents.send('desktop:update-event', payload);
    }
  }

  function configureAutoUpdater(config) {
    if (!autoUpdater) return false;
    const effectiveRepo = config.repo || config.builtInRepo || '';
    if (effectiveRepo && REPO_PATTERN.test(effectiveRepo)) {
      const [owner, repo] = effectiveRepo.split('/');
      if (owner && repo) {
        autoUpdater.autoDownload = config.autoDownload;
        autoUpdater.autoInstallOnAppQuit = true;
        autoUpdater.setFeedURL({
          provider: 'github',
          owner,
          repo,
        });
        return true;
      }
    }
    if (config.hasBuiltInFeed) {
      autoUpdater.autoDownload = config.autoDownload;
      autoUpdater.autoInstallOnAppQuit = true;
      return true;
    }
    return false;
  }

  let availableUpdateVersion = '';
  let downloadedUpdateVersion = '';
  let isInstallingUpdate = false;

  if (autoUpdater) {
    autoUpdater.on('checking-for-update', () => {
      sendUpdateEvent({ status: 'checking' });
    });
    autoUpdater.on('update-available', (info) => {
      availableUpdateVersion = info && info.version ? String(info.version) : '';
      sendUpdateEvent({
        status: 'available',
        version: availableUpdateVersion,
      });
    });
    autoUpdater.on('update-not-available', () => {
      sendUpdateEvent({ status: 'up-to-date', version: app.getVersion() });
    });
    autoUpdater.on('download-progress', (progress) => {
      sendUpdateEvent({
        status: 'downloading',
        percent: Math.round(Number(progress && progress.percent) || 0),
        version: availableUpdateVersion || downloadedUpdateVersion || undefined,
      });
    });
    autoUpdater.on('update-downloaded', (info) => {
      downloadedUpdateVersion = info && info.version ? String(info.version) : availableUpdateVersion;
      sendUpdateEvent({
        status: 'downloaded',
        version: downloadedUpdateVersion,
      });
    });
    autoUpdater.on('error', (err) => {
      isInstallingUpdate = false;
      sendUpdateEvent({
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not check for updates.',
      });
    });
  }

  ipcMain.handle('desktop:get-version', () => app.getVersion());

  ipcMain.handle('desktop:get-update-config', () => readUpdateConfig());

  ipcMain.handle('desktop:set-update-config', (_event, next) => {
    const saved = writeUpdateConfig(next || {});
    configureAutoUpdater(saved);
    return saved;
  });

  ipcMain.handle('desktop:check-for-updates', async () => {
    if (!app.isPackaged) {
      return {
        status: 'error',
        message: 'Automatic updates are available when running the installed desktop app.',
      };
    }
    if (!autoUpdater) {
      return {
        status: 'error',
        message: 'Update engine is not included in this build.',
      };
    }
    const config = readUpdateConfig();
    if (!configureAutoUpdater(config)) {
      return {
        status: 'needs-repo',
        message: 'Enter your GitHub repository (owner/repo) to enable automatic updates.',
      };
    }
    try {
      await autoUpdater.checkForUpdates();
      return { status: 'checking' };
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not check for updates.',
      };
    }
  });

  ipcMain.handle('desktop:download-update', async () => {
    if (!app.isPackaged || !autoUpdater) {
      return { status: 'error', message: 'Updates require the installed desktop app.' };
    }
    try {
      await autoUpdater.downloadUpdate();
      return { status: 'downloading' };
    } catch (err) {
      return {
        status: 'error',
        message: err instanceof Error ? err.message : 'Could not download update.',
      };
    }
  });

  ipcMain.handle('desktop:install-update', () => {
    if (process.env.PORTABLE_EXECUTABLE_DIR) {
      return {
        ok: false,
        message:
          'Portable builds cannot replace themselves automatically. Close DeskBill and download the latest Portable version from the release page.',
      };
    }
    if (!app.isPackaged || !autoUpdater) {
      return {
        ok: false,
        message: 'Installing updates requires the installed desktop app.',
      };
    }
    if (isInstallingUpdate) {
      return { ok: true };
    }
    isInstallingUpdate = true;
    sendUpdateEvent({
      status: 'installing',
      version: downloadedUpdateVersion,
    });
    setTimeout(() => {
      try {
        autoUpdater.quitAndInstall(true, true);
      } catch (err) {
        isInstallingUpdate = false;
        sendUpdateEvent({
          status: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Could not restart to install the update. Try closing DeskBill manually.',
        });
      }
    }, 450);
    return { ok: true };
  });
}

function resolveDistFile(requestUrl) {
  const parsed = new URL(requestUrl);
  let relativePath = decodeURIComponent(parsed.pathname || '/');
  if (relativePath === '/' || !path.extname(relativePath)) {
    relativePath = '/index.html';
  }
  const normalized = path.normalize(path.join(DIST_DIR, relativePath));
  if (normalized !== DIST_DIR && !normalized.startsWith(DIST_DIR + path.sep)) {
    return path.join(DIST_DIR, 'index.html');
  }
  if (fs.existsSync(normalized) && fs.statSync(normalized).isFile()) {
    return normalized;
  }
  return path.join(DIST_DIR, 'index.html');
}

function createAppMenu(mainWindow) {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' },
            ],
          },
        ]
      : []),
    {
      label: 'File',
      submenu: [
        {
          label: 'Open Data Folder',
          click: () => {
            const { baseDir } = ensureLocalDataFile();
            void shell.openPath(baseDir);
          },
        },
        {
          label: 'Print / Save PDF',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow.webContents.print({ printBackground: true }),
        },
        { type: 'separator' },
        isMac ? { role: 'close' } : { role: 'quit' },
      ],
    },
    { role: 'editMenu' },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { type: 'separator' },
        { role: 'resetZoom' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ],
    },
    { role: 'windowMenu' },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const iconPath = path.join(__dirname, 'assets', 'icon.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    title: 'DeskBill',
    backgroundColor: '#f6f7f9',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  createAppMenu(win);

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  void win.loadURL(`${APP_SCHEME}://${APP_HOST}/`);
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const [existing] = BrowserWindow.getAllWindows();
    if (existing) {
      if (existing.isMinimized()) existing.restore();
      existing.focus();
    }
  });

  app.whenReady().then(() => {
    const initial = getDataPaths();
    if (!initial.needsSetup) {
      try {
        ensureLocalDataFile();
      } catch {
        // Handled when user opens or updates storage location
      }
    }
    registerDesktopIpc();

    protocol.handle(APP_SCHEME, async (request) => {
      try {
        const filePath = resolveDistFile(request.url);
        const ext = path.extname(filePath).toLowerCase();
        const data = await fs.promises.readFile(filePath);
        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          },
        });
      } catch {
        return new Response('Not Found', { status: 404 });
      }
    });

    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
