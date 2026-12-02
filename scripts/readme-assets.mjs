// Generates the README / social images from the real app running in simulation
// mode (synthetic hands, the same pipeline the E2E tests use), plus the banner
// and og-image with the Noto Serif JP glyphs embedded.
//   npm run build && node scripts/readme-assets.mjs        (or: npm run assets:readme)
// Output: docs/images/*  and  public/og-image.png
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';
import gifenc from 'gifenc';
import { preview } from 'vite';
import { isJapanese, parseFaces } from './gen-font-subset.mjs';

// gifenc ships CommonJS without named ESM exports.
const { GIFEncoder, applyPalette, quantize } = gifenc;

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'docs', 'images');
mkdirSync(out, { recursive: true });
if (!existsSync(join(root, 'dist', 'index.html'))) {
  console.error('[assets] dist/ is missing — run `npm run build` first.');
  process.exit(1);
}

const only = process.argv.slice(2);
const want = (name) => only.length === 0 || only.some((a) => a === name || a.startsWith(`${name}=`));
/** `stills=rasenshuriken,throw` limits a section to some ids. */
const pick = (name, id) => {
  const arg = only.find((a) => a.startsWith(`${name}=`));
  return (
    !arg ||
    arg
      .slice(name.length + 1)
      .split(',')
      .includes(id)
  );
};

// ───────── fonts embedded as data URLs (about:blank cannot load file:// fonts) ─────────

const fontPkg = join(root, 'node_modules', '@fontsource', 'noto-serif-jp');
const interFile = join(
  root,
  'node_modules',
  '@fontsource-variable',
  'inter',
  'files',
  'inter-latin-wght-normal.woff2',
);
const dataUrl = (file) => `data:font/woff2;base64,${readFileSync(file).toString('base64')}`;

/** @font-face rules for exactly the Japanese glyphs that appear in `text`. */
function jpFontFaces(text, weights = [700, 900]) {
  const cps = new Set(
    [...text].map((c) => c.codePointAt(0)).filter((cp) => cp !== undefined && isJapanese(cp)),
  );
  let css = '';
  for (const w of weights) {
    const faces = parseFaces(readFileSync(join(fontPkg, `${w}.css`), 'utf8'));
    for (const f of faces) {
      if (![...cps].some((c) => f.ranges.some(([lo, hi]) => c >= lo && c <= hi))) continue;
      css += `@font-face{font-family:'NSJP';font-weight:${w};src:url(${dataUrl(join(fontPkg, 'files', f.file))}) format('woff2');unicode-range:${f.range};}\n`;
    }
  }
  return (
    css +
    `@font-face{font-family:'InterV';font-weight:100 900;src:url(${dataUrl(interFile)}) format('woff2');}\n`
  );
}

// ───────── PNG decode (Playwright screenshots: 8-bit RGB/RGBA, not interlaced) ─────────

function decodePng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let bpp = 0;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[12] !== 0 || (data[9] !== 2 && data[9] !== 6))
        throw new Error('unsupported PNG');
      bpp = data[9] === 6 ? 4 : 3;
    } else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    pos += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * bpp;
  const rgba = new Uint8Array(width * height * 4);
  let prev = new Uint8Array(stride);
  let cur = new Uint8Array(stride);
  for (let y = 0; y < height; y++) {
    const base = y * (stride + 1);
    const filter = raw[base];
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? cur[x - bpp] : 0;
      const b = prev[x];
      const c = x >= bpp ? prev[x - bpp] : 0;
      let v = raw[base + 1 + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      cur[x] = v & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      rgba[o] = cur[x * bpp];
      rgba[o + 1] = cur[x * bpp + 1];
      rgba[o + 2] = cur[x * bpp + 2];
      rgba[o + 3] = 255;
    }
    [prev, cur] = [cur, prev];
  }
  return { width, height, data: rgba };
}

// ───────── GIF: global palette from sampled frames, unchanged pixels transparent ─────────

function writeGif(frames, file) {
  const { width, height } = frames[0];
  const px = width * height * 4;
  const samples = Math.min(frames.length, 10);
  const sample = new Uint8Array(px * samples);
  for (let i = 0; i < samples; i++)
    sample.set(frames[Math.floor((i * frames.length) / samples)].data, i * px);
  const palette = quantize(sample, 255);
  const transparent = palette.length;
  const full = [...palette, [0, 0, 0]];
  const gif = GIFEncoder();
  let prev = null;
  for (let i = 0; i < frames.length; i++) {
    const index = applyPalette(frames[i].data, palette);
    let frame = index;
    if (prev) {
      frame = new Uint8Array(index);
      for (let p = 0; p < frame.length; p++) if (index[p] === prev[p]) frame[p] = transparent;
    }
    const next = frames[i + 1];
    const delay = next ? next.t - frames[i].t : 1200;
    gif.writeFrame(frame, width, height, {
      palette: i === 0 ? full : undefined,
      delay: Math.max(30, delay),
      transparent: i > 0,
      transparentIndex: transparent,
      dispose: 1,
      repeat: 0,
    });
    prev = index;
  }
  gif.finish();
  writeFileSync(file, gif.bytes());
  return statSync(file).size;
}

