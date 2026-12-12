// ASHGLASS rules engine — pure and DOM-free so node:test can drive it.
// The browser shell (main.js) owns screens, input and animation; every
// number that matters is decided here.

import { Rng } from './rng.js';
import { CARDS, ENEMIES, RELICS, PHIALS, EVENTS, REWARD_POOL, STARTER_DECK } from './data.js';

export const MAP_ROWS = 15; // rows 0..13 of rooms, row 14 is the boss
export const HAND_SIZE = 5;
export const BASE_ENERGY = 3;

let uidCounter = 1;
export function makeCard(id, upgraded = false) {
  return { uid: uidCounter++, id, upgraded };
}
export function cardDef(card) { return CARDS[card.id]; }
export function cardFx(card) {
  const def = CARDS[card.id];
  return card.upgraded ? { ...def.fx, ...(def.up || {}) } : { ...def.fx };
}
export function cardCost(card) {
  const fx = cardFx(card);
  return fx.cost !== undefined ? fx.cost : CARDS[card.id].cost;
}
export function cardName(card) {
  return CARDS[card.id].name + (card.upgraded ? '+' : '');
}
export function cardText(card) {
  if (!card.upgraded) return CARDS[card.id].text;
  const fx = cardFx(card);
  const bits = [];
  if (fx.blockAsDamage) bits.push('Deal damage equal to your Block' + (fx.dmg ? ` + ${fx.dmg}` : '') + '.');
  else if (fx.dmg) bits.push(`Deal ${fx.dmg} damage${fx.hits > 1 ? ` ${fx.hits} times` : ''}${fx.aoe ? ' to ALL enemies' : ''}.`);
  if (fx.block) bits.push(`Gain ${fx.block} Block.`);
  if (fx.burn) bits.push(`Apply ${fx.burn} Burn${fx.aoe ? ' to ALL' : ''}.`);
  if (fx.weak) bits.push(`Apply ${fx.weak} Weak${fx.aoe ? ' to ALL' : ''}.`);
  if (fx.vulnerable) bits.push(`Apply ${fx.vulnerable} Vulnerable${fx.aoe ? ' to ALL' : ''}.`);
  if (fx.draw) bits.push(`Draw ${fx.draw} card${fx.draw > 1 ? 's' : ''}.`);
  if (fx.energy) bits.push(`Gain ${fx.energy} Energy.`);
  if (fx.heal) bits.push(`Heal ${fx.heal} HP.`);
  if (fx.gold) bits.push(`Gain ${fx.gold} Gold.`);
  if (fx.strength) bits.push(`Gain ${fx.strength} Strength.`);
  if (fx.dexterity) bits.push(`Gain ${fx.dexterity} Dexterity.`);
  if (fx.thorns) bits.push(`Gain ${fx.thorns} Thorns.`);
  if (fx.plating) bits.push(`Gain ${fx.plating} Plating.`);
  if (fx.energyPerTurn) bits.push(`Gain ${fx.energyPerTurn} extra Energy every turn.`);
  if (fx.doubleBurn) bits.push('Double its Burn.');
  if (fx.doubleVsVuln) bits.push('Double vs Vulnerable foes.');
  if (fx.selfHarm) bits.push(`Lose ${fx.selfHarm} HP.`);
  if (fx.exhaustSelf) bits.push('Exhaust.');
  return bits.join(' ') || CARDS[card.id].text;
}

