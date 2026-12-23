const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('bureau', {
  config: ipcRenderer.sendSync('config'),
  unread: (n, quiet) => ipcRenderer.send('unread', n, quiet),
  focus: () => ipcRenderer.send('focus'),
  zoom: (factor) => webFrame.setZoomFactor(Math.min(1.5, Math.max(0.8, Number(factor) || 1))),
});
