import React from 'react';

export default function VolumeControl({ volume, onSetVolume, wrapperClassName = '', sliderClassName = '' }) {
  const percent = Math.round(volume * 100);

  const handleVolumeChange = (e) => {
    onSetVolume(parseFloat(e.target.value) / 100);
  };

  return (
    <div className={`flex items-center gap-2 ${wrapperClassName}`}>
      <button
        type="button"
        onClick={() => onSetVolume(volume > 0 ? 0 : 0.7)}
        className="text-gray-400 hover:text-white transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        aria-label={volume > 0 ? 'Mute' : 'Unmute'}
      >
        {volume === 0 ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2" />
          </svg>
        ) : volume < 0.5 ? (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072" />
          </svg>
        ) : (
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728" />
          </svg>
        )}
      </button>
      <input
        type="range"
        min="0"
        max="100"
        value={percent}
        onChange={handleVolumeChange}
        className={`h-1 accent-accent ${sliderClassName}`}
        style={{
          background: `linear-gradient(to right, #1DB954 ${percent}%, #3a3a3a ${percent}%)`,
        }}
        aria-label="Volume"
      />
    </div>
  );
}