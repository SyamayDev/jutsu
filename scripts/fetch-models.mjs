// Downloads the official MediaPipe models into public/models (skips files that
// already exist with a non-zero size) and writes public/models/manifest.json
// with byte sizes and content hashes. Cross-platform (Node 20+).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const destDir = join(root, 'public', 'models');

const MODELS = [
  {
    file: 'hand_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
  },
  {
    file: 'selfie_segmenter.tflite',
    url: 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite',
  },
  {
    file: 'face_landmarker.task',
    url: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
  },
];

mkdirSync(destDir, { recursive: true });

let failed = false;
for (const { file, url } of MODELS) {
  const dest = join(destDir, file);
  if (existsSync(dest) && statSync(dest).size > 0) {
    console.log(`[models] ${file} already present, skipping`);
    continue;
  }
  console.log(`[models] downloading ${file} ...`);
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) throw new Error(`empty response for ${url}`);
    writeFileSync(dest, buf);
    console.log(`[models] ${file}: ${(buf.length / 1024 / 1024).toFixed(2)} MB`);
  } catch (err) {
    failed = true;
    console.error(`[models] failed to download ${file}: ${err instanceof Error ? err.message : err}`);
  }
}

// Size drives the progress bar; the short content hash is used as a cache-busting
// query string because /models/* is served with an immutable cache header.
const files = {};
for (const { file } of MODELS) {
  const p = join(destDir, file);
  if (!existsSync(p)) continue;
  const data = readFileSync(p);
  files[file] = { size: data.length, hash: createHash('sha256').update(data).digest('hex').slice(0, 10) };
}
writeFileSync(join(destDir, 'manifest.json'), JSON.stringify({ files }, null, 2) + '\n');

if (failed) {
  console.error('[models] some downloads failed. See https://ai.google.dev/edge/mediapipe for current URLs.');
  process.exit(1);
}
