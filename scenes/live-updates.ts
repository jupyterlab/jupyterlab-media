import { strict as assert } from 'node:assert';
import { type Scene, camera, follow, newLine } from '../common.ts';
import type { Page } from 'playwright';

const file = (page: Page) =>
  page.locator('.jp-DirListing-itemText').filter({ hasText: /^README\.md$/ });
const openWith = (page: Page) =>
  page.locator('.lm-Menu-item').filter({ hasText: /^Open With$/ });
const preview = (page: Page) => page.locator('.jp-MarkdownViewer');
const message = 'Wow! Live updates!';

export default [{
  name: 'live-updates',
  title: 'Live Markdown preview',
  start: { x: 218, y: 430 },
  async setup(page) {
    await file(page).click({ button: 'right' });
    await openWith(page).hover();
    await page.getByRole('menuitem', { name: 'Markdown Preview', exact: true }).click();
    await preview(page).getByRole('heading', { name: 'JupyterLab + Binder' }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await preview(page).getByText(message).count(), 0);
  },

  async run(cast) {
    const { page } = cast;
    const dock = page.locator('#jp-main-dock-panel');
    const editor = page.locator('.jp-FileEditor .cm-content');
    const view = preview(page);

    // Keep both levels of the context menu in one shot.
    cast.marker("With the preview open, right-click README.md and choose Open With → Editor.");
    await cast.zoomTo(file(page), follow);
    await cast.rightClick(file(page), { duration: 580, position: { x: 0.45, y: 0.5 } });
    await cast.hover(openWith(page), { position: { x: 0.80, y: 0.5 }, duration: 600, hold: 420 });
    const choose = page.getByRole('menuitem', { name: 'Editor', exact: true });
    await cast.hover(choose, { duration: 420, hold: 350 });
    await cast.click(choose);
    await editor.waitFor();
    await cast.zoomOut({ ...camera, wait: true });

    // The full dock must stay visible while the tab detaches.
    cast.marker("Drag the editor tab to the left edge of the workspace and drop it.");
    const tab = dock.getByRole('tab', { name: /README\.md/, selected: true });
    await cast.drag(tab, dock, {
      position: { x: 0.30, y: 0.5 }, toPosition: { x: 0.13, y: 0.41 },
      duration: 730, dragDuration: 1260
    });
    await view.waitFor();
    const [left, right] = await Promise.all([editor.boundingBox(), view.boundingBox()]);
    assert(left && right && left.x + left.width <= right.x + 1,
      'Expected Markdown source and preview side by side, in that order.');
    await cast.wait(550);

    // Frame both panes so the new bullet can be seen as it is typed.
    cast.marker("In the editor, add a new line and type “* Wow! Live updates!”");
    const intro = editor.locator('.cm-line').filter({ hasText: 'Explore a notebook' });
    const line = await intro.boundingBox();
    assert(line);
    await cast.zoomTo({ x: (left.x + right.x + right.width) / 2 - 12, y: line.y + 75 },
      { ...camera, scale: 1.32, follow: 'off' });
    await cast.click(intro, { position: { x: 0.88, y: 0.5 }, duration: 640 });
    await newLine(cast);
    await page.keyboard.press('Enter');
    await cast.wait(150);
    await cast.type('* ' + message);
    const item = view.getByRole('listitem').filter({ hasText: message });
    await item.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal((await item.innerText()).trim(), message);
    assert((await editor.innerText()).includes('* ' + message));
    assert(await dock.locator('.jp-mod-dirty').count() > 0, 'Expected an unsaved edit');
    cast.marker("The preview updates before you save.");
    await cast.spotlight(item.locator('..'), { padding: 6, radius: 5, duration: 1200, wait: true });
    await cast.zoomOut({ ...camera, wait: true });
  }
}] satisfies Scene[];
