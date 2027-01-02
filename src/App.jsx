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
import LibraryViews from './components/LibraryViews';
import { loadSettings, saveSettings, applySettings } from './utils/settings';
import useAudioPlayer from './hooks/useAudioPlayer';
import useLibrary from './hooks/useLibrary';
import usePlayTracking from './hooks/usePlayTracking';
import QueuePanel from './components/QueuePanel';
import DownloadsPanel from './components/DownloadsPanel';
import useDownloads from './hooks/useDownloads';
import { QueueActionsContext } from './utils/queueActions';

// Playback time re-renders App several times a second. These skip that unless their props change.
const MemoSidebar = memo(Sidebar);
const MemoLibrary = memo(Library);
const MemoDiscovery = memo(Discovery);
const MemoLibraryViews = memo(LibraryViews);

export default function App() {
  const lib = useLibrary();
  const player = useAudioPlayer();
  usePlayTracking(player);
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  const [sidePanel, setSidePanel] = useState(null);
  const showQueue = sidePanel === 'queue';
  const showDownloads = sidePanel === 'downloads';
  const toggleQueue = useCallback(() => setSidePanel((open) => (open === 'queue' ? null : 'queue')), []);
  const toggleDownloads = useCallback(() => setSidePanel((open) => (open === 'downloads' ? null : 'downloads')), []);
  const downloads = useDownloads();
  const activeDownloads = downloads.filter((job) => ['queued', 'downloading', 'paused'].includes(job.state)).length;
  const queueActions = useMemo(
    () => ({ addToQueue: player.addToQueue, playNext: player.playNext }),
    [player.addToQueue, player.playNext]
  );
  const [showDownloader, setShowDownloader] = useState(false);
  const [showFolderManager, setShowFolderManager] = useState(false);
  const [showDiscovery, setShowDiscovery] = useState(false);
  const [activeView, setActiveView] = useState(null);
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
      setActiveView(null);
      lib.setActiveFolder(id);
    },
    [lib.setActiveFolder]
  );

  const handleSelectDirPath = useCallback(
    (dirPath) => {
      setShowDiscovery(false);
      // All Tracks passes null here after selecting a folder, so clearing the view is safe.
      setActiveView(null);
      lib.setActiveDirPath(dirPath);
    },
    [lib.setActiveDirPath]
  );

  const openDiscovery = useCallback(() => {
    setActiveView(null);
    setShowDiscovery(true);
  }, []);

  const handleSelectView = useCallback(
    (view) => {
      setShowDiscovery(false);
      lib.setActiveFolder(null);
      lib.setActiveDirPath(null);
      setActiveView(view);
    },
    [lib.setActiveFolder, lib.setActiveDirPath]
  );
  const openDownloader = useCallback(() => setShowDownloader(true), []);

  const activeFolderName = lib.activeDirPath !== null
    ? (lib.activeDirPath === '.' ? 'Root' : lib.activeDirPath.split('/').pop())
    : lib.activeFolder
      ? (lib.library.folders.find((f) => f.id === lib.activeFolder)?.name || 'Folder')
      : 'All Tracks';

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
      <div className="flex flex-1 overflow-hidden relative">
        <MemoSidebar
          queueCount={Math.max(0, player.queue.length - player.currentIndex - 1)}
          queueOpen={showQueue}
          onToggleQueue={toggleQueue}
          downloadCount={activeDownloads}
          downloadsOpen={showDownloads}
          onToggleDownloads={toggleDownloads}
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
          activeView={activeView}
          onSelectView={handleSelectView}
          volume={player.volume}
          onSetVolume={player.setVolume}
        />

        <main className="app-main flex-1 overflow-hidden bg-dark-900">
          <QueueActionsContext.Provider value={queueActions}>
            {showDiscovery ? (
              <MemoDiscovery onVideoChange={setYtVideoId} />
            ) : activeView ? (
              <MemoLibraryViews
                key={activeView}
                view={activeView}
                tracks={lib.library.tracks}
                currentTrack={player.currentTrack}
                onPlayList={player.setQueueAndPlay}
                folders={folders}
                onAddTrackToFolder={lib.addTrackToFolder}
              />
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
          </QueueActionsContext.Provider>
        </main>
        {showQueue && (
          <QueuePanel
            queue={player.queue}
            currentIndex={player.currentIndex}
            onMove={player.moveInQueue}
            onRemove={player.removeFromQueue}
            onClear={player.clearQueue}
            onClose={toggleQueue}
          />
        )}
        {showDownloads && <DownloadsPanel jobs={downloads} onClose={toggleDownloads} />}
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