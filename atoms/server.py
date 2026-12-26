# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The local server: gives the page its files, runs the picture jobs. Standard library only.

It answers this computer only (127.0.0.1), and only its own page and its own website (SITES), which then works with the app
on the visitor's computer, or a copy of that website on this computer (LOCAL), where everything works: the Host must be ours (no DNS tricks), and every POST needs one of these Origins and an X-Atoms
header, which another website cannot send without permission it will not get.
"""
import argparse
import fcntl
import json
import mimetypes
import os
import re
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit

import numpy as np
from PIL import Image

from . import chat, models, pictures, shelf, solid, views

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
WORK = solid.HOME / "work"
KEEP = 20                                   # pictures kept while the app runs; none are kept after it stops
MAX_PICTURE, MAX_LOOK, MAX_JSON = 60_000_000, 4_000_000, 100_000
ID = re.compile(r"[0-9a-f]{16}")
CSP = ("default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; "
       "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
SITES = {"https://adamspencerbarnett-afk.github.io"}        # websites that may use this app; --site adds one
LOCAL = re.compile(r"http://atoms-3d-converter\.localhost(:\d{1,5})?")      # the website served on this computer: names in .localhost never lead anywhere else
GRACE, LOST, AWAY = 5, 60, 15                         # seconds the app waits after the last tab said goodbye, or just vanished; AWAY: vanished from the website, whose goodbye browsers drop
jobs: dict[str, dict] = {}
gpu = threading.Lock()                      # one heavy job at a time


def pack(head: dict, arrays: dict[str, np.ndarray]) -> bytes:
    """The binary web/engine/shape.js reads: "ATOM", header length, JSON header (padded), then the arrays."""
    kinds = {"f4": "f32", "u4": "u32", "u2": "u16", "u1": "u8"}
    sizes, table = 0, []
    for name, a in arrays.items():
        table.append([name, kinds[a.dtype.str[1:]], sizes, int(a.size)])
        sizes += (a.nbytes + 3) // 4 * 4
    for _ in range(3):                      # offsets include the header, whose length depends on the offsets
        text = json.dumps({**head, "arrays": table}).encode()
        text += b" " * (-len(text) % 4)
        start = 8 + len(text)
        at = 0
        for row, a in zip(table, arrays.values()):
            row[2] = start + at
            at += (a.nbytes + 3) // 4 * 4
    text = json.dumps({**head, "arrays": table}).encode()
    text += b" " * (start - 8 - len(text))
    body = b"".join(a.tobytes() + b"\0" * (-a.nbytes % 4) for a in arrays.values())
    return b"ATOM" + len(text).to_bytes(4, "little") + text + body


def new_picture(data: bytes) -> dict:
    img = pictures.load(data)
    pid = secrets.token_hex(8)
    d = WORK / pid
    d.mkdir(parents=True)
    img.save(d / "picture.png", compress_level=1)
    old = sorted((p for p in WORK.iterdir() if ID.fullmatch(p.name)), key=lambda p: p.stat().st_mtime, reverse=True)
    for p in old[KEEP:]:
        shutil.rmtree(p, ignore_errors=True)
    return {"id": pid, "width": img.width, "height": img.height}


def shape_job(job: dict, pid: str, kind: str, cut: bool, then: str | None = None) -> None:
    """then: what the page builds next, "solid", or "views" = full 3D if the picture shows several views; the 3D engine
    starts meanwhile, so the full 3D job does not wait for its start."""
    def tell(step: str, share: float) -> None:
        job.update(step=step, share=round(share, 3))
    try:
        d = WORK / pid
        file = lambda: d / f"{kind}-{'cut' if cut else 'whole'}-{views.read(d)['version']}.bin"   # noqa: E731
        out = file()
        if not out.exists():
            tell("Waiting for the graphics card" if gpu.locked() else "Finding the subject", 0.02)
            with gpu:
                solid.fresh()
                job["busy"] = True
                if job.get("dropped"):
                    raise solid.SolidError("Stopped.")
                if kind != "relief" or then == "solid":
                    solid.warm()                                    # it starts while the picture is cut out
                tell("Finding the subject" if cut else "Reading the picture", 0.05)
                out = file()                                        # the views this shape is made from
                seen = (views.cut if cut else views.whole)(d, ("front",) if kind == "relief" else views.SIDES)
                if then == "views" and len(views.read(d)["list"]) > 1 and solid.ready_views():
                    solid.warm()                                    # full 3D follows: it starts while the depth is read
                head = {"views": views.public(d)["sides"]}
                if kind == "relief":
                    tell("Reading the depth", 0.45)
                    r = pictures.relief(*seen["front"])
                    tell("Shaping", 0.95)
                    data = pack({"kind": "relief", "grid": pictures.GRID, "box": r["box"], "facts": pictures.facts(r), **head},
                                {"height": (r["height"] * 65535).round().astype("<u2"), "mask": r["mask"].astype("u1"),
                                 "light": (r["light"] * 255).round().astype("u1")})
                else:
                    models.release()
                    s = solid.make(seen, tell)
                    v = s["light"]
                    facts = {"mean": round(float(v.mean()), 3), "spread": round(float(v.std()), 3), "dark": round(float((v < 0.2).mean()), 3)}
                    data = pack({"kind": "solid", "extent": s["extent"], "facts": facts, **head},
                                {"position": s["position"].astype("<f4"), "index": s["index"].astype("<u4"), "light": (v * 255).round().astype("u1"), "thick": (s["thick"] * 65535).round().astype("<u2")})
            part = out.with_suffix(".part")
            part.write_bytes(data)
            part.rename(out)
        job.update(state="done", share=1, shape=f"/api/shape/{pid}/{out.name}")
    except (pictures.PictureError, solid.SolidError) as e:
        job.update(state="failed", error=str(e))
    except Exception as e:                                          # the page must hear about any failure
        print(f"shape job failed: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
        job.update(state="failed", error="Something went wrong while building the shape. The terminal has the details.")


def start_job(pid: str, kind: str, cut: bool, keep: list[str] = (), then: str | None = None) -> str:
    """keep: the other pictures in the crystal. A long job for any other picture, or for this one, is not wanted any more."""
    for k in [k for k, j in jobs.items() if j["state"] != "running" and time.time() - j["at"] > 3600]:
        jobs.pop(k, None)
    for j in jobs.values():
        if j["state"] == "running" and j["kind"] == "solid" and (j["of"] == pid or j["of"] not in keep):
            j["dropped"] = True
            if j.get("busy"):
                solid.drop()
    jid = secrets.token_hex(8)
    jobs[jid] = {"state": "running", "kind": kind, "of": pid, "step": "Starting", "share": 0, "at": time.time()}
    threading.Thread(target=shape_job, args=(jobs[jid], pid, kind, cut, then), daemon=True).start()
    return jid


class Tabs:
    """Counts the browsers with an open tab: each holds one connection. When the last one is gone, the app has nobody left to serve."""
    def __init__(self):
        self.lock, self.open, self.end = threading.Lock(), 0, None      # end: when to stop, if nobody comes back

    def come(self) -> None:
        with self.lock:
            self.open, self.end = self.open + 1, None

    def go(self, wait: float) -> None:
        with self.lock:
            self.open -= 1
            if self.open == 0 and self.end is None:                     # a crash, or a goodbye that is still on its way
                self.end = time.monotonic() + wait

    def bye(self) -> None:
        """A tab says it is closing (a reload does too, and is back within the grace time)."""
        with self.lock:
            if self.open <= 1:
                self.end = time.monotonic() + GRACE

    def over(self) -> bool:
        with self.lock:
            return self.end is not None and self.open == 0 and time.monotonic() > self.end


tabs = Tabs()


class Refused(Exception):
    def __init__(self, code: int, text: str):
        super().__init__(text)
        self.code = code


class Handler(BaseHTTPRequestHandler):
    server_version, sys_version, protocol_version = "Atoms3d", "", "HTTP/1.1"
    timeout = 60

    def log_message(self, *a):                                      # quiet: errors are printed where they happen
        pass

    def send(self, body, kind="application/json", code=200, keep=False):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code)
        for k, v in {"Content-Type": kind, "Content-Length": str(len(data)), "Cache-Control": "private, max-age=3600" if keep else "no-store",
                     "Content-Security-Policy": CSP, "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
                     "Cross-Origin-Resource-Policy": "same-origin"}.items():
            self.send_header(k, v)
        self.allow()
        if code >= 400:                                             # the body may be unread: do not reuse the connection
            self.send_header("Connection", "close")
            self.close_connection = True
        self.end_headers()
        self.wfile.write(data)

    def allow(self) -> None:
        """Lets our own website, and no other, read the answer."""
        self.send_header("Vary", "Origin")
        if self.site() and self.path.startswith("/api/"):
            self.send_header("Access-Control-Allow-Origin", self.headers["Origin"])

    def site(self) -> str:
        """The website this request comes from, if it is one that may use the app."""
        origin = self.headers.get("Origin") or ""
        return origin if origin in SITES or LOCAL.fullmatch(origin) else ""

    def here(self) -> bool:
        """Is it a page from this computer, not the public website?"""
        return not self.site() or bool(LOCAL.fullmatch(self.site()))

    def ours(self) -> set[str]:
        port = self.server.server_address[1]
        return {f"127.0.0.1:{port}", f"localhost:{port}"}

    def guard(self, post: bool) -> None:
        ours = self.ours()
        if self.headers.get("Host") not in ours:
            raise Refused(403, "Open the app at its own address.")
        if self.path.startswith("/mcp/"):                           # the AI program that the app started; a web page always sends an Origin
            if not post or self.headers.get("Origin") or not chat.now or not secrets.compare_digest(self.path[5:].encode(), chat.now.secret.encode()):
                raise Refused(403, "Only the AI that this app started can do this.")
            return
        if self.path.startswith(("/api/chat", "/api/models")) and not self.here():
            raise Refused(403, "This works on this computer's own page only.")
        marked = self.headers.get("X-Atoms") == "1" or self.path == "/api/bye"      # a closing tab cannot send the mark
        if post and (not (self.site() or self.headers.get("Origin") in {"http://" + h for h in ours}) or not marked):
            raise Refused(403, "Only the app's own page can do this.")

    def body(self, limit: int) -> bytes:
        try:
            n = int(self.headers.get("Content-Length", ""))
        except ValueError:
            raise Refused(411, "The request has no length.") from None
        if not 0 < n <= limit:
            raise Refused(413, f"This file is too large. The limit is {limit // 1_000_000} MB.")
        return self.rfile.read(n)

    def json_body(self, limit: int = MAX_JSON) -> dict:
        try:
            d = json.loads(self.body(limit))
        except ValueError:
            d = None
        if not isinstance(d, dict):
            raise Refused(400, "The request could not be read.")
        return d

    def picture_id(self, v) -> str:
        if not isinstance(v, str) or not ID.fullmatch(v) or not (WORK / v / "picture.png").exists():
            raise Refused(404, "This picture is no longer here. Add it again.")
        return v

    def talk(self, tid: str) -> chat.Talk:
        if not chat.now or chat.now.id != tid:
            raise Refused(404, "This conversation is over.")
        return chat.now

    def answer(self, post: bool) -> None:
        try:
            self.guard(post)
            path = unquote(urlsplit(self.path).path)
            (self.post if post else self.get)(path)
        except Refused as e:
            self.send({"error": str(e)}, code=e.code)
        except (pictures.PictureError, shelf.ShelfError) as e:
            self.send({"error": str(e)}, code=422)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except Exception as e:                                      # the page shows a line instead of hanging
            print(f"{self.path}: {type(e).__name__}: {e}", file=sys.stderr, flush=True)
            self.send({"error": "Something went wrong. The terminal has the details."}, code=500)

    def handle(self):
        try:
            super().handle()
        except ConnectionError:                                     # a tab that closed in the middle of something
            pass

    def do_GET(self):
        self.answer(False)

    def do_POST(self):
        self.answer(True)

    def do_OPTIONS(self):
        """The browser asks first whether our website may send a picture here."""
        good = self.headers.get("Host") in self.ours() and self.site() and self.path.startswith("/api/")
        self.send_response(204 if good else 403)
        self.allow()
        if good:
            for k, v in {"Methods": "GET, POST", "Headers": "X-Atoms, Content-Type", "Private-Network": "true"}.items():
                self.send_header("Access-Control-Allow-" + k, v)
            self.send_header("Access-Control-Max-Age", "600")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def hold(self) -> None:
        """One open tab: an event stream that says nothing and ends when the tab does."""
        self.send_response(200)
        self.send_header("Content-Type", "text/event-stream")
        self.send_header("Cache-Control", "no-store")
        self.allow()
        self.end_headers()
        self.close_connection = True
        tabs.come()
        try:
            self.connection.settimeout(None)
            self.wfile.write(b": open\n\n")
            self.connection.recv(1)                                 # the page never sends more: this returns when it leaves
        except OSError:
            pass
        finally:
            tabs.go(AWAY if self.site() else LOST)

    def go(self, to: str) -> None:
        self.send_response(302)
        self.send_header("Location", to)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def file(self, path: str) -> Path:
        """The converter is at the root. The home page is at /home, with the website's folders beside it: home/, models/ and web/."""
        if path == "/home":
            return ROOT / "index.html"
        first, _, rest = path.lstrip("/").partition("/")
        folder = {"web": WEB, "home": ROOT / "home", "models": shelf.MODELS}.get(first) if rest else None
        folder, rest = (folder, rest) if folder else (WEB, "index.html" if path == "/" else path.lstrip("/"))
        f = (folder / rest).resolve()
        if not f.is_relative_to(folder) or not f.is_file():
            raise Refused(404, "Not found.")
        return f

    def get(self, path: str) -> None:
        if path == "/api/tab":
            return self.hold()
        if path == "/api/status":
            return self.send({"solid": solid.ready(), "views": solid.ready_views(), "chat": (chat.connected() or {}).get("name", ""), "owner": self.here() and shelf.owner()})
        if m := re.fullmatch(r"/api/chat/([0-9a-f]{16})/(\d{1,5})", path):    # what the AI did since event n
            return self.send({"events": self.talk(m[1]).after(int(m[2]))})
        if m := re.fullmatch(r"/api/job/([0-9a-f]{16})", path):
            job = jobs.get(m[1])
            if not job:
                raise Refused(404, "This job is no longer known.")
            return self.send(job)
        if m := re.fullmatch(r"/api/shape/([0-9a-f]{16})/((?:relief|solid)-(?:cut|whole)-\d+\.bin)", path):
            f = WORK / m[1] / m[2]
            if not f.exists():
                raise Refused(404, "This shape is no longer here.")
            return self.send(f.read_bytes(), "application/octet-stream")
        if m := re.fullmatch(r"/api/view/([0-9a-f]{16})/(\d)", path):
            return self.send(views.small(WORK / self.picture_id(m[1]), int(m[2])), "image/jpeg")
        if path in ("/web/", "/web/index.html"):                             # the home page's way to the converter, which has its own address here
            return self.go("/")
        f = self.file(path)
        kind = {".js": "text/javascript", ".woff2": "font/woff2", ".webp": "image/webp"}.get(f.suffix) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self.send(f.read_bytes(), kind + ("; charset=utf-8" if kind.startswith("text/") else ""), keep="vendor" in f.parts)

    def post(self, path: str) -> None:
        if path == "/api/bye":
            self.body(MAX_JSON)
            tabs.bye()
            return self.send({})
        if path == "/api/picture":
            return self.send(new_picture(self.body(MAX_PICTURE)))
        if m := re.fullmatch(r"/api/view/([0-9a-f]{16})", path):            # one more side of the same subject
            return self.send(views.add(WORK / self.picture_id(m[1]), pictures.load(self.body(MAX_PICTURE))))
        if path == "/api/side":                                              # which side a view shows
            d = self.json_body()
            at = d.get("at")
            return self.send(views.assign(WORK / self.picture_id(d.get("id")), at if type(at) is int else -1, str(d.get("side"))))
        if path == "/api/shape":
            d = self.json_body()
            kind = d.get("kind")
            if kind not in ("relief", "solid"):
                raise Refused(400, "Unknown kind of shape.")
            keep, then = d.get("keep"), d.get("then")
            return self.send({"job": start_job(self.picture_id(d.get("id")), kind, bool(d.get("cut", True)), keep if isinstance(keep, list) else (),
                                               then if then in ("solid", "views") else None)})
        if path in ("/api/models/add", "/api/models/remove"):                # the free models of the home page
            if not shelf.owner():
                raise Refused(403, "Only the owner of the website can change its free models.")
            return self.send(shelf.add(self.json_body(shelf.MAX_BODY)) if path.endswith("add") else shelf.remove(self.json_body().get("id")))
        if path.startswith("/mcp/"):
            r = chat.now.mcp(self.json_body())
            return self.send(r) if r else self.send(b"", code=202)
        if path == "/api/chat":
            text = self.json_body().get("text")
            if not isinstance(text, str) or not text.strip():
                raise Refused(400, "There is nothing to say yet.")
            if not chat.connected():
                raise Refused(409, "No AI is connected yet. docs/AI.md in the app's folder says how.")
            return self.send({"id": chat.start(text, f"http://127.0.0.1:{self.server.server_address[1]}", WORK)})
        if m := re.fullmatch(r"/api/chat/([0-9a-f]{16})/(stop|[0-9a-f]{8})", path):
            talk, d = self.talk(m[1]), self.json_body(MAX_LOOK)
            if m[2] == "stop":
                talk.stop()
            else:
                talk.answer(m[2], d)
            return self.send({})
        raise Refused(404, "Not found.")


