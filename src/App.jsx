import React, { useState, useEffect, useCallback, useRef, useMemo, memo } from 'react';
import Sidebar from './components/Sidebar';
import Library from './components/Library';
import Player from './components/Player';
import NowPlaying from './components/NowPlaying';
import Downloader from './components/Downloader';
import Discovery from './components/Discovery';
import FolderManager from './components/FolderManager';
import DownloadToast from './components/DownloadToast';
import SettingsModal from './components/SettingsModal';
import { loadSettings, saveSettings, applySettings } from './utils/settings';
import useAudioPlayer from './hooks/useAudioPlayer';
import useLibrary from './hooks/useLibrary';
import usePlayTracking from './hooks/usePlayTracking';

// Playback time re-renders App several times a second. These skip that unless their props change.
const MemoSidebar = memo(Sidebar);
const MemoLibrary = memo(Library);
const MemoDiscovery = memo(Discovery);

export default function App() {
  const lib = useLibrary();
  const player = useAudioPlayer();
  usePlayTracking(player);
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  const [showDownloader, setShowDownloader] = useState(false);
  const [showFolderManager, setShowFolderManager] = useState(false);
  const [showDiscovery, setShowDiscovery] = useState(false);
  const [ytVideoId, setYtVideoId] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settings, setSettings] = useState(loadSettings);
  const [settingsTab, setSettingsTab] = useState(null);
  const searchRef = useRef(null);

  const tracks = useMemo(() => lib.getFilteredTracks(), [lib.getFilteredTracks]);
  const folders = useMemo(() => lib.library.folders || [], [lib.library.folders]);

  const trackCounts = useMemo(() => {
    const counts = {};
    folders.forEach((f) => {
      counts[f.id] = lib.library.tracks.filter(
        (t) => t.folders && t.folders.includes(f.id)
      ).length;
    });
    return counts;
  }, [folders, lib.library.tracks]);

  const handleSelectFolder = useCallback(
    (id) => {
      setShowDiscovery(false);
      lib.setActiveFolder(id);
    },
    [lib.setActiveFolder]
  );

  const handleSelectDirPath = useCallback(
    (dirPath) => {
      setShowDiscovery(false);
      lib.setActiveDirPath(dirPath);
    },
    [lib.setActiveDirPath]
  );

  const openDiscovery = useCallback(() => setShowDiscovery(true), []);
  const openDownloader = useCallback(() => setShowDownloader(true), []);

  const activeFolderName = lib.activeDirPath !== null
    ? (lib.activeDirPath === '.' ? 'Root' : lib.activeDirPath.split('/').pop())
    : lib.activeFolder
      ? (lib.library.folders.find((f) => f.id === lib.activeFolder)?.name || 'Folder')
      : 'All Music';

  const handlePlayTrack = useCallback(
    (track) => {
      player.setQueueAndPlay(tracks, track);
    },
    [tracks, player.setQueueAndPlay]
  );

  const handleDownloadComplete = useCallback(
    (result) => {
      if (result.library) {
        lib.loadLibrary();
      }
    },
    [lib.loadLibrary]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Ignore if user is typing in an input
      const tag = e.target.tagName.toLowerCase();
      const isInput = tag === 'input' || tag === 'textarea' || e.target.isContentEditable;

      if (e.key === ' ' && !isInput) {
        e.preventDefault();
        player.togglePlay();
      } else if (e.key === 'ArrowRight' && !isInput) {
        e.preventDefault();
        player.next();
      } else if (e.key === 'ArrowLeft' && !isInput) {
        e.preventDefault();
        player.prev();
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
        e.preventDefault();
        if (searchRef.current) searchRef.current.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [player.togglePlay, player.next, player.prev]);

  useEffect(() => {
    applySettings(settings);
    saveSettings(settings);
  }, [settings]);

  const handleSettingsChange = useCallback((patch) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  // The startup volume applies once, when the app launches.
  useEffect(() => {
    player.setVolume(settings.startupVolume / 100);
  }, []);

  useEffect(() => {
    window.electronAPI?.onOpenSettings?.((tab) => setSettingsTab(tab));
  }, []);

  // Responsive sidebar
  useEffect(() => {
    const handleResize = () => {
      setSidebarCollapsed(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <div className="app-root flex flex-col h-screen bg-dark-900 text-white">
      <div className="flex flex-1 overflow-hidden">
        <MemoSidebar
          folders={folders}
          activeFolder={lib.activeFolder}
          onSelectFolder={handleSelectFolder}
          onAddFolder={lib.createFolder}
          onRenameFolder={lib.renameFolder}
          onDeleteFolder={lib.deleteFolder}
          onAddTrackToFolder={lib.addTrackToFolder}
          trackCounts={trackCounts}
          totalTracks={lib.library.tracks.length}
          collapsed={sidebarCollapsed}
          tracks={lib.library.tracks}
          activeDirPath={lib.activeDirPath}
          onSelectDirPath={handleSelectDirPath}
          discoveryActive={showDiscovery}
          onOpenDiscovery={openDiscovery}
          volume={player.volume}
          onSetVolume={player.setVolume}
        />

        <main className="app-main flex-1 overflow-hidden bg-dark-900">
          {showDiscovery ? (
            <MemoDiscovery onVideoChange={setYtVideoId} />
          ) : (
            <MemoLibrary
              tracks={tracks}
              currentTrack={player.currentTrack}
              onPlayTrack={handlePlayTrack}
              folders={folders}
              onAddTrackToFolder={lib.addTrackToFolder}
              onRescan={lib.rescan}
              isScanning={lib.isScanning}
              onOpenDownloader={openDownloader}
              searchRef={searchRef}
              activeFolder={lib.activeFolder}
              folderName={activeFolderName}
              allTracks={lib.library.tracks}
              activeDirPath={lib.activeDirPath}
              onSelectDirPath={lib.setActiveDirPath}
            />
          )}
        </main>
      </div>

      <Player
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        currentTime={player.currentTime}
        duration={player.duration}
        volume={player.volume}
        isShuffle={player.isShuffle}
        repeatMode={player.repeatMode}
        onTogglePlay={player.togglePlay}
        onNext={player.next}
        onPrev={player.prev}
        onSeek={player.seek}
        onSetVolume={player.setVolume}
        onToggleShuffle={player.toggleShuffle}
        onCycleRepeat={player.cycleRepeat}
        onShowNowPlaying={() => setShowNowPlaying(true)}
        compact={showDiscovery}
        showDownload={showDiscovery}
        downloadVideoId={ytVideoId}
      />

      {showNowPlaying && (
        <NowPlaying
          track={player.currentTrack}
          currentTime={player.currentTime}
          duration={player.duration}
          onClose={() => setShowNowPlaying(false)}
        />
      )}

      {showDownloader && (
        <Downloader
          onClose={() => setShowDownloader(false)}
          onDownloadComplete={handleDownloadComplete}
          defaultDir={lib.library.musicRoot || ''}
        />
      )}

      <DownloadToast />

      {settingsTab !== null && (
        <SettingsModal
          initialTab={settingsTab}
          settings={settings}
          onChange={handleSettingsChange}
          onClose={() => setSettingsTab(null)}
        />
      )}

      {showFolderManager && (
        <FolderManager
          folders={lib.library.folders || []}
          onRename={lib.renameFolder}
          onDelete={lib.deleteFolder}
          onClose={() => setShowFolderManager(false)}
        />
      )}
    </div>
  );
}