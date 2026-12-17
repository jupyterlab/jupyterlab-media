"""Check selective releases without starting a browser."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from record import ROOT, manifest, scenes


class RecordingTests(unittest.TestCase):
    def test_published_media(self):
        for path in (ROOT / "versions").glob("*.json"):
            data = json.loads(path.read_text())
            self.assertEqual(data["version"], path.stem)
            for name, clip in data["clips"].items():
                self.assertTrue(clip["title"].strip())
                self.assertRegex(clip["path"], rf"^media/[0-9]+\.[0-9]+/{name}$")
                for ext in ("mp4", "png", "vtt"):
                    self.assertGreater((ROOT / clip["path"] / f"{name}.{ext}").stat().st_size, 0)

    def test_selective_release(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            versions = root / "versions"
            versions.mkdir()
            available = {"one": {"title": "First"}, "two": {"title": "Second"}}
            first = manifest("4.9.0", available, ["one", "two"], root)
            (versions / "4.9.json").write_text(json.dumps(first))
            second = manifest("4.10.0rc1", available, ["one"], root)
            self.assertEqual(second["clips"]["one"]["path"], "media/4.10/one")
            self.assertEqual(second["clips"]["two"], first["clips"]["two"])
            (versions / "4.10.json").write_text(json.dumps(second))
            third = manifest("4.11.0", available, ["two"], root)
            self.assertEqual(third["clips"]["one"], second["clips"]["one"])
            with self.assertRaisesRegex(ValueError, "still uses"):
                manifest("4.9.1", available, ["two"], root)

    def test_new_scene_needs_a_recording(self):
        with TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError, "no recording"):
                manifest("4.7.0", {"new": {"title": "New"}}, [], Path(directory))

    def test_scene_names_are_unique(self):
        self.assertTrue(scenes())
