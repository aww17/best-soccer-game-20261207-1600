[![Make the best soccer game](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/aww17/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/c/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/aww17/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/c/best-soccer-game-20261207-1600)

# Desert Falcons vs Nile Strikers

An original, top-down 2D soccer game for the browser. The **Desert Falcons** (amber/gold) take on
the **Nile Strikers** (teal/blue) on a marked pitch, with a ball that trails at speed, AI teammates
who make runs and AI opponents who press, tackle and shoot, sprinting that costs stamina, and a
crowd that roars when the ball crosses the line.

The match is **3 minutes** on the clock, or **first to 3 goals**, whichever comes first. Then a
full-time screen shows the final score, the winner, possession and shots, with a restart option.

It is plain static files under `game/` (ES modules, no build step, no library) and runs offline: it
loads nothing over the network, uses no `eval`, no `new Function`, no service worker and no cookies.
All art is drawn on a canvas and all sound is synthesized with the Web Audio API.

## How to play

| Control | Action |
| --- | --- |
| **WASD** / **Arrow keys** | Move your player |
| **Mouse** | Aim the pass and the shot |
| **J** / **left-click** | Pass (to the best-placed teammate, or toward the mouse) |
| **K** / **right-click** | Shoot — the ball rises toward goal and dips in |
| **Shift** | Sprint (drains stamina, recovers when you ease off) |
| **Tab** / **Q** | Switch control to the teammate nearest the ball |
| **P** / **Esc** | Pause / resume |
| **R** | Restart the match |

Tip: shape a move — pass into space, sprint to get on the shoulder of the last defender, and shoot
when you are near the penalty spot. The ball travels with real speed and lift, and it bounces off
the posts.

## Run it

You need Node.js 22.18 or later.

```sh
node serve.ts
```

Then open <http://localhost:8080> in a desktop browser. To serve on another port:
`node serve.ts --port 8081`.

## Screenshot scenes

The URL query `?shot=start|play|end&seed=N` stages a deterministic scene through the game's own
rules, so the same URL always shows the same frame (used to take `screenshots/`):

- `?shot=start&seed=1` — kickoff formation
- `?shot=play&seed=1` — live mid-match action
- `?shot=end&seed=1` — the full-time screen

Regenerate the screenshots with:

```sh
node shots.mjs
```

## Handing it in

`main.ts` copies `game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`/output/dossier.json` with the vendored make.fun library:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

```
game/index.html        the page
game/style.css         page styling
game/src/main.js       boot and the fixed-step game loop
game/src/sim.js        one simulation step, shared by play and the screenshot scenes
game/src/config.js     pitch dimensions, kits, formation and tuning
game/src/pitch.js      the pitch and its markings
game/src/players.js    squads, kits, movement, stamina, tackling
game/src/ball.js       ball physics, lift, bounces, goal and touchline detection
game/src/ai.js         teammate runs, opponent pressing, passing and shooting decisions
game/src/input.js      keyboard and mouse
game/src/match.js      clock, score, phases, kickoffs and restarts, full time
game/src/crowd.js      the crowd, its goal reaction and confetti
game/src/sound.js      synthesized kicks, whistle and crowd (Web Audio)
game/src/hud.js        scoreboard, clock, start, pause, goal and full-time screens
game/src/scene.js      deterministic screenshot scenes
game/src/render-players.js  drawing players and the ball
game/src/math.js       small math helpers and the seeded random
```

## License

MIT — see [LICENSE](LICENSE).