// ───────── server + browser ─────────

const PORT = 4174;
const server = await preview({
  root,
  logLevel: 'warn',
  preview: { port: PORT, strictPort: true, open: false },
});
const base = `http://localhost:${PORT}`;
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

const HIDE_CHROME = '.topbar,.actionbar,.hud,.toasts,.tutorial{visibility:hidden!important}';
const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

async function newPage({ width, height, dpr = 1, lang = 'en', settings = {}, extra = {}, mobile = false }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    isMobile: mobile,
    hasTouch: mobile,
    locale: lang === 'id' ? 'id-ID' : 'en-US',
    permissions: ['camera'],
  });
  await ctx.addInitScript(
    ({ lang, settings, extra }) => {
      if (sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      localStorage.setItem('ninjutsu:v1:lang', lang);
      localStorage.setItem('ninjutsu:v1:tutorial', 'done');
      localStorage.setItem('ninjutsu:v1:settings', JSON.stringify({ v: 1, data: settings }));
      for (const [k, v] of Object.entries(extra)) localStorage.setItem(`ninjutsu:v1:${k}`, JSON.stringify(v));
    },
    { lang, settings, extra },
  );
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error('[page]', e.message));
  return page;
}

async function startSim(page) {
  await page.goto(`${base}/?sim=1&debug=0`);
  await page.locator('[data-action=begin]').click();
  await page.waitForFunction(() => (window.__NINJUTSU__?.frames ?? 0) > 20, null, { timeout: 120_000 });
  await page.waitForTimeout(1500); // the background plate learns the room
}

const play = (page, key) =>
  page.evaluate((k) => {
    const n = window.__NINJUTSU__;
    const t = n.now();
    n.play(k);
    return t;
  }, key);

async function waitPhase(page, id, since, sub) {
  await page.waitForFunction(
    ([jid, s, fire]) =>
      window.__NINJUTSU__
        .transitions(s)
        .some((x) => x.id === jid && (fire ? x.sub === 'fire' : x.phase === 'active')),
    [id, since, sub === 'fire'],
    { timeout: 30_000 },
  );
}

const waitAllIdle = (page) =>
  page.waitForFunction(
    () => {
      const j = window.__NINJUTSU__.jutsu;
      return !!j && !window.__NINJUTSU__.scenario && Object.values(j).every((x) => x.phase === 'idle');
    },
    null,
    { timeout: 60_000 },
  );

// ───────── 1. banner + og-image ─────────

const swirl = readFileSync(join(root, 'public', 'icons', 'icon.svg'), 'utf8').replace(
  /width="\d+" height="\d+"/,
  '',
);
const STRIP = [
  ['螺旋手裏剣', '#5cc8ff'],
  ['千鳥', '#b9c6ff'],
  ['影分身', '#e8eef6'],
  ['変わり身', '#c9a27a'],
  ['大玉螺旋丸', '#8fdcff'],
  ['豪火球', '#ff7a1a'],
  ['九尾', '#ffc94d'],
];

function brandHtml({ w, h, iconSize, titleSize, tagline, strip }) {
  const text = `忍術${STRIP.map(([k]) => k).join('')}`;
  return `<html><head><style>${jpFontFaces(text)}
*{box-sizing:border-box}
body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:InterV,sans-serif;color:#e8eef6;
background:radial-gradient(${w * 0.7}px ${h * 0.85}px at 28% 48%,#14283d,#0b1119 62%,#0a0d12)}
.grain{position:absolute;inset:0;opacity:.08;background-image:radial-gradient(rgba(255,255,255,.5) 1px,transparent 1px);background-size:3px 3px}
.ghost{position:absolute;right:-40px;bottom:-110px;font:900 ${h * 0.78}px NSJP,serif;color:rgba(92,200,255,.045);letter-spacing:-.04em}
.wrap{position:absolute;inset:0;display:flex;align-items:center;gap:${w * 0.045}px;padding:0 ${w * 0.075}px}
.icon{width:${iconSize}px;height:${iconSize}px;flex:none;filter:drop-shadow(0 0 70px rgba(92,200,255,.35))}
.icon svg{width:100%;height:100%}
h1{margin:0;font:900 ${titleSize}px/1 NSJP,serif;letter-spacing:.04em;background:linear-gradient(175deg,#fff 15%,#c8ecff 52%,#5cc8ff 88%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 0 30px rgba(92,200,255,.25))}
.latin{margin-top:${titleSize * 0.08}px;font-size:${titleSize * 0.16}px;font-weight:600;letter-spacing:.62em;color:#8a97a8;text-transform:uppercase}
p{margin:${titleSize * 0.16}px 0 0;font-size:${titleSize * 0.165}px;line-height:1.35;color:#c3cfdd;max-width:${w * 0.52}px}
.strip{display:flex;flex-wrap:wrap;gap:10px;margin-top:${titleSize * 0.2}px}
.strip span{font:700 ${titleSize * 0.13}px NSJP,serif;padding:6px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.1);background:rgba(14,18,26,.7)}
</style></head><body><div class="grain"></div><div class="ghost">忍</div>
<div class="wrap"><div class="icon">${swirl}</div><div><h1>忍術</h1><div class="latin">Ninjutsu</div><p>${tagline}</p>
${strip ? `<div class="strip">${STRIP.map(([k, c]) => `<span style="color:${c}">${k}</span>`).join('')}</div>` : ''}
</div></div></body></html>`;
}

