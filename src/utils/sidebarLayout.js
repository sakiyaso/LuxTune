export const SIDEBAR_BLOCK_LABELS = {
  discovery: 'Discovery',
  allTracks: 'All Tracks',
  views: 'Library views',
  queue: 'Queue',
  downloads: 'Downloads',
  directories: 'Directories',
  playlists: 'Playlists',
};

const STORAGE_KEY = 'sidebarLayout';
const HIDDEN_KEY = 'sidebarHidden';
const DEFAULT_ORDER = Object.keys(SIDEBAR_BLOCK_LABELS);

// Returns the saved block order. Unknown ids are dropped and new blocks are appended,
// so a saved layout keeps working when blocks are added later.
export function loadSidebarLayout() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!Array.isArray(saved)) return DEFAULT_ORDER;
    const known = [...new Set(saved)].filter((id) => DEFAULT_ORDER.includes(id));
    return [...known, ...DEFAULT_ORDER.filter((id) => !known.includes(id))];
  } catch {
    return DEFAULT_ORDER;
  }
}

export function saveSidebarLayout(order) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(order));
  } catch {
    // Storage is full or blocked. The new order still applies for this session.
  }
}

// Returns the saved list of hidden block ids. Unknown ids are dropped.
export function loadHiddenBlocks() {
  try {
    const saved = JSON.parse(localStorage.getItem(HIDDEN_KEY));
    if (!Array.isArray(saved)) return [];
    return [...new Set(saved)].filter((id) => DEFAULT_ORDER.includes(id));
  } catch {
    return [];
  }
}

export function saveHiddenBlocks(hidden) {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
  } catch {
    // Storage is full or blocked. The hidden state still applies for this session.
  }
}

export function moveBlock(order, id, delta) {
  const from = order.indexOf(id);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}