<div align="center">

<img src="./public/icons/icon128.png" alt="InkDraw Logo" width="96" height="96" />

# InkDraw

**A Chrome extension that opens a draggable, resizable floating Excalidraw board on any webpage with globally synced notes**

[![GitHub](https://img.shields.io/badge/GitHub-foolwei--code%2FInkDraw-181717?style=flat-square&logo=github)](https://github.com/foolwei-code/InkDraw)
[![GitHub Release](https://img.shields.io/github/v/release/foolwei-code/InkDraw?style=flat-square&logo=github&color=3d8bfd)](https://github.com/foolwei-code/InkDraw/releases)
[![GitHub Stars](https://img.shields.io/github/stars/foolwei-code/InkDraw?style=flat-square&logo=github)](https://github.com/foolwei-code/InkDraw/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-57ab5a?style=flat-square)](./LICENSE)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Excalidraw](https://img.shields.io/badge/Excalidraw-0.18-6965DB?style=flat-square)](https://excalidraw.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)

**English** | [简体中文](./README.zh-CN.md)

</div>

---

**InkDraw** is a lightweight Chrome extension that lets you sketch diagrams and take visual notes right on top of any webpage. Click the extension icon (or press `Alt+Shift+D`) to toggle a floating **Excalidraw** canvas — drag, resize, adjust opacity, and seamlessly sync the same board in real time across every tab.

## Features

| Feature | Description |
| --- | --- |
| **Floating Overlay Board** | Toggle directly on any webpage via the toolbar icon or `Alt+Shift+D`; isolated in a Shadow DOM so host page styles never interfere |
| **Drag, Resize & Opacity** | Move by dragging the titlebar, resize from all 8 edges/corners, double-click titlebar to maximize/restore, minimize to a bottom-right pill, and tune opacity (`35%`–`100%`) with automatic position & size persistence |
| **Full Excalidraw Canvas** | Powered by Excalidraw 0.18 with all fonts and assets bundled offline — zero external CDN requests; supports loading scenes, exporting files, and saving as images |
| **Global Real-Time Sync** | Elements, pasted images, canvas background, and theme auto-save to `chrome.storage.local` and sync live across all open tabs without interrupting active strokes |
| **Restricted Page Fallback** | On pages that block content scripts (`chrome://`, `edge://`, `about:`, Chrome Web Store, etc.), automatically opens a standalone popup window sharing the same global board |

## Installation

### Option 1: Load Prebuilt Release

1. Download and unzip the latest build from [GitHub Releases](https://github.com/foolwei-code/InkDraw/releases).
2. Open `chrome://extensions/` in Chrome (or Edge / Chromium-based browsers).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the extracted folder.

### Option 2: Build from Source

See [Development & Build](#development--build) below, then load the generated `dist/` directory via **Load unpacked**.

## Development & Build

**Prerequisites:** Node.js 18+, pnpm (or npm).

```bash
pnpm install
pnpm run dev        # Vite dev server for board.html preview
pnpm run build      # Generate icons, bundle Vite + esbuild outputs, and copy local assets into dist/
pnpm run typecheck  # Run TypeScript type checking
```

**Shortcut:** `Alt+Shift+D` toggles the floating board on the active tab (customizable at `chrome://extensions/shortcuts`).

## Architecture

```text
public/
  manifest.json        Chrome Extension Manifest V3 configuration
  icons/               Extension icons (16 / 32 / 48 / 128 px)
src/
  background/index.ts  Service worker: toggles floating board or opens fallback popup window
  content/index.ts     Injected floating window inside Shadow DOM (drag, 8-way resize, opacity, minimize/maximize)
  board/
    main.tsx           Board iframe entry point
    App.tsx            Excalidraw wrapper with debounced auto-save and cross-tab real-time sync
    board.css          Full-bleed canvas and save-status badge styles
scripts/
  build.mjs            Builds board.html (Vite), background.js & content.js (esbuild), and copies local Excalidraw assets
  generate-icons.mjs   Generates PNG icon assets
```

`content.js` mounts a Shadow DOM host on the active page containing a draggable/resizable panel and an `iframe` pointing to the extension's `board.html`. All tabs share a single global scene in `chrome.storage.local` and stay in sync via `chrome.storage.onChanged`.

## Privacy & Storage

- All drawings, pasted images, and window preferences are stored **100% locally** in your browser (`chrome.storage.local` with `unlimitedStorage`); no data is sent to any remote server.
- Excalidraw fonts and static assets are bundled inside the extension package so it works completely offline.
- Uses minimal permissions: `activeTab`, `scripting`, `storage`, and `unlimitedStorage`.

## License

This project is licensed under the [MIT License](./LICENSE).