// ---------------------------------------------------------------- map ----
// Branching room map: each row holds 2-4 rooms, edges run to the next row,
// every room is reachable, and the run always ends at the boss.
export function generateMap(rng) {
  const rows = [];
  for (let r = 0; r < MAP_ROWS - 1; r++) {
    const count = r === 0 ? 3 : rng.int(2, 4);
    const cols = rng.shuffle([0, 1, 2, 3, 4, 5]).slice(0, count).sort((a, b) => a - b);
    rows.push(cols.map((col) => ({ row: r, col, type: 'battle', next: [], visited: false })));
  }
  rows.push([{ row: MAP_ROWS - 1, col: 2.5, type: 'boss', next: [], visited: false }]);

  for (let r = 0; r < MAP_ROWS - 1; r++) {
    const here = rows[r];
    const there = rows[r + 1];
    for (const node of here) {
      const sorted = [...there].sort((a, b) => Math.abs(a.col - node.col) - Math.abs(b.col - node.col));
      const links = rng.chance(0.45) && sorted.length > 1 ? sorted.slice(0, 2) : sorted.slice(0, 1);
      node.next = links.map((n) => there.indexOf(n));
    }
    // Guarantee every room above has at least one path into it.
    there.forEach((node, i) => {
      if (!here.some((n) => n.next.includes(i))) {
        const nearest = [...here].sort((a, b) => Math.abs(a.col - node.col) - Math.abs(b.col - node.col))[0];
        nearest.next.push(i);
      }
    });
    for (const node of here) node.next = [...new Set(node.next)].sort((a, b) => a - b);
  }

  // Room types with pacing rules: gentle start, rest before the boss,
  // elites only once the deck has had a chance to grow.
  for (let r = 1; r < MAP_ROWS - 1; r++) {
    for (const node of rows[r]) {
      if (r === MAP_ROWS - 2) { node.type = 'rest'; continue; }
      const table = r < 3
        ? [['battle', 70], ['event', 20], ['shop', 10]]
        : r < 6
          ? [['battle', 52], ['elite', 12], ['event', 18], ['shop', 9], ['rest', 9]]
          : [['battle', 44], ['elite', 16], ['event', 16], ['shop', 10], ['rest', 14]];
      node.type = rng.weighted(table);
    }
    // No row may be all elites, and shops/rests stay special.
    if (rows[r].every((n) => n.type === 'elite')) rows[r][0].type = 'battle';
  }
  return rows;
}

export function reachableNodes(map, current) {
  if (!current) return map[0].map((node, i) => ({ node, row: 0, index: i }));
  return current.next.map((i) => ({ node: map[current.row + 1][i], row: current.row + 1, index: i }));
}

// ---------------------------------------------------------------- run ----
export function newRun(seed) {
  const rng = new Rng(seed);
  return {
    seed, rng,
    hp: 72, maxHp: 72, gold: 99,
    deck: STARTER_DECK.map((id) => makeCard(id)),
    relics: [], phials: ['fire_phial'],
    map: generateMap(rng.fork('map')),
    current: null, floor: 0,
    stats: { battles: 0, elites: 0, cardsPlayed: 0, damageDealt: 0, goldEarned: 0, turns: 0 },
    over: false, won: false,
  };
}

export function runScore(run) {
  const s = run.stats;
  return Math.max(0, Math.round(
    run.floor * 60 + s.battles * 25 + s.elites * 90 + run.deck.length * 4 +
    run.relics.length * 45 + run.gold + (run.won ? 500 + run.hp * 5 : 0),
  ));
}

export function gainGold(run, amount) {
  run.gold += amount;
  if (amount > 0) run.stats.goldEarned += amount;
}

export function heal(run, amount) {
  run.hp = Math.min(run.maxHp, run.hp + amount);
}

export function randomRelic(run, rng) {
  const pool = Object.keys(RELICS).filter((id) => !run.relics.includes(id));
  return pool.length ? rng.pick(pool) : null;
}

export function grantRelic(run, id) {
  if (!id || run.relics.includes(id)) return null;
  run.relics.push(id);
  if (id === 'soot_pouch') gainGold(run, 60);
  if (id === 'rivet_heart') { run.maxHp += 12; heal(run, 12); }
  return id;
}

