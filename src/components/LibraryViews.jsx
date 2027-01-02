import React, { useMemo, useState } from 'react';
import TrackList from './TrackList';
import useLibraryStore from '../hooks/useLibraryStore';
import { groupTracks, tracksByIds, recentlyAddedTracks, mostPlayedTracks } from '../utils/trackViews';

const GROUP_FIELDS = { artists: 'artist', albums: 'album', genres: 'genre' };

const TITLES = {
  artists: 'Artists',
  albums: 'Albums',
  genres: 'Genres',
  favorites: 'Favorites',
  recentlyPlayed: 'Recently Played',
  recentlyAdded: 'Recently Added',
  mostPlayed: 'Most Played',
};

const EMPTY_MESSAGES = {
  artists: 'No artists yet. Add music to your library.',
  albums: 'No albums yet. Add music to your library.',
  genres: 'No genres yet. Add music to your library.',
  favorites: 'No favorites yet. Use the heart on any track.',
  recentlyPlayed: 'Nothing played yet.',
  recentlyAdded: 'No tracks yet. Add music to your library.',
  mostPlayed: 'No play counts yet. A play counts after 30 seconds or a full track.',
};

export default function LibraryViews({
  view,
  tracks,
  currentTrack,
  onPlayList,
  folders,
  onAddTrackToFolder,
}) {
  const { favorites, recent, playCounts } = useLibraryStore();
  const [groupName, setGroupName] = useState(null);
  const field = GROUP_FIELDS[view];

  const groups = useMemo(() => (field ? groupTracks(tracks, field) : []), [tracks, field]);
  const selectedGroup = groups.find((group) => group.name === groupName);

  const listTracks = useMemo(() => {
    if (view === 'favorites') return tracksByIds(tracks, favorites);
    if (view === 'recentlyPlayed') return tracksByIds(tracks, recent);
    if (view === 'recentlyAdded') return recentlyAddedTracks(tracks);
    if (view === 'mostPlayed') return mostPlayedTracks(tracks, playCounts);
    return [];
  }, [view, tracks, favorites, recent, playCounts]);

  const showGroups = Boolean(field) && !selectedGroup;
  const shownTracks = selectedGroup ? selectedGroup.tracks : listTracks;
  const itemCount = showGroups ? groups.length : shownTracks.length;
  const itemLabel = showGroups ? field : 'track';
  const title = selectedGroup ? selectedGroup.name : TITLES[view];

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-4 px-6 py-4 border-b border-gray-800 flex-shrink-0 min-w-0">
        {selectedGroup && (
          <button
            type="button"
            onClick={() => setGroupName(null)}
            className="flex-shrink-0 px-3 py-1.5 rounded-xl text-xs font-medium bg-dark-700 text-gray-300 hover:text-white active:bg-dark-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Back to {TITLES[view]}
          </button>
        )}
        <h2 className="text-xl font-bold text-white truncate" title={title}>
          {title}
        </h2>
        <span className="flex-shrink-0 text-sm text-gray-500">
          {itemCount} {itemLabel}{itemCount !== 1 ? 's' : ''}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {itemCount === 0 ? (
          <p className="px-6 py-16 text-center text-sm text-gray-500">{EMPTY_MESSAGES[view]}</p>
        ) : showGroups ? (
          <ul className="grid grid-cols-1 gap-3 p-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {groups.map((group) => (
              <li key={group.name} className="min-w-0 [content-visibility:auto] [contain-intrinsic-size:auto_4.5rem]">
                <button
                  type="button"
                  onClick={() => setGroupName(group.name)}
                  title={group.name}
                  className="block w-full p-4 rounded-xl text-left bg-dark-800 text-gray-300 hover:bg-dark-700 hover:text-white active:bg-dark-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                >
                  <span className="block text-sm font-medium truncate">{group.name}</span>
                  <span className="block text-xs text-gray-500">
                    {group.tracks.length} track{group.tracks.length !== 1 ? 's' : ''}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <TrackList
            tracks={shownTracks}
            currentTrack={currentTrack}
            onPlayTrack={(track) => onPlayList(shownTracks, track)}
            folders={folders}
            onAddTrackToFolder={onAddTrackToFolder}
            playCounts={view === 'mostPlayed' ? playCounts : undefined}
          />
        )}
      </div>
    </div>
  );
}