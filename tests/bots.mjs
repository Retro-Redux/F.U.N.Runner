// Scripted players used by the tests (and later by the time-limit tool).
// A bot is a function (game) => ({ control, fire }) with control in -1..1,
// positive steering right.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const wrap = (a) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// Never steers, always fires.
export const noInputBot = () => ({ control: 0, fire: true });

// Steers toward the next star still ahead and always fires. In tunnels it also
// steers round an obstacle or through a gate opening that is in its way, as
// any player who can see the track would. With no star within LOOKAHEAD and
// nothing to avoid it lets go and rides wherever the track puts it.
const LOOKAHEAD = 1300;
const HAZARD_AHEAD = 650; // u; how early it reacts to a tunnel hazard
const HAZARD_ROOM = 0.8; // rad kept from the centre of a tunnel obstacle
const GATE_AHEAD = 1300; // u; a gate is seen from further off than traffic
const FORK_AHEAD = 1600; // u; how early it lines up for a fork's safer branch
const FORK_SIDE = 0.5; // share of the road's half-width it aims for there
const RS_BOT = 84; // the radius the craft rides at in a tunnel (TR.RS)
const GATE_AIM = 0.6; // share of the room a gate leaves the craft that it aims within
const HOLD_REACH = 0.95; // rad from the natural line that steering can hold
const HAZARDS = ["block", "armored", "drone", "gate", "mine", "crawler", "chaser"];
const ROAD_ROOM = 75; // u kept from the centre of a road obstacle
const WORKS_AHEAD = 600; // u; where it reads a construction zone's lane
const WORKS_MARGIN = 12; // u kept inside the clear lane's edges
const SHOT_ROOM = 45; // u kept from the line of a flyer's shot
// How hard the pilot steers. In a tunnel: `angle` per rad it is from where
// it wants to be, plus `spin` per rad/s it is turning, which steadies it.
// On the road: `side` per unit from where it wants to be, less `sideSpeed`
// per u/s it is already moving sideways.
export const PILOT = { angle: 4, spin: 0.75, side: 0.05, sideSpeed: 0.008 };
// The pilot both scripted players share. `see` is how far ahead, in units,
// it notices a star, an obstacle and a gate. `gain` scales how hard it
// steers for a given distance from where it wants to be.
const pilot = (game, see, gain = 1) => {
  const TR = game.TR;
  const p = game.p;
  const found = game.objects.find(
    (o) => o.kind === "star" && !o.dead && o.z > p.z + 5,
  );
  const star = found && found.z <= p.z + see.star ? found : null;
  if (p.tube) {
    // Where the bot is heading: the star, or the line it would ride anyway.
    let target = star && star.env === "tube" ? star.a : null;
    // The nearest obstacle and the nearest gate in sight. When the gate
    // comes first, the bot still starts round the obstacle beyond it, as
    // far as the gate's opening lets it.
    const inSight = game.objects.filter(
        (o) =>
          HAZARDS.includes(o.kind) &&
          !o.dead &&
          o.env === "tube" &&
          o.z + (o.len || 0) > p.z - 20 &&
          o.z < p.z + (o.kind === "gate" ? see.gate : see.hazard),
      ),
      nearest = (list) =>
        list.reduce((a, o) => (!a || o.z < a.z ? o : a), null),
      // A drone signalling a lane change is taken to be where it is going.
      heading = (o) => o && (o.toA === undefined ? o : { ...o, a: o.toA }),
      hazard = heading(nearest(inSight)),
      block = heading(nearest(inSight.filter((o) => o.kind !== "gate"))),
      gate = hazard && hazard.kind === "gate" ? hazard : null;
    if (block) {
      const hazard = block;
      const heading = target ?? Math.PI / 2 + game.track.naturalAngle(hazard.z);
      const ahead = wrap(heading - hazard.a); // where it wants to be
      const now = wrap(p.a - hazard.a); // where it is
      if (
        Math.abs(ahead) < HAZARD_ROOM ||
        Math.abs(now) < HAZARD_ROOM ||
        Math.sign(ahead) !== Math.sign(now)
      ) {
        // Pass on the side it is already on, never across the obstacle,
        // unless that side cannot be held against the bend: then pass on
        // the side the bend pushes toward.
        const line = Math.PI / 2 + game.track.naturalAngle(hazard.z);
        const spot = (side) => hazard.a + side * HAZARD_ROOM;
        const holdable = (side) =>
          Math.abs(wrap(spot(side) - Math.PI / 2)) <= 1.4 &&
          Math.abs(wrap(spot(side) - line)) <= HOLD_REACH;
        let side = Math.abs(now) > 0.05 ? Math.sign(now) : 1;
        if (!holdable(side)) {
          if (holdable(-side)) side = -side;
          else if (
            Math.abs(wrap(spot(-side) - line)) <
            Math.abs(wrap(spot(side) - line))
          )
            side = -side;
        }
        target =
          Math.sign(ahead) === side && Math.abs(ahead) >= HAZARD_ROOM
            ? heading
            : spot(side);
      }
    }
    if (gate) {
      // Aim well inside the part of the opening the craft fits through.
      const heading = target ?? Math.PI / 2 + game.track.naturalAngle(gate.z),
        ahead = wrap(heading - gate.a),
        room =
          TR.gateRoom(TR.gateOpening(game.track, gate), game.halfWidth) *
          GATE_AIM;
      if (Math.abs(ahead) > room) target = gate.a + clamp(ahead, -room, room);
    }
    // A road gate just past the tunnel mouth: leave the tunnel lined up
    // with its opening, since there is no time to do it afterwards.
    if (!hazard) {
      const gate = game.objects.find(
        (o) =>
          o.kind === "gate" &&
          o.env === "flat" &&
          o.z > p.z &&
          o.z < p.z + see.gate,
      );
      if (gate) {
        const opening = TR.gateOpening(game.track, gate),
          room = TR.gateRoom(opening, game.halfWidth) * GATE_AIM,
          now = RS_BOT * Math.cos(p.a),
          x = opening.centre + clamp(now - opening.centre, -room, room);
        target = Math.PI / 2 - Math.asin(clamp(x / RS_BOT, -0.9, 0.9));
      }
    }
    if (target === null) return { control: 0, fire: true };
    // Positive control lowers the tunnel angle, so steer by the angle error
    // and damp with the current spin.
    return {
      control: clamp(
        gain * (PILOT.angle * wrap(p.a - target) + PILOT.spin * p.w),
        -1,
        1,
      ),
      fire: true,
    };
  }
  // On the road: head for the star, or hold position, but keep out of the
  // way of obstacles and inside gate openings.
  let targetX = star && star.env === "flat" ? star.x : null;
  const half = game.track.roadProfile(p.z).w - 16;
  // A construction zone: keep to its clear lane, a little ahead of where
  // it is now, so as to be in it on arrival.
  for (const works of [
    game.track.worksAt(p.z + WORKS_AHEAD),
    game.track.worksAt(p.z),
  ]) {
    if (!works) continue;
    const room = works.half - WORKS_MARGIN;
    if (targetX === null) targetX = works.centre;
    else if (Math.abs(targetX - works.centre) > room)
      targetX = works.centre + clamp(targetX - works.centre, -room, room);
  }
  // The nearest thing in the way: traffic, a gate, or a flyer's shot.
  // A flyer taking aim has marked where its shot will land: that is a shot.
  const aimed = game.objects
    .filter((o) => o.kind === "flyer" && o.aimX !== undefined && !o.dead)
    .map((o) => ({ kind: "shot", z: o.z, x: o.aimX, env: "flat" }));
  let hazard = [...game.objects, ...aimed]
    .filter(
      (o) =>
        (HAZARDS.includes(o.kind) || o.kind === "shot") &&
        !o.dead &&
        o.env === "flat" &&
        o.z + (o.len || 0) > p.z - 20 &&
        o.z < p.z + (o.kind === "gate" ? see.gate : see.hazard),
    )
    .reduce((a, o) => (!a || o.z < a.z ? o : a), null);
  // A drone signalling a lane change is taken to be where it is going.
  if (hazard && hazard.toX !== undefined) hazard = { ...hazard, x: hazard.toX };
  if (hazard) {
    const heading = targetX ?? p.sx;
    if (hazard.kind === "gate") {
      const opening = TR.gateOpening(game.track, hazard),
        room = TR.gateRoom(opening, game.halfWidth) * GATE_AIM;
      if (Math.abs(heading - opening.centre) > room)
        targetX = opening.centre + clamp(heading - opening.centre, -room, room);
    } else {
      const room = hazard.kind === "shot" ? SHOT_ROOM : ROAD_ROOM;
      if (
        Math.abs(heading - hazard.x) < room ||
        Math.abs(p.sx - hazard.x) < room ||
        Math.sign(heading - hazard.x) !== Math.sign(p.sx - hazard.x)
      ) {
        let side = Math.sign(p.sx - hazard.x) || 1;
        if (Math.abs(hazard.x + side * room) > half) side = -side;
        targetX =
          Math.sign(heading - hazard.x) === side &&
          Math.abs(heading - hazard.x) >= room
            ? heading
            : hazard.x + side * room;
      }
    }
  }
  // Whatever else it is doing, it must fit through the next gate: a gate
  // costs far more than a shot. If it is dodging something, it dodges to
  // whichever edge of its way through the gate is further from that thing.
  const gateAhead = game.objects.find(
    (o) =>
      o.kind === "gate" &&
      o.env === "flat" &&
      o.z > p.z - 20 &&
      o.z < p.z + see.gate,
  );
  if (gateAhead && hazard && hazard !== gateAhead) {
    const opening = TR.gateOpening(game.track, gateAhead),
      room = TR.gateRoom(opening, game.halfWidth) - 0.5,
      low = opening.centre - room,
      high = opening.centre + room,
      wanted = targetX ?? p.sx;
    if (wanted < low || wanted > high)
      targetX =
        Math.abs(low - hazard.x) > Math.abs(high - hazard.x) ? low : high;
  }
  // A fork in sight: be well over on the side of its safer branch by the
  // split, whatever else it was after.
  const fork = (game.track.forks || []).find(
    (f) => f.z0 > p.z && f.z0 < p.z + FORK_AHEAD,
  );
  if (fork) {
    const want = (fork.safe ? 1 : -1) * FORK_SIDE * half;
    if (targetX === null || Math.sign(targetX) !== Math.sign(want))
      targetX = want;
  }
  if (targetX === null) return { control: 0, fire: true };
  // Stop short of the rails: a star near one can be taken from beside it.
  const reach = game.roadLimit(p.z) - 6;
  targetX = clamp(targetX, -reach, reach);
  return {
    control: clamp(
      gain * ((targetX - p.sx) * PILOT.side - p.vx * PILOT.sideSpeed),
      -1,
      1,
    ),
    fire: true,
  };
};
export const lineBot = (game) =>
  pilot(game, { star: LOOKAHEAD, hazard: HAZARD_AHEAD, gate: GATE_AHEAD });

