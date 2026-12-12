// ASHGLASS — Deck of the Ember Spire.
// A complete roguelike deckbuilder: climb a branching map of rooms, fight
// telegraphed foes with a hand of glass-and-ember cards, draft rewards,
// collect relics and phials, and face the Ashen Sovereign at the summit.
// Rules live in logic.js; this shell owns screens, input and animation.

import { CARDS, ENEMIES, RELICS, PHIALS, NODE_TYPES } from './data.js';
import {
  newRun, newCombat, startPlayerTurn, playCard, endTurn, usePhial,
  needsTarget, livingEnemies, intentLabel, combatRewards, shopStock,
  pickEvent, applyEventChoice, grantRelic, randomRelic, gainGold, heal,
  makeCard, cardName, cardCost, runScore, reachableNodes, makeEnemy, chooseIntent,
} from './logic.js';
import { Rng } from './rng.js';
import { W, H, rr, label, wrapText, drawBackground, drawHero, drawCreature, drawCard, panel, button, hpBar } from './art.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const shotSeed = Number(params.get('seed') || 20261213);

let screen = 'title'; // title | map | combat | reward | shop | rest | event | over
let overlay = null;   // null | help | deck | picker
let run = null;
let combat = null;
let reward = null;
let shop = null;
let eventState = null;
let restDone = false;
let picker = null;
let selectedCard = null; // hand index awaiting a target
let hover = { x: -99, y: -99 };
let clickables = [];
let particles = [];
let floaters = [];
let banner = null; // { text, sub, until }
let heroHurtUntil = 0;
let drag = null;
let seedInput = '';
let lastTime = performance.now();

function announce(text) { if (statusEl) statusEl.textContent = text; }
function now() { return performance.now(); }

function showBanner(text, sub = '', ms = 1600) {
  banner = { text, sub, until: now() + ms, born: now() };
}

function burst(x, y, hue, count = 18, speed = 3.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1.2,
      life: 1, decay: 0.012 + Math.random() * 0.02,
      size: 2 + Math.random() * 4, hue: hue + Math.random() * 40 - 20,
    });
  }
}

function floater(x, y, text, color = '#ffd98a', size = 26) {
  floaters.push({ x, y, text, color, size, life: 1, vy: -0.9 });
}

function enemyPos(enemy) {
  const list = combat ? combat.enemies : [];
  const alive = list.filter((e) => !e.dead);
  const idx = Math.max(0, alive.indexOf(enemy));
  const n = Math.max(1, alive.length);
  const spread = list.some((e) => e.boss && !e.dead) ? [805, 1080] : n === 1 ? [880] : n === 2 ? [760, 1010] : [660, 875, 1090];
  const scale = enemy.boss ? 1.25 : enemy.elite ? 1.12 : n === 3 ? 0.86 : 1;
  return { x: spread[idx] ?? 880, y: enemy.boss ? 330 : 356, scale };
}
const HERO_POS = { x: 248, y: 368 };

// Turn logic events into particles, floating numbers and sound.
function presentEvents(events) {
  for (const ev of events) {
    if (ev.type === 'play') {
      if (ev.cardType === 'attack') sfx.playAttack();
      else if (ev.cardType === 'power') sfx.playPower();
      else sfx.playSkill();
    } else if (ev.type === 'damage' || ev.type === 'burnTick') {
      if (ev.enemy) {
        const p = enemyPos(ev.enemy);
        ev.enemy.flash = 6; ev.enemy.shake = 5;
        burst(p.x, p.y - 40, ev.type === 'burnTick' ? 24 : 8, ev.killed ? 42 : 18);
        floater(p.x, p.y - 130, ev.amount > 0 ? `-${ev.amount}` : 'Blocked', ev.type === 'burnTick' ? '#ff9a4d' : '#ffffff', ev.killed ? 34 : 27);
        if (ev.blocked > 0 && ev.amount > 0) floater(p.x + 44, p.y - 104, `🛡${ev.blocked}`, '#9fd0ff', 19);
        if (ev.killed) { sfx.death(); floater(p.x, p.y - 176, 'SHATTERED', '#ffc95e', 24); }
      } else {
        heroHurtUntil = now() + 350;
        burst(HERO_POS.x, HERO_POS.y - 40, 24, 20);
        floater(HERO_POS.x, HERO_POS.y - 150, `-${ev.amount} 🔥`, '#ff9a4d', 27);
        sfx.burn();
      }
    } else if (ev.type === 'playerDamage') {
      if (ev.amount > 0) {
        heroHurtUntil = now() + 350;
        burst(HERO_POS.x, HERO_POS.y - 40, 350, 16);
        floater(HERO_POS.x, HERO_POS.y - 150, `-${ev.amount}`, '#ff7a6b', 29);
        sfx.hurt();
      } else {
        floater(HERO_POS.x, HERO_POS.y - 150, 'Blocked', '#9fd0ff', 21);
        sfx.block();
      }
    } else if (ev.type === 'block') {
      const p = ev.enemy ? enemyPos(ev.enemy) : HERO_POS;
      floater(p.x, p.y - 140, `+${ev.amount} Block`, '#9fd0ff', 21);
      burst(p.x, p.y - 30, 205, 10, 2);
      sfx.block();
    } else if (ev.type === 'heal') {
      const p = ev.enemy ? enemyPos(ev.enemy) : HERO_POS;
      floater(p.x, p.y - 140, `+${ev.amount} HP`, '#8fe6a8', 23);
      burst(p.x, p.y - 40, 130, 14, 2);
      sfx.heal();
    } else if (ev.type === 'buff' || ev.type === 'status') {
      const p = ev.enemy && ev.who !== 'player' ? enemyPos(ev.enemy) : HERO_POS;
      floater(p.x, p.y - 168, ev.label, ev.type === 'buff' ? '#c9f29b' : '#e2b6ff', 20);
    } else if (ev.type === 'gold') {
      floater(HERO_POS.x, HERO_POS.y - 170, `+${ev.amount} Gold`, '#ffc95e', 23);
      sfx.gold();
    } else if (ev.type === 'energy') {
      floater(150, 560, `+${ev.amount} Energy`, '#ffd98a', 22);
    } else if (ev.type === 'draw') {
      sfx.draw();
    } else if (ev.type === 'summon') {
      const p = enemyPos(ev.enemy);
      burst(p.x, p.y - 40, 270, 30);
      floater(p.x, p.y - 150, 'Summoned!', '#e2b6ff', 22);
    } else if (ev.type === 'selfHarm') {
      floater(HERO_POS.x, HERO_POS.y - 150, `-${ev.amount}`, '#ff7a6b', 24);
    }
  }
}

// ------------------------------------------------------------ run flow ---
function startRun(seed) {
  run = newRun(seed);
  combat = null; reward = null; shop = null; eventState = null;
  overlay = null; selectedCard = null;
  screen = 'map';
  showBanner('The Ember Spire', 'Choose a room. Reach the summit. Shatter the Sovereign.', 2200);
  announce(`New run started with seed ${seed}. Choose a room on the map.`);
}

function enterNode(entry) {
  const { node } = entry;
  node.visited = true;
  run.current = node;
  run.floor = node.row + 1;
  selectedCard = null;
  const rng = run.rng.fork(`node-${node.row}-${node.col}-${run.floor}`);
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    combat = newCombat(run, node, rng);
    const events = startPlayerTurn(run, combat);
    screen = 'combat';
    presentEvents(events);
    if (node.type === 'boss') showBanner('♛ The Ashen Sovereign ♛', 'The summit. End the climb — or be ended.', 2400);
    else if (node.type === 'elite') showBanner('Elite', `${combat.enemies[0].name} bars the way.`, 1700);
    else showBanner(`Floor ${run.floor}`, combat.enemies.map((e) => e.name).join(' · '), 1300);
    announce(`Combat on floor ${run.floor} against ${combat.enemies.map((e) => e.name).join(', ')}.`);
  } else if (node.type === 'shop') {
    shop = { ...shopStock(run, rng), soldCards: new Set(), soldRelic: false, soldPhial: false, removed: false };
    screen = 'shop';
    showBanner('The Glass Market', 'Cards, relics and phials — coin only, no credit.', 1600);
  } else if (node.type === 'rest') {
    restDone = false;
    screen = 'rest';
    showBanner('Rest Site', 'A brazier, a whetstone, a moment of quiet.', 1600);
  } else if (node.type === 'event') {
    eventState = { event: pickEvent(rng), result: null, rng };
    screen = 'event';
  }
}

