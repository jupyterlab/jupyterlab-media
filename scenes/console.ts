/** Code consoles and documents backed by a live Python kernel. */
import { strict as assert } from 'node:assert';
import type { Cast } from 'autokast';
import type { Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';

const file = (page: Page, name: string) =>
  page.locator('.jp-DirListing-itemText').filter({ hasText: name });
const menu = (page: Page, text: RegExp) => page.locator('.lm-Menu-item').filter({ hasText: text });
const consoleCard = (page: Page) =>
  page.locator('.jp-LauncherCard[data-category="Console"]:visible').filter({ hasText: 'Python 3' });
const editor = (page: Page) => page.locator('.jp-FileEditor .cm-content');
const prompt = (page: Page) => page.locator('.jp-CodeConsole-promptCell .cm-content');
const history = (page: Page) => page.locator('.jp-CodeConsole-content');
const output = (page: Page, text: string) =>
  history(page).locator('.jp-OutputArea-output').filter({ hasText: text });
const selectKernel = (page: Page) => page.locator('.jp-Dialog .jp-mod-accept');
const zoom = (cast: Cast, x: number, y: number, scale: number) =>
  cast.zoomTo({ x, y }, { ...camera, scale, follow: 'off' });
const back = (cast: Cast) => cast.zoomOut({ ...camera, wait: true });
const baskets = 'baskets = [24, 16, 20]';

async function ready(page: Page) {
  await prompt(page).waitFor();
  await page.getByText(/ipykernel\) \| Idle/).first().waitFor();
  await history(page).getByText(/IPython 9/).first().waitFor();
}

async function startConsole(page: Page) {
  await consoleCard(page).click();
  await ready(page);
  await prompt(page).click();
  await page.keyboard.type(baskets);
  await page.keyboard.press('Shift+Enter');
  await history(page).locator('.jp-InputPrompt').filter({ hasText: '[1]' }).waitFor();
}

async function calculate(cast: Cast, expression: string, answer: string) {
  const { page } = cast;
  await cast.type(expression);
  assert.equal((await prompt(page).innerText()).trim(), expression);
  await cast.wait(320);
  await cast.press('Shift+Enter');
  await output(page, answer).waitFor();
  await cast.wait(830);
}

async function openEditor(page: Page, name: string) {
  await file(page, name).dblclick();
  await editor(page).waitFor();
}

async function attachConsole(page: Page, name: string) {
  await openEditor(page, name);
  await editor(page).click({ button: 'right', position: { x: 240, y: 58 } });
  await menu(page, /^Create Console for Editor/).click();
  await selectKernel(page).click();
  await ready(page);
  // Return keyboard focus to the editor before demonstrating line selection.
  await editor(page).click({ position: { x: 8, y: 12 } });
  await page.keyboard.press('Control+Home');
}

