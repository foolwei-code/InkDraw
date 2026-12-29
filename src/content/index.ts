interface WindowState {
  x: number;
  y: number;
  width: number;
  height: number;
  opacity: number;
}

const WINDOW_STATE_KEY = "inkdraw_window_state_v1";
const HOST_ID = "inkdraw-floating-root";
const MIN_WIDTH = 360;
const MIN_HEIGHT = 280;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function getDefaultState(): WindowState {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = clamp(Math.round(vw * 0.56), 480, 960);
  const height = clamp(Math.round(vh * 0.72), 380, 720);
  const x = Math.max(16, vw - width - 24);
  const y = Math.max(16, Math.round((vh - height) / 2));
  return { x, y, width, height, opacity: 1 };
}

async function loadWindowState(): Promise<WindowState> {
  const fallback = getDefaultState();
  try {
    const res = await chrome.storage.local.get(WINDOW_STATE_KEY);
    const saved = res[WINDOW_STATE_KEY] as Partial<WindowState> | undefined;
    if (!saved) return fallback;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = clamp(saved.width ?? fallback.width, MIN_WIDTH, vw - 24);
    const height = clamp(saved.height ?? fallback.height, MIN_HEIGHT, vh - 24);
    const x = clamp(saved.x ?? fallback.x, 8, Math.max(8, vw - width - 8));
    const y = clamp(saved.y ?? fallback.y, 8, Math.max(8, vh - height - 8));
    const opacity = clamp(saved.opacity ?? 1, 0.35, 1);
    return { x, y, width, height, opacity };
  } catch {
    return fallback;
  }
}

function saveWindowState(state: WindowState): void {
  try {
    void chrome.storage.local.set({ [WINDOW_STATE_KEY]: state });
  } catch {
    // Ignore storage errors
  }
}

