import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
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

/**
 * Social previews (og:image) need absolute URLs, but the domain is only known at
 * deploy time: `SITE_URL` wins, otherwise Vercel's production domain (a system
 * environment variable available during the build). Local builds stay relative.
 */
export function siteUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const raw =
    env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  return /^https?:\/\/[^\s"'<>]+$/.test(raw) ? raw.replace(/\/+$/, '') : null;
}

function absoluteSocialUrls(): Plugin {
  return {
    name: 'ninjutsu-social-urls',
    transformIndexHtml(html) {
      const base = siteUrl();
      if (!base) return html;
      return html
        .replace('content="/og-image.png"', `content="${base}/og-image.png"`)
        .replace(
          '<meta property="og:type"',
          `<meta property="og:url" content="${base}/" />\n    <meta property="og:type"`,
        );
    },
  };
}

export default defineConfig({
  plugins: [absoluteSocialUrls(), ...(useHttps ? [basicSsl()] : [])],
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