// A player with ordinary human limits, for reports. It flies as lineBot does
// but:
// - it sees only `lookahead` seconds of track ahead at its present speed;
// - what it decides reaches the controls `delay` seconds later;
// - its hand is off by up to `precision` either way (of full steer, which is
//   1) whenever it is steering, a new error each `delay`.
// The error comes from the bot's own seeded numbers, never the game's, so a
// run repeats exactly. Each run needs its own bot: sloppyBot() makes one.
// - it steers more gently than lineBot, by `gain` for its vehicle. With a
//   reaction delay, lineBot's firm hand overshoots and swings from side to
//   side. These gains are the ones that keep it closest to the line it is
//   aiming for in each vehicle (found by a sweep over whole courses and
//   three seeds, 2026-12-14); a lighter craft needs a lighter touch. The
//   sweep was run again after playtest pass 1 gave the craft their steering
//   weight: these gains were still the best, or within 4% of it, and were
//   left alone.
export const SLOPPY = {
  delay: 0.18,
  lookahead: 0.8,
  precision: 0.1,
  gain: { VECTOR: 0.15, VIPER: 0.12, BULWARK: 0.2 },
};
export const sloppyBot = (limits = SLOPPY, seed = 1) => {
  const queue = [];
  let error = 0,
    held = 0,
    state = seed >>> 0;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return (game) => {
    const step = game.TR.STEP,
      lag = Math.round(limits.delay / step),
      far = limits.lookahead * game.p.v;
    queue.push(
      pilot(
        game,
        { star: far, hazard: far, gate: far },
        limits.gain?.[game.ship.name] ?? 1,
      ).control,
    );
    const decided = queue.length > lag ? queue.shift() : 0;
    if (--held <= 0) {
      held = Math.max(1, lag);
      error = (2 * random() - 1) * limits.precision;
    }
    return {
      control: decided ? clamp(decided + error, -1, 1) : 0,
      fire: true,
    };
  };
};

