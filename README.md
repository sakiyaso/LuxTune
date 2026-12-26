# LuxTune

A desktop music player built with Electron and React. It plays local MP3 files, organizes them into folders and playlists, reads ID3 metadata, and downloads audio from URLs with yt-dlp. A Discovery tab embeds YouTube Music, SoundCloud, and Spotify.

## Platform support

LuxTune currently runs on Linux only. macOS support may come later, but not soon.

## Features

- **Library scanner:** Recursively scans folders for MP3 files and reads ID3 tags (title, artist, album, year, duration, cover art).
- **Audio playback:** Play and pause, next and previous, seek bar, volume, shuffle, and repeat (off, all, one).
- **Folder system:** Create named folders, assign tracks to more than one folder, drag and drop, and a right-click context menu.
- **Music downloader (in progress, not working at the moment):** Downloads audio from YouTube, SoundCloud, and other sites through yt-dlp, with live progress.
- **Discovery:** Embedded YouTube Music and SoundCloud tabs, plus a built-in Browser tab. The Spotify tab is still in progress and not working at the moment.
- **YouTube Music sign-in:** The Log in button opens a Google sign-in window. Press Escape or Ctrl+W to close it without signing in.
- **Ad blocking:** Blocks ads in the embedded YouTube Music view. It is on by default and can be turned off in Settings > Playback. Blocking pauses while the sign-in window is open.
- **Search:** Real-time filtering across title, artist, and album.
- **Keyboard shortcuts:** Space (play/pause), Arrow keys (previous/next), Ctrl+F (search).
- **Color themes:** Eight built-in themes and a Custom color picker. See [Themes](#themes).

## Themes

Choose a theme in Settings > Appearance. The theme, custom color, brightness, and startup volume are saved and restored the next time you open the app.

| Theme | Look |
| --- | --- |
| Dark | Default. Near-black surfaces with a green accent. |
| Midnight | Deep navy surfaces with a blue accent. |
| AMOLED | Pure black surfaces, with a green accent. Suited to OLED screens. |
| Warm | Brown-tinted surfaces with an orange accent. |
| Purple | Dark violet surfaces with a purple accent. |
| Forest | Dark green surfaces with a bright green accent. |
| Rose | Dark plum surfaces with a pink accent. |
| Light | Light gray and white surfaces with a dark green accent. |
| Custom | Pick any color. Surfaces are dark tints of that color, and the accent is the color itself. |

## Prerequisites

- [Node.js](https://nodejs.org/) 18 or newer
- [npm](https://www.npmjs.com/)
- [yt-dlp](https://github.com/yt-dlp/yt-dlp) and [FFmpeg](https://ffmpeg.org/): downloaded automatically on first launch on Linux x86_64. On other systems, install both yourself (for example, `pip install yt-dlp`) and make sure they are on your PATH.

## Setup

    git clone https://github.com/sakiyaso/LuxTune.git
    cd LuxTune
    npm install
    npm start

`npm start` builds the renderer and launches the Electron app.

On first launch, the app downloads yt-dlp and FFmpeg into its own data folder (on Linux, `~/.config/luxtune/bin`), so you do not have to install them yourself. This needs an internet connection and happens once. The download is about 83 MB in total: roughly 41 MB for yt-dlp and 42 MB for FFmpeg. If the download fails, the app falls back to yt-dlp and FFmpeg on your PATH, if they are installed. Automatic download currently covers Linux x86_64 only.

## Development

    npm run dev

This runs the webpack dev server for the renderer and starts Electron against it.

To produce a renderer build only, run `npm run build`. The output goes to `dist/`.

## Project layout

- `electron/main.js`: Main process. Creates the window, handles IPC, and sets up ad blocking.
- `electron/preload.js`: Exposes a small bridge to the renderer through `contextBridge`.
- `electron/ytmusic-login.js`: Opens the Google sign-in window on the `persist:youtube-music` session and reports whether sign-in succeeded.
- `electron/ytmusic.js`, `electron/ytmusic-preload.js`: Embedded YouTube Music view policy and preload.
- `electron/discovery.js`: Search for the Discovery tab.
- `electron/downloader.js`: yt-dlp wrapper for downloads.
- `src/`: React renderer. `src/components/` holds the UI, and `src/utils/` holds shared helpers.

## Privacy notes

- Sign-in cookies stay in Electron's `persist:youtube-music` session on your machine.
- The app does not log user activity.
- The ad filter list is fetched once and cached in the app's user data folder.