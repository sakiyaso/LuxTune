import React, { useEffect, useMemo, useRef, useState } from 'react';
import { formatDuration } from '../utils/metadata';

const ROW_HEIGHT = 56;
const OVERSCAN = 6;
const DRAG_TYPE = 'application/x-luxtune-queue-index';

const ICON_BUTTON =
  'flex items-center justify-center flex-shrink-0 w-8 h-8 rounded-lg text-gray-400 transition-colors hover:bg-dark-700 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 disabled:pointer-events-none';

function Icon({ d }) {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={d} />
    </svg>
  );
}

function TrackText({ track }) {
  return (
    <span className="flex-1 min-w-0">
      <span className="block text-sm text-white truncate" title={track.title}>
        {track.title}
      </span>
      <span className="block text-xs text-gray-500 truncate" title={track.artist || 'Unknown Artist'}>
        {track.artist || 'Unknown Artist'}
      </span>
    </span>
  );
}

export default function QueuePanel({ queue, currentIndex, onMove, onRemove, onClear, onClose }) {
  const panelRef = useRef(null);
  const listRef = useRef(null);
  const focusRef = useRef(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewHeight, setViewHeight] = useState(400);
  const [dropIndex, setDropIndex] = useState(null);
  const [announcement, setAnnouncement] = useState('');

  const current = currentIndex >= 0 ? queue[currentIndex] : null;
  const first = currentIndex + 1;

  // Keys stay stable across reorders, including when a track is queued twice.
  const upcoming = useMemo(() => {
    const seen = new Map();
    return queue.slice(first).map((track) => {
      const occurrence = seen.get(track.id) || 0;
      seen.set(track.id, occurrence + 1);
      return { track, key: `${track.id}#${occurrence}` };
    });
  }, [queue, first]);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return undefined;
    const observer = new ResizeObserver(() => setViewHeight(list.clientHeight));
    observer.observe(list);
    return () => observer.disconnect();
  }, [upcoming.length === 0]);

  // Keep keyboard focus on the row that was just moved.
  useEffect(() => {
    const pending = focusRef.current;
    const list = listRef.current;
    if (!pending || !list) return;
    focusRef.current = null;
    const top = pending.position * ROW_HEIGHT;
    if (top < list.scrollTop) list.scrollTop = top;
    else if (top + ROW_HEIGHT > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + ROW_HEIGHT - list.clientHeight;
    }
    const row = list.querySelector(`[data-position="${pending.position}"]`);
    const button = row?.querySelector(`[data-direction="${pending.direction}"]:not(:disabled)`)
      || row?.querySelector('[data-direction]:not(:disabled)');
    button?.focus();
  }, [queue]);

  const step = (position, offset) => {
    const target = position + offset;
    focusRef.current = { position: target, direction: offset < 0 ? 'up' : 'down' };
    onMove(first + position, first + target);
    setAnnouncement(`${upcoming[position].track.title} moved to position ${target + 1}`);
  };

  const handleKeyDown = (e) => {
    // Keeps the app's global shortcuts from firing while the panel has focus.
    if (e.key === ' ' || e.key.startsWith('Arrow')) e.stopPropagation();
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  const handleDragOver = (e, position) => {
    if (!e.dataTransfer.types.includes(DRAG_TYPE)) return;
    e.preventDefault();
    setDropIndex(position);
  };

  const handleDrop = (e, position) => {
    const data = e.dataTransfer.getData(DRAG_TYPE);
    setDropIndex(null);
    if (data === '') return;
    e.preventDefault();
    onMove(Number(data), first + position);
  };

  const start = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const end = Math.min(upcoming.length, Math.ceil((scrollTop + viewHeight) / ROW_HEIGHT) + OVERSCAN);

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="absolute inset-y-0 right-0 z-40 flex flex-col w-full sm:w-96 p-3 gap-3 bg-dark-900 border-l border-dark-700 rounded-l-2xl shadow-2xl focus:outline-none"
      aria-label="Queue"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">Queue</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onClear}
            disabled={upcoming.length === 0}
            className="px-3 py-1.5 rounded-xl text-xs text-accent transition-colors hover:bg-dark-700 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 disabled:pointer-events-none"
          >
            Clear queue
          </button>
          <button type="button" onClick={onClose} className={ICON_BUTTON} aria-label="Close queue" title="Close">
            <Icon d="M6 18L18 6M6 6l12 12" />
          </button>
        </div>
      </header>

      <section>
        <h3 className="mb-1 text-xs font-semibold uppercase text-gray-500">Now playing</h3>
        {current ? (
          <div className="flex items-center gap-3 p-3 rounded-xl bg-dark-700">
            <TrackText track={current} />
            <span className="text-xs text-gray-500 tabular-nums">{formatDuration(current.duration)}</span>
          </div>
        ) : (
          <p className="p-3 text-sm text-gray-500">Nothing is playing.</p>
        )}
      </section>

      <h3 className="text-xs font-semibold uppercase text-gray-500">Up next ({upcoming.length})</h3>
      {upcoming.length === 0 ? (
        <p className="p-3 text-sm text-gray-500">The queue is empty. Right-click a track to add it.</p>
      ) : (
        <div
          ref={listRef}
          onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
          className="flex-1 min-h-0 overflow-y-auto"
        >
          <ol className="relative" style={{ height: upcoming.length * ROW_HEIGHT }}>
            {upcoming.slice(start, end).map(({ track, key }, i) => {
              const position = start + i;
              return (
                <li
                  key={key}
                  data-position={position}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.setData(DRAG_TYPE, String(first + position));
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onDragOver={(e) => handleDragOver(e, position)}
                  onDrop={(e) => handleDrop(e, position)}
                  onDragEnd={() => setDropIndex(null)}
                  aria-setsize={upcoming.length}
                  aria-posinset={position + 1}
                  className={`absolute inset-x-0 flex items-center gap-1 px-2 rounded-xl cursor-grab transition-colors hover:bg-dark-700 ${
                    dropIndex === position ? 'ring-2 ring-inset ring-accent' : ''
                  }`}
                  style={{ top: position * ROW_HEIGHT, height: ROW_HEIGHT }}
                >
                  <TrackText track={track} />
                  <button
                    type="button"
                    data-direction="up"
                    onClick={() => step(position, -1)}
                    disabled={position === 0}
                    className={ICON_BUTTON}
                    aria-label={`Move ${track.title} up`}
                  >
                    <Icon d="M5 15l7-7 7 7" />
                  </button>
                  <button
                    type="button"
                    data-direction="down"
                    onClick={() => step(position, 1)}
                    disabled={position === upcoming.length - 1}
                    className={ICON_BUTTON}
                    aria-label={`Move ${track.title} down`}
                  >
                    <Icon d="M19 9l-7 7-7-7" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemove(first + position)}
                    className={ICON_BUTTON}
                    aria-label={`Remove ${track.title} from queue`}
                  >
                    <Icon d="M6 18L18 6M6 6l12 12" />
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      )}
      <p className="sr-only" aria-live="polite">{announcement}</p>
    </aside>
  );
}