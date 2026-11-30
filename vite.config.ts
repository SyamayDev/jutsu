import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

// HTTPS (self-signed) is only needed when the dev server is opened from another
// device on the LAN (`npm run dev -- --host`): browsers allow the camera on
// https or localhost only.
const useHttps = process.argv.includes('--host') || process.env.HTTPS === '1';

interface AssetEntry {
  size: number;
  version: string;
}

function readJson(path: string): unknown {
  try {
    return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
  } catch {
    return null;
  }
}

/** Expected byte sizes (progress bar) and cache-busting versions of the self-hosted assets. */
export function assetManifest(): Record<string, AssetEntry> {
  const out: Record<string, AssetEntry> = {};
  const wasm = readJson('public/mediapipe/wasm/manifest.json') as {
    version?: string;
    files?: Record<string, number>;
  } | null;
  const pkg = readJson('node_modules/@mediapipe/tasks-vision/package.json') as { version?: string } | null;
  const wasmVersion = pkg?.version ?? wasm?.version ?? '0';
  for (const [name, size] of Object.entries(wasm?.files ?? {})) {
    out[`mediapipe/wasm/${name}`] = { size, version: wasmVersion };
  }
  const models = readJson('public/models/manifest.json') as {
    files?: Record<string, { size: number; hash: string }>;
  } | null;
  for (const [name, info] of Object.entries(models?.files ?? {})) {
    out[`models/${name}`] = { size: info.size, version: info.hash };
  }
  return out;
}

export default defineConfig({
  plugins: useHttps ? [basicSsl()] : [],
  define: {
    __ASSETS__: JSON.stringify(assetManifest()),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '1.0.0'),
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    // three.js + MediaPipe live in a lazily loaded engine chunk.
    chunkSizeWarningLimit: 1200,
    assetsInlineLimit: 0,
  },
  server: {
    port: 5173,
  },
  preview: {
    port: 4173,
  },
});