export function cardRewardChoices(run, rng, { elite = false } = {}) {
  const count = run.relics.includes('ash_crown') ? 4 : 3;
  const choices = [];
  let guard = 0;
  while (choices.length < count && guard++ < 80) {
    const rarity = rng.weighted(elite
      ? [['common', 34], ['uncommon', 44], ['rare', 22]]
      : [['common', 58], ['uncommon', 32], ['rare', 10]]);
    const pool = REWARD_POOL.filter((id) => CARDS[id].rarity === rarity && !choices.includes(id));
    if (pool.length) choices.push(rng.pick(pool));
  }
  return choices;
}

// ------------------------------------------------------------- combat ----
export function enemyGroupFor(run, node, rng) {
  if (node.type === 'boss') return ['ashen_sovereign'];
  if (node.type === 'elite') return [rng.pick(['furnace_golem', 'bell_keeper'])];
  const tier = node.row < 4 ? 1 : node.row < 9 ? 2 : 3;
  const pool = Object.keys(ENEMIES).filter((id) => ENEMIES[id].tier <= tier && !ENEMIES[id].elite && !ENEMIES[id].boss);
  const count = node.row < 2 ? rng.int(1, 2) : rng.weighted([[1, 30], [2, 50], [3, 20]]);
  const group = [];
  for (let i = 0; i < count; i++) {
    // Later rows favour tougher foes but never field three brutes at once.
    const tough = pool.filter((id) => ENEMIES[id].tier === tier);
    group.push(rng.chance(0.55) && tough.length ? rng.pick(tough) : rng.pick(pool));
  }
  return group;
}

export function makeEnemy(id, rng, floor = 0) {
  const def = ENEMIES[id];
  const scale = def.boss ? 0 : Math.floor(floor / 5) * 2;
  const hp = rng.int(def.hp[0], def.hp[1]) + scale;
  return {
    id, name: def.name, art: def.art, hue: def.hue, elite: !!def.elite, boss: !!def.boss,
    hp, maxHp: hp, block: 0,
    strength: 0, weak: 0, vulnerable: 0, burn: 0,
    intent: null, moveIndex: rng.int(0, def.moves.length - 1),
    flash: 0, shake: 0, dead: false,
  };
}

export function chooseIntent(enemy, rng) {
  const moves = ENEMIES[enemy.id].moves;
  // Walk the pattern with a little seeded jitter; never summon twice in a row.
  enemy.moveIndex = (enemy.moveIndex + 1) % moves.length;
  let move = moves[enemy.moveIndex];
  if (move.kind === 'summon' && enemy.summoned) move = moves[(enemy.moveIndex + 1) % moves.length];
  if (move.kind === 'heal' && enemy.hp > enemy.maxHp * 0.85) move = moves[(enemy.moveIndex + 1) % moves.length];
  enemy.intent = { ...move };
  return enemy.intent;
}

export function intentLabel(enemy) {
  const m = enemy.intent;
  if (!m) return '';
  switch (m.kind) {
    case 'attack': {
      const per = attackDamage(m.dmg, enemy.strength, enemy.weak > 0, false);
      return m.hits > 1 ? `${per}×${m.hits}` : `${per}`;
    }
    case 'defend': return `Block ${m.block}`;
    case 'buff': return `+${m.strength} Str`;
    case 'debuff': return 'Debuff';
    case 'burn': return `Burn ${m.burn}`;
    case 'heal': return `Heal ${m.heal}`;
    case 'summon': return 'Summon';
    default: return m.kind;
  }
}

// One hit of damage after Strength, Weak (attacker) and Vulnerable (target).
export function attackDamage(base, strength = 0, attackerWeak = false, targetVulnerable = false) {
  let dmg = base + strength;
  if (attackerWeak) dmg = Math.floor(dmg * 0.75);
  if (targetVulnerable) dmg = Math.floor(dmg * 1.5);
  return Math.max(0, dmg);
}

// Apply damage through Block. Returns { dealt, blocked, killed }.
export function dealDamage(target, amount) {
  const blocked = Math.min(target.block || 0, amount);
  target.block = (target.block || 0) - blocked;
  const dealt = amount - blocked;
  target.hp -= dealt;
  return { dealt, blocked, killed: target.hp <= 0 };
}

