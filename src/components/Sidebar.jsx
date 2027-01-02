import React, { useState, useMemo, useEffect } from 'react';
import VolumeControl from './VolumeControl';
import SidebarViews from './SidebarViews';
import SidebarBlock from './SidebarBlock';
import {
  loadSidebarLayout,
  saveSidebarLayout,
  loadHiddenBlocks,
  saveHiddenBlocks,
  moveBlock,
  SIDEBAR_BLOCK_LABELS,
} from '../utils/sidebarLayout';

function buildDirTree(tracks) {
  const dirCounts = {};
  for (const track of tracks) {
    const dir = track.relativeDir || '.';
    dirCounts[dir] = (dirCounts[dir] || 0) + 1;
  }

  const root = { name: '', path: '.', children: {}, trackCount: dirCounts['.'] || 0 };

  for (const dirPath of Object.keys(dirCounts)) {
    if (dirPath === '.') continue;
    const parts = dirPath.split('/');
    let current = root;
    let builtPath = '';
    for (const part of parts) {
      builtPath = builtPath ? builtPath + '/' + part : part;
      if (!current.children[part]) {
        current.children[part] = {
          name: part,
          path: builtPath,
          children: {},
          trackCount: dirCounts[builtPath] || 0,
        };
      }
      current = current.children[part];
    }
  }

  return root;
}

function getTotalCount(node) {
  let total = node.trackCount || 0;
  for (const child of Object.values(node.children)) {
    total += getTotalCount(child);
  }
  return total;
}

// A folder is visible if it, an ancestor or a descendant matches. It is forced open if a descendant matches.
function matchDirs(node, query, visible, forcedOpen, ancestorMatched = false) {
  const selfMatched = node.name.toLowerCase().includes(query);
  let descendantMatched = false;
  for (const child of Object.values(node.children)) {
    if (matchDirs(child, query, visible, forcedOpen, ancestorMatched || selfMatched)) {
      descendantMatched = true;
    }
  }
  if (selfMatched || descendantMatched || ancestorMatched) visible.add(node.path);
  if (descendantMatched) forcedOpen.add(node.path);
  return selfMatched || descendantMatched;
}

