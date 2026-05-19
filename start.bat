@echo off
echo.
echo 🎵  MoodTunes v2.0
echo ─────────────────────────────────────

cd /d "%~dp0backend"

if not exist ".env" (
  copy .env.example .env
  echo.
  echo   Paste your Spotify keys into backend\.env
)

if not exist ".venv" (
  echo   Creating virtual environment...
  python -m venv .venv
)

call .venv\Scripts\activate.bat
pip install -q -r requirements.txt

echo   Starting backend on http://localhost:8000
start "MoodTunes Backend" python main.py

cd ..\frontend
echo   Starting frontend on http://localhost:5173
start "MoodTunes Frontend" python -m http.server 5173

timeout /t 2 /nobreak >nul
start http://localhost:5173
echo.
echo ✅  Open http://localhost:5173
