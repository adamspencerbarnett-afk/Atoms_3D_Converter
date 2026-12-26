# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""A picture -> the subject cut out -> a front relief (height, mask and light, each a square grid) in true proportions.

Models (local, both fine for commercial use): BiRefNet (MIT) finds the subject, Depth Anything 3 mono (Apache 2.0) says
how near every pixel is. Depth is read twice: once whole for the big shape, once in 3 x 3 zoomed tiles for the small
one.
"""
import hashlib
import io
import os
import threading
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

MODELS = Path(os.environ.get("ATOMS_HOME") or Path.home() / ".atoms3d") / "models"
CUT = MODELS / "birefnet-general.onnx"
CUT_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-epoch_244.onnx"
CUT_SHA = "58f621f00f5d756097615970a88a791584600dcf7c45b18a0a6267535a1ebd3c"
DEPTH = ("Jens-Duttke/Depth-Anything-3-MONO-ONNX", "da-v3-mono-large_fp16_opset21_optimized.onnx",
         "17ee0593a09b26b69e0922f1e794fa32b025349e")
MEAN, STD = np.array([0.485, 0.456, 0.406], np.float32), np.array([0.229, 0.224, 0.225], np.float32)
FORMATS = ["JPEG", "PNG", "WEBP", "BMP", "TIFF", "GIF"]      # nothing that starts another program (EPS runs Ghostscript)
GRID = 1024                 # finer than the dots: 0.05 mm on a 50 mm crystal; twice as fine shows nothing more
EVEN = 0.46                 # the average light a picture is brought to
_sessions: dict = {}
_lock = threading.Lock()    # one model run at a time: they share the graphics card
IDLE = 120                  # seconds without work before the graphics card is given back
_rest: threading.Timer | None = None


class PictureError(ValueError):
    """Something about the picture the user can fix; the text is shown to them."""


# ------------------------------------------------------------------------------------------------ models
def _fetch_cut() -> Path:
    if not CUT.exists():
        CUT.parent.mkdir(parents=True, exist_ok=True)
        part = CUT.with_suffix(".part")
        urllib.request.urlretrieve(CUT_URL, part)
        with open(part, "rb") as f:
            ok = hashlib.file_digest(f, "sha256").hexdigest() == CUT_SHA
        if not ok:
            part.unlink()
            raise RuntimeError("The background model did not download correctly. Try again.")
        part.rename(CUT)
    return CUT


def _session(name: str):
    if name not in _sessions:
        import onnxruntime as ort
        ort.set_default_logger_severity(4)
        ort.preload_dlls()
        if name == "cut":
            path = _fetch_cut()
        else:
            from huggingface_hub import hf_hub_download
            path = hf_hub_download(DEPTH[0], DEPTH[1], revision=DEPTH[2])
        so = ort.SessionOptions()
        so.enable_cpu_mem_arena = False
        have = ort.get_available_providers()
        prov = [("CUDAExecutionProvider", {"arena_extend_strategy": "kSameAsRequested"})] if "CUDAExecutionProvider" in have else []
        try:
            _sessions[name] = ort.InferenceSession(str(path), so, providers=[*prov, "CPUExecutionProvider"])
        except Exception:                                  # the card is too full even to load the model
            if not prov:
                raise
            return ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"])   # not kept: the card may be free next time
    return _sessions[name]


def _run(name: str, x: np.ndarray) -> np.ndarray:
    """One model run; when the graphics card is full (another program), the same run on the processor,
    which takes much longer."""
    global _rest
    if _rest:
        _rest.cancel()
    _rest = threading.Timer(IDLE, release)
    _rest.daemon = True
    _rest.start()
    try:
        return _once(name, x)
    except Exception:                                      # onnxruntime raises its own family of errors
        if name not in _sessions or "CUDAExecutionProvider" not in _sessions[name].get_providers():
            raise
    for k in list(_sessions):                              # first give back the app's own memory and try the card again
        del _sessions[k]
    try:
        return _once(name, x)
    except Exception:
        s = _sessions.pop(name, None)                      # the next run tries the card again
        if s is None:
            raise
        s.set_providers(["CPUExecutionProvider"])
        return s.run(None, {s.get_inputs()[0].name: x})[0]


def _once(name: str, x: np.ndarray) -> np.ndarray:
    s = _session(name)
    return s.run(None, {s.get_inputs()[0].name: x})[0]


def release() -> None:
    """Give the graphics card back (the full 3D model needs most of it)."""
    with _lock:
        _sessions.clear()


# ------------------------------------------------------------------------------------------------ image helpers
def load(data: bytes) -> Image.Image:
    """Any phone photo or web picture, upright, at most 2400 px, RGB or RGBA."""
    try:
        img = Image.open(io.BytesIO(data), formats=FORMATS)
        if img.width * img.height > 120_000_000:
            raise PictureError("This picture is too large. Use one under 120 megapixels.")
        img = ImageOps.exif_transpose(img)
        clear = img.mode in ("RGBA", "LA", "PA") or "transparency" in img.info
        img = img.convert("RGBA" if clear else "RGB")
    except PictureError:
        raise
    except Exception as e:                                 # Pillow raises many kinds for broken files
        raise PictureError("This file is not a picture I can open. Use JPG, PNG or WebP.") from e
    if min(img.size) < 64:
        raise PictureError("This picture is too small. Use one at least 64 pixels wide; 1000 or more is best.")
    img.thumbnail((2400, 2400), Image.Resampling.LANCZOS)
    return img


def thumb(img: Image.Image, side: int = 768) -> bytes:
    small = Image.new("RGB", img.size, (255, 255, 255))
    small.paste(img, mask=img.getchannel("A") if img.mode == "RGBA" else None)
    small.thumbnail((side, side), Image.Resampling.LANCZOS)
    b = io.BytesIO()
    small.save(b, "JPEG", quality=88)
    return b.getvalue()


def resize(a: np.ndarray, w: int, h: int) -> np.ndarray:
    return np.asarray(Image.fromarray(a.astype(np.float32), "F").resize((w, h), Image.Resampling.BICUBIC))


def blur(a: np.ndarray, r: float) -> np.ndarray:
    """About a Gaussian of sigma r: three box blurs, edges clamped."""
    k = max(1, round(r))
    for _ in range(3):
        c = np.pad(np.pad(a, k, mode="edge").astype(np.float64).cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        n = 2 * k + 1
        a = (c[n:, n:] - c[:-n, n:] - c[n:, :-n] + c[:-n, :-n]) / (n * n)
    return a


def blur_in(a: np.ndarray, m: np.ndarray, r: float) -> np.ndarray:
    """Blur that only averages inside the mask."""
    return blur(a * m, r) / np.maximum(blur(m.astype(np.float64), r), 1e-6)


def shrink(m: np.ndarray, px: int) -> np.ndarray:
    for _ in range(px):
        e = m.copy()
        e[1:] &= m[:-1]; e[:-1] &= m[1:]; e[:, 1:] &= m[:, :-1]; e[:, :-1] &= m[:, 1:]
        m = e
    return m


# ------------------------------------------------------------------------------------------------ the subject
def _mask(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.resize((1024, 1024), Image.Resampling.LANCZOS)).astype(np.float32)
    a = (a / max(a.max(), 1e-6) - MEAN) / STD
    p = 1 / (1 + np.exp(-_run("cut", a.transpose(2, 0, 1)[None].astype(np.float32))[0, 0].clip(-60, 60)))
    p = (p - p.min()) / max(p.max() - p.min(), 1e-9)
    return np.clip(resize(p, *img.size), 0, 1)


def _box(m: np.ndarray, pad: float) -> tuple[int, int, int, int]:
    ys, xs = np.nonzero(m)
    x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    p = round(pad * max(x1 - x0, y1 - y0)) + 2
    return max(0, x0 - p), max(0, y0 - p), min(m.shape[1], x1 + p), min(m.shape[0], y1 + p)


def subject(img: Image.Image, cut: bool = True) -> np.ndarray:
    """The subject's mask, 0-1 at the picture's size. A picture that is already cut out keeps its own."""
    if img.mode == "RGBA":
        own = np.asarray(img.getchannel("A"), np.float32) / 255
        if (own < 0.5).mean() > 0.02:
            return own
    if not cut:
        return np.ones((img.height, img.width), np.float32)
    rgb = img.convert("RGB")
    with _lock:
        m = _mask(rgb)
        if (m > 0.5).mean() < 0.004:
            raise PictureError("I could not find a clear subject. Try a picture with one main person, animal or object, "
                               "or turn the background remover off.")
        box = _box(m > 0.1, 0.1)
        if (box[2] - box[0]) * (box[3] - box[1]) < 0.6 * m.size:       # small in the picture: look again, closer
            m2 = np.zeros_like(m)
            m2[box[1]:box[3], box[0]:box[2]] = _mask(rgb.crop(box))
            m = m2 if (m2 > 0.5).any() else m
    return m


def sheet(m: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Three or four figures of one height side by side (front, side, back): their boxes from left to right, else []."""
    b = m > 0.5
    used = b.sum(0) > max(1, 0.002 * b.shape[0])
    edge = np.flatnonzero(np.diff(np.concatenate([[False], used, [False]]).astype(np.int8)))
    found = []
    for x0, x1 in zip(edge[::2], edge[1::2]):
        ys = np.flatnonzero(b[:, x0:x1].any(1))
        found.append((int(x0), int(ys[0]), int(x1), int(ys[-1]) + 1))
    tall = max((y1 - y0 for _, y0, _, y1 in found), default=0)
    found = [f for f in found if f[3] - f[1] > 0.1 * tall]                                # specks do not count
    same = all(f[3] - f[1] > 0.93 * tall for f in found) and np.ptp([(f[1] + f[3]) / 2 for f in found] or [0]) < 0.05 * tall
    return found if len(found) in (3, 4) and same else []


