#!/bin/bash

# Move to the project folder
cd "$(dirname "$0")"

# Activate Python environment
source .venv/bin/activate

# Start FastAPI backend
uvicorn api:app --reload --port 8000 &
BACKEND_PID=$!

# Start Next.js frontend
cd frontend
npm run dev &
FRONTEND_PID=$!

# Stop both when Ctrl+C is pressed
trap 'kill $BACKEND_PID $FRONTEND_PID 2>/dev/null' EXIT INT TERM

# Keep both processes running
wait
