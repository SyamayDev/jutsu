import { defineConfig } from 'vitest/config';
import { assetManifest } from './vite.config.ts';

export default defineConfig({
  define: {
    __ASSETS__: JSON.stringify(assetManifest()),
    __APP_VERSION__: JSON.stringify('test'),
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    restoreMocks: true,
  },
});
