import { strict as assert } from 'node:assert';
import { type Scene, camera } from '../common.ts';


export default [{
  name: 'tooltip',
  title: 'Inline help with Shift+Tab',
  start: { x: 625, y: 460 },
  async setup(page) {
    await page.locator('.jp-DirListing-itemText').filter({hasText:'Cycling.ipynb'}).dblclick();
    await page.locator('.jp-Notebook-ExecutionIndicator[data-status="idle"]').waitFor({state:'attached'});
    await page.locator('[role=tab][data-id=filebrowser]').click();
    await page.getByText(/ipykernel\) \| Idle/).first().waitFor();
    const inputs = page.locator('.jp-CodeCell .cm-content');
    await inputs.first().click();
    await page.keyboard.press('Shift+Enter');
    await page.locator('.jp-CodeCell .jp-InputPrompt').first().filter({hasText:'[1]'}).waitFor();
    await inputs.last().click();
    await page.keyboard.press('Control+Enter');
    const img = page.locator('.jp-OutputArea-output img');
    await img.waitFor({timeout:20000});
    await img.evaluate((el: HTMLImageElement) => el.decode());
    await page.evaluate(() => document.fonts.ready);
  },

  async run(cast) {
    const { page } = cast;
    const cell = page.locator('.jp-CodeCell .cm-content').last();
    const plot = page.locator('.jp-OutputArea-output img');
    const before = await plot.getAttribute('src');
    const tip = page.locator('.jp-Tooltip');
    cast.marker("Click inside plt.scatter in the plotting cell.");
    await cast.wait(400);
    await cast.zoomTo({ x: 519, y: 480 }, { ...camera, scale: 1.48, follow: 'off', wait: false });
    await cast.click(cell.getByText('scatter', { exact: true }), { duration: 680 });
    // Park the enlarged text cursor clear of the function and the signature.
    const box = await cell.boundingBox();
    assert(box);
    await cast.moveTo({ x: box.x + 168, y: box.y - 13 }, { duration: 300 });
    await cast.wait(200);

    cast.marker("Press Shift+Tab for inline help.");
    await cast.press('Shift+Tab');
    await tip.waitFor();
    assert.match(await tip.innerText(), /scatter/);
    await cast.wait(1700);

    cast.marker("Scroll to s, the parameter that controls the marker size.");
    // Locate the explanatory sentence in the kernel's real scrollable docstring.
    const sizeLine = () => tip.evaluate(el => {
      const nodes = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      const needle = 'The marker size in points';
      for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
        const pos = node.textContent!.indexOf(needle);
        if (pos === -1) continue;
        const range = document.createRange();
        range.setStart(node, pos);
        range.setEnd(node, pos + needle.length);
        return range.getBoundingClientRect().top;
      }
      throw new Error('Expected the size description from matplotlib');
    });
    const panel = await tip.boundingBox();
    assert(panel && panel.y > 235, 'The tooltip must fit inside the camera crop');
    const y = Math.round(await sizeLine() - panel.y - 143);
    await cast.scroll({ y }, { at: { x: panel.x + panel.width - 39, y: panel.y + 110 }, duration: 900 });
    await cast.wait(400);
    const row = await sizeLine();
    assert(row > panel.y + 25 && row < panel.y + panel.height - 44);
    await cast.spotlight({ x: panel.x + 10, y: row - 18, width: 538, height: 52 },
      { padding: 5, radius: 5, duration: 1200, wait: true });
    await cast.wait(350);

    cast.marker("Press Esc, change s from 40 to 240 and press Ctrl+Enter to redraw the plot.");
    await cast.press('Escape');
    await tip.waitFor({ state: 'hidden' });
    await cast.wait(270);
    const value = cell.getByText('40', { exact: true });
    const pos = await value.boundingBox();
    assert(pos);
    await cast.dblclick(value, { duration: 650 });
    await cast.moveTo({ x: pos.x + 98, y: pos.y + 3 }, { duration: 280 });
    await cast.type('240');
    assert.match(await cell.innerText(), /s=240\)/);
    await cast.wait(630);
    await cast.press('Control+Enter');
    await page.locator('.jp-CodeCell .jp-InputPrompt').last().filter({ hasText: '[3]' }).waitFor();
    await plot.waitFor();
    await plot.evaluate((el: HTMLImageElement) => el.decode());
    assert.notEqual(await plot.getAttribute('src'), before, 'The chart should have changed');
    await cast.wait(740);
    await cast.zoomOut({ ...camera, wait: true });
    await cast.wait(400);
  }
}] satisfies Scene[];
