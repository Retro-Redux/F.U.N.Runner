# Gap list: F.U.N. Runner v0.3 against the arcade original

Ordered with the biggest gameplay difference first. "Original" claims are sourced in [REFERENCE.md](REFERENCE.md). "Ours" comes from reading `src/` at commit 57cea16; the tunnel figures were also checked by running the game code in Node.

| # | Original | Ours (v0.3) | File | Closed by |
|--:|---|---|---|---|
| 1 | Bends carry the craft up the outside wall to vertical and beyond. | Bends push it only about 3–4° (bend term about 0.4 against a floor pull of 7.5), so bends barely matter. | `src/game.js` | 5c1b1a5 |
| 2 | Camera stays level; the craft travels round the tube on screen. | Camera rolls with the craft (`camRoll = -(a - PI/2)`), keeping it at the bottom while the world spins. | `src/game.js`, `src/render.js` | 5c1b1a5 |
| 3 | Craft can cross the ceiling and come down the other side. | Angle is clamped to about ±93°. | `src/game.js` | 5c1b1a5 |
| 4 | Green stars sit where the bend carries you, high on the outside wall. | Speed penalty rewards the inside of the bend, and star lanes are authored without regard to it. | `src/game.js`, `src/tracks.js` | 5c1b1a5, 2c334f4 |
| 5 | A crash into an armoured vehicle drops 664 to about 208 MPH and takes about 5 s to recover. | A hit keeps 58–60% of speed and recovers in roughly a second. | `src/game.js`, `src/core.js` | a044930 |
| 6 | A boost lasts about 4.5 s, at 1.4 times cruise. | Lasts 2.1 s (times vehicle factor), at 1.65 times top speed. | `src/game.js` | a044930 |
| 7 | Time limits are tight; an expert often finishes with under 2 s. No mid-level time additions. | Limits of 61–78 s plus checkpoint bonuses; with damage disabled and no steering, courses 1 and 2 finish with 14–25 s spare. | `src/tracks.js`, `src/game.js` | 665d18b |
| 8 | 23 levels of 35–90 s, three of them challenges plus a distance finale. | 6 courses plus endless sectors; no challenge levels. | `src/tracks.js` | c23814c (two, after courses 3 and 6; `TR.CAMPAIGN`) |
| 9 | Routes fork and rejoin on several levels. | A single path only. | `src/tracks.js`, `src/render.js` | 18f46e9 (forks), 9db834c (courses) |
| 10 | Construction stretches slow you; open roofs, ramps and warning signs mark them. | No construction section type. | `src/tracks.js`, `src/render.js` | 70e3860 (courses 3 and 6; `TUNING.works`; no ramps, which playtest pass 2 removed) |
| 11 | Narrow tunnels are a distinct section type. | One tunnel radius; only the flats vary in width. | `src/core.js`, `src/tracks.js` | 5667a24 (courses 3 and 6, endless from sector 4; `TUNING.tunnel.narrow`) |
| 12 | Vehicles move along the track, some armoured and indestructible, and flying attackers appear to shoot. | Static blocks and barrier gates, drones that only bob, and no enemy fire. | `src/tracks.js`, `src/game.js` | 54cc5f5 |
| 13 | Boost pads chain for rising points (200, 400, 600 and up), and the craft turns wireframe. | Flat 100 points; no chain and no wireframe (boosted ramming already works). | `src/game.js`, `src/render.js` | a044930 (chain scoring), b68a310 (wireframe) |
| 14 | Counted shields: pieces fall off, survivors pay a doubling bonus. | Hull bar; at zero you lose 3 s and get 35% back. | `src/game.js` |  |
| 15 | One craft. After level 1 it is fitted with fins and gun automatically; later stops only repair and tally. | Three vehicles, credits and a five-item upgrade shop. | `src/core.js`, `src/game.js`, `src/render.js` |  |
| 16 | Time-out offers a counted-down continue on the same level. Challenge levels end at zero as a normal finish. | Game-over menu with retry or quit; time-out always fails. | `src/game.js`, `src/render.js` | bdff82a (retry offer); challenge stages end on the clock as a finish (c23814c) |
| 17 | Start choice of level 1, 6 or 11 with a bonus for starting higher. | Campaign always starts at course 1. | `src/game.js`, `src/render.js` |  |
| 18 | No start countdown; 0 to cruise in about 2 s. | 2.8 s countdown, then starts already moving. | `src/game.js` | see commit "Launch from a standstill, no countdown" (Vector 1.7 s, Viper 1.5 s, Bulwark 2.0 s to cruise) |
| 19 | Shockwave markers appear on many levels; the wave is a stack of coloured rings. | Pickups on two courses only; the wave is a single thin ring. | `src/tracks.js`, `src/render.js` | fa30664 (pickups on every course and sector; a stack of four rings) |
| 20 | Ramps give about 1.4 s of air and the camera climbs high above the road. | Similar airtime, much smaller camera lift. | `src/game.js`, `src/render.js` | not applicable: ramps removed in 1de8ae1 (playtest pass 2) |
| 21 | Cruise reads 672 MPH, boost 942. | Vector reads about 768 and 1267. | `src/core.js`, `src/render.js` | 603b569 (`TUNING.mph` 0.56: Vector 672 and 941) |
| 22 | HUD is one bottom strip with your and best boosts, kills and stars, and best time. | Top and bottom bars with hull, chain and progress; no bests per level. | `src/render.js` | 6ab9cd2 (on the map screen, not the HUD; the two bars stay) |
| 23 | Station sequence drains remaining time into score on screen. | Time bonus is added at once into the service panel. | `src/game.js`, `src/render.js` | 2626636 (as credits; see note) |
| 24 | Map screen advances by itself, with a five-colour key and a count of levels to the next challenge. | Launch button, two road colours. | `src/render.js` | 664e9f1 (road only); the map counts the stages to the next challenge (c23814c); still a launch button |
| 25 | Craft flashes yellow when time is nearly out. | Only the clock turns red. | `src/render.js` | b68a310 |
| 26 | Tunnel mouths have an open ribbed roof and an iris door; curved signs warn of bends and the station. | Blended mouth with a plain arch; no doors or signs. | `src/render.js` | e242e29 |
| 27 | The craft spans about 0.34 of the screen width and sits up to 0.18 of the width off centre at a road edge. | 0.32 wide, and only 0.10 off centre. | `src/core.js`, `src/render.js` | ac7396c |
| 28 | Level 1 has star rows; later levels have 15–36 single stars about 1.7 s apart, with targets near 0.9 of an expert's haul. | About 200 stars a course, all in rows, with targets near 40% of the total. | `src/tracks.js` | 2c334f4; b8b952e (row stars 0.17 s apart) |
| 29 | Engine pitch follows speed (about 92 Hz at cruise); boosts and the shockwave are bursts of noise; a quarter-second thump runs under the music; no voice was found on pickups. | Low filtered tone at about 125 Hz; swept tones for boosts and the shockwave; a spoken word on each boost and pickup. | `src/audio.js` | 82d4003 (merged in 4f2c453) |
| 30 | The clock shows tenths of a second. | Whole seconds. | `src/game.js`, `src/render.js` | 4698d25 |
| 31 | Score numbers float in the world where a kill, a boost or a bonus was won. | Score changes only in the HUD. | `src/game.js`, `src/render.js` | 4a3c676 |
| 32 | The first time a new thing is met (a boost marker, an armoured vehicle, firing), play freezes with an explanatory banner and the clock stops. | No banners in play; one hint line on the map screen. | `src/game.js`, `src/render.js` | 45791f8 (`TUNING.tips`; Options TIPS ON/OFF) |
| 33 | Hands off, the craft falls from vertical back to the floor in about 0.3 s. | 0.59 s as measured in review. After playtest pass 1 lowered the coast damping, `tools/vehicles.mjs` gives 0.45 s in the Vector, 0.49 s in the Viper and 0.43 s in the Bulwark, each then swinging a little past the floor. | `src/core.js` (`TUNING.tunnel`) | open, awaiting playtest |
| 34 | Camera high behind the craft, looking down the tube: the craft's centre sits about 0.84 down the play area and the far end of the tube about 0.3 down. The craft is about 0.2 of the screen wide before it is fitted with fins and 0.34 after. | Camera low and close; the craft 0.34 wide and drawn tall, swinging toward the middle of the screen on a wall. | `src/core.js`, `src/render.js`, `src/vehicle.js` | 542f4bb (deliberately 0.22 wide, owner's choice) |

