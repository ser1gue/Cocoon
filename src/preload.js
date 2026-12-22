const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('bureau', {
  config: ipcRenderer.sendSync('config'),
  unread: (n) => ipcRenderer.send('unread', n),
  focus: () => ipcRenderer.send('focus'),
});
