# ASHGLASS — Deck of the Ember Spire

[![make.fun bounty](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/davidfrancis-bit/makefun-roguelike-deckbuilder-entry/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)
[![reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261212-1600/davidfrancis-bit/makefun-roguelike-deckbuilder-entry/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600)

A complete, original roguelike deckbuilder that plays offline in a desktop
browser from static files — no build step, no libraries, no network requests,
no image or audio assets. Every creature, card and backdrop is drawn with
canvas paths at runtime; every sound is synthesized with WebAudio.

Built for the make.fun bounty
[Make the best roguelike deckbuilder game](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261212-1600).

![Elite combat: hand, energy orb, enemy intents](screenshots/1-cover.jpg)
![The branching room map](screenshots/2-map.jpg)
![Drafting a reward card](screenshots/3-reward.jpg)
![The Ashen Sovereign](screenshots/4-boss.jpg)

## How to play

Open `game/index.html` in desktop Chrome (or serve the folder with any static
server). You are the Emberwright, climbing fifteen floors of fused glass and
living ash to shatter the Ashen Sovereign.

- **The map** branches: battles, elites, rest sites, shops and mystery events.
  You choose the route; the route shapes your deck. The run always ends at
  the boss on floor 15.
- **Combat** is turn-based. Each turn you draw 5 cards and gain 3 Energy.
  Click a card, press `1`–`9`, or drag it onto an enemy. Targeted cards ask
  you to pick an enemy. `E` / Space ends the turn.
- **Intents** are telegraphed above every enemy — attack, block, buff,
  debuff, Burn, heal or summon — so every turn is a planning puzzle.
- **Statuses:** Strength, Dexterity, Weak (−25% attack), Vulnerable
  (+50% damage taken), Burn (ticks through Block), Thorns, Plating.
- **Building:** win battles to draft 1 of 3 cards (36-card pool, every card
  upgradeable), elites drop relics (10 to find), shops sell cards / relics /
  phials / card removal, rest sites heal or temper a card, and five mystery
  events offer risky bargains.
- **Keys:** `1`–`9` play card · `E` end turn · `D` deck view · `H` help ·
  `Esc` pause/cancel · `M` mute. Phials in the top bar are clickable.
- **Seeds:** every run is deterministic. Type digits on the title screen to
  replay a specific spire.

## Features

- Branching 15-floor room map with guaranteed connectivity and pacing rules
  (gentle start, rest before the boss, elites once your deck can handle them)
- 36 original cards (Attack / Skill / Power, three rarities, all upgradeable),
  11 enemy kinds including 2 elites and a summoning boss
- Draw / discard / exhaust piles with counts, deck viewer, energy orb,
  block, buffs/debuffs, relics, phials, gold, card removal
- Canvas-painted art: layered spire backdrop, drifting ash, a lantern-staff
  hero, a full bestiary, trading-card faces with type motifs
- Particles, floating damage numbers, screen shake, banners, synthesized SFX
- Pure, DOM-free rules engine (`game/src/logic.js`) with a `node:test` suite
  including full simulated runs; deterministic screenshot staging via
  `?shot=cover|map|reward|boss|title&seed=N`

## Layout

```
main.ts                  hand-in program: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts   make.fun library, copied from the kit unchanged
game/index.html          entry page (offline, desktop Chrome)
game/src/main.js         screens, input, animation, screenshot staging
game/src/logic.js        pure rules engine (map, combat, economy) — unit-tested
game/src/data.js         cards, enemies, relics, phials, events
game/src/art.js          all canvas art: backdrop, hero, bestiary, card faces
game/src/audio.js        synthesized WebAudio sound effects
game/src/rng.js          seeded RNG (mulberry32)
screenshots/             4 real renders (1280×800 JPEG)
shots.json               screenshot staging manifest
tools/screenshot.mjs     regenerates screenshots with headless Chrome
tests/logic.test.mjs     node --test suite for the rules engine
```

Run the tests with `node --test 'tests/*.test.mjs'`, regenerate screenshots with
`node tools/screenshot.mjs`, and produce the hand-in bundle with
`MAKEFUN_OUTPUT_DIR=out node main.ts`.

## License

MIT — see [LICENSE](LICENSE).
