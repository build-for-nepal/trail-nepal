#!/bin/bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKEND_DIR="$ROOT_DIR/peaku"
FRONTEND_DIR="$ROOT_DIR/frontend"

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
    echo ""
    echo "Stopping Peaku servers..."

    [[ -n "$BACKEND_PID" ]] && kill "$BACKEND_PID" 2>/dev/null || true
    [[ -n "$FRONTEND_PID" ]] && kill "$FRONTEND_PID" 2>/dev/null || true

    [[ -n "$BACKEND_PID" ]] && wait "$BACKEND_PID" 2>/dev/null || true
    [[ -n "$FRONTEND_PID" ]] && wait "$FRONTEND_PID" 2>/dev/null || true

    echo "Peaku stopped."
}

trap cleanup EXIT INT TERM

echo "=================================="
echo "       Starting Peaku"
echo "=================================="

# Check required tools
for tool in python3 node npm git-lfs lsof; do
    if ! command -v "$tool" >/dev/null 2>&1; then
        echo "ERROR: $tool is not installed."
        exit 1
    fi
done

# Require Python 3.12 or newer
python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3, 12) else 1)' || {
    echo "ERROR: Python 3.12 or newer is required."
    exit 1
}

# Check that the knowledge PDF is the actual file, not an LFS pointer
PDF="$BACKEND_DIR/data/Trails Nepal Document.pdf"

if [ ! -f "$PDF" ] || head -n 1 "$PDF" | grep -q "git-lfs.github.com/spec"; then
    echo "ERROR: Peaku knowledge PDF is not downloaded."
    echo "Run: git lfs pull"
    exit 1
fi

# Check Gemini API key
if [ ! -f "$BACKEND_DIR/.env" ]; then
    cp "$BACKEND_DIR/.env.example" "$BACKEND_DIR/.env"
fi

if ! grep -q '^GEMINI_API_KEY=.' "$BACKEND_DIR/.env"; then
    echo "A Gemini API key is required."
    read -rsp "Enter your Gemini API key: " GEMINI_KEY
    echo ""

    if [ -z "$GEMINI_KEY" ]; then
        echo "ERROR: No API key entered."
        exit 1
    fi

    export GEMINI_KEY

    python3 - "$BACKEND_DIR/.env" <<'PYTHON'
import os
import sys
from pathlib import Path

path = Path(sys.argv[1])
key = os.environ["GEMINI_KEY"]
lines = path.read_text().splitlines()

updated = []
written = False

for line in lines:
    if line.startswith("GEMINI_API_KEY="):
        if not written:
            updated.append(f"GEMINI_API_KEY={key}")
            written = True
    else:
        updated.append(line)

if not written:
    updated.append(f"GEMINI_API_KEY={key}")

path.write_text("\n".join(updated) + "\n")
PYTHON

    unset GEMINI_KEY
fi

# Prepare Python environment
if [ ! -d "$BACKEND_DIR/.venv" ]; then
    echo "Creating Python virtual environment..."
    python3 -m venv "$BACKEND_DIR/.venv"
    "$BACKEND_DIR/.venv/bin/python" -m pip install --upgrade pip
    "$BACKEND_DIR/.venv/bin/python" -m pip install -r "$BACKEND_DIR/requirements.txt"
fi

# Prepare frontend environment
if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
    echo "Installing frontend dependencies..."
    (cd "$FRONTEND_DIR" && npm ci)
fi

# Configure Peaku backend URL without overwriting other settings
ENV_FILE="$FRONTEND_DIR/.env.local"

touch "$ENV_FILE"

if grep -q '^NEXT_PUBLIC_PEAKU_API_URL=' "$ENV_FILE"; then
    sed -i '' 's|^NEXT_PUBLIC_PEAKU_API_URL=.*|NEXT_PUBLIC_PEAKU_API_URL=http://localhost:8000|' "$ENV_FILE"
else
    echo 'NEXT_PUBLIC_PEAKU_API_URL=http://localhost:8000' >> "$ENV_FILE"
fi

# Check required ports
for port in 3000 8000; do
    if lsof -nP -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1; then
        echo "ERROR: Port $port is already in use."
        echo "Stop the existing process and try again."
        exit 1
    fi
done

echo ""
echo "Starting Peaku backend..."

(
    cd "$BACKEND_DIR"
    exec .venv/bin/python -m uvicorn api:app --host 127.0.0.1 --port 8000
) &
BACKEND_PID=$!

echo "Starting Trails Nepal frontend..."

(
    cd "$FRONTEND_DIR"
    exec npm run dev -- --hostname 127.0.0.1 --port 3000
) &
FRONTEND_PID=$!

echo ""
echo "Peaku is starting."
echo "Website: http://localhost:3000"
echo "Backend: http://localhost:8000"
echo "API docs: http://localhost:8000/docs"
echo ""
echo "Press Ctrl+C to stop both servers."

wait "$BACKEND_PID" "$FRONTEND_PID"
