const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");
const startBtn = document.getElementById("start-btn");
const statusEl = document.getElementById("status-value");
const scoreEl = document.getElementById("score-value");
const timeEl = document.getElementById("time-value");
const energyEl = document.getElementById("energy-value");
const energyBarEl = document.getElementById("energy-bar");
const energyUsageEl = document.getElementById("energy-usage");
const alignmentEl = document.getElementById("alignment-value");
const targetsEl = document.getElementById("targets-value");
const overlayEl = document.getElementById("game-overlay");
const overlayTitleEl = document.getElementById("overlay-title");
const overlayMessageEl = document.getElementById("overlay-message");
const overlayRestartBtn = document.getElementById("overlay-restart-btn");
const overlayMenuBtn = document.getElementById("overlay-menu-btn");

let gameEnded = false;

function showOverlay(title, message) {
  gameEnded = true;
  if (overlayTitleEl) overlayTitleEl.textContent = title;
  if (overlayMessageEl) overlayMessageEl.textContent = message;
  if (overlayEl) overlayEl.classList.remove("hidden");
}

function hideOverlay() {
  gameEnded = false;
  if (overlayEl) overlayEl.classList.add("hidden");
}

function restartGame() {
  initAudio();
  playTone(440, 0.18, "sawtooth", 0.04);
  hideOverlay();
  gameStarted = true;
  currentLevel = 1;
  elapsedTime = 0;
  score = 0;
  if (scoreEl) scoreEl.textContent = "0";
  if (timeEl) timeEl.textContent = "0s";
  loadLevel(currentLevel);
  resetPlayer();
  if (statusEl) statusEl.textContent = "Active";
  if (startBtn) startBtn.textContent = "Restart";
}

function returnToMainMenu() {
  hideOverlay();
  gameStarted = false;
  currentLevel = 1;
  elapsedTime = 0;
  score = 0;
  if (scoreEl) scoreEl.textContent = "0";
  if (timeEl) timeEl.textContent = "0s";
  loadLevel(currentLevel);
  resetPlayer();
  if (statusEl) statusEl.textContent = "Ready";
  if (startBtn) startBtn.textContent = "Start Game";
}

let width = 0;
let height = 0;
let time = 0;
let elapsedTime = 0;
let gameStarted = false;
let score = 0;
let currentLevel = 1;
let levelCompleteTimer = 0;
let levelRewardGiven = false;

// Lightweight Web Audio API sound engine
let audioCtx = null;
let lavaGain = null;

function initAudio() {
  if (audioCtx) {
    if (audioCtx.state === "suspended") audioCtx.resume();
    return;
  }
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  audioCtx = new AudioCtx();

  // Ambient low volcanic lava rumble using filtered noise
  const bufferSize = audioCtx.sampleRate * 2;
  const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  const noise = audioCtx.createBufferSource();
  noise.buffer = noiseBuffer;
  noise.loop = true;

  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 110;

  lavaGain = audioCtx.createGain();
  lavaGain.gain.value = 0.04;

  noise.connect(filter);
  filter.connect(lavaGain);
  lavaGain.connect(audioCtx.destination);
  noise.start();
}

