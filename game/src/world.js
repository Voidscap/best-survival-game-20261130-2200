// The vale itself: terrain, trees, rocks, berry bushes, and everything the
// player builds on it. The world is one plain object of arrays; nothing
// here draws or plays, it only knows where things are and what blocks a walk.
import { CONFIG } from './config.js';
import { mulberry32, randRange } from './random.js';

export function generateWorld(seed) {
  const rng = mulberry32(seed);
  const { width, height } = CONFIG.world;
  const world = {
    seed,
    width,
    height,
    spawn: { x: width / 2, y: height / 2 },
    trees: [],
    rocks: [],
    bushes: [],
    stumps: [],
    campfires: [],
    walls: [],
    torches: [],
    drops: [],
    tufts: [],
  };

  const clearOfSpawn = (x, y, pad) => {
    const dx = x - world.spawn.x;
    const dy = y - world.spawn.y;
    return dx * dx + dy * dy > pad * pad;
  };
  const farFrom = (list, x, y, min) => {
    for (const o of list) {
      const dx = o.x - x;
      const dy = o.y - y;
      if (dx * dx + dy * dy < min * min) return false;
    }
    return true;
  };
  const scatter = (list, count, minGap, radius, pad) => {
    let placed = 0;
    let tries = 0;
    while (placed < count && tries < count * 40) {
      tries += 1;
      const x = randRange(rng, 70, width - 70);
      const y = randRange(rng, 70, height - 70);
      if (!clearOfSpawn(x, y, pad)) continue;
      if (!farFrom(list, x, y, minGap)) continue;
      list.push({ x, y, r: radius });
      placed += 1;
    }
  };

  scatter(world.trees, CONFIG.counts.trees, 64, 20, 130);
  for (const t of world.trees) t.amount = 1; // one channelled chop fells it
  scatter(world.rocks, CONFIG.counts.rocks, 78, 24, 120);
  for (const r of world.rocks) r.amount = 1;
  scatter(world.bushes, CONFIG.counts.bushes, 70, 20, 110);
  for (const b of world.bushes) b.berries = 3;

  // Grass tufts and wildflowers: decoration only, never collided with.
  for (let i = 0; i < CONFIG.counts.tufts; i += 1) {
    world.tufts.push({
      x: randRange(rng, 30, width - 30),
      y: randRange(rng, 30, height - 30),
      kind: rng() < 0.72 ? 'grass' : 'flower',
      hue: rng(),
      size: randRange(rng, 0.7, 1.3),
    });
  }
  return world;
}

// Circle-vs-world collision: the vale's edge, trees, rocks, campfires and
// walls all push a walker out. Returns the corrected position.
export function collide(world, x, y, radius) {
  const { width, height } = world;
  x = Math.max(radius + 8, Math.min(width - radius - 8, x));
  y = Math.max(radius + 8, Math.min(height - radius - 8, y));
  const pushOut = (cx, cy, cr) => {
    const dx = x - cx;
    const dy = y - cy;
    const d2 = dx * dx + dy * dy;
    const min = cr + radius;
    if (d2 < min * min && d2 > 0.001) {
      const d = Math.sqrt(d2);
      x = cx + (dx / d) * min;
      y = cy + (dy / d) * min;
    }
  };
  for (const t of world.trees) pushOut(t.x, t.y, t.r * 0.8);
  for (const r of world.rocks) pushOut(r.x, r.y, r.r * 0.85);
  for (const f of world.campfires) pushOut(f.x, f.y, 22);
  for (const t of world.torches) pushOut(t.x, t.y, 10);
  for (const w of world.walls) {
    // Walls are short axis-aligned planks; treat them as fat segments.
    const hw = w.horizontal ? w.len / 2 : 7;
    const hh = w.horizontal ? 7 : w.len / 2;
    const nx = Math.max(w.x - hw, Math.min(w.x + hw, x));
    const ny = Math.max(w.y - hh, Math.min(w.y + hh, y));
    const dx = x - nx;
    const dy = y - ny;
    const d2 = dx * dx + dy * dy;
    if (d2 < radius * radius) {
      if (d2 > 0.001) {
        const d = Math.sqrt(d2);
        x = nx + (dx / d) * radius;
        y = ny + (dy / d) * radius;
      } else {
        y = w.y - hh - radius;
      }
    }
  }
  return { x, y };
}

// Is a point (with a little clearance) free of blockers? Used when placing
// a campfire, torch or wall so builds never land inside a tree.
export function spotFree(world, x, y, radius) {
  if (x < 40 || y < 40 || x > world.width - 40 || y > world.height - 40) return false;
  for (const t of world.trees) {
    if ((t.x - x) ** 2 + (t.y - y) ** 2 < (t.r + radius) ** 2) return false;
  }
  for (const r of world.rocks) {
    if ((r.x - x) ** 2 + (r.y - y) ** 2 < (r.r + radius) ** 2) return false;
  }
  for (const f of world.campfires) {
    if ((f.x - x) ** 2 + (f.y - y) ** 2 < (34 + radius) ** 2) return false;
  }
  return true;
}

// The nearest thing the player can gather, within reach. Bushes with no
// berries left are skipped; a bush regrows at dawn.
export function nearestGatherable(world, x, y, range) {
  let best = null;
  let bestD = range * range;
  const consider = (item, kind) => {
    const dx = item.x - x;
    const dy = item.y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = { kind, item, dist: Math.sqrt(d2) };
    }
  };
  for (const t of world.trees) consider(t, 'tree');
  for (const r of world.rocks) consider(r, 'rock');
  for (const b of world.bushes) if (b.berries > 0) consider(b, 'bush');
  return best;
}

// Distance to the nearest lit fire (campfire or torch), or Infinity.
export function nearestFire(world, x, y) {
  let best = Infinity;
  for (const f of world.campfires) {
    best = Math.min(best, Math.hypot(f.x - x, f.y - y) - CONFIG.light.campfire);
  }
  for (const t of world.torches) {
    best = Math.min(best, Math.hypot(t.x - x, t.y - y) - CONFIG.light.torch);
  }
  return best;
}

// Dawn chores: bushes grow their berries back.
export function onDawn(world) {
  for (const b of world.bushes) b.berries = 3;
}
