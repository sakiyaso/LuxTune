import React, { useEffect, useRef, useState } from 'react';

// Downloads the YouTube Music track with the given video ID through the main process.
export default function DownloadButton({ videoId }) {
  const [status, setStatus] = useState('idle'); // idle | downloading | done | error
  const [percent, setPercent] = useState(0);
  const [message, setMessage] = useState('');
  const activeIdRef = useRef(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const api = window.electronAPI;
    if (!api || typeof api.onYtmusicDownloadProgress !== 'function') return undefined;

    const unsubscribe = api.onYtmusicDownloadProgress((data) => {
      if (!data || data.videoId !== activeIdRef.current || typeof data.percent !== 'number') return;
      setPercent(Math.round(data.percent));
    });

    return () => {
      mountedRef.current = false;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const handleClick = async () => {
    const api = window.electronAPI;
    if (!videoId || status === 'downloading') return;
    if (!api || typeof api.downloadYtmusic !== 'function') {
      setStatus('error');
      setMessage('Downloads are not available in this build.');
      return;
    }

    activeIdRef.current = videoId;
    setStatus('downloading');
    setPercent(0);
    setMessage('');
    try {
      const result = await api.downloadYtmusic(videoId);
      if (!mountedRef.current) return;
      if (result && result.ok) {
        setStatus('done');
        setMessage(result.filePath ? `Saved to ${result.filePath}` : 'Saved.');
      } else {
        setStatus('error');
        setMessage((result && result.error) || 'Download failed.');
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setStatus('error');
      setMessage(err && err.message ? err.message : 'Download failed.');
    } finally {
      activeIdRef.current = null;
    }
  };

  let label = 'Download';
  if (status === 'downloading') label = `${percent}%`;
  if (status === 'done') label = 'Saved';
  if (status === 'error') label = 'Failed';

  const disabled = !videoId || status === 'downloading';
  const title = !videoId
    ? 'Play a track in YouTube Music first'
    : message || 'Download the current track to your Music folder';

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled}
      title={title}
      aria-label={title}
      className="flex-shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium bg-dark-700 text-gray-300 hover:bg-dark-800 hover:text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {label}
    </button>
  );
}