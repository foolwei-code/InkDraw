import { build as viteBuild } from "vite";
import { build as esbuild } from "esbuild";
import { cpSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const root = process.cwd();
const distDir = resolve(root, "dist");

// 1. Ensure icons exist
execFileSync(process.execPath, [resolve(root, "scripts", "generate-icons.mjs")], {
  stdio: "inherit",
});

// 2. Build board.html + React + Excalidraw via Vite
console.log("Building Excalidraw board via Vite...");
await viteBuild({ configFile: resolve(root, "vite.config.ts") });

// 3. Build background service worker & content script as self-contained IIFE bundles
console.log("Building background.js and content.js via esbuild...");
await Promise.all([
  esbuild({
    entryPoints: [resolve(root, "src", "background", "index.ts")],
    bundle: true,
    format: "iife",
    target: "chrome120",
    outfile: resolve(distDir, "background.js"),
    minify: true,
  }),
  esbuild({
    entryPoints: [resolve(root, "src", "content", "index.ts")],
    bundle: true,
    format: "iife",
    target: "chrome120",
    outfile: resolve(distDir, "content.js"),
    minify: true,
  }),
]);

// 4. Copy local Excalidraw font/assets so nothing tries to fetch from external CDNs
const excalidrawDist = resolve(
  root,
  "node_modules",
  "@excalidraw",
  "excalidraw",
  "dist",
);

const assetCandidates = [
  { src: resolve(excalidrawDist, "prod", "fonts"), dest: resolve(distDir, "fonts") },
  { src: resolve(excalidrawDist, "excalidraw-assets"), dest: resolve(distDir, "excalidraw-assets") },
];

for (const { src, dest } of assetCandidates) {
  if (existsSync(src)) {
    mkdirSync(dest, { recursive: true });
    cpSync(src, dest, { recursive: true });
    console.log(`Copied Excalidraw assets: ${src} -> ${dest}`);
  }
}

console.log("InkDraw Chrome extension built successfully in dist/");
