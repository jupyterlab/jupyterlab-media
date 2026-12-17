import { strict as assert } from 'node:assert';
import type { Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';

const launcher = (page: Page) =>
  page.locator('.jp-FileBrowser').getByRole('button', { name: /^New Launcher/ });
const terminal = (page: Page) => page.locator('.jp-Terminal:visible');
const card = (page: Page) =>
  page.locator('.jp-LauncherCard:visible').filter({ hasText: /^Terminal$/ });
const running = (page: Page) => page.locator('[role="tab"][data-id="jp-running-sessions"]');
const list = (page: Page) => page.locator('#jp-running-terminals');
const entries = (page: Page) => list(page).locator('.jp-RunningSessions-itemLabel');
const close = (page: Page) =>
  page.locator('#jp-main-dock-panel [role=tab][aria-selected=true] .lm-TabBar-tabCloseIcon');
const focus = { ...camera, scale: 1.75, follow: 'off' } as const;

async function start(page: Page) {
  await card(page).click();
  await terminal(page).waitFor();
  await page.locator('.jp-Terminal:visible .xterm-screen').waitFor();
  await page.waitForTimeout(500);
}
async function twoSessions(page: Page) {
  for (let i = 0; i < 2; i++) {
    await start(page);
    await close(page).click();
    await card(page).waitFor();
  }
  await running(page).click();
  await entries(page).nth(1).waitFor();
  assert.equal(await entries(page).count(), 2);
}

export default [
  {
    name: 'new-terminal', title: 'Start a terminal from the Launcher',
    async setup(page) {
      await page.locator('.jp-DirListing').getByText('reading-list.txt', { exact: true }).dblclick();
      await page.locator('.jp-FileEditor').waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Click + to open a Launcher.');
      await cast.zoomTo(launcher(page), follow);
      await cast.click(launcher(page), { duration: 700 });
      await card(page).waitFor();
      await cast.wait(420);
      cast.marker('Choose Terminal under Other.');
      await cast.hover(card(page), { duration: 650, hold: 420 });
      await cast.click(card(page));
      await terminal(page).waitFor();
      await cast.wait(730);
      await cast.zoomTo({ x: 444, y: 170 }, focus);
      cast.marker('Run ls to see the files in the current folder.');
      await cast.type('ls', { delay: 145 });
      const screen = page.locator('.jp-Terminal:visible .xterm-screen');
      const before = await screen.screenshot();
      await cast.press('Enter');
      await cast.wait(1150);
      assert(!(await screen.screenshot()).equals(before), 'Expected the shell to respond');
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'reopen-terminal', title: 'Return to a running terminal',
    async setup(page) {
      await start(page);
      await page.keyboard.type('echo "Tree survey"');
      await page.keyboard.press('Enter');
      await page.waitForTimeout(350);
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Close the terminal tab. The shell keeps running.');
      await cast.zoomTo({ x: 422, y: 143 }, follow);
      await cast.wait(500);
      await cast.click(close(page), { duration: 640 });
      await card(page).waitFor();
      cast.marker('Open the Running panel in the left sidebar.');
      await cast.hover(running(page), { duration: 670, hold: 330 });
      await cast.click(running(page));
      const item = entries(page).first();
      await item.waitFor();
      assert.equal(await entries(page).count(), 1);
      await cast.zoomOut({ ...camera, wait: true });
      cast.marker('Select Terminal 1 to return to the same shell.');
      await cast.zoomTo(item, follow);
      await cast.hover(item, { duration: 840, hold: 420 });
      await cast.click(item);
      await terminal(page).waitFor();
      await cast.wait(740);
      await cast.zoomTo({ x: 422, y: 143 }, focus);
      await cast.wait(650);
      assert.equal(await entries(page).count(), 1);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'shutdown-terminal', title: 'Shut down one session',
    setup: twoSessions,
    async run(cast) {
      const { page } = cast;
      cast.marker('Find both terminals under Running.');
      const section = list(page);
      await cast.zoomTo(section, follow);
      const first = entries(page).first();
      const other = await entries(page).last().innerText();
      await cast.hover(first, { duration: 740, hold: 450 });
      cast.marker('Click the first session’s close button.');
      const button = section.locator('.jp-RunningSessions-itemShutdown').first();
      await cast.hover(button, { duration: 700, hold: 450 });
      await cast.click(button);
      await entries(page).nth(1).waitFor({ state: 'detached' });
      assert.equal(await first.innerText(), other);
      cast.marker('The second terminal is still running.');
      await cast.wait(400);
      await cast.spotlight(first, { duration: 1100, padding: 5, wait: true });
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'shutdown-all', title: 'Shut down all terminals',
    setup: twoSessions,
    async run(cast) {
      const { page } = cast;
      const section = list(page);
      const button = page.getByText('Shut Down All', { exact: true }).last();
      cast.marker('In the Terminals section, choose Shut Down All.');
      await cast.zoomTo(section, follow);
      await cast.hover(button, { duration: 830, hold: 560 });
      await cast.click(button);
      const dialog = page.locator('.jp-Dialog-content');
      await dialog.waitFor();
      cast.marker('Confirm Shut Down All.');
      await cast.zoomTo(dialog, { ...focus, scale: 1.45 });
      await cast.wait(600);
      await cast.click(dialog.getByRole('button', { name: /Shut Down All/ }), { duration: 800 });
      await entries(page).first().waitFor({ state: 'detached' });
      cast.marker('The Terminals list is now empty.');
      await cast.zoomTo(section, { ...focus, scale: 1.48 });
      await cast.wait(1150);
      await cast.zoomOut({ ...camera, wait: true });
    }
  }
] satisfies Scene[];
