// ================= SETUP =================
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = window.innerWidth;
const H = window.innerHeight;
canvas.width = W;
canvas.height = H;

// Map labirin: 1 = dinding, 0 = kosong
const MAP = [
  [1,1,1,1,1,1,1,1],
  [1,0,0,0,0,0,0,1],
  [1,0,1,1,0,1,0,1],
  [1,0,1,0,0,1,0,1],
  [1,0,0,0,1,1,0,1],
  [1,0,1,0,0,0,0,1],
  [1,0,0,0,1,0,0,1],
  [1,1,1,1,1,1,1,1],
];
const MAP_W = MAP[0].length;
const MAP_H = MAP.length;

// Pemain
const player = {
  x: 1.5,
  y: 1.5,
  angle: 0,
  speed: 0.05,
  rotSpeed: 0.04,
  fov: Math.PI / 3,
  ammo: 10,
  score: 0,
  shooting: false
};

// High score dari localStorage
let highScore = Number(localStorage.getItem('fpsHighScore') || 0);
document.getElementById('highscore').textContent = highScore;

// Target (musuh): gerak + 2 HP
let targets = [
  { x: 4.5, y: 2.5, alive: true, hp: 2, dir: 1, speed: 0.01, minX: 3.5, maxX: 5.5, baseY: 2.5 },
  { x: 5.5, y: 5.5, alive: true, hp: 2, dir: 1, speed: 0.012, minX: 4.5, maxX: 6.5, baseY: 5.5 },
  { x: 2.5, y: 5.5, alive: true, hp: 2, dir: 1, speed: 0.008, minX: 1.5, maxX: 3.5, baseY: 5.5 },
];

// Input
const keys = {};
document.addEventListener('keydown', e => {
  keys[e.key.toLowerCase()] = true;
  if (e.key === ' ') { player.shooting = true; e.preventDefault(); }
});
document.addEventListener('keyup', e => {
  keys[e.key.toLowerCase()] = false;
  if (e.key === ' ') player.shooting = false;
});
canvas.addEventListener('mousedown', () => player.shooting = true);
canvas.addEventListener('mouseup', () => player.shooting = false);

let running = false;
let shootCooldown = 0;
let muzzleFlash = 0;

// ================= AUDIO (Web Audio API) =================
let audioCtx = null;
function initAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
}
function playShootSound() {
  if (!audioCtx) return;
  // suara tembakan sederhana: noise pendek + lowpass
  const duration = 0.12;
  const bufferSize = audioCtx.sampleRate * duration;
  const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const source = audioCtx.createBufferSource();
  source.buffer = buffer;

  const filter = audioCtx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 800;

  const gain = audioCtx.createGain();
  gain.gain.setValueAtTime(0.3, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(audioCtx.destination);
  source.start();
}

// ================= MOUSE LOOK (Pointer Lock) =================
let mouseLocked = false;
document.addEventListener('pointerlockchange', () => {
  mouseLocked = document.pointerLockElement === canvas;
});
document.addEventListener('mousemove', e => {
  if (mouseLocked) {
    player.angle += e.movementX * 0.002;
  }
});
canvas.addEventListener('click', () => {
  if (running && !mouseLocked) {
    canvas.requestPointerLock();
  }
});

// ================= RAYCAST =================
function castRay(angle) {
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  let dist = 0;
  const step = 0.02;
  while (dist < 20) {
    dist += step;
    const x = player.x + cos * dist;
    const y = player.y + sin * dist;
    const mapX = Math.floor(x);
    const mapY = Math.floor(y);
    if (mapX < 0 || mapY < 0 || mapX >= MAP_W || mapY >= MAP_H) return dist;
    if (MAP[mapY][mapX] === 1) return dist;
  }
  return dist;
}

function render() {
  // Langit & lantai
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, H / 2, W, H / 2);

  // Dinding
  const numRays = 240;
  const rayWidth = W / numRays;
  const fovStart = player.angle - player.fov / 2;

  for (let i = 0; i < numRays; i++) {
    const rayAngle = fovStart + (i / numRays) * player.fov;
    const dist = castRay(rayAngle);
    const corrected = dist * Math.cos(rayAngle - player.angle);
    const wallHeight = Math.min(H, (H / corrected) * 0.8);
    const shade = Math.max(0, 255 - corrected * 25);
    // Tekstur garis vertikal sederhana
    const stripe = (i % 4 === 0) ? 0.85 : 1;
    const r = Math.floor(shade * 0.4 * stripe);
    const g = Math.floor(shade * 0.6 * stripe);
    const b = Math.floor(shade * stripe);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(i * rayWidth, (H - wallHeight) / 2, rayWidth + 1, wallHeight);
  }

  // Target
  targets.forEach(t => {
    if (!t.alive) return;
    const dx = t.x - player.x;
    const dy = t.y - player.y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const angleToTarget = Math.atan2(dy, dx);
    let diff = angleToTarget - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) < player.fov / 2) {
      const screenX = (diff / (player.fov / 2)) * (W / 2) + W / 2;
      const size = Math.min(220, (H / dist) * 0.45);
      const wallDist = castRay(angleToTarget);
      if (dist < wallDist) {
        // warna beda kalau HP tinggal 1
        ctx.fillStyle = t.hp > 1 ? '#ef4444' : '#f59e0b';
        ctx.fillRect(screenX - size/2, H/2 - size/2, size, size);
        ctx.fillStyle = '#fff';
        ctx.fillRect(screenX - size/4, H/2 - size/4, size/2, size/2);
      }
    }
  });

  // Crosshair
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W/2 - 10, H/2); ctx.lineTo(W/2 + 10, H/2);
  ctx.moveTo(W/2, H/2 - 10); ctx.lineTo(W/2, H/2 + 10);
  ctx.stroke();

  // Muzzle flash pas nembak
  if (muzzleFlash > 0) {
    const grad = ctx.createRadialGradient(W/2, H, 10, W/2, H, 180);
    grad.addColorStop(0, 'rgba(255, 220, 120, .9)');
    grad.addColorStop(1, 'rgba(255, 120, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(W/2 - 40, H);
    ctx.lineTo(W/2 - 10, H - 120);
    ctx.lineTo(W/2 + 10, H - 120);
    ctx.lineTo(W/2 + 40, H);
    ctx.closePath();
    ctx.fill();
    muzzleFlash--;
  }

  // Minimap
  drawMinimap();
}

