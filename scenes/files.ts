import { strict as assert } from 'node:assert';
import { readFile } from 'node:fs/promises';
import type { Page } from 'playwright';
import { type Scene, camera, follow } from '../common.ts';
import { selectNextFile, xdotool } from '../native.ts';

const row = (page: Page, name: string) =>
  page.locator('.jp-DirListing').getByText(name, { exact: true });
const dock = (page: Page) => page.locator('#jp-main-dock-panel');
const active = (page: Page, name: string) =>
  dock(page).getByRole('tab', { selected: true }).filter({ hasText: name });
const openWith = (page: Page) =>
  page.locator('.lm-Menu-item').filter({ hasText: /^Open With$/ });
const markdown = (page: Page) =>
  page.getByRole('menuitem', { name: 'Markdown Preview', exact: true });
const heading = (page: Page) =>
  page.locator('.jp-MarkdownViewer').getByRole('heading', { name: 'Coastal temperatures' });
const editor = (page: Page) => page.locator('.jp-FileEditor:visible .cm-content');
const focus = { ...camera, scale: 1.8, follow: 'off' } as const;
const reveal = { padding: 5, radius: 5, duration: 1100, wait: true };
const finish = { ...camera, wait: true };
const plus = (page: Page) =>
  page.locator('.jp-FileBrowser').getByRole('button', { name: /^New Launcher/ });
const pythonNotebook = (page: Page) =>
  page.locator('.jp-LauncherCard[data-category="Notebook"]:visible').filter({ hasText: 'Python 3' });
const untitled = 'Untitled.ipynb';

async function showReadme(page: Page) {
  await row(page, 'README.md').click({ button: 'right' });
  await openWith(page).hover();
  await markdown(page).click();
  await heading(page).waitFor();
}

