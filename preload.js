const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  isElectron: true,
  getVersion: () => ipcRenderer.invoke('app-version'),
  printReport: () => ipcRenderer.invoke('print-report'),
  savePdf: (suggestedName) => ipcRenderer.invoke('save-pdf', suggestedName),
  checkForUpdates: () => ipcRenderer.invoke('check-updates'),
  downloadAndInstallUpdate: (assetUrl, assetName) =>
    ipcRenderer.invoke('download-install-update', { assetUrl, assetName }),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  onUpdateProgress: (callback) => {
    ipcRenderer.removeAllListeners('update-progress');
    ipcRenderer.on('update-progress', (_event, data) => callback(data));
  },
});
