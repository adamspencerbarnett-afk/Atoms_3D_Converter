# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The sides of one subject: front, left, back and right, from one sheet picture or from several pictures.

Each picture folder keeps a list in views.json: which file, which part of it, and which side it shows. "left" is the
subject's own left: in that picture it looks to the left edge.
"""
import json
import threading
from pathlib import Path

import numpy as np
from PIL import Image

from . import pictures

SIDES = ("front", "left", "back", "right")
OFF = "none"                                # found or added, but not used
MOST = 6                                    # views kept with one picture
_lock = threading.Lock()


def read(d: Path) -> dict:
    """{"version": grows with every change, "looked": searched for a sheet, "list": [{"file", "box", "side"}]}"""
    try:
        return json.loads((d / "views.json").read_text())
    except OSError:
        return {"version": 0, "looked": False, "list": [{"file": "picture.png", "box": None, "side": "front"}]}


def _write(d: Path, v: dict) -> None:
    part = d / "views.part"
    part.write_text(json.dumps(v))
    part.rename(d / "views.json")


def public(d: Path) -> dict:
    v = read(d)
    return {"version": v["version"], "sides": [x["side"] for x in v["list"]]}


def add(d: Path, img: Image.Image) -> dict:
    """One more picture of the same subject. It gets the first side that is still free: left, back, right."""
    with _lock:
        v = read(d)
        if len(v["list"]) >= MOST:
            raise pictures.PictureError(f"{MOST} pictures are the most.")
        name = f"view-{len(v['list'])}.png"
        img.save(d / name, compress_level=1)
        free = [s for s in SIDES if s not in [x["side"] for x in v["list"]]]
        v["list"].append({"file": name, "box": None, "side": free[0] if free else OFF})
        v["version"] += 1
        _write(d, v)
    return public(d)


def assign(d: Path, at: int, side: str) -> dict:
    """The user says which side a view shows. Two views that want the same side swap. There is always a front."""
    with _lock:
        v = read(d)
        if not 0 <= at < len(v["list"]) or side not in (*SIDES, OFF):
            raise pictures.PictureError("This view is not known.")
        now = v["list"][at]
        if now["side"] == "front" and side == OFF:
            raise pictures.PictureError("One picture must be the front.")
        other = next((x for x in v["list"] if x is not now and x["side"] == side), None)
        if other and side != OFF:
            other["side"] = now["side"]
        elif now["side"] == "front":
            raise pictures.PictureError("One picture must be the front. Set another one to Front first.")
        now["side"] = side
        v["version"] += 1
        _write(d, v)
    return public(d)


def _mask(d: Path, file: str, img: Image.Image) -> np.ndarray:
    """The cut-out of one picture, made once."""
    f = d / (file + ".mask.npy")
    if not f.exists():
        part = d / (file + ".mask.part.npy")
        np.save(part, (pictures.subject(img) * 255).round().astype(np.uint8))
        part.rename(f)
    return np.load(f).astype(np.float32) / 255


def _open(d: Path, file: str) -> Image.Image:
    img = Image.open(d / file)
    img.load()
    return img


def _look(d: Path, mask: np.ndarray) -> dict:
    """Is the one picture a sheet of views? Looked for once. -> what `read` gives"""
    boxes = pictures.sheet(mask)
    with _lock:
        v = read(d)
        if boxes and len(v["list"]) == 1:
            v["list"] = [{"file": "picture.png", "box": b, "side": s} for b, s in zip(boxes, SIDES)]
        v["looked"] = True
        _write(d, v)
    return v


def cut(d: Path, wanted=SIDES) -> dict[str, tuple[Image.Image, np.ndarray]]:
    """side -> (picture, mask of that view alone). The first time, one picture is searched for a sheet of views."""
    v, open_ = read(d), {}

    def both(file: str):
        if file not in open_:
            img = _open(d, file)
            open_[file] = (img, _mask(d, file, img))
        return open_[file]
    if not v["looked"]:
        v = _look(d, both("picture.png")[1])
    out = {}
    for x in v["list"]:
        if x["side"] in wanted:
            img, m = both(x["file"])
            if x["box"]:
                x0, _, x1, _ = x["box"]
                only = np.zeros_like(m)
                only[:, x0:x1] = m[:, x0:x1]
                m = only
            out[x["side"]] = (img, m)
    return out


def whole(d: Path, wanted=SIDES) -> dict[str, tuple[Image.Image, np.ndarray]]:
    """The same with the background remover off: everything that is in the pictures. For all sides, a sheet of views is still taken apart, halfway between them; for the front alone the picture stays whole."""
    v = read(d)
    if not v["looked"] and len(wanted) > 1:
        try:
            v = _look(d, _mask(d, "picture.png", _open(d, "picture.png")))
        except pictures.PictureError:                               # nothing stands out: one view then
            pass
    out, boxes = {}, sorted(x["box"] for x in v["list"] if x["box"])
    for x in v["list"]:
        if x["side"] in wanted:
            img = _open(d, x["file"])
            m = pictures.subject(img, False)
            if x["box"] and len(wanted) > 1:
                n = boxes.index(x["box"])
                left = (boxes[n - 1][2] + x["box"][0]) // 2 if n else 0
                right = (x["box"][2] + boxes[n + 1][0]) // 2 if n + 1 < len(boxes) else m.shape[1]
                m = m.copy()
                m[:, :left] = m[:, right:] = 0
            out[x["side"]] = (img, m)
    return out


def small(d: Path, at: int) -> bytes:
    """A little picture of one view for the page."""
    v = read(d)
    if not 0 <= at < len(v["list"]):
        raise pictures.PictureError("This view is not known.")
    x = v["list"][at]
    img = Image.open(d / x["file"])
    if x["box"]:
        x0, y0, x1, y1 = x["box"]
        p = round(0.04 * (y1 - y0))
        img = img.crop((max(0, x0 - p), max(0, y0 - p), min(img.width, x1 + p), min(img.height, y1 + p)))
    return pictures.thumb(img, 240)
