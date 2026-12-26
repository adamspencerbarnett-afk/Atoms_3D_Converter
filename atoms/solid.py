# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""Full 3D from one picture, or from front, side and back pictures: Pixal3D run by a private ComfyUI (a separate program
in ~/.atoms3d/ComfyUI, started when it is first needed). setup.sh --full3d installs it. The rest works without it."""
import atexit
import json
import os
import re
import socket
import struct
import subprocess
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import numpy as np
from PIL import Image

HOME = Path(os.environ.get("ATOMS_HOME") or Path.home() / ".atoms3d")
COMFY = HOME / "ComfyUI"
NEEDS = ["diffusion_models/pixal3d_int8_convrot.safetensors", "vae/trellis_2_shape_vae_bf16.safetensors",
         "vae/trellis_2_texture_vae_bf16.safetensors", "clip_vision/dino_v3_L_naf_fp32.safetensors"]
MANY = "diffusion_models/pixal3d_multiview_int8_convrot.safetensors"     # the same model, made for several views
STAGES = [("Finding the rough form", 0.08, 0.20), ("Building the shape", 0.20, 0.38), ("Adding fine detail", 0.38, 0.70),
          ("Painting the light", 0.78, 0.92)]                  # the four samplers, in order, with their share of the bar
_proc: subprocess.Popen | None = None
_port = 0
_up = False                              # the running engine has answered
_lock = threading.Lock()
_dropped = threading.Event()             # the user moved on: give the card back


class SolidError(RuntimeError):
    """Full 3D could not be made; the text is shown to the user."""


def drop() -> None:
    """Stop the shape being built, if any."""
    _dropped.set()


def fresh() -> None:
    """A new job starts: forget an earlier drop."""
    _dropped.clear()


def ready() -> bool:
    return (COMFY / "main.py").exists() and (COMFY / ".venv/bin/python").exists() and all((COMFY / "models" / f).exists() for f in NEEDS)


def ready_views() -> bool:
    """Can it also build from front, side and back pictures? (An extra model file, fetched by the same setup.)"""
    return ready() and (COMFY / "models" / MANY).exists()


def stop() -> None:
    global _proc
    if _proc and _proc.poll() is None:
        _proc.terminate()
        try:
            _proc.wait(10)
        except subprocess.TimeoutExpired:
            _proc.kill()
    _proc = None


atexit.register(stop)


def _call(path: str, body: dict | None = None, timeout: float = 30) -> bytes:
    req = urllib.request.Request(f"http://127.0.0.1:{_port}{path}", None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.read()


def warm() -> None:
    """Start the engine now without waiting for it: it gets ready while the picture is cut out or its relief is made
    (saves its start, 7-9 s, on the first full 3D build of a session)."""
    if ready() and _lock.acquire(blocking=False):
        try:
            _spawn()
        finally:
            _lock.release()


def _start(tell) -> None:
    global _up
    if _up and _proc and _proc.poll() is None:
        return
    tell("Starting the 3D engine", 0.03)
    _spawn()
    for _ in range(240):
        if _proc.poll() is not None:
            raise SolidError("The 3D engine did not start. Its log is " + str(HOME / "comfy.log"))
        try:
            _call("/system_stats", timeout=2)
            _up = True
            return
        except (OSError, urllib.error.URLError):
            time.sleep(0.5)
    raise SolidError("The 3D engine took too long to start.")


def _spawn() -> None:
    """Start the engine's process if it is not running; it answers some seconds later."""
    global _proc, _port, _up
    if _proc and _proc.poll() is None:
        return
    _up = False
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        _port = s.getsockname()[1]
    work = HOME / "comfy"
    for d in ("input", "output", "temp", "user"):
        (work / d).mkdir(parents=True, exist_ok=True)
    log = open(HOME / "comfy.log", "wb")                           # noqa: SIM115 (the process keeps it)
    _proc = subprocess.Popen([str(COMFY / ".venv/bin/python"), "main.py", "--listen", "127.0.0.1", "--port", str(_port),
                              "--disable-all-custom-nodes", "--disable-api-nodes", "--input-directory", str(work / "input"),
                              "--output-directory", str(work / "output"), "--temp-directory", str(work), "--user-directory", str(work / "user"),
                              "--database-url", "sqlite:///:memory:"],
                             cwd=COMFY, stdout=log, stderr=log)
    log.close()