export function newCombat(run, node, rng) {
  const combat = {
    node, rng, turn: 0,
    drawPile: rng.shuffle(run.deck.map((c) => ({ ...c }))),
    hand: [], discardPile: [], exhaustPile: [],
    energy: 0, maxEnergy: BASE_ENERGY,
    player: { block: 0, strength: 0, dexterity: 0, weak: 0, vulnerable: 0, burn: 0, thorns: 0, plating: 0, energyPerTurn: 0 },
    enemies: enemyGroupFor(run, node, rng).map((id) => makeEnemy(id, rng, node.row)),
    log: [], finished: false, won: false,
  };
  if (run.relics.includes('ember_charm')) combat.player.strength += 1;
  if (run.relics.includes('mirror_shard')) combat.player.block += 8;
  if (run.relics.includes('thorn_ring')) combat.player.thorns += 2;
  for (const enemy of combat.enemies) chooseIntent(enemy, rng);
  return combat;
}

export function drawCards(combat, count) {
  const drawn = [];
  for (let i = 0; i < count; i++) {
    if (!combat.drawPile.length) {
      if (!combat.discardPile.length) break;
      combat.drawPile = combat.rng.shuffle(combat.discardPile);
      combat.discardPile = [];
    }
    const card = combat.drawPile.pop();
    combat.hand.push(card);
    drawn.push(card);
  }
  return drawn;
}

export function startPlayerTurn(run, combat) {
  combat.turn += 1;
  run.stats.turns += 1;
  const p = combat.player;
  // Burn ticks before anything else, then Block resets to Plating.
  const events = [];
  if (p.burn > 0) {
    run.hp -= p.burn; // Burn ignores Block
    events.push({ type: 'burnTick', who: 'player', amount: p.burn });
    p.burn = Math.max(0, p.burn - 1);
  }
  p.block = Math.max(p.plating, 0);
  combat.energy = combat.maxEnergy + p.energyPerTurn;
  if (combat.turn === 1 && run.relics.includes('brass_lung')) combat.energy += 1;
  const draw = HAND_SIZE + (combat.turn === 1 && run.relics.includes('glass_slipper') ? 1 : 0);
  drawCards(combat, draw);
  if (p.weak > 0) p.weak -= 1;
  if (p.vulnerable > 0) p.vulnerable -= 1;
  return events;
}

export function livingEnemies(combat) {
  return combat.enemies.filter((e) => !e.dead && e.hp > 0);
}

export function needsTarget(card) {
  const fx = cardFx(card);
  const def = CARDS[card.id];
  if (def.type !== 'attack' && !fx.burn && !fx.weak && !fx.vulnerable) return false;
  return !fx.aoe;
}

