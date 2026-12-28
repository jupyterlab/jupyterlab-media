import { defineScreencast, type Cast } from 'autokast';
import type { Page } from 'playwright';
import { alignDesktop, runDesktop } from './native.ts';

export interface Scene {
  name: string;
  title: string;
  desktop?: boolean;
  start?: { x: number; y: number };
  setup?(page: Page): Promise<void>;
  run(cast: Cast): Promise<void>;
}

// Pass the same duration to zoomTo and zoomOut so the capture waits match the render.
export const camera = { duration: 580, easing: 'smooth' } as const;
// Start moving the pointer as the zoom begins. Keep separate fixed shots for results.
export const follow = { ...camera, scale: 1.65, follow: 'cursor', wait: false } as const;
export const still = { ...camera, follow: 'off' } as const;
export const zoomOut = (cast: Cast) => cast.zoomOut({ ...camera, wait: true });

export const dock = (page: Page) => page.locator('#jp-main-dock-panel');
export const row = (page: Page, name: string) =>
  page.locator('.jp-DirListing').getByText(name, { exact: true });

// These keys only position the caret. Reserve cast.press() for visible instructions.
export async function newLine(cast: Cast) {
  await cast.page.keyboard.press('End');
  await cast.wait(400);
  await cast.page.keyboard.press('Enter');
  await cast.wait(150);
}

const viewport = { width: 1280, height: 720 };

export function screencast(scene: Scene) {
  // Native controls and the built-in PDF viewer require full Chromium.
  const desktop = scene.desktop;
  const full = desktop || scene.name === 'view-pdf';
  return defineScreencast({
    name: scene.name,
    url: process.env.LAB_URL,
    viewport, deviceScaleFactor: 2, colorScheme: 'light',
    browser: {
      channel: full ? 'chromium' : undefined, headless: !desktop,
      args: desktop ? ['--force-device-scale-factor=2', '--gtk-version=3', '--ozone-platform=x11'] : undefined,
      contextOptions: { locale: 'en-US', timezoneId: 'UTC' }
    },
    capture: { mode: full ? 'realtime' : 'frame-perfect', fps: 30, format: 'png' },
    cursor: { start: scene.start ?? { x: 550, y: 440 }, speed: 1.15, curvature: 0.12 },
    pacing: { startDelay: 450, afterClick: 200, beforeClick: 100, endDelay: 1000 },
    typing: { delay: 65, variance: 0.2 },
    render: {
      size: viewport, fps: 30,
      frame: { padding: 0, shadow: false, radius: 0, chrome: 'none' },
      cursor: { size: 2.15, motionBlur: 0.5, hideAfter: 900, click: { type: 'ring', color: '#f37626' } },
      zoom: {
        ...camera, follow: 'cursor', followSpeed: 1.65, motionBlur: 0.35,
        auto: { scale: 1.65, hold: 780, mergeWindow: scene.name === 'text-menu' ? 4000 : 3500 }
      },
      keystrokes: { show: 'shortcuts', size: 2 },
      encode: { crf: 16, preset: 'medium' }
    },
    async setup({ page }) {
      page.setDefaultTimeout(25000);
      await page.locator('.jp-Launcher').waitFor();
      await page.locator('#jupyterlab-splash').waitFor({ state: 'detached' });
      await page.evaluate(() => document.fonts.ready);
      await scene.setup?.(page);
      if (desktop) await alignDesktop(page);
    },
    run: desktop ? cast => runDesktop(cast, scene.run) : scene.run
  });
}
