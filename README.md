# Embergrid

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Cenzer0/tactics-game-2026/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Cenzer0/tactics-game-2026/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Ashfall tactics.** A complete turn-based tactics game in the browser: four heroes —
Bram the Vanguard, Sella the Ranger, Ivo the Ember Adept and Mira the Mender — fight
the Ashen host across three hand-built battlefields, from the Ashen Ford through the
Sunken Chapel to the Ember Warden's throne. Every unit acts in initiative order with
2 action points; terrain, cover, flanking and line of sight decide every shot, and
the forecast names each modifier before you commit.

![Embergrid — Sella lines up a shot from high ground](screenshots/1-cover.jpg)

## The campaign

- **Initiative turn order** — heroes and foes interleaved by Speed, always visible
  in the bar above the board; 2 AP per activation (move, strike, ability, overwatch, guard).
- **4 hero classes, 5 foe kinds** — shield-stun Vanguard, piercing Ranger, 3×3
  Cinder Blast Adept (friendly fire!), healing Mender; against Ash Husks, poison
  Tar Spitters, back-line-diving Skitters, a mending Gloam Acolyte, and the Ember
  Warden, who summons skitters from the ash.
- **Terrain that changes the plan** — cinder pines give −25% cover, high ground
  grants +15% to hit / +1 damage / +1 range, ruined walls block movement and sight,
  tar marsh slows, ember vents burn, wayshrines heal. Flanking adds +15%.
- **Honest forecasts** — hover any target to see hit %, damage, crit and *why*;
  the battle log explains every miss ("miss at 60% — guarding −15%, cover −25%").
- **Overwatch & guard** — reaction shots interrupt enemy movement; guarding trades
  your activation for −15% to be hit and +2 armor. Press **T** for the threat overlay.
- **Three battlefields that end** — clear each map, choose 1 of 3 boons between
  them (plating, boots, whetstone, focus, ward), and slay the Warden to win.
- **Enemy AI** that routes around walls, seeks cover and high ground, mends its
  wounded, poisons, stuns and dives your back line.
- **Synthesized sound** — Web Audio swings, bows, blasts and bells; no audio files.
- **Seeded battles** — `?seed=anything` rebuilds the same campaign rolls.

![Cinder Blast preview](screenshots/2-blast.jpg)

## How to play

Serve the folder and open the game (no build step, no network, no dependencies):

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` through any static file server.

| Input | Action |
|---|---|
| Click a blue tile | Move there (the number is the terrain cost; the dotted line is your path) |
| Click a bracketed foe | Strike it — hover first for the damage forecast |
| `1` / `2` | Attack mode / ability mode (stun, pierce, blast, mend) |
| `3` / `4` | Overwatch (reaction shot) / Guard |
| `Space` | End activation — next in turn order |
| `Tab` | Inspect the next hero |
| Arrows / WASD + `Enter` | Move the keyboard cursor, confirm a tile |
| `T` / `H` / `M` / `R` | Threat overlay / help / sound / restart campaign |

## Structure

Plain static files under `game/` — ES modules, one job each, zero libraries:

- `game/src/data.js` — unit classes, terrain rules, the three battlefields, boons
- `game/src/board.js` — Dijkstra movement with terrain costs, line of sight, flanking, AI distance fields
- `game/src/engine.js` — initiative rounds, forecasts, abilities, overwatch reactions, enemy AI
- `game/src/art.js` — original canvas-painted terrain and unit silhouettes
- `game/src/render.js` — board overlays (move/attack/blast/threat), HUD, forecast panel, log
- `game/src/input.js` — mouse tiles and keyboard commands
- `game/src/audio.js` — Web Audio synthesis, no audio files
- `game/src/rng.js` — seeded mulberry32 randomness
- `game/src/main.js` — turn flow, overlays (title/boons/victory), `?shot=` screenshot staging

`main.ts` hands the game in: it copies `game/` and `screenshots/` to `/output` and
writes the dossier with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).

---

Built for the [best turn-based tactics game bounty](https://make.fun/competitions/best-turn-based-tactics-game-20261213-1600?ref=7gqwf76w) on make.fun.
<sub>Entered on [make.fun](https://make.fun/?ref=7gqwf76w&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
