const { app, BrowserWindow, dialog, Menu } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const entryPath = path.join(__dirname, '..', 'dist', 'index.html');
const entryUrl = pathToFileURL(entryPath).href;

function createWindow() {
  const window = new BrowserWindow({
    title: 'EMBER — Combat Study',
    width: 1440,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#141a19',
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
  });

  window.once('ready-to-show', () => window.show());
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== entryUrl) event.preventDefault();
  });
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'keyDown' && input.key === 'F11' && !input.isAutoRepeat) {
      event.preventDefault();
      window.setFullScreen(!window.isFullScreen());
    }
  });

  window.loadFile(entryPath).catch(error => {
    // Chromium cancels the original load when the page is reloaded while starting.
    if (error.code === 'ERR_ABORTED') return;
    dialog.showErrorBox('EMBERを起動できませんでした', error.message);
    app.exit(1);
  });
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.embercombat.study');
  Menu.setApplicationMenu(null);
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
