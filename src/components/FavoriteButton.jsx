import React from 'react';
import useLibraryStore from '../hooks/useLibraryStore';
import { toggleFavorite } from '../utils/libraryStore';

export default function FavoriteButton({ track, className = '' }) {
  const { favorites } = useLibraryStore();
  const isFavorite = favorites.includes(track.id);
  const label = isFavorite ? `Remove ${track.title} from Favorites` : `Add ${track.title} to Favorites`;

  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); toggleFavorite(track.id); }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`flex-shrink-0 p-1.5 rounded-lg transition-colors hover:bg-dark-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
        isFavorite ? 'text-accent' : 'text-gray-500 hover:text-white'
      } ${className}`}
      aria-label={label}
      aria-pressed={isFavorite}
      title={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}
    >
      <svg className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
      </svg>
    </button>
  );
}