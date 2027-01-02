const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  selectDirectory: () => ipcRenderer.invoke('select-directory'),
  scanLibrary: (dirPath) => ipcRenderer.invoke('scan-library', dirPath),
  getLibrary: () => ipcRenderer.invoke('get-library'),
  saveLibrary: (data) => ipcRenderer.invoke('save-library', data),
  createFolder: (name) => ipcRenderer.invoke('create-folder', name),
  renameFolder: (id, newName) => ipcRenderer.invoke('rename-folder', id, newName),
  deleteFolder: (id) => ipcRenderer.invoke('delete-folder', id),
  addTrackToFolder: (trackId, folderId) => ipcRenderer.invoke('add-track-to-folder', trackId, folderId),
  removeTrackFromFolder: (trackId, folderId) => ipcRenderer.invoke('remove-track-from-folder', trackId, folderId),
  downloadAudio: (url, outputDir) => ipcRenderer.invoke('download-audio', url, outputDir),
  selectSaveDirectory: () => ipcRenderer.invoke('select-save-directory'),
  getAppDataPath: () => ipcRenderer.invoke('get-app-data-path'),
  listSubdirectories: (dirPath) => ipcRenderer.invoke('list-subdirectories', dirPath),
  getLastDownloadDir: () => ipcRenderer.invoke('get-last-download-dir'),
  searchDiscovery: (query, source) => ipcRenderer.invoke('discovery-search', query, source),
  getYtmusicStatus: () => ipcRenderer.invoke('ytmusic-session-status'),
  logoutYtmusic: () => ipcRenderer.invoke('ytmusic-logout'),
  downloadYtmusic: (videoId) => ipcRenderer.invoke('ytmusic-download', videoId),
  onYtmusicDownloadProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('ytmusic-download-progress', handler);
    return () => ipcRenderer.removeListener('ytmusic-download-progress', handler);
  },
  onOpenSettings: (callback) => {
    ipcRenderer.on('open-settings', (_event, tab) => callback(tab));
  },
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  listMediaImages: () => ipcRenderer.invoke('list-media-images'),
  checkForUpdates: () => ipcRenderer.invoke('check-for-updates'),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  setLastDownloadDir: (dirPath) => ipcRenderer.invoke('set-last-download-dir', dirPath),
  loginYtmusic: () => ipcRenderer.invoke('ytmusic-login'),
  getAdBlockEnabled: () => ipcRenderer.invoke('get-ad-block-enabled'),
  setAdBlockEnabled: (enabled) => ipcRenderer.invoke('set-ad-block-enabled', enabled),

  listDownloads: () => ipcRenderer.invoke('downloads-list'),
  pauseDownload: (id) => ipcRenderer.invoke('downloads-pause', id),
  resumeDownload: (id) => ipcRenderer.invoke('downloads-resume', id),
  cancelDownload: (id) => ipcRenderer.invoke('downloads-cancel', id),
  clearDownloads: () => ipcRenderer.invoke('downloads-clear'),
  onDownloadsChanged: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('downloads-changed', handler);
    return () => ipcRenderer.removeListener('downloads-changed', handler);
  },

  onDownloadProgress: (callback) => {
    const handler = (_event, data) => callback(data);
    ipcRenderer.on('download-progress', handler);
    return () => ipcRenderer.removeListener('download-progress', handler);
  },
});

contextBridge.exposeInMainWorld('appBrowser', {
  attach: () => ipcRenderer.invoke('browser-attach'),
  setSite: (site) => ipcRenderer.invoke('browser-set-site', site),
  setBounds: (rect) => ipcRenderer.invoke('browser-set-bounds', {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
  }),
  detach: () => ipcRenderer.invoke('browser-detach'),
  open: (site) => ipcRenderer.invoke('browser-open', site),
});