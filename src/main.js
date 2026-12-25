const { app, BrowserWindow, Menu, protocol, net, shell, ipcMain, session, nativeTheme, nativeImage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const ROOT = __dirname;
const { url: SERVER, key: KEY } = require('./config.json');
// Le nom donné à cette version (« A.0 »), à côté du numéro qui sert aux mises à jour.
const { nomVersion } = require('../package.json');
// Avant la 1.6, le logiciel s'appelait « Logiciel Familial ». On garde ce dossier de données pour que
// personne n'ait à se reconnecter après la mise à jour.
const data = (!app.isPackaged && process.env.FAMILLE_DATA) || path.join(app.getPath('appData'), 'Logiciel Familial');
fs.mkdirSync(data, { recursive: true });
app.setPath('userData', data);

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

let win = null;

function openOutside(target) {
  try {
    if (['https:', 'http:', 'mailto:', 'tel:'].includes(new URL(target).protocol)) shell.openExternal(target);
  } catch { /* adresse invalide : on ignore */ }
}

// Le logiciel s'ouvre avec l'ordinateur. On n'inscrit le réglage que lorsqu'il change : quelqu'un qui le
// désactive dans les réglages de son ordinateur n'est pas contredit au lancement suivant.
function setStartup(wanted) {
  if (!app.isPackaged) return;
  const file = path.join(app.getPath('userData'), 'demarrage.txt');
  // L'emplacement du logiciel fait partie du repère : s'il change (nouveau nom), on inscrit à nouveau.
  const mark = `${wanted} ${process.execPath}`;
  try { if (fs.readFileSync(file, 'utf8') === mark) return; } catch { /* jamais réglé */ }
  app.setLoginItemSettings({ openAtLogin: wanted });
  fs.writeFileSync(file, mark);
}

// Les nouvelles versions arrivent toutes seules, depuis les versions publiées sur GitHub (adresse écrite
// dans package.json). Windows seulement : sur Mac il faudrait une signature payante.
let ready = null; // version téléchargée, prête à être installée
let updater = null;
function watchUpdates() {
  if (!app.isPackaged || process.platform !== 'win32') return;
  updater = require('electron-updater').autoUpdater;
  updater.on('update-downloaded', (info) => { ready = String(info.version); win?.webContents.send('maj', ready); });
  updater.on('error', () => {}); // pas d'Internet, GitHub injoignable : on réessaiera
  const check = () => updater.checkForUpdates().catch(() => {});
  check();
  setInterval(check, 3 * 3600000);
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 860, minHeight: 560,
    title: 'Cocoon', backgroundColor: '#161d2b', show: false,
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: true, backgroundThrottling: false },
  });
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(({ url }) => { openOutside(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://famille/')) { e.preventDefault(); openOutside(url); } });
  win.on('focus', () => win.flashFrame(false));
  // Fenêtre réduite ou cachée : la page met ses animations en pause.
  for (const [event, asleep] of [['minimize', true], ['hide', true], ['restore', false], ['show', false]]) win.on(event, () => win?.webContents.send('endormi', asleep));
  win.on('closed', () => { win = null; });
  win.loadURL('app://famille/index.html');
}

function buildMenu() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null);
  // Sur Mac, copier/coller au clavier dépend de ce menu.
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]));
}

if (!app.isPackaged || app.requestSingleInstanceLock()) {
  app.setAppUserModelId('famille.logiciel.familial');
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

  app.whenReady().then(() => {
    const origin = new URL(SERVER).origin;
    const csp = [
      "default-src 'none'", "script-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self' data: blob:", "media-src 'self' data: blob:",
      // Les trois derniers servent à la météo (voir meteo.js).
      `connect-src ${origin} ${origin.replace(/^http/, 'ws')} https://geo.api.gouv.fr https://api.open-meteo.com https://geocoding-api.open-meteo.com`,
      "base-uri 'none'", "form-action 'none'",
    ].join('; ');
    protocol.handle('app', async (req) => {
      const file = path.normalize(path.join(ROOT, decodeURIComponent(new URL(req.url).pathname)));
      if (!file.startsWith(ROOT + path.sep)) return new Response('', { status: 404 });
      const res = await net.fetch(pathToFileURL(file).toString());
      const headers = new Headers(res.headers);
      headers.set('Content-Security-Policy', csp);
      return new Response(res.body, { status: res.status, headers });
    });
    // Le micro seulement (vocaux et appels) : jamais la caméra ni l'écran.
    session.defaultSession.setPermissionRequestHandler((_wc, permission, done, details) =>
      done(['notifications', 'clipboard-sanitized-write'].includes(permission)
        || (permission === 'media' && details.mediaTypes?.length > 0 && details.mediaTypes.every((t) => t === 'audio'))));

    ipcMain.on('config', (e) => { e.returnValue = { url: SERVER, key: KEY, version: app.getVersion(), nomVersion }; });
    // Depuis combien de secondes personne n'a touché à l'ordinateur (pour l'historique du salon).
    ipcMain.handle('inactif', () => powerMonitor.getSystemIdleTime());
    // Pastille sur l'icône : chiffre du Dock sur Mac, petite image rouge sur Windows.
    ipcMain.on('unread', (_e, count, quiet, dot) => {
      const n = Number(count) || 0;
      app.setBadgeCount(n);
      if (!win || process.platform !== 'win32') return;
      const image = n > 0 && typeof dot === 'string' && dot.startsWith('data:image/png;base64,') ? nativeImage.createFromDataURL(dot) : null;
      win.setOverlayIcon(image, image ? `${n} à voir` : '');
      if (!win.isFocused()) win.flashFrame(n > 0 && !quiet);
    });
    ipcMain.on('startup', (_e, wanted) => setStartup(Boolean(wanted)));
    // La page demande si une version attend (elle a pu s'ouvrir après le téléchargement).
    ipcMain.on('maj?', (e) => { if (ready) e.sender.send('maj', ready); });
    ipcMain.on('installer', () => { if (ready) updater.quitAndInstall(true, true); });
    ipcMain.on('focus', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

    nativeTheme.themeSource = 'dark';
    buildMenu();
    createWindow();
    watchUpdates();
    app.on('activate', () => { if (!win) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
} else {
  app.quit();
}
