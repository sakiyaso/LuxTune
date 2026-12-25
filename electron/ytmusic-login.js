const { BrowserWindow, session } = require('electron');
const { EventEmitter } = require('events');

const PARTITION = 'persist:youtube-music';

// Plain desktop Chrome UA, no "Electron/" marker.
const CHROME_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const SIGN_IN_URL =
  'https://accounts.google.com/ServiceLogin' +
  '?service=youtube&continue=https%3A%2F%2Fmusic.youtube.com%2F';

const ALLOWED_POPUP = /^https:\/\/(accounts|content)\.google\.com\//;
const SUCCESS_URL = /^https:\/\/music\.youtube\.com\//;
const SESSION_COOKIES = ['SAPISID', '__Secure-3PAPISID'];
const COOKIE_DOMAINS = ['.youtube.com', '.google.com'];
// Hosts the ad blocker must leave alone while a sign-in window is open.
// Not used by main.js at the moment: the blocker is turned off for the whole partition instead.
const BYPASS_HOST = /^(accounts\.google\.com|([\w-]+\.)*gstatic\.com)$/;

// Emits 'open' when the first sign-in window opens and 'close' when the last one closes.
const loginEvents = new EventEmitter();
// Counts open sign-in windows. Transitions are emitted only at 0 -> 1 and 1 -> 0.
let openCount = 0;
// { promise, win } while a sign-in window is open, otherwise null.
let activeLogin = null;

function isLoginWindowOpen() {
  return openCount > 0;
}

function onLoginWindowOpen(listener) {
  loginEvents.on('open', listener);
}

function onLoginWindowClose(listener) {
  loginEvents.on('close', listener);
}

function markOpened() {
  openCount += 1;
  if (openCount === 1) loginEvents.emit('open');
}

function markClosed() {
  if (openCount === 0) return;
  openCount -= 1;
  if (openCount === 0) loginEvents.emit('close');
}

// True when the ad blocker should skip this request because sign-in is in progress.
function shouldBypassAdBlock(rawUrl) {
  if (!isLoginWindowOpen()) return false;
  try {
    return BYPASS_HOST.test(new URL(rawUrl).hostname);
  } catch {
    return false;
  }
}

function webPreferences() {
  // No app preload here on purpose: nothing of ours runs inside Google's pages.
  return {
    partition: PARTITION,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
  };
}

// Chrome-less window options. Native controls are painted over the page,
// so we never inject a custom title bar into Google's HTML.
function chromelessOptions(extra = {}) {
  const options = {
    width: 520,
    height: 720,
    backgroundColor: '#030303',
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    webPreferences: webPreferences(),
    ...extra,
  };

  if (process.platform === 'darwin') {
    options.trafficLightPosition = { x: 12, y: 12 };
  } else {
    // Windows and Linux.
    options.titleBarOverlay = {
      color: '#030303',
      symbolColor: '#ffffff',
      height: 36,
    };
  }

  return options;
}

// Popups from Google's account picker and 2FA flow get the same chrome-less treatment.
function popupHandler({ url }) {
  if (!ALLOWED_POPUP.test(url)) return { action: 'deny' };
  return {
    action: 'allow',
    overrideBrowserWindowOptions: chromelessOptions({ width: 500, height: 680 }),
  };
}

/**
 * Opens a real, top-level browser window for Google sign-in, styled so the app
 * looks like it is running YouTube Music itself.
 *
 * If a sign-in window is already open, it is focused and the same promise is returned.
 *
 * @param {Electron.BrowserWindow} [parent] main window, used only for centering
 * @returns {Promise<boolean>} true when signed in, false when cancelled, closed or failed
 */
function openLoginWindow(parent) {
  if (activeLogin) {
    if (!activeLogin.win.isDestroyed()) activeLogin.win.focus();
    return activeLogin.promise;
  }

  // Set on the session so popups and later navigations also send the Chrome UA.
  // This also applies to the embedded YouTube Music view, which shares the partition.
  const ses = session.fromPartition(PARTITION);
  ses.setUserAgent(CHROME_UA);

  let settled = false;
  let resolvePromise;
  const promise = new Promise((resolve) => {
    resolvePromise = resolve;
  });

  const win = new BrowserWindow(
    chromelessOptions({
      parent: parent && !parent.isDestroyed() ? parent : undefined,
      modal: false,
      show: false,
      title: 'Sign in to YouTube Music',
    })
  );

  activeLogin = { promise, win };
  markOpened();
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());

  const finish = (ok) => {
    if (settled) return;
    settled = true;
    activeLogin = null;
    markClosed();
    resolvePromise(ok);
    if (!win.isDestroyed()) win.close();
  };

  const isSignedIn = async () => {
    try {
      const lists = await Promise.all(
        COOKIE_DOMAINS.map((domain) => ses.cookies.get({ domain }))
      );
      return lists.flat().some((c) => SESSION_COOKIES.includes(c.name));
    } catch {
      return false;
    }
  };

  const checkUrl = async (url) => {
    if (!SUCCESS_URL.test(url)) return;
    if (await isSignedIn()) finish(true);
  };

  // Escape and Ctrl/Cmd+W close the window. The window is frameless, so this is the escape hatch.
  const onKeyDown = (event, input) => {
    if (input.type !== 'keyDown') return;
    const key = input.key.toLowerCase();
    const closeCombo = key === 'escape' || (key === 'w' && (input.control || input.meta));
    if (closeCombo) {
      event.preventDefault();
      finish(false);
    }
  };

  const attachContents = (contents) => {
    contents.on('did-navigate', (_e, url) => { void checkUrl(url); });
    contents.on('did-navigate-in-page', (_e, url) => { void checkUrl(url); });
    contents.on('before-input-event', onKeyDown);
    contents.setWindowOpenHandler(popupHandler);
    contents.on('did-create-window', (child) => {
      child.setMenuBarVisibility(false);
      attachContents(child.webContents);
    });
  };

  attachContents(win.webContents);

  // Any main-frame load failure is a cancel, not a hang. -3 means the navigation was aborted.
  win.webContents.on('did-fail-load', (_e, code, _desc, _url, isMainFrame) => {
    if (isMainFrame && code !== -3) finish(false);
  });

  win.webContents.on('render-process-gone', () => finish(false));

  win.on('closed', () => finish(false));

  // Failures are handled by did-fail-load, so the rejection is ignored here.
  win.loadURL(SIGN_IN_URL).catch(() => {});

  return promise;
}

module.exports = {
  openLoginWindow,
  isLoginWindowOpen,
  onLoginWindowOpen,
  onLoginWindowClose,
  shouldBypassAdBlock,
  PARTITION,
  CHROME_UA,
  SIGN_IN_URL,
};