def forget() -> None:
    """Delete picture copies and shapes a stopped job left with the engine (only files named by this app)."""
    for f in [*(HOME / "comfy/input").glob("*.png"), *(HOME / "comfy/output").glob("shape*.glb")]:
        if f.suffix == ".glb" or re.fullmatch(r"[0-9a-f]{32}", f.stem):
            f.unlink(missing_ok=True)


def graph(names: dict[str, str], seed: int = 42, fine: int = 1536) -> dict:
    """The official Pixal3D templates, cut down: no camera guess (its model is non-commercial), no texture pictures.
    names: side -> picture file. One picture and several pictures use two versions of the model."""
    def n(kind, **i):
        return {"class_type": kind, "inputs": i}

    def sample(model, cond, steps, cfg, sch, s):
        return n("KSampler", model=[model, 0], positive=[cond, 0], negative=[cond, 1], latent_image=[cond, 2], seed=s, steps=steps,
                 cfg=cfg, sampler_name="euler", scheduler=sch, denoise=1.0)
    many = len(names) > 1
    look = {k: ["img-" + k, 0] for k in names}
    return {
        **{"img-" + k: n("LoadImage", image=f) for k, f in names.items()},
        "clp": n("CLIPVisionLoader", clip_name="dino_v3_L_naf_fp32.safetensors"),
        "cnd": n("Pixal3DMultiViewConditioning", clip_vision_model=["clp", 0], fov=20.0, **look) if many
        else n("Pixal3DConditioning", clip_vision_model=["clp", 0], image=look["front"], camera_angle_x=49.13),
        "net": n("UNETLoader", unet_name=(MANY if many else NEEDS[0]).split("/")[1], weight_dtype="default"),
        "vae": n("VAELoader", vae_name="trellis_2_shape_vae_bf16.safetensors"),
        "a1": n("CFGOverride", model=["net", 0], cfg=1.0, start_percent=0.667, end_percent=1.0),
        "a2": n("RescaleCFG", model=["a1", 0], multiplier=0.7),
        "ma": n("ModelSamplingSD3", model=["a2", 0], shift=5.0),
        "b1": n("CFGOverride", model=["net", 0], cfg=1.0, start_percent=0.769, end_percent=1.0),
        "mb": n("RescaleCFG", model=["b1", 0], multiplier=0.5),
        "lat": n("EmptyTrellis2LatentStructure", batch_size=1),
        "s1": n("KSampler", model=["ma", 0], positive=["cnd", 0], negative=["cnd", 1], latent_image=["lat", 0], seed=seed + 14, steps=12,
                cfg=7.5, sampler_name="euler", scheduler="normal", denoise=1.0),
        "vox": n("VaeDecodeStructureTrellis2", samples=["s1", 0], vae=["vae", 0], resolution="32"),
        "shp": n("Trellis2ShapeStage", positive=["cnd", 0], negative=["cnd", 1], voxel=["vox", 0]),
        "s2": sample("mb", "shp", 20, 7.5, "normal", seed),
        "up": n("Trellis2UpsampleStage", positive=["shp", 0], negative=["shp", 1], shape_latent=["s2", 0], vae=["vae", 0], target_resolution=fine),
        "s3": sample("mb", "up", 8, 7.5, "simple", seed),     # 12 in the template: same detail at 8, a third faster (LOG.md 2026-12-26)
        "dec": n("VaeDecodeShapeTrellis", samples=["s3", 0], vae=["vae", 0]),
        "rem": n("RemeshMesh", **{"mesh": ["dec", 0], "resolution": 768, "sign_mode": "solid", "sign_mode.fill": 20.0, "sign_mode.qef": False,
                                  "band": 1.0, "project_back": 0.0, "fix_poles": False, "smooth_iters": 8, "drop_small_components": 0.01,
                                  "precluster_max_verts": 20000000}),
        "few": n("DecimateMesh", mesh=["rem", 0], target_face_count=700000, placement_mode="midpoint"),
        "tva": n("VAELoader", vae_name="trellis_2_texture_vae_bf16.safetensors"),
        "tex": n("Trellis2TextureStage", positive=["up", 0], negative=["up", 1], shape_latent=["s3", 0]),
        "s4": sample("net", "tex", 12, 1.0, "normal", seed + 1),
        "col": n("VaeDecodeTextureTrellis", samples=["s4", 0], vae=["tva", 0], shape_subdivides=["dec", 1]),
        "pnt": n("PaintMesh", mesh=["few", 0], voxel_colors=["col", 0]),
        "out": n("SaveGLB", mesh=["pnt", 0], filename_prefix="shape"),
    }