export default [
  {
    name: 'open-file', title: 'Open a file with a double-click',
    async run(cast) {
      cast.marker('Find summary.py in the file browser.');
      const { page } = cast;
      const script = row(page, 'summary.py');
      await cast.zoomTo(script, follow);
      await cast.hover(script, { duration: 730, hold: 480 });
      cast.marker('Double-click to open it.');
      await cast.dblclick(script);
      await editor(page).getByText('from csv import DictReader').waitFor();
      const tab = active(page, 'summary.py');
      await tab.waitFor();
      await cast.zoomTo({ x: 420, y: 150 }, { ...focus, scale: 1.55, wait: true });
      cast.marker('The Python source opens in its own editor tab.');
      await cast.spotlight(tab, reveal);
      await cast.wait(400);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'drag-file', title: 'Drag a file into a new tab',
    setup: showReadme,
    async run(cast) {
      cast.marker('Find summary.py beside the open README.');
      const { page } = cast;
      const script = row(page, 'summary.py');
      await cast.zoomTo(script, follow);
      await cast.hover(script, { duration: 650, hold: 440 });
      await cast.zoomOut(finish);
      cast.marker('Drag the file into the center of the work area.');
      await cast.drag(script, dock(page), {
        duration: 180, dragDuration: 1550, toPosition: { x: 0.53, y: 0.44 }
      });
      const tab = active(page, 'summary.py');
      await tab.waitFor();
      await editor(page).getByText('from csv import DictReader').waitFor();
      assert.equal(await dock(page).getByRole('tab').filter({ hasText: 'README.md' }).count(), 1);
      cast.marker('The editor opens in a new tab beside README.md.');
      await cast.zoomTo(tab, { ...focus, scale: 1.5, wait: true });
      await cast.spotlight(tab, reveal);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'open-with', title: 'Open Markdown in a different viewer',
    async setup(page) {
      await row(page, 'README.md').dblclick();
      await editor(page).getByText('# Coastal temperatures').waitFor();
    },
    async run(cast) {
      cast.marker('Right-click README.md.');
      const { page } = cast;
      const readme = row(page, 'README.md');
      await cast.zoomTo(readme, follow);
      await cast.rightClick(readme, { duration: 720 });
      cast.marker('Choose Open With, then Markdown Preview.');
      await cast.hover(openWith(page), { position: { x: 0.8, y: 0.5 }, duration: 560, hold: 440 });
      await cast.hover(markdown(page), { duration: 500, hold: 440 });
      await cast.click(markdown(page));
      await heading(page).waitFor();
      assert.equal(await page.locator('.jp-MarkdownViewer table tbody tr').count(), 3);
      cast.marker('The preview renders the headings, table and list.');
      await cast.zoomTo(heading(page), { ...focus, scale: 1.36, wait: true });
      await cast.wait(1050);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'navigate-folders', title: 'Navigate folders with breadcrumbs',
    async run(cast) {
      cast.marker('Double-click a folder to see its contents.');
      const { page } = cast;
      const data = row(page, 'data');
      const year = row(page, '2025');
      const crumb = page.locator('.jp-BreadCrumbs-item').filter({ hasText: /^data$/ });
      await cast.zoomTo(data, follow);
      await cast.dblclick(data, { duration: 680, afterClick: 500 });
      await year.waitFor();
      cast.marker('Open 2025 to see the April observations.');
      await cast.dblclick(year, { duration: 420 });
      const april = row(page, 'april.csv');
      await april.waitFor();
      await cast.hover(april, { duration: 440, hold: 550 });
      cast.marker('Click data in the path to go back one level.');
      await cast.hover(crumb, { duration: 650, hold: 350 });
      await cast.click(crumb);
      await year.waitFor();
      await row(page, 'locations.csv').waitFor();
      assert.equal(await april.count(), 0);
      await cast.wait(670);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'edit-path', title: 'Edit the path to open a folder',
    async run(cast) {
      cast.marker('Click the empty space to the right of the path.');
      const { page } = cast;
      const crumbs = page.locator('.jp-BreadCrumbs');
      const input = crumbs.locator('input');
      const space = { x: 0.6, y: 0.5 };
      await cast.zoomTo({ x: 235, y: 132 }, { ...focus, scale: 1.65 });
      await cast.hover(crumbs, { position: space, duration: 760, hold: 420 });
      await cast.click(crumbs, { position: space });
      await input.waitFor();
      assert.equal(await input.inputValue(), '');
      cast.marker('Type data/ to list the folders inside data.');
      await cast.type('data/', { delay: 95 });
      const year = crumbs.locator('.jp-PathNavigator-suggestions li');
      await year.waitFor();
      assert.equal(await year.innerText(), '2025');
      await cast.wait(700);
      cast.marker('Choose 2025 in the list to open that folder.');
      await cast.hover(year, { position: { x: 0.3, y: 0.5 }, duration: 560, hold: 420 });
      await cast.click(year, { position: { x: 0.3, y: 0.5 } });
      await row(page, 'april.csv').waitFor();
      await input.waitFor({ state: 'hidden' });
      assert.equal(await crumbs.locator('.jp-BreadCrumbs-item').last().innerText(), '2025');
      cast.marker('The file browser shows data/2025 in one step.');
      await cast.wait(1100);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'create-notebook', title: 'Create a notebook from the Launcher',
    setup: showReadme,
    async run(cast) {
      cast.marker('Click the plus button to open a new Launcher.');
      const { page } = cast;
      const button = plus(page);
      await cast.zoomTo(button, follow);
      await cast.hover(button, { duration: 780, hold: 400 });
      await cast.click(button);
      const python = pythonNotebook(page);
      await python.waitFor();
      cast.marker('Under Notebook, choose the Python kernel.');
      await cast.hover(python, { duration: 800, hold: 500 });
      await cast.click(python);
      await page.locator('.jp-Notebook .jp-CodeCell').first().waitFor();
      await active(page, untitled).waitFor();
      await row(page, untitled).waitFor();
      cast.marker('The new notebook opens with an empty code cell.');
      await cast.wait(400);
      await cast.zoomOut(finish);
      await cast.spotlight(active(page, untitled), reveal);
    }
  },
  {
    name: 'current-folder', title: 'Create a file in the current folder',
    async run(cast) {
      cast.marker('Open the folder where you want the new file.');
      const { page } = cast;
      const data = row(page, 'data');
      await cast.zoomTo(data, follow);
      await cast.dblclick(data, { duration: 710 });
      await row(page, 'locations.csv').waitFor();
      const crumb = page.locator('.jp-BreadCrumbs-item').filter({ hasText: /^data$/ });
      await cast.spotlight(crumb, reveal);
      cast.marker('Choose Text File in the Launcher.');
      await cast.zoomOut(finish);
      const text = page.locator('.jp-LauncherCard').filter({ hasText: /^Text File$/ });
      await cast.hover(text, { duration: 780, hold: 400 });
      await cast.click(text);
      const created = row(page, 'untitled.txt');
      await created.waitFor();
      await editor(page).waitFor();
      const tab = active(page, 'untitled.txt');
      await tab.waitFor();
      assert.match(await tab.getAttribute('title') ?? '', /data\/untitled\.txt/);
      cast.marker('The new text file appears inside data.');
      await cast.zoomTo({ x: 360, y: 400 }, { ...focus, scale: 1.36, wait: true });
      await cast.spotlight(created, reveal);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'rename-notebook', title: 'Rename a notebook',
    async setup(page) {
      await pythonNotebook(page).click();
      await row(page, untitled).waitFor();
      await page.locator('.jp-Notebook .jp-CodeCell').first().waitFor();
      await active(page, untitled).waitFor();
    },
    async run(cast) {
      cast.marker('Right-click Untitled.ipynb and choose Rename.');
      const { page } = cast;
      const notebook = row(page, untitled);
      await cast.zoomTo(notebook, follow);
      await cast.rightClick(notebook, { duration: 680 });
      const rename = page.getByRole('menuitem', { name: /^Rename/ });
      await cast.hover(rename, { duration: 680, hold: 500 });
      await cast.click(rename);
      const input = page.locator('.jp-DirListing-editor');
      await input.waitFor();
      assert.equal(await input.inputValue(), untitled);
      cast.marker('Type a new name, keep .ipynb and press Enter.');
      const title = 'Coast Survey';
      await cast.type(title, { delay: 95 });
      const name = title + '.ipynb';
      assert.equal(await input.inputValue(), name);
      await cast.wait(380);
      await cast.press('Enter');
      await row(page, name).waitFor();
      const renamedTab = active(page, name);
      await renamedTab.waitFor();
      assert.equal(await notebook.count(), 0);
      cast.marker('The file browser and the notebook tab both update.');
      // The old filename sat lower in the sorted list. Reframe both new labels.
      await cast.zoomTo(renamedTab, { ...focus, scale: 1.5, wait: true });
      await cast.spotlight(renamedTab, reveal);
      await cast.zoomOut(finish);
    }
  },
  {
    name: 'upload-file', title: 'Upload a file from your computer',
    desktop: true,
    setup: showReadme,
    async run(cast) {
      cast.marker('Click Upload Files in the file browser.');
      const { page } = cast;
      const upload = page.getByRole('button', { name: 'Upload Files', exact: true });
      const name = 'may.csv';
      assert.equal(await row(page, name).count(), 0);
      await cast.zoomTo(upload, follow);
      await cast.hover(upload, { duration: 760, hold: 650 });
      await cast.zoomOut(finish);
      await cast.click(upload, { afterClick: 0 });
      xdotool('search', '--sync', '--onlyvisible', '--name', '^Open Files?$');
      cast.marker('Press the down arrow to select may.csv.');
      await cast.zoomTo({ x: 640, y: 360 }, { ...focus, scale: 1.12, wait: false });
      await cast.wait(920);
      selectNextFile();
      await cast.wait(1250);
      cast.marker('Click Open to upload the file.');
      await cast.moveTo({ x: 1010, y: 590 }, { duration: 1120 });
      xdotool('mousemove', '2020', '1180');
      await cast.wait(550);
      xdotool('click', '1');
      await cast.zoomOut({ ...camera, wait: false });
      const file = row(page, name);
      await file.waitFor();
      await active(page, name).waitFor();
      await dock(page).locator('canvas:visible').first().waitFor();
      cast.marker('The file appears in the current folder and opens in a new tab.');
      await cast.zoomTo(file, { ...focus, scale: 1.35, wait: true });
      await cast.spotlight(file, reveal);
      await cast.zoomOut(finish);
      await cast.wait(550);
    }
  },
  {
    name: 'download-file', title: 'Download a file',
    setup: showReadme,
    async run(cast) {
      cast.marker('Right-click stations.csv in the file browser.');
      const { page } = cast;
      const file = row(page, 'stations.csv');
      await cast.zoomTo(file, follow);
      await cast.hover(file, { duration: 620, hold: 370 });
      await cast.rightClick(file);
      cast.marker('Choose Download to save a local copy.');
      const save = page.getByRole('menuitem', { name: 'Download', exact: true });
      await cast.hover(save, { duration: 760, hold: 600 });
      const [download] = await Promise.all([page.waitForEvent('download'), cast.click(save)]);
      assert.equal(download.suggestedFilename(), 'stations.csv');
      const local = await download.path();
      assert(local);
      assert.deepEqual(await readFile(local), await readFile(new URL('../fixtures/files/stations.csv', import.meta.url)));
      cast.marker('The original file stays in JupyterLab.');
      await cast.zoomTo(file, { ...focus, scale: 1.48, wait: true });
      await cast.spotlight(file, reveal);
      await cast.zoomOut(finish);
    }
  }
] satisfies Scene[];
