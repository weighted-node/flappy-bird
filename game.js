const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const themeToggle = document.getElementById("themeToggle");
const resetBestBtn = document.getElementById("resetBestBtn");
const diffButtons = Array.from(document.querySelectorAll(".diff-btn"));

const W = canvas.width;
const H = canvas.height;
const GROUND_H = 68;
const GRASS_H = 18;

const FLAP = -7.6;
const PIPE_W = 62;
const BEST_PREFIX = "flappy_retro_best_v2_";
const THEME_KEY = "flappyTheme";
const DIFF_KEY = "flappyDifficulty";

const DIFFICULTIES = {
  easy: {
    label: "EASY",
    speed: 2.0,
    spawnFrames: 118,
    gap: 178,
    gravity: 0.36,
    coinBonus: 2,
    movingPipes: false,
  },
  medium: {
    label: "MEDIUM",
    speed: 2.6,
    spawnFrames: 92,
    gap: 152,
    gravity: 0.42,
    coinBonus: 3,
    movingPipes: false,
  },
  hard: {
    label: "HARD",
    speed: 3.4,
    spawnFrames: 70,
    gap: 132,
    gravity: 0.47,
    coinBonus: 5,
    movingPipes: true,
  },
};

// --- Web Audio Retro SFX ---
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
}

function playTone(freq, duration, type = "square", volume = 0.08, slideTo = null) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
  }

  gain.gain.setValueAtTime(volume, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(gain);
  gain.connect(audioCtx.destination);

  osc.start(now);
  osc.stop(now + duration);
}

const sfx = {
  flap() {
    playTone(320, 0.09, "square", 0.06, 560);
  },
  score() {
    playTone(784, 0.07, "square", 0.065);
    setTimeout(() => playTone(1046, 0.12, "square", 0.065), 60);
  },
  coin() {
    playTone(988, 0.07, "triangle", 0.09);
    setTimeout(() => playTone(1319, 0.14, "triangle", 0.09), 55);
  },
  newBest() {
    [523, 659, 784, 1046].forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.12, "triangle", 0.1), idx * 75);
    });
  },
  hit() {
    playTone(190, 0.18, "sawtooth", 0.1, 65);
  },
};

// --- Theme ---
let isDark = localStorage.getItem(THEME_KEY) === "dark";

function applyTheme() {
  document.body.className = isDark ? "dark" : "light";
  themeToggle.textContent = isDark ? "☀️ Light" : "🌙 Dark";
  localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
}

themeToggle.addEventListener("click", (e) => {
  e.stopPropagation();
  isDark = !isDark;
  applyTheme();
});

applyTheme();

// --- High Score per Difficulty ---
function loadBestScore(diffKey) {
  try {
    const raw = localStorage.getItem(BEST_PREFIX + diffKey);
    const parsed = Number.parseInt(raw || "0", 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(diffKey, value) {
  try {
    localStorage.setItem(BEST_PREFIX + diffKey, String(value));
  } catch {}
}

let currentDiff = DIFFICULTIES[localStorage.getItem(DIFF_KEY)] ? localStorage.getItem(DIFF_KEY) : "medium";
let bestScore = loadBestScore(currentDiff);
let beatBestThisRun = false;

function cfg() {
  return DIFFICULTIES[currentDiff];
}

function setDifficulty(diffKey) {
  if (!DIFFICULTIES[diffKey]) return;
  currentDiff = diffKey;
  localStorage.setItem(DIFF_KEY, diffKey);
  bestScore = loadBestScore(currentDiff);
  beatBestThisRun = false;

  diffButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.diff === diffKey);
  });

  bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
  pipes = [];
  particles = [];
  popups = [];
  frame = 0;
  score = 0;
  coins = 0;
  shakeTimer = 0;
  state = "start";
}

diffButtons.forEach((btn) => {
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    setDifficulty(btn.dataset.diff);
  });
});

if (resetBestBtn) {
  resetBestBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    bestScore = 0;
    beatBestThisRun = false;
    saveBestScore(currentDiff, 0);
  });
}

// Stars for night mode
const stars = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 97) % W,
  y: (i * 53) % (H - GROUND_H - 120),
  size: i % 5 === 0 ? 4 : 2,
  yellow: i % 4 === 0,
}));

// State
let bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
let pipes = [];
let particles = [];
let popups = [];
let frame = 0;
let groundOffset = 0;
let score = 0;
let coins = 0;
let shakeTimer = 0;
let state = "start";

