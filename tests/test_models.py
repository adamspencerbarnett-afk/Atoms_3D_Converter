# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The picture models' own process: whatever happens to it, the app goes on. Small models, and no graphics card (it is hidden)."""
import os
import signal
import threading
import time

import numpy as np
import onnx
import onnxruntime as ort
import pytest
from onnx import TensorProto as T
from onnx import helper, numpy_helper

from atoms import models

X = np.random.default_rng(0).random((1, 64, 6, 6)).astype(np.float32)


def small(file):
    """Like the real one where it matters: a Split into 32 pieces and a Sum of three."""
    names = [f"p{i}" for i in range(32)]
    steps = [helper.make_node("Split", ["x", "sizes"], names, "split", axis=1), helper.make_node("Concat", names[::-1], ["turned"], "join", axis=1),
             helper.make_node("Sum", ["x", "turned", "one"], ["y"], "sum")]
    g = helper.make_graph(steps, "small", [helper.make_tensor_value_info("x", T.FLOAT, X.shape)], [helper.make_tensor_value_info("y", T.FLOAT, X.shape)],
                          [numpy_helper.from_array(np.array([1, 3] * 16, np.int64), "sizes"), numpy_helper.from_array(np.float32(1), "one")])
    m = helper.make_model(g, opset_imports=[helper.make_opsetid("", 17)])
    m.ir_version = 9
    onnx.save(m, file)
    return ort.InferenceSession(str(file), providers=["CPUExecutionProvider"]).run(None, {"x": X})[0]


@pytest.fixture()
def right(tmp_path, monkeypatch):
    """What the small model must answer; it stands in the place of the one that cuts out the subject."""
    monkeypatch.setenv("ATOMS_HOME", str(tmp_path))
    monkeypatch.setenv("VK_LOADER_DRIVERS_DISABLE", "*")
    for k, v in {"HOME": tmp_path, "CUT": tmp_path / "models/birefnet-webgpu.onnx", "_over": False, "_slow": set()}.items():
        monkeypatch.setattr(models, k, v)
    models.CUT.parent.mkdir()
    y = small(tmp_path / "raw.onnx")
    models.fitted(tmp_path / "raw.onnx", models.CUT)
    yield y
    models.release()
    if models._rest:
        models._rest.cancel()


def hurt(monkeypatch, how):
    """Every time the card is asked, something happens to the process first. Returns the list of what was asked."""
    asked, real = [], models._ask

    def ask(name, where, x):
        asked.append(where)
        if where == "card":
            models._start().send_signal(how)
        return real(name, where, x)
    monkeypatch.setattr(models, "_ask", ask)
    return asked


def test_the_fitted_model_gives_the_same_numbers_in_steps_a_card_can_do(right):
    m = onnx.load(models.CUT)
    assert "Sum" not in {n.op_type for n in m.graph.node}
    assert all(len(n.output) < 8 for n in m.graph.node)
    y = ort.InferenceSession(str(models.CUT), providers=["CPUExecutionProvider"]).run(None, {"x": X})[0]
    assert np.array_equal(y, right)
    assert [f.name for f in models.CUT.parent.iterdir()] == [models.CUT.name]        # no half file left


def test_without_a_card_the_processor_does_it_and_is_remembered(right):
    assert np.array_equal(models.run("cut", X), right)
    assert models._slow == {"cut"} and (models.HOME / "models.log").exists()
    p = models._proc
    assert np.array_equal(models.run("cut", X), right) and models._proc is p          # the same process, the model still loaded
    models.release()
    assert p.poll() is not None and models._proc is None and not models._slow         # all memory back; the card gets another chance


def test_a_crash_of_the_graphics_driver_is_survived(right, monkeypatch):
    asked = hurt(monkeypatch, signal.SIGSEGV)
    assert np.array_equal(models.run("cut", X), right)
    assert asked == ["card", "card", "processor"]
    assert np.array_equal(models.run("cut", X), right) and asked[3:] == ["processor"]  # the card is left alone until the next rest


def test_a_driver_that_hangs_is_given_up(right, monkeypatch):
    monkeypatch.setitem(models.LIMIT, "card", 0.5)
    asked = hurt(monkeypatch, signal.SIGSTOP)
    assert np.array_equal(models.run("cut", X), right) and asked == ["card", "processor"]


def test_invalid_numbers_from_the_card_are_not_used(right, monkeypatch):
    real, n = models._receive, []

    def receive(pipe):
        n.append(1)
        head, y = real(pipe)
        return ({}, np.full_like(X, np.nan)) if len(n) < 3 else (head, y)
    monkeypatch.setattr(models, "_receive", receive)
    assert np.array_equal(models.run("cut", X), right) and len(n) == 3


def test_a_broken_model_file_is_an_error_not_a_crash(right):
    models.CUT.write_bytes(b"half a download")
    with pytest.raises(RuntimeError):
        models.run("cut", X)
    small(models.HOME / "raw.onnx")
    models.fitted(models.HOME / "raw.onnx", models.CUT)
    models.release()
    assert np.array_equal(models.run("cut", X), right)


def test_closing_the_app_does_not_wait_for_a_run(right, monkeypatch):
    hurt(monkeypatch, signal.SIGSTOP)
    seen = []

    def job():
        try:
            models.run("cut", X)
        except RuntimeError as e:
            seen.append(e)
    t = threading.Thread(target=job)
    t.start()
    while not models._proc:
        time.sleep(0.01)
    p, t0 = models._proc, time.monotonic()
    time.sleep(0.2)
    models.stop()
    t.join(5)
    assert time.monotonic() - t0 < 3 and len(seen) == 1
    assert p.poll() is not None and models._proc is None                               # and no new one was started


def test_the_process_ends_with_the_app(right):
    p = models._start()
    p.stdin.close()                                                                    # what is left of an app that was killed
    assert p.wait(5) == 0
    assert not os.path.exists(f"/proc/{p.pid}") or p.poll() is not None
