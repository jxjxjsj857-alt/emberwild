// Emberwild — tuning numbers and colours in one place. The playfield is a fixed
// 1280x720 logical viewport; the world itself is larger and the camera follows the
// player, so no rule below depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 2560, height: 1920 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day (dawn to dawn) in seconds of play. Night is the last 40% of it. */
export const DAY_LENGTH = 150;
export const NIGHT_START = 0.6; // fraction of the day when dusk begins
export const WIN_DAYS = 5; // survive this many dawns to win

export const PLAYER = {
  radius: 16,
  speed: 210,
  gatherRange: 64,
  gatherRate: 1, // progress per second while holding gather
  attackRange: 58,
  attackDamage: 14,
  attackCooldown: 0.45,
  hurtCooldown: 0.8,
  maxHp: 100,
  maxHunger: 100,
  maxWarmth: 100,
};

export const NEEDS = {
  hungerPerSecond: 0.55, // ~3 minutes of play per full belly
  warmthDrainNight: 2.2, // per second at night, away from fire
  warmthDrainDay: 0.15,
  warmthNearFire: 6, // per second regained standing by a campfire
  hpRegenShelter: 1.6, // per second while resting by your shelter
  hpStarving: 2.0, // per second lost at 0 hunger
  hpFreezing: 2.5, // per second lost at 0 warmth
  berryHunger: 26,
  berryHp: 4,
  meatHunger: 55,
  meatHp: 8,
};

export const GATHER = {
  treeWood: 3,
  treeHits: 3, // gather actions to fell one tree
  rockStone: 2,
  rockHits: 3,
  bushBerries: 3,
  bushHits: 1,
  grassFiber: 2,
  grassHits: 1,
  regrowSeconds: 45, // a harvested node grows back after this long
};

export const BUILD = {
  campfire: { wood: 5, stone: 3, label: 'Campfire', key: '1' },
  shelter: { wood: 8, fiber: 4, label: 'Shelter', key: '2' },
  spikes: { wood: 4, stone: 2, label: 'Spike trap', key: '3' },
};
export const BUILD_ORDER = ['campfire', 'shelter', 'spikes'];

export const WOLF = {
  radius: 15,
  speed: 165,
  hp: 30,
  damage: 9,
  attackCooldown: 1.1,
  attackRange: 34,
  fearFireRadius: 150, // wolves will not come closer to a lit campfire than this
  meatDrop: 1,
  spawnPerNight: 3,
};

export const PALETTE = {
  grassDay: '#5d8a4a',
  grassNight: '#1d2b1e',
  grassDusk: '#4a5a38',
  dirt: '#8a6f4d',
  water: '#3f7fa8',
  waterNight: '#16324a',
  treeTrunk: '#6b4a2f',
  treeLeaf: '#2f6b2f',
  treeLeafAutumn: '#7a8a2f',
  rock: '#8d8d94',
  rockDark: '#6a6a72',
  berry: '#c0392b',
  berryBush: '#2e5d2e',
  grassTuft: '#c9b458',
  player: '#e8b64c',
  playerHood: '#7a4a21',
  wolf: '#3a3f4a',
  wolfEye: '#ffcf3f',
  fireCore: '#ffcf3f',
  fireMid: '#ff7b24',
  fireOuter: '#e53d00',
  shelter: '#8a5a2e',
  spike: '#c8c8d0',
  panel: 'rgba(12, 16, 12, 0.78)',
  panelBorder: 'rgba(255, 255, 255, 0.18)',
  text: '#f2f0e4',
  muted: '#b9bfa8',
  hp: '#e5534b',
  hunger: '#f2a93b',
  warmth: '#4fc3f7',
  danger: '#ff5a4b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best result is kept between visits (this browser only). */
export const BEST_KEY = 'emberwild.best';
