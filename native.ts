// Browser-owned windows are outside the page captured by Playwright.
import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { unlinkSync, writeFileSync } from 'node:fs';
import type { Cast } from 'autokast';
import type { Locator, Page } from 'playwright';

const root = process.env.DESKTOP_CAPTURE;

/**
 * Find X11 windows and send them keyboard and mouse input with the xdotool command (Linux only).
 * Playwright controls only the page, not the browser window or the native file picker.
 */
export function xdotool(...args: string[]) {
  assert(root, 'Start desktop recordings with record.py');
  return execFileSync('xdotool', args, { encoding: 'utf8', timeout: 5000 }).trim();
}

// The file picker receives X11 events outside Playwright. Keep the Down key on
// Autokast's timeline so it uses the same keycap as a browser shortcut.
export function selectNextFile() {
  xdotool('key', 'Home');
  writeFileSync(root + '/picker-down', String(Date.now()));
  xdotool('key', 'Down');
}

export async function alignDesktop(page: Page) {
  // Put the viewport at the origin of the 2× display, excluding Chromium's toolbar.
  const id = xdotool('search', '--onlyvisible', '--class', 'chrom(e|ium)').split('\n')[0];
  let x = 0, y = 0;
  // The window manager may apply decorations after the first move.
  for (let attempt = 0; attempt < 4; attempt++) {
    xdotool('windowmove', id, String(x), String(y), 'mousemove', '1', '1420');
    await page.waitForTimeout(300);
    const offset = await page.evaluateHandle(() => {
      const position: number[] = [];
      window.addEventListener('pointermove', e => {
        position.push(e.screenX - e.clientX, e.screenY - e.clientY);
      }, { capture: true, once: true });
      return position;
    });
    await page.mouse.move(640 + attempt, 320);
    const [left, top] = await offset.jsonValue();
    await offset.dispose();
    if (left === undefined) continue;
    if (left === 0 && top === 0) {
      writeFileSync(root + '/ready', '');
      return;
    }
    x -= 2 * left;
    y -= 2 * top;
  }
  throw new Error('Could not align the Chromium viewport with the virtual display');
}

export async function runDesktop(cast: Cast, run: (cast: Cast) => Promise<void>) {
  writeFileSync(root + '/start', String(Date.now()));
  try {
    await run(cast);
  } finally {
    unlinkSync(root + '/ready');
  }
}

// Autokast's select() sets the value without displaying Chromium's options.
export async function chooseOption(cast: Cast, target: Locator, value: string) {
  const steps = await target.evaluate((select: HTMLSelectElement, value) =>
    Array.from(select.options).findIndex(o => o.value === value) - select.selectedIndex, value);
  assert(steps > 0 && steps <= 5, 'Expected a short list with the desired option below the current one');
  await cast.click(target, { duration: 740 });
  const isOpen = () => target.evaluate(node => node.matches(':open'));
  if (!await isOpen()) await cast.page.keyboard.press('Space');
  await cast.wait(600);
  assert(await isOpen(), 'Chromium did not open the menu');
  for (let i = 0; i < steps; i++) {
    await cast.page.keyboard.press('ArrowDown');
    await cast.wait(350);
  }
  await cast.wait(590);
  await cast.page.keyboard.press('Enter');
  await cast.wait(400);
  assert.equal(await target.inputValue(), value);
}
