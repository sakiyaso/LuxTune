const { app, BrowserWindow, ipcMain, dialog, shell, Menu, session } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { ElectronBlocker } = require('@ghostery/adblocker-electron');
const { downloadAudio } = require('./downloader');
const { registerDownloadHandlers } = require('./downloads');
const { searchTracks } = require('./discovery');
const { resolveTools } = require('./tools');
const { attachWebviewPolicy, registerYtmusicHandlers } = require('./ytmusic');
const {
  openLoginWindow,
  isLoginWindowOpen,
  onLoginWindowOpen,
  onLoginWindowClose,
} = require('./ytmusic-login');
const browserView = require('./browser-view');
const { openBrowser } = require('./browser-window');

const APP_DATA_DIR = path.join(require('os').homedir(), '.mp3player');
const LIBRARY_PATH = path.join(APP_DATA_DIR, 'library.json');
const COVERS_DIR = path.join(APP_DATA_DIR, 'covers');
const SETTINGS_PATH = path.join(APP_DATA_DIR, 'settings.json');

function ensureAppDirs() {
  if (!fs.existsSync(APP_DATA_DIR)) fs.mkdirSync(APP_DATA_DIR, { recursive: true });
  if (!fs.existsSync(COVERS_DIR)) fs.mkdirSync(COVERS_DIR, { recursive: true });
}

function readSettings() {
  ensureAppDirs();
  if (!fs.existsSync(SETTINGS_PATH)) return {};
  try {
    return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
  } catch {
    return {};
  }
}

function writeSettings(settings) {
  ensureAppDirs();
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf-8');
}

function listSubdirectories(dirPath) {
  let entries;
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch (err) {
    return { error: err.message || 'Unable to read directory' };
  }
  const dirs = entries
    .filter((e) => {
      if (!e.isDirectory()) return false;
      if (e.name.startsWith('.')) return false;
      return true;
    })
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b));
  return { path: dirPath, dirs };
}

function getDefaultLibrary() {
  return { musicRoot: '', tracks: [], folders: [], coversPath: COVERS_DIR };
}

function readLibrary() {
  ensureAppDirs();
  if (!fs.existsSync(LIBRARY_PATH)) return getDefaultLibrary();
  try {
    const data = JSON.parse(fs.readFileSync(LIBRARY_PATH, 'utf-8'));
    data.coversPath = COVERS_DIR;
    return data;
  } catch {
    return getDefaultLibrary();
  }
}

function writeLibrary(data) {
  ensureAppDirs();
  data.coversPath = COVERS_DIR;
  fs.writeFileSync(LIBRARY_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function findMp3Files(dir) {
  const results = [];
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) {
          results.push(...findMp3Files(fullPath));
        } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.mp3')) {
          results.push(fullPath);
        }
      } catch {
        // skip inaccessible entries
      }
    }
  } catch {
    // skip inaccessible directories
  }
  return results;
}

async function readTrackMetadata(filePath) {
  const mm = await import('music-metadata');
  const metadata = await mm.parseFile(filePath, { skipCovers: false });
  const trackId = crypto.createHash('md5').update(filePath).digest('hex');
  const common = metadata.common;
  const format = metadata.format;

  let coverArt = null;
  if (common.picture && common.picture.length > 0) {
    const pic = common.picture[0];
    const picHash = crypto.createHash('md5').update(pic.data).digest('hex');
    const ext = pic.format && pic.format.includes('png') ? 'png' : 'jpg';
    const coverFileName = `${picHash}.${ext}`;
    const coverPath = path.join(COVERS_DIR, coverFileName);
    if (!fs.existsSync(coverPath)) {
      fs.writeFileSync(coverPath, pic.data);
    }
    coverArt = coverPath;
  }

  return {
    id: trackId,
    filePath,
    title: common.title || path.basename(filePath, '.mp3'),
    artist: common.artist || 'Unknown Artist',
    album: common.album || 'Unknown Album',
    year: common.year ? String(common.year) : '',
    genre: common.genre?.[0] || 'Unknown Genre',
    duration: format.duration || 0,
    coverArt,
    folders: [],
    addedAt: Date.now(),
  };
}

