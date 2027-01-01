const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('deskbillRuntime', {
  isDesktopExe: true,
  platform: process.platform,
  getDataInfo: () => ipcRenderer.invoke('desktop:get-info'),
  readData: () => ipcRenderer.invoke('desktop:read-data'),
  writeData: (raw) => ipcRenderer.invoke('desktop:write-data', raw),
  saveBackup: (raw) => ipcRenderer.invoke('desktop:save-backup', raw),
  openFolder: (target) => ipcRenderer.invoke('desktop:open-folder', target),
  exportCopy: (raw) => ipcRenderer.invoke('desktop:export-copy', raw),
  importFile: () => ipcRenderer.invoke('desktop:import-file'),
});
