#!/usr/bin/env bash
# MoodTunes — one-command launcher (Mac / Linux)
set -e

echo ""
echo "🎵  MoodTunes v2.0"
echo "─────────────────────────────────────"

# ── Backend ──────────────────────────────────────────────────────────────────
cd "$(dirname "$0")/backend"

if [ ! -f ".env" ]; then
  cp .env.example .env
  echo ""
  echo "  ⚠  Created backend/.env"
  echo "  → Paste your Spotify Client ID + Secret into backend/.env"
  echo "    Get them free: https://developer.spotify.com/dashboard"
  echo ""
fi

if [ ! -d ".venv" ]; then
  echo "  Creating Python virtual environment…"
  python3 -m venv .venv
fi

echo "  Activating venv and installing dependencies…"
source .venv/bin/activate
pip install -q --upgrade pip
pip install -q -r requirements.txt

echo ""
echo "  Starting backend → http://localhost:8000"
python main.py &
BACKEND_PID=$!

# ── Frontend ──────────────────────────────────────────────────────────────────
cd ../frontend

echo "  Starting frontend → http://localhost:5173"
python3 -m http.server 5173 --bind 127.0.0.1 &
FRONTEND_PID=$!

# ── Done ──────────────────────────────────────────────────────────────────────
sleep 1
echo ""
echo "─────────────────────────────────────"
echo "✅  MoodTunes is live!"
echo "   Open → http://localhost:5173"
echo "   Press Ctrl+C to stop."
echo "─────────────────────────────────────"
echo ""

# Open browser on macOS
command -v open &>/dev/null && open http://localhost:5173

trap "echo ''; echo 'Stopping…'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit 0" INT
wait
