const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('native', {
  connectWithGesture: () => ipcRenderer.invoke('connect-with-gesture'),
  scanCubeMac: (name) => ipcRenderer.invoke('scan-cube-mac', name),
  updateStatus: () => ipcRenderer.invoke('update-status'),
  checkForUpdate: () => ipcRenderer.invoke('update-check'),
  restartToUpdate: () => ipcRenderer.invoke('update-restart'),
  onUpdateStatus: (fn) => ipcRenderer.on('update-status', (_e, status) => fn(status)),
});
