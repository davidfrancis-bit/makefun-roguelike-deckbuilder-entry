// ASHGLASS content tables: cards, foes, relics, phials and events.
// Everything here is plain data; rules live in logic.js, drawing in art.js.
//
// Card effect keys (all optional):
//   dmg, hits, aoe, block, draw, energy, heal, gold, strength, dexterity,
//   weak, vulnerable, burn (damage over time), thorns, plating,
//   exhaustSelf, retainBlock, doubleBurn, blockAsDamage, drawIfBlock
// `up` is merged over the base effect when the card is upgraded (+).

export const CARD_TYPES = { attack: 'Attack', skill: 'Skill', power: 'Power' };

export const CARDS = {
  // --- starting deck ---
  shard_strike: { name: 'Shard Strike', cost: 1, type: 'attack', rarity: 'starter', hue: 18,
    text: 'Deal 6 damage.', fx: { dmg: 6 }, up: { dmg: 9 } },
  glass_guard: { name: 'Glass Guard', cost: 1, type: 'skill', rarity: 'starter', hue: 199,
    text: 'Gain 5 Block.', fx: { block: 5 }, up: { block: 8 } },
  ember_dart: { name: 'Ember Dart', cost: 0, type: 'attack', rarity: 'starter', hue: 32,
    text: 'Deal 3 damage. Apply 1 Burn.', fx: { dmg: 3, burn: 1 }, up: { dmg: 4, burn: 2 } },

  // --- common ---
  cleave_arc: { name: 'Cleave Arc', cost: 1, type: 'attack', rarity: 'common', hue: 8,
    text: 'Deal 5 damage to ALL enemies.', fx: { dmg: 5, aoe: true }, up: { dmg: 8 } },
  twin_fangs: { name: 'Twin Fangs', cost: 1, type: 'attack', rarity: 'common', hue: 348,
    text: 'Deal 4 damage twice.', fx: { dmg: 4, hits: 2 }, up: { dmg: 6 } },
  heavy_slag: { name: 'Heavy Slag', cost: 2, type: 'attack', rarity: 'common', hue: 24,
    text: 'Deal 14 damage.', fx: { dmg: 14 }, up: { dmg: 19 } },
  kindle: { name: 'Kindle', cost: 0, type: 'skill', rarity: 'common', hue: 42,
    text: 'Gain 1 Energy. Exhaust.', fx: { energy: 1, exhaustSelf: true }, up: { energy: 2 } },
  sift_ashes: { name: 'Sift the Ashes', cost: 1, type: 'skill', rarity: 'common', hue: 210,
    text: 'Draw 2 cards.', fx: { draw: 2 }, up: { draw: 3 } },
  brace: { name: 'Brace', cost: 1, type: 'skill', rarity: 'common', hue: 160,
    text: 'Gain 8 Block.', fx: { block: 8 }, up: { block: 12 } },
  soot_veil: { name: 'Soot Veil', cost: 1, type: 'skill', rarity: 'common', hue: 262,
    text: 'Apply 2 Weak. Gain 4 Block.', fx: { weak: 2, block: 4 }, up: { weak: 3, block: 6 } },
  crack_armor: { name: 'Crack the Shell', cost: 1, type: 'attack', rarity: 'common', hue: 36,
    text: 'Deal 7 damage. Apply 2 Vulnerable.', fx: { dmg: 7, vulnerable: 2 }, up: { dmg: 10, vulnerable: 3 } },
  ash_step: { name: 'Ash Step', cost: 0, type: 'skill', rarity: 'common', hue: 190,
    text: 'Gain 3 Block. Draw 1 card.', fx: { block: 3, draw: 1 }, up: { block: 5 } },
  coal_toss: { name: 'Coal Toss', cost: 1, type: 'attack', rarity: 'common', hue: 16,
    text: 'Deal 5 damage. Apply 3 Burn.', fx: { dmg: 5, burn: 3 }, up: { dmg: 7, burn: 5 } },
  mend_glass: { name: 'Mend the Glass', cost: 1, type: 'skill', rarity: 'common', hue: 130,
    text: 'Heal 4 HP. Exhaust.', fx: { heal: 4, exhaustSelf: true }, up: { heal: 7 } },
  spark_burst: { name: 'Spark Burst', cost: 0, type: 'attack', rarity: 'common', hue: 48,
    text: 'Deal 2 damage to ALL enemies.', fx: { dmg: 2, aoe: true }, up: { dmg: 4 } },

  // --- uncommon ---
  furnace_heart: { name: 'Furnace Heart', cost: 1, type: 'power', rarity: 'uncommon', hue: 12,
    text: 'Gain 2 Strength.', fx: { strength: 2 }, up: { strength: 3 } },
  tempered_skin: { name: 'Tempered Skin', cost: 1, type: 'power', rarity: 'uncommon', hue: 176,
    text: 'Gain 2 Dexterity. Block is stronger.', fx: { dexterity: 2 }, up: { dexterity: 3 } },
  bramble_coat: { name: 'Bramble Coat', cost: 1, type: 'power', rarity: 'uncommon', hue: 96,
    text: 'Gain 3 Thorns.', fx: { thorns: 3 }, up: { thorns: 5 } },
  riveted_plate: { name: 'Riveted Plate', cost: 2, type: 'power', rarity: 'uncommon', hue: 220,
    text: 'Gain 4 Plating: keep 4 Block each turn.', fx: { plating: 4 }, up: { plating: 6 } },
  wildfire: { name: 'Wildfire', cost: 2, type: 'attack', rarity: 'uncommon', hue: 4,
    text: 'Deal 8 damage to ALL. Apply 2 Burn to ALL.', fx: { dmg: 8, aoe: true, burn: 2 }, up: { dmg: 11, burn: 3 } },
  mirror_edge: { name: 'Mirror Edge', cost: 1, type: 'attack', rarity: 'uncommon', hue: 285,
    text: 'Deal damage equal to your Block.', fx: { blockAsDamage: true }, up: { dmg: 4 } },
  second_wind: { name: 'Second Wind', cost: 1, type: 'skill', rarity: 'uncommon', hue: 150,
    text: 'Gain 6 Block. Draw 2 cards.', fx: { block: 6, draw: 2 }, up: { block: 9 } },
  stoke: { name: 'Stoke', cost: 0, type: 'skill', rarity: 'uncommon', hue: 28,
    text: 'Gain 1 Energy. Draw 1 card. Exhaust.', fx: { energy: 1, draw: 1, exhaustSelf: true }, up: { draw: 2 } },
  pyre_blast: { name: 'Pyre Blast', cost: 2, type: 'attack', rarity: 'uncommon', hue: 0,
    text: 'Deal 10 damage. Double its Burn.', fx: { dmg: 10, doubleBurn: true }, up: { dmg: 14 } },
  glass_rain: { name: 'Glass Rain', cost: 2, type: 'attack', rarity: 'uncommon', hue: 205,
    text: 'Deal 3 damage 4 times.', fx: { dmg: 3, hits: 4 }, up: { dmg: 4 } },
  quiet_bell: { name: 'Quiet Bell', cost: 1, type: 'skill', rarity: 'uncommon', hue: 250,
    text: 'Apply 2 Weak and 2 Vulnerable to ALL.', fx: { weak: 2, vulnerable: 2, aoe: true }, up: { weak: 3, vulnerable: 3 } },
  ember_oath: { name: 'Ember Oath', cost: 0, type: 'skill', rarity: 'uncommon', hue: 40,
    text: 'Gain 2 Strength. Lose 3 HP. Exhaust.', fx: { strength: 2, selfHarm: 3, exhaustSelf: true }, up: { strength: 3 } },
  vaulted_door: { name: 'Vaulted Door', cost: 2, type: 'skill', rarity: 'uncommon', hue: 200,
    text: 'Gain 16 Block.', fx: { block: 16 }, up: { block: 22 } },

  // --- rare ---
  starfall: { name: 'Starfall', cost: 3, type: 'attack', rarity: 'rare', hue: 270,
    text: 'Deal 16 damage to ALL enemies.', fx: { dmg: 16, aoe: true }, up: { dmg: 22 } },
  heart_of_glass: { name: 'Heart of Glass', cost: 2, type: 'power', rarity: 'rare', hue: 320,
    text: 'Gain 3 Strength and 3 Dexterity.', fx: { strength: 3, dexterity: 3 }, up: { cost: 1 } },
  phoenix_draft: { name: 'Phoenix Draft', cost: 1, type: 'skill', rarity: 'rare', hue: 22,
    text: 'Heal 10 HP. Draw 2 cards. Exhaust.', fx: { heal: 10, draw: 2, exhaustSelf: true }, up: { heal: 14 } },
  executioner: { name: 'Executioner', cost: 2, type: 'attack', rarity: 'rare', hue: 355,
    text: 'Deal 12 damage. Double vs Vulnerable foes.', fx: { dmg: 12, doubleVsVuln: true }, up: { dmg: 16 } },
  endless_kiln: { name: 'Endless Kiln', cost: 2, type: 'power', rarity: 'rare', hue: 14,
    text: 'Gain 1 extra Energy every turn.', fx: { energyPerTurn: 1 }, up: { cost: 1 } },
  shatterpoint: { name: 'Shatterpoint', cost: 1, type: 'attack', rarity: 'rare', hue: 185,
    text: 'Deal 9 damage. Draw 2 cards.', fx: { dmg: 9, draw: 2 }, up: { dmg: 13 } },
  golden_hour: { name: 'Golden Hour', cost: 0, type: 'skill', rarity: 'rare', hue: 45,
    text: 'Gain 25 Gold. Draw 1 card. Exhaust.', fx: { gold: 25, draw: 1, exhaustSelf: true }, up: { gold: 40 } },
};

