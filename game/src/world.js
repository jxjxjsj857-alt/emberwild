// Emberwild's rules and state, with no drawing and no browser in it: the player,
// the gatherable world, building, wolves, hunger/warmth/health and the day/night
// cycle. step() advances one fixed step and returns what happened as bit flags,
// so the caller can react (sounds, announcements) without the world knowing
// about screens or sound. Nothing here allocates after createWorld returns.

import { BUILD, BUILD_ORDER, DAY_LENGTH, GATHER, NEEDS, NIGHT_START, PLAYER, STEP, WIN_DAYS, WOLF, WORLD } from './config.js';

export const NODE_TREE = 0;
export const NODE_ROCK = 1;
export const NODE_BUSH = 2;
export const NODE_GRASS = 3;

export const EVENT_GATHER = 1;
export const EVENT_NODE_DONE = 2;
export const EVENT_BUILD = 4;
export const EVENT_HIT = 8;
export const EVENT_WOLF_DIE = 16;
export const EVENT_EAT = 32;
export const EVENT_OVER = 64;
export const EVENT_WIN = 128;
export const EVENT_DAWN = 256;
export const EVENT_NIGHT = 512;
export const EVENT_CANNOT_BUILD = 1024;

const NODE_DEFS = {
  [NODE_TREE]: { hits: GATHER.treeHits, yields: { wood: GATHER.treeWood } },
  [NODE_ROCK]: { hits: GATHER.rockHits, yields: { stone: GATHER.rockStone } },
  [NODE_BUSH]: { hits: GATHER.bushHits, yields: { berries: GATHER.bushBerries } },
  [NODE_GRASS]: { hits: GATHER.grassHits, yields: { fiber: GATHER.grassFiber } },
};

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