function spawnParticles(x, y, color, count = 8, speed = 3.2) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
    const vel = speed * (0.5 + Math.random() * 0.8);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * vel,
      vy: Math.sin(angle) * vel - 0.8,
      size: 3 + Math.random() * 3,
      color,
      life: 24 + Math.random() * 14,
      maxLife: 38,
    });
  }
}

function awardScore(points, isCoin = false) {
  score += points;
  if (isCoin) {
    sfx.coin();
  } else {
    sfx.score();
  }
  if (score > bestScore) {
    bestScore = score;
    saveBestScore(currentDiff, bestScore);
    if (!beatBestThisRun) {
      beatBestThisRun = true;
      sfx.newBest();
    }
  }
}

function triggerGameOver() {
  if (state === "gameover") return;
  state = "gameover";
  shakeTimer = 14;
  sfx.hit();
  spawnParticles(bird.x, bird.y, "#f59e0b", 12, 4.2);
}

function resetGame() {
  bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
  pipes = [];
  particles = [];
  popups = [];
  frame = 0;
  score = 0;
  coins = 0;
  shakeTimer = 0;
  beatBestThisRun = false;
  state = "playing";
}

function flap() {
  ensureAudio();
  if (state === "start" || state === "gameover") {
    resetGame();
  }
  bird.vy = FLAP;
  sfx.flap();
  spawnParticles(bird.x - 10, bird.y + 8, "#ffffff", 4, 2.1);
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" || e.code === "ArrowUp") {
    e.preventDefault();
    flap();
  }
});

canvas.addEventListener("mousedown", flap);
canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    flap();
  },
  { passive: false }
);

function spawnPipe() {
  const { gap, movingPipes } = cfg();
  const minTop = 76;
  const maxTop = H - GROUND_H - gap - 86;
  const baseTop = Math.floor(Math.random() * (maxTop - minTop + 1)) + minTop;
  const moves = movingPipes && score >= 5 && Math.random() > 0.35;

  pipes.push({
    x: W,
    top: baseTop,
    baseTop,
    gap,
    passed: false,
    moves,
    phase: Math.random() * Math.PI * 2,
    hasCoin: Math.random() < 0.72, // Coin placed directly inside the pipe gap
    coinCollected: false,
  });
}

function getMedal(s) {
  if (s >= 100) return { label: "PLATINUM", color: "#a5f3fc" };
  if (s >= 50) return { label: "GOLD", color: "#fde047" };
  if (s >= 25) return { label: "SILVER", color: "#e2e8f0" };
  if (s >= 10) return { label: "BRONZE", color: "#fdba74" };
  return null;
}

function update() {
  const { speed, spawnFrames, gravity, coinBonus } = cfg();

  if (shakeTimer > 0) shakeTimer--;

  for (const p of particles) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.14;
    p.life--;
  }
  particles = particles.filter((p) => p.life > 0);

  for (const pop of popups) {
    pop.y -= 1.2;
    pop.life--;
  }
  popups = popups.filter((pop) => pop.life > 0);

  if (state === "playing") {
    frame++;
    groundOffset = (groundOffset + speed) % 36;

    bird.vy += gravity;
    bird.y += bird.vy;

    if (frame % spawnFrames === 0) spawnPipe();

    for (const pipe of pipes) {
      pipe.x -= speed;

      // Gentle vertical oscillation on Hard mode after score 5
      if (pipe.moves) {
        pipe.top = pipe.baseTop + Math.sin(frame * 0.045 + pipe.phase) * 28;
      }

      // Coin inside pipe gap
      if (pipe.hasCoin && !pipe.coinCollected) {
        const cx = pipe.x + PIPE_W / 2;
        const cy = pipe.top + pipe.gap / 2;
        const dx = bird.x - cx;
        const dy = bird.y - cy;
        if (dx * dx + dy * dy <= 30 * 30) {
          pipe.coinCollected = true;
          coins++;
          awardScore(coinBonus, true);
          spawnParticles(cx, cy, "#fde047", 10, 3.6);
          popups.push({ x: cx, y: cy - 12, text: `+${coinBonus}`, life: 42 });
        }
      }

      if (!pipe.passed && pipe.x + PIPE_W < bird.x) {
        pipe.passed = true;
        awardScore(1, false);
      }

      const pad = 4;
      const bLeft = bird.x - bird.w / 2 + pad;
      const bRight = bird.x + bird.w / 2 - pad;
      const bTop = bird.y - bird.h / 2 + pad;
      const bBottom = bird.y + bird.h / 2 - pad;

      const inX = bRight > pipe.x && bLeft < pipe.x + PIPE_W;
      const hitTop = bTop < pipe.top;
      const hitBottom = bBottom > pipe.top + pipe.gap;

      if (inX && (hitTop || hitBottom)) {
        triggerGameOver();
      }
    }

    pipes = pipes.filter((p) => p.x + PIPE_W > -10);

    if (bird.y + bird.h / 2 >= H - GROUND_H) {
      bird.y = H - GROUND_H - bird.h / 2;
      triggerGameOver();
    }
    if (bird.y - bird.h / 2 <= 0) {
      bird.y = bird.h / 2;
      bird.vy = 0;
    }
  } else if (state === "start") {
    frame++;
    groundOffset = (groundOffset + 1.2) % 36;
    bird.y = 260 + Math.sin(frame * 0.08) * 8;
  }
}

