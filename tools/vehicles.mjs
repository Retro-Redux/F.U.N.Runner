// Prints how the vehicles differ in the things a player feels, and flags
// any two that are within 15% of each other on a handling measure.
//   node tools/vehicles.mjs
//   node tools/vehicles.mjs --handlingPower=0.8   try a value without saving it
// Any TUNING.tunnel or TUNING.flat number can be tried the same way.
import fs from "node:fs";
import vm from "node:vm";

const root = new URL("../", import.meta.url);
const context = vm.createContext({ console });
for (const n of ["core", "tracks", "game", "vehicle"])
  vm.runInContext(
    fs.readFileSync(new URL(`src/${n}.js`, root), "utf8"),
    context,
  );
const TR = vm.runInContext("TR", context);
const T = TR.TUNING;
const tried = [];
for (const arg of process.argv.slice(2)) {
  const m = arg.match(/^--(\w+)=(-?[\d.]+)$/);
  if (!m) continue;
  const group = m[1] in T.tunnel ? T.tunnel : m[1] in T.flat ? T.flat : null;
  if (!group) throw new Error(`unknown tuning number: ${m[1]}`);
  tried.push(`${m[1]} ${group[m[1]]} -> ${m[2]}`);
  group[m[1]] = +m[2];
}
// Ship stats can be tried too: --VIPER.handling=1.7
for (const arg of process.argv.slice(2)) {
  const m = arg.match(/^--([A-Z]+)\.(\w+)=(-?[\d.]+)$/);
  if (!m) continue;
  const ship = TR.SHIPS.find((s) => s.name === m[1]);
  tried.push(`${m[1]} ${m[2]} ${ship[m[2]]} -> ${m[3]}`);
  ship[m[2]] = +m[3];
}

