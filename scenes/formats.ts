import { strict as assert } from 'node:assert';
import type { Cast } from 'autokast';
import type { Locator, Page } from 'playwright';
import { type Scene, camera, follow, newLine } from '../common.ts';
import { chooseOption } from '../native.ts';

const file = (page: Page, name: string) =>
  page.locator('.jp-DirListing-itemText').filter({ hasText: name });
const dock = (page: Page) => page.locator('#jp-main-dock-panel');
const editor = (page: Page) => page.locator('.jp-FileEditor .cm-content:visible');
const menu = (page: Page, name: string) => page.getByRole('menuitem', { name, exact: true });
const out = (cast: Cast) => cast.zoomOut({ ...camera, wait: true });
const chartFile = 'canopy.vl.json';

async function openFile(cast: Cast, name: string) {
  const item = file(cast.page, name);
  await cast.zoomTo(item, follow);
  await cast.dblclick(item, { position: { x: 0.32, y: 0.5 }, duration: 730 });
  await dock(cast.page).getByRole('tab', { name, selected: true }).waitFor();
  await cast.wait(320);
  await out(cast);
}

async function openWith(cast: Cast, name: string, option = 'Editor') {
  const { page } = cast;
  const item = file(page, name);
  // The context menu for the bottom file opens upwards. Keep its header in view.
  const focus = name === 'trees.csv' ? { x: 355, y: 205 } : item;
  await cast.zoomTo(focus, follow);
  await cast.rightClick(item, { position: { x: 0.32, y: 0.5 }, duration: 670 });
  await cast.hover(page.locator('.lm-Menu-item').filter({ hasText: /^Open With$/ }), { position: { x: 0.8, y: 0.5 }, duration: 580, hold: 390 });
  const choice = menu(page, option);
  await cast.hover(choice, { duration: 420, hold: 350 });
  await cast.click(choice);
  if (option === 'Editor') await editor(page).waitFor();
  await out(cast);
}

// Move the enlarged I-beam out of the way before typing.
async function replaceWord(cast: Cast, value: Locator, text: string) {
  const box = await value.boundingBox();
  assert(box);
  await cast.dblclick(value, { duration: 630, position: { x: 0.5, y: 0.5 } });
  await cast.moveTo({ x: box.x + 123, y: box.y + 8 }, { duration: 320 });
  await cast.type(text);
  await cast.wait(480);
}

async function save(cast: Cast) {
  const dirty = dock(cast.page).locator('.jp-mod-dirty').first();
  await dirty.waitFor({ state: 'attached' });
  await cast.press('Control+s');
  await dirty.waitFor({ state: 'detached' });
  await cast.wait(440);
}

async function splitEditor(cast: Cast, view: Locator) {
  const panel = dock(cast.page);
  await cast.drag(panel.getByRole('tab', { selected: true }), panel, {
    position: { x: 0.29, y: 0.5 }, toPosition: { x: 0.12, y: 0.42 },
    duration: 660, dragDuration: 1120
  });
  await view.waitFor();
  const [left, right] = await Promise.all([editor(cast.page).boundingBox(), view.boundingBox()]);
  assert(left && right && left.x + left.width <= right.x + 1);
  await cast.wait(430);
}

const render = (page: Page) => dock(page).getByRole('button', { name: 'Render', exact: true });
const chart = (page: Page) => dock(page).locator('canvas:visible').first();

// Inspect the middle of the third bar, accounting for the backing canvas resolution.
async function barColor(page: Page) {
  return chart(page).evaluate((el: HTMLCanvasElement) => {
    const ctx = el.getContext('2d')!;
    return Array.from(ctx.getImageData(el.width * 0.62, el.height * 0.55, 1, 1).data);
  });
}

