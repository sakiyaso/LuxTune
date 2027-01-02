import React, { useMemo } from 'react';
import useLibraryStore from '../hooks/useLibraryStore';
import { tracksByIds, mostPlayedTracks } from '../utils/trackViews';

const VIEWS = [
  {
    id: 'artists',
    label: 'Artists',
    icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  },
  {
    id: 'albums',
    label: 'Albums',
    icon: 'M21 12a9 9 0 11-18 0 9 9 0 0118 0zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  },
  {
    id: 'genres',
    label: 'Genres',
    icon: 'M7 7h.01M7 3h5a2 2 0 011.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A2 2 0 013 12V7a4 4 0 014-4z',
  },
  {
    id: 'favorites',
    label: 'Favorites',
    icon: 'M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z',
  },
  {
    id: 'recentlyPlayed',
    label: 'Recently Played',
    icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'recentlyAdded',
    label: 'Recently Added',
    icon: 'M12 9v3m0 0v3m0-3h3m-3 0H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z',
  },
  {
    id: 'mostPlayed',
    label: 'Most Played',
    icon: 'M13 7h8m0 0v8m0-8l-8 8-4-4-6 6',
  },
];

export default function SidebarViews({ tracks, activeView, onSelectView, compact = false }) {
  const { favorites, recent, playCounts } = useLibraryStore();

  const counts = useMemo(
    () => ({
      favorites: tracksByIds(tracks, favorites).length,
      recentlyPlayed: tracksByIds(tracks, recent).length,
      mostPlayed: mostPlayedTracks(tracks, playCounts).length,
    }),
    [tracks, favorites, recent, playCounts]
  );

  return (
    <>
      {VIEWS.map((view) => {
        const isActive = activeView === view.id;
        if (compact) {
          return (
            <button
              key={view.id}
              type="button"
              onClick={() => onSelectView(view.id)}
              aria-current={isActive ? 'page' : undefined}
              aria-label={view.label}
              title={view.label}
              className={`flex items-center justify-center flex-shrink-0 w-8 h-8 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:bg-dark-700 ${
                isActive ? 'bg-accent text-black' : 'text-gray-400 hover:bg-dark-700 hover:text-white'
              }`}
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={view.icon} />
              </svg>
            </button>
          );
        }
        return (
          <button
            key={view.id}
            type="button"
            onClick={() => onSelectView(view.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`flex items-center gap-3 w-full px-4 py-2.5 border-l-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-dark-700 ${
              isActive
                ? 'border-accent bg-dark-700 text-accent'
                : 'border-transparent text-gray-300 hover:bg-dark-700 hover:text-white'
            }`}
          >
            <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={view.icon} />
            </svg>
            <span className="flex-1 text-sm truncate">{view.label}</span>
            {counts[view.id] !== undefined && (
              <span className="text-xs text-gray-500 tabular-nums" aria-live="polite">
                {counts[view.id]}
              </span>
            )}
          </button>
        );
      })}
    </>
  );
}