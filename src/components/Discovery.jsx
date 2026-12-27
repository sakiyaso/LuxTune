import React, { useEffect, useRef, useState } from 'react';
import EmbeddedBrowser from './EmbeddedBrowser';

const YT_ID = 'youtube-music';
const BROWSER_ID = 'browser';
const SIGN_IN_TIMEOUT_MS = 60000;
const SIGN_IN_PATH = /signin|login/i;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;

const SERVICES = [
  {
    id: YT_ID,
    label: 'YouTube Music',
    domain: 'music.youtube.com',
    url: 'https://music.youtube.com/',
    partition: 'persist:youtube-music',
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    domain: 'soundcloud.com',
    url: 'https://soundcloud.com/',
    signInUrl: 'https://soundcloud.com/signin',
    partition: 'persist:soundcloud',
  },
  {
    id: 'spotify',
    label: 'Spotify',
    domain: 'open.spotify.com',
    url: 'https://open.spotify.com/',
    signInUrl: 'https://accounts.spotify.com/login?continue=https%3A%2F%2Fopen.spotify.com%2F',
    partition: 'persist:spotify',
  },
  {
    id: BROWSER_ID,
    label: 'LuxTune',
    domain: '',
    url: 'https://search.brave.com/',
    partition: 'persist:browser',
  },
];

// True when a navigation lands on the service itself, not on its sign-in pages.
function isServicePage(rawUrl, domain) {
  try {
    const url = new URL(rawUrl);
    const onService = url.hostname === domain || url.hostname.endsWith(`.${domain}`);
    return onService && !SIGN_IN_PATH.test(url.pathname);
  } catch {
    return false;
  }
}

// Returns the video ID of a YouTube Music watch page, or null for any other page.
function videoIdFromUrl(rawUrl) {
  try {
    const url = new URL(rawUrl);
    if (url.hostname !== 'music.youtube.com') return null;
    const videoId = url.searchParams.get('v');
    return videoId && VIDEO_ID_PATTERN.test(videoId) ? videoId : null;
  } catch {
    return null;
  }
}

