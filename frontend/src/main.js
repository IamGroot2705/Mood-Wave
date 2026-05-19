/* ── MoodTunes · main.js ────────────────────────────────────────────────── */

const BACKEND = 'http://localhost:8000';

/* Emotion → accent colour + orb colours */
const EMOTION_THEME = {
  happy:    { accent: '#22d3ee', orb1: 'rgba(34,211,238,0.10)',  orb2: 'rgba(167,139,250,0.08)', emoji: '😊' },
  sad:      { accent: '#60a5fa', orb1: 'rgba(96,165,250,0.10)',  orb2: 'rgba(147,197,253,0.06)', emoji: '😢' },
  angry:    { accent: '#f87171', orb1: 'rgba(248,113,113,0.11)', orb2: 'rgba(239,68,68,0.06)',   emoji: '😠' },
  surprise: { accent: '#fbbf24', orb1: 'rgba(251,191,36,0.10)',  orb2: 'rgba(245,158,11,0.06)',  emoji: '😲' },
  fear:     { accent: '#a78bfa', orb1: 'rgba(167,139,250,0.11)', orb2: 'rgba(139,92,246,0.07)',  emoji: '😨' },
  disgust:  { accent: '#4ade80', orb1: 'rgba(74,222,128,0.09)',  orb2: 'rgba(34,197,94,0.06)',   emoji: '🤢' },
  neutral:  { accent: '#94a3b8', orb1: 'rgba(148,163,184,0.09)', orb2: 'rgba(100,116,139,0.06)', emoji: '😐' },
};

const CIRC = 2 * Math.PI * 17; // stroke-dasharray for r=17

/* ── DOM refs ─────────────────────────────────────────────────────────── */
const uploadZone      = document.getElementById('uploadZone');
const uploadPreview   = document.getElementById('uploadPreview');
const uploadHint      = document.getElementById('uploadHint');
const scanOverlay     = document.getElementById('scanOverlay');
const fileInput       = document.getElementById('fileInput');
const analyseBtn      = document.getElementById('analyseBtn');

const resultPlaceholder = document.getElementById('resultPlaceholder');
const resultContent     = document.getElementById('resultContent');
const errorBox          = document.getElementById('errorBox');

const emotionPill    = document.getElementById('emotionPill');
const emotionEmoji   = document.getElementById('emotionEmoji');
const emotionLabel   = document.getElementById('emotionLabel');
const ringFill       = document.getElementById('ringFill');
const ringPctText    = document.getElementById('ringPctText');
const confText       = document.getElementById('confText');
const allEmotionsEl  = document.getElementById('allEmotions');
const albumArt       = document.getElementById('albumArt');
const trackName      = document.getElementById('trackName');
const trackArtist    = document.getElementById('trackArtist');
const spotifyBtn     = document.getElementById('spotifyBtn');
const appCard        = document.getElementById('appCard');
const orb1El         = document.getElementById('orb1');
const orb2El         = document.getElementById('orb2');
const bars           = document.querySelectorAll('.bar');

let currentFile = null;
let base64Image = null;

/* ── File input ───────────────────────────────────────────────────────── */
fileInput.addEventListener('change', () => {
  const f = fileInput.files[0];
  if (f) loadFile(f);
});

/* ── Drag-and-drop ────────────────────────────────────────────────────── */
uploadZone.addEventListener('dragover', e => { e.preventDefault(); uploadZone.classList.add('drag-over'); });
uploadZone.addEventListener('dragleave', () => uploadZone.classList.remove('drag-over'));
uploadZone.addEventListener('drop', e => {
  e.preventDefault();
  uploadZone.classList.remove('drag-over');
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith('image/')) loadFile(f);
});

/* ── Load file: show preview, encode to base64 ────────────────────────── */
function loadFile(file) {
  currentFile = file;
  const reader = new FileReader();
  reader.onload = ev => {
    const dataUrl = ev.target.result;
    uploadPreview.src = dataUrl;
    uploadPreview.classList.add('visible');
    uploadHint.style.display = 'none';

    // Strip the data-URL prefix → raw base64
    base64Image = dataUrl.split(',')[1];
    analyseBtn.disabled = false;
  };
  reader.readAsDataURL(file);
}

