// All drawing: the world (camera follows the player), the day/night light, the
// HUD (health / hunger / warmth, day clock, inventory, build menu, toasts) and
// the title / pause / game-over / win screens. No game rules live here.

import { BUILD, BUILD_ORDER, DAY_LENGTH, NIGHT_START, PALETTE, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;
export const SCREEN_WIN = 4;

function clamp(v, min, max) {
  return Math.min(max, Math.max(min, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** 1 in full daylight, 0 in the dead of night, smooth through dawn and dusk. */
export function daylight(time) {
  if (time < 0.08) return lerp(0.25, 1, time / 0.08);
  if (time < 0.5) return 1;
  if (time < NIGHT_START) return lerp(1, 0.35, (time - 0.5) / (NIGHT_START - 0.5));
  if (time < 0.92) return 0;
  return lerp(0, 0.25, (time - 0.92) / 0.08);
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(a, b, t) {
  const ca = hexRgb(a);
  const cb = hexRgb(b);
  return `rgb(${Math.round(lerp(ca[0], cb[0], t))}, ${Math.round(lerp(ca[1], cb[1], t))}, ${Math.round(lerp(ca[2], cb[2], t))})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW.width;
  dark.height = VIEW.height;
  const dctx = dark.getContext('2d');

  function camera(state) {
    const p = state.player;
    return {
      x: clamp(p.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(p.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
    };
  }

  function drawGround(state, cam, light) {
    const grass = light > 0.66
      ? PALETTE.grassDay
      : light > 0.2
        ? mixHex(PALETTE.grassDay, PALETTE.grassDusk, (0.66 - light) / 0.46)
        : mixHex(PALETTE.grassDusk, PALETTE.grassNight, (0.2 - light) / 0.2);
    ctx.fillStyle = grass;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Mown patches of dirt and grass tufts, fixed to the world.
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (let i = 0; i < 90; i += 1) {
      const x = ((i * 397) % WORLD.width) + 30;
      const y = ((i * 631) % WORLD.height) + 40;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.beginPath();
      ctx.ellipse(x, y, 26 + (i % 5) * 6, 12 + (i % 3) * 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The pond.
    const pond = state.pond;
    ctx.fillStyle = light > 0.3 ? PALETTE.water : PALETTE.waterNight;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y, pond.r - 8, pond.r * 0.72 - 6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('~ clear pond ~', pond.x, pond.y - 6);
    ctx.restore();
  }

  function drawNodes(state, cam, light) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const n of state.nodes) {
      if (n.regrow > 0) {
        // A stump where a tree was felled, or a picked bush: it grows back.
        if (n.kind === 0) {
          ctx.fillStyle = PALETTE.treeTrunk;
          ctx.beginPath();
          ctx.arc(n.x, n.y, 10, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }
      if (n.kind === 0) {
        // Pine: trunk + three stacked triangles, swaying a touch.
        const sway = Math.sin(state.elapsed * 1.2 + n.sway) * 2;
        ctx.fillStyle = PALETTE.treeTrunk;
        ctx.fillRect(n.x - 4, n.y + 8, 8, 16);
        ctx.fillStyle = n.x % 7 === 0 ? PALETTE.treeLeafAutumn : PALETTE.treeLeaf;
        for (let tier = 0; tier < 3; tier += 1) {
          const w = 34 - tier * 8;
          const y = n.y + 10 - tier * 16;
          ctx.beginPath();
          ctx.moveTo(n.x + sway - w / 2, y);
          ctx.lineTo(n.x + sway, y - 26);
          ctx.lineTo(n.x + sway + w / 2, y);
          ctx.closePath();
          ctx.fill();
        }
        // Hit flash: pale leaves show the tree is being chopped.
        if (n.hitsLeft < n.maxHits) {
          ctx.fillStyle = 'rgba(255,255,255,0.35)';
          ctx.beginPath();
          ctx.arc(n.x, n.y - 18, 8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (n.kind === 1) {
        ctx.fillStyle = PALETTE.rock;
        ctx.beginPath();
        ctx.moveTo(n.x - n.r, n.y + n.r * 0.5);
        ctx.lineTo(n.x - n.r * 0.4, n.y - n.r * 0.8);
        ctx.lineTo(n.x + n.r * 0.6, n.y - n.r * 0.6);
        ctx.lineTo(n.x + n.r, n.y + n.r * 0.5);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.rockDark;
        ctx.beginPath();
        ctx.moveTo(n.x - n.r * 0.4, n.y - n.r * 0.8);
        ctx.lineTo(n.x + n.r * 0.6, n.y - n.r * 0.6);
        ctx.lineTo(n.x + n.r * 0.2, n.y + n.r * 0.5);
        ctx.lineTo(n.x - n.r * 0.3, n.y + n.r * 0.5);
        ctx.closePath();
        ctx.fill();
      } else if (n.kind === 2) {
        ctx.fillStyle = PALETTE.berryBush;
        ctx.beginPath();
        ctx.arc(n.x - 8, n.y, 12, 0, Math.PI * 2);
        ctx.arc(n.x + 8, n.y, 12, 0, Math.PI * 2);
        ctx.arc(n.x, n.y - 8, 13, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.berry;
        for (let b = 0; b < 5; b += 1) {
          ctx.beginPath();
          ctx.arc(n.x - 10 + b * 5, n.y - 10 + (b % 2) * 8, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Grass tuft: a few golden blades.
        ctx.strokeStyle = PALETTE.grassTuft;
        ctx.lineWidth = 2;
        for (let b = -2; b <= 2; b += 1) {
          ctx.beginPath();
          ctx.moveTo(n.x + b * 4, n.y + 6);
          ctx.quadraticCurveTo(n.x + b * 5, n.y - 6, n.x + b * 7, n.y - 10);
          ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawStructures(state, cam, time) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const s of state.structures) {
      if (s.kind === 'campfire') {
        // Stone ring + logs + animated flame.
        ctx.fillStyle = PALETTE.rockDark;
        for (let i = 0; i < 7; i += 1) {
          const a = (i / 7) * Math.PI * 2;
          ctx.beginPath();
          ctx.arc(s.x + Math.cos(a) * 22, s.y + Math.sin(a) * 16, 6, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = PALETTE.treeTrunk;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(s.x - 12, s.y + 4);
        ctx.lineTo(s.x + 12, s.y - 4);
        ctx.moveTo(s.x - 12, s.y - 4);
        ctx.lineTo(s.x + 12, s.y + 4);
        ctx.stroke();
        const flick = Math.sin(time * 9 + s.flicker) * 3;
        ctx.fillStyle = PALETTE.fireOuter;
        ctx.beginPath();
        ctx.moveTo(s.x - 12, s.y);
        ctx.quadraticCurveTo(s.x + flick, s.y - 34, s.x + 12, s.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.fireMid;
        ctx.beginPath();
        ctx.moveTo(s.x - 8, s.y);
        ctx.quadraticCurveTo(s.x - flick, s.y - 22, s.x + 8, s.y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = PALETTE.fireCore;
        ctx.beginPath();
        ctx.arc(s.x, s.y - 4, 5 + flick * 0.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.kind === 'shelter') {
        ctx.fillStyle = PALETTE.shelter;
        ctx.beginPath();
        ctx.moveTo(s.x - 34, s.y + 18);
        ctx.lineTo(s.x - 20, s.y - 26);
        ctx.lineTo(s.x + 26, s.y - 26);
        ctx.lineTo(s.x + 34, s.y + 18);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(0,0,0,0.45)';
        ctx.fillRect(s.x - 14, s.y - 4, 28, 22);
        ctx.strokeStyle = '#5a3a1a';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(s.x - 34, s.y + 18);
        ctx.lineTo(s.x - 20, s.y - 26);
        ctx.moveTo(s.x + 34, s.y + 18);
        ctx.lineTo(s.x + 26, s.y - 26);
        ctx.stroke();
      } else {
        // Spike trap: four wooden spikes in the dirt.
        ctx.fillStyle = '#6b4a2f';
        ctx.beginPath();
        ctx.ellipse(s.x, s.y, 26, 14, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = PALETTE.spike;
        for (let i = 0; i < 4; i += 1) {
          const ox = -15 + i * 10;
          ctx.beginPath();
          ctx.moveTo(s.x + ox - 4, s.y + 6);
          ctx.lineTo(s.x + ox, s.y - 14);
          ctx.lineTo(s.x + ox + 4, s.y + 6);
          ctx.closePath();
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  function drawWolves(state, cam) {
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const w of state.wolves) {
      ctx.fillStyle = w.flash > 0 ? '#8a8f9a' : PALETTE.wolf;
      ctx.beginPath();
      ctx.ellipse(w.x, w.y, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      // Head toward the player.
      const a = Math.atan2(state.player.y - w.y, state.player.x - w.x);
      const hx = w.x + Math.cos(a) * 18;
      const hy = w.y + Math.sin(a) * 10;
      ctx.beginPath();
      ctx.arc(hx, hy, 9, 0, Math.PI * 2);
      ctx.fill();
      // Ears.
      ctx.beginPath();
      ctx.moveTo(hx - 6, hy - 6);
      ctx.lineTo(hx - 3, hy - 13);
      ctx.lineTo(hx, hy - 6);
      ctx.moveTo(hx + 6, hy - 6);
      ctx.lineTo(hx + 3, hy - 13);
      ctx.lineTo(hx, hy - 6);
      ctx.fill();
      // Glowing eyes.
      ctx.fillStyle = PALETTE.wolfEye;
      ctx.beginPath();
      ctx.arc(hx + Math.cos(a - 0.4) * 5, hy + Math.sin(a - 0.4) * 5 - 2, 2, 0, Math.PI * 2);
      ctx.arc(hx + Math.cos(a + 0.4) * 5, hy + Math.sin(a + 0.4) * 5 - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      // Health pips above a hurt wolf.
      if (w.hp < 30) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(w.x - 16, w.y - 26, 32, 5);
        ctx.fillStyle = PALETTE.hp;
        ctx.fillRect(w.x - 16, w.y - 26, 32 * (w.hp / 30), 5);
      }
    }
    ctx.restore();
  }

  function drawPlayer(state, cam) {
    const p = state.player;
    ctx.save();
    ctx.translate(p.x - cam.x, p.y - cam.y);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 14, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body: a survivor in a ochre coat and hood.
    ctx.fillStyle = p.hurt > 0 && Math.floor(state.elapsed * 12) % 2 === 0 ? '#ffffff' : PALETTE.player;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(0, -3, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1c10';
    ctx.beginPath();
    ctx.arc(p.facing * 4, -3, 4.5, 0, Math.PI * 2);
    ctx.fill();
    // Axe swing arc.
    if (p.swing > 0.2) {
      const prog = 1 - p.swing / 0.45;
      const a = -1.2 + prog * 2.4;
      ctx.strokeStyle = '#d8d8e0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 34, a - 0.5, a + 0.5);
      ctx.stroke();
    }
    // Gather progress ring.
    if (p.gatherTarget >= 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + p.gatherProgress * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDarkness(state, cam, light) {
    const nightAlpha = clamp(1 - light, 0, 0.86);
    if (nightAlpha <= 0.02) return;
    dctx.clearRect(0, 0, VIEW.width, VIEW.height);
    dctx.fillStyle = `rgba(4, 7, 22, ${nightAlpha})`;
    dctx.fillRect(0, 0, VIEW.width, VIEW.height);
    dctx.globalCompositeOperation = 'destination-out';
    function hole(x, y, r) {
      const g = dctx.createRadialGradient(x, y, r * 0.15, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,0.95)');
      g.addColorStop(0.7, 'rgba(0,0,0,0.55)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = g;
      dctx.beginPath();
      dctx.arc(x, y, r, 0, Math.PI * 2);
      dctx.fill();
    }
    // The player's lantern light.
    hole(state.player.x - cam.x, state.player.y - cam.y, 130);
    for (const s of state.structures) {
      if (s.kind === 'campfire') hole(s.x - cam.x, s.y - cam.y, 210);
    }
    dctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(dark, 0, 0);
  }

  function bar(x, y, w, h, frac, color, label, value) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 2, y + 2, (w - 4) * clamp(frac, 0, 1), h - 4);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${label} ${value}`, x + 6, y + h - 5);
  }

  function drawHud(state, ui) {
    const p = state.player;
    const isNight = state.time >= NIGHT_START;
    // Top-left: needs.
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.beginPath();
    ctx.roundRect(14, 12, 250, 96, 10);
    ctx.fill();
    ctx.stroke();
    bar(24, 22, 230, 18, p.hp / 100, PALETTE.hp, 'HP', Math.ceil(p.hp));
    bar(24, 46, 230, 18, p.hunger / 100, PALETTE.hunger, 'Hunger', Math.ceil(p.hunger));
    bar(24, 70, 230, 18, p.warmth / 100, PALETTE.warmth, 'Warmth', Math.ceil(p.warmth));
    // Top-center: day + clock.
    const dayLabel = `Day ${state.day} / ${5}`;
    const clockLabel = isNight ? 'Night — wolves hunt' : state.time < 0.5 ? 'Morning' : 'Afternoon';
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width / 2 - 150, 12, 300, 46, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${dayLabel} · ${clockLabel}`, VIEW.width / 2, 31);
    // Day progress bar with a sun/moon marker.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(VIEW.width / 2 - 130, 42, 260, 6);
    ctx.fillStyle = isNight ? '#c9d4ff' : '#ffcf3f';
    ctx.fillRect(VIEW.width / 2 - 130, 42, 260 * state.time, 6);
    ctx.beginPath();
    ctx.arc(VIEW.width / 2 - 130 + 260 * state.time, 45, 6, 0, Math.PI * 2);
    ctx.fill();
    // Top-right: score + wolves slain.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 214, 12, 200, 46, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`Score ${state.score}`, VIEW.width - 26, 31);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(`Wolves slain ${state.wolvesSlain}`, VIEW.width - 26, 49);
    // Bottom: inventory bar.
    const items = [
      ['🪵 Wood', state.inv.wood],
      ['🪨 Stone', state.inv.stone],
      ['🫐 Berries', state.inv.berries],
      ['🌾 Fiber', state.inv.fiber],
      ['🍖 Meat', state.inv.meat],
    ];
    const bw = 118;
    const total = items.length * bw + (items.length - 1) * 8;
    let bx = (VIEW.width - total) / 2;
    const by = VIEW.height - 52;
    ctx.textAlign = 'center';
    for (const [label, count] of items) {
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, 36, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 14px system-ui, sans-serif';
      ctx.fillText(`${label} × ${count}`, bx + bw / 2, by + 23);
      bx += bw + 8;
    }
    // Controls hint, under the score panel (top-right, clear of the inventory bar).
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 474, 66, 460, 28, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('WASD move · E gather · Space/click attack · F eat · B build · P pause', VIEW.width - 24, 85);
    // Build menu.
    if (ui.buildMenuOpen) {
      const mw = 380;
      const mh = 132;
      const mx = VIEW.width - mw - 16;
      const my = VIEW.height - mh - 60;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(mx, my, mw, mh, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Build (press 1 / 2 / 3)', mx + 14, my + 24);
      ctx.font = '600 14px system-ui, sans-serif';
      BUILD_ORDER.forEach((kind, i) => {
        const cost = BUILD[kind];
        const parts = Object.entries(cost)
          .filter(([k]) => k !== 'label' && k !== 'key')
          .map(([r, a]) => `${a} ${r}`)
          .join(' + ');
        const afford = Object.entries(cost)
          .filter(([k]) => k !== 'label' && k !== 'key')
          .every(([r, a]) => (state.inv[r] ?? 0) >= a);
        ctx.fillStyle = afford ? PALETTE.text : PALETTE.muted;
        ctx.fillText(`${i + 1}. ${cost.label} — ${parts}  (built: ${state.built[kind]})`, mx + 14, my + 48 + i * 22);
      });
    }
    // Toasts.
    ctx.textAlign = 'left';
    let ty = 120;
    for (const t of state.toasts) {
      ctx.globalAlpha = clamp(t.ttl, 0, 1);
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(14, ty, 330, 26, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 13px system-ui, sans-serif';
      ctx.fillText(t.text, 24, ty + 18);
      ctx.globalAlpha = 1;
      ty += 32;
    }
    // Low-need warnings.
    if (p.hunger < 25 || p.warmth < 25 || p.hp < 30) {
      const warn = p.hp < 30 ? 'You are badly hurt!' : p.hunger < 25 ? 'You are starving — eat (F)!' : 'You are freezing — find the fire!';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = '700 18px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(warn, VIEW.width / 2, 100);
    }
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(6, 10, 8, 0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.fillStyle = accent || PALETTE.text;
    ctx.font = '800 54px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(title, VIEW.width / 2, VIEW.height / 2 - 70);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 20px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, VIEW.width / 2, VIEW.height / 2 - 20 + i * 32);
    });
  }

  function draw(state, screen, best, ui) {
    ctx.canvas.width = VIEW.width;
    ctx.canvas.height = VIEW.height;
    const light = daylight(state.time);
    const cam = camera(state);
    drawGround(state, cam, light);
    drawNodes(state, cam, light);
    drawStructures(state, cam, state.elapsed);
    drawWolves(state, cam);
    drawPlayer(state, cam);
    drawDarkness(state, cam, light);

    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state, ui);
      if (screen === SCREEN_PAUSED) {
        overlay('Paused', ['Press P or Esc to keep surviving.'], PALETTE.text);
      }
    } else if (screen === SCREEN_TITLE) {
      ctx.fillStyle = 'rgba(6, 10, 8, 0.45)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      ctx.fillStyle = '#ffcf3f';
      ctx.font = '800 72px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('EMBERWILD', VIEW.width / 2, 250);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '600 24px system-ui, sans-serif';
      ctx.fillText('Survive 5 days in the wild — gather, build, and outlast the night.', VIEW.width / 2, 300);
      ctx.font = '600 18px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.muted;
      ctx.fillText('Chop wood · Mine stone · Pick berries · Build a campfire before dark', VIEW.width / 2, 340);
      ctx.fillText('Wolves hunt at night — fire and spikes keep them back.', VIEW.width / 2, 368);
      ctx.fillStyle = PALETTE.text;
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.fillText('Press Space or click to begin', VIEW.width / 2, 440);
      if (best > 0) {
        ctx.fillStyle = PALETTE.muted;
        ctx.font = '600 16px system-ui, sans-serif';
        ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 478);
      }
    } else if (screen === SCREEN_OVER) {
      overlay('You did not survive', [
        `You lasted ${state.daysSurvived} day${state.daysSurvived === 1 ? '' : 's'} · ${state.wolvesSlain} wolves slain`,
        `Gathered ${state.gathered.wood} wood, ${state.gathered.stone} stone, ${state.gathered.berries} berries`,
        `Built ${state.built.campfire} campfires, ${state.built.shelter} shelters, ${state.built.spikes} spike traps`,
        `Score ${state.score}   ·   Press Space to try again`,
      ], PALETTE.danger);
    } else if (screen === SCREEN_WIN) {
      overlay('YOU SURVIVED!', [
        `Five dawns in Emberwild — ${state.wolvesSlain} wolves slain, ${state.built.campfire + state.built.shelter + state.built.spikes} things built`,
        `Gathered ${state.gathered.wood} wood, ${state.gathered.stone} stone, ${state.gathered.berries} berries, ${state.gathered.fiber} fiber`,
        `Final score ${state.score}   ·   Press Space to play again`,
      ], '#ffcf3f');
    }
  }

  return { draw, daylight };
}
