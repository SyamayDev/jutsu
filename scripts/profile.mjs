// Per-tier performance profile in simulation mode: the heaviest scenes (Tajū clones,
// clone combo, Chakra aura, Rasenshuriken, Katon) on each quality tier, with and
// without CPU throttling (≈ a mid-range phone), plus the automatic tier under load.
//   npm run build && node scripts/profile.mjs        (add `real` for the MediaPipe pipeline only)
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { preview } from 'vite';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('[profile] dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

const PORT = 4175;
const server = await preview({
  root,
  logLevel: 'warn',
  preview: { port: PORT, strictPort: true, open: false },
});
const browser = await chromium.launch({
  args: [
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    '--use-angle=default',
    '--ignore-gpu-blocklist',
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
  ],
});

const WORKLOAD = ['6', 'k', '0', '1', '9', '8'];

async function run(quality, throttle) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  await ctx.addInitScript((q) => {
    localStorage.setItem('ninjutsu:v1:tutorial', 'done');
    localStorage.setItem(
      'ninjutsu:v1:settings',
      JSON.stringify({ v: 1, data: { quality: q, clonePersistSec: 8 } }),
    );
  }, quality);
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/?sim=1&debug=0`);
  await page.locator('[data-action=begin]').click();
  await page.waitForFunction(() => (window.__NINJUTSU__?.frames ?? 0) > 30, null, { timeout: 120_000 });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.waitForTimeout(1500);

  const samples = [];
  const tiers = [];
  let stop = false;
  const sampler = (async () => {
    while (!stop) {
      const s = await page.evaluate(() => ({
        fps: window.__NINJUTSU__.fps,
        ms: window.__NINJUTSU__.frameMs,
        tier: window.__NINJUTSU__.tier,
      }));
      samples.push(s);
      if (tiers.at(-1) !== s.tier) tiers.push(s.tier);
      await page.waitForTimeout(250);
    }
  })();
  for (const key of WORKLOAD) {
    await page.evaluate((k) => window.__NINJUTSU__.play(k), key);
    await page.waitForFunction(() => !window.__NINJUTSU__.scenario, null, { timeout: 60_000 });
  }
  await page.waitForTimeout(1500);
  stop = true;
  await sampler;
  const info = await page.evaluate(() => window.__NINJUTSU__.renderInfo);
  await ctx.close();

  const fps = samples.map((s) => s.fps).sort((a, b) => a - b);
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  return {
    quality,
    throttle: `${throttle}×`,
    'fps avg': avg(fps).toFixed(1),
    'fps p10': fps[Math.floor(fps.length * 0.1)].toFixed(1),
    'frame ms avg': avg(samples.map((s) => s.ms)).toFixed(2),
    'frame ms max': Math.max(...samples.map((s) => s.ms)).toFixed(2),
    tiers: tiers.join(' → '),
    textures: info?.textures ?? '-',
  };
}

const realOnly = process.argv.includes('real');
const rows = [];
for (const throttle of realOnly ? [] : [1, 4]) {
  for (const quality of ['low', 'medium', 'high']) {
    const r = await run(quality, throttle);
    rows.push(r);
    console.log(
      `[profile] ${quality} @ ${throttle}× CPU: ${r['fps avg']} fps, ${r['frame ms avg']} ms/frame`,
    );
  }
}
if (!realOnly) {
  rows.push(await run('auto', 6));
  console.table(rows);
}

/** Real MediaPipe pipeline on the fake camera: inference cost per model. */
async function realPipeline(throttle) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, permissions: ['camera'] });
  await ctx.addInitScript(() => localStorage.setItem('ninjutsu:v1:tutorial', 'done'));
  const page = await ctx.newPage();
  await page.goto(`http://localhost:${PORT}/?debug=1`);
  await page.locator('[data-action=begin]').click();
  await page.waitForFunction(() => (window.__NINJUTSU__?.inferences ?? 0) > 30, null, { timeout: 120_000 });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });
  await page.waitForTimeout(1500);
  const samples = [];
  for (let i = 0; i < 24; i++) {
    samples.push(
      await page.evaluate(() => ({
        fps: window.__NINJUTSU__.fps,
        infer: window.__NINJUTSU__.inferFps,
        ...window.__NINJUTSU__.modelMs,
        delegate: window.__NINJUTSU__.delegate,
      })),
    );
    await page.waitForTimeout(250);
  }
  await ctx.close();
  const avg = (k) => (samples.reduce((x, y) => x + y[k], 0) / samples.length).toFixed(1);
  return {
    throttle: `${throttle}×`,
    delegate: samples.at(-1).delegate,
    'render fps': avg('fps'),
    'inference fps': avg('infer'),
    'hand ms': avg('hand'),
    'seg ms': avg('seg'),
  };
}
console.table([await realPipeline(1), await realPipeline(4)]);

await browser.close();
await server.close();
