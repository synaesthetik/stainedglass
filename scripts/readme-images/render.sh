#!/usr/bin/env bash
# Re-renders docs/reply.svg and docs/show.svg from a live Claude Code session.
#
# It drives a real `claude` in a pty (capture.py), replays the prompts in steps.py, snapshots the screen with
# pyte, and turns the snapshot into an SVG (render.py). The session uses whichever stainedglass
# CLAUDE_CODE_PLUGIN_DIRS loads, so point that at the checkout you want drawn.
#
# Colours picked in /stainedglass-configure are set aside for the capture so the images show the defaults,
# then put back, even if the capture fails.
#
# Needs: python3 with pyte (PYTHON=/path/to/venv/python to choose one), and a logged-in `claude`.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repo="$(cd "$here/../.." && pwd)"
py="${PYTHON:-python3}"
work="$(mktemp -d)"
"$py" -c 'import pyte' 2>/dev/null || { echo "pyte is missing: $py -m pip install pyte (or set PYTHON)" >&2; exit 1; }

shopt -s nullglob
stores=("$HOME"/.claude/plugins/store/stainedglass_*.json)
restore() {
  for s in "${stores[@]}"; do
    [ -f "$work/$(basename "$s").colours" ] && python3 -I - "$s" "$work/$(basename "$s").colours" <<'EOF'
import json, sys
store, saved = sys.argv[1], sys.argv[2]
d = json.load(open(store)); d['colours'] = json.load(open(saved)); json.dump(d, open(store, 'w'), indent=2)
EOF
  done
  rm -rf "$work"
}
trap restore EXIT
for s in "${stores[@]}"; do
  python3 -I - "$s" "$work/$(basename "$s").colours" <<'EOF'
import json, sys
store, saved = sys.argv[1], sys.argv[2]
d = json.load(open(store))
if 'colours' in d:
    json.dump(d.pop('colours'), open(saved, 'w')); json.dump(d, open(store, 'w'), indent=2)
EOF
done

python3 -I "$here/steps.py" "$work/steps.json"
mkdir -p "$work/shots"
(cd "$repo" && timeout 600 "$py" "$here/capture.py" "$repo" "$work/shots" "$work/steps.json")
"$py" "$here/render.py" "$work/shots/reply.json" '● ┌ Root cause' "Hold until Monday" 0 118 "$repo/docs/reply.svg" 1
"$py" "$here/render.py" "$work/shots/show.json" '^  Rollout · api-gateway v2.14' "needs your yes" 0 118 "$repo/docs/show.svg" 1
