#!/usr/bin/env bash
# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
# Sets up Atoms 3d Converter. Safe to run again.
#   ./setup.sh            the app and the photo relief (about 5 GB with its models)
#   ./setup.sh --autostart     the app starts by itself when its page or the website asks for it, and stops after the last tab; --no-autostart ends that
#   ./setup.sh --full3d   also full 3D: ComfyUI and Pixal3D in ~/.atoms3d (about 24 GB, an NVIDIA card with 24 GB)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

# Starts by itself: Linux (systemd) keeps the address open and starts the app with the first request. Only for this user, no password
units="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"; unit=atoms-3d-converter
if [ "${1:-}" = "--autostart" ]; then
  [ -x .venv/bin/python ] || { echo "Run ./setup.sh first."; exit 1; }
  mkdir -p "$units"
  old="$(cat "$units/$unit".{socket,service} 2>/dev/null || true)"
  printf '%s\n' "[Unit]" "Description=Atoms 3d Converter: its address" "" "[Socket]" "ListenStream=127.0.0.1:8353" "" "[Install]" "WantedBy=sockets.target" > "$units/$unit.socket"
  printf '%s\n' "[Unit]" "Description=Atoms 3d Converter" "StartLimitIntervalSec=0" "" "[Service]" "ExecStart=\"$PWD/run.sh\" --no-browser" "TimeoutStopSec=20" > "$units/$unit.service"
  [ -z "$old" ] || [ "$old" = "$(cat "$units/$unit".{socket,service})" ] || systemctl --user daemon-reload
  systemctl --user --no-reload enable "$unit.socket"
  systemctl --user start "$unit.socket" || { echo "Close Atoms 3d Converter first, then run this again."; exit 1; }
  echo "Done. The app now starts by itself when its page or the website needs it."
  exit
elif [ "${1:-}" = "--no-autostart" ]; then
  systemctl --user disable --now "$unit.socket" || true
  systemctl --user stop "$unit.service" || true
  rm -f "$units/$unit.socket" "$units/$unit.service"
  echo "Done. Start the app yourself from now on."
  exit
fi
command -v uv >/dev/null || { echo "This needs uv: https://docs.astral.sh/uv/getting-started/installation/"; exit 1; }
export UV_HTTP_TIMEOUT=500 HF_HUB_DISABLE_TELEMETRY=1

# Python and its libraries, in the project's own .venv
[ -x .venv/bin/python ] || uv venv -q --python 3.12 .venv
if command -v nvidia-smi >/dev/null; then ort="onnxruntime-gpu[cuda,cudnn]==1.32.0"; else ort="onnxruntime==1.32.0"; fi
uv pip install -q --python .venv/bin/python "$ort" numpy==2.5.5 pillow==13.0.0 huggingface_hub==2.8.0 pytest

# The models that cut out the subject and read its depth
echo "Fetching the picture models (once)..."
.venv/bin/python - <<'PY'
from huggingface_hub import hf_hub_download
from atoms import pictures
pictures._fetch_cut()
hf_hub_download(pictures.DEPTH[0], pictures.DEPTH[1], revision=pictures.DEPTH[2])
PY

# Optional: the separate 3D engine and its model
if [ "${1:-}" = "--full3d" ]; then
  home="${ATOMS_HOME:-$HOME/.atoms3d}"; mkdir -p "$home"
  [ -d "$home/ComfyUI" ] || git clone -q --depth 1 --branch v0.50.0 https://github.com/Comfy-Org/ComfyUI.git "$home/ComfyUI"
  [ -x "$home/ComfyUI/.venv/bin/python" ] || uv venv -q --python 3.12 "$home/ComfyUI/.venv"
  echo "Installing the 3D engine..."
  uv pip install -q --python "$home/ComfyUI/.venv/bin/python" torch torchvision torchaudio --index-url https://download.pytorch.org/whl/cu130 --extra-index-url https://pypi.org/simple
  uv pip install -q --python "$home/ComfyUI/.venv/bin/python" -r "$home/ComfyUI/requirements.txt"
  echo "Fetching the 3D model (about 15 GB, once)..."
  .venv/bin/python - <<'PY'
from huggingface_hub import hf_hub_download
from atoms import solid
for f in [*solid.NEEDS, solid.MANY]:
    hf_hub_download("Comfy-Org/Pixal3D", f, revision="18e1dedea2294d98e81a74897e6e760fb268ac07", local_dir=solid.COMFY / "models")
PY
fi
echo "Ready. Start it with ./run.sh"
