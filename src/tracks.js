/* Authored courses use explicit segment lengths, curve and feature placement.
   Lanes are normalized [-1,1]; positive is right. */
(() => {
  const { PI, TAU, R, RS, clamp, lerp, rng, TUNING } = TR;
  // The push toward the outside wall from a bend of the given strength
  // (-1..1), in rad/s^2. It grows with speed and is capped so that by itself
  // it holds a craft just short of vertical. Shared by the game and by the
  // natural line, so the two always agree.
  TR.bendPush = (bend, speedRatio) => {
    const q = TUNING.tunnel;
    return (
      Math.sign(bend) *
      Math.min(
        Math.abs(bend) * q.bendForce * Math.pow(speedRatio, q.bendSpeedPower),
        q.floorPull * Math.sin(q.naturalMaxAngle),
      )
    );
  };
  // The wall angles (rad from the floor, [lowest, highest]) a craft at cruise
  // can hold with full steer, given the bend's push and its steering force:
  // from where full steer one way balances the push and the floor pull to
  // where full steer the other way does, or all the way round if nothing
  // stops it.
  TR.holdable = (push, steer) => {
    const q = TUNING.tunnel;
    const grip = (theta) => {
      const above = Math.abs(theta) - PI / 2;
      return above > 0
        ? lerp(
            1,
            Math.min(1, q.ceilingGrip),
            TR.smooth(above / q.ceilingGripSpan),
          )
        : 1;
    };
    const natural = Math.asin(clamp(push / q.floorPull, -1, 1));
    const limit = (dir) => {
      let theta = natural;
      for (;;) {
        const next = theta + dir * 0.002;
        if (Math.abs(next) >= PI) return dir * PI;
        const torque =
          dir * steer * grip(next) + push - q.floorPull * Math.sin(next);
        if (dir * torque <= 0) return theta;
        theta = next;
      }
    };
    return [limit(-1), limit(1)];
  };
  // Half a vehicle's width, from its mesh.
  const widths = new Map();
  TR.halfWidthOf = (ship) => {
    if (!widths.has(ship))
      widths.set(
        ship,
        Math.max(
          ...TR.mesh(ship, TR.freshUp(), null, 0, false).flatMap((f) =>
            f.p.map((v) => Math.abs(v[0])),
          ),
        ),
      );
    return widths.get(ship);
  };
  // Gate geometry, the one place it is worked out. For a gate object on a
  // track: where its opening is and how wide. In a tunnel `centre` and
  // `half` are angles from the floor (rad); on the road they are sideways
  // positions in units, with the road's half-width at the gate.
  TR.gateOpening = (track, o) => {
    if (o.env === "tube")
      return {
        tube: true,
        centre: TR.angle(o.a, PI / 2),
        half: o.gapAngle,
        rs: track.rs ? track.rs(o.z) : RS,
      };
    const w = track.roadProfile(o.z).w;
    return {
      tube: false,
      centre: o.lane * (w - 16),
      half: o.gap * (w - 16),
      roadHalf: w,
    };
  };
  // How far from the opening's centre a craft's centre may be and still
  // pass: the opening less the craft's half-width, which is forgiven by
  // radius.gateForgiveness. Same units as the opening.
  TR.gateRoom = (opening, halfWidth) => {
    const body = Math.max(0, halfWidth - TUNING.radius.gateForgiveness);
    return Math.max(
      0,
      opening.half - (opening.tube ? body / (opening.rs ?? RS) : body),
    );
  };
  // Does a craft with its centre at `at` (angle from the floor, or sideways
  // position) pass through?
  TR.gatePasses = (opening, at, halfWidth) =>
    Math.abs(
      opening.tube ? TR.angle(at, opening.centre) : at - opening.centre,
    ) <= TR.gateRoom(opening, halfWidth);
  // Steering force in a tunnel at cruise for a handling stat.
  TR.tunnelSteer = (handling) =>
    TUNING.tunnel.steerForce * Math.pow(handling, TUNING.tunnel.handlingPower);
  const F = (l, b = 0, h = 0, w = 145) => ({ type: "flat", l, b, h, w });
  const T = (l, b = 0, h = 0) => ({ type: "tube", l, b, h, w: 145 });
  const A = (z, lane = 0, n = 7, drift = 0) => ["stars", z, lane, n, drift];
  const B = (z, lane = 0) => ["boost", z, lane];
  // Drones; `hold` keeps them in their lane (a set piece's lines).
  const D = (z, lane = 0, n = 1, hold = false) => ["drone", z, lane, n, hold];
  const O = (z, lane = 0, kind = "block") => [kind, z, lane];
  const G = (z, lane = 0) => ["gate", z, lane];
  const Q = (z, lane = 0) => ["shock", z, lane];
  // A set piece's name, called out at the top of the screen before it.
  const C = (z, text) => ["callout", z, text];
  // Campaign courses, written in full as parts (see makeRoutes): shared
  // stretches and forks. Lengths in u; turns and climbs in degrees.
  //   road / tube (l, turn, climb, more): a stretch that turns its heading by
  //     `turn` (+ right) and changes its climb by `climb` (+ up), both eased
  //     over its length.
  //   hill / dip: a crest (up, over, down) or a hollow, back to level.
  //   S: out to one side and back onto the same line.
  const DEG = PI / 180;
  const road = (l, turn = 0, climb = 0, more = {}) => ({
    type: "flat",
    l,
    w: 145,
    turn: turn * DEG,
    rise: -climb * DEG,
    ...more,
  });
  const tube = (l, turn = 0, climb = 0, more = {}) => ({
    type: "tube",
    l,
    w: 145,
    turn: turn * DEG,
    rise: -climb * DEG,
    ...more,
  });
  // A narrow stretch of tunnel (TUNING.tunnel.narrow).
  const narrow = (l, turn = 0, climb = 0, more = {}) =>
    tube(l, turn, climb, { narrow: true, ...more });
  const hill = (make, l, deg, more) => [
    make(l / 4, 0, deg, more),
    make(l / 2, 0, -2 * deg, more),
    make(l / 4, 0, deg, more),
  ];
  const dip = (make, l, deg, more) => hill(make, l, -deg, more);
  const S = (make, l, deg, more) => [
    make(l / 4, deg, 0, more),
    make(l / 2, -2 * deg, 0, more),
    make(l / 4, deg, 0, more),
  ];
  // A long climb (or, with a negative angle, a descent) that ends higher
  // (lower) than it began: it steepens to `deg` and levels out again.
  const climb = (make, l, deg, turn = 0, more) => [
    make(l / 2, turn / 2, deg, more),
    make(l / 2, turn / 2, -deg, more),
  ];
  // A corkscrew: a full turn of tunnel, climbing as it goes, so it passes
  // over where it began.
  const corkscrew = (l, turn, climb) => [
    tube(l / 2, turn / 2, climb),
    tube(l / 2, turn / 2, -climb),
  ];
  // A flyover: a 270 degree turn on a bridge, climbing as it goes, that
  // crosses back over the road leading into it.
  const flyover = (l, turn) => [
    road(l / 2, turn / 2, 9, { bridge: true }),
    road(l / 2, turn / 2, -9, { bridge: true }),
    road(2400, 0, 0, { bridge: true }),
    road(2600, 0, -9, { bridge: true }),
    road(2600, 0, 9),
  ];
  const courses = [
    {
      name: "TRAINING RUN",
      rows: true, // the tutorial course keeps its star rows
      hint: "FOLLOW THE STARS. HIT THE BOOST PLATES.",
      theme: 0,
      target: 61,
      parts: [
        {
          segs: [
            road(2600, 18),
            tube(4000, -63),
            road(2600, 45),
            tube(4200, 90),
            road(2400, -36),
          ],
          events: [
            A(500, 0, 8),
            B(1550, 0),
            D(2150, 0.55),
            A(2900, 0, 7, 0.55),
            B(4050, 0.55),
            A(4700, 0.55, 8, -0.55),
            O(5700, -0.85),
            A(6780, 0, 6),
            D(8900, 0.7),
            A(9500, 0, 8, -0.5),
            B(10700, -0.5),
            O(11500, 0.65),
            A(12000, -0.4, 7, 0.4),
            Q(13700, 0),
            A(14300, 0, 7),
          ],
        },
        {
          fork: {
            safe: "left",
            left: {
              sign: "STARS",
              segs: S(road, 6000, -45),
              events: [A(300, 0, 8, -0.4), A(2400, 0, 8, 0.4), A(4400, 0, 7)],
            },
            right: {
              sign: "BOOST",
              segs: S(road, 6000, 45),
              events: [B(500, 0), B(1800, 0.3), B(3200, -0.3), B(4600, 0)],
            },
          },
        },
        {
          // Set piece: the boost ladder, pad after pad over the hill.
          segs: [...hill(road, 4800, 10), road(1600)],
          events: [
            C(300, "BOOST LADDER"),
            B(400, 0),
            A(600, 0, 6),
            B(1300, 0),
            B(2200, 0),
            A(2600, 0, 8),
            B(3100, 0),
            B(4000, 0),
          ],
        },
        {
          segs: [
            tube(4500, -108),
            road(2600, 54),
            tube(4000, 81),
            ...climb(road, 3000, 6, -27),
            tube(4200, -72),
            road(2600, 36),
            tube(4000, 63),
            road(2400),
          ],
          events: [
            A(400, 0, 8),
            B(1600, 0.5),
            D(2600, -0.5),
            A(3300, -0.5, 8, 0.5),
            O(5200, 0.6),
            A(5800, 0, 8, -0.4),
            B(7300, -0.4),
            A(8600, 0, 8, 0.5),
            O(10000, -0.6),
            A(11300, 0, 8),
            Q(12500, 0),
            A(13800, 0, 7, -0.4),
            B(15400, -0.4),
            D(16400, 0.5),
            A(17700, 0, 8, 0.4),
            O(19500, 0.6),
            A(20300, 0, 8),
            B(22200, 0),
            A(23600, 0, 7),
            A(25400, 0, 6),
          ],
        },
        {
          segs: [road(2400, -40), tube(4200, 70), road(2600, -45), road(1600)],
          events: [A(400, 0, 8, -0.4), B(1800, -0.4), A(3200, 0, 8, 0.5), O(5200, -0.6), A(7000, 0, 8), A(9200, 0, 6)],
        }
      ],
    },
    {
      name: "BOOST BOULEVARD",
      hint: "CHAIN BOOSTS. THE FLYOVER CROSSES BACK OVER THE ROAD.",
      theme: 1,
      target: 24,
      parts: [
        {
          segs: [
            road(2200, -10),
            tube(5100, 60),
            road(3300, -35),
            tube(5100, -55),
            road(3200),
          ],
          events: [
            A(450, 0, 6, 0.3),
            B(1400, 0.3),
            A(2450, 0.15, 8, 0.45),
            G(3300, 0.3),
            B(3650, 0.6),
            B(4800, 0.6),
            O(5400, -0.4, "armored"),
            A(5850, 0.55, 9, -0.55),
            D(7800, -0.45, 2),
            B(8800, 0.25),
            D(11400, 0.3, 2),
            A(10900, 0, 8, -0.55),
            B(12200, -0.55),
            G(13200, -0.55),
            A(13900, -0.55, 8, 0.55),
            B(16000, 0),
          ],
        },
        {
          // Set piece: a chain of pads all the way round the flyover.
          segs: flyover(5600, 270),
          events: [
            C(200, "FLYOVER"),
            B(300, 0),
            A(900, 0, 8, 0.4),
            B(1200, 0.2),
            B(2100, 0.4),
            B(3000, 0.2),
            A(3600, 0.3, 8, -0.3),
            B(3900, 0),
            B(4800, 0),
            D(7000, 0.4, 2),
            B(9000, 0),
            A(10400, 0, 8),
          ],
        },
        {
          fork: {
            safe: "right",
            left: {
              sign: "TUNNEL",
              segs: [road(1200), tube(4800), road(1200)],
              events: [G(2300, 0.4), O(3300, -0.5, "armored")],
            },
            right: {
              sign: "BOOST",
              segs: S(road, 6000, 45),
              events: [B(600, 0), B(1900, -0.3), B(3200, 0.3), B(4500, 0)],
            },
          },
        },
        {
          segs: [
            ...climb(tube, 5100, -11, -70),
            road(2600, 20),
            tube(4000, 50),
            road(2600, 25),
            tube(5000, -45),
            road(3000, 30),
            ...climb(tube, 4500, 11, 50),
            road(2400),
          ],
          events: [
            A(500, 0, 8, 0.5),
            D(1100, -0.4, 2),
            B(1700, 0.5),
            Q(5500, 0.3),
            G(2800, 0.5),
            A(3400, 0.5, 8, -0.6),
            D(6200, -0.3, 2),
            B(7600, 0),
            A(8600, 0, 8, 0.6),
            B(10000, 0.6),
            G(11000, 0.6),
            A(12400, 0, 7),
            B(14300, 0),
            O(15600, 0.5, "armored"),
            A(16800, 0, 8, -0.5),
            B(18900, -0.5),
            G(20200, -0.5),
            A(21000, -0.5, 8, 0.5),
            B(23000, 0),
            A(24200, 0, 7),
          ],
        },
      ],
    },
    {
      name: "IRON WORKS",
      hint: "TUNNELS DIVE UNDERGROUND. ARMOR RESISTS LASERS.",
      theme: 2,
      target: 25,
      parts: [
        {
          segs: [
            road(2800, 36),
            tube(1500, 0, -11),
            narrow(3000, -108, 22),
            tube(1500, 0, -11),
            road(3500, 72, 0, { w: 115 }),
            tube(5100, 99),
            road(2400, -36),
          ],
          events: [
            A(400, -0.2, 8),
            D(1600, -0.2, 2),
            Q(2400, 0),
            A(3100, 0, 8, -0.6),
            G(4200, 0.15),
            A(4800, 0.15, 8, 0.4),
            B(6200, 0.5),
            O(7200, -0.5, "armored"),
            D(9400, 0.15, 3),
            A(10500, 0, 8, 0.5),
            G(13500, 0.5),
            D(14500, 0.5, 2),
            B(15200, 0.3),
            A(15600, 0.3, 8, -0.3),
            A(17600, 0, 8),
          ],
        },
        {
          fork: {
            safe: "left",
            left: {
              sign: "TRUCKS",
              segs: S(road, 6000, -45, { w: 150 }),
              events: [O(1200, 0.5, "armored"), O(3400, -0.5, "armored"), B(5000, 0)],
            },
            right: {
              sign: "GATES",
              segs: [road(1200), tube(3600), road(1200)],
              events: [G(1800, 0.4), G(2500, -0.4)],
            },
          },
        },
        {
          // Set piece: a convoy of armoured trucks down through the dip.
          segs: [
            ...dip(road, 6000, 10),
            road(1200),
            // A construction zone: one clear lane across the torn-up road.
            road(3200, 0, 0, { works: [-0.55, 0.55] }),
            road(900),
          ],
          events: [
            C(300, "CONVOY"),
            O(1600, -0.6, "armored"),
            O(2300, 0.6, "armored"),
            A(2500, 0, 8),
            O(3000, -0.6, "armored"),
            B(5200, 0),
          ],
        },
        {
          segs: [
            tube(5000, -81),
            road(3000, 54),
            tube(1500, 0, 11),
            tube(3000, 108, -22),
            tube(1500, 0, 11),
            road(2600, -45),
            tube(1500, 0, -11),
            tube(3000, -99, 22),
            tube(1500, 0, -11),
            road(2400),
          ],
          events: [
            A(400, 0, 8, -0.5),
            O(1800, 0.6, "armored"),
            G(3000, -0.5),
            A(3500, -0.5, 8, 0.5),
            B(5600, 0.4),
            D(6200, 0.15, 3),
            A(8400, 0, 8, 0.5),
            G(9600, 0.5),
            B(10600, 0.2),
            O(11800, -0.4, "armored"),
            A(13200, 0, 8, -0.4),
            B(14600, -0.3),
            G(16000, -0.4),
            A(16800, -0.4, 8, 0.4),
            D(18300, 0.4, 2),
            A(21000, 0, 8),
          ],
        },
        {
          segs: [...climb(road, 2600, 10, 50), ...climb(tube, 4400, -12, -80), road(2400, 35)],
          events: [A(400, 0, 8, 0.4), O(2000, -0.5, "armored"), G(4000, 0.4), A(4600, 0.4, 8, -0.4), B(7600, 0)],
        }
      ],
    },
    {
      name: "NIGHT CIRCUIT",
      hint: "THE CORKSCREW CLIMBS OVER ITSELF. STAY ON THE LINE.",
      theme: 3,
      target: 30,
      parts: [
        {
          segs: [
            road(1900, 10),
            tube(5900, 75),
            road(2700, -40),
            tube(6200, -70),
            road(2400, 20),
          ],
          events: [
            A(450, 0, 8),
            A(2250, 0, 9, 0.75),
            B(3500, 0.75),
            G(4350, 0.75),
            A(4800, 0.75, 10, -1.35),
            O(6100, 0.75, "armored"),
            B(6800, -0.6),
            D(8400, 0.25, 2),
            A(10800, 0, 9, -0.65),
            B(12150, -0.65),
            G(13200, -0.65),
            A(13900, -0.65, 10, 1.25),
            D(15150, 0.6, 2),
            B(16100, 0.6),
            A(17300, 0, 9),
          ],
        },
        {
          fork: {
            safe: "right",
            left: {
              sign: "SHORT",
              segs: [road(1000), tube(4000), road(1000)],
              events: [G(1800, 0.4), O(2800, -0.4, "armored")],
            },
            right: {
              sign: "WIDE",
              segs: S(road, 6000, 45),
              events: [B(700, 0), B(2200, 0.3), B(3800, -0.3)],
            },
          },
        },
        {
          segs: [road(1500), ...corkscrew(9000, 360, 8), road(2000)],
          events: [B(800, 0), Q(1250, 0.4), A(2000, 0, 8, 0.6), D(5200, 0.5, 2), A(7600, 0, 8)],
        },
        {
          // Set piece: a slalom of gates on alternate sides of the tunnel.
          segs: [tube(5000, -60), road(2500, 30), tube(5000, 55), road(2400)],
          events: [
            C(0, "GATE SLALOM"),
            A(400, 0, 8, -0.5),
            G(1100, -0.5),
            G(1900, 0.5),
            G(2700, -0.5),
            A(3300, -0.5, 10, 1.2),
            D(6000, 0.3, 2),
            A(7800, 0, 9, 0.6),
            B(9000, 0.6),
            G(10200, 0.6),
            A(10900, 0.6, 9, -1.2),
          ],
        },
        {
          fork: {
            safe: "left",
            left: {
              sign: "BOOST",
              segs: S(road, 6000, -45),
              events: [B(600, 0), B(1900, -0.3), B(3200, 0.3), B(4500, 0)],
            },
            right: {
              sign: "GATES",
              segs: [road(1000), tube(4000), road(1000)],
              events: [G(1700, -0.4), G(2500, 0.4)],
            },
          },
        },
        {
          segs: [road(2400, -20), ...climb(tube, 4500, -12, -50), road(2400)],
          events: [A(400, 0, 8), B(1800, 0), D(3600, 0.4, 2), A(5500, 0, 8)],
        },
      ],
    },
    {
      name: "CANYON FLIGHT",
      hint: "OVER THE RIDGE OR THROUGH IT. THE ROAD DROPS AWAY.",
      theme: 4,
      target: 26,
      parts: [
        {
          segs: [
            ...climb(road, 3800, 12, 54, { w: 150 }),
            ...hill(road, 6000, 16, { w: 150 }),
            tube(3800, -81),
            ...dip(road, 5200, 16, { w: 120 }),
            road(2000, 36),
          ],
          events: [
            A(400, 0, 8, 0.4),
            B(1550, 0.4),
            A(4100, 0, 8, -0.55),
            D(6200, -0.3, 2),
            A(7600, 0, 8, 0.3),
            G(11000, -0.55),
            D(11600, -0.55, 2),
            B(12800, -0.55),
            A(14200, -0.35, 7, 0.7),
            A(18400, 0, 8),
          ],
        },
        {
          fork: {
            safe: "left",
            left: {
              sign: "HIGH",
              segs: [
                road(1500, -27, 8, { w: 150 }),
                road(3000, 54, -16, { w: 150 }),
                road(1500, -27, 8, { w: 150 }),
              ],
              events: [B(500, 0), A(2400, 0, 8), B(4400, 0)],
            },
            right: {
              sign: "LOW",
              segs: [road(1500, 27), tube(3000, -54), road(1500, 27)],
              events: [G(2300, 0.3)],
            },
          },
        },
        {
          segs: [
            road(3200, -54),
            ...hill(road, 6000, 14),
            ...climb(tube, 4500, -13, 108),
            ...dip(road, 5000, 14),
            road(2400, -45),
            ...hill(road, 5000, 18),
            road(2600),
          ],
          events: [
            A(400, 0, 9, 0.65),
            B(1600, 0.65),
            G(3600, 0.3),
            A(5200, 0, 8),
            D(6600, 0.1, 3),
            A(10200, 0, 8, -0.4),
            O(11500, 0.4, "armored"),
            B(13700, 0),
            A(16800, 0, 8, 0.4),
            B(20000, 0.3),
            Q(20700, -0.3),
            // Set piece: the ridge run, between two lines of drones over the
            // highest crest, with a pad at the top to fly down the far side.
            C(21300, "RIDGE RUN"),
            D(22400, 0.65, 3, true),
            D(22400, -0.65, 3, true),
            A(22500, 0, 8),
            B(23500, 0.35),
            A(26800, 0, 8),
          ],
        },
        {
          segs: [...hill(road, 5200, 16), ...climb(tube, 4200, 12, 70), road(3600, -30)],
          events: [B(600, 0), A(2200, 0, 8), G(6600, -0.4), A(7400, -0.4, 8, 0.4), A(10600, 0, 8)],
        }
      ],
    },
    {
      name: "ULTIMATE CIRCUIT",
      hint: "EVERYTHING AT ONCE. MAKE EVERY SECOND COUNT.",
      theme: 5,
      target: 36,
      parts: [
        {
          segs: [
            road(2600, 35),
            ...climb(tube, 5800, 11, 70),
            road(3200, -50),
            tube(1500, 0, -11),
            narrow(3400, -75, 22),
            tube(1500, 0, -11),
            road(3200),
          ],
          events: [
            A(400, 0, 8, 0.35),
            B(1500, 0.35),
            D(2050, -0.4, 2),
            A(2900, 0, 10, 0.7),
            B(4150, 0.7),
            G(5100, 0.7),
            A(5550, 0.7, 11, -1.35),
            O(7000, 0.7, "armored"),
            B(7550, -0.65),
            D(10400, 0.6, 3),
            A(11900, 0, 9, -0.65),
            G(13100, -0.65),
            B(13900, -0.65),
            A(15000, -0.65, 10, 1.3),
            B(19000, 0),
          ],
        },
        {
          segs: flyover(5600, -270),
          events: [B(300, 0), A(1200, 0, 8, -0.4), D(3000, -0.3, 2), B(6000, 0), A(8000, 0, 8)],
        },
        {
          fork: {
            safe: "right",
            left: {
              sign: "SHORT",
              segs: [road(1000), tube(4000), road(1000)],
              events: [G(1700, 0.4), O(2700, -0.4, "armored")],
            },
            right: {
              sign: "BOOST",
              segs: S(road, 6000, 45),
              events: [B(600, 0), B(1900, -0.3), B(3200, 0.3), B(4500, 0)],
            },
          },
        },
        {
          segs: [
            road(600),
            // A construction zone before the corkscrew.
            road(2800, 0, 0, { works: [0.5, -0.45] }),
            road(600),
            ...corkscrew(9000, -360, 8),
            road(2400),
          ],
          events: [B(3600, 0), A(4500, 0, 8, -0.6), D(8000, -0.4, 2), A(10700, 0, 8)],
        },
        {
          fork: {
            safe: "left",
            left: {
              sign: "HIGH",
              segs: [
                road(1500, -15, 14),
                road(3000, 30, -28),
                road(1500, -15, 14),
              ],
              events: [B(500, 0), A(2400, 0, 8), B(4400, 0)],
            },
            right: {
              sign: "LOW",
              segs: [road(1500, 15), tube(3000, -30), road(1500, 15)],
              events: [G(2300, -0.3)],
            },
          },
        },
        {
          segs: [
            tube(4300, 55),
            ...hill(road, 5000, 14),
            ...climb(tube, 4500, -12, -50),
            road(2200, -20),
          ],
          events: [
            A(400, 0, 8, -0.6),
            B(1800, -0.6),
            G(2900, -0.6),
            A(3600, -0.6, 9, 0.6),
            O(5600, 0.4, "armored"),
            Q(6400, 0),
            A(7400, 0, 8),
            // Set piece: the gauntlet, everything at once in the last tunnel.
            C(9000, "GAUNTLET"),
            G(10000, -0.4),
            D(10600, -0.3, 2),
            O(11200, 0.5, "armored"),
            G(12100, -0.3),
            A(12400, -0.3, 9, 0.5),
            A(14000, 0, 6),
          ],
        },
      ],
    },
  ];
  // Challenge stages: a fixed clock, and when it runs out the stage ends as
  // a finish, never a failure. Too long to reach the end in the time; the
  // score is what is shot and collected on the way. Their events repeat
  // a pattern every `every` u.
  const pattern = (from, to, every, make) => {
    const out = [];
    for (let z = from, n = 0; z < to; z += every, n++) out.push(...make(z, n));
    return out;
  };
  const challenges = [
    {
      name: "SHOOTING GALLERY",
      hint: "CHALLENGE STAGE. IT ENDS WHEN THE CLOCK RUNS OUT. SHOOT ALL YOU CAN.",
      theme: 1,
      time: 30,
      parts: [
        {
          segs: [
            road(2600),
            tube(6000, 60),
            road(5000, -40),
            tube(6000, -70),
            road(5000, 30),
            tube(6000, 50),
            road(5000, -30),
            tube(6000, -40),
            road(5000, 35),
            tube(6000, 60),
            road(5000, -30),
            tube(6000, 40),
            road(3000),
          ],
          events: pattern(900, 69000, 1500, (z, n) => [
            D(z, n % 2 ? 0.5 : -0.5, 2),
            D(z + 500, 0, 1),
            ...(n % 3 === 2 ? [O(z + 1000, n % 2 ? -0.5 : 0.5)] : []),
            ...(n % 4 === 0 ? [A(z + 700, 0, 6)] : []),
            ...(n % 5 === 4 ? [B(z + 1100, 0)] : []),
          ]),
        },
      ],
    },
    {
      name: "HYPERSPEED RUN",
      hint: "FINAL CHALLENGE. IT ENDS WHEN THE CLOCK RUNS OUT. CHAIN THE PADS.",
      theme: 5,
      time: 35,
      parts: [
        {
          segs: [
            road(2600),
            ...hill(road, 6000, 12),
            tube(7000, 80),
            road(5000, -45),
            ...climb(tube, 7000, 11, -60),
            road(6000, 40),
            ...dip(road, 6000, 12),
            tube(7000, -70),
            road(6000, 30),
            tube(7000, 60),
            road(6000, -35),
            tube(7000, -50),
            road(4000),
          ],
          events: pattern(800, 80000, 1600, (z, n) => [
            B(z, n % 2 ? 0.3 : -0.3),
            A(z + 300, n % 2 ? 0.3 : -0.3, 6, n % 2 ? -0.6 : 0.6),
            ...(n % 2 ? [D(z + 1000, n % 4 === 1 ? 0.5 : -0.5, 2)] : []),
            ...(n % 6 === 5 ? [O(z + 1200, n % 4 === 1 ? -0.5 : 0.5, "armored")] : []),
          ]),
        },
      ],
    },
  ];
  // A challenge stage's track, for vehicle `ship`.
  function makeChallenge(k, ship = 0) {
    const def = challenges[k],
      track = makeRoutes(def, 90 + k, false, 1989, ship);
    track.challenge = k;
    track.time = def.time;
    // The star target counts only the stars within cruise reach of the
    // clock: the end of the stage is never reached.
    const reach = TR.SHIPS[ship].speed * def.time;
    track.target = Math.round(
      TUNING.track.starTargetShare *
        track.objects.filter((o) => o.kind === "star" && o.z < reach).length,
    );
    track.goldStars = track.target;
    return track;
  }
  // The campaign: six courses and two challenge stages, in this order.
  const CAMPAIGN = [
    { course: 0 },
    { course: 1 },
    { course: 2 },
    { challenge: 0 },
    { course: 3 },
    { course: 4 },
    { course: 5 },
    { challenge: 1 },
  ];
  // Endless sectors repeat their authored block, mirrored leg by leg.
  function extend(def, plan, scale = 1) {
    let z = 0;
    const segs = [],
      events = [];
    for (let leg = 0; leg < plan.length; leg++) {
      const sign = plan[leg];
      for (const s of def.segs)
        segs.push({
          ...s,
          l: Math.round(s.l * scale),
          b: (s.b ?? 0) * sign,
          h: (s.h ?? 0) * (leg % 2 ? -1 : 1),
          ...(s.turn === undefined ? {} : { turn: s.turn * sign }),
          ...(s.rise === undefined ? {} : { rise: s.rise * (leg % 2 ? -1 : 1) }),
        });
      let boostIndex = 0;
      for (const e of def.events) {
        const [kind, at, lane, n, drift] = e;
        if (kind === "boost" && leg > 0 && (boostIndex++ + leg) % 3 === 0)
          continue;
        events.push([
          kind,
          Math.round(at * scale) + z,
          lane * sign,
          n,
          drift === undefined ? undefined : drift * sign,
        ]);
      }
      z += def.segs.reduce((a, b) => a + Math.round(b.l * scale), 0);
    }
    return {
      ...def,
      segs,
      events,
      target: Math.round(def.target * plan.length * 0.85),
    };
  }
  // The slack a track's time limit allows over the scripted player's time.
  TR.slackFor = (index, endless) => {
    const L = TUNING.limits,
      E = L.endlessSlack;
    return endless
      ? Math.max(E.floor, E.first - E.step * index)
      : L.campaignSlack[index];
  };
  // The limit for a vehicle, in whole seconds: its own scripted finishing
  // time plus the slack share of the Vector's scripted time. Every vehicle
  // so gets the same number of spare seconds on a track.
  TR.limitFrom = (seconds, index, endless, vectorSeconds = seconds) =>
    Math.ceil(seconds + vectorSeconds * TR.slackFor(index, endless) - 1e-9);
  // Time limits in seconds: each vehicle's own scripted finishing time plus
  // the same spare seconds for all (the slack share of the Vector's time).
  // One row per vehicle, in SHIPS order.
  // BEGIN LIMITS (written by `node tools/limits.mjs --write`; do not edit by hand)
  const LIMITS = {
    campaign: [
      [59, 57, 64, 55, 58, 64],
      [50, 48, 53, 46, 47, 50],
      [70, 65, 75, 64, 69, 73],
    ],
    endless: [
      [57, 63, 52, 53, 58, 58, 59, 58, 57, 58, 55, 55],
      [47, 51, 43, 44, 48, 49, 48, 48, 47, 47, 45, 45],
      [68, 74, 62, 63, 69, 69, 69, 69, 67, 68, 65, 65],
    ],
    pace: [0.723, 0.594, 0.853],
  };
  // END LIMITS
  // Endless sectors past the end of the table, or built from another seed,
  // get `pace` seconds per 1000 units of track (at the floor slack).
  const timeLimit = (index, endless, seed, len, ship) =>
    (endless
      ? seed === 1989
        ? LIMITS.endless[ship]?.[index]
        : undefined
      : LIMITS.campaign[ship]?.[index]) ??
    Math.ceil((len / 1000) * LIMITS.pace[ship]);
  function makeTrack(index, endless = false, seed = 1989, ship = 0) {
    let def = courses[index];
    if (endless) {
      const random = rng(seed + index * 3127),
        difficulty = Math.min(index, 9);
      const segs = [F(2200, 0.3)],
        events = [A(400, 0, 7), B(1450, 0)];
      let z = 2200;
      for (let i = 0; i < 4 + Math.min(3, difficulty); i++) {
        const tube = i % 2 === 0,
          l = 4200 + Math.floor(random() * 1600),
          bend = (0.55 + random() * 0.7) * (i % 2 ? 1 : -1),
          lane = (random() > 0.5 ? 1 : -1) * (0.3 + random() * 0.35);
        // From the fourth sector on, the middle of the second tunnel is
        // narrow, with drones in it in place of a gate.
        const narrowed = tube && i === 2 && difficulty >= 3;
        if (narrowed)
          segs.push(
            T(l * 0.3, bend * 0.3, 0.06),
            { ...T(l * 0.45, bend * 0.45, 0.09), narrow: true },
            T(l * 0.25, bend * 0.25, 0.05),
          );
        else segs.push(tube ? T(l, bend, 0.2) : F(l, bend, -0.15, 130));
        events.push(
          A(z + 300, 0, 8, lane),
          B(z + 1500, lane),
          difficulty > 1 && !narrowed ? G(z + 2350, lane) : D(z + 2350, lane, 2),
          A(z + 2800, lane, 8, -lane),
        );
        if (tube) events.push(O(z + l - 450, 0.7, "armored"));
        // A shockwave pickup on the first road stretch.
        if (i === 1) events.push(Q(z + 3900, 0));
        z += l;
      }
      segs.push(F(1900));
      events.push(A(z + 350, 0, 8));
      def = {
        name: "ENDLESS SECTOR " + (index + 1),
        hint: "BEAT THE CLOCK. SURVIVE THE NEXT SECTOR.",
        theme: index % 6,
        target: 22 + difficulty * 3,
        segs,
        events,
      };
    }
    if (def.parts) return makeRoutes(def, index, endless, seed, ship);
    {
      const len = def.segs.reduce((a, b) => a + b.l, 0),
        n = Math.ceil(65000 / len);
      def = extend(
        def,
        Array.from({ length: n }, (_, i) => (i % 2 ? -1 : 1)),
        Math.min(1, 82000 / (n * len)),
      );
    }
    return build(def, index, endless, seed, ship);
  }
  // Where a run of segments ends up, from a start heading straight ahead:
  // [right, down, ahead, heading, pitch], integrated as the track is.
  const reach = (list) => {
    let x = 0,
      y = 0,
      z = 0,
      heading = 0,
      pitch = 0;
    for (const s of list) {
      const turn = s.turn ?? (s.b ?? 0) * 0.34,
        rise = s.rise ?? (s.h ?? 0) * 0.25;
      for (let at = 4; at < s.l; at += 8) {
        const t = at / s.l,
          ease = 3 * t * t - 2 * t * t * t,
          h = heading + turn * ease,
          p = pitch + rise * ease;
        x += Math.sin(h) * Math.cos(p) * 8;
        y += Math.sin(p) * 8;
        z += Math.cos(h) * Math.cos(p) * 8;
      }
      heading += turn;
      pitch += rise;
    }
    return [x, y, z, heading, pitch];
  };
  // A course written in parts: shared stretches ({segs, events}) and forks
  // ({fork: {left, right, safe}}, each branch a {segs, events}). The two
  // branches of a fork start together and must rejoin: the same turn and
  // climb overall, and the same place sideways and in height. If one reaches
  // less far ahead, it is lengthened by a straight to meet the other. Event
  // positions are from the start of their part.
  // One route is built for every combination of choices; each knows the
  // others, its forks and the branches it did not take (`alternates`).
  const REJOIN = 12; // u: how far apart two branches may end, sideways or in height
  function makeRoutes(def, index, endless, seed, ship) {
    const forks = def.parts.filter((p) => p.fork);
    for (const { fork } of forks) {
      if ([fork.left, fork.right].some((br) => br.segs[0].type !== "flat"))
        throw new Error(def.name + ": a fork must split on the road");
      const [a, b] = [fork.left, fork.right].map((br) => reach(br.segs));
      if (
        Math.abs(a[3] - b[3]) > 1e-9 ||
        Math.abs(a[4] - b[4]) > 1e-9 ||
        Math.abs(a[0] - b[0]) > REJOIN ||
        Math.abs(a[1] - b[1]) > REJOIN
      )
        throw new Error(def.name + ": a fork's branches do not rejoin");
      const short = a[2] < b[2] ? fork.left : fork.right,
        more = Math.abs(a[2] - b[2]);
      if (more > 1 && !short.padded) {
        const last = short.segs.at(-1);
        short.segs.push({ type: last.type, l: more, w: last.w, turn: 0, rise: 0 });
        short.padded = true;
      }
    }
    const routes = {};
    for (let bits = 0; bits < 1 << forks.length; bits++) {
      const choice = forks.map((_, k) => (bits >> k) & 1),
        segs = [],
        events = [],
        marks = [];
      let z = 0,
        k = 0;
      for (const part of def.parts) {
        let piece = part;
        if (part.fork) {
          const side = choice[k++];
          piece = side ? part.fork.right : part.fork.left;
          marks.push({ z0: z, side, safe: part.fork.safe === "right" ? 1 : 0 });
        }
        segs.push(...piece.segs.map((s) => ({ ...s })));
        for (const [kind, at, ...rest] of piece.events || [])
          events.push([kind, at + z, ...rest]);
        z += piece.segs.reduce((a, s) => a + s.l, 0);
        if (part.fork) marks.at(-1).z1 = z;
      }
      const track = build(
        { ...def, segs, events, splits: marks.map((m) => m.z0) },
        index,
        endless,
        seed,
        ship,
      );
      // A sign before each split, naming its branches.
      def.parts
        .filter((p) => p.fork)
        .forEach((p, n) =>
          track.objects.push({
            kind: "forksign",
            z: marks[n].z0 - TUNING.forkSign.lead,
            env: "flat",
            left: p.fork.left.sign || "LEFT",
            right: p.fork.right.sign || "RIGHT",
          }),
        );
      track.objects.sort((a, b) => a.z - b.z);
      track.choice = choice;
      track.forks = marks;
      routes[choice.join("")] = track;
    }
    const all = Object.values(routes);
    // One star target for every route; gold goes by the route driven.
    const target = Math.min(...all.map((t) => t.target));
    for (const track of all) {
      track.routes = routes;
      track.target = target;
      // On a course of star rows gold needs a share of this route's stars;
      // elsewhere it is the target.
      track.goldStars = def.rows ? Math.max(track.goldStars, target) : target;
      track.route = (k, side) => {
        const c = track.choice.slice();
        c[k] = side;
        return routes[c.join("")];
      };
      track.alternates = track.forks.map((f, k) => {
        const other = track.route(k, 1 - f.side);
        return { track: other, z0: f.z0, z1: other.forks[k].z1 };
      });
    }
    return routes[forks.map(() => 0).join("")];
  }
  function build(def, index, endless, seed, ship) {
    // Each segment turns the track's heading by `turn` and its pitch by
    // `rise` (both true angles, in rad), eased in and out over its length.
    // Positive heading turns right; positive pitch runs down (y is down).
    let z = 0,
      heading = 0,
      pitch = 0;
    const segs = [];
    for (const s of def.segs) {
      const turn = s.turn ?? (s.b ?? 0) * 0.34,
        rise = s.rise ?? (s.h ?? 0) * 0.25;
      segs.push({ ...s, z0: z, z1: z + s.l, heading, pitch, turn, rise });
      heading += turn;
      pitch += rise;
      z += s.l;
    }
    const len = z,
      track = {
        ...def,
        index,
        endless,
        seed,
        segs,
        len,
        theme: TR.THEMES[def.theme],
        objects: [],
      };
    track.segAt = (z) => {
      // The first segment that ends after z (binary search).
      let lo = 0,
        hi = segs.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (z < segs[mid].z1) hi = mid;
        else lo = mid + 1;
      }
      return segs[lo];
    };
    // The road's open cross-section smoothly becomes the bottom half of the
    // same 16-sided polygon used by the tunnel renderer. Adjacent rings share vertices.
    track.roadProfile = (z, s = track.segAt(z)) => {
      const i = segs.indexOf(s),
        prev = segs[i - 1],
        next = segs[i + 1],
        // A short segment blends over at most half its length at each end,
        // so its two ends never pull on each other.
        span = Math.min(TUNING.track.portalBlend, s.l / 2),
        a = TR.smooth(1 - Math.max(0, z - s.z0) / span),
        b = TR.smooth(1 - Math.max(0, s.z1 - z) / span);
      const blend = Math.max(
        prev?.type === "tube" ? a : 0,
        next?.type === "tube" ? b : 0,
      );
      let w = s.w;
      if (prev?.type === "flat") w = lerp(w, (s.w + prev.w) / 2, a);
      if (next?.type === "flat") w = lerp(w, (s.w + next.w) / 2, b);
      return { blend, baseW: w, w: lerp(w, R * Math.SQRT1_2, blend) };
    };
    track.roadCross = (z, s = track.segAt(z)) => {
      const q = track.roadProfile(z, s),
        f = q.blend,
        pts = [];
      for (let k = 0; k < 5; k++) {
        const A = PI / 4 + (k * PI) / 8;
        pts.push([
          lerp(q.baseW * (1 - k / 2), R * Math.cos(A), f),
          lerp(R, R * Math.sin(A), f),
        ]);
      }
      const rail = (sign) => [
        lerp(sign * q.baseW, sign * R * Math.cos(PI / 8), f),
        lerp(R - 21, R * Math.sin(PI / 8), f),
      ];
      return { pts, rail, f };
    };
    track.roadSurface = (z, x) => {
      const pts = track.roadCross(z).pts;
      for (let i = 0; i < 4; i++)
        if (x >= pts[i + 1][0])
          return lerp(
            pts[i + 1][1],
            pts[i][1],
            clamp((x - pts[i + 1][0]) / (pts[i][0] - pts[i + 1][0]), 0, 1),
          );
      return pts[4][1];
    };
    // The track in space. Heading and pitch at z are exact; the centre line's
    // position is integrated once, every PATH_STEP units, and interpolated.
    // path(z) gives the centre line's position {x, y, z}, the unit vectors
    // forward (f), right (r) and down (d) of the track there, its heading and
    // pitch, and `bend`: the rate of turn (rad per u), which pushes a craft
    // up the outside wall. Off either end the track runs straight on.
    const angles = (z) => {
      const s = track.segAt(z),
        t = clamp((z - s.z0) / s.l, 0, 1),
        ease = 3 * t * t - 2 * t * t * t;
      return {
        heading: s.heading + s.turn * ease,
        pitch: s.pitch + s.rise * ease,
        bend: z < s.z0 || z > s.z1 ? 0 : (s.turn * 6 * t * (1 - t)) / s.l,
      };
    };
    const forward = (h, p) => [
      Math.sin(h) * Math.cos(p),
      Math.sin(p),
      Math.cos(h) * Math.cos(p),
    ];
    const PATH_STEP = 8;
    const centre = [[0, 0, 0]];
    for (let at = 0; at < len; at += PATH_STEP) {
      const a = angles(at + PATH_STEP / 2),
        f = forward(a.heading, a.pitch),
        last = centre.at(-1);
      centre.push(last.map((v, i) => v + f[i] * PATH_STEP));
    }
    track.path = (z) => {
      const a = angles(clamp(z, 0, len)),
        f = forward(a.heading, a.pitch),
        r = [Math.cos(a.heading), 0, -Math.sin(a.heading)],
        // down = forward x right
        d = [
          f[1] * r[2] - f[2] * r[1],
          f[2] * r[0] - f[0] * r[2],
          f[0] * r[1] - f[1] * r[0],
        ];
      let pos;
      if (z <= 0) pos = f.map((v) => v * z);
      else if (z >= len) {
        const end = centre.at(-1),
          over = z - (centre.length - 1) * PATH_STEP;
        pos = end.map((v, i) => v + f[i] * over);
      } else {
        const i = Math.min(centre.length - 2, Math.floor(z / PATH_STEP)),
          u = z / PATH_STEP - i;
        pos = centre[i].map((v, k) => lerp(v, centre[i + 1][k], u));
      }
      return {
        x: pos[0],
        y: pos[1],
        z: pos[2],
        f,
        r,
        d,
        heading: a.heading,
        pitch: a.pitch,
        bend: z < 0 || z > len ? 0 : a.bend,
      };
    };
    // The centre line's position at z, without its frame: quick.
    track.centre = (z) => {
      const i = clamp(Math.floor(z / PATH_STEP), 0, centre.length - 2),
        u = clamp(z / PATH_STEP - i, 0, 1);
      return centre[i].map((v, k) => lerp(v, centre[i + 1][k], u));
    };
    // A point given in the track's own terms (z along it, x right and y
    // down of its centre line) as a position in space.
    track.at = (z, x = 0, y = 0) => {
      const q = track.path(z);
      return [
        q.x + q.r[0] * x + q.d[0] * y,
        q.y + q.r[1] * x + q.d[1] * y,
        q.z + q.r[2] * x + q.d[2] * y,
      ];
    };
    // Bend strength at z, -1..1. Positive is a right-hand bend.
    track.bendAt = (z) =>
      clamp(track.path(z).bend * TUNING.tunnel.bendScale, -1, 1);
    // The tunnel's radius at z as a share of R: under 1 in a narrow tunnel.
    // `rs(z)` is the radius the craft and everything in the tube ride at.
    {
      const N = TUNING.tunnel.narrow;
      for (const [i, s] of segs.entries())
        if (s.narrow && (segs[i - 1]?.type !== "tube" || segs[i + 1]?.type !== "tube"))
          throw new Error("a narrow tunnel must lie between tube segments");
      track.narrowAt = (z, s = track.segAt(z)) => {
        if (!s.narrow || z < s.z0 || z > s.z1) return 1;
        const i = segs.indexOf(s),
          inFrom = segs[i - 1].narrow ? N.taper : z - s.z0,
          outTo = segs[i + 1].narrow ? N.taper : s.z1 - z;
        return lerp(1, N.share, TR.smooth(Math.min(inFrom, outTo) / N.taper));
      };
      track.rs = (z) => RS * track.narrowAt(z);
    }
    // A construction zone at z: the clear lane's centre and half-width (u),
    // and its centre as a lane (share of the road's half-width less the
    // rail margin); null outside a zone.
    track.worksAt = (z, s = track.segAt(z)) => {
      if (!s.works || s.type !== "flat" || z < s.z0 || z > s.z1) return null;
      const lane = lerp(s.works[0], s.works[1], TR.smooth((z - s.z0) / s.l));
      return {
        lane,
        centre: lane * (track.roadProfile(z, s).w - 16),
        half: TUNING.works.lane,
      };
    };
    // The exit funnel: the most a craft may be from the floor (rad) at z. PI
    // (no limit) except over the last stretch of a tunnel that opens onto a
    // road, where guide walls close in to endAngle at the mouth.
    track.funnelAt = (z, s = track.segAt(z)) => {
      const F = TUNING.tunnel.exitFunnel,
        next = segs[segs.indexOf(s) + 1];
      if (s.type !== "tube" || !next || next.type !== "flat") return PI;
      const d = s.z1 - z;
      if (d >= F.length) return PI;
      return lerp(F.endAngle, PI, TR.smooth(Math.max(0, d) / F.length));
    };
    // Whether an obstacle of this kind may be put at z: gates need the whole
    // tube, so none goes in a funnel or a narrow tunnel; anything else only
    // where the walls still leave room to pass it.
    const roomFor = (kind, z) => {
      const wall = track.funnelAt(z);
      return kind === "gate"
        ? wall === PI && track.narrowAt(z) === 1
        : wall >= TUNING.tunnel.exitFunnel.passAngle;
    };
    // The natural line: the angle from the floor (rad, positive up the left
    // wall) where a craft rides with no steering. Bends push it up the outside
    // wall. Zero outside tunnels. It is found by flying each tunnel hands-off
    // at naturalSpeed with the game's own forces, entering on the floor, so
    // it is where a craft that never steers really is, lag and all.
    const NATURAL_STEP = 10;
    const naturalLines = new Map();
    const naturalLine = (seg) => {
      let line = naturalLines.get(seg);
      if (line) return line;
      const q = TUNING.tunnel,
        coast = TUNING.weight.VECTOR.tunnelCoast,
        climb = TUNING.weight.VECTOR.climbSpin,
        dt = NATURAL_STEP / TUNING.track.naturalSpeed;
      line = [0];
      let theta = 0,
        spin = 0;
      for (let z = seg.z0; z < seg.z1; z += NATURAL_STEP) {
        spin +=
          (TR.bendPush(track.bendAt(z), 1) -
            q.floorPull * Math.sin(theta) -
            spin * coast) *
          dt;
        if (spin * theta >= 0) spin = clamp(spin, -climb, climb);
        theta += spin * dt;
        const wall = track.funnelAt(z, seg);
        if (Math.abs(theta) > wall) {
          if (spin * theta > 0) spin = 0;
          theta = Math.sign(theta) * wall;
        }
        line.push(theta);
      }
      naturalLines.set(seg, line);
      return line;
    };
    track.naturalAngle = (z) => {
      const seg = track.segAt(z);
      if (seg.type !== "tube" || z < seg.z0) return 0;
      const line = naturalLine(seg),
        at = (z - seg.z0) / NATURAL_STEP,
        i = Math.min(line.length - 2, Math.floor(at));
      return lerp(line[i], line[i + 1], clamp(at - i, 0, 1));
    };
    // Tunnel objects sit on the natural line, offset by their authored lane
    // (positive lane is toward the right). Road objects use the lane directly.
    // `theta` (rad from the floor) overrides the lane-based angle in a tunnel.
    const add = (kind, z, lane, props = {}, theta) => {
      if (z >= len - 100 || z < 0) return null;
      if (HAZARDS.includes(kind) && !roomFor(kind, z)) return null;
      let seg = track.segAt(z),
        // Things to collect stay within reach, below objectMaxAngle. Obstacles
        // and gates may sit anywhere round the tube, ceiling side included.
        reach = ["star", "boost", "shock"].includes(kind)
          ? TUNING.tunnel.objectMaxAngle
          : PI,
        a =
          PI / 2 +
          clamp(
            theta ?? track.naturalAngle(z) - lane * TUNING.tunnel.laneOffset,
            -reach,
            reach,
          );
      // Inside an exit funnel everything sits within the guide walls, with
      // room to spare.
      if (seg.type === "tube") {
        const wall = track.funnelAt(z, seg) - TUNING.tunnel.exitFunnel.margin;
        a = PI / 2 + clamp(a - PI / 2, -wall, wall);
      }
      let x =
          seg.type === "tube"
            ? track.rs(z) * Math.cos(a)
            : lane * (track.roadProfile(z).w - 16),
        y =
          seg.type === "tube"
            ? track.rs(z) * Math.sin(a)
            : track.roadSurface(z, x) - (R - RS);
      const o = { kind, z, lane, a, x, y, env: seg.type, ...props };
      track.objects.push(o);
      return o;
    };
    const K = TUNING.track,
      Q = TUNING.tunnel;
    const inTube = (z) =>
      z >= 0 && z < len - 100 && track.segAt(z).type === "tube";
    const HAZARDS = ["block", "armored", "drone", "gate"];
    // Pass 1: everything except stars. Every onLineEvery-th tunnel obstacle
    // or gate goes on the natural line, where a craft that never steers will
    // meet it. Tunnel boost pads sit near the line.
    let hazards = 0,
      onLine = 0;
    const wantsLine = (z) => {
      if (!inTube(z) || onLine * K.onLineEvery >= ++hazards) return false;
      onLine++;
      return true;
    };
    // Each vehicle's half-width and tunnel steering, for fitting gates.
    const craft = TR.SHIPS.map((s) => ({
      half: TR.halfWidthOf(s),
      steer: TR.tunnelSteer(s.handling),
    }));
    // The angle either side of a tunnel gate's centre that a craft of this
    // half-width can pass at.
    const gateWay = (half) =>
      TR.gateRoom({ tube: true, half: Q.gateGapAngle }, half);
    // The narrowest way through a tunnel gate centred at `centre`, over all
    // vehicles: the part of each one's way through that it can also hold
    // with full steer at z.
    const gateWindow = (z, centre) =>
      Math.min(
        ...craft.map((c) => {
          const [low, high] = TR.holdable(
              TR.bendPush(track.bendAt(z), 1),
              c.steer,
            ),
            way = gateWay(c.half);
          return Math.min(centre + way, high) - Math.max(centre - way, low);
        }),
      );
    track.gateWindow = gateWindow;
    // The opening of a gate whose barrier is on the natural line at z: to
    // one side of it, toward the floor where the line runs high, with the
    // narrowest vehicle's way through still clear of the line. Undefined if
    // no side leaves every vehicle room.
    const lineGateAt = (z) => {
      const natural = track.naturalAngle(z),
        away = gateWay(Math.min(...craft.map((c) => c.half))) + K.gateOffLine,
        first =
          Math.abs(natural) > 0.5
            ? -Math.sign(natural)
            : hazards % 4 < 2
              ? 1
              : -1;
      return [first, -first]
        .map((side) => natural + side * away)
        .find((centre) => gateWindow(z, centre) >= K.gateMinWindow);
    };
    for (const [kind, z, lane, n = 1, hold = false] of def.events) {
      if (kind === "stars") continue;
      if (kind === "callout") {
        track.objects.push({ kind, z, text: lane, env: track.segAt(z).type });
        continue;
      }
      // None where an exit funnel leaves no room, and none counted toward
      // the line.
      if (
        HAZARDS.includes(kind) &&
        Array.from({ length: n }, (_, i) => z + i * K.droneSpacing).some(
          (at) => !roomFor(kind, at),
        )
      )
        continue;
      if (kind === "drone") {
        const zs = Array.from({ length: n }, (_, i) => z + i * K.droneSpacing);
        const line = zs.every(inTube) && wantsLine(z);
        zs.forEach((at, i) =>
          add(
            kind,
            at,
            lane,
            {
              hp: 1,
              phase: i * 1.5,
              rad: 15,
              onLine: line,
              move: TUNING.traffic.speedShare,
              // Off the line, drones change lanes (from an early course on).
              changes:
                !line &&
                !hold &&
                (endless || index + 1 >= TUNING.traffic.laneChange.fromCourse),
            },
            line ? track.naturalAngle(at) : undefined,
          ),
        );
      } else if (kind === "boost") {
        add(
          kind,
          z,
          lane,
          { ...K.boostPad },
          inTube(z)
            ? track.naturalAngle(z) - lane * Q.laneOffset * K.padLaneShare
            : undefined,
        );
      } else if (kind === "gate") {
        // On the line means the barrier is: the opening sits to one side of
        // it, toward the floor where the line runs high, and the narrowest
        // vehicle's way through is still clear of the line.
        let theta,
          line = wantsLine(z);
        if (line) {
          theta = lineGateAt(z);
          // No side leaves every vehicle room: it is not put on the line.
          if (theta === undefined) {
            line = false;
            onLine--;
          }
        }
        if (!line && inTube(z)) {
          // An authored opening, moved toward the natural line until every
          // vehicle has room to get through.
          const most = Q.objectMaxAngle - 0.25,
            natural = track.naturalAngle(z);
          theta = clamp(natural - lane * Q.laneOffset, -most, most);
          while (
            gateWindow(z, theta) < K.gateMinWindow &&
            Math.abs(theta - natural) > 0.02
          )
            theta += Math.sign(natural - theta) * 0.02;
        }
        add(
          kind,
          z,
          lane,
          {
            gap: K.gateGap,
            gapAngle: Q.gateGapAngle,
            onLine: line,
          },
          theta,
        );
      } else if (kind === "block" || kind === "armored") {
        const line = wantsLine(z);
        add(
          kind,
          z,
          lane,
          {
            ...K.block,
            hp: kind === "armored" ? 99 : 2,
            onLine: line,
            // Armoured vehicles drive; plain blocks are debris and stay put.
            ...(kind === "armored"
              ? {
                  move: TUNING.traffic.armoredSpeedShare,
                  mines: endless
                    ? index + 1 >= TUNING.traffic.mines.fromSector
                    : index + 1 >= TUNING.traffic.mines.fromCourse,
                }
              : {}),
          },
          line ? track.naturalAngle(z) : undefined,
        );
      } else add(kind, z, lane);
    }
    // Before each exit funnel, a gate whose barrier is on the natural line
    // (a block where no gate fits), so a craft that never steers is not safe
    // at an exit.
    {
      const F = Q.exitFunnel;
      segs.forEach((s, i) => {
        if (s.type !== "tube" || segs[i + 1]?.type !== "flat") return;
        const z = s.z1 - F.length - F.guardLead;
        if (z < s.z0 + F.guardEntry) return;
        if (
          track.objects.some(
            (o) =>
              (HAZARDS.includes(o.kind) || o.kind === "boost") &&
              Math.abs(o.z - z) < F.guardClear,
          )
        )
          return;
        const theta = lineGateAt(z);
        if (theta === undefined)
          add(
            "block",
            z,
            0,
            { ...K.block, hp: 2, onLine: true, guard: true },
            track.naturalAngle(z),
          );
        else
          add(
            "gate",
            z,
            0,
            {
              gap: K.gateGap,
              gapAngle: Q.gateGapAngle,
              onLine: true,
              guard: true,
            },
            theta,
          );
      });
    }
    // Traffic keeps to its own stretch of tunnel or road. Each vehicle
    // starts late enough that a craft at cruise catches it before the
    // stretch ends, and it parks if it gets to the end first.
    for (const o of track.objects) {
      if (!o.move) continue;
      // In a tunnel that opens onto a road, it parks before the exit funnel
      // gets too narrow to pass it.
      const seg = track.segAt(o.z);
      let end = seg.z1 - 150;
      while (end > o.z && !roomFor(o.kind, end)) end -= 10;
      o.until = Math.max(o.z, end);
      o.wake = clamp(
        ((end - o.z) * (1 - o.move)) / o.move,
        TUNING.traffic.minWake,
        TUNING.traffic.wake,
      );
    }
    // Flying attackers wait over some stretches of road.
    const FL = TUNING.flyer;
    if (endless ? index + 1 >= FL.fromSector : index + 1 >= FL.fromCourse) {
      let roads = 0;
      for (const seg of segs) {
        if (seg.type !== "flat" || seg.l < FL.minFlat) continue;
        if (seg.z0 < 1500 || seg.z1 > len - 1500) continue;
        if (roads++ % FL.everyNthFlat) continue;
        add(
          "flyer",
          seg.z0 + FL.lead,
          (roads / FL.everyNthFlat) % 2 < 1 ? FL.lane : -FL.lane,
          {
            hp: FL.hp,
            height: FL.height,
            until: seg.z1 - 200,
            cool: FL.firstShot,
          },
        );
      }
    }
    // Put a moving obstacle on the track at its current z: on the natural
    // line or its lane beside it in a tunnel, in its lane on the road.
    track.place = (o) => {
      const seg = track.segAt(o.z);
      o.env = seg.type;
      if (seg.type === "tube") {
        const wall = track.funnelAt(o.z, seg) - Q.exitFunnel.margin;
        o.a =
          PI / 2 +
          clamp(
            track.naturalAngle(o.z) - (o.onLine ? 0 : o.lane * Q.laneOffset),
            -wall,
            wall,
          );
        o.x = track.rs(o.z) * Math.cos(o.a);
        o.y = track.rs(o.z) * Math.sin(o.a);
      } else {
        o.x = o.lane * (track.roadProfile(o.z).w - 16);
        o.y = track.roadSurface(o.z, o.x) - (R - RS);
      }
    };
    // Chasers on long roads and crawlers in long tunnels, where nothing else
    // is near.
    {
      const CH = TUNING.chaser,
        CR = TUNING.crawler,
        from = (o) =>
          endless ? index + 1 >= o.fromSector : index + 1 >= o.fromCourse,
        clear = (z) =>
          !track.objects.some(
            (o) => HAZARDS.includes(o.kind) && Math.abs(o.z - z) < 600,
          );
      // Whole stretches of road or of tunnel: runs of segments of one type,
      // broken where a fork splits, so each is the same on every route.
      const runs = [],
        splits = def.splits || [];
      for (const seg of segs)
        if (
          runs.length &&
          runs.at(-1).type === seg.type &&
          !splits.some((z) => Math.abs(z - seg.z0) < 1)
        )
          runs.at(-1).z1 = seg.z1;
        else runs.push({ type: seg.type, z0: seg.z0, z1: seg.z1 });
      let roads = 0,
        tubes = 0;
      for (const run of runs) {
        const l = run.z1 - run.z0;
        if (run.z0 < 1500 || run.z1 > len - 1500) continue;
        if (from(CH) && run.type === "flat" && l >= CH.minFlat) {
          if (roads++ % CH.everyNthFlat) continue;
          track.objects.push({
            kind: "chaser",
            z: run.z0 + CH.lead,
            lane: roads % 4 < 2 ? 0.55 : -0.55,
            hp: CH.hp,
            len: 50,
            until: run.z1 - 300,
            env: "flat",
            x: 0,
            y: 0,
          });
        }
        if (from(CR) && run.type === "tube" && l >= CR.minTube) {
          const z = run.z0 + CR.lead;
          if (tubes++ % CR.everyNthTube || !clear(z) || !roomFor("block", z))
            continue;
          const o = { kind: "crawler", z, lane: 0, hp: CR.hp, phase: tubes };
          track.place(o);
          track.objects.push(o);
        }
      }
    }
    // Pass 2: stars, placed last so that none leads into an obstacle.
    const inWay = (o, z) =>
      o.kind === "gate"
        ? Math.abs(o.z - z) < 450
        : z > o.z - 450 && z < o.z + (o.len || 0) + 250;
    // Where a moving obstacle is caught, in units past its start: by a
    // boosted craft at the earliest, by one at cruise at the latest.
    const caught = (o) => {
      const gap = o.move * o.wake;
      return [gap / (TUNING.boost.multiplier - o.move), gap / (1 - o.move)];
    };
    const obstacles = track.objects.filter((o) => HAZARDS.includes(o.kind));
    // Stars at a gate must suit the widest vehicle.
    const widest = Math.max(...TR.SHIPS.map(TR.halfWidthOf));
    // What could be in the way at z: each entry has the angle from the floor
    // (tunnel) or the lane (road) it occupies there. A moving obstacle
    // counts along the stretch where it is overtaken.
    track.threatsAt = (z) => {
      const tube = inTube(z),
        out = [];
      for (const o of obstacles) {
        if (o.move) {
          const [soonest, latest] = caught(o);
          if (z < o.z + soonest - 450 || z > o.z + latest + (o.len || 0) + 250)
            continue;
          out.push(
            tube
              ? {
                  kind: o.kind,
                  theta:
                    track.naturalAngle(z) -
                    (o.onLine ? 0 : o.lane * Q.laneOffset),
                }
              : { kind: o.kind, lane: o.lane },
          );
        } else if ((o.env === "tube") === tube && inWay(o, z))
          out.push(
            tube
              ? {
                  kind: o.kind,
                  theta: TR.angle(o.a, PI / 2),
                  room: TR.gateRoom(TR.gateOpening(track, o), widest),
                }
              : {
                  kind: o.kind,
                  lane: o.lane,
                  // the widest vehicle's room, in lane units
                  room:
                    TR.gateRoom(TR.gateOpening(track, o), widest) /
                    (track.roadProfile(o.z).w - 16),
                },
          );
      }
      return out;
    };
    // A tunnel star's angle from the floor, moved clear of obstacles and
    // into gate openings.
    const clearAngle = (z, theta) => {
      for (const o of track.threatsAt(z)) {
        const at = o.theta,
          off = TR.angle(theta, at);
        if (o.kind === "gate") {
          const room = Math.max(0, o.room - 0.08);
          if (Math.abs(off) > room) theta = at + clamp(off, -room, room);
        } else if (Math.abs(off) < K.starHazardRoom) {
          // Pass on the side the star is already on, or the floor side if
          // that would be out of reach or the star is dead ahead of it.
          const floorSide = at > 0 ? -1 : 1;
          let side = Math.abs(off) > 0.25 ? Math.sign(off) : floorSide;
          if (Math.abs(at + side * K.starHazardRoom) > Q.objectMaxAngle)
            side = floorSide;
          theta = at + side * K.starHazardRoom;
        }
      }
      return theta;
    };
    // The same for a road star's lane.
    const clearLane = (z, lane) => {
      for (const o of track.threatsAt(z)) {
        if (o.kind === "gate") {
          const room = Math.max(0, o.room - 0.05);
          lane = clamp(lane, o.lane - room, o.lane + room);
        } else if (Math.abs(lane - o.lane) < K.starHazardLanes) {
          let side = lane >= o.lane ? 1 : -1;
          if (Math.abs(o.lane + side * K.starHazardLanes) > 0.9) side = -side;
          lane = o.lane + side * K.starHazardLanes;
        }
      }
      return clamp(lane, -0.9, 0.9);
    };
    // Is a craft taking a star at this tunnel angle safe at z: inside every
    // gate's opening, and starHazardGap clear of every obstacle's reach?
    const reachOf = { drone: TUNING.radius.drone, flyer: 0 };
    track.safeAngle = (z, theta) =>
      track.threatsAt(z).every((o) => {
        const off = Math.abs(TR.angle(theta, o.theta));
        if (o.kind === "gate") return off <= o.room + 1e-9;
        const clear =
          (reachOf[o.kind] ?? TUNING.radius.block) + K.starHazardGap;
        return 2 * track.rs(z) * Math.sin(Math.min(off, PI) / 2) >= clear - 1e-9;
      });
    const safeAngle = track.safeAngle;
    // The angles the weakest-steering vehicle can hold at z, less the margin.
    const weakest = Math.min(
      ...TR.SHIPS.map((s) => TR.tunnelSteer(s.handling)),
    );
    track.starReach = (z) => {
      const [low, high] = TR.holdable(TR.bendPush(track.bendAt(z), 1), weakest);
      return [low + K.starReachMargin, high - K.starReachMargin];
    };
    const crawlers = track.objects.filter((o) => o.kind === "crawler");
    const star = (z, lane) => {
      // No star where a crawler sweeps the wall.
      if (crawlers.some((o) => Math.abs(o.z - z) < 500)) return null;
      if (!inTube(z)) return add("star", z, clearLane(z, lane));
      let theta = clearAngle(
        z,
        clearAngle(z, track.naturalAngle(z) - lane * Q.laneOffset),
      );
      // Keep it where every vehicle can hold the craft on it. Pull it back
      // toward the floor just far enough; if that would put it too close to
      // the obstacle it was avoiding, pass that obstacle on its other side.
      const [low, high] = track.starReach(z),
        within = (t) => t >= low - 1e-9 && t <= high + 1e-9;
      // Where an exit funnel's walls hold the craft lower than some vehicle
      // can steer against the bend, no star goes.
      const wall = track.funnelAt(z) - Q.exitFunnel.margin;
      if (low > wall || high < -wall) return null;
      if (!within(theta)) {
        const pulled = clamp(theta, low, high);
        const options = [
          pulled,
          ...track
            .threatsAt(z)
            .filter((o) => o.kind !== "gate")
            .flatMap((o) => [
              o.theta + K.starHazardRoom,
              o.theta - K.starHazardRoom,
            ])
            .map((t) => clamp(t, -Q.objectMaxAngle, Q.objectMaxAngle)),
        ];
        theta = options.find((t) => within(t) && safeAngle(z, t));
        // Where nothing suits, leave the spot empty.
        if (theta === undefined) return null;
      }
      return safeAngle(z, theta) ? add("star", z, lane, {}, theta) : null;
    };
    const rows = def.events
      .filter((e) => e[0] === "stars")
      .map(([, z, lane, n = 1, drift = 0]) => ({ z, lane, n, drift }));
    const rowLane = (row, i) =>
      clamp(row.lane + (row.drift * i) / Math.max(1, row.n - 1), -0.9, 0.9);
    if (def.rows) {
      const gap = K.rowStarSeconds * K.naturalSpeed;
      for (const row of rows)
        for (let i = 0; i < row.n; i++) star(row.z + i * gap, rowLane(row, i));
    } else {
      // Single stars. In tunnels they ride the natural line. On the road
      // they follow the authored rows where there are any, and weave gently
      // elsewhere.
      const random = rng(4242 + index * 131 + (endless ? seed : 0));
      for (let z = 500; z < len - 400;) {
        let lane = 0;
        if (!inTube(z)) {
          const row = rows.find(
            (r) => z > r.z - 400 && z < r.z + (r.n - 1) * K.starSpacing + 400,
          );
          const works = track.worksAt(z);
          lane = works
            ? works.lane
            : row
              ? rowLane(row, clamp((z - row.z) / K.starSpacing, 0, row.n - 1))
              : 0.4 * Math.sin(z / 1300 + index * 1.7);
        }
        star(z, lane);
        z +=
          lerp(K.starGapMin, K.starGapMax, Math.pow(random(), 2)) *
          K.naturalSpeed;
      }
    }
    const M = TUNING.mouth;
    for (let i = 1; i < segs.length; i++)
      if (segs[i].type !== segs[i - 1].type) {
        const z0 = segs[i].z0,
          entering = segs[i].type === "tube";
        track.objects.push({ kind: "arch", z: z0, env: segs[i].type });
        // The open ribbed roof over the road outside the mouth, and an iris
        // door in an entrance.
        for (let n = 1; n <= M.ribs; n++)
          track.objects.push({
            kind: "rib",
            z: z0 + (entering ? -n : n) * M.ribGap,
            env: "flat",
          });
        if (entering) track.objects.push({ kind: "door", z: z0 + 2, env: "tube" });
      }
    // A sign before each strong bend, pointing the way it turns. A run of
    // segments turning the same way is one bend.
    const G = TUNING.signs,
      signs = (def.splits || []).map((z) => z - TUNING.forkSign.lead),
      peak = (s) => ((s.turn * 1.5) / s.l) * TUNING.tunnel.bendScale;
    // A construction zone: a warning sign before it, and an open roof of
    // frames over it.
    for (const [i, s] of segs.entries())
      if (s.works && !segs[i - 1]?.works) {
        const W = TUNING.works;
        signs.push(s.z0 - W.sign);
        track.objects.push({ kind: "worksign", z: s.z0 - W.sign, env: "flat" });
        let end = i;
        while (segs[end + 1]?.works) end++;
        for (let z = s.z0 + W.gantryGap / 2; z < segs[end].z1; z += W.gantryGap)
          track.objects.push({ kind: "gantry", z, env: "flat" });
      }
    // A sign before each narrow tunnel, its chevrons pointing inward.
    for (const [i, s] of segs.entries())
      if (s.narrow && !segs[i - 1].narrow) {
        const z = s.z0 - G.lead;
        signs.push(z);
        track.objects.push({ kind: "narrowsign", z, env: track.segAt(z).type });
      }
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i],
        prev = segs[i - 1];
      if (Math.abs(peak(s)) < G.minBend) continue;
      if (prev && Math.sign(prev.turn) === Math.sign(s.turn) && Math.abs(peak(prev)) >= G.minBend)
        continue;
      const z = s.z0 - G.lead;
      if (z < G.start || signs.some((t) => Math.abs(t - z) < G.spacing)) continue;
      signs.push(z);
      track.objects.push({
        kind: "bendsign",
        z,
        dir: Math.sign(s.turn),
        env: track.segAt(z).type,
      });
    }
    track.objects.push({ kind: "stationsign", z: len - G.station, env: "flat" });
    track.objects.push({ kind: "finish", z: len, env: "flat" });
    track.objects.push({ kind: "servicepad", z: len + 210, env: "flat" });
    track.objects.sort((a, b) => a.z - b.z);
    track.time = timeLimit(index, endless, seed, len, ship);
    track.starTotal = track.objects.filter((o) => o.kind === "star").length;
    // Courses with single stars take their target from the star count.
    if (!def.rows)
      track.target = Math.round(K.starTargetShare * track.starTotal);
    // Stars needed for gold: the target, except on a course of star rows.
    track.goldStars = def.rows
      ? Math.max(
          track.target,
          Math.round(TUNING.medal.rowsGoldShare * track.starTotal),
        )
      : track.target;
    return track;
  }
  Object.assign(TR, { courses, makeTrack, challenges, makeChallenge, CAMPAIGN });
})();
