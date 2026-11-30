// The threat: grey wolves that hunt after dark, and from night three an
// alpha that leads them. Wolves circle firelight instead of crossing it,
// and at dawn they give up and run for the treeline.
import { CONFIG } from './config.js';
import { randRange } from './random.js';

export function createWolf(x, y, alpha, rng) {
  const spec = alpha ? CONFIG.alpha : CONFIG.wolf;
  return {
    x, y,
    r: alpha ? 21 : 17,
    hp: spec.hp,
    maxHp: spec.hp,
    alpha,
    speed: spec.speed * randRange(rng, 0.92, 1.08),
    damage: spec.damage,
    attackRange: spec.attackRange,
    attackCooldown: spec.attackCooldown,
    senseRange: spec.senseRange,
    fireAvoid: spec.fireAvoid,
    attackCd: randRange(rng, 0, 0.6),
    state: 'stalk',
    phase: rng() * Math.PI * 2,
    trot: 0,
  };
}

// How many wolves does tonight bring? It grows with the nights survived,
// and night three adds the alpha.
export function tonightPack(day) {
  const count = Math.min(2 + Math.floor(day / 2), 6);
  return { count, alpha: day >= 3 };
}

export function spawnPack(world, day, rng, player) {
  const pack = tonightPack(day);
  const wolves = [];
  for (let i = 0; i < pack.count; i += 1) {
    // Start at the vale's edge, far from the player, so the camera can show
    // them coming before they arrive.
    const angle = rng() * Math.PI * 2;
    const dist = randRange(rng, 520, 720);
    const x = Math.max(50, Math.min(world.width - 50, player.x + Math.cos(angle) * dist));
    const y = Math.max(50, Math.min(world.height - 50, player.y + Math.sin(angle) * dist));
    wolves.push(createWolf(x, y, pack.alpha && i === 0, rng));
  }
  return wolves;
}

// Steer one wolf for a tick. Returns 'bite' when it lands an attack.
export function updateWolf(wolf, dt, player, world, others) {
  wolf.attackCd = Math.max(0, wolf.attackCd - dt);
  wolf.trot += dt * 9;
  const dx = player.x - wolf.x;
  const dy = player.y - wolf.y;
  const dist = Math.hypot(dx, dy) || 1;

  // Fleeing wolves (dawn) run away from the player and out of the vale.
  if (wolf.state === 'flee') {
    wolf.x += (-dx / dist) * wolf.speed * 1.25 * dt;
    wolf.y += (-dy / dist) * wolf.speed * 1.25 * dt;
    return null;
  }

  // Firelight is a wall: if a fire is between the wolf and its prey, the
  // wolf circles the glow instead of stepping into it.
  let blocked = false;
  for (const f of world.campfires) {
    if (Math.hypot(f.x - wolf.x, f.y - wolf.y) < wolf.fireAvoid) { blocked = true; break; }
  }
  if (!blocked) {
    for (const t of world.torches) {
      if (Math.hypot(t.x - wolf.x, t.y - wolf.y) < wolf.fireAvoid * 0.8) { blocked = true; break; }
    }
  }

  let mx = 0;
  let my = 0;
  if (dist < wolf.senseRange) {
    wolf.state = 'chase';
    if (blocked) {
      // Circle the fire, looking for a gap.
      const tangent = Math.atan2(dy, dx) + Math.PI / 2;
      mx = Math.cos(tangent);
      my = Math.sin(tangent);
      // …but drift slowly inward, so a lone torch is not a forever-wall.
      mx += (dx / dist) * 0.25;
      my += (dy / dist) * 0.25;
    } else {
      mx = dx / dist;
      my = dy / dist;
    }
  } else {
    // Out of scent range: prowl in a slow, wide circle.
    wolf.state = 'stalk';
    const wander = Math.atan2(dy, dx) + Math.PI / 2 + Math.sin(wolf.phase) * 0.6;
    mx = Math.cos(wander) * 0.35 + (dx / dist) * 0.45;
    my = Math.sin(wander) * 0.35 + (dy / dist) * 0.45;
  }

  // Keep the pack from stacking on one spot.
  for (const other of others) {
    if (other === wolf) continue;
    const ox = wolf.x - other.x;
    const oy = wolf.y - other.y;
    const od = Math.hypot(ox, oy);
    if (od > 0.01 && od < 44) {
      mx += (ox / od) * 0.8;
      my += (oy / od) * 0.8;
    }
  }

  const mLen = Math.hypot(mx, my) || 1;
  const step = wolf.speed * dt;
  wolf.x = Math.max(30, Math.min(world.width - 30, wolf.x + (mx / mLen) * step));
  wolf.y = Math.max(30, Math.min(world.height - 30, wolf.y + (my / mLen) * step));

  // Bite when close enough, on its own cooldown.
  if (dist < wolf.attackRange + player.radius && wolf.attackCd <= 0) {
    wolf.attackCd = wolf.attackCooldown;
    return 'bite';
  }
  return null;
}

// The axe swing: every wolf inside the arc takes damage. Returns the wolves
// that died, so the game can drop meat and count the kill.
export function swingAt(wolves, px, py, angle, range, damage) {
  const dead = [];
  for (const w of wolves) {
    const dx = w.x - px;
    const dy = w.y - py;
    const d = Math.hypot(dx, dy);
    if (d > range + w.r) continue;
    const a = Math.atan2(dy, dx);
    let diff = Math.abs(a - angle);
    if (diff > Math.PI) diff = Math.PI * 2 - diff;
    if (diff > 1.15 && d > 52) continue; // outside the swing's arc — but a wolf
    // already chewing on you is always in reach of a panicked swing
    w.hp -= damage;
    w.state = 'chase';
    if (w.hp <= 0) dead.push(w);
  }
  return dead;
}
