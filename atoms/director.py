# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
"""The director: a language model that looks at the picture and proposes settings. Two providers, one contract:

    ask(provider, moment, pictures, context) -> {"reply": str, "settings": {...}, "provider": str, "note": str}

`local` is any OpenAI-style model server on this computer; `builtin` is a few rules, always there, also when the model
fails. Whatever a model says goes through clean(): known names, allowed ranges, nothing else.
"""
import base64
import json
import re
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

GUIDE = Path(__file__).resolve().parent.parent / "director" / "GUIDE.md"
NUMBERS = {"size": (15, 145), "depth": (0.08, 2), "width": (0.5, 2), "brightness": (-1, 1), "contrast": (-2, 2), "sculpt": (0, 2),
           "light_x": (-1, 1), "light_y": (-1, 1)}
CHOICES = {"detail": ("light", "standard", "fine"), "kind": ("relief", "solid")}
SCHEMA = {
    "type": "object", "additionalProperties": False, "required": ["reply", "settings"],
    "properties": {
        "reply": {"type": "string"},
        "settings": {"type": "object", "additionalProperties": False, "properties": {
            **{k: {"type": "number", "minimum": a, "maximum": b} for k, (a, b) in NUMBERS.items()},
            **{k: {"type": "string", "enum": list(v)} for k, v in CHOICES.items()},
            "block": {"type": "string", "description": "auto, or WxHxD in mm"}}},
    },
}
LOCAL_PORTS = {"Ollama": 11434, "LM Studio": 1234, "llama.cpp": 8080}


class DirectorError(RuntimeError):
    """The chosen model could not answer; the text is shown to the user."""


def clean(answer: dict) -> dict:
    """Only known settings, inside their ranges."""
    raw = answer.get("settings") if isinstance(answer.get("settings"), dict) else {}
    out = {}
    for k, (a, b) in NUMBERS.items():
        v = raw.get(k)
        if isinstance(v, (int, float)) and not isinstance(v, bool) and v == v:
            out[k] = round(min(b, max(a, float(v))), 3)
    for k, allowed in CHOICES.items():
        if raw.get(k) in allowed:
            out[k] = raw[k]
    block = str(raw.get("block") or "").lower().replace(" ", "").replace("×", "x")
    if block == "auto":
        out["block"] = "auto"
    elif re.fullmatch(r"\d{2,3}x\d{2,3}x\d{2,3}", block):
        size = [int(v) for v in block.split("x")]
        if all(20 <= v <= 300 for v in size):
            out["block"] = size
    return {"reply": str(answer.get("reply") or "").strip()[:600], "settings": out}


def prompt(moment: str, context: dict) -> str:
    keep = {k: context[k] for k in ("settings", "facts", "max_size", "block") if k in context}
    text = f"Moment: {moment}\nNow: {json.dumps(keep)}"
    if moment == "review":
        text += "\nThe first picture is the original. The second is the crystal as it looks now, from the front."
    if moment == "chat":
        for turn in (context.get("history") or [])[-6:]:
            text += f"\n{'User' if turn.get('who') == 'user' else 'You'} said earlier: {str(turn.get('text'))[:400]}"
        text += f"\nThe user says: {str(context.get('message') or '')[:1000]}"
    return text


# ------------------------------------------------------------------------------------------------ providers
def local_base(url: str) -> str:
    """Only servers on this computer: the page promises that pictures stay here."""
    u = urlsplit(url if "://" in url else "http://" + url)
    if u.scheme != "http" or u.hostname not in ("127.0.0.1", "localhost", "::1"):
        raise DirectorError("A local model must run on this computer (an address like http://127.0.0.1:11434).")
    return f"http://{'[::1]' if u.hostname == '::1' else u.hostname}:{u.port or 80}"


def _json(url: str, body: dict | None = None, timeout: float = 2) -> dict:
    req = urllib.request.Request(url, None if body is None else json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read(8_000_000))


def find_local() -> list[dict]:
    """Local model servers that answer now, with their models."""
    found = []
    for name, port in LOCAL_PORTS.items():
        try:
            models = [m["id"] for m in _json(f"http://127.0.0.1:{port}/v1/models", timeout=0.4).get("data", [])
                      if m.get("id") and not re.search(r"[:-]cloud$", m["id"])]        # Ollama's cloud models would send the picture away
        except (OSError, ValueError, AttributeError, TypeError, KeyError):
            continue
        if models:
            found.append({"name": name, "url": f"http://127.0.0.1:{port}", "models": models[:40]})
    return found


