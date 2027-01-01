import React, { useEffect, useState } from 'react';
import { THEMES, BRIGHTNESS_RANGE, CUSTOM_THEME_ID, GRADIENTS, NO_BACKGROUND_ID } from '../utils/settings';

const BACKGROUND_OPTIONS = [
  { id: NO_BACKGROUND_ID, label: 'None', css: null },
  ...Object.entries(GRADIENTS).map(([id, gradient]) => ({
    id,
    label: gradient.label,
    css: gradient.css,
  })),
];

const TABS = [
  { id: 'appearance', label: 'Appearance' },
  { id: 'sound', label: 'Sound' },
  { id: 'playback', label: 'Playback' },
  { id: 'updates', label: 'Updates' },
];

function AppearancePanel({ settings, onChange }) {
  const isCustom = settings.theme === CUSTOM_THEME_ID;
  const isLightTheme = Boolean(THEMES[settings.theme]?.light);
  return (
    <div className="space-y-6">
      <section>
        <h3 className="text-sm font-medium text-gray-300 mb-2">Color theme</h3>
        <div className="grid grid-cols-2 gap-2">
          {Object.entries(THEMES).map(([id, theme]) => {
            const selected = settings.theme === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onChange({ theme: id })}
                aria-pressed={selected}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border text-sm transition-colors ${
                  selected
                    ? 'border-accent text-white'
                    : 'border-gray-700 text-gray-400 hover:text-white hover:border-gray-600'
                }`}
              >
                <span
                  className="w-4 h-4 rounded-full flex-shrink-0 border border-gray-600"
                  style={{ backgroundColor: `rgb(${theme.colors.accent})` }}
                />
                {theme.label}
              </button>
            );
          })}
          <div
            className={`col-span-2 flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-sm transition-colors ${
              isCustom ? 'border-accent text-white' : 'border-gray-700 text-gray-400'
            }`}
          >
            <button
              type="button"
              onClick={() => onChange({ theme: CUSTOM_THEME_ID })}
              aria-pressed={isCustom}
              className="flex items-center gap-3 rounded-md hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <span
                className="w-4 h-4 rounded-full flex-shrink-0 border border-gray-600"
                style={{ backgroundColor: settings.customColor }}
              />
              Custom
            </button>
            <label className="flex items-center gap-2 text-xs text-gray-400">
              <span>{settings.customColor}</span>
              <input
                type="color"
                value={settings.customColor}
                onChange={(e) =>
                  onChange({ theme: CUSTOM_THEME_ID, customColor: e.target.value })
                }
                aria-label="Custom accent color"
                className="h-7 w-10 cursor-pointer rounded border border-gray-600 bg-transparent p-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              />
            </label>
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-sm font-medium text-gray-300 mb-2">Background gradient</h3>
        {isLightTheme && (
          <p className="text-xs text-gray-500 mb-2">Gradients are available only with dark themes.</p>
        )}
        <div className="grid grid-cols-3 gap-2">
          {BACKGROUND_OPTIONS.map((option) => {
            const selected = settings.background === option.id;
            return (
              <button
                key={option.id}
                type="button"
                disabled={isLightTheme}
                onClick={() => onChange({ background: option.id })}
                aria-pressed={selected}
                className={`flex flex-col gap-2 p-2 rounded-xl border text-xs transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  selected
                    ? 'border-accent text-white'
                    : 'border-gray-700 text-gray-400 hover:text-white hover:border-gray-600'
                }`}
              >
                <span
                  className="block h-8 w-full rounded-lg border border-gray-600 bg-dark-900"
                  style={option.css ? { backgroundImage: option.css } : undefined}
                />
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-2">
          <h3 className="text-sm font-medium text-gray-300">Brightness</h3>
          <span className="text-xs text-gray-500">{settings.brightness}%</span>
        </div>
        <input
          type="range"
          min={BRIGHTNESS_RANGE.min}
          max={BRIGHTNESS_RANGE.max}
          step={1}
          value={settings.brightness}
          onChange={(e) => onChange({ brightness: Number(e.target.value) })}
          className="w-full"
          aria-label="Brightness"
        />
      </section>
    </div>
  );
}

function SoundPanel({ settings, onChange }) {
  return (
    <section>
      <div className="flex items-center justify-between mb-2">
        <div>
          <h3 className="text-sm font-medium text-gray-300">Startup volume</h3>
          <p className="text-xs text-gray-500 mt-0.5">Volume the player uses when the app opens.</p>
        </div>
        <span className="text-xs text-gray-500">{settings.startupVolume}%</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={settings.startupVolume}
        onChange={(e) => onChange({ startupVolume: Number(e.target.value) })}
        className="w-full"
        aria-label="Startup volume"
      />
    </section>
  );
}

function PlaybackPanel() {
  const [enabled, setEnabled] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const value = await window.electronAPI?.getAdBlockEnabled?.();
        if (!cancelled && typeof value === 'boolean') setEnabled(value);
      } catch {
        // Keep the default when the bridge is unavailable.
      } finally {
        if (!cancelled) setLoaded(true);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleToggle = async () => {
    const next = !enabled;
    setSaving(true);
    setError('');
    try {
      await window.electronAPI.setAdBlockEnabled(next);
      setEnabled(next);
    } catch (err) {
      setError(err.message || 'Could not save the setting');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section>
      <div className="flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-medium text-gray-300">Block ads in YouTube Music</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Applies to the embedded player. Blocking pauses while you sign in.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Block ads in YouTube Music"
          onClick={handleToggle}
          disabled={!loaded || saving}
          className={`relative inline-flex h-6 w-11 flex-shrink-0 items-center rounded-full transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            enabled ? 'bg-accent' : 'bg-gray-700'
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${
              enabled ? 'translate-x-5' : 'translate-x-0.5'
            }`}
          />
        </button>
      </div>
      {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
    </section>
  );
}

function UpdatesPanel() {
  const [currentVersion, setCurrentVersion] = useState('');
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const loadVersion = async () => {
      try {
        const version = await window.electronAPI?.getAppVersion?.();
        if (!cancelled) setCurrentVersion(version || '');
      } catch {
        // The version stays blank when the bridge is unavailable.
      }
    };
    loadVersion();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCheck = async () => {
    setChecking(true);
    setResult(null);
    try {
      const info = await window.electronAPI.checkForUpdates();
      setResult(info);
    } catch (err) {
      setResult({ error: err.message || 'Update check failed' });
    } finally {
      setChecking(false);
    }
  };

  const renderResult = () => {
    if (!result) return null;
    if (result.error) {
      return (
        <div className="px-3 py-2 bg-red-900/30 border border-red-800 rounded-lg text-sm text-red-300">
          Could not check for updates: {result.error}
        </div>
      );
    }
    if (result.updateAvailable) {
      return (
        <div className="px-3 py-2 bg-green-900/30 border border-green-800 rounded-lg text-sm text-green-300 flex items-center justify-between gap-3">
          <span>Version {result.latestVersion} is available.</span>
          {result.url && (
            <button
              type="button"
              onClick={() => window.electronAPI.openExternal(result.url)}
              className="px-3 py-1.5 bg-accent text-black font-medium rounded-lg hover:bg-accent-hover transition-colors whitespace-nowrap"
            >
              View release
            </button>
          )}
        </div>
      );
    }
    return <p className="text-sm text-gray-400">You are up to date.</p>;
  };

  return (
    <div className="space-y-4">
      <div>
        <p className="text-sm text-gray-400">Installed version</p>
        <p className="text-white font-medium">{currentVersion || 'Unknown'}</p>
      </div>
      <button
        type="button"
        onClick={handleCheck}
        disabled={checking}
        className="px-4 py-2 bg-dark-700 border border-gray-700 rounded-lg text-sm text-gray-200 hover:text-white hover:border-gray-600 transition-colors disabled:opacity-50"
      >
        {checking ? 'Checking...' : 'Check for updates'}
      </button>
      {renderResult()}
    </div>
  );
}

export default function SettingsModal({ initialTab, settings, onChange, onClose }) {
  const [tab, setTab] = useState(initialTab || 'appearance');

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const handleBackdropDown = (e) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4"
      onMouseDown={handleBackdropDown}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="bg-dark-800 border border-gray-700 rounded-xl shadow-2xl w-full max-w-lg max-h-[80vh] flex flex-col"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800 flex-shrink-0">
          <h2 id="settings-title" className="text-base font-semibold text-white">
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-500 hover:text-white transition-colors"
            aria-label="Close settings"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div role="tablist" className="flex gap-1 px-5 border-b border-gray-800 flex-shrink-0">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(t.id)}
                className={`px-3 py-2.5 text-sm border-b-2 -mb-px transition-colors ${
                  active
                    ? 'border-accent text-white'
                    : 'border-transparent text-gray-400 hover:text-white'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="p-5 overflow-y-auto">
          {tab === 'appearance' && <AppearancePanel settings={settings} onChange={onChange} />}
          {tab === 'sound' && <SoundPanel settings={settings} onChange={onChange} />}
          {tab === 'playback' && <PlaybackPanel />}
          {tab === 'updates' && <UpdatesPanel />}
        </div>
      </div>
    </div>
  );
}