// Play one campaign course from the start line with the given bot.
// With `clock` false the run is not timed: it shows how long the bot needs.
export function runBot(
  TR,
  course,
  bot,
  ship = 0,
  endless = false,
  clock = true,
) {
  const game = new TR.Game();
  game.shipIndex = ship;
  game.newRun(endless);
  game.index = course;
  game.loadTrack();
  game.mode = "play";
  const limit = game.track.time;
  let hits = 0;
  let steps = 0;
  const maxSteps = Math.ceil((clock ? limit + 60 : 600) / TR.STEP);
  while (game.mode === "play" && steps < maxSteps) {
    if (!clock) game.time = 999;
    const { control, fire } = bot(game);
    game.update(TR.STEP, control, fire);
    for (const e of game.events) if (e.type === "hit") hits++;
    game.events.length = 0;
    steps++;
  }
  return {
    course: String(course + 1),
    name: game.track.name,
    finished: game.mode === "service",
    limit,
    length: game.track.len,
    seconds: steps * TR.STEP,
    timeLeft: game.time,
    stars: game.stars,
    starTotal: game.track.starTotal,
    target: game.track.target,
    choice: game.track.choice, // the branch taken at each fork, if any
    hits,
    kills: game.kills,
    credits: game.mode === "service" ? game.reward.credits : 0,
    medal: game.mode === "service" ? game.reward.medal : null,
    lines: game.mode === "service" ? game.reward.lines : [],
  };
}