function drawSkyAndBackground() {
  if (isDark) {
    const grad = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
    grad.addColorStop(0, "#0f1e42");
    grad.addColorStop(1, "#3b5685");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H - GROUND_H);

    for (const s of stars) {
      ctx.fillStyle = s.yellow ? "#ffe042" : "#ffffff";
      if (s.yellow) {
        ctx.fillRect(s.x - 1, s.y - 3, 2, 6);
        ctx.fillRect(s.x - 3, s.y - 1, 6, 2);
      } else {
        ctx.fillRect(s.x, s.y, s.size, s.size);
      }
    }
  } else {
    const grad = ctx.createLinearGradient(0, 0, 0, H - GROUND_H);
    grad.addColorStop(0, "#9be2f5");
    grad.addColorStop(1, "#e8f8f5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H - GROUND_H);
  }

  // Horizon clouds
  ctx.fillStyle = isDark ? "#5d7fa8" : "#f4fbfc";
  for (let x = 0; x <= W; x += 52) {
    ctx.beginPath();
    ctx.arc(x, H - GROUND_H - 92, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(0, H - GROUND_H - 92, W, 92);

  // City skyline
  const buildings = [
    { x: 10, w: 42, h: 82 },
    { x: 58, w: 30, h: 58 },
    { x: 96, w: 50, h: 96 },
    { x: 154, w: 34, h: 66 },
    { x: 196, w: 46, h: 88 },
    { x: 250, w: 36, h: 60 },
    { x: 294, w: 54, h: 92 },
    { x: 356, w: 40, h: 70 },
  ];
  ctx.fillStyle = isDark ? "#41628c" : "#b8dfbe";
  for (const b of buildings) {
    ctx.fillRect(b.x, H - GROUND_H - b.h, b.w, b.h);
  }

  // Bushes
  ctx.fillStyle = isDark ? "#15993b" : "#34c759";
  for (let x = 0; x <= W + 24; x += 32) {
    ctx.beginPath();
    ctx.arc(x, H - GROUND_H - 12, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(0, H - GROUND_H - 16, W, 16);
}

function drawPipeSegment(x, y, w, h, capAtBottom) {
  ctx.fillStyle = "#76c428";
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = "#a3e635";
  ctx.fillRect(x + 4, y, 10, h);

  ctx.fillStyle = "#4d8a14";
  ctx.fillRect(x + w - 12, y, 12, h);

  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, w, h);

  const capH = 26;
  const capX = x - 4;
  const capW = w + 8;
  const capY = capAtBottom ? y + h - capH : y;

  ctx.fillStyle = "#76c428";
  ctx.fillRect(capX, capY, capW, capH);
  ctx.fillStyle = "#a3e635";
  ctx.fillRect(capX + 4, capY, 10, capH);
  ctx.fillStyle = "#4d8a14";
  ctx.fillRect(capX + capW - 12, capY, 12, capH);
  ctx.strokeRect(capX, capY, capW, capH);
}

function drawCoin(cx, cy) {
  const pulse = 0.88 + Math.sin(frame * 0.14) * 0.12;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pulse, 1);

  ctx.fillStyle = "#fde047";
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#f59e0b";
  ctx.fillRect(-2, -6, 4, 12);

  ctx.restore();
}

function drawPipes() {
  for (const pipe of pipes) {
    drawPipeSegment(pipe.x, -4, PIPE_W, pipe.top + 4, true);
    const bottomY = pipe.top + pipe.gap;
    drawPipeSegment(pipe.x, bottomY, PIPE_W, H - GROUND_H - bottomY + 4, false);

    if (pipe.hasCoin && !pipe.coinCollected) {
      drawCoin(pipe.x + PIPE_W / 2, pipe.top + pipe.gap / 2);
    }
  }
}

function drawGround() {
  ctx.fillStyle = "#8de038";
  ctx.fillRect(0, H - GROUND_H, W, GRASS_H);
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.strokeRect(-2, H - GROUND_H, W + 4, GRASS_H);

  for (let x = -groundOffset; x < W + 36; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x, H - GROUND_H);
    ctx.lineTo(x, H - GROUND_H + GRASS_H);
    ctx.stroke();
  }

  ctx.fillStyle = "#e6b873";
  ctx.fillRect(0, H - GROUND_H + GRASS_H, W, GROUND_H - GRASS_H);
}

function drawBird() {
  ctx.save();
  ctx.translate(bird.x, bird.y);
  const angle = Math.min(Math.max(bird.vy * 0.065, -0.45), 1.1);
  ctx.rotate(angle);

  ctx.fillStyle = "#f59e0b";
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 3;
  ctx.fillRect(-16, -12, 32, 24);
  ctx.strokeRect(-16, -12, 32, 24);

  ctx.fillStyle = "#facc15";
  ctx.fillRect(-13, -9, 26, 8);

  const wingY = Math.sin(frame * 0.35) * 3;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(-14, wingY - 1, 14, 9);
  ctx.strokeRect(-14, wingY - 1, 14, 9);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(3, -10, 10, 10);
  ctx.strokeRect(3, -10, 10, 10);
  ctx.fillStyle = "#111";
  ctx.fillRect(8, -7, 4, 5);

  ctx.fillStyle = "#ef4444";
  ctx.fillRect(10, 1, 13, 8);
  ctx.strokeRect(10, 1, 13, 8);

  ctx.restore();
}

function drawParticles() {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
}

function drawRetroText(text, x, y, size, color = "#ffffff") {
  ctx.font = `900 ${size}px "Courier New", Courier, monospace`;
  ctx.textAlign = "center";

  ctx.fillStyle = "#111";
  ctx.fillText(text, x + 4, y + 4);

  ctx.strokeStyle = "#111";
  ctx.lineWidth = 6;
  ctx.strokeText(text, x, y);

  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawPopups() {
  for (const p of popups) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life / 18);
    drawRetroText(p.text, p.x, p.y, 22, "#fde047");
    ctx.restore();
  }
}

