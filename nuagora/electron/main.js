const { app, BrowserWindow, Menu, protocol, net, session } = require('electron');
const path = require('path');
const { pathToFileURL } = require('url');

const RACINE = path.join(__dirname, '../src');
const SERVEUR = 'https://qvuazgigjwteuhqayzwa.supabase.co';
const CSP = ["default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data: blob:",
  `connect-src ${SERVEUR} ${SERVEUR.replace(/^http/, 'ws')}`, "base-uri 'none'", "form-action 'none'"].join('; ');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function ouvrir() {
  const win = new BrowserWindow({
    width: 1280, height: 760, minWidth: 900, minHeight: 600, title: 'Nuagora', backgroundColor: '#8c8cf0', show: false,
    // Sans ralentissement en arrière-plan : les autres continuent de marcher quand la fenêtre est cachée.
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://nuagora/')) e.preventDefault(); });
  win.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); } });
  win.loadURL('app://nuagora/index.html');
}

app.setAppUserModelId('jeu.nuagora.essai');
app.whenReady().then(() => {
  protocol.handle('app', async (req) => {
    const fichier = path.normalize(path.join(RACINE, decodeURIComponent(new URL(req.url).pathname)));
    if (!fichier.startsWith(RACINE + path.sep)) return new Response('', { status: 404 });
    const res = await net.fetch(pathToFileURL(fichier).toString());
    const headers = new Headers(res.headers);
    headers.set('Content-Security-Policy', CSP);
    return new Response(res.body, { status: res.status, headers });
  });
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, done) => done(false));
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]) : null);
  ouvrir();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) ouvrir(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
