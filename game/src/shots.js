// Deterministic scenes for the screenshots: given a scene name and a seed,
// put the game into a state worth photographing, then the page sets
// window.__shotReady once it has drawn. Nothing here is reachable from
// normal play — it only runs when the page is opened with ?shot=.
import { CONFIG } from './config.js';
import { createWolf } from './creatures.js';

function placeCamp(game, dx, dy) {
  const p = game.player;
  game.world.campfires.push({ x: p.x + dx, y: p.y + dy, r: 26, flicker: 1.7 });
}

function placeTorch(game, dx, dy) {
  const p = game.player;
  game.world.torches.push({ x: p.x + dx, y: p.y + dy, r: 10, flicker: 4.2 });
}

function clearAround(game, radius) {
  const p = game.player;
  game.world.trees = game.world.trees.filter((t) => Math.hypot(t.x - p.x, t.y - p.y) > radius);
  game.world.rocks = game.world.rocks.filter((r) => Math.hypot(r.x - p.x, r.y - p.y) > radius);
}

export function stageShot(game, shot, seed) {
  const p = game.player;
  const rng = game.rng;
  if (shot === 'start') {
    // The title screen, over a quiet morning vale.
    game.state = 'title';
    game.cycleT = 0.18;
    game.day = 1;
    return;
  }
  if (shot === 'play') {
    // Mid-day, mid-game: a stocked inventory, a campfire and a wall already
    // built, stumps where trees were felled.
    game.state = 'playing';
    game.hide('title-screen');
    game.cycleT = 0.3;
    game.day = 2;
    p.inv = { wood: 14, stone: 9, berry: 6, meat: 1 };
    p.health = 92;
    p.hunger = 78;
    p.warmth = 100;
    clearAround(game, 150);
    placeCamp(game, 110, -60);
    placeTorch(game, -90, 70);
    game.world.walls.push({ x: p.x + 60, y: p.y + 110, len: 52, horizontal: true });
    const near = game.world.trees.slice(0, 2);
    for (const t of near) {
      game.world.stumps.push({ x: t.x, y: t.y });
      game.world.trees.splice(game.world.trees.indexOf(t), 1);
    }
    game.camera.x = p.x - game.canvas.width / 2;
    game.camera.y = p.y - game.canvas.height / 2;
    game.syncHud(false);
    return;
  }
  if (shot === 'night') {
    // Night three: the campfire is lit, torches ring it, and the pack —
    // alpha included — closes in at the edge of the light.
    game.state = 'playing';
    game.hide('title-screen');
    game.cycleT = 0.78;
    game.day = 3;
    p.inv = { wood: 8, stone: 4, berry: 2, meat: 0 };
    p.health = 81;
    p.hunger = 64;
    p.warmth = 88;
    clearAround(game, 170);
    placeCamp(game, 80, 40);
    placeTorch(game, -110, -60);
    placeTorch(game, 40, -130);
    const angles = [0.5, 2.4, 4.2];
    angles.forEach((a, i) => {
      const w = createWolf(p.x + Math.cos(a) * 300, p.y + Math.sin(a) * 300, i === 0, rng);
      w.state = 'chase';
      game.wolves.push(w);
    });
    game.camera.x = p.x - game.canvas.width / 2;
    game.camera.y = p.y - game.canvas.height / 2;
    game.syncHud(true);
    return;
  }
  if (shot === 'end') {
    // The game-over screen, after four days: the stats tell the story.
    game.state = 'over';
    game.hide('title-screen');
    game.cycleT = 0.8;
    game.day = 4;
    game.stats = { gathered: 87, crafted: 6, kills: 5, eaten: 9 };
    p.health = 0;
    p.hunger = 31;
    p.warmth = 12;
    p.dead = true;
    game.deathCause = 'wolves';
    game.endGame(false);
    game.syncHud(true); // the HUD behind the card should tell the same story
    return;
  }
  // Unknown scene: just play.
  game.state = 'playing';
}
