/// <reference types="vite/client" />

/** Self-hosted asset sizes (bytes) and cache-busting versions, injected at build time. */
declare const __ASSETS__: Record<string, { size: number; version: string }>;
declare const __APP_VERSION__: string;

interface Navigator {
  /** Chromium only. */
  deviceMemory?: number;
}

interface HTMLVideoElement {
  requestVideoFrameCallback?(callback: (now: number, metadata: { mediaTime: number }) => void): number;
  cancelVideoFrameCallback?(handle: number): void;
}
