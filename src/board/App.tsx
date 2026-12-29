import { useCallback, useEffect, useRef, useState } from "react";
import { CaptureUpdateAction, Excalidraw } from "@excalidraw/excalidraw";
import type {
  AppState,
  BinaryFiles,
  ExcalidrawImperativeAPI,
  ExcalidrawInitialDataState,
} from "@excalidraw/excalidraw/types";

const SCENE_STORAGE_KEY = "inkdraw_global_scene_v1";
const FILES_STORAGE_KEY = "inkdraw_global_files_v1";

const UI_OPTIONS = {
  canvasActions: {
    loadScene: true,
    saveToActiveFile: false,
    export: { saveFileToDisk: true },
    saveAsImage: true,
  },
} as const;

interface StoredAppState {
  viewBackgroundColor: string;
  theme: AppState["theme"];
}

interface StoredScene {
  elements: readonly Record<string, unknown>[];
  appState: StoredAppState;
  updatedAt: number;
  sourceId: string;
}

const INSTANCE_ID =
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const hasChromeStorage = (): boolean =>
  typeof chrome !== "undefined" && Boolean(chrome.storage?.local);

function isUserInteracting(appState: AppState): boolean {
  return Boolean(
    appState.newElement ||
      appState.selectedElementsAreBeingDragged ||
      appState.resizingElement ||
      appState.editingLinearElement ||
      appState.multiElement ||
      appState.selectionElement,
  );
}

function getSceneSignature(
  elements: readonly Record<string, unknown>[],
  appState?: Partial<StoredAppState>,
): string {
  let hash = `${elements.length}`;
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    hash += `|${String(el.id ?? "")}:${String(el.version ?? 0)}:${String(el.versionNonce ?? 0)}:${String(el.isDeleted ?? false)}`;
  }
  const bg = appState?.viewBackgroundColor ?? "#ffffff";
  const theme = appState?.theme ?? "light";
  return `${hash}::${bg}|${theme}`;
}

function cloneElements(
  elements: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  try {
    return structuredClone(elements) as Record<string, unknown>[];
  } catch {
    return JSON.parse(JSON.stringify(elements)) as Record<string, unknown>[];
  }
}

async function loadGlobalData(): Promise<{
  scene: StoredScene | null;
  files: BinaryFiles | null;
}> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get([
      SCENE_STORAGE_KEY,
      FILES_STORAGE_KEY,
    ]);
    return {
      scene: (result[SCENE_STORAGE_KEY] as StoredScene | undefined) ?? null,
      files: (result[FILES_STORAGE_KEY] as BinaryFiles | undefined) ?? null,
    };
  }

  try {
    const rawScene = localStorage.getItem(SCENE_STORAGE_KEY);
    const rawFiles = localStorage.getItem(FILES_STORAGE_KEY);
    return {
      scene: rawScene ? (JSON.parse(rawScene) as StoredScene) : null,
      files: rawFiles ? (JSON.parse(rawFiles) as BinaryFiles) : null,
    };
  } catch {
    return { scene: null, files: null };
  }
}

async function saveGlobalData(
  scene: StoredScene,
  filesToSave?: BinaryFiles,
): Promise<void> {
  if (hasChromeStorage()) {
    const payload: Record<string, unknown> = {
      [SCENE_STORAGE_KEY]: scene,
    };
    if (filesToSave) {
      payload[FILES_STORAGE_KEY] = filesToSave;
    }
    await chrome.storage.local.set(payload);
    return;
  }

  try {
    localStorage.setItem(SCENE_STORAGE_KEY, JSON.stringify(scene));
    if (filesToSave) {
      localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(filesToSave));
    }
  } catch {
    // Ignore localStorage quota errors in non-extension dev preview
  }
}

