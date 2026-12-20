(() => {
  const {
    PI,
    TAU,
    R,
    RS,
    clamp,
    lerp,
    angle,
    stats,
    SHIPS,
    UPGRADES,
    freshUp,
    makeTrack,
    TUNING: T,
  } = TR;
  class Game {
    constructor() {
      this.mode = "menu";
      this.selection = 0;
      this.shipIndex = clamp(
        TR.safeRead("tr2-ship", 0) | 0,
        0,
        SHIPS.length - 1,
      );
      this.endless = false;
      this.index = 0;
      this.up = freshUp();
      this.score = 0;
      this.credits = 0;
      this.high = TR.safeRead("tr2-high", 0);
      this.best = TR.safeRead("tr2-best", 0);
      this.sound = TR.safeRead("tr2-sound", true);
      this.mouse = TR.safeRead("tr2-mouse", false);
      // Reduced motion: no zoom changes, no shake, no speed lines.
      this.calm = TR.safeRead("tr2-calm", false);
      // First-time banners, and the kinds already explained.
      this.tips = TR.safeRead("tr2-tips", true);
      this.tipsSeen = TR.safeRead("tr2-tips-seen", []);
      // Bests on each campaign course and challenge stage.
      this.bests = TR.safeRead("tr2-bests", {});
      this.tip = null;
      // The stick's deadzone, kept inside its allowed range.
      this.deadzone = TR.clamp(
        Number(TR.safeRead("tr2-deadzone", T.input.deadzone)) ||
          T.input.deadzone,
        T.input.deadzoneMin,
        T.input.deadzoneMax,
      );
      this.time = 0;
      this.events = [];
      this.fx = [];
      this.clock = 0;
      this.demo = 0;
      this.seed = 1989;
      this.held = { left: false, right: false, fire: false };
      this.loadTrack();
      this.mode = "menu";
    }
    emit(type, text) {
      this.events.push({ type, text });
    }
    say(text, type = "info") {
      this.message = text;
      this.messageT = 1.7;
      this.emit(type, text);
    }
    get ship() {
      return SHIPS[this.shipIndex];
    }
    // Half the craft's width, from its mesh, so that its sides and not its
    // centre stop at the rail.
    get halfWidth() {
      return TR.halfWidthOf(this.ship);
    }
    // How far from the centre line the craft may travel on the road at z.
    roadLimit(z) {
      return Math.max(
        0,
        this.track.roadProfile(z).w - this.halfWidth - T.flat.wallMargin,
      );
    }
    // How long one pad's boost lasts: ramp, hold (longer with a better
    // boost stat), decay.
    get boostTime() {
      const B = T.boost;
      return B.ramp + B.hold * this.stat.boost + B.decay;
    }
    // The boost chain as the HUD shows it while one is live: pads taken in
    // this unbroken boost, what the next pad will score, and the share of
    // the boost still to run. Null when there is no boost.
    // A boost has two parts and the HUD shows them apart: the hold, at full
    // boost speed (the short climb to it included), and then the decay, when
    // speed is falling back to cruise. `hold` and `decay` are the share of
    // each still to run; `decayShare` is how much of the bar the decay takes.
    boostChainView() {
      const p = this.p,
        B = T.boost,
        full = this.boostTime;
      if (!(p.boost > 0) || !p.boostChain) return null;
      return {
        count: p.boostChain,
        next: B.padScore * (p.boostChain + 1),
        left: clamp(p.boost / full, 0, 1),
        phase: p.boost > B.decay ? "hold" : "decay",
        hold: clamp((p.boost - B.decay) / (full - B.decay), 0, 1),
        decay: clamp(p.boost / B.decay, 0, 1),
        decayShare: B.decay / full,
      };
    }
    // The shared helpers, for scripted players that are handed only a game.
    get TR() {
      return TR;
    }
    get stat() {
      return stats(this.ship, this.up);
    }
    // This vehicle's steering weight: its ramp and how far it carries.
    get weight() {
      return T.weight[this.ship.name];
    }
    // At a fork's split the craft takes the branch on its side of the road
    // (in a tunnel, the side of the tube it is on). Its run carries on along
    // that route: what is behind stays as it was, what is ahead comes from
    // the new route.
    takeFork(from) {
      const t = this.track,
        p = this.p;
      if (!t.forks) return;
      t.forks.forEach((f, k) => {
        if (!(from < f.z0 && p.z >= f.z0)) return;
        const left = p.tube ? TR.angle(p.a, PI / 2) > 0 : p.x < 0,
          side = left ? 0 : 1;
        if (side === f.side) return;
        const next = t.route(k, side);
        this.track = next;
        this.objects = [
          ...this.objects.filter((o) => o.z < f.z0),
          ...next.objects.filter((o) => o.z >= f.z0).map((o) => ({ ...o })),
        ];
      });
    }
    loadTrack() {
      this.track =
        this.challenge != null && !this.endless
          ? TR.makeChallenge(this.challenge, this.shipIndex)
          : makeTrack(this.index, this.endless, this.seed, this.shipIndex);
      this.objects = this.track.objects.map((o) => ({ ...o }));
      this.bullets = [];
      this.fx = [];
      // Effects use their own seeded stream, so a run is fully repeatable.
      this.fxRandom = TR.rng(this.seed + this.index * 7919 + 17);
      this.popups = [];
      this.install = null;
      this.serviceT = 0;
      this.tally = null;
      this.shopT = 0;
      // Time spent in play on this course. Gameplay reads this, never
      // `clock`, which also runs in menus and while paused.
      this.playClock = 0;
      this.p = {
        z: 0,
        x: 0,
        a: PI / 2,
        w: 0,
        vx: 0,
        h: 0,
        vh: 0,
        v: T.startSpeed,
        armor: this.stat.armor,
        boost: 0,
        inv: 0,
        cool: 0,
        steer: 0, // the steering in effect, after the ramp
        thrust: 0, // which way the side thrusters are pushing: -1, 0, 1
        thrustWas: 0, // the way they last pushed
        thrustIdle: 9, // s since they last pushed
        puffWait: 0,
        bank: 0,
        bankV: 0,
        yaw: 0,
        yawV: 0,
        tube: false,
        roll: 0,
        crash: 0,
        crashAccel: 0,
        boostChain: 0,
        sx: 0,
        sy: RS,
      };
      this.time = this.track.time;
      this.stars = 0;
      this.chain = 0;
      this.kills = 0;
      this.boosts = 0;
      this.bestChain = 0;
      this.shocks = 0;
      this.shockT = 0;
      this.shockShow = 0;
      this.flash = 0;
      this.shake = 0;
      this.message = "";
      this.messageT = 0;
      this.camRoll = 0;
      this.camX = 0;
      this.camLift = 0;
      this.count = 2.8;
      this.prevCount = 3;
      this.savedScore = this.score;
      this.savedCredits = this.credits;
      this.savedCharges = this.charges || 0;
    }
    newRun(endless) {
      this.endless = endless;
      this.index = 0;
      // Where the campaign has got to (TR.CAMPAIGN), and the challenge
      // stage being flown, if one is.
      this.stage = 0;
      this.challenge = null;
      this.up = freshUp();
      this.score = 0;
      this.credits = 0;
      this.charges = 1;
      this.seed = 1989;
      this.loadTrack();
      this.mode = "map";
      this.selection = 0;
    }
    launch() {
      this.mode = "countdown";
      this.count = 2.8;
      this.prevCount = 3;
      this.emit("count", "READY");
    }
    restart() {
      this.score = this.savedScore;
      this.credits = this.savedCredits;
      this.charges = this.savedCharges;
      this.loadTrack();
      this.mode = "map";
    }
    // Is this the last stage of the campaign?
    lastStage() {
      return !this.endless && (this.stage ?? 0) >= TR.CAMPAIGN.length - 1;
    }
    // Stages until the next challenge, counting this one; 0 if none is left.
    toChallenge() {
      if (this.endless) return 0;
      const at = TR.CAMPAIGN.findIndex(
        (s, i) => i >= (this.stage ?? 0) && s.challenge !== undefined,
      );
      return at < 0 ? 0 : at - (this.stage ?? 0);
    }
    next() {
      if (this.install) return;
      if (this.mode === "service" && !this.shopOpen) return;
      if (this.lastStage()) {
        this.mode = "victory";
        this.selection = 0;
        return;
      }
      if (this.endless) this.index++;
      else {
        this.stage = (this.stage ?? 0) + 1;
        const s = TR.CAMPAIGN[this.stage];
        this.challenge = s.challenge ?? null;
        if (s.course !== undefined) this.index = s.course;
      }
      this.loadTrack();
      this.mode = "map";
      this.selection = 0;
    }
    save() {
      if (this.score > this.high) {
        this.high = Math.floor(this.score);
        TR.safeWrite("tr2-high", this.high);
      }
      if (this.endless && this.index > this.best) {
        this.best = this.index;
        TR.safeWrite("tr2-best", this.best);
      }
    }
    cost(i) {
      const u = UPGRADES[i];
      return Math.round(u.cost * (1 + this.up[u.key] * T.economy.costStep));
    }
    buy(i) {
      const u = UPGRADES[i];
      if (
        (this.mode === "service" && !this.shopOpen) ||
        this.install ||
        !u ||
        this.up[u.key] >= 3 ||
        this.credits < this.cost(i)
      ) {
        this.emit("deny");
        return false;
      }
      this.credits -= this.cost(i);
      this.up[u.key]++;
      this.install = { key: u.key, level: this.up[u.key], t: 0 };
      this.emit("install");
      return true;
    }
    action(i = this.selection) {
      if (this.mode === "menu") {
        if (i < 2) {
          this.newRun(i === 1);
        } else {
          this.mode = i === 2 ? "garage" : "options";
          this.selection = 0;
        }
      } else if (this.mode === "garage") {
        this.confirmShip();
      } else if (this.mode === "map") {
        this.launch();
      } else if (this.mode === "service") {
        const y = this.tally;
        if (!y.open) {
          // First press: finish the tally at once. Second press: the shop.
          if (!y.done) {
            y.t = y.duration;
            y.done = true;
            y.skipped = true;
            this.emit("total");
          } else this.openShop();
          return;
        }
        if (this.shopT < T.tally.shopLock || this.install) return;
        if (i === 5) this.next();
        else this.buy(i);
      } else if (this.mode === "options") {
        if (i < 3) this.toggle(["sound", "mouse", "calm"][i]);
        else if (i === 3) this.adjust(1, true);
        else if (i === 4) {
          this.mode = "sounds";
          this.selection = 0;
        } else if (i === 5) this.toggle("tips");
        else this.back();
      } else if (this.mode === "tip") {
        this.closeTip();
      } else if (this.mode === "sounds") {
        // Play the sound by name; the last item goes back.
        if (i < TR.SOUNDS.length) this.emit(TR.SOUNDS[i][1]);
        else this.back();
      } else if (this.mode === "paused") {
        if (i === 0) this.resume();
        else if (i === 1) this.restart();
        else this.back();
      } else if (this.mode === "retry") {
        this.restart();
      } else if (this.mode === "over") {
        if (i === 0) this.restart();
        else this.back();
      } else if (this.mode === "victory") this.back();
    }
    // Leave the retry offer for the game-over menu.
    giveUp() {
      this.mode = "over";
      this.selection = 0;
    }
    cycle(d) {
      this.shipIndex = (this.shipIndex + d + SHIPS.length) % SHIPS.length;
      this.emit("select");
    }
    confirmShip() {
      TR.safeWrite("tr2-ship", this.shipIndex);
      this.back();
    }
    toggle(k) {
      this[k] = !this[k];
      TR.safeWrite("tr2-" + k, this[k]);
      // Turning the banners back on shows them all again.
      if (k === "tips" && this.tips) {
        this.tipsSeen = [];
        TR.safeWrite("tr2-tips-seen", []);
      }
    }
    // A first-time banner, if something not yet explained is coming: play
    // stops until it is put away. Called by the browser's frame loop only.
    checkTip() {
      if (this.mode !== "play" || !this.tips) return false;
      const p = this.p,
        L = T.tips.lead;
      for (const [kind, title, text] of T.tips.topics) {
        if (this.tipsSeen.includes(kind)) continue;
        const near = this.objects.some(
          (o) =>
            o.kind === kind &&
            !o.dead &&
            !o.used &&
            (kind === "chaser"
              ? o.state === "behind"
              : o.z - p.z >= 0 && o.z - p.z <= L),
        );
        if (!near) continue;
        this.tip = { kind, title, text };
        this.tipT = 0;
        this.mode = "tip";
        this.tipsSeen = [...this.tipsSeen, kind];
        TR.safeWrite("tr2-tips-seen", this.tipsSeen);
        this.emit("select");
        return true;
      }
      return false;
    }
    closeTip() {
      if (this.mode !== "tip" || this.tipT < T.tips.minShow) return false;
      this.mode = "play";
      this.tip = null;
      return true;
    }
    // Left and right on the options screen change the stick deadzone by one
    // step and stop at the ends; pressing the item steps up and wraps round.
    adjust(d, wrap = false) {
      if (this.mode !== "options" || (!wrap && this.selection !== 3)) return;
      const I = T.input;
      let steps = Math.round((this.deadzone - I.deadzoneMin) / I.deadzoneStep);
      const last = Math.round((I.deadzoneMax - I.deadzoneMin) / I.deadzoneStep);
      steps += d;
      if (wrap && steps > last) steps = 0;
      steps = TR.clamp(steps, 0, last);
      this.deadzone =
        Math.round((I.deadzoneMin + steps * I.deadzoneStep) * 1000) / 1000;
      TR.safeWrite("tr2-deadzone", this.deadzone);
      this.emit("select");
    }
    back() {
      // The sound test goes back to the options, on its own item.
      if (this.mode === "sounds") {
        this.mode = "options";
        this.selection = 4;
        return;
      }
      this.mode = "menu";
      this.selection = 0;
    }
    resume() {
      this.mode = this.beforePause || "play";
      this.selection = 0;
    }
    pause() {
      if (this.mode === "paused") {
        this.resume();
        return;
      }
      if (["play", "countdown"].includes(this.mode)) {
        this.beforePause = this.mode;
        this.mode = "paused";
        this.selection = 0;
      }
    }
    move(d) {
      const n = {
        menu: 4,
        options: 7,
        sounds: TR.SOUNDS.length + 1,
        service: 6,
        paused: 3,
        retry: 1,
        over: 2,
        victory: 1,
      }[this.mode];
      if (this.mode === "service" && !this.shopOpen) return;
      if (n) {
        this.selection = (this.selection + d + n) % n;
        this.emit("select");
      }
    }
    burst(z, x, y, col, n = 14) {
      for (let i = 0; i < n; i++) {
        const random = this.fxRandom;
        let a = random() * TAU,
          s = 35 + random() * 160;
        this.fx.push({
          z,
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          vz: (random() - 0.5) * 250,
          t: 0.25 + random() * 0.6,
          col,
        });
      }
      if (this.fx.length > 240) this.fx.splice(0, this.fx.length - 240);
    }
    // A side thruster fires. Steering to `side` (1 is right) is pushed by
    // the thruster on the other side, so the puff leaves from there,
    // outward along the surface the craft rides.
    puff(side, reverse) {
      const J = T.thruster,
        p = this.p,
        random = this.fxRandom,
        surface = p.tube ? p.a - PI / 2 : 0,
        c = Math.cos(surface),
        s = Math.sin(surface),
        out = -side;
      for (let i = 0; i < (reverse ? J.reversePuffs : J.puffs); i++) {
        const X = out * (this.halfWidth + 2),
          Y = -3 - random() * 6,
          vX = out * J.speed * (0.5 + random()),
          vY = (random() - 0.5) * J.speed * 0.5;
        this.fx.push({
          z: p.z - 12 + random() * 24,
          x: p.sx + X * c - Y * s,
          y: p.sy + X * s + Y * c,
          vx: vX * c - vY * s,
          vy: vX * s + vY * c,
          vz: p.v - J.drift * (0.5 + random()),
          t: J.life * (0.6 + 0.4 * random()),
          col: J.color,
        });
      }
      if (this.fx.length > 240) this.fx.splice(0, this.fx.length - 240);
      this.emit(reverse ? "thrustback" : "thrust");
    }
    damage(o, d, slow = T.damage.defaultSlow) {
      const p = this.p;
      // A boost rams through anything destructible. Armoured blocks and
      // gates are solid: they hit a boosted craft too, and end its boost.
      const solid =
        (o.kind === "armored" || o.kind === "gate") && !T.boost.passesBarriers;
      if (p.boost > 0 && !solid) {
        if (o.kind !== "wall" && o.kind !== "gate") this.destroy(o, true);
        return;
      }
      if (p.inv > 0) return;
      // The hit ends any boost, and with it the chain of pads.
      p.boost = 0;
      p.boostChain = 0;
      p.inv = T.damage.invulnerable;
      p.armor = Math.max(0, p.armor - d);
      if (o.kind === "armored") {
        // A hard stop, and a slow climb back to speed.
        this.crash(T.crash.speedShare, T.crash.recovery);
      } else if (o.kind === "gate") {
        // A medium stop.
        this.crash(T.crash.gateSpeedShare, T.crash.gateRecovery);
      } else p.v *= slow;
      // Running into something breaks the run of stars. A flyer's shot does
      // not: it costs hull only, unless that hull was the last of it.
      if (o.kind !== "shot") this.chain = 0;
      this.flash = 0.35;
      this.shake = 5;
      this.burst(p.z, p.sx, p.sy, "#ffac52", 22);
      this.emit("hit");
      if (p.armor === 0) {
        p.armor = this.stat.armor * T.damage.breachRefill;
        p.v = T.damage.breachSpeed;
        this.time = Math.max(0, this.time - T.damage.breachTime);
        this.say("HULL BREACH  -" + T.damage.breachTime + " SEC", "warning");
      }
    }
    // Drop to `share` of cruise speed and hold acceleration down so that the
    // climb back takes about `recovery` seconds.
    crash(share, recovery) {
      const p = this.p,
        cruise = this.stat.speed;
      p.v = Math.min(p.v, share * cruise);
      p.crash = recovery;
      p.crashAccel = ((1 - share) * cruise) / recovery;
    }
    // A lane-changing drone, on the play clock from when it wakes: it holds
    // its lane, signals the side it will move to (o.signal, and where it is
    // going in o.toX / o.toA, for anyone watching), then slides across; the
    // next change takes it back.
    laneChange(o) {
      const L = T.traffic.laneChange;
      o.home ??= o.lane;
      o.woke ??= this.playClock;
      const since = this.playClock - o.woke,
        n = Math.floor(since / L.every),
        at = since - n * L.every,
        lanes = [o.home, o.home - Math.sign(o.home || 1) * L.shift],
        from = lanes[n % 2],
        to = lanes[(n + 1) % 2],
        slideFrom = L.every - L.slide,
        tellFrom = slideFrom - L.tell;
      if (at < tellFrom) {
        o.lane = from;
        o.signal = 0;
        delete o.toX;
        delete o.toA;
        return;
      }
      o.signal = Math.sign(to - from);
      const ghost = { ...o, lane: to };
      this.track.place(ghost);
      o.toX = ghost.x;
      o.toA = ghost.a;
      o.lane =
        at < slideFrom ? from : lerp(from, to, TR.smooth((at - slideFrom) / L.slide));
    }
    // An armoured truck on the move drops a mine behind it every so far,
    // flashing its tail lights (o.dropping) for a moment before each.
    dropMine(o, step) {
      const M = T.traffic.mines;
      o.driven = (o.driven || 0) + step;
      o.dropped ??= 0;
      if (o.dropped >= M.max || o.z >= o.until || o.z - this.p.z < M.minGap) {
        o.dropping = false;
        return;
      }
      const next = M.every * (o.dropped + 1),
        speed = step / Math.max(1e-6, this.stepDt);
      o.dropping = (next - o.driven) / Math.max(1, speed) < M.tell;
      if (o.driven < next) return;
      o.dropped++;
      o.dropping = false;
      const mine = {
        kind: "mine",
        z: o.z - M.back,
        lane: o.lane,
        onLine: o.onLine,
        hp: 1,
        env: o.env,
      };
      this.track.place(mine);
      this.objects.push(mine);
      this.emit("mine");
    }
    // A chaser (TUNING.chaser). Returns true when it is gone.
    chaser(o, dt) {
      const C = T.chaser,
        p = this.p,
        t = this.track;
      if (!o.state) {
        if (p.z < o.z || p.tube) return false;
        o.state = "behind";
        o.z = p.z - C.startBehind;
        this.emit("chaser");
      }
      if (o.state === "behind") {
        o.z += (p.v + C.closing) * dt;
        if (o.z >= p.z + C.ahead) {
          o.state = "cut";
          o.cutFrom = o.lane;
          o.cutTo = clamp(p.sx / (t.roadProfile(o.z).w - 16), -0.85, 0.85);
          o.cutT = 0;
        }
      } else {
        o.z += C.speedShare * this.stat.speed * dt;
        if (o.state === "cut") {
          o.cutT += dt;
          o.lane = lerp(o.cutFrom, o.cutTo, TR.smooth(o.cutT / C.cut));
          if (o.cutT >= C.cut) o.state = "ahead";
        }
      }
      if (
        o.z >= o.until ||
        (o.state !== "behind" &&
          (t.segAt(o.z).type !== "flat" || o.z < p.z - 150))
      ) {
        o.dead = true;
        return true;
      }
      const w = t.roadProfile(o.z).w - 16;
      o.x = o.lane * w;
      o.toX = o.state === "cut" ? o.cutTo * w : undefined;
      o.y = t.roadSurface(o.z, o.x) - (R - RS);
      return false;
    }
    // A wall crawler (TUNING.crawler): it sweeps the wall about the natural
    // line once the craft is near. o.toA is where it will be when the craft
    // gets to it, for anyone watching it move.
    crawler(o) {
      const C = T.crawler,
        p = this.p,
        t = this.track;
      if (o.woke === undefined) {
        if (o.z - p.z > C.wake) return;
        o.woke = this.playClock;
      }
      const since = this.playClock - o.woke,
        line = t.naturalAngle(o.z),
        at = (s) => PI / 2 + line + C.sweep * Math.sin(C.rate * s + o.phase),
        arrive = Math.max(0, o.z - p.z) / Math.max(300, p.v);
      o.a = at(since);
      o.toA = at(since + arrive);
      o.x = t.rs(o.z) * Math.cos(o.a);
      o.y = t.rs(o.z) * Math.sin(o.a);
    }
    // A flying attacker: once the craft is near it runs ahead over the road,
    // swaying, and fires along the road at where the craft is. It leaves at
    // the end of its stretch of road. Returns true when it is gone.
    flyer(o, dt) {
      const p = this.p,
        t = this.track,
        F = T.flyer;
      if (!o.awake) {
        if (o.z - p.z > F.engage) return false;
        o.awake = true;
      }
      o.z += F.speedShare * this.stat.speed * dt;
      if (o.z >= o.until || o.z < p.z - 100) {
        o.dead = true;
        return true;
      }
      o.x =
        (o.lane + 0.2 * Math.sin(this.playClock * 1.7 + o.until)) *
        (t.roadProfile(o.z).w - 16);
      o.y = t.roadSurface(o.z, o.x) - (R - RS);
      o.cool -= dt;
      // Taking aim: the target line goes down where the craft is now.
      if (o.cool <= F.tell && o.aimX === undefined && !p.tube)
        o.aimX = p.sx;
      if (o.cool <= 0 && !p.tube && o.z - p.z > 250) {
        o.cool = F.fireEvery;
        const at = o.aimX ?? p.sx;
        delete o.aimX;
        this.objects.push({
          kind: "shot",
          z: o.z,
          x: at,
          y: t.roadSurface(o.z, at) - (R - RS),
          env: "flat",
          drop: o.height, // it falls from the flyer to the road as it comes
          born: this.playClock,
        });
        this.emit("shot");
      }
      return false;
    }
    // A flyer's shot: it drifts along the road and the craft runs onto it.
    shot(o, old, dt) {
      const p = this.p,
        F = T.flyer;
      o.z += F.shotSpeedShare * this.stat.speed * dt;
      if (o.z > p.z + 12) return;
      if (
        o.z > old - 40 &&
        !p.tube &&
        Math.abs(o.x - p.sx) < F.shotRadius &&
        p.h < F.clearHeight
      ) {
        // A boost shrugs it off. Otherwise it costs hull: no speed, and the
        // run of stars carries on. If it takes the last of the hull, that is
        // a hull breach like any other, with the same penalty.
        if (p.boost <= 0) this.damage(o, F.shotDamage, 1);
      }
      o.dead = true;
    }
    destroy(o, force = false) {
      if (o.dead) return;
      if (o.kind === "armored" && !force) return;
      o.dead = true;
      const points =
        o.kind === "drone"
          ? 250
          : o.kind === "flyer"
            ? T.flyer.score
            : o.kind === "mine"
              ? T.traffic.mines.score
              : o.kind === "chaser"
                ? T.chaser.score
                : o.kind === "crawler"
                  ? T.crawler.score
                  : 100;
      this.score += points;
      this.popup(points, o.z, o.x || 0, o.y || 0);
      if (["drone", "flyer", "chaser", "crawler"].includes(o.kind)) {
        this.kills++;
        // Every so many kills earns a shockwave charge.
        if (
          this.kills % T.shock.perKills === 0 &&
          this.charges < T.shock.maxCharges
        ) {
          this.charges++;
          this.say("SHOCKWAVE +1", "pickup");
        }
      }
      this.burst(o.z, o.x || 0, o.y || 0, "#ff9d39", 18);
      this.emit("explode");
    }
    // A score number floating where the points were won. Display only.
    popup(points, z, x, y) {
      const S = T.scorePopup;
      if (!(S.life > 0)) return;
      const tube = this.track.segAt(z).type === "tube";
      this.popups.push({ text: "+" + points, z, x, y, tube, t: S.life });
      if (this.popups.length > S.max) this.popups.shift();
    }
    // The same for points won at the craft itself: the number starts above
    // the craft (toward the middle of a tunnel), clear of its body.
    popupAtCraft(points) {
      const p = this.p,
        lift = T.scorePopup.lift;
      if (!p.tube) return this.popup(points, p.z, p.sx, p.sy - lift);
      const r = Math.hypot(p.sx, p.sy) || 1,
        k = Math.max(0, r - lift) / r;
      this.popup(points, p.z, p.sx * k, p.sy * k);
    }
    // How far along the track the front of the shockwave has reached. The
    // damage and the drawn ring both go by this.
    shockFront() {
      return this.p.z + (T.shock.duration - this.shockT) * T.shock.speed;
    }
    // The wave as it is drawn, or null when there is none to draw. While it
    // can do damage the ring is at the front; after that it runs on at the
    // same speed and fades (`fade` goes from 1 to 0), and is only a picture.
    shockRing() {
      const S = T.shock;
      if (!(this.shockShow > 0)) return null;
      if (this.shockT > 0) return { z: this.shockFront(), fade: 1 };
      const after = Math.max(1e-9, S.visual - S.duration);
      return {
        z: this.p.z + Math.max(S.duration, S.visual - this.shockShow) * S.speed,
        fade: clamp(this.shockShow / after, 0, 1),
      };
    }
    shock() {
      if (this.mode !== "play" || this.charges <= 0 || this.shockT > 0.1)
        return false;
      this.charges--;
      this.shocks++;
      this.shockT = T.shock.duration;
      this.shockShow = Math.max(T.shock.visual, T.shock.duration);
      this.emit("shock", "SHOCKWAVE");
      return true;
    }
    fire() {
      const p = this.p;
      if (p.cool > 0) return;
      p.cool = this.stat.fire;
      for (const offset of [-T.laser.offset, T.laser.offset]) {
        let tx = p.tube ? Math.sin(p.a) : 1,
          ty = p.tube ? -Math.cos(p.a) : 0;
        this.bullets.push({
          z: p.z + T.laser.muzzle,
          x: p.sx + tx * offset,
          y: p.sy + ty * offset,
          v: p.v + T.laser.speed,
          t: T.laser.life,
        });
      }
      this.emit("laser");
    }
    finish() {
      this.mode = "service";
      this.serviceT = 0;
      this.install = null;
      this.p.boost = 0;
      this.p.inv = 0;
      this.p.v = 0;
      this.serviceStart = { x: this.p.sx, y: this.p.sy, roll: this.camRoll };
      this.messageT = 0;
      const F = T.finishScore,
        seconds = Math.floor(this.time),
        met = this.stars >= this.track.target;
      const bonus =
        seconds * F.perSecond +
        this.stars * F.perStar +
        this.kills * F.perKill +
        F.course +
        (met ? F.target : 0);
      const earned = met ? 1 : 0;
      if (met) this.charges = Math.min(T.shock.maxCharges, this.charges + 1);
      const pay = this.earnings();
      this.tally = this.makeTally(pay, this.credits);
      this.shopT = 0;
      this.reward = {
        bonus,
        credits: pay.total,
        lines: pay.lines,
        earned,
        medal:
          this.stars >= this.track.goldStars &&
          (this.track.challenge !== undefined ||
            this.time >= T.medal.goldTimeShare * this.track.time)
            ? "GOLD"
            : this.stars >= this.track.target * T.medal.silverShare
              ? "SILVER"
              : "BRONZE",
      };
      this.score += bonus;
      this.credits += pay.total;
      this.keepBests();
      this.save();
      this.emit("finish", "COURSE COMPLETE");
      this.selection = 0;
    }
    // The key bests are kept under for this track: none in endless play.
    bestKey() {
      if (this.endless) return null;
      return this.track.challenge !== undefined
        ? "challenge" + this.track.challenge
        : "course" + this.index;
    }
    bestsHere() {
      const key = this.bestKey();
      return key ? this.bests[key] || null : null;
    }
    // Each best is kept on its own: most stars, most kills, the longest
    // boost chain, the most time left.
    keepBests() {
      const key = this.bestKey();
      if (!key) return;
      const was = this.bests[key] || {},
        now = {
          stars: this.stars,
          kills: this.kills,
          chain: this.bestChain || 0,
          time: Math.floor(this.time * 10) / 10,
        },
        best = {};
      for (const k in now) best[k] = Math.max(was[k] ?? 0, now[k]);
      this.bests = { ...this.bests, [key]: best };
      TR.safeWrite("tr2-bests", this.bests);
    }
    // Credits for the run as it stands, line by line. Every line is
    // count x rate = credits, so a display can show the working.
    earnings() {
      const E = T.economy,
        line = (key, count, rate) => ({
          key,
          count,
          rate,
          credits: count * rate,
        });
      const lines = [
        line("time", Math.floor(this.time), E.perSecond),
        line("stars", this.stars, this.track.rows ? E.perRowStar : E.perStar),
        line("kills", this.kills, E.perKill),
        line("course", 1, E.course),
      ];
      if (this.stars >= this.track.target)
        lines.push(line("target", 1, E.target));
      return { lines, total: lines.reduce((a, l) => a + l.credits, 0) };
    }
    // The tally's timetable: each line types out, then counts up, in turn;
    // last the total rolls into the balance. `before` is the balance the
    // run started the stop with.
    makeTally(pay, before) {
      const Y = T.tally;
      const label = (l) =>
        ({
          time: `TIME ${l.count} X ${l.rate} =`,
          stars: `STARS ${l.count} X ${l.rate} =`,
          kills: `KILLS ${l.count} X ${l.rate} =`,
          course:
            this.track.challenge !== undefined
              ? "CHALLENGE FLOWN ="
              : "COURSE CLEARED =",
          target: "STAR TARGET MET =",
        })[l.key];
      let at = 0;
      const lines = pay.lines.map((l) => {
        const line = {
          ...l,
          label: label(l),
          note: l.key === "target" ? "SHOCKWAVE +1" : "",
          start: at,
        };
        at += Y.type + Y.count + Y.hold;
        return line;
      });
      return {
        t: 0,
        lines,
        total: pay.total,
        totalStart: at,
        duration: at + Y.type + Y.totalRoll + Y.totalHold,
        before,
        done: false,
        skipped: false,
        open: false,
        wait: 0,
        nextTick: 0,
      };
    }
    get shopOpen() {
      return !!(this.tally && this.tally.open);
    }
    openShop() {
      this.tally.open = true;
      this.shopT = 0;
      this.selection = 0;
      this.emit("select");
    }
    // What the tally shows right now.
    tallyView() {
      const y = this.tally,
        Y = T.tally,
        part = (from, length) => clamp((y.t - from) / length, 0, 1);
      const lines = y.lines.map((l) => {
        const typed = part(l.start, Y.type),
          counted = part(l.start + Y.type, Y.count);
        return {
          key: l.key,
          text: l.label.slice(0, Math.ceil(l.label.length * typed)),
          value: typed >= 1 ? Math.round(l.credits * counted) : null,
          note: counted >= 1 ? l.note : "",
          counted,
        };
      });
      const typed = part(y.totalStart, Y.type),
        rolled = Math.round(y.total * part(y.totalStart + Y.type, Y.totalRoll));
      return {
        lines,
        total: {
          text: "TOTAL".slice(0, Math.ceil(5 * typed)),
          value: typed >= 1 ? y.total : null,
        },
        balance: y.before + rolled,
        done: y.done,
      };
    }
    // The clock as the HUD shows it: at the service stop it drains to zero
    // while the time line of the tally counts up.
    // The clock as the HUD shows it: seconds and tenths, rounded up so that
    // it reads 00.0 only when the time is gone.
    clockText() {
      const tenths = Math.max(0, Math.ceil(this.clockShown() * 10 - 1e-9));
      return (tenths / 10).toFixed(1).padStart(4, "0");
    }
    clockShown() {
      if (this.mode !== "service" || !this.tally) return this.time;
      const line = this.tally.lines.find((l) => l.key === "time");
      return (
        this.time *
        (1 -
          clamp(
            (this.tally.t - line.start - T.tally.type) / T.tally.count,
            0,
            1,
          ))
      );
    }
    fail() {
      // Offer the same course again, on a countdown.
      this.mode = "retry";
      this.retryT = T.retry.seconds;
      this.selection = 0;
      this.save();
      this.emit("fail", "TIME EXPIRED");
    }
    // `control` is the steering input, a float from -1 (full left) to 1.
    // `analog` says it comes from a stick or the mouse, which move by
    // degrees and so steer directly; keys and the d-pad are eased.
    update(dt, control = 0, fire = false, analog = false) {
      this.stepDt = dt;
      control = clamp(+control || 0, -1, 1);
      this.clock += dt;
      // A first-time banner: everything waits, the clock included.
      if (this.mode === "tip") {
        this.tipT += dt;
        return;
      }
      if (this.mode === "service") {
        this.serviceT += dt;
        const approach = TR.smooth(this.serviceT / 0.95);
        this.p.z = this.track.len + 210 * approach;
        this.p.sx = lerp(this.serviceStart.x, 0, approach);
        this.p.sy = lerp(this.serviceStart.y, RS, approach);
        this.p.bank *= Math.exp(-dt * 8);
        this.p.yaw *= Math.exp(-dt * 8);
        this.p.bankV = this.p.yawV = this.p.steer = 0;
        if (this.install) {
          let a = this.install;
          a.t += dt;
          if (a.t >= 1.85) {
            this.install = null;
            this.emit("pickup");
          } else if (a.t >= 1.1 && !a.bolted) {
            a.bolted = true;
            this.emit("bolt");
          }
        }
        // The tally runs on game time, so it is the same on every run.
        const y = this.tally,
          Y = T.tally;
        if (y && y.open) this.shopT += dt;
        else if (y && y.done) {
          if (!y.skipped && (y.wait += dt) >= Y.autoOpen) this.openShop();
        } else if (y && this.serviceT >= Y.delay) {
          const before = y.t;
          y.t = Math.min(y.duration, y.t + dt);
          const reached = (at) => before < at && y.t >= at;
          for (const l of y.lines)
            if (l.key === "target" && reached(l.start + Y.type))
              this.emit("chime");
          if (reached(y.totalStart + Y.type)) this.emit("total");
          const counting = y.lines.some(
            (l) =>
              l.credits > 0 &&
              y.t > l.start + Y.type &&
              y.t < l.start + Y.type + Y.count,
          );
          if (counting && y.t >= y.nextTick) {
            this.emit("tick");
            y.nextTick = y.t + Y.tick;
          }
          if (y.t >= y.duration) y.done = true;
        }
        return;
      }
      if (this.mode === "countdown") {
        this.count -= dt;
        const n = Math.ceil(this.count);
        if (n > 0 && n !== this.prevCount) {
          this.prevCount = n;
          this.emit("count");
        }
        if (this.count <= 0) {
          this.mode = "play";
          this.say("GO!", "go");
        }
        return;
      }
      if (this.mode === "retry") {
        const before = Math.ceil(this.retryT);
        this.retryT -= dt;
        if (this.retryT <= 0) this.giveUp();
        else if (Math.ceil(this.retryT) !== before) this.emit("count");
        return;
      }
      if (this.mode !== "play") return;
      this.playClock += dt;
      const p = this.p,
        s = this.stat,
        t = this.track;
      // A key is down or up, so the steering eases toward it over the
      // vehicle's ramp time. Everything below steers by `turn`.
      const weight = this.weight,
        slew = dt / weight.ramp;
      p.steer =
        analog || !(weight.ramp > 0)
          ? control
          : p.steer + clamp(control - p.steer, -slew, slew);
      const turn = p.steer;
      // Side thrusters: a puff when steering starts or swaps sides.
      const J = T.thruster,
        size = Math.abs(control),
        side =
          size > J.startAt
            ? Math.sign(control)
            : size < J.stopAt
              ? 0
              : p.thrust;
      p.puffWait -= dt;
      if (side && side !== p.thrust && p.puffWait <= 0) {
        this.puff(
          side,
          p.thrustWas === -side && p.thrustIdle < J.reverseWithin,
        );
        p.puffWait = J.minGap;
      }
      p.thrust = side;
      if (side) {
        p.thrustWas = side;
        p.thrustIdle = 0;
      } else p.thrustIdle += dt;
      const seg = t.segAt(p.z);
      let want = seg.type === "tube";
      if (want && !p.tube) {
        p.a = Math.atan2(Math.max(T.tunnel.entryMinY, p.sy), p.x);
        p.w = (-p.vx / RS) * T.tunnel.entrySpin;
        p.tube = true;
        p.h = 0;
        p.vh = 0;
      }
      if (!want && p.tube) {
        p.x = clamp(
          RS * Math.cos(p.a),
          -this.roadLimit(p.z),
          this.roadLimit(p.z),
        );
        p.vx = -RS * Math.sin(p.a) * p.w;
        p.h = Math.max(
          0,
          t.roadSurface(p.z, p.x) - (R - RS) - RS * Math.sin(p.a),
        );
        p.vh = -RS * Math.cos(p.a) * p.w;
        // Keep the craft's tilt and let it level out as it drops to the road.
        p.roll = angle(p.a, PI / 2);
        p.tube = false;
      }
      const path = t.path(p.z),
        speedRatio = p.v / s.speed;
      if (p.tube) {
        const bend = clamp(path.bend * T.tunnel.bendScale, -1, 1);
        const q = T.tunnel;
        // Steering: stronger with speed, so only a boosted craft can carry
        // itself over the ceiling on a straight.
        const speedGain = Math.pow(speedRatio, q.steerSpeedPower);
        const above = Math.abs(angle(p.a, PI / 2)) - PI / 2;
        const grip =
          above > 0
            ? lerp(
                1,
                Math.min(1, q.ceilingGrip * speedGain),
                TR.smooth(above / q.ceilingGripSpan),
              )
            : 1;
        const steer =
          -turn *
          q.steerForce *
          Math.pow(s.handling, q.handlingPower) *
          Math.max(q.steerMinFactor, speedGain) *
          grip;
        // Bends push toward the outside wall (a right-hand bend pushes left).
        // The push is capped so that by itself it holds the craft just short
        // of vertical; steering adds to it or fights it.
        const push = TR.bendPush(bend, speedRatio);
        const a =
          steer +
          push -
          q.floorPull * Math.sin(p.a - PI / 2) -
          p.w * lerp(weight.tunnelCoast, q.dampSteer, Math.abs(turn));
        p.w = clamp(p.w + a * dt, -q.maxSpin, q.maxSpin);
        // Weight: turning away from the floor is capped; falling back is not.
        if (p.w * angle(p.a, PI / 2) >= 0)
          p.w = clamp(p.w, -weight.climbSpin, weight.climbSpin);
        // No clamp: the angle wraps, so the craft can cross the ceiling.
        p.a = PI / 2 + angle(p.a + p.w * dt, PI / 2);
        // Exit funnel: guide walls hold the craft within `wall` of the floor
        // and, as they close in, carry it down. Meeting one while turning
        // outward fast is a scrape.
        const wall = t.funnelAt(p.z),
          off = angle(p.a, PI / 2);
        if (Math.abs(off) > wall) {
          const side = Math.sign(off),
            F = q.exitFunnel;
          p.a = PI / 2 + side * wall;
          if (p.w * side > 0) {
            if (p.w * side > F.hitSpin && !p.funnelHit) {
              p.v *= F.hitSlow;
              this.shake = Math.max(this.shake, 2);
              this.burst(
                p.z,
                t.rs(p.z) * Math.cos(p.a) - side * 10,
                t.rs(p.z) * Math.sin(p.a),
                "#ffd27a",
                10,
              );
            }
            p.w = 0;
          }
          p.funnelHit = true;
        } else p.funnelHit = false;
        p.sx = t.rs(p.z) * Math.cos(p.a);
        p.sy = t.rs(p.z) * Math.sin(p.a);
      } else {
        p.vx +=
          turn *
          (p.h > T.flat.airborneAbove
            ? T.flat.airSteerAccel
            : T.flat.steerAccel) *
          s.handling *
          dt;
        p.vx *= Math.exp(
          -lerp(weight.roadCoast, T.flat.dampSteer, Math.abs(turn)) * dt,
        );
        p.vx = clamp(
          p.vx,
          -T.flat.maxSideSpeed * s.handling,
          T.flat.maxSideSpeed * s.handling,
        );
        p.x += p.vx * dt;
        const limit = this.roadLimit(p.z);
        if (Math.abs(p.x) > limit) {
          p.x = clamp(p.x, -limit, limit);
          if (Math.abs(p.vx) > T.flat.wallHitSpeed && p.inv <= 0)
            this.damage({ kind: "wall" }, T.damage.wall, T.damage.wallSlow);
          p.vx *= T.flat.wallRebound;
        }
        if (p.h > 0 || p.vh > 0) {
          p.vh -= T.fall.gravity * dt;
          p.h += p.vh * dt;
          if (p.h <= 0) {
            if (p.vh < T.fall.hardLanding) this.emit("land");
            p.h = 0;
            p.vh = 0;
          }
        }
        p.sx = p.x;
        p.sy = t.roadSurface(p.z, p.x) - (R - RS) - p.h;
        // A construction zone: off its clear lane, on the ground, the craft
        // is on the rough.
        const works = t.worksAt(p.z);
        p.rough =
          !!works && p.h < T.flat.airborneAbove && Math.abs(p.x - works.centre) > works.half;
        if (p.rough) {
          this.shake = Math.max(this.shake, T.works.shake);
          this.dustT = (this.dustT || 0) - dt;
          if (this.dustT <= 0) {
            this.dustT = T.works.dust;
            this.burst(p.z, p.sx, p.sy, T.works.rubble[1], 3);
          }
        }
        p.roll *= Math.exp(-dt * T.flat.levelRate);
      }
      // Body: it rolls into the turn and points its nose at it, following
      // on a spring that swings a little past. Positive is to the right.
      const body = T.body,
        rollTo =
          turn * body.rollSteer +
          (p.tube ? -p.w * body.rollTunnel : p.vx * body.rollRoad),
        yawTo =
          turn * body.yawSteer +
          (p.tube ? -p.w * body.yawTunnel : p.vx * body.yawRoad),
        drag = 2 * body.damping * Math.sqrt(body.spring);
      p.bankV += (body.spring * (rollTo - p.bank) - drag * p.bankV) * dt;
      p.bank += p.bankV * dt;
      p.yawV += (body.spring * (yawTo - p.yaw) - drag * p.yawV) * dt;
      p.yaw += p.yawV * dt;
      const boosted = p.boost > 0;
      p.boost = Math.max(0, p.boost - dt);
      if (!p.boost) p.boostChain = 0;
      p.inv = Math.max(0, p.inv - dt);
      p.cool -= dt;
      // Target speed: cruise; while boosted, the boost multiple, easing back
      // to cruise over the last `decay` seconds.
      const B = T.boost,
        target =
          s.speed *
          (boosted
            ? 1 + (B.multiplier - 1) * Math.min(1, p.boost / B.decay)
            : 1) *
          (p.rough && !p.tube ? T.works.slow : 1);
      // Acceleration: the ship's own; a boost adds enough to reach full boost
      // speed from cruise in `ramp`; after an armoured crash it is held down
      // so that the climb back to cruise takes about `recovery` seconds.
      let accel = s.accel;
      if (boosted)
        accel = Math.max(accel, ((B.multiplier - 1) * s.speed) / B.ramp);
      else if (p.crash > 0) {
        accel = p.crashAccel;
        p.crash = p.v >= s.speed ? 0 : p.crash - dt;
      }
      if (boosted) p.crash = 0;
      p.v += clamp(target - p.v, -T.speed.brake * dt, accel * dt);
      const old = p.z;
      p.z += p.v * dt;
      this.takeFork(old);
      // Set pieces are called out once, a little before they begin.
      for (const o of this.objects)
        if (
          o.kind === "callout" &&
          !o.used &&
          p.z >= o.z - T.callout.lead
        ) {
          o.used = true;
          this.say(o.text);
        }
      this.time -= dt;
      this.score += p.v * dt * 0.025;
      // Camera. In a tube, camRollFactor chooses between rolling with the
      // craft (1) and staying level while shifting toward the craft (0).
      const roll = T.camRollFactor,
        around = angle(p.a, PI / 2);
      this.camRoll +=
        angle(
          p.tube ? -around * roll : p.bank * T.camera.flatRoll,
          this.camRoll,
        ) *
        (1 - Math.exp(-dt * T.camera.rollRate));
      // On the road the view follows `sideFollow` of the craft's sideways
      // position near the centre line, and more toward the rails, so that
      // the craft's side is never further than `sideReach` from the centre
      // of the view: the whole craft stays on screen. The view arrives a
      // little after the craft does (sideRate), but never lets it past that.
      const room = Math.max(1, T.camera.sideReach - this.halfWidth),
        shown = room * Math.tanh(((1 - T.camera.sideFollow) * p.x) / room);
      this.camX = lerp(
        this.camX,
        p.tube ? (1 - roll) * p.sx * T.camera.tubeSideFollow : p.x - shown,
        1 - Math.exp(-dt * T.camera.sideRate),
      );
      if (!p.tube) this.camX = clamp(this.camX, p.x - room, p.x + room);
      this.camLift = lerp(
        this.camLift,
        p.tube
          ? (1 - roll) * (this.track.rs(p.z) - p.sy) * T.camera.tubeLiftFollow
          : p.h * T.camera.liftFollow,
        1 - Math.exp(-dt * T.camera.liftRate),
      );
      if (fire) this.fire();
      const shockStart = this.shockT;
      this.shockT = Math.max(0, this.shockT - dt);
      this.shockShow = Math.max(0, this.shockShow - dt);
      if (shockStart > 0) {
        const front = this.shockFront();
        for (const o of this.objects)
          if (!o.dead && o.z >= old - 30 && o.z < front) {
            if (
              ["drone", "block", "armored", "flyer", "mine", "chaser", "crawler"].includes(o.kind)
            )
              this.destroy(o, true);
            else if (o.kind === "shot") o.dead = true;
          }
      }
      for (const o of this.objects) {
        if (o.dead) continue;
        if (o.move) {
          // Traffic drives on once the craft is near, until it is passed.
          if (!o.awake && o.z - p.z < o.wake) o.awake = true;
          if (o.awake && o.z > p.z - 300 && o.z < o.until) {
            // It stops at the end of its stretch, never a step past it.
            o.z = Math.min(o.until, o.z + o.move * s.speed * dt);
            if (o.changes) this.laneChange(o);
            t.place(o);
            if (o.mines) this.dropMine(o, o.move * s.speed * dt);
          }
        } else if (o.kind === "flyer") {
          if (this.flyer(o, dt)) continue;
        } else if (o.kind === "chaser") {
          if (this.chaser(o, dt)) continue;
        } else if (o.kind === "crawler") {
          this.crawler(o);
        } else if (o.kind === "shot") {
          this.shot(o, old, dt);
          continue;
        }
        if (o.z > p.z + 10 || o.z + (o.len || 0) < old - 10) {
          if (
            o.kind === "star" &&
            o.z < old - T.radius.starMissed &&
            !o.missed
          ) {
            o.missed = true;
            this.chain = 0;
          }
          continue;
        }
        const dist = Math.hypot(p.sx - o.x, p.sy - o.y),
          same = p.tube === (o.env === "tube");
        switch (o.kind) {
          case "star":
            if (dist < T.radius.star) {
              o.dead = true;
              this.stars++;
              this.chain++;
              this.score +=
                T.score.star *
                (1 +
                  Math.min(
                    T.score.chainMax,
                    Math.floor(this.chain / T.score.chainStep),
                  ));
              this.emit("star");
            }
            break;
          case "boost":
            if (!o.used && same && dist < T.radius.boost) {
              o.used = true;
              // Start the hold again, and count the pad in the chain.
              p.boost = this.boostTime;
              p.boostChain = (p.boostChain || 0) + 1;
              this.bestChain = Math.max(this.bestChain || 0, p.boostChain);
              this.boosts++;
              this.score += T.boost.padScore * p.boostChain;
              this.popupAtCraft(T.boost.padScore * p.boostChain);
              this.say(
                p.boostChain > 1 ? "HYPERSPEED X" + p.boostChain : "HYPERSPEED",
                "boost",
              );
            }
            break;
          case "shock":
            if (dist < T.radius.shock) {
              o.dead = true;
              this.charges = Math.min(T.shock.maxCharges, this.charges + 1);
              this.say("SHOCKWAVE +1", "pickup");
            }
            break;
          case "gate":
            if (!o.used) {
              o.used = true;
              // Outside the opening? Judged by the craft's sides, with the
              // shared gate geometry (TR.gateOpening).
              const outside = !TR.gatePasses(
                TR.gateOpening(t, o),
                p.tube ? angle(p.a, PI / 2) : p.x,
                this.halfWidth,
              );
              if (same && outside && p.h < T.radius.gateClearHeight) {
                this.damage(o, T.damage.gate);
              } else {
                // The bonus for a clean pass.
                this.score += 100;
                this.popupAtCraft(100);
              }
            }
            break;
          case "drone":
          case "block":
          case "armored":
          case "mine":
          case "crawler":
          case "chaser":
            if (o.kind === "chaser" && o.state === "behind") break;
            if (
              !o.used &&
              same &&
              dist <
                (o.kind === "drone" || o.kind === "mine" || o.kind === "crawler"
                  ? T.radius.drone
                  : T.radius.block) &&
              p.h < T.radius.obstacleClearHeight
            ) {
              o.used = true;
              if (
                p.boost > 0 &&
                (o.kind !== "armored" || T.boost.passesBarriers)
              )
                this.destroy(o, true);
              else {
                this.damage(
                  o,
                  o.kind === "armored" ? T.damage.armored : T.damage.obstacle,
                  T.damage.obstacleSlow,
                );
                if (o.kind !== "armored") o.dead = true;
              }
            }
            break;
        }
      }
      for (const b of this.bullets) {
        const old = b.z;
        b.z += b.v * dt;
        b.t -= dt;
        if (b.t <= 0) continue;
        for (const o of this.objects) {
          if (
            o.dead ||
            !["drone", "block", "armored", "flyer", "mine", "chaser", "crawler"].includes(o.kind) ||
            (o.kind === "chaser" && o.state === "behind") ||
            o.z < old - 10 ||
            o.z > b.z + 10
          )
            continue;
          // Lasers reach up to a flyer: only its sideways position counts.
          if (
            o.kind === "flyer"
              ? o.awake && Math.abs(b.x - o.x) < T.radius.bulletBlock
              : Math.hypot(b.x - o.x, b.y - o.y) <
                (o.kind === "drone" || o.kind === "mine" || o.kind === "crawler"
                  ? T.radius.bulletDrone
                  : T.radius.bulletBlock)
          ) {
            b.t = 0;
            if (o.kind !== "armored") {
              o.hp -= s.damage;
              if (o.hp <= 0) this.destroy(o);
              else this.emit("hitlight");
            } else {
              this.burst(o.z, o.x, o.y, "#e7e8c9", 5);
              this.emit("hitlight");
            }
            break;
          }
        }
      }
      this.bullets = this.bullets.filter((b) => b.t > 0);
      for (const f of this.fx) {
        f.t -= dt;
        f.z += f.vz * dt;
        f.x += f.vx * dt;
        f.y += f.vy * dt;
      }
      this.fx = this.fx.filter((f) => f.t > 0);
      // Score numbers rise, stay ahead of the craft, and go.
      for (const f of this.popups) {
        const S = T.scorePopup;
        f.t -= dt;
        f.z = Math.max(f.z, p.z + S.ahead);
        if (f.tube) {
          const r = Math.hypot(f.x, f.y) || 1,
            k = Math.max(0, r - S.rise * dt) / r;
          f.x *= k;
          f.y *= k;
        } else f.y -= S.rise * dt;
      }
      this.popups = this.popups.filter((f) => f.t > 0);
      this.messageT = Math.max(0, this.messageT - dt);
      this.flash = Math.max(0, this.flash - dt * 1.8);
      this.shake *= Math.exp(-dt * 8);
      if (this.time <= 0) {
        this.time = 0;
        // A challenge stage ends when its clock runs out: a finish.
        if (t.challenge !== undefined) this.finish();
        else this.fail();
      } else if (p.z >= t.len) {
        p.z = t.len;
        this.finish();
      }
    }
  }
  Object.assign(TR, { Game });
})();
