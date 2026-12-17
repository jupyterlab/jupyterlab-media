import { strict as assert } from 'node:assert';
import type { Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';

const row = (page: Page, name: string) => page.locator('.jp-DirListing').getByText(name, { exact: true });
const code = (page: Page) => page.locator('.jp-Notebook .jp-CodeCell').first();
const focus = { ...camera, scale: 1.55, follow: 'off' } as const;

async function kernel(page: Page) {
  await page.locator('.jp-Notebook-ExecutionIndicator[data-status="idle"]:visible').waitFor();
  await page.getByText(/ipykernel\) \| Idle/).first().waitFor();
}

// Confirm that the real panel, model, and cell widgets agree with the narration.
async function inspectPanel(page: Page) {
  return page.evaluate(() => {
    type Model = { type: string; outputs?: { length: number } };
    type NotebookPanel = {
      content: { widgets: { model: Model }[] };
      model: { cells: { length: number; get: (i: number) => Model } };
    };
    const panel = (window as Window & { jupyterapp?: { shell: { currentWidget: NotebookPanel } } })
      .jupyterapp!.shell.currentWidget;
    const cells = panel.model.cells;
    return {
      types: Array.from({ length: cells.length }, (_, i) => cells.get(i).type),
      outputs: cells.get(1).outputs!.length,
      sameModels: panel.content.widgets.every((w, i) => w.model === cells.get(i))
    };
  });
}

export default [
  {
    name: 'workspace-tour', title: 'Explore a dataset in JupyterLab',
    async run(cast) {
      const { page } = cast;
      const dock = page.locator('#jp-main-dock-panel');
      cast.marker('Open rain.csv in the file browser to inspect the data.');
      await cast.zoomTo(row(page, 'rain.csv'), follow);
      await cast.dblclick(row(page, 'rain.csv'), { duration: 720 });
      const grid = dock.locator('canvas:visible').first();
      await grid.waitFor();
      await cast.zoomTo({ x: 455, y: 198 }, { ...focus, scale: 1.75 });
      await cast.wait(1200);
      cast.marker('Open the notebook that reads this file.');
      await cast.dblclick(row(page, 'Rainfall.ipynb'), { duration: 760 });
      await code(page).waitFor();
      await cast.zoomOut({ ...camera, wait: true });
      await kernel(page);
      await cast.wait(500);
      cast.marker('Drag the notebook tab to the right edge to compare both views.');
      const tab = dock.getByRole('tab', { name: /Rainfall.ipynb/, selected: true });
      await cast.drag(tab, dock, {
        position: { x: 0.32, y: 0.5 }, toPosition: { x: 0.90, y: 0.43 },
        duration: 680, dragDuration: 1440
      });
      await grid.waitFor();
      const left = await grid.boundingBox();
      const right = await code(page).boundingBox();
      assert(left && right && left.x < right.x && right.x > 620);
      await cast.wait(760);
      cast.marker('Run the Python cell with Ctrl+Enter.');
      await cast.zoomTo(code(page), { ...focus, scale: 1.4 });
      await cast.click(code(page).locator('.cm-content'), { duration: 650 });
      await cast.wait(350);
      await cast.press('Control+Enter');
      const output = code(page).getByText('Feb 62 mm', { exact: true });
      await output.waitFor();
      cast.marker('February had the most rain, with 62 mm.');
      await cast.spotlight(output, { duration: 1200, padding: 5, wait: true });
      await cast.zoomOut({ ...camera, wait: true });
      await cast.wait(550);
    }
  },
  {
    name: 'notebook-architecture', title: 'Notebook panels, cells and outputs',
    async setup(page) {
      await row(page, 'Cells.ipynb').dblclick();
      await kernel(page);
      await page.locator('[role=tab][data-id=filebrowser]').click();
      assert.deepEqual(await inspectPanel(page), {
        types: ['markdown', 'code', 'raw'], outputs: 0, sameModels: true
      });
    },
    async run(cast) {
      const { page } = cast;
      const toolbar = page.locator('.jp-NotebookPanel-toolbar');
      const raw = page.locator('.jp-Notebook .jp-RawCell');
      cast.marker('A NotebookPanel contains a toolbar and a notebook widget.');
      await cast.caption('A NotebookPanel holds a toolbar and a notebook.', { duration: 2900 });
      await cast.hover(toolbar, { duration: 600, position: { x: 0.27, y: 0.5 } });
      await cast.spotlight(toolbar, { duration: 1450, padding: 3, wait: true });
      await cast.wait(620);
      cast.marker('Each cell widget displays a cell from the notebook model.');
      await cast.caption('Each cell widget displays a cell from the model.', { duration: 3100 });
      await cast.zoomTo({ x: 480, y: 255 }, focus);
      await cast.click(raw.locator('.cm-content'), { duration: 730 });
      await cast.wait(560);
      await cast.click(code(page).locator('.cm-content'), { duration: 710 });
      await cast.wait(690);
      cast.marker('Run the code cell. Its output list gains one entry.');
      await cast.press('Control+Enter');
      const output = code(page).getByText('Total: 42', { exact: true });
      await output.waitFor();
      assert.equal((await inspectPanel(page)).outputs, 1);
      await cast.zoomOut({ ...camera, wait: true });
      await cast.caption('The code cell now has one output in its model.', { duration: 2550 });
      await cast.spotlight(output, { duration: 1450, padding: 6, wait: true });
      await cast.wait(900);
      cast.marker('Insert a cell, then undo the change to the cell list.');
      await cast.press('Escape');
      await cast.wait(400);
      await cast.press('b');
      await page.locator('.jp-Notebook .jp-CodeCell').nth(1).waitFor();
      assert.equal((await inspectPanel(page)).types.length, 4);
      await cast.wait(980);
      await cast.press('z');
      await page.locator('.jp-Notebook .jp-CodeCell').nth(1).waitFor({ state: 'detached' });
      assert.deepEqual(await inspectPanel(page), {
        types: ['markdown', 'code', 'raw'], outputs: 1, sameModels: true
      });
      await cast.caption('Undo restores the original three cells.', { duration: 2100 });
      await cast.wait(1700);
    }
  }
] satisfies Scene[];
