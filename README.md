# Hi everyone — I made a cool website!

**Tatsat's Resume** is a playable 3D island portfolio. Drive, fly, wander into halls, visit Sam the postmaster, open my projects, and mess with the vehicles.

Built with Three.js, Vite, a lot of AI help, and too many late nights.

**Live:** hosted on **Cloudflare Workers** (custom domain connected from Squarespace).  
**Play locally:** `npm install` → `npm run dev`

<p align="center">
  <img src="screenshots/island-day.jpg" width="100%" alt="The kart at the central crossroads, with the FRAMEWORK letters and the Celestial Post Office behind" />
</p>

<p align="center">
  <img src="screenshots/atlas.jpg" width="49%" alt="The Lumen Isle atlas with its four numbered destinations" />
  <img src="screenshots/post-office.jpg" width="49%" alt="Sam the postmaster above five mailboxes in the Celestial Post Office" />
  <br />
  <sub><b>The Lumen Isle atlas</b> · press M &nbsp;|&nbsp; <b>Celestial Post Office</b> · Sam and the contact mailboxes</sub>
</p>
<p align="center">
  <img src="screenshots/observatory.jpg" width="49%" alt="The brass orrery and project statues inside the Temple of Tribulations" />
  <img src="screenshots/arcade.jpg" width="49%" alt="Four playable cabinets in the Market Row Arcade above a Tokyo skyline" />
  <br />
  <sub><b>The Ancient Observatory</b> · project statues around the orrery &nbsp;|&nbsp; <b>Market Row Arcade</b> · four playable cabinets</sub>
</p>
<p align="center">
  <img src="screenshots/godstorm-atlas.jpg" width="49%" alt="Zeus on his cloud facing the Titan Atlas in the Gilded Heights" />
  <img src="screenshots/godstorm-cloud.jpg" width="49%" alt="The UFO approaching the storm cloud above the western falls" />
  <br />
  <sub><b>Godstorm</b> · Zeus vs. Atlas in the Gilded Heights &nbsp;|&nbsp; <b>The storm gate</b> · fly the UFO into the cloud</sub>
</p>
<p align="center">
  <img src="screenshots/waterfalls.jpg" width="49%" alt="The UFO hovering beside the two-tier western waterfalls" />
  <img src="screenshots/lotus-garden-dusk.jpg" width="49%" alt="The kart beside the Lotus Garden lagoon and bridge at dusk" />
  <br />
  <sub><b>Western falls</b> · UFO flight &nbsp;|&nbsp; <b>Lotus Garden</b> · at dusk</sub>
</p>
<p align="center">
  <img src="screenshots/island-night.jpg" width="49%" alt="The kart with headlights on near the village at night" />
  <img src="screenshots/temple-dawn.jpg" width="49%" alt="The kart arriving at the Temple of Tribulations at dawn" />
  <br />
  <sub><b>Night drive</b> · press T to skip the time of day &nbsp;|&nbsp; <b>Temple of Tribulations</b> · at dawn</sub>
</p>

<p align="center">
  <img src="screenshots/race-start.jpg" width="49%" alt="Twelve karts on the starting grid at Skyport Station at sunset" />
  <img src="screenshots/race-storm.jpg" width="49%" alt="Racing over Lightning Bridge in a thunderstorm on the final lap" />
  <br />
  <sub><b>Stormbreak Speedway</b> · twelve karts, three laps &nbsp;|&nbsp; <b>Lightning Bridge</b> · on the final lap</sub>
</p>

---

## What's in the world

### The Lumen Isle

The island spans a 700 × 700 world. Open the live atlas with **M**, tap the minimap or start at `/?lumen`. Choose a landmark to travel there. **M** or **Esc** closes the atlas in place.

- The central village surrounds the Celestial Post Office. The mountain pass climbs to the Temple in the northwest, with a branch to the western falls.
- Cross the river to reach the Northern Fields and Lotus Garden. The field road ends at the race arena on the north-eastern headland. Follow the southern road to Market Row, the harbour and the lighthouse.
- The atlas and driving surface share the same terrain. Edit shoreline loops, graded road knots and destinations in `src/world/layout.js`. North is negative Z. Run `node --test tests/lumen.test.mjs` to check the approaches.
- Giant knockable letters that spell **FRAMEWORK** near spawn
- Colored landmarks on the minimap so you always know where you are
- Speed chip, arrival toasts, dialogue prompts, and an Island Menu with controls + music