function afterCombat() {
  const node = combat.node;
  run.stats.battles += 1;
  if (node.type === 'elite') run.stats.elites += 1;
  if (node.type === 'boss') {
    run.won = true; run.over = true;
    screen = 'over';
    sfx.victory();
    announce('Victory. The Ashen Sovereign is shattered.');
    return;
  }
  reward = { ...combatRewards(run, node, run.rng.fork(`reward-${run.floor}`)), goldTaken: false, cardTaken: false, relicTaken: false, phialTaken: false };
  combat = null;
  screen = 'reward';
  sfx.victory();
  announce('Victory. Choose your spoils.');
}

function checkCombatEnd() {
  if (!combat || !combat.finished) return;
  if (combat.won) afterCombat();
  else {
    run.over = true; run.won = false;
    screen = 'over';
    sfx.defeat();
    announce('Defeat. The spire keeps another ember.');
  }
}

function tryPlayCard(handIndex, targetIndex = null) {
  if (!combat || combat.finished) return;
  const card = combat.hand[handIndex];
  if (!card) return;
  if (cardCost(card) > combat.energy) {
    floater(150, 545, 'Not enough Energy', '#ff7a6b', 20);
    sfx.click();
    return;
  }
  const alive = livingEnemies(combat);
  if (needsTarget(card) && alive.length > 1 && targetIndex === null) {
    selectedCard = handIndex;
    announce(`${cardName(card)} selected. Choose a target.`);
    return;
  }
  const target = targetIndex !== null ? targetIndex : combat.enemies.indexOf(alive[0]);
  try {
    const events = playCard(run, combat, handIndex, target);
    selectedCard = null;
    presentEvents(events);
    checkCombatEnd();
  } catch (err) {
    floater(640, 300, err.message, '#ff7a6b', 20);
  }
}

function tryEndTurn() {
  if (!combat || combat.finished) return;
  selectedCard = null;
  sfx.turn();
  const events = endTurn(run, combat);
  presentEvents(events);
  if (!combat.finished) showBanner(`Turn ${combat.turn}`, '', 700);
  checkCombatEnd();
}

function tryPhial(index, targetIndex = null) {
  if (!combat || combat.finished) return;
  const id = run.phials[index];
  if (!id) return;
  const def = PHIALS[id];
  const alive = livingEnemies(combat);
  const target = targetIndex !== null ? targetIndex : combat.enemies.indexOf(alive[0]);
  run.phials.splice(index, 1);
  const events = usePhial(run, combat, id, target);
  showBanner(def.name, def.text, 900);
  presentEvents(events);
  checkCombatEnd();
}

// ------------------------------------------------------------- drawing ---
function addClickable(x, y, w, h, action, id = '') {
  clickables.push({ x, y, w, h, action, id });
  return hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
}
function isHover(x, y, w, h) {
  return hover.x >= x && hover.x <= x + w && hover.y >= y && hover.y <= y + h;
}

