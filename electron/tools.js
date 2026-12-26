const { app } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// Linux x86_64 only. Other platforms keep using whatever is on the PATH.
const SUPPORTED = process.platform === 'linux' && process.arch === 'x64';
const YT_DLP_BASE = 'https://github.com/yt-dlp/yt-dlp/releases/latest/download';
const FFMPEG_BASE = 'https://johnvansickle.com/ffmpeg/releases';
const FFMPEG_ARCHIVE = 'ffmpeg-release-amd64-static.tar.xz';
const FFMPEG_FILES = ['ffmpeg', 'ffprobe'];
const INSTALL_TIMEOUT_MS = 10 * 60 * 1000;

let pending = null;

function binDir() {
  return path.join(app.getPath('userData'), 'bin');
}

function fileExists(filePath) {
  return fs.existsSync(filePath);
}

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(INSTALL_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}: ${url}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

function digest(algorithm, buffer) {
  return crypto.createHash(algorithm).update(buffer).digest('hex');
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args);
    let stderr = '';
    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `${command} exited with code ${code}`));
    });
  });
}

async function writeExecutable(destPath, buffer) {
  const partPath = `${destPath}.part`;
  await fs.promises.writeFile(partPath, buffer);
  await fs.promises.chmod(partPath, 0o755);
  await fs.promises.rename(partPath, destPath);
}

async function installYtDlp(dir) {
  const [binary, sums] = await Promise.all([
    download(`${YT_DLP_BASE}/yt-dlp_linux`),
    download(`${YT_DLP_BASE}/SHA2-256SUMS`),
  ]);
  const line = sums.toString('utf-8').split('\n').find((l) => l.trim().endsWith('  yt-dlp_linux'));
  const expected = line ? line.trim().split(/\s+/)[0] : null;
  if (!expected || digest('sha256', binary) !== expected) {
    throw new Error('yt-dlp failed its checksum, so it was not installed');
  }
  await writeExecutable(path.join(dir, 'yt-dlp'), binary);
}

async function installFfmpeg(dir) {
  const [archive, md5File] = await Promise.all([
    download(`${FFMPEG_BASE}/${FFMPEG_ARCHIVE}`),
    download(`${FFMPEG_BASE}/${FFMPEG_ARCHIVE}.md5`),
  ]);
  const expected = md5File.toString('utf-8').trim().split(/\s+/)[0];
  if (!expected || digest('md5', archive) !== expected) {
    throw new Error('ffmpeg failed its checksum, so it was not installed');
  }

  const workDir = await fs.promises.mkdtemp(path.join(dir, 'ffmpeg-work-'));
  try {
    const archivePath = path.join(workDir, FFMPEG_ARCHIVE);
    await fs.promises.writeFile(archivePath, archive);
    await run('tar', ['-xJf', archivePath, '-C', workDir]);

    const folder = (await fs.promises.readdir(workDir, { withFileTypes: true }))
      .find((entry) => entry.isDirectory() && entry.name.startsWith('ffmpeg-'));
    if (!folder) {
      throw new Error('The ffmpeg archive has an unexpected layout');
    }

    const srcDir = path.join(workDir, folder.name);
    for (const name of FFMPEG_FILES) {
      const dest = path.join(dir, name);
      await fs.promises.rename(path.join(srcDir, name), dest);
      await fs.promises.chmod(dest, 0o755);
    }
  } finally {
    await fs.promises.rm(workDir, { recursive: true, force: true });
  }
}

async function installMissing() {
  const dir = binDir();
  await fs.promises.mkdir(dir, { recursive: true });

  const tasks = [];
  if (!fileExists(path.join(dir, 'yt-dlp'))) {
    tasks.push(installYtDlp(dir));
  }
  if (!FFMPEG_FILES.every((name) => fileExists(path.join(dir, name)))) {
    tasks.push(installFfmpeg(dir));
  }
  await Promise.all(tasks);
}

// Installs missing tools once. On failure it logs a warning and clears the cached
// promise, so the next call retries. It never rejects, so callers fall back to the PATH.
function prepareTools() {
  if (!SUPPORTED) return Promise.resolve();
  if (!pending) {
    pending = installMissing().catch((err) => {
      console.warn('Bundled tools unavailable, using the system PATH:', err && err.message);
      pending = null;
    });
  }
  return pending;
}

// Returns the yt-dlp command and an environment where bundled ffmpeg is found first.
async function resolveTools() {
  await prepareTools();
  const dir = binDir();
  const bundledYtDlp = path.join(dir, 'yt-dlp');
  return {
    ytDlp: SUPPORTED && fileExists(bundledYtDlp) ? bundledYtDlp : 'yt-dlp',
    env: { ...process.env, PATH: `${dir}${path.delimiter}${process.env.PATH || ''}` },
  };
}

module.exports = { resolveTools };