const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('deskbillRuntime', {
  isDesktopExe: true,
  platform: process.platform,
});
