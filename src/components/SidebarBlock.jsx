import React from 'react';

const ARROW_UP = 'M5 15l7-7 7 7';
const ARROW_DOWN = 'M19 9l-7 7-7-7';
const EYE =
  'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z';
const EYE_OFF =
  'M3 3l18 18M10.584 10.587a2 2 0 002.829 2.829M9.363 5.365A9.466 9.466 0 0112 5c4.478 0 8.268 2.943 9.542 7a9.97 9.97 0 01-1.563 3.029m-5.858.908a3 3 0 01-4.243-4.243M6.228 6.228A9.965 9.965 0 002.458 12c1.274 4.057 5.064 7 9.542 7a9.96 9.96 0 004.29-.95';

const BUTTON_CLASS =
  'p-1 rounded-md text-gray-400 hover:text-white hover:bg-dark-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 disabled:pointer-events-none';

function IconButton({ label, path, disabled = false, onClick }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={BUTTON_CLASS}>
      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={path} />
      </svg>
    </button>
  );
}

export default function SidebarBlock({
  id,
  label,
  position,
  total,
  editing,
  hidden,
  onMove,
  onToggleHidden,
  children,
}) {
  // Hidden blocks are removed from the sidebar. In edit mode they stay visible and dimmed,
  // so they can be shown again.
  if (hidden && !editing) return null;

  return (
    <div
      data-sidebar-block={id}
      style={{ order: position }}
      className={editing ? 'mx-2 my-1 p-1 rounded-xl ring-1 ring-accent/50 bg-dark-900/40' : ''}
    >
      {editing && (
        <div className="flex items-center justify-between gap-2 px-2 pt-1">
          <span className="text-xs text-gray-400 truncate">
            {label}
            {hidden ? ' (hidden)' : ''}
          </span>
          <div className="flex items-center gap-1">
            <IconButton
              label={`Move ${label} up`}
              path={ARROW_UP}
              disabled={position === 0}
              onClick={() => onMove(-1)}
            />
            <IconButton
              label={`Move ${label} down`}
              path={ARROW_DOWN}
              disabled={position === total - 1}
              onClick={() => onMove(1)}
            />
            <IconButton
              label={hidden ? `Show ${label}` : `Hide ${label}`}
              path={hidden ? EYE_OFF : EYE}
              onClick={onToggleHidden}
            />
          </div>
        </div>
      )}
      <div className={editing && hidden ? 'opacity-40' : undefined}>{children}</div>
    </div>
  );
}