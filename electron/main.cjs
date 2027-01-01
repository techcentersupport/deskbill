const { app, BrowserWindow, Menu, protocol, shell } = require('electron');
const fs = require('fs');
const path = require('path');

const APP_SCHEME = 'app';
const APP_HOST = 'deskbill';
const DIST_DIR = path.join(__dirname, 'dist');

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
