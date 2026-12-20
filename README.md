# F.U.N. Runner — arcade prototype v0.3

Fast Underground Network Runner

An original, dependency-free browser game inspired by the 1989 polygon arcade racer. This iteration is a playable vertical slice / six-course campaign and deterministic endless mode, not a finished commercial remake.

## Play
Open `index.html` in a desktop browser, or serve this directory with `python -m http.server 8000` and open `http://localhost:8000`. No external assets or packages are required. The standalone HTML contains the entire game.

- Arrow keys or A/D: steer. Forward acceleration is automatic.
- Gamepad: left stick or d-pad steers (the stick is analog), A fires and confirms, X fires a shockwave, B goes back, Start pauses. The pad is ignored while the window is not in front.
- Space or Z / left mouse button: fire.
- X or Shift / right mouse button: use a shockwave.
- Enter / arrow keys or click: menus and service selections.
- P or Esc: pause/resume; M: mute.
- Optional mouse steering in Options. Move pointer left/right of screen center.
- Keys, mouse and stick can all be used in one run: whichever moved last steers.
- Touch: put a finger down anywhere and slide it left or right to steer; it fires while down. On-screen SHOCK and PAUSE buttons appear once the screen is touched. Menus are tapped.
- First-time banners explain each new thing once; Options > TIPS turns them off (or back on, showing them all again).
- Options also holds the stick deadzone, 0.05 to 0.25 (left and right change it; it is saved).

Choose Vector, Viper or Bulwark before starting. Collect stars, hit hyperspeed plates, use ramps and shockwaves, reach the finish before time expires. Star targets award an extra shockwave; missing a target does not fail a completed course. After the finish a credit tally shows what the run paid, line by line (Fire or Enter skips it, and again opens the shop). Credits buy three levels of each of five upgrades. The vehicle pulls onto a trackside service platform after finishing; the camera elevates, the side panel slides in, and the vehicle mesh shows animated parts being fitted. Upgrades remain attached during future runs; hull is restored for the next course. High score, vehicle and options are saved locally when browser storage is available.

## Source / build
`src/core.js` constants, vehicle stats, upgrade catalog and `TUNING`, the one object that holds every gameplay tuning number; `tracks.js` authored and seeded layouts; `game.js` simulation and state flow; `audio.js` procedural soundtrack and effects (no speech); `vehicle.js` polygon mesh and assembly animation; `render.js` software-style flat polygon projection and bitmap UI; `panel.js` the hidden tuning panel (backtick); `main.js` input and 120 Hz fixed simulation.

Run `node build.mjs` to regenerate standalone `index.html` from the modules and HTML template. `node tools/economy.mjs` prints what the scripted player earns on each course against upgrade prices; rerun it after changing `TUNING.economy` or the time limits. It then prints whole campaigns in which that player spends its earnings and keeps its upgrades, for each vehicle and for speed, handling, combat and balanced builds (`--vehicle=VIPER` for one vehicle). The test run also prints `sloppyBot`, the same player with a 0.18 s reaction delay, 0.8 s of view ahead and an unsteady hand, beside the scripted player. Both are reports: nothing is asserted about them. `npm run build` and `npm test` do the same build and the Node tests. The source is formatted with `npx prettier@3 --write "src/*.js" "tests/*.mjs" build.mjs`; Prettier is not a dependency.

## Verification
`node tests/game.mjs`: about 1,200 assertions for track continuity, deterministic endless generation, training course completion on all vehicles, purchase effects, animation lock, retries and persistence between courses. The same run checks that `index.html` matches the source and that the simulation is deterministic, and prints a results table for two scripted players in `tests/bots.mjs`: `noInputBot` never steers and `lineBot` steers toward the next star. `python tests/browser.py`: Chrome or Chromium smoke test (requires Python Playwright; it finds an installed Chrome or Chromium, or set `CHROME_PATH`); verifies actual rendered flow from menu to vehicle selection, launch, forced finish, service purchase and next course. The browser test injects the standalone HTML to avoid file URL restrictions in the test environment. Manual obstacle and steering balance testing of the remaining courses and listening tests of the music remain outstanding. No original arcade ROM or game assets included.

