// Embervale tuning: every number the game balances on lives here, so a
// single file answers "how fast, how hungry, how dangerous".
export const CONFIG = {
  world: { width: 2600, height: 1900, tile: 52 },
  counts: { trees: 74, rocks: 36, bushes: 30, tufts: 260 },
  day: {
    cycleSec: 150, // one full day + night
    dayFraction: 0.62, // share of the cycle that is daylight
    winDay: 6, // greet the dawn of day 6 and you have survived 5 nights
  },
  player: {
    speed: 238,
    radius: 15,
    maxHealth: 100,
    maxHunger: 100,
    maxWarmth: 100,
    attackDamage: 12,
    attackRange: 78,
    attackCooldown: 0.38,
    gatherRange: 92,
    gatherTime: 0.7, // seconds of holding E per yield
    hungerDrain: 0.55, // per second, always
    starveDrain: 2.2, // health per second at 0 hunger
    freezeDrain: 1.8, // health per second at 0 warmth
    coldDrain: 2.4, // warmth per second at night, away from firelight
    warmthRegenDay: 9,
    warmthRegenFire: 14,
    healthRegen: 1.1, // per second while fed and warm
    lanternRadius: 175,
  },
  food: { berry: 22, meat: 26 },
  gather: {
    tree: { wood: 3, label: 'Chopping wood' },
    rock: { stone: 3, label: 'Breaking stone' },
    bush: { berry: 3, label: 'Picking berries' },
  },
  costs: {
    torch: { wood: 2 },
    campfire: { wood: 5, stone: 3 },
    wall: { wood: 4 },
  },
  light: { campfire: 265, torch: 155 },
  wolf: {
    hp: 30,
    speed: 168,
    damage: 9,
    attackRange: 32,
    attackCooldown: 1.15,
    senseRange: 560,
    fireAvoid: 175, // wolves will not step inside a fire's light
    meatDrop: 1,
  },
  alpha: {
    // from night 3 on, one bigger, darker alpha leads the pack
    hp: 62,
    speed: 192,
    damage: 14,
    attackRange: 36,
    attackCooldown: 1.0,
    senseRange: 640,
    fireAvoid: 150,
  },
  weather: { minGapSec: 45, maxGapSec: 95, minLenSec: 12, maxLenSec: 22 },
};
