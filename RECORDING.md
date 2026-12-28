# Recording screencasts

## Setup

Use Linux with Python 3.12 and Node.js 24. Run these commands from the
repository root. The package names are for Ubuntu 24.04.

```sh
sudo apt install ffmpeg fonts-dejavu-core fonts-inter fonts-noto-core python3.12-venv \
  xvfb xauth xdotool xfwm4 dbus-daemon
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.lock
npm ci
npx playwright install --with-deps chromium
npm run check
```

The clips use Noto Sans for the interface, DejaVu Sans Mono for code and Inter
for Autokast's keycaps.

`requirements.lock` holds the exact versions of JupyterLab and the other Python
packages, because some of them appear in the clips. `package-lock.json` holds
the exact versions of Autokast and Playwright. To refresh these two tools, run
`npm install -D autokast@latest playwright@latest` and install Chromium again.

Scenes marked `desktop: true` need the second line of packages. Their native
menus and file picker appear outside the page that Playwright records.
[The desktop recorder](native.py) captures a temporary Linux display at 2× and
keeps Autokast's timing, cursor and zoom. Use this only for interactions that
need browser windows. Start the scene with a marker so the desktop frames line
up with the recording.

## Update a demo

```sh
python record.py --list
python record.py --draft open-file
python record.py open-file
```

A draft saves only the Autokast session. To watch it, run
`npx autokast render .draft/open-file --preview -o .build/draft.mp4`.
A full run writes an MP4, a PNG poster and English WebVTT captions. Play the
result and review the Git diff before committing. To try a change without
touching tracked files, add `--output .build/try` with an empty destination.

Each [scene](scenes) runs in its own local JupyterLab server with a disposable
copy of its [fixtures](fixtures). Only run trusted scenes. Some execute code or
open a terminal. Keep raw sessions out of Git because they can contain tokens.

For a new demo, follow [open-file](scenes/files.ts). Give the scene a stable
name and a title. Use `setup` for preparation and `run` for the recorded
actions. Keep the interaction continuous so viewers can follow each step.
Write at least two `cast.marker(...)` instructions in time order.
They become the captions. Do not call `cast.caption(...)`, which draws text
into the movie. Shared cursor, zoom and keyboard settings live in
[common.ts](common.ts). Use `cast.press()` for a key the viewer needs to
repeat, and `page.keyboard.press()` for incidental input. Use `follow` for
a moving pointer and `still` for a fixed zoom when the viewer needs to read
a result or watch two panes at once.

## Record a release

Under **Actions → Record JupyterLab screencasts → Run workflow**, enter an
exact JupyterLab version and space-separated scene names such as
`open-file tooltip`, or `all`. Download the artifact, review it and merge
its `media/` and `versions/` folders into your checkout. Commit both together.
The workflow runs only on request and cannot push changes.

Local runs use the installed JupyterLab version. To target a new release,
change the `jupyterlab==` pin in `requirements.lock`, reinstall and run
`python -m pip check`. Pass multiple names to `python record.py` or use `--all`.
Each `versions/*.json` keeps the exact JupyterLab version of the last run.

The documentation follows major.minor versions. Recording `open-file` with
JupyterLab 4.8.0 creates `media/4.8/open-file/` and generates `versions/4.8.json`.
Other entries keep their existing paths, including any from 4.7. Repeating
a run within 4.8 updates the same index. Include any new scenes in the run.
The recorder protects files that a newer version still uses.
