const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deskbillRuntime', {
  isDesktopExe: true,
  platform: process.platform,
  getDataInfo: () => ipcRenderer.invoke('desktop:get-info'),
  chooseDataFolder: () => ipcRenderer.invoke('desktop:choose-data-folder'),
  setDataFolder: (options) => ipcRenderer.invoke('desktop:set-data-folder', options),
  readData: () => ipcRenderer.invoke('desktop:read-data'),
  writeData: (raw) => ipcRenderer.invoke('desktop:write-data', raw),
  saveBackup: (raw) => ipcRenderer.invoke('desktop:save-backup', raw),
  openFolder: (target) => ipcRenderer.invoke('desktop:open-folder', target),
  exportCopy: (raw) => ipcRenderer.invoke('desktop:export-copy', raw),
  importFile: () => ipcRenderer.invoke('desktop:import-file'),
  listBackups: () => ipcRenderer.invoke('desktop:list-backups'),
  readBackup: (filename) => ipcRenderer.invoke('desktop:read-backup', filename),
  deleteBackup: (filename) => ipcRenderer.invoke('desktop:delete-backup', filename),
  getAppVersion: () => ipcRenderer.invoke('desktop:get-version'),
  getUpdateConfig: () => ipcRenderer.invoke('desktop:get-update-config'),
  setUpdateConfig: (cfg) => ipcRenderer.invoke('desktop:set-update-config', cfg),
  checkForUpdates: () => ipcRenderer.invoke('desktop:check-for-updates'),
  downloadUpdate: () => ipcRenderer.invoke('desktop:download-update'),
  installUpdate: () => ipcRenderer.invoke('desktop:install-update'),
  onUpdateEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('desktop:update-event', handler);
    return () => ipcRenderer.removeListener('desktop:update-event', handler);
  },
});
