// The survivor: movement, the three needs (health, hunger, warmth), and
// eating. Everything that can kill the player runs through here.
import { CONFIG } from './config.js';
import { collide } from './world.js';

export function createPlayer(spawn) {
  return {
    x: spawn.x,
    y: spawn.y,
    face: -Math.PI / 2, // facing up, toward the vale
    radius: CONFIG.player.radius,
    speed: CONFIG.player.speed,
    health: CONFIG.player.maxHealth,
    hunger: CONFIG.player.maxHunger,
    warmth: CONFIG.player.maxWarmth,
    inv: { wood: 0, stone: 0, berry: 0, meat: 0 },
    selected: 1,
    attackCd: 0,
    swing: 0, // 0..1 animation of the axe swing
    swingAngle: 0,
    gatherTarget: null,
    gatherProgress: 0,
    moving: false,
    stepPhase: 0,
    dead: false,
  };
}

// One tick of walking and needing. `env` says whether it is night and how
// far the nearest firelight is (negative = standing in it).
export function updatePlayer(player, dt, input, world, env) {
  const p = CONFIG.player;
  // --- movement: WASD or arrows, normalised so diagonals are not faster.
  let ax = (input.isDown('KeyD') || input.isDown('ArrowRight') ? 1 : 0)
    - (input.isDown('KeyA') || input.isDown('ArrowLeft') ? 1 : 0);
  let ay = (input.isDown('KeyS') || input.isDown('ArrowDown') ? 1 : 0)
    - (input.isDown('KeyW') || input.isDown('ArrowUp') ? 1 : 0);
  const len = Math.hypot(ax, ay);
  player.moving = len > 0;
  if (len > 0) {
    ax /= len;
    ay /= len;
    const pos = collide(world, player.x + ax * p.speed * dt, player.y + ay * p.speed * dt, player.radius);
    player.x = pos.x;
    player.y = pos.y;
    player.stepPhase += dt * 11;
  }
  // Face the mouse when it has moved; otherwise face the walk direction.
  if (input.mouseActive) {
    player.face = Math.atan2(input.mouseWorldY - player.y, input.mouseWorldX - player.x);
  } else if (len > 0) {
    player.face = Math.atan2(ay, ax);
  }

  // --- hunger always falls; an empty belly eats health.
  player.hunger = Math.max(0, player.hunger - p.hungerDrain * dt);
  if (player.hunger <= 0) player.health -= p.starveDrain * dt;

  // --- warmth: night away from firelight chills; day and firelight warm.
  if (env.isNight && env.fireDist > 0) {
    player.warmth = Math.max(0, player.warmth - p.coldDrain * dt);
  } else if (env.fireDist <= 0) {
    player.warmth = Math.min(p.maxWarmth, player.warmth + p.warmthRegenFire * dt);
  } else {
    player.warmth = Math.min(p.maxWarmth, player.warmth + p.warmthRegenDay * dt);
  }
  if (player.warmth <= 0) player.health -= p.freezeDrain * dt;

  // --- a fed, warm survivor slowly mends.
  if (player.hunger > 70 && player.warmth > 60 && player.health > 0) {
    player.health = Math.min(p.maxHealth, player.health + p.healthRegen * dt);
  }

  if (player.attackCd > 0) player.attackCd -= dt;
  if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 3.2);

  if (player.health <= 0) {
    player.health = 0;
    player.dead = true;
  }
}

// Eat the best food on hand: berries first, then wolf meat.
export function eatFood(player) {
  if (player.inv.berry > 0) {
    player.inv.berry -= 1;
    player.hunger = Math.min(CONFIG.player.maxHunger, player.hunger + CONFIG.food.berry);
    return { kind: 'berry', amount: CONFIG.food.berry };
  }
  if (player.inv.meat > 0) {
    player.inv.meat -= 1;
    player.hunger = Math.min(CONFIG.player.maxHunger, player.hunger + CONFIG.food.meat);
    return { kind: 'meat', amount: CONFIG.food.meat };
  }
  return null;
}

export function hurtPlayer(player, amount) {
  player.health = Math.max(0, player.health - amount);
  if (player.health <= 0) player.dead = true;
}
