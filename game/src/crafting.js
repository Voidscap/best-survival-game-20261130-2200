// Gathering and crafting: the loop that turns a day's work into a night's
// safety. Wood and stone become firelight; firelight keeps the wolves back.
import { CONFIG } from './config.js';
import { nearestGatherable, spotFree } from './world.js';

export const SLOTS = [
  { key: '1', id: 'axe', name: 'Axe', sym: '🪓', desc: 'Swing / chop' },
  { key: '2', id: 'torch', name: 'Torch', sym: '🔦', desc: '2 wood · light' },
  { key: '3', id: 'food', name: 'Eat', sym: '🍓', desc: 'Berries / meat' },
  { key: '4', id: 'campfire', name: 'Campfire', sym: '🔥', desc: '5 wood + 3 stone' },
  { key: '5', id: 'wall', name: 'Wall', sym: '🪵', desc: '4 wood · blocks wolves' },
];

export function slotById(id) {
  return SLOTS.find((s) => s.id === id) ?? SLOTS[0];
}

export function costOf(slotId) {
  if (slotId === 'torch') return CONFIG.costs.torch;
  if (slotId === 'campfire') return CONFIG.costs.campfire;
  if (slotId === 'wall') return CONFIG.costs.wall;
  return null;
}

export function canAfford(inv, cost) {
  if (!cost) return true;
  return Object.entries(cost).every(([k, v]) => (inv[k] ?? 0) >= v);
}

export function spend(inv, cost) {
  for (const [k, v] of Object.entries(cost)) inv[k] -= v;
}

function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

// Use the selected hotbar slot at a world point (the mouse click, or a
// point just ahead of the player for Space). Returns what happened, for the
// toast line and the sound.
export function useSlot(ctx, slotId, wx, wy) {
  const { player, world } = ctx;
  if (slotId === 'axe') return { kind: 'swing' };
  if (slotId === 'food') {
    const eaten = ctx.eatFood(player);
    if (!eaten) return { kind: 'fail', message: 'Nothing to eat — pick berries first' };
    return { kind: 'eat', message: `Ate a ${eaten.kind} (+${eaten.amount} hunger)` };
  }

  const cost = costOf(slotId);
  if (!canAfford(player.inv, cost)) {
    return { kind: 'fail', message: `Need ${costText(cost)} for a ${slotById(slotId).name}` };
  }
  const dx = wx - player.x;
  const dy = wy - player.y;
  const dist = Math.hypot(dx, dy);
  const reach = slotId === 'campfire' ? 150 : slotId === 'wall' ? 120 : 170;
  const tx = dist > reach ? player.x + (dx / dist) * reach : wx;
  const ty = dist > reach ? player.y + (dy / dist) * reach : wy;
  // The spot the player points at may be inside a tree or a rock; walk a
  // small ring around the player for the nearest free spot instead of
  // refusing the build.
  const need = slotId === 'campfire' ? 30 : slotId === 'wall' ? 26 : 12;
  const spot = (x, y) => (spotFree(world, x, y, need) ? { x, y } : null);
  const placed = spot(tx, ty)
    ?? spot(player.x + Math.cos(player.face) * 70, player.y + Math.sin(player.face) * 70)
    ?? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2;
      return spot(player.x + Math.cos(a) * 78, player.y + Math.sin(a) * 78);
    }).find(Boolean)
    ?? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      return spot(player.x + Math.cos(a) * 108, player.y + Math.sin(a) * 108);
    }).find(Boolean);
  if (!placed) return { kind: 'fail', message: 'No room to build here — step into the open' };

  if (slotId === 'torch') {
    spend(player.inv, cost);
    world.torches.push({ x: placed.x, y: placed.y, r: 10, flicker: Math.random() * 10 });
    ctx.stats.crafted += 1;
    return { kind: 'craft', message: 'Torch planted — a small ring of light' };
  }
  if (slotId === 'campfire') {
    spend(player.inv, cost);
    world.campfires.push({ x: placed.x, y: placed.y, r: 26, flicker: Math.random() * 10 });
    ctx.stats.crafted += 1;
    return { kind: 'craft', message: 'Campfire built — warmth and safety' };
  }
  if (slotId === 'wall') {
    spend(player.inv, cost);
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    world.walls.push({ x: placed.x, y: placed.y, len: 52, horizontal });
    ctx.stats.crafted += 1;
    return { kind: 'craft', message: 'Wall raised — wolves must walk around' };
  }
  return { kind: 'fail', message: 'Nothing to do' };
}

// Hold E (or click a resource) to gather it. Call every tick while the
// gather key is held; returns the live status for the progress bar, or
// null when nothing is in reach.
export function gatherTick(ctx, dt) {
  const { player, world } = ctx;
  const target = nearestGatherable(world, player.x, player.y, CONFIG.player.gatherRange);
  if (!target) {
    player.gatherTarget = null;
    player.gatherProgress = 0;
    return null;
  }
  const same = player.gatherTarget === target.item;
  if (!same) {
    player.gatherTarget = target.item;
    player.gatherProgress = 0;
  }
  player.gatherProgress += dt / CONFIG.player.gatherTime;
  if (player.gatherProgress < 1) {
    return { label: CONFIG.gather[target.kind].label, progress: player.gatherProgress };
  }
  // The yield lands.
  const spec = CONFIG.gather[target.kind];
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'label') continue;
    player.inv[k] = (player.inv[k] ?? 0) + v;
    ctx.stats.gathered += v;
  }
  player.gatherTarget = null;
  player.gatherProgress = 0;
  if (target.kind === 'tree') {
    world.trees.splice(world.trees.indexOf(target.item), 1);
    world.stumps.push({ x: target.item.x, y: target.item.y });
    return { label: '', progress: 1, done: `+${spec.wood} wood` };
  }
  if (target.kind === 'rock') {
    world.rocks.splice(world.rocks.indexOf(target.item), 1);
    return { label: '', progress: 1, done: `+${spec.stone} stone` };
  }
  target.item.berries = 0;
  return { label: '', progress: 1, done: `+${spec.berry} berries` };
}
