const { app, ipcMain } = require('electron');
const { spawn, execFile } = require('child_process');
const readline = require('readline');

const MAX_FINISHED = 50;
const FINISHED_STATES = ['done', 'failed', 'cancelled'];

const jobs = new Map();
let nextId = 1;
let getWindow = () => null;

function snapshot() {
  return [...jobs.values()].map(({ id, title, state, percent, eta, error }) => (
    { id, title, state, percent, eta, error }
  ));
}

function publish() {
  const win = getWindow();
  if (win && !win.isDestroyed()) win.webContents.send('downloads-changed', snapshot());
}

function finish(job, state, result) {
  if (!job.resolve) return;
  job.state = state;
  job.eta = '';
  job.error = state === 'failed' ? result.error || 'The download failed.' : '';
  if (state === 'done') job.percent = 100;
  job.resolve(result);
  job.resolve = null;

  const finished = [...jobs.values()].filter((j) => FINISHED_STATES.includes(j.state));
  finished.slice(0, Math.max(0, finished.length - MAX_FINISHED)).forEach((j) => jobs.delete(j.id));
}

async function execute(job) {
  const controller = new AbortController();
  job.controller = controller;
  job.state = 'downloading';
  publish();

  const update = (patch) => {
    if (job.controller !== controller || controller.signal.aborted) return;
    Object.assign(job, patch);
    publish();
  };

  let result;
  try {
    result = await job.run(controller.signal, update);
  } catch (err) {
    result = { ok: false, error: err.message || 'The download failed.' };
  }
  job.controller = null;
  // An aborted run was paused or cancelled, and its state is already set.
  if (result.ok || !controller.signal.aborted) finish(job, result.ok ? 'done' : 'failed', result);
  pump();
  publish();
}

function pump() {
  for (const job of jobs.values()) {
    if (job.state !== 'queued' || job.controller) continue;
    const active = [...jobs.values()].filter((j) => j.group === job.group && j.controller).length;
    if (active < job.limit) execute(job);
  }
}

// Resolves when the job is done, failed or cancelled. A paused job stays pending.
function startDownload({ title, key, group, limit = Infinity, run }) {
  return new Promise((resolve) => {
    const id = nextId++;
    jobs.set(id, {
      id, title, key, group, limit, run, resolve,
      state: 'queued', percent: 0, eta: '', error: '', controller: null,
    });
    pump();
    publish();
  });
}

function isPending(group, key) {
  return [...jobs.values()].some((j) => j.group === group && j.key === key && j.resolve);
}

function killTree(child) {
  if (child.pid === undefined) return;
  if (process.platform === 'win32') {
    execFile('taskkill', ['/pid', String(child.pid), '/T', '/F'], () => {});
    return;
  }
  try {
    // A negative pid signals the whole process group, including ffmpeg.
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    // The group has already exited.
  }
}

function parseProgress(line) {
  const percent = line.match(/\[download\]\s+([\d.]+)%/);
  if (!percent) return null;
  const eta = line.match(/ETA\s+([\d:]+)/);
  return { percent: parseFloat(percent[1]), eta: eta ? eta[1] : '' };
}

function runProcess({ command, args, env, signal, timeoutMs, onLine }) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      resolve({ code: null, stderr: '', timedOut: false });
      return;
    }
    const child = spawn(command, args, { env, detached: process.platform !== 'win32', windowsHide: true });
    const errors = [];
    let timedOut = false;
    const kill = () => killTree(child);
    const timer = timeoutMs
      ? setTimeout(() => {
        timedOut = true;
        kill();
      }, timeoutMs)
      : null;
    const cleanup = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', kill);
    };
    signal.addEventListener('abort', kill, { once: true });

    readline.createInterface({ input: child.stdout }).on('line', onLine);
    readline.createInterface({ input: child.stderr }).on('line', (line) => {
      onLine(line);
      if (!parseProgress(line)) {
        errors.push(line);
        if (errors.length > 50) errors.shift();
      }
    });

    child.on('error', (err) => {
      cleanup();
      reject(err);
    });
    child.on('close', (code) => {
      cleanup();
      resolve({ code, stderr: errors.join('\n'), timedOut });
    });
  });
}

function registerDownloadHandlers(windowGetter) {
  getWindow = windowGetter;
  const isMainWindow = (event) => event.sender === getWindow()?.webContents;
  const handle = (channel, action) => {
    ipcMain.handle(channel, (event, id) => {
      if (!isMainWindow(event)) return [];
      action(jobs.get(id));
      pump();
      publish();
      return snapshot();
    });
  };

  handle('downloads-list', () => {});
  handle('downloads-pause', (job) => {
    if (!job || !['queued', 'downloading'].includes(job.state)) return;
    job.state = 'paused';
    job.eta = '';
    job.controller?.abort();
  });
  handle('downloads-resume', (job) => {
    if (job?.state === 'paused') job.state = 'queued';
  });
  handle('downloads-cancel', (job) => {
    if (!job?.resolve) return;
    job.controller?.abort();
    finish(job, 'cancelled', { ok: false, error: 'Download cancelled.' });
  });
  handle('downloads-clear', () => {
    jobs.forEach((job) => {
      if (FINISHED_STATES.includes(job.state)) jobs.delete(job.id);
    });
  });

  // Detached children would otherwise keep running after the app closes.
  app.on('before-quit', () => jobs.forEach((job) => job.controller?.abort()));
}

module.exports = { registerDownloadHandlers, startDownload, isPending, runProcess, parseProgress };