#!/usr/bin/env bash
# Atoms 3d Converter | Developer: Adam S. Barnett | MIT License
# Starts Atoms 3d Converter and opens it in the browser. Options: --port N, --no-browser, --stay (keep running after the last tab is closed), --site URL (your own copy of the website)
set -e
cd "$(dirname "$(readlink -f "$0")")"
[ -x .venv/bin/python ] || ./setup.sh
exec .venv/bin/python -m atoms.server "$@"
