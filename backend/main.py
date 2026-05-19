"""
MoodTunes Backend · FastAPI + CNN (DeepFace/FER-2013) + Spotipy
────────────────────────────────────────────────────────────────
Run:  python main.py
API:  POST /analyze   { "image": "<raw base64 JPEG>" }
      GET  /health
"""

import os
import base64
import random
import logging
from typing import Optional

import cv2
import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from deepface import DeepFace
from dotenv import load_dotenv
import spotipy
from spotipy.oauth2 import SpotifyClientCredentials

# ── Setup ─────────────────────────────────────────────────────────────────────
load_dotenv()
logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(message)s")
log = logging.getLogger("moodtunes")

app = FastAPI(title="MoodTunes API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],   # tighten in production
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Spotify ───────────────────────────────────────────────────────────────────
def _spotify() -> Optional[spotipy.Spotify]:
    cid  = os.getenv("SPOTIFY_CLIENT_ID", "").strip()
    csec = os.getenv("SPOTIFY_CLIENT_SECRET", "").strip()
    if not cid or not csec:
        log.warning("Spotify credentials missing — track lookup disabled")
        return None
    return spotipy.Spotify(auth_manager=SpotifyClientCredentials(
        client_id=cid, client_secret=csec
    ))

sp = _spotify()

# ── Emotion config ────────────────────────────────────────────────────────────
GENRE_MAP: dict[str, list[str]] = {
    "happy":    ["pop", "dance", "feel-good", "summer hits"],
    "sad":      ["sad songs", "acoustic", "piano ballads", "rainy day"],
    "angry":    ["metal", "hard rock", "punk", "rage"],
    "surprise": ["electronic", "edm", "synth pop", "electro house"],
    "fear":     ["ambient", "dark ambient", "cinematic", "atmospheric"],
    "disgust":  ["industrial", "noise", "experimental", "alternative"],
    "neutral":  ["indie", "lo-fi", "chill", "study beats"],
}

FALLBACK: dict[str, dict] = {
    "happy":    {"track_name": "Levitating",                    "artist": "Dua Lipa",               "album": "Future Nostalgia"},
    "sad":      {"track_name": "The Night We Met",              "artist": "Lord Huron",             "album": "Strange Trails"},
    "angry":    {"track_name": "Killing in the Name",           "artist": "Rage Against the Machine","album": "RATM"},
    "surprise": {"track_name": "Scary Monsters and Nice Sprites","artist": "Skrillex",              "album": "Scary Monsters"},
    "fear":     {"track_name": "Experience",                    "artist": "Ludovico Einaudi",        "album": "In a Time Lapse"},
    "disgust":  {"track_name": "Closer",                        "artist": "Nine Inch Nails",         "album": "The Downward Spiral"},
    "neutral":  {"track_name": "Intro",                         "artist": "The xx",                  "album": "xx"},
}

ALL_EMOTIONS = ["happy", "sad", "angry", "surprise", "fear", "disgust", "neutral"]

# ── Schemas ───────────────────────────────────────────────────────────────────
class AnalyzeRequest(BaseModel):
    image: str  # raw base64, no data-URL prefix

class AnalyzeResponse(BaseModel):
    emotion:     str
    confidence:  float
    all_scores:  dict[str, float]
    track_name:  str
    artist:      str
    album:       str
    album_art:   Optional[str] = None
    link:        Optional[str] = None
    preview_url: Optional[str] = None
    spotify_id:  Optional[str] = None

# ── Image helpers ─────────────────────────────────────────────────────────────
def _decode(b64: str) -> np.ndarray:
    """Decode raw base64 → OpenCV BGR array."""
    if "," in b64:          # strip data-URL prefix if present
        b64 = b64.split(",", 1)[1]
    try:
        arr = np.frombuffer(base64.b64decode(b64), dtype=np.uint8)
        img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
        if img is None:
            raise ValueError("cv2.imdecode returned None")
        return img
    except Exception as exc:
        raise HTTPException(400, f"Cannot decode image: {exc}")


def _preprocess(img: np.ndarray) -> np.ndarray:
    """CLAHE on L-channel to improve CNN detection in low-light images."""
    lab  = cv2.cvtColor(img, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    return cv2.cvtColor(cv2.merge([clahe.apply(l), a, b]), cv2.COLOR_LAB2BGR)


def _resize_if_needed(img: np.ndarray, max_side: int = 640) -> np.ndarray:
    """Limit image size so the CNN doesn't OOM on huge uploads."""
    h, w = img.shape[:2]
    if max(h, w) > max_side:
        scale = max_side / max(h, w)
        img   = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    return img

# ── CNN emotion analysis ──────────────────────────────────────────────────────
def _analyse(img: np.ndarray) -> tuple[str, float, dict[str, float]]:
    """
    Run DeepFace with the built-in FER-2013 CNN (emotion action).
    Returns (dominant_emotion, confidence_pct, all_scores_dict).

    DeepFace returns emotion scores as raw logits/probs across 7 classes.
    We normalise them to 0-100 so they sum to 100.
    """
    try:
        results = DeepFace.analyze(
            img_path=img,
            actions=["emotion"],
            detector_backend="opencv",     # fast; change to "retinaface" for accuracy
            enforce_detection=False,        # don't 500 if no face — still score the image
            silent=True,
        )
    except Exception as exc:
        raise HTTPException(500, f"CNN analysis failed: {exc}")

    if isinstance(results, list):
        results = results[0]

    raw_scores: dict = results.get("emotion", {})

    # Normalise to 0-100 summing to 100
    total = sum(raw_scores.values()) or 1
    all_scores = {k.lower(): round(v / total * 100, 2) for k, v in raw_scores.items()}

    dominant  = results.get("dominant_emotion", "neutral").lower()
    # Map any unexpected keys to our 7
    if dominant not in ALL_EMOTIONS:
        dominant = max(all_scores, key=all_scores.get, default="neutral")

    confidence = all_scores.get(dominant, 0.0)

    # Ensure all 7 keys present
    for emo in ALL_EMOTIONS:
        all_scores.setdefault(emo, 0.0)

    log.info("CNN result: %s (%.1f%%)", dominant, confidence)
    return dominant, confidence, all_scores

# ── Spotify track ─────────────────────────────────────────────────────────────
def _track(emotion: str) -> dict:
    if sp is None:
        return {**FALLBACK.get(emotion, FALLBACK["neutral"]),
                "album_art": None, "link": None, "preview_url": None, "spotify_id": None}
    genres = GENRE_MAP.get(emotion, ["pop"])
    query  = random.choice(genres)
    try:
        res   = sp.search(q=f"genre:{query}", type="track", limit=20)
        items = res["tracks"]["items"]
        if not items:
            res   = sp.search(q=query, type="track", limit=20)
            items = res["tracks"]["items"]
        if not items:
            raise ValueError("empty")
        t       = random.choice(items)
        artists = ", ".join(a["name"] for a in t["artists"])
        art     = t["album"]["images"][0]["url"] if t["album"]["images"] else None
        return {
            "track_name":  t["name"],
            "artist":      artists,
            "album":       t["album"]["name"],
            "album_art":   art,
            "link":        t["external_urls"].get("spotify"),
            "preview_url": t.get("preview_url"),
            "spotify_id":  t["id"],
        }
    except Exception as exc:
        log.error("Spotify error: %s", exc)
        return {**FALLBACK.get(emotion, FALLBACK["neutral"]),
                "album_art": None, "link": None, "preview_url": None, "spotify_id": None}

# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/health")
def health():
    return {"status": "ok", "spotify": sp is not None}


@app.post("/analyze", response_model=AnalyzeResponse)
def analyze(payload: AnalyzeRequest):
    img = _decode(payload.image)
    img = _resize_if_needed(img)
    img = _preprocess(img)

    emotion, confidence, all_scores = _analyse(img)
    track = _track(emotion)

    return AnalyzeResponse(
        emotion=emotion,
        confidence=confidence,
        all_scores=all_scores,
        **track,
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
