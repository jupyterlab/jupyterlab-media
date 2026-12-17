/** The Notebooks page, using four small notebooks and a local chart helper. */
import { strict as assert } from 'node:assert';
import type { Locator, Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';

const notebooks = (page: Page) => page.locator('.jp-Notebook:visible');
const code = (page: Page) => notebooks(page).locator('.jp-CodeCell');
const editor = (cell: Locator) => cell.locator('.cm-content');
const prompt = (cell: Locator) => cell.locator('.jp-InputPrompt');
const menuItem = (page: Page, name: string) =>
  page.locator('.lm-Menu-itemLabel:visible').filter({ hasText: new RegExp('^' + name + '$') });
const hideFiles = (page: Page) => page.locator('[role=tab][data-id=filebrowser]').click();

async function open(page: Page, name: string, runCount = 1) {
  await page.locator('.jp-DirListing-itemText').filter({ hasText: name + '.ipynb' }).dblclick();
  await page.locator('.jp-Notebook-ExecutionIndicator[data-status="idle"]:visible').waitFor();
  await page.getByText(/ipykernel\) \| Idle/).first().waitFor();
  for (let i = 0; i < runCount; i++) {
    const cell = code(page).nth(i);
    await editor(cell).click({ position: { x: 10, y: 8 } });
    await page.keyboard.press('Control+Enter');
    await prompt(cell).filter({ hasText: '[' + (i + 1) + ']' }).waitFor();
  }
}

async function chartSource(output: Locator) {
  await output.waitFor();
  return output.evaluate(async (img: HTMLImageElement) => {
    await img.decode();
    return img.src;
  });
}

async function harvest(page: Page) {
  await open(page, 'Harvest', 2);
  await hideFiles(page);
  await chartSource(code(page).nth(1).locator('.jp-OutputArea-output img'));
}

