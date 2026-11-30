// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (walk to the nearest node of the kind it needs, hold gather, build a
// campfire), so the frame is what a short game really looks like and the same seed
// always gives the same frame.
import { STEP } from './config.js';
import { NODE_BUSH, NODE_ROCK, NODE_TREE } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const MAX_SECONDS = 900;
const SAMPLE = STEP;

/** Nearest harvestable node of `kind` to the player, or null. */
function nearestOfKind(state, kind) {
  const p = state.player;
  let best = null;
  let bestD = Infinity;
  for (const n of state.nodes) {
    if (n.kind !== kind || n.regrow > 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = n;
    }
  }
  return best;
}

/** One step of the bot: walk toward `target` (or stand still), gathering when close. */
function botStep(world, target, gatherKind) {
  const state = world.state;
  const p = state.player;
  if (!target) return world.step(STEP, { x: 0, y: 0 }, false, 0);
  const dx = target.x - p.x;
  const dy = target.y - p.y;
  const d = Math.hypot(dx, dy);
  const node = gatherKind !== undefined ? nearestOfKind(state, gatherKind) : null;
  const inRange = node && Math.hypot(node.x - p.x, node.y - p.y) - node.r < 64;
  if (inRange) return world.step(STEP, { x: 0, y: 0 }, true, 0);
  if (d < 1) return world.step(STEP, { x: 0, y: 0 }, false, 0);
  return world.step(STEP, { x: dx / d, y: dy / d }, false, 0);
}

/** Walk to the nearest node of `kind` and gather until `have(inv, res) >= amount`. */
function gatherUntil(world, kind, res, amount) {
  const state = world.state;
  let guard = 0;
  let stuck = 0;
  let lastX = state.player.x;
  let lastY = state.player.y;
  let sidestep = 0;
  while ((state.inv[res] ?? 0) < amount && guard < MAX_SECONDS / STEP) {
    const node = nearestOfKind(state, kind);
    if (!node) break;
    const p = state.player;
    const dx = node.x - p.x;
    const dy = node.y - p.y;
    const d = Math.hypot(dx, dy);
    const inRange = d - node.r < 64;
    if (inRange) {
      world.step(STEP, { x: 0, y: 0 }, true, 0);
    } else {
      let mx = dx / d;
      let my = dy / d;
      if (sidestep > 0) {
        // Slide around the tree or rock blocking the way.
        const px = -my;
        const py = mx;
        mx = (mx + px) / Math.SQRT2;
        my = (my + py) / Math.SQRT2;
        sidestep -= STEP;
      }
      world.step(STEP, { x: mx, y: my }, false, 0);
    }
    guard += 1;
    if (guard % 60 === 0) {
      const moved = Math.hypot(p.x - lastX, p.y - lastY);
      if (moved < 6 && !inRange) {
        stuck += 1;
        if (stuck >= 1) sidestep = 0.8;
      } else stuck = 0;
      lastX = p.x;
      lastY = p.y;
    }
    if (state.over || state.won) break;
  }
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name is
 * start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name !== 'play' && name !== 'night' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { x: 0, y: 0 }, false, 0);
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'end') {
    // A survivor who lasts one full day, then wanders away from the fire on the
    // second night — and learns why the fire matters.
    gatherUntil(world, NODE_TREE, 'wood', 8);
    gatherUntil(world, NODE_ROCK, 'stone', 3);
    gatherUntil(world, NODE_BUSH, 'berries', 3);
    if (!state.over) world.step(STEP, { x: 0, y: 0 }, false, 64); // build campfire
    // Wait out the first night by the fire.
    let guard = 0;
    while (state.day < 2 && guard < MAX_SECONDS / STEP && !state.over) {
      world.step(STEP, { x: 0, y: 0 }, false, 0);
      guard += 1;
    }
    // Day 2: at dusk, walk away from the campfire into the dark, then stand still.
    guard = 0;
    while (state.time < 0.65 && state.day === 2 && guard < MAX_SECONDS / STEP && !state.over) {
      world.step(STEP, { x: 0, y: 0 }, false, 0);
      guard += 1;
    }
    const fire = state.structures.find((s) => s.kind === 'campfire');
    if (fire && !state.over) {
      const away = Math.atan2(state.player.y - fire.y, state.player.x - fire.x);
      const dir = { x: Math.cos(away), y: Math.sin(away) };
      for (let i = 0; i < 3 / STEP && !state.over; i += 1) {
        world.step(STEP, dir, false, 0);
      }
    }
    guard = 0;
    while (!state.over && guard < MAX_SECONDS / STEP) {
      world.step(STEP, { x: 0, y: 0 }, false, 0);
      guard += 1;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
  }

  // play / night: a competent morning — gather, then build a campfire.
  gatherUntil(world, NODE_TREE, 'wood', 8);
  gatherUntil(world, NODE_ROCK, 'stone', 3);
  gatherUntil(world, NODE_BUSH, 'berries', 3);
  if (!state.over) world.step(STEP, { x: 0, y: 0 }, false, 64); // build campfire
  // Linger by the fire into the afternoon.
  let guard = 0;
  while (state.time < 0.45 && guard < MAX_SECONDS / STEP && !state.over) {
    world.step(STEP, { x: 0, y: 0 }, false, 0);
    guard += 1;
  }
  if (name === 'play') return { screen: SCREEN_PLAY, best: state.score };

  // night: wait for dusk, let the pack close in, and hold by the fire.
  guard = 0;
  while (state.time < 0.78 && guard < MAX_SECONDS / STEP && !state.over) {
    world.step(STEP, { x: 0, y: 0 }, false, 0);
    guard += 1;
  }
  // Give the wolves a few seconds to reach the firelight.
  for (let i = 0; i < 6 / STEP && !state.over; i += 1) {
    world.step(STEP, { x: 0, y: 0 }, false, 0);
  }
  return { screen: SCREEN_PLAY, best: state.score };
}