def read_glb(data: bytes) -> tuple[np.ndarray, np.ndarray, np.ndarray | None]:
    """Positions, triangles and vertex colours (0-1) of a simple GLB (one mesh, as ComfyUI writes it)."""
    if data[:4] != b"glTF":
        raise SolidError("The 3D engine returned something that is not a model.")
    n = struct.unpack_from("<I", data, 12)[0]
    head, blob = json.loads(data[20:20 + n]), data[28 + n:]
    kinds = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    widths = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def get(i):
        a = head["accessors"][i]
        v = head["bufferViews"][a["bufferView"]]
        k, w = kinds[a["componentType"]], widths[a["type"]]
        start, size = v.get("byteOffset", 0) + a.get("byteOffset", 0), np.dtype(k).itemsize * w
        step = v.get("byteStride") or size
        raw = np.frombuffer(blob, np.uint8, count=step * (a["count"] - 1) + size, offset=start)
        rows = np.lib.stride_tricks.as_strided(raw, (a["count"], size), (step, 1))
        return np.ascontiguousarray(rows).view(k).reshape(a["count"], w)
    prim = head["meshes"][0]["primitives"][0]
    pos, tri = get(prim["attributes"]["POSITION"]).astype(np.float32), get(prim["indices"]).astype(np.uint32).reshape(-1, 3)
    col = None
    if "COLOR_0" in prim["attributes"]:
        c = get(prim["attributes"]["COLOR_0"])
        col = c[:, :3].astype(np.float32) / (1 if c.dtype == np.float32 else np.iinfo(c.dtype).max)
    return pos, tri, col


def frame(views: dict[str, tuple[Image.Image, np.ndarray]]) -> dict[str, Image.Image]:
    """Every view as the engine wants it: the subject on black, centred, 1024 x 1024, and equally tall in all of them."""
    boxes = {}
    for k, (_, m) in views.items():
        ys, xs = np.nonzero(m > 0.5)
        boxes[k] = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    wide = max(1, *((x1 - x0) / (y1 - y0) for x0, y0, x1, y1 in boxes.values()))      # the widest view sets the frame for all
    out = {}
    for k, (img, m) in views.items():
        x0, y0, x1, y1 = boxes[k]
        side = round((y1 - y0) * wide * 1.1)
        left, top = (x0 + x1 - side) // 2, (y0 + y1 - side) // 2
        a = np.asarray(img.convert("RGB"), np.float32) * m[..., None]
        out[k] = Image.fromarray(a.round().astype(np.uint8)).crop((left, top, left + side, top + side)).resize((1024, 1024), Image.Resampling.LANCZOS)
    return out


def make(views: dict[str, tuple[Image.Image, np.ndarray]], tell) -> dict:
    """side -> (picture, mask); "front" is a must -> {position, index, light, extent}: y up, front towards +z, centred,
    longest side 1."""
    if not ready():
        raise SolidError("Full 3D is not installed yet. Run ./setup.sh --full3d in the app's folder (about 24 GB).")
    if not ready_views():
        views = {"front": views["front"]}
    pics = frame(views)
    with _lock:
        _start(tell)
        if _dropped.is_set():
            raise SolidError("Stopped.")
        names = {k: f"{uuid.uuid4().hex}.png" for k in pics}
        folder = HOME / "comfy/input"
        try:
            for k, pic in pics.items():
                pic.save(folder / names[k])
            pid = json.loads(_call("/prompt", {"prompt": graph(names)}))["prompt_id"]
            out = _wait(pid, tell)
            glb = HOME / "comfy/output" / out.get("subfolder", "") / out["filename"]
            data = glb.read_bytes()
            glb.unlink()
        except urllib.error.HTTPError as e:
            raise SolidError("The 3D engine refused the job: " + e.read(400).decode(errors="replace")) from e
        except OSError as e:
            raise SolidError("The 3D engine stopped. Close other programs that use the graphics card and try again.") from e
        finally:
            for f in names.values():
                (folder / f).unlink(missing_ok=True)
            try:
                _call("/free", {"unload_models": True, "free_memory": True})
            except (OSError, urllib.error.URLError):
                pass
    return finish(*read_glb(data))


