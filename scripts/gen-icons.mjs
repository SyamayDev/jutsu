// Generates the app icons (procedural chakra swirl, no third-party art) and the
// social preview image. SVGs are written directly; PNGs are rendered with the
// Playwright Chromium that the E2E tests already use.
//   node scripts/gen-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const iconsDir = join(root, 'public', 'icons');
mkdirSync(iconsDir, { recursive: true });

/** One tapered spiral blade as a closed path around (cx, cy). */
function blade(cx, cy, rot, r0, r1, sweep, w0, w1) {
  const n = 28;
  const outer = [];
  const inner = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = rot + t * sweep;
    const r = r0 + (r1 - r0) * Math.pow(t, 0.85);
    const w = w0 + (w1 - w0) * t;
    outer.push([cx + Math.cos(a) * (r + w / 2), cy + Math.sin(a) * (r + w / 2)]);
    inner.push([cx + Math.cos(a) * (r - w / 2), cy + Math.sin(a) * (r - w / 2)]);
  }
  const pts = [...outer, ...inner.reverse()];
  return 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L') + 'Z';
}

function swirlSvg({ size = 512, rounded = 112, pad = 0 } = {}) {
  const c = 256;
  const scale = (256 - pad) / 256;
  const blades = [0, 1, 2, 3]
    .map((i) => blade(c, c, (i * Math.PI) / 2 - 0.3, 62, 196, 1.9, 34, 3))
    .map((d) => `<path d="${d}"/>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
<defs>
<radialGradient id="bg" cx="50%" cy="46%" r="72%"><stop offset="0" stop-color="#15273b"/><stop offset=".55" stop-color="#0d141e"/><stop offset="1" stop-color="#0a0d12"/></radialGradient>
<radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#5cc8ff" stop-opacity=".55"/><stop offset="1" stop-color="#5cc8ff" stop-opacity="0"/></radialGradient>
<radialGradient id="core" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="#d8f2ff"/><stop offset=".8" stop-color="#7fd6ff"/><stop offset="1" stop-color="#5cc8ff" stop-opacity="0"/></radialGradient>
<linearGradient id="blade" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#bfe9ff"/><stop offset="1" stop-color="#5cc8ff"/></linearGradient>
</defs>
<rect width="512" height="512" rx="${rounded}" fill="url(#bg)"/>
<g transform="translate(256 256) scale(${scale.toFixed(3)}) translate(-256 -256)">
<circle cx="256" cy="256" r="230" fill="url(#glow)" opacity=".55"/>
<circle cx="256" cy="256" r="128" fill="none" stroke="#bfe9ff" stroke-opacity=".35" stroke-width="3"/>
<g fill="url(#blade)" opacity=".95">${blades}</g>
<circle cx="256" cy="256" r="74" fill="url(#core)"/>
</g>
</svg>`;
}

writeFileSync(join(iconsDir, 'favicon.svg'), swirlSvg({ size: 64, rounded: 120 }));
writeFileSync(join(iconsDir, 'icon.svg'), swirlSvg());

const fontDir = pathToFileURL(join(root, 'node_modules', '@fontsource', 'noto-serif-jp', 'files')).href;
const interDir = pathToFileURL(join(root, 'node_modules', '@fontsource-variable', 'inter', 'files')).href;

const browser = await chromium.launch();
const page = await browser.newPage();

async function renderSvg(file, size, opts) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<html><body style="margin:0;background:transparent">${swirlSvg({ size, ...opts })}</body></html>`,
  );
  await page.screenshot({ path: join(iconsDir, file), omitBackground: true });
}

await renderSvg('favicon-32.png', 32, { rounded: 120 });
await renderSvg('apple-touch-icon.png', 180, { rounded: 0 });
await renderSvg('icon-192.png', 192, { rounded: 112 });
await renderSvg('icon-512.png', 512, { rounded: 112 });
await renderSvg('icon-maskable-512.png', 512, { rounded: 0, pad: 70 });

// Social preview / README banner (1200×630).
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html><head><style>
@font-face{font-family:'NSJP';font-weight:900;src:url('${fontDir}/noto-serif-jp-0-900-normal.woff2') format('woff2');}
${Array.from({ length: 124 }, (_, i) => `@font-face{font-family:'NSJP';font-weight:900;src:url('${fontDir}/noto-serif-jp-${i}-900-normal.woff2') format('woff2');}`).join('\n')}
@font-face{font-family:'Inter';font-weight:100 900;src:url('${interDir}/inter-latin-wght-normal.woff2') format('woff2-variations');}
body{margin:0;width:1200px;height:630px;overflow:hidden;background:radial-gradient(900px 520px at 30% 50%,#13263a,#0a0d12 70%);font-family:Inter,sans-serif;color:#e8eef6}
.wrap{position:absolute;inset:0;display:flex;align-items:center;gap:56px;padding:0 90px}
.icon{width:300px;height:300px;flex:none;filter:drop-shadow(0 0 60px rgba(92,200,255,.35))}
h1{margin:0;font-family:NSJP,serif;font-weight:900;font-size:168px;line-height:1;letter-spacing:.04em;background:linear-gradient(175deg,#fff 15%,#c8ecff 50%,#5cc8ff 85%);-webkit-background-clip:text;color:transparent}
.latin{margin-top:10px;font-size:26px;font-weight:600;letter-spacing:.6em;color:#8a97a8;text-transform:uppercase}
p{margin:26px 0 0;font-size:27px;line-height:1.35;color:#c3cfdd;max-width:640px}
</style></head><body><div class="wrap"><div class="icon">${swirlSvg({ size: 300, rounded: 70 })}</div>
<div><h1>忍術</h1><div class="latin">Ninjutsu</div><p>Cast jutsu with your real hands — right in the browser.</p></div></div></body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);
await page.screenshot({ path: join(root, 'public', 'og-image.png') });

await browser.close();
console.log('[icons] written to public/icons and public/og-image.png');