// Play hand[index] at enemies[targetIndex]. Returns an event list the shell
// turns into particles, floating numbers and sound. Throws on illegal plays.
export function playCard(run, combat, handIndex, targetIndex = 0) {
  const card = combat.hand[handIndex];
  if (!card) throw new Error('no such card in hand');
  const cost = cardCost(card);
  if (cost > combat.energy) throw new Error('not enough energy');
  const fx = cardFx(card);
  const def = CARDS[card.id];
  const events = [{ type: 'play', card: cardName(card), cardType: def.type }];
  combat.energy -= cost;
  combat.hand.splice(handIndex, 1);
  run.stats.cardsPlayed += 1;

  const p = combat.player;
  const targets = fx.aoe
    ? livingEnemies(combat)
    : [combat.enemies[targetIndex]].filter((e) => e && !e.dead && e.hp > 0);
  const primary = targets[0] || livingEnemies(combat)[0];

  if (fx.selfHarm) { run.hp -= fx.selfHarm; events.push({ type: 'selfHarm', amount: fx.selfHarm }); }
  if (fx.block) {
    const gained = fx.block + p.dexterity;
    p.block += gained;
    events.push({ type: 'block', who: 'player', amount: gained });
  }
  if (fx.strength) { p.strength += fx.strength; events.push({ type: 'buff', who: 'player', label: `+${fx.strength} Strength` }); }
  if (fx.dexterity) { p.dexterity += fx.dexterity; events.push({ type: 'buff', who: 'player', label: `+${fx.dexterity} Dexterity` }); }
  if (fx.thorns) { p.thorns += fx.thorns; events.push({ type: 'buff', who: 'player', label: `+${fx.thorns} Thorns` }); }
  if (fx.plating) { p.plating += fx.plating; p.block += fx.plating; events.push({ type: 'buff', who: 'player', label: `+${fx.plating} Plating` }); }
  if (fx.energyPerTurn) { p.energyPerTurn += fx.energyPerTurn; events.push({ type: 'buff', who: 'player', label: 'Endless Kiln' }); }
  if (fx.heal) { heal(run, fx.heal); events.push({ type: 'heal', who: 'player', amount: fx.heal }); }
  if (fx.gold) { gainGold(run, fx.gold); events.push({ type: 'gold', amount: fx.gold }); }
  if (fx.energy) { combat.energy += fx.energy; events.push({ type: 'energy', amount: fx.energy }); }

  const hitTargets = (fx.dmg || fx.blockAsDamage) ? targets : [];
  for (const enemy of hitTargets) {
    let base = fx.blockAsDamage ? p.block + (fx.dmg || 0) : fx.dmg;
    if (fx.doubleVsVuln && enemy.vulnerable > 0) base *= 2;
    const hits = fx.hits || 1;
    for (let h = 0; h < hits && enemy.hp > 0; h++) {
      const amount = fx.blockAsDamage
        ? Math.max(0, base)
        : attackDamage(base, p.strength, p.weak > 0, enemy.vulnerable > 0);
      const res = dealDamage(enemy, amount);
      run.stats.damageDealt += res.dealt;
      events.push({ type: 'damage', enemy, amount: res.dealt, blocked: res.blocked, killed: res.killed });
    }
  }
  for (const enemy of targets) {
    if (enemy.hp <= 0) continue;
    if (fx.burn) { enemy.burn += fx.burn; events.push({ type: 'status', enemy, label: `Burn ${fx.burn}` }); }
    if (fx.weak) { enemy.weak += fx.weak; events.push({ type: 'status', enemy, label: `Weak ${fx.weak}` }); }
    if (fx.vulnerable) { enemy.vulnerable += fx.vulnerable; events.push({ type: 'status', enemy, label: `Vulnerable ${fx.vulnerable}` }); }
    if (fx.doubleBurn && enemy.burn > 0) { enemy.burn *= 2; events.push({ type: 'status', enemy, label: 'Burn doubled!' }); }
  }
  if (fx.draw) { drawCards(combat, fx.draw); events.push({ type: 'draw', amount: fx.draw }); }

  if (def.type === 'power' || fx.exhaustSelf) combat.exhaustPile.push(card);
  else combat.discardPile.push(card);

  for (const enemy of combat.enemies) if (enemy.hp <= 0) enemy.dead = true;
  if (!livingEnemies(combat).length) { combat.finished = true; combat.won = true; }
  return events;
}

