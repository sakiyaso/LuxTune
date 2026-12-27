import React, { useCallback, useEffect, useRef, useState } from 'react';

const BRAND = 'LuxTune';
const PARTITION = 'persist:browser';
const SEARCH_URL = 'https://www.bing.com/search?q=';
const DOMAIN_PATTERN = /^[\w-]+(\.[\w-]+)+(:\d+)?([/?#]\S*)?$/;
const ERR_ABORTED = -3;
let tabCounter = 0;

// A blank tab (no startUrl) shows the LuxTune start page instead of a webview.
function createTab(startUrl = null) {
  tabCounter += 1;
  return {
    id: tabCounter,
    startUrl,
    url: startUrl || '',
    blank: !startUrl,
    title: '',
    loading: Boolean(startUrl),
    error: '',
    canGoBack: false,
    canGoForward: false,
  };
}

// Turns typed text into a URL. Web addresses load directly, anything else becomes a search.
function resolveInput(raw) {
  const text = raw.trim();
  if (!text) return null;
  if (/^https?:\/\//i.test(text)) return text;
  if (DOMAIN_PATTERN.test(text)) return `https://${text}`;
  return `${SEARCH_URL}${encodeURIComponent(text)}`;
}

function tabTitle(tab) {
  if (tab.blank) return 'New Tab';
  if (tab.title) return tab.title;
  try {
    return new URL(tab.url).hostname || 'New Tab';
  } catch {
    return 'New Tab';
  }
}

function ToolbarButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-base text-gray-300 transition-colors hover:bg-dark-800 hover:text-white disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      {children}
    </button>
  );
}

// One webview per open page. Inactive pages stay mounted and are hidden, so their state is kept.
function WebviewPane({ tab, active, onUpdate, registerView }) {
  const viewRef = useRef(null);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return undefined;

    let ready = false;

    const syncHistory = () => {
      if (!ready) return;
      try {
        onUpdate(tab.id, { canGoBack: view.canGoBack(), canGoForward: view.canGoForward() });
      } catch {
        // The view is detaching. The next event syncs again.
      }
    };

    const handleNavigate = (event) => {
      if (event.isMainFrame === false || !event.url) return;
      onUpdate(tab.id, { url: event.url, error: '' });
      syncHistory();
    };

    const handlers = {
      'dom-ready': () => {
        ready = true;
        syncHistory();
      },
      'did-start-loading': () => onUpdate(tab.id, { loading: true, error: '' }),
      'did-stop-loading': () => {
        onUpdate(tab.id, { loading: false });
        syncHistory();
      },
      'page-title-updated': (event) => onUpdate(tab.id, { title: event.title || '' }),
      'did-navigate': handleNavigate,
      'did-navigate-in-page': handleNavigate,
      'did-fail-load': (event) => {
        if (event.isMainFrame === false || event.errorCode === ERR_ABORTED) return;
        const page = event.validatedURL || 'this page';
        onUpdate(tab.id, {
          loading: false,
          error: `Could not load ${page}. ${event.errorDescription || ''}`.trim(),
        });
      },
    };

    Object.entries(handlers).forEach(([name, handler]) => view.addEventListener(name, handler));
    registerView(tab.id, { el: view, isReady: () => ready });

    return () => {
      Object.entries(handlers).forEach(([name, handler]) => view.removeEventListener(name, handler));
      registerView(tab.id, null);
    };
  }, [tab.id, onUpdate, registerView]);

  return (
    <webview
      ref={viewRef}
      partition={PARTITION}
      src={tab.startUrl}
      allowpopups="true"
      className={`absolute inset-0 h-full w-full ${active ? '' : 'hidden'}`}
    />
  );
}

const BACKGROUND_STORAGE_KEY = 'luxtune.browserBackground';

const GRADIENTS = [
  { id: 'sunset', label: 'Sunset', css: 'linear-gradient(135deg, #f97316 0%, #db2777 100%)' },
  { id: 'ocean', label: 'Ocean', css: 'linear-gradient(135deg, #0ea5e9 0%, #1e3a8a 100%)' },
  { id: 'aurora', label: 'Aurora', css: 'linear-gradient(135deg, #22c55e 0%, #06b6d4 50%, #6d28d9 100%)' },
  { id: 'midnight', label: 'Midnight', css: 'linear-gradient(135deg, #0f172a 0%, #4c1d95 100%)' },
  { id: 'ember', label: 'Ember', css: 'linear-gradient(135deg, #7f1d1d 0%, #f59e0b 100%)' },
  { id: 'rose', label: 'Rose', css: 'linear-gradient(135deg, #fb7185 0%, #7e22ce 100%)' },
];