// One line per run. A row may carry `versus`, another run's credits to
// show this run's against (noInputBot against lineBot).
export function botTable(rows) {
  const lines = [
    "bot        course  finished  time left  stars (target/total)  hits  medal   credits",
  ];
  for (const r of rows)
    lines.push(
      [
        r.bot.padEnd(10),
        String(r.course).padEnd(7),
        (r.finished ? "yes" : "NO").padEnd(9),
        (r.timeLeft.toFixed(1) + " s").padEnd(10),
        `${r.stars} (${r.target}/${r.starTotal})`.padEnd(22),
        String(r.hits).padEnd(5),
        (r.medal || "-").padEnd(7),
        r.versus
          ? `${r.credits} of lineBot's ${r.versus} (${Math.round((100 * r.credits) / r.versus)}%)`
          : r.credits,
      ].join(" "),
    );
  return lines.join("\n");
}

// Two bots' runs of the same courses, side by side: one line per course.
export function pairTable(pairs, left = "lineBot", right = "sloppyBot") {
  const cell = (r) =>
    [
      (r.finished ? r.timeLeft.toFixed(1) + " s" : "OUT").padEnd(7),
      `${r.stars}/${r.target}`.padEnd(8),
      String(r.hits).padEnd(5),
      (r.medal || "-").padEnd(7),
      String(r.credits).padEnd(7),
    ].join(" ");
  const head = "left    stars    hits  medal   credits";
  const lines = [
    `course  ${left.padEnd(head.length)}  | ${right}`,
    `        ${head}  | ${head}`,
  ];
  // An optional fourth entry is a note printed after the row.
  for (const [course, a, b, note] of pairs)
    lines.push(
      `${course.padEnd(7)} ${cell(a)} | ${cell(b)}${note ? " | " + note : ""}`,
    );
  return lines.join("\n");
}