export function createWorld(random) {
  const state = {
    day: 1,
    time: 0.08, // fraction of the day: 0 = dawn, 1 = next dawn
    player: {
      x: WORLD.width / 2,
      y: WORLD.height / 2,
      hp: PLAYER.maxHp,
      hunger: PLAYER.maxHunger,
      warmth: PLAYER.maxWarmth,
      facing: 1,
      moving: false,
      swing: 0,
      hurt: 0,
      gatherTarget: -1,
      gatherProgress: 0,
    },
    inv: { wood: 0, stone: 0, berries: 2, fiber: 0, meat: 0 },
    gathered: { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0 },
    built: { campfire: 0, shelter: 0, spikes: 0 },
    nodes: [],
    structures: [],
    wolves: [],
    toasts: [],
    score: 0,
    over: false,
    won: false,
    daysSurvived: 0,
    wolvesSlain: 0,
    nightSpawned: false,
    duskAnnounced: false,
    elapsed: 0,
  };

  function scatterNodes() {
    state.nodes = [];
    // A pond in the north-west, kept clear of nodes.
    const pond = { x: 520, y: 420, r: 190 };
    function clearOfPond(x, y, pad) {
      return dist(x, y, pond.x, pond.y) > pond.r + pad;
    }
    function place(kind, count, minR, maxR) {
      for (let i = 0; i < count; i += 1) {
        let x = 0;
        let y = 0;
        let tries = 0;
        do {
          x = random.range(80, WORLD.width - 80);
          y = random.range(80, WORLD.height - 80);
          tries += 1;
        } while (tries < 20 && (!clearOfPond(x, y, 60) || dist(x, y, state.player.x, state.player.y) < 120));
        state.nodes.push({
          kind,
          x,
          y,
          r: random.range(minR, maxR),
          hitsLeft: NODE_DEFS[kind].hits,
          maxHits: NODE_DEFS[kind].hits,
          regrow: 0,
          sway: random.range(0, Math.PI * 2),
        });
      }
    }
    place(NODE_TREE, 70, 20, 30);
    place(NODE_ROCK, 34, 16, 26);
    place(NODE_BUSH, 30, 14, 20);
    place(NODE_GRASS, 46, 10, 15);
    state.pond = pond;
  }

  function toast(text) {
    state.toasts.push({ text, ttl: 3.5 });
    if (state.toasts.length > 4) state.toasts.shift();
  }

  function nearestNode(maxRange) {
    const p = state.player;
    let best = null;
    let bestD = maxRange;
    for (let i = 0; i < state.nodes.length; i += 1) {
      const n = state.nodes[i];
      if (n.regrow > 0) continue;
      const d = dist(p.x, p.y, n.x, n.y) - n.r;
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  function isNight() {
    return state.time >= NIGHT_START;
  }

  function nearFire() {
    const p = state.player;
    for (const s of state.structures) {
      if (s.kind === 'campfire' && dist(p.x, p.y, s.x, s.y) < 170) return true;
    }
    return false;
  }

  function nearShelter() {
    const p = state.player;
    for (const s of state.structures) {
      if (s.kind === 'shelter' && dist(p.x, p.y, s.x, s.y) < 130) return true;
    }
    return false;
  }

  function tryBuild(kind) {
    const cost = BUILD[kind];
    for (const [res, amount] of Object.entries(cost)) {
      if (res === 'label' || res === 'key') continue;
      if ((state.inv[res] ?? 0) < amount) {
        toast(`Need ${amount} ${res} for a ${cost.label} (have ${state.inv[res] ?? 0})`);
        return EVENT_CANNOT_BUILD;
      }
    }
    for (const [res, amount] of Object.entries(cost)) {
      if (res === 'label' || res === 'key') continue;
      state.inv[res] -= amount;
    }
    const p = state.player;
    const angle = random.range(0, Math.PI * 2);
    const d = kind === 'campfire' ? 70 : 90;
    state.structures.push({
      kind,
      x: clamp(p.x + Math.cos(angle) * d, 60, WORLD.width - 60),
      y: clamp(p.y + Math.sin(angle) * d, 60, WORLD.height - 60),
      hp: kind === 'spikes' ? 40 : Infinity,
      flicker: random.range(0, Math.PI * 2),
    });
    state.built[kind] += 1;
    toast(`${cost.label} built!`);
    return EVENT_BUILD;
  }

  function tryEat() {
    if (state.inv.meat > 0) {
      state.inv.meat -= 1;
      state.player.hunger = clamp(state.player.hunger + NEEDS.meatHunger, 0, PLAYER.maxHunger);
      state.player.hp = clamp(state.player.hp + NEEDS.meatHp, 0, PLAYER.maxHp);
      toast('Ate cooked wolf meat. +55 hunger');
      return EVENT_EAT;
    }
    if (state.inv.berries > 0) {
      state.inv.berries -= 1;
      state.player.hunger = clamp(state.player.hunger + NEEDS.berryHunger, 0, PLAYER.maxHunger);
      state.player.hp = clamp(state.player.hp + NEEDS.berryHp, 0, PLAYER.maxHp);
      toast('Ate berries. +26 hunger');
      return EVENT_EAT;
    }
    toast('Nothing to eat — gather berries or hunt wolves');
    return 0;
  }

  function spawnWolves(count) {
    const p = state.player;
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, Math.PI * 2);
      const d = random.range(620, 780);
      state.wolves.push({
        x: clamp(p.x + Math.cos(angle) * d, 50, WORLD.width - 50),
        y: clamp(p.y + Math.sin(angle) * d, 50, WORLD.height - 50),
        hp: WOLF.hp,
        cooldown: 0,
        howled: false,
        flash: 0,
      });
    }
  }

  function attack() {
    const p = state.player;
    if (p.swing > 0) return 0;
    p.swing = PLAYER.attackCooldown;
    let events = 0;
    // Chop the nearest node in front of the player, or hit a wolf.
    let hitSomething = false;
    for (const w of state.wolves) {
      if (dist(p.x, p.y, w.x, w.y) < PLAYER.attackRange + WOLF.radius) {
        w.hp -= PLAYER.attackDamage;
        w.flash = 0.15;
        // Knock the wolf back a little.
        const dx = w.x - p.x;
        const dy = w.y - p.y;
        const len = Math.hypot(dx, dy) || 1;
        w.x = clamp(w.x + (dx / len) * 26, 40, WORLD.width - 40);
        w.y = clamp(w.y + (dy / len) * 26, 40, WORLD.height - 40);
        hitSomething = true;
        if (w.hp <= 0) {
          state.wolvesSlain += 1;
          state.inv.meat += WOLF.meatDrop;
          state.gathered.meat += WOLF.meatDrop;
          toast('Wolf slain! +1 meat');
          events |= EVENT_WOLF_DIE;
        }
        break;
      }
    }
    state.wolves = state.wolves.filter((w) => w.hp > 0);
    if (!hitSomething) {
      const node = nearestNode(PLAYER.attackRange + 30);
      if (node) {
        node.hitsLeft -= 1;
        hitSomething = true;
        if (node.hitsLeft <= 0) {
          const yields = NODE_DEFS[node.kind].yields;
          for (const [res, amount] of Object.entries(yields)) {
            state.inv[res] += amount;
            state.gathered[res] += amount;
          }
          node.regrow = GATHER.regrowSeconds;
          node.hitsLeft = node.maxHits;
          toast(`+${Object.entries(yields).map(([r, a]) => `${a} ${r}`).join(', ')}`);
          events |= EVENT_NODE_DONE;
        } else {
          events |= EVENT_GATHER;
        }
      }
    }
    return events;
  }

  function stepWolves(dt) {
    const p = state.player;
    for (const w of state.wolves) {
      if (w.cooldown > 0) w.cooldown -= dt;
      if (w.flash > 0) w.flash -= dt;
      // Wolves fear a lit campfire — but hunger makes them bolder every night, so
      // the pack closes in a little more each day. Steering: inside the fear
      // radius a wolf flees straight out from the fire; just outside it, it
      // circles; further out, it hunts the player.
      let tx = p.x;
      let ty = p.y;
      let speed = WOLF.speed;
      const fearRadius = Math.max(60, WOLF.fearFireRadius - 25 * (state.day - 1));
      let fire = null;
      let dFire = Infinity;
      for (const s of state.structures) {
        if (s.kind !== 'campfire') continue;
        const d = dist(w.x, w.y, s.x, s.y);
        if (d < dFire) {
          dFire = d;
          fire = s;
        }
      }
      if (fire && dFire < fearRadius) {
        const a = Math.atan2(w.y - fire.y, w.x - fire.x);
        tx = fire.x + Math.cos(a) * (fearRadius + 30);
        ty = fire.y + Math.sin(a) * (fearRadius + 30);
        speed = WOLF.speed;
      } else if (fire && dFire < fearRadius + 60) {
        const a = Math.atan2(w.y - fire.y, w.x - fire.x) + dt * 0.4;
        tx = fire.x + Math.cos(a) * (fearRadius + 20);
        ty = fire.y + Math.sin(a) * (fearRadius + 20);
        speed = WOLF.speed * 0.55;
      }
      const dx = tx - w.x;
      const dy = ty - w.y;
      const d = Math.hypot(dx, dy);
      if (d > 1) {
        w.x += (dx / d) * speed * dt;
        w.y += (dy / d) * speed * dt;
      }
      // Spike traps hurt wolves that step on them.
      for (const s of state.structures) {
        if (s.kind === 'spikes' && s.hp > 0 && dist(w.x, w.y, s.x, s.y) < 46) {
          w.hp -= 26 * dt;
          s.hp -= 26 * dt;
          if (w.hp <= 0) {
            state.wolvesSlain += 1;
            state.inv.meat += WOLF.meatDrop;
            state.gathered.meat += WOLF.meatDrop;
            toast('A wolf died on your spikes! +1 meat');
          }
        }
      }
      // Bite the player (distance to the player, not to the circling point).
      const dPlayer = dist(w.x, w.y, p.x, p.y);
      if (dPlayer < WOLF.attackRange && w.cooldown <= 0 && p.hurt <= 0) {
        p.hp -= WOLF.damage;
        p.hurt = PLAYER.hurtCooldown;
        w.cooldown = WOLF.attackCooldown;
        toast(`A wolf bit you! -${WOLF.damage} HP`);
      }
    }
    state.wolves = state.wolves.filter((w) => w.hp > 0);
    state.structures = state.structures.filter((s) => s.kind !== 'spikes' || s.hp > 0);
  }

  function reset() {
    state.day = 1;
    state.time = 0.08;
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.player.hp = PLAYER.maxHp;
    state.player.hunger = PLAYER.maxHunger;
    state.player.warmth = PLAYER.maxWarmth;
    state.player.swing = 0;
    state.player.hurt = 0;
    state.player.gatherTarget = -1;
    state.player.gatherProgress = 0;
    state.inv = { wood: 0, stone: 0, berries: 2, fiber: 0, meat: 0 };
    state.gathered = { wood: 0, stone: 0, berries: 0, fiber: 0, meat: 0 };
    state.built = { campfire: 0, shelter: 0, spikes: 0 };
    state.structures = [];
    state.wolves = [];
    state.toasts = [];
    state.score = 0;
    state.over = false;
    state.won = false;
    state.daysSurvived = 0;
    state.wolvesSlain = 0;
    state.nightSpawned = false;
    state.duskAnnounced = false;
    state.elapsed = 0;
    scatterNodes();
  }

  reset();

  return {
    state,
    isNight,
    nearFire,
    nearShelter,
    reset,

    /**
     * Advance the world one fixed step. `move` is a normalized {x, y} direction,
     * `gatherHeld` is E held down, `actions` is a bitmask from input.takeActions()
     * (attack / eat / build keys). Returns event bit flags.
     */
    step(dt, move, gatherHeld, actions) {
      if (state.over || state.won) return 0;
      let events = 0;
      const p = state.player;
      state.elapsed += dt;

      // --- clock: a new dawn, or dusk falling ---
      const prevTime = state.time;
      state.time += dt / DAY_LENGTH;
      if (state.time >= 1) {
        state.time -= 1;
        state.day += 1;
        state.daysSurvived = state.day - 1;
        state.nightSpawned = false;
        state.duskAnnounced = false;
        events |= EVENT_DAWN;
        if (state.day > WIN_DAYS) {
          state.won = true;
          state.score = state.daysSurvived * 1000 + state.wolvesSlain * 150
            + (state.gathered.wood + state.gathered.stone + state.gathered.berries + state.gathered.fiber) * 10
            + (state.built.campfire + state.built.shelter + state.built.spikes) * 200;
          return events | EVENT_WIN;
        }
        toast(`Day ${state.day} — you survived the night!`);
      }
      if (!state.duskAnnounced && prevTime < NIGHT_START && state.time >= NIGHT_START) {
        state.duskAnnounced = true;
        events |= EVENT_NIGHT;
        toast('Night falls — wolves are coming. Stay by the fire!');
      }

      // --- movement: axis-separated, so the player slides along trees and rocks;
      // if the straight line is blocked head-on, try deflecting around the
      // obstacle (±45°, then ±90°) instead of stopping dead ---
      p.moving = move.x !== 0 || move.y !== 0;
      if (p.moving) {
        p.facing = move.x < 0 ? -1 : move.x > 0 ? 1 : p.facing;
        const blockedAt = (x, y) => {
          for (const n of state.nodes) {
            if (n.regrow > 0) continue;
            // Collision is the trunk / the boulder's core, not the leafy canopy:
            // the forest looks dense but has room to walk through.
            const solid = n.kind === NODE_TREE ? 12 : n.r * 0.75;
            if ((n.kind === NODE_TREE || n.kind === NODE_ROCK) && dist(x, y, n.x, n.y) < solid + PLAYER.radius - 4) return true;
          }
          return false;
        };
        const rot = (d, angle) => {
          const c = Math.cos(angle);
          const s = Math.sin(angle);
          return { x: d.x * c - d.y * s, y: d.x * s + d.y * c };
        };
        const candidates = [move, rot(move, Math.PI / 4), rot(move, -Math.PI / 4), rot(move, Math.PI / 2), rot(move, -Math.PI / 2)];
        // First pass: a candidate whose whole step is clear — this is what walks
        // the player around an obstacle instead of grinding along its edge.
        let moved = false;
        for (const dir of candidates) {
          const nx = clamp(p.x + dir.x * PLAYER.speed * dt, 24, WORLD.width - 24);
          const ny = clamp(p.y + dir.y * PLAYER.speed * dt, 24, WORLD.height - 24);
          if (!blockedAt(nx, ny)) {
            p.x = nx;
            p.y = ny;
            moved = true;
            break;
          }
        }
        // Second pass: slide along the obstacle on whichever axis is clear.
        if (!moved) {
          for (const dir of candidates) {
            const nx = clamp(p.x + dir.x * PLAYER.speed * dt, 24, WORLD.width - 24);
            const ny = clamp(p.y + dir.y * PLAYER.speed * dt, 24, WORLD.height - 24);
            const freeX = !blockedAt(nx, p.y);
            const freeY = !blockedAt(p.x, ny);
            if (freeX || freeY) {
              if (freeX) p.x = nx;
              if (freeY) p.y = ny;
              break;
            }
          }
        }
      }

      // --- gathering (hold E near a node) ---
      if (gatherHeld) {
        const node = nearestNode(PLAYER.gatherRange);
        if (node) {
          p.gatherTarget = state.nodes.indexOf(node);
          p.gatherProgress += PLAYER.gatherRate * dt;
          if (p.gatherProgress >= 1) {
            p.gatherProgress = 0;
            events |= attack(); // one chop/pick per full progress bar
          }
        } else {
          p.gatherTarget = -1;
          p.gatherProgress = 0;
        }
      } else {
        p.gatherTarget = -1;
        p.gatherProgress = 0;
      }

      // --- actions ---
      if (actions & 8) events |= attack(); // ACTION_ATTACK
      if (actions & 16) events |= tryEat(); // ACTION_EAT
      if (actions & 64) events |= tryBuild('campfire');
      if (actions & 128) events |= tryBuild('shelter');
      if (actions & 256) events |= tryBuild('spikes');

      if (p.swing > 0) p.swing -= dt;
      if (p.hurt > 0) p.hurt -= dt;

      // --- needs: hunger always drains; warmth drains at night unless by a fire ---
      p.hunger = clamp(p.hunger - NEEDS.hungerPerSecond * dt, 0, PLAYER.maxHunger);
      if (isNight()) {
        if (nearFire()) p.warmth = clamp(p.warmth + NEEDS.warmthNearFire * dt, 0, PLAYER.maxWarmth);
        else p.warmth = clamp(p.warmth - NEEDS.warmthDrainNight * dt, 0, PLAYER.maxWarmth);
      } else {
        p.warmth = clamp(p.warmth - NEEDS.warmthDrainDay * dt, 0, PLAYER.maxWarmth);
      }
      if (p.hunger <= 0) p.hp -= NEEDS.hpStarving * dt;
      if (p.warmth <= 0) p.hp -= NEEDS.hpFreezing * dt;
      if (nearShelter() && p.hp < PLAYER.maxHp) {
        p.hp = clamp(p.hp + NEEDS.hpRegenShelter * dt, 0, PLAYER.maxHp);
      }

      // --- wolves: spawn at dusk, hunt until dawn ---
      if (isNight() && !state.nightSpawned) {
        state.nightSpawned = true;
        spawnWolves(WOLF.spawnPerNight + Math.min(2, state.day - 1));
      }
      if (state.wolves.length > 0) stepWolves(dt);
      if (!isNight() && state.wolves.length > 0) {
        // Dawn scatters the pack.
        state.wolves = [];
        toast('Dawn breaks — the wolves melt back into the trees.');
      }

      // --- regrow harvested nodes ---
      for (const n of state.nodes) {
        if (n.regrow > 0) n.regrow -= dt;
      }

      // --- toasts age out ---
      for (const t of state.toasts) t.ttl -= dt;
      state.toasts = state.toasts.filter((t) => t.ttl > 0);

      // --- death ---
      if (p.hp <= 0) {
        p.hp = 0;
        state.over = true;
        state.daysSurvived = state.day - 1;
        state.score = state.daysSurvived * 1000 + state.wolvesSlain * 150
          + (state.gathered.wood + state.gathered.stone + state.gathered.berries + state.gathered.fiber) * 10
          + (state.built.campfire + state.built.shelter + state.built.spikes) * 200;
        return events | EVENT_OVER;
      }
      return events;
    },
  };
}
