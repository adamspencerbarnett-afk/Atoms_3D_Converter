# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""AI Chat: the way from the page to an AI program and back, with a small program in the place of the AI."""
import http.client
import json
import sys
import textwrap
import threading
import time

import pytest

from atoms import chat, solid
from test_server import app  # noqa: F401  (the running server)

FAKE = textwrap.dedent('''
    import json, sys, time, urllib.request
    url, wish = sys.argv[1], sys.stdin.read()
    def ask(method, **params):
        r = urllib.request.Request(url, json.dumps({"jsonrpc": "2.0", "id": 1, "method": method, "params": params}).encode(), {"Content-Type": "application/json"})
        return json.load(urllib.request.urlopen(r))["result"]
    assert ask("initialize", protocolVersion="2025-06-18")["capabilities"] == {"tools": {}}
    names = [t["name"] for t in ask("tools/list")["tools"]]
    if "wait" in wish: time.sleep(60)
    if "fail" in wish: sys.exit("no more credit")
    got = ask("tools/call", name="retouch", arguments={"note": "Brighter eyes", "light": 0.3})["content"]
    print("Heard:", wish, "| tools:", *names, "| got:", got[0]["text"], got[1]["mimeType"])
''')


@pytest.fixture()
def ai(app, tmp_path):  # noqa: F811
    home = tmp_path / "home"
    home.mkdir()
    (tmp_path / "fake.py").write_text(FAKE)
    (home / "ai.json").write_text(json.dumps({"name": "Fake AI", "command": [sys.executable, str(tmp_path / "fake.py"), "{url}"]}))
    yield app
    chat.stop()


def post(app, path, d, **h):  # noqa: F811
    code, body, _ = app("POST", path, json.dumps(d), **h)
    return code, json.loads(body or b"{}")


def events(app, talk, n):  # noqa: F811
    return json.loads(app("GET", f"/api/chat/{talk}/{n}")[1])["events"]


def test_the_ai_works_the_tools_of_the_page_and_answers(ai, tmp_path):
    assert json.loads(ai("GET", "/api/status")[1])["chat"] == "Fake AI"
    talk = post(ai, "/api/chat", {"text": "brighter eyes, größer"})[1]["id"]
    e = events(ai, talk, 0)[0]
    assert (e["tool"], e["args"]) == ("retouch", {"note": "Brighter eyes", "light": 0.3})
    assert post(ai, f"/api/chat/{talk}/{e['call']}", {"text": "Done and safe.", "image": "AAAA"})[0] == 200
    end = events(ai, talk, 1)[0]
    assert end["end"] and end["text"] == "Heard: brighter eyes, größer | tools: look view retouch draw_line settings add copy bend cut ask_for_picture undo | got: Done and safe. image/jpeg"
    for _ in range(40):
        if not (tmp_path / talk).exists():
            break
        time.sleep(0.05)
    assert not (tmp_path / talk).exists()                                   # nothing of it stays


def test_an_ai_that_fails_says_why_and_one_that_is_stopped_ends(ai):
    talk = post(ai, "/api/chat", {"text": "fail"})[1]["id"]
    assert events(ai, talk, 0)[0]["error"] == "no more credit"
    talk = post(ai, "/api/chat", {"text": "wait"})[1]["id"]
    process = chat.now.process
    assert post(ai, f"/api/chat/{talk}/stop", {})[0] == 200
    assert events(ai, talk, 0)[0]["stopped"] and process.poll() is not None


def test_a_page_that_is_gone_stops_the_ai(ai, monkeypatch):
    monkeypatch.setattr(chat, "GONE", 0.2)
    post(ai, "/api/chat", {"text": "wait"})
    assert chat.now.process.wait(8) is not None


def test_a_page_in_the_background_may_take_its_time_for_a_tool(ai, monkeypatch):
    talk = post(ai, "/api/chat", {"text": "hi"})[1]["id"]
    e = events(ai, talk, 0)[0]
    monkeypatch.setattr(chat, "GONE", 1.2)
    time.sleep(2.5)
    post(ai, f"/api/chat/{talk}/{e['call']}", {"text": "Late.", "image": "AAAA"})
    assert "got: Late." in events(ai, talk, 1)[0]["text"]


