// ASHGLASS art: every pixel is drawn with canvas paths at runtime —
// no image files, no fonts to fetch, nothing from the network.

import { CARDS } from './data.js';
import { cardCost, cardName, cardText } from './logic.js';

export const W = 1280;
export const H = 800;

export function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function label(ctx, text, x, y, { size = 16, color = '#f3e9d2', align = 'center', weight = 600, font = 'Georgia, serif', alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function wrapText(ctx, text, x, y, maxWidth, lineHeight, opts = {}) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  ctx.save();
  ctx.font = `${opts.weight || 500} ${opts.size || 14}px ${opts.font || 'Georgia, serif'}`;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) { lines.push(line); line = word; }
    else line = trial;
  }
  if (line) lines.push(line);
  ctx.restore();
  lines.forEach((l, i) => label(ctx, l, x, y + i * lineHeight, opts));
  return lines.length;
}

function shard(ctx, x, y, s, rot, hue, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(0, -s, 0, s);
  g.addColorStop(0, `hsl(${hue} 90% 78%)`);
  g.addColorStop(1, `hsl(${hue} 80% 42%)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s * 0.42, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.42, 0);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Layered backdrop: ember sky, the spire, arched lit windows, drifting ash.
export function drawBackground(ctx, t, mood = 'spire') {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  if (mood === 'boss') { sky.addColorStop(0, '#1d0a18'); sky.addColorStop(0.55, '#3d1220'); sky.addColorStop(1, '#160a12'); }
  else if (mood === 'map') { sky.addColorStop(0, '#101426'); sky.addColorStop(0.6, '#1c1a33'); sky.addColorStop(1, '#120e20'); }
  else { sky.addColorStop(0, '#161226'); sky.addColorStop(0.55, '#2a1a33'); sky.addColorStop(1, '#171020'); }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Ember sun / moon with halo.
  const sunX = mood === 'boss' ? 640 : 1050;
  const sunY = mood === 'boss' ? 150 : 128;
  const halo = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 300);
  halo.addColorStop(0, mood === 'boss' ? 'rgba(255,90,60,0.55)' : 'rgba(255,170,80,0.42)');
  halo.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 320, sunY - 320, 640, 640);
  ctx.fillStyle = mood === 'boss' ? '#ff7a52' : '#ffc98a';
  ctx.beginPath(); ctx.arc(sunX, sunY, mood === 'boss' ? 58 : 42, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,40,30,0.35)';
  ctx.beginPath(); ctx.arc(sunX - 14, sunY + 8, 9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(sunX + 18, sunY - 14, 6, 0, Math.PI * 2); ctx.fill();

  // Distant spires.
  ctx.fillStyle = 'rgba(24,18,44,0.9)';
  const spires = [[-40, 470, 190], [150, 400, 130], [330, 500, 170], [880, 430, 150], [1060, 380, 210], [560, 520, 120]];
  for (const [x, top, w] of spires) {
    ctx.beginPath();
    ctx.moveTo(x, H); ctx.lineTo(x + w * 0.28, top); ctx.lineTo(x + w * 0.5, top - 90);
    ctx.lineTo(x + w * 0.72, top); ctx.lineTo(x + w, H);
    ctx.closePath(); ctx.fill();
  }
  // Lit arched windows on the silhouettes (seeded by position, stable).
  for (let i = 0; i < 90; i++) {
    const x = ((i * 173) % 1240) + 20;
    const y = 300 + ((i * 97) % 380);
    const flicker = 0.45 + 0.35 * Math.sin(t * 0.002 + i * 1.7);
    ctx.fillStyle = `rgba(255,${170 + (i % 40)},90,${flicker.toFixed(3)})`;
    rr(ctx, x, y, 7, 13, 3); ctx.fill();
  }

  // Foreground floor: cracked obsidian with ember seams.
  const floor = ctx.createLinearGradient(0, 560, 0, H);
  floor.addColorStop(0, 'rgba(30,20,38,0)');
  floor.addColorStop(0.35, '#1e1428');
  floor.addColorStop(1, '#120b1a');
  ctx.fillStyle = floor;
  ctx.fillRect(0, 540, W, H - 540);
  ctx.strokeStyle = 'rgba(255,120,60,0.20)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 14; i++) {
    const x = (i * 211) % W;
    const y = 620 + ((i * 67) % 150);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 40 + (i % 5) * 18, y + 8);
    ctx.lineTo(x + 90 + (i % 3) * 30, y - 4);
    ctx.stroke();
  }

  // Drifting ash and glass shards.
  for (let i = 0; i < 46; i++) {
    const speed = 0.008 + (i % 7) * 0.0022;
    const x = ((i * 271 + t * speed) % (W + 60)) - 30;
    const y = ((i * 149 + Math.sin(t * 0.001 + i) * 22) % 640) + 30;
    if (i % 5 === 0) shard(ctx, x, y, 7 + (i % 4) * 2, t * 0.0006 + i, 28 + (i % 4) * 40, 0.5);
    else {
      ctx.fillStyle = `rgba(255,${180 + (i % 50)},120,${0.25 + (i % 4) * 0.12})`;
      ctx.beginPath(); ctx.arc(x, y, 1.6 + (i % 3), 0, Math.PI * 2); ctx.fill();
    }
  }
  // Vignette.
  const vig = ctx.createRadialGradient(W / 2, H / 2, 340, W / 2, H / 2, 820);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(5,2,10,0.55)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

// The Emberwright: hooded cloak, brass lantern-staff, glass shards orbiting.
export function drawHero(ctx, x, y, s, t, hurt = 0) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 0.0022) * 4);
  ctx.scale(s, s);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 118, 62, 14, 0, 0, Math.PI * 2); ctx.fill();
  // cloak
  const cloak = ctx.createLinearGradient(0, -90, 0, 120);
  cloak.addColorStop(0, hurt > 0 ? '#8a3b4d' : '#3d5a80');
  cloak.addColorStop(0.6, '#27355c');
  cloak.addColorStop(1, '#17203d');
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(0, -96);
  ctx.bezierCurveTo(46, -70, 54, 10, 66, 116);
  ctx.quadraticCurveTo(30, 100, 0, 114);
  ctx.quadraticCurveTo(-34, 100, -66, 116);
  ctx.bezierCurveTo(-54, 10, -46, -70, 0, -96);
  ctx.fill();
  // cloak trim
  ctx.strokeStyle = 'rgba(232,184,100,0.85)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(0, -88); ctx.quadraticCurveTo(10, 10, 4, 108); ctx.stroke();
  // hood + face shadow + glowing eyes
  ctx.fillStyle = '#1b2748';
  ctx.beginPath(); ctx.arc(0, -72, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0d1226';
  ctx.beginPath(); ctx.ellipse(2, -68, 21, 24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.beginPath(); ctx.arc(-6, -70, 3.2, 0, Math.PI * 2); ctx.arc(11, -70, 3.2, 0, Math.PI * 2); ctx.fill();
  // scarf
  ctx.fillStyle = '#c65b39';
  rr(ctx, -24, -46, 50, 13, 6); ctx.fill();
  ctx.beginPath(); ctx.moveTo(-22, -36); ctx.lineTo(-40, 6 + Math.sin(t * 0.004) * 5); ctx.lineTo(-14, -2); ctx.closePath(); ctx.fill();
  // staff with lantern
  ctx.strokeStyle = '#8a6a3b';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(52, 112); ctx.lineTo(66, -108); ctx.stroke();
  const glow = ctx.createRadialGradient(68, -122, 4, 68, -122, 66);
  glow.addColorStop(0, 'rgba(255,205,110,0.9)');
  glow.addColorStop(1, 'rgba(255,160,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(68, -122, 66, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2c2118';
  rr(ctx, 54, -142, 28, 38, 6); ctx.fill();
  ctx.fillStyle = '#ffcf7d';
  rr(ctx, 59, -137, 18, 28, 4); ctx.fill();
  ctx.fillStyle = '#fff3d0';
  ctx.beginPath(); ctx.arc(68, -122, 6 + Math.sin(t * 0.01) * 1.2, 0, Math.PI * 2); ctx.fill();
  // orbiting shards
  for (let i = 0; i < 3; i++) {
    const a = t * 0.0016 + (i * Math.PI * 2) / 3;
    shard(ctx, Math.cos(a) * 74, -30 + Math.sin(a) * 46, 11, a, 32 + i * 70, 0.95);
  }
  ctx.restore();
}

const CREATURE_BODY = {
  imp: { w: 46, h: 62, dark: 26 }, hound: { w: 74, h: 48, dark: 30 },
  sentry: { w: 58, h: 96, dark: 24 }, wraith: { w: 54, h: 104, dark: 34 },
  brute: { w: 78, h: 104, dark: 22 }, priest: { w: 52, h: 102, dark: 20 },
  knight: { w: 60, h: 112, dark: 28 }, saint: { w: 56, h: 110, dark: 36 },
  golem: { w: 96, h: 138, dark: 18 }, keeper: { w: 66, h: 124, dark: 22 },
  sovereign: { w: 104, h: 168, dark: 23 },
};

// One painter for the whole bestiary: shared silhouette language,
// distinguishing horns / wings / bells / crowns per creature kind.
export function drawCreature(ctx, enemy, x, y, s, t) {
  const kind = enemy.art;
  const body = CREATURE_BODY[kind] || CREATURE_BODY.imp;
  const hue = enemy.hue;
  const bob = Math.sin(t * 0.0026 + x * 0.01) * 5;
  const flash = enemy.flash > 0;
  ctx.save();
  ctx.translate(x + (enemy.shake > 0 ? Math.sin(t * 0.09) * enemy.shake : 0), y + bob);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(0, body.h * 0.62, body.w * 0.95, 13, 0, 0, Math.PI * 2); ctx.fill();

  const main = flash ? '#ffffff' : `hsl(${hue} 46% ${body.dark + 14}%)`;
  const dark = flash ? '#e8e8e8' : `hsl(${hue} 52% ${body.dark}%)`;
  const glowCol = `hsl(${hue} 95% 68%)`;

  // Wings / cape behind the body.
  if (['wraith', 'saint', 'sovereign', 'keeper'].includes(kind)) {
    ctx.fillStyle = dark;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 10, -body.h * 0.55);
      ctx.quadraticCurveTo(dir * (body.w + 46), -body.h * 0.75, dir * (body.w + 30), -body.h * 0.1);
      ctx.quadraticCurveTo(dir * (body.w + 8), body.h * 0.25, dir * 16, body.h * 0.45);
      ctx.closePath(); ctx.fill();
    }
  }

  // Body: tapered robe / torso.
  const grad = ctx.createLinearGradient(0, -body.h * 0.7, 0, body.h * 0.65);
  grad.addColorStop(0, main);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, -body.h * 0.72);
  ctx.bezierCurveTo(body.w * 0.85, -body.h * 0.5, body.w * 0.8, body.h * 0.2, body.w * 0.92, body.h * 0.6);
  ctx.quadraticCurveTo(0, body.h * 0.42, -body.w * 0.92, body.h * 0.6);
  ctx.bezierCurveTo(-body.w * 0.8, body.h * 0.2, -body.w * 0.85, -body.h * 0.5, 0, -body.h * 0.72);
  ctx.fill();

  // Ember core in the chest.
  const core = ctx.createRadialGradient(0, -body.h * 0.08, 2, 0, -body.h * 0.08, body.w * 0.55);
  core.addColorStop(0, flash ? '#fff' : glowCol);
  core.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = core;
  ctx.beginPath(); ctx.arc(0, -body.h * 0.08, body.w * 0.55, 0, Math.PI * 2); ctx.fill();
  shard(ctx, 0, -body.h * 0.08, body.w * 0.3, Math.sin(t * 0.002) * 0.2, hue, 0.95);

  // Head.
  const headY = -body.h * 0.78;
  const headR = body.w * 0.42;
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.arc(0, headY, headR, 0, Math.PI * 2); ctx.fill();

  // Kind-specific headgear and limbs.
  ctx.strokeStyle = dark;
  ctx.fillStyle = dark;
  if (kind === 'imp' || kind === 'brute' || kind === 'golem') {
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * headR * 0.7, headY - headR * 0.55);
      ctx.quadraticCurveTo(dir * headR * 1.5, headY - headR * 1.5, dir * headR * 0.95, headY - headR * 1.75);
      ctx.quadraticCurveTo(dir * headR * 0.75, headY - headR * 1.05, dir * headR * 0.3, headY - headR * 0.8);
      ctx.closePath(); ctx.fill();
    }
  }
  if (kind === 'hound') {
    ctx.beginPath(); ctx.ellipse(-headR * 0.9, headY + 6, headR * 0.85, headR * 0.5, 0.25, 0, Math.PI * 2); ctx.fill();
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * headR * 0.5, headY - headR * 0.7);
      ctx.lineTo(dir * headR * 0.85, headY - headR * 1.6);
      ctx.lineTo(dir * headR * 0.05, headY - headR * 0.95);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-headR * 1.55 + i * 8, headY + 14);
      ctx.lineTo(-headR * 1.55 + i * 8 + 4, headY + 24);
      ctx.lineTo(-headR * 1.55 + i * 8 + 8, headY + 14);
      ctx.closePath(); ctx.fill();
    }
  }
  if (kind === 'knight' || kind === 'sentry') {
    ctx.fillStyle = `hsl(${hue} 30% 62%)`;
    rr(ctx, -headR, headY - headR * 1.15, headR * 2, headR * 0.55, 6); ctx.fill();
    ctx.fillStyle = glowCol;
    rr(ctx, -headR * 0.85, headY - headR * 0.18, headR * 1.7, 5, 2); ctx.fill();
    // shield
    ctx.fillStyle = `hsl(${hue} 38% 40%)`;
    ctx.beginPath();
    ctx.moveTo(-body.w * 1.05, -body.h * 0.3);
    ctx.lineTo(-body.w * 0.45, -body.h * 0.42);
    ctx.lineTo(-body.w * 0.45, body.h * 0.18);
    ctx.quadraticCurveTo(-body.w * 0.75, body.h * 0.42, -body.w * 1.05, body.h * 0.18);
    ctx.closePath(); ctx.fill();
    shard(ctx, -body.w * 0.75, -body.h * 0.05, 16, 0, hue, 0.9);
  }
  if (kind === 'priest' || kind === 'keeper' || kind === 'saint') {
    // tall mitre / bell hat
    ctx.beginPath();
    ctx.moveTo(-headR * 0.85, headY - headR * 0.5);
    ctx.quadraticCurveTo(0, headY - headR * 2.5, headR * 0.85, headY - headR * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = glowCol;
    ctx.beginPath(); ctx.arc(0, headY - headR * 1.55, 6, 0, Math.PI * 2); ctx.fill();
  }
  if (kind === 'sovereign') {
    // crown of black glass
    ctx.fillStyle = '#241126';
    ctx.beginPath();
    ctx.moveTo(-headR * 1.05, headY - headR * 0.55);
    for (let i = 0; i <= 4; i++) {
      const px = -headR * 1.05 + (i * headR * 2.1) / 4;
      ctx.lineTo(px, headY - headR * (i % 2 === 0 ? 1.9 : 1.15));
    }
    ctx.lineTo(headR * 1.05, headY - headR * 0.55);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) shard(ctx, -headR + i * headR * 0.5, headY - headR * 1.95, 8, 0, 350, 0.95);
    // great sword planted point-down
    ctx.strokeStyle = '#c9d4e8';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(body.w * 0.95, -body.h * 0.62); ctx.lineTo(body.w * 0.95, body.h * 0.55); ctx.stroke();
    ctx.strokeStyle = '#e8b864';
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(body.w * 0.72, -body.h * 0.42); ctx.lineTo(body.w * 1.18, -body.h * 0.42); ctx.stroke();
  }
  if (kind === 'golem' || kind === 'brute') {
    ctx.fillStyle = dark;
    for (const dir of [-1, 1]) {
      ctx.beginPath(); ctx.arc(dir * body.w * 0.95, -body.h * 0.32, body.w * 0.42, 0, Math.PI * 2); ctx.fill();
      rr(ctx, dir * body.w * 0.95 - 13, -body.h * 0.3, 26, body.h * 0.62, 12); ctx.fill();
    }
    // cracked magma seams
    ctx.strokeStyle = glowCol;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-body.w * 0.4, -body.h * 0.4); ctx.lineTo(-body.w * 0.1, -body.h * 0.05); ctx.lineTo(-body.w * 0.35, body.h * 0.3);
    ctx.moveTo(body.w * 0.45, -body.h * 0.35); ctx.lineTo(body.w * 0.15, body.h * 0.05);
    ctx.stroke();
  }
  if (kind === 'wraith') {
    ctx.fillStyle = 'rgba(190,235,255,0.16)';
    ctx.beginPath(); ctx.ellipse(0, -body.h * 0.2, body.w * 1.05, body.h * 0.62, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Glowing eyes (knights already have a visor slit).
  if (kind !== 'knight' && kind !== 'sentry') {
    ctx.fillStyle = flash ? '#fff' : glowCol;
    const eyeY = headY - 2;
    const eyeR = kind === 'sovereign' ? 6.5 : 4.2;
    ctx.beginPath(); ctx.arc(-headR * 0.36, eyeY, eyeR, 0, Math.PI * 2); ctx.arc(headR * 0.36, eyeY, eyeR, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.ellipse(0, headY + headR * 0.45, headR * 0.32, headR * 0.16, 0, 0, Math.PI * 2); ctx.fill();
  }
  // Claws
  ctx.strokeStyle = dark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(dir * body.w * 0.7, -body.h * 0.28);
    ctx.quadraticCurveTo(dir * body.w * 1.12, body.h * 0.02, dir * body.w * 0.98, body.h * 0.3);
    ctx.stroke();
  }
  ctx.restore();
}

// Motif painted inside a card's art window, chosen by card type.
function cardMotif(ctx, card, x, y, w, h, t) {
  const def = CARDS[card.id];
  const hue = def.hue;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, `hsl(${hue} 62% 30%)`);
  g.addColorStop(1, `hsl(${(hue + 40) % 360} 70% 14%)`);
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 8); ctx.fill();
  ctx.save();
  rr(ctx, x, y, w, h, 8); ctx.clip();
  const cx = x + w / 2;
  const cy = y + h / 2;
  // horizon glow + drifting sparks
  const glow = ctx.createRadialGradient(cx, cy + 8, 4, cx, cy + 8, w * 0.62);
  glow.addColorStop(0, `hsla(${hue}, 95%, 72%, 0.85)`);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x, y, w, h);
  for (let i = 0; i < 9; i++) {
    const px = x + ((i * 37 + card.id.length * 13) % Math.max(10, w - 8)) + 4;
    const py = y + ((i * 23) % Math.max(10, h - 8)) + 4;
    ctx.fillStyle = `hsla(${hue}, 100%, 82%, ${0.35 + (i % 3) * 0.2})`;
    ctx.beginPath(); ctx.arc(px, py, 1.6, 0, Math.PI * 2); ctx.fill();
  }
  if (def.type === 'attack') {
    // crossed glass blades
    for (const dir of [-1, 1]) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(dir * 0.62);
      const blade = ctx.createLinearGradient(0, -h * 0.42, 0, h * 0.3);
      blade.addColorStop(0, '#ffffff'); blade.addColorStop(0.5, `hsl(${hue} 85% 70%)`); blade.addColorStop(1, `hsl(${hue} 80% 40%)`);
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(0, -h * 0.44); ctx.lineTo(7, h * 0.12); ctx.lineTo(3, h * 0.3); ctx.lineTo(-3, h * 0.3); ctx.lineTo(-7, h * 0.12);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#e8b864'; rr(ctx, -11, h * 0.3, 22, 5, 2); ctx.fill();
      ctx.restore();
    }
  } else if (def.type === 'skill') {
    // shield of fused glass
    ctx.fillStyle = `hsl(${hue} 55% 46%)`;
    ctx.beginPath();
    ctx.moveTo(cx - w * 0.26, cy - h * 0.34);
    ctx.lineTo(cx + w * 0.26, cy - h * 0.34);
    ctx.lineTo(cx + w * 0.26, cy + h * 0.05);
    ctx.quadraticCurveTo(cx, cy + h * 0.44, cx - w * 0.26, cy + h * 0.05);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 2.5; ctx.stroke();
    shard(ctx, cx, cy - 2, h * 0.2, 0, hue, 1);
  } else {
    // power: radiant ring of shards
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * 0.0004;
      shard(ctx, cx + Math.cos(a) * w * 0.3, cy + Math.sin(a) * h * 0.32, 10, a + Math.PI / 2, hue, 0.95);
    }
    ctx.fillStyle = `hsl(${hue} 95% 74%)`;
    ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.beginPath(); ctx.arc(cx, cy, 6.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(232,184,100,0.55)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, 8); ctx.stroke();
}

const RARITY_COLOR = { starter: '#9aa7bd', common: '#c8d2e0', uncommon: '#5ec8d8', rare: '#ffc95e' };

// A full trading-card face. (x, y) is the top-left corner.
export function drawCard(ctx, card, x, y, w, h, { t = 0, dimmed = false, selected = false, keyHint = null } = {}) {
  const def = CARDS[card.id];
  ctx.save();
  if (dimmed) ctx.globalAlpha = 0.55;
  // drop shadow + body
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  rr(ctx, x + 4, y + 7, w, h, 14); ctx.fill();
  const body = ctx.createLinearGradient(x, y, x, y + h);
  body.addColorStop(0, `hsl(${def.hue} 38% 26%)`);
  body.addColorStop(0.5, '#241b33');
  body.addColorStop(1, '#181126');
  ctx.fillStyle = body;
  rr(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = selected ? '#ffd98a' : card.upgraded ? '#7fe0c3' : 'rgba(232,184,100,0.75)';
  ctx.lineWidth = selected ? 3.5 : 2;
  rr(ctx, x, y, w, h, 14); ctx.stroke();
  if (selected) {
    ctx.strokeStyle = 'rgba(255,205,110,0.35)';
    ctx.lineWidth = 8;
    rr(ctx, x - 3, y - 3, w + 6, h + 6, 17); ctx.stroke();
  }

  const pad = w * 0.07;
  // name banner
  ctx.fillStyle = 'rgba(10,6,18,0.72)';
  rr(ctx, x + pad, y + pad * 0.8, w - pad * 2, h * 0.105, 7); ctx.fill();
  let nameSize = Math.max(12, w * 0.098);
  ctx.font = `700 ${nameSize}px Georgia, serif`;
  while (ctx.measureText(cardName(card)).width > w * 0.66 && nameSize > 10) {
    nameSize -= 1;
    ctx.font = `700 ${nameSize}px Georgia, serif`;
  }
  label(ctx, cardName(card), x + w / 2 + 10, y + pad * 0.8 + h * 0.055, { size: nameSize, color: card.upgraded ? '#a9f2d8' : '#f7ecd2', weight: 700 });
  // cost orb
  const orbR = w * 0.115;
  const orb = ctx.createRadialGradient(x + pad + orbR * 0.6, y + pad * 0.8 + orbR * 0.5, 2, x + pad + orbR, y + pad * 0.8 + orbR, orbR * 1.25);
  orb.addColorStop(0, '#ffe9b0'); orb.addColorStop(0.55, '#f0a13e'); orb.addColorStop(1, '#b35c14');
  ctx.fillStyle = orb;
  ctx.beginPath(); ctx.arc(x + pad + orbR, y + pad * 0.8 + orbR, orbR, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a3d0c'; ctx.lineWidth = 2; ctx.stroke();
  label(ctx, String(cardCost(card)), x + pad + orbR, y + pad * 0.8 + orbR + 1, { size: orbR * 1.15, color: '#fff8e6', weight: 800, font: 'Verdana, sans-serif' });

  // art window
  cardMotif(ctx, card, x + pad, y + h * 0.155, w - pad * 2, h * 0.36, t);

  // type ribbon + rarity gem
  const ribbonY = y + h * 0.535;
  ctx.fillStyle = `hsl(${def.hue} 55% 34%)`;
  rr(ctx, x + w * 0.24, ribbonY, w * 0.52, h * 0.082, h * 0.04); ctx.fill();
  label(ctx, def.type[0].toUpperCase() + def.type.slice(1), x + w / 2, ribbonY + h * 0.043, { size: Math.max(11, w * 0.082), color: '#fff3da', weight: 700 });
  shard(ctx, x + w / 2, ribbonY + h * 0.041, 0, 0, 0, 0); // no-op keeps layout honest
  ctx.fillStyle = RARITY_COLOR[def.rarity];
  ctx.save();
  ctx.translate(x + w - pad - 7, ribbonY + h * 0.041);
  ctx.rotate(Math.PI / 4);
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();

  // rules text on parchment
  ctx.fillStyle = 'rgba(243,231,205,0.96)';
  rr(ctx, x + pad, y + h * 0.64, w - pad * 2, h * 0.315, 8); ctx.fill();
  wrapText(ctx, cardText(card), x + w / 2, y + h * 0.705, w - pad * 2 - 14, h * 0.085, {
    size: Math.max(11.5, w * 0.088), color: '#33241a', weight: 600,
  });

  if (keyHint !== null) {
    ctx.fillStyle = 'rgba(12,8,20,0.85)';
    ctx.beginPath(); ctx.arc(x + w - 13, y + 13, 11, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    label(ctx, String(keyHint), x + w - 13, y + 14, { size: 12, color: '#ffd98a', weight: 800, font: 'Verdana, sans-serif' });
  }
  ctx.restore();
}

export function panel(ctx, x, y, w, h, { fill = 'rgba(18,12,30,0.88)', stroke = 'rgba(232,184,100,0.5)', r = 16 } = {}) {
  ctx.fillStyle = fill;
  rr(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.8;
  rr(ctx, x, y, w, h, r); ctx.stroke();
}

export function button(ctx, x, y, w, h, text, { hover = false, disabled = false, hue = 32, size = 19 } = {}) {
  ctx.save();
  if (disabled) ctx.globalAlpha = 0.45;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, hover ? `hsl(${hue} 78% 46%)` : `hsl(${hue} 62% 34%)`);
  g.addColorStop(1, hover ? `hsl(${hue} 72% 30%)` : `hsl(${hue} 58% 22%)`);
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = hover ? '#ffd98a' : 'rgba(232,184,100,0.8)';
  ctx.lineWidth = hover ? 2.6 : 1.8;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  label(ctx, text, x + w / 2, y + h / 2 + 1, { size, color: '#fff4dc', weight: 700 });
  ctx.restore();
}

export function hpBar(ctx, x, y, w, hp, maxHp, block = 0) {
  const frac = Math.max(0, Math.min(1, hp / maxHp));
  ctx.fillStyle = 'rgba(8,5,14,0.85)';
  rr(ctx, x, y, w, 20, 9); ctx.fill();
  const g = ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, frac > 0.35 ? '#d64550' : '#ff5a3c');
  g.addColorStop(1, frac > 0.35 ? '#a62b3a' : '#c22e1e');
  if (frac > 0) { ctx.fillStyle = g; rr(ctx, x + 2, y + 2, Math.max(14, (w - 4) * frac), 16, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,220,170,0.55)';
  ctx.lineWidth = 1.4;
  rr(ctx, x, y, w, 20, 9); ctx.stroke();
  label(ctx, `${Math.max(0, hp)} / ${maxHp}`, x + w / 2, y + 11, { size: 13.5, color: '#ffffff', weight: 800, font: 'Verdana, sans-serif' });
  if (block > 0) {
    ctx.fillStyle = '#3f7fbf';
    ctx.beginPath();
    const bx = x - 4; const by = y + 10;
    ctx.moveTo(bx, by - 15); ctx.lineTo(bx + 15, by - 9); ctx.lineTo(bx + 15, by + 4);
    ctx.quadraticCurveTo(bx + 7, by + 15, bx, by + 17);
    ctx.quadraticCurveTo(bx - 7, by + 15, bx - 15, by + 4);
    ctx.lineTo(bx - 15, by - 9);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#bfe0ff'; ctx.lineWidth = 1.6; ctx.stroke();
    label(ctx, String(block), bx, by + 1, { size: 14, color: '#ffffff', weight: 800, font: 'Verdana, sans-serif' });
  }
}