export const REWARD_POOL = Object.keys(CARDS).filter((id) => CARDS[id].rarity !== 'starter');
export const STARTER_DECK = [
  'shard_strike', 'shard_strike', 'shard_strike', 'shard_strike',
  'glass_guard', 'glass_guard', 'glass_guard', 'glass_guard',
  'ember_dart', 'ember_dart',
];

// Enemy move kinds: attack (dmg x hits), defend (block), buff (strength),
// debuff (weak/vulnerable on player), burn (burn on player), heal, summon.
export const ENEMIES = {
  cinder_imp: { name: 'Cinder Imp', hp: [16, 20], art: 'imp', hue: 18, tier: 1,
    moves: [{ kind: 'attack', dmg: 6 }, { kind: 'attack', dmg: 4, hits: 2 }, { kind: 'debuff', weak: 1 }] },
  ash_hound: { name: 'Ash Hound', hp: [18, 24], art: 'hound', hue: 28, tier: 1,
    moves: [{ kind: 'attack', dmg: 7 }, { kind: 'attack', dmg: 5 }, { kind: 'buff', strength: 2 }] },
  slag_sentry: { name: 'Slag Sentry', hp: [24, 30], art: 'sentry', hue: 210, tier: 1,
    moves: [{ kind: 'defend', block: 8 }, { kind: 'attack', dmg: 8 }, { kind: 'attack', dmg: 5, hits: 2 }] },
  glass_wraith: { name: 'Glass Wraith', hp: [20, 26], art: 'wraith', hue: 190, tier: 2,
    moves: [{ kind: 'attack', dmg: 9 }, { kind: 'debuff', vulnerable: 2 }, { kind: 'attack', dmg: 6, hits: 2 }] },
  kiln_brute: { name: 'Kiln Brute', hp: [34, 42], art: 'brute', hue: 10, tier: 2,
    moves: [{ kind: 'attack', dmg: 12 }, { kind: 'buff', strength: 3 }, { kind: 'attack', dmg: 7, hits: 2 }] },
  soot_priest: { name: 'Soot Priest', hp: [24, 30], art: 'priest', hue: 268, tier: 2,
    moves: [{ kind: 'burn', burn: 3 }, { kind: 'heal', heal: 8 }, { kind: 'attack', dmg: 8 }] },
  mirror_knight: { name: 'Mirror Knight', hp: [38, 46], art: 'knight', hue: 225, tier: 3,
    moves: [{ kind: 'defend', block: 12 }, { kind: 'attack', dmg: 13 }, { kind: 'attack', dmg: 6, hits: 3 }] },
  ember_saint: { name: 'Ember Saint', hp: [44, 52], art: 'saint', hue: 44, tier: 3,
    moves: [{ kind: 'burn', burn: 4 }, { kind: 'attack', dmg: 11 }, { kind: 'buff', strength: 2 }, { kind: 'heal', heal: 10 }] },
  // Elites
  furnace_golem: { name: 'Furnace Golem', hp: [68, 76], art: 'golem', hue: 16, tier: 9, elite: true,
    moves: [{ kind: 'attack', dmg: 14 }, { kind: 'defend', block: 14 }, { kind: 'attack', dmg: 8, hits: 2 }, { kind: 'buff', strength: 3 }] },
  bell_keeper: { name: 'The Bell Keeper', hp: [62, 70], art: 'keeper', hue: 255, tier: 9, elite: true,
    moves: [{ kind: 'debuff', weak: 2, vulnerable: 1 }, { kind: 'attack', dmg: 15 }, { kind: 'attack', dmg: 7, hits: 3 }] },
  // Boss
  ashen_sovereign: { name: 'The Ashen Sovereign', hp: [128, 128], art: 'sovereign', hue: 350, tier: 10, boss: true,
    moves: [{ kind: 'attack', dmg: 16 }, { kind: 'summon' }, { kind: 'attack', dmg: 9, hits: 2 },
      { kind: 'debuff', weak: 2, vulnerable: 2 }, { kind: 'buff', strength: 3 }, { kind: 'attack', dmg: 22 }] },
};