function playTone(freq, duration = 0.14, type = "sine", volume = 0.06) {
  if (!audioCtx) return;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(volume, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

// Input state
const keys = {
  up: false,
  down: false,
  left: false,
  right: false,
  fire: false,
  focusNarrow: false,
  focusWide: false,
  tiltUp: false,
  tiltDown: false,
};

const mouse = {
  x: 0,
  y: 0,
  active: false,
  down: false,
};

// Collimator mechanism state
const collimator = {
  firing: false,
  focus: 0.5, // 0 = wide beam, 1 = tightly focused beam
  tilt: 0, // radians: rotates main collimator assembly & parallel rays
  beamLength: 420,
  energyDrainRate: 24,
  energyRegenRate: 18,
};

// Player character
const player = {
  x: 160,
  y: 260,
  vx: 0,
  vy: 0,
  radius: 18,
  accel: 1100,
  maxSpeed: 320,
  drag: 6,
  angle: 0,
  energy: 100,
  colliding: false,
};

// Cached procedural environment geometry
let basaltTop = [];
let basaltBottom = [];
let rocks = [];
let vents = [];
let lavaTubes = [];
let embers = [];
let basaltCrusts = [];
let beamParticles = [];
let targetApertures = [];
let polarityBlocks = [];
let draggedCrust = null;
let hoveredCrust = null;

function seededRandom(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildEnvironment() {
  const rand = seededRandom(1513);

  // Basalt ceiling and floor profiles
  basaltTop = [];
  basaltBottom = [];
  const step = 48;
  for (let x = -step; x <= width + step; x += step) {
    basaltTop.push({
      x,
      y: height * 0.08 + rand() * height * 0.1,
    });
    basaltBottom.push({
      x,
      y: height * 0.9 - rand() * height * 0.1,
    });
  }

  // Lava tubes carved across the background
  lavaTubes = [];
  const tubeCount = 3;
  for (let i = 0; i < tubeCount; i++) {
    const startY = height * (0.24 + i * 0.24 + (rand() - 0.5) * 0.06);
    const points = [];
    for (let x = 0; x <= width + 80; x += 80) {
      points.push({
        x,
        y: startY + Math.sin(x * 0.008 + i * 2.1) * (18 + rand() * 14),
      });
    }
    lavaTubes.push({
      points,
      thickness: 14 + rand() * 14,
      phase: rand() * Math.PI * 2,
    });
  }

  // Scattered basalt rocks
  rocks = [];
  const rockCount = Math.max(10, Math.floor((width * height) / 42000));
  for (let i = 0; i < rockCount; i++) {
    const r = 14 + rand() * 26;
    const x = rand() * width;
    const onTop = rand() > 0.5;
    const y = onTop
      ? height * 0.12 + rand() * height * 0.12
      : height * 0.78 + rand() * height * 0.14;
    const sides = 5 + Math.floor(rand() * 3);
    const vertices = [];
    for (let v = 0; v < sides; v++) {
      const angle = (v / sides) * Math.PI * 2;
      const dist = r * (0.72 + rand() * 0.42);
      vertices.push({
        dx: Math.cos(angle) * dist,
        dy: Math.sin(angle) * dist * 0.72,
      });
    }
    rocks.push({ x, y, vertices });
  }

  // Glowing cycling basalt vents
  vents = [];
  const ventCount = Math.max(4, Math.floor(width / 220));
  for (let i = 0; i < ventCount; i++) {
    vents.push({
      x: (i + 0.5) * (width / ventCount) + (rand() - 0.5) * 70,
      y: height * (0.83 + rand() * 0.08),
      radius: 26 + rand() * 22,
      phase: rand() * 6,
      cycleDuration: 4.5 + rand() * 2.5,
      state: "idle", // "idle" | "warning" | "erupting"
      plumeHeight: 0,
    });
  }

  // Rising ambient embers
  embers = [];
  for (let i = 0; i < 36; i++) {
    embers.push({
      x: rand() * width,
      y: rand() * height,
      size: 1.2 + rand() * 2.2,
      speed: 14 + rand() * 28,
      drift: (rand() - 0.5) * 16,
      alpha: 0.35 + rand() * 0.55,
      phase: rand() * Math.PI * 2,
    });
  }

  // Level 1 (Tutorial Room): simple basalt structures & one target aperture
  loadLevel(currentLevel);
}

function loadLevel(level) {
  levelCompleteTimer = 0;
  levelRewardGiven = false;
  if (level === 1) {
    // Start slightly tilted so players learn to align the collimator
    collimator.tilt = -0.22;
    collimator.focus = 0.25;
    basaltCrusts = [
      { id: 1, x: width * 0.42, y: height * 0.28, w: 96, h: 30, heat: 0, integrity: 100 },
      { id: 2, x: width * 0.62, y: height * 0.72, w: 96, h: 30, heat: 0, integrity: 100 },
    ];
    targetApertures = [
      { id: 1, y: height * 0.5, gap: 54, charge: 0, glow: 0 },
    ];
    polarityBlocks = [
      { id: 1, x: width * 0.5, y: height * 0.25, size: 40, polarity: 1 },
      { id: 2, x: width * 0.5, y: height * 0.75, size: 40, polarity: -1 },
    ];
  } else {
    // Level 2: Split lava-tube lanes with central basalt divider & two target apertures
    collimator.tilt = 0;
    collimator.focus = 0.5;
    basaltCrusts = [
      // Central divider splitting upper & lower lanes
      { id: 1, x: width * 0.52, y: height * 0.5, w: Math.max(150, width * 0.24), h: 42, heat: 0, integrity: 100 },
      // Upper lane baffle
      { id: 2, x: width * 0.34, y: height * 0.28, w: 96, h: 30, heat: 0, integrity: 100 },
      // Lower lane baffle
      { id: 3, x: width * 0.72, y: height * 0.72, w: 96, h: 30, heat: 0, integrity: 100 },
      // Outer upper guard slab
      { id: 4, x: width * 0.76, y: height * 0.26, w: 86, h: 28, heat: 0, integrity: 100 },
    ];
    targetApertures = [
      { id: 1, y: height * 0.3, gap: 44, charge: 0, glow: 0 },
      { id: 2, y: height * 0.7, gap: 44, charge: 0, glow: 0 },
    ];
    polarityBlocks = [
      { id: 1, x: width * 0.36, y: height * 0.22, size: 38, polarity: 1 },
      { id: 2, x: width * 0.36, y: height * 0.78, size: 38, polarity: -1 },
      { id: 3, x: width * 0.56, y: height * 0.26, size: 38, polarity: -1 },
      { id: 4, x: width * 0.56, y: height * 0.74, size: 38, polarity: 1 },
      { id: 5, x: width * 0.78, y: height * 0.28, size: 38, polarity: 1 },
      { id: 6, x: width * 0.78, y: height * 0.72, size: 38, polarity: -1 },
    ];
  }
}

function resizeCanvas() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  width = Math.max(1, Math.floor(rect.width));
  height = Math.max(1, Math.floor(rect.height));

  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  buildEnvironment();
  if (!gameStarted) {
    resetPlayer();
  }
}

function resetPlayer() {
  player.x = Math.min(180, width * 0.2);
  player.y = height * 0.5;
  player.vx = 0;
  player.vy = 0;
  player.angle = 0;
  player.energy = 100;
  player.colliding = false;
  collimator.firing = false;
  collimator.focus = 0.5;
  if (energyEl) energyEl.textContent = "100%";
}

function sampleWallY(profile, x) {
  if (profile.length === 0) return 0;
  for (let i = 0; i < profile.length - 1; i++) {
    const a = profile[i];
    const b = profile[i + 1];
    if (x >= a.x && x <= b.x) {
      const t = (x - a.x) / (b.x - a.x || 1);
      return a.y + (b.y - a.y) * t;
    }
  }
  return profile[profile.length - 1].y;
}

function updatePlayer(dt) {
  player.colliding = false;

  let ax = 0;
  let ay = 0;
  if (keys.left) ax -= 1;
  if (keys.right) ax += 1;
  if (keys.up) ay -= 1;
  if (keys.down) ay += 1;

  if (ax !== 0 || ay !== 0) {
    const len = Math.hypot(ax, ay);
    ax /= len;
    ay /= len;
    player.vx += ax * player.accel * dt;
    player.vy += ay * player.accel * dt;
  }

  // Apply drag
  const damp = Math.exp(-player.drag * dt);
  player.vx *= damp;
  player.vy *= damp;

  // Clamp max speed
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > player.maxSpeed) {
    const scale = player.maxSpeed / speed;
    player.vx *= scale;
    player.vy *= scale;
  }

  // Integrate position
  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Aim toward mouse cursor when active, otherwise follow velocity
  if (mouse.active) {
    player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  } else if (speed > 8) {
    player.angle = Math.atan2(player.vy, player.vx);
  }

  // Adjust collimator focus with Q / E keys
  if (keys.focusNarrow) {
    collimator.focus = Math.min(1, collimator.focus + dt * 0.9);
  }
  if (keys.focusWide) {
    collimator.focus = Math.max(0, collimator.focus - dt * 0.9);
  }

  // Adjust main collimator alignment tilt with Z / X keys
  const maxTilt = 0.45;
  if (keys.tiltUp) {
    collimator.tilt = Math.max(-maxTilt, collimator.tilt - dt * 0.85);
  }
  if (keys.tiltDown) {
    collimator.tilt = Math.min(maxTilt, collimator.tilt + dt * 0.85);
  }

  // Operate collimator beam (Space or Left Mouse Button) with level-based resource restrictions
  const wantsFire = keys.fire || mouse.down;
  const moveUsage = speed > 18 ? (speed / player.maxSpeed) * (currentLevel === 2 ? 6.5 : 4) : 0;
  const baseDrain = currentLevel === 2 ? 30 : collimator.energyDrainRate;
  const baseRegen = currentLevel === 2 ? 11 : collimator.energyRegenRate;

  // Count active stable bridges in Level 2 for subtle upkeep drain
  let bridgeUpkeep = 0;
  if (currentLevel === 2) {
    const maxBridgeDist = Math.max(260, Math.min(width, height) * 0.72);
    for (let i = 0; i < polarityBlocks.length; i++) {
      for (let j = i + 1; j < polarityBlocks.length; j++) {
        const a = polarityBlocks[i];
        const b = polarityBlocks[j];
        if (a.polarity !== b.polarity && Math.hypot(b.x - a.x, b.y - a.y) <= maxBridgeDist) {
          bridgeUpkeep += 1.2;
        }
      }
    }
  }

  let drainRate = moveUsage + bridgeUpkeep;
  if (wantsFire && player.energy > 1) {
    collimator.firing = true;
    drainRate += baseDrain * (0.7 + collimator.focus * 0.6);
    player.energy = Math.max(0, player.energy - drainRate * dt);
  } else {
    collimator.firing = false;
    player.energy = Math.max(
      0,
      Math.min(100, player.energy + (baseRegen - moveUsage - bridgeUpkeep) * dt)
    );
  }

  const pct = Math.round(player.energy);
  if (energyEl) {
    energyEl.textContent = `${pct}%`;
  }
  if (energyBarEl) {
    energyBarEl.style.width = `${pct}%`;
    energyBarEl.classList.toggle("low", pct < 25);
  }
  if (energyUsageEl) {
    const net = wantsFire && player.energy > 1 ? -drainRate : baseRegen - moveUsage - bridgeUpkeep;
    energyUsageEl.textContent = `${net >= 0 ? "+" : ""}${net.toFixed(1)} /s`;
  }

  // Left & right canvas boundary collision
  if (player.x - player.radius < 0) {
    player.x = player.radius;
    player.vx = Math.abs(player.vx) * 0.35;
    player.colliding = true;
  } else if (player.x + player.radius > width) {
    player.x = width - player.radius;
    player.vx = -Math.abs(player.vx) * 0.35;
    player.colliding = true;
  }

  // Top & bottom basalt wall collision
  const topY = sampleWallY(basaltTop, player.x);
  const botY = sampleWallY(basaltBottom, player.x);
  if (player.y - player.radius < topY) {
    player.y = topY + player.radius;
    player.vy = Math.abs(player.vy) * 0.35;
    player.colliding = true;
  } else if (player.y + player.radius > botY) {
    player.y = botY - player.radius;
    player.vy = -Math.abs(player.vy) * 0.35;
    player.colliding = true;
  }

  // Rock collision (circle approximation)
  for (const rock of rocks) {
    const dx = player.x - rock.x;
    const dy = player.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const rockRadius = 20;
    const minDist = player.radius + rockRadius;
    if (dist > 0 && dist < minDist) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = rock.x + nx * minDist;
      player.y = rock.y + ny * minDist;

      const dot = player.vx * nx + player.vy * ny;
      if (dot < 0) {
        player.vx -= 1.35 * dot * nx;
        player.vy -= 1.35 * dot * ny;
      }
      player.colliding = true;
    }
  }

  // Basalt-crust collision (axis-aligned box vs circle)
  for (const crust of basaltCrusts) {
    const halfW = crust.w / 2;
    const halfH = crust.h / 2;
    const closestX = Math.max(crust.x - halfW, Math.min(player.x, crust.x + halfW));
    const closestY = Math.max(crust.y - halfH, Math.min(player.y, crust.y + halfH));
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const dist = Math.hypot(dx, dy);

    if (dist > 0 && dist < player.radius) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = closestX + nx * player.radius;
      player.y = closestY + ny * player.radius;
      const dot = player.vx * nx + player.vy * ny;
      if (dot < 0) {
        player.vx -= 1.3 * dot * nx;
        player.vy -= 1.3 * dot * ny;
      }
      player.colliding = true;
    }
  }

  // Polarity block collision (box vs circle)
  for (const block of polarityBlocks) {
    const half = block.size / 2;
    const closestX = Math.max(block.x - half, Math.min(player.x, block.x + half));
    const closestY = Math.max(block.y - half, Math.min(player.y, block.y + half));
    const dx = player.x - closestX;
    const dy = player.y - closestY;
    const dist = Math.hypot(dx, dy);

    if (dist > 0 && dist < player.radius) {
      const nx = dx / dist;
      const ny = dy / dist;
      player.x = closestX + nx * player.radius;
      player.y = closestY + ny * player.radius;
      const dot = player.vx * nx + player.vy * ny;
      if (dot < 0) {
        player.vx -= 1.35 * dot * nx;
        player.vy -= 1.35 * dot * ny;
      }
      player.colliding = true;
    }
  }

  // Stable bridge collision (segment vs circle for opposite-polarity pairs)
  const bridgeHalfThickness = 5;
  for (let i = 0; i < polarityBlocks.length; i++) {
    for (let j = i + 1; j < polarityBlocks.length; j++) {
      const a = polarityBlocks[i];
      const b = polarityBlocks[j];
      if (a.polarity === b.polarity) continue;

      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abLenSq = abx * abx + aby * aby || 1;
      const t = Math.max(0, Math.min(1, ((player.x - a.x) * abx + (player.y - a.y) * aby) / abLenSq));
      const closestX = a.x + abx * t;
      const closestY = a.y + aby * t;
      const dx = player.x - closestX;
      const dy = player.y - closestY;
      const dist = Math.hypot(dx, dy);
      const minDist = player.radius + bridgeHalfThickness;

      if (dist > 0 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        player.x = closestX + nx * minDist;
        player.y = closestY + ny * minDist;
        const dot = player.vx * nx + player.vy * ny;
        if (dot < 0) {
          player.vx -= 1.25 * dot * nx;
          player.vy -= 1.25 * dot * ny;
        }
        player.colliding = true;
      }
    }
  }
}