const YTMUSIC_PARTITION = 'persist:youtube-music';
const AD_BLOCK_CACHE_FILE = 'adblocker-ads-engine.bin';

let adBlockerInstance = null;
let adBlockerLoad = null;

function isAdBlockEnabled() {
  return readSettings().adBlockEnabled !== false;
}

// Builds the ad blocker once. The prebuilt ads list is fetched on first use and cached in userData.
// On failure it logs once and resolves to null, so blocking stays off and the app keeps running.
function loadAdBlocker() {
  if (!adBlockerLoad) {
    const caching = {
      path: path.join(app.getPath('userData'), AD_BLOCK_CACHE_FILE),
      read: (file) => fs.promises.readFile(file),
      write: async (file, buffer) => {
        await fs.promises.mkdir(path.dirname(file), { recursive: true });
        await fs.promises.writeFile(file, buffer);
      },
    };
    adBlockerLoad = ElectronBlocker.fromPrebuiltAdsOnly((input, init) => fetch(input, init), caching)
      .then((blocker) => {
        adBlockerInstance = blocker;
        return blocker;
      })
      .catch((err) => {
        console.warn('Ad blocker unavailable, continuing without it:', err && err.message);
        return null;
      });
  }
  return adBlockerLoad;
}

// Applies the setting and the sign-in state to the YouTube Music partition.
// Blocking is off while a sign-in window is open, so Google's sign-in pages load untouched.
function syncAdBlocking() {
  if (!adBlockerInstance) return;
  const ses = session.fromPartition(YTMUSIC_PARTITION);
  const shouldBlock = isAdBlockEnabled() && !isLoginWindowOpen();
  const isOn = adBlockerInstance.isBlockingEnabled(ses);
  try {
    if (shouldBlock && !isOn) adBlockerInstance.enableBlockingInSession(ses);
    if (!shouldBlock && isOn) adBlockerInstance.disableBlockingInSession(ses);
  } catch (err) {
    console.warn('Ad blocking toggle failed:', err && err.message);
  }
}

onLoginWindowOpen(syncAdBlocking);
onLoginWindowClose(syncAdBlocking);

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#121212',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true,
    },
    titleBarStyle: 'default',
    icon: null,
  });

  const isDev = process.env.NODE_ENV === 'development';
  if (isDev) {
    mainWindow.loadURL('http://localhost:8080');
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }
}

function buildAppMenu() {
  const isMac = process.platform === 'darwin';
  const openSettings = (tab) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('open-settings', tab);
    }
  };

  const template = [
    ...(isMac ? [{ role: 'appMenu' }] : []),
    { role: 'fileMenu' },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      label: 'Settings',
      submenu: [
        { label: 'Open settings', click: () => openSettings('appearance') },
        { label: 'Check for updates', click: () => openSettings('updates') },
      ],
    },
    { role: 'help' },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.whenReady().then(() => {
  buildAppMenu();
  createWindow();
  // The ad blocker loads in the background, so the window does not wait for it.
  loadAdBlocker().then(syncAdBlocking);
  // Downloads yt-dlp and ffmpeg in the background on first launch, if they are missing.
  resolveTools();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('web-contents-created', attachWebviewPolicy);
registerYtmusicHandlers();

// IPC Handlers

// Embedded browser for Discovery. The renderer reports its container rect and main sizes the view to it.
ipcMain.handle('browser-attach', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win) browserView.attach(win);
  return { site: browserView.getSite() };
});

ipcMain.handle('browser-set-site', (_event, site) => browserView.setSite(site));

ipcMain.handle('browser-set-bounds', (_event, rect) => {
  browserView.setBounds(rect);
  return true;
});

ipcMain.handle('browser-detach', () => {
  browserView.detach();
  return true;
});

ipcMain.handle('browser-open', (event, site) => {
  openBrowser(BrowserWindow.fromWebContents(event.sender), site);
  return true;
});