export default function App() {
  const [excalidrawAPI, setExcalidrawAPI] =
    useState<ExcalidrawImperativeAPI | null>(null);
  const [initialData, setInitialData] =
    useState<ExcalidrawInitialDataState | null>(null);
  const [ready, setReady] = useState(false);

  const badgeElRef = useRef<HTMLDivElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const badgeTimerRef = useRef<number | null>(null);
  const lastSavedSignatureRef = useRef<string>("");
  const lastSavedFileKeysRef = useRef<string>("");
  const lastSyncedUpdatedAtRef = useRef<number>(0);
  const isInteractingRef = useRef<boolean>(false);
  const isApplyingExternalRef = useRef<boolean>(false);
  const pendingPayloadRef = useRef<{
    scene: StoredScene;
    signature: string;
    files?: BinaryFiles;
  } | null>(null);

  // Update badge directly on DOM to avoid re-rendering <Excalidraw> during drawing
  const flashBadge = useCallback((text: string) => {
    const el = badgeElRef.current;
    if (!el) return;
    el.textContent = text;
    el.classList.add("visible");
    if (badgeTimerRef.current !== null) {
      window.clearTimeout(badgeTimerRef.current);
    }
    badgeTimerRef.current = window.setTimeout(() => {
      el.classList.remove("visible");
    }, 1200);
  }, []);

  // Load initial global scene on mount
  useEffect(() => {
    let active = true;
    loadGlobalData()
      .then(({ scene, files }) => {
        if (!active) return;
        if (scene) {
          const normalizedAppState: StoredAppState = {
            viewBackgroundColor:
              scene.appState?.viewBackgroundColor ?? "#ffffff",
            theme: scene.appState?.theme ?? "light",
          };
          const elements = scene.elements ?? [];
          lastSavedSignatureRef.current = getSceneSignature(
            elements,
            normalizedAppState,
          );
          lastSyncedUpdatedAtRef.current = scene.updatedAt ?? 0;
          if (files) {
            lastSavedFileKeysRef.current = Object.keys(files).sort().join(",");
          }
          setInitialData({
            elements:
              elements as unknown as ExcalidrawInitialDataState["elements"],
            appState: normalizedAppState,
            files: files ?? undefined,
          });
        } else {
          const defaultAppState: StoredAppState = {
            viewBackgroundColor: "#ffffff",
            theme: "light",
          };
          lastSavedSignatureRef.current = getSceneSignature(
            [],
            defaultAppState,
          );
          setInitialData({
            elements: [],
            appState: defaultAppState,
          });
        }
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        setInitialData({ elements: [] });
        setReady(true);
      });

    return () => {
      active = false;
    };
  }, []);

  // Listen for real-time updates from other tabs
  useEffect(() => {
    if (!hasChromeStorage() || !excalidrawAPI) return;

    const handleStorageChange = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (areaName !== "local") return;

      const filesChange = changes[FILES_STORAGE_KEY];
      if (filesChange?.newValue) {
        const newFiles = filesChange.newValue as BinaryFiles;
        const fileList = Object.values(newFiles);
        if (fileList.length > 0) {
          excalidrawAPI.addFiles(fileList);
          lastSavedFileKeysRef.current = Object.keys(newFiles).sort().join(",");
        }
      }

      const sceneChange = changes[SCENE_STORAGE_KEY];
      if (!sceneChange?.newValue) return;
      const incoming = sceneChange.newValue as StoredScene;

      // Ignore our own writes or stale writes
      if (incoming.sourceId === INSTANCE_ID) return;
      if ((incoming.updatedAt ?? 0) <= lastSyncedUpdatedAtRef.current) return;

      // Never interrupt an active drawing stroke or overwrite unsaved local edits
      if (isInteractingRef.current || pendingPayloadRef.current !== null) {
        return;
      }

      const normalizedAppState: StoredAppState = {
        viewBackgroundColor:
          incoming.appState?.viewBackgroundColor ?? "#ffffff",
        theme: incoming.appState?.theme ?? "light",
      };
      const incomingElements = incoming.elements ?? [];
      const incomingSig = getSceneSignature(
        incomingElements,
        normalizedAppState,
      );

      if (incomingSig === lastSavedSignatureRef.current) {
        lastSyncedUpdatedAtRef.current = incoming.updatedAt;
        return;
      }

      isApplyingExternalRef.current = true;
      lastSavedSignatureRef.current = incomingSig;
      lastSyncedUpdatedAtRef.current = incoming.updatedAt;

      try {
        excalidrawAPI.updateScene({
          elements:
            incomingElements as unknown as Parameters<
              ExcalidrawImperativeAPI["updateScene"]
            >[0]["elements"],
          appState: normalizedAppState,
          captureUpdate: CaptureUpdateAction.NEVER,
        });
        flashBadge("已同步其他标签页笔记");
      } finally {
        // Release flag on next animation frame; signature match also prevents echo writes
        window.requestAnimationFrame(() => {
          isApplyingExternalRef.current = false;
        });
      }
    };

    chrome.storage.onChanged.addListener(handleStorageChange);
    return () => {
      chrome.storage.onChanged.removeListener(handleStorageChange);
    };
  }, [excalidrawAPI, flashBadge]);

  // Flush pending save before tab/iframe hides
  useEffect(() => {
    const flushNow = () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingPayloadRef.current) {
        const { scene, signature, files } = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        lastSavedSignatureRef.current = signature;
        lastSyncedUpdatedAtRef.current = scene.updatedAt;
        if (files) {
          lastSavedFileKeysRef.current = Object.keys(files).sort().join(",");
        }
        void saveGlobalData(scene, files);
      }
    };

    window.addEventListener("pagehide", flushNow);
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      flushNow();
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const handleChange = useCallback(
    (
      elements: readonly Record<string, unknown>[],
      appState: AppState,
      files: BinaryFiles,
    ) => {
      const interacting = isUserInteracting(appState);
      isInteractingRef.current = interacting;

      if (isApplyingExternalRef.current) return;

      // Wait until the user finishes the current stroke/drag before saving
      if (interacting) {
        if (saveTimerRef.current !== null) {
          window.clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        return;
      }

      const normalizedAppState: StoredAppState = {
        viewBackgroundColor: appState.viewBackgroundColor ?? "#ffffff",
        theme: appState.theme ?? "light",
      };

      const fullSig = getSceneSignature(elements, normalizedAppState);
      const fileKeys = Object.keys(files).sort().join(",");
      const filesChanged = fileKeys !== lastSavedFileKeysRef.current;

      if (fullSig === lastSavedSignatureRef.current && !filesChanged) {
        return;
      }

      const now = Date.now();
      const scene: StoredScene = {
        elements: cloneElements(elements),
        appState: normalizedAppState,
        updatedAt: now,
        sourceId: INSTANCE_ID,
      };

      pendingPayloadRef.current = {
        scene,
        signature: fullSig,
        files: filesChanged ? files : undefined,
      };

      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (isInteractingRef.current) return;

        const payload = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        if (!payload) return;

        lastSavedSignatureRef.current = payload.signature;
        lastSyncedUpdatedAtRef.current = payload.scene.updatedAt;
        if (payload.files) {
          lastSavedFileKeysRef.current = Object.keys(payload.files)
            .sort()
            .join(",");
        }

        void saveGlobalData(payload.scene, payload.files).then(() => {
          flashBadge("已自动保存");
        });
      }, 300);
    },
    [flashBadge],
  );

  if (!ready || !initialData) {
    return <div className="inkdraw-loading">正在加载 InkDraw 画板...</div>;
  }

  return (
    <div className="inkdraw-board-root">
      <Excalidraw
        excalidrawAPI={setExcalidrawAPI}
        initialData={initialData}
        onChange={handleChange}
        langCode="zh-CN"
        UIOptions={UI_OPTIONS}
      />
      <div ref={badgeElRef} className="inkdraw-save-badge" />
    </div>
  );
}
