import { useEffect, useRef } from 'react';
import { recordPlayed, incrementPlayCount } from '../utils/libraryStore';

const COUNT_AFTER_SECONDS = 30;

export default function usePlayTracking({ currentTrack, isPlaying, currentTime, duration }) {
  const sessionRef = useRef({ id: null, listened: 0, lastTime: 0, counted: false });
  const trackId = currentTrack?.id ?? null;

  useEffect(() => {
    if (trackId && isPlaying) recordPlayed(trackId);
  }, [trackId, isPlaying]);

  useEffect(() => {
    const session = sessionRef.current;
    if (session.id !== trackId) {
      sessionRef.current = { id: trackId, listened: 0, lastTime: currentTime, counted: false };
      return;
    }
    if (!trackId) return;

    const restarted = currentTime < 1 && duration > 0 && session.lastTime > duration - 1;
    if (restarted) {
      session.listened = 0;
      session.counted = false;
    }

    // Large jumps are seeks and do not count as listening time.
    const delta = currentTime - session.lastTime;
    if (delta > 0 && delta < 1.5) session.listened += delta;
    session.lastTime = currentTime;

    const reachedEnd = duration > 0 && currentTime >= duration - 0.5;
    if (!session.counted && session.listened > 0 && (session.listened >= COUNT_AFTER_SECONDS || reachedEnd)) {
      session.counted = true;
      incrementPlayCount(trackId);
    }
  }, [trackId, currentTime, duration]);
}