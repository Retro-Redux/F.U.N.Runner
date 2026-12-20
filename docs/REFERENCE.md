# Arcade reference: S.T.U.N. Runner (Atari Games, 1989)

A description of mechanics and layout, written so F.U.N. Runner can play more like the arcade original.
It is reference only. Do not copy the original's art, names, logos or on-screen text into the game. For that reason levels are identified by number, and on-screen wording is paraphrased, not quoted. Every claim can still be checked through its timestamp link.

## Sources and method

| Key | Video | Content | How it was examined |
|---|---|---|---|
| A | https://youtu.be/U6CPtjyr19M (MrHeli, 27:57) | Full completion, levels 1–23 | Whole run sampled every 10 s; every map screen and level clock; dense passes on the items below |
| B | https://youtu.be/pU53Jwm_Rq8 (World of Longplays, 32:30) | Full completion | Map screens and level-start clocks only, to cross-check A |
| D | https://youtu.be/dlgpj6fZQ4U (classicgamevideos, 8:18) | Levels 1–7 | Overview, ceiling ride |
| E | https://youtu.be/oroEuea6nCc (Retro Button Smashers, 9:15) | Run ending in time-out | Overview, game over and continue |
| F | https://youtu.be/Q4j_zXQGVFA (ArcadeUSA, 13:33) | Runs ending in time-out | Overview |

Each timestamp links to that moment. The sparse pass and dense passes used the claude-video-vision plugin; frame sheets and readout crops were made with ffmpeg. Sound was studied separately, from spectrograms; see the Sound section. Speeds are the values on the game's own MPH readout. Durations read from video are accurate to about 0.3 s unless marked "≈".

## Structure