# ------------------------------------------------------------------------------------------------ the relief
def _near(img: Image.Image, res: int = 1036) -> np.ndarray:
    """How near each pixel is (higher = nearer), at the picture's size."""
    a = (np.asarray(img.resize((res, res), Image.Resampling.BICUBIC), np.float32) / 255 - MEAN) / STD
    d = _run("depth", a.transpose(2, 0, 1)[None].astype(np.float16))[0, 0].astype(np.float32)
    return resize(np.nan_to_num(d), *img.size)


def depth(img: Image.Image, m: np.ndarray, tiles: int = 3) -> np.ndarray:
    """Whole-picture depth plus the fine shape from zoomed tiles, each tile fitted to the whole."""
    with _lock:
        whole = _near(img)
        n = img.width
        t = int(n / (tiles * 0.7 + 0.3))
        ramp = np.minimum(1, np.minimum(np.arange(t) + 1, t - np.arange(t)) / (0.3 * t))
        ramp = ramp * ramp * (3 - 2 * ramp)                # smooth at both ends: no seam where a tile starts
        w = ramp[:, None] * ramp[None, :] + 1e-6
        acc, tot = np.zeros((n, n)), np.zeros((n, n))
        for y in np.linspace(0, n - t, tiles).astype(int):
            for x in np.linspace(0, n - t, tiles).astype(int):
                s = (slice(y, y + t), slice(x, x + t))
                if m[s].mean() < 0.02:
                    continue
                d, g, inside = _near(img.crop((x, y, x + t, y + t))), whole[s], m[s]
                dm, gm = d[inside].mean(), g[inside].mean()
                k = ((d[inside] - dm) * (g[inside] - gm)).sum() / max(((d[inside] - dm) ** 2).sum(), 1e-9)
                if k <= 0:                                 # the tile saw something else than the whole: no say
                    continue
                acc[s] += ((d - dm) * k + gm) * w
                tot[s] += w
    tiled = np.where(tot > 0, acc / np.maximum(tot, 1e-9), whole)
    r = t / 14                                             # big shape (a nose counts) from the whole, small shape from the tiles
    return blur_in(whole, m, r) + tiled - blur_in(tiled, m, r)


