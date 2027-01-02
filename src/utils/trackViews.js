const UNKNOWN_LABELS = {
  artist: 'Unknown Artist',
  album: 'Unknown Album',
  genre: 'Unknown Genre',
};

const MOST_PLAYED_LIMIT = 50;

export function groupTracks(tracks, field) {
  const groups = new Map();
  for (const track of tracks) {
    const name = String(track[field] || '').trim() || UNKNOWN_LABELS[field];
    const group = groups.get(name);
    if (group) {
      group.tracks.push(track);
    } else {
      groups.set(name, { name, tracks: [track] });
    }
  }
  return Array.from(groups.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function tracksByIds(tracks, ids) {
  const byId = new Map(tracks.map((track) => [track.id, track]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export function recentlyAddedTracks(tracks) {
  return [...tracks].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
}

export function mostPlayedTracks(tracks, playCounts) {
  return tracks
    .filter((track) => playCounts[track.id] > 0)
    .sort((a, b) => playCounts[b.id] - playCounts[a.id] || String(a.title).localeCompare(String(b.title)))
    .slice(0, MOST_PLAYED_LIMIT);
}