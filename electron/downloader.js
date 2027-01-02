const path = require('path');
const { resolveTools } = require('./tools');
const { startDownload, runProcess, parseProgress } = require('./downloads');

async function downloadAudio(url, outputDir, onProgress) {
  const tools = await resolveTools();
  const args = [
    '--extract-audio',
    '--audio-format', 'mp3',
    '--audio-quality', '0',
    '--newline',
    '--progress',
    '-o', path.join(outputDir, '%(title)s.%(ext)s'),
    '--print', 'before_dl:TITLE=%(title)s',
    '--print', 'after_move:FILEPATH=%(filepath)s',
    '--',
    url,
  ];

  const result = await startDownload({
    title: url,
    group: 'url',
    run: async (signal, update) => {
      let filePath = null;
      let outcome;
      try {
        outcome = await runProcess({
          command: tools.ytDlp,
          args,
          env: tools.env,
          signal,
          onLine: (line) => {
            const progress = parseProgress(line);
            if (progress) {
              update(progress);
              if (onProgress && !signal.aborted) onProgress(progress);
            } else if (line.startsWith('TITLE=')) {
              update({ title: line.slice('TITLE='.length) });
            } else if (line.startsWith('FILEPATH=')) {
              filePath = line.slice('FILEPATH='.length);
            }
          },
        });
      } catch (err) {
        if (err.code !== 'ENOENT') throw err;
        return { ok: false, error: 'yt-dlp is not installed or not found in PATH. Install it with: pip install yt-dlp' };
      }
      if (outcome.code === 0) return { ok: true, filePath };
      return { ok: false, error: outcome.stderr || `yt-dlp exited with code ${outcome.code}` };
    },
  });

  return result.ok
    ? { success: true, filePath: result.filePath }
    : { success: false, error: result.error };
}

module.exports = { downloadAudio };