export default [
  {
    name: 'tab-completion', title: 'Complete Python names with Tab',
    async setup(page) {
      await open(page, 'Summary');
      // Warm Jedi's import cache. IPython limits type lookup to 400 ms by default.
      const blank = editor(code(page).last());
      await blank.click();
      await page.keyboard.type('stats.m');
      await page.keyboard.press('Tab');
      await page.locator('.jp-Completer [data-value="mean"]').waitFor();
      await page.keyboard.press('Escape');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('Escape');
      assert.equal((await blank.innerText()).trim(), '');
    },
    async run(cast) {
      const { page } = cast;
      const cell = code(page).last();
      const suggestions = page.locator('.jp-Completer');
      const mean = suggestions.locator('[data-value="mean"]');

      cast.marker('Type part of a name in a code cell.');
      await cast.zoomTo({ x: 582, y: 320 }, { ...camera, scale: 1.68, follow: 'off', wait: false });
      await cast.click(editor(cell), { position: { x: 0.1, y: 0.5 }, duration: 540 });
      await cast.moveTo({ x: 733, y: 364 }, { duration: 330 });
      await cast.type('stats.m');
      await cast.wait(370);

      cast.marker('Press Tab to see matching names and their types.');
      await cast.press('Tab');
      await mean.locator('.jp-Completer-typeExtended').filter({ hasText: 'function' }).waitFor();
      await cast.wait(1150);
      await cast.press('ArrowDown');
      await suggestions.locator('.jp-mod-active[data-value="mean"]').waitFor();
      await cast.wait(740);

      cast.marker('Press Enter to insert mean, then run the calculation.');
      await cast.press('Enter');
      await suggestions.waitFor({ state: 'hidden' });
      assert.equal((await editor(cell).innerText()).trim(), 'stats.mean');
      await cast.wait(420);
      await cast.type('(apples)');
      await cast.wait(600);
      await cast.press('Control+Enter');
      await cell.locator('.jp-OutputArea-output').getByText('30', { exact: true }).waitFor();
      await cast.wait(1050);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'collapse-code', title: 'Collapse and expand code and output',
    setup: harvest,
    async run(cast) {
      const cell = code(cast.page).nth(1);
      const inputBar = cell.locator('.jp-InputCollapser');
      const outputBar = cell.locator('.jp-OutputCollapser');
      const chart = cell.locator('.jp-OutputArea-output img');
      const initial = await chartSource(chart);
      cast.marker('Click the upper blue bar to hide the code.');
      await cast.zoomTo({ x: 320, y: 310 }, { ...camera, scale: 1.62, follow: 'off' });
      await cast.spotlight(inputBar, { duration: 750, padding: 6, radius: 5, wait: true });
      await cast.click(inputBar, { duration: 750 });
      await editor(cell).waitFor({ state: 'hidden' });
      assert(await chart.isVisible());
      await cast.wait(720);

      cast.marker('Click the lower bar to hide output.');
      await cast.click(outputBar, { duration: 500, position: { x: 0.5, y: 0.24 } });
      await chart.waitFor({ state: 'hidden' });
      await cast.wait(900);

      cast.marker('Click the collapsed cell to restore it.');
      await cast.click(cell.locator('.jp-InputPlaceholder .jp-Placeholder-content'),
        { duration: 560, position: { x: 0.2, y: 0.5 } });
      await editor(cell).waitFor();
      if (!(await chart.isVisible())) {
        await cast.wait(650);
        await cast.click(outputBar, { duration: 610 });
      }
      assert.equal(await chartSource(chart), initial);
      await cast.wait(890);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'scroll-outputs', title: 'Scroll inside a long cell output',
    async setup(page) {
      await open(page, 'Picking');
      await code(page).first().locator('.jp-OutputArea-output').filter({ hasText: 'Row 40' }).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      const first = code(page).first();
      const area = first.locator('.jp-OutputArea');
      const last = code(page).last();
      cast.marker('Right-click a cell with a long output.');
      await cast.zoomTo({ x: 655, y: 338 }, follow);
      await cast.rightClick(editor(first), { duration: 650, position: { x: 0.22, y: 0.5 } });
      const scrolling = menuItem(page, 'Enable Scrolling for Outputs');
      await scrolling.waitFor();
      await cast.wait(380);

      cast.marker('Choose Enable Scrolling for Outputs.');
      await cast.hover(scrolling, { duration: 720 });
      await cast.wait(620);
      await cast.click(scrolling, { duration: 100 });
      await page.locator('.jp-Notebook .jp-mod-outputsScrolled').waitFor();
      await cast.zoomTo({ x: 660, y: 403 }, { ...camera, scale: 1.25, follow: 'off' });
      const box = await area.boundingBox();
      assert(box);
      const distance = await area.evaluate(el => el.scrollHeight - el.clientHeight);
      assert(distance > 300);

      cast.marker('Scroll to the last row without moving the notebook.');
      await cast.scroll({ y: distance }, {
        at: { x: box.x + 370, y: box.y + 140 }, duration: 1850
      });
      await cast.wait(540);
      assert(await area.evaluate(el => el.scrollTop > 340));
      assert(Math.abs((await area.boundingBox())!.y - box.y) < 2);

      cast.marker('The next cell stays in reach.');
      await cast.click(prompt(last), { duration: 620 });
      await cast.press('Control+Enter');
      await last.locator('.jp-OutputArea-output').filter({ hasText: 'Collected 248 crates' }).waitFor();
      await cast.wait(670);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'notebook-console', title: 'Connect a console to the notebook kernel',
    async setup(page) {
      await open(page, 'Summary');
      await hideFiles(page);
    },
    async run(cast) {
      const { page } = cast;
      const title = page.getByRole('tab', { name: 'Summary.ipynb' });
      const console = page.locator('.jp-CodeConsole');
      const original = await code(page).locator('.cm-content').allTextContents();
      cast.marker('Right-click the notebook tab.');
      await cast.zoomTo({ x: 445, y: 145 }, follow);
      await cast.rightClick(title, { duration: 720 });
      const command = menuItem(page, 'New Console for Notebook');
      await cast.hover(command, { duration: 580, hold: 660 });

      cast.marker('Choose New Console for Notebook.');
      await cast.click(command, { duration: 140 });
      await console.locator('.cm-content').last().waitFor();
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(860);

      cast.marker('Use the notebook variable in the console.');
      await cast.zoomTo({ x: 360, y: 525 }, { ...camera, scale: 1.44, follow: 'off' });
      await cast.click(console.locator('.cm-content').last(),
        { duration: 640, position: { x: 0.11, y: 0.5 } });
      await cast.moveTo({ x: 460, y: 585 }, { duration: 350 });
      await cast.type('sum(apples)');
      await cast.wait(700);

      cast.marker('Press Shift + Enter to calculate the total.');
      await cast.press('Shift+Enter');
      const result = console.locator('.jp-OutputArea-output').filter({ hasText: '150' });
      await result.waitFor();
      assert.deepEqual(await code(page).locator('.cm-content').allTextContents(), original);
      await cast.wait(950);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'output-view', title: 'Keep a live chart in a separate view',
    setup: harvest,
    async run(cast) {
      const { page } = cast;
      const data = editor(code(page).first());
      const cell = code(page).nth(1);
      const chart = cell.locator('.jp-OutputArea-output img');
      const linked = page.locator('.jp-LinkedOutputView img');
      const original = await chartSource(chart);
      cast.marker('Right-click the cell that produces the chart.');
      await cast.zoomTo({ x: 405, y: 306 }, follow);
      await cast.rightClick(editor(cell), { position: { x: 0.19, y: 0.5 }, duration: 670 });
      const command = menuItem(page, 'Create New View for Cell Output');
      await cast.hover(command, { duration: 600, hold: 650 });

      cast.marker('Create a new output view.');
      await cast.click(command, { duration: 140 });
      assert.equal(await chartSource(linked), original);
      await cast.zoomTo({ x: 350, y: 362 }, { ...camera, scale: 1.39, follow: 'off' });
      await cast.wait(790);

      cast.marker('Change the data and run both cells again.');
      await cast.dblclick(data.getByText('18', { exact: true }), { duration: 620 });
      await cast.moveTo({ x: 454, y: 229 }, { duration: 290 });
      await cast.type('56');
      assert.match(await data.innerText(), /24, 36, 56, 30, 42/);
      await cast.wait(520);
      await cast.press('Shift+Enter');
      await prompt(code(page).first()).filter({ hasText: '[3]' }).waitFor();
      await cast.wait(490);
      await cast.press('Control+Enter');
      await prompt(cell).filter({ hasText: '[4]' }).waitFor();

      cast.marker('The linked chart updates automatically.');
      const updated = await chartSource(chart);
      assert.notEqual(updated, original);
      assert.equal(await chartSource(linked), updated);
      await cast.wait(1000);
      await cast.zoomOut({ ...camera, wait: true });
    }
  },
  {
    name: 'copy-cells', title: 'Copy a cell between notebooks',
    async setup(page) {
      await open(page, 'Harvest', 2);
      await chartSource(code(page).nth(1).locator('.jp-OutputArea-output img'));
      await open(page, 'Forecast');
      await hideFiles(page);
      const target = page.locator('#jp-main-dock-panel');
      const box = await target.boundingBox();
      assert(box);
      await page.getByRole('tab', { name: 'Forecast.ipynb' }).dragTo(target, {
        steps: 38, targetPosition: { x: box.width * 0.85, y: box.height / 2 }
      });
      await notebooks(page).nth(1).waitFor();
      await page.getByRole('heading', { name: 'Apple harvest' }).waitFor();
      await page.getByRole('heading', { name: 'Next week' }).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      const source = notebooks(page).filter({ hasText: 'Apple harvest' }).locator('.jp-CodeCell');
      const destination = notebooks(page).filter({ hasText: 'Next week' }).locator('.jp-CodeCell');
      const from = source.nth(1);
      const to = destination.nth(1);
      const image = '.jp-OutputArea-output img';
      const original = await chartSource(from.locator(image));

      cast.marker('Select the chart cell in the first notebook.');
      await cast.zoomTo({ x: 362, y: 306 }, { ...camera, scale: 1.48, follow: 'off' });
      await cast.click(prompt(from), { duration: 720 });
      await cast.spotlight(prompt(from), { duration: 820, padding: 6, radius: 5, wait: true });
      await cast.zoomOut({ ...camera, wait: true });

      cast.marker('Drag the cell by its prompt into the other notebook.');
      await cast.drag(prompt(from), destination.last(), {
        duration: 200, dragDuration: 1700, toPosition: { x: 0.12, y: 0.1 }
      });
      await editor(to).filter({ hasText: 'chart(apples)' }).waitFor();
      assert.equal(await source.count(), 3);
      assert.equal(await destination.count(), 3);
      assert.equal(await editor(to).innerText(), await editor(from).innerText());
      await cast.wait(630);

      cast.marker('Run the copy with the new data.');
      await cast.zoomTo({ x: 919, y: 302 }, { ...camera, scale: 1.45, follow: 'off' });
      await cast.click(prompt(to), { duration: 510 });
      await cast.press('Control+Enter');
      await prompt(to).filter({ hasText: '[2]' }).waitFor();
      await to.locator(image).waitFor();
      await page.waitForFunction(src => [...document.querySelectorAll('.jp-Notebook .jp-OutputArea-output img')]
        .some(img => img.getAttribute('src') !== src), original);
      assert.notEqual(await chartSource(to.locator(image)), original);
      assert.equal(await chartSource(from.locator(image)), original);
      await cast.wait(950);

      cast.marker('The original cell and its chart stay in place.');
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(710);
    }
  },
  {
    name: 'notebook-views', title: 'Open synchronized notebook views',
    setup: harvest,
    async run(cast) {
      const { page } = cast;
      const title = page.getByRole('tab', { name: 'Harvest.ipynb' });
      const views = notebooks(page);
      const left = views.first().locator('.jp-CodeCell');
      const right = views.nth(1).locator('.jp-CodeCell');
      const image = '.jp-OutputArea-output img';
      const original = await chartSource(left.nth(1).locator(image));

      cast.marker('Right-click the tab and choose New View for Notebook.');
      await cast.zoomTo({ x: 450, y: 180 }, follow);
      await cast.rightClick(title, { duration: 720 });
      const command = menuItem(page, 'New View for Notebook');
      await cast.hover(command, { duration: 700, hold: 680 });
      await cast.click(command, { duration: 160 });
      await title.nth(1).waitFor();
      assert.equal(await chartSource(right.nth(1).locator(image)), original);
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(700);

      cast.marker('Edit a number on the left. Both views change.');
      await cast.zoomTo({ x: 622, y: 290 }, { ...camera, scale: 1.18, follow: 'off' });
      await cast.dblclick(editor(left.first()).getByText('24', { exact: true }), { duration: 770 });
      await cast.moveTo({ x: 403, y: 210 }, { duration: 300 });
      await cast.type('48');
      await editor(right.first()).filter({ hasText: '[48, 36, 18, 30, 42]' }).waitFor();
      await cast.spotlight(editor(right.first()).getByText('48', { exact: true }),
        { padding: 6, radius: 5, duration: 920, wait: true });

      cast.marker('Run the two cells to refresh both charts.');
      await cast.press('Shift+Enter');
      await prompt(left.first()).filter({ hasText: '[3]' }).waitFor();
      await cast.wait(510);
      await cast.press('Control+Enter');
      await prompt(right.nth(1)).filter({ hasText: '[4]' }).waitFor();
      const updated = await chartSource(left.nth(1).locator(image));
      assert.notEqual(updated, original);
      assert.equal(await chartSource(right.nth(1).locator(image)), updated);
      await cast.wait(980);
      await cast.zoomOut({ ...camera, wait: true });
    }
  }
] satisfies Scene[];