export default [
  {
    name: 'create-console', title: 'Start a Python console',
    start: { x: 356, y: 233 },
    async setup(page) {
      await file(page, 'harvest.py').dblclick();
      await editor(page).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Click + to open a Launcher.');
      await cast.zoomTo({ x: 400, y: 245 }, follow);
      await cast.click(page.locator('.jp-FileBrowser-toolbar [data-command="launcher:create"]'), { duration: 690 });
      const python = consoleCard(page);
      await python.waitFor();
      await cast.wait(450);

      cast.marker('Choose Python 3 under Console.');
      await cast.hover(python, { duration: 740, hold: 420 });
      await cast.click(python);
      await back(cast);
      await ready(page);

      cast.marker('Type a calculation at the prompt and press Shift+Enter.');
      await calculate(cast, '6 * 7', '42');
      await cast.spotlight(output(page, '42'), { duration: 1000, wait: true, padding: 5 });
    }
  },
  {
    name: 'console-history', title: 'Browse the console history',
    start: { x: 914, y: 536 },
    setup: startConsole,
    async run(cast) {
      const { page } = cast;
      cast.marker('Run sum(baskets) with Shift+Enter.');
      // Keep one shot for all steps, so the earlier cells stay in view above the prompt.
      await zoom(cast, 769, 439, 1.28);
      await calculate(cast, 'sum(baskets)', '60');

      cast.marker('Press the up arrow twice to recall earlier commands.');
      await cast.press('ArrowUp');
      await prompt(page).filter({ hasText: 'sum(baskets)' }).waitFor();
      await cast.wait(900);
      await cast.press('ArrowUp');
      await prompt(page).filter({ hasText: baskets }).waitFor();
      await cast.wait(940);

      cast.marker('Press the down arrow to return to the more recent command.');
      await cast.press('ArrowDown');
      await prompt(page).filter({ hasText: 'sum(baskets)' }).waitFor();
      await cast.wait(1050);
      await back(cast);
    }
  },
  {
    name: 'clear-console', title: 'Clear the console and keep its variables',
    async setup(page) {
      await startConsole(page);
      await page.keyboard.type('sum(baskets)');
      await page.keyboard.press('Shift+Enter');
      await output(page, '60').waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click in the console.');
      await cast.zoomTo({ x: 585, y: 272 }, follow);
      await cast.rightClick({ x: 516, y: 348 }, { duration: 540 });
      const clear = menu(page, /^Clear Console Cells$/);
      await clear.waitFor();
      await cast.wait(400);

      cast.marker('Choose Clear Console Cells to remove old cells.');
      await cast.hover(clear, { duration: 510, hold: 450 });
      await cast.click(clear);
      await output(page, '60').waitFor({ state: 'detached' });
      await cast.wait(610);
      await back(cast);

      cast.marker('Run max(baskets) to check that the kernel still knows the list.');
      await cast.click(prompt(page), { duration: 630, position: { x: 0.26, y: 0.5 } });
      await calculate(cast, 'max(baskets)', '24');
      assert.equal(await history(page).getByText(baskets, { exact: true }).count(), 0);
      await cast.spotlight(output(page, '24'), { duration: 1000, wait: true, padding: 5 });
    }
  },
  {
    name: 'editor-console', title: 'Connect a file editor to a console',
    setup: page => openEditor(page, 'harvest.py'),
    async run(cast) {
      const { page } = cast;
      cast.marker('Right-click inside the Python file.');
      await cast.zoomTo({ x: 548, y: 211 }, follow);
      const code = editor(page).locator('.cm-line').filter({ hasText: 'total =' });
      await cast.rightClick(code, { position: { x: 0.255, y: 0.5 }, duration: 620 });
      const create = menu(page, /^Create Console for Editor/);
      await create.waitFor();
      await cast.wait(350);

      cast.marker('Choose Create Console for Editor.');
      await cast.hover(create, { duration: 640, hold: 460 });
      await cast.click(create);
      await selectKernel(page).waitFor();
      await zoom(cast, 640, 360, 1.85);

      cast.marker('Select the Python kernel. A console opens below the file.');
      await cast.wait(450);
      await cast.click(selectKernel(page), { duration: 560 });
      await back(cast);
      await ready(page);
      const [source, consoleBox] = await Promise.all([
        page.locator('.jp-FileEditor').boundingBox(), history(page).boundingBox()
      ]);
      assert(source && consoleBox && source.y + source.height < consoleBox.y);
      await cast.spotlight(prompt(page), { padding: 5, duration: 1100, wait: true });
    }
  },
  {
    name: 'send-code', title: 'Send code from an editor to a console',
    setup: page => attachConsole(page, 'harvest.py'),
    async run(cast) {
      const { page } = cast;
      const lines = editor(page).locator('.cm-line');
      cast.marker('Click the baskets line and press Shift+Enter to run it.');
      await cast.zoomTo({ x: 542, y: 186 }, follow);
      await cast.click(lines.filter({ hasText: baskets }), { position: { x: 0.14, y: 0.5 }, duration: 680 });
      await cast.wait(410);
      await cast.press('Shift+Enter');
      await history(page).locator('.cm-line').filter({ hasText: baskets }).waitFor();
      await back(cast);
      await cast.wait(620);

      cast.marker('Drag across the last two lines to select both.');
      await cast.drag(lines.filter({ hasText: 'total =' }), lines.filter({ hasText: 'print(' }), {
        duration: 510, dragDuration: 1160,
        position: { x: 0.001, y: 0.5 }, toPosition: { x: 0.22, y: 0.5 }
      });
      await cast.wait(500);

      cast.marker('Press Shift+Enter to send the selection to the same kernel.');
      await cast.press('Shift+Enter');
      const result = output(page, '60 apples');
      await result.waitFor();
      await zoom(cast, 800, 525, 1.36);
      await cast.spotlight(result, { padding: 5, duration: 1100, wait: true });
      await back(cast);
    }
  },
  {
    name: 'run-markdown', title: 'Run a code block in a Markdown file',
    setup: page => attachConsole(page, 'Orchard.md'),
    async run(cast) {
      const { page } = cast;
      const code = editor(page).locator('.cm-line').filter({ hasText: 'glasses =' });
      cast.marker('Click inside the Python block. Select no text.');
      await cast.zoomTo({ x: 552, y: 152 }, follow);
      await cast.click(code, { duration: 700, position: { x: 0.093, y: 0.5 } });
      await cast.moveTo({ x: 679, y: 207 }, { duration: 390 });
      assert.equal(await page.evaluate(() => getSelection()?.isCollapsed), true);
      await cast.wait(440);

      cast.marker('Shift+Enter runs the block.');
      await back(cast);
      await cast.press('Shift+Enter');
      const result = output(page, '15 glasses of juice');
      await result.waitFor();
      assert.match(await history(page).innerText(), /apples = 60/);
      await cast.wait(680);

      cast.marker('The console shows all three lines and their result.');
      await zoom(cast, 800, 525, 1.36);
      await cast.spotlight(result, { duration: 1100, padding: 5, wait: true });
      await back(cast);
    }
  },
  {
    name: 'console-completion', title: 'Complete code and read console help',
    start: { x: 880, y: 501 },
    setup: startConsole,
    async run(cast) {
      const { page } = cast;
      cast.marker('Type baskets and a period. Press Tab for list methods.');
      await zoom(cast, 647, 555, 1.76);
      await cast.type('baskets.');
      await cast.wait(420);
      await cast.press('Tab');
      const count = page.locator('.jp-Completer-item').filter({ hasText: 'count' }).first();
      await count.waitFor();
      await cast.wait(720);

      cast.marker('Choose count to complete the method name.');
      await cast.hover(count, { duration: 640, position: { x: 0.6, y: 0.5 }, hold: 390 });
      await cast.click(count, { position: { x: 0.6, y: 0.5 } });
      await prompt(page).filter({ hasText: 'baskets.count' }).waitFor();
      await cast.moveTo({ x: 745, y: 527 }, { duration: 380 });
      await cast.wait(420);

      cast.marker('Press Shift+Tab to see the method signature and documentation.');
      await cast.press('Shift+Tab');
      const help = page.locator('.jp-Tooltip');
      await help.waitFor();
      assert.match(await help.innerText(), /number of occurrences/);
      await cast.wait(1550);
      await back(cast);
    }
  },
  {
    name: 'console-kernel-log', title: 'Follow notebook activity from a console',
    async setup(page) {
      await file(page, 'Harvest.ipynb').dblclick();
      await page.getByText(/ipykernel\) \| Idle/).first().waitFor();
      await page.locator('.jp-Notebook .jp-CodeCell .cm-content').first().click();
      await page.keyboard.press('Control+Enter');
      await page.locator('.jp-Notebook .jp-InputPrompt').filter({ hasText: '[1]' }).waitFor();
    },
    async run(cast) {
      const { page } = cast;
      cast.marker('Choose File, then New Console for Notebook to share the running kernel.');
      await cast.zoomTo({ x: 354, y: 199 }, follow);
      await cast.click(page.getByRole('menuitem', { name: 'File', exact: true }), { duration: 730 });
      const create = menu(page, /^New Console for Notebook$/);
      await cast.hover(create, { duration: 620, hold: 430 });
      await cast.click(create);
      await back(cast);
      await history(page).getByText(/IPython 9/).first().waitFor();

      cast.marker('Choose Show All Kernel Activity only if you trust everyone using this kernel.');
      await cast.rightClick({ x: 559, y: 548 }, { duration: 660 });
      const activity = menu(page, /^Show All Kernel Activity$/);
      await cast.hover(activity, { duration: 450, hold: 540 });
      if (await activity.getAttribute('aria-checked') === 'true') {
        await page.keyboard.press('Escape');
      } else {
        await cast.click(activity);
        // Only this example notebook and its attached console use this local kernel.
        // Leave the option to suppress warnings for other kernels unchecked.
        const confirm = page.locator('.jp-Dialog button').filter({ hasText: 'Show All Activity' });
        await confirm.waitFor();
        await cast.wait(950);
        await cast.hover(confirm, { duration: 740, hold: 500 });
        await cast.click(confirm);
        await confirm.waitFor({ state: 'detached' });
      }
      await cast.wait(460);

      cast.marker('Press Ctrl+Enter to run the last cell.');
      const cell = page.locator('.jp-Notebook .jp-CodeCell .cm-content').last();
      await cast.click(cell, { duration: 780, position: { x: 0.15, y: 0.5 } });
      await cast.wait(370);
      await cast.press('Control+Enter');
      await page.locator('.jp-Notebook .jp-OutputArea-output').filter({ hasText: '60' }).waitFor();
      const result = output(page, '60');
      await result.waitFor();

      cast.marker('The calculation and its result also appear in the console.');
      assert.match(await history(page).innerText(), /sum\(baskets\)/);
      await cast.wait(560);
      await cast.spotlight(result, { padding: 5, duration: 1100, wait: true });
    }
  }
] satisfies Scene[];
