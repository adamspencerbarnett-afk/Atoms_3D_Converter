#!/usr/bin/env bash
# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
# Sets up Atoms 3d Converter. Safe to run again.
#   ./setup.sh            the app and the photo relief (about 5 GB with its models)
#   ./setup.sh --full3d   also full 3D: ComfyUI and Pixal3D in ~/.atoms3d (about 24 GB, an NVIDIA card with 24 GB)
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"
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