"Ours" describes v0.3, before any of this work. A row is closed when the commit named in the last column changed the game to match; rows 27 and 28 were found later, from measurements added to REFERENCE.md.

Rows 30 to 33 were added in the review pass; row 34 in playtest pass 2. Rows 32 and 33 are open: 33 waits on a playtest before any tunnel number is changed.

Row 12 note: traffic speed is relative to the player's vehicle by design. Traffic drives at a share of the cruise speed of the vehicle being flown (`TUNING.traffic.speedShare`, `armoredSpeedShare`), not at a fixed speed, so every vehicle closes on it at the same rate relative to its own pace and meets it at the same places.

Exit funnels (playtest pass 2, owner's design, not from the reference): over the last stretch of a tunnel that opens onto a road, striped guide walls close in and carry the craft down to the floor, so it rolls out onto the road instead of dropping off a wall. A gate with its barrier on the natural line stands before each funnel, so a craft that never steers is still caught at exits.

Courses note (playtest pass 2): the six courses are rewritten in full on a true 3D track: big turns, hills and dips, tunnels that dive and climb, a 270 degree flyover that crosses back over its own road (course 2), a corkscrew tunnel that climbs over itself (course 4), and forks on every course that rejoin, each with a sign naming its branches. Our design, not the reference's levels.

Row 20 note: ramps are gone by the owner's choice (playtest pass 2): no ramps, jump stars or jump sound on any course or endless sector. A craft dropped from a tunnel wall still falls (`TUNING.fall`). Deliberate departure from the reference.

Row 24 note: by the owner's choice (playtest pass 2) the map shows the road's layout only: one line, no section colours, markers or key. The level-count to the next challenge waits for challenge courses.

Row 23 note: the service stop now shows a tally in which the clock drains while its credits count up. It pays credits; the finish score is still added at once.

## Suggested order of work

Items 1–4 are one change to the tunnel model and camera, and they account for most of the difference in feel. Items 5–7 are tuning. Items 8 onward add content.