// A whole campaign with upgrades carried forward, for reports.
// A build is the order a player of that bent buys upgrades in. After each
// course the bot buys the next upgrade on its list (each one up to its top
// level before the next) and keeps buying while it can pay; it never skips
// ahead, so it saves when the next one costs too much. "balanced" has no
// list: it buys whichever upgrade is at the lowest level, the cheapest of
// equals.
export const BUILDS = {
  speed: ["engine", "boost", "steering", "armor", "laser"],
  handling: ["steering", "engine", "boost", "armor", "laser"],
  combat: ["laser", "armor", "engine", "steering", "boost"],
  balanced: null,
};
export function runCampaign(TR, bot, ship = 0, build = "balanced") {
  const game = new TR.Game();
  game.shipIndex = ship;
  game.newRun(false);
  const top = 3;
  const wanted = () => {
    const open = TR.UPGRADES.map((u, i) => i).filter(
      (i) => game.up[TR.UPGRADES[i].key] < top,
    );
    if (!open.length) return -1;
    const order = BUILDS[build];
    if (order)
      return open.find(
        (i) => TR.UPGRADES[i].key === order.find((k) => game.up[k] < top),
      );
    return open.reduce((a, i) => {
      const la = game.up[TR.UPGRADES[a].key],
        li = game.up[TR.UPGRADES[i].key];
      return li < la || (li === la && game.cost(i) < game.cost(a)) ? i : a;
    });
  };
  const rows = [];
  for (let course = 0; course < TR.courses.length; course++) {
    game.index = course;
    game.loadTrack();
    game.mode = "play";
    // A bot that keeps its own state (sloppyBot) is made afresh per course.
    const play = bot.length === 0 ? bot() : bot;
    const limit = game.track.time,
      level = { ...game.up };
    let hits = 0;
    for (
      let i = 0;
      game.mode === "play" && i < Math.ceil((limit + 60) / TR.STEP);
      i++
    ) {
      const { control, fire } = play(game);
      game.update(TR.STEP, control, fire);
      for (const e of game.events) if (e.type === "hit") hits++;
      game.events.length = 0;
    }
    const finished = game.mode === "service";
    const row = {
      course: String(course + 1),
      finished,
      limit,
      timeLeft: game.time,
      stars: game.stars,
      target: game.track.target,
      starTotal: game.track.starTotal,
      hits,
      kills: game.kills,
      credits: finished ? game.reward.credits : 0,
      medal: finished ? game.reward.medal : null,
      level, // upgrade levels the course was flown with
      bought: [],
    };
    if (finished) {
      game.openShop();
      for (let i = wanted(); i >= 0 && game.buy(i); i = wanted()) {
        row.bought.push(
          `${TR.UPGRADES[i].name} ${game.up[TR.UPGRADES[i].key]}`,
        );
        game.install = null; // no need to watch it being fitted
      }
    }
    row.bank = game.credits;
    rows.push(row);
    game.events.length = 0;
  }
  return rows;
}