ipcMain.handle('select-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select Music Directory',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('select-save-directory', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'],
    title: 'Select Download Destination',
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  return result.filePaths[0];
});

ipcMain.handle('scan-library', async (_event, dirPath) => {
  ensureAppDirs();
  const library = readLibrary();
  library.musicRoot = dirPath;

  const mp3Files = findMp3Files(dirPath);
  const existingMap = new Map(library.tracks.map((t) => [t.filePath, t]));
  const newTracks = [];

  for (const filePath of mp3Files) {
    const relativeDir = path.relative(dirPath, path.dirname(filePath)) || '.';
    if (existingMap.has(filePath)) {
      const existing = existingMap.get(filePath);
      existing.relativeDir = relativeDir;
      // Tracks scanned before this change have no date. They get the date of the first scan that sees them.
      if (!existing.addedAt) existing.addedAt = Date.now();
      newTracks.push(existing);
    } else {
      try {
        const track = await readTrackMetadata(filePath);
        track.relativeDir = relativeDir;
        newTracks.push(track);
      } catch {
        newTracks.push({
          id: crypto.createHash('md5').update(filePath).digest('hex'),
          filePath,
          title: path.basename(filePath, '.mp3'),
          artist: 'Unknown Artist',
          album: 'Unknown Album',
          year: '',
          duration: 0,
          coverArt: null,
          folders: [],
          relativeDir,
          addedAt: Date.now(),
        });
      }
    }
  }

  library.tracks = newTracks;
  writeLibrary(library);
  return library;
});

ipcMain.handle('get-library', async () => {
  return readLibrary();
});

ipcMain.handle('save-library', async (_event, data) => {
  writeLibrary(data);
  return true;
});

ipcMain.handle('get-app-data-path', async () => {
  return APP_DATA_DIR;
});

ipcMain.handle('list-subdirectories', async (_event, dirPath) => {
  const library = readLibrary();
  const targetPath = dirPath || library.musicRoot || require('os').homedir();
  const result = listSubdirectories(targetPath);
  if (result.error) {
    // fall back to home directory if the requested path is unreadable
    const fallback = listSubdirectories(require('os').homedir());
    return { ...fallback, error: result.error, requestedPath: targetPath };
  }
  return result;
});

const RELEASES_API_URL = 'https://api.github.com/repos/sakiyaso/LuxTune/releases/latest';

