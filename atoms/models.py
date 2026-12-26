# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The picture models, run by ONNX Runtime on any graphics card (WebGPU, over Vulkan) or on the processor.

They run in a process of their own, started when first needed: a graphics driver that runs out of memory can end the whole
program without an error to catch. Then only that process is gone, and the same run is done again on the processor.

    app --one JSON line + numbers--> python -m atoms.models --one JSON line + numbers--> app
"""
import atexit
import contextlib
import hashlib
import json
import os
import subprocess
import sys
import threading
import urllib.request
from pathlib import Path

import numpy as np

HOME = Path(os.environ.get("ATOMS_HOME") or Path.home() / ".atoms3d")
CUT = HOME / "models/birefnet-webgpu.onnx"                  # made from the download by `fitted`
CUT_RAW = HOME / "models/birefnet-general.onnx"             # the download itself: earlier versions of the app kept it
CUT_URL = "https://github.com/danielgatis/rembg/releases/download/v0.0.0/BiRefNet-general-epoch_244.onnx"
CUT_SHA = "58f621f00f5d756097615970a88a791584600dcf7c45b18a0a6267535a1ebd3c"
DEPTH = ("Jens-Duttke/Depth-Anything-3-MONO-ONNX", "da-v3-mono-large_fp16_opset21_optimized.onnx",
         "17ee0593a09b26b69e0922f1e794fa32b025349e")
CARD = {"cut": {"storageBufferCacheMode": "disabled"}, "depth": {}}      # cut: 5 GB of graphics memory instead of 13, half a second slower
IDLE = 120                                                  # seconds without work before all memory is given back
LIMIT = {"card": 180, "processor": 1200}                    # seconds one run may take, loading included; a driver can also hang
_proc: subprocess.Popen | None = None
_lock = threading.Lock()                                    # one run at a time
_slow: set[str] = set()                                     # models the card could not run: on the processor until the next rest
_rest: threading.Timer | None = None
_over = False                                               # the app is closing


class Late(RuntimeError):
    """A run took too long: trying it again would only take as long again."""


# ------------------------------------------------------------------------------------------------ in the app
def run(name: str, x: np.ndarray) -> np.ndarray:
    """One model run. If the card fails, once more with its memory emptied, then on the processor, which takes much longer."""
    global _rest
    with _lock:
        if _rest:
            _rest.cancel()
        try:
            for last in (False, True):
                if name not in _slow:
                    try:
                        return _ask(name, "card", x)
                    except RuntimeError as e:
                        _stop()
                        if last or isinstance(e, Late):
                            _slow.add(name)
            return _ask(name, "processor", x)
        finally:
            _rest = threading.Timer(IDLE, release)
            _rest.daemon = True
            _rest.start()


def release() -> None:
    """Give the graphics card back (the full 3D model needs most of it)."""
    with _lock:
        _slow.clear()                                       # the card may be free next time
        _stop()


def stop() -> None:
    """The app is closing: do not wait for a run, and start no other."""
    global _over
    _over = True
    _stop()


atexit.register(stop)


def _stop() -> None:
    global _proc
    p, _proc = _proc, None
    if p:
        p.kill()
        p.wait()
        for pipe in (p.stdin, p.stdout):
            with contextlib.suppress(OSError):
                pipe.close()


def _start() -> subprocess.Popen:
    global _proc
    if _over:
        raise RuntimeError("The app is closing.")
    if _proc and _proc.poll() is None:
        return _proc
    _stop()
    if not CUT.exists():
        fetch()
    # Without a real card Vulkan offers one made of software (lavapipe), far slower than the processor: hide it
    env = {"VK_LOADER_DRIVERS_DISABLE": "*lvp*", **os.environ}
    HOME.mkdir(parents=True, exist_ok=True)
    with open(HOME / "models.log", "wb") as log:
        _proc = subprocess.Popen([sys.executable, "-m", "atoms.models"], cwd=Path(__file__).resolve().parent.parent, env=env, stdin=subprocess.PIPE,
                                 stdout=subprocess.PIPE, stderr=log, start_new_session=True)      # Ctrl+C is for the app, which then stops it
    return _proc


def _ask(name: str, where: str, x: np.ndarray) -> np.ndarray:
    """RuntimeError: it failed, or the process is gone."""
    p = _start()
    over = threading.Event()

    def end():
        over.set()
        p.kill()
    late = threading.Timer(LIMIT[where], end)
    late.daemon = True
    late.start()
    try:
        _send(p.stdin, {"model": name, "where": where}, x)
        head, y = _receive(p.stdout)
    except (OSError, ValueError) as e:                      # a broken pipe, or half an answer
        raise (Late if over.is_set() else RuntimeError)(f"The picture model stopped. Its log is {HOME / 'models.log'}") from e
    finally:
        late.cancel()
    if "error" in head:
        raise RuntimeError(head["error"])
    if where == "card" and np.isfinite(y).mean() < 0.99:    # a driver that counts wrong
        raise RuntimeError("The graphics card returned invalid numbers.")
    return y


def _send(pipe, head: dict, a: np.ndarray | None = None) -> None:
    a = np.zeros(0, np.float32) if a is None else np.ascontiguousarray(a)
    pipe.write(json.dumps({**head, "type": a.dtype.str, "shape": a.shape}).encode() + b"\n")
    pipe.write(a.tobytes())
    pipe.flush()


def _receive(pipe) -> tuple[dict, np.ndarray]:
    head = json.loads(pipe.readline())                      # nothing at all, when the other side is gone, is a ValueError
    kind, shape = np.dtype(head["type"]), head["shape"]
    size = int(np.prod(shape)) * kind.itemsize
    data = pipe.read(size)
    if len(data) < size:
        raise ValueError("cut short")
    return head, np.frombuffer(data, kind).reshape(shape)


# ------------------------------------------------------------------------------------------------ the files
def fetch() -> None:
    """Download both models, if they are not here yet, in a process of its own: fitting takes about 3 GB of memory."""
    r = subprocess.run([sys.executable, "-m", "atoms.models", "fetch"], cwd=Path(__file__).resolve().parent.parent, stdin=subprocess.DEVNULL)
    if r.returncode or not CUT.exists():
        raise RuntimeError("The picture models could not be fetched. Check the internet connection and the free disk space, then try again.")


def _depth_file() -> str:
    from huggingface_hub import hf_hub_download
    return hf_hub_download(DEPTH[0], DEPTH[1], revision=DEPTH[2])


def _fetch() -> None:
    _depth_file()
    if CUT.exists():
        return
    CUT.parent.mkdir(parents=True, exist_ok=True)
    raw = part = CUT.with_suffix(".download")
    if CUT_RAW.exists() and _sha(CUT_RAW) == CUT_SHA:       # from an earlier version of the app: no need to download it again
        raw = CUT_RAW
    else:
        urllib.request.urlretrieve(CUT_URL, part)
        if _sha(part) != CUT_SHA:
            part.unlink()
            sys.exit("The background model did not download correctly. Try again.")
    fitted(raw, CUT)
    part.unlink(missing_ok=True)


def _sha(file: Path) -> str:
    with open(file, "rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


def fitted(raw: Path, out: Path) -> None:
    """The same model, in steps WebGPU can do. As it comes, it stops there: some steps split into 32 pieces, and a card
    may take no more than 8 blocks of memory for one step. And WebGPU has no Sum, so all data went to the processor and back."""
    import onnx
    import onnxruntime as ort
    from onnx import helper, numpy_helper
    model = onnx.load(raw)
    g = model.graph
    fixed = {t.name: t for t in g.initializer}
    fixed |= {n.output[0]: a.t for n in g.node if n.op_type == "Constant" for a in n.attribute if a.name == "value"}
    steps = []
    for at, n in enumerate(g.node):
        if n.op_type == "Sum" and len(n.input) > 1:
            total = n.input[0]
            for k, b in enumerate(n.input[1:], 1):
                to = n.output[0] if k == len(n.input) - 1 else f"fit{at}_{k}"
                steps.append(helper.make_node("Add", [total, b], [to], f"fit{at}_add{k}"))
                total = to
        elif n.op_type == "Split" and len(n.output) > 7 and len(n.input) > 1 and n.input[1] in fixed:
            axis, start = next((a.i for a in n.attribute if a.name == "axis"), 0), 0
            for k, (to, size) in enumerate(zip(n.output, numpy_helper.to_array(fixed[n.input[1]]).tolist())):
                span = [f"fit{at}_{k}_{v}" for v in ("from", "to", "axis")]
                g.initializer.extend(numpy_helper.from_array(np.array([v], np.int64), s) for v, s in zip((start, start + size, axis), span))
                steps.append(helper.make_node("Slice", [n.input[0], *span], [to], f"fit{at}_slice{k}"))
                start += size
        else:
            steps.append(n)
    del g.node[:]
    g.node.extend(steps)
    part = out.with_suffix(".part")
    so = ort.SessionOptions()
    so.log_severity_level = 3
    so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC      # what is always the same is worked out once, here
    so.optimized_model_filepath = str(part)
    ort.InferenceSession(model.SerializeToString(), so, providers=["CPUExecutionProvider"])
    part.rename(out)


# ------------------------------------------------------------------------------------------------ in the process of its own
def _load(name: str, where: str):
    import onnxruntime as ort
    so = ort.SessionOptions()
    so.log_severity_level = 3
    file = str(CUT) if name == "cut" else _depth_file()
    if where == "processor":
        so.enable_cpu_mem_arena = False
        return ort.InferenceSession(file, so, providers=["CPUExecutionProvider"])
    import onnxruntime_ep_webgpu as webgpu
    if not any(d.ep_name == webgpu.get_ep_name() for d in ort.get_ep_devices()):
        ort.register_execution_provider_library("webgpu", webgpu.get_library_path())
    cards = [d for d in ort.get_ep_devices() if d.ep_name == webgpu.get_ep_name()]
    if not cards:
        raise RuntimeError("no graphics card")
    so.add_provider_for_devices(cards[:1], {"powerPreference": "high-performance", **CARD[name]})
    return ort.InferenceSession(file, so)


def serve() -> None:
    """Answer runs until the app closes the pipe. Whatever a library prints goes to the log, not between the numbers."""
    answers = os.fdopen(os.dup(1), "wb")
    os.dup2(2, 1)
    loaded = {}
    while True:
        try:
            ask, x = _receive(sys.stdin.buffer)
        except ValueError:                                  # the app is gone
            return
        try:
            key = ask["model"], ask["where"]
            if key not in loaded:
                loaded[key] = _load(*key)
            s = loaded[key]
            y = s.run(None, {s.get_inputs()[0].name: x})[0]
        except Exception as e:                              # onnxruntime raises its own family of errors
            print(f"{ask}: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
            _send(answers, {"error": f"{type(e).__name__}: {str(e)[-300:]}"})
            continue
        _send(answers, {}, y)


if __name__ == "__main__":
    _fetch() if sys.argv[1:] == ["fetch"] else serve()
