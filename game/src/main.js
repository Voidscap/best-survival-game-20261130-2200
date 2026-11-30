// Embervale — the game itself: the loop, the day-night clock, the states,
// and the HUD that talks to the page. One Game owns the world, the player,
// the wolves and the weather, and ties the small modules together.
import { CONFIG } from './config.js';
import { mulberry32, hashSeed, randRange } from './random.js';
import { generateWorld, nearestFire, onDawn } from './world.js';
import { createPlayer, updatePlayer, eatFood, hurtPlayer } from './player.js';
import { spawnPack, updateWolf, swingAt } from './creatures.js';
import { SLOTS, slotById, useSlot, gatherTick } from './crafting.js';
import { drawScene } from './render.js';
import { Input } from './input.js';
import { Sfx } from './audio.js';
import { stageShot } from './shots.js';

const $ = (id) => document.getElementById(id);

function phaseName(t, isNight) {
  if (!isNight) {
    if (t < 0.1) return 'DAWN';
    if (t < 0.35) return 'MORNING';
    if (t < 0.55) return 'AFTERNOON';
    return 'DUSK';
  }
  return t < 0.8 ? 'NIGHT' : 'DEEP NIGHT';
}

function nightFactor(t) {
  if (t < 0.6) return 0;
  if (t < 0.7) return (t - 0.6) / 0.1;
  if (t < 0.94) return 1;
  return Math.max(0, 1 - (t - 0.94) / 0.06);
}

class Game {
  constructor() {
    this.canvas = $('game');
    this.ctx = this.canvas.getContext('2d');
    this.input = new Input(this.canvas);
    this.sfx = new Sfx();
    this.params = new URLSearchParams(window.location.search);
    this.seed = hashSeed(this.params.get('seed') ?? String(Date.now() % 2147483647));
    this.rng = mulberry32(this.seed);
    this.state = 'title';
    this.time = 0;
    this.cycleT = 0.12; // morning of day one
    this.day = 1;
    this.prevT = this.cycleT;
    this.packOut = false;
    this.wolves = [];
    this.raining = false;
    this.rainIn = randRange(this.rng, 50, 90);
    this.rainLeft = 0;
    this.camera = { x: 0, y: 0 };
    this.floaters = [];
    this.stats = { gathered: 0, crafted: 0, kills: 0, eaten: 0 };
    this.deathCause = null;
    this.helpOpen = false;
    this.gatherMouse = false;
    this.shotMode = this.params.has('shot');
    this.shotReady = false;
    // A handle for automated play-testing (and for curious players in the
    // console); the game itself never reads it.
    window.__embervale = this;

    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.buildHotbar();
    this.bindButtons();
    this.resetWorld(this.seed);

    if (this.shotMode) {
      stageShot(this, this.params.get('shot') ?? 'play', this.seed);
    }
    this.lastTs = 0;
    requestAnimationFrame((ts) => this.loop(ts));
  }

  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  resetWorld(seed) {
    this.world = generateWorld(seed);
    this.player = createPlayer(this.world.spawn);
    this.wolves = [];
    this.floaters = [];
    this.cycleT = 0.12;
    this.prevT = this.cycleT;
    this.day = 1;
    this.packOut = false;
    this.raining = false;
    this.rainIn = randRange(this.rng, 50, 90);
    this.stats = { gathered: 0, crafted: 0, kills: 0, eaten: 0 };
    this.deathCause = null;
  }

  // --- screens ---------------------------------------------------------
  show(id) { $(id).classList.remove('hidden'); }
  hide(id) { $(id).classList.add('hidden'); }

  startGame() {
    this.sfx.ensure();
    this.sfx.click();
    this.hide('title-screen');
    this.hide('end-screen');
    this.state = 'playing';
    this.toast('Day 1 — gather wood and stone before dusk.');
  }

  restart() {
    this.sfx.ensure();
    this.sfx.click();
    this.seed = (Math.random() * 2147483647) | 0;
    this.rng = mulberry32(this.seed);
    this.resetWorld(this.seed);
    this.hide('end-screen');
    this.hide('title-screen');
    this.state = 'playing';
    this.toast('A new vale, a new chance. Gather before dusk.');
  }

