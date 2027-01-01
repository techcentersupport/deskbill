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

function getDataPaths() {
  let baseDir;
  try {
    baseDir = path.join(app.getPath('documents'), 'DeskBill');
    fs.mkdirSync(baseDir, { recursive: true });
  } catch {
    baseDir = path.join(app.getPath('userData'), 'DeskBill');
    fs.mkdirSync(baseDir, { recursive: true });
  }
  const backupsDir = path.join(baseDir, 'backups');
  const dataFilePath = path.join(baseDir, 'deskbill-data.json');
  return { baseDir, backupsDir, dataFilePath };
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
    const info = ensureLocalDataFile();
    return {
      dataFilePath: info.dataFilePath,
      dataFileName: path.basename(info.dataFilePath),
      backupsDir: info.backupsDir,
      exists: info.exists,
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
  const template = [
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
        { role: 'quit' },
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
    ensureLocalDataFile();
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
