// Copies the MediaPipe Tasks Vision WASM runtime from node_modules into
// public/mediapipe/wasm so it is self-hosted and always matches the JS package
// version. Runs on postinstall and before dev/build. Cross-platform (Node only).
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pkgDir = join(root, 'node_modules', '@mediapipe', 'tasks-vision');
const srcDir = join(pkgDir, 'wasm');
const destDir = join(root, 'public', 'mediapipe', 'wasm');
// Only the classic (non-ES-module) runtime is loaded by the app.
const FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

if (!existsSync(srcDir)) {
  console.warn('[copy-wasm] @mediapipe/tasks-vision is not installed yet, skipping.');
  process.exit(0);
}

const version = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')).version;
const manifestPath = join(destDir, 'manifest.json');

function upToDate() {
  if (!existsSync(manifestPath)) return false;
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (manifest.version !== version) return false;
    return FILES.every((f) => {
      const p = join(destDir, f);
      return existsSync(p) && statSync(p).size === statSync(join(srcDir, f)).size;
    });
  } catch {
    return false;
  }
}

if (upToDate()) {
  process.exit(0);
}

mkdirSync(destDir, { recursive: true });
const sizes = {};
for (const f of FILES) {
  copyFileSync(join(srcDir, f), join(destDir, f));
  sizes[f] = statSync(join(destDir, f)).size;
}
writeFileSync(manifestPath, JSON.stringify({ version, files: sizes }, null, 2) + '\n');
console.log(`[copy-wasm] MediaPipe WASM ${version} copied to public/mediapipe/wasm`);
