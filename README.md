[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/jawaddevisser-coder/makefun-micro-maze-game-20261212/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/jawaddevisser-coder/makefun-micro-maze-game-20261212/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# EMBERDEEP — The Crystal Mine Maze

Labirin tambang kristal prosedural: lentera hanya menerangi beberapa terowongan,
peta terisi seiring dijelajahi, dan pintu keluar terkunci di balik pintu bara.

A procedural crystal-mine maze. Your lantern shows only a few tunnels, the map
fills in as you explore, and the way out is locked behind an ember door.

## Cara main / How to play

1. **Find the brass key** — it always hides in a far dead end, so fetching it is
   a real detour through the fog.
2. **Unlock the ember door** — the only road to the EXIT portal; every other
   way into the exit cell is sealed rock.
3. **Reach the EXIT** before par time for a bonus. Crystal gems (+50) reward
   exploring dead ends; spike pits cost a heart and 150 points, and three
   hearts is all you get.

- **WASD / arrow keys** — move (hold to keep walking)
- **Click a tunnel** — walk there along mapped paths
- **On-screen D-pad** — touch / mouse movement
- **R** — restart the mine instantly · **M** — mute · **Enter** — start / next level

## Fitur / Features

- **Daily seed**: the same mine for everyone each day (`dailySeedLabel` +
  `levelSeed` in `game/src/rng.js`); a new mine tomorrow.
- **Deeper every level**: grid grows 23×15 → 39×23, more gems and spike pits,
  lantern radius shrinks, par time stretches (`levelSpec` in `game/src/maze.js`).
- **Fog of war + filling map**: explored tunnels stay dimly remembered on the
  field and on the HUD minimap, with explored percentage, key/door/exit marks.
- **Braided maze**: loops mean a wrong turn costs time, never a hard block;
  spike pits on the solution road can be looped around.
- **Timed and counted run**: live timer vs par, steps, gems, hearts, score,
  objective checklist, and a win screen with full score breakdown and stars.
- **Marked goals**: labelled KEY / EXIT beacons point through the fog, so the
  challenge is the route, not guessing where the goal lies.
- Original art drawn procedurally on canvas (rock walls with chisel cracks,
  lantern glow, miner, crystals), smooth cell-to-cell movement, particles,
  and a tiny WebAudio synth — no assets, no network, static files only.

## Menjalankan / Run it

```sh
node serve.ts            # play at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand in: game/ + screenshots/ + dossier.json
```

Screenshots are real renders of the game's own code:
`?shot=start|play|key|win&seed=1` (see `shots.json`).