export const RELICS = {
  ember_charm: { name: 'Ember Charm', icon: '◆', hue: 24, text: 'Start each combat with 1 Strength.' },
  brass_lung: { name: 'Brass Lung', icon: '◎', hue: 42, text: '+1 Energy on the first turn of combat.' },
  glass_slipper: { name: 'Glass Slipper', icon: '◇', hue: 195, text: 'Draw 1 extra card on the first turn.' },
  soot_pouch: { name: 'Soot Pouch', icon: '●', hue: 262, text: 'Gain 60 Gold right now.' },
  rivet_heart: { name: 'Rivet Heart', icon: '♥', hue: 350, text: '+12 Max HP. Heal 12.' },
  kiln_coil: { name: 'Kiln Coil', icon: '✦', hue: 14, text: 'Burn deals +1 damage.' },
  mirror_shard: { name: 'Mirror Shard', icon: '✧', hue: 220, text: 'Start each combat with 8 Block.' },
  bell_tongue: { name: 'Bell Tongue', icon: '♪', hue: 48, text: 'Elites drop a second relic choice.' },
  ash_crown: { name: 'Ash Crown', icon: '♛', hue: 280, text: 'Card rewards offer 4 cards.' },
  thorn_ring: { name: 'Thorn Ring', icon: '✿', hue: 110, text: 'Start each combat with 2 Thorns.' },
};

