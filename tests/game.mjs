import fs from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
import {
  noInputBot,
  lineBot,
  sloppyBot,
  SLOPPY,
  runBot,
  runCampaign,
  BUILDS,
  botTable,
  pairTable,
} from "./bots.mjs";
// A stand-in for the browser's storage, so that saved settings can be tested.
const stored = {};
const context = vm.createContext({
  console,
  localStorage: {
    getItem: (k) => (k in stored ? stored[k] : null),
    setItem: (k, v) => (stored[k] = String(v)),
  },
});
for (const n of ["core", "tracks", "game", "vehicle", "render", "panel"])
  vm.runInContext(fs.readFileSync(`src/${n}.js`, "utf8"), context);
const TR = vm.runInContext("TR", context);
let count = 0;
const check = (v, msg) => {
  assert.ok(v, msg);
  count++;
};
for (let i = 0; i < 6; i++) {
  const t = TR.makeTrack(i);
  check(t.starTotal >= t.target, "reachable target");
  check(t.segs.at(-1).type === "flat", "flat service approach");
  check(
    t.objects.every((o) => o.z <= t.len || o.kind === "servicepad"),
    "objects in bounds",
  );
  for (const s of t.segs.slice(1)) {
    let a = t.path(s.z0 - 0.001),
      b = t.path(s.z0 + 0.001);
    check(Math.hypot(a.x - b.x, a.y - b.y) < 0.01, "continuous track");
  }
}
for (let i = 0; i < 12; i++) {
  let a = TR.makeTrack(i, true, 123),
    b = TR.makeTrack(i, true, 123);
  check(
    JSON.stringify(a.objects) === JSON.stringify(b.objects),
    "endless deterministic",
  );
  check(a.starTotal >= a.target, "endless goal");
}
for (let ship = 0; ship < 3; ship++) {
  const g = new TR.Game();
  g.shipIndex = ship;
  g.newRun(false);
  g.launch();
  // No countdown: the race and the clock start at once, from a standstill,
  // and the craft is at cruise within TUNING.launch.seconds.
  check(
    g.mode === "play" && g.p.v === 0 && g.playClock === 0,
    "a launch starts the race at once, from a standstill",
  );
  let upAt = null;
  for (let i = 0; i < 350; i++) {
    g.update(TR.STEP);
    if (upAt === null && g.p.v >= g.stat.speed - 1e-6) upAt = g.playClock;
  }
  check(
    upAt !== null && upAt <= TR.TUNING.launch.seconds + 0.01,
    "vehicle " + ship + " reaches cruise within the launch time (" + upAt + " s)",
  );
  let p = g.p;
  for (let i = 0; i < Math.ceil(90 / TR.STEP) && g.mode === "play"; i++) {
    const c = lineBot(g);
    g.update(TR.STEP, c.control, c.fire);
  }
  check(g.mode === "service", "lineBot finishes course 1 in vehicle " + ship);
  const s = g.stat.speed;
  g.credits = 10000;
  check(!g.buy(0), "shop is shut during the tally");
  g.action(); // skip the tally
  g.action(); // open the shop
  g.update(2);
  check(g.buy(0), "purchase engine");
  check(g.stat.speed > s, "upgrade stat");
  check(!g.buy(1), "installation lock");
  g.update(2);
  check(!g.install, "installation completion");
  for (let i = 1; i < 5; i++) {
    check(g.buy(i), "purchase " + i);
    g.update(2);
  }
  const mesh = TR.mesh(g.ship, g.up, null, 0, false);
  check(
    mesh.length > TR.mesh(g.ship, TR.freshUp(), null, 0, false).length,
    "visible parts",
  );
  g.next();
  check(
    g.mode === "map" && g.index === 1 && g.up.engine === 1,
    "persist upgrades",
  );
  g.launch();
  for (let i = 0; i < 350; i++) g.update(TR.STEP);
  g.time = 0.001;
  g.update(TR.STEP);
  // Out of time: a retry of the same course is offered for 15 s, then the
  // game-over menu takes its place.
  check(g.mode === "retry", "timeout offers a retry");
  const offer = TR.TUNING.retry.seconds;
  let counts = 0;
  g.events.length = 0;
  for (let i = 0; i < 120 * (offer - 0.5); i++) g.update(TR.STEP);
  counts = g.events.filter((e) => e.type === "count").length;
  check(g.mode === "retry" && counts === offer - 1, "the offer counts down");
  for (let i = 0; i < 120; i++) g.update(TR.STEP);
  check(g.mode === "over", "then falls back to the game-over menu");
  g.restart();
  check(g.mode === "map" && g.up.engine === 1, "retry retains upgrades");
  g.launch();
  for (let i = 0; i < 350; i++) g.update(TR.STEP);
  g.time = 0.001;
  g.update(TR.STEP);
  g.action();
  check(
    g.mode === "map" && g.index === 1 && g.up.engine === 1,
    "taking the offer restarts the same course",
  );
}
// Road/tunnel joins share the exact low-poly floor and rail vertices.
for (let i = 0; i < 6; i++) {
  const t = TR.makeTrack(i);
  for (let j = 1; j < t.segs.length; j++) {
    const a = t.segs[j - 1],
      b = t.segs[j],
      z = b.z0;
    if (a.type === b.type) {
      if (a.type === "flat") {
        const l = t.roadCross(z, a),
          r = t.roadCross(z, b);
        check(
          l.pts.every(
            (p, k) => Math.hypot(p[0] - r.pts[k][0], p[1] - r.pts[k][1]) < 1e-7,
          ),
          "flat seam",
        );
      }
      continue;
    }
    const road = a.type === "flat" ? a : b,
      q = t.roadCross(z, road);
    check(
      [...q.pts, q.rail(-1), q.rail(1)].every(
        ([x, y]) => Math.abs(Math.hypot(x, y) - TR.R) < 1e-7,
      ),
      "portal exact ring vertices",
    );
  }
}
// Measure unobstructed runs (without boost) for each base vehicle.
for (let i = 0; i < 6; i++) {
  for (let j = 0; j < 3; j++) {
    const g = new TR.Game();
    g.shipIndex = j;
    g.newRun(false);
    g.index = i;
    g.loadTrack();
    g.mode = "play";
    g.objects = g.objects.filter((o) => o.kind === "checkpoint");
    let n = 0;
    while (g.mode === "play" && n < 120 * 95) {
      g.time = 99; // not timed: this measures the course
      g.update(TR.STEP);
      n++;
    }
    check(
      g.mode === "service" && n * TR.STEP >= 30 && n * TR.STEP <= 90,
      "base duration in range " + i + "/" + j,
    );
  }
}
// Aggressive idealized Viper run, collecting every boost, with progressively upgraded engine.
for (let i = 0; i < 6; i++) {
  const g = new TR.Game();
  g.shipIndex = 1;
  g.newRun(false);
  g.index = i;
  g.up.engine = Math.min(i, 3);
  g.up.boost = Math.min(i, 3);
  g.loadTrack();
  g.mode = "play";
  const pads = g.objects.filter((o) => o.kind === "boost");
  g.objects = g.objects.filter((o) => o.kind === "checkpoint");
  let n = 0,
    k = 0;
  while (g.mode === "play" && n < 120 * 95) {
    if (pads[k] && g.p.z >= pads[k].z) {
      g.p.boost = g.boostTime;
      k++;
    }
    g.time = 99;
    g.update(TR.STEP);
    n++;
  }
  check(
    g.mode === "service" && n * TR.STEP >= 30 && n * TR.STEP <= 90,
    "boosted duration in range " + i,
  );
}
// The standalone page must be exactly what build.mjs makes from the source.
{
  const template = fs.readFileSync("index.template.html", "utf8");
  const scripts = [
    "core",
    "tracks",
    "game",
    "audio",
    "vehicle",
    "render",
    "panel",
    "main",
  ]
    .map((n) => fs.readFileSync(`src/${n}.js`, "utf8"))
    .join("\n");
  check(
    fs.readFileSync("index.html", "utf8") ===
      template.replace("<!-- SCRIPTS -->", `<script>\n${scripts}\n</script>`),
    "index.html matches the source (run node build.mjs)",
  );
}
// Effects draw from a seeded stream, so two runs are identical in every detail.
{
  const play = () => {
    const g = new TR.Game();
    g.newRun(false);
    g.mode = "play";
    for (let i = 0; i < 120 * 12; i++)
      g.update(TR.STEP, Math.sin(i / 40), true);
    return JSON.stringify([g.p, g.fx, g.score]);
  };
  check(play() === play(), "deterministic simulation including effects");
}
// ---- The track in space (playtest pass 2) ----
{
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Every course: the track's own frame is a set of unit vectors at right
  // angles, and the centre line moves forward by the distance travelled.
  for (let i = 0; i < TR.courses.length; i++) {
    const t = TR.makeTrack(i);
    let worst = 0;
    for (let z = 0; z < t.len; z += 997) {
      const q = t.path(z),
        n = t.path(z + 10);
      worst = Math.max(
        worst,
        Math.abs(dot(q.f, q.f) - 1),
        Math.abs(dot(q.r, q.r) - 1),
        Math.abs(dot(q.d, q.d) - 1),
        Math.abs(dot(q.f, q.r)),
        Math.abs(dot(q.f, q.d)),
        Math.abs(dot(q.r, q.d)),
        Math.abs(Math.hypot(n.x - q.x, n.y - q.y, n.z - q.z) - 10),
      );
    }
    check(worst < 0.01, `course ${i + 1}: the track's frame and length hold`);
  }
  // A course can turn right round and cross over itself: a road climbing
  // through a 270 degree turn passes over its own approach, high enough to
  // clear a tunnel, and from the approach the bridge is in view.
  const saved = TR.courses[0];
  TR.courses[0] = {
    name: "CROSSOVER",
    hint: "",
    theme: 0,
    target: 1,
    segs: [
      { type: "flat", l: 2600, w: 145 },
      { type: "flat", l: 4240, w: 145, turn: 1.5 * Math.PI, rise: -0.14, bridge: true },
      { type: "flat", l: 2400, w: 145, rise: 0.14, bridge: true },
      { type: "flat", l: 2400, w: 145 },
    ],
    events: [],
  };
  const t = TR.makeTrack(0);
  TR.courses[0] = saved;
  const q = t.path(2600 + 4240);
  check(
    Math.abs(q.heading - 1.5 * Math.PI) < 1e-9,
    "a 270 degree turn leaves the track heading back across its approach",
  );
  let gap = Infinity,
    over = 0,
    cross = 0;
  for (let z = 2600 + 4240; z < t.len; z += 20) {
    const p = t.path(z);
    for (let y = 0; y <= 2600; y += 20) {
      const a = t.path(y),
        d = Math.hypot(p.x - a.x, p.z - a.z);
      if (d < gap) [gap, over, cross] = [d, a.y - p.y, z];
    }
  }
  check(
    gap < 30 && over > 2 * TR.R,
    `it crosses its approach (${gap.toFixed(0)} u apart on the map) ${over.toFixed(0)} u above it`,
  );
  const g = new TR.Game();
  g.newRun(false);
  g.loadTrack();
  g.track = t;
  g.objects = [];
  g.p.z = 600;
  const view = new TR.Renderer({ getContext: () => ({}) });
  view.setCamera(g);
  const seen = view.project(cross, 0, 0);
  check(
    seen && seen[0] > 0 && seen[0] < TR.W && seen[1] < TR.TUNING.camera.horizon,
    "from the approach the bridge is in view, above the horizon row",
  );
}
// ---- Phase 1: tunnel model and camera ----
const DEG = Math.PI / 180;
const around = (g) => TR.angle(g.p.a, Math.PI / 2); // rad from the floor, + = left wall
// A game in play on a course with nothing to hit.
const clearCourse = (course, ship = 0) => {
  const g = new TR.Game();
  g.shipIndex = ship;
  g.newRun(false);
  g.index = course;
  g.loadTrack();
  g.mode = "play";
  g.objects = [];
  return g;
};
// The same, held on a straight piece of tunnel at cruise speed: the path's
// bend is zeroed and the craft is put back at the same spot every step.
const straightTube = (ship = 0, up = {}) => {
  const g = clearCourse(0, ship);
  Object.assign(g.up, up);
  const tube = g.track.segs.find((s) => s.type === "tube");
  const z = (tube.z0 + tube.z1) / 2;
  const path = g.track.path;
  g.track.path = (at) => ({ ...path(at), bend: 0 });
  Object.assign(g.p, { z, tube: true, a: Math.PI / 2, w: 0, v: g.stat.speed });
  // `analog`: the input is a stick's, which steers without the key ramp.
  g.hold = (control, boosted = false, analog = false) => {
    g.p.z = z;
    g.time = 99;
    if (boosted) g.p.boost = 4; // held in the full-speed part of a boost
    g.update(TR.STEP, control, false, analog);
  };
  return g;
};
// ---- Enemy models and fire (playtest pass 2) ----
{
  for (const kind of ["drone", "armored", "block", "mine", "flyer", "chaser", "crawler"])
    check(
      TR.enemyMesh({ kind, z: 0 }, 0).length >= 5,
      `${kind}: drawn as a model of its own`,
    );
  const L = TR.TUNING.look,
    themeColours = new Set(
      TR.THEMES.flatMap((th) =>
        Object.values(th).flatMap((v) => (Array.isArray(v) ? v : [v])),
      ),
    );
  check(
    L.playerFire !== L.enemyFire &&
      !themeColours.has(L.playerFire) &&
      !themeColours.has(L.enemyFire),
    "the craft's fire and enemy fire have colours of their own",
  );
}
// ---- Enemy behaviours (playtest pass 2) ----
// A lane-changing drone signals the side it will move to for the whole
// warning time before it moves, then ends up in its other lane.
{
  const L = TR.TUNING.traffic.laneChange;
  const g = clearCourse(1);
  const road = g.track.segs.find((s) => s.type === "flat" && s.l > 2500);
  const z = road.z0 + 200;
  const o = {
    kind: "drone",
    z: z + 900,
    lane: 0.5,
    hp: 1,
    move: 0.3,
    wake: 2000,
    until: road.z1,
    changes: true,
  };
  g.track.place(o);
  g.objects = [o];
  Object.assign(g.p, { z, tube: false, x: -100 });
  let signalled = null,
    moved = null;
  const start = o.x;
  for (let i = 0; i < 120 * (L.every + 0.3) && o.z < road.z1 - 5; i++) {
    g.time = 99;
    g.update(TR.STEP);
    g.p.x = -100;
    g.p.z = z; // held back, so the drone stays ahead
    if (o.signal && signalled === null) signalled = g.playClock;
    if (Math.abs(o.x - start) > 1 && moved === null) moved = g.playClock;
  }
  check(
    signalled !== null &&
      moved !== null &&
      moved - signalled >= L.tell - 0.02 &&
      Math.abs(o.lane - (0.5 - L.shift)) < 1e-9,
    `a drone signals ${L.tell} s before it changes lane, then changes it`,
  );
}
// A moving armoured truck flashes its tail lights, then drops a mine in its
// lane behind it; at most `max`, and none while the craft is close behind.
{
  const M = TR.TUNING.traffic.mines;
  const g = clearCourse(2);
  const road = g.track.segs.find((s) => s.type === "flat" && s.l > 3000);
  const z = road.z0 + 100;
  const truck = {
    kind: "armored",
    z: z + 1500,
    lane: 0.4,
    hp: 99,
    len: 75,
    move: 0.6,
    wake: 3000,
    until: road.z1 - 50,
    mines: true,
  };
  g.track.place(truck);
  g.objects = [truck];
  Object.assign(g.p, { z, tube: false, x: -100 });
  let flashed = false;
  for (let i = 0; i < 120 * 6; i++) {
    g.time = 99;
    g.update(TR.STEP);
    Object.assign(g.p, { z, x: -100 }); // held well back
    if (truck.dropping) flashed = true;
  }
  const mines = g.objects.filter((o) => o.kind === "mine");
  check(
    flashed &&
      mines.length === M.max &&
      mines.every((m) => m.lane === truck.lane),
    `a truck flashes, then drops ${M.max} mines in its lane`,
  );
  const near = clearCourse(2);
  const t2 = { ...truck, z: z + 1500, dropped: 0, driven: 0 };
  near.track.place(t2);
  near.objects = [t2];
  Object.assign(near.p, { z: t2.z - M.minGap + 200, tube: false });
  for (let i = 0; i < 120 * 2; i++) {
    near.time = 99;
    near.update(TR.STEP);
    near.p.z = t2.z - M.minGap + 200;
  }
  check(
    !near.objects.some((o) => o.kind === "mine"),
    "no mine is dropped while the craft is close behind",
  );
}
// A flyer marks a target line where the craft is, then its shot lands on it.
{
  const F = TR.TUNING.flyer;
  const g = clearCourse(2);
  const road = g.track.segs.find((s) => s.type === "flat" && s.l > 3000);
  const z = road.z0 + 100;
  const flyer = {
    kind: "flyer",
    z: z + 600,
    lane: 0,
    hp: F.hp,
    height: F.height,
    until: road.z1,
    cool: 1,
    env: "flat",
  };
  g.objects = [flyer];
  Object.assign(g.p, { z, tube: false, x: 40 });
  let aimed = null,
    shot = null;
  for (let i = 0; i < 120 * 1.2 && !shot; i++) {
    g.time = 99;
    g.update(TR.STEP);
    if (aimed === null && flyer.aimX !== undefined) aimed = flyer.aimX;
    if (aimed !== null) g.p.x = -40; // step off the line after it appears
    shot = g.objects.find((o) => o.kind === "shot");
  }
  check(
    aimed !== null && shot && Math.abs(shot.x - aimed) < 1e-6,
    "a flyer's shot lands on the target line it marked",
  );
}
// A chaser comes up from behind once the craft passes its mark, cuts into
// the craft's lane ahead of it and slows; until then it cannot be hit.
{
  const C = TR.TUNING.chaser;
  const g = clearCourse(5);
  const o = g.track.objects.find((q) => q.kind === "chaser");
  check(!!o, "course 6 has a chaser");
  g.objects = [{ ...o }];
  const c = g.objects[0];
  Object.assign(g.p, { z: o.z - 200, tube: false, x: 30, v: g.stat.speed });
  const states = [];
  for (let i = 0; i < 120 * 5 && !c.dead; i++) {
    g.time = 99;
    g.update(TR.STEP);
    g.p.x = 30;
    if (states.at(-1) !== c.state) states.push(c.state);
    if (c.state === "ahead") break;
  }
  check(
    states.join() === ["behind", "cut", "ahead"].join() &&
      Math.abs(c.x - c.cutTo * (g.track.roadProfile(c.z).w - 16)) < 1e-6 &&
      c.z > g.p.z,
    "a chaser overtakes, then cuts into the craft's lane ahead of it",
  );
}
// A wall crawler sweeps the wall about the natural line once the craft is
// near, and says where it will be when the craft reaches it.
{
  const C = TR.TUNING.crawler;
  const g = clearCourse(3);
  const o = g.track.objects.find((q) => q.kind === "crawler");
  check(!!o, "course 4 has a wall crawler");
  g.objects = [{ ...o }];
  const c = g.objects[0];
  const z = o.z - C.wake + 10;
  Object.assign(g.p, { z, tube: true, a: Math.PI / 2, w: 0 });
  let low = Infinity,
    high = -Infinity;
  for (let i = 0; i < 120 * 6; i++) {
    g.time = 99;
    g.update(TR.STEP);
    g.p.z = z;
    const off = TR.angle(c.a, Math.PI / 2) - g.track.naturalAngle(c.z);
    low = Math.min(low, off);
    high = Math.max(high, off);
  }
  check(
    high - low > C.sweep * 1.8 && high <= C.sweep + 1e-9 && c.toA !== undefined,
    "a wall crawler sweeps the wall either side of the natural line",
  );
}
// Every few kills earn a shockwave charge.
{
  const S = TR.TUNING.shock;
  const g = clearCourse(1);
  g.charges = 0;
  for (let i = 0; i < S.perKills; i++)
    g.destroy({ kind: "drone", z: g.p.z + 100, x: 0, y: 0 });
  check(
    g.kills === S.perKills && g.charges === 1,
    `${S.perKills} kills earn a shockwave charge`,
  );
}
// Readability: every object colour stands out at least 3:1 against every
// surface it can appear on, in every theme; no surface uses an object's
// colour.
{
  const lum = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };
  const L = TR.TUNING.look,
    objects = {
      ...L.roles,
      ...Object.fromEntries(Object.entries(L.enemy).map(([k, v]) => ["enemy " + k, v])),
      "enemy fire": L.enemyFire,
      "craft fire": L.playerFire,
    };
  let worst = Infinity,
    where = "";
  for (const th of TR.THEMES)
    for (const surface of [...th.road, ...th.wall, th.stripe])
      for (const [name, colour] of Object.entries(objects)) {
        const r = ratio(colour, surface);
        if (r < worst) [worst, where] = [r, `${name} on ${th.name} ${surface}`];
      }
  check(
    worst >= 3,
    `every object colour stands out 3:1 on every surface (lowest ${worst.toFixed(2)}: ${where})`,
  );
  const surfaces = new Set(
    TR.THEMES.flatMap((th) => [...th.road, ...th.wall, th.stripe, th.rim, th.land]),
  );
  check(
    Object.values(objects).every((c) => !surfaces.has(c)),
    "no surface uses an object's colour",
  );
}
// Upgrades: each kind's part is drawn in a colour of its own and grows with
// its level.
{
  const A = TR.TUNING.look.upgrade,
    keys = TR.UPGRADES.map((u) => u.key);
  check(
    keys.every((k) => /^#[0-9a-f]{6}$/.test(A[k])) &&
      new Set(keys.map((k) => A[k])).size === keys.length,
    "every upgrade has an accent colour of its own",
  );
  const ship = TR.SHIPS[0];
  const tones = (hex) =>
    [1, 1.2, 0.65].map(
      (m) =>
        "#" +
        [1, 3, 5]
          .map((i) =>
            Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * m))
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
    );
  // The part's own faces (its accent colours): how many, and the size of
  // the box round them.
  const part = (key, lv) => {
    const up = TR.freshUp();
    up[key] = lv;
    const mine = tones(A[key]),
      pts = TR.mesh(ship, up, null)
        .filter((f) => mine.includes(f.color))
        .flatMap((f) => f.p);
    if (!pts.length) return 0;
    const span = (i) =>
      Math.max(...pts.map((p) => p[i])) - Math.min(...pts.map((p) => p[i]));
    return span(0) * span(1) * span(2) * pts.length;
  };
  for (const key of keys) {
    check(part(key, 0) === 0 && part(key, 1) > 0, `${key}: level 1 adds a part`);
    check(part(key, 3) > part(key, 1), `${key}: the part grows with its level`);
    check(
      TR.partPoint(ship, key, 1).every(Number.isFinite),
      `${key}: its label has a point on the craft`,
    );
  }
}
// ---- Set pieces (playtest pass 2) ----
// Every course has a set piece, called out once at the top of the screen a
// little before it begins.
for (let i = 0; i < TR.courses.length; i++) {
  const g = clearCourse(i);
  g.objects = g.track.objects.map((o) => ({ ...o }));
  const calls = g.objects.filter((o) => o.kind === "callout");
  check(calls.length === 1, `course ${i + 1} has one set piece`);
  // A fork may change the route, and with it where the set piece is: the
  // callout that counts is the one on the route being driven.
  let said = 0,
    when = null,
    at = null;
  while (g.mode === "play") {
    g.time = 99;
    g.update(TR.STEP);
    for (const e of g.events)
      if (e.text === calls[0].text) {
        said++;
        when ??= g.p.z;
        at ??=
          g.objects.find((o) => o.kind === "callout" && o.used).z -
          TR.TUNING.callout.lead;
      }
    g.events.length = 0;
  }
  check(
    said === 1 && when >= at && when < at + 60,
    `course ${i + 1}: "${calls[0].text}" is called out once, ${TR.TUNING.callout.lead} u before it`,
  );
}
// ---- Forks (playtest pass 2) ----
{
  const F = (l, o = {}) => ({ type: "flat", l, w: 150, ...o }),
    Tb = (l, o = {}) => ({ type: "tube", l, w: 150, ...o });
  const forkCourse = (left, right) => ({
    name: "FORKS",
    hint: "",
    theme: 0,
    target: 1,
    parts: [
      { segs: [F(3000)], events: [] },
      { fork: { safe: "right", left, right } },
      { segs: [F(3000)], events: [["stars", 600, 0, 4]] },
    ],
  });
  const left = {
      sign: "HILL",
      segs: [
        F(1500, { turn: -0.45, rise: -0.08 }),
        F(3000, { turn: 0.9, rise: 0.16 }),
        F(1500, { turn: -0.45, rise: -0.08 }),
      ],
      events: [["stars", 200, 0, 3]],
    },
    right = {
      sign: "TUNNEL",
      segs: [F(1500, { turn: 0.45 }), Tb(3000, { turn: -0.9 }), F(1500, { turn: 0.45 })],
      events: [["stars", 200, 0, 5]],
    };
  const saved = TR.courses[0];
  const course = (def) => {
    TR.courses[0] = def;
    try {
      return TR.makeTrack(0);
    } finally {
      TR.courses[0] = saved;
    }
  };
  const t = course(forkCourse(left, right));
  const routes = Object.values(t.routes);
  check(routes.length === 2, "a course with one fork has two routes");
  // Both branches rejoin: past the fork the two routes run on together.
  const [a, b] = [t.routes["0"], t.routes["1"]];
  const after = (u) => u.path(u.forks[0].z1 + 800);
  check(
    Math.hypot(after(a).x - after(b).x, after(a).y - after(b).y, after(a).z - after(b).z) <
      15,
    "the two branches rejoin and run on as one road",
  );
  check(
    Math.abs(after(a).heading - after(b).heading) < 1e-9,
    "and head the same way",
  );
  check(
    routes.every((u) => {
      const sign = u.objects.find((o) => o.kind === "forksign");
      return (
        sign &&
        sign.left === "HILL" &&
        sign.right === "TUNNEL" &&
        sign.z < u.forks[0].z0
      );
    }),
    "a sign before the split names both branches",
  );
  check(
    new Set(routes.map((u) => u.target)).size === 1,
    "every route has the same star target",
  );
  // A craft takes the branch on its side of the road at the split, and what
  // lies ahead comes from that branch.
  for (const [steer, side] of [
    [-1, 0],
    [1, 1],
  ]) {
    TR.courses[0] = forkCourse(left, right);
    const g = clearCourse(0);
    TR.courses[0] = saved;
    g.objects = g.track.objects.map((o) => ({ ...o }));
    while (g.p.z < g.track.forks[0].z0 + 50) {
      g.time = 99;
      g.update(TR.STEP, g.p.z > 1200 ? steer : 0);
    }
    check(
      g.track.choice[0] === side,
      `steering ${side ? "right" : "left"} before the split takes the ${side ? "right" : "left"} branch`,
    );
    check(
      g.objects
        .filter((o) => o.z >= g.track.forks[0].z0)
        .every((o) => g.track.objects.some((q) => q.z === o.z && q.kind === o.kind)),
      "what lies past the split comes from the branch taken",
    );
  }
  // Forks that cannot work are refused when the course is built.
  let refused = 0;
  try {
    course(forkCourse(left, { ...right, segs: [F(1500, { turn: 0.45 }), F(3000)] }));
  } catch {
    refused++;
  }
  try {
    course(forkCourse({ ...left, segs: [Tb(6000)] }, { ...right, segs: [Tb(6000)] }));
  } catch {
    refused++;
  }
  check(refused === 2, "branches that do not rejoin, or a split in a tunnel, are refused");
  // lineBot takes the safer branch, as marked.
  TR.courses[0] = forkCourse(left, right);
  const run = runBot(TR, 0, lineBot, 0, false, false);
  TR.courses[0] = saved;
  check(run.finished && run.choice?.[0] === 1, "lineBot takes the safer branch and finishes");
}
let highStars = 0,
  tubeStars = 0;