### Checkpoints
| Key | Place | What happens |
|-----|--------|--------------|
| `1` | **Celestial Post Office** | Press **E** to visit Sam, explore the mail hall and send me a postcard. |
| `2` | **Temple of Tribulations** | Enter the Research Sanctuary. Walk the hall and open project statues. |
| `3` | **Market Row** | Enter the retro arcade. Play cabinets, chase high scores. |
| `4` | **Lotus Garden** | Scenic lagoon, bridge, and lanterns — pure vibes. |
| `5` | **Stormbreak Speedway** | Drive through the storm gate on the north-eastern headland to race above the clouds. |
| `0` | **Home** | Warp back to spawn. |

### Vehicles (`V` to cycle)
- **Kart** — the main ride. Boost with Shift, jump with Space, respawn with `R`.
- **UFO** — fly freely with an unobstructed view, automatic hover, sonic boost and a tractor beam.

### Mobile
On touch devices, use the left joystick to drive. Double-tap it to switch to the UFO. Tap the scene during flight to open the menu and switch back.

### Temple of Tribulations · The Ancient Observatory

Press **2** on the island, then **E** to enter. Add `?temple` to the site URL to start inside with music off. You can enable music from the menu.

- **Walk** with WASD or the touch stick. Drag to orbit the camera. Moving skips the arrival shot.
- **Align the planets** with E near the brass orrery or click the instrument. Use the overhead links to open projects directly. Moving or dragging returns you to the floor. Press E at the orrery again to resume orbital motion.
- **Light a constellation** by approaching its exhibit or opening its project. Visit all five to lift the eclipse. Discoveries last until you reload the page.
- **Leave** with Esc or the Leave button. With reduced motion enabled, the camera skips the entrance and the machinery stays still between interactions.

The rotunda and instruments are generated in Three.js. The five project statues and island exterior still use the original GLBs. Run `node --test tests/temple.test.mjs` after `npm ci` to check the walk, camera, alignment and eclipse.

Project statues inside:
- PJM Electricity · AI Power Demand
- Stock Market & Startup Success
- Pokémon Reinforcement Learning Model
- Flo the Autonomous Helper Robot
- DDC Taxi Driver · Bellman Equation

### Market Row Arcade
Press **3** on the island and **E** at the entrance, or append `?arcade` to the site URL to visit directly. A short camera move introduces four cabinets above the Tokyo skyline. Move or tap to skip it. Reduced motion also skips the reveal and pauses the displays and train.

| Cabinet | Game | Vibe |
|---------|------|------|
| Astro | **ASTRO BLASTER** | Space invaders — move + shoot |
| Brick | **BRICK SMASH** | Breakout paddle |
| Racer | **TURBO DRIFT** | Lane racer + nitro |
| Hopper | **PIXEL HOPPER** | Runner with double jump + gems |

Walk with **WASD**, drag to look around, and click or tap a cabinet. **E** plays the nearest game or opens the game list from the aisle. Use the arrow keys and Enter in the list. Space starts or retries a game. Touch controls appear on small screens. Esc closes the current game or list. Press Esc again to return to the island, or walk to the exit doors and press E.

Personal bests are saved in the browser and appear on the rear wall, in the list and on each machine. The interior uses procedural Three.js geometry, live game previews and a low-resolution floor reflection. The island pavilion still uses the existing GLB.

### Stormbreak Speedway

Press **5** on the island and drive through the gate, or append `?race` to the site URL to start there. You race eleven rivals over three laps. The storm gets worse each lap, and on the last one parts of the road fall away.

- Drive with **W**, **A**, **S** and **D** or the arrow keys. The kart moves off by itself until you first press **W**.
- Hold **Space** through a bend to drift. Let go for a boost: the longer the drift, the bigger it is. Tap **Space** in the air for a trick.
- Crystals fill the boost bar. Hold **E** or **Shift** to spend it. **Esc** pauses, and **R** restarts from there.
- On touch, steer with your left thumb and use the Drift and Boost buttons.
- Your best run on this device races you as a ghost. **Copy challenge link** puts your run in the URL, so whoever opens it races your ghost with no server involved.