def progress(log: str) -> tuple[str, float]:
    """Where the engine is, from its own progress bars ("7/12 [00:41<00:32"): each sampler restarts the count."""
    stage, last, share = -1, 2.0, 0.0
    for now, total in re.findall(r"(\d+)/(\d+) \[\d+:\d+<", log):
        share = int(now) / int(total)
        if share < last:
            stage += 1
        last = share
    if stage < 0:
        return "Reading the picture", 0.06
    name, a, b = STAGES[min(stage, len(STAGES) - 1)]
    if (share >= 1 and stage >= len(STAGES) - 1) or stage >= len(STAGES):      # later bars are the surface's own (remesh)
        return "Closing the surface", 0.95
    if share >= 1 and stage == len(STAGES) - 2:
        return "Making the surface", 0.74
    return name, a + (b - a) * share


def _wait(pid: str, tell) -> dict:
    t0, log = time.time(), HOME / "comfy.log"
    skip = log.stat().st_size if log.exists() else 0             # earlier jobs of the same engine
    while time.time() - t0 < 1800:
        if _dropped.wait(1):
            _call("/interrupt", {})
            raise SolidError("Stopped.")
        done = json.loads(_call(f"/history/{pid}")).get(pid)
        if done:
            for node in done.get("outputs", {}).values():
                for rows in node.values():
                    for r in rows if isinstance(rows, list) else []:
                        if isinstance(r, dict) and str(r.get("filename", "")).endswith(".glb"):
                            return r
            why = [m[1].get("exception_message", "") for m in done.get("status", {}).get("messages", []) if m[0] == "execution_error"]
            raise SolidError("The 3D engine could not build this shape" + (f": {why[0].strip()[:200]}" if why else f". The log is {log}"))
        with open(log, "rb") as f:
            f.seek(skip)
            tell(*progress(f.read().decode(errors="replace")))
    raise SolidError("The 3D engine took more than 30 minutes and was given up.")


def finish(pos: np.ndarray, tri: np.ndarray, col: np.ndarray | None) -> dict:
    lo, hi = pos.min(0), pos.max(0)
    k = 1 / max(float((hi - lo).max()), 1e-9)
    pos = (pos - (lo + hi) / 2) * k
    if col is None:
        light = np.full(len(pos), 0.7, np.float32)
    else:
        v = col @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        a, b = np.percentile(v, 1), np.percentile(v, 99)
        light = np.clip((v - a) / max(b - a, 0.08), 0, 1)
    return {"position": pos.astype(np.float32), "index": tri, "light": light, "thick": thickness(pos, tri), "extent": [round(float(v), 5) for v in (hi - lo) * k]}


def thickness(pos: np.ndarray, tri: np.ndarray, grid: int = 256, reach: int = 16) -> np.ndarray:
    """How much material lies behind each vertex, as a share of the longest side (at most reach / grid): walk straight in
    until a surface that faces the other way. Ears and fingers are thin; the dot engine gives them fewer layers."""
    a, b, c = (pos[tri[:, i]] for i in range(3))
    face = np.cross(b - a, c - a)
    n = np.stack([np.bincount(tri.ravel(), np.repeat(face[:, k], 3), len(pos)) for k in range(3)], 1)
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    size = grid + 4
    at = np.clip(((pos + 0.5) * grid).astype(np.int64) + 2, 0, size - 1)
    cell = (at[:, 0] * size + at[:, 1]) * size + at[:, 2]
    seen = [np.bincount(cell, n[:, k], size ** 3).astype(np.float32) for k in range(3)]     # the way each cell's surface faces
    out = np.full(len(pos), reach / grid, np.float32)
    for step in np.arange(reach, 1.4, -0.5):                       # far to near: the nearest opposite wall wins
        q = np.clip(((pos - n * step / grid + 0.5) * grid).astype(np.int64) + 2, 0, size - 1)
        i = (q[:, 0] * size + q[:, 1]) * size + q[:, 2]
        facing = seen[0][i] * n[:, 0] + seen[1][i] * n[:, 1] + seen[2][i] * n[:, 2]
        out[facing < -0.2] = step / grid
    return out
