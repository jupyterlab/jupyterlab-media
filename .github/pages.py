"""Publish the approved assets with a plain HTML index for each JupyterLab series."""

import json
import re
from html import escape
from pathlib import Path
from shutil import copyfile

site = Path(".build/site")
site.mkdir(parents=True, exist_ok=True)
copyfile("LICENSE", site / "LICENSE.txt")
versions = sorted(Path("versions").glob("*.json"), key=lambda p: tuple(map(int, p.stem.split("."))))
links = " · ".join(f'<a href="{p.stem}.html">{p.stem}</a>' for p in reversed(versions))

for manifest in versions:
    data = json.loads(manifest.read_text())
    if data["version"] != manifest.stem or not data["clips"]:
        raise ValueError(f"Invalid manifest {manifest}")
    (site / "versions").mkdir(exist_ok=True)
    copyfile(manifest, site / manifest)
    cards = []
    for name, clip in data["clips"].items():
        folder = clip["path"]
        if not re.fullmatch(r"media/\d+\.\d+/[a-z0-9-]+", folder) or Path(folder).name != name:
            raise ValueError(f"Invalid media path {folder}")
        # A later release can use the same recording without publishing it twice.
        src = f"{folder}/{name}"
        (site / folder).mkdir(parents=True, exist_ok=True)
        for ext in ("mp4", "png", "vtt"):
            file = Path(f"{src}.{ext}")
            if file.is_symlink() or not file.stat().st_size:
                raise ValueError(f"Invalid media file {file}")
            copyfile(file, site / file)
        title = escape(clip["title"])
        cards.append(f"""<figure id="{name}">
<video controls playsinline preload="none" poster="{src}.png" src="{src}.mp4" aria-label="{title}">
<track kind="captions" src="{src}.vtt" srclang="en" label="English"></video>
<figcaption><a href="#{name}">{title}</a></figcaption></figure>""")

    page = f"""<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>JupyterLab {manifest.stem} screencasts</title>
<style>
body{{margin:2rem auto;padding:0 4%;max-width:76rem;font:1rem/1.5 system-ui;color:#222e3b}}
h1{{line-height:1.2;border-left:5px solid #ef7426;padding-left:1rem}}
a{{color:#075e88;text-underline-offset:.2em}}
main{{margin:2rem 0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,21rem),1fr));gap:2rem 1.5rem}}
figure{{margin:0;scroll-margin:2rem}}figure:target{{outline:2px solid #ef7426;outline-offset:.5rem}}
video{{display:block;width:100%;aspect-ratio:16/9;border:1px solid #dae0e5;border-radius:.5rem}}
figcaption{{margin-top:.6rem;font-weight:600}}
</style>
<h1>JupyterLab {manifest.stem} screencasts</h1>
<nav>Versions &nbsp; {links}</nav>
<main>{''.join(cards)}</main>
<footer><a href="{manifest}">Version manifest</a> · <a href="LICENSE.txt">BSD 3-Clause license</a></footer>
</html>"""
    (site / f"{manifest.stem}.html").write_text(page)
    if manifest == versions[-1]:
        (site / "index.html").write_text(page)
