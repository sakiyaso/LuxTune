const { app, ipcMain, session, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { resolveTools } = require('./tools');

// The Browser tab uses its own partition. It may load any http(s) site, so it is kept apart from the music services.
const BROWSER_PARTITION = 'persist:browser';
const BROWSER_PLATFORMS = { win32: 'Windows NT 10.0; Win64; x64', darwin: 'Macintosh; Intel Mac OS X 10_15_7' };
const BROWSER_USER_AGENT = `Mozilla/5.0 (${BROWSER_PLATFORMS[process.platform] || 'X11; Linux x86_64'}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${process.versions.chrome.split('.')[0]}.0.0.0 Safari/537.36`;
const ALLOWED_PARTITIONS = ['persist:youtube-music', 'persist:soundcloud', 'persist:spotify', BROWSER_PARTITION];
const YTMUSIC_PARTITION = 'persist:youtube-music';
const ALLOWED_HOSTS = ['music.youtube.com', 'youtube.com', 'google.com', 'soundcloud.com', 'spotify.com'];
const SIGN_IN_COOKIE_NAMES = ['SAPISID', '__Secure-3PAPISID'];
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const MAX_CONCURRENT_DOWNLOADS = 2;
const DOWNLOAD_TIMEOUT_MS = 10 * 60 * 1000;
const PROGRESS_PATTERN = /\[download\]\s+([\d.]+)%/;

const pending = [];
const jobs = new Map();
let running = 0;

function isAllowedHost(hostname) {
  return ALLOWED_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
}

function isAllowedUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    return url.protocol === 'https:' && isAllowedHost(url.hostname);
  } catch {
    return false;
  }
}

function isWebUrl(rawUrl) {
  try {
    const { protocol } = new URL(rawUrl);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

// Links that would open a new window load in the same Browser view instead.
function guardBrowserGuest(guest) {
  guest.setWindowOpenHandler(({ url }) => {
    if (isWebUrl(url)) guest.loadURL(url).catch(() => {});
    return { action: 'deny' };
  });
}

function openInSystemBrowser(rawUrl) {
  if (/^https?:\/\//i.test(rawUrl)) {
    shell.openExternal(rawUrl).catch(() => {});
  }
}

function guardGuest(guest) {
  guest.setWindowOpenHandler(({ url }) => {
    if (isAllowedUrl(url)) return { action: 'allow' };
    openInSystemBrowser(url);
    return { action: 'deny' };
  });

  const guardNavigation = (event, url) => {
    if (isAllowedUrl(url)) return;
    event.preventDefault();
    openInSystemBrowser(url);
  };
  guest.on('will-navigate', guardNavigation);
  guest.on('will-redirect', guardNavigation);
}

function attachWebviewPolicy(_event, contents) {
  if (contents.getType() === 'webview') {
    if (contents.session === session.fromPartition(BROWSER_PARTITION)) {
      guardBrowserGuest(contents);
    } else {
      guardGuest(contents);
    }
    return;
  }

  contents.on('will-attach-webview', (event, webPreferences, params) => {
    const isBrowser = params.partition === BROWSER_PARTITION;
    const srcAllowed = isBrowser ? isWebUrl(params.src || '') : isAllowedUrl(params.src || '');
    if (!ALLOWED_PARTITIONS.includes(params.partition) || !srcAllowed) {
      event.preventDefault();
      return;
    }
    if (isBrowser) session.fromPartition(BROWSER_PARTITION).setUserAgent(BROWSER_USER_AGENT);
    webPreferences.nodeIntegration = false;
    webPreferences.contextIsolation = true;
    webPreferences.sandbox = true;
    webPreferences.webSecurity = true;
    webPreferences.allowRunningInsecureContent = false;
  });
}

function describeFailure(err, stderr) {
  if (err.code === 'ENOENT') {
    return 'yt-dlp was not found. Install it (for example: pip install -U yt-dlp) and restart the app.';
  }
  if (err.killed) return 'The download timed out.';
  if (/ffmpeg/i.test(stderr) && /not (found|installed)|unable to find/i.test(stderr)) {
    return 'ffmpeg was not found. Install ffmpeg, make sure it is on your PATH, and restart the app.';
  }
  const lines = stderr.split('\n').map((line) => line.trim()).filter(Boolean);
  return lines.length > 0 ? lines[lines.length - 1] : 'The download failed.';
}

function sendProgress(job, percent) {
  const { sender } = job;
  if (!sender.isDestroyed()) {
    sender.send('ytmusic-download-progress', { videoId: job.videoId, percent });
  }
}

async function runDownload(job) {
  const tools = await resolveTools();
  return new Promise((resolve) => {
    const musicDir = app.getPath('music');
    fs.mkdirSync(musicDir, { recursive: true });

    // The video ID is validated before this point. execFile never uses a shell.
    const args = [
      '--no-playlist',
      '--no-warnings',
      '--newline',
      '--no-simulate',
      '--extract-audio',
      '--audio-format', 'mp3',
      '--audio-quality', '0',
      '--embed-metadata',
      '--embed-thumbnail',
      '--print', 'after_move:filepath',
      '-o', path.join(musicDir, '%(artist,uploader)s - %(title)s.%(ext)s'),
      `https://music.youtube.com/watch?v=${job.videoId}`,
    ];

    const child = execFile(
      tools.ytDlp,
      args,
      { env: tools.env, timeout: DOWNLOAD_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 },
      (err, stdoutText, stderrText) => {
        if (err) {
          resolve({ ok: false, error: describeFailure(err, stderrText || '') });
          return;
        }
        const filePath = (stdoutText || '')
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line.startsWith(musicDir))
          .pop() || null;
        resolve({ ok: true, filePath });
      },
    );

    let partial = '';
    child.stdout.on('data', (chunk) => {
      partial += chunk.toString();
      const lines = partial.split('\n');
      partial = lines.pop();
      for (const line of lines) {
        const match = line.match(PROGRESS_PATTERN);
        if (match) sendProgress(job, parseFloat(match[1]));
      }
    });
  });
}

function pump() {
  while (running < MAX_CONCURRENT_DOWNLOADS && pending.length > 0) {
    const job = pending.shift();
    running += 1;
    runDownload(job)
      .catch((err) => ({ ok: false, error: (err && err.message) || 'The download failed.' }))
      .then((result) => {
        running -= 1;
        jobs.delete(job.videoId);
        job.resolve(result);
        pump();
      });
  }
}

function registerYtmusicHandlers() {
  ipcMain.handle('ytmusic-download', (event, rawId) => {
    if (typeof rawId !== 'string' || !VIDEO_ID_PATTERN.test(rawId)) {
      return { ok: false, error: 'Invalid track id.' };
    }
    if (jobs.has(rawId)) {
      return { ok: false, error: 'This track is already downloading.' };
    }
    return new Promise((resolve) => {
      const job = { videoId: rawId, sender: event.sender, resolve };
      jobs.set(rawId, job);
      pending.push(job);
      pump();
    });
  });

  // Only checks whether a sign-in cookie exists. Cookie values are never returned or logged.
  ipcMain.handle('ytmusic-session-status', async () => {
    const cookies = await session.fromPartition(YTMUSIC_PARTITION).cookies.get({});
    return { signedIn: cookies.some((cookie) => SIGN_IN_COOKIE_NAMES.includes(cookie.name)) };
  });

  ipcMain.handle('ytmusic-logout', async () => {
    await session.fromPartition(YTMUSIC_PARTITION).clearStorageData();
    return { signedIn: false };
  });
}

module.exports = { attachWebviewPolicy, registerYtmusicHandlers };