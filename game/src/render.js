// Everything the eye sees: the vale, its creatures, the firelight, and the
// night itself. One canvas, flat hand-drawn shapes, no images — the art is
// code, so the game ships as text and draws the same on any machine.
import { CONFIG } from './config.js';
import { tileHash } from './random.js';

let lightCanvas = null;

function flame(ctx, x, y, size, time, phase) {
  const flick = 1 + Math.sin(time * 13 + phase) * 0.12 + Math.sin(time * 29 + phase * 2) * 0.07;
  const h = size * flick;
  ctx.fillStyle = '#ff7a1e';
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.bezierCurveTo(x + size * 0.55, y - h * 0.45, x + size * 0.5, y + size * 0.2, x, y + size * 0.25);
  ctx.bezierCurveTo(x - size * 0.5, y + size * 0.2, x - size * 0.55, y - h * 0.45, x, y - h);
  ctx.fill();
  ctx.fillStyle = '#ffd94a';
  ctx.beginPath();
  ctx.moveTo(x, y - h * 0.62);
  ctx.bezierCurveTo(x + size * 0.3, y - h * 0.3, x + size * 0.28, y + size * 0.12, x, y + size * 0.16);
  ctx.bezierCurveTo(x - size * 0.28, y + size * 0.12, x - size * 0.3, y - h * 0.3, x, y - h * 0.62);
  ctx.fill();
}