The course is described in [docs/stormbreak-speedway.md](docs/stormbreak-speedway.md). Run `node --test tests/raceway.test.mjs` to check that every lap can be finished.

#### Leaderboard

Finish a race, type a name and press **Post time**. Everyone gets one row, with their best time. The menu and the results show the fastest races and your own place, and so does the board beside the gate on the island. Names and times are public. There are no accounts, so two people can use the same name.

- **Times are worked out on the server.** The browser sends the recorded driving, and the server drives the race again to time it. A made-up time can't be posted. A program that plays well can't be told from a person.
- **What is stored:** the name, the time, the recorded driving and when it was posted. Your row belongs to a random id kept in your browser, and only a fingerprint of that id is stored. Clear the browser's data and you start a new row.
- **Refused:** rude names, someone else's exact race, and more than six posts a minute from one address or sixty from everybody.
- **A new course starts a new board,** because the board is named after `COURSE` in `track.js`.

It runs on Cloudflare as a [Durable Object](https://developers.cloudflare.com/durable-objects/), set up by `wrangler.jsonc`, with nothing to create by hand. Merging to `main` puts it live. Every other branch gets a test site with its own empty board. If the board can't be reached, the race still works and shows the best time on your device.

**To remove an entry,** open **Durable Objects** in the Cloudflare dashboard and pick the namespace ending in `RaceBoard` (the one with a branch name in it is that branch's test board). Select **Data Studio**, enter the name `stormbreak-3`, and run one of these:

```sql
-- Take it off, but let them post again
DELETE FROM racers WHERE name = 'Some name';

-- Take it off and stop that browser from posting again
UPDATE racers SET hidden = 1 WHERE name = 'Some name';
```

Two people can share a name, so look first with `SELECT player, name, time FROM racers WHERE name = 'Some name'` and use `player` if there is more than one.

`npm run dev` keeps a local board in `node_modules/.race-board.sqlite`. Run `node --test tests/board.test.mjs` to check the rules.

#### Adding online races later

Every opponent is the same kart object, advanced by one input per tick. A live opponent would get those inputs over a WebSocket through another Durable Object, instead of from `pilot()`. Online play is not built yet.

### Godstorm

<details>
<summary>Hidden encounter and controls</summary>

Switch to the UFO with **V**, rise with **Space** and fly west from the central village to the dark cloud with a lightning emblem above the falls. The `?godstorm` link starts the UFO at the right altitude, facing the cloud. Use `?godstorm=fight` to go straight to the opening cinematic. Use `?godstorm=falls` to start at the base of the western waterfalls or `?godstorm=lake` to fly over their source. Visit `?godstorm=north` to see the second lake northeast of the village. The waterfall and river shaders adapt WaterFloor and WaterSparkles from [Stylized Components](https://github.com/cortiz2894/stylized-components) under the [MIT license](public/licenses/stylized-components.txt).

The cloud takes Zeus through three dimensions. Fight Atlas in the Gilded Heights, Rime on the Aurora Shelf, then Cinder in the Ember Caldera. Atlas waits for your first move. Press **Enter** to skip cinematics and realm transitions. Reduced motion skips them automatically.

| Move | Keyboard and mouse | Touch |
|---|---|---|
| Fly around the Titan, up and down | **WASD** or arrows | Directional pad |
| Throw lightning | Hold click or **Space**, aim with the mouse | Hold and drag on the scene |
| Dash | **E**, **Shift** or right click | **Dash** |
| Dive | **F** | **Dive** |
| Stormcall | **Q** or **U** | **Stormcall** |

- **Break them open.** Every hit does damage and fills the stagger bar. When it is full the Titan reels, its attacks are cancelled and the core opens for 4.8 seconds. Aim at the glowing core, and dive into it for the biggest single hit.
- **Dodge.** Danger zones are painted in the air around the Titan. They follow you, then lock, then land. Fly out of them, or dash straight through: nothing can hurt you for the first third of a second. Dash in the last 0.3 seconds for a perfect dodge, which slows time, overcharges your bolts and is ready again almost at once.
- **Keep changing direction.** Some attacks are aimed at where you are heading. Turn back and they miss.
- **Hit things back.** Shoot Atlas's boulders in flight to send them home. Shoot Rime's wisps and Cinder's embers out of the air.
- **Get inside the ring** for Absolute Zero and Supernova. The prompt points the way.
- At half health each Titan roars, and its attacks become faster and overlap.
- You have five hearts and win back two after each of the first two Titans. Atlas also frees Pip, a tiny storm cloud who charges Stormcall as you fight. After Rime, Stormcall restores a heart too.
- A defeat restarts the same Titan, not the whole run. The clock keeps going, and Olympus lends you an extra heart and stronger bolts.
- The result screen ranks the run from C to S. Defeating Cinder crowns Pip, who then follows the UFO on the island. The fastest victory and companion unlock are saved on this device when storage is available.

**P** pauses or resumes, **R** retries after a result and **Esc** returns to the UFO. The fight has its own music, voices, effects and result pictures, made with [Higgsfield](https://higgsfield.ai). They download only once you enter, and the island's music pauses until you leave. If the island is muted the fight starts muted too, with its own sound button. The `?godstorm=fight` link starts with sound on after your first press.

Attacks and their timing are data in `src/world/godstorm/patterns.js`, and the rules are in `battle.js`. Each Titan's shape is in `bodies.js`, and `titans.js` animates them. Run `node --test tests/godstorm.test.mjs` to check that every attack can be dodged and that simulated beginners and experts both finish.

</details>

### Music player
Island playlist loops from the menu (Epidemic Sound tracks):

1. Balderdash — Martin Klem
2. Solitude — DonVayei
3. Tiny Pockets — The Fly Guy Five

Controls: ▶ / ⏸ · ⏹ · ↻ · ⏭ — centered in the Island Menu. Music starts when you hit **Start the engine**.

### Celestial Post Office

Use checkpoint **1**, then **E**, or open `/?postoffice`. Walk with **WASD** or the touch stick. Drag to look around. Tap Sam to say hello. Select a mailbox, use **E** nearby, or choose a shortcut at the bottom. **Esc** closes a postcard, then returns you to the island.

- [LinkedIn](https://www.linkedin.com/in/tatsat-upadhyay)
- [Instagram](https://www.instagram.com/pplcallmetat/)
- [GitHub](https://github.com/Tatsat454)
- [The Next Framework (blog)](https://thenextframework.blog/)
- [Email](mailto:tat.upadhyay@gmail.com)

#### Direct delivery

The site's Worker sends the postcards with [Cloudflare Email Service](https://developers.cloudflare.com/email-service/) (`worker/contact.js`). It needs no key, and sending to your own verified address is free. Until it is set up, the form offers the visitor's email app and a copy button instead.

1. In the Cloudflare dashboard, open **Compute > Email Service > Email Routing**, add the portfolio address as a [destination address](https://developers.cloudflare.com/email-service/configuration/destination-addresses/), and press the link in the email Cloudflare sends to it.
2. In **Compute > Email Service > Email Sending**, select **Onboard Domain** and choose a [subdomain](https://developers.cloudflare.com/email-service/configuration/subdomains/) such as `post.` in front of the site's domain. Cloudflare adds the DNS records it needs there and leaves the main domain's own mail alone.
3. In `wrangler.jsonc`, set `CONTACT_FROM` to an address on that subdomain, such as `sam@` in front of it. The one under `previews` is for test sites, the other for the live site. Push.
4. A GET to `/api/contact` now returns `{"ready":true}`. This confirms the settings only, so send yourself a real postcard too.

Mail goes only to the portfolio address. The visitor's email is the reply address. One visitor can send about three postcards a minute, and everybody together about ten. If sending fails, the draft stays on screen and can be copied or opened in a mail app. Run `node --test tests/*.test.mjs` for offline tests.

---

## Controls

### Everywhere
| Input | Action |
|-------|--------|
| Enter / Start | Begin the island + music |
| `V` | Cycle Kart → UFO |
| `C` | Kart chase camera |
| `T` / Day chip | Skip day / night phase |
| `E` / Click | Talk, enter halls, open links |
| `Esc` | Close menu / leave hall / leave cabinet |
| `1`–`5` / `0` | Travel to areas / home |

### Land (Kart)
| Input | Action |
|-------|--------|
| `W` `A` `S` `D` | Drive |
| Shift | Boost |
| Space | Jump |
| `R` | Respawn |
| Mouse drag | Orbit camera |
| Touch stick / buttons | Mobile drive (phone / tablet) |

### Air (UFO)
| Input | Action |
|-------|--------|
| Drag | Look around |
| `W` / `S` | Move forward / backward along the camera heading |
| `A` / `D` | Strafe left / right |
| Space / Shift | Ascend / descend |
| Release movement keys | Hover in place |
| `F` | Sonic boost with a 2.4-second recharge |
| `L` | Toggle the tractor beam. Hover 5–12 m above a FRAMEWORK letter to lift it. Switch off to return it home. |
| `E` | Interact |
| `V` | Return to kart |
| Click, tap or Esc | Open the island menu |

On touchscreens, drag on the left to move, in the middle to look, or at the right edge to change altitude. Lift your finger to hover. Tap the scene for Boost, Beam, Interact and Kart.

### Halls
WASD walk · Shift sprint · Space jump · Esc leave

---

## Dev diary

A rough log of how this island grew. Dates follow the git timeline.

### Act 0 — Publish the playground
Shipped the first playable island on Netlify: terrain, kart, day cycle, and the “just drive around” loop. The goal was simple — a resume you can *play*, not scroll.

### Act 1 — Camera wars & UFO
Kart camera got click-drag orbit so looking around felt intentional. Then the **UFO** landed: mouse look, aerial physics, sonic boom, loops — a whole second control language on the same island.

### Act 2 — Voice & identity
Rewrote the intro as **Tatsat's Resume · Life · Inspos**. Credits moved off the splash so the first screen was brand-first. Added README screenshots and a public roadmap (music, Zeus cloud, portal, minigames, polish).

### Act 3 — Temple of Tribulations
Built the first real interior. Drive to the golden landmark, step into the **Research Sanctuary** as a walking human, and browse research statues with their own lighting. Outside, **Lotus Garden** got a lagoon and lantern pass so the island had a quiet corner, not only destinations.

### Act 4 — Market Row Arcade
The island pavilion now leads to a Tokyo night arcade with four playable games, a passing train, an elevated city view and a personal best board.

### Act 5 — Soundtrack + menu + mobile
- Built an **Island Menu** with Land/Air controls, How to Play, and a music bar
- Shipped the **playlist** with ▶⏸⏹↻⏭ symbols, centered UI
- Added **mobile touch controls** (joystick + drive buttons)
- Connected a **custom domain**: Squarespace registration → Cloudflare nameservers → Cloudflare Pages hosting

Music and minigames graduated from “coming soon” to “in the world.”

---

## Coming soon

### Space portal
Cross into a vibey universe that reacts to the music — part flight, part visualizer.

### Arcade expansion
Turn claw machines / air hockey into real games. More cabinets, more chaos.

### Polish pass
Upgrade older assets, tighten collisions, and keep the island feeling handmade.

---

## Stack

- **Three.js** + Vite
- Vanilla ES modules (`src/main.js`, `src/world/*`)
- GLB / FBX props under `public/`
- Deploy: **Cloudflare Workers** (`npm run build` → `dist`)
- Playlist files live in `public/music/`

```bash
npm install
npm run dev      # local
npm run build    # production → dist/
```

---

## Credits

- Waterfall and river shaders adapted from [Stylized Components](https://github.com/cortiz2894/stylized-components) (MIT) — see `public/licenses/stylized-components.txt`
- Music via Epidemic Sound (see `public/music/`)
- Almost every asset shaped with AI help — then wired, tuned, and broken until it felt right

Made by [Tatsat](https://github.com/Tatsat454). Have fun, find the bugs, say hi.