function drawMinimap() {
  const cell = 14;
  const mapSize = MAP_W * cell;
  const offsetX = W - mapSize - 16;
  const offsetY = 16;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(offsetX - 4, offsetY - 4, mapSize + 8, MAP_H * cell + 8);

  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      ctx.fillStyle = MAP[y][x] === 1 ? '#334155' : '#0b1220';
      ctx.fillRect(offsetX + x * cell, offsetY + y * cell, cell - 1, cell - 1);
    }
  }

  // Target di minimap
  targets.forEach(t => {
    if (!t.alive) return;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(
      offsetX + t.x * cell - 2,
      offsetY + t.y * cell - 2,
      5, 5
    );
  });

  // Pemain + arah
  ctx.fillStyle = '#22d3ee';
  ctx.beginPath();
  ctx.arc(offsetX + player.x * cell, offsetY + player.y * cell, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.beginPath();
  ctx.moveTo(offsetX + player.x * cell, offsetY + player.y * cell);
  ctx.lineTo(
    offsetX + (player.x + Math.cos(player.angle) * 0.4) * cell,
    offsetY + (player.y + Math.sin(player.angle) * 0.4) * cell
  );
  ctx.stroke();
}

// ================= TEMBAK =================
function shoot() {
  if (player.ammo <= 0 || shootCooldown > 0) return;
  player.ammo--;
  shootCooldown = 10;
  muzzleFlash = 6;
  playShootSound();
  document.getElementById('ammo').textContent = player.ammo;

  targets.forEach(t => {
    if (!t.alive) return;
    const dx = t.x - player.x;
    const dy = t.y - player.y;
    const dist = Math.sqrt(dx*dx + dy*dy);
    const angleToTarget = Math.atan2(dy, dx);
    let diff = angleToTarget - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    if (Math.abs(diff) < 0.15 && dist < 8) {
      const wallDist = castRay(angleToTarget);
      if (dist < wallDist) {
        t.hp--;
        if (t.hp <= 0) {
          t.alive = false;
          player.score += 100;
          document.getElementById('score').textContent = player.score;
          // respawn setelah 1.5 detik
          setTimeout(() => {
            t.alive = true;
            t.hp = 2;
          }, 1500);
        }
        // update high score
        if (player.score > highScore) {
          highScore = player.score;
          localStorage.setItem('fpsHighScore', highScore);
          document.getElementById('highscore').textContent = highScore;
        }
      }
    }
  });
}

// ================= LOOP =================
function update() {
  const moveSpeed = player.speed;
  if (keys['w'] || keys['arrowup']) {
    const nx = player.x + Math.cos(player.angle) * moveSpeed;
    const ny = player.y + Math.sin(player.angle) * moveSpeed;
    if (MAP[Math.floor(ny)]?.[Math.floor(nx)] === 0) { player.x = nx; player.y = ny; }
  }
  if (keys['s'] || keys['arrowdown']) {
    const nx = player.x - Math.cos(player.angle) * moveSpeed;
    const ny = player.y - Math.sin(player.angle) * moveSpeed;
    if (MAP[Math.floor(ny)]?.[Math.floor(nx)] === 0) { player.x = nx; player.y = ny; }
  }
  if (keys['a']) {
    const nx = player.x + Math.cos(player.angle - Math.PI/2) * moveSpeed;
    const ny = player.y + Math.sin(player.angle - Math.PI/2) * moveSpeed;
    if (MAP[Math.floor(ny)]?.[Math.floor(nx)] === 0) { player.x = nx; player.y = ny; }
  }
  if (keys['d']) {
    const nx = player.x + Math.cos(player.angle + Math.PI/2) * moveSpeed;
    const ny = player.y + Math.sin(player.angle + Math.PI/2) * moveSpeed;
    if (MAP[Math.floor(ny)]?.[Math.floor(nx)] === 0) { player.x = nx; player.y = ny; }
  }
  if (keys['arrowleft']) player.angle -= player.rotSpeed;
  if (keys['arrowright']) player.angle += player.rotSpeed;

  // Target gerak bolak-balik
  targets.forEach(t => {
    if (!t.alive) return;
    t.x += t.speed * t.dir;
    if (t.x > t.maxX || t.x < t.minX) t.dir *= -1;
    // pastikan nggak masuk tembok
    if (MAP[Math.floor(t.y)]?.[Math.floor(t.x)] === 1) t.dir *= -1;
  });

  if (player.shooting) shoot();
  if (shootCooldown > 0) shootCooldown--;

  if (player.ammo === 0) {
    setTimeout(() => {
      player.ammo = 10;
      document.getElementById('ammo').textContent = player.ammo;
    }, 1000);
  }
}

function loop() {
  if (!running) return;
  update();
  render();
  requestAnimationFrame(loop);
}

// ================= START =================
document.getElementById('startBtn').addEventListener('click', () => {
  initAudio();
  document.getElementById('overlay').classList.add('hide');
  running = true;
  canvas.requestPointerLock();
  loop();
});