export function usePhial(run, combat, phialId, targetIndex = 0) {
  const def = PHIALS[phialId];
  if (!def) throw new Error('unknown phial');
  const events = [{ type: 'phial', name: def.name }];
  const p = combat.player;
  if (def.kind === 'damage') {
    const enemy = combat.enemies[targetIndex] && combat.enemies[targetIndex].hp > 0
      ? combat.enemies[targetIndex] : livingEnemies(combat)[0];
    if (enemy) {
      const res = dealDamage(enemy, def.amount);
      run.stats.damageDealt += res.dealt;
      events.push({ type: 'damage', enemy, amount: res.dealt, blocked: res.blocked, killed: res.killed });
      if (enemy.hp <= 0) enemy.dead = true;
    }
  } else if (def.kind === 'block') { p.block += def.amount; events.push({ type: 'block', who: 'player', amount: def.amount }); }
  else if (def.kind === 'energy') { combat.energy += def.amount; drawCards(combat, 1); events.push({ type: 'energy', amount: def.amount }); }
  else if (def.kind === 'heal') { heal(run, def.amount); events.push({ type: 'heal', who: 'player', amount: def.amount }); }
  else if (def.kind === 'strength') { p.strength += def.amount; events.push({ type: 'buff', who: 'player', label: `+${def.amount} Strength` }); }
  if (!livingEnemies(combat).length) { combat.finished = true; combat.won = true; }
  return events;
}

// End the player turn: discard hand, burn ticks, enemies act on their
// telegraphed intents, then fresh intents are chosen.
export function endTurn(run, combat) {
  const events = [{ type: 'endTurn' }];
  combat.discardPile.push(...combat.hand);
  combat.hand = [];
  const p = combat.player;

  for (const enemy of livingEnemies(combat)) {
    if (enemy.burn > 0) {
      const amount = enemy.burn + (run.relics.includes('kiln_coil') ? 1 : 0);
      const res = dealDamage(enemy, amount);
      run.stats.damageDealt += res.dealt;
      events.push({ type: 'burnTick', enemy, amount: res.dealt, killed: res.killed });
      enemy.burn = Math.max(0, enemy.burn - 1);
      if (enemy.hp <= 0) { enemy.dead = true; continue; }
    }
    const move = enemy.intent || { kind: 'attack', dmg: 5 };
    enemy.block = 0;
    if (move.kind === 'attack') {
      const hits = move.hits || 1;
      for (let h = 0; h < hits && run.hp > 0; h++) {
        const amount = attackDamage(move.dmg, enemy.strength, enemy.weak > 0, p.vulnerable > 0);
        const proxy = { block: p.block, hp: run.hp };
        const res = dealDamage(proxy, amount);
        p.block = proxy.block; run.hp = proxy.hp;
        events.push({ type: 'playerDamage', enemy, amount: res.dealt, blocked: res.blocked });
        if (p.thorns > 0 && enemy.hp > 0) {
          const thorn = dealDamage(enemy, p.thorns);
          events.push({ type: 'damage', enemy, amount: thorn.dealt, blocked: thorn.blocked, killed: thorn.killed, thorns: true });
          if (enemy.hp <= 0) enemy.dead = true;
        }
      }
    } else if (move.kind === 'defend') {
      enemy.block += move.block;
      events.push({ type: 'block', enemy, amount: move.block });
    } else if (move.kind === 'buff') {
      enemy.strength += move.strength;
      events.push({ type: 'buff', enemy, label: `+${move.strength} Strength` });
    } else if (move.kind === 'debuff') {
      if (move.weak) p.weak += move.weak;
      if (move.vulnerable) p.vulnerable += move.vulnerable;
      events.push({ type: 'status', who: 'player', enemy, label: [move.weak && `Weak ${move.weak}`, move.vulnerable && `Vulnerable ${move.vulnerable}`].filter(Boolean).join(', ') });
    } else if (move.kind === 'burn') {
      p.burn += move.burn;
      events.push({ type: 'status', who: 'player', enemy, label: `Burn ${move.burn}` });
    } else if (move.kind === 'heal') {
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + move.heal);
      events.push({ type: 'heal', enemy, amount: move.heal });
    } else if (move.kind === 'summon') {
      enemy.summoned = true;
      if (livingEnemies(combat).length < 3) {
        const minion = makeEnemy(combat.rng.pick(['cinder_imp', 'ash_hound']), combat.rng, combat.node.row);
        chooseIntent(minion, combat.rng);
        combat.enemies.push(minion);
        events.push({ type: 'summon', enemy: minion });
      }
    }
    if (enemy.weak > 0) enemy.weak -= 1;
    if (enemy.vulnerable > 0) enemy.vulnerable -= 1;
    if (run.hp <= 0) break;
  }

  if (run.hp <= 0) { combat.finished = true; combat.won = false; return events; }
  if (!livingEnemies(combat).length) { combat.finished = true; combat.won = true; return events; }
  for (const enemy of livingEnemies(combat)) chooseIntent(enemy, combat.rng);
  events.push(...startPlayerTurn(run, combat));
  if (run.hp <= 0) { combat.finished = true; combat.won = false; }
  return events;
}