def tidy(lock) -> None:
    """Forget the pictures, unless another copy of the app (another --port) is still using the folder."""
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        forget()
    except BlockingIOError:
        pass
    fcntl.flock(lock, fcntl.LOCK_SH)


def forget() -> None:
    """Delete the pictures and shapes this app made (its own work folder, only folders it named itself)."""
    for p in WORK.iterdir() if WORK.is_dir() else []:
        if ID.fullmatch(p.name):
            shutil.rmtree(p, ignore_errors=True)
    solid.forget()


def running(url: str) -> bool:
    """Is it this app that already holds the port?"""
    try:
        with urllib.request.urlopen(url, timeout=20) as r:               # it may have to wake up first (woken)
            return b"<title>Atoms 3d Converter</title>" in r.read(4000)
    except (OSError, ValueError):
        return False


def woken() -> ThreadingHTTPServer | None:
    """Started by Linux because somebody asked at the app's address (setup.sh --autostart): the open door is handed over."""
    if os.environ.get("LISTEN_PID") != str(os.getpid()) or os.environ.get("LISTEN_FDS") != "1":
        return None
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler, bind_and_activate=False)
    server.socket.close()
    server.socket = socket.socket(fileno=3)
    server.server_address = server.socket.getsockname()
    server.server_name, server.server_port = server.server_address
    return server