export default function Discovery({ onVideoChange }) {
  const [serviceId, setServiceId] = useState(SERVICES[0].id);
  // Per service: 'prompt' (login button shown), 'signing-in', or 'done' (site visible).
  const [stages, setStages] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // YouTube Music sign-in through the main-process login window: 'idle' | 'loading' | 'signedIn'.
  const [ytLogin, setYtLogin] = useState('idle');
  const loginInFlight = useRef(false);
  const webviewRef = useRef(null);
  const activeServiceIdRef = useRef(serviceId);

  useEffect(() => {
    activeServiceIdRef.current = serviceId;
  }, [serviceId]);

  const service = SERVICES.find((item) => item.id === serviceId) || SERVICES[0];
  const stage = stages[service.id] || 'prompt';
  // YouTube Music and the Browser tab need no sign-in, so they have no sign-in overlay.
  const needsSignIn = service.id !== YT_ID && service.id !== BROWSER_ID;

  // Clears the reported track when this view closes, so the Download button never acts on a stale track.
  useEffect(() => () => {
    if (onVideoChange) onVideoChange(null);
  }, [onVideoChange]);

  useEffect(() => {
    const view = webviewRef.current;
    if (!view) return undefined;

    const handleStart = () => {
      setIsLoading(true);
      setLoadError('');
    };
    const handleStop = () => {
      setIsLoading(false);
    };
    const handleNavigate = (event) => {
      if (service.id === YT_ID) {
        if (onVideoChange) onVideoChange(videoIdFromUrl(event.url));
        return;
      }
      if (!isServicePage(event.url, service.domain)) return;
      setStages((prev) => (
        prev[service.id] === 'signing-in' ? { ...prev, [service.id]: 'done' } : prev
      ));
    };
    const handleFail = (event) => {
      // -3 is ERR_ABORTED, raised when a navigation is replaced. It is not a real failure.
      if (event.isMainFrame === false || event.errorCode === -3) return;
      setIsLoading(false);
      setLoadError(`Could not load ${service.label}. ${event.errorDescription || ''}`.trim());
    };

    view.addEventListener('did-start-loading', handleStart);
    view.addEventListener('did-stop-loading', handleStop);
    view.addEventListener('did-navigate', handleNavigate);
    view.addEventListener('did-navigate-in-page', handleNavigate);
    view.addEventListener('did-fail-load', handleFail);

    return () => {
      view.removeEventListener('did-start-loading', handleStart);
      view.removeEventListener('did-stop-loading', handleStop);
      view.removeEventListener('did-navigate', handleNavigate);
      view.removeEventListener('did-navigate-in-page', handleNavigate);
      view.removeEventListener('did-fail-load', handleFail);
    };
  }, [service.id, service.label, service.domain, onVideoChange]);

  // A sign-in that never reaches the service page times out and shows the retry button.
  useEffect(() => {
    if (stage !== 'signing-in') return undefined;
    const timer = setTimeout(() => {
      setIsLoading(false);
      setLoadError(`Sign-in to ${service.label} timed out. Try again.`);
    }, SIGN_IN_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [stage, attempt, service.label]);

  const handleServiceChange = (id) => {
    if (id === serviceId) return;
    // Leaving the page while signing in counts as cancelling that sign-in.
    setStages((prev) => (
      prev[serviceId] === 'signing-in' ? { ...prev, [serviceId]: 'prompt' } : prev
    ));
    if (onVideoChange) onVideoChange(null);
    setServiceId(id);
    setIsLoading(true);
    setLoadError('');
  };

  const handleReload = () => {
    setLoadError('');
    if (webviewRef.current) webviewRef.current.reload();
  };

  const handleSignIn = () => {
    if (!webviewRef.current || !service.signInUrl) return;
    setLoadError('');
    setIsLoading(true);
    setAttempt((n) => n + 1);
    setStages((prev) => ({ ...prev, [service.id]: 'signing-in' }));
    webviewRef.current.loadURL(service.signInUrl).catch(() => {});
  };

  // idle -> loading -> (signedIn | idle). A false result or a thrown error returns to idle.
  const handleYoutubeLogin = async () => {
    const login = window.electronAPI?.loginYtmusic;
    if (loginInFlight.current || !login) return;
    loginInFlight.current = true;
    setYtLogin('loading');

    let signedIn = false;
    try {
      signedIn = (await login()) === true;
    } catch {
      signedIn = false;
    } finally {
      loginInFlight.current = false;
    }

    if (!signedIn) {
      setYtLogin('idle');
      return;
    }
    setYtLogin('signedIn');
    // Reload so the embedded view picks up the new cookies. If another service is showing,
    // its YouTube Music view remounts with the cookies when the user switches back.
    if (activeServiceIdRef.current === YT_ID && webviewRef.current) {
      webviewRef.current.reload();
    }
  };

  const handleRetry = () => {
    if (needsSignIn) {
      handleSignIn();
    } else {
      handleReload();
    }
  };

  const actuallyLoading = needsSignIn && isLoading && stage === 'signing-in';
  const showOverlay = Boolean(loadError) || (needsSignIn && stage !== 'done');
  const showLoading = !loadError && actuallyLoading;
  const showRetryButton = Boolean(loadError) || (needsSignIn && !actuallyLoading);

  return (
    <div className="flex flex-col h-full">
      <header className="px-6 pt-3 pb-3 border-b border-gray-800 flex-shrink-0">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white leading-tight">Discovery</h2>
            <p className="text-xs text-gray-400 mt-0.5">
              Browse and play music. YouTube Music plays without signing in.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            {service.id === YT_ID && (
              <button
                type="button"
                onClick={handleYoutubeLogin}
                disabled={ytLogin !== 'idle'}
                aria-busy={ytLogin === 'loading'}
                className="px-3 py-1.5 bg-accent text-black rounded-lg text-xs font-medium hover:bg-accent-hover transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900"
              >
                {ytLogin === 'loading' ? 'Signing in...' : ytLogin === 'signedIn' ? 'Signed in' : 'Log in'}
              </button>
            )}
            <button
              type="button"
              onClick={handleReload}
              hidden={service.id === BROWSER_ID}
              className="px-3 py-1.5 bg-dark-700 text-gray-300 rounded-lg text-xs font-medium hover:bg-dark-800 hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Reload
            </button>
          </div>
        </div>

        <div role="tablist" aria-label="Music service" className="mt-2 flex gap-2">
          {SERVICES.map((item) => {
            const selected = serviceId === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => handleServiceChange(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition duration-150 ease-out hover:-translate-y-0.5 hover:scale-105 hover:shadow-lg active:translate-y-0 active:scale-100 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  selected
                    ? 'bg-accent text-black'
                    : 'bg-dark-700 text-gray-300 hover:text-white hover:bg-dark-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {service.id === BROWSER_ID ? (
        <EmbeddedBrowser />
      ) : (
      <div className="relative flex-1 min-h-0 bg-dark-900">
        {showOverlay && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-dark-900">
            {loadError && (
              <p className="max-w-md px-4 text-center text-sm text-red-300">{loadError}</p>
            )}
            {showLoading && (
              <p className="text-xs text-gray-500">Loading {service.label}...</p>
            )}
            {showRetryButton && (
              <button
                type="button"
                onClick={handleRetry}
                className="px-5 py-2 bg-accent text-black font-medium rounded-xl text-sm hover:bg-accent-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900"
              >
                {loadError ? 'Try again' : `Log in to ${service.label}`}
              </button>
            )}
          </div>
        )}

        <webview
          key={service.id}
          ref={webviewRef}
          partition={service.partition}
          src={service.url}
          allowpopups="true"
          className="absolute inset-0 w-full h-full"
        />
      </div>
      )}
    </div>
  );
}