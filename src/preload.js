const { contextBridge, ipcRenderer, webFrame } = require('electron');
contextBridge.exposeInMainWorld('bureau', {
  config: ipcRenderer.sendSync('config'),
  unread: (n, quiet, dot) => ipcRenderer.send('unread', n, quiet, dot),
  focus: () => ipcRenderer.send('focus'),
  update: (then) => { ipcRenderer.on('maj', (_e, version) => then(String(version))); ipcRenderer.send('maj?'); },
  install: () => ipcRenderer.send('installer'),
  startup: (wanted) => ipcRenderer.send('startup', wanted),
  asleep: (then) => ipcRenderer.on('endormi', (_e, value) => then(Boolean(value))),
  idle: () => ipcRenderer.invoke('inactif'),
  zoom: (factor) => webFrame.setZoomFactor(Math.min(1.5, Math.max(0.8, Number(factor) || 1))),
});
