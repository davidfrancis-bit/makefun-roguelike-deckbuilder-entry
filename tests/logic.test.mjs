// ASHGLASS rules tests — pure logic only, no DOM. Run: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Rng, hashSeed } from '../game/src/rng.js';
import { CARDS, ENEMIES, RELICS, PHIALS, EVENTS, REWARD_POOL } from '../game/src/data.js';
import {
  MAP_ROWS, generateMap, reachableNodes, newRun, newCombat, startPlayerTurn,
  playCard, endTurn, usePhial, drawCards, dealDamage, attackDamage,
  makeCard, cardCost, cardText, cardRewardChoices, combatRewards, shopStock,
  applyEventChoice, grantRelic, runScore, livingEnemies, needsTarget,
} from '../game/src/logic.js';

test('seeded RNG is deterministic and bounded', () => {
  const a = new Rng(42);
  const b = new Rng(42);
  const seqA = Array.from({ length: 20 }, () => a.next());
  const seqB = Array.from({ length: 20 }, () => b.next());
  assert.deepEqual(seqA, seqB);
  assert.ok(seqA.every((v) => v >= 0 && v < 1));
  const rng = new Rng('ember');
  for (let i = 0; i < 200; i++) {
    const v = rng.int(2, 5);
    assert.ok(v >= 2 && v <= 5);
  }
  assert.equal(hashSeed('ash'), hashSeed('ash'));
  assert.notEqual(hashSeed('ash'), hashSeed('glass'));
  assert.deepEqual(new Rng(7).shuffle([1, 2, 3, 4]).sort(), [1, 2, 3, 4]);
});

test('content tables are internally consistent', () => {
  assert.ok(Object.keys(CARDS).length >= 30, 'at least 30 cards');
  for (const [id, card] of Object.entries(CARDS)) {
    assert.ok(card.name && card.text, `${id} has name+text`);
    assert.ok(['attack', 'skill', 'power'].includes(card.type), `${id} type`);
    assert.ok(card.cost >= 0 && card.cost <= 3, `${id} cost`);
  }
  for (const [id, enemy] of Object.entries(ENEMIES)) {
    assert.ok(enemy.hp[0] <= enemy.hp[1], `${id} hp range`);
    assert.ok(enemy.moves.length >= 2, `${id} has a move pattern`);
  }
  assert.ok(Object.values(ENEMIES).some((e) => e.boss));
  assert.ok(Object.values(ENEMIES).filter((e) => e.elite).length >= 2);
  assert.ok(Object.keys(RELICS).length >= 8);
  assert.ok(Object.keys(PHIALS).length >= 4);
  assert.ok(EVENTS.length >= 4);
  assert.ok(REWARD_POOL.every((id) => CARDS[id].rarity !== 'starter'));
});

test('map: 15 rows, boss at the top, every room reachable, rest before boss', () => {
  for (const seed of [1, 7, 12345, 20261213]) {
    const map = generateMap(new Rng(seed));
    assert.equal(map.length, MAP_ROWS);
    assert.equal(map[MAP_ROWS - 1].length, 1);
    assert.equal(map[MAP_ROWS - 1][0].type, 'boss');
    assert.ok(map[MAP_ROWS - 2].every((n) => n.type === 'rest'));
    assert.ok(map[0].every((n) => n.type === 'battle'));
    // Reachability: BFS from row 0 following edges must cover every room.
    const seen = new Set(map[0]);
    let frontier = [...map[0]];
    while (frontier.length) {
      const next = [];
      for (const node of frontier) {
        for (const i of node.next) {
          const target = map[node.row + 1][i];
          if (!seen.has(target)) { seen.add(target); next.push(target); }
        }
      }
      frontier = next;
    }
    const total = map.flat().length;
    assert.equal(seen.size, total, `seed ${seed}: all ${total} rooms reachable`);
    // Branching exists and types are varied.
    assert.ok(map.flat().some((n) => n.next.length >= 2), 'map branches');
    const types = new Set(map.flat().map((n) => n.type));
    for (const t of ['battle', 'elite', 'rest', 'shop', 'event', 'boss']) assert.ok(types.has(t), `has ${t}`);
    // Edges only go one row up.
    for (const node of map.flat()) {
      for (const i of node.next) assert.ok(map[node.row + 1][i]);
    }
  }
});