function updateBasaltCrusts(dt) {
  const beamStartX = player.x + Math.cos(player.angle) * (player.radius + 6);
  const beamStartY = player.y + Math.sin(player.angle) * (player.radius + 6);
  const beamLen = collimator.beamLength * (0.75 + collimator.focus * 0.45);
  const beamDirX = Math.cos(player.angle);
  const beamDirY = Math.sin(player.angle);

  for (const crust of basaltCrusts) {
    let hit = false;
    if (collimator.firing) {
      const toX = crust.x - beamStartX;
      const toY = crust.y - beamStartY;
      const proj = toX * beamDirX + toY * beamDirY;
      if (proj > 0 && proj < beamLen) {
        const perp = Math.abs(toX * -beamDirY + toY * beamDirX);
        const hitRadius = Math.max(crust.w, crust.h) * 0.48 + (24 - collimator.focus * 14);
        if (perp < hitRadius) {
          hit = true;
        }
      }
    }

    if (hit) {
      const heatRate = 0.7 + collimator.focus * 0.9;
      crust.heat = Math.min(1, crust.heat + heatRate * dt);
    } else {
      crust.heat = Math.max(0, crust.heat - 0.35 * dt);
    }
  }
}

function drawBasaltCrusts() {
  for (const crust of basaltCrusts) {
    const hw = crust.w / 2;
    const hh = crust.h / 2;
    const isHovered = hoveredCrust === crust || draggedCrust === crust;

    ctx.save();
    ctx.translate(crust.x, crust.y);

    // Ambient lava glow when heated or hovered
    if (crust.heat > 0.02 || isHovered) {
      ctx.shadowColor = `rgba(255, 110, 24, ${0.4 + crust.heat * 0.6})`;
      ctx.shadowBlur = 12 + crust.heat * 18;
    }

    // Layered basalt slab body
    ctx.beginPath();
    ctx.moveTo(-hw + 8, -hh);
    ctx.lineTo(hw - 10, -hh + 3);
    ctx.lineTo(hw, 0);
    ctx.lineTo(hw - 8, hh);
    ctx.lineTo(-hw + 12, hh - 2);
    ctx.lineTo(-hw, 2);
    ctx.closePath();

    const slabGrad = ctx.createLinearGradient(0, -hh, 0, hh);
    slabGrad.addColorStop(0, "#2a1b1a");
    slabGrad.addColorStop(0.5, "#190f0f");
    slabGrad.addColorStop(1, "#0d0707");
    ctx.fillStyle = slabGrad;
    ctx.fill();

    ctx.strokeStyle =
      crust.heat > 0.1
        ? `rgba(255, ${Math.round(110 + crust.heat * 110)}, 40, ${0.6 + crust.heat * 0.4})`
        : isHovered
          ? "#ffae34"
          : "rgba(217, 70, 32, 0.55)";
    ctx.lineWidth = isHovered ? 2.5 : 1.8;
    ctx.stroke();

    // Glowing magma fissure across the crust when heated
    if (crust.heat > 0.05) {
      ctx.shadowBlur = 0;
      ctx.strokeStyle = `rgba(255, 180, 60, ${crust.heat * 0.9})`;
      ctx.lineWidth = 1.5 + crust.heat * 1.5;
      ctx.beginPath();
      ctx.moveTo(-hw * 0.6, -2);
      ctx.lineTo(-hw * 0.15, 5);
      ctx.lineTo(hw * 0.2, -4);
      ctx.lineTo(hw * 0.55, 3);
      ctx.stroke();
    }

    // Interactive control point handle at center
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(0, 0, isHovered ? 8 : 6.5, 0, Math.PI * 2);
    ctx.fillStyle = isHovered ? "#ffae34" : "#2e120e";
    ctx.fill();
    ctx.strokeStyle = isHovered ? "#fff2b8" : "#ff6a1a";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();
  }
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.rotate(player.angle);

  const speed = Math.hypot(player.vx, player.vy);

  // Thruster flame when moving
  if (speed > 18) {
    const flameLen = 12 + Math.min(18, speed * 0.05) + Math.sin(time * 35) * 3;
    const flameGrad = ctx.createLinearGradient(-player.radius, 0, -player.radius - flameLen, 0);
    flameGrad.addColorStop(0, "rgba(255, 224, 110, 0.95)");
    flameGrad.addColorStop(0.5, "rgba(255, 106, 26, 0.85)");
    flameGrad.addColorStop(1, "rgba(217, 38, 28, 0)");

    ctx.fillStyle = flameGrad;
    ctx.beginPath();
    ctx.moveTo(-player.radius + 4, -6);
    ctx.lineTo(-player.radius - flameLen, 0);
    ctx.lineTo(-player.radius + 4, 6);
    ctx.closePath();
    ctx.fill();
  }

  // Soft outer glow (flashes brighter on collision)
  const glowColor = player.colliding
    ? "rgba(255, 80, 40, 0.55)"
    : "rgba(255, 165, 50, 0.35)";
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, player.radius * 1.9);
  aura.addColorStop(0, glowColor);
  aura.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Main collimator craft hull
  ctx.beginPath();
  ctx.moveTo(player.radius + 4, 0);
  ctx.lineTo(-player.radius * 0.65, -player.radius * 0.78);
  ctx.lineTo(-player.radius * 0.9, 0);
  ctx.lineTo(-player.radius * 0.65, player.radius * 0.78);
  ctx.closePath();

  const hullGrad = ctx.createLinearGradient(-player.radius, 0, player.radius, 0);
  hullGrad.addColorStop(0, "#2b1615");
  hullGrad.addColorStop(0.5, "#5c2720");
  hullGrad.addColorStop(1, "#ffae34");
  ctx.fillStyle = hullGrad;
  ctx.fill();
  ctx.strokeStyle = player.colliding ? "#ff4d2e" : "#ffd27a";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Glowing magma core
  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = "#fff1b8";
  ctx.fill();
  ctx.strokeStyle = "#ff6a1a";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Collimator aperture lens ring at nose
  const spreadAngle = 0.42 - collimator.focus * 0.28;
  ctx.beginPath();
  ctx.arc(player.radius + 4, 0, 10, -spreadAngle, spreadAngle);
  ctx.strokeStyle = collimator.firing ? "#fff2a8" : "rgba(255, 174, 52, 0.7)";
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.restore();
}

