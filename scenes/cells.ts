import { strict as assert } from 'node:assert';
import { type Scene, camera } from '../common.ts';
import type { Locator, Page } from 'playwright';

const code = (page: Page) => page.locator('.jp-Notebook .jp-CodeCell');
const prompt = (cell: Locator) => cell.locator('.jp-InputPrompt');
const sources = [
  'from museum import bar_chart, read_visits',
  'bar_chart(visits)',
  'visits = read_visits("visits.csv")',
  'print(f"Total visits: {sum(visits.values()):,}")',
  ''
];
async function assertOrder(page: Page, expected: number[]) {
  // Read only the source lines so adding the live outputs cannot change the comparison.
  const actual = await code(page).locator('.cm-content').allTextContents();
  assert.deepEqual(actual.map(value => value.trim()), expected.map(index => sources[index]));
}

export default [{
  name: 'cells',
  title: 'Rearrange notebook cells',
  start: { x: 556, y: 414 },
  async setup(page) {
    await page.getByText('Attendance.ipynb', { exact: true }).dblclick();
    await page.locator('.jp-Notebook-ExecutionIndicator[data-status="idle"]').waitFor();
    await code(page).nth(4).locator('.cm-content').waitFor();
    await page.getByRole('heading', { name: 'Museum visits' }).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await assertOrder(page, [0, 1, 2, 3, 4]);
  },

  async run(cast) {
    const { page } = cast;
    const all = code(page);
    const chart = all.filter({ hasText: 'bar_chart(visits)' });
    const total = all.filter({ hasText: 'print(' });
    const chartPrompt = prompt(chart);
    const output = chart.locator('.jp-OutputArea-output[data-mime-type="image/svg+xml"] img');
    const start = await chartPrompt.boundingBox();
    assert(start);

    cast.marker("Select the chart cell by its prompt on the left.");
    await cast.zoomTo({ x: start.x + 312, y: start.y + 115 },
      { ...camera, scale: 1.57, follow: 'off' });
    await cast.click(chartPrompt, { duration: 620 });
    assert(await chart.evaluate(cell => cell.classList.contains('jp-mod-active')));
    await cast.spotlight(chartPrompt, { duration: 1000, padding: 4, radius: 5, wait: true });

    cast.marker("Drag it below the total to load the data first.");
    await cast.drag(chartPrompt, all.last(), {
      duration: 220, dragDuration: 1290, toPosition: { x: 0.055, y: 0.1 }
    });
    await assertOrder(page, [0, 2, 3, 1, 4]);
    await cast.wait(710);

    cast.marker("Run each cell in order with Shift + Enter to show the total and chart.");
    await cast.click(prompt(all.first()), { duration: 520 });
    // The prompts show which cell the kernel has finished running.
    for (let i = 0; i < 4; i++) {
      await cast.press('Shift+Enter');
      await all.nth(i).locator('.jp-InputPrompt').filter({ hasText: '[' + (i + 1) + ']' }).waitFor();
      if (i < 3) await cast.wait(340);
    }
    await total.getByText('Total visits: 1,510', { exact: true }).waitFor();
    await output.waitFor();
    assert.equal(await output.evaluate(async (img: HTMLImageElement) => {
      await img.decode();
      const svg = decodeURIComponent(img.src.slice(img.src.indexOf(',') + 1));
      return new DOMParser().parseFromString(svg, 'image/svg+xml').querySelectorAll('rect').length;
    }), 7);
    await cast.wait(1150);

    cast.marker("Drag the chart cell above the total. The output moves with it.");
    await cast.drag(chartPrompt, total, {
      duration: 700, dragDuration: 1220, toPosition: { x: 0.055, y: 0.1 }
    });
    await assertOrder(page, [0, 2, 1, 3, 4]);
    await output.waitFor();
    const [barBox, totalBox] = await Promise.all([output.boundingBox(), total.boundingBox()]);
    assert(barBox && totalBox && barBox.y + barBox.height < totalBox.y);
    await cast.wait(1050);
    await cast.zoomOut({ ...camera, wait: true });
  }
}] satisfies Scene[];
