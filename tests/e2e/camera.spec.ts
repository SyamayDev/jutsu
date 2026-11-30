import { expect, ninjutsu, startApp, test, waitFrames } from './fixtures';

test.use({ locale: 'en-US' });

test.describe('Scenario 2 — camera, models and render loop', () => {
  test('begin → models load with progress → render loop runs', async ({ page }) => {
    await page.goto('/?debug=1');
    await page.locator('[data-action=begin]').click();
    await expect(page.locator('[data-loading]')).toBeVisible();
    await page.waitForFunction(
      () => {
        const n = (window as unknown as { __NINJUTSU__?: { frames: number } }).__NINJUTSU__;
        return !!n && n.frames > 30;
      },
      null,
      { timeout: 120_000 },
    );
    await expect(page.locator('.start')).toHaveClass(/is-leaving/);
    await page.waitForTimeout(1500);
    const s = await ninjutsu(page, (n) => ({
      fps: n.fps,
      inferences: n.inferences,
      delegate: n.delegate,
      segmentation: n.segmentation,
      maskMean: n.maskMean,
      lastError: n.lastError,
    }));
    expect(s.fps).toBeGreaterThan(0);
    expect(s.inferences).toBeGreaterThan(5);
    expect(['GPU', 'CPU']).toContain(s.delegate);
    expect(s.segmentation).toBe(true);
    // The fake camera shows a test pattern, not a person.
    expect(s.maskMean).toBeGreaterThanOrEqual(0);
    expect(s.maskMean).toBeLessThan(0.3);
    expect(s.lastError).toBeNull();
    await expect(page.locator('video')).toHaveCount(1);
  });

  test('a double click starts exactly one camera stream and one loop', async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __gum: number };
      w.__gum = 0;
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = (c) => {
        w.__gum++;
        return orig(c);
      };
    });
    await page.goto('/?debug=1');
    await page.locator('[data-action=begin]').dblclick();
    await waitFrames(page, 20);
    expect(await page.evaluate(() => (window as unknown as { __gum: number }).__gum)).toBe(1);
    await expect(page.locator('video')).toHaveCount(1);
    await expect(page.locator('canvas.gl-canvas')).toHaveCount(1);
  });

  test('recovers from a lost WebGL context', async ({ page }) => {
    await startApp(page, 'sim=1');
    const before = await ninjutsu(page, (n) => n.frames);
    expect(await ninjutsu(page, (n) => n.loseContext())).toBe(true);
    await page.waitForTimeout(400);
    expect(await ninjutsu(page, (n) => n.restoreContext())).toBe(true);
    await expect(page.locator('.toast')).toHaveText('Graphics restored');
    await page.waitForFunction(
      (b) => (window as unknown as { __NINJUTSU__: { frames: number } }).__NINJUTSU__.frames > b + 30,
      before,
    );
    await expect(page.locator('[data-error]')).toHaveCount(0);
  });
});

test.describe('Camera and startup errors', () => {
  const failCamera = (name: string, opts: { onlyFirst?: boolean } = {}) =>
    `(() => {
      const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      let calls = 0;
      window.__camFail = ${JSON.stringify(name)};
      navigator.mediaDevices.getUserMedia = (c) => {
        calls++;
        if (window.__camFail && (${opts.onlyFirst ? 'calls === 1' : 'true'})) {
          return Promise.reject(new DOMException('simulated', window.__camFail));
        }
        return orig(c);
      };
    })();`;

  for (const [name, kind, title] of [
    ['NotAllowedError', 'permission', 'Camera access was blocked'],
    ['NotFoundError', 'notFound', 'No camera found'],
    ['NotReadableError', 'inUse', 'Camera is busy'],
  ] as const) {
    test(`${name} shows the "${kind}" screen with a working retry`, async ({ page }) => {
      await page.addInitScript(failCamera(name));
      await page.goto('/?debug=1');
      await page.locator('[data-action=begin]').click();
      const screen = page.locator(`[data-error=${kind}]`);
      await expect(screen).toBeVisible();
      await expect(screen.locator('h2')).toHaveText(title);
      if (kind === 'permission') await expect(screen.locator('.error-steps li')).toHaveCount(2);
      // Retry while still failing → same screen again.
      await screen.locator('[data-action=retry]').click();
      await expect(page.locator(`[data-error=${kind}]`)).toBeVisible();
      // Camera becomes available → retry starts the app.
      await page.evaluate(() => ((window as unknown as { __camFail: string | null }).__camFail = null));
      await page.locator('[data-action=retry]').click();
      await waitFrames(page, 10);
      await expect(page.locator('[data-error]')).toHaveCount(0);
    });
  }

  test('OverconstrainedError retries with relaxed constraints automatically', async ({ page }) => {
    await page.addInitScript(failCamera('OverconstrainedError', { onlyFirst: true }));
    await startApp(page);
    await expect(page.locator('[data-error]')).toHaveCount(0);
  });

  test('a non-secure context shows the HTTPS screen', async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { get: () => false }));
    await page.goto('/');
    await page.locator('[data-action=begin]').click();
    await expect(page.locator('[data-error=insecure] h2')).toHaveText('A secure connection is required');
  });

  test('missing WebGL shows the WebGL screen', async ({ page }) => {
    await page.addInitScript(() => {
      const orig = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (
        this: HTMLCanvasElement,
        type: string,
        ...rest: unknown[]
      ) {
        if (type === 'webgl2' || type === 'webgl') return null;
        return (orig as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.goto('/');
    await page.locator('[data-action=begin]').click();
    await expect(page.locator('[data-error=webgl] h2')).toHaveText('WebGL is not available');
  });

  test.describe('model download failure', () => {
    // The browser also logs a generic "Failed to load resource" for the blocked request.
    test.use({ allowProblems: /hand_landmarker\.task|Failed to load resource: net::ERR_FAILED/ });

    test('shows the model screen, and retry works once the network is back', async ({ page }) => {
      await page.route('**/models/hand_landmarker.task*', (route) => route.abort('failed'));
      await page.goto('/?debug=1');
      await page.locator('[data-action=begin]').click();
      await expect(page.locator('[data-error=model] h2')).toHaveText('Couldn’t load the models');
      await page.unroute('**/models/hand_landmarker.task*');
      await page.locator('[data-action=retry]').click();
      await waitFrames(page, 10);
    });
  });
});