if (want('brand')) {
  const page = await browser.newPage();
  for (const [file, w, h, opts] of [
    [join(root, 'public', 'og-image.png'), 1200, 630, { iconSize: 300, titleSize: 168, strip: false }],
    [join(out, 'banner.png'), 1280, 560, { iconSize: 280, titleSize: 150, strip: true }],
  ]) {
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(
      brandHtml({
        w,
        h,
        ...opts,
        tagline: 'Cast Naruto-style jutsu with your real hands — right in the browser.',
      }),
    );
    await page.evaluate(() => document.fonts.ready);
    const ok = await page.evaluate(() => document.fonts.check('900 40px NSJP', '忍術'));
    if (!ok) throw new Error('Noto Serif JP did not load for the banner');
    await page.waitForTimeout(200);
    await page.screenshot({ path: file });
    console.log(`[assets] ${file.replace(root, '.')} (${kb(statSync(file).size)})`);
  }
  await page.close();
}

// ───────── 2. jutsu stills (1280×720, chrome hidden, titles kept) ─────────

const STILLS = [
  ['rasenshuriken', '1', 2000],
  ['throw', '2', 330],
  ['chidori', '3', 900],
  ['eiso', '4', 900],
  ['kageBunshin', '5', 1150],
  ['taju', '6', 3300],
  ['kawarimi', '7', 2000],
  ['odama', '8', 1200],
  ['katon', '9', 700, 'fire'],
  ['chakra', '0', 2600],
  ['sharingan', 's', 700],
  ['sharingan', 'm', 1600, undefined, 'mangekyo'],
  ['shinraTensei', 'p', 520],
  ['kamui', 'v', 1300],
  ['amaterasu', 't', 1500],
  ['susanoo', 'u', 1600],
  ['kirin', 'i', 950],
  ['hachimon', 'g', 1700],
  ['combo', 'k', 1300],
];