## Tunnel model (Phase 1)
- Bends push the craft up the outside wall. Hands-off at cruise speed, the tightest bend of every course carries it to about 80 degrees; the push grows with the square of speed and stops just short of vertical.
- Steering adds to that push or fights it. The angle is no longer clamped: on a straight an unboosted craft stalls on the wall, and a boosted one can go over the ceiling and down the other side.
- The camera stays level in tunnels and shifts toward the craft, which is drawn turned to the surface it rides. `TUNING.camRollFactor` blends back to the old camera that rolls with the craft (0 level, 1 rolling).
- The natural line is where a craft that never steers really rides, found by flying each tunnel hands-off. About half the tunnel obstacles and gates block it (a gate's opening sits to one side), so the hands-off line is not the safe line.
- Stars follow the reference footage. Course 1 keeps rows as a tutorial: the stars of a row are 0.17 s apart at cruise, its target is low so that a first run completes it, and gold there needs 75% of all its stars (the map says how many). Later courses and endless sectors have single stars about 1.7 s apart, on the natural line in tunnels (high on the outside wall in bends), with a target of 75% of the total. A star never leads into an obstacle: it sits to one side, or in a gate's opening, and marks the way past.
- Tunnel boost pads sit on or near the natural line. A boost still rams through drones and plain blocks, but armoured blocks and gates hit a boosted craft and end the boost (`TUNING.boost.passesBarriers`).
- The inside-line speed penalty is gone.
- Above vertical, steering fades unless the craft is boosted (`ceilingGrip`), so stronger steering still cannot carry an unboosted craft over the ceiling on a straight.
- All of this is tuned by the `tunnel` and `camera` groups of `TUNING` in `src/core.js`.

## Stakes (Phase 2)
- Hitting an armoured obstacle drops the craft to 30% of cruise speed, with about 5 s to climb back. Other hits only dip the speed.
- A boost is 1.4 times cruise for about 4.5 s (ramp, hold, decay). A pad taken during a boost restarts the hold, and chained pads score 200, 400, 600 and up.
- No checkpoints. Each time limit is the scripted player's time in that vehicle plus spare seconds that are the same for every vehicle: a graded share of its time in the Vector (35% on course 1 down to 10% on course 6; 15% down to 10% over the first endless sectors, set in `TUNING.limits`), stored in `src/tracks.js` by `node tools/limits.mjs --write` (rerun it after changing courses, handling or boosts; a test fails if the table is stale).
- Running out of time offers the same course again for 15 s before the game-over menu.
- A gate hit is a medium crash: 50% of cruise speed, about 2.5 s to recover.
- Never steering does not pay: on courses 2 to 6 a craft that never steers usually runs out of time, never earns gold, and has under 10% of the limit left when it does finish. The test run prints its results beside the scripted player's.

## Content (Phase 3)
- Traffic moves. Drones and armoured vehicles drive along the track at half and 0.4 of the craft's cruise speed, each within its own stretch of tunnel or road, so the craft overtakes them. Plain blocks are debris and stay put. Stars step aside where traffic is overtaken.
- Flying attackers hover over some stretches of road from course 3 (endless sector 2). They run ahead of the craft and fire slow shots along the road at where it was. A shot costs hull and nothing else: no speed is lost and the run of stars carries on. A shot that takes the last of the hull is a hull breach like any other, with the standard penalty (the crawl, the refill and the seconds off the clock); stepping aside dodges it, a boost shrugs it off, and lasers bring the flyer down for a kill.

## Speed feel and input
- Speed reads faster without being faster: the view widens as the craft speeds up (clearly so in a boost), dashes and rings fixed to the track stream past, speed lines gather at the edge of the view, and the exhaust lengthens. Obstacles are drawn no smaller than before at cruise and at full boost; a test checks it.
- Options has a Reduced motion switch, saved with the others: fixed zoom, no shake, no speed lines.
- Score numbers float where points are won: at a kill, a boost pad and a clean pass through a gate (`TUNING.scorePopup`). Stars do not show one; there are too many. The numbers are drawn only and use no random numbers, so a run is the same with or without them.
- Steering is a float from -1 to 1 throughout. Keys give the ends; a gamepad stick gives anything between, with a deadzone of 0.12 unless changed in Options (`TUNING.input`). The device that moved last steers; a change under `moveThreshold` does not count as moving.
- While a boost chain is live the HUD shows the chain count, the next pad's score and the boost left.
- `node tools/vehicles.mjs` prints how the vehicles differ (climb, fall-back, road, speed, boost, crash recovery) and flags handling measures where two are within 15%. Any tunnel or road tuning number can be tried without saving, for example `--handlingPower=0.6`.

## Steering weight (playtest pass 1)
- A key or d-pad press eases to full steer over the vehicle's ramp time, and eases off as slowly (`TUNING.weight`: Vector 0.12 s, Viper 0.09 s, Bulwark 0.16 s). A stick and the mouse steer directly. The scripted players fly with the ramp, as a keyboard player does.
- With no input the craft coasts on its own damping (`roadCoast`, `tunnelCoast` in `TUNING.weight`), lower than before, so it carries on after the steering is let go and swings a little past the floor of a tunnel before it settles. Heavier craft have more ramp and more carry. The natural line is flown with the Vector's `tunnelCoast`.
- On the road the view follows `TUNING.camera.sideFollow` (0.45) of the craft's sideways position near the centre line, a little late (`sideRate`). Toward the rails it follows more, so that the craft's side is never further than `sideReach` from the centre of the view: the whole craft stays on screen however hard it is steered.
- The body rolls into a turn and points its nose at it, on a spring that swings a little past, so the craft rocks back the other way when the steering stops (`TUNING.body`). It rolls about its low side, and the view rolls about the craft. These are drawn only.
- When steering starts, the side thruster on the far side fires a short puff with a soft sound; swapping sides fires a bigger one (`TUNING.thruster`). They are seen and heard only.
- The backtick key shows a hidden tuning panel: live sliders for these numbers, a reset, and a button that copies the values as JSON laid out as `TUNING` is. Nothing it changes is saved, and the stored time limits are not recomputed, so a value worth keeping goes into `src/core.js` and then `node tools/limits.mjs --write`.

## v0.3 changes
- Closed octagonal transport bodies, raised cockpits, integrated fenders, turret mounts and dithered contact shadows. Shared mesh retains all bolt-on parts and pit animations.
- Stronger vehicle tradeoffs: Vector balanced; Viper acceleration/control with weak laser and hull; Bulwark heavy armor/laser at the expense of handling and acceleration.
- Extended six authored layouts with deterministic mirrored and elevation-varied legs; endless sectors remain seeded. This is a length/pace revision, not six wholly new authored layouts.
- Base speed and acceleration increased; finer track geometry, rapidly passing rail/tunnel markings, and warm contrasting road/tunnel surfaces.
- Continuous portal approach and exit: road cross-section blends over 650 units to exactly match the lower vertices of the 16-sided tunnel; physics follows the same road surface.
- All 18 unobstructed base-vehicle runs and six idealized progressively upgraded Viper runs with all boost plates fall in the 30–90 second target. Actual human times and difficulty require playtesting.
