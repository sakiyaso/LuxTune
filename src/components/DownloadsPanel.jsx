import React, { useEffect, useRef } from 'react';

const BUTTON =
  'px-3 py-1.5 rounded-xl text-xs transition-colors hover:bg-dark-800 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-30 disabled:pointer-events-none';

const LABELS = {
  queued: 'Queued',
  downloading: 'Downloading',
  paused: 'Paused',
  done: 'Finished',
  failed: 'Failed',
  cancelled: 'Cancelled',
};

const FINISHED_STATES = ['done', 'failed', 'cancelled'];

export default function DownloadsPanel({ jobs, onClose }) {
  const panelRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    panelRef.current?.focus();
    return () => opener?.focus?.();
  }, []);

  const handleKeyDown = (e) => {
    // Keeps the app's global shortcuts from firing while the panel has focus.
    if (e.key === ' ' || e.key.startsWith('Arrow')) e.stopPropagation();
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  const api = window.electronAPI;

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="absolute inset-y-0 right-0 z-40 flex flex-col w-full sm:w-96 p-3 gap-3 bg-dark-900 border-l border-dark-700 rounded-l-2xl shadow-2xl focus:outline-none"
      aria-label="Downloads"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold text-white">Downloads</h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => api.clearDownloads()}
            disabled={!jobs.some((job) => FINISHED_STATES.includes(job.state))}
            className={`${BUTTON} text-accent`}
          >
            Clear finished
          </button>
          <button type="button" onClick={onClose} className={`${BUTTON} text-gray-400`}>
            Close
          </button>
        </div>
      </header>

      {jobs.length === 0 ? (
        <p className="p-3 text-sm text-gray-500">No downloads yet.</p>
      ) : (
        <ul className="flex flex-col flex-1 min-h-0 gap-2 overflow-y-auto">
          {[...jobs].reverse().map((job) => {
            const finished = FINISHED_STATES.includes(job.state);
            const percent = Math.round(job.percent);
            return (
              <li key={job.id} className="flex-shrink-0 p-3 rounded-xl bg-dark-700">
                <p className="text-sm text-white truncate" title={job.title}>{job.title}</p>
                <p className="mt-0.5 text-xs text-gray-400 tabular-nums">
                  {LABELS[job.state]}
                  {!finished && ` · ${percent}%`}
                  {job.eta && ` · ETA ${job.eta}`}
                </p>
                {!finished && (
                  <div
                    role="progressbar"
                    aria-label={`Progress of ${job.title}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    className="h-1.5 mt-2 overflow-hidden rounded-full bg-dark-900"
                  >
                    <div className="h-full bg-accent transition-all" style={{ width: `${percent}%` }} />
                  </div>
                )}
                {job.error && <p className="mt-1 text-xs text-red-300 break-words line-clamp-3">{job.error}</p>}
                {!finished && (
                  <div className="flex justify-end gap-1 mt-2">
                    <button
                      type="button"
                      onClick={() => (job.state === 'paused' ? api.resumeDownload(job.id) : api.pauseDownload(job.id))}
                      className={`${BUTTON} text-gray-200`}
                    >
                      {job.state === 'paused' ? 'Resume' : 'Pause'}
                    </button>
                    <button type="button" onClick={() => api.cancelDownload(job.id)} className={`${BUTTON} text-red-300`}>
                      Cancel
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}