def ask_local(moment: str, pictures: list[bytes], context: dict, url: str, model: str) -> dict:
    content = [{"type": "text", "text": prompt(moment, context)}] + [
        {"type": "image_url", "image_url": {"url": "data:image/jpeg;base64," + base64.b64encode(p).decode()}} for p in pictures]
    body = {"model": model, "temperature": 0.2, "max_tokens": 700,
            "messages": [{"role": "system", "content": GUIDE.read_text(encoding="utf-8") + "\nAnswer only with JSON of this schema:\n" + json.dumps(SCHEMA)},
                         {"role": "user", "content": content}],
            "response_format": {"type": "json_schema", "json_schema": {"name": "direction", "strict": True, "schema": SCHEMA}}}
    try:
        text = _json(local_base(url) + "/v1/chat/completions", body, timeout=180)["choices"][0]["message"]["content"]
        found = re.search(r"\{.*\}", text, re.S)                  # some models wrap it in a code block
        return json.loads(found.group(0))
    except (OSError, ValueError, KeyError, IndexError, TypeError, AttributeError) as e:
        raise DirectorError("The local model did not give a usable answer. It must be running and able to read pictures.") from e


def ask_builtin(moment: str, context: dict) -> dict:
    now = context.get("settings") if isinstance(context.get("settings"), dict) else {}
    if moment == "start":
        f = context.get("facts") if isinstance(context.get("facts"), dict) else {}
        mean = f["mean"] if isinstance(f.get("mean"), (int, float)) else 0.5
        depth = f["depth"] if isinstance(f.get("depth"), (int, float)) else 0.38
        return {"reply": "Settings chosen from the light in your picture.",
                "settings": {"brightness": max(-0.35, min(0.4, (0.5 - mean) * 0.9)), "contrast": 1.0, "sculpt": 1.0,
                             "light_x": -0.4, "light_y": 0.5, "depth": depth}}
    if moment == "chat":
        said, out = str(context.get("message") or "").lower(), {}
        unsure = re.search(r"\b(not|don'?t|never|without|keep|but|no)\b", said)     # rules cannot follow a sentence with a twist
        near = lambda k, d: (now[k] if isinstance(now.get(k), (int, float)) else 0) + d   # noqa: E731
        if unsure:
            pass
        elif m := re.search(r"(\d{2,3})\s*[x×]\s*(\d{2,3})\s*[x×]\s*(\d{2,3})", said):
            out["block"] = "x".join(m.groups())
        elif m := re.search(r"(\d{2,3})\s*(mm|millim)", said):
            out["size"] = float(m[1])
        for words, key, step in ((("brighter", "lighter", "brighten"), "brightness", 0.15), (("darker", "dimmer", "darken"), "brightness", -0.15),
                                 (("more contrast", "sharper", "crisper"), "contrast", 0.3), (("less contrast", "softer"), "contrast", -0.3),
                                 (("deeper", "more depth", "more 3d"), "depth", 0.08), (("flatter", "less depth"), "depth", -0.08),
                                 (("wider",), "width", 0.1), (("narrower", "slimmer"), "width", -0.1),
                                 (("bigger", "larger"), "size", 10), (("smaller",), "size", -10)):
            if not unsure and any(re.search(rf"\b{w}\b", said) for w in words):
                out[key] = near(key, step)
        names = " and ".join({"block": "crystal"}.get(k, k) for k in out)
        return {"reply": f"Changed {names} for the whole picture." if out else "I only know these words: brighter, darker, sharper, softer, "
                "deeper, flatter, wider, narrower, bigger, smaller, or a size like 80 mm.", "settings": out}
    return {"reply": "", "settings": {}}


def ask(provider: str, moment: str, pictures: list[bytes], context: dict, local: dict | None = None) -> dict:
    """Never fails: when the chosen model cannot answer, the built-in rules do, and `note` says why."""
    note = ""
    try:
        if provider == "local":
            return {**clean(ask_local(moment, pictures, context, (local or {}).get("url", ""), (local or {}).get("model", ""))), "provider": "local", "note": ""}
    except DirectorError as e:
        note = str(e)
    return {**clean(ask_builtin(moment, context)), "provider": "builtin", "note": note}
