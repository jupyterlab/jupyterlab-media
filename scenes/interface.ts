/** The JupyterLab interface. Use real tab positions so drag targets follow the layout. */
import { strict as assert } from 'node:assert';
import type { Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';
import { chooseOption } from '../native.ts';

const file = (page: Page, name: string) =>
  page.locator('.jp-DirListing-itemText').filter({ hasText: name });
const dock = (page: Page) => page.locator('#jp-main-dock-panel');
const sidebar = (page: Page) => page.locator('[role="tab"][data-id="filebrowser"]');
const codeTab = (page: Page) => dock(page).getByRole('tab', { name: /weather\.py/ });
const editor = (page: Page) => page.locator('.jp-FileEditor');
const preview = (page: Page) => page.locator('.jp-MarkdownViewer');
const menu = (page: Page, label: string) =>
  page.locator('.lm-MenuBar-item').filter({ hasText: label });
const item = (page: Page, label: string) =>
  page.locator('.lm-Menu-item').filter({ hasText: label });

async function openNotes(page: Page) {
  await file(page, 'Forecast.md').click({ button: 'right' });
  await item(page, 'Open With').hover();
  await page.getByRole('menuitem', { name: 'Markdown Preview', exact: true }).click();
  await preview(page).getByRole('heading', { name: 'A week at the coast' }).waitFor();
}

async function openCode(page: Page) {
  await file(page, 'weather.py').dblclick();
  await editor(page).locator('.cm-line').filter({ hasText: 'temperatures =' }).waitFor();
}

async function openTabs(page: Page) {
  await openNotes(page);
  await openCode(page);
  await sidebar(page).click();
  await file(page, 'weather.py').waitFor({ state: 'hidden' });
}

async function checkSplit(page: Page) {
  await preview(page).waitFor();
  await editor(page).waitFor();
  const left = await preview(page).boundingBox();
  const right = await editor(page).boundingBox();
  assert(left && right && left.x + left.width <= right.x, 'Expected preview and code side by side');
}

async function openSplit(page: Page) {
  await openTabs(page);
  const tab = await codeTab(page).boundingBox();
  const area = await dock(page).boundingBox();
  assert(tab && area);
  await page.mouse.move(tab.x + 20, tab.y + tab.height / 2);
  await page.mouse.down();
  await page.mouse.move(area.x + area.width * 0.9, area.y + area.height / 2, { steps: 20 });
  await page.mouse.up();
  await checkSplit(page);
}

export default [
  {
    name: 'sidebar-toggle',
    title: 'Collapse and move the file browser',
    setup: openNotes,
    async run(cast) {
      const { page } = cast;
      const browser = sidebar(page);
      const listed = file(page, 'weather.py');
      cast.marker('Click the active File Browser tab to hide the sidebar.');
      await cast.zoomTo(browser, follow);
      await cast.click(browser, { duration: 720 });
      await listed.waitFor({ state: 'hidden' });
      await cast.wait(800);
      cast.marker('Click again to reopen it.');
      await cast.click(browser, { duration: 180 });
      await listed.waitFor();
      await cast.wait(700);
      cast.marker('Right-click the tab and choose Switch Sidebar Side.');
      await cast.rightClick(browser);
      const swap = item(page, 'Switch Sidebar Side');
      await cast.hover(swap, { duration: 460, hold: 650 });
      await cast.zoomOut({ ...camera, wait: true });
      await cast.click(swap);
      await listed.waitFor();
      const position = await listed.boundingBox();
      assert(position && position.x > cast.viewport.width / 2);
      await cast.spotlight(browser, { padding: 2, duration: 1000, wait: true });
    }
  },
  {
    name: 'arrange-tabs',
    title: 'Arrange tabs in the main work area',
    setup: openTabs,
    async run(cast) {
      const { page } = cast;
      const tab = codeTab(page);
      cast.marker('Locate the tab you want to move.');
      await cast.zoomTo(tab, follow);
      await cast.hover(tab, { position: { x: 0.28, y: 0.5 }, duration: 580, hold: 340 });
      await cast.zoomOut({ ...camera, wait: true });
      cast.marker('Drag the tab to the right edge to split the work area.');
      await cast.drag(tab, dock(page), {
        position: { x: 0.28, y: 0.5 }, toPosition: { x: 0.89, y: 0.45 },
        duration: 200, dragDuration: 1370
      });
      await checkSplit(page);
      await cast.wait(930);
      cast.marker('Drop the tab in the center of the other pane to group them again.');
      await cast.drag(tab, preview(page), {
        position: { x: 0.28, y: 0.5 }, toPosition: { x: 0.50, y: 0.52 },
        duration: 660, dragDuration: 1260
      });
      await preview(page).waitFor({ state: 'hidden' });
      const full = await editor(page).boundingBox();
      assert(full && full.width > cast.viewport.width * 0.85);
      await cast.wait(470);
    }
  },
  {
    name: 'simple-interface',
    title: 'Focus on one document in Simple Interface mode',
    setup: openSplit,
    async run(cast) {
      const { page } = cast;
      // Enter just below View, then cross the submenu row to avoid opening Run.
      const showAppearance = async () => {
        await cast.click(menu(page, 'View'), { duration: 540 });
        const appearance = item(page, 'Appearance');
        await cast.moveTo(appearance, { position: { x: 0.07, y: 0.5 }, duration: 250 });
        await cast.hover(appearance, { position: { x: 0.92, y: 0.5 }, duration: 400, hold: 370 });
      };
      cast.marker('Open View and hover over Appearance.');
      await cast.zoomTo({ x: 400, y: 130 }, follow);
      await showAppearance();
      cast.marker('Choose Simple Interface to show only the active document.');
      const simple = item(page, 'Simple Interface');
      await cast.hover(simple, { duration: 480, hold: 530 });
      await cast.click(simple);
      await preview(page).waitFor({ state: 'hidden' });
      await editor(page).waitFor();
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(970);
      cast.marker('Choose Simple Interface again to restore your split view.');
      await showAppearance();
      await cast.hover(simple, { duration: 460, hold: 430 });
      await cast.click(simple);
      await checkSplit(page);
      await cast.wait(740);
    }
  },
  {
    name: 'context-menus',
    title: 'Find commands in context menus',
    setup: openCode,
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click a tab to see commands for its document.');
      await cast.zoomTo({ x: 620, y: 228 }, follow);
      await cast.rightClick(codeTab(page), { position: { x: 0.3, y: 0.5 }, duration: 660 });
      await item(page, 'Close Tab').first().waitFor();
      await cast.wait(1100);
      await page.keyboard.press('Escape');
      cast.marker('Right-click to see editor commands.');
      const line = editor(page).locator('.cm-line').filter({ hasText: 'temperatures =' });
      await cast.rightClick(line, { position: { x: 0.08, y: 0.5 }, duration: 640 });
      const select = item(page, 'Select All');
      await select.waitFor();
      await cast.wait(600);
      cast.marker('Choose Select All to highlight the whole file.');
      await cast.hover(select, { duration: 500, hold: 500 });
      await cast.click(select);
      await editor(page).locator('.cm-selectionBackground').first().waitFor();
      await cast.wait(640);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'browser-context-menu',
    title: 'Use Shift and right-click for the browser menu',
    desktop: true,
    setup: openCode,
    async run(cast) {
      const { page } = cast;
      const tab = codeTab(page);
      const position = { x: 0.62, y: 0.72 };
      cast.marker('Right-click the tab for JupyterLab’s menu.');
      await cast.zoomTo({ x: 810, y: 212 }, { ...camera, scale: 1.52, follow: 'off' });
      await cast.rightClick(tab, { position, duration: 620 });
      const hint = item(page, 'Shift+Right Click for Browser Menu');
      await hint.waitFor();
      await cast.wait(470);
      cast.marker('The last line shows a shortcut.');
      await cast.spotlight(hint, { padding: 3, radius: 5, duration: 1480, wait: true });
      await page.keyboard.press('Escape');
      await hint.waitFor({ state: 'hidden' });
      cast.marker('Hold Shift and right-click the same tab.');
      await cast.caption('Hold **Shift** and right-click', { duration: 2110 });
      await cast.wait(1020);
      const [native] = await Promise.all([
        page.evaluate(() => new Promise<boolean>(resolve => {
          document.addEventListener('contextmenu', event => {
            setTimeout(() => resolve(event.shiftKey && event.button === 2 && !event.defaultPrevented), 0);
          }, { capture: true, once: true });
          setTimeout(() => resolve(false), 3500);
        })),
        cast.rightClick(tab, { position, duration: 300, modifiers: ['Shift'] })
      ]);
      assert(native, 'Expected a Shift+right-click without a JupyterLab override');
      assert.equal(await page.locator('.lm-Menu:visible').count(), 0);
      cast.marker('The browser opens its own menu.');
      await cast.wait(2100);
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(500);
    }
  },
  {
    name: 'keyboard-shortcuts',
    title: 'Find a keyboard shortcut in Settings',
    async setup(page) {
      await openCode(page);
      await sidebar(page).click();
      await file(page, 'weather.py').waitFor({ state: 'hidden' });
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Open the Settings menu and choose Settings Editor.');
      await cast.zoomTo({ x: 398, y: 205 }, { ...follow, scale: 1.48 });
      await cast.click(menu(page, 'Settings'), { duration: 540 });
      const settings = item(page, 'Settings Editor');
      await cast.hover(settings, { duration: 650, hold: 450 });
      await cast.click(settings);
      const shortcuts = page.locator('.jp-PluginList-entry-label-text').filter({ hasText: 'Keyboard Shortcuts' });
      await shortcuts.waitFor();
      cast.marker('Scroll down and select Keyboard Shortcuts.');
      await cast.scrollTo(shortcuts, { block: 'center', duration: 750 });
      await cast.click(shortcuts, { duration: 410 });
      const search = page.locator('input[placeholder="Search…"]');
      await search.waitFor();
      await cast.wait(420);
      cast.marker('Search for Save to see its shortcuts.');
      await cast.click(search, { position: { x: 0.21, y: 0.5 }, duration: 570 });
      await cast.type('Save');
      const save = page.locator('.jp-Shortcuts-Row[data-shortcut^="docmanager:save_"]');
      await save.getByRole('button', { name: /Edit keybinding Ctrl S/ }).waitFor();
      await cast.wait(630);
      cast.marker('The shortcut for Save is Ctrl+S.');
      const bounds = await save.boundingBox();
      assert(bounds && bounds.y + bounds.height < 450);
      await cast.spotlight({ ...bounds, width: 460 }, { padding: 2, duration: 1300, wait: true });
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'editor-keybinding',
    title: 'Assign a shortcut to a text editor command',
    desktop: true,
    async setup(page) {
      await openCode(page);
      await sidebar(page).click();
      await menu(page, 'Settings').click();
      await item(page, 'Settings Editor').click();
      await page.locator('.jp-PluginList-entry-label-text').filter({ hasText: 'Keyboard Shortcuts' }).click();
      await page.getByRole('button', { name: 'Add shortcut', exact: true }).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Click + in Keyboard Shortcuts.');
      await cast.zoomTo({ x: 789, y: 205 }, { ...camera, scale: 1.28, follow: 'off' });
      await cast.click(page.getByRole('button', { name: 'Add shortcut', exact: true }), { duration: 680 });
      const row = page.locator('.jp-Shortcuts-Row-newShortcut');
      const command = 'fileeditor:toggle-current-line-numbers';
      cast.marker('Search for Show Line Numbers.');
      await cast.click(page.locator('input[placeholder="Search…"]'), { duration: 540 });
      await cast.type('Show Line Numbers');
      await cast.wait(500);
      cast.marker('Choose the second fileeditor entry for the current file and add a key binding.');
      await chooseOption(cast, row.locator('select'), command);
      await cast.wait(420);
      const addKey = row.getByRole('button', { name: 'Add keybinding' });
      await cast.hover(addKey, { duration: 440, hold: 290 });
      await cast.click(addKey);
      await row.locator('.jp-Shortcuts-InputText').waitFor();
      cast.marker('Press Ctrl+Alt+L, confirm and save the shortcut.');
      await cast.press('Control+Alt+l');
      await cast.wait(340);
      await cast.click(row.locator('.jp-Shortcuts-Submit'), { duration: 380 });
      await cast.click(row.locator('.jp-Shortcuts-SaveNew'), { duration: 420 });
      await row.waitFor({ state: 'hidden' });
      await page.locator(`.jp-Shortcuts-Row[data-shortcut^="${command}_"]`).waitFor();
      await cast.zoomOut({ ...camera, wait: true });
      cast.marker('Return to the file and press Ctrl+Alt+L to hide its line numbers.');
      await cast.click(codeTab(page), { duration: 710, position: { x: 0.30, y: 0.5 } });
      const numbers = editor(page).locator('.cm-lineNumbers');
      await numbers.waitFor();
      await cast.zoomTo({ x: 180, y: 145 }, { ...camera, scale: 1.58, follow: 'off' });
      // Move off the tab so its tooltip doesn't appear over the editor.
      await cast.moveTo({ x: 650, y: 135 }, { duration: 390 });
      await cast.press('Control+Alt+l');
      await numbers.waitFor({ state: 'hidden' });
      await cast.wait(610);
      await cast.zoomOut({ ...camera, wait: true });
    }
  }
] satisfies Scene[];