// The start page background is stored as { enabled, kind, file, gradient }.
// Older saves hold only { enabled, file }, which still loads as an image background.
// Unreadable or missing data means no background.
function loadBackground() {
  const fallback = { enabled: false, kind: 'image', file: '', gradient: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(BACKGROUND_STORAGE_KEY));
    if (saved && typeof saved === 'object') {
      return {
        enabled: Boolean(saved.enabled),
        kind: saved.kind === 'gradient' ? 'gradient' : 'image',
        file: typeof saved.file === 'string' ? saved.file : '',
        gradient: GRADIENTS.some((item) => item.id === saved.gradient) ? saved.gradient : '',
      };
    }
  } catch {
    // Storage is unavailable or holds invalid data. Fall through to the default.
  }
  return fallback;
}

// Returns the CSS image layer for the chosen background, or null when none applies.
function backgroundLayer(background) {
  if (!background.enabled) return null;
  if (background.kind === 'gradient') {
    const gradient = GRADIENTS.find((item) => item.id === background.gradient);
    return gradient ? gradient.css : null;
  }
  return background.file ? `url("${mediaUrl(background.file)}")` : null;
}

function saveBackground(background) {
  try {
    localStorage.setItem(BACKGROUND_STORAGE_KEY, JSON.stringify(background));
  } catch {
    // Storage is full or unavailable. The choice still applies until the app closes.
  }
}

// Images live in the project media/ folder, which the build copies to dist/media.
function mediaUrl(file) {
  return `media/${encodeURIComponent(file)}`;
}

function optionClass(selected) {
  return `w-full rounded-lg px-3 py-2 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
    selected ? 'bg-accent font-medium text-black' : 'text-gray-200 hover:bg-dark-700 hover:text-white'
  }`;
}