function drawHUD() {
  const { label, coinBonus } = cfg();

  ctx.textAlign = "left";
  ctx.font = '900 15px "Courier New", monospace';
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 4;
  ctx.strokeText(`${label}  HI ${bestScore}`, 16, 30);
  ctx.fillStyle = "#fde047";
  ctx.fillText(`${label}  HI ${bestScore}`, 16, 30);

  if (state === "playing") {
    ctx.strokeText(`● ${coins}`, 16, 54);
    ctx.fillStyle = "#facc15";
    ctx.fillText(`● ${coins}`, 16, 54);
    drawRetroText(String(score), W / 2, 76, 50);
  }

  if (state === "start") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.28)";
    ctx.fillRect(0, 0, W, H);
    drawRetroText("FLAPPY", W / 2, 190, 50);
    drawRetroText("BIRD", W / 2, 238, 50);
    drawRetroText(`${label} • BEST: ${bestScore}`, W / 2, 292, 20, "#fde047");
    drawRetroText(`COINS: +${coinBonus} IN GAPS`, W / 2, 326, 16, "#ffffff");
    drawRetroText("TAP OR SPACE", W / 2, 368, 20);
  }

  if (state === "gameover") {
    const medal = getMedal(score);
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.fillRect(0, 0, W, H);
    drawRetroText("GAME OVER", W / 2, 185, 42);
    if (beatBestThisRun) {
      drawRetroText("NEW BEST!", W / 2, 224, 20, "#fde047");
    }
    if (medal) {
      drawRetroText(`${medal.label} MEDAL`, W / 2, 256, 18, medal.color);
    }
    drawRetroText(`SCORE: ${score}`, W / 2, 300, 26);
    drawRetroText(`${label} BEST: ${bestScore}`, W / 2, 338, 21, "#fde047");
    drawRetroText(`COINS: ${coins}`, W / 2, 372, 18, "#facc15");
    drawRetroText("TAP TO RETRY", W / 2, 420, 20);
  }
}

function loop() {
  update();

  ctx.save();
  if (shakeTimer > 0) {
    const mag = shakeTimer * 0.45;
    ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
  }

  drawSkyAndBackground();
  drawPipes();
  drawGround();
  drawBird();
  drawParticles();
  drawPopups();
  drawHUD();
  ctx.restore();

  requestAnimationFrame(loop);
}

setDifficulty(currentDiff);
loop();