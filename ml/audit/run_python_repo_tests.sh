#!/usr/bin/env bash
# Block 02 audit: copy each Python reference repo to a build dir, create an isolated uv venv,
# install its requirements, and run its test suite. Never modifies references/.
# Usage: ml/audit/run_python_repo_tests.sh <build_dir> <repo> [<repo> ...]
set -u
BUILD="${1:?build dir}"; shift
REPOS_DIR="$(cd "$(dirname "$0")/../../references/repos" && pwd)"
mkdir -p "$BUILD/logs"
for r in "$@"; do
  log="$BUILD/logs/$r.log"
  echo "=== $r" | tee "$log"
  [ -e "$BUILD/$r" ] || cp -R "$REPOS_DIR/$r" "$BUILD/"
  cd "$BUILD/$r" || continue
  py=3.12
  uv venv -q --python "$py" .venv >>"$log" 2>&1
  . .venv/bin/activate
  if [ -f requirements-dev.txt ]; then uv pip install -q -r requirements-dev.txt >>"$log" 2>&1
  elif [ -f requirements.txt ]; then uv pip install -q -r requirements.txt >>"$log" 2>&1; fi
  [ -f requirements-ci.txt ] && uv pip install -q -r requirements-ci.txt >>"$log" 2>&1
  [ -f pyproject.toml ] && uv pip install -q -e ".[dev,test]" >>"$log" 2>&1 || true
  [ -f pyproject.toml ] && uv pip install -q -e . >>"$log" 2>&1 || true
  uv pip install -q pytest >>"$log" 2>&1
  echo "install_exit=$?" >>"$log"
  QT_QPA_PLATFORM=offscreen MPLBACKEND=Agg python -m pytest -q -p no:cacheprovider 2>&1 | tail -15 >>"$log"
  echo "RESULT: $(grep -E '[0-9]+ (passed|failed|error)' "$log" | tail -1)" | tee -a "$log"
  deactivate
done
