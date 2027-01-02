const STORAGE_KEY = 'luxtune.library-state';
const RECENT_LIMIT = 50;

const listeners = new Set();

function toIdList(value) {
  return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
}

function toCountMap(value) {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(
    Object.entries(value).filter(([, count]) => Number.isInteger(count) && count > 0)
  );
}

function loadState() {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch (err) {
    console.error('Failed to load favorites and history:', err);
  }
  return {
    favorites: toIdList(saved?.favorites),
    recent: toIdList(saved?.recent).slice(0, RECENT_LIMIT),
    playCounts: toCountMap(saved?.playCounts),
  };
}

let currentState = loadState();

function setState(patch) {
  currentState = { ...currentState, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(currentState));
  } catch (err) {
    console.error('Failed to save favorites and history:', err);
  }
  listeners.forEach((listener) => listener(currentState));
}

export function getLibraryState() {
  return currentState;
}

export function subscribeLibraryState(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function toggleFavorite(trackId) {
  const { favorites } = currentState;
  setState({
    favorites: favorites.includes(trackId)
      ? favorites.filter((id) => id !== trackId)
      : [trackId, ...favorites],
  });
}

export function recordPlayed(trackId) {
  const { recent } = currentState;
  if (recent[0] === trackId) return;
  setState({ recent: [trackId, ...recent].slice(0, RECENT_LIMIT) });
}

export function incrementPlayCount(trackId) {
  const { playCounts } = currentState;
  setState({ playCounts: { ...playCounts, [trackId]: (playCounts[trackId] || 0) + 1 } });
}