function mountFloatingBoard(): void {
  const existing = document.getElementById(HOST_ID);
  if (existing) {
    const toggle = (window as unknown as { __INKDRAW_TOGGLE__?: () => void })
      .__INKDRAW_TOGGLE__;
    if (toggle) toggle();
    return;
  }

  const host = document.createElement("div");
  host.id = HOST_ID;
  host.style.cssText =
    "position: fixed; inset: 0; width: 0; height: 0; z-index: 2147483647; pointer-events: none;";
  document.documentElement.appendChild(host);

  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
    }

    .panel {
      position: fixed;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      border: 1px solid rgba(15, 23, 42, 0.14);
      border-radius: 12px;
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.24), 0 4px 14px rgba(15, 23, 42, 0.10);
      overflow: hidden;
      pointer-events: auto;
      box-sizing: border-box;
      transition: box-shadow 0.18s ease;
    }

    .panel.hidden {
      display: none !important;
    }

    .panel.maximized {
      border-radius: 10px;
    }

    .titlebar {
      height: 38px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 10px 0 12px;
      background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%);
      border-bottom: 1px solid rgba(15, 23, 42, 0.08);
      cursor: grab;
      user-select: none;
      -webkit-user-select: none;
    }

    .titlebar:active {
      cursor: grabbing;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 7px;
      color: #0f172a;
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .brand-dot {
      width: 10px;
      height: 10px;
      border-radius: 3px;
      background: linear-gradient(135deg, #6366f1 0%, #4f46e5 100%);
      box-shadow: 0 1px 3px rgba(79, 70, 229, 0.4);
    }

    .brand-sub {
      font-size: 11px;
      font-weight: 400;
      color: #64748b;
    }

    .controls {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .opacity-wrap {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-right: 6px;
      padding: 2px 6px;
      border-radius: 6px;
      background: rgba(15, 23, 42, 0.04);
      color: #475569;
      font-size: 11px;
    }

    .opacity-slider {
      width: 56px;
      height: 4px;
      accent-color: #4f46e5;
      cursor: pointer;
      margin: 0;
    }

    .btn {
      width: 26px;
      height: 26px;
      border: none;
      border-radius: 6px;
      background: transparent;
      color: #475569;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
      transition: background 0.14s ease, color 0.14s ease;
    }

    .btn:hover {
      background: rgba(15, 23, 42, 0.08);
      color: #0f172a;
    }

    .btn.close:hover {
      background: #fee2e2;
      color: #dc2626;
    }

    .body {
      position: relative;
      flex: 1;
      width: 100%;
      height: 100%;
      background: #ffffff;
    }

    iframe {
      width: 100%;
      height: 100%;
      border: none;
      display: block;
      background: #ffffff;
    }

    /* Transparent overlay to prevent iframe from stealing mouse events while dragging/resizing */
    .drag-shield {
      position: absolute;
      inset: 0;
      display: none;
      z-index: 10;
      background: transparent;
    }

    .drag-shield.active {
      display: block;
    }

    /* Resize handles */
    .resize-handle {
      position: absolute;
      z-index: 20;
    }
    .resize-n { top: -3px; left: 8px; right: 8px; height: 6px; cursor: ns-resize; }
    .resize-s { bottom: -3px; left: 8px; right: 8px; height: 6px; cursor: ns-resize; }
    .resize-e { top: 8px; bottom: 8px; right: -3px; width: 6px; cursor: ew-resize; }
    .resize-w { top: 8px; bottom: 8px; left: -3px; width: 6px; cursor: ew-resize; }
    .resize-nw { top: -4px; left: -4px; width: 12px; height: 12px; cursor: nwse-resize; }
    .resize-ne { top: -4px; right: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
    .resize-sw { bottom: -4px; left: -4px; width: 12px; height: 12px; cursor: nesw-resize; }
    .resize-se { bottom: -4px; right: -4px; width: 14px; height: 14px; cursor: nwse-resize; }

    /* Minimized floating pill */
    .minimized-pill {
      position: fixed;
      right: 20px;
      bottom: 24px;
      display: none;
      align-items: center;
      gap: 8px;
      padding: 8px 14px;
      border-radius: 999px;
      background: #4f46e5;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      border: 1px solid rgba(255, 255, 255, 0.2);
      box-shadow: 0 10px 26px rgba(79, 70, 229, 0.35);
      cursor: pointer;
      pointer-events: auto;
      user-select: none;
      transition: transform 0.15s ease, background 0.15s ease;
    }

    .minimized-pill:hover {
      background: #4338ca;
      transform: translateY(-1px);
    }

    .minimized-pill.visible {
      display: inline-flex;
    }
  `;

  const panel = document.createElement("div");
  panel.className = "panel";

  const titlebar = document.createElement("div");
  titlebar.className = "titlebar";
  titlebar.innerHTML = `
    <div class="brand">
      <span class="brand-dot"></span>
      <span>InkDraw</span>
      <span class="brand-sub">Excalidraw 笔记板</span>
    </div>
    <div class="controls">
      <label class="opacity-wrap" title="调节画板透明度">
        <span>透明</span>
        <input class="opacity-slider" type="range" min="35" max="100" value="100" />
      </label>
      <button class="btn minimize" title="最小化到右下角">─</button>
      <button class="btn maximize" title="放大 / 还原">□</button>
      <button class="btn close" title="关闭画板 (再次点击插件图标可恢复)">✕</button>
    </div>
  `;

  const body = document.createElement("div");
  body.className = "body";

  const iframe = document.createElement("iframe");
  iframe.src = chrome.runtime.getURL("board.html");
  iframe.allow = "clipboard-read; clipboard-write";

  const dragShield = document.createElement("div");
  dragShield.className = "drag-shield";

  body.appendChild(iframe);
  body.appendChild(dragShield);

  panel.appendChild(titlebar);
  panel.appendChild(body);

  const directions = ["n", "s", "e", "w", "nw", "ne", "sw", "se"] as const;
  type Direction = (typeof directions)[number];
  for (const dir of directions) {
    const handle = document.createElement("div");
    handle.className = `resize-handle resize-${dir}`;
    handle.dataset.dir = dir;
    panel.appendChild(handle);
  }

  const minimizedPill = document.createElement("button");
  minimizedPill.className = "minimized-pill";
  minimizedPill.type = "button";
  minimizedPill.innerHTML = `<span>✏️</span><span>展开 InkDraw 画板</span>`;

  shadow.appendChild(style);
  shadow.appendChild(panel);
  shadow.appendChild(minimizedPill);

  let state: WindowState = getDefaultState();
  let isVisible = true;
  let isMinimized = false;
  let isMaximized = false;
  let preMaximizeState: WindowState | null = null;

  const opacitySlider = titlebar.querySelector(
    ".opacity-slider",
  ) as HTMLInputElement;
  const btnMinimize = titlebar.querySelector(".minimize") as HTMLButtonElement;
  const btnMaximize = titlebar.querySelector(".maximize") as HTMLButtonElement;
  const btnClose = titlebar.querySelector(".close") as HTMLButtonElement;

  function applyGeometry(): void {
    panel.style.left = `${state.x}px`;
    panel.style.top = `${state.y}px`;
    panel.style.width = `${state.width}px`;
    panel.style.height = `${state.height}px`;
    panel.style.opacity = `${state.opacity}`;
    opacitySlider.value = String(Math.round(state.opacity * 100));
  }

  function updateVisibility(): void {
    if (!isVisible) {
      panel.classList.add("hidden");
      minimizedPill.classList.remove("visible");
      return;
    }
    if (isMinimized) {
      panel.classList.add("hidden");
      minimizedPill.classList.add("visible");
    } else {
      panel.classList.remove("hidden");
      minimizedPill.classList.remove("visible");
    }
  }

  // Initialize from saved state
  void loadWindowState().then((loaded) => {
    state = loaded;
    applyGeometry();
    updateVisibility();
  });

  // Opacity control
  opacitySlider.addEventListener("input", () => {
    state.opacity = clamp(Number(opacitySlider.value) / 100, 0.35, 1);
    panel.style.opacity = `${state.opacity}`;
  });
  opacitySlider.addEventListener("change", () => {
    saveWindowState(state);
  });
  // Stop drag initiation when interacting with controls
  const controlsEl = titlebar.querySelector(".controls") as HTMLElement;
  controlsEl.addEventListener("mousedown", (e) => {
    e.stopPropagation();
  });

  // Minimize / Restore
  btnMinimize.addEventListener("click", () => {
    isMinimized = true;
    updateVisibility();
  });

  minimizedPill.addEventListener("click", () => {
    isMinimized = false;
    isVisible = true;
    updateVisibility();
  });

  // Maximize / Restore
  function toggleMaximize(): void {
    if (!isMaximized) {
      preMaximizeState = { ...state };
      const marginX = Math.max(16, Math.round(window.innerWidth * 0.04));
      const marginY = Math.max(16, Math.round(window.innerHeight * 0.04));
      state = {
        ...state,
        x: marginX,
        y: marginY,
        width: window.innerWidth - marginX * 2,
        height: window.innerHeight - marginY * 2,
      };
      isMaximized = true;
      panel.classList.add("maximized");
      btnMaximize.textContent = "❐";
    } else {
      if (preMaximizeState) {
        state = { ...preMaximizeState, opacity: state.opacity };
      }
      isMaximized = false;
      panel.classList.remove("maximized");
      btnMaximize.textContent = "□";
    }
    applyGeometry();
  }

  btnMaximize.addEventListener("click", toggleMaximize);
  titlebar.addEventListener("dblclick", (e) => {
    if ((e.target as HTMLElement).closest(".controls")) return;
    toggleMaximize();
  });

  // Close (hide panel; clicking extension icon restores it)
  btnClose.addEventListener("click", () => {
    isVisible = false;
    isMinimized = false;
    updateVisibility();
  });

  // Dragging
  titlebar.addEventListener("mousedown", (e) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest(".controls")) return;
    if (isMaximized) return;

    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const origX = state.x;
    const origY = state.y;

    dragShield.classList.add("active");

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const maxX = Math.max(0, window.innerWidth - 120);
      const maxY = Math.max(0, window.innerHeight - 48);
      state.x = clamp(origX + dx, -state.width + 120, maxX);
      state.y = clamp(origY + dy, 0, maxY);
      applyGeometry();
    };

    const onUp = () => {
      dragShield.classList.remove("active");
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      saveWindowState(state);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  // Resizing
  panel.addEventListener("mousedown", (e) => {
    const target = e.target as HTMLElement;
    const dir = target.dataset.dir as Direction | undefined;
    if (!dir || e.button !== 0) return;

    e.preventDefault();
    e.stopPropagation();

    if (isMaximized) {
      isMaximized = false;
      panel.classList.remove("maximized");
      btnMaximize.textContent = "□";
    }

    const startX = e.clientX;
    const startY = e.clientY;
    const orig = { ...state };

    dragShield.classList.add("active");

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      let { x, y, width, height } = orig;

      if (dir.includes("e")) {
        width = clamp(orig.width + dx, MIN_WIDTH, vw - orig.x - 4);
      }
      if (dir.includes("s")) {
        height = clamp(orig.height + dy, MIN_HEIGHT, vh - orig.y - 4);
      }
      if (dir.includes("w")) {
        const nextWidth = clamp(orig.width - dx, MIN_WIDTH, orig.x + orig.width - 4);
        x = orig.x + (orig.width - nextWidth);
        width = nextWidth;
      }
      if (dir.includes("n")) {
        const nextHeight = clamp(orig.height - dy, MIN_HEIGHT, orig.y + orig.height - 4);
        y = orig.y + (orig.height - nextHeight);
        height = nextHeight;
      }

      state.x = x;
      state.y = y;
      state.width = width;
      state.height = height;
      applyGeometry();
    };

    const onUp = () => {
      dragShield.classList.remove("active");
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
      saveWindowState(state);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  });

  // Keep panel inside viewport if browser window resizes
  window.addEventListener("resize", () => {
    if (isMaximized) {
      const marginX = Math.max(16, Math.round(window.innerWidth * 0.04));
      const marginY = Math.max(16, Math.round(window.innerHeight * 0.04));
      state.x = marginX;
      state.y = marginY;
      state.width = window.innerWidth - marginX * 2;
      state.height = window.innerHeight - marginY * 2;
    } else {
      state.width = clamp(state.width, MIN_WIDTH, Math.max(MIN_WIDTH, window.innerWidth - 16));
      state.height = clamp(state.height, MIN_HEIGHT, Math.max(MIN_HEIGHT, window.innerHeight - 16));
      state.x = clamp(state.x, 8, Math.max(8, window.innerWidth - state.width - 8));
      state.y = clamp(state.y, 8, Math.max(8, window.innerHeight - state.height - 8));
    }
    applyGeometry();
  });

  // Expose global toggle for background service worker
  (window as unknown as { __INKDRAW_TOGGLE__?: () => void }).__INKDRAW_TOGGLE__ =
    () => {
      if (!isVisible) {
        isVisible = true;
        isMinimized = false;
      } else if (isMinimized) {
        isMinimized = false;
      } else {
        isVisible = false;
      }
      updateVisibility();
    };
}

mountFloatingBoard();