- Before play, a level-select screen with a countdown offers three starting points: level 1, level 6 (50,000 point bonus) and level 11 (100,000 point bonus). The yoke moves the choice and a trigger confirms ([A 0:05](https://youtu.be/U6CPtjyr19M?t=5), [E 1:29](https://youtu.be/oroEuea6nCc?t=89)).
- 23 levels. Levels 5, 10 and 15 are challenge levels and level 23 is a final distance challenge ([A 4:09](https://youtu.be/U6CPtjyr19M?t=249), [A 9:59](https://youtu.be/U6CPtjyr19M?t=599), [A 16:20](https://youtu.be/U6CPtjyr19M?t=980), [A 25:29](https://youtu.be/U6CPtjyr19M?t=1529)).
- Time limits are fixed per level. They matched within reading error between two different runs ([A 0:18](https://youtu.be/U6CPtjyr19M?t=18), [B 2:00](https://youtu.be/pU53Jwm_Rq8?t=120)), so unused time does not carry over.

## Level list

"Limit" is the clock value at the start. "Used" is how much of it run A spent (≈, ±2 s); A is an expert who uses boosts, so it is a fast time. "Stars" is the count needed, together with finishing, to earn a shockwave. Section types come from the map screen's colour key: **T** tunnel, **NT** narrow tunnel, **W** wide flats, **N** narrow flats, **C** construction. **Fork** marks a branching route. **SW** counts the shockwave markers drawn on the map.

| # | Limit (s) | Used (s) | Stars | Sections | Theme or goal | Map |
|--:|--:|--:|--:|---|---|---|
| 1 | 35.0 | 29 | none | W, C, T | follow the red stars | [A 0:18](https://youtu.be/U6CPtjyr19M?t=18) |
| 2 | 45.5 | 43 | none | T, W | boost pads and lasers | [A 1:03](https://youtu.be/U6CPtjyr19M?t=63) |
| 3 | 53.5 | 46 | 11 | T, NT | green stars, armoured vehicles | [A 1:56](https://youtu.be/U6CPtjyr19M?t=116) |
| 4 | 61.5 | 59 | 19 | T, W | a named fast enemy type | [A 2:52](https://youtu.be/U6CPtjyr19M?t=172) |
| 5 | 63.5 | all | none | T, NT, W | hit the most boost pads | [A 4:09](https://youtu.be/U6CPtjyr19M?t=249) |
| 6 | 62.0 | 59 | 28 | T, SW 1 | repeated S-bends | [A 5:19](https://youtu.be/U6CPtjyr19M?t=319) |
| 7 | 55.0 | 54 | 15 | T, W, N, SW 2 | ramps | [A 6:29](https://youtu.be/U6CPtjyr19M?t=389) |
| 8 | 41.0 | 40 | 19 | T, W, Fork | two routes | [A 7:49](https://youtu.be/U6CPtjyr19M?t=469) |
| 9 | 48.5 | 47 | 20 | T, W, N, SW 1 | attack drones | [A 8:48](https://youtu.be/U6CPtjyr19M?t=528) |
| 10 | 75.0 | all | 70 | T, W, NT | collect the most green stars | [A 9:59](https://youtu.be/U6CPtjyr19M?t=599) |
| 11 | 55.0 | 51 | 22 | all five, Fork, SW 2 | free choice of route | [A 11:42](https://youtu.be/U6CPtjyr19M?t=702) |
| 12 | 46.0 | 44 | 19 | T, NT, W, Fork | wide and narrow tunnels | [A 12:52](https://youtu.be/U6CPtjyr19M?t=772) |
| 13 | 62.0 | 61 | 21 | T, W, C | a named lurking enemy type; construction slows you | [A 13:53](https://youtu.be/U6CPtjyr19M?t=833) |
| 14 | 52.0 | 52 | 23 | all five, Fork, SW 2 | many drones | [A 15:09](https://youtu.be/U6CPtjyr19M?t=909) |
| 15 | 63.5 | 61 | 20 | T, C, W, NT | destroy the most vehicles | [A 16:20](https://youtu.be/U6CPtjyr19M?t=980) |
| 16 | 58.5 | 58 | 21 | T, NT, W, N, SW 1 | endurance | [A 17:49](https://youtu.be/U6CPtjyr19M?t=1069) |
| 17 | 68.0 | 68 | 36 | T, W, N, C | boost pads | [A 18:58](https://youtu.be/U6CPtjyr19M?t=1138) |
| 18 | 53.0 | 52 | 21 | T, NT, C | shoot first | [A 20:18](https://youtu.be/U6CPtjyr19M?t=1218) |
| 19 | 41.0 | 40 | 16 | T, W, N, C, SW 1 | slalom | [A 21:16](https://youtu.be/U6CPtjyr19M?t=1276) |
| 20 | 49.0 | 48 | 21 | T, W, N, C, SW 1 | concentric loops | [A 22:13](https://youtu.be/U6CPtjyr19M?t=1333) |
| 21 | 55.5 | 54 | 20 | T, NT, W, N, C | crossing loops | [A 23:13](https://youtu.be/U6CPtjyr19M?t=1393) |
| 22 | 47.0 | 46 | 20 | T, NT, W, N, SW 1 | long S-bends | [A 24:25](https://youtu.be/U6CPtjyr19M?t=1465) |
| 23 | 90.0 | all | none | all five, SW 2 | ranked by feet travelled | [A 25:29](https://youtu.be/U6CPtjyr19M?t=1529) |

The second run shows the same titles, maps, hints and limits for all 23 ([B 2:00](https://youtu.be/pU53Jwm_Rq8?t=120), [B 6:04](https://youtu.be/pU53Jwm_Rq8?t=364), [B 12:35](https://youtu.be/pU53Jwm_Rq8?t=755), [B 19:11](https://youtu.be/pU53Jwm_Rq8?t=1151), [B 29:25](https://youtu.be/pU53Jwm_Rq8?t=1765)).

## Track pieces

| Piece | What it looks like and does | Where |
|---|---|---|
| Tunnel | Closed faceted tube in bands of two colours, with a flat tan floor strip that shows which way is down. The whole inner surface can be driven. | [A 0:40](https://youtu.be/U6CPtjyr19M?t=40), [A 17:59](https://youtu.be/U6CPtjyr19M?t=1079) |
| Narrow tunnel | A separate map type (dark line). How much narrower it is was not measured. | [A 12:52](https://youtu.be/U6CPtjyr19M?t=772), [A 1:56](https://youtu.be/U6CPtjyr19M?t=116) |
| Wide flats | Open road with low grey side walls, striped in tan and teal, scenery behind, light poles and gantries. | [A 0:24](https://youtu.be/U6CPtjyr19M?t=24), [A 3:10](https://youtu.be/U6CPtjyr19M?t=190) |
| Narrow flats | A thinner road of the same kind (white line on the map). | [A 6:29](https://youtu.be/U6CPtjyr19M?t=389), [A 6:52](https://youtu.be/U6CPtjyr19M?t=412) |
| Construction | Shown orange on the map. In footage it lines up with open-roofed, slatted stretches containing orange ramps; speed dips to about 575–630 there. | [A 13:53](https://youtu.be/U6CPtjyr19M?t=833), [A 17:18](https://youtu.be/U6CPtjyr19M?t=1038), [A 17:21](https://youtu.be/U6CPtjyr19M?t=1041) |
| Ramp | Orange wedge with blue sides. Airtime about 1.4 s with no speed change; the camera climbs high and looks far down the road. | [A 6:52](https://youtu.be/U6CPtjyr19M?t=412), [A 6:54](https://youtu.be/U6CPtjyr19M?t=414) |
| Tunnel mouth | A tube standing at the end of the road. The first stretch has a roof of open ribs. | [A 0:28](https://youtu.be/U6CPtjyr19M?t=28), [A 0:29](https://youtu.be/U6CPtjyr19M?t=29) |
| Iris door | Orange and black shutter segments at a tunnel mouth or exit that open as you arrive. I saw no damage from one. | [A 0:30](https://youtu.be/U6CPtjyr19M?t=30), [A 13:38](https://youtu.be/U6CPtjyr19M?t=818) |
| Fork | The tube or road splits; the map shows both routes rejoining. | [A 7:49](https://youtu.be/U6CPtjyr19M?t=469), [A 11:42](https://youtu.be/U6CPtjyr19M?t=702) |
| Signs | A curved one-word warning sign inside tubes before ramps, white arrow signs showing the next bend's direction, and a curved sign announcing the stop before the finish. | [A 14:00](https://youtu.be/U6CPtjyr19M?t=840), [A 1:14](https://youtu.be/U6CPtjyr19M?t=74), [A 0:45](https://youtu.be/U6CPtjyr19M?t=45) |

A flat-to-tunnel change is continuous: the road narrows into the tube's floor strip and the walls rise around it, with no cut ([A 0:28](https://youtu.be/U6CPtjyr19M?t=28), [A 0:29](https://youtu.be/U6CPtjyr19M?t=29), [A 0:30](https://youtu.be/U6CPtjyr19M?t=30)).

## Handling

- **Acceleration is automatic.** From standstill the readout climbs from 19 to 672 MPH in about 2 s ([A 2:57](https://youtu.be/U6CPtjyr19M?t=177), [A 2:59](https://youtu.be/U6CPtjyr19M?t=179)).
- **The craft rides the outside wall of bends.** In a right-hand bend it sits high on the left wall and in a left-hand bend on the right wall ([A 17:58](https://youtu.be/U6CPtjyr19M?t=1078), [A 18:00](https://youtu.be/U6CPtjyr19M?t=1080), [A 13:15](https://youtu.be/U6CPtjyr19M?t=795)). Some of this may be the player steering; the footage cannot separate the two.
- **Climb rate:** floor to vertical (90°) in about 0.4 s ([A 18:00](https://youtu.be/U6CPtjyr19M?t=1080), [A 18:01](https://youtu.be/U6CPtjyr19M?t=1081)).
- **Fall rate:** vertical back to the floor in about 0.3 s ([A 18:01](https://youtu.be/U6CPtjyr19M?t=1081), [A 18:02](https://youtu.be/U6CPtjyr19M?t=1082)).
- **Over the top: yes.** While boosted, the craft goes from the floor up the left wall, across the ceiling and down the right side in about 4 s ([D 5:11](https://youtu.be/dlgpj6fZQ4U?t=311), [D 5:13](https://youtu.be/dlgpj6fZQ4U?t=313), [D 5:14](https://youtu.be/dlgpj6fZQ4U?t=314), [D 5:15](https://youtu.be/dlgpj6fZQ4U?t=315)). I did not confirm a full ceiling pass at unboosted speed.
- **Camera:** it does not roll. The floor strip stays at the bottom of the screen while the craft moves round the tube and turns with the surface, so on a wall it is drawn sideways near the screen edge. The view turns toward the bend ([A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 18:00](https://youtu.be/U6CPtjyr19M?t=1080), [D 5:13](https://youtu.be/dlgpj6fZQ4U?t=313)).
- **Flats:** the craft slides left and right across the road, and the camera follows only partly, so the craft moves well off centre ([A 0:25](https://youtu.be/U6CPtjyr19M?t=25), [A 0:26](https://youtu.be/U6CPtjyr19M?t=26)).

## Craft size and position on screen

Measured on run A at 5 frames per second over about 150 s of play, from the extent of the craft's red body and wings. Widths are fractions of the screen width; positions are the craft's centre. The grey wing tips add roughly a tenth to the width and are not counted.

| Situation | Width | Centre, across | Centre, down the play area | Samples | Where |
|---|--:|--:|--:|--:|---|
| Wide flats, level | 0.34 (0.30–0.35) | 0.35–0.69, usually 0.46–0.53 | 0.85 | 358 | [A 3:10](https://youtu.be/U6CPtjyr19M?t=190), [A 18:20](https://youtu.be/U6CPtjyr19M?t=1100), [A 10:29](https://youtu.be/U6CPtjyr19M?t=629) |
| Tube, on the floor | 0.34 (0.30–0.35) | 0.32–0.67, usually 0.48–0.52 | 0.84 | 296 | [A 3:28](https://youtu.be/U6CPtjyr19M?t=208), [A 10:03](https://youtu.be/U6CPtjyr19M?t=603), [A 14:15](https://youtu.be/U6CPtjyr19M?t=855) |
| Tube, 30–60° up a wall | 0.31 (0.26–0.33) | 0.32 or 0.65 | 0.70 | 114 | [A 10:48](https://youtu.be/U6CPtjyr19M?t=648), [A 14:07](https://youtu.be/U6CPtjyr19M?t=847) |
| Tube, 60–90° up a wall | 0.29 (0.25–0.31) | 0.32 or 0.69 | 0.49 | 76 | [A 18:00](https://youtu.be/U6CPtjyr19M?t=1080), [A 14:08](https://youtu.be/U6CPtjyr19M?t=848) |

- The craft is the same apparent size on flats and on a tube floor, about a third of the screen wide, and a little smaller on a wall.
- **Off centre on flats:** the craft's centre ranges about 0.17 of the screen width either side of the middle (2nd to 98th percentile 0.35–0.69). The camera follows only part of the sideways movement.
- **On a wall** the craft sits about 0.19 of the screen width from the middle and rises to mid-height.
- The play area here is the screen above the bottom HUD strip.

## Colour: saturation and contrast

Measured on six frames of run A (tube and flats: [A 0:25](https://youtu.be/U6CPtjyr19M?t=25), [A 3:09](https://youtu.be/U6CPtjyr19M?t=189), [A 6:48](https://youtu.be/U6CPtjyr19M?t=408), [A 10:03](https://youtu.be/U6CPtjyr19M?t=603), [A 13:15](https://youtu.be/U6CPtjyr19M?t=795), [A 18:01](https://youtu.be/U6CPtjyr19M?t=1081)), over the play area above the HUD strip. Saturation is HSV saturation per pixel; contrast is the WCAG ratio between the 90th and 10th percentile of relative luminance.

| | Saturation, median | Saturation, 75th percentile | Contrast, p90 to p10 |
|---|--:|--:|--:|
| Reference (mean of 6 frames) | 0.71 | 0.77 | 2.7:1 |
| F.U.N. Runner before playtest pass 2 | 0.43 | 0.49 | 3.7:1 |
| F.U.N. Runner after (deep themes, 12 frames over 6 courses) | 0.70 | 0.72 | 2.7:1 |

- Surfaces are strongly saturated and fairly close in brightness; objects stand out by colour rather than by a bright-dark scene.
- Ours now keeps surfaces deep and saturated and gives each kind of object a colour of its own, bright enough to stand out at least 3:1 against every surface it can appear on (a test checks it).

## Speed

| State | MPH | Source |
|---|--:|---|
| Cruise, flats | 672 | [A 0:24](https://youtu.be/U6CPtjyr19M?t=24) |
| Cruise, tunnel | 664 | [A 1:20](https://youtu.be/U6CPtjyr19M?t=80) |
| Boosted | 942 | [A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 2:16](https://youtu.be/U6CPtjyr19M?t=136) |
| Construction (approx.) | 575–630 | [A 17:18](https://youtu.be/U6CPtjyr19M?t=1038), [A 17:24](https://youtu.be/U6CPtjyr19M?t=1044) |
| Brief dip (probably a minor hit; cause not confirmed) | about 490–550, back to cruise within about 1 s | [A 1:27](https://youtu.be/U6CPtjyr19M?t=87), [A 1:29](https://youtu.be/U6CPtjyr19M?t=89) |
| Armoured vehicle crash | about 208 | [A 10:15](https://youtu.be/U6CPtjyr19M?t=615) |

- **Single boost:** reaches 942 in about 0.5 s, holds for about 2.5 s and decays over about 1.5 s, about 4.5 s above cruise in total ([A 1:22](https://youtu.be/U6CPtjyr19M?t=82), [A 1:26](https://youtu.be/U6CPtjyr19M?t=86)).
- **Chained pads** hold 942 continuously ([A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 1:18](https://youtu.be/U6CPtjyr19M?t=78)).
- **Crash recovery:** from 208 back to 664 takes about 5 s ([A 10:15](https://youtu.be/U6CPtjyr19M?t=615), [A 10:19](https://youtu.be/U6CPtjyr19M?t=619)).
- No braking or throttle shows anywhere in the footage; speed returns to cruise on its own.

## Boost pads

- Flat markers on the floor or wall ([A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 5:01](https://youtu.be/U6CPtjyr19M?t=301)). The first time, play freezes with an explanatory banner and the clock stops ([A 1:09](https://youtu.be/U6CPtjyr19M?t=69)).
- While boosted the craft is drawn as a wireframe, and yellow segments extend the speed graph ([A 1:12](https://youtu.be/U6CPtjyr19M?t=72)).
- Boosted, it drives through vehicles and destroys them without slowing ([A 1:13](https://youtu.be/U6CPtjyr19M?t=73)).
- Each pad in a chain scores more than the last: 200, 400, 600 and upward, reaching 2000 in a challenge level ([A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 1:15](https://youtu.be/U6CPtjyr19M?t=75), [D 5:24](https://youtu.be/dlgpj6fZQ4U?t=324)).

## Hazards and enemies

Types are described by appearance. The original's own names for them are left out.

| Type | Look and movement | Shoots? | Cost of a hit | Source |
|---|---|---|---|---|
| Armoured vehicle | Large grey wedge with red lights, on flats and in tubes, sometimes in pairs or threes. A banner says it cannot be destroyed. | Not seen | Speed to about 208, about 5 s to recover | [A 3:24](https://youtu.be/U6CPtjyr19M?t=204), [A 10:14](https://youtu.be/U6CPtjyr19M?t=614), [A 10:15](https://youtu.be/U6CPtjyr19M?t=615) |
| Small drones | Orange wedge-shaped objects, often in groups, in tubes and on flats. Lasers or a shockwave burst them into shards for 25–100 points. | Not seen | Speed dip expected; not isolated | [A 3:05](https://youtu.be/U6CPtjyr19M?t=185), [A 18:03](https://youtu.be/U6CPtjyr19M?t=1083) |
| Flying attacker | Red and white craft hovering above the road. | Appears to: yellow streaks travel toward the player | Not determined | [A 6:46](https://youtu.be/U6CPtjyr19M?t=406), [A 6:47](https://youtu.be/U6CPtjyr19M?t=407) |
| Other road vehicles | A purple and black craft, a pale blue dome, and a dark winged shape overhead. | Not determined | Not determined | [A 15:45](https://youtu.be/U6CPtjyr19M?t=945), [A 1:13](https://youtu.be/U6CPtjyr19M?t=73), [A 14:03](https://youtu.be/U6CPtjyr19M?t=843) |

Two map hints each name a further enemy type ([A 2:52](https://youtu.be/U6CPtjyr19M?t=172), [A 13:53](https://youtu.be/U6CPtjyr19M?t=833)); I could not match either name to a particular model with confidence.

Laser fire is a pair of yellow bolts from a gun on the craft, fired with the triggers ([A 1:03](https://youtu.be/U6CPtjyr19M?t=63), [A 18:02](https://youtu.be/U6CPtjyr19M?t=1082)).

## Stars and pickups

- **Red stars (level 1):** large flat shapes on the floor. They mark the fastest path and score 50 each ([A 0:18](https://youtu.be/U6CPtjyr19M?t=18), [A 0:24](https://youtu.be/U6CPtjyr19M?t=24)).
- **Green stars (level 3 on):** counted toward the level's shockwave target and the challenge totals ([A 1:56](https://youtu.be/U6CPtjyr19M?t=116), [B 3:36](https://youtu.be/pU53Jwm_Rq8?t=216)).
- **Placement:** green stars sit on the racing line, including high on the outside wall of bends, where the craft is carried ([A 13:15](https://youtu.be/U6CPtjyr19M?t=795), [A 18:00](https://youtu.be/U6CPtjyr19M?t=1080), [A 10:09](https://youtu.be/U6CPtjyr19M?t=609)). On straights and flats they are on the floor ([A 6:47](https://youtu.be/U6CPtjyr19M?t=407)).
- **Shockwave marker:** a floating blue and white concentric disc, marked on the map as a ring ([A 9:35](https://youtu.be/U6CPtjyr19M?t=575), [A 5:19](https://youtu.be/U6CPtjyr19M?t=319)).

## Star density

Counted from the HUD star counter, read 30 times a second through two full runs (A and B). Each change of the counter is one star collected, so these are stars the players took, not every star on the track. The counts are within one or two of the totals the game shows at the end of a level, except that run A's level 13 reads low.

- **Level 1** is the exception: long rows of red stars, about 0.17 s apart, 108 collected in run A and 125 in run B ([A 0:24](https://youtu.be/U6CPtjyr19M?t=24), [B 2:05](https://youtu.be/pU53Jwm_Rq8?t=125)).
- **From level 3 on, stars are singles.** The median time between one star and the next is 1.7 s in both runs (middle half 1.2–2.8 s in A, 1.3–2.4 s in B). Under 1% of gaps are shorter than half a second ([A 2:05](https://youtu.be/U6CPtjyr19M?t=125), [A 10:06](https://youtu.be/U6CPtjyr19M?t=606)).
- That is about 4 stars every 10 s, and 15 to 36 collected per level.
- **Targets sit just under an expert's haul.** A level's target is typically 0.9 of what the better of the two runs collected (middle half 0.77–0.94). The total number of stars on a level is not shown anywhere, so the target's share of the true total is somewhat lower than that.
- The star challenge (level 10) is denser: 73 and 71 collected against a target of 70, a star every 0.8 s ([A 10:06](https://youtu.be/U6CPtjyr19M?t=606)).

| Level | Target | Collected, run A | Collected, run B |
|--:|--:|--:|--:|
| 3 | 11 | 18 | 24 |
| 4 | 19 | 24 | 27 |
| 6 | 28 | 24 | 31 |
| 7 | 15 | 17 | 15 |
| 8 | 19 | 20 | 21 |
| 9 | 20 | 19 | 22 |
| 11 | 22 | 34 | 21 |
| 12 | 19 | 20 | 20 |
| 13 | 21 | 15 | 22 |
| 14 | 23 | 20 | 25 |
| 15 | 20 | 22 | 22 |
| 16 | 21 | 25 | 24 |
| 17 | 36 | 29 | 36 |
| 18 | 21 | 27 | 24 |
| 19 | 16 | 15 | 21 |
| 20 | 21 | 15 | 19 |
| 21 | 20 | 20 | 20 |
| 22 | 20 | 26 | 31 |

## Shockwave

- **How you get one:** collect the level's star target and finish ([A 2:45](https://youtu.be/U6CPtjyr19M?t=165)), or drive through a shockwave marker ([A 5:19](https://youtu.be/U6CPtjyr19M?t=319)).
- **Held count:** shown as small icons under the level number, next to the score. Up to four were seen ([B 16:32](https://youtu.be/pU53Jwm_Rq8?t=992)).
- **Firing:** the Start button; a banner teaches this on level 4 ([A 2:56](https://youtu.be/U6CPtjyr19M?t=176)).
- **Effect:** a set of concentric white, blue and cyan rings leaves the craft and runs down the track, shrinking into the distance over about 2 s. It destroys vehicles it passes. Speed and clock are unaffected, and it can be used in tubes and on flats ([A 13:17](https://youtu.be/U6CPtjyr19M?t=797), [A 13:18](https://youtu.be/U6CPtjyr19M?t=798), [A 3:14](https://youtu.be/U6CPtjyr19M?t=194)).

## Shields, damage and failure

- The craft has shields, counted at the end of a level. Values of 2 to 6 were seen, paying 500, 1,000, 2,000, 4,000 and 8,000 points ([A 15:05](https://youtu.be/U6CPtjyr19M?t=905), [A 13:44](https://youtu.be/U6CPtjyr19M?t=824), [A 18:55](https://youtu.be/U6CPtjyr19M?t=1135), [A 2:45](https://youtu.be/U6CPtjyr19M?t=165), [A 22:05](https://youtu.be/U6CPtjyr19M?t=1325)).
- Side pieces of the craft disappear as a run takes damage, and an arm refits them at the station ([A 13:44](https://youtu.be/U6CPtjyr19M?t=824), [A 20:41](https://youtu.be/U6CPtjyr19M?t=1241)).
- Running out of time ends the run: a card saying the game is over because time ran out appears while the craft coasts ([E 8:26](https://youtu.be/oroEuea6nCc?t=506), [F 12:23](https://youtu.be/Q4j_zXQGVFA?t=743)).
- **Continue:** the level's map returns with a countdown of about 15 s offering another try at the same level for more coins ([E 8:31](https://youtu.be/oroEuea6nCc?t=511)). If it expires, high-score entry follows ([E 8:48](https://youtu.be/oroEuea6nCc?t=528)).
- **Low time:** under roughly 10 s the craft flashes yellow ([A 5:09](https://youtu.be/U6CPtjyr19M?t=309), [A 13:42](https://youtu.be/U6CPtjyr19M?t=822)).
- Challenge levels end when the clock reaches zero, with no game over ([A 5:09](https://youtu.be/U6CPtjyr19M?t=309), [A 11:26](https://youtu.be/U6CPtjyr19M?t=686)).
- No checkpoints or time extensions appear within a level in any footage examined.

## HUD

Everything persistent is in one strip along the bottom; the rest of the screen is view ([A 0:24](https://youtu.be/U6CPtjyr19M?t=24)).

| Position | Element |
|---|---|
| Left | Time remaining (tenths of a second), best time remaining, score |
| Left of centre | Level number with a small bar; shockwave icons below |
| Centre | Speed in MPH and a red bar graph that rises with speed, with extra yellow bars when boosted |
| Right, first column | Boosts, kills, stars for this level |
| Right, second column | Record boosts, kills, stars |

Floating score numbers appear in the world at the point of a kill, boost or bonus ([A 3:13](https://youtu.be/U6CPtjyr19M?t=193), [A 1:12](https://youtu.be/U6CPtjyr19M?t=72)). There is no progress bar; the map screen is the only route overview.

## Between levels

In order:

1. A sign announcing the stop appears in the tube and a door opens onto a station area with a skyline ([A 0:45](https://youtu.be/U6CPtjyr19M?t=45), [A 0:46](https://youtu.be/U6CPtjyr19M?t=46), [A 13:42](https://youtu.be/U6CPtjyr19M?t=822)).
2. The craft crosses a red and white stripe and coasts to a stop ([A 0:46](https://youtu.be/U6CPtjyr19M?t=46), [A 0:47](https://youtu.be/U6CPtjyr19M?t=47)).
3. Remaining time drains into the score at 1,000 points per second ([A 0:47](https://youtu.be/U6CPtjyr19M?t=47), [A 0:49](https://youtu.be/U6CPtjyr19M?t=49)).
4. **After level 1 only:** the camera cuts to straight overhead. Arms from both sides fit side fins, a second pair fits the nose section, then the camera returns behind the craft and an arm from above fits the gun ([A 0:51](https://youtu.be/U6CPtjyr19M?t=51), [A 0:52](https://youtu.be/U6CPtjyr19M?t=52), [A 0:54](https://youtu.be/U6CPtjyr19M?t=54), [A 0:57](https://youtu.be/U6CPtjyr19M?t=57)). This takes about 7 s.
5. **Later levels:** a box reports whether a shockwave was earned, the star count, shields remaining and their points, for about 3 s, while an arm reaches in from the left ([A 13:43](https://youtu.be/U6CPtjyr19M?t=823), [A 13:45](https://youtu.be/U6CPtjyr19M?t=825)).
6. Fade to black ([A 13:47](https://youtu.be/U6CPtjyr19M?t=827)).
7. **After a challenge level:** name entry for that challenge's table ([A 5:15](https://youtu.be/U6CPtjyr19M?t=315), [A 11:30](https://youtu.be/U6CPtjyr19M?t=690), [A 17:45](https://youtu.be/U6CPtjyr19M?t=1065)).
8. Map screen: the route draws on a grid beside a colour key, then the level title and a hint type out, with the star target and a count of levels until the next challenge ([A 1:00](https://youtu.be/U6CPtjyr19M?t=60), [A 1:03](https://youtu.be/U6CPtjyr19M?t=63)).
9. Fade in at the next start line. The clock holds briefly, then play begins with no 3-2-1 count ([A 2:56](https://youtu.be/U6CPtjyr19M?t=176), [A 2:57](https://youtu.be/U6CPtjyr19M?t=177)).

There is no shop, currency or part choice.

## Challenge and final levels

| Level | Goal | Table | Source |
|---|---|---|---|
| 5 | Hit as many boost pads as possible | Boost count | [A 4:09](https://youtu.be/U6CPtjyr19M?t=249), [A 5:15](https://youtu.be/U6CPtjyr19M?t=315) |
| 10 | Touch as many green stars as possible; 70 earns a shockwave | Star count | [A 9:59](https://youtu.be/U6CPtjyr19M?t=599), [A 11:30](https://youtu.be/U6CPtjyr19M?t=690) |
| 15 | Destroy as many vehicles as possible; also shows a 20-star shockwave target | Kill count | [A 16:20](https://youtu.be/U6CPtjyr19M?t=980), [A 17:45](https://youtu.be/U6CPtjyr19M?t=1065) |
| 23 | Travel as far as possible | Feet travelled | [A 25:29](https://youtu.be/U6CPtjyr19M?t=1529), [A 27:25](https://youtu.be/U6CPtjyr19M?t=1645) |

Challenge map screens have a red frame and show the current record holders. After level 23 the pilot leaves the craft, fireworks play and the high-score table follows ([A 27:35](https://youtu.be/U6CPtjyr19M?t=1655), [A 27:40](https://youtu.be/U6CPtjyr19M?t=1660), [A 27:50](https://youtu.be/U6CPtjyr19M?t=1670)).

## Sound

Measured from run A's soundtrack with spectrograms and band-energy curves. Nothing was listened to or transcribed, so this describes pitch, timing and loudness, not character. Events were lined up with the picture using the HUD counters and the speed readout.

| Sound | What the recording shows | Where |
|---|---|---|
| Engine | A steady buzzing tone with many harmonics; the 5th and 6th are strongest. Its pitch follows speed: about 92 Hz at cruise (peaks near 460 and 555 Hz) and about 126 Hz boosted (peaks near 640 and 780 Hz), the same ratio as the speeds. It glides up over about 2 s at a level start and dips in a crash. | [A 0:30](https://youtu.be/U6CPtjyr19M?t=30), [A 1:14](https://youtu.be/U6CPtjyr19M?t=74), [A 2:57](https://youtu.be/U6CPtjyr19M?t=177), [A 10:15](https://youtu.be/U6CPtjyr19M?t=615) |
| Music | Plays under every level and the map screens. A low thump about every 0.25 s with a lighter tick twice as fast, which is roughly 115–125 beats a minute. Melody and instruments were not studied. | [A 0:24](https://youtu.be/U6CPtjyr19M?t=24), [A 18:02](https://youtu.be/U6CPtjyr19M?t=1082) |
| Boost pad | A flat buzz for about 0.2 s as the pad is touched, then a bright rush of noise across the upper range. The rush peaks about 0.3 s after the pad, 27 dB above the background, is 20 dB down about 0.6 s later, and has faded out by about 1.2 s. | [A 1:12](https://youtu.be/U6CPtjyr19M?t=72), [A 1:22](https://youtu.be/U6CPtjyr19M?t=82) |
| Shockwave | Noise across the whole range, starting at once. The middle fades within a second, the high hiss takes about 2 s, and a low rumble below 300 Hz lasts about 2.6 s. | [A 13:16](https://youtu.be/U6CPtjyr19M?t=796) |
| Map screen | Rapid short clicks while the text appears, over the music. | [A 1:00](https://youtu.be/U6CPtjyr19M?t=60) |

**Could not be isolated:** star pickups, laser fire and explosions. At the moments the counters change there is no mark that stands clear of the music, so these are short or quiet ([A 6:45](https://youtu.be/U6CPtjyr19M?t=405), [A 18:02](https://youtu.be/U6CPtjyr19M?t=1082)). Whether a voice speaks at any point was not determined.

## Not determined from the footage

- What the yoke was doing at any moment. So: whether the craft falls back by itself with no input, how much of the outside-wall ride is physics rather than steering, and steering response rates.
- How many hits cost one shield, which hazards cost what, the starting and maximum shield count, and what happens at zero.
- Whether enemy fire does damage.
- Which vehicle models the two enemy names in the map hints refer to.
- The exact construction slowdown, separated from contact with ramps and vehicles.
- Whether scraping a side wall on the flats costs anything.
- The maximum number of shockwaves held, and the wave's exact range.
- Whether time limits change with operator settings.
- The width of narrow tunnels and narrow flats relative to the wide ones.
- What any voice says, and the sounds of lasers, star pickups and explosions (see the Sound section).