const DEG = Math.PI / 180;
// A craft held at cruise in one spot of a tunnel whose bend is set by hand.
const inTunnel = (ship, bend) => {
  const g = new TR.Game();
  g.shipIndex = ship;
  g.newRun(false);
  g.loadTrack();
  g.mode = "play";
  g.objects = [];
  const tube = g.track.segs.find((s) => s.type === "tube");
  const z = (tube.z0 + tube.z1) / 2;
  const path = g.track.path;
  g.track.path = (at) => ({ ...path(at), bend: bend / T.tunnel.bendScale });
  Object.assign(g.p, { z, tube: true, a: Math.PI / 2, w: 0, v: g.stat.speed });
  g.step = (control) => {
    g.p.z = z;
    g.time = 99;
    g.update(TR.STEP, control);
  };
  g.angle = () => TR.angle(g.p.a, Math.PI / 2);
  return g;
};
const timeTo = (g, control, done, limit = 6) => {
  let t = 0;
  while (t < limit) {
    g.step(control);
    t += TR.STEP;
    if (done(g)) return t;
  }
  return null;
};
const measure = (ship) => {
  const out = {};
  // Floor to vertical with full steer, helped by a tight bend.
  let g = inTunnel(ship, 1);
  out.climbBend = timeTo(g, -1, (x) => x.angle() >= 90 * DEG);
  // Full steer on a straight: time to 60 degrees and the highest point.
  g = inTunnel(ship, 0);
  out.climb60 = timeTo(g, -1, (x) => x.angle() >= 60 * DEG);
  g = inTunnel(ship, 0);
  let peak = 0;
  for (let i = 0; i < 480; i++) {
    g.step(-1);
    peak = Math.max(peak, Math.abs(g.angle()));
  }
  out.peak = peak / DEG;
  // Boosted on a straight with full steer: up one wall, over the ceiling
  // and down to the far wall (270 degrees), and the fastest spin on the way.
  // In the reference this takes about 4 s.
  g = inTunnel(ship, 0);
  let turned = 0,
    spin = 0;
  g.p.v = g.stat.speed * T.boost.multiplier;
  out.over = timeTo(
    g,
    -1,
    (x) => {
      x.p.boost = 4;
      x.p.v = x.stat.speed * T.boost.multiplier;
      turned += x.p.w * TR.STEP;
      spin = Math.max(spin, Math.abs(x.p.w));
      return turned >= 270 * DEG;
    },
    10,
  );
  out.spin = spin;
  // Released at vertical on a straight: time to within 10 degrees of the floor.
  g = inTunnel(ship, 0);
  g.p.a = Math.PI;
  out.fall = timeTo(g, 0, (x) => Math.abs(x.angle()) <= 10 * DEG);
  // Steered down from vertical.
  g = inTunnel(ship, 0);
  g.p.a = Math.PI;
  out.steerDown = timeTo(g, 1, (x) => Math.abs(x.angle()) <= 10 * DEG);
  // Road: rail to rail at full steer.
  g = new TR.Game();
  g.shipIndex = ship;
  g.newRun(false);
  g.loadTrack();
  g.mode = "play";
  g.objects = [];
  const road =
    g.track.segs.find((s) => s.type === "flat" && s.z0 > 0) || g.track.segs[0];
  const z = (road.z0 + road.z1) / 2;
  const limit = g.roadLimit(z);
  Object.assign(g.p, { z, x: -limit, vx: 0, v: g.stat.speed, tube: false });
  let t = 0;
  while (g.p.x < limit - 1 && t < 6) {
    g.p.z = z;
    g.time = 99;
    g.p.inv = 1;
    g.update(TR.STEP, 1);
    t += TR.STEP;
  }
  out.railToRail = t;
  out.roadWidth = 2 * limit;
  // Speed, boost, crash.
  out.speed = g.stat.speed;
  out.mph = Math.round(g.stat.speed * T.mph);
  out.boostMph = Math.round(g.stat.speed * T.boost.multiplier * T.mph);
  out.boost = g.boostTime;
  out.accel = g.stat.accel;
  out.hull = g.stat.armor;
  g = inTunnel(ship, 0);
  g.crash(T.crash.speedShare, T.crash.recovery);
  out.recovery = timeTo(g, 0, (x) => x.p.v >= 0.98 * x.stat.speed, 12);
  return out;
};
const rows = TR.SHIPS.map((s, i) => ({ name: s.name, ...measure(i) }));
const fmt = (v, d = 2) => (v === null ? "never" : v.toFixed(d));
const pad = (v, n) => String(v).padStart(n);
if (tried.length) console.log("TRYING (not saved): " + tried.join("; ") + "\n");
const table = [
  [
    "floor to vertical, tight bend + full steer (s)",
    (r) => fmt(r.climbBend),
    "climbBend",
  ],
  [
    "floor to 60 degrees, straight, full steer (s)",
    (r) => fmt(r.climb60),
    "climb60",
  ],
  [
    "highest point on a straight, full steer (deg)",
    (r) => fmt(r.peak, 0),
    null,
  ],
  [
    "boosted, floor over the ceiling to far wall (s)",
    (r) => fmt(r.over),
    "over",
  ],
  ["fastest spin on the way (rad/s)", (r) => fmt(r.spin, 1), null],
  ["fall-back, vertical to floor, hands off (s)", (r) => fmt(r.fall), "fall"],
  [
    "vertical to floor, steering down (s)",
    (r) => fmt(r.steerDown),
    "steerDown",
  ],
  [
    "road, rail to rail at full steer (s)",
    (r) => fmt(r.railToRail),
    "railToRail",
  ],
  ["top speed (MPH shown)", (r) => r.mph, null],
  ["boost speed (MPH shown)", (r) => r.boostMph, null],
  ["acceleration (u/s^2)", (r) => Math.round(r.accel), null],
  ["boost length (s)", (r) => fmt(r.boost), null],
  ["armoured-crash recovery to 98% (s)", (r) => fmt(r.recovery), null],
  ["hull", (r) => r.hull, null],
];
console.log("".padEnd(48) + rows.map((r) => pad(r.name, 9)).join(""));
for (const [label, cell] of table)
  console.log(label.padEnd(48) + rows.map((r) => pad(cell(r), 9)).join(""));
console.log(
  "\nhandling measures where two vehicles are within 15% of each other:",
);
let close = 0;
for (const [label, , key] of table) {
  if (!key) continue;
  for (let i = 0; i < rows.length; i++)
    for (let j = i + 1; j < rows.length; j++) {
      const a = rows[i][key],
        b = rows[j][key];
      if (a === null || b === null) continue;
      const gap = Math.abs(a - b) / Math.max(a, b);
      if (gap < 0.15) {
        close++;
        console.log(
          `  ${label}: ${rows[i].name} and ${rows[j].name} differ by ${(gap * 100).toFixed(0)}%`,
        );
      }
    }
}
if (!close) console.log("  none");
