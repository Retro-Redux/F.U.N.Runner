(() => {
  class Audio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.lastStar = 0;
      this.musicTick = -1;
      this.musicStep = 0;
    }
    init() {
      if (this.ctx) {
        this.ctx.resume().catch(() => {});
        return;
      }
      try {
        this.ctx = new (window.AudioContext || window.webkitAudioContext)();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.2;
        this.master.connect(this.ctx.destination);
        this.engine = this.ctx.createOscillator();
        this.engine.type = "sawtooth";
        this.eg = this.ctx.createGain();
        this.eg.gain.value = 0;
        // Engine: a buzzy tone whose 5th and 6th harmonics stand out, as in
        // the reference recording. A band-pass filter follows them as the
        // pitch moves; a little unfiltered low end keeps it full.
        this.engineBand = this.ctx.createBiquadFilter();
        this.engineBand.type = "bandpass";
        this.engineBand.frequency.value = 500;
        this.engineBand.Q.value = 1.6;
        const low = this.ctx.createBiquadFilter();
        low.type = "lowpass";
        low.frequency.value = 180;
        const lowGain = this.ctx.createGain();
        lowGain.gain.value = 0.35;
        this.engine.connect(this.engineBand);
        this.engineBand.connect(this.eg);
        this.engine.connect(low);
        low.connect(lowGain);
        lowGain.connect(this.eg);
        this.eg.connect(this.master);
        this.engine.start();
        // Two seconds of white noise, reused by every noise burst.
        const length = this.ctx.sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(
          1,
          length,
          this.ctx.sampleRate,
        );
        const data = this.noiseBuffer.getChannelData(0);
        let seed = 1989;
        for (let i = 0; i < length; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          data[i] = seed / 2147483648 - 1;
        }
      } catch {}
    }
    tone(a, b, d = 0.13, vol = 0.15, type = "square", delay = 0) {
      if (!this.ctx || !this.enabled) return;
      const c = this.ctx,
        t = c.currentTime + delay,
        o = c.createOscillator(),
        g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(a, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, b), t + d);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + d);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + d + 0.01);
    }
    // A burst of filtered noise. `attack` s up to `vol`, then an exponential
    // fall over `decay` s. `filter` is a BiquadFilter type, `freq` its corner.
    noise(vol, attack, decay, filter = "highpass", freq = 2000, delay = 0) {
      if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
      const c = this.ctx,
        t = c.currentTime + delay,
        src = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      f.type = filter;
      f.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0005, t + attack + decay);
      src.connect(f);
      f.connect(g);
      g.connect(this.master);
      src.start(t);
      src.stop(t + attack + decay + 0.02);
    }
    event(e, g) {
      switch (e.type) {
        case "laser":
          this.tone(850, 210, 0.07, 0.055);
          break;
        case "star":
          this.tone(
            600 + Math.min(g.chain, 24) * 32,
            1050 + g.chain * 25,
            0.09,
            0.11,
            "triangle",
          );
          break;
        case "boost":
          // Reference: a flat buzz of about 0.2 s, then a bright rush of
          // noise that peaks about 0.3 s after the pad, is 20 dB down 0.6 s
          // later and gone in about 1.2 s.
          this.tone(620, 600, 0.2, 0.1, "sawtooth");
          this.noise(0.3, 0.1, 1.0, "highpass", 1800, 0.2);
          break;
        case "shock":
          // Reference: noise across the whole range at once. The middle
          // fades within a second, the hiss in about 2 s, and a low rumble
          // carries on for about 2.6 s.
          this.noise(0.34, 0.01, 0.9, "bandpass", 1000);
          this.noise(0.2, 0.01, 2.2, "highpass", 4000);
          this.noise(0.5, 0.02, 2.6, "lowpass", 300);
          this.tone(110, 40, 0.55, 0.2, "sawtooth");
          break;
        case "hit":
        case "explode":
          this.tone(150, 40, 0.24, 0.18, "sawtooth");
          break;
        case "hitlight":
          this.tone(340, 160, 0.05, 0.07);
          break;
        case "count":
          this.tone(420, 420, 0.15);
          break;
        case "go":
          this.tone(820, 820, 0.25);
          break;
        case "land":
          this.tone(110, 50, 0.1, 0.1, "triangle");
          break;
        case "finish":
          for (let i = 0; i < 4; i++)
            this.tone(
              440 * 1.26 ** i,
              440 * 1.26 ** i,
              0.2,
              0.12,
              "triangle",
              i * 0.12,
            );
          break;
        case "fail":
          this.tone(350, 45, 0.8, 0.15, "sawtooth");
          break;
        case "checkpoint":
        case "pickup":
          this.tone(530, 1060, 0.14, 0.13, "triangle");
          break;
        case "warning": // hull breach: two low beeps
          this.tone(240, 200, 0.14, 0.12, "square");
          this.tone(240, 200, 0.14, 0.12, "square", 0.2);
          break;
        case "install":
          this.tone(130, 240, 0.38, 0.1, "sawtooth");
          break;
        case "bolt":
          for (let i = 0; i < 4; i++)
            this.tone(260, 100, 0.07, 0.13, "square", i * 0.075);
          break;
        case "shot": // a flyer firing
          this.tone(520, 180, 0.13, 0.07, "square");
          break;
        case "tick": // a tally line counting up
          this.tone(1250, 1250, 0.022, 0.045, "square");
          break;
        case "chime": // the star target bonus
          this.tone(880, 880, 0.14, 0.11, "triangle");
          this.tone(1320, 1320, 0.22, 0.11, "triangle", 0.11);
          break;
        case "total": // the total landing in the balance
          this.tone(196, 98, 0.4, 0.2, "sawtooth");
          this.tone(392, 392, 0.3, 0.09, "triangle");
          break;
        case "thrust": // a side thruster: a soft puff of air
          this.noise(0.05, 0.015, 0.12, "bandpass", 1400);
          break;
        case "thrustback": // reversing a turn: a little more of it
          this.noise(0.075, 0.015, 0.17, "bandpass", 1100);
          break;
        case "deny":
          this.tone(160, 120, 0.1);
          break;
        default:
          this.tone(500, 650, 0.065, 0.06, "triangle");
      }
    }
    update(g) {
      this.enabled = g.sound;
      if (this.master) {
        this.master.gain.setTargetAtTime(
          g.sound ? 0.2 : 0,
          this.ctx.currentTime,
          0.05,
        );
        this.eg.gain.setTargetAtTime(
          g.mode === "play" ? 0.1 : 0,
          this.ctx.currentTime,
          0.08,
        );
        // Reference: the engine's pitch rises in step with speed, about
        // 92 Hz at cruise and 126 Hz boosted (1.4 times cruise). Here that
        // is 92 Hz at the Vector's cruise of 1200 u/s.
        const pitch = Math.max(14, g.p.v * 0.0767);
        this.engine.frequency.setTargetAtTime(
          pitch,
          this.ctx.currentTime,
          0.04,
        );
        this.engineBand.frequency.setTargetAtTime(
          pitch * 5.5,
          this.ctx.currentTime,
          0.04,
        );
      }
      if (this.ctx && g.sound && g.mode === "play") {
        const tick = Math.floor(g.clock * 8);
        if (tick !== this.musicTick) {
          this.musicTick = tick;
          const step = this.musicStep++ % 32,
            notes = [
              55, 55, 65.41, 55, 82.41, 55, 73.42, 65.41, 49, 49, 58.27, 49,
              73.42, 49, 65.41, 58.27,
            ];
          const f = notes[Math.floor(step / 2)];
          // Reference: a low thump about every quarter second under a steady
          // tick twice as fast, at roughly 115 to 125 beats a minute. The
          // notes here are our own.
          if (step % 2 === 0) {
            this.tone(f, f, 0.11, 0.045, "triangle");
            this.tone(95, 38, 0.09, 0.05, "sine");
          }
          this.noise(step % 2 ? 0.012 : 0.02, 0.003, 0.035, "highpass", 6000);
        }
      } else this.musicTick = -1;
      for (const e of g.events) this.event(e, g);
      g.events.length = 0;
    }
  }
  TR.Audio = Audio;
})();