// Returns a positive number when a is newer than b, negative when older, 0 when equal.
function compareVersions(a, b) {
  const partsA = String(a).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const partsB = String(b).replace(/^v/, '').split('.').map((n) => parseInt(n, 10) || 0);
  const length = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < length; i++) {
    const diff = (partsA[i] || 0) - (partsB[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

// Lists the images the build copies into dist/media from the project media/ folder.
ipcMain.handle('list-media-images', () => {
  const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);
  const mediaDir = path.join(__dirname, '..', 'dist', 'media');
  try {
    return fs
      .readdirSync(mediaDir, { withFileTypes: true })
      .filter((e) => e.isFile() && IMAGE_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
      .map((e) => e.name)
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
});

ipcMain.handle('get-app-version', () => app.getVersion());

ipcMain.handle('check-for-updates', async () => {
  const currentVersion = app.getVersion();
  try {
    const response = await fetch(RELEASES_API_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'luxtune',
      },
      signal: AbortSignal.timeout(10000),
    });
    if (response.status === 404) {
      return { currentVersion, error: 'No published releases found on GitHub' };
    }
    if (!response.ok) {
      return { currentVersion, error: `GitHub responded with status ${response.status}` };
    }
    const data = await response.json();
    const latestVersion = String(data.tag_name || '').replace(/^v/, '');
    if (!latestVersion) {
      return { currentVersion, error: 'The latest release has no version tag' };
    }
    return {
      currentVersion,
      latestVersion,
      updateAvailable: compareVersions(latestVersion, currentVersion) > 0,
      url: typeof data.html_url === 'string' ? data.html_url : null,
      error: null,
    };
  } catch (err) {
    return { currentVersion, error: err.message || 'Could not reach GitHub' };
  }
});

ipcMain.handle('open-external', (_event, url) => {
  if (typeof url === 'string' && url.startsWith('https://')) {
    return shell.openExternal(url);
  }
  return undefined;
});

ipcMain.handle('ytmusic-login', async () => {
  try {
    return (await openLoginWindow(mainWindow)) === true;
  } catch (err) {
    console.warn('YouTube Music sign-in failed:', err && err.message);
    return false;
  }
});

ipcMain.handle('get-ad-block-enabled', () => isAdBlockEnabled());

ipcMain.handle('set-ad-block-enabled', async (_event, enabled) => {
  const settings = readSettings();
  settings.adBlockEnabled = Boolean(enabled);
  writeSettings(settings);
  if (!adBlockerInstance) await loadAdBlocker();
  syncAdBlocking();
  return true;
});

ipcMain.handle('get-last-download-dir', async () => {
  const settings = readSettings();
  return settings.lastDownloadDir || null;
});

ipcMain.handle('set-last-download-dir', async (_event, dirPath) => {
  const settings = readSettings();
  settings.lastDownloadDir = dirPath;
  writeSettings(settings);
  return true;
});

ipcMain.handle('create-folder', async (_event, name) => {
  const library = readLibrary();
  const id = crypto.randomUUID();
  library.folders.push({ id, name });
  writeLibrary(library);
  return library;
});

ipcMain.handle('rename-folder', async (_event, id, newName) => {
  const library = readLibrary();
  const folder = library.folders.find((f) => f.id === id);
  if (folder) {
    folder.name = newName;
    writeLibrary(library);
  }
  return library;
});

ipcMain.handle('delete-folder', async (_event, id) => {
  const library = readLibrary();
  library.folders = library.folders.filter((f) => f.id !== id);
  library.tracks.forEach((t) => {
    t.folders = (t.folders || []).filter((fId) => fId !== id);
  });
  writeLibrary(library);
  return library;
});

ipcMain.handle('add-track-to-folder', async (_event, trackId, folderId) => {
  const library = readLibrary();
  const track = library.tracks.find((t) => t.id === trackId);
  if (track) {
    if (!track.folders) track.folders = [];
    if (!track.folders.includes(folderId)) {
      track.folders.push(folderId);
      writeLibrary(library);
    }
  }
  return library;
});

ipcMain.handle('remove-track-from-folder', async (_event, trackId, folderId) => {
  const library = readLibrary();
  const track = library.tracks.find((t) => t.id === trackId);
  if (track && track.folders) {
    track.folders = track.folders.filter((fId) => fId !== folderId);
    writeLibrary(library);
  }
  return library;
});

registerDownloadHandlers(() => mainWindow);

ipcMain.handle('download-audio', async (_event, url, outputDir) => {
  try {
    const result = await downloadAudio(url, outputDir, (progress) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('download-progress', progress);
      }
    });

    if (result.success && result.filePath) {
      try {
        const track = await readTrackMetadata(result.filePath);
        const library = readLibrary();
        const existing = library.tracks.find((t) => t.filePath === result.filePath);
        if (!existing) {
          library.tracks.push(track);
          writeLibrary(library);
        }
        return { success: true, filePath: result.filePath, track, library };
      } catch {
        return { success: true, filePath: result.filePath, track: null };
      }
    }
    return result;
  } catch (err) {
    return { success: false, error: err.message };
  }
});

ipcMain.handle('discovery-search', async (_event, query, source) => {
  if (typeof query !== 'string' || !query.trim() || query.length > 200) {
    return { success: false, error: 'Enter a search term up to 200 characters' };
  }
  if (source !== 'youtube' && source !== 'soundcloud') {
    return { success: false, error: 'Unknown search source' };
  }
  try {
    const results = await searchTracks(query.trim(), source);
    return { success: true, results };
  } catch (err) {
    return { success: false, error: err.message || 'Search failed' };
  }
});