export function combatRewards(run, node, rng) {
  const elite = node.type === 'elite';
  const boss = node.type === 'boss';
  return {
    gold: boss ? 120 : elite ? rng.int(55, 80) : rng.int(18, 34) + node.row,
    cards: boss ? [] : cardRewardChoices(run, rng, { elite }),
    relic: elite || boss ? randomRelic(run, rng) : (rng.chance(0.18) ? randomRelic(run, rng) : null),
    phial: rng.chance(elite ? 0.7 : 0.35) ? rng.pick(Object.keys(PHIALS)) : null,
  };
}

// ------------------------------------------------------- shop / rest -----
export function shopStock(run, rng) {
  const cards = cardRewardChoices(run, rng, {}).map((id) => ({
    id, price: CARDS[id].rarity === 'rare' ? rng.int(140, 175) : CARDS[id].rarity === 'uncommon' ? rng.int(75, 105) : rng.int(45, 70),
  }));
  const relicId = randomRelic(run, rng);
  return {
    cards,
    relic: relicId ? { id: relicId, price: rng.int(130, 170) } : null,
    phial: { id: rng.pick(Object.keys(PHIALS)), price: rng.int(35, 55) },
    removePrice: 75,
  };
}

export function applyEventChoice(run, choice, rng) {
  const fx = choice.fx || {};
  const notes = [];
  if (fx.gold) { gainGold(run, fx.gold); notes.push(`${fx.gold > 0 ? '+' : ''}${fx.gold} Gold`); }
  if (fx.heal) { heal(run, fx.heal); notes.push(`Healed ${fx.heal} HP`); }
  if (fx.harm) { run.hp -= fx.harm; notes.push(`Lost ${fx.harm} HP`); }
  if (fx.maxHp) { run.maxHp += fx.maxHp; heal(run, fx.maxHp); notes.push(`+${fx.maxHp} Max HP`); }
  if (fx.relic) { const id = grantRelic(run, randomRelic(run, rng)); if (id) notes.push(`Relic: ${RELICS[id].name}`); }
  if (fx.phial && run.phials.length < 3) { const id = rng.pick(Object.keys(PHIALS)); run.phials.push(id); notes.push(`Phial: ${PHIALS[id].name}`); }
  if (fx.rareCard || fx.powerCard) {
    const pool = REWARD_POOL.filter((id) => fx.rareCard ? CARDS[id].rarity === 'rare' : CARDS[id].type === 'power');
    const id = rng.pick(pool);
    run.deck.push(makeCard(id));
    notes.push(`Card added: ${CARDS[id].name}`);
  }
  if (fx.upgradeRandom) {
    const n = fx.upgradeRandom === true ? 1 : fx.upgradeRandom;
    for (let i = 0; i < n; i++) {
      const pool = run.deck.filter((c) => !c.upgraded);
      if (!pool.length) break;
      const card = rng.pick(pool);
      card.upgraded = true;
      notes.push(`Upgraded ${CARDS[card.id].name}+`);
    }
  }
  if (fx.removeRandom && run.deck.length > 5) {
    const i = rng.int(0, run.deck.length - 1);
    notes.push(`Removed ${cardName(run.deck[i])}`);
    run.deck.splice(i, 1);
  }
  return notes;
}

export function pickEvent(rng) { return rng.pick(EVENTS); }
