"""Render the movie and turn Autokast markers into timed captions."""
import json
import subprocess


def timestamp(seconds):
    ms = round(1000 * seconds)
    return f"{ms//3600000:02d}:{(ms//60000)%60:02d}:{(ms//1000)%60:02d}.{ms%1000:03d}"


def stream_info(path):
    stream, = json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-of", "json", path
    ]))["streams"]
    if (stream["codec_name"], stream["width"], stream["height"], stream["avg_frame_rate"]) != (
        "h264", 1280, 720, "30/1"
    ):
        raise ValueError(f"Unexpected video format for {path}")
    subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-threads", "2", "-i", path,
                    "-f", "null", "-"], check=True)
    return float(stream["duration"])


def export(name, session, destination, cli):
    destination.mkdir()
    video = destination / f"{name}.mp4"
    raw = json.loads((session / "session.json").read_text())
    subprocess.run(cli + ["render", session, "-o", video], check=True)
    duration = stream_info(video)
    cuts = [e for e in raw["events"] if e["type"] == "cut"]

    def output_seconds(t):
        removed = sum(max(0, min(t, e["end"]) - e["t"]) for e in cuts)
        return (t - removed) / 1000

    if duration < 2 or abs(duration - output_seconds(raw["duration"])) > 0.1:
        raise ValueError("Check capture length and marker timing")
    markers = [e for e in raw["events"] if e["type"] == "marker"]
    if len(markers) < 2:
        raise ValueError("Each clip needs instructional cues")
    starts = [0.0] + [output_seconds(e["t"]) for e in markers[1:]]
    captions = ["WEBVTT", ""]
    for event, begin, end in zip(markers, starts, starts[1:] + [duration], strict=True):
        if not begin < end:
            raise ValueError("Chapter order changed")
        captions += [f"{timestamp(begin)} --> {timestamp(end)}", event["label"], ""]
    vtt = video.with_suffix(".vtt")
    vtt.write_text("\n".join(captions), encoding="utf-8")
    poster = video.with_suffix(".png")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(duration - 0.55), "-i", video,
                    "-frames:v", "1", poster], check=True)
    print(f"Verified {name}: {duration:.2f} s", flush=True)