def widest(m: np.ndarray) -> float:
    """The widest place of the subject as a share of its longer side: about 0.3 for a standing person, 0.6 for a bust."""
    ys, xs = np.nonzero(m[::4, ::4])
    q, k = np.pad(m[::4, ::4], 1), 0
    while q.any():
        q, k = shrink(q, 1), k + 1
    return 2 * k / max(np.ptp(ys) + 1, np.ptp(xs) + 1)


def proportions(near: np.ndarray, m: np.ndarray) -> tuple[np.ndarray, float]:
    """Nearness from the model -> (height 0-1 in true proportions, depth as a share of the longer side).

    The model gives 1 / distance: used as it is, it stretches whatever is closest to the camera (noses, toes). How much
    the distance varies also tells how deep the subject is: a clock is flat, a bust is not. The numbers were fitted to
    32 pictures of 3D models whose true depth is known (docs/PLAN.md, section 3).
    """
    lo, hi = np.percentile(near[m], 0.5), np.percentile(near[m], 99.8)
    h = -1 / np.maximum(near, max(0.9 * lo, 1e-3))         # stray far pixels must not run away
    wide = widest(m)
    deep = 0.76 * wide ** 0.23 * max(np.log(max(hi, 1e-3) / max(lo, 0.2)), 0.05)
    deep = float(np.clip(deep, 0.1, 0.45))
    a, b = np.percentile(h[m], 0.5), np.percentile(h[m], 99.8)
    ys, xs = np.nonzero(m)
    if np.ptp(ys) > 1.5 * np.ptp(xs) and wide < 0.45:      # a standing figure: the model lets it lean back, feet far away
        y = np.arange(m.shape[0], dtype=np.float64)[:, None]
        h = h - np.polyfit(ys, h[m], 1)[0] * y
        a2, b2 = np.percentile(h[m], 0.5), np.percentile(h[m], 99.8)
        deep *= min(1.0, (b2 - a2) / max(b - a, 1e-9))
        a, b = a2, b2
    return np.clip((h - a) / max(b - a, 1e-9), 0, 1), round(float(max(deep, 0.1)), 2)


