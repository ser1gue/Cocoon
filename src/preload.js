const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bureau', {
  config: ipcRenderer.sendSync('config'),
  unread: (n, quiet) => ipcRenderer.send('unread', n, quiet),
  focus: () => ipcRenderer.send('focus'),
});