  togglePause() {
    if (this.state !== 'playing' && this.state !== 'paused') return;
    this.state = this.state === 'playing' ? 'paused' : 'playing';
    if (this.state === 'paused') this.show('pause-screen');
    else this.hide('pause-screen');
    this.sfx.click();
  }

  toggleHelp(open) {
    this.helpOpen = open ?? !this.helpOpen;
    if (this.helpOpen) this.show('help-screen');
    else this.hide('help-screen');
  }

  toggleMute() {
    this.sfx.ensure();
    const muted = this.sfx.toggleMute();
    $('btn-sound').textContent = muted ? '🔇 Muted' : '🔊 Sound';
    this.toast(muted ? 'Sound muted (M to unmute).' : 'Sound on.');
  }

  buildHotbar() {
    const bar = $('hotbar');
    bar.innerHTML = '';
    for (const slot of SLOTS) {
      const el = document.createElement('div');
      el.className = 'slot';
      el.id = `slot-${slot.id}`;
      el.innerHTML = `<span class="sym">${slot.sym}</span><span class="key">${slot.key}</span> ${slot.name}<br><span class="cnt"></span>`;
      el.title = `${slot.name} — ${slot.desc}`;
      el.addEventListener('click', () => {
        this.sfx.ensure();
        this.selectSlot(slot.id);
        this.sfx.click();
      });
      bar.appendChild(el);
    }
  }

  selectSlot(id) {
    this.player.selected = Number(slotById(id).key);
  }

