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
const BONUS_POINTS = 5;
const ORB_RADIUS = 20;
const BEST_PREFIX = "flappy_retro_best_v2_";
const THEME_KEY = "flappyTheme";
const DIFF_KEY = "flappyDifficulty";

const DIFFICULTIES = {
  easy: {
    label: "EASY",
    speed: 2.0,
    spawnFrames: 118, // Fewer green pipes on screen
    gap: 178,
    gravity: 0.36,
    bonus: 3,
  },
  medium: {
    label: "MEDIUM",
    speed: 2.6,
    spawnFrames: 92,
    gap: 152,
    gravity: 0.42,
    bonus: 5,
  },
  hard: {
    label: "HARD",
    speed: 3.5,
    spawnFrames: 68, // More green pipes & faster scroll
    gap: 130,
    gravity: 0.48,
    bonus: 8,
  },
};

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
    playTone(784, 0.08, "square", 0.07);
    setTimeout(() => playTone(1046, 0.14, "square", 0.07), 70);
  },
  bonus() {
    [659, 880, 1175, 1568].forEach((freq, i) => {
      setTimeout(() => playTone(freq, 0.09, "square", 0.075), i * 55);
    });
  },
  newBest() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      setTimeout(() => playTone(n, 0.12, "triangle", 0.1), idx * 75);
    });
  },
  hit() {
    playTone(190, 0.18, "sawtooth", 0.1, 65);
  },
};

// Theme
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

// High score per difficulty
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

function setDifficulty(diffKey) {
  if (!DIFFICULTIES[diffKey]) return;
  currentDiff = diffKey;
  localStorage.setItem(DIFF_KEY, diffKey);
  bestScore = loadBestScore(currentDiff);
  beatBestThisRun = false;

  diffButtons.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.diff === diffKey);
  });

  // Reset run cleanly when switching modes
  bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
  pipes = [];
  frame = 0;
  score = 0;
  resetOrbs();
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

const stars = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 97) % W,
  y: (i * 53) % (H - GROUND_H - 120),
  size: i % 5 === 0 ? 4 : 2,
  yellow: i % 4 === 0,
}));

const cloudOrbs = [
  { x: 160, y: 150, speed: 0.55, collected: false, respawnTimer: 0 },
  { x: 290, y: 310, speed: 0.45, collected: false, respawnTimer: 0 },
  { x: 370, y: 455, speed: 0.6, collected: false, respawnTimer: 0 },
];

let popups = [];
let bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
let pipes = [];
let frame = 0;
let groundOffset = 0;
let score = 0;
let state = "start";

function cfg() {
  return DIFFICULTIES[currentDiff];
}

