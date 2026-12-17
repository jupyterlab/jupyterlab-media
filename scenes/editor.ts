import { strict as assert } from 'node:assert';
import type { Cast } from 'autokast';
import type { Page } from 'playwright';
import { type Scene, camera, follow, newLine } from '../common.ts';

const row = (page: Page, name: string) =>
  page.locator('.jp-DirListing').getByText(name, { exact: true });
const text = (page: Page) => page.locator('.jp-FileEditor:visible .cm-content');
const tab = (page: Page, name: string) =>
  page.locator('#jp-main-dock-panel').getByRole('tab', { selected: true }).filter({ hasText: name });
const focus = { ...camera, scale: 1.8, follow: 'off' } as const;

async function openNotes(page: Page) {
  await row(page, 'notes.txt').dblclick();
  await text(page).waitFor();
}
async function addTitle(cast: Cast) {
  const { page } = cast;
  const editor = text(page);
  await editor.waitFor();
  await tab(page, 'untitled.txt').waitFor();
  await row(page, 'untitled.txt').waitFor();
  cast.marker('Type a heading in the new text file.');
  await cast.click(editor.locator('.cm-line').first(), { position: { x: 0.13, y: 0.5 }, duration: 540 });
  await cast.type('Summer field notes');
  assert.equal((await editor.innerText()).trim(), 'Summer field notes');
  await cast.wait(700);
}

export default [
  {
    name: 'open-text', title: 'Edit an existing text file',
    async run(cast) {
      const { page } = cast;
      cast.marker('Double-click notes.txt in the file browser.');
      const notes = row(page, 'notes.txt');
      await cast.zoomTo(notes, follow);
      await cast.hover(notes, { duration: 700, hold: 300 });
      await cast.dblclick(notes);
      const line = text(page).locator('.cm-line').filter({ hasText: 'River Walk' });
      await line.waitFor();
      cast.marker('Click a line to start editing.');
      await cast.zoomTo({ x: 492, y: 156 }, { ...focus, scale: 2 });
      await cast.click(line, { position: { x: 0.21, y: 0.5 }, duration: 610 });
      await newLine(cast);
      cast.marker('Add another observation and save with Ctrl+S.');
      await cast.type('Park Road     11 trees');
      await cast.wait(480);
      await cast.press('Control+s');
      await page.locator('#jp-main-dock-panel .jp-mod-dirty').waitFor({ state: 'detached' });
      assert.match(await text(page).innerText(), /Park Road +11 trees/);
      await cast.wait(800);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'text-launcher', title: 'Create a text file from the Launcher',
    setup: openNotes,
    async run(cast) {
      const { page } = cast;
      const plus = page.locator('.jp-FileBrowser').getByRole('button', { name: /^New Launcher/ });
      cast.marker('Click the plus button to open a Launcher.');
      await cast.click(plus, { duration: 680 });
      await cast.wait(420);
      const card = page.locator('.jp-LauncherCard:visible').filter({ hasText: 'Text File' });
      cast.marker('Choose Text File under Other.');
      await cast.hover(card, { duration: 800, hold: 430 });
      await cast.click(card);
      await addTitle(cast);
    }
  },
  {
    name: 'text-menu', title: 'Create a text file from the File menu',
    async run(cast) {
      const { page } = cast;
      cast.marker('Open the File menu and point to New.');
      const menu = page.locator('.lm-MenuBar-item').filter({ hasText: /^File$/ });
      await cast.click(menu, { duration: 730 });
      const create = page.locator('.lm-Menu-item').filter({ hasText: /^New$/ });
      // Enter the submenu vertically first so the pointer stays clear of Edit.
      await cast.moveTo(create, { position: { x: 0.06, y: 0.48 }, duration: 270 });
      await cast.hover(create, { duration: 520, hold: 530, position: { x: 0.84, y: 0.5 } });
      cast.marker('Select Text File in the submenu.');
      const item = page.getByRole('menuitem', { name: /^Text File/ });
      await item.waitFor();
      await cast.moveTo(create, { position: { x: 1.09, y: 0.5 }, duration: 260 });
      await cast.hover(item, { duration: 700, hold: 530 });
      await cast.click(item);
      await addTitle(cast);
    }
  },
  {
    name: 'rename-text', title: 'Rename a text file',
    setup: openNotes,
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click notes.txt and choose Rename.');
      const notes = row(page, 'notes.txt');
      await cast.zoomTo(notes, follow);
      await cast.rightClick(notes, { duration: 660 });
      const rename = page.getByRole('menuitem', { name: /^Rename/ });
      await cast.hover(rename, { duration: 750, hold: 450 });
      await cast.click(rename);
      const input = page.locator('.jp-DirListing-editor');
      await input.waitFor();
      cast.marker('Replace the name and keep the .txt extension.');
      await cast.type('spring-survey', { delay: 95 });
      assert.equal(await input.inputValue(), 'spring-survey.txt');
      await cast.wait(480);
      await cast.press('Enter');
      const renamed = tab(page, 'spring-survey.txt');
      await renamed.waitFor();
      await row(page, 'spring-survey.txt').waitFor();
      cast.marker('The open tab now shows the new filename.');
      await cast.spotlight(renamed, { duration: 1200, padding: 5, wait: true });
      await cast.zoomOut({ ...camera, wait: true });
    }
  }
] satisfies Scene[];