function drawTree(ctx, t, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(t.x + 4, t.y + 14, 24, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(t.x - 4, t.y - 2, 8, 20);
  const sway = Math.sin(time * 0.8 + t.x * 0.05) * 1.5;
  const greens = ['#2f6b2e', '#3a7d33', '#57a047'];
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.arc(t.x + sway * (i + 1) * 0.3 + (i - 1) * 11, t.y - 8 - i * 11, 17 - i * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRock(ctx, r) {
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(r.x + 3, r.y + 12, r.r + 2, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(r.x - r.r, r.y + 8);
  ctx.lineTo(r.x - r.r * 0.7, r.y - r.r * 0.75);
  ctx.lineTo(r.x + r.r * 0.5, r.y - r.r * 0.9);
  ctx.lineTo(r.x + r.r, r.y + 2);
  ctx.lineTo(r.x + r.r * 0.6, r.y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(r.x - r.r * 0.7, r.y - r.r * 0.75);
  ctx.lineTo(r.x + r.r * 0.5, r.y - r.r * 0.9);
  ctx.lineTo(r.x + r.r * 0.2, r.y - r.r * 0.2);
  ctx.lineTo(r.x - r.r * 0.3, r.y - r.r * 0.1);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, b, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(b.x + 2, b.y + 10, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c5c2a';
  ctx.beginPath();
  ctx.arc(b.x - 9, b.y, 11, 0, Math.PI * 2);
  ctx.arc(b.x + 9, b.y - 2, 11, 0, Math.PI * 2);
  ctx.arc(b.x, b.y - 9, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f7d33';
  ctx.beginPath();
  ctx.arc(b.x - 4, b.y - 6, 7, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e0483a';
    const spots = [[-10, -2], [2, -12], [10, 2], [-2, 4], [7, -8]];
    for (let i = 0; i < b.berries; i += 1) {
      const [sx, sy] = spots[i];
      ctx.beginPath();
      ctx.arc(b.x + sx, b.y + sy + Math.sin(time * 2 + sx) * 0.6, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawWolf(ctx, w, time, isNight) {
  const trot = Math.sin(w.trot) * 3;
  const body = w.alpha ? '#454550' : '#7a7f8a';
  const dark = w.alpha ? '#33333c' : '#5a5f6a';
  const dir = w.state === 'flee' ? 1 : -1; // wolves face the player (left of them) by default
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(w.x, w.y + 12, w.r + 4, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(w.x + dir * w.r * 0.9, w.y - 2);
  ctx.quadraticCurveTo(w.x + dir * (w.r + 12), w.y - 8 + trot, w.x + dir * (w.r + 16), w.y + 2);
  ctx.stroke();
  // Legs.
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  for (const lx of [-w.r * 0.55, -w.r * 0.15, w.r * 0.25, w.r * 0.6]) {
    ctx.beginPath();
    ctx.moveTo(w.x + lx, w.y + 4);
    ctx.lineTo(w.x + lx + (lx > 0 ? trot : -trot) * 0.7, w.y + 13);
    ctx.stroke();
  }
  // Body.
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(w.x, w.y, w.r + 4, w.r * 0.62, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head, facing the player.
  const hx = w.x - dir * (w.r + 6);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(hx, w.y - 4, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(hx - 8, w.y - 12);
  ctx.lineTo(hx - 4, w.y - 22);
  ctx.lineTo(hx, w.y - 12);
  ctx.moveTo(hx + 8, w.y - 12);
  ctx.lineTo(hx + 4, w.y - 22);
  ctx.lineTo(hx, w.y - 12);
  ctx.fill();
  // Snout and eye.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.ellipse(hx - dir * 8, w.y - 1, 6, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isNight ? '#ffd94a' : '#1d1d22';
  ctx.beginPath();
  ctx.arc(hx - dir * 2, w.y - 7, 2.4, 0, Math.PI * 2);
  ctx.fill();
  if (w.alpha) {
    ctx.fillStyle = '#e8e4d8';
    ctx.beginPath();
    ctx.ellipse(w.x, w.y + 6, w.r * 0.55, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Hurt wolves show a health bar.
  if (w.hp < w.maxHp) {
    const bw = 36;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(w.x - bw / 2, w.y - w.r - 16, bw, 5);
    ctx.fillStyle = '#e0483a';
    ctx.fillRect(w.x - bw / 2, w.y - w.r - 16, bw * (w.hp / w.maxHp), 5);
  }
}

function drawPlayer(ctx, p, time) {
  const bob = p.moving ? Math.sin(p.stepPhase) * 2 : Math.sin(time * 2) * 1;
  const cloak = '#2e6f8e';
  const cloakDark = '#245a74';
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak body.
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(p.x - 13, p.y + 13);
  ctx.quadraticCurveTo(p.x - 15, p.y - 6, p.x - 8, p.y - 12);
  ctx.lineTo(p.x + 8, p.y - 12);
  ctx.quadraticCurveTo(p.x + 15, p.y - 6, p.x + 13, p.y + 13);
  ctx.quadraticCurveTo(p.x, p.y + 17, p.x - 13, p.y + 13);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = cloakDark;
  ctx.beginPath();
  ctx.arc(p.x, p.y - 13 + bob * 0.4, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2d3a0';
  ctx.beginPath();
  ctx.arc(p.x + Math.cos(p.face) * 3, p.y - 13 + bob * 0.4 + Math.sin(p.face) * 3, 5.5, 0, Math.PI * 2);
  ctx.fill();
  // Lantern, hanging at the player's side, glowing after dark.
  const lx = p.x - Math.cos(p.face) * 10 - 8;
  const ly = p.y + 4 + bob * 0.4;
  ctx.strokeStyle = '#3a2c12';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.x - 8, p.y - 2);
  ctx.lineTo(lx, ly - 4);
  ctx.stroke();
  ctx.fillStyle = '#ffd94a';
  ctx.beginPath();
  ctx.arc(lx, ly, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5c14';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
  ctx.stroke();
  // The axe swing: a pale arc sweeping where the player faces.
  if (p.swing > 0) {
    const a0 = p.swingAngle - 1.1 + (1 - p.swing) * 2.2;
    ctx.strokeStyle = 'rgba(240,240,230,0.85)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(p.x, p.y, 46, a0, a0 + 0.9);
    ctx.stroke();
    const hx = p.x + Math.cos(p.swingAngle) * 44;
    const hy = p.y + Math.sin(p.swingAngle) * 44;
    ctx.fillStyle = '#c8c8ce';
    ctx.beginPath();
    ctx.arc(hx, hy, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCampfire(ctx, f, time) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(f.x, f.y + 12, 30, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7d7d84';
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(f.x + Math.cos(a) * 24, f.y + Math.sin(a) * 12, 5.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(f.x - 12, f.y + 4);
  ctx.lineTo(f.x + 12, f.y - 4);
  ctx.moveTo(f.x + 12, f.y + 4);
  ctx.lineTo(f.x - 12, f.y - 4);
  ctx.stroke();
  flame(ctx, f.x, f.y - 2, 15, time, f.flicker);
}

function drawTorch(ctx, t, time) {
  ctx.strokeStyle = '#6b4a2b';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(t.x, t.y + 12);
  ctx.lineTo(t.x, t.y - 6);
  ctx.stroke();
  flame(ctx, t.x, t.y - 8, 8, time, t.flicker);
}

function drawWall(ctx, w) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  if (w.horizontal) ctx.fillRect(w.x - w.len / 2, w.y - 5, w.len, 12);
  else ctx.fillRect(w.x - 5, w.y - w.len / 2, 12, w.len);
  ctx.fillStyle = '#8a6a3e';
  if (w.horizontal) ctx.fillRect(w.x - w.len / 2, w.y - 8, w.len, 16);
  else ctx.fillRect(w.x - 8, w.y - w.len / 2, 16, w.len);
  ctx.fillStyle = '#6b4a2b';
  if (w.horizontal) {
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(w.x + i * 11 - 1, w.y - 8, 2, 16);
  } else {
    for (let i = -2; i <= 2; i += 1) ctx.fillRect(w.x - 8, w.y + i * 11 - 1, 16, 2);
  }
}

// Draw the whole scene for one frame. `s` carries the world, the player,
// the wolves, the camera, the light level and the weather.
export function drawScene(ctx, s) {
  const { canvas } = ctx;
  const W = canvas.width;
  const H = canvas.height;
  const cam = s.camera;
  const time = s.time;
  const { tile } = CONFIG.world;

  ctx.clearRect(0, 0, W, H);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  // --- ground: one green base, then a tile's shade from its own hash.
  ctx.fillStyle = '#6d9a4e';
  ctx.fillRect(cam.x - 10, cam.y - 10, W + 20, H + 20);
  const x0 = Math.max(0, Math.floor(cam.x / tile));
  const y0 = Math.max(0, Math.floor(cam.y / tile));
  const x1 = Math.min(Math.ceil((cam.x + W) / tile), Math.ceil(s.world.width / tile));
  const y1 = Math.min(Math.ceil((cam.y + H) / tile), Math.ceil(s.world.height / tile));
  for (let ty = y0; ty < y1; ty += 1) {
    for (let tx = x0; tx < x1; tx += 1) {
      const h = tileHash(tx, ty, s.world.seed);
      if (h < 0.22) {
        ctx.fillStyle = 'rgba(0,0,0,0.07)';
        ctx.fillRect(tx * tile, ty * tile, tile, tile);
      } else if (h > 0.9) {
        ctx.fillStyle = 'rgba(255,255,190,0.05)';
        ctx.fillRect(tx * tile, ty * tile, tile, tile);
      }
    }
  }
  // Grass tufts and wildflowers.
  for (const t of s.world.tufts) {
    if (t.x < cam.x - 20 || t.x > cam.x + W + 20 || t.y < cam.y - 20 || t.y > cam.y + H + 20) continue;
    if (t.kind === 'grass') {
      ctx.strokeStyle = 'rgba(46,110,44,0.8)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(t.x, t.y);
      ctx.lineTo(t.x - 4 * t.size, t.y - 8 * t.size);
      ctx.moveTo(t.x + 2, t.y);
      ctx.lineTo(t.x + 2, t.y - 9 * t.size);
      ctx.moveTo(t.x + 4, t.y);
      ctx.lineTo(t.x + 8 * t.size, t.y - 7 * t.size);
      ctx.stroke();
    } else {
      ctx.fillStyle = t.hue < 0.33 ? '#e87ab0' : t.hue < 0.66 ? '#f2e06b' : '#e8e8e8';
      ctx.beginPath();
      ctx.arc(t.x, t.y, 3 * t.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // Stumps and dropped meat sit on the ground.
  for (const st of s.world.stumps) {
    ctx.fillStyle = '#8a6a42';
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 4, 12, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c8a06a';
    ctx.beginPath();
    ctx.ellipse(st.x, st.y + 2, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const d of s.world.drops) {
    const bobY = Math.sin(time * 3 + d.x) * 2;
    ctx.fillStyle = '#c25a4e';
    ctx.beginPath();
    ctx.ellipse(d.x, d.y + bobY, 10, 7, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8b8a8';
    ctx.beginPath();
    ctx.ellipse(d.x - 3, d.y + bobY - 2, 4, 3, 0.3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Walls, campfires and torches are ground furniture.
  for (const w of s.world.walls) drawWall(ctx, w);
  for (const f of s.world.campfires) drawCampfire(ctx, f, time);
  for (const t of s.world.torches) drawTorch(ctx, t, time);

  // --- y-sorted actors: trees, rocks, bushes, wolves, the player.
  const actors = [];
  for (const t of s.world.trees) actors.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
  for (const r of s.world.rocks) actors.push({ y: r.y, draw: () => drawRock(ctx, r) });
  for (const b of s.world.bushes) actors.push({ y: b.y, draw: () => drawBush(ctx, b, time) });
  for (const w of s.wolves) actors.push({ y: w.y, draw: () => drawWolf(ctx, w, time, s.isNight) });
  actors.push({ y: s.player.y, draw: () => drawPlayer(ctx, s.player, time) });
  actors.sort((a, b) => a.y - b.y);
  for (const a of actors) a.draw();

  // Floating pickup / damage text, rising and fading.
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px "Trebuchet MS", sans-serif';
  for (const f of s.floaters) {
    ctx.globalAlpha = Math.max(0, f.life);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // --- night: a dark veil with holes punched for every light.
  if (s.nightFactor > 0.02) {
    if (!lightCanvas) lightCanvas = document.createElement('canvas');
    if (lightCanvas.width !== W || lightCanvas.height !== H) {
      lightCanvas.width = W;
      lightCanvas.height = H;
    }
    const lc = lightCanvas.getContext('2d');
    lc.clearRect(0, 0, W, H);
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = `rgba(5,8,26,${(s.nightFactor * 0.88).toFixed(3)})`;
    lc.fillRect(0, 0, W, H);
    lc.globalCompositeOperation = 'destination-out';
    const hole = (sx, sy, radius, strength) => {
      const g = lc.createRadialGradient(sx, sy, radius * 0.15, sx, sy, radius);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.75, `rgba(0,0,0,${strength * 0.85})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lc.fillStyle = g;
      lc.beginPath();
      lc.arc(sx, sy, radius, 0, Math.PI * 2);
      lc.fill();
    };
    hole(s.player.x - cam.x, s.player.y - cam.y, CONFIG.player.lanternRadius, 0.92);
    for (const f of s.world.campfires) hole(f.x - cam.x, f.y - cam.y, CONFIG.light.campfire, 1);
    for (const t of s.world.torches) hole(t.x - cam.x, t.y - cam.y, CONFIG.light.torch, 0.95);
    ctx.drawImage(lightCanvas, 0, 0);
    // Warm glow pooling around the fires.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const f of s.world.campfires) {
      const g = ctx.createRadialGradient(f.x - cam.x, f.y - cam.y, 8, f.x - cam.x, f.y - cam.y, CONFIG.light.campfire * 0.8);
      g.addColorStop(0, 'rgba(255,150,50,0.13)');
      g.addColorStop(1, 'rgba(255,150,50,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x - cam.x, f.y - cam.y, CONFIG.light.campfire * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- rain: diagonal streaks drifting with the wind.
  if (s.raining) {
    ctx.strokeStyle = 'rgba(190,205,255,0.32)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i += 1) {
      const rx = ((i * 97 + time * 620) % (W + 60)) - 30;
      const ry = ((i * 173 + time * 1500) % (H + 40)) - 20;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 5, ry + 15);
    }
    ctx.stroke();
  }

  // --- off-screen wolves get a red edge marker, so the camera shows the
  // danger before it arrives.
  if (s.isNight) {
    for (const w of s.wolves) {
      const sx = w.x - cam.x;
      const sy = w.y - cam.y;
      if (sx > -20 && sx < W + 20 && sy > -20 && sy < H + 20) continue;
      const cx = Math.max(26, Math.min(W - 26, sx));
      const cy = Math.max(26, Math.min(H - 26, sy));
      const ang = Math.atan2(sy - cy, sx - cx);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ang);
      ctx.fillStyle = 'rgba(224,72,58,0.9)';
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-8, -8);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Vignette, for mood.
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}