def show(url: str) -> None:
    """Opens the page. What the browser prints while it starts is not about this app, so it stays out of this window."""
    subprocess.Popen([sys.executable, "-m", "webbrowser", url], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)


def main() -> None:
    ap = argparse.ArgumentParser(description="Atoms 3d Converter: a picture to laser dots for crystal")
    ap.add_argument("--port", type=int, default=8353)
    ap.add_argument("--no-browser", action="store_true")
    ap.add_argument("--stay", action="store_true", help="keep running after the last tab is closed")
    ap.add_argument("--site", metavar="URL", help="your own copy of the website that may use this app, such as https://name.github.io")
    a = ap.parse_args()
    if a.site:
        u = urlsplit(a.site)
        if u.scheme not in ("http", "https") or not u.netloc:
            sys.exit("--site needs a full address, such as https://name.github.io")
        SITES.add(f"{u.scheme}://{u.netloc}".lower())
    try:
        by_itself = woken()
        server = by_itself or ThreadingHTTPServer(("127.0.0.1", a.port), Handler)
    except OSError:
        url = f"http://127.0.0.1:{a.port}"
        if not running(url):
            sys.exit(f"Another program uses port {a.port}. Choose another with --port.")
        print(f"Atoms 3d Converter is already running: {url}", flush=True)      # started twice: show the open one
        if not a.no_browser:
            show(url)
        return
    server.daemon_threads = True
    WORK.mkdir(parents=True, exist_ok=True)
    lock = open(WORK / ".lock", "w")                                 # noqa: SIM115 (held while the app runs)
    tidy(lock)                                                      # left over from a crash
    url = f"http://127.0.0.1:{server.server_address[1]}"
    print(f"Atoms 3d Converter: {url}   (it stops when you close its last tab, or this window)", flush=True)
    if by_itself:
        tabs.end = time.monotonic() + LOST                          # in case no page follows
    elif not a.no_browser:
        show(url)
    def leave(*_):                          # a closed terminal or a shutdown: tidy up like Ctrl+C
        raise KeyboardInterrupt
    for name in ("SIGTERM", "SIGHUP"):
        if hasattr(signal, name):
            signal.signal(getattr(signal, name), leave)
    def watch():
        while not tabs.over():
            time.sleep(0.5)
        print("The last tab was closed. Goodbye.", flush=True)
        server.shutdown()
    if not a.stay:
        threading.Thread(target=watch, daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        chat.stop()
        solid.stop()
        models.stop()
        tidy(lock)


if __name__ == "__main__":
    main()
