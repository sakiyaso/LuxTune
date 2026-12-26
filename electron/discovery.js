const { spawn } = require('child_process');
const { resolveTools } = require('./tools');

const SEARCH_PREFIX = { youtube: 'ytsearch', soundcloud: 'scsearch' };
const MAX_RESULTS = 20;
const TIMEOUT_MS = 60000;

function toTrackUrl(entry, source) {
  if (source === 'soundcloud') {
    return entry.webpage_url || entry.url || null;
  }
  if (entry.webpage_url) return entry.webpage_url;
  if (entry.id) return `https://www.youtube.com/watch?v=${entry.id}`;
  return null;
}

function pickThumbnail(entry) {
  if (Array.isArray(entry.thumbnails) && entry.thumbnails.length > 0) {
    const last = entry.thumbnails[entry.thumbnails.length - 1];
    return typeof last.url === 'string' ? last.url : null;
  }
  return typeof entry.thumbnail === 'string' ? entry.thumbnail : null;
}

async function searchTracks(query, source) {
  const tools = await resolveTools();
  return new Promise((resolve, reject) => {
    const prefix = SEARCH_PREFIX[source];
    if (!prefix) {
      reject(new Error('Unknown search source'));
      return;
    }

    // The query is one argv entry, so no shell interprets it.
    const args = [
      '--flat-playlist',
      '--dump-single-json',
      '--no-warnings',
      '--skip-download',
      `${prefix}${MAX_RESULTS}:${query}`,
    ];

    const proc = spawn(tools.ytDlp, args, { env: tools.env });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };

    const timer = setTimeout(() => {
      proc.kill();
      finish(reject, new Error('Search timed out'));
    }, TIMEOUT_MS);

    proc.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
    });

    proc.on('error', (err) => {
      if (err.code === 'ENOENT') {
        finish(reject, new Error('yt-dlp is not installed or not found in PATH. Install it with: pip install yt-dlp'));
      } else {
        finish(reject, err);
      }
    });

    proc.on('close', (code) => {
      if (code !== 0) {
        finish(reject, new Error(stderr.trim() || `yt-dlp exited with code ${code}`));
        return;
      }

      let data;
      try {
        data = JSON.parse(stdout);
      } catch {
        finish(reject, new Error('Could not read search results'));
        return;
      }

      const entries = Array.isArray(data.entries) ? data.entries : [];
      const results = [];
      for (const entry of entries) {
        if (!entry) continue;
        const url = toTrackUrl(entry, source);
        if (!url) continue;
        results.push({
          url,
          title: entry.title || 'Untitled',
          artist: entry.uploader || entry.channel || 'Unknown Artist',
          duration: typeof entry.duration === 'number' ? entry.duration : 0,
          thumbnail: pickThumbnail(entry),
          source,
        });
      }
      finish(resolve, results);
    });
  });
}

module.exports = { searchTracks };