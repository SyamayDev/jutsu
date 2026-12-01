/** `ninjutsu-YYYYMMDD-HHMMSS` in local time. */
export function captureName(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    `ninjutsu-${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-` +
    `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  );
}

/** Draws the small "忍術 · ninjutsu" watermark in the bottom-right corner. */
export function watermark(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const s = Math.max(12, Math.round(Math.min(canvas.width, canvas.height) * 0.026));
  const pad = Math.round(s * 0.9);
  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = s * 0.5;
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = `600 ${s}px 'Inter Variable', system-ui, sans-serif`;
  const latin = ' · ninjutsu';
  ctx.fillText(latin, canvas.width - pad, canvas.height - pad);
  const w = ctx.measureText(latin).width;
  ctx.font = `900 ${Math.round(s * 1.15)}px 'Noto Serif JP', serif`;
  ctx.fillText('忍術', canvas.width - pad - w, canvas.height - pad);
  ctx.restore();
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), type);
  });
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Saves a file: on touch devices the share sheet is used when it can carry
 * files, otherwise (and on desktop) a regular download.
 * @returns 'shared' | 'downloaded' | 'cancelled'
 */
export async function saveFile(
  blob: Blob,
  name: string,
  preferShare: boolean,
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (preferShare && typeof navigator.share === 'function' && typeof navigator.canShare === 'function') {
    const file = new File([blob], name, { type: blob.type });
    if (navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: '忍術 Ninjutsu' });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string }).name === 'AbortError') return 'cancelled';
        // Not allowed (e.g. activation expired): fall back to a download.
      }
    }
  }
  downloadBlob(blob, name);
  return 'downloaded';
}
