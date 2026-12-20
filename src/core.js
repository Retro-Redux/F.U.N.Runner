/* F.U.N. Runner: original dependency-free arcade homage. */
"use strict";
const TR = (() => {
  const W = 640,
    H = 400,
    PI = Math.PI,
    TAU = PI * 2,
    R = 100,
    RS = 84,
    STEP = 1 / 120;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x)),
    lerp = (a, b, t) => a + (b - a) * t,
    mod = (x, n) => ((x % n) + n) % n;
  const angle = (a, b) => mod(a - b + PI, TAU) - PI;
  const rng = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const SHIPS = [
    {
      name: "VECTOR",
      role: "BALANCED STREET TRANSPORT",
      level: "STANDARD", // how demanding it is to fly; shown in the garage
      color: "#df3830",
      trim: "#e4cbb0",
      speed: 1200,
      accel: 700,
      handling: 1.0,
      armor: 115,
      fire: 0.2,
      boost: 1.0,
      shape: 0,
    },
    {
      name: "VIPER",
      role: "LIGHT AERODYNAMIC RACER",
      level: "EXPERT",
      color: "#e9bd28",
      trim: "#5f9daa",
      speed: 1460,
      accel: 970,
      handling: 1.52,
      armor: 55,
      fire: 0.43,
      boost: 1.16,
      shape: 1,
    },
    {
      name: "BULWARK",
      role: "ARMORED WEAPONS TRANSPORT",
      level: "FORGIVING",
      color: "#6aab76",
      trim: "#e7ac55",
      speed: 1040,
      accel: 430,
      handling: 0.65,
      armor: 205,
      fire: 0.105,
      boost: 0.83,
      shape: 2,
    },
  ];
  const UPGRADES = [
    {
      key: "engine",
      name: "ENGINE",
      desc: "TOP SPEED +6% / ACCEL +8%",
      cost: 300,
    },
    {
      key: "steering",
      name: "CONTROL",
      desc: "STEERING RESPONSE +12%",
      cost: 250,
    },
    { key: "armor", name: "ARMOR", desc: "HULL CAPACITY +25", cost: 250 },
    { key: "laser", name: "LASER", desc: "FIRE RATE + / DAMAGE +", cost: 350 },
    {
      key: "boost",
      name: "BOOST",
      desc: "HYPERSPEED DURATION +20%",
      cost: 300,
    },
  ];
  // The sound test screen: every sound by name, and the event that plays it.
  const SOUNDS = [
    ["ENGINE", "engine"],
    ["LASER", "laser"],
    ["ENEMY SHOT", "shot"],
    ["EXPLOSION", "explode"],
    ["CRASH", "hit"],
    ["STAR", "star"],
    ["PICKUP", "pickup"],
    ["BOOST", "boost"],
    ["SHOCKWAVE", "shock"],
    ["MINE DROP", "mine"],
    ["CHASER", "chaser"],
    ["HULL BREACH", "warning"],
    ["COUNTDOWN", "count"],
    ["GO", "go"],
    ["THRUSTER", "thrust"],
    ["FINISH", "finish"],
    ["OUT OF TIME", "fail"],
  ];
  const THEMES = [
    // Deep, saturated surfaces (about 0.72 saturation, as measured in the
    // reference footage; see REFERENCE.md) so that every object's colour
    // (TUNING.look.roles) stands out at least 3:1 against them.
    {
      name: "DESERT",
      sky: "#27568c",
      horizon: "#b88d53",
      land: "#673a1d",
      mount: "#6b1e45",
      road: ["#663f1d", "#5a3719"],
      wall: ["#66291d", "#562218"],
      stripe: "#644c1c",
      rim: "#b6945b",
    },
    {
      name: "VIOLET",
      sky: "#6634bb",
      horizon: "#e567bb",
      land: "#6e237d",
      mount: "#582177",
      road: ["#4e2fa8", "#442994"],
      wall: ["#5c1f70", "#4e1a5f"],
      stripe: "#842584",
      rim: "#e070ce",
    },
    {
      name: "INDUSTRIAL",
      sky: "#23587e",
      horizon: "#4aa578",
      land: "#164d44",
      mount: "#16404f",
      road: ["#184f55", "#15454a"],
      wall: ["#134336", "#10382d"],
      stripe: "#195b3a",
      rim: "#55aa72",
    },
    {
      name: "NIGHT",
      sky: "#3842c9",
      horizon: "#8a73ff",
      land: "#2c3a9c",
      mount: "#342994",
      road: ["#2b4098", "#253885"],
      wall: ["#2e2a97", "#27237f"],
      stripe: "#682faa",
      rim: "#c27af5",
    },
    {
      name: "CANYON",
      sky: "#9a2b3a",
      horizon: "#bf8a56",
      land: "#6d361f",
      mount: "#6d1f32",
      road: ["#733720", "#65301c"],
      wall: ["#6d211f", "#5c1c1a"],
      stripe: "#744420",
      rim: "#c28f61",
    },
    {
      name: "FINAL",
      sky: "#285590",
      horizon: "#49a2a2",
      land: "#1a4a5c",
      mount: "#213877",
      road: ["#1c4d65", "#194359"],
      wall: ["#442689", "#3a2074"],
      stripe: "#1a585d",
      rim: "#53a6a1",
    },
  ];
  const freshUp = () => ({
    engine: 0,
    steering: 0,
    armor: 0,
    laser: 0,
    boost: 0,
  });
  const stats = (ship, u) => ({
    speed: ship.speed * (1 + u.engine * 0.06),
    accel: ship.accel * (1 + u.engine * 0.08),
    handling: ship.handling * (1 + u.steering * 0.12),
    armor: ship.armor + 25 * u.armor,
    fire: ship.fire / (1 + u.laser * 0.21),
    damage: 1 + Math.floor(u.laser / 2),
    boost: ship.boost * (1 + u.boost * 0.2),
  });
  const safeRead = (key, def) => {
    try {
      return JSON.parse(localStorage.getItem(key)) ?? def;
    } catch {
      return def;
    }
  };
  // Every gameplay tuning number lives here so it can be changed in one place.
  // Units: track units (u), seconds (s), radians (rad). Angles in the tunnel are
  // measured from the floor.
  const TUNING = {
    // No countdown: a launch starts the race and the clock at once, from a
    // standstill. Until it first reaches cruise the craft gains at least
    // cruise / `seconds` each second, so every craft is up to speed within
    // `seconds` (quicker ones sooner), as in the reference's 0 to cruise in
    // about 2 s.
    launch: { seconds: 2 },
    // The speed readout: MPH per u/s. The Vector's cruise reads 672 and its
    // full boost 941, as the reference's 672 and 942.
    mph: 0.56,
    // Gamepad. Steering is the left stick (or the d-pad); indices follow the
    // standard gamepad layout.
    input: {
      deadzone: 0.12, // share of stick travel ignored round the centre
      // The deadzone is a saved option: it runs from Min to Max in Steps.
      deadzoneMin: 0.05,
      deadzoneMax: 0.25,
      deadzoneStep: 0.01,
      // Keys, mouse and stick can all steer; the one that moved last does.
      // A device has moved when its steering has changed by more than this.
      moveThreshold: 0.02,
      menuThreshold: 0.5, // stick deflection that counts as a menu press
      // Touch: a finger down anywhere steers by sliding left or right from
      // where it landed (`span` px of the 640 px screen for full steer) and
      // fires while it is down. Two buttons show once a touch is seen:
      // [x, y, w, h] in screen px.
      touch: {
        span: 70,
        shock: [560, 292, 72, 50],
        pause: [596, 40, 38, 30],
      },
      buttons: {
        fire: 0, // also confirms in menus
        back: 1,
        shock: 2,
        fireAlt: 7, // right trigger
        pause: 9,
      },
    },
    // 0 = level camera: the floor stays at the bottom of the screen and the
    // craft travels round the tube. 1 = the camera rolls with the craft and the
    // world spins round it (the pre-Phase-1 behaviour). Values between blend.
    camRollFactor: 0,
    tunnel: {
      // Angular acceleration round the tube, in rad/s^2:
      //   steer + bend - floorPull * sin(angle) - damping * spin
      steerForce: 27.3, // full steer at cruise speed
      steerSpeedPower: 2, // steer scales with (speed / cruise) ^ this ...
      steerMinFactor: 0.3, // ... but never below this share
      handlingPower: 0.5, // steer scales with ship handling ^ this
      // Above vertical, steering fades to this share at cruise speed (times
      // the same speed factor, capped at 1), over ceilingGripSpan rad. It keeps
      // an unboosted craft from steering itself over the ceiling on a straight.
      ceilingGrip: 0.45,
      ceilingGripSpan: 0.3,
      floorPull: 30, // pull back to the floor
      // Damping while steering. With no input it is the vehicle's own
      // `tunnelCoast`, in `weight` below.
      dampSteer: 3.5,
      bendForce: 108, // push to the outside wall from a full-strength bend at cruise
      bendSpeedPower: 2, // bend push scales with (speed / cruise) ^ this
      bendScale: 3200, // turns path curvature into a -1..1 bend strength
      // The bend push alone never carries the craft past this angle, so a
      // hands-off craft settles here in a tight bend. Steering can go beyond.
      naturalMaxAngle: 1.45,
      maxSpin: 14, // rad/s cap on angular speed
      // Narrow tunnels: a tube segment marked `narrow` closes to `share` of
      // the tunnel's radius, easing in and out over `taper` u at each end.
      // The craft and everything in it keep their size, so there is less
      // room round the tube to pass things. A narrow segment always lies
      // between ordinary tube segments.
      narrow: { share: 0.7, taper: 700 },
      entrySpin: 0.55, // share of sideways road speed kept on entering a tube
      entryMinY: 6,
      // Tunnel objects are placed relative to the natural line (where a
      // hands-off craft rides at cruise). Lane +/-1 is this far from it.
      laneOffset: 0.9, // rad
      objectMaxAngle: 1.45, // rad from the floor; nothing to collect is placed higher
      gateGapAngle: 0.68, // rad; half-width of a tunnel gate opening
      // Exit funnel: over the last `length` u of a tunnel that opens onto a
      // road, guide walls close in from the ceiling and steer the craft down
      // to `endAngle` from the floor by the mouth. The road just past a mouth
      // is a half-pipe whose rails stop the widest craft about 20 degrees up,
      // so the craft rolls out onto it instead of dropping off a wall.
      exitFunnel: {
        length: 1100, // u; about 0.9 s at cruise
        endAngle: 0.35, // rad from the floor at the mouth (about 20 degrees)
        wallHeight: 16, // u the guide walls stand in from the tube wall (drawn)
        ledge: 0.35, // rad; width of the striped ledge along each wall's top (drawn)
        // A craft that meets a guide wall turning outward faster than this
        // scrapes it: sparks, a little shake and `hitSlow` of its speed kept.
        hitSpin: 0.6, // rad/s
        hitSlow: 0.96,
        // Things to collect sit at least this far inside the walls.
        margin: 0.12, // rad
        // Where the walls are closer to the floor than this there is no room
        // to pass anything: no obstacle is put there and traffic parks short
        // of it. Gates are kept out of funnels altogether.
        passAngle: 1.6, // rad
        // A gate with its barrier on the natural line sits this far before
        // each funnel begins, so a craft that never steers is not safe at an
        // exit.
        // None within `guardEntry` of the tunnel's entrance (no time to line
        // up), or if another obstacle or a boost pad is within `guardClear`
        // of that spot.
        guardLead: 1000, // u before the funnel
        guardEntry: 1500, // u
        guardClear: 450, // u
      },
    },
    flat: {
      steerAccel: 1550, // u/s^2 at full steer on the road, times handling
      airSteerAccel: 850, // same while airborne
      airborneAbove: 1, // u of height that counts as airborne for steering
      // Damping while steering. With no input it is the vehicle's own
      // `roadCoast`, in `weight` below.
      dampSteer: 4.5,
      maxSideSpeed: 290, // u/s, times handling
      wallMargin: 3, // u kept between the craft's side and the rail
      wallHitSpeed: 90, // sideways u/s above which a wall scrape does damage
      wallRebound: 0.1,
      levelRate: 8, // 1/s; how fast a craft dropped from a tube wall levels out
    },
    // Steering weight, one row per vehicle. Heavier craft get more ramp and
    // more carry, lighter ones less.
    //   ramp: seconds a key or d-pad press takes to reach full steer, and to
    //     fall back to none. A stick and the mouse steer directly.
    //   roadCoast, tunnelCoast: damping with no steering input (1/s). Lower
    //     carries the craft further after the steering is let go, and in a
    //     tunnel lets it swing a little past the floor before it settles.
    //   climbSpin: the fastest a craft turns AWAY from the tube floor (rad/s),
    //     by steering, a bend or both. Climbing is slow and heavy; falling
    //     back toward the floor is not capped, so it stays quick. Boosted
    //     with full steer, the reference craft goes up a wall, over the
    //     ceiling and down to the far wall in about 4 s.
    // The natural line is flown with the Vector's tunnelCoast and climbSpin.
    weight: {
      VECTOR: { ramp: 0.12, roadCoast: 4.5, tunnelCoast: 5, climbSpin: 1.3 },
      VIPER: { ramp: 0.09, roadCoast: 5.5, tunnelCoast: 6, climbSpin: 1.7 },
      BULWARK: {
        ramp: 0.16,
        roadCoast: 3.8,
        tunnelCoast: 4.3,
        climbSpin: 1.0,
      },
    },
    // How the craft's body shows the steering. Drawn only: nothing that
    // decides a run reads it. Angles in rad.
    // How things are drawn, by role. Fire colours are kept for fire alone:
    // the craft's lasers in one, enemy shots in another.
    look: {
      outline: "#141018", // dark edge round every enemy model's faces
      playerFire: "#59e8ff",
      playerFireCore: "#f4feff",
      enemyFire: "#ff7ac4",
      enemyFireCore: "#fff0f8",
      // Colours kept for these roles alone: no course surface uses them,
      // and each stands out at least 3:1 against every surface it can be
      // seen on (tested).
      roles: {
        star: "#b8ff3c",
        boost: "#ffe63d",
        boostAlt: "#fff6c8",
        hazard: "#ff9a3c", // gates and debris
      },
      // Each upgrade's part on the craft has an accent colour of its own.
      upgrade: {
        engine: "#dfe7ee",
        steering: "#4a7dff",
        armor: "#7fe3b5",
        laser: "#d36bff",
        boost: "#f0b429",
      },
      // The main colour of each enemy's body.
      enemy: {
        drone: "#ffb347",
        armored: "#d4dde3",
        block: "#ff9a3c",
        mine: "#ff9a3c",
        chaser: "#c9d2ff",
        crawler: "#ffa35c",
        flyer: "#e9e2cf",
      },
      muzzle: 0.06, // s a muzzle flash shows when a laser fires
      // While boosted the craft is drawn as a glowing wireframe: its edges
      // only, over a dark see-through body.
      wire: { color: "#7ff6ff", body: 0.35 }, // body: opacity of the dark fill
      // With less than `below` s on the clock the craft flashes toward
      // `color`, `rate` times a second.
      lowTime: { below: 8, rate: 4, color: "#ffe63d", share: 0.75 },
    },
    // A set piece is called out at the top of the screen this far before it.
    callout: { lead: 1500 }, // u
    // The sign over the road before a fork: a panel for each branch.
    forkSign: {
      lead: 700, // u before the split
      // Above the camera's eye (on the track's centre line, R above the
      // road), so the camera passes under it rather than through it.
      top: 150, // u above the road
      panel: 26, // u tall
      readFrom: 60, // px of road half-width on screen before its words show
      leftColor: "#f2c14e",
      rightColor: "#7fd4c8",
    },
    // Construction zones: a road segment marked `works: [from, to]` is torn
    // up except for one clear lane, whose centre moves (eased) from lane
    // `from` to lane `to` along it. Off the lane the craft's target speed
    // is cut to `slow` of what it would be.
    works: {
      lane: 34, // u; half-width of the clear lane
      slow: 0.7,
      shake: 0.7, // screen shake on the rough
      dust: 0.07, // s between puffs of dust on the rough
      sign: 900, // u; a warning sign this far before the zone
      gantryGap: 500, // u between the open roof's frames over the zone
      gantryTop: 150, // u above the road (above the camera's eye)
      rubble: ["#2c2421", "#3a2f29"],
      barrier: ["#ece6da", "#cf3b2f"], // the stripes along the clear lane
      stripe: 60, // u long each
      steel: "#8d99a3",
    },
    // First-time banners: the first time each kind of thing comes within
    // `lead` u ahead, play stops (the clock too) and a banner says what it
    // is. It can be put away after `minShow` s. Each shows once, ever; the
    // TIPS option turns them off, and turning it on again shows them anew.
    // Only the browser's frame loop asks for them, so scripted runs never
    // stop.
    tips: {
      lead: 900,
      minShow: 0.6,
      // [kind of thing, title, what to do]. A chaser counts once it is
      // coming up from behind; signs stand for the stretch they warn of.
      topics: [
        ["star", "STARS", "FLY THROUGH THEM. MEET THE TARGET FOR A BONUS."],
        ["boost", "BOOST PADS", "HYPERSPEED. TAKE THE NEXT ONE IN TIME TO CHAIN IT."],
        ["block", "BARRIERS", "SHOOT THEM OR STEER AROUND THEM."],
        ["drone", "DRONES", "THEY BLINK BEFORE CHANGING LANE. SHOOT THEM."],
        ["armored", "ARMORED TRUCKS", "LASERS DO NOT HURT THEM. STEER AROUND."],
        ["gate", "GATES", "ONLY THE OPENING IS SAFE."],
        ["flyer", "FLYERS", "A PINK LINE MARKS WHERE EACH SHOT LANDS."],
        ["mine", "MINES", "A TRUCK FLASHES ITS LIGHTS BEFORE IT DROPS ONE."],
        ["chaser", "CHASERS", "THE ARROW SHOWS ONE BEHIND. IT CUTS IN AHEAD."],
        ["crawler", "WALL CRAWLERS", "THEY SWEEP ACROSS THE TUNNEL WALL."],
        ["shock", "SHOCKWAVE", "PICK IT UP. X OR SHIFT CLEARS THE WAY AHEAD."],
        ["forksign", "FORK AHEAD", "KEEP LEFT OR RIGHT TO PICK A ROUTE."],
        ["narrowsign", "NARROW TUNNEL", "LESS ROOM TO PASS. STAY ON YOUR LINE."],
        ["worksign", "ROAD WORKS", "KEEP TO THE CLEAR LANE OR LOSE SPEED."],
      ],
    },
    // Tunnel mouths. Drawn only: nothing in a run reads them.
    mouth: {
      // An open roof of ribs over the road either side of each mouth.
      ribs: 5,
      ribGap: 140, // u between ribs
      ribWidth: 9, // u from a rib's inner edge to its outer edge
      // An iris door in each entrance: blades that draw back into the rim
      // as the craft comes. Closed beyond openFrom, fully open by openBy.
      blades: 8,
      openFrom: 2600, // u ahead of the craft
      openBy: 1300, // u ahead
      bladeTwist: 0.7, // rad each blade's tip leads its root
    },
    // Signs before strong bends, and before the service stop. Drawn only.
    signs: {
      lead: 900, // u before the bend
      // A bend earns a sign where its peak strength (path bend times the
      // tunnel's bendScale) is at least this. A run of segments turning the
      // same way is one bend.
      minBend: 1,
      spacing: 1500, // u kept clear after another sign or a fork sign
      start: 800, // u; no sign before this
      station: 1100, // u before the finish
      color: "#f4f0de",
      ink: "#10202c",
      tubeSpan: 0.5, // rad either side of the ceiling (tunnel signs)
      tubeDepth: 22, // u a tunnel sign hangs below the ceiling
      top: 150, // u above the road (road signs; above the camera's eye)
      panel: 26, // u tall (road signs)
      chevrons: 3,
    },
    // The craft's drawn shape. Drawn only: collision uses track units.
    craft: {
      height: 0.7, // share of the modelled height: lower is a flatter craft
    },
    body: {
      rollSteer: 0.28, // roll into the turn at full steer
      rollRoad: 0.0004, // more roll per u/s of sideways speed on the road
      rollTunnel: 0.01, // more roll per rad/s of spin in a tunnel
      yawSteer: 0.14, // the nose turns this far toward the turn at full steer
      yawRoad: 0.0003, // more yaw per u/s of sideways speed on the road
      yawTunnel: 0.01, // more yaw per rad/s of spin in a tunnel
      // The body follows on a spring. A damping share under 1 lets it swing
      // past where it is going, so when the steering stops the craft rocks
      // a little the other way before it levels.
      spring: 120, // 1/s^2
      damping: 0.4,
      // A rolled craft turns about its low side, not its middle, so that
      // side does not sink into the road: 1 lifts it fully, 0 not at all.
      rollLift: 1,
    },
    // Side thrusters. When steering starts, or swaps sides, the thruster on
    // the far side of the craft fires: a short puff and a soft sound. Seen
    // and heard only; nothing in a run depends on them.
    thruster: {
      startAt: 0.3, // steering input beyond this share counts as steering
      stopAt: 0.1, // and under this it has stopped
      // A turn the other way within this long of the last one is a reversal,
      // which fires a bigger puff.
      reverseWithin: 0.3, // s
      minGap: 0.1, // s between puffs
      puffs: 6, // particles in a puff ...
      reversePuffs: 10, // ... and in a reversal's
      life: 0.3, // s
      speed: 110, // u/s out to the side
      drift: 200, // u/s a puff falls behind the craft
      color: "#dff3f0",
    },
    // A craft above the road (dropped from a tunnel wall) falls back to it.
    // There are no ramps: removed in playtest pass 2.
    fall: {
      gravity: 580, // u/s^2
      hardLanding: -220, // vertical u/s below which the landing sound plays
    },
    speed: {
      brake: 850, // u/s^2 the craft can lose when above its target speed
    },
    boost: {
      // A boosted craft destroys drones and plain blocks on contact. Armoured
      // blocks and gates still hit it, and end the boost, unless this is true.
      passesBarriers: false,
      // A boost lasts about 4.5 s: speed climbs to `multiplier` times cruise
      // over `ramp`, holds for `hold` (times the ship's boost factor), then
      // falls back to cruise over `decay`. Another pad during a boost starts
      // the hold again.
      multiplier: 1.4,
      ramp: 0.5,
      hold: 2.5,
      decay: 1.5,
      // Pads taken in one unbroken boost score padScore x 1, x 2, x 3 ...
      padScore: 200,
    },
    // Traffic: drones and armoured vehicles drive along the track, slower
    // than cruise, so the craft overtakes them. Each starts once the craft
    // is within `wake` units, and keeps to its lane or to the natural line.
    // Speeds are shares of the craft's own cruise speed, so every vehicle
    // overtakes traffic at the same places.
    traffic: {
      speedShare: 0.5, // drones
      armoredSpeedShare: 0.4,
      wake: 2400,
      // A vehicle near the end of its stretch starts later, so that it is
      // still caught there, but never later than this.
      minWake: 500,
      // Lane-changing drones (not those on the natural line): each holds its
      // lane, shows a blinking light on the side it will move to for `tell`
      // s, then slides `shift` lane units across over `slide` s; then back.
      laneChange: {
        fromCourse: 2, // first campaign course with them (1-based)
        every: 2.6, // s per lane change
        tell: 0.8,
        slide: 0.7,
        shift: 0.6,
      },
      // Armoured trucks drop mines in their lane behind them as they drive:
      // one each `every` u driven, at most `max`; for `tell` s before each,
      // their tail lights flash.
      mines: {
        fromCourse: 3, // first campaign course with them (1-based)
        fromSector: 2, // first endless sector with them (1-based)
        every: 650, // u
        max: 2,
        tell: 0.5, // s
        back: 70, // u behind the truck where the mine lands
        minGap: 900, // u: no mine while the craft is closer than this behind
        score: 50,
      },
    },
    // Flying attackers: they hover over the road ahead, on flats only, and
    // fire slow shots along the road at where the craft was. A shot costs
    // hull and nothing else. Lasers bring a flyer down.
    flyer: {
      fromCourse: 3, // first campaign course with flyers (1-based)
      fromSector: 2, // first endless sector with flyers (1-based)
      everyNthFlat: 2, // one flyer on every Nth stretch of road ...
      minFlat: 2000, // ... that is at least this long
      lead: 600, // u into the stretch where the flyer waits
      lane: 0.35, // left and right alternately
      height: 70, // u above the road
      engage: 950, // u ahead of the craft when it starts to move and fire
      speedShare: 0.88, // of the craft's cruise: it runs ahead a little slower
      firstShot: 0.5, // s after engaging
      fireEvery: 1.2, // s between shots
      // For `tell` s before each shot the flyer marks the road with a target
      // line where the craft was when it took aim; the shot lands there.
      tell: 0.5,
      shotSpeedShare: 0.25, // a shot drifts forward; the craft runs onto it
      shotRadius: 26, // u; sideways distance at which a shot hits
      shotDamage: 12, // hull
      clearHeight: 30, // a craft jumping higher than this is missed
      hp: 2,
      score: 300,
    },
    // Chasers: on a long road, one comes up from behind once the craft passes
    // its mark (a blinking arrow at the foot of the screen shows its side),
    // overtakes, cuts into the craft's lane `ahead` u in front over `cut` s,
    // and slows, so the craft must get round it or shoot it down.
    chaser: {
      fromCourse: 4, // first campaign course with them (1-based)
      fromSector: 3, // first endless sector with them (1-based)
      minFlat: 4500, // u of road it needs
      everyNthFlat: 2,
      lead: 400, // u into the road where it is triggered
      startBehind: 300, // u behind the craft where it appears
      closing: 500, // u/s faster than the craft while it overtakes
      ahead: 380, // u in front of the craft where it cuts in
      cut: 0.6, // s it takes to move into the craft's lane
      speedShare: 0.72, // of the craft's cruise, once in front
      hp: 2,
      score: 400,
    },
    // Wall crawlers: in long tunnels, pods that sweep slowly up and down the
    // tube wall about the natural line once the craft is near.
    crawler: {
      fromCourse: 4, // first campaign course with them (1-based)
      fromSector: 4, // first endless sector with them (1-based)
      minTube: 4000, // u of tunnel it needs
      everyNthTube: 2,
      lead: 1500, // u into the tunnel where it waits
      wake: 1500, // u ahead of the craft when it starts sweeping
      sweep: 0.55, // rad either side of the natural line
      rate: 1.1, // rad/s of its sweep's phase
      hp: 2,
      score: 250,
    },
    // Score numbers that float where points are won: at a kill, a boost pad
    // and a clean pass through a gate. They are only drawn: nothing in the
    // game reads them, and they use no random numbers.
    scorePopup: {
      life: 0.9, // s on screen; 0 switches them off
      fade: 0.3, // s at the end over which one fades out
      rise: 45, // u/s upward (toward the middle of a tunnel)
      ahead: 260, // u; one is never nearer the craft than this, to be read
      lift: 70, // u above the craft at which one won at the craft starts
      size: 2, // text scale
      max: 8, // most on screen at once; the oldest goes first
    },
    // How speed is shown without being raised. Reduced motion turns off the
    // zoom, the shake and the speed lines; the markings and exhaust stay.
    speedFeel: {
      // Streaks round the edge of the view. None below `from` (a share of
      // cruise speed), `count` of them at full boost, and longer as they go.
      lines: {
        from: 0.7,
        count: 26,
        minLength: 10,
        maxLength: 60,
        inner: 150, // px from the centre where they start
        spread: 190, // px further out that they range over
      },
      // Markings fixed to the track, which stream past.
      marks: {
        tunnelRingEvery: 3, // a bright ring every this many 48-unit slabs
        wallDashAngle: 1.05, // rad from the floor: dashes along both walls
        laneLineAt: 0.5, // share of the road half-width: dashed lane lines
      },
      // Engine flame length in units behind the craft.
      exhaust: {
        base: 4,
        perSpeed: 9, // times speed as a share of cruise
        boost: 6, // extra while boosted
      },
      // The boost bar's two parts: the hold at full speed, then the decay.
      boostBar: {
        hold: "#e8d96d",
        decay: "#f0934d",
      },
    },
    // Crashes. Hitting an armoured obstacle drops speed to speedShare of
    // cruise, and it climbs back over about `recovery` seconds. A gate is a
    // medium crash. Lesser hits only dip the speed.
    crash: {
      speedShare: 0.3,
      recovery: 5,
      gateSpeedShare: 0.5,
      gateRecovery: 2.5,
    },
    score: {
      star: 50, // points per star, times the chain multiplier
      // The multiplier rises by one for every chainStep stars collected
      // without a miss or a hit, up to chainMax extra. Tuned for single
      // stars a couple of seconds apart.
      chainStep: 3,
      chainMax: 3,
    },
    // Points added to the score at the finish.
    finishScore: {
      perSecond: 35, // per whole second left on the clock
      perStar: 15,
      perKill: 35,
      course: 400,
      target: 300, // for meeting the star target
    },
    // Credits paid at the finish, and what upgrades cost. Rerun
    // `node tools/economy.mjs` after any change to these, the courses or the
    // time limits. Aim: a clean run pays for about one upgrade, about 1.5 when the
    // star target is met, and all 15 upgrade levels cost about twice what a
    // full campaign pays.
    economy: {
      perSecond: 6, // per whole second left on the clock
      perStar: 4, // on courses with single stars
      perRowStar: 1, // on courses with star rows
      perKill: 4,
      course: 150, // for finishing
      target: 200, // for meeting the star target
      costStep: 0.65, // each level of an upgrade costs this much more
    },
    // The credit tally shown at the service stop before the shop opens.
    // Times in seconds. It only displays credits that the finish has already
    // paid, so skipping it changes nothing.
    tally: {
      delay: 1.0, // after the finish, while the craft pulls onto the pad
      type: 0.15, // a line types out ...
      count: 0.35, // ... then its credits count up ...
      hold: 0.1, // ... and it rests before the next line
      totalRoll: 0.5, // the total rolls into the balance
      totalHold: 0.3,
      autoOpen: 0.7, // after an unskipped tally, the shop opens by itself
      tick: 0.05, // time between counting ticks
      slide: 0.9, // the shop panel slides in
      shopLock: 0.4, // the shop ignores input this long after it opens
    },
    // Time limits are the scripted player's finishing time in each vehicle
    // plus spare seconds: this share of the Vector's scripted time, the
    // same seconds for every vehicle. Generous on the first course, tight
    // on the last. Endless sectors start at `first` and lose `step` a
    // sector down to `floor`.
    // tools/limits.mjs turns these into the table stored in tracks.js.
    limits: {
      campaignSlack: [0.35, 0.28, 0.22, 0.17, 0.13, 0.1],
      endlessSlack: { first: 0.15, step: 0.01, floor: 0.1 },
    },
    // After the clock runs out, a retry of the same course is offered for
    // this many seconds before the game-over menu.
    retry: { seconds: 15 },
    medal: {
      // Gold: the star target met with this share of the time limit left.
      // The scripted player finishes with about 9% left, so gold means
      // flying a clean line and using some boosts.
      goldTimeShare: 0.05,
      silverShare: 0.6, // share of the star target
      // On a course of star rows (course 1) the target is low, so that a
      // first run completes it. Gold there asks for this share of all the
      // course's stars instead. Elsewhere the target already is that share.
      rowsGoldShare: 0.75,
    },
    damage: {
      invulnerable: 0.75, // s of immunity after a hit
      defaultSlow: 0.6, // speed kept after a hit
      wall: 8,
      wallSlow: 0.83,
      gate: 25,
      obstacle: 24, // drones and plain blocks
      armored: 34,
      obstacleSlow: 0.6,
      breachRefill: 0.35, // share of hull restored after it reaches zero
      breachSpeed: 120, // u/s after a hull breach
      breachTime: 3, // s taken off the clock by a hull breach
    },
    radius: {
      // collision distances between the craft and an object, in u
      star: 32,
      boost: 44,
      shock: 35,
      drone: 29,
      block: 39, // plain and armored blocks
      bulletDrone: 22, // laser bolt against a drone
      bulletBlock: 32,
      gateClearHeight: 62, // a craft higher than this clears a gate
      // A gate is hit when the craft's side, not its centre, is outside the
      // opening. This much of each side may overlap the edge unharmed.
      gateForgiveness: 12,
      obstacleClearHeight: 45,
      starMissed: 35, // u behind the craft before a star counts as missed
    },
    laser: {
      speed: 2700, // u/s added to the craft's speed
      life: 0.75, // s
      offset: 7, // u either side of the centre line
      muzzle: 20, // u ahead of the craft
    },
    shock: {
      duration: 1.05, // s for which the wave destroys what its front reaches
      speed: 3000, // u/s the wave front travels ahead of the craft
      // s for which the wave is drawn. Past `duration` the ring runs on down
      // the track and fades, and does no harm.
      visual: 2.0,
      maxCharges: 5,
      perKills: 5, // every this many kills earns a shockwave charge
      // The wave is drawn as a stack of rings, front first, each this far
      // behind the one before, in these colours.
      rings: ["#f4fbff", "#7ff6ff", "#a98bff", "#e07bff"],
      ringGap: 70, // u
    },
    camera: {
      // The craft's size on screen comes from these alone; collision and
      // pickup radii are in track units and do not change with them. Set so
      // that, on a tube floor, the Vector spans about 0.22 of the screen
      // width with its centre 0.83 of the way down the play area, and the
      // tube's far end sits about 0.26 down, as in the reference footage before
      // its craft gets fins. Further back with a longer lens than before, so
      // the craft is smaller while things ahead of it are no smaller.
      distance: 260, // u from the camera to the craft
      // Height of the eye, in u below the tube's centre line (the floor is
      // R below it), before it follows the craft up a wall or a jump.
      eyeY: 0,
      // Screen row (px) of the point the camera looks straight at. Above the
      // middle of the play area, the view looks down the tube from above.
      horizon: 117,
      // Projection scale in px, by speed: zoomed in a little at a standstill,
      // `focal` at cruise, and a clearly wider view at full boost, easing
      // between them as the speed changes. Things ahead are never drawn
      // smaller than at `focal` (cruise) or `boostFocal` (boost).
      restFocal: 538,
      focal: 519,
      boostFocal: 444,
      rollRate: 7, // 1/s follow rates
      flatRoll: 0.28, // share of the craft's bank the camera rolls on flats
      // The view follows the craft sideways at this rate: low enough that
      // the craft moves on screen first and the view catches up.
      sideRate: 5,
      // Share of the craft's sideways position followed on the road, near
      // the centre line. Toward the rails the view follows more, so that the
      // craft's side is never further than sideReach (u) from the centre of
      // the view, however far the view lags: the whole craft stays on screen.
      sideFollow: 0.45,
      sideReach: 80,
      liftRate: 6,
      liftFollow: 0.5, // share of jump height followed
      // With a level camera the view shifts toward the craft in a tube by
      // these shares of its sideways position and its height above the floor.
      // Track is drawn up to `far` u from the camera, including parts of the
      // course out of order along it (a course that crosses over itself).
      far: 3400,
      // u added to a fork branch's distance when ordering what is drawn, so
      // where it overlaps the branch being driven it is drawn underneath.
      branchBehind: 300,
      tubeSideFollow: 0.3,
      tubeLiftFollow: 0.3,
    },
    track: {
      naturalSpeed: 1200, // u/s; the cruise speed the natural line is flown at
      portalBlend: 650, // u over which a road blends into a tunnel mouth
      starSpacing: 132, // u over which an authored row's drift is spread
      // On a course of star rows (course 1), the stars of a row are this
      // many seconds apart at naturalSpeed: 204 u.
      rowStarSeconds: 0.17,
      droneSpacing: 210,
      boostPad: { len: 180, width: 35 },
      gateGap: 0.46, // half-width of a gate opening, in lane units
      block: { len: 75, width: 23 },
      // The hands-off line must not be the safe line: every onLineEvery-th
      // tunnel obstacle or gate blocks the natural line. A gate on the line
      // sits so that even the narrowest vehicle's way through is gateOffLine
      // rad clear of the line. Every gate, on the line or not, leaves every
      // vehicle a way through at least gateMinWindow rad wide that it can
      // hold with full steer.
      onLineEvery: 2,
      gateOffLine: 0.15,
      gateMinWindow: 0.25,
      // Tunnel boost pads sit near the natural line: their authored lane
      // counts for only this share of laneOffset.
      padLaneShare: 0.3,
      // Stars. Courses marked `rows` keep their authored rows. All others get
      // single stars, one every starGapMin..starGapMax seconds of cruise
      // (the reference shows a median of 1.7 s), on the natural line in
      // tunnels. A star never sits where it would lead into an obstacle: it
      // moves starHazardRoom rad (tunnel) or starHazardLanes (road) aside,
      // or into a gate's opening, and so marks the way past.
      starGapMin: 1.2,
      starGapMax: 2.8,
      starHazardRoom: 0.9,
      starHazardLanes: 0.55,
      // A tunnel star's centre is at least starReachMargin rad inside the
      // angles the weakest-steering vehicle can hold there with full steer.
      // A star pulled back in for that still keeps a craft that takes it
      // starHazardGap units clear of the obstacle it was avoiding.
      starReachMargin: 0.0873, // 5 degrees
      starHazardGap: 10,
      // The star target is this share of a course's stars (the reference's
      // targets are about 0.9 of what the better of two expert runs collected).
      starTargetShare: 0.75,
    },
  };
  // An analog stick axis with its deadzone removed: 0 inside the deadzone,
  // then rising smoothly to +/-1 at full deflection.
  const deadzone = (x, zone) => {
    const size = Math.abs(x);
    if (!(size > zone)) return 0;
    return Math.sign(x) * Math.min(1, (size - zone) / (1 - zone));
  };
  // The first connected gamepad, or null. Some browsers throw here (a page
  // without permission, a sandboxed frame); that must not stop the game.
  const firstPad = (nav) => {
    try {
      const list = nav && nav.getGamepads ? nav.getGamepads() : [];
      return Array.from(list || []).find((g) => g && g.connected) || null;
    } catch {
      return null;
    }
  };
  // Which device steers. Each reports its own steering (-1 to 1) every frame,
  // and the one that moved last is the one that counts.
  class Steer {
    constructor() {
      this.device = "keys";
      this.value = { keys: 0, mouse: 0, pad: 0, touch: 0 };
      this.mark = { keys: 0, mouse: 0, pad: 0, touch: 0 }; // value when it last moved
    }
    report(device, v) {
      this.value[device] = v;
      if (Math.abs(v - this.mark[device]) > TUNING.input.moveThreshold) {
        this.mark[device] = v;
        this.device = device;
      }
    }
    // A device that is switched off or gone steers nothing.
    drop(device) {
      this.value[device] = this.mark[device] = 0;
      if (this.device === device) this.device = "keys";
    }
    get control() {
      return this.value[this.device];
    }
  }
  // How far open a tunnel's iris door is, 0 to 1, with the craft `ahead`
  // u short of it.
  const doorOpen = (ahead) => {
    const M = TUNING.mouth,
      t = clamp((M.openFrom - ahead) / (M.openFrom - M.openBy), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const safeWrite = (key, val) => {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  };
  return {
    W,
    H,
    PI,
    TAU,
    R,
    RS,
    STEP,
    clamp,
    lerp,
    mod,
    angle,
    rng,
    SHIPS,
    UPGRADES,
    SOUNDS,
    THEMES,
    TUNING,
    deadzone,
    firstPad,
    Steer,
    freshUp,
    stats,
    safeRead,
    safeWrite,
    doorOpen,
  };
})();
