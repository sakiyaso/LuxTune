const path = require('path');
const { app, session, WebContentsView } = require('electron');

app.on('child-process-gone', (_event, details) => {
  console.error('child process gone:', details);
});

const PARTITION = 'persist:app-browser';
const DEFAULT_SITE = 'youtube-music';
const SITE_URLS = {
  'youtube-music': 'https://music.youtube.com/',
  soundcloud: 'https://soundcloud.com/',
  spotify: 'https://open.spotify.com/',
  browse: 'https://search.brave.com/',
};
const BACKGROUND = '#030303';
const HOST_EVENTS = ['resize', 'maximize', 'unmaximize'];

// Electron's default user agent ends with "Electron/x" and the app name. This is a plain Linux
// desktop Chrome user agent. It uses the major version of the bundled Chromium and the reduced
// "x.0.0.0" form, so it matches what the engine really is.
const CHROME_MAJOR = process.versions.chrome.split('.')[0];
const USER_AGENT = `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROME_MAJOR}.0.0.0 Safari/537.36`;

const WEB_PREFERENCES = {
  partition: PARTITION,
  // Only defines window.chrome when it is missing. See browser-view-preload.js.
  preload: path.join(__dirname, 'browser-view-preload.js'),
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: true,
};

const POPUP_OPTIONS = {
  autoHideMenuBar: true,
  titleBarStyle: 'hidden',
  titleBarOverlay: { color: BACKGROUND, symbolColor: '#ffffff', height: 36 },
  backgroundColor: BACKGROUND,
};

let currentSite = DEFAULT_SITE;
let view = null;
let host = null;
let lastRect = { x: 0, y: 0, width: 0, height: 0 };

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

function toNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// Keeps a value between 0 and max so the view never extends past the window content.
function clamp(value, max) {
  return Math.max(0, Math.min(value, max));
}

function guardWindowOpen({ url }) {
  if (!isHttpUrl(url)) return { action: 'deny' };
  return {
    action: 'allow',
    overrideBrowserWindowOptions: {
      ...POPUP_OPTIONS,
      webPreferences: { ...WEB_PREFERENCES },
    },
  };
}

// Popups are frameless, so Escape and Ctrl+W are the way out.
function bindPopupKeys(popup) {
  popup.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    if (key === 'escape' || (key === 'w' && input.control)) {
      event.preventDefault();
      popup.close();
    }
  });
}

// Applies the popup policy to a webContents and to every popup it opens.
function guardContents(contents) {
  contents.setWindowOpenHandler(guardWindowOpen);
  contents.on('will-navigate', (event, url) => {
    if (!isHttpUrl(url)) event.preventDefault();
  });
  contents.on('did-create-window', (popup) => {
    bindPopupKeys(popup);
    guardContents(popup.webContents);
  });
}

function ensureView() {
  if (view) return view;

  session.fromPartition(PARTITION).setUserAgent(USER_AGENT);

  const created = new WebContentsView({ webPreferences: { ...WEB_PREFERENCES } });
  created.setBackgroundColor(BACKGROUND);
  guardContents(created.webContents);
  created.webContents.on('render-process-gone', (_event, details) => {
    console.error('embedded browser renderer gone:', details);
  });
  created.webContents.on('unresponsive', () => {
    console.error('embedded browser unresponsive');
  });

  view = created;
  return view;
}

function applyBounds() {
  if (!view || !host || host.isDestroyed()) return;

  // The renderer reports CSS pixels. Electron bounds use DIPs, so multiply by the zoom factor.
  const content = host.getContentBounds();
  const zoom = host.webContents.getZoomFactor() || 1;
  const x = clamp(Math.round(lastRect.x * zoom), content.width);
  const y = clamp(Math.round(lastRect.y * zoom), content.height);
  const width = clamp(Math.round(lastRect.width * zoom), content.width - x);
  const height = clamp(Math.round(lastRect.height * zoom), content.height - y);

  view.setBounds({ x, y, width, height });
}

function handleHostClosed() {
  const closing = view;
  host = null;
  view = null;
  if (closing && !closing.webContents.isDestroyed()) closing.webContents.close();
}

function attach(win) {
  if (host === win) {
    applyBounds();
    return;
  }
  detach();

  host = win;
  const current = ensureView();
  win.contentView.addChildView(current);
  for (const eventName of HOST_EVENTS) win.on(eventName, applyBounds);
  win.once('closed', handleHostClosed);

  if (!current.webContents.getURL()) {
    current.webContents.loadURL(SITE_URLS[currentSite]).catch(() => {});
  }
  applyBounds();
}

function detach() {
  if (!host) return;
  const win = host;
  host = null;

  for (const eventName of HOST_EVENTS) win.removeListener(eventName, applyBounds);
  win.removeListener('closed', handleHostClosed);

  if (!win.isDestroyed() && view) win.contentView.removeChildView(view);
}

function setSite(site) {
  currentSite = resolveSite(site);
  if (view && !view.webContents.isDestroyed()) {
    view.webContents.loadURL(SITE_URLS[currentSite]).catch(() => {});
  }
  return currentSite;
}

function setBounds(rect) {
  const source = rect || {};
  lastRect = {
    x: toNumber(source.x),
    y: toNumber(source.y),
    width: toNumber(source.width),
    height: toNumber(source.height),
  };
  applyBounds();
}

function getBounds() {
  return view ? view.getBounds() : { x: 0, y: 0, width: 0, height: 0 };
}

function getSite() {
  return currentSite;
}

module.exports = { attach, setSite, setBounds, detach, getBounds, getSite };