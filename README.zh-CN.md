<div align="center">

<img src="./public/icons/icon128.png" alt="InkDraw Logo" width="96" height="96" />

# InkDraw

**一款可在任意网页上弹出可拖拽、可缩放、全局同步笔记的 Excalidraw 悬浮画板 Chrome 插件**

[![GitHub](https://img.shields.io/badge/GitHub-foolwei--code%2FInkDraw-181717?style=flat-square&logo=github)](https://github.com/foolwei-code/InkDraw)
[![GitHub Release](https://img.shields.io/github/v/release/foolwei-code/InkDraw?style=flat-square&logo=github&color=3d8bfd)](https://github.com/foolwei-code/InkDraw/releases)
[![GitHub Stars](https://img.shields.io/github/stars/foolwei-code/InkDraw?style=flat-square&logo=github)](https://github.com/foolwei-code/InkDraw/stargazers)
[![License: MIT](https://img.shields.io/badge/License-MIT-57ab5a?style=flat-square)](./LICENSE)
[![Chrome MV3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![Excalidraw](https://img.shields.io/badge/Excalidraw-0.18-6965DB?style=flat-square)](https://excalidraw.com/)
[![React](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)

[English](./README.md) | **简体中文**

</div>

---

**InkDraw** 是一个轻量级的 Chrome 浏览器扩展，方便你在阅读文档、看视频或浏览任意网页时随手画图做笔记。点击右上角插件图标（或按下 `Alt+Shift+D`）即可在当前页面弹出 **Excalidraw** 悬浮画板——支持自由拖拽、八方向缩放、透明度调节，并在所有标签页之间实时同步同一份全局笔记。

## 核心功能

| 功能 | 说明 |
| --- | --- |
| **网页悬浮画板** | 点击插件图标或按 `Alt+Shift+D` 随时打开/收起；基于 Shadow DOM 样式隔离，不与宿主页样式冲突 |
| **拖拽、缩放与透明度** | 标题栏拖动移动、8 个方向边缘/角落自由缩放、双击标题栏最大化/还原、最小化为右下角悬浮胶囊、支持 `35%`–`100%` 透明度调节，并自动记忆窗口位置与尺寸 |
| **完整 Excalidraw 画布** | 内置 Excalidraw 0.18，字体与静态资源全部本地打包（无外部 CDN 请求），支持导入场景、导出文件与保存图片 |
| **全局实时同步** | 画布元素、粘贴图片、背景色与主题自动保存至 `chrome.storage.local`，多标签页间实时同步且不打断当前绘制 |
| **受限页面自动降级** | 在 `chrome://`、`edge://`、`about:`、Chrome 应用商店等禁止注入脚本的页面，自动弹出独立小窗并共享同一份全局画板 |

## 安装使用

### 方式一：下载发布包安装

1. 前往 [GitHub Releases](https://github.com/foolwei-code/InkDraw/releases) 下载最新构建包并解压。
2. 在 Chrome（或 Edge 等 Chromium 内核浏览器）地址栏打开 `chrome://extensions/`。
3. 打开右上角的 **开发者模式**。
4. 点击 **加载已解压的扩展程序**，选择解压后的目录即可使用。

### 方式二：从源码构建

参考下方 [本地开发与构建](#本地开发与构建) 生成 `dist/` 目录，然后在 `chrome://extensions/` 中点击 **加载已解压的扩展程序** 选择 `dist/`。

## 本地开发与构建

需要 Node.js 18+ 以及 pnpm（或 npm）。

```bash
pnpm install
pnpm run dev        # 启动 Vite 开发服务器预览 board.html
pnpm run build      # 生成图标、使用 Vite + esbuild 打包并复制本地资源到 dist/
pnpm run typecheck  # 执行 TypeScript 类型检查
```

**快捷键：** `Alt+Shift+D` 打开或收起当前标签页的悬浮画板（可在 `chrome://extensions/shortcuts` 中自定义）。

## 项目架构

```text
public/
  manifest.json        Chrome 扩展 Manifest V3 清单配置
  icons/               扩展图标（16 / 32 / 48 / 128 px）
src/
  background/index.ts  后台 Service Worker：切换悬浮画板或在受限页面降级打开独立弹窗
  content/index.ts     注入页面的 Shadow DOM 悬浮窗口（拖拽、八方向缩放、透明度、最小化/最大化）
  board/
    main.tsx           画板 iframe 入口
    App.tsx            Excalidraw 封装，含防抖自动保存与跨标签页实时同步
    board.css          画板铺满样式与保存状态提示徽标
scripts/
  build.mjs            使用 Vite 构建 board.html、esbuild 构建 background.js 与 content.js 并复制本地资源
  generate-icons.mjs   生成 PNG 图标资源
```

实现方式：`content.js` 在当前网页挂载 Shadow DOM 悬浮容器，内部通过 `iframe` 加载扩展内置的 `board.html`；所有标签页共用 `chrome.storage.local` 中的全局场景数据，并通过 `chrome.storage.onChanged` 实现实时同步。

## 隐私与存储

- 所有画板内容、粘贴的图片以及窗口状态**完全存储在本地浏览器**（`chrome.storage.local` + `unlimitedStorage`），不上传任何远程服务器。
- Excalidraw 字体与资源全部内置于插件包中，离线也可完整使用。
- 仅申请必要权限：`activeTab`、`scripting`、`storage`、`unlimitedStorage`。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