test('damage math: strength, weak, vulnerable, block', () => {
  assert.equal(attackDamage(6, 2, false, false), 8);
  assert.equal(attackDamage(8, 0, true, false), 6);
  assert.equal(attackDamage(8, 0, false, true), 12);
  assert.equal(attackDamage(10, 2, true, true), 13); // floor(12*.75)=9, floor(9*1.5)=13
  const target = { hp: 20, block: 5 };
  assert.deepEqual(dealDamage(target, 8), { dealt: 3, blocked: 5, killed: false });
  assert.equal(target.hp, 17);
  assert.equal(target.block, 0);
  assert.equal(dealDamage(target, 99).killed, true);
});

function stagedCombat(seed = 99) {
  const run = newRun(seed);
  const node = { row: 3, col: 2, type: 'battle', next: [], visited: true };
  const combat = newCombat(run, node, new Rng(seed).fork('test'));
  startPlayerTurn(run, combat);
  return { run, combat };
}

test('combat starts with a hand, energy, intents and piles', () => {
  const { run, combat } = stagedCombat();
  assert.equal(combat.hand.length, 5);
  assert.equal(combat.energy, 3);
  assert.equal(combat.drawPile.length, run.deck.length - 5);
  assert.ok(combat.enemies.length >= 1 && combat.enemies.length <= 3);
  for (const enemy of combat.enemies) assert.ok(enemy.intent, 'enemy telegraphs intent');
});

test('playing cards spends energy, deals damage, moves to discard/exhaust', () => {
  const { run, combat } = stagedCombat();
  combat.hand = [makeCard('shard_strike'), makeCard('glass_guard'), makeCard('furnace_heart')];
  combat.energy = 3;
  const enemy = combat.enemies[0];
  const hpBefore = enemy.hp;
  playCard(run, combat, 0, 0);
  assert.equal(enemy.hp, hpBefore - 6);
  assert.equal(combat.energy, 2);
  assert.equal(combat.discardPile.length, 1);
  playCard(run, combat, 0, 0); // glass_guard shifted into slot 0
  assert.equal(combat.player.block, 5);
  playCard(run, combat, 0, 0); // furnace_heart: power -> exhaust pile
  assert.equal(combat.player.strength, 2);
  assert.equal(combat.exhaustPile.length, 1);
  assert.equal(combat.hand.length, 0);
});

test('illegal plays throw; unaffordable cards stay in hand', () => {
  const { run, combat } = stagedCombat();
  combat.hand = [makeCard('starfall')];
  combat.energy = 2;
  assert.throws(() => playCard(run, combat, 0, 0), /not enough energy/);
  assert.equal(combat.hand.length, 1);
  assert.throws(() => playCard(run, combat, 9, 0), /no such card/);
});

test('statuses: burn ticks through block, vulnerable amplifies, aoe hits all', () => {
  const { run, combat } = stagedCombat();
  while (combat.enemies.length < 2) {
    const extra = { ...combat.enemies[0], hp: 30, maxHp: 30, block: 0, burn: 0, weak: 0, vulnerable: 0, strength: 0, dead: false, intent: { kind: 'defend', block: 5 } };
    combat.enemies.push(extra);
  }
  combat.enemies.forEach((e) => { e.hp = 30; e.maxHp = 30; e.block = 0; e.intent = { kind: 'defend', block: 5 }; });
  combat.hand = [makeCard('wildfire')];
  combat.energy = 3;
  playCard(run, combat, 0, 0);
  for (const e of combat.enemies) { assert.equal(e.hp, 22); assert.equal(e.burn, 2); }
  combat.hand = [];
  endTurn(run, combat); // burn ticks for 2, then defend intent
  for (const e of combat.enemies) assert.equal(e.hp, 20);
  // vulnerable: shard strike 6 -> 9
  const target = combat.enemies[0];
  target.block = 0; target.vulnerable = 2;
  combat.hand = [makeCard('shard_strike')];
  combat.energy = 3;
  playCard(run, combat, 0, 0);
  assert.equal(target.hp, 11);
});