export const PHIALS = {
  fire_phial: { name: 'Fire Phial', hue: 14, text: 'Deal 12 damage to an enemy.', kind: 'damage', amount: 12 },
  guard_phial: { name: 'Guard Phial', hue: 200, text: 'Gain 12 Block.', kind: 'block', amount: 12 },
  swift_phial: { name: 'Swift Phial', hue: 160, text: 'Gain 2 Energy. Draw 1 card.', kind: 'energy', amount: 2 },
  mending_phial: { name: 'Mending Phial', hue: 130, text: 'Heal 12 HP.', kind: 'heal', amount: 12 },
  fury_phial: { name: 'Fury Phial', hue: 348, text: 'Gain 2 Strength this combat.', kind: 'strength', amount: 2 },
};

export const EVENTS = [
  { id: 'shrine', title: 'The Cracked Shrine', art: 'shrine',
    body: 'A shrine of fused glass hums with trapped heat. An offering bowl waits, empty and patient.',
    choices: [
      { label: 'Offer 40 Gold — gain a relic', need: { gold: 40 }, fx: { gold: -40, relic: true } },
      { label: 'Pray — heal 14 HP', fx: { heal: 14 } },
      { label: 'Smash it — gain 70 Gold, lose 6 HP', fx: { gold: 70, harm: 6 } },
    ] },
  { id: 'fountain', title: 'Fountain of Cold Light', art: 'fountain',
    body: 'Pale light pools in a basalt basin. Your reflection looks older, and braver.',
    choices: [
      { label: 'Drink deep — +6 Max HP', fx: { maxHp: 6 } },
      { label: 'Wash a card clean — upgrade a random card', fx: { upgradeRandom: true } },
      { label: 'Fill a phial — gain a random phial', fx: { phial: true } },
    ] },
  { id: 'peddler', title: 'The Ash Peddler', art: 'peddler',
    body: '"Cards for coin, coin for cards. The spire provides," croaks a figure wrapped in grey silk.',
    choices: [
      { label: 'Trade 30 Gold for a rare card', need: { gold: 30 }, fx: { gold: -30, rareCard: true } },
      { label: 'Sell your blood — lose 8 HP, gain 90 Gold', fx: { harm: 8, gold: 90 } },
      { label: 'Walk away', fx: {} },
    ] },
  { id: 'forge', title: 'Abandoned Forge', art: 'forge',
    body: 'The bellows still breathe on their own. One good strike could temper anything you carry.',
    choices: [
      { label: 'Temper your deck — upgrade 2 random cards', fx: { upgradeRandom: 2 } },
      { label: 'Melt a card down — remove a random card', fx: { removeRandom: true } },
      { label: 'Rest by the warmth — heal 10 HP', fx: { heal: 10 } },
    ] },
  { id: 'choir', title: 'Choir of Embers', art: 'choir',
    body: 'Tiny flames sing in harmony from the rafters. They seem to be waiting for you to join in.',
    choices: [
      { label: 'Sing — gain a Power card', fx: { powerCard: true } },
      { label: 'Listen — heal 8 HP and gain 30 Gold', fx: { heal: 8, gold: 30 } },
      { label: 'Conduct — lose 5 HP, gain a relic', fx: { harm: 5, relic: true } },
    ] },
];

export const NODE_TYPES = {
  battle: { label: 'Battle', icon: '⚔', hue: 16 },
  elite: { label: 'Elite', icon: '☠', hue: 350 },
  rest: { label: 'Rest', icon: '♨', hue: 140 },
  shop: { label: 'Shop', icon: '⚖', hue: 45 },
  event: { label: 'Mystery', icon: '?', hue: 270 },
  boss: { label: 'The Sovereign', icon: '♛', hue: 0 },
};
