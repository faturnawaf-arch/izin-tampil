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

// Target (musuh)
let targets = [
  { x: 4.5, y: 2.5, alive: true },
  { x: 5.5, y: 5.5, alive: true },
  { x: 2.5, y: 5.5, alive: true },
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
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, W, H / 2);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, H / 2, W, H / 2);

  const numRays = 200;
  const rayWidth = W / numRays;
  const fovStart = player.angle - player.fov / 2;

  for (let i = 0; i < numRays; i++) {
    const rayAngle = fovStart + (i / numRays) * player.fov;
    const dist = castRay(rayAngle);
    const corrected = dist * Math.cos(rayAngle - player.angle);
    const wallHeight = Math.min(H, (H / corrected) * 0.8);
    const shade = Math.max(0, 255 - corrected * 25);
    ctx.fillStyle = `rgb(${shade*0.4},${shade*0.6},${shade})`;
    ctx.fillRect(i * rayWidth, (H - wallHeight) / 2, rayWidth + 1, wallHeight);
  }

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
      const size = Math.min(200, (H / dist) * 0.4);
      const wallDist = castRay(angleToTarget);
      if (dist < wallDist) {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(screenX - size/2, H/2 - size/2, size, size);
        ctx.fillStyle = '#fff';
        ctx.fillRect(screenX - size/4, H/2 - size/4, size/2, size/2);
      }
    }
  });

  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W/2 - 10, H/2); ctx.lineTo(W/2 + 10, H/2);
  ctx.moveTo(W/2, H/2 - 10); ctx.lineTo(W/2, H/2 + 10);
  ctx.stroke();
}

// ================= TEMBAK =================
function shoot() {
  if (player.ammo <= 0 || shootCooldown > 0) return;
  player.ammo--;
  shootCooldown = 10;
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
        t.alive = false;
        player.score += 100;
        document.getElementById('score').textContent = player.score;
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
  document.getElementById('overlay').classList.add('hide');
  running = true;
  loop();
});