  bindButtons() {
    $('btn-start').addEventListener('click', () => this.startGame());
    $('btn-again').addEventListener('click', () => this.restart());
    $('btn-resume').addEventListener('click', () => this.togglePause());
    $('btn-pause').addEventListener('click', () => this.togglePause());
    $('btn-sound').addEventListener('click', () => this.toggleMute());
    $('btn-help').addEventListener('click', () => this.toggleHelp(true));
    $('btn-close-help').addEventListener('click', () => this.toggleHelp(false));
    if (this.sfx.muted) $('btn-sound').textContent = '🔇 Muted';
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Enter' && this.state === 'title') this.startGame();
      if (e.code === 'Enter' && (this.state === 'over' || this.state === 'won')) this.restart();
    });
  }

  // --- feedback --------------------------------------------------------
  toast(text, warn = false) {
    const box = $('toasts');
    const el = document.createElement('div');
    el.className = warn ? 'toast warn' : 'toast';
    el.textContent = text;
    box.appendChild(el);
    while (box.children.length > 3) box.removeChild(box.firstChild);
    window.setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 4200);
  }

  floater(x, y, text, color = '#ffe9a8') {
    this.floaters.push({ x, y, text, color, life: 1 });
  }

  // --- the loop --------------------------------------------------------
  loop(ts) {
    requestAnimationFrame((t) => this.loop(t));
    const dt = Math.min(0.05, this.lastTs === 0 ? 0.016 : (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    this.time += dt;
    if (this.state === 'playing' && !this.helpOpen) this.update(dt);
    this.render();
    if (this.shotMode && !this.shotReady) {
      this.shotReady = true;
      window.__shotReady = true;
    }
    this.input.endFrame();
  }

  update(dt) {
    const p = this.player;
    // Day-night clock.
    this.prevT = this.cycleT;
    this.cycleT += dt / CONFIG.day.cycleSec;
    if (this.cycleT >= 1) {
      this.cycleT -= 1;
      this.onDawn();
      if (this.state !== 'playing') return;
    }
    const isNight = this.cycleT >= CONFIG.day.dayFraction;
    if (isNight && this.prevT < CONFIG.day.dayFraction) this.onDusk();

    // Weather.
    if (this.raining) {
      this.rainLeft -= dt;
      if (this.rainLeft <= 0) {
        this.raining = false;
        this.rainIn = randRange(this.rng, CONFIG.weather.minGapSec, CONFIG.weather.maxGapSec);
      }
    } else {
      this.rainIn -= dt;
      if (this.rainIn <= 0) {
        this.raining = true;
        this.rainLeft = randRange(this.rng, CONFIG.weather.minLenSec, CONFIG.weather.maxLenSec);
        this.toast('Rain rolls in over the vale…');
      }
    }

    // Hotbar keys.
    for (const slot of SLOTS) {
      if (this.input.wasPressed(`Digit${slot.key}`)) {
        this.selectSlot(slot.id);
        this.sfx.ensure();
        this.sfx.click();
      }
    }
    if (this.input.wasPressed('KeyM')) this.toggleMute();
    if (this.input.wasPressed('KeyH')) this.toggleHelp();
    if (this.input.wasPressed('KeyP') || this.input.wasPressed('Escape')) this.togglePause();

    // Mouse position in world coordinates, for aiming and placing.
    this.input.mouseWorldX = this.input.mouseX + this.camera.x;
    this.input.mouseWorldY = this.input.mouseY + this.camera.y;

    // Gather: hold E, or hold the mouse on a resource.
    const wantGather = this.input.isDown('KeyE') || this.gatherMouse;
    if (wantGather) {
      const status = gatherTick({ player: p, world: this.world, stats: this.stats, eatFood }, dt);
      if (status) {
        if (status.done) {
          this.sfx.chop();
          this.sfx.pickup();
          this.floater(p.x, p.y - 30, status.done, '#b8e986');
          this.toast(status.done);
        } else {
          $('gather').style.display = 'block';
          $('gather-label').style.display = 'block';
          $('gather-fill').style.width = `${Math.round(status.progress * 100)}%`;
          $('gather-label').textContent = status.label;
        }
      } else {
        $('gather').style.display = 'none';
        $('gather-label').style.display = 'none';
      }
    } else {
      $('gather').style.display = 'none';
      $('gather-label').style.display = 'none';
    }

    // Use the selected slot: Space, or a mouse click. A click on a nearby
    // resource gathers it instead of swinging at it.
    const clicks = this.input.takeClicks();
    const usePressed = this.input.wasPressed('Space');
    if (usePressed || clicks.length > 0) {
      this.sfx.ensure();
      const click = clicks[0];
      const wx = click ? click.x + this.camera.x : p.x + Math.cos(p.face) * 64;
      const wy = click ? click.y + this.camera.y : p.y + Math.sin(p.face) * 64;
      if (click && this.nearestResourceNear(wx, wy)) {
        // Hold the button to keep gathering; the gather branch above runs
        // from the next frame on.
        this.gatherMouse = true;
      } else {
        this.useSelected(wx, wy);
      }
    }
    if (!this.input.mouseDown) this.gatherMouse = false;

    // The survivor's needs.
    const fireDist = nearestFire(this.world, p.x, p.y);
    updatePlayer(p, dt, this.input, this.world, { isNight, fireDist });
    if (p.dead) {
      this.endGame(false);
      return;
    }

    // Wolves.
    for (const w of [...this.wolves]) {
      const result = updateWolf(w, dt, p, this.world, this.wolves);
      if (result === 'bite') {
        hurtPlayer(p, w.damage);
        this.sfx.hurt();
        this.floater(p.x, p.y - 34, `-${w.damage}`, '#ff8a76');
        this.toast(w.alpha ? 'The alpha bites you!' : 'A wolf bites you!', true);
        if (p.dead) {
          this.endGame(false);
          return;
        }
      }
      if (w.state === 'flee' && Math.hypot(w.x - p.x, w.y - p.y) > 950) {
        this.wolves.splice(this.wolves.indexOf(w), 1);
      }
    }

    // Pick up dropped meat.
    for (const d of [...this.world.drops]) {
      if (Math.hypot(d.x - p.x, d.y - p.y) < 30) {
        this.world.drops.splice(this.world.drops.indexOf(d), 1);
        p.inv.meat += d.amount;
        this.stats.gathered += d.amount;
        this.sfx.pickup();
        this.floater(p.x, p.y - 30, `+${d.amount} wolf meat`, '#ffb3a3');
      }
    }

    // Floating text rises and fades.
    for (const f of [...this.floaters]) {
      f.y -= dt * 34;
      f.life -= dt * 0.9;
      if (f.life <= 0) this.floaters.splice(this.floaters.indexOf(f), 1);
    }

    // Warnings, at most one every six seconds.
    this.warnCd = Math.max(0, (this.warnCd ?? 0) - dt);
    if (this.warnCd <= 0) {
      if (p.hunger < 25) {
        this.toast('You are starving — eat berries or meat (slot 3).', true);
        this.warnCd = 6;
      } else if (isNight && p.warmth < 25) {
        this.toast('You are freezing — get to a campfire!', true);
        this.warnCd = 6;
      }
    }

    this.syncHud(isNight);
  }

  nearestResourceNear(wx, wy) {
    // True when the click lands on a gatherable within the player's reach.
    const { trees, rocks, bushes } = this.world;
    const p = this.player;
    const check = (list, pad) => {
      for (const o of list) {
        if (Math.hypot(o.x - wx, o.y - wy) < o.r + pad
          && Math.hypot(o.x - p.x, o.y - p.y) < CONFIG.player.gatherRange + 30) return true;
      }
      return false;
    };
    if (check(trees, 14)) return true;
    if (check(rocks, 14)) return true;
    for (const b of bushes) {
      if (b.berries > 0 && Math.hypot(b.x - wx, b.y - wy) < b.r + 14
        && Math.hypot(b.x - p.x, b.y - p.y) < CONFIG.player.gatherRange + 30) return true;
    }
    return false;
  }

  useSelected(wx, wy) {
    const p = this.player;
    const slot = SLOTS[p.selected - 1];
    if (!slot) return;
    if (slot.id === 'axe' && p.attackCd > 0) return;
    const result = useSlot(
      { player: p, world: this.world, stats: this.stats, eatFood },
      slot.id, wx, wy,
    );
    if (result.kind === 'swing') {
      p.attackCd = CONFIG.player.attackCooldown;
      p.swing = 1;
      p.swingAngle = p.face;
      this.sfx.swing();
      const dead = swingAt(this.wolves, p.x, p.y, p.face, CONFIG.player.attackRange, CONFIG.player.attackDamage);
      if (dead.length > 0) {
        this.sfx.hit();
        for (const w of dead) {
          this.wolves.splice(this.wolves.indexOf(w), 1);
          this.stats.kills += 1;
          this.world.drops.push({ x: w.x, y: w.y, kind: 'meat', amount: CONFIG.wolf.meatDrop });
          this.floater(w.x, w.y - 20, w.alpha ? 'Alpha down!' : 'Wolf down!', '#ffd97a');
        }
        this.toast(dead.length > 1 ? `${dead.length} wolves down!` : 'Wolf down — it dropped meat.');
      }
      return;
    }
    if (result.kind === 'eat') {
      this.stats.eaten += 1;
      this.sfx.eat();
      this.floater(p.x, p.y - 30, result.message, '#b8e986');
      this.toast(result.message);
      return;
    }
    if (result.kind === 'craft') {
      this.sfx.craft();
      this.floater(p.x, p.y - 30, result.message, '#ffd97a');
      this.toast(result.message);
      return;
    }
    if (result.kind === 'fail') {
      this.sfx.fail();
      this.toast(result.message, true);
    }
  }

  onDawn() {
    this.day += 1;
    onDawn(this.world);
    for (const w of this.wolves) w.state = 'flee';
    this.packOut = false;
    if (this.day >= CONFIG.day.winDay) {
      this.endGame(true);
      return;
    }
    this.sfx.dawn();
    this.toast(`Day ${this.day} — you survived the night.`);
    $('status').textContent = `Day ${this.day}. The sun rises over Embervale.`;
  }

  onDusk() {
    this.packOut = true;
    const pack = spawnPack(this.world, this.day, this.rng, this.player);
    this.wolves.push(...pack);
    this.sfx.dusk();
    this.sfx.wolf();
    this.toast(`Night ${this.day} falls — ${pack.length} wolves are coming.`, true);
    $('status').textContent = `Night ${this.day}. Wolves hunt in the dark.`;
  }

  endGame(won) {
    const p = this.player;
    this.state = won ? 'won' : 'over';
    if (!won) {
      this.deathCause = p.hunger <= 0 ? 'starved' : p.warmth <= 0 ? 'froze' : 'wolves';
      this.sfx.lose();
    } else {
      this.sfx.win();
    }
    $('end-title').textContent = won
      ? 'Dawn of day 6 — you survived!'
      : this.deathCause === 'starved'
        ? 'Hunger takes you…'
        : this.deathCause === 'froze'
          ? 'The cold takes you…'
          : 'The night takes you…';
    $('end-sub').textContent = won
      ? 'Five nights in the vale, and still standing. The lantern stays lit.'
      : 'The vale keeps your lantern now.';
    $('end-stats').innerHTML = [
      `Days survived: <b>${won ? 5 : Math.max(0, this.day - 1)}</b>`,
      `Gathered: <b>${this.stats.gathered}</b> &nbsp;·&nbsp; Built: <b>${this.stats.crafted}</b>`,
      `Wolves driven off: <b>${this.stats.kills}</b> &nbsp;·&nbsp; Meals eaten: <b>${this.stats.eaten}</b>`,
    ].join('<br>');
    this.show('end-screen');
  }

  syncHud(isNight) {
    const p = this.player;
    $('health-fill').style.width = `${p.health}%`;
    $('hunger-fill').style.width = `${p.hunger}%`;
    $('warmth-fill').style.width = `${p.warmth}%`;
    $('health-num').textContent = String(Math.ceil(p.health));
    $('hunger-num').textContent = String(Math.ceil(p.hunger));
    $('warmth-num').textContent = String(Math.ceil(p.warmth));
    $('day-line').textContent = `DAY ${this.day} · ${phaseName(this.cycleT, isNight)}`;
    const dot = $('dial-dot');
    dot.style.left = `calc(${(this.cycleT * 100).toFixed(1)}% - 8px)`;
    dot.textContent = isNight ? '☾' : '☀';
    dot.style.background = isNight ? '#b9c8e8' : '#ffd94a';
    dot.style.boxShadow = isNight ? '0 0 8px #b9c8e8' : '0 0 8px #ffd94a';
    const obj = $('objective');
    if (this.day === 1 && !isNight) obj.textContent = 'Gather wood, stone and berries — build a campfire before dusk.';
    else if (isNight) obj.textContent = 'Stay in the firelight. Wolves hunt tonight — the cold bites too.';
    else obj.textContent = `Survive 5 nights in the vale. Dawn of day 6 is the goal — day ${this.day} of 5 nights.`;
    // Hotbar counts and affordability.
    for (const slot of SLOTS) {
      const el = $(`slot-${slot.id}`);
      if (!el) continue;
      el.classList.toggle('sel', this.player.selected === Number(slot.key));
      const cnt = el.querySelector('.cnt');
      let text = '';
      let ok = true;
      if (slot.id === 'axe') text = 'ready';
      if (slot.id === 'torch') { text = `🪵 ${p.inv.wood}`; ok = p.inv.wood >= 2; }
      if (slot.id === 'food') { text = `🍓 ${p.inv.berry} 🍖 ${p.inv.meat}`; ok = p.inv.berry + p.inv.meat > 0; }
      if (slot.id === 'campfire') { text = `🪵 ${p.inv.wood} 🪨 ${p.inv.stone}`; ok = p.inv.wood >= 5 && p.inv.stone >= 3; }
      if (slot.id === 'wall') { text = `🪵 ${p.inv.wood}`; ok = p.inv.wood >= 4; }
      cnt.textContent = text;
      el.classList.toggle('cant', !ok);
    }
  }

  render() {
    const p = this.player;
    const W = this.canvas.width;
    const H = this.canvas.height;
    // The camera follows the player and leans toward where they face, so
    // danger shows up on screen before it reaches them.
    const lookX = Math.cos(p.face) * 42;
    const lookY = Math.sin(p.face) * 42;
    const tx = Math.max(0, Math.min(this.world.width - W, p.x + lookX - W / 2));
    const ty = Math.max(0, Math.min(this.world.height - H, p.y + lookY - H / 2));
    const cx = this.world.width < W ? (this.world.width - W) / 2 : tx;
    const cy = this.world.height < H ? (this.world.height - H) / 2 : ty;
    this.camera.x += (cx - this.camera.x) * 0.12;
    this.camera.y += (cy - this.camera.y) * 0.12;
    const isNight = this.cycleT >= CONFIG.day.dayFraction;
    drawScene(this.ctx, {
      world: this.world,
      player: p,
      wolves: this.wolves,
      camera: this.camera,
      time: this.time,
      nightFactor: nightFactor(this.cycleT),
      isNight,
      raining: this.raining,
      floaters: this.floaters,
    });
  }
}

new Game();
