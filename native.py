"""Include browser-owned windows in selected Autokast scenes on a disposable X11 display."""
from contextlib import contextmanager
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time

from PIL import ImageGrab


def prepare_picker(home):
    # Chromium opens the chooser at HOME.
    shutil.copyfile("fixtures/files/data/2025/april.csv", home / "april.csv")
    (home / "may.csv").write_text(
        "station,water_c,sky\nPort Townsend,12,Clear\nNewport,13,Cloudy\nMonterey,16,Clear\n"
    )
    settings = home.parent / "config/glib-2.0/settings/keyfile"
    settings.parent.mkdir(parents=True)
    settings.write_text(
        "[org/gtk/settings/file-chooser]\nwindow-size=(840, 510)\nwindow-position=(220, 105)\n"
    )


def record_desktop(command, session, env):
    with tempfile.TemporaryDirectory() as temp:
        home = Path(temp) / "Documents"
        home.mkdir()
        if env["SCENE_NAME"] == "upload-file":
            prepare_picker(home)
        env.pop("WAYLAND_DISPLAY", None)
        # Playwright looks for its browsers in the cache folder, which changes below.
        cache = env.get("XDG_CACHE_HOME") or Path.home() / ".cache"
        env["PLAYWRIGHT_BROWSERS_PATH"] = env.get("PLAYWRIGHT_BROWSERS_PATH") or f"{cache}/ms-playwright"
        env.update(
            DESKTOP_CAPTURE=temp, HOME=str(home), LC_ALL="C.UTF-8", GSETTINGS_BACKEND="keyfile",
            XDG_CONFIG_HOME=f"{temp}/config", XDG_CACHE_HOME=f"{temp}/cache",
            XDG_DATA_HOME=f"{temp}/data", XDG_RUNTIME_DIR=temp, GDK_BACKEND="x11", GDK_SCALE="2",
            NO_AT_BRIDGE="1",
        )
        subprocess.run([
            "xvfb-run", "-a", "-s", "-screen 0 2560x1440x24 -nolisten tcp",
            "dbus-run-session", "--", sys.executable, __file__, session, *command,
        ], check=True, env=env)


@contextmanager
def window_manager(child):
    """
    Run xfwm4 once the browser window is open. Its compositor lets Chromium draw menu shadows.
    If a window manager already runs when Chromium starts, Chromium draws its own frame, and
    the shadow of that frame makes the page smaller than the display.
    """
    search = ["xdotool", "search", "--onlyvisible", "--class", "chrom(e|ium)"]
    while child.poll() is None and subprocess.run(search, stdout=subprocess.DEVNULL).returncode:
        time.sleep(0.1)
    with subprocess.Popen(["xfwm4", "--compositor=on", "--vblank=off"]) as wm:
        try:
            yield
        finally:
            wm.terminate()


def capture(session, command):
    root = Path(os.environ["DESKTOP_CAPTURE"])
    frames = []
    last = None
    with subprocess.Popen(command) as child, window_manager(child):
        while child.poll() is None:
            start = time.monotonic()
            if (root / "ready").exists():
                frame = ImageGrab.grab(xdisplay=os.environ["DISPLAY"])
                now = time.time() * 1000
                if frame != last:
                    path = f"frames/x11-{len(frames)}.png"
                    frame.save(session / path, compress_level=1)
                    frames.append({"file": path, "t": now})
                    last = frame
            time.sleep(max(0, 1 / 30 - (time.monotonic() - start)))
    if child.returncode:
        sys.exit(child.returncode)
    if len(frames) < 2:
        raise RuntimeError("No desktop activity captured")

    # Align to the first marker without changing Autokast's timeline, cursor or camera.
    path = session / "session.json"
    data = json.loads(path.read_text())
    first = next(e["t"] for e in data["events"] if e["type"] == "marker")
    origin = float((root / "start").read_text()) - first
    down = root / "picker-down"
    if down.exists():
        data["events"].append({"type": "key", "kind": "shortcut", "key": "ArrowDown",
                               "t": round(float(down.read_text()) - origin, 2)})
        data["events"].sort(key=lambda event: event["t"])
    for frame in frames:
        frame["t"] = max(0, round(frame["t"] - origin, 2))
    frames[0]["t"] = 0
    data["frames"] = [f for f in frames if f["t"] <= data["duration"]]
    path.write_text(json.dumps(data))


if __name__ == "__main__":
    capture(Path(sys.argv[1]), sys.argv[2:])