// The start page: LuxTune name in large type above a centered search bar, over an optional background image.
function NewTabPage({ onSearch }) {
  const [query, setQuery] = useState('');
  const [background, setBackground] = useState(loadBackground);
  const [menuOpen, setMenuOpen] = useState(false);
  const [images, setImages] = useState([]);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    const target = resolveInput(query);
    if (target) onSearch(target);
  };

  const updateBackground = (next) => {
    setBackground(next);
    saveBackground(next);
  };

  useEffect(() => {
    const api = window.electronAPI;
    if (!api || typeof api.listMediaImages !== 'function') return undefined;
    let cancelled = false;
    api
      .listMediaImages()
      .then((files) => {
        if (!cancelled && Array.isArray(files)) setImages(files);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const handlePointerDown = (event) => {
      const insideMenu = menuRef.current && menuRef.current.contains(event.target);
      const onButton = buttonRef.current && buttonRef.current.contains(event.target);
      if (!insideMenu && !onButton) setMenuOpen(false);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        if (buttonRef.current) buttonRef.current.focus();
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const layer = backgroundLayer(background);
  const pageStyle = layer
    ? { backgroundImage: `linear-gradient(rgba(0, 0, 0, 0.55), rgba(0, 0, 0, 0.8)), ${layer}` }
    : undefined;

  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-8 overflow-auto bg-dark-900 bg-cover bg-center px-6 py-10"
      style={pageStyle}
    >
      <div className="absolute right-4 top-4 z-10">
        <button
          ref={buttonRef}
          type="button"
          aria-haspopup="dialog"
          aria-expanded={menuOpen}
          aria-controls="start-background-menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="flex h-9 items-center rounded-full bg-dark-800/90 px-4 text-sm font-medium text-gray-200 shadow-lg transition duration-150 ease-out hover:-translate-y-0.5 hover:scale-105 hover:bg-dark-700 hover:text-white hover:shadow-xl active:translate-y-0 active:scale-100 motion-reduce:transform-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          Wallpaper
        </button>
      {menuOpen && (
        <div
          ref={menuRef}
          id="start-background-menu"
          role="dialog"
          aria-label="Start page wallpaper"
          className="absolute right-0 top-full z-10 mt-2 max-h-[70vh] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl bg-dark-800 p-3 shadow-2xl"
        >
          <p className="px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Start page background
          </p>
          <button
            type="button"
            aria-pressed={!background.enabled}
            onClick={() => updateBackground({ ...background, enabled: false })}
            className={optionClass(!background.enabled)}
          >
            No background
          </button>
          <p className="mt-3 px-1 pb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">
            Gradients
          </p>
          <ul className="grid grid-cols-3 gap-2">
            {GRADIENTS.map((gradient) => {
              const selected =
                background.enabled && background.kind === 'gradient' && background.gradient === gradient.id;
              return (
                <li key={gradient.id}>
                  <button
                    type="button"
                    aria-label={gradient.label}
                    aria-pressed={selected}
                    onClick={() =>
                      updateBackground({ ...background, enabled: true, kind: 'gradient', gradient: gradient.id })
                    }
                    className={`flex w-full flex-col rounded-lg p-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      selected ? 'bg-dark-700 ring-2 ring-accent' : 'hover:bg-dark-700'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="block h-10 w-full rounded-md"
                      style={{ backgroundImage: gradient.css }}
                    />
                    <span className="mt-1 block w-full truncate text-xs text-gray-300">{gradient.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {images.length > 0 && (
            <ul className="mt-2 grid max-h-72 grid-cols-2 gap-2 overflow-y-auto">
              {images.map((file) => {
                const selected = background.enabled && background.kind === 'image' && background.file === file;
                return (
                  <li key={file}>
                    <button
                      type="button"
                      aria-pressed={selected}
                      onClick={() => updateBackground({ ...background, enabled: true, kind: 'image', file })}
                      className={`flex w-full flex-col rounded-lg p-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                        selected ? 'bg-dark-700 ring-2 ring-accent' : 'hover:bg-dark-700'
                      }`}
                    >
                      <img
                        src={mediaUrl(file)}
                        alt=""
                        loading="lazy"
                        className="h-16 w-full rounded-md object-cover"
                      />
                      <span className="mt-1 block w-full truncate text-xs text-gray-300">{file}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {images.length === 0 && (
            <p className="mt-2 px-1 text-xs text-gray-400">
              No images in the media folder. Add .jpg, .png, .webp or .gif files there, then restart LuxTune.
            </p>
          )}
        </div>
      )}
      </div>
      <h1 className="text-center text-5xl font-bold tracking-tight text-white sm:text-7xl">
        <span className="text-accent">{BRAND}</span> browser
      </h1>
      <form onSubmit={handleSubmit} className="flex w-full max-w-2xl items-center gap-2">
        <input
          type="text"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
          spellCheck={false}
          autoComplete="off"
          placeholder="Search the web or enter an address"
          aria-label="Search the web"
          className="h-12 min-w-0 flex-1 rounded-full bg-dark-800/90 px-5 text-base text-white placeholder-gray-500 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <button
          type="submit"
          className="h-12 flex-shrink-0 rounded-full bg-accent px-6 text-sm font-medium text-black transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-dark-900"
        >
          Search
        </button>
      </form>
    </div>
  );
}

export default function EmbeddedBrowser() {
  const [tabs, setTabs] = useState(() => [createTab()]);
  const [activeId, setActiveId] = useState(null);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const views = useRef(new Map());
  const inputRef = useRef(null);

  const activeTab = tabs.find((tab) => tab.id === activeId) || tabs[0];

  const updateTab = useCallback((id, patch) => {
    setTabs((prev) => prev.map((tab) => (tab.id === id ? { ...tab, ...patch } : tab)));
  }, []);

  const registerView = useCallback((id, entry) => {
    if (entry) views.current.set(id, entry);
    else views.current.delete(id);
  }, []);

  const withReadyView = (fn) => {
    const entry = views.current.get(activeTab.id);
    if (entry && entry.isReady()) fn(entry.el);
  };

  const navigate = (target) => {
    if (activeTab.blank) {
      updateTab(activeTab.id, {
        startUrl: target,
        url: target,
        blank: false,
        loading: true,
        error: '',
      });
      setEditing(false);
      return;
    }
    const entry = views.current.get(activeTab.id);
    if (!entry) return;
    updateTab(activeTab.id, { error: '' });
    if (entry.isReady()) {
      entry.el.loadURL(target).catch(() => {});
    } else {
      entry.el.setAttribute('src', target);
    }
  };

  // Jumps to an open start page tab if one exists, otherwise opens a new one.
  const openStartPage = () => {
    const existing = tabs.find((tab) => tab.blank);
    if (existing) selectTab(existing.id);
    else newTab();
  };

  const newTab = () => {
    const tab = createTab();
    setTabs((prev) => [...prev, tab]);
    setActiveId(tab.id);
    setEditing(false);
  };

  const selectTab = (id) => {
    setActiveId(id);
    setEditing(false);
  };

  const closeTab = (id) => {
    if (tabs.length === 1) {
      const tab = createTab();
      setTabs([tab]);
      setActiveId(tab.id);
      setEditing(false);
      return;
    }
    const index = tabs.findIndex((tab) => tab.id === id);
    const remaining = tabs.filter((tab) => tab.id !== id);
    setTabs(remaining);
    if (id === activeTab.id) {
      setActiveId(remaining[Math.max(0, index - 1)].id);
      setEditing(false);
    }
  };

  const goBack = () => withReadyView((view) => {
    if (activeTab.canGoBack) view.goBack();
  });
  const goForward = () => withReadyView((view) => {
    if (activeTab.canGoForward) view.goForward();
  });
  const reloadOrStop = () => withReadyView((view) => {
    if (activeTab.loading) view.stop();
    else view.reload();
  });
  const goHome = () => {
    updateTab(activeTab.id, {
      startUrl: null,
      url: '',
      blank: true,
      title: '',
      loading: false,
      error: '',
      canGoBack: false,
      canGoForward: false,
    });
    setEditing(false);
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const target = resolveInput(editing ? draft : activeTab.url);
    setEditing(false);
    if (inputRef.current) inputRef.current.blur();
    if (target) navigate(target);
  };

  useEffect(() => {
    const handleKey = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const key = event.key.toLowerCase();
      if (key === 't') {
        event.preventDefault();
        newTab();
      } else if (key === 'w') {
        event.preventDefault();
        closeTab(activeTab.id);
      } else if (key === 'l') {
        event.preventDefault();
        if (inputRef.current) {
          inputRef.current.focus();
          inputRef.current.select();
        }
      } else if (key === 'r') {
        event.preventDefault();
        reloadOrStop();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-dark-900">
      <div className="flex flex-shrink-0 items-end gap-1 overflow-x-auto bg-dark-900 px-2 pt-2">
        <button
          type="button"
          onClick={openStartPage}
          title="Start page"
          className="mb-1.5 mr-2 flex-shrink-0 rounded-md px-1 text-xs font-semibold tracking-wide text-accent transition-colors hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {BRAND}
        </button>
        {tabs.map((tab) => {
          const active = tab.id === activeTab.id;
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={active}
              tabIndex={0}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  selectTab(tab.id);
                }
              }}
              className={`group flex h-9 min-w-[9rem] max-w-[14rem] flex-1 cursor-pointer items-center gap-2 rounded-t-xl px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active
                  ? 'bg-dark-700 text-white'
                  : 'bg-dark-800 text-gray-400 hover:bg-dark-700 hover:text-gray-200'
              }`}
            >
              {tab.loading && (
                <span aria-hidden="true" className="h-2 w-2 flex-shrink-0 animate-pulse rounded-full bg-accent" />
              )}
              <span className="min-w-0 flex-1 truncate">{tabTitle(tab)}</span>
              <button
                type="button"
                aria-label="Close tab"
                onClick={(event) => {
                  event.stopPropagation();
                  closeTab(tab.id);
                }}
                className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full text-gray-400 hover:bg-dark-900 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                ×
              </button>
            </div>
          );
        })}
        <button
          type="button"
          aria-label="New tab"
          title="New tab (Ctrl+T)"
          onClick={newTab}
          className="mb-1 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-lg text-gray-400 transition-colors hover:bg-dark-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          +
        </button>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-shrink-0 items-center gap-1 bg-dark-700 px-2 py-1.5">
        <ToolbarButton label="Back" onClick={goBack} disabled={!activeTab.canGoBack}>
          ←
        </ToolbarButton>
        <ToolbarButton label="Forward" onClick={goForward} disabled={!activeTab.canGoForward}>
          →
        </ToolbarButton>
        <ToolbarButton label={activeTab.loading ? 'Stop' : 'Reload'} onClick={reloadOrStop}>
          {activeTab.loading ? '✕' : '↻'}
        </ToolbarButton>
        <ToolbarButton label="Home" onClick={goHome}>
          ⌂
        </ToolbarButton>
        <input
          ref={inputRef}
          type="text"
          value={editing ? draft : activeTab.url}
          onChange={(event) => {
            setDraft(event.target.value);
            setEditing(true);
          }}
          onFocus={(event) => {
            setDraft(activeTab.url);
            setEditing(true);
            event.target.select();
          }}
          onBlur={() => setEditing(false)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              setEditing(false);
              event.target.blur();
            }
          }}
          spellCheck={false}
          autoComplete="off"
          placeholder="Search or enter an address"
          aria-label="Address bar"
          className="mx-2 h-8 min-w-0 flex-1 rounded-full bg-dark-900 px-4 text-sm text-white placeholder-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
      </form>

      {activeTab.error && (
        <p role="alert" className="flex-shrink-0 bg-dark-800 px-4 py-2 text-xs text-red-300">
          {activeTab.error}
        </p>
      )}

      <div className="relative min-h-0 flex-1 bg-dark-900">
        {activeTab.blank && <NewTabPage onSearch={navigate} />}
        {tabs
          .filter((tab) => !tab.blank)
          .map((tab) => (
            <WebviewPane
              key={tab.id}
              tab={tab}
              active={tab.id === activeTab.id}
              onUpdate={updateTab}
              registerView={registerView}
            />
          ))}
      </div>
    </div>
  );
}