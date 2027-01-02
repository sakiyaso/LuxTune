import React, { useState, useRef, useEffect, useContext } from 'react';
import { QueueActionsContext } from '../utils/queueActions';
import { formatDuration, getCoverUrl, defaultCoverArt } from '../utils/metadata';
import FavoriteButton from './FavoriteButton';

export default function TrackList({ tracks, currentTrack, onPlayTrack, folders, onAddTrackToFolder, playCounts }) {
  const [contextMenu, setContextMenu] = useState(null);
  const menuRef = useRef(null);
  const openerRef = useRef(null);
  const queueActions = useContext(QueueActionsContext);

  useEffect(() => {
    const menu = menuRef.current;
    if (!menu) return;
    const { width, height, left, top } = menu.getBoundingClientRect();
    menu.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
    menu.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
    menu.querySelector('button')?.focus();
  }, [contextMenu]);

  const closeMenu = () => {
    setContextMenu(null);
    openerRef.current?.focus();
  };

  const handleMenuKeyDown = (e) => {
    // Keeps the app's global Space and arrow shortcuts from firing inside the menu.
    e.stopPropagation();
    if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeMenu();
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const items = [...menuRef.current.querySelectorAll('button')];
      const offset = e.key === 'ArrowDown' ? 1 : -1;
      const index = items.indexOf(document.activeElement);
      items[(index + offset + items.length) % items.length]?.focus();
    }
  };

  useEffect(() => {
    const handleClickOutside = () => setContextMenu(null);
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  const handleContextMenu = (e, track) => {
    e.preventDefault();
    openerRef.current = e.currentTarget;
    setContextMenu({ track, x: e.clientX, y: e.clientY });
  };

  const handleDragStart = (e, track) => {
    e.dataTransfer.setData('trackId', track.id);
    e.dataTransfer.effectAllowed = 'copy';
  };

  if (tracks.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-64 text-gray-500">
        <svg className="w-16 h-16 mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
        </svg>
        <p className="text-sm">No tracks found</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-[40px_1fr_1fr_1fr_84px] gap-3 px-4 py-2 text-xs text-gray-500 uppercase tracking-wider border-b border-gray-800 sticky top-0 bg-dark-900 z-10">
        <span>#</span>
        <span>Title</span>
        <span>Artist</span>
        <span>Album</span>
        <span className="text-right">Time</span>
      </div>

      <div className="overflow-y-auto">
        {tracks.map((track, index) => {
          const isActive = currentTrack?.id === track.id;
          return (
            <div
              key={track.id}
              className={`grid grid-cols-[40px_1fr_1fr_1fr_84px] gap-3 px-4 py-2 items-center cursor-pointer transition-colors group focus:outline-none ${
                isActive ? 'bg-accent/10 text-accent' : 'text-gray-300 hover:bg-dark-800 hover:text-white focus-visible:bg-accent/5'
              }`}
              onClick={() => onPlayTrack(track)}
              onContextMenu={(e) => handleContextMenu(e, track)}
              draggable
              onDragStart={(e) => handleDragStart(e, track)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => { if (e.key === 'Enter') onPlayTrack(track); }}
            >
              <span className="text-sm text-gray-500 group-hover:hidden flex items-center">
                {isActive ? (
                  <svg className="w-4 h-4 text-accent" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M3 22v-20l18 10-18 10z" />
                  </svg>
                ) : (
                  index + 1
                )}
              </span>
              <span className="text-sm hidden group-hover:flex items-center">
                {isActive ? (
                  <svg className="w-4 h-4 text-accent" fill="currentColor" viewBox="0 0 24 24">
                    <rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M3 22v-20l18 10-18 10z" />
                  </svg>
                )}
              </span>

              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={track.coverArt ? getCoverUrl(track.coverArt) : defaultCoverArt()}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="w-8 h-8 rounded flex-shrink-0 object-cover bg-dark-700"
                />
                <span className={`text-sm truncate ${isActive ? 'text-accent font-medium' : ''}`} title={track.title}>
                  {track.title}
                </span>
                {playCounts && (
                  <span className="flex-shrink-0 text-xs text-gray-500 tabular-nums">
                    {playCounts[track.id]} play{playCounts[track.id] !== 1 ? 's' : ''}
                  </span>
                )}
              </div>

              <span className="text-sm truncate">{track.artist}</span>
              <span className="text-sm truncate">{track.album}</span>
              <div className="flex items-center justify-end gap-1 min-w-0">
                <FavoriteButton track={track} />
                <span className="text-sm text-right text-gray-500 tabular-nums">{formatDuration(track.duration)}</span>
              </div>
            </div>
          );
        })}
      </div>

      {contextMenu && (queueActions || folders?.length > 0) && (
        <div
          ref={menuRef}
          className="fixed z-50 bg-dark-700 border border-gray-700 rounded-lg shadow-xl py-1 min-w-[200px] max-h-[70vh] overflow-y-auto"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={handleMenuKeyDown}
        >
          {queueActions && [
            ['Play next', queueActions.playNext],
            ['Add to queue', queueActions.addToQueue],
          ].map(([label, action]) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                action(contextMenu.track);
                closeMenu();
              }}
              className="w-full px-4 py-2 text-left text-sm text-gray-200 transition-colors hover:bg-dark-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              {label}
            </button>
          ))}
          {folders?.length > 0 && (
            <div className="px-3 py-1.5 text-xs text-gray-500 uppercase tracking-wider">Add to folder</div>
          )}
          {folders?.map((folder) => (
            <button
              key={folder.id}
              onClick={() => {
                onAddTrackToFolder(contextMenu.track.id, folder.id);
                closeMenu();
              }}
              className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-dark-800 hover:text-white transition-colors flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
            >
              <svg className="w-3 h-3 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
              </svg>
              {folder.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}