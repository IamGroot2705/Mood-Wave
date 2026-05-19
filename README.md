# 🎵 MoodTunes v2.0 — CNN Emotion → Spotify

Upload a photo → CNN detects your emotion → get a Spotify track instantly.

**No webcam. No DeepFace face-detect. Pure image-upload + CNN.**

---

## 📁 Structure

```
moodtunes/
├── start.sh            ← Mac/Linux one-command launcher
├── start.bat           ← Windows one-command launcher
│
├── frontend/
│   ├── index.html      ← Full app — open directly in browser (no build needed)
│   └── src/
│       └── main.js     ← Upload → base64 → POST → render result
│
└── backend/
    ├── main.py         ← FastAPI · CNN via DeepFace · Spotipy
    ├── requirements.txt
    └── .env.example    ← Copy → .env, add Spotify keys
```

---

## 🚀 Quick Start (Mac — M-series)

### Step 1 — Spotify credentials (free, 2 min)

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)
2. **Create App** → Redirect URI: `http://localhost:8000`
3. Copy **Client ID** and **Client Secret**

### Step 2 — Add keys

```bash
cd backend
cp .env.example .env
# Open .env and paste your Client ID + Secret
```

### Step 3 — Launch

```bash
chmod +x start.sh && ./start.sh
# → opens http://localhost:5173 automatically
```

> ⚠️ **First run:** DeepFace downloads the FER-2013 CNN weights (~250 MB).  
> Cached to `~/.deepface/` — only happens once.

---

## 🔧 Manual Start (two terminals)

```bash
# Terminal 1 — Backend
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python main.py         # → http://localhost:8000

# Terminal 2 — Frontend  
cd frontend
python3 -m http.server 5173
# Open → http://localhost:5173
```

---

## 🎭 How It Works

1. **Upload** a JPG/PNG/WEBP photo
2. **Browser** encodes it to base64 and POSTs to `localhost:8000/analyze`
3. **FastAPI** decodes the image, applies CLAHE pre-processing, runs the FER-2013 CNN
4. Returns `emotion`, `confidence`, `all_scores` (7-class breakdown), and a Spotify track
5. **Frontend** renders the emotion pill, confidence ring, all-emotion bars, and track card — with a full colour-theme shift per emotion

---

## 📡 API

### `POST /analyze`
```json
// Request
{ "image": "<raw base64 — no data:image prefix>" }

// Response
{
  "emotion":    "happy",
  "confidence": 87.4,
  "all_scores": {
    "happy": 87.4, "sad": 3.2, "angry": 1.1,
    "surprise": 4.0, "fear": 0.8, "disgust": 0.9, "neutral": 2.6
  },
  "track_name": "Levitating",
  "artist":     "Dua Lipa",
  "album":      "Future Nostalgia",
  "album_art":  "https://i.scdn.co/image/...",
  "link":       "https://open.spotify.com/track/...",
  "spotify_id": "463CkQjx2Zk1yXoBuierM9"
}
```

### `GET /health`
```json
{ "status": "ok", "spotify": true }
```

---

## 🗺️ Emotion → Genre Map

| Emotion | Genres |
|---------|--------|
| 😊 Happy | pop · dance · feel-good · summer hits |
| 😢 Sad | sad songs · acoustic · piano ballads |
| 😠 Angry | metal · hard rock · punk · rage |
| 😲 Surprise | electronic · edm · synth pop |
| 😨 Fear | ambient · dark ambient · cinematic |
| 🤢 Disgust | industrial · noise · experimental |
| 😐 Neutral | indie · lo-fi · chill · study beats |

---

## 🛠 Troubleshooting

| Problem | Fix |
|---------|-----|
| Page unstyled / JS errors | Serve via `http://localhost:5173`, not `file://` |
| "Cannot decode image" | Upload a valid JPG/PNG/WEBP |
| No track / Spotify error | Check `backend/.env` has correct keys |
| First analysis slow | DeepFace downloading weights — wait once |
| Port 5173 busy | `python3 -m http.server 3000` → open `localhost:3000` |

---

## 🔒 Privacy

Images are decoded in RAM, analysed, and discarded immediately.  
Nothing is stored, logged, or sent anywhere except your local backend.

---

## 📄 License

MIT © 2025
