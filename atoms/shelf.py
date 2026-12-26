# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The free models of the home page: the folder models/, which the website shows to everyone. Only the owner's own app changes it:
the one whose data folder has a file named "owner" (~/.atoms3d/owner). Visitors' own models never come here: they stay in their browser."""
import base64
import binascii
import hashlib
import io
import json
import os
import re
import shutil
import threading
import time
import unicodedata
import zlib
from pathlib import Path

from PIL import Image

from . import solid

MODELS = Path(__file__).resolve().parent.parent / "models"
MOST = 50_000_000                           # bytes in one model: GitHub warns above this and refuses 100 MB
MAX_BODY = 80_000_000                       # the same as text (base64), with its picture
_lock = threading.Lock()


class ShelfError(Exception):
    pass


def owner() -> bool:
    return (solid.HOME / "owner").exists()


def listed() -> list[dict]:
    try:
        return json.loads((MODELS / "index.json").read_text("utf-8"))
    except FileNotFoundError:
        return []


def _write(name: str, data: bytes) -> None:
    """Whole or not at all: a website never shows half a file."""
    part = MODELS / (name + ".part")
    part.write_bytes(data)
    os.replace(part, MODELS / name)


def _save(models: list[dict]) -> None:
    _write("index.json", ("[\n" + ",\n".join(json.dumps(m, ensure_ascii=False) for m in models) + "\n]\n").encode())


def _bytes(v) -> bytes:
    try:
        return base64.b64decode(v, validate=True)
    except (TypeError, ValueError, binascii.Error):
        raise ShelfError("The model could not be read.") from None


def _id(name: str, taken: set[str]) -> str:
    plain = unicodedata.normalize("NFKD", name).encode("ascii", "ignore").decode().lower()
    first = re.sub(r"[^a-z0-9]+", "-", plain).strip("-")[:60].strip("-") or "model"
    new, n = first, 2
    while new in taken or new == "index":
        new, n = f"{first}-{n}", n + 1
    return new


def add(d: dict) -> list[dict]:
    """Puts a model on the shelf. One with the same name is replaced and keeps its place."""
    name = " ".join(re.sub(r"[\x00-\x1f\x7f]", " ", d["name"]).split())[:80] if isinstance(d.get("name"), str) else ""
    block, objects = d.get("block"), d.get("objects")
    if not name:
        raise ShelfError("The model needs a name.")
    if not (isinstance(block, list) and len(block) == 3 and all(type(v) in (int, float) and 1 <= v <= 1000 for v in block)) or type(objects) is not int or not 1 <= objects <= 100:
        raise ShelfError("The model could not be read.")
    file = _bytes(d.get("file"))
    if len(file) > MOST:
        raise ShelfError(f"This model is too large for the website: {len(file) // 1_000_000} MB. The limit is {MOST // 1_000_000} MB.")
    try:
        head = zlib.decompressobj(31).decompress(file[:65536], 4)
    except zlib.error:
        head = b""
    if head != b"ATP1":                     # web/project.js
        raise ShelfError("This is not a model of this app.")
    try:
        img = Image.open(io.BytesIO(_bytes(d.get("picture")))).convert("RGB")
        img.thumbnail((640, 640))
        img.save(small := io.BytesIO(), "WEBP", quality=84)
    except (OSError, ValueError, Image.DecompressionBombError):
        raise ShelfError("The picture of the model could not be read.") from None
    with _lock:
        MODELS.mkdir(exist_ok=True)
        models = listed()
        old = next((m for m in models if m["name"].casefold() == name.casefold()), None)
        new = {"id": old["id"] if old else _id(name, {m["id"] for m in models}), "name": name, "kind": "solid" if d.get("kind") == "solid" else "relief",
               "block": block, "objects": objects, "size": len(file), "v": hashlib.sha256(file + small.getvalue()).hexdigest()[:8]}
        _write(new["id"] + ".atoms", file)
        _write(new["id"] + ".webp", small.getvalue())
        models = [new if m is old else m for m in models] if old else [*models, new]
        _save(models)
        return models


def remove(mid) -> list[dict]:
    """Takes a model off the shelf. Its files go to the app's data folder, in case it was a mistake."""
    with _lock:
        models = listed()
        if mid not in [m["id"] for m in models]:                    # only names this app gave itself ever become a path
            raise ShelfError("This model is no longer here.")
        models = [m for m in models if m["id"] != mid]
        _save(models)                                               # first: the list never names a file that is gone
        away = solid.HOME / "removed-models" / time.strftime("%Y-%m-%d-%H%M%S")
        away.mkdir(parents=True, exist_ok=True)
        for end in (".atoms", ".webp"):
            if (MODELS / (mid + end)).exists():
                shutil.move(MODELS / (mid + end), away / (mid + end))
        return models