def relief(img: Image.Image, mask: np.ndarray, detail: float = 0.35) -> dict:
    """-> height (0-1, float32), mask (bool) and light (0-1), GRID x GRID, plus `box`: the subject's share of the frame, and `depth`: how deep it should be."""
    rgb = img.convert("RGB")
    x0, y0, x1, y1 = _box(mask > 0.5, 0.04)
    side = max(x1 - x0, y1 - y0)
    cx, cy = (x0 + x1) // 2, (y0 + y1) // 2
    frame = (cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)
    big = Image.fromarray(np.pad(np.asarray(rgb), ((side, side), (side, side), (0, 0)), mode="edge"))   # no black bars
    sq = big.crop(tuple(v + side for v in frame)).resize((GRID, GRID), Image.Resampling.LANCZOS)
    soft = Image.fromarray(mask.astype(np.float32), "F").crop(frame).resize((GRID, GRID), Image.Resampling.BILINEAR)
    m = np.asarray(soft) > 0.5
    # pad the frame's outside: PIL crops outside the picture as 0, which is right for the mask
    h = depth(sq, m)

    # At the outline depth runs away to the background: take the rim's height from the subject just inside it.
    core = shrink(m, 5)
    if core.sum() > 100:
        inner, have = np.where(core, h, 0.0), core.astype(np.float64)
        for r in (3, 8, 20):
            near, den = blur(np.where(core, h, 0.0), r), blur(core.astype(np.float64), r)
            fill = (den > 0.02) & (have == 0)
            inner[fill], have[fill] = near[fill] / den[fill], 1
        h = np.where(have > 0, inner, h)
    lum = np.asarray(sq, np.float64) @ np.array([0.2126, 0.7152, 0.0722]) / 255

    h, deep = proportions(h, m)
    # the picture's finest light and dark as a little shape: hair, fur, cloth
    fine = blur(lum, 1) - blur(lum, 4)
    h = np.clip(h + detail * 0.10 * np.clip(fine, -0.15, 0.15), 0, 1)

    return {"height": (h * m).astype(np.float32), "mask": m, "light": tone(lum, m).astype(np.float32),
            "box": subject_box(m), "depth": deep}


def tone(lum: np.ndarray, m: np.ndarray) -> np.ndarray:
    """The picture's light made ready for dots, which have far fewer steps of light than a screen: the full range is used, the big shadows of
    a dark picture are opened up, and the small light and dark in them (eyes, hair, stitches) grows along with them."""
    lo, hi = np.percentile(lum[m], 0.5), np.percentile(lum[m], 99.7)
    a = np.clip((lum - lo) / max(hi - lo, 0.08), 0, 1) * m
    # the big light and dark, with its edges kept, so that no bright seam appears around dark things (a guided filter)
    r = GRID / 28
    mean = blur_in(a, m, r)
    spread = np.maximum(blur_in(a * a, m, r) - mean * mean, 0)
    keep = spread / (spread + 0.012)
    big = np.clip(blur_in(keep, m, r) * a + blur_in(mean * (1 - keep), m, r), 0, 1)
    # one power for the whole picture, so that its average comes near EVEN; a light one is hardly touched
    v, k = big[m], 1.0
    for _ in range(12):
        k *= 1 + 0.72 * (np.log(EVEN) / np.log(np.clip((v ** k).mean(), 1e-3, 0.99)) - 1)
        k = float(np.clip(k, 0.38, 1.15))
    opened = big ** k
    grown = np.minimum(3.2, (opened + 0.02) / (big + 0.02)) ** 0.75
    return np.clip(opened + 1.6 * grown * (a - big), 0, 1) * m


def subject_box(m: np.ndarray) -> list[float]:
    x0, y0, x1, y1 = _box(m, 0)
    return [round(float(v) / GRID, 4) for v in (x0, y0, x1, y1)]


def facts(r: dict) -> dict:
    """What the automatic start settings go by: the light's average, spread and dark share."""
    v = r["light"][r["mask"]]
    b = r["box"]
    return {"mean": round(float(v.mean()), 3), "spread": round(float(v.std()), 3), "dark": round(float((v < 0.2).mean()), 3),
            "aspect": round((b[2] - b[0]) / max(b[3] - b[1], 1e-6), 3), "depth": r["depth"]}