function awardScore(points, isBonus = false) {
  score += points;
  if (isBonus) {
    sfx.bonus();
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

function resetOrbs() {
  cloudOrbs.forEach((orb, i) => {
    orb.collected = false;
    orb.respawnTimer = 0;
    orb.x = W + i * 110;
    orb.y = 130 + i * 125;
  });
  popups = [];
}

function triggerGameOver() {
  if (state === "gameover") return;
  state = "gameover";
  sfx.hit();
}

function resetGame() {
  bird = { x: 96, y: 260, vy: 0, w: 34, h: 24 };
  pipes = [];
  frame = 0;
  score = 0;
  beatBestThisRun = false;
  resetOrbs();
  state = "playing";
}

function flap() {
  ensureAudio();
  if (state === "start" || state === "gameover") {
    resetGame();
  }
  bird.vy = FLAP;
  sfx.flap();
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
  const { gap } = cfg();
  const minTop = 70;
  const maxTop = H - GROUND_H - gap - 80;
  const top = Math.floor(Math.random() * (maxTop - minTop + 1)) + minTop;
  pipes.push({ x: W, top, gap, passed: false });
}

function update() {
  const { speed, spawnFrames, gravity, bonus } = cfg();

  for (const orb of cloudOrbs) {
    if (orb.collected) {
      orb.respawnTimer--;
      if (orb.respawnTimer <= 0) {
        orb.collected = false;
        orb.x = W + 30;
        orb.y = 110 + Math.random() * (H - GROUND_H - 220);
      }
      continue;
    }

    orb.x -= orb.speed * (speed / 2.6);
    if (orb.x < -50) {
      orb.x = W + 40;
      orb.y = 110 + Math.random() * (H - GROUND_H - 220);
    }
  }

  for (const p of popups) {
    p.y -= 1.1;
    p.life--;
  }
  popups = popups.filter((p) => p.life > 0);

  if (state === "playing") {
    frame++;
    groundOffset = (groundOffset + speed) % 36;

    bird.vy += gravity;
    bird.y += bird.vy;

    if (frame % spawnFrames === 0) spawnPipe();

    for (const orb of cloudOrbs) {
      if (orb.collected) continue;
      const dx = bird.x - orb.x;
      const dy = bird.y - orb.y;
      const hitDist = ORB_RADIUS + 16;
      if (dx * dx + dy * dy <= hitDist * hitDist) {
        orb.collected = true;
        orb.respawnTimer = 260;
        awardScore(bonus, true);
        popups.push({
          x: orb.x,
          y: orb.y - 10,
          text: `+${bonus}`,
          life: 48,
        });
      }
    }

    for (const pipe of pipes) {
      pipe.x -= speed;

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
    grad.addColorStop(0, "#11224a");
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
    grad.addColorStop(0, "#a8e6f5");
    grad.addColorStop(1, "#e8f8f5");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H - GROUND_H);
  }

  ctx.fillStyle = isDark ? "#5d7fa8" : "#f4fbfc";
  for (let x = 0; x <= W; x += 52) {
    ctx.beginPath();
    ctx.arc(x, H - GROUND_H - 92, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(0, H - GROUND_H - 92, W, 92);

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

  ctx.fillStyle = isDark ? "#15993b" : "#34c759";
  for (let x = 0; x <= W + 24; x += 32) {
    ctx.beginPath();
    ctx.arc(x, H - GROUND_H - 12, 20, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillRect(0, H - GROUND_H - 16, W, 16);

  for (const orb of cloudOrbs) {
    if (orb.collected) continue;
    const pulse = 1 + Math.sin(frame * 0.12) * 0.06;
    ctx.save();
    ctx.translate(orb.x, orb.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, Math.PI, 0);
    ctx.lineTo(18, 12);
    ctx.lineTo(8, 12);
    ctx.lineTo(4, 8);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-8, 12);
    ctx.lineTo(-18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeRect(-5, -4, 10, 10);
    ctx.fillStyle = "#111";
    ctx.fillRect(-2, -1, 4, 4);
    ctx.restore();
  }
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

function drawPipes() {
  for (const pipe of pipes) {
    drawPipeSegment(pipe.x, -4, PIPE_W, pipe.top + 4, true);
    const bottomY = pipe.top + pipe.gap;
    drawPipeSegment(pipe.x, bottomY, PIPE_W, H - GROUND_H - bottomY + 4, false);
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
    ctx.globalAlpha = Math.min(1, p.life / 20);
    drawRetroText(p.text, p.x, p.y, 22, "#fde047");
    ctx.restore();
  }
}

function drawHUD() {
  const { label, bonus } = cfg();

  ctx.save();
  ctx.translate(28, 28);
  ctx.fillStyle = "#f59e0b";
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 2;
  ctx.fillRect(-10, -8, 20, 15);
  ctx.strokeRect(-10, -8, 20, 15);
  ctx.fillStyle = "#ef4444";
  ctx.fillRect(6, 0, 8, 5);
  ctx.strokeRect(6, 0, 8, 5);
  ctx.restore();

  ctx.textAlign = "left";
  ctx.font = '900 18px "Courier New", monospace';
  ctx.strokeStyle = "#111";
  ctx.lineWidth = 4;
  ctx.strokeText("x 1", 48, 34);
  ctx.fillStyle = "#fff";
  ctx.fillText("x 1", 48, 34);

  ctx.font = '900 15px "Courier New", monospace';
  ctx.strokeText(`${label}  HI ${bestScore}`, 18, 62);
  ctx.fillStyle = "#fde047";
  ctx.fillText(`${label}  HI ${bestScore}`, 18, 62);

  if (state === "playing") {
    drawRetroText(String(score), W / 2, 74, 48);
  }

  if (state === "start") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.3)";
    ctx.fillRect(0, 0, W, H);
    drawRetroText("FLAPPY", W / 2, 190, 48);
    drawRetroText("BIRD", W / 2, 238, 48);
    drawRetroText(`${label} • BEST: ${bestScore}`, W / 2, 290, 20, "#fde047");
    drawRetroText(`ORB BONUS: +${bonus}`, W / 2, 322, 17, "#ffffff");
    drawRetroText("TAP OR SPACE", W / 2, 362, 20);
  }

  if (state === "gameover") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(0, 0, W, H);
    drawRetroText("GAME OVER", W / 2, 190, 40);
    if (beatBestThisRun) {
      drawRetroText("NEW BEST!", W / 2, 232, 20, "#fde047");
    }
    drawRetroText(`SCORE: ${score}`, W / 2, 278, 26);
    drawRetroText(`${label} BEST: ${bestScore}`, W / 2, 318, 22, "#fde047");
    drawRetroText("TAP TO RETRY", W / 2, 378, 20);
  }
}

function loop() {
  update();
  drawSkyAndBackground();
  drawPipes();
  drawGround();
  drawBird();
  drawPopups();
  drawHUD();
  requestAnimationFrame(loop);
}

setDifficulty(currentDiff);
loop();