const canvas = document.getElementById("canvas");
const ctx = canvas.getContext("2d");

let width = 0;
let height = 0;
let time = 0;

// Cached procedural environment geometry
let basaltTop = [];
let basaltBottom = [];
let rocks = [];
let vents = [];
let lavaTubes = [];
let embers = [];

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

  // Glowing volcanic vents
  vents = [];
  const ventCount = Math.max(4, Math.floor(width / 220));
  for (let i = 0; i < ventCount; i++) {
    vents.push({
      x: (i + 0.5) * (width / ventCount) + (rand() - 0.5) * 70,
      y: height * (0.83 + rand() * 0.08),
      radius: 26 + rand() * 22,
      phase: rand() * Math.PI * 2,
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
    const pulse = 0.72 + Math.sin(time * 2.8 + vent.phase) * 0.28;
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
    ctx.strokeStyle = `rgba(255, 150, 48, ${0.8 * pulse})`;
    ctx.lineWidth = 1.5;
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

let lastTimestamp = 0;

function animate(timestamp) {
  const dt = lastTimestamp ? Math.min(0.05, (timestamp - lastTimestamp) / 1000) : 0.016;
  lastTimestamp = timestamp;
  time += dt;

  drawBackdrop();
  drawLavaTubes();
  drawBasaltWalls();
  drawGlowingVents();
  drawRocks();
  drawEmbers(dt);

  requestAnimationFrame(animate);
}

window.addEventListener("resize", resizeCanvas);

resizeCanvas();
requestAnimationFrame(animate);
