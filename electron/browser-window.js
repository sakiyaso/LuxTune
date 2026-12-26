const path = require('path');
const { BrowserWindow, session } = require('electron');

const PARTITION = 'persist:app-browser';
const DEFAULT_SITE = 'youtube-music';
const SITE_URLS = {
  'youtube-music': 'https://music.youtube.com/',
  soundcloud: 'https://soundcloud.com/',
  spotify: 'https://open.spotify.com/',
};
const BACKGROUND = '#030303';
const FALLBACK_SIZE = { width: 1280, height: 800 };

// Same plain desktop Chrome user agent as the embedded view, without the "Electron/x" token.
const CHROME_MAJOR = process.versions.chrome.split('.')[0];
const USER_AGENT = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;

// No app preload. The only script is the tiny window.chrome shim shared with the embedded view.
const WEB_PREFERENCES = {
  partition: PARTITION,
  preload: path.join(__dirname, 'browser-view-preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
};

let browserWindow = null;

function isHttpUrl(rawUrl) {
  try {
    const { protocol } = new URL(rawUrl);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
}

function resolveSite(site) {
  return Object.prototype.hasOwnProperty.call(SITE_URLS, site) ? site : DEFAULT_SITE;
}

// Chrome-less window options. Windows and Linux get the title bar overlay buttons, macOS keeps
// its traffic lights.
function windowOptions(size) {
  const options = {
    width: size.width,
    height: size.height,
    minWidth: 480,
    minHeight: 360,
    backgroundColor: BACKGROUND,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    webPreferences: { ...WEB_PREFERENCES },
  };
  if (process.platform === 'darwin') {
    options.trafficLightPosition = { x: 12, y: 12 };
  } else {
    options.titleBarOverlay = { color: BACKGROUND, symbolColor: '#ffffff', height: 36 };
  }
  return options;
}

// Escape and Ctrl/Cmd+W close a frameless window. Escape is left alone while a page is in HTML
// fullscreen so it can still leave fullscreen video.
function bindCloseKeys(win) {
  let htmlFullscreen = false;
  win.webContents.on('enter-html-full-screen', () => { htmlFullscreen = true; });
  win.webContents.on('leave-html-full-screen', () => { htmlFullscreen = false; });

  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    const closeShortcut = key === 'w' && (input.control || input.meta);
    const escape = key === 'escape' && !htmlFullscreen;
    if (closeShortcut || escape) {
      event.preventDefault();
      win.close();
    }
  });
}

function guardWindowOpen({ url }) {
  if (!isHttpUrl(url)) return { action: 'deny' };
  const { webPreferences, ...options } = windowOptions(FALLBACK_SIZE);
  return {
    action: 'allow',
    overrideBrowserWindowOptions: { ...options, webPreferences },
  };
}

// Applies the popup policy to a webContents and to every popup it opens.
function guardContents(contents) {
  contents.setWindowOpenHandler(guardWindowOpen);
  contents.on('will-navigate', (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  contents.on('did-create-window', (popup) => {
    popup.setMenuBarVisibility(false);
    bindCloseKeys(popup);
    guardContents(popup.webContents);
  });
}

function initialSize(parent) {
  if (parent && !parent.isDestroyed()) {
    const { width, height } = parent.getBounds();
    if (width > 0 && height > 0) return { width, height };
  }
  return FALLBACK_SIZE;
}

// Opens the single browser window on the given site. If it is already open, it is focused and
// sent to that site instead of opening a second one.
function openBrowser(parent, site) {
  const url = SITE_URLS[resolveSite(site)];

  if (browserWindow && !browserWindow.isDestroyed()) {
    if (browserWindow.isMinimized()) browserWindow.restore();
    browserWindow.focus();
    browserWindow.webContents.loadURL(url).catch(() => {});
    return browserWindow;
  }

  session.fromPartition(PARTITION).setUserAgent(USER_AGENT);

  const created = new BrowserWindow(windowOptions(initialSize(parent)));
  created.setMenuBarVisibility(false);
  guardContents(created.webContents);
  bindCloseKeys(created);
  created.on('closed', () => {
    if (browserWindow === created) browserWindow = null;
  });

  browserWindow = created;
  created.loadURL(url).catch(() => {});
  return created;
}

module.exports = { openBrowser };