function DirTreeNode({ node, activeDirPath, onSelectDirPath, depth = 0, toggleAll, filter }) {
  const [expanded, setExpanded] = useState(toggleAll.open);

  useEffect(() => {
    if (toggleAll.id > 0) setExpanded(toggleAll.open);
  }, [toggleAll]);
  const children = Object.values(node.children)
    .filter((child) => !filter || filter.visible.has(child.path))
    .sort((a, b) => a.name.localeCompare(b.name));
  const hasChildren = children.length > 0;
  const isOpen = expanded || Boolean(filter?.forcedOpen.has(node.path));
  const isActive = activeDirPath === node.path;
  const totalCount = getTotalCount(node);

  if (totalCount === 0) return null;

  return (
    <div>
      <button
        onClick={() => onSelectDirPath(node.path)}
        onKeyDown={(e) => {
          if (!hasChildren || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
          e.preventDefault();
          e.stopPropagation();
          setExpanded(e.key === 'ArrowRight');
        }}
        aria-expanded={hasChildren ? isOpen : undefined}
        aria-current={isActive ? 'page' : undefined}
        title={node.name}
        className={`w-full text-left py-2 flex items-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
          isActive
            ? 'bg-dark-700 text-accent border-l-2 border-accent'
            : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
        }`}
        style={{ paddingLeft: `${depth * 12 + 16}px`, paddingRight: '16px' }}
      >
        {hasChildren ? (
          <span
            onClick={(e) => { e.stopPropagation(); setExpanded(!expanded); }}
            className="w-4 h-4 flex items-center justify-center flex-shrink-0 text-gray-500 hover:text-gray-300 cursor-pointer"
          >
            <svg
              className={`w-3 h-3 transition-transform ${isOpen ? 'rotate-90' : ''}`}
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
            </svg>
          </span>
        ) : (
          <span className="w-4 h-4 flex-shrink-0" />
        )}
        <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
        </svg>
        <span className="flex-1 text-sm truncate">{node.name}</span>
        <span className="text-xs text-gray-500 flex-shrink-0">{totalCount}</span>
      </button>
      {isOpen && hasChildren && (
        <div>
          {children.map((child) => (
            <DirTreeNode
              key={child.path}
              node={child}
              activeDirPath={activeDirPath}
              onSelectDirPath={onSelectDirPath}
              depth={depth + 1}
              toggleAll={toggleAll}
              filter={filter}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Sidebar({
  folders,
  activeFolder,
  onSelectFolder,
  onAddFolder,
  onRenameFolder,
  onDeleteFolder,
  onAddTrackToFolder,
  trackCounts,
  totalTracks,
  collapsed,
  tracks,
  activeDirPath,
  onSelectDirPath,
  discoveryActive,
  onOpenDiscovery,
  activeView,
  onSelectView,
  volume,
  onSetVolume,
  queueCount,
  queueOpen,
  onToggleQueue,
  downloadCount,
  downloadsOpen,
  onToggleDownloads,
}) {
  const [showNewFolder, setShowNewFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [contextMenu, setContextMenu] = useState(null);
  const [dragOver, setDragOver] = useState(null);
  const [dirSectionExpanded, setDirSectionExpanded] = useState(false);
  const [playlistSectionExpanded, setPlaylistSectionExpanded] = useState(true);
  const [toggleAll, setToggleAll] = useState({ id: 0, open: false });
  const [dirQuery, setDirQuery] = useState('');
  const [debouncedDirQuery, setDebouncedDirQuery] = useState('');
  const [layout, setLayout] = useState(loadSidebarLayout);
  const [hiddenBlocks, setHiddenBlocks] = useState(loadHiddenBlocks);
  // Holds the order and hidden list being edited. It is null outside edit mode.
  const [draftLayout, setDraftLayout] = useState(null);
  const editing = draftLayout !== null;
  const order = draftLayout ? draftLayout.order : layout;
  const hiddenIds = draftLayout ? draftLayout.hidden : hiddenBlocks;

  const blockProps = (id) => ({
    id,
    label: SIDEBAR_BLOCK_LABELS[id],
    position: order.indexOf(id),
    total: order.length,
    editing,
    hidden: hiddenIds.includes(id),
    onMove: (delta) =>
      setDraftLayout((draft) => ({ ...draft, order: moveBlock(draft.order, id, delta) })),
    onToggleHidden: () =>
      setDraftLayout((draft) => ({
        ...draft,
        hidden: draft.hidden.includes(id)
          ? draft.hidden.filter((hiddenId) => hiddenId !== id)
          : [...draft.hidden, id],
      })),
  });

  const toggleEditLayout = () => {
    if (editing) {
      saveSidebarLayout(draftLayout.order);
      saveHiddenBlocks(draftLayout.hidden);
      setLayout(draftLayout.order);
      setHiddenBlocks(draftLayout.hidden);
      setDraftLayout(null);
    } else {
      setDraftLayout({ order: layout, hidden: hiddenBlocks });
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedDirQuery(dirQuery.trim().toLowerCase()), 200);
    return () => clearTimeout(timer);
  }, [dirQuery]);

  const clearDirQuery = () => {
    setDirQuery('');
    setDebouncedDirQuery('');
  };

  const dirTree = useMemo(() => buildDirTree(tracks || []), [tracks]);
  const topLevelDirs = useMemo(
    () => Object.values(dirTree.children).sort((a, b) => a.name.localeCompare(b.name)),
    [dirTree]
  );
  const hasDirectories = topLevelDirs.length > 0 || dirTree.trackCount > 0;

  const dirFilter = useMemo(() => {
    if (!debouncedDirQuery) return null;
    const visible = new Set();
    const forcedOpen = new Set();
    for (const node of topLevelDirs) matchDirs(node, debouncedDirQuery, visible, forcedOpen);
    return { visible, forcedOpen };
  }, [topLevelDirs, debouncedDirQuery]);

  const shownDirs = dirFilter ? topLevelDirs.filter((node) => dirFilter.visible.has(node.path)) : topLevelDirs;
  const showRoot = dirTree.trackCount > 0 && (!debouncedDirQuery || 'root'.includes(debouncedDirQuery));

  const handleCreateFolder = () => {
    if (newFolderName.trim()) {
      onAddFolder(newFolderName.trim());
      setNewFolderName('');
      setShowNewFolder(false);
    }
  };

  const handleStartRename = (folder) => {
    setEditingId(folder.id);
    setEditName(folder.name);
    setContextMenu(null);
  };

  const handleRename = () => {
    if (editName.trim() && editingId) {
      onRenameFolder(editingId, editName.trim());
    }
    setEditingId(null);
    setEditName('');
  };

  const handleDrop = (e, folderId) => {
    e.preventDefault();
    setDragOver(null);
    const trackId = e.dataTransfer.getData('trackId');
    if (trackId && folderId) {
      onAddTrackToFolder(trackId, folderId);
    }
  };

  const handleDragOver = (e, folderId) => {
    e.preventDefault();
    setDragOver(folderId);
  };

  if (collapsed) {
    return (
      <div className="w-12 bg-dark-800 border-r border-gray-800 flex flex-col items-center py-4 gap-3 flex-shrink-0 overflow-y-auto">
        <button
          onClick={onOpenDiscovery}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
            discoveryActive ? 'bg-accent text-black' : 'text-gray-400 hover:text-white hover:bg-dark-700'
          }`}
          title="Discovery"
          aria-label="Discovery"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </button>
        <button
          onClick={() => { onSelectFolder(null); onSelectDirPath(null); }}
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors ${
            activeFolder === null && activeDirPath === null && !discoveryActive && !activeView ? 'bg-accent text-black' : 'text-gray-400 hover:text-white hover:bg-dark-700'
          }`}
          title="All Tracks"
          aria-label="All Tracks"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
        </button>
        <SidebarViews compact tracks={tracks || []} activeView={activeView} onSelectView={onSelectView} />
        <button
          type="button"
          onClick={onToggleQueue}
          aria-expanded={queueOpen}
          aria-label={`Queue, ${queueCount} up next`}
          title="Queue"
          className={`relative flex items-center justify-center flex-shrink-0 w-8 h-8 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:bg-dark-700 ${
            queueOpen ? 'bg-accent text-black' : 'text-gray-400 hover:bg-dark-700 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          {queueCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] px-1 rounded-full text-[10px] leading-4 tabular-nums text-black bg-accent ring-2 ring-dark-800">
              {queueCount > 99 ? '99+' : queueCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={onToggleDownloads}
          aria-expanded={downloadsOpen}
          aria-label={`Downloads, ${downloadCount} active`}
          title="Downloads"
          className={`relative flex items-center justify-center flex-shrink-0 w-8 h-8 rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:bg-dark-700 ${
            downloadsOpen ? 'bg-accent text-black' : 'text-gray-400 hover:bg-dark-700 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
          </svg>
          {downloadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-[16px] px-1 rounded-full text-[10px] leading-4 tabular-nums text-black bg-accent ring-2 ring-dark-800">
              {downloadCount}
            </span>
          )}
        </button>
        {folders.map((f) => (
          <button
            key={f.id}
            onClick={() => onSelectFolder(f.id)}
            className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold transition-colors ${
              activeFolder === f.id ? 'bg-accent text-black' : 'text-gray-400 hover:text-white hover:bg-dark-700'
            }`}
            title={f.name}
            aria-label={f.name}
          >
            {f.name.charAt(0).toUpperCase()}
          </button>
        ))}
      </div>
    );
  }

  return (
    <div className="w-[250px] bg-dark-800 border-r border-gray-800 flex flex-col flex-shrink-0 h-full">
      <div className="p-4 border-b border-gray-800 flex items-center justify-between gap-2">
        <h1 className="text-lg font-bold text-white flex items-center gap-2">
          <svg className="w-5 h-5 text-accent" fill="currentColor" viewBox="0 0 24 24">
            <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z" />
          </svg>
          LuxTune
        </h1>
        <button
          type="button"
          onClick={toggleEditLayout}
          aria-pressed={editing}
          className={`px-2.5 py-1 rounded-lg text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent active:scale-95 ${
            editing ? 'bg-accent text-black font-medium' : 'text-gray-400 hover:text-white hover:bg-dark-700'
          }`}
        >
          {editing ? 'Done' : 'Edit layout'}
        </button>
      </div>

      <nav className="flex flex-1 flex-col overflow-y-auto py-2">
        <SidebarBlock {...blockProps('discovery')}>
        <button
          onClick={onOpenDiscovery}
          className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
            discoveryActive
              ? 'bg-dark-700 text-accent border-l-2 border-accent'
              : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <span className="flex-1 text-sm">Discovery</span>
        </button>
        </SidebarBlock>

        <SidebarBlock {...blockProps('allTracks')}>
        {/* All Tracks */}
        <button
          onClick={() => { onSelectFolder(null); onSelectDirPath(null); }}
          className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
            activeFolder === null && activeDirPath === null && !discoveryActive && !activeView
              ? 'bg-dark-700 text-accent border-l-2 border-accent'
              : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
          </svg>
          <span className="flex-1 text-sm">All Tracks</span>
          <span className="text-xs text-gray-500">{totalTracks}</span>
        </button>
        </SidebarBlock>

        <SidebarBlock {...blockProps('views')}>
        <SidebarViews tracks={tracks || []} activeView={activeView} onSelectView={onSelectView} />
        </SidebarBlock>

        <SidebarBlock {...blockProps('queue')}>

        <button
          type="button"
          onClick={onToggleQueue}
          aria-expanded={queueOpen}
          className={`flex items-center gap-3 w-full px-4 py-2.5 border-l-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-dark-700 ${
            queueOpen
              ? 'border-accent bg-dark-700 text-accent'
              : 'border-transparent text-gray-300 hover:bg-dark-700 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h10" />
          </svg>
          <span className="flex-1 text-sm">Queue</span>
          <span className="text-xs text-gray-500 tabular-nums" aria-live="polite">{queueCount}</span>
        </button>
        </SidebarBlock>

        <SidebarBlock {...blockProps('downloads')}>

        <button
          type="button"
          onClick={onToggleDownloads}
          aria-expanded={downloadsOpen}
          className={`flex items-center gap-3 w-full px-4 py-2.5 border-l-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent active:bg-dark-700 ${
            downloadsOpen
              ? 'border-accent bg-dark-700 text-accent'
              : 'border-transparent text-gray-300 hover:bg-dark-700 hover:text-white'
          }`}
        >
          <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14" />
          </svg>
          <span className="flex-1 text-sm">Downloads</span>
          <span className="text-xs text-gray-500 tabular-nums" aria-live="polite">{downloadCount}</span>
        </button>
        </SidebarBlock>

        <SidebarBlock {...blockProps('directories')}>

        {/* Directories Section */}
        {hasDirectories && (
          <>
            <button
              onClick={() => setDirSectionExpanded(!dirSectionExpanded)}
              aria-expanded={dirSectionExpanded}
              className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
                activeDirPath !== null && !discoveryActive
                  ? 'bg-dark-700 text-accent border-l-2 border-accent'
                  : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
              }`}
            >
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z" />
              </svg>
              <span className="flex-1 text-sm">Directories</span>
              <svg
                className={`w-3 h-3 flex-shrink-0 transition-transform ${dirSectionExpanded ? 'rotate-90' : ''}`}
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
              </svg>
            </button>

            {dirSectionExpanded && (
              <div>
                <div className="relative px-4 pb-2">
                  <input
                    type="text"
                    value={dirQuery}
                    onChange={(e) => setDirQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') clearDirQuery();
                    }}
                    placeholder="Filter directories"
                    aria-label="Filter directories"
                    className="w-full pl-3 pr-8 py-1.5 bg-dark-700 border border-gray-700 rounded-xl text-sm text-white placeholder-gray-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  />
                  {dirQuery && (
                    <button
                      type="button"
                      onClick={clearDirQuery}
                      className="absolute right-5 top-1 p-1.5 rounded-lg text-gray-400 hover:text-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      aria-label="Clear directory filter"
                    >
                      <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  )}
                </div>
                <div className="flex justify-end gap-3 px-4 pb-1">
                  <button
                    type="button"
                    onClick={() => setToggleAll((prev) => ({ id: prev.id + 1, open: true }))}
                    className="rounded-md text-xs text-gray-500 hover:text-gray-200 active:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    title="Expand all folders"
                    aria-label="Expand all folders"
                  >
                    Expand all
                  </button>
                  <button
                    type="button"
                    onClick={() => setToggleAll((prev) => ({ id: prev.id + 1, open: false }))}
                    className="rounded-md text-xs text-gray-500 hover:text-gray-200 active:text-accent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    title="Collapse all folders"
                    aria-label="Collapse all folders"
                  >
                    Close all
                  </button>
                </div>
                {dirFilter && shownDirs.length === 0 && !showRoot && (
                  <p role="status" className="px-4 py-2 text-xs text-gray-500">No directories match</p>
                )}
                {showRoot && (
                  <button
                    onClick={() => onSelectDirPath('.')}
                    className={`w-full text-left px-4 py-2 flex items-center gap-2 transition-colors ${
                      activeDirPath === '.'
                        ? 'bg-dark-700 text-accent border-l-2 border-accent'
                        : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
                    }`}
                    style={{ paddingLeft: '28px' }}
                  >
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                    </svg>
                    <span className="flex-1 text-sm truncate">Root</span>
                    <span className="text-xs text-gray-500">{dirTree.trackCount}</span>
                  </button>
                )}
                {shownDirs.map((node) => (
                  <DirTreeNode
                    key={node.path}
                    node={node}
                    activeDirPath={activeDirPath}
                    onSelectDirPath={onSelectDirPath}
                    depth={0}
                    toggleAll={toggleAll}
                    filter={dirFilter}
                  />
                ))}
              </div>
            )}
          </>
        )}
        </SidebarBlock>

        <SidebarBlock {...blockProps('playlists')}>
        {/* Playlists Section */}
        {folders.length > 0 && (
          <>
            <button
              onClick={() => setPlaylistSectionExpanded(!playlistSectionExpanded)}
              className="w-full flex items-center gap-2 mt-3 px-4 py-1 group"
            >
              <svg
                className={`w-3 h-3 text-gray-500 group-hover:text-gray-300 transition-transform ${playlistSectionExpanded ? 'rotate-90' : ''}`}
                fill="currentColor"
                viewBox="0 0 20 20"
              >
                <path fillRule="evenodd" d="M7.293 14.707a1 1 0 010-1.414L10.586 10 7.293 6.707a1 1 0 011.414-1.414l4 4a1 1 0 010 1.414l-4 4a1 1 0 01-1.414 0z" clipRule="evenodd" />
              </svg>
              <span className="text-xs text-gray-500 uppercase tracking-wider group-hover:text-gray-300">Playlists</span>
            </button>

            {playlistSectionExpanded && folders.map((folder) => (
              <div
                key={folder.id}
                onDrop={(e) => handleDrop(e, folder.id)}
                onDragOver={(e) => handleDragOver(e, folder.id)}
                onDragLeave={() => setDragOver(null)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  setContextMenu({ id: folder.id, x: e.clientX, y: e.clientY });
                }}
                className={`relative ${dragOver === folder.id ? 'ring-1 ring-accent ring-inset' : ''}`}
              >
                {editingId === folder.id ? (
                  <div className="px-4 py-2">
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRename();
                        if (e.key === 'Escape') { setEditingId(null); setEditName(''); }
                      }}
                      onBlur={handleRename}
                      className="w-full px-2 py-1 bg-dark-700 border border-accent rounded text-sm text-white focus:outline-none"
                      autoFocus
                    />
                  </div>
                ) : (
                  <button
                    onClick={() => onSelectFolder(folder.id)}
                    className={`w-full text-left px-4 py-2.5 flex items-center gap-3 transition-colors ${
                      activeFolder === folder.id
                        ? 'bg-dark-700 text-accent border-l-2 border-accent'
                        : 'text-gray-300 hover:bg-dark-700 hover:text-white border-l-2 border-transparent'
                    }`}
                  >
                    <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                    </svg>
                    <span className="flex-1 text-sm truncate">{folder.name}</span>
                    <span className="text-xs text-gray-500">{trackCounts[folder.id] || 0}</span>
                  </button>
                )}
              </div>
            ))}
          </>
        )}
        </SidebarBlock>
      </nav>

      <div className="p-3 border-t border-gray-800">
        {showNewFolder ? (
          <div className="flex gap-2">
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleCreateFolder();
                if (e.key === 'Escape') { setShowNewFolder(false); setNewFolderName(''); }
              }}
              placeholder="Playlist name"
              className="flex-1 px-2 py-1.5 bg-dark-700 border border-gray-700 rounded text-sm text-white placeholder-gray-500 focus:outline-none focus:border-accent"
              autoFocus
            />
            <button
              onClick={handleCreateFolder}
              className="px-3 py-1.5 bg-accent text-black text-sm rounded font-medium hover:bg-accent-hover transition-colors"
            >
              Add
            </button>
          </div>
        ) : (
          <button
            onClick={() => setShowNewFolder(true)}
            className="w-full flex items-center justify-center gap-2 py-2 text-sm text-gray-400 hover:text-white hover:bg-dark-700 rounded-lg transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
            New Playlist
          </button>
        )}

        {discoveryActive && (
          <div className="mt-3">
            <VolumeControl
              volume={volume}
              onSetVolume={onSetVolume}
              wrapperClassName="justify-center"
              sliderClassName="w-32"
            />
          </div>
        )}
      </div>

      {contextMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setContextMenu(null)} />
          <div
            className="fixed z-50 bg-dark-700 border border-gray-700 rounded-lg shadow-xl py-1 min-w-[150px]"
            style={{ left: contextMenu.x, top: contextMenu.y }}
          >
            <button
              onClick={() => handleStartRename(folders.find((f) => f.id === contextMenu.id))}
              className="w-full text-left px-4 py-2 text-sm text-gray-200 hover:bg-dark-800 hover:text-white transition-colors"
            >
              Rename
            </button>
            <button
              onClick={() => {
                if (window.confirm('Delete this playlist? Tracks will not be removed from your library.')) {
                  onDeleteFolder(contextMenu.id);
                }
                setContextMenu(null);
              }}
              className="w-full text-left px-4 py-2 text-sm text-red-400 hover:bg-dark-800 hover:text-red-300 transition-colors"
            >
              Delete
            </button>
          </div>
        </>
      )}
    </div>
  );
}