function drawCollimatorBeam() {
  if (!collimator.firing) return;

  const startX = player.x + Math.cos(player.angle) * (player.radius + 6);
  const startY = player.y + Math.sin(player.angle) * (player.radius + 6);
  const length = collimator.beamLength * (0.75 + collimator.focus * 0.45);
  const halfWidthEnd = 28 - collimator.focus * 20; // wide vs narrow beam
  const endX = startX + Math.cos(player.angle) * length;
  const endY = startY + Math.sin(player.angle) * length;

  ctx.save();
  ctx.translate(startX, startY);
  ctx.rotate(player.angle);

  const flicker = 0.88 + Math.sin(time * 48) * 0.12;
  const beamGrad = ctx.createLinearGradient(0, 0, length, 0);
  beamGrad.addColorStop(0, `rgba(255, 240, 160, ${0.9 * flicker})`);
  beamGrad.addColorStop(0.35, `rgba(255, 128, 30, ${0.65 * flicker})`);
  beamGrad.addColorStop(1, "rgba(217, 38, 28, 0)");

  // Outer focused cone
  ctx.fillStyle = beamGrad;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(length, -halfWidthEnd);
  ctx.lineTo(length, halfWidthEnd);
  ctx.lineTo(0, 4);
  ctx.closePath();
  ctx.fill();

  // Inner hot plasma core
  ctx.strokeStyle = `rgba(255, 248, 210, ${0.85 * flicker})`;
  ctx.lineWidth = 2 + collimator.focus * 2.5;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length * 0.85, 0);
  ctx.stroke();

  ctx.restore();

  // Subtle reticle at end of aim
  if (mouse.active) {
    ctx.save();
    ctx.strokeStyle = "rgba(255, 210, 100, 0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(endX, endY, 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawBackdrop() {
  const bg = ctx.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, "#0b0506");
  bg.addColorStop(0.5, "#1d0a08");
  bg.addColorStop(1, "#0d0404");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle central molten haze
  const haze = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    20,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.6
  );
  haze.addColorStop(0, "rgba(255, 90, 20, 0.14)");
  haze.addColorStop(0.6, "rgba(180, 30, 15, 0.06)");
  haze.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, width, height);
}

