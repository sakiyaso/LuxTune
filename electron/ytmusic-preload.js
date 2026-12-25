const { ipcRenderer } = require('electron');

const HOST = 'music.youtube.com';
const BUTTON_ID = 'mp3player-download-button';
const RESET_DELAY_MS = 4000;
const FLOATING_STYLE = 'position: fixed; right: 16px; bottom: 96px; z-index: 9999';
const BASE_STYLE = [
  'margin: 0 8px',
  'padding: 6px 12px',
  'border-radius: 16px',
  'border: 1px solid currentColor',
  'background: rgba(18, 18, 18, 0.85)',
  'color: #fff',
  'font: 500 12px sans-serif',
  'cursor: pointer',
].join(';');

function currentVideoId() {
  try {
    return new URL(location.href).searchParams.get('v');
  } catch {
    return null;
  }
}

function setButtonState(button, text, disabled) {
  if (!button) return;
  button.textContent = text;
  button.disabled = Boolean(disabled);
}

function initDownloadButton() {
  let button = null;
  let mode = null;
  let busy = false;
  let activeVideoId = null;
  let resetTimer = null;
  let observerTimer = null;

  function scheduleReset() {
    clearTimeout(resetTimer);
    resetTimer = setTimeout(() => setButtonState(button, 'Download', false), RESET_DELAY_MS);
  }

  async function onClick() {
    if (busy) return;
    const videoId = currentVideoId();
    if (!videoId) {
      setButtonState(button, 'No track playing', false);
      scheduleReset();
      return;
    }

    busy = true;
    activeVideoId = videoId;
    setButtonState(button, 'Downloading...', true);
    try {
      const result = await ipcRenderer.invoke('ytmusic-download', videoId);
      if (result && result.ok) {
        setButtonState(button, 'Saved', false);
      } else {
        setButtonState(button, 'Failed', false);
        if (button) button.title = (result && result.error) || 'Download failed.';
      }
    } catch {
      setButtonState(button, 'Failed', false);
      if (button) button.title = 'Download failed.';
    } finally {
      busy = false;
      activeVideoId = null;
      scheduleReset();
    }
  }

  function createButton(floating) {
    const el = document.createElement('button');
    el.id = BUTTON_ID;
    el.type = 'button';
    el.textContent = busy ? 'Downloading...' : 'Download';
    el.disabled = busy;
    el.title = 'Download the current track to your Music folder';
    el.style.cssText = floating ? `${BASE_STYLE};${FLOATING_STYLE}` : BASE_STYLE;
    el.addEventListener('click', onClick);
    return el;
  }

  // Places the button in the player bar when it exists, otherwise as a floating button on the page.
  // Safe to call repeatedly: it only replaces the button when the placement changes.
  function ensureButton() {
    const bar = document.querySelector('ytmusic-player-bar');
    const host = bar ? (bar.querySelector('#right-controls') || bar) : null;
    const wantedMode = host ? 'bar' : 'floating';
    const stillPlaced = button && button.isConnected && mode === wantedMode
      && (wantedMode === 'floating' || host.contains(button));
    if (stillPlaced) return;

    if (button) button.remove();
    mode = wantedMode;
    button = createButton(wantedMode === 'floating');
    (host || document.body).appendChild(button);
    console.info(`[mp3player] download button placed (${wantedMode})`);
  }

  ipcRenderer.on('ytmusic-download-progress', (_event, data) => {
    if (!data || data.videoId !== activeVideoId || typeof data.percent !== 'number') return;
    setButtonState(button, `${Math.round(data.percent)}%`, true);
  });

  // YouTube Music re-renders its page often, so check again after DOM changes settle.
  const observer = new MutationObserver(() => {
    clearTimeout(observerTimer);
    observerTimer = setTimeout(ensureButton, 200);
  });
  observer.observe(document.body, { childList: true, subtree: true });
  ensureButton();
}

if (location.hostname === HOST) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDownloadButton, { once: true });
  } else {
    initDownloadButton();
  }
}