def test_only_the_started_ai_gets_to_the_tools_and_only_the_page_to_the_chat(ai):
    hello, site = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "ping"}), "https://adamspencerbarnett-afk.github.io"
    assert ai("POST", "/mcp/" + "0" * 48, hello, Origin=None)[0] == 403
    talk = post(ai, "/api/chat", {"text": "wait"})[1]["id"]
    door = "/mcp/" + chat.now.secret
    assert ai("POST", door, hello, Origin=None, X_Atoms=None)[0] == 200
    assert ai("POST", door, hello)[0] == 403                                # a web page always says where it comes from
    assert ai("POST", door, hello, Origin=None, Host="evil.example")[0] == 403
    assert ai("GET", door)[0] == 403
    assert post(ai, "/api/chat", {"text": "hi"}, Origin="http://evil.example")[0] == 403
    assert post(ai, "/api/chat", {"text": "hi"}, Origin=site)[0] == 403
    assert ai("GET", f"/api/chat/{talk}/0", Origin=site)[0] == 403
    assert ai("GET", "/api/chat/" + "0" * 16 + "/0")[0] == 404


def test_a_copy_of_the_website_on_this_computer_may_chat_and_no_other_name(ai):
    here = "http://atoms-3d-converter.localhost:8400"
    code, _, r = ai("OPTIONS", "/api/chat", Origin=here)
    assert code == 204 and r.getheader("Access-Control-Allow-Origin") == here
    assert post(ai, "/api/chat", {"text": "wait"}, Origin=here)[0] == 200
    for other in ("http://other.localhost:8400", "https://atoms-3d-converter.localhost.evil.example", "http://atoms-3d-converter.localhost:8400.evil.example", "http://atoms-3d-converter.localhost@evil.example", "http://xatoms-3d-converter.localhost"):
        assert post(ai, "/api/chat", {"text": "hi"}, Origin=other)[0] == 403, other


def test_messages_that_are_not_for_us_get_a_plain_answer(ai):
    post(ai, "/api/chat", {"text": "wait"})
    say = lambda d: chat.now.mcp({"jsonrpc": "2.0", **d})  # noqa: E731
    assert say({"method": "notifications/initialized"}) is None
    assert say({"id": 1, "method": "resources/list"})["error"]["code"] == -32601
    assert say({"id": 1, "method": "tools/call", "params": {"name": "delete_everything"}})["error"]["code"] == -32601
    assert say({"id": 1, "method": "initialize", "params": {"protocolVersion": "1999"}})["result"]["protocolVersion"] == chat.VERSIONS[0]


def test_without_an_ai_the_page_is_told(app, tmp_path):  # noqa: F811
    assert json.loads(app("GET", "/api/status")[1])["chat"] == ""
    assert post(app, "/api/chat", {"text": "hi"})[0] == 409
    (tmp_path / "home").mkdir()
    for bad in ("{", "[]", '{"name": "x", "command": "rm -rf"}', '{"name": "x", "command": ["no-such-program-here"]}'):
        (tmp_path / "home" / "ai.json").write_text(bad)
        assert chat.connected() is None


def test_every_tool_is_described_for_the_ai_and_done_by_the_page():
    page, guide = (chat.SKILL.parents[1] / "web/chat.js").read_text(), (chat.SKILL / "SKILL.md").read_text()
    assert [t["name"] for t in chat.TOOLS] == ["look", "view", "retouch", "draw_line", "settings", "add", "copy", "bend", "cut", "ask_for_picture", "undo"]
    for t in chat.TOOLS:
        s = t["inputSchema"]
        assert t["description"] and s["additionalProperties"] is False and "note" in s["required"] and set(s["required"]) <= set(s["properties"]), t["name"]
        assert f"`{t['name']}`" in guide and t["name"] in page, t["name"]
    assert "Decline at once" in guide                                       # whole objects come from a picture, not from the AI's hand