test('end turn: enemies act on intent, new hand and intents arrive', () => {
  const { run, combat } = stagedCombat();
  combat.enemies = [combat.enemies[0]];
  const enemy = combat.enemies[0];
  enemy.intent = { kind: 'attack', dmg: 7 };
  enemy.weak = 0; enemy.strength = 0; enemy.burn = 0;
  combat.player.block = 3;
  const hpBefore = run.hp;
  const events = endTurn(run, combat);
  assert.equal(run.hp, hpBefore - 4); // 7 - 3 block
  assert.ok(events.some((e) => e.type === 'playerDamage' && e.amount === 4));
  assert.equal(combat.hand.length, 5);
  assert.equal(combat.energy, 3);
  assert.ok(enemy.intent);
  assert.equal(combat.turn, 2);
});

test('draw pile reshuffles discard; phials work; upgraded cards are stronger', () => {
  const { run, combat } = stagedCombat();
  combat.drawPile = [];
  combat.discardPile = [makeCard('brace'), makeCard('brace')];
  combat.hand = [];
  drawCards(combat, 2);
  assert.equal(combat.hand.length, 2);
  assert.equal(cardCost(makeCard('heart_of_glass', true)), 1);
  assert.match(cardText(makeCard('shard_strike', true)), /9 damage/);
  assert.ok(needsTarget(makeCard('shard_strike')));
  assert.ok(!needsTarget(makeCard('cleave_arc')));
  assert.ok(!needsTarget(makeCard('brace')));
  const enemy = combat.enemies[0];
  enemy.hp = 30; enemy.block = 0;
  usePhial(run, combat, 'fire_phial', 0);
  assert.equal(enemy.hp, 18);
});

test('rewards, shop and events respect the economy', () => {
  const run = newRun(5);
  const choices = cardRewardChoices(run, new Rng(3));
  assert.equal(choices.length, 3);
  assert.equal(new Set(choices).size, 3);
  grantRelic(run, 'ash_crown');
  assert.equal(cardRewardChoices(run, new Rng(3)).length, 4);
  const rewards = combatRewards(run, { row: 8, type: 'elite' }, new Rng(4));
  assert.ok(rewards.gold >= 55 && rewards.relic);
  const stock = shopStock(run, new Rng(6));
  assert.equal(stock.cards.length, 4); // ash crown
  assert.ok(stock.cards.every((c) => c.price > 0));
  assert.ok(stock.removePrice > 0);
  const goldBefore = run.gold;
  const notes = applyEventChoice(run, { label: 'x', fx: { gold: 50, heal: 5 } }, new Rng(1));
  assert.equal(run.gold, goldBefore + 50);
  assert.ok(notes.length >= 1);
});

test('a full simulated run terminates and scores', () => {
  // Greedy bot: always take the first reachable room, play every affordable
  // card at the first enemy, end turn. Must reach win or death, never hang.
  for (const seed of [11, 222, 3333]) {
    const run = newRun(seed);
    let guard = 0;
    while (!run.over && guard++ < 400) {
      const options = reachableNodes(run.map, run.current);
      assert.ok(options.length >= 1);
      const { node } = options[0];
      node.visited = true;
      run.current = node;
      run.floor = node.row + 1;
      if (node.type === 'rest') { run.hp = Math.min(run.maxHp, run.hp + 20); continue; }
      if (node.type === 'shop' || node.type === 'event') continue;
      const combat = newCombat(run, node, run.rng.fork(`sim-${run.floor}`));
      startPlayerTurn(run, combat);
      let turns = 0;
      while (!combat.finished && turns++ < 60) {
        let played = true;
        while (played && !combat.finished) {
          played = false;
          for (let i = 0; i < combat.hand.length; i++) {
            if (cardCost(combat.hand[i]) <= combat.energy && livingEnemies(combat).length) {
              playCard(run, combat, i, combat.enemies.indexOf(livingEnemies(combat)[0]));
              played = true;
              break;
            }
          }
        }
        if (!combat.finished) endTurn(run, combat);
      }
      assert.ok(combat.finished, `seed ${seed} floor ${run.floor} combat finished`);
      if (!combat.won) { run.over = true; run.won = false; break; }
      if (node.type === 'boss') { run.over = true; run.won = true; break; }
      const rewards = combatRewards(run, node, run.rng.fork(`rw-${run.floor}`));
      run.gold += rewards.gold;
      if (rewards.cards.length) run.deck.push(makeCard(rewards.cards[0]));
      if (rewards.relic) grantRelic(run, rewards.relic);
    }
    assert.ok(run.over, `seed ${seed} run ended`);
    assert.ok(runScore(run) > 0);
  }
});
