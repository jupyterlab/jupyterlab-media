"""Reproduce the JupyterLab videos locally, one isolated server per clip."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from importlib.metadata import version
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from urllib.error import URLError
from urllib.request import urlopen

from packaging.version import Version

from artifacts import export

ROOT = Path(__file__).resolve().parent
CLI = ["node", "node_modules/autokast/dist/cli.js"]


def scenes():
    rows = json.loads(subprocess.check_output(["node", "entry.ts"], text=True))
    by_name = {row["name"]: row for row in rows}
    if len(by_name) != len(rows) or not all(re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", n) for n in by_name):
        raise ValueError("Scene names must be unique lowercase slugs")
    return by_name


def manifest(lab, available, selected, root=ROOT):
    """Reuse unchanged videos by path. Never copy their bytes into a new release."""
    installed = Version(lab)
    series = f"{installed.major}.{installed.minor}"
    versions = {Version(p.stem): p for p in (root / "versions").glob("*.json")}
    target = Version(series)
    base = max((v for v in versions if v <= target), default=None)
    previous = json.loads(versions[base].read_text())["clips"] if base else {}
    clips = {}
    for name in sorted(available):
        if name in selected:
            clips[name] = {"title": available[name]["title"], "path": f"media/{series}/{name}"}
        elif name in previous:
            clips[name] = previous[name]
        else:
            raise ValueError(f"New scene {name} has no recording. Include it in this run.")
    # An edit to an old series must not change a video reused by newer docs.
    changed = {clips[name]["path"] for name in selected}
    for release, path in versions.items():
        if release > target:
            for clip in json.loads(path.read_text())["clips"].values():
                if clip["path"] in changed:
                    raise ValueError(f"{path.name} still uses {clip['path']}")
    return {"version": series, "jupyterlab": lab, "clips": clips}


@contextmanager
def laboratory(group):
    with tempfile.TemporaryDirectory(prefix="lab-cast-") as directory:
        tmp = Path(directory)
        root = tmp / "project"
        fixture = ROOT / "fixtures" / group
        if fixture.is_dir():
            shutil.copytree(fixture, root, ignore=shutil.ignore_patterns("__pycache__", ".ipynb_checkpoints"))
        else:
            root.mkdir()
        age = time.time() - 3 * 86400
        for path in root.rglob("*"):
            os.utime(path, (age, age))
        settings = tmp / "settings"
        cfg = settings / "@jupyterlab" / "apputils-extension" / "notification.jupyterlab-settings"
        cfg.parent.mkdir(parents=True)
        cfg.write_text('{"fetchNews":"false","checkForUpdates":false}')
        (tmp / ".bashrc").write_text("PS1='$ '\n")
        profile = tmp / ".ipython" / "profile_default"
        profile.mkdir(parents=True)
        (profile / "ipython_config.py").write_text("c = get_config()\nc.InteractiveShell.enable_tip = False\n")
        with socket.socket() as sock:
            sock.bind(("127.0.0.1", 0))
            port = sock.getsockname()[1]
        token = secrets.token_hex(24)
        keep = ("PATH", "LANG", "LC_ALL", "FONTCONFIG_PATH", "LD_LIBRARY_PATH")
        env = dict({key: os.environ[key] for key in keep if key in os.environ}, HOME=str(tmp), JUPYTER_CONFIG_DIR=str(tmp/"config"),
                   JUPYTER_RUNTIME_DIR=str(tmp/"runtime"), JUPYTER_DATA_DIR=str(tmp/"data"),
                   JUPYTERLAB_SETTINGS_DIR=str(settings), JUPYTERLAB_WORKSPACES_DIR=str(tmp/"ws"),
                   IPYTHONDIR=str(tmp/".ipython"), JUPYTER_TOKEN=token, TZ="UTC", SHELL="/bin/bash", PS1="$ ",
                   OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
        if group == "tooltip":
            # Keep Matplotlib's first-run font-cache message from changing cell heights.
            subprocess.run([sys.executable, "-c", "import matplotlib.pyplot"], cwd=root, env=env, check=True)
        base = f"http://127.0.0.1:{port}"
        server = subprocess.Popen([sys.executable, "-m", "jupyterlab", "--no-browser",
            *(["--LabApp.expose_app_in_browser=True"] if group == "tours" else []),
            "--ServerApp.terminado_settings=" + json.dumps(
                {"shell_command": ["/bin/bash", "--noprofile", "--rcfile", str(tmp/".bashrc"), "-i"]}),
            "--ServerApp.ip=127.0.0.1", f"--ServerApp.port={port}", "--ServerApp.port_retries=0",
            f"--ServerApp.root_dir={root}", "--LabApp.extension_manager=readonly", "--log-level=ERROR"],
            cwd=root, env=env, stdout=subprocess.DEVNULL)
        try:
            for _ in range(240):
                if server.poll() is not None:
                    raise RuntimeError("JupyterLab did not start")
                try:
                    with urlopen(f"{base}/api/status?token={token}", timeout=1) as response:
                        if response.status == 200:
                            break
                except URLError:
                    time.sleep(0.25)
            else:
                raise TimeoutError("JupyterLab did not become ready")
            yield f"{base}/lab?reset&token={token}"
        finally:
            server.terminate()
            try:
                server.wait(timeout=10)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait()


def record(scene, destination):
    name, group = scene["name"], scene["group"]
    draft = destination is None
    session = Path(".draft" if draft else ".autokast") / name
    print(f"Starting {name}", flush=True)
    with laboratory(group) as url:
        cmd = CLI + ["record", "entry.ts", "--session", str(session), "--no-render"]
        if draft and not scene.get("desktop"):
            cmd += ["--set", "capture.mode=realtime", "--set", "deviceScaleFactor=1"]
        env = dict(os.environ, LAB_URL=url, SCENE_NAME=name, SCENE_GROUP=group)
        if scene.get("desktop"):
            from native import record_desktop

            record_desktop(cmd, session, env)
        else:
            subprocess.run(cmd, check=True, env=env)
    if draft:
        print(f"Draft ready in {session}", flush=True)
    else:
        export(name, session, destination, CLI)


def main():
    os.chdir(ROOT)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("names", nargs="*", help="one or more scene names")
    parser.add_argument("--all", action="store_true", help="record all scenes")
    parser.add_argument("--draft", action="store_true", help="capture only, without updating media")
    parser.add_argument("--list", action="store_true", help="list available scenes")
    parser.add_argument("--output", type=Path, default=ROOT, help="write media and manifest here")
    parser.add_argument("--jobs", type=int, default=1, help="parallel recordings (default 1)")
    args = parser.parse_args()
    available = scenes()
    if args.list:
        for name, row in available.items():
            print(f"{name:32} {row['title']}")
        return
    if args.all == bool(args.names):
        parser.error("Choose --all or one or more names. See --list for names.")
    names = list(available) if args.all else list(dict.fromkeys(args.names))
    unknown = set(names) - set(available)
    if unknown:
        parser.error("Unknown clips: " + ", ".join(sorted(unknown)))

    if not args.draft and args.output.resolve() != ROOT and args.output.exists() and any(args.output.iterdir()):
        parser.error("Use an empty output directory for a separate review build.")

    with ThreadPoolExecutor(max_workers=args.jobs) as pool:
        if args.draft:
            list(pool.map(lambda name: record(available[name], None), names))
            return
        try:
            data = manifest(version("jupyterlab"), available, names)
        except ValueError as exc:
            parser.error(str(exc))
        series = data["version"]
        # Finish all renders before changing the checkout. Raw sessions stay local.
        args.output.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(dir=args.output) as tmp:
            stage = Path(tmp)
            list(pool.map(lambda name: record(available[name], stage / name), names))
            for name in names:
                dest = args.output / data["clips"][name]["path"]
                dest.mkdir(parents=True, exist_ok=True)
                for ext in ("mp4", "png", "vtt"):
                    file = stage / name / f"{name}.{ext}"
                    file.replace(dest / file.name)
            target = args.output / "versions" / f"{series}.json"
            target.parent.mkdir(exist_ok=True)
            target.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"Recorded {len(names)} for JupyterLab {data['jupyterlab']}. Updated {target}.")


if __name__ == "__main__":
    main()
