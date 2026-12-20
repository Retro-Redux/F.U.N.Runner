/* Shared flat-shaded vehicle mesh: race, selection, and in-place service. */
(() => {
  const { clamp, lerp } = TR;
  const smooth = (t) => {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  };
  // Where each upgrade's part sits on a craft of half-width w, at level lv:
  // the fastening shown on the craft, and the point its label points to.
  const mounts = (key, lv, w) =>
    ({
      engine: [12, -8 - lv, -24],
      steering: [w - 4, -10 - lv, -12],
      armor: [10, -11 - lv, 3],
      laser: [w - 5, -7, 4],
      boost: [0, -14 - lv, -21],
    })[key];
  // `thrust` is speed as a share of cruise; it sets the length of the flames.
  function mesh(ship, up, anim, clock = 0, boost = false, thrust = 0) {
    const X = TR.TUNING.speedFeel.exhaust,
      flame = X.base + X.perSpeed * thrust + (boost ? X.boost : 0);
    const faces = [];
    let offset = [0, 0, 0];
    const face = (color, ...p) =>
      faces.push({ color, p: p.map((v) => v.map((n, i) => n + offset[i])) });
    const box = (x, y, z, w, h, l, c, top, side) => {
      const a = x - w,
        b = x + w,
        d = y - h,
        e = y + h,
        f = z - l,
        k = z + l;
      face(c, [a, d, f], [b, d, f], [b, e, f], [a, e, f]);
      face(top, [a, d, f], [a, d, k], [b, d, k], [b, d, f]);
      face(side, [a, d, f], [a, e, f], [a, e, k], [a, d, k]);
      face(side, [b, d, f], [b, d, k], [b, e, k], [b, e, f]);
      face(c, [a, d, k], [a, e, k], [b, e, k], [b, d, k]);
      face(side, [a, e, f], [b, e, f], [b, e, k], [a, e, k]);
    };
    // Closed, faceted transport hull: broad rear, raised cabin, integrated side pods.
    const w = ship.shape === 2 ? 30 : ship.shape === 1 ? 19 : 25;
    const H = ship.shape === 2 ? 18 : ship.shape === 1 ? 10 : 14;
    const shade = (hex, m) =>
      "#" +
      [1, 3, 5]
        .map((i) =>
          Math.round(parseInt(hex.slice(i, i + 2), 16) * m)
            .toString(16)
            .padStart(2, "0"),
        )
        .join("");
    const base = ship.color,
      dark = shade(base, 0.62),
      mid = shade(base, 0.81);
    // Each section is a complete octagonal cross section, not a flat wing.
    const section = (z, W, top, bottom) => [
      [-W * 0.7, top, z],
      [W * 0.7, top, z],
      [W, top + 5, z],
      [W, bottom - 4, z],
      [W * 0.68, bottom, z],
      [-W * 0.68, bottom, z],
      [-W, bottom - 4, z],
      [-W, top + 5, z],
    ];
    const rings = [
      section(-39, w * 0.78, -H * 0.65, 10),
      section(-26, w, -H * 0.9, 11),
      section(11, w * 0.95, -H, 9),
      section(37, w * (ship.shape === 1 ? 0.43 : 0.67), -H * 0.48, 6),
      section(49, w * 0.38, -4, 3),
    ];
    const colors = [
      base,
      mid,
      dark,
      "#5b6261",
      "#343d44",
      "#5b6261",
      dark,
      mid,
    ];
    for (let k = 0; k < rings.length - 1; k++)
      for (let i = 0; i < 8; i++)
        face(
          colors[i],
          rings[k][i],
          rings[k][(i + 1) % 8],
          rings[k + 1][(i + 1) % 8],
          rings[k + 1][i],
        );
    face(dark, ...rings[0]);
    face(mid, ...rings.at(-1).slice().reverse());
    // Enclosed raised cockpit, rear window, side glass and front windshield.
    const cw = w * 0.57,
      cz = ship.shape === 1 ? 20 : 14;
    const low = [
      [-cw, -H + 1, -17],
      [cw, -H + 1, -17],
      [cw, -H + 1, cz],
      [-cw, -H + 1, cz],
    ];
    const high = [
      [-cw * 0.67, -H - 10, -7],
      [cw * 0.67, -H - 10, -7],
      [cw * 0.64, -H - 10, cz - 6],
      [-cw * 0.64, -H - 10, cz - 6],
    ];
    face(base, ...high);
    face("#172b35", low[0], low[1], high[1], high[0]);
    face("#487987", low[2], low[3], high[3], high[2]);
    face("#2c4d5c", low[1], low[2], high[2], high[1]);
    face("#38606e", low[3], low[0], high[0], high[3]);
    // Solid fenders / anti-gravity housings and two recessed engine apertures.
    for (const d of [-1, 1]) {
      const px = d * (w - 1),
        pw = ship.shape === 2 ? 9 : ship.shape === 1 ? 4 : 6;
      box(px, 1, -12, pw, 7, 22, mid, base, dark);
      box(px, 1, 20, pw * 0.82, 5, 9, dark, ship.trim, mid);
      box(d * w * 0.5, 1, -38, w * 0.2, 6, 3, "#263139", "#777f80", "#4b5659");
      box(
        d * w * 0.5,
        1,
        -42,
        w * 0.14,
        4,
        1.5,
        boost ? "#b8ffff" : "#ffb84a",
        "#d0d3bf",
        "#7d6b52",
      );
      face(
        boost ? "#74d7e5" : "#ee933d",
        [d * w * 0.5 - 3, -2, -44],
        [d * w * 0.5 + 3, -2, -44],
        [d * w * 0.5, 2, -44 - flame - Math.sin(clock * 40) * (1 + thrust)],
      );
      box(d * w * 0.78, -4, -36, 3, 2, 2, "#f4b44c", "#ffe4a4", "#7b5b49");
    }
    // Forward-facing weapon on an actual turret mount. Heavy version gets dual barrels.
    const guns = ship.shape === 2 ? [-8, 8] : [0],
      gunY = -H - 3;
    for (const x of guns) {
      box(
        x,
        gunY,
        cz + 6,
        ship.shape === 1 ? 3 : 5,
        3,
        6,
        "#4b575c",
        "#929d9b",
        "#39464e",
      );
      box(
        x,
        gunY - 2,
        cz + 15,
        ship.shape === 1 ? 2 : 3,
        2,
        10,
        "#454f55",
        "#b1c1c1",
        "#65747a",
      );
    }
    face(
      ship.trim,
      [-w * 0.47, -H - 0.15, 9],
      [w * 0.47, -H - 0.15, 9],
      [w * 0.32, -H * 0.6, 30],
      [-w * 0.32, -H * 0.6, 30],
    );
    // An upgrade's part: one per kind, in its own accent colour
    // (TUNING.look.upgrade), larger at each level.
    const accent = (key, m) => {
      const hex = TR.TUNING.look.upgrade[key];
      return (
        "#" +
        [1, 3, 5]
          .map((i) =>
            Math.min(255, Math.round(parseInt(hex.slice(i, i + 2), 16) * m))
              .toString(16)
              .padStart(2, "0"),
          )
          .join("")
      );
    };
    function part(key, lv) {
      if (lv <= 0) return;
      const [c, top, side] = [accent(key, 1), accent(key, 1.2), accent(key, 0.65)];
      switch (key) {
        case "engine":
          // Twin rear thrusters, bigger and longer each level.
          for (const d of [-1, 1]) {
            box(d * 12, -2, -24, 4 + lv, 5 + lv, 10 + lv * 2, c, top, side);
            box(d * 12, -2, -36 - lv * 2, 3 + lv, 3 + lv, 2, "#203444", "#7ba3ae", "#385260");
          }
          break;
        case "steering":
          // Steering vanes on the flanks, taller each level.
          for (const d of [-1, 1])
            box(d * (w - 2), -9 - lv * 2, -12, 2, 3 + lv * 2, 6 + lv * 2, c, top, side);
          break;
        case "armor":
          // Plates along the hull, thicker each level.
          for (const d of [-1, 1])
            box(d * 10, -8, 3, 4 + lv, 2 + lv, 14 + lv * 2, c, top, side);
          break;
        case "laser":
          // Gun barrels, longer each level; a second pair at level 3.
          for (const d of lv >= 3 ? [-1, -0.7, 0.7, 1] : [-1, 1]) {
            box(d * (w - 5), -3, 4, 2.5, 2.5, 14 + lv * 4, c, top, side);
            box(d * (w - 5), -3, 20 + lv * 4, 2, 2, 3, "#273a51", "#f6e6ff", "#486273");
          }
          break;
        case "boost":
          // A booster tank on the back, with a ring for each level.
          box(0, -9, -21, 5 + lv, 4 + lv, 9, c, top, side);
          for (let i = 0; i < lv; i++)
            box(0, -9, -14 - i * 5, 6 + lv, 5 + lv, 0.8, "#2a2230", top, "#2a2230");
          break;
      }
      const [X, Y, Z] = mounts(key, lv, w);
      for (const d of X === 0 ? [1] : [-1, 1]) {
        box(d * X, Y, Z, 1.6, 1.1, 1.6, "#c2c8c5", "#e4e3cb", "#677783");
      }
    }
    for (const key of Object.keys(up)) {
      let lv = up[key];
      if (anim?.key !== key) {
        part(key, lv);
        continue;
      }
      const t = anim.t;
      if (t < 0.46) {
        offset = [0, -36 * smooth(t / 0.46), -14 * smooth(t / 0.46)];
        part(key, lv - 1);
      } else if (t < 1.08) {
        let f = 1 - smooth((t - 0.46) / 0.62);
        offset = [56 * f, -42 * f, -12 * f];
        part(key, lv);
      } else {
        offset = [0, 0, 0];
        part(key, lv);
      }
      offset = [0, 0, 0];
      // Low-poly robotic driver descends and retracts; individual fasteners remain on the craft.
      const loc = {
        engine: [12, -9, -24],
        steering: [w - 4, -11, -12],
        armor: [10, -13, 3],
        laser: [w - 5, -8, 4],
        boost: [0, -15, -21],
      }[key];
      if (t > 0.88 && t < 1.75) {
        const f =
          t < 1.12
            ? smooth((t - 0.88) / 0.24)
            : t > 1.48
              ? 1 - smooth((t - 1.48) / 0.27)
              : 1;
        const [x, y, z] = loc;
        let yy = y - 55 + 43 * f;
        box(x + 20, yy - 12, z, 5, 5, 18, "#53677a", "#a1b7c0", "#34495c");
        box(x + 10, yy - 12, z, 12, 3, 3, "#a0b1b4", "#cad6d0", "#506b7b");
        box(x, yy - 5, z, 4, 9, 4, "#667f89", "#d3d9c9", "#435a6c");
        box(x, yy + 5, z, 2, 4, 2, "#d6b15f", "#f0e0ae", "#7e7056");
        if (t > 1.1 && t < 1.48) {
          const a = clock * 50;
          face(
            "#ffe3a1",
            [x, y - 1, z],
            [x + Math.cos(a) * 12, y - 7, z + Math.sin(a) * 12],
            [x + Math.cos(a + 0.3) * 5, y - 3, z + Math.sin(a + 0.3) * 5],
          );
        }
      }
    }
    // A lower profile: every height is scaled, widths and lengths are not.
    const tall = TR.TUNING.craft.height;
    if (tall !== 1)
      for (const f of faces) for (const v of f.p) v[1] *= tall;
    return faces;
  }
  // Enemy models, our own designs: flat-shaded boxes in the object's own
  // terms (x right, y down from the surface it stands on, z ahead). `clock`
  // drives blinking lights; `o` is the object (for its state).
  function enemyMesh(o, clock) {
    const faces = [];
    const box = (x, y, z, w, h, l, back, top, side) => {
      const a = x - w,
        b = x + w,
        d = y - h,
        e = y + h,
        f = z - l,
        k = z + l;
      faces.push({ color: back, p: [[a, d, f], [b, d, f], [b, e, f], [a, e, f]] });
      faces.push({ color: top, p: [[a, d, f], [a, d, k], [b, d, k], [b, d, f]] });
      faces.push({ color: side, p: [[a, d, f], [a, e, f], [a, e, k], [a, d, k]] });
      faces.push({ color: side, p: [[b, d, f], [b, d, k], [b, e, k], [b, e, f]] });
      faces.push({ color: back, p: [[a, d, k], [a, e, k], [b, e, k], [b, d, k]] });
    };
    const blink = (rate, on, off) =>
      Math.floor(clock * rate + (o.z || 0) * 0.01) % 2 ? on : off;
    // The body's own colour (TUNING.look.enemy), lighter on top, darker at
    // the sides.
    const key = TR.TUNING.look.enemy[o.kind] || "#cccccc",
      tone = (m) =>
        "#" +
        [1, 3, 5]
          .map((i) =>
            Math.min(255, Math.round(parseInt(key.slice(i, i + 2), 16) * m))
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
      body = [key, tone(1.15), tone(0.72)];
    switch (o.kind) {
      case "drone": {
        // A hover pod: wide flat body, stub wings, a glass canopy and two red
        // engine lights at the back, bobbing over the surface.
        const bob = -14 - 3 * Math.sin(clock * 5 + (o.phase || 0));
        box(0, bob, 0, 15, 5, 14, ...body);
        box(-20, bob + 1, -2, 6, 2, 9, tone(0.8), tone(1.05), tone(0.6));
        box(20, bob + 1, -2, 6, 2, 9, tone(0.8), tone(1.05), tone(0.6));
        box(0, bob - 7, 3, 7, 3, 7, "#2b6f86", "#7fd6ef", "#1f5163");
        for (const s of [-9, 9])
          box(s, bob, -15, 3, 2, 1, blink(6, "#ff5a4a", "#9c2a22"), "#ff8d7d", "#7c1e18");
        if (o.signal)
          box(o.signal * 22, bob - 2, -11, 3, 2, 2, blink(10, "#ffd23c", "#5a4a10"), "#ffe58a", "#5a4a10");
        break;
      }
      case "armored": {
        // A plated hauler seen from behind: a long armoured trailer with
        // ribs across its back, a low cab ahead, a beacon and tail lights.
        box(0, -22, -8, 23, 20, 38, ...body);
        for (const y of [-34, -22, -10])
          box(0, y, -47, 24, 2, 1.5, "#3f474d", "#55606a", "#3f474d");
        for (const s of [-1, 1])
          box(s * 23.5, -22, -8, 1.5, 18, 30, "#4b545b", "#4b545b", "#4b545b");
        box(0, -15, 38, 20, 15, 12, tone(0.8), tone(0.95), tone(0.6));
        box(0, -44, 30, 3, 2, 3, blink(4, "#ffb431", "#6b4a12"), "#ffd27a", "#6b4a12");
        for (const s of [-16, 16])
          box(s, -9, -47.5, 4, 3, 1, o.dropping ? blink(12, "#ffb431", "#8a1c14") : "#e2392b", "#ff7a6a", "#8a1c14");
        break;
      }
      case "block": {
        // Debris: two crates fallen across the way, one with hazard stripes.
        box(-7, -13, 0, 14, 13, 14, ...body);
        for (const x of [-15, -5, 5])
          box(x, -13, -14.5, 2.5, 12, 0.5, "#2a2224", "#2a2224", "#2a2224");
        box(11, -9, 13, 10, 9, 10, tone(0.9), tone(1.05), tone(0.65));
        break;
      }
      case "mine": {
        // A dropped mine: a low disc with spikes and a red light that blinks.
        box(0, -4, 0, 10, 4, 10, ...body);
        for (const [x, z] of [[-12, 0], [12, 0], [0, -12], [0, 12]])
          box(x, -4, z, 2, 2, 2, "#8a8d96", "#b0b3bb", "#6a6d75");
        box(0, -9, 0, 3, 1.5, 3, blink(5, "#ff2a2a", "#5a1010"), "#ff6a6a", "#5a1010");
        break;
      }
      case "chaser": {
        // A low wedge racer with a red stripe and a bright engine.
        box(0, -9, 0, 20, 7, 26, ...body);
        box(0, -17, 4, 9, 3, 12, "#2b6f86", "#7fd6ef", "#1f5163");
        box(0, -16.5, -10, 21, 0.8, 9, "#d8342a", "#ff5a4a", "#a02420");
        box(0, -9, -27, 10, 4, 1, blink(14, "#9fefff", "#3e8fa3"), "#cff8ff", "#3e8fa3");
        break;
      }
      case "flyer": {
        // An interceptor: a dart with swept wings, a fin, a canopy and two
        // engines glowing at the back, where the craft sees it from.
        box(0, 0, 0, 5, 4, 30, ...body);
        faces.push({ color: tone(0.9), p: [[-6, 0, 10], [-40, 3, -18], [-34, 3, -24], [-6, 1, -14]] });
        faces.push({ color: tone(0.9), p: [[6, 0, 10], [40, 3, -18], [34, 3, -24], [6, 1, -14]] });
        faces.push({ color: "#b8372a", p: [[0, -4, -12], [0, -18, -26], [0, -4, -28]] });
        box(0, -5, 12, 3, 2, 8, "#2b6f86", "#7fd6ef", "#1f5163");
        for (const s of [-7, 7])
          box(s, 1, -30, 3, 3, 1, blink(16, "#ffd36a", "#ff8a3a"), "#fff0b0", "#8a4a1a");
        break;
      }
      case "crawler": {
        // A wall crawler: a squat pod on four legs, clinging to the tube.
        box(0, -12, 0, 11, 7, 11, ...body);
        const step = Math.sin(clock * 9 + (o.z || 0)) * 3;
        for (const [x, z, s] of [[-14, -8, 1], [14, -8, -1], [-14, 8, -1], [14, 8, 1]])
          box(x, -5, z + s * step, 3, 5, 2, "#2c3a1a", "#3c4f24", "#2c3a1a");
        box(0, -19, 6, 5, 2, 3, blink(3, "#ffe14a", "#6a5a14"), "#fff08a", "#6a5a14");
        break;
      }
    }
    return faces;
  }
  // An upgrade part's label point on a ship (before the craft's height
  // scale, which mesh() applies to all its points).
  const partPoint = (ship, key, lv) => {
    const w = ship.shape === 2 ? 30 : ship.shape === 1 ? 19 : 25,
      [x, y, z] = mounts(key, lv, w);
    return [x, y * TR.TUNING.craft.height, z];
  };
  Object.assign(TR, { mesh, smooth, enemyMesh, partPoint });
})();