function drawTopBar(t) {
  if (!run) return;
  ctx.fillStyle = 'rgba(10,6,18,0.82)';
  ctx.fillRect(0, 0, W, 52);
  ctx.strokeStyle = 'rgba(232,184,100,0.45)';
  ctx.beginPath(); ctx.moveTo(0, 52); ctx.lineTo(W, 52); ctx.stroke();
  label(ctx, 'ASHGLASS', 26, 27, { size: 21, color: '#ffc95e', align: 'left', weight: 800 });
  label(ctx, `♥ ${Math.max(0, run.hp)} / ${run.maxHp}`, 196, 27, { size: 19, color: '#ff9a8a', align: 'left', weight: 700, font: 'Verdana, sans-serif' });
  label(ctx, `⬤ ${run.gold} Gold`, 340, 27, { size: 18, color: '#ffd98a', align: 'left', weight: 700, font: 'Verdana, sans-serif' });
  label(ctx, `Floor ${run.floor} / 15`, 486, 27, { size: 18, color: '#c8d2e0', align: 'left', font: 'Verdana, sans-serif' });
  // deck button
  const deckHover = addClickable(612, 8, 118, 36, () => { overlay = overlay === 'deck' ? null : 'deck'; sfx.click(); });
  button(ctx, 612, 8, 118, 36, `▦ Deck ${run.deck.length}`, { hover: deckHover, hue: 215, size: 16 });
  // relics
  let rx = 752;
  for (const id of run.relics) {
    const relic = RELICS[id];
    ctx.fillStyle = `hsl(${relic.hue} 60% 30%)`;
    ctx.beginPath(); ctx.arc(rx + 15, 26, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `hsl(${relic.hue} 90% 68%)`; ctx.lineWidth = 1.8; ctx.stroke();
    label(ctx, relic.icon, rx + 15, 27, { size: 16, color: '#fff4dc' });
    if (isHover(rx, 8, 32, 36)) {
      panel(ctx, Math.min(rx - 60, W - 330), 58, 320, 74);
      label(ctx, relic.name, Math.min(rx - 60, W - 330) + 160, 80, { size: 17, color: '#ffd98a', weight: 700 });
      wrapText(ctx, relic.text, Math.min(rx - 60, W - 330) + 160, 106, 292, 19, { size: 14.5, color: '#e8dcc0' });
    }
    rx += 38;
  }
  // phials (clickable in combat)
  let px = 1086;
  run.phials.forEach((id, i) => {
    const phial = PHIALS[id];
    const hov = screen === 'combat'
      ? addClickable(px, 6, 40, 40, () => tryPhial(i))
      : isHover(px, 6, 40, 40);
    ctx.fillStyle = hov ? `hsl(${phial.hue} 75% 42%)` : `hsl(${phial.hue} 60% 28%)`;
    rr(ctx, px + 9, 12, 22, 30, 8); ctx.fill();
    ctx.fillStyle = '#e8dcc0'; rr(ctx, px + 15, 6, 10, 8, 2); ctx.fill();
    label(ctx, '✦', px + 20, 28, { size: 15, color: '#ffffff' });
    if (hov) {
      panel(ctx, px - 250, 58, 300, 78);
      label(ctx, phial.name, px - 100, 80, { size: 17, color: '#ffd98a', weight: 700 });
      wrapText(ctx, phial.text + (screen === 'combat' ? ' Click to drink.' : ''), px - 100, 106, 272, 19, { size: 14.5, color: '#e8dcc0' });
    }
    px += 46;
  });
}

function statusChips(x, y, entries) {
  let cx = x;
  for (const [icon, text, color] of entries) {
    if (!text) continue;
    ctx.font = '700 13px Verdana, sans-serif';
    const w = ctx.measureText(`${icon} ${text}`).width + 18;
    ctx.fillStyle = 'rgba(10,6,18,0.85)';
    rr(ctx, cx, y, w, 24, 12); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.4; ctx.stroke();
    label(ctx, `${icon} ${text}`, cx + w / 2, y + 13, { size: 13, color, weight: 700, font: 'Verdana, sans-serif' });
    cx += w + 6;
  }
  return cx;
}

function drawTitle(t) {
  drawBackground(ctx, t, 'spire');
  drawHero(ctx, 300, 430, 1.55, t);
  const sovereign = { art: 'sovereign', hue: 350, flash: 0, shake: 0 };
  ctx.save(); ctx.globalAlpha = 0.92;
  drawCreature(ctx, sovereign, 1010, 400, 1.5, t);
  ctx.restore();

  label(ctx, 'A S H G L A S S', W / 2, 128, { size: 92, color: '#f7ecd2', weight: 800 });
  label(ctx, '— Deck of the Ember Spire —', W / 2, 196, { size: 30, color: '#ffc95e', weight: 600 });
  wrapText(ctx, 'Climb fifteen floors of fused glass and living ash. Draft a deck, gather relics, '
    + 'read every enemy intent — and shatter the Ashen Sovereign at the summit.',
  W / 2, 248, 700, 27, { size: 19, color: '#d9cdb2' });

  const seed = seedInput ? Number(seedInput) : null;
  const newHover = addClickable(W / 2 - 170, 452, 340, 64, () => {
    sfx.click();
    startRun(seed !== null && Number.isFinite(seed) ? seed : Math.floor(Math.random() * 900000000) + 100000);
  });
  button(ctx, W / 2 - 170, 452, 340, 64, '⚔  New Run', { hover: newHover, size: 27 });
  const helpHover = addClickable(W / 2 - 170, 534, 340, 54, () => { overlay = 'help'; sfx.click(); });
  button(ctx, W / 2 - 170, 534, 340, 54, 'How to Play  (H)', { hover: helpHover, hue: 215, size: 21 });
  panel(ctx, W / 2 - 170, 606, 340, 46, { fill: 'rgba(10,6,18,0.7)' });
  label(ctx, seedInput ? `Seed: ${seedInput}  (Enter to start)` : 'Type digits for a custom seed (optional)', W / 2, 630,
    { size: 15.5, color: seedInput ? '#ffd98a' : '#9aa7bd', font: 'Verdana, sans-serif' });
  label(ctx, 'Mouse + keyboard · 1–9 play cards · E end turn · D deck · Esc pause · M mute', W / 2, 716,
    { size: 16, color: '#b8c2d4', font: 'Verdana, sans-serif' });
  label(ctx, 'Every run is seeded: same seed, same spire.', W / 2, 746, { size: 15, color: '#8d97ad' });
}

function nodeXY(node) {
  const x = 330 + node.col * 124 + ((node.row * 37 + node.col * 53) % 29) - 14;
  const y = 730 - node.row * 39.5;
  return { x, y };
}

function drawMap(t) {
  drawBackground(ctx, t, 'map');
  drawTopBar(t);
  label(ctx, 'Choose Your Path', 640, 86, { size: 34, color: '#f7ecd2', weight: 800 });
  label(ctx, run.current ? `Floor ${run.floor} cleared — the spire narrows above.` : 'Fifteen floors. One Sovereign. Pick a first room.',
    640, 116, { size: 16, color: '#cbbd9d' });

  const reachable = reachableNodes(run.map, run.current);
  const reachableSet = new Set(reachable.map((e) => e.node));

  // edges
  for (const row of run.map) {
    for (const node of row) {
      const a = nodeXY(node);
      for (const nextIndex of node.next) {
        const target = run.map[node.row + 1][nextIndex];
        const b = nodeXY(target);
        const live = reachableSet.has(target) && (run.current === node || !run.current);
        ctx.strokeStyle = node.visited && target.visited ? 'rgba(255,201,94,0.75)'
          : live ? `rgba(255,201,94,${0.55 + 0.35 * Math.sin(t * 0.005)})` : 'rgba(150,160,190,0.30)';
        ctx.lineWidth = live ? 3.2 : 2;
        ctx.setLineDash(live ? [] : [5, 6]);
        ctx.beginPath(); ctx.moveTo(a.x, a.y - 14); ctx.lineTo(b.x, b.y + 14); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }
  // nodes
  for (const row of run.map) {
    for (const node of row) {
      const { x, y } = nodeXY(node);
      const meta = NODE_TYPES[node.type];
      const isReachable = reachableSet.has(node);
      const isCurrent = run.current === node;
      const r = node.type === 'boss' ? 30 : 21;
      if (isReachable) {
        const pulse = r + 7 + Math.sin(t * 0.006) * 3.5;
        ctx.strokeStyle = 'rgba(255,217,138,0.9)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(x, y, pulse, 0, Math.PI * 2); ctx.stroke();
        addClickable(x - r - 6, y - r - 6, (r + 6) * 2, (r + 6) * 2, () => { sfx.click(); enterNode({ node }); });
      }
      const g = ctx.createRadialGradient(x - 6, y - 8, 3, x, y, r + 4);
      g.addColorStop(0, `hsl(${meta.hue} 72% ${node.visited ? 30 : 52}%)`);
      g.addColorStop(1, `hsl(${meta.hue} 65% ${node.visited ? 16 : 28}%)`);
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isCurrent ? '#ffffff' : `hsl(${meta.hue} 85% 70%)`;
      ctx.lineWidth = isCurrent ? 3.4 : 2;
      ctx.stroke();
      label(ctx, node.visited && !isCurrent ? '✓' : meta.icon, x, y + 1, { size: node.type === 'boss' ? 27 : 19, color: '#fff7e6', weight: 800 });
      if (isReachable || isHover(x - 30, y - 30, 60, 60)) {
        label(ctx, meta.label, x, y - r - 15, { size: 14.5, color: isReachable ? '#ffd98a' : '#c8d2e0', weight: 700, font: 'Verdana, sans-serif' });
      }
    }
  }
  // legend + run summary
  panel(ctx, 36, 150, 238, 372);
  label(ctx, 'The Spire', 155, 182, { size: 23, color: '#ffd98a', weight: 800 });
  let ly = 216;
  for (const [type, meta] of Object.entries(NODE_TYPES)) {
    ctx.fillStyle = `hsl(${meta.hue} 65% 38%)`;
    ctx.beginPath(); ctx.arc(76, ly, 15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `hsl(${meta.hue} 85% 70%)`; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, meta.icon, 76, ly + 1, { size: 14, color: '#fff7e6', weight: 800 });
    label(ctx, meta.label, 104, ly + 1, { size: 16.5, color: '#e8dcc0', align: 'left' });
    ly += 38;
  }
  label(ctx, `Deck ${run.deck.length} cards`, 155, ly + 8, { size: 15.5, color: '#b8c2d4', font: 'Verdana, sans-serif' });
  label(ctx, `Relics ${run.relics.length} · Phials ${run.phials.length}`, 155, ly + 34, { size: 15.5, color: '#b8c2d4', font: 'Verdana, sans-serif' });
  label(ctx, `Seed ${run.seed}`, 155, ly + 60, { size: 14, color: '#8d97ad', font: 'Verdana, sans-serif' });

  panel(ctx, 1006, 150, 238, 372);
  label(ctx, 'Your Deck', 1125, 182, { size: 23, color: '#ffd98a', weight: 800 });
  const counts = {};
  for (const card of run.deck) counts[cardName(card)] = (counts[cardName(card)] || 0) + 1;
  let dy = 216;
  for (const [name, count] of Object.entries(counts).slice(0, 10)) {
    label(ctx, `${count}×`, 1036, dy, { size: 15, color: '#ffc95e', align: 'left', font: 'Verdana, sans-serif', weight: 700 });
    label(ctx, name, 1072, dy, { size: 15.5, color: '#e8dcc0', align: 'left' });
    dy += 25;
  }
  if (Object.keys(counts).length > 10) label(ctx, '…press D for all', 1125, dy + 4, { size: 14, color: '#8d97ad' });
  label(ctx, 'Click a glowing room', 1125, 492, { size: 15.5, color: '#ffd98a', weight: 700 });
}

function intentIcon(move) {
  return { attack: '⚔', defend: '🛡', buff: '▲', debuff: '▼', burn: '🔥', heal: '✚', summon: '✦' }[move.kind] || '?';
}

function drawCombat(t) {
  const bossFight = combat.node.type === 'boss';
  drawBackground(ctx, t, bossFight ? 'boss' : 'spire');
  drawTopBar(t);
  label(ctx, bossFight ? '♛ The Summit ♛' : `Floor ${run.floor} — ${NODE_TYPES[combat.node.type].label}`,
    640, 80, { size: 24, color: '#e8dcc0', weight: 800 });
  label(ctx, `Turn ${combat.turn}`, 640, 108, { size: 15, color: '#9aa7bd', font: 'Verdana, sans-serif' });

  // hero
  drawHero(ctx, HERO_POS.x, HERO_POS.y, 1.18, t, now() < heroHurtUntil ? 1 : 0);
  label(ctx, 'The Emberwright', HERO_POS.x, HERO_POS.y + 152, { size: 19, color: '#f7ecd2', weight: 800 });
  hpBar(ctx, HERO_POS.x - 92, HERO_POS.y + 166, 184, run.hp, run.maxHp, combat.player.block);
  const p = combat.player;
  statusChips(52, HERO_POS.y + 118, [
    ['💪', p.strength ? `Str ${p.strength}` : '', '#c9f29b'],
    ['🌀', p.dexterity ? `Dex ${p.dexterity}` : '', '#9fd0ff'],
    ['🌵', p.thorns ? `Thorns ${p.thorns}` : '', '#8fe6a8'],
    ['🧱', p.plating ? `Plating ${p.plating}` : '', '#c8d2e0'],
    ['🔥', p.burn ? `Burn ${p.burn}` : '', '#ff9a4d'],
    ['▼', p.weak ? `Weak ${p.weak}` : '', '#e2b6ff'],
    ['◎', p.vulnerable ? `Vuln ${p.vulnerable}` : '', '#ffb6c9'],
  ]);

  // enemies
  for (const enemy of combat.enemies) {
    if (enemy.dead) continue;
    const pos = enemyPos(enemy);
    const targetable = selectedCard !== null;
    if (targetable) {
      const pulse = 96 + Math.sin(t * 0.008) * 7;
      ctx.strokeStyle = 'rgba(255,120,90,0.95)';
      ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y - 20, pulse * 0.78, pulse, 0, 0, Math.PI * 2); ctx.stroke();
    }
    const hov = addClickable(pos.x - 92, pos.y - 190, 184, 330, () => {
      if (selectedCard !== null) tryPlayCard(selectedCard, combat.enemies.indexOf(enemy));
    });
    if (hov && selectedCard !== null) {
      ctx.fillStyle = 'rgba(255,120,90,0.10)';
      ctx.beginPath(); ctx.ellipse(pos.x, pos.y - 20, 84, 118, 0, 0, Math.PI * 2); ctx.fill();
    }
    drawCreature(ctx, enemy, pos.x, pos.y, pos.scale, t);
    if (enemy.flash > 0) enemy.flash -= 1;
    if (enemy.shake > 0) enemy.shake = Math.max(0, enemy.shake - 0.7);
    // intent bubble
    const move = enemy.intent;
    if (move) {
      const text = `${intentIcon(move)} ${intentLabel(enemy)}`;
      ctx.font = '800 19px Verdana, sans-serif';
      const w = ctx.measureText(text).width + 30;
      const ix = pos.x - w / 2;
      const iy = enemy.boss ? 62 : pos.y - 218;
      ctx.fillStyle = move.kind === 'attack' ? 'rgba(120,22,28,0.92)' : 'rgba(24,18,48,0.92)';
      rr(ctx, ix, iy, w, 38, 19); ctx.fill();
      ctx.strokeStyle = move.kind === 'attack' ? '#ff8a7a' : '#b6a6ff';
      ctx.lineWidth = 2; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pos.x - 9, iy + 38); ctx.lineTo(pos.x + 9, iy + 38); ctx.lineTo(pos.x, iy + 52);
      ctx.closePath(); ctx.fill();
      label(ctx, text, pos.x, iy + 20, { size: 19, color: '#ffffff', weight: 800, font: 'Verdana, sans-serif' });
      if (!enemy.boss) label(ctx, 'intent', pos.x, iy - 13, { size: 11.5, color: '#cbbd9d', font: 'Verdana, sans-serif' });
    }
    label(ctx, enemy.name, pos.x, pos.y + 152, { size: enemy.boss ? 22 : 19, color: enemy.elite || enemy.boss ? '#ffc95e' : '#f7ecd2', weight: 800 });
    hpBar(ctx, pos.x - 92, pos.y + 166, 184, enemy.hp, enemy.maxHp, enemy.block);
    statusChips(pos.x - 92, pos.y + 118, [
      ['💪', enemy.strength ? `Str ${enemy.strength}` : '', '#c9f29b'],
      ['🔥', enemy.burn ? `Burn ${enemy.burn}` : '', '#ff9a4d'],
      ['▼', enemy.weak ? `Weak ${enemy.weak}` : '', '#e2b6ff'],
      ['◎', enemy.vulnerable ? `Vuln ${enemy.vulnerable}` : '', '#ffb6c9'],
    ]);
  }

  if (selectedCard !== null) {
    panel(ctx, 430, 118, 420, 44, { fill: 'rgba(90,20,24,0.9)', stroke: '#ff8a7a' });
    label(ctx, `Choose a target for ${cardName(combat.hand[selectedCard])}  (Esc cancels)`, 640, 141,
      { size: 17.5, color: '#ffe9e2', weight: 700 });
  }

  // energy orb
  const orbX = 104; const orbY = 604;
  const orbGlow = ctx.createRadialGradient(orbX, orbY, 6, orbX, orbY, 78);
  orbGlow.addColorStop(0, 'rgba(255,190,90,0.75)');
  orbGlow.addColorStop(1, 'rgba(255,150,50,0)');
  ctx.fillStyle = orbGlow;
  ctx.beginPath(); ctx.arc(orbX, orbY, 78, 0, Math.PI * 2); ctx.fill();
  const orb = ctx.createRadialGradient(orbX - 14, orbY - 16, 6, orbX, orbY, 52);
  orb.addColorStop(0, '#ffeec0'); orb.addColorStop(0.55, '#f5a83e'); orb.addColorStop(1, '#a85410');
  ctx.fillStyle = orb;
  ctx.beginPath(); ctx.arc(orbX, orbY, 50, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a3d0c'; ctx.lineWidth = 3; ctx.stroke();
  label(ctx, `${combat.energy}`, orbX, orbY - 8, { size: 40, color: '#fff8e6', weight: 800, font: 'Verdana, sans-serif' });
  label(ctx, `of ${combat.maxEnergy + combat.player.energyPerTurn}`, orbX, orbY + 24, { size: 15, color: '#fff0d0', font: 'Verdana, sans-serif' });
  label(ctx, 'ENERGY', orbX, orbY + 68, { size: 14, color: '#ffd98a', weight: 800, font: 'Verdana, sans-serif' });

  // piles
  const piles = [
    ['Draw', combat.drawPile.length, 52, '#3d5a80'],
    ['Discard', combat.discardPile.length, 126, '#5c4a72'],
    ['Exhaust', combat.exhaustPile.length, 200, '#6e3b3b'],
  ];
  for (const [name, count, x, color] of piles) {
    ctx.fillStyle = color;
    rr(ctx, x - 30, 688, 60, 72, 8); ctx.fill();
    ctx.strokeStyle = 'rgba(255,231,190,0.7)'; ctx.lineWidth = 1.8; ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    rr(ctx, x - 22, 696, 44, 56, 6); ctx.stroke();
    label(ctx, String(count), x, 720, { size: 25, color: '#ffffff', weight: 800, font: 'Verdana, sans-serif' });
    label(ctx, name, x, 774, { size: 13.5, color: '#cbbd9d', font: 'Verdana, sans-serif', weight: 700 });
  }

  // end turn
  const endHover = addClickable(1092, 612, 164, 62, tryEndTurn);
  button(ctx, 1092, 612, 164, 62, 'End Turn  ⏎', { hover: endHover, hue: 350, size: 21 });
  label(ctx, 'E / Space', 1174, 694, { size: 13.5, color: '#9aa7bd', font: 'Verdana, sans-serif' });

  // hand of cards, fanned
  const hand = combat.hand;
  const cardW = hand.length > 7 ? 132 : 150;
  const cardH = cardW * 1.42;
  const totalW = hand.length * (cardW * 0.86);
  const startX = 640 - totalW / 2 + cardW * 0.09;
  hand.forEach((card, i) => {
    const cx = startX + i * cardW * 0.86;
    const fan = hand.length > 1 ? (i - (hand.length - 1) / 2) / Math.max(1, hand.length - 1) : 0;
    let cy = 774 - cardH + Math.abs(fan) * 26;
    const hov = isHover(cx, cy, cardW, cardH) && !drag;
    if (hov || selectedCard === i) cy -= 44;
    const affordable = cardCost(card) <= combat.energy;
    if (drag && drag.index === i && drag.moved) {
      drawCard(ctx, card, drag.x - cardW / 2, drag.y - cardH / 2, cardW, cardH, { t, selected: true });
    } else {
      ctx.save();
      ctx.translate(cx + cardW / 2, cy + cardH);
      ctx.rotate(fan * 0.08);
      ctx.translate(-cardW / 2, -cardH);
      drawCard(ctx, card, 0, 0, cardW, cardH, { t, dimmed: !affordable, selected: selectedCard === i, keyHint: i + 1 });
      ctx.restore();
    }
    addClickable(cx, cy, cardW, cardH, () => tryPlayCard(i), `card-${i}`);
  });
  if (!hand.length) label(ctx, 'Hand empty — end your turn.', 640, 700, { size: 19, color: '#cbbd9d' });
}

function rewardRow(y, icon, text, taken, action, hue = 32) {
  const hov = !taken && addClickable(390, y, 500, 56, action);
  panel(ctx, 390, y, 500, 56, {
    fill: taken ? 'rgba(30,40,34,0.75)' : hov ? 'rgba(64,44,22,0.95)' : 'rgba(18,12,30,0.9)',
    stroke: taken ? 'rgba(140,160,140,0.5)' : '#e8b864',
  });
  label(ctx, icon, 438, y + 29, { size: 26, color: '#ffc95e' });
  label(ctx, taken ? `${text}  ✓` : text, 660, y + 29, { size: 20, color: taken ? '#9db8a4' : '#f7ecd2', weight: 700 });
}

function drawReward(t) {
  drawBackground(ctx, t, 'spire');
  drawTopBar(t);
  drawHero(ctx, 148, 430, 1.15, t);
  label(ctx, 'Victory!', 640, 104, { size: 52, color: '#ffc95e', weight: 800 });
  label(ctx, 'The ash settles. Choose your spoils — one card, plus whatever you claim.', 640, 148, { size: 18, color: '#d9cdb2' });

  let y = 178;
  rewardRow(y, '⬤', `${reward.gold} Gold`, reward.goldTaken, () => {
    reward.goldTaken = true; gainGold(run, reward.gold); sfx.gold();
  }); y += 68;
  if (reward.relic) {
    const relic = RELICS[reward.relic];
    rewardRow(y, relic.icon, `Relic: ${relic.name}`, reward.relicTaken, () => {
      reward.relicTaken = true; grantRelic(run, reward.relic); sfx.playPower();
      showBanner(relic.name, relic.text, 1800);
    }); y += 68;
  }
  if (reward.phial) {
    const phial = PHIALS[reward.phial];
    rewardRow(y, '✦', `Phial: ${phial.name}${run.phials.length >= 3 ? ' (belt full)' : ''}`, reward.phialTaken, () => {
      if (run.phials.length < 3) { run.phials.push(reward.phial); reward.phialTaken = true; sfx.heal(); }
    }); y += 68;
  }

  label(ctx, reward.cardTaken ? 'Card added to your deck ✓' : 'Add a card to your deck (or skip):', 640, y + 16,
    { size: 20, color: '#f7ecd2', weight: 700 });
  const cards = reward.cards;
  const cardW = 196; const cardH = 278;
  const startX = 640 - (cards.length * (cardW + 26) - 26) / 2;
  cards.forEach((id, i) => {
    const x = startX + i * (cardW + 26);
    const cy = y + 40;
    const hov = !reward.cardTaken && isHover(x, cy, cardW, cardH);
    drawCard(ctx, makeCard(id), x, cy - (hov ? 16 : 0), cardW, cardH, { t, dimmed: reward.cardTaken, selected: hov, keyHint: i + 1 });
    if (!reward.cardTaken) {
      addClickable(x, cy, cardW, cardH, () => {
        run.deck.push(makeCard(id));
        reward.cardTaken = true;
        sfx.playPower();
        showBanner('Card added', `${CARDS[id].name} joins your deck (${run.deck.length} cards).`, 1500);
      });
    }
  });

  const contHover = addClickable(1076, 690, 168, 58, () => { screen = 'map'; sfx.click(); });
  button(ctx, 1076, 690, 168, 58, 'Continue ▸', { hover: contHover, size: 20 });
  label(ctx, 'Unclaimed spoils are left behind.', 640, 772, { size: 14.5, color: '#8d97ad' });
}

function priceTag(x, y, price, afford) {
  ctx.fillStyle = afford ? 'rgba(90,58,10,0.95)' : 'rgba(90,24,24,0.95)';
  rr(ctx, x - 52, y, 104, 34, 17); ctx.fill();
  ctx.strokeStyle = afford ? '#ffc95e' : '#ff8a7a'; ctx.lineWidth = 1.8; ctx.stroke();
  label(ctx, `⬤ ${price}`, x, y + 18, { size: 17, color: '#ffffff', weight: 800, font: 'Verdana, sans-serif' });
}

function drawShop(t) {
  drawBackground(ctx, t, 'spire');
  drawTopBar(t);
  label(ctx, '⚖ The Glass Market', 640, 100, { size: 44, color: '#ffc95e', weight: 800 });
  label(ctx, `"Everything must go — preferably upward, with you."   You carry ${run.gold} Gold.`, 640, 140, { size: 18, color: '#d9cdb2' });

  shop.cards.forEach((item, i) => {
    const x = 150 + i * 250;
    const sold = shop.soldCards.has(i);
    const afford = run.gold >= item.price;
    const hov = !sold && isHover(x, 180, 210, 298);
    drawCard(ctx, makeCard(item.id), x, 180 - (hov ? 14 : 0), 210, 298, { t, dimmed: sold || !afford, selected: hov });
    if (sold) label(ctx, 'SOLD', x + 105, 330, { size: 34, color: '#ff8a7a', weight: 800 });
    else {
      priceTag(x + 105, 492, item.price, afford);
      addClickable(x, 180, 210, 350, () => {
        if (run.gold < item.price) { floater(x + 105, 160, 'Not enough Gold', '#ff7a6b', 20); return; }
        run.gold -= item.price;
        run.deck.push(makeCard(item.id));
        shop.soldCards.add(i);
        sfx.gold();
        showBanner('Purchased', `${CARDS[item.id].name} added to your deck.`, 1300);
      });
    }
  });

  // relic + phial + removal column
  const colX = 930;
  if (shop.relic) {
    const relic = RELICS[shop.relic.id];
    const hov = !shop.soldRelic && addClickable(colX, 180, 300, 104, () => {
      if (run.gold < shop.relic.price) { floater(colX + 150, 160, 'Not enough Gold', '#ff7a6b', 20); return; }
      run.gold -= shop.relic.price;
      grantRelic(run, shop.relic.id);
      shop.soldRelic = true;
      sfx.playPower();
    });
    panel(ctx, colX, 180, 300, 104, { fill: hov ? 'rgba(64,44,22,0.95)' : 'rgba(18,12,30,0.9)' });
    label(ctx, `${relic.icon}  ${relic.name}`, colX + 150, 208, { size: 21, color: '#ffd98a', weight: 800 });
    wrapText(ctx, shop.soldRelic ? 'SOLD' : relic.text, colX + 150, 240, 272, 20, { size: 15.5, color: '#e8dcc0' });
    if (!shop.soldRelic) priceTag(colX + 150, 286 - 34, shop.relic.price, run.gold >= shop.relic.price);
  }
  const phial = PHIALS[shop.phial.id];
  const phialHov = !shop.soldPhial && addClickable(colX, 302, 300, 104, () => {
    if (run.phials.length >= 3) { floater(colX + 150, 286, 'Phial belt full (3)', '#ff7a6b', 19); return; }
    if (run.gold < shop.phial.price) { floater(colX + 150, 286, 'Not enough Gold', '#ff7a6b', 20); return; }
    run.gold -= shop.phial.price;
    run.phials.push(shop.phial.id);
    shop.soldPhial = true;
    sfx.gold();
  });
  panel(ctx, colX, 302, 300, 104, { fill: phialHov ? 'rgba(64,44,22,0.95)' : 'rgba(18,12,30,0.9)' });
  label(ctx, `✦  ${phial.name}`, colX + 150, 330, { size: 21, color: '#ffd98a', weight: 800 });
  wrapText(ctx, shop.soldPhial ? 'SOLD' : phial.text, colX + 150, 362, 272, 20, { size: 15.5, color: '#e8dcc0' });
  if (!shop.soldPhial) priceTag(colX + 150, 374, shop.phial.price, run.gold >= shop.phial.price);

  const removeHov = !shop.removed && addClickable(colX, 424, 300, 104, () => {
    if (run.gold < shop.removePrice) { floater(colX + 150, 408, 'Not enough Gold', '#ff7a6b', 20); return; }
    openPicker('Remove a card from your deck', run.deck.map((card, i) => ({ card, i })), (entry) => {
      run.gold -= shop.removePrice;
      run.deck.splice(entry.i, 1);
      shop.removed = true;
      showBanner('Card removed', `${cardName(entry.card)} is melted down. Deck: ${run.deck.length} cards.`, 1500);
    });
  });
  panel(ctx, colX, 424, 300, 104, { fill: removeHov ? 'rgba(64,44,22,0.95)' : 'rgba(18,12,30,0.9)' });
  label(ctx, '♻ Card Removal', colX + 150, 452, { size: 21, color: '#ffd98a', weight: 800 });
  wrapText(ctx, shop.removed ? 'Done — one per visit.' : 'Melt one card out of your deck forever.', colX + 150, 484, 272, 20, { size: 15.5, color: '#e8dcc0' });
  if (!shop.removed) priceTag(colX + 150, 496, shop.removePrice, run.gold >= shop.removePrice);

  label(ctx, 'Click an item to buy it.', 480, 600, { size: 17, color: '#cbbd9d' });
  const leaveHover = addClickable(1076, 690, 168, 58, () => { screen = 'map'; sfx.click(); });
  button(ctx, 1076, 690, 168, 58, 'Leave ▸', { hover: leaveHover, size: 20 });
}

function drawRest(t) {
  drawBackground(ctx, t, 'spire');
  drawTopBar(t);
  // brazier
  const bx = 640; const by = 470;
  const glow = ctx.createRadialGradient(bx, by - 60, 8, bx, by - 60, 240);
  glow.addColorStop(0, 'rgba(255,170,80,0.55)');
  glow.addColorStop(1, 'rgba(255,120,50,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(bx, by - 60, 240, 0, Math.PI * 2); ctx.fill();
  for (let i = 0; i < 5; i++) {
    const fx = bx - 44 + i * 22;
    const fh = 74 + Math.sin(t * 0.008 + i * 1.9) * 18;
    const flame = ctx.createLinearGradient(fx, by, fx, by - fh);
    flame.addColorStop(0, 'rgba(255,90,30,0.95)');
    flame.addColorStop(0.6, 'rgba(255,170,60,0.9)');
    flame.addColorStop(1, 'rgba(255,230,160,0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(fx - 15, by);
    ctx.quadraticCurveTo(fx - 6, by - fh * 0.6, fx + Math.sin(t * 0.006 + i) * 7, by - fh);
    ctx.quadraticCurveTo(fx + 8, by - fh * 0.55, fx + 15, by);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#2c2118';
  ctx.beginPath();
  ctx.moveTo(bx - 92, by); ctx.lineTo(bx + 92, by); ctx.lineTo(bx + 58, by + 52); ctx.lineTo(bx - 58, by + 52);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e8b864'; ctx.lineWidth = 2.4; ctx.stroke();
  drawHero(ctx, 330, 440, 1.3, t);

  label(ctx, '♨ Rest Site', 640, 108, { size: 46, color: '#a9e6b8', weight: 800 });
  label(ctx, restDone ? 'You feel ready. The spire waits.' : `HP ${run.hp} / ${run.maxHp} — choose one: rest, or temper a card.`,
    640, 152, { size: 19, color: '#d9cdb2' });

  if (!restDone) {
    const healAmount = Math.floor(run.maxHp * 0.3);
    const restHover = addClickable(700, 210, 400, 96, () => {
      heal(run, healAmount);
      restDone = true;
      sfx.heal();
      showBanner('Rested', `Recovered ${healAmount} HP. Now ${run.hp} / ${run.maxHp}.`, 1700);
    });
    panel(ctx, 700, 210, 400, 96, { fill: restHover ? 'rgba(34,64,40,0.95)' : 'rgba(18,12,30,0.9)', stroke: '#8fe6a8' });
    label(ctx, '♨ Rest', 900, 242, { size: 26, color: '#a9e6b8', weight: 800 });
    label(ctx, `Heal ${healAmount} HP (30% of max)`, 900, 276, { size: 17, color: '#e8dcc0' });

    const smithHover = addClickable(700, 326, 400, 96, () => {
      const pool = run.deck.map((card, i) => ({ card, i })).filter((e) => !e.card.upgraded);
      if (!pool.length) { floater(900, 306, 'Every card is already upgraded', '#ffd98a', 19); return; }
      openPicker('Temper a card — it becomes its + version', pool, (entry) => {
        entry.card.upgraded = true;
        restDone = true;
        sfx.playPower();
        showBanner('Tempered', `${cardName(entry.card)} — stronger for the climb ahead.`, 1700);
      });
    });
    panel(ctx, 700, 326, 400, 96, { fill: smithHover ? 'rgba(64,44,22,0.95)' : 'rgba(18,12,30,0.9)', stroke: '#e8b864' });
    label(ctx, '⚒ Temper', 900, 358, { size: 26, color: '#ffd98a', weight: 800 });
    label(ctx, 'Upgrade one card in your deck', 900, 392, { size: 17, color: '#e8dcc0' });
  }
  const contHover = addClickable(1076, 690, 168, 58, () => { screen = 'map'; sfx.click(); });
  button(ctx, 1076, 690, 168, 58, restDone ? 'Continue ▸' : 'Leave ▸', { hover: contHover, size: 20 });
}

function drawEvent(t) {
  drawBackground(ctx, t, 'map');
  drawTopBar(t);
  const { event, result } = eventState;
  drawHero(ctx, 250, 450, 1.35, t);
  panel(ctx, 420, 110, 700, 520);
  label(ctx, '?', 770, 168, { size: 54, color: '#c9a6ff', weight: 800 });
  label(ctx, event.title, 770, 228, { size: 38, color: '#f7ecd2', weight: 800 });
  wrapText(ctx, event.body, 770, 282, 620, 27, { size: 19, color: '#d9cdb2' });
  if (result) {
    label(ctx, result.length ? result.join('   ·   ') : 'Nothing happens. The spire shrugs.', 770, 392,
      { size: 20, color: '#ffc95e', weight: 700 });
    const contHover = addClickable(600, 470, 340, 60, () => {
      if (run.hp <= 0) { run.over = true; run.won = false; screen = 'over'; sfx.defeat(); }
      else screen = 'map';
      sfx.click();
    });
    button(ctx, 600, 470, 340, 60, 'Continue ▸', { hover: contHover, size: 22 });
  } else {
    event.choices.forEach((choice, i) => {
      const y = 356 + i * 82;
      const blocked = choice.need && choice.need.gold && run.gold < choice.need.gold;
      const hov = !blocked && addClickable(480, y, 580, 66, () => {
        eventState.result = applyEventChoice(run, choice, eventState.rng);
        sfx.playPower();
      });
      panel(ctx, 480, y, 580, 66, {
        fill: blocked ? 'rgba(40,26,30,0.8)' : hov ? 'rgba(52,38,84,0.95)' : 'rgba(24,16,44,0.92)',
        stroke: blocked ? 'rgba(160,120,120,0.5)' : '#b6a6ff',
      });
      label(ctx, `${i + 1}.  ${choice.label}${blocked ? '  (not enough Gold)' : ''}`, 770, y + 34,
        { size: 19, color: blocked ? '#a08a8a' : '#f3e9ff', weight: 700 });
    });
  }
}

function drawOver(t) {
  drawBackground(ctx, t, run.won ? 'spire' : 'boss');
  if (run.won) {
    drawHero(ctx, 640, 400, 1.7, t);
    for (let i = 0; i < 3; i++) {
      if (Math.random() < 0.3) burst(300 + Math.random() * 680, 160 + Math.random() * 200, [24, 130, 205, 280][i % 4], 8, 2.4);
    }
    label(ctx, '♛ THE SOVEREIGN SHATTERS ♛', 640, 116, { size: 54, color: '#ffc95e', weight: 800 });
    label(ctx, 'Dawn breaks over the Ember Spire. The climb is yours.', 640, 168, { size: 21, color: '#d9cdb2' });
  } else {
    ctx.save(); ctx.globalAlpha = 0.85;
    drawCreature(ctx, { art: 'sovereign', hue: 350, flash: 0, shake: 0 }, 640, 400, 1.6, t);
    ctx.restore();
    label(ctx, 'THE SPIRE KEEPS YOU', 640, 116, { size: 56, color: '#ff8a7a', weight: 800 });
    label(ctx, `You fell on floor ${run.floor}. Your ember joins the ash — this time.`, 640, 168, { size: 21, color: '#d9cdb2' });
  }
  panel(ctx, 390, 560, 500, 118);
  const s = run.stats;
  label(ctx, `Run score: ${runScore(run)}`, 640, 592, { size: 27, color: '#ffd98a', weight: 800 });
  label(ctx, `Floor ${run.floor} · Battles ${s.battles} · Elites ${s.elites} · Cards played ${s.cardsPlayed}`, 640, 626,
    { size: 16.5, color: '#e8dcc0', font: 'Verdana, sans-serif' });
  label(ctx, `Deck ${run.deck.length} · Relics ${run.relics.length} · Gold ${run.gold} · Seed ${run.seed}`, 640, 652,
    { size: 16.5, color: '#b8c2d4', font: 'Verdana, sans-serif' });
  const againHover = addClickable(470, 700, 340, 58, () => { screen = 'title'; run = null; combat = null; sfx.click(); });
  button(ctx, 470, 700, 340, 58, '↻ Back to Title', { hover: againHover, size: 22 });
}

function openPicker(title, entries, onPick) {
  picker = { title, entries, onPick };
  overlay = 'picker';
}

function drawCardGrid(cards, onPickEntry) {
  const cols = 6;
  const cardW = 168; const cardH = 238;
  const rows = Math.ceil(cards.length / cols);
  const startY = rows > 2 ? 128 : 210;
  const gapY = rows > 2 ? 252 : 268;
  cards.forEach((entry, i) => {
    const card = entry.card || entry;
    const x = 92 + (i % cols) * (cardW + 22);
    const y = startY + Math.floor(i / cols) * gapY;
    const hov = onPickEntry && isHover(x, y, cardW, cardH);
    drawCard(ctx, card, x, y - (hov ? 10 : 0), cardW, cardH, { t: now(), selected: hov });
    if (onPickEntry) addClickable(x, y, cardW, cardH, () => onPickEntry(entry));
  });
}

function drawOverlay(t) {
  if (!overlay) return;
  ctx.fillStyle = 'rgba(6,3,12,0.78)';
  ctx.fillRect(0, 0, W, H);
  if (overlay === 'help') {
    panel(ctx, 240, 70, 800, 660);
    label(ctx, 'How to Play', 640, 118, { size: 40, color: '#ffc95e', weight: 800 });
    const lines = [
      ['The climb', 'Fifteen floors of branching rooms end at the Ashen Sovereign. Battles, elites, shops, rest sites and mysteries — you choose the route, and the route chooses your deck.'],
      ['Combat', 'Each turn you draw 5 cards and gain 3 Energy. Click a card (or press 1–9, or drag it) to play it; targeted cards then ask for an enemy. Block absorbs damage and resets each turn.'],
      ['Intents', 'The bubble above each enemy is exactly what it will do next: ⚔ attack, 🛡 block, ▲ buff, ▼ debuff, 🔥 Burn, ✚ heal, ✦ summon. Plan around it — that is the game.'],
      ['Statuses', 'Strength adds damage, Dexterity strengthens Block, Weak cuts attacks by 25%, Vulnerable takes +50% damage, Burn ticks every turn through Block, Thorns reflects, Plating keeps Block.'],
      ['Building', 'Win battles to draft 1 of 3 cards. Elites drop relics. Rest to heal or temper (upgrade) a card. Shops sell cards, relics, phials and card removal. A lean deck beats a fat one.'],
      ['Keys', '1–9 play card · E / Space end turn · D deck · H help · Esc pause / cancel · M mute. Phials in the top bar are clickable in combat.'],
    ];
    let y = 168;
    for (const [head, body] of lines) {
      label(ctx, head, 300, y, { size: 20, color: '#ffd98a', align: 'left', weight: 800 });
      const used = wrapText(ctx, body, 470, y, 520, 23, { size: 16.5, color: '#e8dcc0', align: 'left' });
      y += Math.max(52, used * 23 + 22);
    }
    const closeHover = addClickable(500, 656, 280, 52, () => { overlay = null; sfx.click(); });
    button(ctx, 500, 656, 280, 52, 'Close  (Esc)', { hover: closeHover, size: 20 });
  } else if (overlay === 'deck' && run) {
    label(ctx, `Your Deck — ${run.deck.length} cards`, 640, 72, { size: 36, color: '#ffc95e', weight: 800 });
    const sorted = [...run.deck].sort((a, b) =>
      CARDS[a.id].type.localeCompare(CARDS[b.id].type) || cardName(a).localeCompare(cardName(b)));
    drawCardGrid(sorted.slice(0, 18), null);
    if (sorted.length > 18) label(ctx, `…and ${sorted.length - 18} more`, 640, 742, { size: 17, color: '#cbbd9d' });
    const closeHover = addClickable(1092, 690, 164, 54, () => { overlay = null; sfx.click(); });
    button(ctx, 1092, 690, 164, 54, 'Close (D)', { hover: closeHover, size: 18 });
  } else if (overlay === 'picker' && picker) {
    label(ctx, picker.title, 640, 72, { size: 32, color: '#ffc95e', weight: 800 });
    drawCardGrid(picker.entries.slice(0, 18), (entry) => {
      const onPick = picker.onPick;
      picker = null;
      overlay = null;
      onPick(entry);
    });
    const cancelHover = addClickable(1092, 690, 164, 54, () => { picker = null; overlay = null; sfx.click(); });
    button(ctx, 1092, 690, 164, 54, 'Cancel', { hover: cancelHover, hue: 215, size: 18 });
  }
}

function drawBanner(t) {
  if (!banner || now() > banner.until) return;
  const age = now() - banner.born;
  const fade = Math.min(1, age / 180, (banner.until - now()) / 320);
  ctx.save();
  ctx.globalAlpha = Math.max(0, fade);
  const w = Math.max(420, banner.text.length * 21 + 90);
  panel(ctx, 640 - w / 2, 118, w, banner.sub ? 92 : 66, { fill: 'rgba(14,8,24,0.9)', stroke: '#e8b864' });
  label(ctx, banner.text, 640, banner.sub ? 150 : 152, { size: 32, color: '#ffc95e', weight: 800 });
  if (banner.sub) label(ctx, banner.sub, 640, 186, { size: 16.5, color: '#e8dcc0' });
  ctx.restore();
}

function drawFx() {
  particles = particles.filter((p) => p.life > 0);
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy; p.vy += 0.045; p.life -= p.decay;
    ctx.fillStyle = `hsla(${p.hue}, 95%, 68%, ${Math.max(0, p.life)})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life + 0.6, 0, Math.PI * 2); ctx.fill();
  }
  floaters = floaters.filter((f) => f.life > 0);
  for (const f of floaters) {
    f.y += f.vy; f.life -= 0.011;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.6));
    ctx.font = `800 ${f.size}px Verdana, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(8,4,14,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
}

// ------------------------------------------------------ screenshot staging
// Deterministic scenes for the entry screenshots: ?shot=cover|map|reward|boss|title&seed=N
function stageShot(kind, seed) {
  if (kind === 'title') { screen = 'title'; return; }
  run = newRun(seed);
  run.gold = 186;
  run.hp = 58; run.maxHp = 84;
  for (const id of ['ember_charm', 'mirror_shard', 'kiln_coil', 'ash_crown']) grantRelic(run, id);
  run.phials = ['fire_phial', 'guard_phial', 'swift_phial'];
  run.deck.push(
    makeCard('cleave_arc', true), makeCard('furnace_heart'), makeCard('wildfire'),
    makeCard('brace', true), makeCard('glass_rain'), makeCard('starfall'),
    makeCard('second_wind'), makeCard('crack_armor', true),
  );

  if (kind === 'map') {
    // Walk a plausible path to floor 8 so visited + reachable rooms show.
    let node = run.map[0][1];
    for (let r = 0; r < 7; r++) {
      node.visited = true;
      const nextIndex = node.next[Math.min(1, node.next.length - 1)];
      node = run.map[r + 1][nextIndex];
    }
    node.visited = true;
    run.current = node;
    run.floor = node.row + 1;
    screen = 'map';
    return;
  }
  if (kind === 'reward') {
    run.floor = 6;
    reward = {
      gold: 64, goldTaken: false, cardTaken: false, relicTaken: false, phialTaken: false,
      cards: ['starfall', 'heart_of_glass', 'glass_rain', 'phoenix_draft'],
      relic: 'rivet_heart', phial: 'fury_phial',
    };
    screen = 'reward';
    return;
  }
  // cover / combat / boss: a rich mid-fight tableau.
  const boss = kind === 'boss';
  run.floor = boss ? 15 : 8;
  const node = boss ? run.map[14][0] : { row: 7, col: 2, type: 'elite', next: [], visited: true };
  combat = newCombat(run, node, new Rng(seed).fork('shot-combat'));
  if (!boss) {
    // Hand-pick a dramatic elite escort instead of the random group.
    const rng = new Rng(seed).fork('shot-foes');
    combat.enemies = ['glass_wraith', 'furnace_golem', 'soot_priest'].map((id) => {
      const enemy = makeEnemy(id, rng, 7);
      chooseIntent(enemy, rng);
      return enemy;
    });
  } else {
    const rng = new Rng(seed).fork('shot-minion');
    const minion = makeEnemy('cinder_imp', rng, 14);
    chooseIntent(minion, rng);
    combat.enemies.push(minion);
  }
  startPlayerTurn(run, combat);
  combat.turn = boss ? 4 : 3;
  combat.energy = 3;
  combat.hand = [
    makeCard('starfall'), makeCard('cleave_arc', true), makeCard('brace', true),
    makeCard('furnace_heart'), makeCard('twin_fangs'), makeCard('kindle'),
  ];
  combat.drawPile = run.deck.slice(0, 9).map((c) => ({ ...c }));
  combat.discardPile = run.deck.slice(9, 14).map((c) => ({ ...c }));
  combat.exhaustPile = [makeCard('ember_oath')];
  combat.player.block = 11;
  combat.player.strength = 2;
  combat.player.thorns = 2;
  combat.enemies.forEach((enemy, i) => {
    enemy.hp = Math.round(enemy.maxHp * (boss ? 0.62 : [0.7, 0.85, 0.55][i % 3]));
    if (i === 0) { enemy.burn = 4; enemy.vulnerable = 2; }
    if (i === 1) enemy.weak = 1;
    enemy.intent = { kind: 'attack', dmg: boss ? 16 : 9 + i * 3, hits: i === 2 ? 2 : 1 };
    if (boss && i === 0) enemy.strength = 3;
  });
  screen = 'combat';
  banner = null; // staged scenes stay clean: intents and crowns unobscured
}

// ---------------------------------------------------------------- input --
function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}

canvas.addEventListener('pointermove', (event) => {
  hover = canvasPos(event);
  if (drag) {
    drag.x = hover.x; drag.y = hover.y;
    if (Math.hypot(hover.x - drag.startX, hover.y - drag.startY) > 12) drag.moved = true;
  }
});

canvas.addEventListener('pointerdown', (event) => {
  hover = canvasPos(event);
  if (screen === 'combat' && !overlay && combat) {
    // Remember a possible card drag; plain clicks resolve on pointerup.
    const hit = [...clickables].reverse().find((c) => c.id.startsWith('card-')
      && hover.x >= c.x && hover.x <= c.x + c.w && hover.y >= c.y && hover.y <= c.y + c.h);
    if (hit) drag = { index: Number(hit.id.slice(5)), startX: hover.x, startY: hover.y, x: hover.x, y: hover.y, moved: false };
  }
});

canvas.addEventListener('pointerup', (event) => {
  hover = canvasPos(event);
  if (drag && drag.moved && screen === 'combat' && combat) {
    const card = combat.hand[drag.index];
    const overEnemy = combat.enemies.findIndex((enemy) => {
      if (enemy.dead) return false;
      const p = enemyPos(enemy);
      return Math.abs(hover.x - p.x) < 110 && hover.y > p.y - 210 && hover.y < p.y + 190;
    });
    if (card && (overEnemy >= 0 || hover.y < 520)) {
      tryPlayCard(drag.index, overEnemy >= 0 ? overEnemy : null);
      drag = null;
      return;
    }
    drag = null;
    return;
  }
  drag = null;
  const hit = [...clickables].reverse().find((c) =>
    hover.x >= c.x && hover.x <= c.x + c.w && hover.y >= c.y && hover.y <= c.y + c.h);
  if (hit) hit.action();
});

window.addEventListener('keydown', (event) => {
  const key = event.key;
  if (key === 'm' || key === 'M') { setMuted(!isMuted()); return; }
  if (screen === 'title' && !overlay) {
    if (/^[0-9]$/.test(key) && seedInput.length < 9) seedInput += key;
    else if (key === 'Backspace') seedInput = seedInput.slice(0, -1);
    else if (key === 'Enter') startRun(seedInput ? Number(seedInput) : Math.floor(Math.random() * 900000000) + 100000);
    else if (key === 'h' || key === 'H') overlay = 'help';
    return;
  }
  if (key === 'Escape') {
    if (overlay) { overlay = null; picker = null; }
    else if (selectedCard !== null) selectedCard = null;
    else if (run && screen !== 'over') overlay = 'help';
    return;
  }
  if (key === 'h' || key === 'H') { overlay = overlay === 'help' ? null : 'help'; return; }
  if ((key === 'd' || key === 'D') && run) { overlay = overlay === 'deck' ? null : 'deck'; return; }
  if (overlay) return;
  if (screen === 'combat' && combat) {
    if (/^[1-9]$/.test(key)) {
      const index = Number(key) - 1;
      if (selectedCard !== null && combat.enemies[index - 1]) {
        // While targeting, number keys pick the enemy instead.
        tryPlayCard(selectedCard, index - 1);
      } else tryPlayCard(index);
    } else if (key === 'e' || key === 'E' || key === ' ') {
      event.preventDefault();
      tryEndTurn();
    }
  } else if (screen === 'reward' && reward && /^[1-9]$/.test(key)) {
    const id = reward.cards[Number(key) - 1];
    if (id && !reward.cardTaken) {
      run.deck.push(makeCard(id));
      reward.cardTaken = true;
      sfx.playPower();
    }
  } else if (screen === 'event' && eventState && !eventState.result && /^[1-9]$/.test(key)) {
    const choice = eventState.event.choices[Number(key) - 1];
    if (choice && !(choice.need && choice.need.gold && run.gold < choice.need.gold)) {
      eventState.result = applyEventChoice(run, choice, eventState.rng);
      sfx.playPower();
    }
  }
});

function resize() {
  const scale = Math.min(window.innerWidth / W, window.innerHeight / H);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${Math.floor(W * scale)}px`;
  canvas.style.height = `${Math.floor(H * scale)}px`;
}
window.addEventListener('resize', resize);
resize();

if (shot) stageShot(shot, shotSeed);

function frame(t) {
  clickables = [];
  if (screen === 'title') drawTitle(t);
  else if (screen === 'map') drawMap(t);
  else if (screen === 'combat' && combat) drawCombat(t);
  else if (screen === 'reward' && reward) drawReward(t);
  else if (screen === 'shop' && shop) drawShop(t);
  else if (screen === 'rest') drawRest(t);
  else if (screen === 'event' && eventState) drawEvent(t);
  else if (screen === 'over' && run) drawOver(t);
  else drawTitle(t);
  drawFx();
  drawBanner(t);
  drawOverlay(t);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
announce('ASHGLASS loaded. Press New Run to climb the Ember Spire.');