if (want('stills')) {
  const page = await newPage({
    width: 1280,
    height: 720,
    settings: { quality: 'high', kawarimiSec: 3, clonePersistSec: 5 },
  });
  await startSim(page);
  await page.addStyleTag({ content: HIDE_CHROME });
  for (const [id, key, shot, sub, name = id] of STILLS) {
    if (!pick('stills', name)) continue;
    await waitAllIdle(page);
    const since = await play(page, key);
    await waitPhase(page, id, since, sub);
    await page.waitForTimeout(shot);
    const file = join(out, `jutsu-${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 84 });
    console.log(`[assets] ${file.replace(root, '.')} (${kb(statSync(file).size)})`);
    if (id === 'chakra') await play(page, '0'); // end the mode early
    if (id === 'sharingan')
      await page.waitForFunction(() => window.__NINJUTSU__.jutsu.sharingan.phase === 'idle', null, {
        timeout: 30_000,
      });
  }
  await page.context().close();
}

// ───────── 3. UI screenshots ─────────

if (want('ui')) {
  // Start screen, desktop (EN) and phone (ID).
  for (const [name, opts] of [
    ['start-desktop', { width: 1440, height: 900, lang: 'en' }],
    ['start-phone', { width: 390, height: 844, dpr: 2, lang: 'id', mobile: true }],
  ]) {
    const page = await newPage(opts);
    await page.goto(base);
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(1200);
    const file = join(out, `${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
    console.log(`[assets] ${file.replace(root, '.')} (${kb(statSync(file).size)})`);
    await page.context().close();
  }

  // Panels on the running stage (EN), with some progress in the scroll.
  const mastery = {
    v: 1,
    counts: { rasenshuriken: 7, throw: 3, chidori: 5, eiso: 2, kageBunshin: 4, taju: 1, odama: 3, combo: 1 },
  };
  const page = await newPage({
    width: 1280,
    height: 800,
    settings: { quality: 'high' },
    extra: { mastery, exam: { v: 1, best: 31_400 } },
  });
  await startSim(page);
  await play(page, '1');
  await page.waitForTimeout(1400);
  for (const name of ['scroll', 'exam', 'settings', 'help']) {
    await page.mouse.move(640, 400 + Math.random() * 20);
    const opener =
      name === 'settings' || name === 'help'
        ? `[data-action=${name}]`
        : `[data-actionbar] [data-action=${name}]`;
    await page.locator(opener).click();
    await page.locator(`[data-sheet=${name}]`).waitFor();
    await page.waitForTimeout(450);
    const file = join(out, `panel-${name}.jpg`);
    await page.screenshot({ path: file, type: 'jpeg', quality: 86 });
    console.log(`[assets] ${file.replace(root, '.')} (${kb(statSync(file).size)})`);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(350);
  }
  // Exam card while a jutsu is cast.
  await page.mouse.move(600, 380);
  await page.locator('[data-actionbar] [data-action=exam]').click();
  await page.locator('[data-action=exam-start]').click();
  await page.waitForTimeout(600);
  const target = await page.locator('[data-exam-card]').getAttribute('data-exam-target');
  const KEYS = {
    rasenshuriken: '1',
    throw: '2',
    chidori: '3',
    eiso: '4',
    kageBunshin: '5',
    taju: '6',
    kawarimi: '7',
    odama: '8',
    katon: '9',
    chakra: '0',
  };
  await play(page, KEYS[target] ?? '3');
  await page.waitForTimeout(1500);
  const examFile = join(out, 'exam-card.jpg');
  await page.screenshot({ path: examFile, type: 'jpeg', quality: 86 });
  console.log(`[assets] ${examFile.replace(root, '.')} (${kb(statSync(examFile).size)})`);
  await page.context().close();

  // Phone, running (ID).
  const phone = await newPage({
    width: 390,
    height: 844,
    dpr: 2,
    lang: 'id',
    mobile: true,
    settings: { quality: 'high' },
  });
  await startSim(phone);
  await play(phone, '8');
  await phone.waitForTimeout(1600);
  await phone.mouse.move(200, 400);
  const phoneFile = join(out, 'stage-phone.jpg');
  await phone.screenshot({ path: phoneFile, type: 'jpeg', quality: 84 });
  console.log(`[assets] ${phoneFile.replace(root, '.')} (${kb(statSync(phoneFile).size)})`);
  await phone.context().close();
}

// ───────── 4. GIF demos (captured in real time) ─────────

const CLIPS = [
  // name, key, size, record ms, delay before recording
  ['demo-rasenshuriken', '2', [640, 360], 3600, 0],
  ['demo-clones', '6', [480, 270], 4200, 300],
  ['demo-chidori', '4', [480, 270], 2200, 250],
  ['demo-katon', '9', [480, 270], 3000, 500],
  ['demo-shinra', 'p', [480, 270], 2200, 250],
  ['demo-kamui', 'v', [480, 270], 2600, 300],
  ['demo-kawarimi', '7', [480, 270], 3600, 200],
  ['demo-chakra', '0', [480, 270], 3000, 300],
  ['demo-kirin', 'i', [480, 270], 2400, 600],
  ['demo-susanoo', 'u', [480, 270], 2600, 3100],
  ['demo-amaterasu', 't', [480, 270], 2600, 3100],
  ['demo-hachimon', 'g', [480, 270], 2400, 400],
];

if (want('gifs')) {
  for (const [name, key, [w, h], ms, lead] of CLIPS) {
    if (!pick('gifs', name)) continue;
    const page = await newPage({
      width: w,
      height: h,
      settings: { quality: 'high', kawarimiSec: 3, clonePersistSec: 5 },
    });
    await startSim(page);
    await page.addStyleTag({ content: HIDE_CHROME });
    await play(page, key);
    await page.waitForTimeout(lead);
    const shots = [];
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const t = Date.now();
      shots.push({ t, png: await page.screenshot({ type: 'png' }) });
    }
    await page.context().close();
    const frames = shots.map((s) => ({ t: s.t, ...decodePng(s.png) }));
    const file = join(out, `${name}.gif`);
    const size = writeGif(frames, file);
    console.log(`[assets] ${file.replace(root, '.')} (${frames.length} frames, ${kb(size)})`);
  }
}

await browser.close();
await server.close();
console.log('[assets] done');