export default [
  {
    name: 'edit-csv', title: 'Add a row in the CSV source',
    async run(cast) {
      const area = editor(cast.page);
      cast.marker('Right-click trees.csv and choose Open With → Editor.');
      await openWith(cast, 'trees.csv');
      cast.marker('Add a street, separating the fields with semicolons.');
      const last = area.locator('.cm-line').filter({ hasText: 'Water St' });
      const row = 'West;Elm St;13;9;8;30';
      await cast.zoomTo({ x: 550, y: 223 }, { ...camera, scale: 1.82, follow: 'off' });
      await cast.click(last, { duration: 620, position: { x: 0.34, y: 0.5 } });
      await newLine(cast);
      await cast.type(row);
      assert((await area.innerText()).split('\n').includes(row));
      cast.marker('Press Ctrl+S to save the new row.');
      await save(cast);
      await out(cast);
    }
  },
  {
    name: 'edit-json', title: 'Edit JSON as text',
    async run(cast) {
      const area = editor(cast.page);
      cast.marker('Right-click blocks.json and choose Open With → Editor.');
      await openWith(cast, 'blocks.json');
      cast.marker('Double-click the year to replace it.');
      const year = area.getByText('2025', { exact: true });
      await cast.zoomTo({ x: 528, y: 176 }, { ...camera, scale: 1.88, follow: 'off' });
      await replaceWord(cast, year, '2026');
      assert.equal(JSON.parse(await area.innerText()).year, 2026);
      cast.marker('Save the updated JSON with Ctrl+S.');
      await save(cast);
      await out(cast);
    }
  },
  {
    name: 'edit-svg', title: 'Edit the source of an SVG image',
    async setup(page) {
      await file(page, 'oak.svg').dblclick();
      await dock(page).locator('img:visible').first().waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click oak.svg and choose Open With → Editor.');
      await openWith(cast, 'oak.svg');
      cast.marker('Change the fill color of the sun and save the SVG.');
      const color = editor(page).getByText('"gold"', { exact: true });
      await cast.zoomTo({ x: 639, y: 159 }, { ...camera, scale: 1.72, follow: 'off' });
      await replaceWord(cast, color, 'tomato');
      assert((await editor(page).innerText()).includes('fill="tomato"'));
      await save(cast);
      await out(cast);
      cast.marker('Switch to the image tab to see the new color.');
      await cast.click(dock(page).getByRole('tab', { name: /oak\.svg/, selected: false }), { duration: 680 });
      const img = dock(page).locator('img:visible').first();
      await img.waitFor();
      await img.evaluate((el: HTMLImageElement) => el.decode());
      assert.equal(await img.evaluate((el: HTMLImageElement) => el.naturalWidth), 420);
      await cast.wait(710);
    }
  },
  {
    name: 'markdown-rendering', title: 'Preview Markdown as you write',
    async setup(page) {
      await file(page, 'survey.md').dblclick();
      await editor(page).waitFor();
      await file(page, 'survey.md').click({ button: 'right' });
      await page.locator('.lm-Menu-item').filter({ hasText: /^Open With$/ }).hover();
      await menu(page, 'Markdown Preview').click();
      await page.locator('.jp-MarkdownViewer').getByRole('heading', { name: 'The city canopy' }).waitFor();
      await dock(page).getByRole('tab', { name: /survey\.md/, selected: false }).click();
    },
    async run(cast) {
      const area = editor(cast.page);
      const preview = cast.page.locator('.jp-MarkdownViewer');
      cast.marker('Drag the Markdown source beside the preview.');
      await splitEditor(cast, preview);
      const target = area.locator('.cm-line').filter({ hasText: 'Record the species' });
      cast.marker('Add a new bullet under Field notes.');
      await cast.zoomTo({ x: 756, y: 233 }, { ...camera, scale: 1.28, follow: 'off' });
      await cast.click(target, { duration: 540, position: { x: 0.91, y: 0.5 } });
      await newLine(cast);
      // Some editor settings automatically continue an existing list.
      const following = await target.evaluate(line => line.nextElementSibling?.textContent ?? '');
      if (!following.startsWith('- ')) await cast.type('- ');
      const message = 'Measure the height.';
      await cast.type(message);
      const bullet = preview.getByRole('listitem').filter({ hasText: message });
      await bullet.waitFor();
      assert.equal((await bullet.innerText()).trim(), message);
      assert((await area.innerText()).includes('- ' + message));
      cast.marker('The preview shows the new list item immediately.');
      await cast.spotlight(bullet, { padding: 5, radius: 5, duration: 1200, wait: true });
      await out(cast);
    }
  },
  {
    name: 'open-vega', title: 'Render a Vega-Lite chart',
    async run(cast) {
      const { page } = cast;
      cast.marker('Double-click canopy.vl.json to open the Vega-Lite file.');
      await openFile(cast, chartFile);
      const button = render(page);
      await button.waitFor();
      cast.marker('For a chart you trust, choose Render.');
      await cast.wait(900);
      await cast.zoomTo({ x: 593, y: 180 }, { ...camera, scale: 1.64, follow: 'off', wait: false });
      await cast.click(button, { duration: 630 });
      await chart(page).waitFor();
      await cast.wait(740);
      cast.marker('Hover over a bar to see the district and tree count.');
      await cast.hover(chart(page), { position: { x: 0.62, y: 0.55 }, duration: 820 });
      const tooltip = page.locator('#vg-tooltip-element');
      await tooltip.waitFor();
      assert.match(await tooltip.innerText(), /North[\s\S]*201/);
      await cast.wait(1200);
      await out(cast);
    }
  },
  {
    name: 'open-vega-with', title: 'Inspect the JSON behind a Vega-Lite chart',
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click canopy.vl.json and choose Open With → JSON.');
      await openWith(cast, chartFile, 'JSON');
      const panel = dock(page);
      await panel.locator('input:visible').first().waitFor();
      assert.match(await panel.innerText(), /width[\s\S]*330/);
      await cast.wait(880);
      cast.marker('Choose Open With → Editor to inspect the same file as text.');
      await openWith(cast, chartFile);
      const source = editor(page);
      assert((await source.innerText()).includes('Street trees by district'));
      await cast.zoomTo({ x: 564, y: 239 }, { ...camera, scale: 1.56, follow: 'off' });
      await cast.wait(1100);
      await out(cast);
    }
  },
  {
    name: 'vega-multiple-views', title: 'Update a live Vega-Lite chart',
    async setup(page) {
      await file(page, chartFile).dblclick();
      await render(page).click();
      await chart(page).waitFor();
      await file(page, chartFile).click({ button: 'right' });
      await page.locator('.lm-Menu-item').filter({ hasText: /^Open With$/ }).hover();
      await menu(page, 'Editor').click();
      await editor(page).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      const area = editor(page);
      cast.marker('Drag the editor tab beside the rendered chart.');
      await splitEditor(cast, chart(page));
      assert.deepEqual(await barColor(page), [0, 128, 128, 255]);
      const color = area.getByText('"teal"', { exact: true });
      cast.marker('Change the bar color from teal to coral in the source.');
      await cast.zoomTo({ x: 755, y: 295 }, { ...camera, scale: 1.31, follow: 'off' });
      await replaceWord(cast, color, 'coral');
      assert((await area.innerText()).includes('"color": "coral"'));
      await cast.wait(440);
      assert.deepEqual(await barColor(page), [255, 127, 80, 255]);
      cast.marker('The chart updates without saving the file.');
      assert(await dock(page).locator('.jp-mod-dirty').count() > 0);
      await cast.wait(1100);
      await out(cast);
    }
  },
  {
    name: 'view-pdf', title: 'Read a PDF in JupyterLab',
    async run(cast) {
      const { page } = cast;
      assert(await page.evaluate(() => navigator.pdfViewerEnabled), 'Use a Chromium build with PDF support');
      cast.marker('Double-click report.pdf in the file browser.');
      await openFile(cast, 'report.pdf');
      const frame = dock(page).locator('iframe');
      await frame.contentFrame().locator('object[type="application/pdf"][data^="blob:"]').waitFor();
      await cast.wait(1200);
      assert(page.frames().some(f => f.url().startsWith('chrome-extension://')), 'Expected Chromium PDF viewer');
      cast.marker('Read the report in the new tab alongside your other documents.');
      const box = await frame.boundingBox();
      assert(box);
      const chart = { x: box.x + box.width * 0.67, y: box.y + box.height * 0.42 };
      await cast.zoomTo(chart, { ...camera, scale: 1.53, follow: 'off' });
      await cast.wait(1750);
      await out(cast);
    }
  },
  {
    name: 'view-csv', title: 'Choose a delimiter in the CSV viewer',
    desktop: true,
    async run(cast) {
      const { page } = cast;
      cast.marker('Double-click trees.csv to open the data grid.');
      await openFile(cast, 'trees.csv');
      const delimiter = dock(page).locator('select').filter({ has: page.locator('option[value=";"]') });
      await delimiter.waitFor();
      assert.equal(await delimiter.inputValue(), ',');
      await cast.wait(550);
      cast.marker('Set the delimiter to a semicolon.');
      await cast.zoomTo({ x: 585, y: 170 }, { ...camera, scale: 1.88, follow: 'off', wait: false });
      await chooseOption(cast, delimiter, ';');
      await cast.moveTo({ x: 355, y: 184 }, { duration: 400 });
      assert.equal(await delimiter.inputValue(), ';');
      const grid = dock(page).locator('canvas:visible').first();
      await grid.waitFor();
      await cast.wait(470);
      cast.marker('The grid now shows each field in its own column.');
      await cast.zoomTo({ x: 765, y: 249 }, { ...camera, scale: 1.29, follow: 'off' });
      await cast.wait(1200);
      await out(cast);
    }
  },
  {
    name: 'view-json', title: 'Search a JSON tree',
    async run(cast) {
      const { page } = cast;
      cast.marker('Double-click blocks.json to open the tree viewer.');
      await openFile(cast, 'blocks.json');
      const find = dock(page).locator('input:visible').first();
      await find.waitFor();
      assert(!((await dock(page).innerText()).includes('River Rd')));
      cast.marker('Enter “River” in the search box.');
      await cast.zoomTo(find, follow);
      await cast.click(find, { duration: 950 });
      await cast.moveTo({ x: 1050, y: 163 }, { duration: 290 });
      await cast.type('River');
      await cast.wait(520);
      assert((await dock(page).innerText()).includes('River Rd'));
      cast.marker('The matching branch opens to reveal River Rd in Central.');
      const found = dock(page).getByText('River', { exact: true }).first();
      await found.waitFor();
      await cast.zoomTo({ x: 534, y: 214 }, { ...camera, scale: 1.86, follow: 'off' });
      await cast.wait(1150);
      await out(cast);
    }
  },
] satisfies Scene[];
