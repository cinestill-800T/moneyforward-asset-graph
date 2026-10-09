#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd -- "$SCRIPT_DIR/.."

CONFIGURATION="${1:-debug}"
PACKAGE_NAME="moneyforward-asset-graph"

case "$CONFIGURATION" in
  debug|release) ;;
  *)
    echo "Usage: $0 [debug|release]" >&2
    exit 1
    ;;
esac

# Validate before replacing an earlier build. Manifest is the version source.
python3 - <<'PY'
import json
import pathlib
import re
manifest = json.loads(pathlib.Path('manifest.json').read_text())
assert re.fullmatch(r'\d+(?:\.\d+){0,3}', manifest['version']), 'Invalid extension version'
files = list(manifest.get('icons', {}).values())
for entry in manifest.get('content_scripts', []):
    files.extend(entry.get('js', []))
    files.extend(entry.get('css', []))
for name in files:
    assert pathlib.Path(name).is_file(), f'Missing manifest asset: {name}'
print(f"Building extension v{manifest['version']}")
PY

OUT_DIR="$CONFIGURATION/$PACKAGE_NAME"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"

cp manifest.json "$OUT_DIR/"
cp loader.js "$OUT_DIR/"
cp style.css "$OUT_DIR/"
cp PRIVACY_POLICY.md "$OUT_DIR/"
cp -R src "$OUT_DIR/"

if [[ "$CONFIGURATION" == "release" ]]; then
  rm -f "release/$PACKAGE_NAME.zip"
  (cd "$OUT_DIR" && COPYFILE_DISABLE=1 /usr/bin/zip -rq "../$PACKAGE_NAME.zip" . \
    -x "*.DS_Store" \
    -x "__MACOSX/*")
fi

echo "Built $OUT_DIR"