/* ── Analyse ─────────────────────────────────────────────────────────── */
async function analyseImage() {
  if (!base64Image) return;

  // UI: scanning state
  analyseBtn.disabled = true;
  analyseBtn.innerHTML = '<span class="spin">⟳</span> Analysing…';
  scanOverlay.classList.add('visible');
  hideError();
  hideResult();

  try {
    const res = await fetch(`${BACKEND}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: base64Image }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || `Server error ${res.status}`);
    }

    const data = await res.json();
    renderResult(data);

  } catch (err) {
    showError(err.message);
  } finally {
    scanOverlay.classList.remove('visible');
    analyseBtn.disabled = false;
    analyseBtn.innerHTML = 'Analyse Mood';
  }
}

/* ── Render result ────────────────────────────────────────────────────── */
function renderResult(data) {
  const emotion = (data.emotion || 'neutral').toLowerCase();
  const theme   = EMOTION_THEME[emotion] || EMOTION_THEME.neutral;
  const conf    = parseFloat(data.confidence) || 0;

  /* Theming */
  applyTheme(theme, emotion);

  /* Emotion pill */
  emotionEmoji.textContent = theme.emoji;
  emotionLabel.textContent = emotion.toUpperCase();
  emotionLabel.style.color = theme.accent;
  emotionPill.style.background   = `${theme.accent}1a`;
  emotionPill.style.borderColor  = `${theme.accent}55`;

  /* Confidence ring */
  const offset = CIRC * (1 - conf / 100);
  ringFill.style.strokeDasharray  = CIRC;
  ringFill.style.strokeDashoffset = offset;
  ringFill.style.stroke = theme.accent;
  ringPctText.textContent = `${Math.round(conf)}%`;
  ringPctText.setAttribute('fill', theme.accent);
  confText.textContent = `${conf.toFixed(1)}% confidence`;

  /* All-emotion breakdown bars */
  allEmotionsEl.innerHTML = '';
  const scores = data.all_scores || {};
  const emotionKeys = ['happy','sad','angry','surprise','fear','disgust','neutral'];
  emotionKeys.forEach(key => {
    const val = parseFloat(scores[key] || 0);
    const isTop = key === emotion;
    const row = document.createElement('div');
    row.className = 'emo-bar-row';
    row.innerHTML = `
      <span class="emo-bar-label">${EMOTION_THEME[key]?.emoji || ''} ${key}</span>
      <div class="emo-bar-track"><div class="emo-bar-fill" style="width:0%;background:${isTop ? theme.accent : 'rgba(240,244,255,0.15)'}"></div></div>
      <span class="emo-bar-pct">${val.toFixed(1)}%</span>
    `;
    allEmotionsEl.appendChild(row);
    // Animate bar width after paint
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        row.querySelector('.emo-bar-fill').style.width = `${val}%`;
      });
    });
  });

  /* Track card */
  trackName.textContent   = data.track_name || '—';
  trackArtist.textContent = data.artist ? `${data.artist}${data.album ? ' · ' + data.album : ''}` : '—';

  if (data.album_art) {
    albumArt.innerHTML = `<img src="${data.album_art}" alt="album art" />`;
  } else {
    albumArt.innerHTML = '🎵';
  }

  if (data.link) {
    spotifyBtn.href = data.link;
    spotifyBtn.style.display = 'inline-flex';
  } else {
    spotifyBtn.style.display = 'none';
  }

  /* Waveform colour */
  bars.forEach(b => b.style.background = theme.accent);

  showResult();
}

/* ── Theme application ────────────────────────────────────────────────── */
function applyTheme(theme, emotion) {
  document.documentElement.style.setProperty('--accent', theme.accent);
  orb1El.style.background = theme.orb1;
  orb2El.style.background = theme.orb2;
  appCard.style.borderColor = `${theme.accent}33`;
}

/* ── Show / hide helpers ─────────────────────────────────────────────── */
function showResult() {
  resultPlaceholder.style.display = 'none';
  resultContent.classList.add('visible');
  errorBox.classList.remove('visible');
}
function hideResult() {
  resultContent.classList.remove('visible');
  resultPlaceholder.style.display = '';
}
function showError(msg) {
  errorBox.textContent = `⚠ ${msg}`;
  errorBox.classList.add('visible');
  resultContent.classList.remove('visible');
  resultPlaceholder.style.display = 'none';
}
function hideError() {
  errorBox.classList.remove('visible');
}

/* ── Expose analyseImage for inline onclick ───────────────────────────── */
window.analyseImage = analyseImage;

/* ── Scroll reveal ────────────────────────────────────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  const els = document.querySelectorAll('.feat, .stack-item, .emo-row');
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) {
        e.target.style.opacity = '1';
        e.target.style.transform = 'translateY(0)';
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.1 });
  els.forEach((el, i) => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(10px)';
    el.style.transition = `opacity 0.4s ease ${i * 0.035}s, transform 0.4s ease ${i * 0.035}s, border-color 0.2s`;
    io.observe(el);
  });
});
