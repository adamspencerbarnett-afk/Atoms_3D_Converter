# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The server, the picture code and the full 3D plumbing, without a graphics card.
Run: .venv/bin/python -m pytest -q tests"""
import base64
import gzip
import http.client
import io
import json
import os
import socket
import struct
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer, ThreadingHTTPServer

import numpy as np
import pytest
from PIL import Image

from atoms import pictures, server, shelf, solid, views


@pytest.fixture()
def app(tmp_path, monkeypatch):
    monkeypatch.setattr(server, "WORK", tmp_path)
    monkeypatch.setattr(solid, "HOME", tmp_path / "home")
    monkeypatch.setattr(solid, "COMFY", tmp_path / "home/ComfyUI")       # never the real engine
    s = ThreadingHTTPServer(("127.0.0.1", 0), server.Handler)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    port = s.server_address[1]

    def ask(method, path, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
        base = {"Origin": f"http://127.0.0.1:{port}", "X-Atoms": "1"} if method == "POST" else {}
        c.request(method, path, body, {k: v for k, v in {**base, **{k.replace("_", "-"): v for k, v in headers.items()}}.items() if v is not None})
        r = c.getresponse()
        return r.status, r.read(), r
    ask.port = port
    yield ask
    s.shutdown()
    s.server_close()


def png(w=200, h=160, mode="RGB", colour=(120, 90, 60)):
    b = io.BytesIO()
    Image.new(mode, (w, h), colour).save(b, "PNG")
    return b.getvalue()


def test_page_and_engine_are_served_with_a_policy(app):
    code, body, r = app("GET", "/")
    assert code == 200 and b"Atoms 3d Converter" in body and "default-src 'self'" in r.getheader("Content-Security-Policy")
    code, _, r = app("GET", "/engine/dots.js")
    assert code == 200 and r.getheader("Content-Type").startswith("text/javascript")


@pytest.mark.parametrize("path", ["/../atoms/server.py", "/%2e%2e/atoms/server.py", "/..%2f..%2f..%2fetc/passwd", "//etc/passwd", "/nothing"])
def test_nothing_outside_the_web_folder(app, path):
    assert app("GET", path)[0] == 404


def test_the_home_page_is_beside_the_converter(app):
    assert b'id="models"' in app("GET", "/home")[1]
    for path, kind in {"/home/home.js": "text/javascript", "/web/shelf.css": "text/css", "/home/robot-turning.webp": "image/webp"}.items():
        code, _, r = app("GET", path)
        assert code == 200 and r.getheader("Content-Type").startswith(kind)
    code, _, r = app("GET", "/web/")                        # the way to the converter leads to its own address
    assert code == 302 and r.getheader("Location") == "/"
    for path in ("/home/", "/home/../atoms/server.py", "/models/../LICENSE", "/web/../index.html", "/models/..%2fREADME.md"):
        assert app("GET", path)[0] == 404


def model(name="Lion", **more):
    file = gzip.compress(b"ATP1" + bytes(40))
    return json.dumps({"name": name, "kind": "solid", "block": [50, 80.5, 50], "objects": 1, "picture": base64.b64encode(png()).decode(), "file": base64.b64encode(file).decode(), **more})


def test_only_the_owner_changes_the_free_models(app, tmp_path, monkeypatch):
    monkeypatch.setattr(shelf, "MODELS", tmp_path / "models")
    add, remove, there = "/api/models/add", "/api/models/remove", lambda: [m["name"] for m in shelf.listed()]
    assert app("POST", add, model())[0] == 403 and json.loads(app("GET", "/api/status")[1])["owner"] is False
    (tmp_path / "home").mkdir()
    (tmp_path / "home/owner").touch()
    assert json.loads(app("GET", "/api/status")[1])["owner"] is True
    website = next(iter(server.SITES))
    assert app("POST", add, model(), Origin=website)[0] == 403                                   # never from the public website
    assert json.loads(app("GET", "/api/status", Origin=website)[1])["owner"] is False
    assert app("POST", add, model(), Origin="http://atoms-3d-converter.localhost:8400")[0] == 200     # its copy on this computer may
    assert app("POST", add, model("../../Löwe <b>"))[0] == 200 and there() == ["Lion", "../../Löwe <b>"]
    assert sorted(f.name for f in (tmp_path / "models").iterdir()) == ["index.json", "lion.atoms", "lion.webp", "lowe-b.atoms", "lowe-b.webp"]
    assert app("GET", "/models/lion.webp")[2].getheader("Content-Type") == "image/webp"
    old = shelf.listed()[0]
    assert app("POST", add, model("LION", file=base64.b64encode(gzip.compress(b"ATP1new")).decode()))[0] == 200      # the same name: replaced, in its place
    assert there() == ["LION", "../../Löwe <b>"] and shelf.listed()[0]["id"] == "lion" and shelf.listed()[0]["v"] != old["v"]
    for bad in ({"name": " "}, {"file": base64.b64encode(b"not a model").decode()}, {"file": "%"}, {"picture": base64.b64encode(b"x").decode()}, {"block": [1, 2]}, {"objects": "1"}):
        assert app("POST", add, model(**{"name": "Bad", **bad}))[0] == 422
    for no in ("../home/owner", "index", None, ["lion"]):
        assert app("POST", remove, json.dumps({"id": no}))[0] == 422
    assert app("POST", remove, json.dumps({"id": "lion"}))[0] == 200 and there() == ["../../Löwe <b>"]
    assert not (tmp_path / "models/lion.atoms").exists() and len(list((tmp_path / "home/removed-models").rglob("lion.*"))) == 2      # kept aside


def test_other_websites_are_refused(app):
    assert app("GET", "/", Host="evil.example")[0] == 403
    assert app("POST", "/api/picture", png(), Origin="http://evil.example")[0] == 403
    assert app("POST", "/api/picture", png(), Origin=None)[0] == 403
    assert app("POST", "/api/picture", png(), X_Atoms=None)[0] == 403
    assert app("POST", "/api/bye", b"bye", Origin="http://evil.example")[0] == 403
    code, _, r = app("OPTIONS", "/api/picture", Origin="http://evil.example")
    assert code == 403 and r.getheader("Access-Control-Allow-Origin") is None
    assert app("GET", "/api/status", Origin="http://evil.example")[2].getheader("Access-Control-Allow-Origin") is None


def test_the_apps_own_website_may_use_it(app):
    site = "https://adamspencerbarnett-afk.github.io"
    code, _, r = app("OPTIONS", "/api/picture", Origin=site)
    assert code == 204 and r.getheader("Access-Control-Allow-Origin") == site and "X-Atoms" in r.getheader("Access-Control-Allow-Headers")
    code, _, r = app("POST", "/api/picture", png(), Origin=site)
    assert code == 200 and r.getheader("Access-Control-Allow-Origin") == site
    code, _, r = app("POST", "/api/picture", b"not a picture", Origin=site)        # the page must be able to read why
    assert code == 422 and r.getheader("Access-Control-Allow-Origin") == site
    assert app("POST", "/api/picture", png(), Origin=site, X_Atoms=None)[0] == 403
    assert app("OPTIONS", "/api/picture", Origin=site, Host="evil.example")[0] == 403
    for near in (site + ".evil.example", "http://adamspencerbarnett-afk.github.io", "null"):
        assert app("POST", "/api/picture", png(), Origin=near)[0] == 403
    assert app("GET", "/", Origin=site)[2].getheader("Access-Control-Allow-Origin") is None      # the answers only, not the page


def test_pictures_in_and_bad_files_out(app, tmp_path):
    code, body, _ = app("POST", "/api/picture", png())
    d = json.loads(body)
    assert code == 200 and (d["width"], d["height"]) == (200, 160) and (tmp_path / d["id"] / "picture.png").exists()
    for bad, word in ((b"not a picture", "not a picture"), (b"%!PS-Adobe-3.0 EPSF-3.0\n%%BoundingBox: 0 0 200 200\n", "not a picture"), (png(20, 20), "too small")):
        code, body, _ = app("POST", "/api/picture", bad)
        assert code == 422 and word in json.loads(body)["error"]
    assert app("POST", "/api/picture", None, Content_Length=str(server.MAX_PICTURE + 1))[0] == 413
    assert app("POST", "/api/shape", json.dumps({"id": "../../etc", "kind": "relief"}))[0] == 404
    assert app("POST", "/api/shape", json.dumps({"id": d["id"], "kind": "other"}))[0] == 400
    assert app("POST", "/api/shape", b"[1]")[0] == 400
    server.forget()
    assert not list(tmp_path.iterdir())


def test_packed_shape_can_be_read_back():
    data = server.pack({"kind": "x"}, {"a": np.arange(5, dtype="<u2"), "b": np.arange(3, dtype="u1"), "c": np.arange(4, dtype="<f4")})
    n = struct.unpack_from("<I", data, 4)[0]
    head = json.loads(data[8:8 + n])
    for name, kind, at, size in head["arrays"]:
        assert at % 4 == 0
        assert np.frombuffer(data, {"u16": "<u2", "u8": "u1", "f32": "<f4"}[kind], size, at).tolist() == list(range(size)), name


def test_the_app_stops_with_its_last_tab(app, monkeypatch):
    monkeypatch.setattr(server, "tabs", server.Tabs())
    monkeypatch.setattr(server, "GRACE", 0.3)
    monkeypatch.setattr(server, "LOST", 60)

    def tab():
        c = http.client.HTTPConnection("127.0.0.1", app.port, timeout=5)
        c.request("GET", "/api/tab")
        r = c.getresponse()
        assert r.status == 200 and r.fp.readline() == b": open\n"
        return c, r

    def close(t):
        t[1].close()
        t[0].close()
    assert not server.tabs.over()                              # nobody came yet: it waits
    one = tab()
    app("POST", "/api/bye", b"bye", X_Atoms=None)                             # a reload: goodbye, then back at once
    close(one)
    two = tab()
    time.sleep(0.5)
    assert not server.tabs.over()
    close(two)                                                 # gone without a goodbye: the long wait
    time.sleep(0.5)
    assert server.tabs.open == 0 and not server.tabs.over()
    app("POST", "/api/bye", b"{}")
    time.sleep(0.5)
    assert server.tabs.over()


def test_a_closed_website_tab_needs_no_goodbye(app, monkeypatch):
    monkeypatch.setattr(server, "tabs", server.Tabs())
    monkeypatch.setattr(server, "AWAY", 0.3)
    c = http.client.HTTPConnection("127.0.0.1", app.port, timeout=5)
    c.request("GET", "/api/tab", headers={"Origin": "https://adamspencerbarnett-afk.github.io"})
    r = c.getresponse()
    assert r.getheader("Access-Control-Allow-Origin") and r.fp.readline() == b": open\n"
    time.sleep(0.5)
    assert not server.tabs.over()
    r.close()
    c.close()
    time.sleep(0.7)
    assert server.tabs.over()


def test_with_the_background_remover_off_the_full_picture_is_used(app, tmp_path, monkeypatch):
    def send(a):
        b = io.BytesIO()
        Image.fromarray(a).save(b, "PNG")
        return json.loads(app("POST", "/api/picture", b.getvalue())[1])["id"]

    def nothing(img, cut=True):
        if cut:
            raise pictures.PictureError("no subject")
        return real(img, cut)
    real, a = pictures.subject, np.full((300, 600, 3), 255, np.uint8)
    for x in (60, 270, 450):
        a[30:270, x:x + 90] = 60
    monkeypatch.setattr(pictures, "subject", lambda img, cut=True: (np.asarray(img.convert("L")) < 128).astype(np.float32) if cut else real(img, cut))
    sheet = send(a)
    assert views.whole(tmp_path / sheet, ("front",))["front"][1].all()       # a relief: all of the picture, also of a sheet
    seen = views.whole(tmp_path / sheet)                                     # full 3D: every view with its own background
    assert list(seen) == ["front", "left", "back"] and sum(m for _, m in seen.values()).max() == 1 and sum(m for _, m in seen.values()).min() == 1
    assert np.flatnonzero(seen["left"][1].any(0))[[0, -1]].tolist() == [210, 404] and seen["left"][1][:, 300].all()
    assert views.whole(tmp_path / sheet, ("front",))["front"][1].all()       # still so once the sheet is known
    monkeypatch.setattr(pictures, "subject", nothing)
    plain = send(a[:, :200])
    assert list(views.whole(tmp_path / plain)) == ["front"] and views.whole(tmp_path / plain)["front"][1].all()
    job = json.loads(app("POST", "/api/shape", json.dumps({"id": plain, "kind": "relief", "cut": True}))[1])["job"]
    for _ in range(100):
        j = json.loads(app("GET", f"/api/job/{job}")[1])
        if j["state"] != "running":
            break
        time.sleep(0.05)
    assert j["state"] == "failed"                                            # on, it needs a subject


def test_sides_of_a_subject(app, tmp_path, monkeypatch):
    a = np.full((300, 600, 3), 255, np.uint8)
    for x in (60, 270, 450):                                   # front, side and back, equally tall
        a[30:270, x:x + (40 if x == 270 else 90)] = 60
    monkeypatch.setattr(pictures, "subject", lambda img, cut=True: (np.asarray(img.convert("L")) < 128).astype(np.float32))
    b = io.BytesIO()
    Image.fromarray(a).save(b, "PNG")
    pid = json.loads(app("POST", "/api/picture", b.getvalue())[1])["id"]
    seen = views.cut(tmp_path / pid)
    assert list(seen) == ["front", "left", "back"] and views.public(tmp_path / pid)["sides"] == ["front", "left", "back"]
    assert np.flatnonzero(seen["left"][1].any(0))[[0, -1]].tolist() == [270, 309]
    pics = solid.frame(seen)
    rows = [np.flatnonzero(np.asarray(p.convert("L")).max(1) > 30) for p in pics.values()]
    assert all(p.size == (1024, 1024) for p in pics.values()) and np.ptp([len(r) for r in rows]) <= 2      # one scale for all
    assert app("GET", f"/api/view/{pid}/1")[1][:2] == b"\xff\xd8"
    side = lambda at, to: app("POST", "/api/side", json.dumps({"id": pid, "at": at, "side": to}))   # noqa: E731
    assert json.loads(side(1, "back")[1])["sides"] == ["front", "back", "left"]             # two that want one side swap
    assert side(0, "none")[0] == 422 and side(9, "left")[0] == 422 and side(1, "top")[0] == 422
    assert json.loads(app("POST", f"/api/view/{pid}", png())[1])["sides"][-1] == "right"
    assert app("POST", "/api/view/0123456789abcdef", png())[0] == 404


def test_one_or_two_subjects_are_not_a_sheet():
    m = np.zeros((300, 600), np.float32)
    m[30:270, 60:200] = 1
    assert pictures.sheet(m) == []
    m[30:270, 300:440] = 1
    assert pictures.sheet(m) == []
    m[150:270, 500:560] = 1                                    # a family: not one height
    assert pictures.sheet(m) == []


def test_started_twice_opens_the_running_page(app, monkeypatch, capsys):
    opened, port = [], app.port
    monkeypatch.setattr(server, "show", opened.append)
    monkeypatch.setattr(server.sys, "argv", ["atoms", "--port", str(port)])
    server.main()
    assert opened == [f"http://127.0.0.1:{port}"] and "already running" in capsys.readouterr().out
    other = HTTPServer(("127.0.0.1", 0), BaseHTTPRequestHandler)                        # some other program on the port
    threading.Thread(target=other.serve_forever, daemon=True).start()
    monkeypatch.setattr(server.sys, "argv", ["atoms", "--port", str(other.server_address[1])])
    with pytest.raises(SystemExit, match="Another program"):
        server.main()
    other.shutdown()
    other.server_close()
    assert len(opened) == 1


def test_the_browsers_own_messages_stay_out_of_the_window(tmp_path, monkeypatch, capfd):
    seen, noisy = tmp_path / "seen", tmp_path / "browser.sh"
    noisy.write_text(f'#!/bin/sh\necho noise\necho noise >&2\necho "$1" > "{seen}.part"\nmv "{seen}.part" "{seen}"\n')
    noisy.chmod(0o755)
    monkeypatch.setenv("BROWSER", str(noisy))
    server.show("http://127.0.0.1:1/")
    end = time.time() + 10
    while not seen.exists() and time.time() < end:
        time.sleep(0.05)
    assert seen.read_text() == "http://127.0.0.1:1/\n" and capfd.readouterr() == ("", "")


def test_a_second_copy_leaves_the_first_ones_pictures(app, tmp_path):
    mine = tmp_path / ("b" * 16)
    mine.mkdir()
    with open(tmp_path / ".lock", "w") as first, open(tmp_path / ".lock", "w") as second:
        server.fcntl.flock(first, server.fcntl.LOCK_SH)
        server.tidy(second)
        assert mine.exists()
        server.fcntl.flock(first, server.fcntl.LOCK_UN)
        server.tidy(second)
        assert not mine.exists()


def test_a_stopped_3d_job_leaves_no_picture(app, tmp_path):
    for name in ("input/" + "a" * 32 + ".png", "input/mine.png", "output/shape_00001_.glb"):
        f = tmp_path / "home/comfy" / name
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b"x")
    server.forget()
    assert [f.name for f in (tmp_path / "home").rglob("*.*")] == ["mine.png"]        # only what the app named itself


def test_relief_from_a_known_depth(monkeypatch):
    img = Image.new("RGB", (400, 300), (30, 30, 30))
    a = np.asarray(img).copy()
    yy, xx = np.mgrid[0:300, 0:400]
    inside = (xx - 200) ** 2 + (yy - 150) ** 2 < 100 ** 2
    a[inside] = 200
    img = Image.fromarray(a)

    def near(pic, res=0):                                    # brighter = nearer, falling away to the right
        v = np.asarray(pic.convert("L"), np.float32) / 255
        return v - np.linspace(0, 0.3, pic.width, dtype=np.float32)
    monkeypatch.setattr(pictures, "_near", near)
    r = pictures.relief(img, inside.astype(np.float32))
    m, h = r["mask"], r["height"]
    assert 0.6 < m.mean() < 0.72 and h.min() >= 0 and h.max() <= 1 and h[~m].max() == 0
    assert h[512, 150:250].mean() > h[512, 774:874].mean() + 0.3
    assert set(pictures.facts(r)) == {"mean", "spread", "dark", "aspect", "depth"}


def test_a_nose_keeps_its_true_length(monkeypatch):
    """The model gives nearness (1 / distance). A face with a nose must come out in the proportions it was made with."""
    yy, xx = np.mgrid[0:500, 0:500]
    far = np.hypot(xx - 250, yy - 250)
    inside = far < 200
    true = np.where(inside, 0.7 * np.sqrt(np.maximum(0, 1 - (far / 200) ** 2)), 0) + 0.3 * np.exp(-(far / 25) ** 2)     # the nose is 0.3 of the depth
    img = Image.fromarray((true * 255).round().astype(np.uint8)).convert("RGB")           # the picture carries the true height
    monkeypatch.setattr(pictures, "_near", lambda pic, res=0: 1 / (2.2 - 1.2 * np.asarray(pic.convert("L"), np.float32) / 255))
    h = pictures.relief(img, inside.astype(np.float32), detail=0)["height"]
    row = lambda x: float(h[512, round(512 + (x - 250) * 1024 / 432)])   # noqa: E731
    cheek, nose = row(310), row(250)
    lost = true[250, 310] - true[250, 250]
    assert abs((nose - cheek) + lost) < 0.06, f"nose {nose - cheek:.2f}, true {-lost:.2f}"


def test_depth_follows_the_subject():
    yy, xx = np.mgrid[0:1024, 0:1024] / 1024.0
    bust = (np.abs(xx - 0.5) < 0.33) & (np.abs(yy - 0.5) < 0.48)
    round_ = 1 - 1.2 * ((xx - 0.5) ** 2 + (yy - 0.5) ** 2)
    flat, deep = (pictures.proportions(1 / (3 - k * round_), bust)[1] for k in (0.3, 2.0))
    assert flat < 0.15 and 0.3 < deep <= 0.45
    figure = (np.abs(xx - 0.5) < 0.12) & (np.abs(yy - 0.5) < 0.48)                 # stands straight, but was read leaning back
    lean = 1 / (3 - 0.4 * np.cos((xx - 0.5) * 12) + 0.9 * yy)
    h, d = pictures.proportions(lean, figure)
    rows = [h[y, 512] for y in (60, 512, 960)]
    assert max(rows) - min(rows) < 0.1 and d < 0.2


def test_a_cut_out_picture_keeps_its_own_outline():
    img = Image.new("RGBA", (100, 100), (0, 0, 0, 0))
    img.paste((255, 0, 0, 255), (20, 20, 80, 80))
    assert abs((pictures.subject(img) > 0.5).mean() - 0.36) < 0.01


def test_thickness_of_a_plate():
    n = 200                                                    # two facing sheets 0.02 apart, 1 wide
    g = np.linspace(-0.5, 0.5, n)
    x, y = np.meshgrid(g, g)
    top = np.stack([x.ravel(), y.ravel(), np.full(n * n, 0.01)], 1)
    i = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None]).ravel()
    up = np.concatenate([np.stack([i, i + 1, i + n], 1), np.stack([i + 1, i + n + 1, i + n], 1)])
    pos, tri = np.concatenate([top, top * [1, 1, -1]]).astype(np.float32), np.concatenate([up, up[:, ::-1] + n * n])
    assert np.median(solid.thickness(pos, tri)) < 0.03
    assert np.median(solid.thickness(pos * [1, 1, 20], tri)) == pytest.approx(16 / 256)


def test_a_new_wish_stops_a_long_job(app, monkeypatch):
    started = threading.Event()

    def slow(seen, tell):
        started.set()
        assert solid._dropped.wait(5)
        raise solid.SolidError("Stopped.")
    monkeypatch.setattr(solid, "make", slow)
    monkeypatch.setattr(pictures, "subject", lambda img, cut=True: np.ones((img.height, img.width), np.float32))
    monkeypatch.setattr(pictures, "_near", lambda pic, res=0: np.asarray(pic.convert("L"), np.float32))
    pid = json.loads(app("POST", "/api/picture", png())[1])["id"]
    start = lambda kind: json.loads(app("POST", "/api/shape", json.dumps({"id": pid, "kind": kind}))[1])["job"]   # noqa: E731
    long = start("solid")
    assert started.wait(5)
    short = start("relief")
    for _ in range(100):
        job = json.loads(app("GET", f"/api/job/{short}")[1])
        if job["state"] != "running":
            break
        time.sleep(0.1)
    assert job["state"] == "done" and json.loads(app("GET", f"/api/job/{long}")[1])["state"] == "failed"
    assert app("GET", job["shape"])[1][:4] == b"ATOM"


def test_a_long_job_goes_on_for_another_object_in_the_crystal(app, monkeypatch):
    go, runs = threading.Event(), []

    def slow(seen, tell):
        runs.append(1)
        for _ in range(100):
            if solid._dropped.is_set():
                raise solid.SolidError("Stopped.")
            if go.wait(0.05):
                raise solid.SolidError("Finished by itself.")
    monkeypatch.setattr(solid, "make", slow)
    monkeypatch.setattr(pictures, "subject", lambda img, cut=True: np.ones((img.height, img.width), np.float32))
    monkeypatch.setattr(pictures, "_near", lambda pic, res=0: np.asarray(pic.convert("L"), np.float32))
    first, second = (json.loads(app("POST", "/api/picture", png())[1])["id"] for _ in range(2))
    ask = lambda pid, kind, keep: json.loads(app("POST", "/api/shape", json.dumps({"id": pid, "kind": kind, "keep": keep}))[1])["job"]   # noqa: E731
    state = lambda j: json.loads(app("GET", f"/api/job/{j}")[1])   # noqa: E731

    def end(j):
        for _ in range(100):
            if state(j)["state"] != "running":
                return state(j)
            time.sleep(0.05)
        raise AssertionError("still running")
    long = ask(first, "solid", [])
    while not runs:
        time.sleep(0.02)
    waits = ask(second, "solid", [first])                    # another object of the same crystal: the first one goes on, this one waits
    time.sleep(0.2)
    assert state(long)["state"] == state(waits)["state"] == "running" and len(runs) == 1
    other = ask(second, "relief", [first])                   # a new wish for the waiting one stops only that
    go.set()
    assert end(long)["error"] == "Finished by itself." and end(waits)["error"] == "Stopped." and end(other)["state"] == "done"
    assert len(runs) == 1
    go.clear()
    again = ask(first, "solid", [second])
    while len(runs) < 2:
        time.sleep(0.02)
    ask(second, "relief", [])                                # a new crystal without the first picture
    assert end(again)["error"] == "Stopped."


def test_the_bar_follows_the_engine():
    assert solid.progress("loading")[0] == "Reading the picture"
    bars = lambda *n: "".join(f"\r {k}/{t} [00:01<00:02, 1s/it]" for i, t in n for k in range(i + 1))   # noqa: E731, as in its log
    assert solid.progress(bars((6, 12)))[0] == "Finding the rough form"
    assert solid.progress(bars((12, 12), (1, 20)))[0] == "Building the shape"
    assert solid.progress(bars((12, 12), (20, 20), (12, 12)))[0] == "Making the surface"
    assert solid.progress(bars((12, 12), (20, 20), (12, 12), (12, 12))) == ("Closing the surface", 0.95)
    assert solid.progress(bars((12, 12), (20, 20), (8, 12), (12, 12), (3, 19))) == ("Closing the surface", 0.95)   # the remesh's own bar after them


def test_full_3d_keeps_its_measured_settings():
    """Measured on five figures (LOG.md 2026-12-26): fine detail at 1536 (1280 and 1024 lose raised detail such as the
    robot's eyes), its sampler at 8 steps (12 gave the same shape), the light's sampler at 12 (8 makes it paler)."""
    for names in ({"front": "a.png"}, {"front": "a.png", "left": "b.png", "back": "c.png"}):
        g = solid.graph(names)
        assert g["up"]["inputs"]["target_resolution"] == 1536
        assert (g["s1"]["inputs"]["steps"], g["s2"]["inputs"]["steps"], g["s3"]["inputs"]["steps"], g["s4"]["inputs"]["steps"]) == (12, 20, 8, 12)


def test_the_engine_starts_while_the_relief_before_full_3d_is_made(app, monkeypatch):
    """The page builds a relief first and full 3D after it (allRound); "then" says so, and the engine starts meanwhile."""
    warmed = []
    monkeypatch.setattr(solid, "warm", lambda: warmed.append(1))
    monkeypatch.setattr(solid, "ready_views", lambda: True)
    monkeypatch.setattr(pictures, "subject", lambda img, cut=True: (np.asarray(img.convert("L")) < 128).astype(np.float32))
    monkeypatch.setattr(pictures, "_near", lambda pic, res=0: np.asarray(pic.convert("L"), np.float32))
    sheet = np.full((300, 600, 3), 255, np.uint8)
    for x in (60, 270, 450):
        sheet[30:270, x:x + 90] = 60

    def relief(a, then):
        b = io.BytesIO()
        Image.fromarray(a).save(b, "PNG")
        pid = json.loads(app("POST", "/api/picture", b.getvalue())[1])["id"]
        job = json.loads(app("POST", "/api/shape", json.dumps({"id": pid, "kind": "relief", "then": then}))[1])["job"]
        for _ in range(100):
            if json.loads(app("GET", f"/api/job/{job}")[1])["state"] != "running":
                break
            time.sleep(0.05)
        n = len(warmed)
        warmed.clear()
        return n
    assert relief(sheet, "views") == 1                  # several views found: full 3D follows
    assert relief(sheet[:, :200], "views") == 0         # one view: the page stays with the relief
    assert relief(sheet[:, :200], "solid") == 1         # the Full 3D card was chosen
    assert relief(sheet, None) == 0                     # the Photo relief card: nothing follows


def test_the_engine_starts_early_and_once(tmp_path, monkeypatch):
    """warm() starts the engine without waiting; the build then waits only for what is left of its start."""
    comfy = tmp_path / "ComfyUI"
    for f in solid.NEEDS:
        (comfy / "models" / f).parent.mkdir(parents=True, exist_ok=True)
        (comfy / "models" / f).write_bytes(b"")
    (comfy / ".venv/bin").mkdir(parents=True)
    (comfy / ".venv/bin/python").symlink_to(sys.executable)
    (comfy / "main.py").write_text(      # a stand-in that answers after a second, like the engine after its start
        "import sys, time\nfrom http.server import BaseHTTPRequestHandler, HTTPServer\ntime.sleep(1)\n"
        "class H(BaseHTTPRequestHandler):\n    def do_GET(self):\n        self.send_response(200); self.end_headers(); self.wfile.write(b'{}')\n"
        "    def log_message(self, *a): pass\n"
        "HTTPServer(('127.0.0.1', int(sys.argv[sys.argv.index('--port') + 1])), H).serve_forever()\n")
    monkeypatch.setattr(solid, "COMFY", comfy)
    monkeypatch.setattr(solid, "HOME", tmp_path)
    told = []
    try:
        solid.warm()
        first = solid._proc
        assert first and first.poll() is None
        solid.warm()                                        # already starting: no second engine
        assert solid._proc is first
        solid._start(lambda step, share: told.append(step))
        solid._start(lambda step, share: told.append(step))  # it answers now: nothing to wait for
        assert solid._proc is first and told == ["Starting the 3D engine"]
    finally:
        solid.stop()


def test_linux_can_wake_the_app_and_hand_it_its_open_door(tmp_path):
    """The way of setup.sh --autostart: the first visitor waits at the door until the app is there, and gets the page."""
    with socket.create_server(("127.0.0.1", 0)) as door:
        port = door.getsockname()[1]
        p = subprocess.Popen(["sh", "-c", 'LISTEN_PID=$$ LISTEN_FDS=1 exec "$0" -m atoms.server --no-browser', sys.executable], cwd=server.WEB.parent, env={**os.environ, "ATOMS_HOME": str(tmp_path)},
                             preexec_fn=lambda: os.dup2(door.fileno(), 3), pass_fds=(3,), stdout=subprocess.DEVNULL)      # noqa: PLW1509
        try:
            assert server.running(f"http://127.0.0.1:{port}") and p.poll() is None
        finally:
            p.terminate()
            assert p.wait(10) == 0