function drawLavaTubes() {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const tube of lavaTubes) {
    const pulse = 0.78 + Math.sin(time * 2 + tube.phase) * 0.22;

    // Dark recessed channel
    ctx.beginPath();
    tube.points.forEach((p, idx) => {
      if (idx === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = "#2b0c09";
    ctx.lineWidth = tube.thickness + 10;
    ctx.stroke();

    // Glowing red outer magma
    ctx.strokeStyle = `rgba(217, 45, 22, ${0.42 * pulse})`;
    ctx.lineWidth = tube.thickness + 2;
    ctx.stroke();

    // Bright orange core
    ctx.strokeStyle = `rgba(255, 118, 28, ${0.55 * pulse})`;
    ctx.lineWidth = tube.thickness * 0.52;
    ctx.stroke();

    // Hot yellow inner stream
    ctx.strokeStyle = `rgba(255, 206, 92, ${0.38 * pulse})`;
    ctx.lineWidth = tube.thickness * 0.2;
    ctx.stroke();
  }
  ctx.restore();
}

function drawBasaltWalls() {
  // Top basalt wall
  ctx.beginPath();
  ctx.moveTo(0, 0);
  basaltTop.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(width, 0);
  ctx.closePath();

  const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.22);
  topGrad.addColorStop(0, "#090506");
  topGrad.addColorStop(0.75, "#190f10");
  topGrad.addColorStop(1, "#3b1710");
  ctx.fillStyle = topGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 92, 24, 0.28)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Bottom basalt wall
  ctx.beginPath();
  ctx.moveTo(0, height);
  basaltBottom.forEach((p) => ctx.lineTo(p.x, p.y));
  ctx.lineTo(width, height);
  ctx.closePath();

  const botGrad = ctx.createLinearGradient(0, height * 0.78, 0, height);
  botGrad.addColorStop(0, "#3b1710");
  botGrad.addColorStop(0.3, "#190f10");
  botGrad.addColorStop(1, "#090506");
  ctx.fillStyle = botGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 110, 32, 0.35)";
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawGlowingVents() {
  for (const vent of vents) {
    const speedMult = currentLevel === 2 ? 1.6 : 1;
    const cycle = (time * speedMult + vent.phase) % vent.cycleDuration;
    const warningStart = vent.cycleDuration * 0.55;
    const eruptStart = vent.cycleDuration * 0.72;
    const maxPlume = currentLevel === 2 ? height * 0.68 : height * 0.52;

    if (cycle >= eruptStart) {
      vent.state = "erupting";
      vent.plumeHeight = Math.min(maxPlume, vent.plumeHeight + 360 * 0.016);
    } else if (cycle >= warningStart) {
      vent.state = "warning";
      vent.plumeHeight = Math.max(0, vent.plumeHeight - 280 * 0.016);
    } else {
      vent.state = "idle";
      vent.plumeHeight = Math.max(0, vent.plumeHeight - 280 * 0.016);
    }

    const pulse =
      vent.state === "warning"
        ? 0.6 + Math.sin(time * 22 + vent.phase) * 0.4
        : 0.72 + Math.sin(time * 2.8 + vent.phase) * 0.28;

    // Erupting molten plume hazard
    if (vent.plumeHeight > 4) {
      const plumeW = vent.radius * 0.72;
      const plumeGrad = ctx.createLinearGradient(
        vent.x,
        vent.y,
        vent.x,
        vent.y - vent.plumeHeight
      );
      plumeGrad.addColorStop(0, "rgba(255, 232, 130, 0.85)");
      plumeGrad.addColorStop(0.45, "rgba(255, 96, 20, 0.62)");
      plumeGrad.addColorStop(1, "rgba(217, 38, 28, 0)");

      ctx.fillStyle = plumeGrad;
      ctx.beginPath();
      ctx.moveTo(vent.x - plumeW, vent.y);
      ctx.lineTo(vent.x - plumeW * 0.45, vent.y - vent.plumeHeight);
      ctx.lineTo(vent.x + plumeW * 0.45, vent.y - vent.plumeHeight);
      ctx.lineTo(vent.x + plumeW, vent.y);
      ctx.closePath();
      ctx.fill();

      // Player hazard collision with erupting vent plume
      if (
        gameStarted &&
        Math.abs(player.x - vent.x) < plumeW * 0.65 + player.radius &&
        player.y + player.radius > vent.y - vent.plumeHeight &&
        player.y - player.radius < vent.y
      ) {
        player.vy -= 520 * 0.016;
        player.energy = Math.max(0, player.energy - 16 * 0.016);
        player.colliding = true;
      }
    }

    const glow = ctx.createRadialGradient(
      vent.x,
      vent.y,
      2,
      vent.x,
      vent.y,
      vent.radius * 2.1
    );
    glow.addColorStop(0, `rgba(255, 210, 90, ${0.85 * pulse})`);
    glow.addColorStop(0.3, `rgba(255, 96, 20, ${0.55 * pulse})`);
    glow.addColorStop(0.7, `rgba(190, 26, 16, ${0.2 * pulse})`);
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(vent.x, vent.y, vent.radius * 2.1, 0, Math.PI * 2);
    ctx.fill();

    // Vent crack
    ctx.fillStyle = "#0e0606";
    ctx.beginPath();
    ctx.ellipse(vent.x, vent.y + 4, vent.radius * 0.55, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle =
      vent.state === "erupting"
        ? "#fff2a8"
        : `rgba(255, 150, 48, ${0.8 * pulse})`;
    ctx.lineWidth = vent.state === "warning" ? 2.4 : 1.5;
    ctx.stroke();
  }
}

function drawRocks() {
  for (const rock of rocks) {
    ctx.beginPath();
    rock.vertices.forEach((v, idx) => {
      const px = rock.x + v.dx;
      const py = rock.y + v.dy;
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();

    ctx.fillStyle = "#160d0e";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 100, 28, 0.25)";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function drawEmbers(dt) {
  for (const ember of embers) {
    ember.y -= ember.speed * dt;
    ember.x += Math.sin(time * 1.5 + ember.phase) * ember.drift * dt;

    if (ember.y < -10) {
      ember.y = height + 10;
      ember.x = Math.random() * width;
    }

    const flicker = 0.6 + Math.sin(time * 4 + ember.phase) * 0.4;
    ctx.fillStyle = `rgba(255, 168, 56, ${ember.alpha * flicker})`;
    ctx.beginPath();
    ctx.arc(ember.x, ember.y, ember.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function updateBeamParticles(dt) {
  const originX = 76;
  const originY = height * 0.5;
  const spread = (1 - collimator.focus) * 0.36; // narrows as focus increases

  const spawnCount = beamParticles.length < 180 ? 3 : 0;
  for (let i = 0; i < spawnCount; i++) {
    const angle = (Math.random() - 0.5) * spread * 2;
    const speed = 260 + collimator.focus * 180 + Math.random() * 60;
    beamParticles.push({
      x: originX,
      y: originY + (Math.random() - 0.5) * (6 + (1 - collimator.focus) * 14),
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 1,
      size: 2.2 + Math.random() * 2.2,
    });
  }

  for (let i = beamParticles.length - 1; i >= 0; i--) {
    const p = beamParticles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt * 0.55;

    for (const crust of basaltCrusts) {
      if (
        p.x > crust.x - crust.w / 2 &&
        p.x < crust.x + crust.w / 2 &&
        p.y > crust.y - crust.h / 2 &&
        p.y < crust.y + crust.h / 2
      ) {
        p.life = 0;
        crust.heat = Math.min(1, crust.heat + 0.015);
        break;
      }
    }

    // Apply subtle deflection from nearby polarity blocks
    for (const block of polarityBlocks) {
      const dx = p.x - block.x;
      const dy = p.y - block.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 110 && dist > 1) {
        const force = (1 - dist / 110) * 260 * block.polarity;
        p.vy += force * dt;
      }
    }

    if (p.life <= 0 || p.x > width + 20 || p.y < 0 || p.y > height) {
      beamParticles.splice(i, 1);
    }
  }
}

function drawCollimatorAssembly() {
  const cx = 46;
  const cy = height * 0.5;
  const gap = 8 + (1 - collimator.focus) * 26;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(collimator.tilt);

  ctx.fillStyle = "#1c1212";
  ctx.strokeStyle = "#6e2218";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-36, -64, 52, 128, 8);
  ctx.fill();
  ctx.stroke();

  const corePulse = 0.8 + Math.sin(time * 8) * 0.2;
  const coreGrad = ctx.createRadialGradient(-8, 0, 4, -8, 0, 32);
  coreGrad.addColorStop(0, `rgba(255, 240, 150, ${0.95 * corePulse})`);
  coreGrad.addColorStop(0.5, `rgba(255, 108, 24, ${0.7 * corePulse})`);
  coreGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(-8, 0, 32, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#2b1c1b";
  ctx.strokeStyle = "#ff8528";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, -gap - 24);
  ctx.lineTo(36, -gap - 6);
  ctx.lineTo(36, -gap);
  ctx.lineTo(10, -gap - 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(10, gap + 24);
  ctx.lineTo(36, gap + 6);
  ctx.lineTo(36, gap);
  ctx.lineTo(10, gap + 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function drawBeamParticles() {
  for (const p of beamParticles) {
    ctx.fillStyle = `rgba(255, ${Math.round(130 + p.life * 110)}, ${Math.round(40 + p.life * 80)}, ${Math.max(0, p.life * 0.85)})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawParallelRays(dt) {
  const cx = 46;
  const cy = height * 0.5;
  const targetX = width - 44;
  const dirX = Math.cos(collimator.tilt);
  const dirY = Math.sin(collimator.tilt);
  const perpX = -dirY;
  const perpY = dirX;
  const gap = 8 + (1 - collimator.focus) * 26;
  const rayOffsets = [-32, -24, -16, -8, 0, 8, 16, 24, 32];

  // Reset target glow and track hits per aperture
  const apHits = targetApertures.map(() => 0);
  for (const ap of targetApertures) {
    ap.glow = Math.max(0, ap.glow - dt * 2.5);
  }

  let raysReachedTarget = 0;

  ctx.save();
  for (const offset of rayOffsets) {
    const passesCollimator = Math.abs(offset) <= gap;
    const startX = cx + perpX * offset - dirX * 26;
    const startY = cy + perpY * offset - dirY * 26;
    const exitX = cx + perpX * offset + dirX * 36;
    const exitY = cy + perpY * offset + dirY * 36;

    let endX = exitX;
    let endY = exitY;

    if (passesCollimator) {
      const distToTarget = (targetX - exitX) / (dirX || 0.001);
      let maxDist = Math.max(0, distToTarget);

      // Clip against basalt crusts along ray direction
      for (const crust of basaltCrusts) {
        const stepSize = 14;
        for (let d = 0; d < maxDist; d += stepSize) {
          const px = exitX + dirX * d;
          const py = exitY + dirY * d;
          if (
            px > crust.x - crust.w / 2 &&
            px < crust.x + crust.w / 2 &&
            py > crust.y - crust.h / 2 &&
            py < crust.y + crust.h / 2
          ) {
            maxDist = d;
            crust.heat = Math.min(1, crust.heat + 0.04 * dt);
            break;
          }
        }
      }

      // Clip against erupting basalt vent plumes (dynamic pathway challenge)
      for (const vent of vents) {
        if (vent.plumeHeight < 12) continue;
        const plumeHalfW = vent.radius * 0.55;
        for (let d = 0; d < maxDist; d += 14) {
          const px = exitX + dirX * d;
          const py = exitY + dirY * d;
          if (
            Math.abs(px - vent.x) < plumeHalfW &&
            py > vent.y - vent.plumeHeight &&
            py < vent.y
          ) {
            maxDist = d;
            break;
          }
        }
      }

      endX = exitX + dirX * maxDist;
      endY = exitY + dirY * maxDist;

      // Check if ray reaches a target aperture
      if (maxDist >= distToTarget - 2) {
        for (let ai = 0; ai < targetApertures.length; ai++) {
          const ap = targetApertures[ai];
          if (Math.abs(endY - ap.y) <= ap.gap / 2) {
            raysReachedTarget += 1;
            apHits[ai] += 1;
            ap.glow = 1;
            endX = width;
            endY = exitY + dirY * ((width - exitX) / (dirX || 0.001));
          }
        }
      }
    }

    // Draw ray line
    const grad = ctx.createLinearGradient(startX, startY, endX, endY);
    grad.addColorStop(0, "rgba(255, 220, 120, 0.3)");
    grad.addColorStop(0.5, passesCollimator ? "rgba(255, 130, 36, 0.72)" : "rgba(217, 45, 22, 0.35)");
    grad.addColorStop(1, "rgba(255, 240, 160, 0.85)");

    ctx.strokeStyle = grad;
    ctx.lineWidth = passesCollimator ? 2 : 1.3;
    ctx.setLineDash(passesCollimator ? [10, 6] : [4, 6]);
    ctx.lineDashOffset = -time * 120;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Small spark where blocked
    if (endX < width - 2) {
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffae34";
      ctx.beginPath();
      ctx.arc(endX, endY, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Draw target apertures on right edge with charge indicators
  for (let ai = 0; ai < targetApertures.length; ai++) {
    const ap = targetApertures[ai];
    if (apHits[ai] > 0) {
      ap.charge = Math.min(100, ap.charge + apHits[ai] * 14 * dt);
      if (ap.charge >= 100) ap.locked = true;
    } else if (!ap.locked) {
      const decay = currentLevel === 2 ? 12 : 8;
      ap.charge = Math.max(0, ap.charge - decay * dt);
    }

    const charged = ap.charge >= 100;
    ctx.save();
    ctx.fillStyle = "#190f10";
    ctx.strokeStyle = charged ? "#fff2a8" : ap.glow > 0.1 ? "#ffae34" : "#6e2218";
    ctx.lineWidth = 2;

    // Upper & lower aperture walls
    ctx.fillRect(targetX, ap.y - ap.gap / 2 - 36, 14, 36);
    ctx.strokeRect(targetX, ap.y - ap.gap / 2 - 36, 14, 36);
    ctx.fillRect(targetX, ap.y + ap.gap / 2, 14, 36);
    ctx.strokeRect(targetX, ap.y + ap.gap / 2, 14, 36);

    // Glow inside aperture when rays hit or charged
    if (ap.glow > 0.05 || charged) {
      const intensity = charged ? 0.9 : ap.glow * 0.7;
      const g = ctx.createRadialGradient(targetX + 7, ap.y, 2, targetX + 7, ap.y, ap.gap);
      g.addColorStop(0, `rgba(255, 230, 120, ${intensity})`);
      g.addColorStop(1, "rgba(255, 90, 20, 0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(targetX + 7, ap.y, ap.gap, 0, Math.PI * 2);
      ctx.fill();
    }

    // Vertical charge bar beside aperture
    const barH = ap.gap;
    const barX = targetX + 20;
    const barY = ap.y - barH / 2;
    ctx.fillStyle = "#12090a";
    ctx.fillRect(barX, barY, 8, barH);
    const fillH = (ap.charge / 100) * barH;
    ctx.fillStyle = charged ? "#fff2a8" : "#ff8528";
    ctx.fillRect(barX, barY + (barH - fillH), 8, fillH);
    ctx.strokeStyle = "rgba(255, 174, 52, 0.5)";
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, 8, barH);

    ctx.restore();
  }

  if (gameStarted && raysReachedTarget > 0) {
    score += raysReachedTarget * 10 * dt;
    if (scoreEl) scoreEl.textContent = String(Math.floor(score));
  }

  // Update HUD: beam alignment angle & target completion status
  if (alignmentEl) {
    const deg = (collimator.tilt * 180) / Math.PI;
    alignmentEl.textContent = `${deg >= 0 ? "+" : ""}${deg.toFixed(1)}°`;
  }
  if (targetsEl) {
    const completed = targetApertures.filter((ap) => ap.charge >= 100).length;
    targetsEl.textContent = `${completed} / ${targetApertures.length}`;
  }
}

function drawPolarityBlocks() {
  for (const block of polarityBlocks) {
    const isPos = block.polarity > 0;
    const half = block.size / 2;
    const bob = Math.sin(time * 2.4 + block.id * 1.7) * 3;

    ctx.save();
    ctx.translate(block.x, block.y + bob);

    // Subtle polarity field ring
    ctx.beginPath();
    ctx.arc(0, 0, block.size * 1.15, 0, Math.PI * 2);
    ctx.strokeStyle = isPos
      ? "rgba(255, 130, 32, 0.22)"
      : "rgba(64, 196, 255, 0.22)";
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Block body
    ctx.fillStyle = isPos ? "#2e120b" : "#0b1f2e";
    ctx.strokeStyle = isPos ? "#ff8826" : "#38c6ff";
    ctx.lineWidth = 2.2;
    ctx.shadowColor = isPos ? "rgba(255, 120, 24, 0.55)" : "rgba(56, 198, 255, 0.55)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.roundRect(-half, -half, block.size, block.size, 8);
    ctx.fill();
    ctx.stroke();

    // Polarity glyph (+ or -)
    ctx.shadowBlur = 0;
    ctx.fillStyle = isPos ? "#ffd27a" : "#b3ecff";
    ctx.font = "700 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(isPos ? "+" : "−", 0, 1);

    ctx.restore();
  }
}

function drawStableBridges() {
  const maxBridgeDist = Math.max(260, Math.min(width, height) * 0.72);
  for (let i = 0; i < polarityBlocks.length; i++) {
    for (let j = i + 1; j < polarityBlocks.length; j++) {
      const a = polarityBlocks[i];
      const b = polarityBlocks[j];
      if (a.polarity === b.polarity) continue; // Only opposite polarities connect
      if (Math.hypot(b.x - a.x, b.y - a.y) > maxBridgeDist) continue;

      const pulse = 0.78 + Math.sin(time * 5 + i + j) * 0.22;
      const grad = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
      if (a.polarity > 0) {
        grad.addColorStop(0, `rgba(255, 148, 42, ${0.85 * pulse})`);
        grad.addColorStop(0.5, `rgba(255, 240, 180, ${0.95 * pulse})`);
        grad.addColorStop(1, `rgba(56, 198, 255, ${0.85 * pulse})`);
      } else {
        grad.addColorStop(0, `rgba(56, 198, 255, ${0.85 * pulse})`);
        grad.addColorStop(0.5, `rgba(255, 240, 180, ${0.95 * pulse})`);
        grad.addColorStop(1, `rgba(255, 148, 42, ${0.85 * pulse})`);
      }

      ctx.save();
      ctx.lineCap = "round";

      // Outer stable bridge aura
      ctx.strokeStyle = grad;
      ctx.lineWidth = 10;
      ctx.globalAlpha = 0.28;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Solid energy bridge beam
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      // Animated stabilization ticks along bridge
      ctx.strokeStyle = "rgba(255, 255, 235, 0.8)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 12]);
      ctx.lineDashOffset = -time * 55;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();

      ctx.restore();
    }
  }
}

let lastTimestamp = 0;

function animate(timestamp) {
  const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0.016;
  lastTimestamp = timestamp;
  time += dt;

  if (gameStarted) {
    elapsedTime += dt;
    if (timeEl) {
      if (currentLevel === 2) {
        const remaining = Math.max(0, 60 - Math.floor(elapsedTime));
        timeEl.textContent = `${remaining}s`;
      } else {
        timeEl.textContent = `${Math.floor(elapsedTime)}s`;
      }
    }
  }

  drawBackdrop();
  drawLavaTubes();
  drawBasaltWalls();
  drawGlowingVents();
  drawRocks();
  drawEmbers(dt);
  updateBeamParticles(dt);
  drawBeamParticles();
  drawParallelRays(dt);
  drawCollimatorAssembly();
  updateBasaltCrusts(dt);
  drawBasaltCrusts();
  drawStableBridges();
  drawPolarityBlocks();
  updatePlayer(dt);
  drawCollimatorBeam();
  drawPlayer();

  // Level 1 guided gameplay & completion flow
  const allCharged =
    targetApertures.length > 0 && targetApertures.every((ap) => ap.charge >= 100);

  if (gameStarted && !gameEnded && currentLevel === 2 && elapsedTime >= 60 && !allCharged) {
    playTone(180, 0.35, "sawtooth", 0.06);
    if (statusEl) statusEl.textContent = "Game Over";
    showOverlay("Game Over", `Time expired on Level 2. Final Score: ${Math.floor(score)}`);
  } else if (gameStarted && !gameEnded && allCharged) {
    if (!levelRewardGiven) {
      levelRewardGiven = true;
      score += 250;
      player.energy = 100;
      if (scoreEl) scoreEl.textContent = String(Math.floor(score));
      if (energyEl) energyEl.textContent = "100%";
      if (energyBarEl) {
        energyBarEl.style.width = "100%";
        energyBarEl.classList.remove("low");
      }
      if (statusEl) statusEl.textContent = `L${currentLevel} Clear!`;
      playTone(660, 0.25, "triangle", 0.07);
    }

    if (currentLevel === 2) {
      if (statusEl) statusEl.textContent = "Victory!";
      showOverlay("Victory!", `All target apertures aligned! Final Score: ${Math.floor(score)}`);
    } else {
      levelCompleteTimer += dt;
      ctx.save();
      ctx.fillStyle = "rgba(18, 9, 8, 0.86)";
      ctx.strokeStyle = "#ffae34";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(width * 0.5 - 165, height * 0.5 - 46, 330, 92, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#fff2a8";
      ctx.font = "700 20px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Level ${currentLevel} Complete!`, width * 0.5, height * 0.5 - 12);
      ctx.fillStyle = "#ffae34";
      ctx.font = "600 13px system-ui, sans-serif";
      ctx.fillText("+250 Alignment Bonus • Energy Restored", width * 0.5, height * 0.5 + 10);
      ctx.fillStyle = "#c9a796";
      ctx.font = "500 12px system-ui, sans-serif";
      ctx.fillText("Advancing to Level 2...", width * 0.5, height * 0.5 + 30);
      ctx.restore();

      if (levelCompleteTimer >= 1.8) {
        currentLevel = 2;
        elapsedTime = 0;
        loadLevel(currentLevel);
        if (statusEl) statusEl.textContent = "Level 2";
      }
    }
  } else if (currentLevel === 1) {
    const ap = targetApertures[0];
    const aligned = Math.abs(collimator.tilt) < 0.08;
    const focused = collimator.focus >= 0.45;

    // Soft dashed alignment guide line toward the target aperture when misaligned
    if (ap && !aligned) {
      ctx.save();
      ctx.strokeStyle = "rgba(255, 220, 120, 0.25)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(82, height * 0.5);
      ctx.lineTo(width - 44, ap.y);
      ctx.stroke();
      ctx.restore();
    }

    let hint = "Step 1: Tilt collimator with Z / X to align rays with the target";
    if (aligned && !focused) {
      hint = "Step 2: Narrow beam focus with Q / E or Mouse Wheel";
    } else if (aligned && focused) {
      hint = "Step 3: Hold alignment until the target aperture reaches 100%";
    }

    ctx.save();
    ctx.fillStyle = "rgba(255, 224, 150, 0.88)";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(hint, width * 0.5, 26);
    ctx.restore();
  } else if (currentLevel === 2) {
    const completed = targetApertures.filter((ap) => ap.charge >= 100).length;
    const hint =
      completed === 0
        ? "Level 2: Tilt collimator (Z/X) to align & lock the Upper and Lower target apertures"
        : `Level 2: ${completed} / ${targetApertures.length} targets locked — realign for the remaining aperture!`;
    ctx.save();
    ctx.fillStyle = "rgba(255, 224, 150, 0.88)";
    ctx.font = "600 13px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(hint, width * 0.5, 26);
    ctx.restore();
  }

  requestAnimationFrame(animate);
}

function handleKey(e, isDown) {
  const code = e.code;
  if (code === "ArrowUp" || code === "KeyW") {
    keys.up = isDown;
    e.preventDefault();
  } else if (code === "ArrowDown" || code === "KeyS") {
    keys.down = isDown;
    e.preventDefault();
  } else if (code === "ArrowLeft" || code === "KeyA") {
    keys.left = isDown;
    e.preventDefault();
  } else if (code === "ArrowRight" || code === "KeyD") {
    keys.right = isDown;
    e.preventDefault();
  } else if (code === "Space") {
    keys.fire = isDown;
    e.preventDefault();
  } else if (code === "KeyE") {
    keys.focusNarrow = isDown;
  } else if (code === "KeyQ") {
    keys.focusWide = isDown;
  } else if (code === "KeyZ" || code === "BracketLeft") {
    keys.tiltUp = isDown;
  } else if (code === "KeyX" || code === "BracketRight") {
    keys.tiltDown = isDown;
  }
}

window.addEventListener("keydown", (e) => handleKey(e, true));
window.addEventListener("keyup", (e) => handleKey(e, false));
window.addEventListener("resize", resizeCanvas);

function findCrustControlPoint(x, y) {
  for (const crust of basaltCrusts) {
    if (Math.hypot(x - crust.x, y - crust.y) <= 14) {
      return crust;
    }
  }
  return null;
}

canvas.addEventListener("mousemove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = e.clientX - rect.left;
  mouse.y = e.clientY - rect.top;
  mouse.active = true;

  if (draggedCrust) {
    draggedCrust.x = Math.max(draggedCrust.w / 2, Math.min(width - draggedCrust.w / 2, mouse.x));
    draggedCrust.y = Math.max(height * 0.16, Math.min(height * 0.84, mouse.y));
    canvas.style.cursor = "grabbing";
  } else {
    hoveredCrust = findCrustControlPoint(mouse.x, mouse.y);
    canvas.style.cursor = hoveredCrust ? "grab" : "crosshair";
  }
});

canvas.addEventListener("mouseleave", () => {
  mouse.active = false;
  mouse.down = false;
  draggedCrust = null;
  hoveredCrust = null;
});

function findPolarityBlock(x, y) {
  for (const block of polarityBlocks) {
    const half = block.size / 2;
    if (
      x >= block.x - half &&
      x <= block.x + half &&
      y >= block.y - half &&
      y <= block.y + half
    ) {
      return block;
    }
  }
  return null;
}

canvas.addEventListener("mousedown", (e) => {
  if (e.button === 0) {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const polarityTarget = findPolarityBlock(mx, my);
    if (polarityTarget) {
      initAudio();
      polarityTarget.polarity *= -1;
      playTone(polarityTarget.polarity > 0 ? 520 : 340, 0.12, "triangle", 0.07);
      return;
    }
    const target = findCrustControlPoint(mx, my);
    if (target) {
      draggedCrust = target;
      canvas.style.cursor = "grabbing";
    } else {
      mouse.down = true;
    }
  }
});

window.addEventListener("mouseup", (e) => {
  if (e.button === 0) {
    mouse.down = false;
    draggedCrust = null;
  }
});

canvas.addEventListener(
  "wheel",
  (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    collimator.focus = Math.max(0, Math.min(1, collimator.focus + delta));
  },
  { passive: false }
);

if (startBtn) {
  startBtn.addEventListener("click", restartGame);
}
if (overlayRestartBtn) {
  overlayRestartBtn.addEventListener("click", restartGame);
}
if (overlayMenuBtn) {
  overlayMenuBtn.addEventListener("click", returnToMainMenu);
}

resizeCanvas();
requestAnimationFrame(animate);
