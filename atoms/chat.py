# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""AI Chat: starts the AI program of this computer's user for one message and lets it work the page's own tools, nothing else.

    page --text--> here --starts--> AI program (its command stands in ai.json, docs/AI.md)
    AI program --tool call (MCP over HTTP, /mcp/SECRET)--> here --event--> page, which does it and answers

The tools and the guide for the AI are in skill/. The page keeps everything that is changed; this file only passes messages on.
"""
import json
import secrets
import shutil
import subprocess
import threading
import time
from pathlib import Path

from . import solid

SKILL = Path(__file__).resolve().parent / "skill"
TOOLS = json.loads((SKILL / "tools.json").read_text())
ANSWER, GONE = 180, 45                      # seconds the page may take for one tool call, and may be silent before the AI is stopped
VERSIONS = ("2025-06-18", "2025-03-26", "2024-11-05")


def connected() -> dict | None:
    """The AI this computer's user has chosen: {"name", "command"}, or None."""
    try:
        d = json.loads((solid.HOME / "ai.json").read_text())
        name, command = str(d["name"])[:40], d["command"]
        if isinstance(command, list) and command and all(isinstance(v, str) for v in command) and shutil.which(command[0]):
            return {"name": name, "command": command}
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return None


class Talk:
    """One message and all the AI does about it."""
    def __init__(self, text: str, url: str, work: Path):
        ai = connected()
        if not ai:
            raise ValueError("No AI is connected.")
        self.id, self.secret = secrets.token_hex(8), secrets.token_hex(24)
        self.events, self.answers, self.news = [], {}, threading.Condition()
        self.heard, self.asked, self.stopped, self.over = time.monotonic(), 0, False, False
        self.folder = work / self.id                                         # an empty folder to run in; the server clears such folders
        self.folder.mkdir(parents=True)
        tools = self.folder / "tools.json"
        tools.touch(0o600)
        tools.write_text(json.dumps({"mcpServers": {"crystal": {"type": "http", "url": f"{url}/mcp/{self.secret}"}}}))
        fill = {"{guide}": str(SKILL / "SKILL.md"), "{tools}": str(tools), "{url}": f"{url}/mcp/{self.secret}"}
        command = []
        for part in ai["command"]:
            for k, v in fill.items():
                part = part.replace(k, v)
            command.append(part)
        self.process = subprocess.Popen(command, cwd=self.folder, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, start_new_session=True)
        threading.Thread(target=self.run, args=(text,), daemon=True).start()
        threading.Thread(target=self.watch, daemon=True).start()

    def tell(self, event: dict) -> None:
        with self.news:
            self.events.append(event)
            self.news.notify_all()

    def run(self, text: str) -> None:
        try:
            out, err = self.process.communicate(text)
        except (OSError, ValueError) as e:
            out, err = "", str(e)
        end = {"end": True, "text": out.strip()[-6000:]}
        if self.stopped:
            end = {"end": True, "stopped": True}
        elif self.process.returncode:
            end = {"end": True, "error": (err.strip() or out.strip() or "The AI program stopped.")[-400:]}
        self.over = True
        self.tell(end)
        shutil.rmtree(self.folder, ignore_errors=True)

    def watch(self) -> None:
        while not self.over:
            if time.monotonic() - self.heard > (ANSWER if self.asked else GONE):      # the page was closed or reloaded; in the background it works slowly
                self.stop()
            time.sleep(1)

    def stop(self) -> None:
        self.stopped = True
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(3)
            except subprocess.TimeoutExpired:
                self.process.kill()
        with self.news:
            self.news.notify_all()

    def after(self, n: int) -> list:
        """What happened since event n; waits a while for the next one."""
        with self.news:
            self.heard = time.monotonic()
            self.news.wait_for(lambda: len(self.events) > n, 20)
            self.heard = time.monotonic()
            return self.events[n:]

    def call(self, name: str, given: dict) -> dict:
        """The AI uses a tool: the page does it."""
        n = secrets.token_hex(4)
        with self.news:
            self.asked += 1
        self.tell({"call": n, "tool": name, "args": given})
        with self.news:
            self.news.wait_for(lambda: n in self.answers or self.stopped, ANSWER)
            self.asked -= 1
            return self.answers.pop(n, {"error": "The page did not answer."})

    def answer(self, n: str, d: dict) -> None:
        with self.news:
            self.answers[n], self.heard = d, time.monotonic()
            self.news.notify_all()

    def mcp(self, d: dict) -> dict | None:
        """One MCP message (JSON-RPC). None: nothing to answer."""
        method, given = d.get("method"), d.get("params") if isinstance(d.get("params"), dict) else {}
        if "id" not in d:
            return None
        if method == "initialize":
            asked = given.get("protocolVersion")
            r = {"protocolVersion": asked if asked in VERSIONS else VERSIONS[0], "capabilities": {"tools": {}}, "serverInfo": {"name": "crystal", "version": "1"}}
        elif method == "ping":
            r = {}
        elif method == "tools/list":
            r = {"tools": TOOLS}
        elif method == "tools/call" and given.get("name") in {t["name"] for t in TOOLS}:
            a = self.call(given["name"], given.get("arguments") or {})
            r = {"content": [{"type": "text", "text": str(a.get("error") or a.get("text") or "Done.")}], "isError": bool(a.get("error"))}
            if isinstance(a.get("image"), str):
                r["content"].append({"type": "image", "data": a["image"], "mimeType": "image/jpeg"})
        else:
            return {"jsonrpc": "2.0", "id": d["id"], "error": {"code": -32601, "message": "Not known here."}}
        return {"jsonrpc": "2.0", "id": d["id"], "result": r}


now: Talk | None = None                     # one at a time
_lock = threading.Lock()


def start(text: str, url: str, work: Path) -> str:
    global now
    with _lock:
        if now and not now.over:
            now.stop()
        now = Talk(text, url, work)
        return now.id


def stop() -> None:
    if now and not now.over:
        now.stop()
