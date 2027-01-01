# Stormbreak Speedway

A three-lap kart race above the clouds, reached through the storm gate in its own arena on the north-eastern headland. This file explains how the course is put together, so it can be changed without breaking it.

## The lap

One lap is about 4.6 km, takes 90 to 110 seconds and has more than 80 m between its lowest and highest points. Distances below are metres from the start line along the main road.

| Section | From | What happens |
| --- | --- | --- |
| Skyport Station | 0 | Grandstands, start gantry, boost pads |
| Cloudbreaker Cliffs | 340 | Four hairpins and four linking bends up a cliff, with open edges |
| Forgotten Temple | 1,264 | Tight court, a chasm with moving slabs, then a climbing spiral |
| Lightning Bridge | 1,910 | Suspension bridge with a 47 m break to jump |
| Gravity Falls | 2,328 | A banked helix around a waterfall, then two fast hairpins |
| Thunder Tunnel | 3,440 | Neon spiral, a full corkscrew, then a launch back to the Skyport |

### Shortcuts

| Name | Leaves at | What it asks for |
| --- | --- | --- |
| Cloud Leap | 760 | Go straight on where the road turns back, with enough speed to reach the next island |
| Temple Passage | 1,281 | Break through the cracked wall. Speed breaks it cleanly. It stands open on lap three |
| Cascade Line | 2,677 | The narrow inside line, behind the water |
| Storm Rider | 3,169 | Opens on lap two, when the wind can carry a kart over both hairpins |

## The storm

| | Lap 1 | Lap 2 | Lap 3 |
| --- | --- | --- | --- |
| Sky | Sunset | Dark, light rain | Full storm |
| Wind | None | Gusts | Stronger gusts |
| Lightning | Far away | Strikes the road | Strikes more often |
| Temple | Still | Slabs slide, stone rams drop | Slabs slide further |
| Road | Whole | Whole | Four pieces fall away |

Every hazard is announced first. A lightning strike marks its spot 1.4 seconds ahead. A ram shakes before it drops. Wind is signalled 1.5 seconds before it blows. Weak road starts to crack 190 m before the kart gets there.

Only one side of the road ever collapses, and the temple ledge never moves, so there is always a way through. The tests check this metre by metre with every weak piece gone.

## Rules that keep it fair

- Fourteen gates sit along the main road. A lap counts only when all of them were passed in order.
- Falling costs about a second. The kart returns to the last safe piece of road.
- The simulation runs in fixed steps of 1/60 second and never uses random numbers or the clock. A race is just its recorded inputs, so the server can drive it again and time it itself.
- Rivals use the same kart and the same buttons as the player. They ease off when far ahead and push when far behind. They can bump other rivals but never move the player's kart, which keeps every recorded run repeatable.

## Files

All in `src/world/raceway/`.

| File | Job |
| --- | --- |
| `track.js` | The roads, gates, pads, crystals and hazards, as data |
| `sim.js` | Driving, hazards, laps, recording and replay |
| `rivals.js` | The eleven drivers |
| `land.js`, `road.js`, `places.js`, `kit.js` | Islands, road surface and the six places |
| `sky.js`, `air.js`, `world.js` | Sky, light, weather and everything that moves |
| `karts.js`, `effects.js`, `rig.js`, `post.js` | Karts, particles, camera and final picture |
| `hud.js`, `audio.js`, `board.js`, `index.js` | Screens, sound, leaderboard and the race itself |
| `portal.js` | The gate on the island, with its live view into the course |
| `grounds.js` | The arena around the gate: floor, stands, storm, and the list of everything solid |
| `bots.js` | The bots in every stand, dressed like the twelve racers |
| `poster.js` | The course map and the times on the arena's two boards |

`track.js`, `sim.js` and `rivals.js` do not use Three.js, so they also run in the tests and on the server.

The leaderboard's server side is in `worker/`: `board.js` has the rules, `api.js` answers `/api/race`, `names.js` filters names and `index.js` runs them on Cloudflare. `scripts/localBoard.mjs` runs the same rules in development and in the tests.

If you change the course or the physics, change `COURSE` in `track.js`. Old runs will no longer replay to the same time. The leaderboard starts fresh as well.

## Drawing speed

The course is built once, behind the loading screen, the first time someone enters. It stays in memory for the rest of the visit. The race draws through its own pipeline and gives the renderer back to the island when it closes.

A frame has around 200 draw calls and 0.8 to 1.3 million triangles including shadows. If frames run slow for more than a second, the race lowers its resolution, then its shadows. Phones start one step lower.

## Online races later

Opponents are ordinary racers advanced by one input per tick. An online opponent would be the same object fed by inputs from a server instead of `pilot()`. That is not built yet.
