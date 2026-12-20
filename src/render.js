(() => {
  const { W, H, PI, TAU, R, RS, clamp, lerp, SHIPS, UPGRADES } = TR;
  // Garage tags for a craft's difficulty: background and text colours.
  const LEVEL_TAGS = {
    FORGIVING: { back: "#2f6a55", ink: "#dff5e6" },
    STANDARD: { back: "#7a5f24", ink: "#fff1ce" },
    EXPERT: { back: "#8a2f2a", ink: "#ffe3d6" },
  };
  const CAM = TR.TUNING.camera,
    FEEL = TR.TUNING.speedFeel;
  const glyphs = {
    A: "01110/10001/10001/11111/10001/10001/10001",
    B: "11110/10001/10001/11110/10001/10001/11110",
    C: "01111/10000/10000/10000/10000/10000/01111",
    D: "11110/10001/10001/10001/10001/10001/11110",
    E: "11111/10000/10000/11110/10000/10000/11111",
    F: "11111/10000/10000/11110/10000/10000/10000",
    G: "01111/10000/10000/10111/10001/10001/01111",
    H: "10001/10001/10001/11111/10001/10001/10001",
    I: "11111/00100/00100/00100/00100/00100/11111",
    J: "00111/00010/00010/00010/10010/10010/01100",
    K: "10001/10010/10100/11000/10100/10010/10001",
    L: "10000/10000/10000/10000/10000/10000/11111",
    M: "10001/11011/10101/10101/10001/10001/10001",
    N: "10001/11001/10101/10011/10001/10001/10001",
    O: "01110/10001/10001/10001/10001/10001/01110",
    P: "11110/10001/10001/11110/10000/10000/10000",
    Q: "01110/10001/10001/10001/10101/10010/01101",
    R: "11110/10001/10001/11110/10100/10010/10001",
    S: "01111/10000/10000/01110/00001/00001/11110",
    T: "11111/00100/00100/00100/00100/00100/00100",
    U: "10001/10001/10001/10001/10001/10001/01110",
    V: "10001/10001/10001/10001/10001/01010/00100",
    W: "10001/10001/10001/10101/10101/11011/10001",
    X: "10001/10001/01010/00100/01010/10001/10001",
    Y: "10001/10001/01010/00100/00100/00100/00100",
    Z: "11111/00001/00010/00100/01000/10000/11111",
    0: "01110/10001/10011/10101/11001/10001/01110",
    1: "00100/01100/00100/00100/00100/00100/01110",
    2: "01110/10001/00001/00010/00100/01000/11111",
    3: "11110/00001/00001/01110/00001/00001/11110",
    4: "00010/00110/01010/10010/11111/00010/00010",
    5: "11111/10000/10000/11110/00001/00001/11110",
    6: "01110/10000/10000/11110/10001/10001/01110",
    7: "11111/00001/00010/00100/01000/01000/01000",
    8: "01110/10001/10001/01110/10001/10001/01110",
    9: "01110/10001/10001/01111/00001/00001/01110",
    ":": "00000/00100/00100/00000/00100/00100/00000",
    "-": "00000/00000/00000/11111/00000/00000/00000",
    "+": "00000/00100/00100/11111/00100/00100/00000",
    "/": "00001/00001/00010/00100/01000/10000/10000",
    ".": "00000/00000/00000/00000/00000/00110/00110",
    "!": "00100/00100/00100/00100/00100/00000/00100",
    ">": "10000/01000/00100/00010/00100/01000/10000",
    "<": "00001/00010/00100/01000/00100/00010/00001",
    "%": "11001/11010/00100/01000/10110/00110/00000",
    "?": "01110/10001/00001/00010/00100/00000/00100",
    "=": "00000/00000/11111/00000/11111/00000/00000",
  };
  for (const k in glyphs) glyphs[k] = glyphs[k].split("/");
  class Renderer {
    constructor(cv) {
      this.cv = cv;
      this.g = cv.getContext("2d", { alpha: false });
      this.g.imageSmoothingEnabled = false;
      this.buttons = [];
      this.cache = new Map();
    }
    rect(x, y, w, h, c) {
      this.g.fillStyle = c;
      this.g.fillRect(
        Math.round(x),
        Math.round(y),
        Math.round(w),
        Math.round(h),
      );
    }
    poly(p, c, stroke = false) {
      const g = this.g;
      if (p.some((v) => !Number.isFinite(v))) return;
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.closePath();
      g.fill();
      if (stroke) {
        // `stroke` may name an outline colour; true outlines in the fill.
        g.strokeStyle = stroke === true ? c : stroke;
        g.lineWidth = 1;
        g.stroke();
      }
    }
    // An enemy model (TR.enemyMesh) drawn where the object stands, upright
    // on its surface: a tunnel wall or the road. Faces far to near, each
    // with a dark outline so the shape reads against any surface.
    enemy(o, game, lift = 0) {
      const tilt = o.env === "tube" ? o.a - PI / 2 : 0,
        c = Math.cos(tilt),
        s = Math.sin(tilt),
        x = o.x || 0,
        y = o.y || 0,
        faces = [];
      for (const f of TR.enemyMesh(o, game.clock)) {
        const v = f.p.map(([X, Y, Z]) =>
          this.project(o.z + Z, x + X * c - (Y - lift) * s, y + X * s + (Y - lift) * c),
        );
        if (v.some((q) => !q)) continue;
        faces.push({
          p: v.flatMap((q) => q.slice(0, 2)),
          d: v.reduce((a, q) => a + q[3], 0) / v.length,
          c: f.color,
        });
      }
      faces.sort((a, b) => b.d - a.d);
      for (const f of faces) this.poly(f.p, f.c, TR.TUNING.look.outline);
    }
    line(x, y, X, Y, c, w = 1) {
      const g = this.g;
      g.strokeStyle = c;
      g.lineWidth = w;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(X, Y);
      g.stroke();
    }
    text(s, x, y, c = "#f4ead3", size = 2, align = "left") {
      s = String(s).toUpperCase();
      let xx = Math.round(
        x -
          (align === "center"
            ? ((s.length * 6 - 1) * size) / 2
            : align === "right"
              ? (s.length * 6 - 1) * size
              : 0),
      );
      const g = this.g;
      g.fillStyle = c;
      for (const ch of s) {
        const a = glyphs[ch];
        if (a)
          for (let j = 0; j < 7; j++)
            for (let i = 0; i < 5; i++)
              if (a[j][i] === "1")
                g.fillRect(xx + i * size, y + j * size, size, size);
        xx += 6 * size;
      }
    }
    btn(label, x, y, w, h, on, action, sub = "") {
      this.poly(
        [
          x,
          y,
          x + w - 8,
          y,
          x + w,
          y + 8,
          x + w,
          y + h,
          x + 8,
          y + h,
          x,
          y + h - 8,
        ],
        on ? "#bb493e" : "#233851",
      );
      this.line(x + 3, y + 1, x + w - 10, y + 1, on ? "#ffc279" : "#668d9c", 2);
      this.text(
        label,
        x + 10,
        y + Math.floor((h - 14) / 2) - (sub ? 4 : 0),
        on ? "#fff4d6" : "#b6c9d0",
        2,
      );
      if (sub) this.text(sub, x + 10, y + h - 10, "#e2c69b", 1);
      this.buttons.push({ x, y, w, h, action });
    }
    background(game) {
      this.rect(0, 0, W, H, "#111a2a");
      for (let i = 0; i < 20; i++) {
        const y = 78 + i * 15;
        this.line(0, y, W, y, "#1e3445");
      }
      for (let i = -12; i <= 12; i++)
        this.line(320 + i * 20, 75, 320 + i * 100, 400, "#22394a");
      this.poly([0, 0, 640, 0, 640, 76, 0, 100], "#142334");
      this.line(0, 99, 640, 75, "#5e8291", 2);
      this.text("F.U.N. RUNNER", 18, 14, "#e2a14a", 2);
      this.text("ARCADE SYSTEM / 1989 MODE", 622, 17, "#91a8b5", 1, "right");
    }
    logo() {
      this.text("F.U.N.", 35, 62, "#5d282c", 8);
      this.text("F.U.N.", 31, 56, "#e2a24b", 8);
      this.text("RUNNER", 35, 124, "#5d282c", 8);
      this.text("RUNNER", 31, 118, "#f2e2b6", 8);
      this.poly([30, 183, 310, 183, 294, 190, 30, 190], "#c64d43");
      this.text("FAST UNDERGROUND NETWORK", 31, 195, "#a9bdc2", 1);
    }
    shipArt(ship, cx, cy, scale = 1, bank = 0) {
      const faces = [];
      const ca = Math.cos(bank),
        sa = Math.sin(bank);
      for (const f of TR.mesh(ship, TR.freshUp(), null, 0, false)) {
        let d = 0,
          p = [];
        for (const [x, y, z] of f.p) {
          const X = x * ca - z * sa,
            Z = x * sa + z * ca;
          p.push(cx + X * scale, cy + (y * 0.35 - Z * 0.91) * scale);
          d += y * 0.91 + Z * 0.35;
        }
        faces.push({ p, c: f.color, d: d / f.p.length });
      }
      faces.sort((a, b) => b.d - a.d);
      for (const f of faces) this.poly(f.p, f.c, true);
    }
    menu(game) {
      this.background(game);
      this.logo();
      this.shipArt(game.ship, 470, 151, 2.2, Math.sin(game.clock * 0.8) * 0.11);
      this.text("HIGH SCORE", 622, 244, "#8da5b0", 1, "right");
      this.text(
        String(game.high).padStart(7, "0"),
        622,
        257,
        "#f0cb75",
        2,
        "right",
      );
      const labels = ["CAMPAIGN", "ENDLESS RUN", "SELECT VEHICLE", "OPTIONS"];
      labels.forEach((v, i) =>
        this.btn(v, 30, 211 + i * 42, 267, 36, game.selection === i, () =>
          game.action(i),
        ),
      );
      this.text("ARROWS / ENTER  OR  MOUSE", 622, 376, "#aabcc4", 1, "right");
      this.text(game.ship.name + " READY", 622, 290, "#b9d8d3", 1, "right");
    }
    garage(game) {
      this.background(game);
      this.text("VEHICLE SELECT", 30, 60, "#f0c66d", 3);
      const s = game.ship;
      this.shipArt(s, 155, 212, 2.25, Math.sin(game.clock) * 0.12);
      this.text(s.name, 155, 329, "#fff1ce", 3, "center");
      this.text(s.role, 155, 357, "#9fb8bf", 1, "center");
      // How demanding the craft is to fly, as a tag under its role.
      const tag = LEVEL_TAGS[s.level];
      if (tag) {
        const label = "PILOT RATING: " + s.level,
          w = label.length * 6 + 17,
          x = 155 - w / 2;
        this.poly(
          [x, 371, x + w - 5, 371, x + w, 376, x + w, 386, x + 5, 386, x, 381],
          tag.back,
        );
        this.text(label, 155, 375, tag.ink, 1, "center");
      }
      this.btn("<", 20, 207, 42, 32, false, () => game.cycle(-1));
      this.btn(">", 246, 207, 42, 32, false, () => game.cycle(1));
      const stats = [
        ["SPEED", s.speed / 1500],
        ["ACCEL", s.accel / 1000],
        ["CONTROL", s.handling / 1.6],
        ["ARMOR", s.armor / 210],
        ["LASER", 0.1 / s.fire],
        ["BOOST", s.boost / 1.2],
      ];
      stats.forEach(([label, v], i) => {
        const y = 106 + i * 38;
        this.text(label, 325, y, "#b6ced1", 2);
        this.meter(325, y + 17, 260, 9, v, s.trim);
      });
      this.btn("CONFIRM", 325, 350, 280, 32, true, () => game.confirmShip());
    }
    meter(x, y, w, h, f, c) {
      this.rect(x, y, w, h, "#25364a");
      for (let i = 0; i < 20; i++)
        if (i < clamp(f, 0, 1) * 20)
          this.rect(x + (i * w) / 20, y, w / 20 - 2, h, c);
    }
    map(game) {
      this.background(game);
      let t = game.track;
      const challenge = t.challenge !== undefined;
      this.text(
        challenge
          ? "CHALLENGE " + (t.challenge + 1)
          : (t.endless ? "SECTOR " : "COURSE ") + (t.index + 1),
        22,
        59,
        challenge ? "#85eadf" : "#b9d6d3",
        2,
      );
      // How many stages to the next challenge.
      const until = game.toChallenge();
      if (until > 0)
        this.text(
          until === 1 ? "CHALLENGE NEXT" : "CHALLENGE IN " + until,
          360,
          64,
          "#85eadf",
          1,
          "right",
        );
      this.text(t.name, 22, 80, "#f2c36a", 3);
      this.rect(20, 113, 340, 250, "#0c1726");
      for (let x = 20; x < 360; x += 20) this.line(x, 113, x, 363, "#1b3242");
      for (let y = 113; y < 363; y += 20) this.line(20, y, 360, y, "#1b3242");
      // Seen from above, start at the bottom, fitted to the panel. Every
      // branch of every fork is part of the road's layout.
      const trace = (u, from, to) => {
        const out = [];
        for (let z = from; z <= to; z += 120) {
          const p = u.centre(z);
          out.push({ x: p[0], y: -p[2] });
        }
        return out;
      };
      const pts = trace(t, 0, t.len),
        branches = (t.alternates || []).map((a) => trace(a.track, a.z0, a.z1)),
        every = [...pts, ...branches.flat()];
      const minX = Math.min(...every.map((p) => p.x)),
        maxX = Math.max(...every.map((p) => p.x)),
        minY = Math.min(...every.map((p) => p.y)),
        maxY = Math.max(...every.map((p) => p.y)),
        sc = Math.min(
          300 / Math.max(1, maxX - minX),
          220 / Math.max(1, maxY - minY),
        );
      const pos = (p) => [
        190 + (p.x - (minX + maxX) / 2) * sc,
        238 + (p.y - (minY + maxY) / 2) * sc,
      ];
      // The route only: one line for the road, nothing marked on it.
      for (const run of [pts, ...branches])
        for (let i = 1; i < run.length; i++)
          this.line(...pos(run[i - 1]), ...pos(run[i]), "#9fc3cf", 4);
      this.text(challenge ? "CLOCK" : "TIME LIMIT", 383, 121, "#9db7c0", 1);
      this.text(t.time + " SEC", 383, 133, "#f2ebd3", 3);
      this.text("STAR TARGET", 383, 166, "#9db7c0", 1);
      this.text(t.target + " / " + t.starTotal, 383, 180, "#e3bc65", 2);
      if (t.goldStars > t.target)
        this.text("GOLD NEEDS " + t.goldStars, 383, 198, "#9db7c0", 1);
      this.text("SHOCKWAVES " + game.charges, 383, 210, "#b8d7d3", 2);
      // Bests on this course, once it has been finished.
      const best = game.bestsHere();
      if (best) {
        this.text("YOUR BEST", 383, 282, "#9db7c0", 1);
        this.text(
          `STARS ${best.stars}  KILLS ${best.kills}`,
          383,
          294,
          "#e3bc65",
          1,
        );
        this.text(
          `BOOST X${best.chain}  TIME ${best.time.toFixed(1)}`,
          383,
          306,
          "#e3bc65",
          1,
        );
      }
      let words = t.hint.split(" "),
        line = "",
        y = 244;
      for (const word of words) {
        if ((line + " " + word).length > 37) {
          this.text(line, 383, y, "#b9c8cc", 1);
          y += 11;
          line = "";
        }
        line += (line ? " " : "") + word;
      }
      if (line) this.text(line, 383, y, "#b9c8cc", 1);
      this.btn("LAUNCH", 383, 324, 230, 39, true, () => game.launch());
      this.text(
        "STEER: A/D OR ARROWS  FIRE: SPACE  SHOCK: X",
        22,
        378,
        "#a5bcc4",
        1,
      );
    }

    // The sound test: every sound by name in two columns, and BACK.
    soundTest(game) {
      this.rect(0, 0, W, H, "rgba(5,12,23,.78)");
      this.text("SOUND TEST", 320, 52, "#f4cd7c", 3, "center");
      this.text("ENTER PLAYS THE SOUND. ESC GOES BACK.", 320, 84, "#c2d2d1", 1, "center");
      const items = [...TR.SOUNDS.map((s) => s[0]), "BACK"],
        half = Math.ceil(items.length / 2);
      items.forEach((label, i) =>
        this.btn(
          label,
          i < half ? 80 : 330,
          104 + (i % half) * 28,
          230,
          24,
          game.selection === i,
          () => {
            game.selection = i;
            game.action(i);
          },
        ),
      );
    }
    overlay(game, title, sub, items) {
      this.rect(0, 0, W, H, "rgba(5,12,23,.78)");
      this.poly(
        [94, 72, 530, 72, 546, 88, 546, 340, 110, 340, 94, 324],
        "#15283a",
      );
      this.line(96, 72, 530, 72, "#cf9f60", 3);
      this.text(title, 320, 96, "#f4cd7c", 3, "center");
      this.text(sub, 320, 133, "#c2d2d1", 1, "center");
      // Five to seven items fit by starting higher and sitting closer together.
      const many = Math.max(0, Math.min(3, items.length - 4));
      const top = [175, 150, 146, 144][many],
        gap = [43, 38, 32, 27][many],
        tall = [36, 32, 28, 24][many];
      items.forEach((s, i) =>
        this.btn(
          s.label,
          164,
          top + i * gap,
          312,
          tall,
          game.selection === i,
          s.action,
        ),
      );
    }

    setCamera(game) {
      const p = game.p,
        t = game.track;
      this.game = game;
      this.service =
        game.mode === "service" ? TR.smooth(game.serviceT / 1.35) : 0;
      this.camZ = p.z - CAM.distance;
      this.trackFrames ??= new WeakMap();
      this.drawTrack = null;
      // The camera stands on the track behind the craft and looks at the
      // craft's place on the track: on a straight that is straight ahead;
      // over a crest, in a dip or round a bend it keeps the craft framed.
      const at = t.path(this.camZ),
        aim = t.centre(p.z),
        dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2],
        unit = (u) => {
          const n = Math.hypot(...u) || 1;
          return u.map((c) => c / n);
        },
        f = unit([aim[0] - at.x, aim[1] - at.y, aim[2] - at.z]),
        r = unit(at.r.map((c, i) => c - dot(at.r, f) * f[i])),
        d = [
          f[1] * r[2] - f[2] * r[1],
          f[2] * r[0] - f[0] * r[2],
          f[0] * r[1] - f[1] * r[0],
        ];
      this.cam = { ...at, f, r, d };
      this.camPos = [at.x, at.y, at.z];
      this.roll = game.camRoll * (1 - this.service);
      this.c = Math.cos(this.roll);
      this.s = Math.sin(this.roll);
      // The view rolls about the craft, not about the middle of the track,
      // so that a roll tilts the world and leaves the craft where it was.
      const [px, py] = this.inView(t.at(p.z, p.sx, p.sy));
      this.camX = game.camX + px * this.c - py * this.s - px;
      this.camY = CAM.eyeY - game.camLift + px * this.s + py * this.c - py;
      // Reduced motion: no shake and a fixed zoom.
      const shake = game.calm ? 0 : game.shake * (1 - this.service);
      this.shx = shake * Math.sin(game.clock * 78);
      this.shy = shake * Math.cos(game.clock * 93);
      this.f = game.calm ? CAM.focal : this.focalAt(p.v / game.stat.speed);
      this.target = t.path(p.z);
      this.targetPos = [this.target.x, this.target.y, this.target.z];
      this.pitch = this.service * 1.4;
      this.cp = Math.cos(this.pitch);
      this.sp = Math.sin(this.pitch);
      this.distance = lerp(CAM.distance, 260, this.service);
      this.targetX = lerp(p.sx, 0, this.service);
      this.targetY = lerp(p.sy, RS, this.service);
    }
    // Projection scale for a speed given as a share of cruise.
    focalAt(speedRatio) {
      const top = TR.TUNING.boost.multiplier;
      return speedRatio <= 1
        ? lerp(CAM.restFocal, CAM.focal, TR.smooth(speedRatio))
        : lerp(
            CAM.focal,
            CAM.boostFocal,
            TR.smooth((speedRatio - 1) / (top - 1)),
          );
    }
    // A position in space seen from the camera: [right, down, ahead], in the
    // track frame where the camera stands (or, given `frame` and `from`, in
    // that one).
    inView(w, frame = this.cam, from = this.camPos) {
      const v = [w[0] - from[0], w[1] - from[1], w[2] - from[2]],
        dot = (a) => v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
      return [dot(frame.r), dot(frame.d), dot(frame.f)];
    }
    // The track's frame at z for drawing: worked out once per track on an
    // 8 u grid and blended between grid points, since everything drawn asks
    // for it many times a frame.
    frameAt(z) {
      const track = this.drawTrack || this.game.track;
      let frames = this.trackFrames.get(track);
      if (!frames) this.trackFrames.set(track, (frames = new Map()));
      const i = Math.floor(z / 8),
        u = z / 8 - i,
        grid = (k) => {
          let q = frames.get(k);
          if (!q) frames.set(k, (q = track.path(k * 8)));
          return q;
        },
        a = grid(i),
        b = grid(i + 1),
        mix = (p, q) => [
          p[0] + (q[0] - p[0]) * u,
          p[1] + (q[1] - p[1]) * u,
          p[2] + (q[2] - p[2]) * u,
        ];
      return {
        x: a.x + (b.x - a.x) * u,
        y: a.y + (b.y - a.y) * u,
        z: a.z + (b.z - a.z) * u,
        f: mix(a.f, b.f),
        r: mix(a.r, b.r),
        d: mix(a.d, b.d),
      };
    }
    project(z, x = 0, y = 0) {
      const q = this.frameAt(z),
        P = this.camPos,
        C = this.cam,
        // The point in space, less the camera's position ...
        vx = q.x + q.r[0] * x + q.d[0] * y - P[0],
        vy = q.y + q.r[1] * x + q.d[1] * y - P[1],
        vz = q.z + q.r[2] * x + q.d[2] * y - P[2],
        // ... in the camera's frame: right, down and ahead.
        xx = vx * C.r[0] + vy * C.r[1] + vz * C.r[2],
        yy = vx * C.d[0] + vy * C.d[1] + vz * C.d[2],
        d = vx * C.f[0] + vy * C.f[1] + vz * C.f[2];
      if (this.service > 0) {
        const w = [vx + P[0], vy + P[1], vz + P[2]];
        const [tx, ty, dz] = this.inView(w, this.target, this.targetPos);
        const X = tx - this.targetX,
          Y = ty - this.targetY;
        const depth = this.distance + this.cp * dz + this.sp * Y;
        if (depth < 22) return null;
        const k = CAM.focal / depth,
          px = lerp(320, 181, this.service) + X * k,
          py =
            lerp(
              CAM.horizon + ((this.game.p.sy - this.camY) * CAM.focal) / CAM.distance,
              208,
              this.service,
            ) +
            (this.cp * Y - this.sp * dz) * k;
        if (this.service >= 0.999) return [px, py, k, depth];
        if (d < 24) return [px, py, k, depth];
        const old = CAM.focal / d;
        return [
          lerp(
            320 + (xx * this.c - yy * this.s - this.camX) * old,
            px,
            this.service,
          ),
          lerp(
            CAM.horizon + (xx * this.s + yy * this.c - this.camY) * old,
            py,
            this.service,
          ),
          lerp(old, k, this.service),
          lerp(d, depth, this.service),
        ];
      }
      if (d < 24) return null;
      const k = this.f / d;
      return [
        320 + this.shx + (xx * this.c - yy * this.s - this.camX) * k,
        CAM.horizon + this.shy + (xx * this.s + yy * this.c - this.camY) * k,
        k,
        d,
      ];
    }
    shadow(game) {
      const p = game.p,
        t = game.track;
      const width =
        game.ship.shape === 2 ? 34 : game.ship.shape === 1 ? 23 : 28;
      for (let iz = 0; iz < 7; iz++)
        for (let ix = 0; ix < 9; ix++) {
          if (
            (ix + iz) % 2 ||
            Math.pow((ix - 4) / 4.5, 2) + Math.pow((iz - 3) / 3.5, 2) > 1
          )
            continue;
          const x = ((ix - 4) * width) / 4,
            z = p.z + (iz - 3) * 9;
          const q = (zz, xx) => {
            if (p.tube) {
              const r = t.rs(zz) + R - RS - 1,
                a = p.a - xx / r;
              return [zz, r * Math.cos(a), r * Math.sin(a)];
            }
            const X = p.x + xx;
            return [zz, X, t.roadSurface(zz, X) - 1];
          };
          this.face(
            [
              q(z, x),
              q(z, x + width / 5),
              q(z + 6, x + width / 5),
              q(z + 6, x),
            ],
            "#51443d",
          );
        }
    }
    // Every face of the craft with its projected corners, turned to the
    // surface it rides. Needs setCamera first.
    // One point given in the craft's own terms, on screen: the same
    // placement as craftFaces, for labelling its parts.
    craftPoint(game, [X0, Y, Z0]) {
      const p = game.p,
        bank = lerp(p.bank, 0, this.service),
        surface = this.service ? 0 : p.tube ? p.a - PI / 2 : p.roll,
        a = surface + bank,
        c = Math.cos(a),
        s = Math.sin(a),
        yaw = lerp(p.yaw, 0, this.service),
        X = X0 * Math.cos(yaw) + Z0 * Math.sin(yaw),
        Z = Z0 * Math.cos(yaw) - X0 * Math.sin(yaw),
        x = lerp(p.sx, 0, this.service),
        y = lerp(p.sy, RS, this.service);
      return this.project(p.z + Z, x + X * c - Y * s, y + X * s + Y * c);
    }
    craftFaces(game) {
      const p = game.p,
        bank = lerp(p.bank, 0, this.service),
        // The tilt of the surface it rides: a tube wall, or the road.
        surface = this.service ? 0 : p.tube ? p.a - PI / 2 : p.roll,
        a = surface + bank,
        c = Math.cos(a),
        s = Math.sin(a),
        // It rolls about its low side: lifted off the surface by as much
        // as that side would otherwise sink into it.
        lift =
          TR.TUNING.body.rollLift * game.halfWidth * Math.abs(Math.sin(bank)),
        // The nose turns toward the turn: a yaw about the craft's own
        // upright, before it is rolled onto its surface.
        yaw = lerp(p.yaw, 0, this.service),
        yc = Math.cos(yaw),
        ys = Math.sin(yaw),
        x = lerp(p.sx, 0, this.service) + lift * Math.sin(surface),
        y = lerp(p.sy, RS, this.service) - lift * Math.cos(surface);
      return TR.mesh(
        game.ship,
        game.up,
        game.install,
        game.clock,
        p.boost > 0,
        game.mode === "service" ? 0 : p.v / game.stat.speed,
      ).map((f) => [
        f,
        f.p.map(([X0, Y, Z0]) => {
          const X = X0 * yc + Z0 * ys,
            Z = Z0 * yc - X0 * ys;
          return this.project(p.z + Z, x + X * c - Y * s, y + X * s + Y * c);
        }),
      ]);
    }
    // The craft's bounding box on screen: [left, top, right, bottom].
    craftBounds(game) {
      this.setCamera(game);
      const pts = this.craftFaces(game).flatMap(([, v]) => v);
      if (pts.some((q) => !q)) return null;
      return [
        Math.min(...pts.map((q) => q[0])),
        Math.min(...pts.map((q) => q[1])),
        Math.max(...pts.map((q) => q[0])),
        Math.max(...pts.map((q) => q[1])),
      ];
    }
    vehicle(game) {
      const p = game.p,
        faces = [];
      for (const [f, v] of this.craftFaces(game)) {
        if (v.some((q) => !q)) continue;
        faces.push({
          p: v.flatMap((q) => q.slice(0, 2)),
          d: v.reduce((a, q) => a + q[3], 0) / v.length,
          c: f.color,
        });
      }
      faces.sort((a, b) => b.d - a.d);
      const L = TR.TUNING.look,
        racing = game.mode === "play" || game.mode === "countdown";
      if (racing && p.boost > 0) {
        // Boosted: a glowing wireframe over a dark see-through body.
        const g = this.g;
        g.globalAlpha = L.wire.body;
        for (const f of faces) this.poly(f.p, "#05070c");
        g.globalAlpha = 1;
        for (const f of faces) this.outline(f.p, L.wire.color);
        return;
      }
      const flash =
        racing &&
        game.time < L.lowTime.below &&
        Math.floor(game.clock * L.lowTime.rate * 2) % 2 === 0;
      for (const f of faces) {
        const c = flash ? this.mix(f.c, L.lowTime.color, L.lowTime.share) : f.c;
        this.poly(f.p, c, true);
      }
    }
    outline(p, c) {
      const g = this.g;
      if (p.some((v) => !Number.isFinite(v))) return;
      g.strokeStyle = c;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(p[0], p[1]);
      for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]);
      g.closePath();
      g.stroke();
    }
    // The credit tally: where the shop will slide in, until it does.
    tallyPanel(game) {
      const y = game.tally;
      if (!y || game.serviceT < TR.TUNING.tally.delay) return;
      if (game.shopOpen && game.shopT >= TR.TUNING.tally.slide) return;
      const v = game.tallyView(),
        x = 372,
        w = 258,
        right = x + w - 12;
      this.poly(
        [x, 44, x + w - 8, 44, x + w, 52, x + w, 300, x + 8, 300, x, 292],
        "#132637",
      );
      this.line(x + 3, 45, x + w - 10, 45, "#e1b36f", 2);
      this.text("RUN PAYOUT", x + 12, 54, "#f3ce81", 2);
      v.lines.forEach((l, i) => {
        const top = 82 + i * 27;
        this.text(l.text, x + 12, top + 3, "#b9d3d5", 1);
        if (l.value !== null)
          this.text(l.value, right, top, "#f2e7ce", 2, "right");
        if (l.note) this.text(l.note, x + 12, top + 14, "#c4b5ef", 1);
      });
      const base = 82 + v.lines.length * 27 + 4;
      this.line(x + 12, base, right, base, "#668d9c", 1);
      this.text(v.total.text, x + 12, base + 9, "#f3ce81", 2);
      if (v.total.value !== null) {
        this.text(v.total.value, right, base + 9, "#f3ce81", 2, "right");
        this.text("CREDITS", x + 12, base + 33, "#c4e4db", 2);
        this.text(v.balance, right, base + 33, "#c4e4db", 2, "right");
      }
      this.text(
        v.done ? "FIRE OR ENTER: OPEN SHOP" : "FIRE OR ENTER: SKIP",
        x + 12,
        285,
        "#9db7c0",
        1,
      );
    }
    servicePanel(game) {
      const q = game.shopOpen
          ? TR.smooth(game.shopT / TR.TUNING.tally.slide)
          : 0,
        x = 640 - 270 * q;
      if (q <= 0) return;
      this.poly([x, 36, 640, 36, 640, 400, x + 12, 400, x, 388], "#132637");
      this.line(x, 36, x, 388, "#e1b36f", 2);
      this.text("PIT SERVICE", x + 13, 48, "#f3ce81", 2);
      this.text(
        game.reward.medal + " / +" + game.reward.credits + " CR",
        x + 13,
        66,
        "#e6d9bc",
        1,
      );
      this.text("AVAILABLE " + game.credits + " CR", x + 13, 82, "#c4e4db", 1);
      UPGRADES.forEach((u, i) => {
        const y = 99 + i * 45,
          lv = game.up[u.key],
          can = game.credits >= game.cost(i) && lv < 3 && !game.install;
        this.btn(
          u.name,
          x + 10,
          y,
          250,
          39,
          game.selection === i,
          () => {
            game.selection = i;
            game.action(i);
          },
          u.desc,
        );
        this.text(
          lv === 3 ? "MAX" : game.cost(i) + " CR",
          x + 251,
          y + 4,
          can ? "#f6dfa2" : "#92a3ae",
          1,
          "right",
        );
        // Level pips in the part's own colour.
        for (let j = 0; j < 3; j++)
          this.rect(
            x + 223 + j * 10,
            y + 18,
            7,
            5,
            j < lv ? TR.TUNING.look.upgrade[u.key] : "#526674",
          );
      });
      // Each fitted part labelled on the craft: its name and level in its
      // colour, with a line to where it sits.
      UPGRADES.filter((u) => game.up[u.key] > 0).forEach((u, i) => {
        const lv = game.up[u.key],
          at = this.craftPoint(game, TR.partPoint(game.ship, u.key, lv));
        if (!at) return;
        const colour = TR.TUNING.look.upgrade[u.key],
          ly = 120 + i * 24;
        this.line(92, ly + 4, at[0], at[1], colour, 1);
        this.rect(at[0] - 2, at[1] - 2, 4, 4, colour);
        this.text(u.name + " " + lv, 12, ly, colour, 1);
      });
      this.btn(
        game.lastStage() ? "FINAL SCORE" : "NEXT STAGE",
        x + 10,
        330,
        250,
        38,
        game.selection === 5,
        () => game.action(5),
      );
      this.text(
        game.install
          ? "INSTALLATION IN PROGRESS"
          : "SELECT PART / ENTER TO FIT",
        x + 12,
        381,
        "#b9d3d5",
        1,
      );
      if (game.install) {
        this.meter(25, 323, 310, 9, game.install.t / 1.85, "#e9b969");
        this.text(
          game.install.t < 0.46
            ? game.install.level === 1
              ? "RELEASE MOUNT"
              : "REMOVE OLD ASSEMBLY"
            : game.install.t < 1.08
              ? "POSITION NEW ASSEMBLY"
              : game.install.t < 1.48
                ? "TORQUE FASTENERS"
                : "VERIFY INSTALLATION",
          180,
          302,
          "#fff0bf",
          1,
          "center",
        );
      } else if (q > 0.98) {
        this.text(
          game.ship.name + " / SERVICE LOCK",
          181,
          302,
          "#fcdf9f",
          1,
          "center",
        );
        this.text("HULL RESTORED AT LAUNCH", 181, 318, "#d3e7df", 1, "center");
      }
    }
    point(z, x, y) {
      let p = this.project(z, x, y);
      return p ? [p[0], p[1]] : null;
    }
    face(vertices, col) {
      let points = [];
      for (const v of vertices) {
        const p = this.point(...v);
        if (!p) return;
        points.push(...p);
      }
      this.poly(points, col, true);
    }
    // A point on a circle round the tunnel's axis at z, at radius r as it
    // would be in a full-size tunnel: drawn closer in a narrow one.
    ring(z, r, a) {
      const t = this.drawTrack || this.game?.track,
        k = t?.narrowAt ? t.narrowAt(z) : 1;
      return [z, r * k * Math.cos(a), r * k * Math.sin(a)];
    }
    mix(c, d, f) {
      const key = c + d + Math.round(f * 12);
      if (this.cache.has(key)) return this.cache.get(key);
      const a = parseInt(c.slice(1), 16),
        b = parseInt(d.slice(1), 16),
        v = [16, 8, 0].map((s) =>
          Math.round(
            lerp((a >> s) & 255, (b >> s) & 255, Math.round(f * 12) / 12),
          ),
        );
      const out = "#" + v.map((n) => n.toString(16).padStart(2, "0")).join("");
      this.cache.set(key, out);
      return out;
    }
    world(game) {
      this.setCamera(game);
      const t = game.track,
        p = game.p,
        th = t.theme,
        g = this.g;
      let near = t.segAt(p.z),
        far = t.segAt(p.z + 3000);
      // The backdrop: the level horizon straight ahead of the camera's
      // heading, so it rises and falls as the track pitches, and hills that
      // slide sideways as the track turns (one screen-width pattern, tiled).
      const level = [Math.sin(this.cam.heading), 0, Math.cos(this.cam.heading)],
        dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
        hz = clamp(
          CAM.horizon -
            3 +
            (this.f * dot(level, this.cam.d)) /
              Math.max(0.2, dot(level, this.cam.f)),
          -40,
          H + 40,
        ),
        slide = (((-this.cam.heading * this.f) % W) + W) % W;
      this.rect(0, 0, W, H, th.sky);
      this.rect(0, hz, W, H - hz, th.land);
      for (const shift of [slide - W, slide])
        this.poly(
          [
            0, 162, 0, 128, 47, 104, 98, 134, 142, 118, 208, 151, 258, 111, 300,
            136, 355, 99, 410, 145, 474, 115, 550, 143, 605, 104, 640, 133, 640,
            162,
          ].map((v, i) => (i % 2 ? v - 162 + hz : v + shift)),
          th.mount,
        );
      this.rect(0, hz - 2, W, 4, th.horizon);
      const end = Math.min(t.len + 1200, this.camZ + 3400);
      let zs = [this.service ? p.z - 470 : this.camZ + 26];
      const step = 48;
      for (let z = Math.ceil((zs[0] + 2) / step) * step; z < end; z += step)
        zs.push(z);
      for (const seg of t.segs)
        if (seg.z0 > zs[0] && seg.z0 < end) {
          zs.push(seg.z0);
          for (const dz of [-650, 650])
            if (seg.z0 + dz > zs[0] && seg.z0 + dz < end) zs.push(seg.z0 + dz);
        }
      zs.push(end);
      zs = [...new Set(zs)].sort((a, b) => a - b);
      const all = [
        ...game.objects.filter(
          (o) => !o.dead && o.z >= this.camZ + 24 && o.z < end,
        ),
        ...game.bullets.map((b) => ({ ...b, kind: "bullet" })),
        ...game.fx.map((f) => ({ ...f, kind: "particle" })),
        ...(game.mode === "service" ? [] : [{ kind: "player", z: p.z }]),
      ]
        .filter((o) => o.z >= this.camZ + 24 && o.z < end)
        .sort((a, b) => b.z - a.z);
      // The rest of the course, wherever it is in front of the camera in
      // space: where the course crosses back over or under itself.
      const elsewhere = [];
      if (!this.service)
        for (let z = 0; z + step <= t.len; z += step) {
          if (z + step > this.camZ - 26 && z < end) continue;
          const v = this.inView(t.centre(z + step / 2));
          if (v[2] > 60 && v[2] < CAM.far && Math.abs(v[0]) < v[2] * 1.2)
            elsewhere.push(z, z + step);
        }
      // Everything is drawn far to near by its distance from the camera. A
      // slice of track counts from its far edge, so what stands on it is
      // drawn after it.
      const depth = (z) => this.inView(t.centre(z))[2];
      const items = [];
      const slices = [];
      for (let k = 0; k < zs.length - 1; k++) slices.push([zs[k], zs[k + 1]]);
      for (const [a, b] of slices)
        items.push({ key: depth(b) - 0.001, slice: [a, b] });
      for (let k = 0; k < elsewhere.length; k += 2)
        items.push({
          key: depth(elsewhere[k + 1]) - 0.001,
          slice: [elsewhere[k], elsewhere[k + 1]],
          outside: true,
        });
      // A boost pad lies flat on the floor: like a slice of track it counts
      // from its far edge, so the craft over it is drawn after it.
      const PAD_LENGTH = 174;
      for (const o of all)
        items.push({
          key: depth(o.kind === "boost" ? o.z + PAD_LENGTH : o.z),
          o,
        });
      const seen = new Set(elsewhere.filter((_, i) => !(i % 2)));
      if (elsewhere.length)
        for (const o of game.objects)
          if (
            !o.dead &&
            (o.z < this.camZ + 24 || o.z >= end) &&
            seen.has(Math.floor(o.z / step) * step)
          )
            items.push({ key: depth(o.z), o });
      // The branches of a fork not being taken, while in view.
      for (const alt of t.alternates || []) {
        const u = alt.track,
          ahead = (z) => this.inView(u.centre(z))[2];
        for (let z = alt.z0; z < alt.z1; z += step) {
          const near = ahead(z + step / 2);
          // Drawn as if a little further off: where the branches still
          // overlap, the road being driven (and the craft) stay on top.
          if (near > 60 && near < CAM.far)
            items.push({
              key: ahead(Math.min(alt.z1, z + step)) + CAM.branchBehind,
              slice: [z, Math.min(alt.z1, z + step)],
              track: u,
              outside: true,
            });
        }
        for (const o of u.objects)
          if (
            o.z >= alt.z0 &&
            o.z < alt.z1 &&
            !["arch", "rib", "door"].includes(o.kind)
          ) {
            const near = ahead(o.z);
            if (near > 60 && near < CAM.far)
              items.push({ key: near + CAM.branchBehind, o, track: u });
          }
      }
      items.sort((x, y) => y.key - x.key);
      for (const item of items) {
        // Draw on the item's own route: the branch not taken has its own.
        const t = item.track || game.track,
          cross = (z, seg) => t.roadCross(z, seg);
        this.drawTrack = item.track || null;
        if (item.o) {
          this.object(item.o, game);
          continue;
        }
        const [a, b] = item.slice,
          seg = t.segAt((a + b) / 2),
          band = Math.floor(a / 144) & 1,
          fi = clamp(((item.key) / 3400) * 0.72, 0, 0.72);
        if (seg.type === "tube") {
          // A tunnel crossing below or above is seen from outside: its faces
          // are drawn far to near so it reads as a solid tube.
          const outside = item.outside;
          const n = 16,
            // Exit funnel: the guide walls' angle from the floor at each end
            // of this slice; PI where there are none.
            wallA = t.funnelAt(a, seg),
            wallB = t.funnelAt(b, seg),
            shut = wallA < PI - 0.05;
          const order = [...Array(n).keys()];
          if (outside) {
            const far = (i) =>
              this.inView(t.at((a + b) / 2, ...this.ring(0, R, ((i + 0.5) * TAU) / n).slice(1)))[2];
            order.sort((x, y) => far(y) - far(x));
          }
          for (const i of order) {
            const A = (i * TAU) / n,
              B = ((i + 1) * TAU) / n;
            let col = i >= 2 && i <= 5 ? th.road[band] : th.wall[band];
            if (i === 1 || i === 6) col = th.stripe;
            // Tube wall beyond the guide walls is in shadow.
            if (shut) {
              const mid = Math.abs(TR.angle((A + B) / 2, PI / 2));
              if (mid > wallA) col = this.mix(col, "#0d1422", 0.6);
            }
            this.face(
              [
                this.ring(a, R, A),
                this.ring(a, R, B),
                this.ring(b, R, B),
                this.ring(b, R, A),
              ],
              this.mix(col, "#19233a", fi),
            );
          }
          if (Math.floor(a / step) % FEEL.marks.tunnelRingEvery === 0) {
            for (let i = 0; i < n; i++) {
              const A = (i * TAU) / n,
                B = ((i + 1) * TAU) / n;
              this.face(
                [
                  this.ring(a, R - 0.8, A),
                  this.ring(a, R - 0.8, B),
                  this.ring(Math.min(a + 5, b), R - 0.8, B),
                  this.ring(Math.min(a + 5, b), R - 0.8, A),
                ],
                this.mix(th.rim, "#19233a", fi),
              );
            }
          }
          // Dashes along the floor and both walls, fixed to the tunnel.
          if (Math.floor(a / step) % 4 < 2) {
            const dash = (at, half, col) =>
              this.face(
                [
                  this.ring(a, R - 0.6, at - half),
                  this.ring(a, R - 0.6, at + half),
                  this.ring(b, R - 0.6, at + half),
                  this.ring(b, R - 0.6, at - half),
                ],
                this.mix(col, "#19233a", fi),
              );
            dash(PI / 2, 0.02, "#e8dfb2");
            dash(PI / 2 - FEEL.marks.wallDashAngle, 0.025, th.rim);
            dash(PI / 2 + FEEL.marks.wallDashAngle, 0.025, th.rim);
          }
          // The guide walls: striped fins standing in from the tube wall.
          if (shut) {
            const FN = TR.TUNING.tunnel.exitFunnel,
              stripe = Math.floor(a / 96) & 1;
            for (const d of [-1, 1]) {
              const u = PI / 2 + d * wallA,
                v = PI / 2 + d * wallB,
                inner = R - FN.wallHeight,
                // A ledge on top of the wall, facing the middle of the tube,
                // so the wall reads from any angle.
                U = u + d * FN.ledge,
                V = v + d * FN.ledge;
              this.face(
                [
                  this.ring(a, inner, u),
                  this.ring(b, inner, v),
                  this.ring(b, inner, V),
                  this.ring(a, inner, U),
                ],
                this.mix(stripe ? "#a9b2bc" : "#2a2a33", "#19233a", fi),
              );
              this.face(
                [
                  this.ring(a, R - 0.5, u),
                  this.ring(b, R - 0.5, v),
                  this.ring(b, inner, v),
                  this.ring(a, inner, u),
                ],
                this.mix("#8a6a2a", "#19233a", fi),
              );
            }
          }
        } else {
          const A = cross(a, seg),
            B = cross(b, seg),
            strip = (u, v, U, V, col) =>
              this.face(
                [
                  [a, ...u],
                  [a, ...v],
                  [b, ...V],
                  [b, ...U],
                ],
                this.mix(col, th.horizon, fi),
              );
          for (let i = 0; i < 4; i++)
            strip(
              A.pts[i],
              A.pts[i + 1],
              B.pts[i],
              B.pts[i + 1],
              th.road[band],
            );
          for (const d of [-1, 1]) {
            const idx = d === 1 ? 0 : 4,
              u = A.pts[idx],
              U = B.pts[idx],
              v = A.rail(d),
              V = B.rail(d);
            strip(u, v, U, V, th.wall[d === 1 ? 0 : 1]);
            strip(
              v,
              [v[0] + d * 12 * (1 - A.f), v[1]],
              V,
              [V[0] + d * 12 * (1 - B.f), V[1]],
              th.stripe,
            );
            // Ground either side, except on a bridge, which stands on pillars.
            if (!seg.bridge)
              strip([d * 1300, R], [u[0], R], [d * 1300, R], [U[0], R], th.land);
            else if (Math.floor(a / step) % 5 === 0) {
              const drop = -t.path(a).y,
                x = d * (A.pts[0][0] - 6),
                zz = Math.min(b, a + 18);
              if (drop > 20)
                this.face(
                  [
                    [a, x - 6, R],
                    [zz, x - 6, R],
                    [zz, x - 6, R + drop],
                    [a, x - 6, R + drop],
                  ],
                  this.mix(th.wall[1], "#19233a", fi + 0.15),
                );
            }
            if (Math.floor(a / step) % 4 === 0 && A.f < 0.8) {
              const zz = Math.min(b, a + 9),
                col = th.rim;
              this.face(
                [
                  [a, v[0], v[1]],
                  [a, v[0] + d * 5, v[1]],
                  [zz, V[0] + d * 5, V[1]],
                  [zz, V[0], V[1]],
                ],
                col,
              );
            }
          }
          if (Math.floor(a / step) % 4 < 2)
            strip(
              [-2, R - 0.5],
              [2, R - 0.5],
              [-2, R - 0.5],
              [2, R - 0.5],
              "#e8dfb2",
            );
          // Dashed lane lines either side, away from the tunnel mouths.
          if (Math.floor(a / step) % 4 === 3 && A.f < 0.2 && B.f < 0.2)
            for (const d of [-1, 1]) {
              const at = d * FEEL.marks.laneLineAt,
                x0 = at * A.pts[0][0],
                x1 = at * B.pts[0][0];
              strip(
                [x0 - 1.5, R - 0.5],
                [x0 + 1.5, R - 0.5],
                [x1 - 1.5, R - 0.5],
                [x1 + 1.5, R - 0.5],
                th.stripe,
              );
            }
          // A construction zone: rubble either side of the clear lane, with
          // barrier stripes along its edges.
          const wa = t.worksAt(a, seg),
            wb = t.worksAt(Math.min(b, seg.z1), seg);
          if (wa && wb) {
            const WK = TR.TUNING.works,
              y = R - 0.4,
              ea = A.pts[0][0],
              eb = B.pts[0][0],
              rubble = WK.rubble[Math.floor(a / 72) & 1],
              bar = WK.barrier[Math.floor(a / WK.stripe) & 1];
            strip([-ea, y], [wa.centre - wa.half, y], [-eb, y], [wb.centre - wb.half, y], rubble);
            strip([wa.centre + wa.half, y], [ea, y], [wb.centre + wb.half, y], [eb, y], rubble);
            for (const d of [-1, 1]) {
              const xa = wa.centre + d * wa.half,
                xb = wb.centre + d * wb.half;
              strip([xa - 3, y - 0.1], [xa + 3, y - 0.1], [xb - 3, y - 0.1], [xb + 3, y - 0.1], bar);
            }
          }
        }

      }
      this.drawTrack = null;
      // Speed lines round the edge of the view: more and longer with speed.
      const L = FEEL.lines,
        rush = TR.clamp(
          (p.v / game.stat.speed - L.from) /
            (TR.TUNING.boost.multiplier - L.from),
          0,
          1,
        );
      if (game.mode === "play" && !game.calm && rush > 0) {
        const fast = p.boost > 0,
          count = Math.round(L.count * rush),
          length = lerp(L.minLength, L.maxLength, rush);
        for (let i = 0; i < count; i++) {
          let a = i * 2.399 + game.clock * 0.2,
            r = L.inner + ((i * 37 + p.z * 0.48) % L.spread);
          let x = 320 + Math.cos(a) * r,
            y = 175 + Math.sin(a) * r * 0.75;
          this.line(
            x,
            y,
            320 + Math.cos(a) * (r + length),
            175 + Math.sin(a) * (r + length) * 0.75,
            fast
              ? i % 2
                ? "#e1f6e8"
                : "#73d2d0"
              : this.mix(th.rim, th.land, 0.55),
            1,
          );
        }
      }
      const wave = game.shockRing();
      if (wave) {
        // A stack of coloured rings, the front one at the wave's front.
        const S = TR.TUNING.shock;
        g.globalAlpha = wave.fade;
        for (let i = S.rings.length - 1; i >= 0; i--) {
          const pp = this.project(wave.z - i * S.ringGap);
          if (!pp) continue;
          g.strokeStyle = S.rings[i];
          g.lineWidth = Math.max(1, 6 * pp[2]);
          g.beginPath();
          g.arc(pp[0], pp[1], R * pp[2], 0, TAU);
          g.stroke();
        }
        g.globalAlpha = 1;
      }
      // Score numbers, at a readable size whatever their distance.
      for (const f of game.popups) {
        const S = TR.TUNING.scorePopup,
          pp = this.project(f.z, f.x, f.y);
        if (!pp) continue;
        const show = clamp(f.t / S.fade, 0, 1),
          x = clamp(pp[0], 30, W - 30),
          y = clamp(pp[1] - 4 * S.size, 40, 336);
        this.text(f.text, x, y + 2, `rgba(18,31,46,${show})`, S.size, "center");
        this.text(f.text, x, y, `rgba(244,212,117,${show})`, S.size, "center");
      }
      // A chaser coming up from behind: a blinking arrow at the foot of the
      // view on its side.
      for (const o of game.objects)
        if (o.kind === "chaser" && o.state === "behind" && !o.dead) {
          if (Math.floor(game.clock * 6) % 2) continue;
          const side = Math.sign(o.lane) || 1,
            cx = 320 + side * 230,
            cy = 330,
            L = TR.TUNING.look;
          this.poly(
            [cx - 16, cy + 6, cx, cy - 14, cx + 16, cy + 6, cx, cy - 2],
            L.enemyFire,
            L.outline,
          );
          this.text("!", cx, cy - 34, L.enemyFire, 2, "center");
        }
      if (game.flash > 0)
        this.rect(0, 0, W, H, "rgba(243,64,32," + game.flash * 0.45 + ")");
      if (game.mode === "service") {
        this.object({ kind: "servicepad", z: game.track.len + 210 }, game);
        this.vehicle(game);
        this.hud(game);
        this.tallyPanel(game);
        this.servicePanel(game);
      } else this.hud(game);
    }
    object(o, game) {
      // Objects on a fork branch not being taken stand on that branch.
      const track = this.drawTrack || game.track,
        p = game.p,
        th = track.theme;
      const z = o.z,
        q = this.project(z, o.x || 0, o.y || 0);
      if (!q) return;
      const [x, y, k] = q;
      const size = k;
      const box = (w, h, depth, col, top, side) => {
        const X = o.x || 0,
          Y = o.y || 0;
        this.face(
          [
            [z, X - w, Y],
            [z + depth, X - w, Y],
            [z + depth, X - w, Y - h],
            [z, X - w, Y - h],
          ],
          side,
        );
        this.face(
          [
            [z, X - w, Y - h],
            [z, X + w, Y - h],
            [z + depth, X + w, Y - h],
            [z + depth, X - w, Y - h],
          ],
          top,
        );
        this.face(
          [
            [z, X - w, Y],
            [z, X + w, Y],
            [z, X + w, Y - h],
            [z, X - w, Y - h],
          ],
          col,
        );
      };
      const ring = (inner, outer, color, gap = 0, center = 0) => {
        for (let i = 0; i < 24; i++) {
          const a = (i * TAU) / 24,
            b = ((i + 1) * TAU) / 24;
          if (gap && Math.abs(TR.angle((a + b) / 2, center)) < gap) continue;
          this.face(
            [
              this.ring(z, inner, a),
              this.ring(z, outer, a),
              this.ring(z, outer, b),
              this.ring(z, inner, b),
            ],
            i % 2 ? color : th.rim,
          );
        }
      };
      switch (o.kind) {
        case "star": {
          const r = Math.max(2, 11 * k),
            w = 0.45 + 0.55 * Math.abs(Math.cos(game.clock * 3 + z * 0.005)),
            pts = [];
          for (let i = 0; i < 10; i++) {
            const a = -PI / 2 + (i * TAU) / 10,
              rr = r * (i % 2 ? 0.45 : 1);
            pts.push(x + Math.cos(a) * rr * w, y + Math.sin(a) * rr);
          }
          this.poly(pts, TR.TUNING.look.roles.star);
          this.rect(x - 1, y - 1, 2, 2, "#ffedb5");
          break;
        }
        case "boost": {
          if (o.env === "tube") {
            for (let i = 0; i < 5; i++) {
              const a = o.a - 0.37,
                b = o.a + 0.37,
                zz = z + i * 36;
              this.face(
                [
                  this.ring(zz, R - 1, a),
                  this.ring(zz, R - 1, b),
                  this.ring(zz + 30, R - 1, b),
                  this.ring(zz + 30, R - 1, a),
                ],
                (i + Math.floor(game.clock * 10)) % 2
                  ? TR.TUNING.look.roles.boost
                  : TR.TUNING.look.roles.boostAlt,
              );
            }
          } else
            for (let i = 0; i < 5; i++) {
              const zz = z + i * 36;
              this.face(
                [
                  [zz, o.x - 35, R - 1],
                  [zz, o.x + 35, R - 1],
                  [zz + 30, o.x + 35, R - 1],
                  [zz + 30, o.x - 35, R - 1],
                ],
                (i + Math.floor(game.clock * 10)) % 2
                  ? TR.TUNING.look.roles.boost
                  : TR.TUNING.look.roles.boostAlt,
              );
            }
          break;
        }
        case "block":
        case "armored":
        case "mine":
        case "chaser":
        case "crawler":
          this.enemy(o, game);
          break;
        case "flyer": {
          // Taking aim: a target line on the road where the shot will land.
          if (o.aimX !== undefined) {
            const L = TR.TUNING.look,
              from = Math.max(p.z + 120, z - 1400);
            for (let zz = from; zz < z; zz += 90)
              this.face(
                [
                  [zz, o.aimX - 4, R - 1],
                  [zz, o.aimX + 4, R - 1],
                  [zz + 50, o.aimX + 4, R - 1],
                  [zz + 50, o.aimX - 4, R - 1],
                ],
                L.enemyFire,
              );
          }
          // Our interceptor, flying high; a shadow on the road shows where.
          this.poly(
            [x - 22 * k, y, x, y - 6 * k, x + 22 * k, y, x, y + 6 * k],
            "rgba(20,16,24,.45)",
          );
          this.enemy(o, game, o.height);
          break;
        }
        case "shot": {
          // A bolt that drops from the flyer to the road in its first moments.
          const fall = Math.max(0, 1 - (game.playClock - o.born) / 0.35),
            a = this.project(z, o.x, o.y - o.drop * fall),
            b = this.project(z + 260, o.x, o.y - o.drop * fall);
          if (!a || !b) return;
          const L = TR.TUNING.look;
          this.line(b[0], b[1], a[0], a[1], L.enemyFire, Math.max(4, 12 * a[2]));
          this.line(b[0], b[1], a[0], a[1], L.enemyFireCore, Math.max(1.5, 4 * a[2]));
          break;
        }
        case "drone":
          this.enemy(o, game);
          break;
        case "gate":
          if (o.env === "tube")
            ring(50, 99, TR.TUNING.look.roles.hazard, o.gapAngle, o.a);
          else {
            // Bars from each rail to the edge of the opening.
            const gate = TR.gateOpening(track, o);
            for (const [a, b] of [
              [-gate.roadHalf, gate.centre - gate.half],
              [gate.centre + gate.half, gate.roadHalf],
            ])
              for (let i = 0; i < 4; i++) {
                let x1 = lerp(a, b, i / 4),
                  x2 = lerp(a, b, (i + 1) / 4);
                this.face(
                  [
                    [z, x1, R],
                    [z, x2, R],
                    [z, x2, R - 62],
                    [z, x1, R - 62],
                  ],
                  i % 2 ? "#2a2228" : TR.TUNING.look.roles.hazard,
                );
              }
          }
          break;
        case "shock":
          this.poly(
            [x, y - 15 * k, x + 14 * k, y, x, y + 15 * k, x - 14 * k, y],
            "#cbbaff",
          );
          this.poly(
            [
              x + 2 * k,
              y - 10 * k,
              x - 7 * k,
              y + 1 * k,
              x + 1 * k,
              y + 1 * k,
              x - 2 * k,
              y + 10 * k,
              x + 8 * k,
              y - 3 * k,
              x,
              y - 3 * k,
            ],
            "#483f91",
          );
          break;
        case "servicepad": {
          const base = game.track.len;
          const pad = (z1, z2, x1, x2, col, y = R - 1) =>
            this.face(
              [
                [base + z1, x1, y],
                [base + z1, x2, y],
                [base + z2, x2, y],
                [base + z2, x1, y],
              ],
              col,
            );
          pad(85, 355, -83, 83, "#536875");
          pad(96, 344, -72, 72, "#2c4151");
          pad(107, 333, -59, 59, "#405666");
          for (const d of [-1, 1]) {
            pad(96, 344, d * 76 - 3, d * 76 + 3, "#e3c37e", R - 2);
            for (let i = 0; i < 5; i++)
              pad(
                120 + i * 42,
                133 + i * 42,
                d * 66 - 4,
                d * 66 + 4,
                "#a5bac1",
                R - 2,
              );
          }
          for (const zz of [105, 334]) {
            pad(zz, zz + 6, -44, 44, "#d3c4a0", R - 2);
            for (const d of [-1, 1])
              pad(zz - 2, zz + 8, d * 49 - 5, d * 49 + 5, "#d3c4a0", R - 2);
          }
          break;
        }
        case "arch":
          ring(99, 109, th.rim);
          break;
        case "rib": {
          // An arch over the road from rail to rail, meeting the tunnel's
          // own round where the road becomes the mouth.
          const M = TR.TUNING.mouth,
            c = track.roadCross(z),
            [rx, ry] = c.rail(1),
            at = (t, grow) => [
              z,
              (rx + grow) * Math.cos(t),
              ry - (ry + R + grow) * Math.sin(t),
            ],
            n = 10;
          for (let i = 0; i < n; i++) {
            const a = (i * PI) / n,
              b = ((i + 1) * PI) / n;
            this.face(
              [at(a, 0), at(a, M.ribWidth), at(b, M.ribWidth), at(b, 0)],
              i % 2 ? th.rim : th.wall[0],
            );
          }
          break;
        }
        case "door": {
          const open = TR.doorOpen(z - p.z);
          if (open >= 1) break;
          // Iris blades from the rim toward the middle, drawn back as it opens.
          const M = TR.TUNING.mouth,
            inner = (R - 2) * open,
            twist = M.bladeTwist * (1 - open);
          for (let i = 0; i < M.blades; i++) {
            const a = (i * TAU) / M.blades,
              b = ((i + 1.15) * TAU) / M.blades;
            this.face(
              [
                this.ring(z, R - 2, a),
                this.ring(z, R - 2, b),
                this.ring(z, inner, b + twist),
                this.ring(z, inner, a + twist),
              ],
              i % 2 ? th.wall[0] : th.wall[1],
            );
          }
          ring(R - 12, R - 2, th.rim);
          break;
        }
        case "gantry": {
          // A frame of the open roof over a construction zone: posts at the
          // rails and a striped beam across.
          const WK = TR.TUNING.works,
            w = track.segAt(z).w + 6,
            top = R - WK.gantryTop;
          for (const a of [-w, w])
            this.face(
              [
                [z, a - 5, R],
                [z, a + 5, R],
                [z, a + 5, top],
                [z, a - 5, top],
              ],
              WK.steel,
            );
          const n = 8;
          for (let i = 0; i < n; i++) {
            const x0 = -w + (2 * w * i) / n,
              x1 = x0 + (2 * w) / n;
            this.face(
              [
                [z, x0, top],
                [z, x1, top],
                [z, x1, top + 10],
                [z, x0, top + 10],
              ],
              WK.barrier[i & 1],
            );
          }
          break;
        }
        case "worksign": {
          // Over the road on posts: barrier stripes and, once near enough to
          // read, its words.
          const WK = TR.TUNING.works,
            G = TR.TUNING.signs,
            w = track.segAt(z).w,
            yTop = R - G.top,
            yBot = yTop + G.panel;
          for (const a of [-w, w])
            this.face(
              [
                [z, a - 4, R],
                [z, a + 4, R],
                [z, a + 4, yTop],
                [z, a - 4, yTop],
              ],
              "#bac9c6",
            );
          const n = 10;
          for (let i = 0; i < n; i++) {
            const x0 = -w + (2 * w * i) / n,
              x1 = x0 + (2 * w) / n;
            this.face(
              [
                [z, x0, yTop],
                [z, x1, yTop],
                [z, x1 - 10, yBot],
                [z, x0 - 10, yBot],
              ],
              WK.barrier[i & 1],
            );
          }
          const mid = this.project(z, 0, (yTop + yBot) / 2);
          if (mid && mid[2] * w > TR.TUNING.forkSign.readFrom) {
            const big = mid[2] * w > TR.TUNING.forkSign.readFrom * 2.2 ? 2 : 1,
              wide = 64 * big;
            this.rect(mid[0] - wide / 2, mid[1] - 5 * big, wide, 10 * big, G.color);
            this.text("ROAD WORKS", mid[0], mid[1] - 3 * big, G.ink, big, "center");
          }
          break;
        }
        case "bendsign":
        case "narrowsign":
        case "stationsign": {
          const G = TR.TUNING.signs;
          if (o.env === "tube") {
            // A curved panel hanging from the ceiling, chevrons pointing the
            // way the tunnel turns.
            const top = -PI / 2,
              r0 = R - 2,
              r1 = R - 2 - G.tubeDepth,
              n = 8;
            for (let i = 0; i < n; i++) {
              const a = top - G.tubeSpan + (i * 2 * G.tubeSpan) / n,
                b = a + (2 * G.tubeSpan) / n;
              this.face(
                [this.ring(z, r0, a), this.ring(z, r0, b), this.ring(z, r1, b), this.ring(z, r1, a)],
                G.color,
              );
            }
            const span = (2 * G.tubeSpan) / (G.chevrons + 1),
              rm = (r0 + r1) / 2;
            for (let c = 0; c < G.chevrons; c++) {
              // A narrowing: the outer chevrons point in, toward the middle.
              const dir =
                o.kind === "narrowsign"
                  ? c < (G.chevrons - 1) / 2
                    ? 1
                    : c > (G.chevrons - 1) / 2
                      ? -1
                      : 0
                  : o.dir;
              if (!dir) continue;
              const a = top - G.tubeSpan + span * (c + 0.75),
                d = dir * span * 0.45,
                t = span * 0.18,
                [p0, p1] = dir > 0 ? [a, a] : [a + span * 0.45, a + span * 0.45];
              this.face(
                [
                  this.ring(z, r0 - 3, p0),
                  this.ring(z, rm, p0 + d),
                  this.ring(z, r1 + 3, p1),
                  this.ring(z, r1 + 3, p1 + t),
                  this.ring(z, rm, p0 + d + t),
                  this.ring(z, r0 - 3, p0 + t),
                ],
                G.ink,
              );
            }
            break;
          }
          // Over the road on posts at the rails.
          const w = track.segAt(z).w,
            yTop = R - G.top,
            yBot = yTop + G.panel,
            half = w * 0.55;
          for (const a of [-w, w])
            this.face(
              [
                [z, a - 4, R],
                [z, a + 4, R],
                [z, a + 4, yTop],
                [z, a - 4, yTop],
              ],
              "#bac9c6",
            );
          this.face(
            [
              [z, -w, yTop],
              [z, w, yTop],
              [z, w, yBot],
              [z, -w, yBot],
            ],
            G.color,
          );
          if (o.kind === "stationsign") {
            const mid = this.project(z, 0, (yTop + yBot) / 2);
            if (mid && mid[2] * w > TR.TUNING.forkSign.readFrom) {
              const big = mid[2] * w > TR.TUNING.forkSign.readFrom * 2.2 ? 2 : 1;
              this.text("SERVICE", mid[0], mid[1] - 3 * big, G.ink, big, "center");
            }
            break;
          }
          const step = (2 * half) / G.chevrons;
          for (let c = 0; c < G.chevrons; c++) {
            const dir =
              o.kind === "narrowsign"
                ? Math.sign((G.chevrons - 1) / 2 - c)
                : o.dir;
            if (!dir) continue;
            const x0 = -half + step * (c + 0.25),
              d = dir * step * 0.4,
              t = step * 0.16,
              base = dir > 0 ? x0 : x0 + step * 0.4;
            this.face(
              [
                [z, base, yTop + 3],
                [z, base + d, (yTop + yBot) / 2],
                [z, base, yBot - 3],
                [z, base + t, yBot - 3],
                [z, base + d + t, (yTop + yBot) / 2],
                [z, base + t, yTop + 3],
              ],
              G.ink,
            );
          }
          break;
        }
        case "forksign": {
          // Over the road before a fork: a panel for each branch with an
          // arrow and its word, on posts at the rails.
          const w = track.segAt(z).w,
            S = TR.TUNING.forkSign;
          for (const a of [-w, w])
            this.face(
              [
                [z, a - 4, R],
                [z, a + 4, R],
                [z, a + 4, R - S.top],
                [z, a - 4, R - S.top],
              ],
              "#bac9c6",
            );
          for (const side of [-1, 1]) {
            const a = side < 0 ? -w : 4,
              b = side < 0 ? -4 : w;
            this.face(
              [
                [z, a, R - S.top],
                [z, b, R - S.top],
                [z, b, R - S.top + S.panel],
                [z, a, R - S.top + S.panel],
              ],
              side < 0 ? S.leftColor : S.rightColor,
            );
            const mid = this.project(z, side * w * 0.5, R - S.top + S.panel / 2);
            if (mid && mid[2] * w > S.readFrom) {
              const big = mid[2] * w > S.readFrom * 2.2 ? 2 : 1;
              this.text(
                (side < 0 ? "< " : "") + (side < 0 ? o.left : o.right) + (side > 0 ? " >" : ""),
                mid[0],
                mid[1] - 3 * big,
                "#10202c",
                big,
                "center",
              );
            }
          }
          break;
        }
        case "checkpoint":
        case "finish": {
          if (o.used) return;
          const w = track.segAt(z).w,
            finish = o.kind === "finish";
          if (track.segAt(z).type === "tube") {
            ring(96, 107, finish ? "#eeeece" : "#77c4bb");
            break;
          }
          for (let i = 0; i < 12; i++) {
            const a = -w + (i * 2 * w) / 12,
              b = a + (2 * w) / 12;
            this.face(
              [
                [z, a, R - 99],
                [z, b, R - 99],
                [z, b, R - 83],
                [z, a, R - 83],
              ],
              i % 2 ? "#f4e8c9" : finish ? "#263440" : "#4b9695",
            );
          }
          for (const a of [-w, w])
            this.face(
              [
                [z, a - 4, R],
                [z, a + 4, R],
                [z, a + 4, R - 99],
                [z, a - 4, R - 99],
              ],
              "#bac9c6",
            );
          break;
        }
        case "bullet": {
          // A thick bolt: a wide glow, the bolt, and a bright core.
          const L = TR.TUNING.look,
            a = this.project(z - 60, o.x, o.y);
          if (!a) break;
          this.line(a[0], a[1], x, y, "rgba(89,232,255,.25)", Math.max(4, 16 * k));
          this.line(a[0], a[1], x, y, L.playerFire, Math.max(2, 7 * k));
          this.line(a[0], a[1], x, y, L.playerFireCore, Math.max(1, 2.5 * k));
          // Just fired: a flash at the gun.
          if (TR.TUNING.laser.life - o.t < L.muzzle) {
            const m = this.project(p.z + TR.TUNING.laser.muzzle, o.x, o.y);
            if (m) {
              const r = Math.max(3, 14 * m[2]);
              this.poly(
                [m[0] - r, m[1], m[0], m[1] - r * 0.6, m[0] + r, m[1], m[0], m[1] + r * 0.6],
                L.playerFire,
              );
              this.rect(m[0] - r * 0.3, m[1] - r * 0.3, r * 0.6, r * 0.6, L.playerFireCore);
            }
          }
          break;
        }
        case "particle":
          this.rect(x, y, Math.max(1, 3 * k), Math.max(1, 3 * k), o.col);
          break;
        case "player": {
          if (
            game.mode !== "service" &&
            p.inv > 0 &&
            Math.floor(game.clock * 18) % 2 &&
            p.boost <= 0
          )
            return;
          this.shadow(game);
          this.vehicle(game);
          break;
        }
      }
    }
    hud(game) {
      const p = game.p;
      this.rect(0, 0, W, 36, "#101c2b");
      this.line(0, 35, W, 35, "#66868e");
      this.text("SCORE", 10, 5, "#9db6bf", 1);
      this.text(
        String(Math.floor(game.score)).padStart(7, "0"),
        10,
        16,
        "#f2e7ce",
        2,
      );
      this.text("TIME", 320, 3, "#9db6bf", 1, "center");
      this.text(
        game.clockText(),
        320,
        12,
        game.time < 8 ? "#ff7662" : "#f3ce78",
        3,
        "center",
      );
      this.text(
        game.track.challenge !== undefined
          ? "CHALLENGE " + (game.track.challenge + 1)
          : (game.endless ? "SECTOR " : "COURSE ") + (game.index + 1),
        630,
        5,
        "#9db6bf",
        1,
        "right",
      );
      this.text(
        "STARS " + game.stars + "/" + game.track.target,
        630,
        18,
        "#f0d48b",
        2,
        "right",
      );
      if (game.mode === "service") return;
      this.rect(0, 350, W, 50, "#101c2b");
      this.line(0, 350, W, 350, "#66868e");
      this.text("HULL", 10, 358, "#a7bec5", 1);
      this.meter(
        10,
        369,
        145,
        9,
        p.armor / game.stat.armor,
        p.armor < 30 ? "#e65f47" : "#7abfa3",
      );
      this.text("SHOCK " + game.charges, 10, 383, "#c4b5ef", 1);
      this.text(
        Math.round(p.v * TR.TUNING.mph) + " MPH",
        320,
        357,
        p.boost > 0 ? "#85eadf" : "#f3e9cd",
        2,
        "center",
      );
      this.meter(
        235,
        379,
        170,
        8,
        p.v / (game.stat.speed * 1.7),
        p.boost > 0 ? "#e8d96d" : "#81bcc6",
      );
      this.text("PROGRESS", 630, 358, "#9db6bf", 1, "right");
      this.meter(486, 369, 144, 9, p.z / game.track.len, "#e2b761");
      this.text("CHAIN " + game.chain, 630, 383, "#d2dfda", 1, "right");
      // The boost chain, beside the speed, while one is live.
      const chain = game.boostChainView();
      if (chain) {
        // The bar drains from the right: first the hold, at full speed,
        // then the decay, in another colour, as speed falls back to cruise.
        const C = TR.TUNING.speedFeel.boostBar,
          fading = chain.phase === "decay",
          w = 62,
          wd = Math.round(w * chain.decayShare);
        this.text(
          "BOOST X" + chain.count,
          414,
          356,
          fading ? C.decay : "#85eadf",
          1,
        );
        this.rect(414, 366, w, 5, "#25364a");
        this.rect(414, 366, Math.round(wd * chain.decay), 5, C.decay);
        this.rect(
          414 + wd + 1,
          366,
          Math.round((w - wd - 1) * chain.hold),
          5,
          C.hold,
        );
        this.text("NEXT " + chain.next, 414, 376, "#f0d48b", 1);
      }
      if (game.messageT > 0) {
        this.text(game.message, 320, 63, "#121f2e", 2, "center");
        this.text(game.message, 320, 61, "#f4d475", 2, "center");
      }
      // Once a finger has been seen: on-screen SHOCK and PAUSE buttons.
      if (game.touch) {
        const T = TR.TUNING.input.touch,
          box = ([x, y, w, h], label, on) => {
            this.g.globalAlpha = 0.6;
            this.rect(x, y, w, h, on ? "#3a2f6a" : "#1b2433");
            this.g.globalAlpha = 1;
            this.line(x, y, x + w, y, "#c4b5ef", 1);
            this.line(x, y + h, x + w, y + h, "#c4b5ef", 1);
            this.text(label, x + w / 2, y + h / 2 - 4, "#e9e2ff", 1, "center");
          };
        box(T.shock, "SHOCK " + game.charges, game.charges > 0);
        box(T.pause, "II", false);
      }
      if (game.mode === "countdown") {
        this.text(Math.ceil(game.count), 320, 153, "#172637", 9, "center");
        this.text(Math.ceil(game.count), 318, 150, "#f4d475", 9, "center");
      }
    }
    // A first-time banner across the view: what the thing is, and what to
    // do about it. The world stays frozen behind it.
    tipBanner(game) {
      const t = game.tip;
      if (!t) return;
      const y = 118;
      this.g.globalAlpha = 0.88;
      this.rect(60, y, 520, 92, "#101c2b");
      this.g.globalAlpha = 1;
      this.line(60, y, 580, y, "#f4d475", 2);
      this.line(60, y + 92, 580, y + 92, "#f4d475", 2);
      this.text("NEW", 320, y + 8, "#9db6bf", 1, "center");
      this.text(t.title, 320, y + 20, "#f4d475", 3, "center");
      this.text(t.text, 320, y + 52, "#f2e7ce", 1, "center");
      if (game.tipT >= TR.TUNING.tips.minShow && Math.floor(game.clock * 2.5) % 2 === 0)
        this.text("PRESS FIRE TO GO ON", 320, y + 72, "#85eadf", 1, "center");
    }
    render(game) {
      this.buttons = [];
      if (game.mode === "menu") this.menu(game);
      else if (game.mode === "garage") this.garage(game);
      else if (game.mode === "map") this.map(game);
      else if (game.mode === "service") this.world(game);
      else if (game.mode === "options") {
        this.background(game);
        this.overlay(game, "OPTIONS", "SET YOUR ARCADE CABINET", [
          {
            label: "SOUND " + (game.sound ? "ON" : "OFF"),
            action: () => game.toggle("sound"),
          },
          {
            label: "MOUSE STEER " + (game.mouse ? "ON" : "OFF"),
            action: () => game.toggle("mouse"),
          },
          {
            label: "REDUCED MOTION " + (game.calm ? "ON" : "OFF"),
            action: () => game.toggle("calm"),
          },
          {
            label: "STICK DEADZONE < " + game.deadzone.toFixed(2) + " >",
            action: () => game.action(3),
          },
          {
            label: "SOUND TEST",
            action: () => {
              game.selection = 4;
              game.action(4);
            },
          },
          {
            label: "TIPS " + (game.tips ? "ON" : "OFF"),
            action: () => game.toggle("tips"),
          },
          { label: "BACK", action: () => game.back() },
        ]);
      } else if (game.mode === "sounds") {
        this.background(game);
        this.soundTest(game);
      } else if (game.mode === "tip") {
        this.world(game);
        this.tipBanner(game);
      } else if (game.mode === "retry") {
        this.world(game);
        this.overlay(
          game,
          "OUT OF TIME",
          "SAME COURSE, SAME CRAFT. ESC FOR THE MENU.",
          [
            {
              label: "TRY AGAIN   " + Math.ceil(game.retryT),
              action: () => game.restart(),
            },
          ],
        );
      } else if (game.mode === "over") {
        this.world(game);
        this.overlay(game, "TIME EXPIRED", "SCORE " + Math.floor(game.score), [
          { label: "RETRY COURSE", action: () => game.restart() },
          { label: "MAIN MENU", action: () => game.back() },
        ]);
      } else if (game.mode === "victory") {
        this.background(game);
        this.overlay(
          game,
          "CIRCUIT CLEARED",
          "FINAL SCORE " + Math.floor(game.score),
          [{ label: "MAIN MENU", action: () => game.back() }],
        );
      } else if (game.mode === "paused") {
        this.world(game);
        this.overlay(game, "PAUSED", "ESC OR P TO RESUME", [
          { label: "RESUME", action: () => game.resume() },
          { label: "RETRY COURSE", action: () => game.restart() },
          { label: "MAIN MENU", action: () => game.back() },
        ]);
      } else this.world(game);
    }
  }
  TR.Renderer = Renderer;
})();