for (let i = 0; i < TR.courses.length; i++) {
  // Hands-off, the tightest bend of each course carries the craft at least
  // 75 degrees up the OUTSIDE wall: left in a right-hand bend.
  const g = clearCourse(i);
  const t = g.track;
  const peak = (s) => Math.abs(t.bendAt((s.z0 + s.z1) / 2));
  const tight = t.segs
    .filter((s) => s.type === "tube")
    .reduce((a, b) => (peak(b) > peak(a) ? b : a));
  const side = Math.sign(t.bendAt((tight.z0 + tight.z1) / 2));
  let high = 0,
    roll = 0;
  while (g.mode === "play" && g.p.z < tight.z1) {
    g.time = 99;
    g.update(TR.STEP);
    if (g.p.z > tight.z0 && g.p.tube) {
      high = Math.max(high, around(g) * side);
      roll = Math.max(roll, Math.abs(g.camRoll));
    }
  }
  check(
    high >= 75 * DEG,
    `course ${i + 1}: hands-off craft rides the outside wall`,
  );
  check(
    high < 90 * DEG,
    `course ${i + 1}: the bend alone stops short of vertical`,
  );
  check(roll < 0.05, `course ${i + 1}: level camera does not roll in the tube`);
  // Tunnel stars sit on the natural line (plus their authored lane on a rows
  // course) unless an obstacle or gate could be in the way there. A moving
  // obstacle counts along the whole stretch where it may be overtaken. In an
  // exit funnel they are kept just inside the guide walls.
  const stars = t.objects.filter((o) => o.kind === "star" && o.env === "tube");
  const q = TR.TUNING.tunnel;
  check(
    stars
      .filter((o) => t.threatsAt(o.z).length === 0)
      .every((o) => {
        // On the line, but never where some vehicle cannot hold the craft
        // (starReach), above objectMaxAngle, or outside an exit funnel.
        const wall = t.funnelAt(o.z) - q.exitFunnel.margin,
          [low, high] = t.starReach(o.z),
          on = TR.clamp(
            t.naturalAngle(o.z) - (t.rows ? o.lane * q.laneOffset : 0),
            low,
            high,
          ),
          top = Math.min(wall, q.objectMaxAngle);
        return (
          Math.abs(TR.angle(o.a, Math.PI / 2) - TR.clamp(on, -top, top)) < 1e-9
        );
      }),
    `course ${i + 1}: tunnel stars are on the natural line`,
  );
  // No star leads into an obstacle, and stars at a gate are in its opening.
  check(
    stars.every((o) => t.safeAngle(o.z, TR.angle(o.a, Math.PI / 2))),
    `course ${i + 1}: no tunnel star leads into an obstacle`,
  );
  if (!t.rows) {
    highStars += stars.filter(
      (o) => TR.angle(o.a, Math.PI / 2) * Math.sign(t.bendAt(o.z)) >= 45 * DEG,
    ).length;
    tubeStars += stars.length;
  }
  check(
    stars.every(
      (o) =>
        Math.abs(TR.angle(o.a, Math.PI / 2)) <=
        TR.TUNING.tunnel.objectMaxAngle + 1e-9,
    ),
    `course ${i + 1}: every tunnel star is within reach`,
  );
  // Star density and targets on courses with single stars.
  if (!t.rows) {
    const all = t.objects.filter((o) => o.kind === "star").map((o) => o.z);
    const gaps = all
      .slice(1)
      .map((z, k) => (z - all[k]) / TR.TUNING.track.naturalSpeed)
      .sort((a, b) => a - b);
    const median = gaps[Math.floor(gaps.length / 2)];
    check(
      median > 1.3 && median < 2.3,
      `course ${i + 1}: stars are about 1.7 s apart (median ${median.toFixed(2)})`,
    );
    check(
      // With forks, the share of the route with fewest stars.
      t.target ===
        Math.min(
          ...Object.values(t.routes || { only: t }).map((u) =>
            Math.round(TR.TUNING.track.starTargetShare * u.starTotal),
          ),
        ),
      `course ${i + 1}: star target is the set share of the total`,
    );
  }
}
check(highStars > 0.4 * tubeStars, "bends put stars high on the outside wall");
{
  // A boost rams through drones and plain blocks, but armoured blocks and
  // gates still hit, and end the boost.
  const hit = (kind) => {
    const g = straightTube();
    const o = {
      kind,
      z: g.p.z + 30,
      a: g.p.a,
      x: g.p.sx,
      y: TR.RS,
      env: "tube",
      len: 75,
      hp: 99,
      gapAngle: 0.68,
      lane: 5,
      gap: 0.1,
    };
    if (kind === "gate") o.a = g.p.a + 2; // opening far from the craft
    g.objects = [o];
    g.p.boost = 1;
    const armor = g.p.armor;
    for (let i = 0; i < 12; i++) g.update(TR.STEP);
    return { hurt: g.p.armor < armor, boosted: g.p.boost > 0, dead: !!o.dead };
  };
  const drone = hit("drone"),
    armored = hit("armored"),
    gate = hit("gate");
  check(!drone.hurt && drone.boosted && drone.dead, "boost rams a drone");
  check(armored.hurt && !armored.boosted, "an armoured block stops a boost");
  check(gate.hurt && !gate.boosted, "a gate stops a boost");
}
{
  // Released at vertical on a straight, the craft is back within 10 degrees
  // of the floor inside a second and stays there.
  const g = straightTube();
  g.p.a = Math.PI;
  for (let i = 0; i < 120; i++) g.hold(0);
  let worst = 0;
  for (let i = 0; i < 120; i++) {
    worst = Math.max(worst, Math.abs(around(g)));
    g.hold(0);
  }
  check(worst < 10 * DEG, "craft falls back to the floor within a second");
}
for (const [ship, up, label] of [
  [0, {}, "Vector"],
  [1, {}, "Viper"],
  [2, {}, "Bulwark"],
  [1, { steering: 3, engine: 3 }, "fully upgraded Viper"],
]) {
  // Full steer on a straight without boost stalls short of the ceiling ...
  let g = straightTube(ship, up);
  let top = 0;
  for (let i = 0; i < 120 * 4; i++) {
    g.hold(1);
    top = Math.max(top, Math.abs(around(g)));
  }
  check(top > 30 * DEG, `${label}: steering climbs the wall`);
  check(
    top < 150 * DEG,
    `${label}: unboosted craft stalls short of the ceiling`,
  );
  // ... and a boosted one goes over the top and down the other side. The
  // climb is capped (weight.climbSpin), so a full turn takes a few seconds.
  g = straightTube(ship, up);
  for (let i = 0; i < 120 * 1.5; i++) g.hold(0, true);
  let turned = 0,
    last = around(g);
  for (let i = 0; i < 120 * 6 && Math.abs(turned) < 2 * Math.PI; i++) {
    g.hold(1, true);
    turned += TR.angle(around(g), last);
    last = around(g);
  }
  check(
    Math.abs(turned) >= 2 * Math.PI,
    `${label}: boosted craft crosses the ceiling and comes back to the floor`,
  );
}
{
  // Exit funnels: guide walls close in over the last stretch of a tunnel
  // that opens onto a road and carry the craft down, so it rolls out onto
  // the road's half-pipe instead of dropping from a wall.
  const F = TR.TUNING.tunnel.exitFunnel;
  TR.SHIPS.forEach((ship, index) => {
    for (const control of [0, -1]) {
      const g = clearCourse(0, index);
      const t = g.track;
      const tube = t.segs.find(
        (s, i) => s.type === "tube" && t.segs[i + 1]?.type === "flat",
      );
      check(
        t.funnelAt(tube.z1 - F.length - 1) === Math.PI &&
          Math.abs(t.funnelAt(tube.z1 - 0.01) - F.endAngle) < 0.01,
        "the funnel runs from the full tube down to endAngle at the mouth",
      );
      Object.assign(g.p, {
        z: tube.z1 - F.length - 200,
        tube: true,
        a: Math.PI / 2 + 120 * DEG,
        w: 0,
        v: g.stat.speed,
      });
      let worst = 0;
      while (g.p.tube) {
        g.time = 99;
        const at = g.p.z; // the walls hold the craft where the step began
        g.update(TR.STEP, control);
        if (g.p.tube)
          worst = Math.max(worst, Math.abs(around(g)) - t.funnelAt(at));
      }
      check(
        worst <= 1e-9,
        `${ship.name}: held inside the guide walls${control ? " while steering into one" : ""}`,
      );
      check(
        g.p.h < 3,
        `${ship.name}: leaves the tube on the road, not in the air (${g.p.h.toFixed(1)} u up)`,
      );
    }
  });
  // Steering hard into a guide wall scrapes it once: sparks and a little
  // speed lost, not a crash.
  const g = clearCourse(0);
  const t = g.track;
  const tube = t.segs.find(
    (s, i) => s.type === "tube" && t.segs[i + 1]?.type === "flat",
  );
  const z = tube.z1 - 200,
    wall = t.funnelAt(z);
  Object.assign(g.p, {
    z,
    tube: true,
    a: Math.PI / 2 + wall - 0.002,
    w: 1.2,
    v: g.stat.speed,
  });
  const v = g.p.v,
    hull = g.p.armor,
    fx = g.fx.length;
  g.time = 99;
  g.update(TR.STEP, -1);
  check(
    g.p.v < v && g.p.v > 0.9 * v && g.p.armor === hull && g.fx.length > fx,
    "hitting a guide wall scrapes it: sparks and a little speed, no damage",
  );
  const after = g.p.v;
  for (let i = 0; i < 10; i++) g.update(TR.STEP, -1);
  check(
    g.p.v >= after - 1,
    "sliding along a guide wall costs nothing more",
  );
}
{
  // camRollFactor 1 restores the old camera that rolls with the craft.
  const saved = TR.TUNING.camRollFactor;
  TR.TUNING.camRollFactor = 1;
  const g = straightTube();
  for (let i = 0; i < 120 * 2; i++) g.hold(1);
  check(
    Math.abs(g.camRoll + around(g)) < 0.1 && Math.abs(g.camRoll) > 0.3,
    "camRollFactor 1 rolls the camera with the craft",
  );
  TR.TUNING.camRollFactor = saved;
}
// ---- Phase 2: stakes ----
{
  const B = TR.TUNING.boost,
    C = TR.TUNING.crash;
  // One boost pad: up to 1.4 times cruise in about half a second, held,
  // then back to cruise; about 4.5 s in all.
  const pad = (g) => ({
    kind: "boost",
    z: g.p.z + 5,
    a: g.p.a,
    x: g.p.sx,
    y: TR.RS,
    env: "tube",
    len: 180,
    width: 35,
  });
  let g = straightTube();
  const cruise = g.stat.speed;
  g.objects = [pad(g)];
  const score = g.score;
  let t = 0,
    reached = null,
    left = null,
    ended = null;
  while (t < 8 && ended === null) {
    g.hold(0);
    t += TR.STEP;
    if (reached === null && g.p.v >= cruise * B.multiplier * 0.995) reached = t;
    if (
      reached !== null &&
      left === null &&
      g.p.v < cruise * B.multiplier * 0.995
    )
      left = t;
    if (left !== null && g.p.boost === 0) ended = t;
  }
  check(
    Math.max(...[g.p.v]) <= cruise * B.multiplier + 1 && reached !== null,
    "a boost reaches 1.4 times cruise",
  );
  check(
    reached > 0.35 && reached < 0.65,
    `boost ramps up in about 0.5 s (${reached})`,
  );
  check(
    left - reached > 2.2 && left - reached < 2.8,
    "boost holds for about 2.5 s",
  );
  check(ended > 4.2 && ended < 4.8, `a boost lasts about 4.5 s (${ended})`);
  check(Math.abs(g.p.v - cruise) < 30, "and ends back at cruise speed");
  // Chained pads: the hold restarts and the pads score 200, 400, 600.
  g = straightTube();
  const scores = [];
  for (let n = 0; n < 3; n++) {
    g.objects = [pad(g)];
    const before = g.score;
    g.hold(0);
    scores.push(Math.round(g.score - before - g.p.v * TR.STEP * 0.025));
    check(
      Math.abs(g.p.boost - g.boostTime) < 0.02,
      "a pad during a boost restarts the hold",
    );
    for (let i = 0; i < 120; i++) g.hold(0);
  }
  check(
    scores.join() === "200,400,600",
    "chained pads score 200, 400, 600: " + scores,
  );
  for (let i = 0; i < 120 * 5; i++) g.hold(0);
  g.objects = [pad(g)];
  const again = g.score;
  g.hold(0);
  check(
    Math.round(g.score - again - g.p.v * TR.STEP * 0.025) === 200,
    "the chain resets when the boost ends",
  );
  // The HUD's boost-chain indicator: live from the first pad to the end of
  // the boost, counting pads and naming the next pad's score.
  {
    const h = straightTube();
    check(h.boostChainView() === null, "no chain indicator without a boost");
    h.objects = [pad(h)];
    h.hold(0);
    let view = h.boostChainView();
    check(
      view &&
        view.count === 1 &&
        view.next === 2 * B.padScore &&
        view.left > 0.99,
      "one pad: chain 1, next pad worth 400, boost full",
    );
    for (let i = 0; i < 120; i++) h.hold(0);
    check(
      h.boostChainView().left < view.left,
      "the indicator drains with the boost",
    );
    h.objects = [pad(h)];
    h.hold(0);
    view = h.boostChainView();
    check(
      view.count === 2 && view.next === 3 * B.padScore && view.left > 0.99,
      "a second pad: chain 2, next 600, refilled",
    );
    for (let i = 0; i < 120 * 6; i++) h.hold(0);
    check(h.boostChainView() === null, "it goes when the boost ends");
  }
  // An armoured crash: down to about 30% of cruise, about 5 s to recover.
  // A plain block only dips the speed.
  const crash = (kind) => {
    const c = straightTube();
    c.objects = [
      {
        kind,
        z: c.p.z + 5,
        a: c.p.a,
        x: c.p.sx,
        y: TR.RS,
        env: "tube",
        len: 75,
        hp: 99,
        gapAngle: 0.68,
      },
    ];
    if (kind === "gate") c.objects[0].a = c.p.a + 2; // opening out of reach
    c.hold(0);
    const after = c.p.v;
    let back = 0;
    while (c.p.v < cruise * 0.98 && back < 12) {
      c.hold(0);
      back += TR.STEP;
    }
    return { after, back };
  };
  const hard = crash("armored"),
    gate = crash("gate"),
    soft = crash("block");
  check(
    Math.abs(gate.after - C.gateSpeedShare * cruise) < 20,
    "a gate hit drops speed to about 50% of cruise",
  );
  check(
    gate.back > 2.1 && gate.back < 2.8,
    `and takes about 2.5 s to recover (${gate.back.toFixed(1)})`,
  );
  check(
    Math.abs(hard.after - C.speedShare * cruise) < 20,
    "an armoured crash drops speed to about 30% of cruise",
  );
  check(
    hard.back > 4.3 && hard.back < 5.3,
    `and takes about 5 s to recover (${hard.back.toFixed(1)})`,
  );
  check(
    soft.after > 0.5 * cruise && soft.back < 1.5,
    "a lesser hit is only a brief dip",
  );
}
// ---- Input: steering is a float from -1 to 1 ----
{
  const zone = TR.TUNING.input.deadzone;
  check(zone === 0.12, "the default stick deadzone is 0.12");
  check(
    TR.deadzone(0.05, zone) === 0 && TR.deadzone(-zone, zone) === 0,
    "a stick inside the deadzone steers nothing",
  );
  check(
    Math.abs(TR.deadzone(1, zone) - 1) < 1e-9 && TR.deadzone(-1, zone) === -1,
    "full deflection is full steer",
  );
  check(
    Math.abs(TR.deadzone(zone + (1 - zone) / 2, zone) - 0.5) < 1e-9,
    "between them the stick is proportional",
  );
  // In a tunnel, half the stick is half the steering push.
  const spin = (c) => {
    const g = straightTube();
    g.hold(c, false, true);
    return g.p.w;
  };
  check(
    Math.abs(spin(0.5) - 0.5 * spin(1)) < 1e-9 && spin(1) !== 0,
    "half stick gives half the steering push in a tunnel",
  );
  check(spin(-0.25) === -spin(0.25), "left and right are symmetric");
  check(
    spin(3) === spin(1) && spin(-9) === spin(-1),
    "input beyond +/-1 is clamped",
  );
  // On the road too.
  const slide = (c) => {
    const g = clearCourse(0);
    Object.assign(g.p, { z: 600, v: g.stat.speed });
    g.update(TR.STEP, c, false, true);
    return g.p.vx;
  };
  check(
    Math.abs(slide(0.5) / slide(1) - 0.5) < 0.02,
    "half stick gives about half the sideways push on the road",
  );
  // The reduced-motion setting is saved.
  const g = new TR.Game();
  check(g.calm === false, "reduced motion is off by default");
  g.mode = "options";
  g.action(2);
  check(
    g.calm === true && new TR.Game().calm === true,
    "reduced motion is saved when switched on",
  );
  g.action(2);
  check(new TR.Game().calm === false, "and when switched off");
}
// ---- Speed feel: zoom, readability, reduced motion ----
{
  const renderer = new TR.Renderer({ getContext: () => ({}) });
  const CAM = TR.TUNING.camera,
    Q = TR.TUNING.tunnel,
    K = TR.TUNING.track;
  // The zoom follows speed: in a little at rest, wider in a boost.
  const rest = renderer.focalAt(0),
    cruise = renderer.focalAt(1),
    boost = renderer.focalAt(TR.TUNING.boost.multiplier);
  check(rest > cruise && cruise > boost, "the view widens with speed");
  check(
    rest - cruise < 0.5 * (cruise - boost),
    "the change is small up to cruise and clear in a boost",
  );
  // Readability. Before this pass the scale was 415 px at cruise and 355 px
  // in a boost, with the camera 148 units behind the craft. A gate opening
  // and an armoured vehicle must be at least as large on screen at the same
  // distance, at cruise and at full boost.
  const BEFORE = { cruise: 415, boost: 355, distance: 148 };
  const scaleAt = (g, ahead) => {
    renderer.setCamera(g);
    return renderer.project(g.p.z + ahead, 0, TR.RS)[2];
  };
  for (const state of ["cruise", "boost"]) {
    const g = straightTube();
    for (let i = 0; i < 240; i++) g.hold(0, state === "boost");
    check(
      Math.abs(
        g.p.v / g.stat.speed -
          (state === "boost" ? TR.TUNING.boost.multiplier : 1),
      ) < 0.01,
      `craft is at ${state} speed`,
    );
    for (const ahead of [300, 600, 1200, 2400]) {
      const now = scaleAt(g, ahead),
        was = BEFORE[state] / (BEFORE.distance + ahead);
      const gate = 2 * TR.R * Math.sin(Q.gateGapAngle),
        vehicle = 2 * K.block.width;
      check(
        gate * now >= gate * was - 1e-9,
        `${state}: a gate opening ${ahead} u ahead is at least as wide as before (${(gate * now).toFixed(1)} px, was ${(gate * was).toFixed(1)})`,
      );
      check(
        vehicle * now >= vehicle * was - 1e-9,
        `${state}: an armoured vehicle ${ahead} u ahead is at least as wide as before (${(vehicle * now).toFixed(1)} px, was ${(vehicle * was).toFixed(1)})`,
      );
    }
  }
  // Reduced motion: fixed zoom and no shake, at any speed.
  for (const boosted of [false, true]) {
    const g = straightTube();
    g.calm = true;
    for (let i = 0; i < 240; i++) g.hold(0, boosted);
    g.shake = 5;
    renderer.setCamera(g);
    check(
      renderer.f === CAM.focal && renderer.shx === 0 && renderer.shy === 0,
      `reduced motion: fixed zoom and no shake${boosted ? " in a boost" : ""}`,
    );
    g.calm = false;
    renderer.setCamera(g);
    check(
      renderer.shx !== 0 || renderer.shy !== 0,
      "with it off, a hit shakes the view",
    );
  }
  // The exhaust grows with speed, and again in a boost.
  const flame = (boosted, thrust) =>
    Math.min(
      ...TR.mesh(
        TR.SHIPS[0],
        TR.freshUp(),
        null,
        Math.PI / 80,
        boosted,
        thrust,
      ).flatMap((f) => f.p.map((v) => v[2])),
    );
  check(
    flame(false, 0) > flame(false, 1) && flame(false, 1) > flame(true, 1.4),
    "the exhaust is longer at cruise than at rest, and longest in a boost",
  );
}
// ---- Reachability: every star and gate opening, in every vehicle ----
// In a tunnel a vehicle can hold any angle from where full steer one way
// balances the bend and the floor pull to where full steer the other way
// does (TR.holdable). Every tunnel star's centre lies inside that range for
// every vehicle, and at least starReachMargin (5 degrees) inside it for the
// weakest-steering one, the Bulwark. Every gate has part of its opening in
// range. On the road the range is rail to rail, and a star counts if the
// craft can touch it from inside.
{
  const HALF = Math.PI / 2,
    margin = TR.TUNING.track.starReachMargin;
  const steers = TR.SHIPS.map((s) => TR.tunnelSteer(s.handling));
  const weakest = steers.indexOf(Math.min(...steers));
  check(TR.SHIPS[weakest].name === "BULWARK", "the Bulwark steers weakest");
  const tracks = [
    ...TR.courses.map((_, i) => [i, false, String(i + 1)]),
    ...[0, 1, 2].map((i) => [i, true, "E" + (i + 1)]),
  ];
  TR.SHIPS.forEach((vehicle, ship) => {
    const g = new TR.Game();
    g.shipIndex = ship;
    const need = ship === weakest ? margin - 1e-6 : 0;
    let stars = 0,
      gates = 0,
      starsOut = [],
      gatesOut = [];
    for (const [index, endless, label] of tracks) {
      g.newRun(endless);
      g.index = index;
      g.loadTrack();
      const t = g.track;
      for (const o of t.objects) {
        if (o.kind !== "star" && o.kind !== "gate") continue;
        const tube = o.env === "tube";
        const [low, high] = tube
          ? TR.holdable(TR.bendPush(t.bendAt(o.z), 1), steers[ship])
          : [-g.roadLimit(o.z), g.roadLimit(o.z)];
        const at = tube ? TR.angle(o.a, HALF) : o.x;
        if (o.kind === "star") {
          stars++;
          const inside = Math.min(at - low, high - at);
          if (tube ? inside < need : inside < -TR.TUNING.radius.star)
            starsOut.push(`${label} z${Math.round(o.z)}`);
        } else {
          gates++;
          // The part of the opening this vehicle's centre can pass through.
          const opening = TR.gateOpening(t, o),
            half = TR.gateRoom(opening, g.halfWidth);
          // What this vehicle can both fit through and hold: at least
          // gateMinWindow wide in a tunnel, some of it on the road.
          const window =
            Math.min(opening.centre + half, high) -
            Math.max(opening.centre - half, low);
          if (window < (tube ? TR.TUNING.track.gateMinWindow - 1e-9 : 10))
            gatesOut.push(`${label} z${Math.round(o.z)}`);
        }
      }
    }
    check(
      starsOut.length === 0,
      `${vehicle.name}: all ${stars} stars are within reach${ship === weakest ? ", tunnel stars by 5 degrees" : ""} (out of reach: ${starsOut.join(", ") || "none"})`,
    );
    check(
      gatesOut.length === 0,
      `${vehicle.name}: all ${gates} gate openings are within reach (out of reach: ${gatesOut.join(", ") || "none"})`,
    );
  });
}
// ---- Phase 3: moving traffic and flying attackers ----
{
  const M = TR.TUNING.traffic,
    F = TR.TUNING.flyer;
  // Traffic waits until the craft is near, then drives along the track at a
  // share of the craft's cruise speed, keeping to the natural line.
  const g = clearCourse(2);
  const t = g.track;
  const fresh = (pick) => ({ ...t.objects.find(pick) });
  const armoured = fresh(
    (o) => o.kind === "armored" && o.onLine && o.env === "tube",
  );
  const debris = { ...TR.makeTrack(0).objects.find((o) => o.kind === "block") };
  check(
    armoured.move === M.armoredSpeedShare && !debris.move,
    "armoured vehicles drive; plain blocks stay put",
  );
  g.objects = [armoured];
  const z0 = armoured.z;
  g.p.z = z0 - armoured.wake - 500;
  g.p.v = g.stat.speed;
  for (let i = 0; i < 12; i++) {
    g.time = 99;
    g.update(TR.STEP);
  }
  check(
    armoured.z === z0 && !armoured.awake,
    "traffic waits while the craft is far off",
  );
  g.p.z = z0 - armoured.wake + 100;
  let steps = 0;
  const startAt = armoured.z;
  for (; steps < 120; steps++) {
    g.time = 99;
    g.p.z = armoured.z - 900; // stay behind it
    g.update(TR.STEP);
  }
  const speed = (armoured.z - startAt) / (steps * TR.STEP);
  check(
    Math.abs(speed - M.armoredSpeedShare * g.stat.speed) < 1,
    `armoured traffic drives at ${M.armoredSpeedShare} of cruise (${Math.round(speed)} u/s)`,
  );
  check(
    Math.abs(TR.angle(armoured.a, Math.PI / 2) - t.naturalAngle(armoured.z)) <
      1e-9,
    "on-line traffic keeps to the natural line as it goes",
  );
  // Each vehicle is caught inside its own stretch of tunnel or road.
  check(
    t.objects
      .filter((o) => o.move)
      .every(
        (o) =>
          o.wake >= M.minWake &&
          o.wake <= M.wake &&
          o.z + (o.move * o.wake) / (1 - o.move) <=
            Math.max(o.until, o.z + (o.move * M.minWake) / (1 - o.move)) + 1e-6,
      ),
    "traffic is overtaken within its own stretch",
  );
  check(
    t.objects
      .filter((o) => o.kind === "drone")
      .every((o) => o.move === M.speedShare),
    "drones drive too, a little faster",
  );
  // Flyers: none on the first two courses, then over stretches of road.
  const flyersOn = (i) =>
    TR.makeTrack(i).objects.filter((o) => o.kind === "flyer");
  check(
    flyersOn(0).length === 0 && flyersOn(1).length === 0,
    "no flyers on courses 1 and 2",
  );
  for (let i = 2; i < 6; i++) {
    const list = flyersOn(i);
    check(
      list.length > 0 && list.every((o) => o.env === "flat"),
      `course ${i + 1} has flyers, over road only`,
    );
  }
  // One flyer against a craft that holds its line: it runs ahead, fires on
  // a timer at where the craft is, and each hit costs hull and no speed.
  const duel = (control, fire) => {
    const d = clearCourse(2);
    const flyer = { ...d.track.objects.find((o) => o.kind === "flyer") };
    d.objects = [flyer];
    Object.assign(d.p, {
      z: flyer.z - F.engage - 60,
      v: d.stat.speed,
      tube: false,
      x: 0,
    });
    const hull = d.p.armor;
    let shots = 0,
      slowest = d.p.v,
      ahead = [];
    while (d.p.z < flyer.until + 600 && d.mode === "play") {
      d.time = 99;
      const before = d.objects.length;
      d.update(
        TR.STEP,
        typeof control === "function" ? control(d, flyer) : control,
        fire,
      );
      shots += d.objects.length - before;
      slowest = Math.min(slowest, d.p.v);
      if (flyer.awake && !flyer.dead) ahead.push(flyer.z - d.p.z);
    }
    return { d, flyer, shots, lost: hull - d.p.armor, slowest, ahead };
  };
  const still = duel(0, false);
  check(
    still.shots >= 2,
    `a flyer fires again and again (${still.shots} shots)`,
  );
  check(
    still.lost > 0 && still.lost % F.shotDamage === 0,
    `shots cost hull, ${F.shotDamage} each (lost ${still.lost})`,
  );
  check(still.slowest >= still.d.stat.speed - 1, "and no speed");
  check(
    still.ahead[0] > still.ahead.at(-1) && still.ahead.at(-1) > 0,
    "the flyer runs ahead, and the craft slowly gains on it",
  );
  check(still.flyer.dead, "it leaves at the end of its stretch of road");
  // Stepping aside dodges a shot: it is aimed at where the craft was.
  const dodge = duel((d) => {
    const shot = d.objects.find((o) => o.kind === "shot" && !o.dead);
    if (!shot || Math.abs(d.p.x - shot.x) > 50) return 0;
    let side = d.p.x >= shot.x ? 1 : -1;
    if (Math.abs(d.p.x + side * 60) > d.roadLimit(d.p.z)) side = -side;
    return side;
  }, false);
  check(
    dodge.shots >= 2 && dodge.lost === 0,
    "a craft that steps aside from each shot is not hit",
  );
  // Lasers bring a flyer down when the craft is under it.
  const hunt = duel(
    (d, f) => Math.sign(f.x - d.p.x) * Math.min(1, Math.abs(f.x - d.p.x) / 20),
    true,
  );
  check(
    hunt.flyer.dead && hunt.d.kills === 1,
    "lasers shoot a flyer down, and it counts as a kill",
  );
}
// ---- Fix pass ----
// 1. Gameplay runs on playClock, which stops in menus and while paused: the
// same recorded inputs give the same run however long the player lingers.
{
  const replay = (course, menuSteps, pauseSteps) => {
    const g = new TR.Game();
    g.newRun(false);
    g.index = course;
    g.loadTrack();
    g.mode = "map";
    for (let i = 0; i < menuSteps; i++) g.update(TR.STEP); // on the map screen
    g.launch();
    for (let i = 0; i < 120 * 22 && g.mode !== "retry"; i++) {
      if (i === 700) {
        g.pause();
        for (let k = 0; k < pauseSteps; k++) g.update(TR.STEP);
        g.pause();
      }
      g.time = 99;
      g.update(TR.STEP, Math.round(Math.sin(i / 61) * 2) / 2, i % 7 < 5);
    }
    return JSON.stringify([
      g.p,
      g.playClock,
      g.score,
      g.stars,
      g.kills,
      g.objects
        .filter((o) => ["flyer", "shot", "drone", "armored"].includes(o.kind))
        .map((o) => [o.kind, o.z, o.x, o.y, !!o.dead, o.born]),
    ]);
  };
  for (let course = 2; course < 6; course++) {
    const a = replay(course, 0, 0),
      b = replay(course, 437, 1291);
    check(
      a === b,
      `course ${course + 1}: same inputs, same run, whatever the menu and pause time`,
    );
    check(
      a.includes('"flyer"') || a.includes('"shot"'),
      `course ${course + 1}: the run meets a flyer`,
    );
  }
}
// 2. One gate geometry (TR.gateOpening) for drawing, collision, star
// placement and the bots; collision goes by the craft's sides.
{
  const forgive = TR.TUNING.radius.gateForgiveness;
  TR.SHIPS.forEach((vehicle, ship) => {
    // A road gate close to a tunnel mouth, where the road is narrowing.
    for (const env of ["flat", "tube"]) {
      const g = clearCourse(2, ship);
      const t = g.track;
      const seg = t.segs.find((s, i) => s.type === env && i > 0);
      const gate = {
        kind: "gate",
        z: env === "flat" ? seg.z1 - 300 : (seg.z0 + seg.z1) / 2,
        lane: 0.3,
        gap: TR.TUNING.track.gateGap,
        gapAngle: TR.TUNING.tunnel.gateGapAngle,
        a: Math.PI / 2 + 0.4,
        env,
      };
      const opening = TR.gateOpening(t, gate);
      if (env === "flat") {
        const w = t.roadProfile(gate.z).w;
        check(
          w < seg.w - 1 &&
            opening.roadHalf === w &&
            Math.abs(opening.half - gate.gap * (w - 16)) < 1e-9,
          `${vehicle.name}: a road gate is sized from the road's width where it stands`,
        );
      }
      const room = TR.gateRoom(opening, g.halfWidth);
      const body = Math.max(0, g.halfWidth - forgive);
      check(
        Math.abs(
          room - (opening.half - (env === "tube" ? body / TR.RS : body)),
        ) < 1e-9,
        `${vehicle.name}: its room is the opening less the half-width, with ${forgive} u forgiven (${env})`,
      );
      // Just inside the room passes; just outside is a hit.
      const pass = (offset) => {
        const c = clearCourse(2, ship);
        c.objects = [{ ...gate }];
        const at = opening.centre + offset;
        if (env === "tube")
          Object.assign(c.p, { tube: true, a: Math.PI / 2 + at, w: 0 });
        else Object.assign(c.p, { tube: false, x: at, vx: 0 });
        Object.assign(c.p, { z: gate.z - 3, v: c.stat.speed });
        const hull = c.p.armor;
        c.time = 99;
        c.update(TR.STEP);
        return c.p.armor === hull;
      };
      const step = env === "tube" ? 0.01 : 1;
      check(
        pass(room - step) &&
          pass(-(room - step)) &&
          !pass(room + step) &&
          !pass(-(room + step)),
        `${vehicle.name}: collision uses the same opening, by the craft's sides (${env})`,
      );
    }
  });
}
// 3. A hit that ends a boost ends its chain of pads at once, not a step
// later: a pad taken in the same step as the hit starts a new chain.
{
  const g = clearCourse(2);
  const t = g.track;
  const seg = t.segs.find((s, i) => s.type === "tube" && i > 0);
  const z = (seg.z0 + seg.z1) / 2;
  const gate = {
    kind: "gate",
    z,
    a: Math.PI / 2 + 1.6, // its opening is far round the wall
    gapAngle: TR.TUNING.tunnel.gateGapAngle,
    env: "tube",
  };
  const pad = { kind: "boost", z: z + 1, x: 0, y: TR.RS, env: "tube" };
  g.objects = [gate, pad];
  Object.assign(g.p, { z: z - 3, tube: true, a: Math.PI / 2, w: 0 });
  Object.assign(g.p, { v: g.stat.speed, boost: 1, boostChain: 2 });
  g.time = 99;
  const hull = g.p.armor,
    score = g.score;
  g.update(TR.STEP);
  check(g.p.armor < hull && pad.used, "the gate hits and the pad is taken");
  check(
    g.p.boostChain === 1 &&
      Math.floor(g.score - score) === TR.TUNING.boost.padScore, // + distance
    "a hit that ends a boost ends the pad chain in the same step",
  );
  // And with no pad: the chain is gone the moment the boost is.
  const h = clearCourse(2);
  Object.assign(h.p, { boost: 1, boostChain: 3 });
  h.damage({ kind: "gate" }, 10);
  check(
    h.p.boost === 0 && h.p.boostChain === 0 && h.boostChainView() === null,
    "damage() clears the boost chain wherever it ends a boost",
  );
}
// 4. A flyer's shot costs hull only: no speed, and the star chain carries
// on. A shot that takes the last of the hull is a standard hull breach.
{
  const F = TR.TUNING.flyer,
    D = TR.TUNING.damage;
  const struck = (hull) => {
    const g = clearCourse(2);
    const t = g.track;
    const seg = t.segs.find((s, i) => s.type === "flat" && i > 0);
    const z = (seg.z0 + seg.z1) / 2;
    Object.assign(g.p, { z, tube: false, x: 0, vx: 0, h: 0 });
    Object.assign(g.p, { v: g.stat.speed, armor: hull ?? g.p.armor });
    g.chain = 7;
    g.time = 50;
    g.update(TR.STEP); // settles sx, sy on the road
    g.objects = [{ kind: "shot", z: g.p.z + 5, x: g.p.sx, env: "flat" }];
    const before = { hull: g.p.armor, v: g.p.v, time: g.time };
    g.update(TR.STEP);
    return { g, before };
  };
  const hit = struck();
  check(
    Math.abs(hit.before.hull - hit.g.p.armor - F.shotDamage) < 1e-9 &&
      hit.g.p.v >= hit.before.v - 1,
    "a shot costs its hull damage and no speed",
  );
  check(hit.g.chain === 7, "a shot never resets the star chain");
  const breach = struck(F.shotDamage - 1);
  check(
    Math.abs(breach.g.p.armor - breach.g.stat.armor * D.breachRefill) < 1e-9 &&
      breach.g.p.v <= D.breachSpeed + 30 &&
      Math.abs(breach.before.time - breach.g.time - D.breachTime - TR.STEP) <
        1e-9,
    `a shot that empties the hull is a standard breach: refill, crawl and ${D.breachTime} s off the clock`,
  );
  check(breach.g.chain === 7, "even then the star chain carries on");
  // Anything else still breaks the chain.
  const g = clearCourse(2);
  g.chain = 7;
  g.damage({ kind: "drone" }, D.obstacle);
  check(g.chain === 0, "running into an obstacle still resets the chain");
}
// 5. Traffic stops exactly at the end of its stretch, and the shockwave's
// ring is drawn where the simulated front is.
{
  const g = clearCourse(2);
  const t = g.track;
  for (const env of ["tube", "flat"]) {
    const o = { ...t.objects.find((o) => o.move && o.env === env) };
    o.z = o.until - 1; // less than one step short of the end
    o.awake = true;
    g.objects = [o];
    Object.assign(g.p, { z: o.z - 250, v: g.stat.speed });
    g.time = 99;
    g.update(TR.STEP);
    check(
      o.z === o.until && t.segAt(o.z).type === env,
      `traffic is clamped to the end of its stretch (${env})`,
    );
    g.p.z = o.z - 250;
    g.update(TR.STEP);
    check(o.z === o.until, `and stays there (${env})`);
  }
  // The ring: change the shockwave's numbers and the drawing follows.
  const S = TR.TUNING.shock;
  const kept = { ...S };
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const drawnAt = () => {
    const h = clearCourse(2);
    Object.assign(h.p, { v: h.stat.speed });
    h.time = 99;
    h.charges = 1;
    h.shock();
    for (let i = 0; i < 40; i++) h.update(TR.STEP);
    const seen = [];
    const project = renderer.project;
    renderer.project = function (z, ...rest) {
      seen.push(z);
      return project.call(this, z, ...rest);
    };
    renderer.render(h);
    renderer.project = project;
    return { front: h.shockRing().z, seen, h };
  };
  for (const [duration, speed] of [
    [kept.duration, kept.speed],
    [1.7, 1900],
  ]) {
    Object.assign(S, { duration, speed });
    const { front, seen, h } = drawnAt();
    check(
      Math.abs(front - (h.p.z + (duration - h.shockT) * speed)) < 1e-9 &&
        seen.includes(front),
      `the shockwave ring is drawn at the simulated front (${duration} s, ${speed} u/s)`,
    );
  }
  Object.assign(S, kept);
}
// 6. Gamepad: a failing read is survived, the device that moved last
// steers, and the stick deadzone is a saved option.
{
  const I = TR.TUNING.input;
  const padOf = (connected) => ({ connected, axes: [0, 0], buttons: [] });
  const live = padOf(true);
  check(
    TR.firstPad({
      getGamepads: () => {
        throw new Error("blocked");
      },
    }) === null &&
      TR.firstPad({}) === null &&
      TR.firstPad({ getGamepads: () => null }) === null,
    "a gamepad read that throws or gives nothing is no gamepad",
  );
  check(
    TR.firstPad({ getGamepads: () => [null, padOf(false), live] }) === live,
    "the first connected gamepad is used",
  );
  // Whichever device moved last steers.
  const s = new TR.Steer();
  const frame = (keys, mouse, pad) => {
    s.report("keys", keys);
    s.report("mouse", mouse);
    s.report("pad", pad);
    return s.control;
  };
  check(frame(0, 0, 0) === 0, "nothing moved: no steering");
  check(frame(0, 0.6, 0) === 0.6, "the mouse moves: the mouse steers");
  check(
    frame(0, 0.6, -0.4) === -0.4,
    "then the stick moves: the stick steers, though the mouse is off centre",
  );
  check(frame(0, 0.6, -0.4) === -0.4, "and keeps steering while held there");
  check(frame(1, 0.6, -0.4) === 1, "then a key goes down: the keys steer");
  check(
    frame(1, 0.6, -0.4 + I.moveThreshold / 2) === 1,
    `a change under ${I.moveThreshold} is not a move`,
  );
  check(
    frame(1, 0.1, -0.39) === 0.1,
    "the mouse moves again: the mouse steers",
  );
  s.drop("mouse");
  check(
    s.control === 1 && s.device === "keys",
    "a device that is switched off hands back to the keys",
  );
  // The deadzone option.
  delete stored["tr2-deadzone"];
  const g = new TR.Game();
  check(g.deadzone === I.deadzone, "the deadzone starts at the default");
  g.mode = "options";
  g.selection = 3;
  g.adjust(1);
  check(
    Math.abs(g.deadzone - (I.deadzone + I.deadzoneStep)) < 1e-9 &&
      new TR.Game().deadzone === g.deadzone,
    "right raises it one step, and it is saved",
  );
  for (let i = 0; i < 40; i++) g.adjust(1);
  check(g.deadzone === I.deadzoneMax, `it stops at ${I.deadzoneMax}`);
  g.action(3);
  check(g.deadzone === I.deadzoneMin, "pressing the item wraps round");
  g.adjust(-1);
  check(g.deadzone === I.deadzoneMin, `it stops at ${I.deadzoneMin}`);
  g.selection = 0;
  g.adjust(1);
  check(g.deadzone === I.deadzoneMin, "left and right only act on that item");
  for (const [saved, want] of [
    [0.9, I.deadzoneMax],
    [0, I.deadzone],
    ["junk", I.deadzone],
    [0.01, I.deadzoneMin],
  ]) {
    stored["tr2-deadzone"] = JSON.stringify(saved);
    check(
      new TR.Game().deadzone === want,
      `a saved deadzone of ${saved} loads as ${want}`,
    );
  }
  delete stored["tr2-deadzone"];
  // The options screen has seven items, all inside its panel.
  const o = new TR.Game();
  o.mode = "options";
  o.move(-1);
  check(o.selection === 6, "the options screen has seven items");
  // The sound test: every sound by name; pressing one plays it.
  o.selection = 4;
  o.action(4);
  check(o.mode === "sounds", "the options open the sound test");
  o.events.length = 0;
  o.action(TR.SOUNDS.findIndex((s) => s[1] === "laser"));
  check(
    o.events.some((e) => e.type === "laser"),
    "pressing a sound's name plays it",
  );
  o.move(-1);
  check(
    o.selection === TR.SOUNDS.length,
    "the sound test lists every sound, then BACK",
  );
  o.action(o.selection);
  check(o.mode === "options" && o.selection === 4, "BACK returns to the options");
  // Every sound on the test screen, and every sound the game asks for, is
  // one of the synthesized sounds (none falls through to the default beep).
  const audio = fs.readFileSync("src/audio.js", "utf8"),
    game = fs.readFileSync("src/game.js", "utf8"),
    asked = new Set([
      ...TR.SOUNDS.map((s) => s[1]),
      ...[...game.matchAll(/emit\("([a-z]+)"/g)].map((m) => m[1]),
      ...[...game.matchAll(/say\([^)]*,\s*"([a-z]+)"\)/g)].map((m) => m[1]),
    ]);
  asked.delete("select"); // menu moves use the default click on purpose
  const missing = [...asked].filter((t) => !audio.includes(`case "${t}":`));
  check(missing.length === 0, `every sound has its own voice (missing: ${missing.join(", ") || "none"})`);
  // There is no speech anywhere in the game.
  check(
    !/speechSynthesis|SpeechSynthesisUtterance|\bspeak\(/.test(
      fs.readFileSync("index.html", "utf8"),
    ) && !("voice" in o),
    "the game has no speech and no announcer setting",
  );
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  renderer.render(o);
  const buttons = renderer.buttons;
  check(
    buttons.length === 7 &&
      buttons.every((b, i) => b.y >= 140 && b.y + b.h <= 334) &&
      buttons.every((b, i) => !i || b.y >= buttons[i - 1].y + buttons[i - 1].h),
    "its seven buttons fit the panel without touching",
  );
}
// 7. The clock shows tenths of a second.
{
  const g = clearCourse(0);
  const shows = (time) => ((g.time = time), g.clockText());
  check(
    shows(23.44) === "23.5" && shows(23.4) === "23.4" && shows(9) === "09.0",
    "the clock reads seconds and tenths, rounded up",
  );
  check(
    shows(0.3) === "00.3" && shows(0.01) === "00.1" && shows(0) === "00.0",
    "it reads 00.0 only when the time is gone",
  );
  check(shows(104.96) === "105.0", "and copes with three figures");
  // The HUD draws that text.
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const drawn = [];
  const text = renderer.text;
  renderer.text = function (s, ...rest) {
    drawn.push(String(s));
    return text.call(this, s, ...rest);
  };
  g.time = 31.27;
  renderer.render(g);
  check(drawn.includes("31.3"), "the HUD clock shows tenths");
}
// 8. Score numbers float where points are won. They are display only.
{
  const S = TR.TUNING.scorePopup,
    B = TR.TUNING.boost;
  const g = clearCourse(2);
  const t = g.track;
  const seg = t.segs.find((s, i) => s.type === "flat" && i > 0);
  const z = (seg.z0 + seg.z1) / 2;
  Object.assign(g.p, { z, tube: false, x: 0, vx: 0, v: g.stat.speed });
  g.time = 99;
  g.update(TR.STEP);
  // A kill, far ahead: the number stands where the kill was.
  const drone = { kind: "drone", z: g.p.z + 900, x: 40, y: -20, env: "flat" };
  g.destroy(drone);
  check(
    g.popups.length === 1 &&
      g.popups[0].text === "+250" &&
      g.popups[0].z === drone.z &&
      g.popups[0].x === 40,
    "a kill leaves its score floating where it happened",
  );
  g.destroy({ kind: "flyer", z: g.p.z + 900, x: 0, y: -70 });
  check(
    g.popups[1].text === "+" + TR.TUNING.flyer.score,
    "a flyer's score too",
  );
  // Boost pads, with the chain's rising score.
  g.objects = [
    { kind: "boost", z: g.p.z + 6, x: g.p.sx, y: g.p.sy, env: "flat" },
    { kind: "boost", z: g.p.z + 16, x: g.p.sx, y: g.p.sy, env: "flat" },
  ];
  g.update(TR.STEP);
  g.update(TR.STEP);
  check(
    g.popups.at(-2).text === "+" + B.padScore &&
      g.popups.at(-1).text === "+" + 2 * B.padScore,
    "boost pads show what each paid",
  );
  check(
    g.popups.at(-1).z >= g.p.z + S.ahead - 1e-9 &&
      g.popups.at(-1).y < g.p.sy - S.lift + 1,
    `one won at the craft starts ${S.lift} u above it and is kept ${S.ahead} u ahead, to be read`,
  );
  // The bonus for a clean pass through a gate.
  const gate = { kind: "gate", z: g.p.z + 6, lane: 0, env: "flat" };
  gate.gap = TR.TUNING.track.gateGap;
  g.p.x = 0;
  g.objects = [gate];
  const before = g.popups.length;
  g.update(TR.STEP);
  check(
    gate.used &&
      g.popups.length === before + 1 &&
      g.popups.at(-1).text === "+100",
    "a clean pass through a gate shows its bonus",
  );
  // They rise and go.
  const y0 = g.popups.at(-1).y;
  g.objects = [];
  g.update(TR.STEP);
  check(g.popups.at(-1).y < y0, "a number rises");
  for (let i = 0; i < Math.ceil(S.life / TR.STEP) + 1; i++) {
    g.time = 99;
    g.update(TR.STEP);
  }
  check(g.popups.length === 0, `and is gone after ${S.life} s`);
  for (let i = 0; i < S.max + 5; i++) g.popup(100, g.p.z, 0, 0);
  check(g.popups.length === S.max, `never more than ${S.max} at once`);
  // The renderer draws them.
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const drawn = [];
  const text = renderer.text;
  renderer.text = function (s, ...rest) {
    drawn.push(String(s));
    return text.call(this, s, ...rest);
  };
  g.popups = [];
  g.popup(250, g.p.z + 600, 0, 0);
  renderer.render(g);
  check(drawn.includes("+250"), "the renderer draws the number");
  // Display only: a whole run is the same with them switched off, and the
  // effects' random numbers are left where they were.
  const run = (life) => {
    const kept = S.life;
    S.life = life;
    const r = clearCourse(4);
    r.loadTrack();
    r.mode = "play";
    let shown = 0;
    for (let i = 0; i < 120 * 25 && r.mode === "play"; i++) {
      const c = lineBot(r);
      r.time = 99;
      r.update(TR.STEP, c.control, c.fire);
      shown = Math.max(shown, r.popups.length);
    }
    S.life = kept;
    const state = [r.p, r.score, r.stars, r.kills, r.boosts, r.playClock];
    return { state: JSON.stringify(state), next: r.fxRandom(), shown };
  };
  const on = run(S.life),
    off = run(0);
  check(on.shown > 0 && off.shown === 0, "numbers appear in a real run");
  check(
    on.state === off.state && on.next === off.next,
    "the run and its random numbers are the same with or without them",
  );
}
// 9. The boost bar tells the hold (full speed) from the decay (speed
// falling back to cruise).
{
  const B = TR.TUNING.boost,
    C = TR.TUNING.speedFeel.boostBar;
  const g = clearCourse(0);
  const at = (boost) => {
    Object.assign(g.p, { boost, boostChain: 1 });
    return g.boostChainView();
  };
  const full = g.boostTime;
  let v = at(full);
  check(
    v.phase === "hold" && v.hold === 1 && v.decay === 1,
    "a fresh boost is all hold, with the decay still whole",
  );
  v = at(B.decay + (full - B.decay) / 4);
  check(
    v.phase === "hold" && Math.abs(v.hold - 0.25) < 1e-9 && v.decay === 1,
    "the hold runs down first",
  );
  v = at(B.decay / 2);
  check(
    v.phase === "decay" && v.hold === 0 && Math.abs(v.decay - 0.5) < 1e-9,
    "then the decay",
  );
  check(
    Math.abs(v.decayShare - B.decay / full) < 1e-9 && C.hold !== C.decay,
    "the decay takes its share of the bar, in its own colour",
  );
  // The phase matches what the speed is doing.
  const h = straightTube();
  h.p.boost = h.boostTime;
  h.p.boostChain = 1;
  let wrong = 0,
    seen = { hold: 0, decay: 0 },
    top = h.stat.speed * B.multiplier;
  for (let i = 0; i < 2000 && h.p.boost > 0; i++) {
    const before = h.p.v;
    h.hold(0, false);
    const view = h.boostChainView();
    if (!view) break;
    seen[view.phase]++;
    // In the decay the speed is falling; in the hold it is not.
    if (view.phase === "decay" && h.p.v > before + 1e-9) wrong++;
    if (view.phase === "hold" && h.p.v < before - 1e-9 && before <= top)
      wrong++;
  }
  check(
    seen.hold > 0 && seen.decay > 0 && wrong === 0,
    "hold is while speed is at or climbing to full boost; decay is while it falls",
  );
  // The HUD draws the two parts in their colours.
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const bars = (boost) => {
    at(boost);
    const drawn = [];
    const rect = renderer.rect;
    renderer.rect = function (x, y, w, h, c) {
      // The boost bar is the only bar 5 px tall.
      if (h === 5 && w > 0 && (c === C.hold || c === C.decay))
        drawn.push([c, w]);
      return rect.call(this, x, y, w, h, c);
    };
    renderer.render(g);
    renderer.rect = rect;
    return drawn;
  };
  const early = bars(full),
    late = bars(B.decay / 2);
  check(
    early.length === 2 && early.some(([c]) => c === C.hold),
    "in the hold the bar shows both parts",
  );
  check(
    late.length === 1 &&
      late[0][0] === C.decay &&
      late[0][1] < early.find(([c]) => c === C.decay)[1],
    "in the decay only the decay part is left, and it is shrinking",
  );
}
// 10. The shockwave is drawn for 2.0 s; it does damage for as long as before.
{
  const S = TR.TUNING.shock;
  check(
    S.visual === 2 && S.duration === 1.05,
    "drawn for 2.0 s, harmful for 1.05 s",
  );
  const g = clearCourse(2);
  Object.assign(g.p, { v: g.stat.speed });
  g.charges = 1;
  g.time = 99;
  g.shock();
  let harmful = 0,
    drawn = 0,
    last = 0,
    fades = true;
  for (let i = 0; i < 600; i++) {
    g.time = 99;
    g.update(TR.STEP);
    if (g.shockT > 0) harmful++;
    const ring = g.shockRing();
    if (!ring) break;
    drawn++;
    const ahead = ring.z - g.p.z;
    if (ahead < last - 1e-6) fades = false; // the ring only ever runs on
    if (g.shockT > 0 && (ring.fade !== 1 || ring.z !== g.shockFront()))
      fades = false;
    last = ahead;
  }
  check(
    Math.abs(drawn * TR.STEP - S.visual) < 2 * TR.STEP &&
      Math.abs(harmful * TR.STEP - S.duration) < 2 * TR.STEP,
    `the ring is drawn for ${(drawn * TR.STEP).toFixed(2)} s and harmful for ${(harmful * TR.STEP).toFixed(2)} s`,
  );
  check(
    fades && Math.abs(last - S.visual * S.speed) < 2 * S.speed * TR.STEP,
    "while harmful the ring is the front; afterwards it runs on down the track",
  );
  // Damage unchanged: what a wave destroys does not depend on how long it
  // is drawn. A drone the front reaches in time goes; one it only reaches
  // as a picture stays.
  const reach = S.duration * S.speed;
  const fate = (visual, ahead) => {
    const kept = S.visual;
    S.visual = visual;
    const h = straightTube();
    const drone = { kind: "drone", z: h.p.z + ahead, x: 0, y: 0, env: "tube" };
    h.objects = [drone];
    h.charges = 1;
    h.shock();
    for (let i = 0; i < 300; i++) h.hold(0);
    S.visual = kept;
    return !!drone.dead;
  };
  for (const visual of [S.duration, 2, 5])
    check(
      fate(visual, reach - 60) && !fate(visual, reach + 60),
      `drawn for ${visual} s, the wave still reaches ${reach} u and no further`,
    );
  // The renderer draws the fading ring, where shockRing() says.
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const r = clearCourse(2);
  Object.assign(r.p, { v: r.stat.speed });
  r.charges = 1;
  r.shock();
  for (let i = 0; i < 180; i++) {
    r.time = 99;
    r.update(TR.STEP); // 1.5 s: past the damage, still drawn
  }
  const seen = [];
  const project = renderer.project;
  renderer.project = function (z, ...rest) {
    seen.push(z);
    return project.call(this, z, ...rest);
  };
  renderer.render(r);
  const ring = r.shockRing();
  check(
    r.shockT === 0 &&
      ring &&
      ring.fade > 0 &&
      ring.fade < 1 &&
      seen.includes(ring.z),
    "at 1.5 s the wave does no harm and its ring is still drawn, fading",
  );
}
// 11. Course 1's star rows: the stars of a row are 0.17 s apart at cruise.
{
  const K = TR.TUNING.track;
  const t = TR.makeTrack(0);
  const gap = K.rowStarSeconds * K.naturalSpeed;
  check(
    K.rowStarSeconds === 0.17 && Math.abs(gap - 204) < 1e-9,
    "0.17 s at cruise is 204 u",
  );
  const ground = t.objects
    .filter((o) => o.kind === "star")
    .map((o) => o.z);
  // Split into rows wherever the gap is longer than a row's own spacing.
  const rows = [];
  for (const z of ground)
    if (rows.length && z - rows.at(-1).at(-1) < gap * 1.5) rows.at(-1).push(z);
    else rows.push([z]);
  // The rows written for the route taken by keeping left at every fork.
  const authored = TR.courses[0].parts
    .flatMap((p) => (p.fork ? p.fork.left.events : p.events))
    .filter((e) => e[0] === "stars");
  check(
    rows.length === authored.length &&
      rows.every((r, i) => r.length === authored[i][3]),
    `all ${rows.length} rows are there, each with every one of its stars`,
  );
  check(
    rows.every((r) =>
      r.every((z, i) => !i || Math.abs(z - r[i - 1] - gap) < 1e-6),
    ),
    "within a row the stars are 0.17 s apart at cruise",
  );
  check(
    ground.every((z) => z < t.len - 200),
    "no row runs into the finish",
  );
  // There are no ramps anywhere (removed in playtest pass 2).
  check(
    [
      ...TR.courses.map((_, i) => TR.makeTrack(i)),
      ...[0, 1, 2].map((i) => TR.makeTrack(i, true)),
    ].every((tr) => !tr.objects.some((o) => o.kind === "ramp" || o.air)),
    "no course or endless sector has a ramp or a jump star",
  );
  // Later courses keep their single stars.
  const later = TR.makeTrack(2)
    .objects.filter((o) => o.kind === "star")
    .map((o) => o.z);
  check(
    later.every((z, i) => !i || z - later[i - 1] > gap * 2),
    "courses with single stars are not affected",
  );
}
// 12. Course 1: gold needs 75% of its stars. Completing it, and what it
// pays, go by the target as before.
{
  const M = TR.TUNING.medal;
  const t = TR.makeTrack(0);
  check(
    t.goldStars === Math.round(M.rowsGoldShare * t.starTotal) &&
      t.target === 61,
    `course 1: target ${t.target}, gold at ${t.goldStars} of ${t.starTotal} stars`,
  );
  for (let i = 1; i < TR.courses.length; i++) {
    const other = TR.makeTrack(i);
    check(
      other.goldStars === other.target,
      `course ${i + 1}: gold still goes by the target`,
    );
  }
  check(
    [0, 1, 2].every((i) => {
      const e = TR.makeTrack(i, true, 99);
      return e.goldStars === e.target;
    }),
    "endless sectors too",
  );
  const finishWith = (stars) => {
    const g = clearCourse(0);
    g.stars = stars;
    g.time = 0.5 * g.track.time; // plenty left
    const charges = g.charges;
    g.finish();
    return { ...g.reward, gained: g.charges - charges, mode: g.mode };
  };
  const justMet = finishWith(t.target),
    nearly = finishWith(t.goldStars - 1),
    gold = finishWith(t.goldStars),
    short = finishWith(t.target - 1);
  check(
    justMet.medal === "SILVER" && nearly.medal === "SILVER",
    "the target met with time in hand, but under 75% of the stars, is silver",
  );
  check(gold.medal === "GOLD", "75% of the stars with time in hand is gold");
  check(
    justMet.earned === 1 &&
      justMet.gained === 1 &&
      justMet.mode === "service" &&
      justMet.lines.some((l) => l.key === "target") &&
      short.earned === 0 &&
      !short.lines.some((l) => l.key === "target"),
    "completion, the shockwave and the target's credits still go by the target",
  );
  const E = TR.TUNING.economy;
  check(
    gold.credits - justMet.credits === (t.goldStars - t.target) * E.perRowStar,
    "credits are as before: gold pays nothing of its own",
  );
  // The scripted player still takes gold there in every vehicle.
  for (let ship = 0; ship < TR.SHIPS.length; ship++) {
    const r = runBot(TR, 0, lineBot, ship);
    check(
      r.medal === "GOLD" && r.stars >= t.goldStars,
      `${TR.SHIPS[ship].name}: the scripted player earns gold on course 1 (${r.stars} stars)`,
    );
  }
}
// Each craft carries a difficulty tag for the garage.
check(
  TR.SHIPS.map((s) => `${s.name} ${s.level}`).join() ===
    "VECTOR STANDARD,VIPER EXPERT,BULWARK FORGIVING",
  "garage difficulty tags: Bulwark forgiving, Vector standard, Viper expert",
);
// 13. sloppyBot, the report-only player with human limits. These check the
// bot's own workings; nothing is asked of how well it does.
{
  check(
    SLOPPY.delay === 0.18 &&
      SLOPPY.lookahead === 0.8 &&
      SLOPPY.precision === 0.1,
    "sloppyBot: delay 0.18 s, lookahead 0.8 s, steering precision 0.1",
  );
  check(
    SLOPPY.gain.VECTOR === 0.15 &&
      SLOPPY.gain.VIPER === 0.12 &&
      SLOPPY.gain.BULWARK === 0.2 &&
      TR.SHIPS.every((s) => SLOPPY.gain[s.name] > 0),
    "sloppyBot: a steering gain tuned for each vehicle",
  );
  // Fly course 3 with lineBot and ask four sloppy bots at every step.
  const g = clearCourse(2);
  g.loadTrack();
  g.mode = "play";
  const lag = Math.round(SLOPPY.delay / TR.STEP);
  const sharp = sloppyBot({ ...SLOPPY, delay: 0, precision: 0 }),
    late = sloppyBot({ ...SLOPPY, precision: 0 }),
    whole = sloppyBot(),
    blind = sloppyBot({ ...SLOPPY, lookahead: 0 });
  const out = { sharp: [], late: [], whole: [], blind: [] };
  for (let i = 0; i < 120 * 12; i++) {
    out.sharp.push(sharp(g).control);
    out.late.push(late(g).control);
    out.whole.push(whole(g).control);
    out.blind.push(blind(g).control);
    const c = lineBot(g);
    g.time = 99;
    g.update(TR.STEP, c.control, c.fire);
  }
  check(
    out.sharp.some((c) => c !== 0) &&
      out.late.every((c, i) => c === (i < lag ? 0 : out.sharp[i - lag])),
    `what it decides reaches the controls ${lag} steps (${SLOPPY.delay} s) later`,
  );
  const off = out.whole.map((c, i) => Math.abs(c - out.late[i]));
  check(
    Math.max(...off) <= SLOPPY.precision + 1e-9 &&
      Math.max(...off) > SLOPPY.precision / 2 &&
      out.whole.every((c, i) => out.late[i] !== 0 || c === 0),
    `its steering is off by up to ${SLOPPY.precision}, and only while it steers`,
  );
  const steering = (list) => list.filter((c) => c !== 0).length;
  check(
    steering(out.blind) < 0.05 * steering(out.sharp),
    `with no view ahead it hardly steers (${steering(out.blind)} steps against ${steering(out.sharp)}): what it sees is set by the lookahead`,
  );
  const once = runBot(TR, 2, sloppyBot(), 0),
    again = runBot(TR, 2, sloppyBot(), 0);
  check(
    JSON.stringify(once) === JSON.stringify(again),
    "a sloppyBot run repeats exactly",
  );
}
// 14. The campaign runner behind tools/economy.mjs: upgrades and credits
// carry forward. These check its bookkeeping, not how the campaigns go.
{
  check(
    ["speed", "handling", "combat", "balanced"].every((b) => b in BUILDS),
    "builds: speed, handling, combat and balanced",
  );
  const rows = runCampaign(TR, lineBot, 0, "speed");
  const plain = runBot(TR, 0, lineBot, 0);
  check(
    rows.length === TR.courses.length &&
      rows[0].timeLeft === plain.timeLeft &&
      rows[0].stars === plain.stars &&
      rows[0].credits === plain.credits,
    "a campaign's first course is the plain run of course 1",
  );
  const price = (key, level) => {
    const u = TR.UPGRADES.find((u) => u.key === key);
    return Math.round(u.cost * (1 + level * TR.TUNING.economy.costStep));
  };
  let bank = 0,
    level = TR.freshUp(),
    sound = true;
  for (const r of rows) {
    // It was flown with what had been bought so far ...
    if (JSON.stringify(r.level) !== JSON.stringify(level)) sound = false;
    bank += r.credits;
    // ... and then bought down the speed list, in order, while it could pay.
    for (const item of r.bought) {
      const name = item.replace(/ \d$/, "");
      const key = TR.UPGRADES.find((u) => u.name === name).key;
      if (key !== BUILDS.speed.find((k) => level[k] < 3)) sound = false;
      bank -= price(key, level[key]);
      level[key]++;
    }
    const next = BUILDS.speed.find((k) => level[k] < 3);
    if (bank !== r.bank || bank < 0 || bank >= price(next, level[next]))
      sound = false;
  }
  check(
    sound && rows[1].level.engine === 1,
    "levels and credits carry from course to course, bought in the build's order",
  );
  const fast = runCampaign(TR, lineBot, 0, "speed")[1],
    slow = runBot(TR, 1, lineBot, 0);
  check(
    fast.timeLeft > slow.timeLeft,
    `the upgrade is really fitted: course 2 with ENGINE 1 leaves ${fast.timeLeft.toFixed(1)} s against ${slow.timeLeft.toFixed(1)} s`,
  );
}
// ---- The credit tally before the shop ----
{
  // Finish course 2 with the star target met, a few kills and time in hand.
  const finished = () => {
    const g = clearCourse(1);
    g.credits = 40;
    g.stars = g.track.target;
    g.kills = 3;
    g.time = 30.7;
    g.p.z = g.track.len - 1;
    g.p.v = g.stat.speed; // at cruise, so one step crosses the line
    g.update(TR.STEP);
    return g;
  };
  const Y = TR.TUNING.tally,
    E = TR.TUNING.economy;
  const g = finished();
  check(g.mode === "service" && g.tally, "finishing starts the tally");
  check(g.credits === 40 + g.reward.credits, "credits are paid at the finish");
  const paid = g.credits;
  // Watch it play out on game time.
  let seconds = 0,
    order = [],
    sounds = { tick: 0, chime: 0, total: 0 };
  check(g.clockShown() === g.time, "clock is full before the tally");
  while (!g.shopOpen && seconds < 12) {
    g.events.length = 0;
    g.update(TR.STEP);
    seconds += TR.STEP;
    for (const e of g.events) if (e.type in sounds) sounds[e.type]++;
    const v = g.tallyView();
    v.lines.forEach((l) => {
      if (l.text && !order.includes(l.key)) order.push(l.key);
    });
    if (!g.tally.done) {
      check(!g.buy(0), "no purchase while the tally runs");
      if (g.credits !== paid) throw new Error("tally changed the balance");
    }
  }
  const view = g.tallyView();
  check(
    order.join() === "time,stars,kills,course,target",
    "lines appear one at a time, in order: " + order,
  );
  check(
    view.lines.reduce((a, l) => a + l.value, 0) === g.reward.credits,
    "the displayed lines sum to the credits awarded",
  );
  check(
    view.total.value === g.reward.credits && view.balance === paid,
    "the total rolls into the balance",
  );
  const byKey = Object.fromEntries(view.lines.map((l) => [l.key, l]));
  check(
    byKey.time.text === `TIME 30 X ${E.perSecond} =` &&
      byKey.time.value === 30 * E.perSecond &&
      byKey.stars.text === `STARS ${g.stars} X ${E.perStar} =` &&
      byKey.kills.value === 3 * E.perKill &&
      byKey.target.note === "SHOCKWAVE +1",
    "lines show their working at the TUNING rates",
  );
  check(g.clockShown() === 0, "the clock has drained to zero");
  check(g.credits === paid, "watching the tally leaves the balance alone");
  const length = Y.delay + g.tally.duration;
  check(
    length >= 4 && length <= 5.2,
    `the tally takes 4 to 5 s (${length.toFixed(1)})`,
  );
  check(
    g.shopOpen && seconds < length + Y.autoOpen + 0.1,
    "then the shop opens",
  );
  check(
    sounds.tick > 20 && sounds.chime === 1 && sounds.total === 1,
    "ticks while counting, one chime for the target, one tone for the total",
  );
  // Skipping: first press completes the tally, second opens the shop.
  const s = finished();
  for (let i = 0; i < 150; i++) s.update(TR.STEP);
  check(!s.tally.done, "still counting after 1.25 s");
  s.action();
  check(s.tally.done && !s.shopOpen, "first press skips to the finished tally");
  check(
    JSON.stringify(s.tallyView().lines.map((l) => l.value)) ===
      JSON.stringify(view.lines.map((l) => l.value)) &&
      s.tallyView().balance === paid,
    "a skipped tally shows the same figures",
  );
  for (let i = 0; i < 360; i++) s.update(TR.STEP);
  check(!s.shopOpen, "after a skip the shop waits for a second press");
  s.credits += 1000;
  check(
    !s.buy(0) && s.credits === paid + 1000,
    "the shop rejects purchases until then",
  );
  s.credits -= 1000;
  s.action();
  check(
    s.shopOpen && s.credits === paid,
    "second press opens the shop; same balance",
  );
  s.action(0);
  check(s.up.engine === 0, "the shop ignores input just after it opens");
  for (let i = 0; i < 60; i++) s.update(TR.STEP);
  s.credits = 1000;
  s.action(0);
  check(s.up.engine === 1, "and takes purchases once it is in");
  // A run that misses the star target has no target line.
  const m = finished.call(null);
  const miss = clearCourse(1);
  miss.stars = 0;
  miss.p.z = miss.track.len - 1;
  miss.p.v = miss.stat.speed;
  miss.update(TR.STEP);
  check(
    !miss.tally.lines.some((l) => l.key === "target") &&
      m.tally.lines.some((l) => l.key === "target"),
    "the target line appears only when the target is met",
  );
}
// The craft stays fully on screen, between the HUD bars, at both road rails
// and at the highest wall angles, for every vehicle.
{
  const renderer = new TR.Renderer({ getContext: () => ({}) });
  const VIEW = { left: 0, top: 36, right: TR.W, bottom: 350 };
  const onScreen = (g, label) => {
    const b = renderer.craftBounds(g);
    check(
      b &&
        b[0] >= VIEW.left &&
        b[1] >= VIEW.top &&
        b[2] <= VIEW.right &&
        b[3] <= VIEW.bottom,
      `${label}: craft fully on screen (bounds ${b && b.map(Math.round)})`,
    );
  };
  TR.SHIPS.forEach((ship, index) => {
    for (const side of [-1, 1]) {
      // Held against a rail on the narrowest road of the campaign.
      const g = clearCourse(2, index);
      const road = g.track.segs
        .filter((s) => s.type === "flat")
        .reduce((a, b) => (b.w < a.w ? b : a));
      const z = (road.z0 + road.z1) / 2;
      for (let i = 0; i < 240; i++) {
        Object.assign(g.p, { z, v: g.stat.speed, tube: false });
        g.time = 99;
        g.update(TR.STEP, side);
      }
      g.p.z = z;
      check(
        Math.abs(Math.abs(g.p.x) - g.roadLimit(z)) < 1,
        `${ship.name}: reached the rail`,
      );
      // Its side stops short of the rail; it never overlaps it.
      check(
        Math.abs(g.p.x) + g.halfWidth <= g.track.roadProfile(z).w - 1,
        `${ship.name}: clear of the ${side < 0 ? "left" : "right"} rail`,
      );
      onScreen(g, `${ship.name} at the ${side < 0 ? "left" : "right"} rail`);
      // Held on the wall: where a bend alone carries it, and at vertical.
      for (const theta of [TR.TUNING.tunnel.naturalMaxAngle, Math.PI / 2]) {
        const t = straightTube(index);
        for (let i = 0; i < 240; i++) {
          Object.assign(t.p, { a: Math.PI / 2 + side * theta, w: 0 });
          t.hold(0);
        }
        Object.assign(t.p, {
          a: Math.PI / 2 + side * theta,
          sx: TR.RS * Math.cos(Math.PI / 2 + side * theta),
          sy: TR.RS * Math.sin(Math.PI / 2 + side * theta),
        });
        onScreen(
          t,
          `${ship.name} ${Math.round(theta / DEG)} degrees up the ${side > 0 ? "left" : "right"} wall`,
        );
      }
    }
  });
}
// Scripted players, against the clock.
// - lineBot (steers for stars, avoids obstacles) finishes every course and
//   endless sector in every vehicle. Limits are its own time in that
//   vehicle plus the same spare seconds for all: the track's slack share of
//   its time in the Vector. So the time it has left is within 3 points (of
//   the Vector's time) of that spare. In every vehicle it is never hit and
//   meets the star target.
// - noInputBot (never steers) is hit at least 3 times from course 2 on. On
//   campaign courses 2 to 6, in every vehicle, it never earns gold and has
//   under 10% of the limit left if it finishes. The table shows its credits
//   against lineBot's, to keep an eye on the runs that do scrape home.
// - The stored limits are what tools/limits.mjs would write today.
// - sloppyBot (lineBot with a reaction delay, a short view ahead and an
//   unsteady hand) is only reported, beside lineBot. Nothing is asked of it.
{
  const rows = [],
    pairs = [],
    sloppyHome = {};
  const runs = [
    ...TR.courses.map((_, i) => ({ course: i, label: String(i + 1) })),
    ...[0, 1, 2].map((i) => ({
      course: i,
      endless: true,
      label: "E" + (i + 1),
    })),
  ];
  // lineBot's untimed run in the Vector sets the spare seconds on each track.
  for (const run of runs)
    run.vector = runBot(TR, run.course, lineBot, 0, run.endless, false).seconds;
  TR.SHIPS.forEach((vehicle, ship) => {
    for (const run of runs) {
      const name = `the ${vehicle.name} on ${run.label}`;
      // lineBot
      const r = runBot(TR, run.course, lineBot, ship, run.endless);
      const slack = TR.slackFor(run.course, !!run.endless);
      const spare = run.vector * slack;
      check(r.finished, `lineBot finishes in ${name}`);
      check(
        Math.abs(r.timeLeft - spare) <= 0.03 * run.vector,
        `lineBot's time left is within 3 points of the ${spare.toFixed(1)} s spare in ${name} (${r.timeLeft.toFixed(1)} s)`,
      );
      const untimed = runBot(TR, run.course, lineBot, ship, run.endless, false);
      check(
        TR.limitFrom(untimed.seconds, run.course, !!run.endless, run.vector) ===
          r.limit,
        `the stored limit for ${name} is current (run node tools/limits.mjs --write)`,
      );
      {
        check(r.hits === 0, `lineBot is never hit in ${name}`);
        check(r.stars >= r.target, `lineBot meets the star target in ${name}`);
      }
      // noInputBot
      const n = runBot(TR, run.course, noInputBot, ship, run.endless);
      if (run.endless || run.course > 0) {
        if (ship === 0)
          check(
            n.hits >= 3,
            `${run.label}: a craft that never steers is hit at least 3 times (${n.hits})`,
          );
        // Never steering must not pay off. It may scrape home on a course,
        // but never with gold, and never with time to spare.
        if (!run.endless) {
          check(
            n.medal !== "GOLD",
            `course ${run.label}: a ${vehicle.name} that never steers does not earn gold`,
          );
          check(
            !n.finished || n.timeLeft < 0.1 * n.limit,
            `course ${run.label}: a ${vehicle.name} that never steers has under 10% of the limit left (${n.timeLeft.toFixed(1)} of ${n.limit})`,
          );
        }
      }
      // On campaign courses 2 to 6 sloppyBot also flies four more seeds, to
      // show how often it gets home.
      const seeds = [1, 2, 3, 4, 5].map((seed) =>
        !run.endless && run.course > 0
          ? runBot(TR, run.course, sloppyBot(SLOPPY, seed), ship)
          : null,
      );
      pairs.push([
        `${vehicle.name.slice(0, 2)}${run.label}`,
        r,
        seeds[0] ?? runBot(TR, run.course, sloppyBot(), ship, run.endless),
        seeds[0]
          ? `finishes ${seeds.filter((x) => x.finished).length} of 5 seeds`
          : "",
      ]);
      if (seeds[0])
        sloppyHome[vehicle.name] =
          (sloppyHome[vehicle.name] || 0) +
          seeds.filter((x) => x.finished).length;
      rows.push({
        bot: "noInputBot",
        ...n,
        versus: r.credits,
        course: `${vehicle.name.slice(0, 2)}${run.label}`,
      });
      rows.push({
        bot: "lineBot",
        ...r,
        course: `${vehicle.name.slice(0, 2)}${run.label}`,
      });
    }
  });
  rows.sort((a, b) => (a.bot < b.bot ? 1 : a.bot > b.bot ? -1 : 0));
  console.log(
    "course column: VE Vector, VI Viper, BU Bulwark + course (E = endless sector)",
  );
  console.log(botTable(rows));
  console.log(
    `\nsloppyBot: reaction delay ${SLOPPY.delay} s, sees ${SLOPPY.lookahead} s ahead, steering off by up to ${SLOPPY.precision}, steering gain ${TR.SHIPS.map((s) => `${s.name} ${SLOPPY.gain[s.name]}`).join(", ")}. Report only. Rows are seed 1.`,
  );
  console.log(pairTable(pairs));
  console.log(
    "courses 2 to 6 over five seeds: " +
      TR.SHIPS.map(
        (s) => `${s.name} finishes ${sloppyHome[s.name]} of 25`,
      ).join(", "),
  );
}
// About half of the tunnel obstacles and gates block the natural line. The
// guard before each exit funnel is always on it and is not counted.
for (let i = 0; i < TR.courses.length + 3; i++) {
  const hazards = (
    i < TR.courses.length
      ? TR.makeTrack(i)
      : TR.makeTrack(i - TR.courses.length, true)
  ).objects.filter(
    (o) =>
      o.env === "tube" &&
      !o.guard &&
      ["block", "armored", "drone", "gate"].includes(o.kind),
  );
  const share = hazards.filter((o) => o.onLine).length / hazards.length;
  check(
    share >= 0.25 && share <= 0.7,
    `track ${i + 1}: about half the tunnel hazards are on the natural line`,
  );
}
// ---- Playtest pass 1: steering weight ----
{
  const WEIGHT = TR.TUNING.weight,
    BODY = TR.TUNING.body,
    CAMERA = TR.TUNING.camera;
  const [vector, viper, bulwark] = TR.SHIPS.map((s) => WEIGHT[s.name]);
  check(
    Math.abs(vector.ramp - 0.12) < 0.03,
    "the Vector's steering ramp is about 0.12 s",
  );
  check(
    Math.abs(vector.roadCoast - 4.5) < 0.6 &&
      Math.abs(vector.tunnelCoast - 5) < 0.6,
    "the Vector coasts on damping of about 4.5 on the road and 5 in a tunnel",
  );
  check(
    Math.abs(CAMERA.sideFollow - 0.45) < 0.06,
    "the camera follows about 0.45 of the craft's sideways position",
  );
  check(
    bulwark.ramp > vector.ramp && vector.ramp > viper.ramp,
    "heavier craft have a longer steering ramp",
  );
  check(
    bulwark.roadCoast < vector.roadCoast &&
      vector.roadCoast < viper.roadCoast &&
      bulwark.tunnelCoast < vector.tunnelCoast &&
      vector.tunnelCoast < viper.tunnelCoast,
    "heavier craft carry further after the steering is let go",
  );
  check(
    bulwark.climbSpin < vector.climbSpin && vector.climbSpin < viper.climbSpin,
    "heavier craft climb the tube wall more slowly",
  );
  // Climbing away from the floor never turns faster than the vehicle's cap,
  // even boosted at full steer; falling back toward the floor is not capped.
  TR.SHIPS.forEach((ship, index) => {
    const cap = WEIGHT[ship.name].climbSpin;
    let g = straightTube(index),
      climb = 0;
    for (let i = 0; i < 120 * 2; i++) {
      g.hold(-1, true);
      if (g.p.w * around(g) > 0) climb = Math.max(climb, Math.abs(g.p.w));
    }
    check(
      climb <= cap + 1e-9 && climb > 0.9 * cap,
      `${ship.name}: climbs at up to its cap of ${cap} rad/s (${climb.toFixed(2)})`,
    );
    g = straightTube(index);
    g.p.a = Math.PI;
    let fall = 0;
    for (let i = 0; i < 120; i++) {
      g.hold(0);
      fall = Math.max(fall, Math.abs(g.p.w));
    }
    check(
      fall > cap,
      `${ship.name}: falls back faster than it can climb (${fall.toFixed(2)} rad/s)`,
    );
  });
  // A game held at one spot of a straight road at cruise.
  const onRoad = (ship) => {
    const g = clearCourse(0, ship);
    const z = 600;
    g.roadLimit = () => 1e6; // no rails in the way
    g.hold = (control, analog = false) => {
      Object.assign(g.p, { z, v: g.stat.speed, tube: false });
      g.time = 99;
      g.update(TR.STEP, control, false, analog);
    };
    return g;
  };
  const seconds = (n) => Math.round(n / TR.STEP);
  const carried = [],
    swung = [];
  TR.SHIPS.forEach((ship, index) => {
    const w = WEIGHT[ship.name],
      rampSteps = Math.round(w.ramp / TR.STEP);
    // The ramp. A key press reaches full steer after the ramp time, not
    // before, and falls away as slowly. A stick steers at once.
    const g = onRoad(index);
    for (let i = 0; i < rampSteps - 2; i++) g.hold(1);
    check(
      g.p.steer > 0.5 && g.p.steer < 1,
      `${ship.name}: a key press is still easing in just before its ramp time`,
    );
    for (let i = 0; i < 4; i++) g.hold(1);
    check(g.p.steer === 1, `${ship.name}: and is at full steer just after it`);
    for (let i = 0; i < rampSteps - 2; i++) g.hold(0);
    check(
      g.p.steer > 0 && g.p.steer < 0.5,
      `${ship.name}: a released key is still easing out just before its ramp time`,
    );
    for (let i = 0; i < 4; i++) g.hold(0);
    check(g.p.steer === 0, `${ship.name}: and steers nothing just after it`);
    const stick = onRoad(index);
    stick.hold(0.6, true);
    check(stick.p.steer === 0.6, `${ship.name}: a stick steers directly`);
    stick.hold(-1, true);
    check(stick.p.steer === -1, `${ship.name}: at once, either way`);
    // Carry on the road: steer to full sideways speed, let go, and see how
    // far the craft still travels sideways.
    const road = onRoad(index);
    for (let i = 0; i < seconds(1.5); i++) road.hold(1);
    const from = road.p.x,
      speed = road.p.vx;
    for (let i = 0; i < seconds(3); i++) road.hold(0);
    const carry = road.p.x - from;
    carried.push(carry / speed); // seconds of sideways travel kept
    check(
      carry > speed / 8 + 1 && Math.abs(road.p.vx) < 1,
      `${ship.name}: carries on sideways after release, further than before this pass (${carry.toFixed(0)} u)`,
    );
    check(
      Math.abs(carry / speed - (1 / w.roadCoast + w.ramp / 2)) < 0.06,
      `${ship.name}: by about its coast damping and half its ramp`,
    );
    // Carry in a tunnel: hold the craft up the wall, let go, and it swings
    // past the floor before it settles.
    const tube = straightTube(index);
    for (let i = 0; i < seconds(1.5); i++) tube.hold(-1);
    const up = around(tube);
    let past = 0;
    for (let i = 0; i < seconds(4); i++) {
      tube.hold(0);
      past = Math.min(past, around(tube));
    }
    swung.push(-past / up);
    check(up > 0.5, `${ship.name}: full steer holds it up the wall`);
    check(
      -past > 0.02 * up && -past < 0.4 * up,
      `${ship.name}: let go, it swings a little past the floor (${(-past / DEG).toFixed(1)} degrees)`,
    );
    check(
      Math.abs(around(tube)) < 0.01 && Math.abs(tube.p.w) < 0.01,
      `${ship.name}: and settles on the floor`,
    );
    // Body. Steering right rolls the craft to the right and turns its nose
    // right, on the road and in a tunnel; left is the mirror image.
    for (const [where, make] of [
      ["road", () => onRoad(index)],
      ["tunnel", () => straightTube(index)],
    ]) {
      const right = make(),
        left = make();
      for (let i = 0; i < seconds(3); i++) {
        right.hold(1);
        left.hold(-1);
      }
      check(
        right.p.bank > 0.95 * BODY.rollSteer &&
          right.p.yaw > 0.95 * BODY.yawSteer,
        `${ship.name}, ${where}: rolls and turns its nose into a right turn`,
      );
      check(
        Math.abs(left.p.bank + right.p.bank) < 1e-9 &&
          Math.abs(left.p.yaw + right.p.yaw) < 1e-9,
        `${ship.name}, ${where}: left is the mirror of right`,
      );
      // Let go: it rocks a little past level, the other way, then levels.
      // In a tunnel it is also swinging back down the wall, which adds to it.
      let rock = 0;
      for (let i = 0; i < seconds(3); i++) {
        right.hold(0);
        rock = Math.min(rock, right.p.bank);
      }
      check(
        rock < -0.005 &&
          rock > -(where === "road" ? 0.25 : 0.4) * BODY.rollSteer,
        `${ship.name}, ${where}: a small counter-rock when steering stops (${(-rock / DEG).toFixed(1)} degrees)`,
      );
      check(
        Math.abs(right.p.bank) < 0.005 && Math.abs(right.p.yaw) < 0.005,
        `${ship.name}, ${where}: then it is level and straight`,
      );
    }
  });
  check(
    carried[2] > carried[0] && carried[0] > carried[1],
    "on the road the Bulwark carries longest and the Viper shortest",
  );
  check(
    swung[2] > swung[0] && swung[0] > swung[1],
    "in a tunnel the Bulwark swings furthest past the floor and the Viper least",
  );
  // The roll is stronger than before this pass, when a craft at full
  // sideways speed banked 0.001 rad per u/s.
  {
    const g = onRoad(0);
    for (let i = 0; i < seconds(1.5); i++) g.hold(1);
    check(
      g.p.bank > 1.3 * 0.001 * g.p.vx,
      "the roll into a turn is stronger than before this pass",
    );
  }
  // The nose really is drawn turned: its tip moves right on screen, and the
  // tail left, when the craft yaws right.
  {
    const renderer = new TR.Renderer({ getContext: () => ({}) });
    const g = onRoad(0);
    g.hold(0);
    const ends = () => {
      renderer.setCamera(g);
      const points = renderer
        .craftFaces(g)
        .flatMap(([f, v]) => f.p.map((q, i) => ({ z: q[2], x: v[i][0] })));
      const nose = points.reduce((a, b) => (b.z > a.z ? b : a)),
        tail = points.reduce((a, b) => (b.z < a.z ? b : a));
      return { nose: nose.x, tail: tail.x };
    };
    const straight = ends();
    g.p.yaw = BODY.yawSteer;
    const turned = ends();
    check(
      turned.nose > straight.nose + 1 && turned.tail < straight.tail - 1,
      "a craft that yaws right is drawn with its nose to the right",
    );
  }
  // Camera. Near the centre line it follows `sideFollow` of the craft's
  // sideways position, and with a lag: put the craft to one side and the
  // view is still catching up a tenth of a second later, and has arrived a
  // second after that.
  {
    const g = onRoad(0);
    const put = () => Object.assign(g.p, { x: 10, vx: 0 });
    put();
    g.hold(0);
    put();
    for (let i = 1; i < seconds(0.1); i++) {
      g.hold(0);
      put();
    }
    const share = g.camX / (10 * CAMERA.sideFollow);
    check(
      share > 0.2 && share < 0.6,
      `the view lags the craft: ${Math.round(share * 100)}% of the way after 0.1 s`,
    );
    for (let i = 0; i < seconds(1.5); i++) {
      g.hold(0);
      put();
    }
    check(
      Math.abs(g.camX / 10 - CAMERA.sideFollow) < 0.02,
      "and then follows its share of the craft's sideways position",
    );
  }
  {
    const renderer = new TR.Renderer({ getContext: () => ({}) });
    // The view rolls about the craft: a roll tilts the world and leaves the
    // craft where it was on screen.
    const g = onRoad(0);
    Object.assign(g.p, { x: 60 });
    g.hold(0);
    const where = (roll) => {
      g.camRoll = roll;
      renderer.setCamera(g);
      return [
        renderer.project(g.p.z, g.p.sx, g.p.sy),
        renderer.project(g.p.z + 600, -80, g.p.sy),
      ];
    };
    const [craft, far] = where(0),
      [craftRolled, farRolled] = where(0.15);
    check(
      Math.hypot(craft[0] - craftRolled[0], craft[1] - craftRolled[1]) < 0.01,
      "a camera roll does not move the craft on screen",
    );
    check(
      Math.hypot(far[0] - farRolled[0], far[1] - farRolled[1]) > 5,
      "it tilts the world round it",
    );
    // A rolled craft turns about its low side: its lowest point on screen
    // is no lower than when it is level.
    const lowest = (bank) => {
      g.camRoll = 0;
      g.p.bank = bank;
      return renderer.craftBounds(g)[3];
    };
    const level = lowest(0);
    check(
      lowest(BODY.rollSteer) <= level + 2 &&
        lowest(-BODY.rollSteer) <= level + 2,
      "a rolled craft does not sink its low side into the road",
    );
    // Steered hard from rail to rail and back, at a crawl, at cruise and
    // in a boost, every vehicle stays whole on screen between the HUD bars
    // at every step: the lagging view never lets it out.
    const VIEW = { left: 0, top: 36, right: TR.W, bottom: 350 };
    TR.SHIPS.forEach((ship, index) => {
      for (const pace of [0.2, 1, TR.TUNING.boost.multiplier]) {
        const d = clearCourse(2, index);
        const road = d.track.segs
          .filter((s) => s.type === "flat")
          .reduce((a, b) => (b.w > a.w ? b : a));
        const z = (road.z0 + road.z1) / 2;
        let out = 0;
        const steer = (n, control) => {
          for (let i = 0; i < n; i++) {
            Object.assign(d.p, { z, v: d.stat.speed * pace, tube: false });
            if (pace > 1) d.p.boost = 3;
            d.time = 99;
            d.update(TR.STEP, control);
            d.p.z = z;
            const b = renderer.craftBounds(d);
            out = Math.max(
              out,
              VIEW.left - b[0],
              b[2] - VIEW.right,
              VIEW.top - b[1],
              b[3] - VIEW.bottom,
            );
          }
        };
        steer(seconds(2), 1);
        steer(seconds(2), -1);
        steer(seconds(1), 1);
        steer(seconds(0.5), 0);
        check(
          out <= 0,
          `${ship.name} at ${pace} of cruise: whole on screen all the way from rail to rail (${out.toFixed(0)} px out)`,
        );
      }
    });
  }
  // The steering in effect is part of the game's state, so a run with the
  // ramp is as repeatable as one without.
  {
    const play = (analog) => {
      const g = clearCourse(1);
      for (let i = 0; i < 120 * 8; i++)
        g.update(TR.STEP, Math.sign(Math.sin(i / 37)), true, analog);
      return JSON.stringify(g.p);
    };
    check(play(false) === play(false), "a keyboard run repeats exactly");
    check(
      play(false) !== play(true),
      "and differs from the same inputs on a stick",
    );
  }
}
// ---- Playtest pass 1: side thrusters ----
{
  const J = TR.TUNING.thruster;
  const seconds = (n) => Math.round(n / TR.STEP);
  const count = (g, type) => g.events.filter((e) => e.type === type).length;
  const puffs = (g) => g.fx.filter((f) => f.col === J.color);
  const onRoad = () => {
    const g = clearCourse(0);
    g.hold = (control, analog = false) => {
      Object.assign(g.p, { z: 600, v: g.stat.speed, tube: false });
      g.time = 99;
      g.update(TR.STEP, control, false, analog);
    };
    g.hold(0);
    return g;
  };
  // Steering starts: one soft puff, from the far side, blown outward.
  const g = onRoad();
  check(
    count(g, "thrust") === 0 && puffs(g).length === 0,
    "no thruster fires while the craft is not steered",
  );
  g.hold(1);
  check(
    count(g, "thrust") === 1 && puffs(g).length === J.puffs,
    "steering starts: one thruster puff and its sound",
  );
  check(
    puffs(g).every((f) => f.x < g.p.sx - g.halfWidth && f.vx < 0),
    "steering right fires the left thruster, outward",
  );
  check(
    puffs(g).every((f) => f.vz < g.p.v && f.vz > 0),
    "the puff falls behind the craft",
  );
  for (let i = 0; i < seconds(1); i++) g.hold(1);
  check(
    count(g, "thrust") === 1 && count(g, "thrustback") === 0,
    "holding the turn fires nothing more",
  );
  check(puffs(g).length === 0, "the puff is gone within a second");
  // Reversing: a bigger puff from the other side, with its own sound.
  g.hold(-1);
  check(
    count(g, "thrustback") === 1 &&
      puffs(g).length === J.reversePuffs &&
      J.reversePuffs > J.puffs,
    "reversing the turn fires a bigger puff",
  );
  check(
    puffs(g).every((f) => f.x > g.p.sx + g.halfWidth && f.vx > 0),
    "from the right thruster, outward",
  );
  // Letting go and, after a pause, steering again is a start, not a reversal.
  for (let i = 0; i < seconds(J.reverseWithin + 0.2); i++) g.hold(0);
  g.hold(1);
  check(
    count(g, "thrust") === 2 && count(g, "thrustback") === 1,
    "steering again after a pause is a start, not a reversal",
  );
  // A quick swap through the centre still counts as a reversal.
  for (let i = 0; i < seconds(0.5); i++) g.hold(1);
  for (let i = 0; i < seconds(0.05); i++) g.hold(0);
  g.hold(-1);
  check(
    count(g, "thrustback") === 2,
    "a swap of sides through the centre is a reversal",
  );
  // A stick: it fires once the stick is clearly over, not for a nudge.
  const stick = onRoad();
  stick.hold(J.startAt - 0.05, true);
  check(count(stick, "thrust") === 0, "a nudge of the stick fires nothing");
  stick.hold(J.startAt + 0.05, true);
  check(count(stick, "thrust") === 1, "a stick pushed over fires a thruster");
  // Hammering left and right cannot flood the game with puffs.
  const hammer = onRoad();
  for (let i = 0; i < seconds(1); i++) hammer.hold(i % 2 ? 1 : -1);
  check(
    count(hammer, "thrust") + count(hammer, "thrustback") <= 1 / J.minGap + 1,
    "puffs are at least minGap apart",
  );
  // In a tunnel the puff leaves along the wall the craft is on.
  const tube = straightTube();
  for (let i = 0; i < seconds(2); i++) tube.hold(-1); // up the left wall
  for (let i = 0; i < seconds(1); i++) {
    tube.p.w = 0;
    tube.hold(0);
    tube.p.a = Math.PI / 2 + 1.2;
  }
  tube.p.w = 0;
  tube.hold(1);
  const radial = [Math.cos(tube.p.a), Math.sin(tube.p.a)];
  check(
    puffs(tube).length === J.puffs &&
      puffs(tube).every((f) => {
        const dx = f.x - tube.p.sx,
          dy = f.y - tube.p.sy,
          along = Math.abs(dx * radial[0] + dy * radial[1]);
        return Math.hypot(dx, dy) > tube.halfWidth && along < 12;
      }),
    "on a tunnel wall the puff leaves from the craft's side, along the wall",
  );
  // Seen and heard only: the same inputs fly the same run without them.
  const fly = () => {
    const d = clearCourse(1);
    for (let i = 0; i < 120 * 8; i++)
      d.update(TR.STEP, Math.sign(Math.sin(i / 37)), true);
    const { z, x, a, w, v, vx, armor } = d.p;
    return JSON.stringify([z, x, a, w, v, vx, armor, d.score, d.stars]);
  };
  const withPuffs = fly(),
    startAt = J.startAt;
  J.startAt = 2; // no input reaches it: the thrusters never fire
  const without = fly();
  J.startAt = startAt;
  check(withPuffs === without, "thruster puffs change nothing in a run");
}
// ---- Playtest pass 1: the hidden tuning panel ----
{
  const at = (path) => path.split(".").reduce((o, k) => o[k], TR.TUNING);
  check(TR.tuningRows.length > 0, "the tuning panel has sliders");
  for (const r of TR.tuningRows) {
    const v = at(r.path);
    check(
      typeof v === "number" && v >= r.min && v <= r.max,
      `tuning panel: ${r.path} is a number inside its slider's range`,
    );
    check(
      Math.abs(v / r.step - Math.round(v / r.step)) < 1e-6,
      `tuning panel: ${r.path} sits on its slider's step`,
    );
  }
  check(
    new Set(TR.tuningRows.map((r) => r.path)).size === TR.tuningRows.length,
    "tuning panel: no value has two sliders",
  );
  // A fake page, enough to build the panel on: every slider changes its
  // value at once, RESET puts every value back, COPY VALUES hands the
  // clipboard the values as JSON, and nothing is stored.
  const made = [];
  const element = (tag) => {
    const el = {
      tag,
      style: {},
      dataset: {},
      children: [],
      handlers: {},
      append: (...c) => el.children.push(...c),
      appendChild: (c) => el.children.push(c),
      addEventListener: (type, f) => (el.handlers[type] = f),
      blur() {},
      focus() {},
      select() {},
    };
    made.push(el);
    return el;
  };
  const doc = { createElement: element, body: element("body") };
  let copied = null;
  const nav = {
    clipboard: {
      writeText: (text) => ((copied = text), { then: (ok) => ok() }),
    },
  };
  const panel = new TR.TuningPanel(doc, nav);
  check(
    doc.body.children.length === 0 && !panel.shown,
    "the tuning panel is not on the page until it is asked for",
  );
  const storedBefore = JSON.stringify(stored);
  panel.toggle();
  check(
    panel.shown && doc.body.children.length === 1,
    "the tuning panel opens",
  );
  const sliders = made.filter((e) => e.tag === "input");
  check(
    sliders.length === TR.tuningRows.length,
    "the tuning panel has one slider for each value",
  );
  const before = JSON.stringify(TR.tuningValues());
  for (const [i, r] of TR.tuningRows.entries()) {
    const other = at(r.path) === r.max ? r.min : r.max;
    sliders[i].value = String(other);
    sliders[i].handlers.input();
    check(
      at(r.path) === other,
      `tuning panel: moving the ${r.path} slider changes the value at once`,
    );
  }
  made.find((e) => e.id === "tuning-copy").handlers.click();
  check(
    copied !== null &&
      JSON.stringify(JSON.parse(copied)) ===
        JSON.stringify(TR.tuningValues()) &&
      copied !== before,
    "tuning panel: COPY VALUES puts the current values on the clipboard as JSON",
  );
  check(
    TR.tuningRows.every(
      (r) =>
        r.path.split(".").reduce((o, k) => o[k], JSON.parse(copied)) ===
        at(r.path),
    ),
    "tuning panel: the copied JSON is laid out as TUNING is",
  );
  made.find((e) => e.id === "tuning-reset").handlers.click();
  check(
    JSON.stringify(TR.tuningValues()) === before,
    "tuning panel: RESET puts every value back",
  );
  check(
    JSON.stringify(stored) === storedBefore,
    "tuning panel: nothing is saved",
  );
  panel.toggle();
  check(
    !panel.shown && panel.el.style.display === "none",
    "the tuning panel hides again",
  );
}
// The craft's look in a race: a wireframe while boosted, and a yellow
// flash when the clock is nearly out.
{
  const L = TR.TUNING.look;
  // A drawing context that records what each fill and stroke used.
  const record = () => {
    const log = [];
    let fillStyle = "",
      strokeStyle = "",
      globalAlpha = 1;
    const ctx = new Proxy(
      {},
      {
        get: (_, k) =>
          k === "fillStyle"
            ? fillStyle
            : k === "strokeStyle"
              ? strokeStyle
              : k === "globalAlpha"
                ? globalAlpha
                : k === "fill"
                  ? () => log.push(["fill", fillStyle, globalAlpha])
                  : k === "stroke"
                    ? () => log.push(["stroke", strokeStyle, globalAlpha])
                    : k === "measureText"
                      ? () => ({ width: 0 })
                      : () => {},
        set: (_, k, v) => {
          if (k === "fillStyle") fillStyle = v;
          else if (k === "strokeStyle") strokeStyle = v;
          else if (k === "globalAlpha") globalAlpha = v;
          return true;
        },
      },
    );
    return { ctx, log };
  };
  const draw = (setup) => {
    const g = clearCourse(1);
    g.time = 40;
    setup(g);
    const { ctx, log } = record();
    const r = new TR.Renderer({ getContext: () => ctx });
    r.setCamera(g);
    r.vehicle(g);
    return log;
  };
  const plain = draw(() => {});
  check(
    plain.some(([k]) => k === "fill") &&
      !plain.some(([k, c]) => k === "stroke" && c === L.wire.color),
    "unboosted, the craft is drawn solid",
  );
  const wire = draw((g) => (g.p.boost = 1));
  check(
    wire.filter(([k, c]) => k === "stroke" && c === L.wire.color).length ===
      plain.filter(([k]) => k === "fill").length &&
      wire
        .filter(([k]) => k === "fill")
        .every(([, , a]) => a === L.wire.body),
    "boosted, the craft is a wireframe: every face outlined over a see-through body",
  );
  const flashing = (time, clock) =>
    draw((g) => {
      g.time = time;
      g.clock = clock;
    });
  const fills = (log) => log.filter(([k]) => k === "fill").map(([, c]) => c);
  const on = 0.01 / L.lowTime.rate,
    off = 0.5 / L.lowTime.rate + 0.01 / L.lowTime.rate;
  check(
    fills(flashing(L.lowTime.below - 1, on)).join() !== fills(plain).join() &&
      fills(flashing(L.lowTime.below - 1, off)).join() === fills(plain).join(),
    "with time nearly out the craft flashes, on and off",
  );
  check(
    fills(flashing(L.lowTime.below + 1, on)).join() === fills(plain).join(),
    "with time to spare the craft does not flash",
  );
}
// Tunnel mouths and signs: a ribbed roof either side of each mouth, an
// iris door in each entrance, chevron signs before strong bends and a sign
// before the service stop. Drawn only.
{
  const M = TR.TUNING.mouth,
    G = TR.TUNING.signs;
  const peak = (s) => ((s.turn * 1.5) / s.l) * TR.TUNING.tunnel.bendScale;
  for (const [i, endless] of [
    [0, false], [1, false], [2, false], [3, false], [4, false], [5, false],
    [3, true], [7, true],
  ]) {
    const t = TR.makeTrack(i, endless, 77),
      name = endless ? `sector ${i + 1}` : `course ${i + 1}`,
      of = (k) => t.objects.filter((o) => o.kind === k);
    const mouths = t.segs.filter((s, n) => n && s.type !== t.segs[n - 1].type);
    check(
      mouths.every((s) =>
        Array.from({ length: M.ribs }, (_, n) =>
          s.z0 + (s.type === "tube" ? -1 : 1) * (n + 1) * M.ribGap,
        ).every((z) => of("rib").some((o) => o.z === z)),
      ) && of("rib").length === mouths.length * M.ribs,
      `${name}: a ribbed roof on either side of every tunnel mouth`,
    );
    check(
      mouths.filter((s) => s.type === "tube").every((s) =>
        of("door").some((o) => o.z === s.z0 + 2),
      ) && of("door").length === mouths.filter((s) => s.type === "tube").length,
      `${name}: an iris door in every tunnel entrance, and none elsewhere`,
    );
    const signs = of("bendsign");
    check(
      (endless || signs.length > 0) &&
        signs.every((o) => {
          const s = t.segAt(o.z + G.lead);
          return (
            Math.abs(s.z0 - G.lead - o.z) < 1e-6 &&
            Math.abs(peak(s)) >= G.minBend &&
            o.dir === Math.sign(s.turn)
          );
        }),
      `${name}: each bend sign stands ${G.lead} u before a strong bend and points the way it turns`,
    );
    const zs = signs.map((o) => o.z).sort((a, b) => a - b);
    check(
      zs.every((z, n) => !n || z - zs[n - 1] >= G.spacing) &&
        zs.every((z) => z >= G.start),
      `${name}: bend signs are kept ${G.spacing} u apart`,
    );
    // Every strong bend gets a sign, unless another sign is too close.
    check(
      t.segs.every((s, n) => {
        const prev = t.segs[n - 1];
        if (Math.abs(peak(s)) < G.minBend) return true;
        if (prev && Math.sign(prev.turn) === Math.sign(s.turn) && Math.abs(peak(prev)) >= G.minBend)
          return true;
        const z = s.z0 - G.lead;
        return (
          z < G.start ||
          signs.some((o) => o.z === z) ||
          zs.some((y) => y !== z && Math.abs(y - z) < G.spacing) ||
          of("forksign").some((o) => Math.abs(o.z - z) < G.spacing) ||
          of("narrowsign").some((o) => Math.abs(o.z - z) < G.spacing)
        );
      }),
      `${name}: every strong bend has a sign unless one stands close by`,
    );
    check(
      of("stationsign").length === 1 &&
        of("stationsign")[0].z === t.len - G.station,
      `${name}: one sign before the service stop`,
    );
  }
  // The door opens as the craft comes: shut beyond openFrom, open by openBy.
  check(
    TR.doorOpen(M.openFrom + 1) === 0 &&
      TR.doorOpen(M.openBy) === 1 &&
      TR.doorOpen(M.openBy - 500) === 1,
    "an iris door is shut far off and fully open by the time the craft is close",
  );
  let rising = true;
  for (let d = M.openFrom; d > M.openBy; d -= 50)
    rising &&= TR.doorOpen(d - 50) >= TR.doorOpen(d);
  check(rising, "an iris door only ever opens as the craft comes");
  // Nothing in a run reads them: a run through them is the same as without.
  const run = (keep) => {
    const g = clearCourse(2);
    g.time = 99;
    g.objects = keep
      ? g.track.objects.filter((o) =>
          ["arch", "rib", "door", "bendsign", "narrowsign", "stationsign", "worksign", "gantry"].includes(o.kind),
        )
      : [];
    g.p.z = 1000;
    for (let i = 0; i < 120 * 20; i++) g.update(TR.STEP, i % 240 < 120 ? 1 : -1);
    const p = g.p;
    return JSON.stringify([p.z, p.a, p.sx, p.sy, p.v, p.armor, g.score, g.time]);
  };
  check(run(true) === run(false), "doors, ribs and signs never touch a run");
}
// Shockwaves: a pickup on every course and endless sector, and the wave
// drawn as a stack of coloured rings from its front back.
{
  for (const [i, endless] of [
    [0, false], [1, false], [2, false], [3, false], [4, false], [5, false],
    [0, true], [5, true], [11, true],
  ])
    check(
      TR.makeTrack(i, endless).objects.some((o) => o.kind === "shock"),
      `${endless ? "sector" : "course"} ${i + 1} has a shockwave pickup`,
    );
  const S = TR.TUNING.shock;
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const renderer = new TR.Renderer({ getContext: () => any });
  const h = clearCourse(2);
  Object.assign(h.p, { v: h.stat.speed });
  h.time = 99;
  h.charges = 1;
  h.shock();
  for (let i = 0; i < 60; i++) h.update(TR.STEP);
  const seen = [];
  const project = renderer.project;
  renderer.project = function (z, ...rest) {
    if (!rest.length) seen.push(z);
    return project.call(this, z, ...rest);
  };
  renderer.render(h);
  renderer.project = project;
  const front = h.shockRing().z;
  check(
    S.rings.every((_, n) => seen.includes(front - n * S.ringGap)),
    `the shockwave is drawn as ${S.rings.length} rings, ${S.ringGap} u apart, from its front back`,
  );
}
// Narrow tunnels: tube segments that close to a share of the radius,
// easing in and out, with the craft and everything in them riding closer
// to the axis at full size.
{
  const N = TR.TUNING.tunnel.narrow;
  const tracks = [
    ...[0, 1, 2, 3, 4, 5].map((i) => [`course ${i + 1}`, TR.makeTrack(i)]),
    ...[0, 2, 3, 6, 11].map((i) => [`sector ${i + 1}`, TR.makeTrack(i, true)]),
  ];
  for (const [name, t] of tracks) {
    const narrow = t.segs.filter((s) => s.narrow);
    check(
      narrow.every((s) => {
        const i = t.segs.indexOf(s);
        return t.segs[i - 1].type === "tube" && t.segs[i + 1].type === "tube";
      }),
      `${name}: every narrow tunnel lies between tube segments`,
    );
    let ok = true,
      last = t.narrowAt(0);
    for (let z = 0; z < t.len; z += 25) {
      const k = t.narrowAt(z),
        s = t.segAt(z);
      if (!s.narrow && k !== 1) ok = false;
      if (k < N.share - 1e-9 || k > 1) ok = false;
      if (Math.abs(k - last) > 0.05) ok = false;
      last = k;
    }
    check(ok, `${name}: the tunnel narrows smoothly, and only in narrow segments`);
    check(
      narrow.every(
        (s) =>
          t.narrowAt(s.z0) === 1 &&
          Math.abs(t.narrowAt((s.z0 + s.z1) / 2) - N.share) < 1e-9,
      ),
      `${name}: a narrow tunnel eases in from full size to ${N.share} of it`,
    );
    check(
      t.objects
        .filter((o) => o.kind === "gate")
        .every((o) => t.narrowAt(o.z) === 1),
      `${name}: no gate in a narrow tunnel`,
    );
    check(
      t.objects
        .filter((o) => o.env === "tube" && o.x !== undefined && t.segAt(o.z).narrow)
        .every(
          (o) => Math.abs(Math.hypot(o.x, o.y) - t.rs(o.z)) < 1e-6,
        ),
      `${name}: things in a narrow tunnel ride at its radius`,
    );
  }
  for (const [name, t] of tracks)
    check(
      t.segs
        .filter((s, i) => s.narrow && !t.segs[i - 1].narrow)
        .every((s) =>
          t.objects.some(
            (o) => o.kind === "narrowsign" && o.z === s.z0 - TR.TUNING.signs.lead,
          ),
        ),
      `${name}: a sign before every narrow tunnel`,
    );
  check(
    TR.makeTrack(2).segs.some((s) => s.narrow) &&
      TR.makeTrack(5).segs.some((s) => s.narrow) &&
      TR.makeTrack(3, true).segs.some((s) => s.narrow) &&
      !TR.makeTrack(2, true).segs.some((s) => s.narrow),
    "narrow tunnels on courses 3 and 6 and from the fourth endless sector",
  );
  // The craft rides at the narrow radius, and the walls are drawn there.
  const g = clearCourse(2),
    s = g.track.segs.find((q) => q.narrow),
    mid = (s.z0 + s.z1) / 2;
  g.time = 99;
  g.p.z = mid - 300;
  g.p.tube = true;
  g.p.a = Math.PI / 2;
  for (let i = 0; i < 30; i++) g.update(TR.STEP, 0.5);
  check(
    Math.abs(Math.hypot(g.p.sx, g.p.sy) - g.track.rs(g.p.z)) < 1e-6 &&
      g.track.rs(g.p.z) < TR.RS,
    "in a narrow tunnel the craft rides closer to the axis",
  );
  const view = new TR.Renderer({ getContext: () => ({}) });
  view.setCamera(g);
  check(
    Math.abs(Math.hypot(...view.ring(mid, TR.R, 1).slice(1)) - TR.R * N.share) < 1e-6,
    "a narrow tunnel's walls are drawn at its radius",
  );
  // Less room round the tube: the same gate opening leaves less room.
  const wide = { tube: true, centre: 0, half: 0.68, rs: TR.RS },
    tight = { ...wide, rs: TR.RS * N.share };
  check(
    TR.gateRoom(tight, 30) < TR.gateRoom(wide, 30),
    "the same opening leaves less room in a narrow tunnel",
  );
}
// Construction zones: one clear lane across torn-up road. Off it the craft
// is slowed; a warning sign and an open roof of frames mark the zone.
{
  const WK = TR.TUNING.works;
  for (const i of [2, 5]) {
    const t = TR.makeTrack(i),
      zones = t.segs.filter((s) => s.works);
    check(zones.length > 0, `course ${i + 1} has a construction zone`);
    for (const s of zones) {
      check(
        t.objects.some((o) => o.kind === "worksign" && o.z === s.z0 - WK.sign) &&
          t.objects.filter((o) => o.kind === "gantry" && o.z > s.z0 && o.z < s.z1)
            .length === Math.floor((s.l - WK.gantryGap / 2) / WK.gantryGap) + 1,
        `course ${i + 1}: a warning sign before the zone and frames over it`,
      );
      const w = t.worksAt((s.z0 + s.z1) / 2);
      check(
        Math.abs(t.worksAt(s.z0, s).lane - s.works[0]) < 1e-9 &&
          Math.abs(t.worksAt(s.z1, s).lane - s.works[1]) < 1e-9 &&
          w.half === WK.lane &&
          Math.abs(w.centre) + w.half < t.roadProfile((s.z0 + s.z1) / 2).w - 16,
        `course ${i + 1}: the clear lane runs from its first lane to its last, inside the road`,
      );
      check(
        t.objects
          .filter((o) => o.kind === "star" && o.z >= s.z0 && o.z <= s.z1)
          .every((o) => Math.abs(o.x - t.worksAt(o.z).centre) < 1e-6),
        `course ${i + 1}: stars in a zone sit on its clear lane`,
      );
      check(
        !t.objects.some(
          (o) =>
            ["drone", "block", "armored", "gate", "boost"].includes(o.kind) &&
            o.z >= s.z0 &&
            o.z <= s.z1,
        ),
        `course ${i + 1}: nothing else in the way inside a zone`,
      );
    }
    check(
      t.segs.every((s) => !s.works || s.type === "flat") &&
        !TR.makeTrack(1).segs.some((s) => s.works),
      `course ${i + 1}: zones are on the road only`,
    );
  }
  // Off the clear lane the craft settles to `slow` of cruise; on it, cruise.
  const settle = (offLane) => {
    const g = clearCourse(2),
      s = g.track.segs.find((q) => q.works);
    g.time = 99;
    g.p.z = s.z0 + 200;
    g.p.tube = false;
    g.p.v = g.stat.speed;
    const speeds = [];
    for (let i = 0; i < 240; i++) {
      const w = g.track.worksAt(g.p.z);
      g.p.x = w.centre + (offLane ? w.half + 30 : 0);
      g.p.vx = 0;
      g.update(TR.STEP, 0);
      speeds.push(g.p.v);
    }
    return { v: speeds.at(-1), rough: g.p.rough, g };
  };
  const off = settle(true),
    on = settle(false);
  check(
    off.rough && Math.abs(off.v - off.g.stat.speed * WK.slow) < 1,
    `off the clear lane the craft slows to ${WK.slow} of cruise`,
  );
  check(
    !on.rough && Math.abs(on.v - on.g.stat.speed) < 1e-6,
    "on the clear lane it keeps cruise speed",
  );
  // lineBot keeps to the lane; a craft that never steers does not.
  for (const [name, bot, most, least] of [
    ["lineBot", lineBot, 0.1, 0],
    ["noInputBot", noInputBot, Infinity, 0.5],
  ]) {
    const g = new TR.Game();
    g.newRun(false);
    g.index = 2;
    g.loadTrack();
    g.mode = "play";
    let rough = 0,
      zone = 0;
    while (g.mode === "play") {
      g.time = 99;
      const { control, fire } = bot(g);
      g.update(TR.STEP, control, fire);
      if (g.track.worksAt(g.p.z)) zone++;
      if (g.p.rough) rough++;
    }
    check(
      rough * TR.STEP <= most && rough >= least * zone,
      `course 3: ${name} spends ${(rough * TR.STEP).toFixed(2)} s of ${(zone * TR.STEP).toFixed(2)} s in the zone on the rough`,
    );
  }
}
// First-time banners: the first time each kind of thing comes near, play
// stops with a banner saying what it is. Asked for by the frame loop only.
{
  const P = TR.TUNING.tips;
  delete stored["tr2-tips"];
  delete stored["tr2-tips-seen"];
  const g = new TR.Game();
  check(g.tips === true && g.tipsSeen.length === 0, "banners are on by default, none yet seen");
  g.newRun(false);
  g.index = 1;
  g.loadTrack();
  g.mode = "play";
  g.time = 50;
  // Driven by the frame loop's order: a banner check, then a step.
  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      g.checkTip();
      g.update(TR.STEP, 0, false);
    }
  };
  frame();
  check(g.mode === "tip" && g.tip.kind === "star", "the first star ahead brings up its banner");
  const held = [g.time, g.p.z, g.clock];
  frame(60);
  check(
    g.mode === "tip" && g.time === held[0] && g.p.z === held[1],
    "while it shows, play and the race clock wait",
  );
  g.tipT = 0;
  check(!g.closeTip() && g.mode === "tip", `it cannot be put away in its first ${P.minShow} s`);
  g.tipT = P.minShow;
  g.action();
  check(g.mode === "play" && g.tip === null, "then fire puts it away and play goes on");
  check(
    JSON.parse(stored["tr2-tips-seen"]).includes("star"),
    "a banner seen is remembered",
  );
  // Each kind shows once; on to the next new thing.
  const shown = ["star"];
  let guard = 0;
  while (g.mode !== "service" && guard++ < 120 * 120) {
    g.time = 50;
    if (g.mode === "tip") {
      shown.push(g.tip.kind);
      g.tipT = P.minShow;
      g.closeTip();
    }
    frame();
  }
  check(
    new Set(shown).size === shown.length && shown.includes("boost") && shown.includes("gate"),
    `course 2 explains each new thing once (${shown.join(", ")})`,
  );
  check(
    P.topics.every(([, title, text]) => title.length <= 16 && text.length <= 52),
    "every banner fits its panel",
  );
  // A fresh game remembers them; switching banners off and on again
  // shows them all anew.
  const h = new TR.Game();
  check(h.tipsSeen.includes("star"), "seen banners stay seen in the next game");
  h.mode = "options";
  h.action(5);
  check(h.tips === false && new TR.Game().tips === false, "the TIPS option switches them off, and is saved");
  h.newRun(false);
  h.index = 1;
  h.loadTrack();
  h.mode = "play";
  h.tipsSeen = [];
  check(!h.checkTip() && h.mode === "play", "with banners off, nothing stops play");
  h.mode = "options";
  h.action(5);
  check(h.tips === true && h.tipsSeen.length === 0, "switched on again, every banner shows anew");
  delete stored["tr2-tips"];
  delete stored["tr2-tips-seen"];
}
// Challenge stages: two in the campaign, after course 3 and after course
// 6. Their clock running out is a finish; they are too long to reach the
// end in the time.
{
  const g = new TR.Game();
  g.newRun(false);
  const seen = [];
  for (let i = 0; i < 20 && g.mode !== "victory"; i++) {
    seen.push(
      g.track.challenge !== undefined ? "C" + (g.track.challenge + 1) : String(g.index + 1),
    );
    g.mode = "service";
    g.tally = { open: true };
    g.next();
  }
  check(
    seen.join(" ") === "1 2 3 C1 4 5 6 C2" && g.mode === "victory",
    `the campaign runs 1 2 3 C1 4 5 6 C2, then the final score (${seen.join(" ")})`,
  );
  const h = new TR.Game();
  h.newRun(false);
  check(
    h.toChallenge() === 3 && (h.stage = 2) && h.toChallenge() === 1 && (h.stage = 3) && h.toChallenge() === 0,
    "the map counts the stages to the next challenge",
  );
  const e = new TR.Game();
  e.newRun(true);
  e.mode = "service";
  e.tally = { open: true };
  e.next();
  check(
    e.track.challenge === undefined && e.index === 1 && e.toChallenge() === 0,
    "endless play has no challenge stages",
  );
  for (const k of [0, 1])
    for (let ship = 0; ship < 3; ship++)
      for (const [name, bot] of [
        ["lineBot", lineBot],
        ["noInputBot", noInputBot],
      ]) {
        const r = new TR.Game();
        r.shipIndex = ship;
        r.newRun(false);
        r.challenge = k;
        r.loadTrack();
        r.mode = "play";
        let steps = 0;
        while (r.mode === "play" && steps++ < 120 * 90) {
          const { control, fire } = bot(r);
          r.update(TR.STEP, control, fire);
          r.events.length = 0;
        }
        check(
          r.mode === "service" &&
            r.time === 0 &&
            r.p.z < r.track.len &&
            r.reward.credits > 0 &&
            r.tally.lines.some((l) => l.label === "CHALLENGE FLOWN ="),
          `challenge ${k + 1}, ${TR.SHIPS[ship].name}, ${name}: ends on the clock as a finish, short of the end`,
        );
      }
}
// Touch: a finger steers as its own device, and once one is seen the race
// shows SHOCK and PAUSE buttons inside the play area, clear of the HUD.
{
  const s = new TR.Steer();
  s.report("keys", 0);
  s.report("touch", 0.6);
  check(s.device === "touch" && s.control === 0.6, "a finger steers once it moves");
  s.drop("touch");
  check(s.device === "keys" && s.control === 0, "a finger lifted hands back to the keys");
  const T = TR.TUNING.input.touch;
  check(
    [T.shock, T.pause].every(
      ([x, y, w, h]) => x >= 0 && x + w <= 640 && y >= 36 && y + h <= 350,
    ),
    "the touch buttons sit between the HUD bars",
  );
  const labels = [];
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const r = new TR.Renderer({ getContext: () => any });
  const text = r.text;
  r.text = function (str, ...rest) {
    labels.push(String(str));
    return text.call(this, str, ...rest);
  };
  const g = clearCourse(1);
  g.time = 50;
  r.render(g);
  check(!labels.includes("II"), "no pause button before a finger is seen");
  labels.length = 0;
  g.touch = true;
  r.render(g);
  check(labels.includes("II") && labels.filter((l) => l === "SHOCK " + g.charges).length >= 1, "after a touch, SHOCK and PAUSE buttons show");
}
// The speed readout matches the reference: the Vector cruises at 672 MPH
// and its full boost reads 941 (the reference's 942).
{
  const v = TR.SHIPS[0].speed;
  check(
    Math.round(v * TR.TUNING.mph) === 672 &&
      Math.abs(Math.round(v * TR.TUNING.boost.multiplier * TR.TUNING.mph) - 942) <= 1,
    "the Vector reads 672 MPH at cruise and about 942 boosted",
  );
}
// Bests: each campaign course and challenge keeps its most stars, kills,
// longest boost chain and most time left, each on its own; the map shows
// them. None in endless play.
{
  delete stored["tr2-bests"];
  const run = (setup) => {
    const g = clearCourse(1);
    setup(g);
    g.finish();
    return g;
  };
  run((g) => Object.assign(g, { stars: 20, kills: 5, bestChain: 3, time: 4.26 }));
  const g = run((g) => Object.assign(g, { stars: 25, kills: 2, bestChain: 1, time: 2 }));
  check(
    JSON.stringify(new TR.Game().bests.course1) ===
      JSON.stringify({ stars: 25, kills: 5, chain: 3, time: 4.2 }),
    "each best is kept on its own, and saved",
  );
  check(g.bestsHere().stars === 25, "the bests of the course being flown");
  const e = new TR.Game();
  e.newRun(true);
  e.mode = "play";
  e.finish();
  check(
    e.bestKey() === null && !Object.keys(e.bests).some((k) => k !== "course1"),
    "endless play keeps no bests",
  );
  const labels = [];
  const any = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : any),
    apply: () => any,
    set: () => true,
  });
  const r = new TR.Renderer({ getContext: () => any });
  const text = r.text;
  r.text = function (str, ...rest) {
    labels.push(String(str));
    return text.call(this, str, ...rest);
  };
  g.mode = "map";
  r.render(g);
  check(
    labels.includes("STARS 25  KILLS 5") && labels.includes("BOOST X3  TIME 4.2"),
    "the map shows the course's bests",
  );
  // A boost chain counts toward the best as pads are taken.
  const b = clearCourse(1);
  const pad = b.track.objects.find((o) => o.kind === "boost" && o.env === "flat");
  b.objects = [{ ...pad }];
  b.p.z = pad.z - 30;
  b.p.x = b.p.sx = pad.x;
  b.time = 50;
  for (let i = 0; i < 30; i++) b.update(TR.STEP, 0);
  check(b.bestChain === 1, "a pad taken counts toward the best boost chain");
  delete stored["tr2-bests"];
}
console.log(`${count} checks passed`);
