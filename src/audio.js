/* Sound, all synthesized: no samples. Everything goes through a master
   compressor; some of it also through a generated reverb. */
(() => {
  class Audio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.musicTick = -1;
      this.musicStep = 0;
      this.demo = 0; // s left of the engine demo on the sound test screen
    }
    init() {
      if (this.ctx) {
        this.ctx.resume().catch(() => {});
        return;
      }
      try {
        const c = (this.ctx = new (window.AudioContext ||
          window.webkitAudioContext)());
        // Master: a compressor holds the loud and the quiet together.
        this.comp = c.createDynamicsCompressor();
        this.comp.threshold.value = -20;
        this.comp.knee.value = 12;
        this.comp.ratio.value = 4;
        this.comp.attack.value = 0.004;
        this.comp.release.value = 0.2;
        this.comp.connect(c.destination);
        this.master = c.createGain();
        this.master.gain.value = 0.25;
        this.master.connect(this.comp);
        // Two seconds of noise (seeded), reused by every noise sound.
        const length = c.sampleRate * 2;
        this.noiseBuffer = c.createBuffer(1, length, c.sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        let seed = 1989;
        for (let i = 0; i < length; i++) {
          seed = (seed * 1664525 + 1013904223) >>> 0;
          data[i] = seed / 2147483648 - 1;
        }
        // Reverb: a generated impulse, stereo noise dying away over 1.8 s.
        this.reverb = c.createConvolver();
        const tail = c.sampleRate * 1.8,
          impulse = c.createBuffer(2, tail, c.sampleRate);
        for (let ch = 0; ch < 2; ch++) {
          const d = impulse.getChannelData(ch);
          for (let i = 0; i < tail; i++) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            d[i] = (seed / 2147483648 - 1) * Math.pow(1 - i / tail, 3);
          }
        }
        this.reverb.buffer = impulse;
        this.wet = c.createGain();
        this.wet.gain.value = 0.35;
        this.reverb.connect(this.wet);
        this.wet.connect(this.master);
        this.buildEngine();
      } catch {}
    }
    // The engine, in three layers: a sub-bass sine an octave down, a
    // sawtooth through a low-pass filter whose corner drifts slowly, and a
    // band of noise for air that rises with speed. Pitch follows speed:
    // about 92 Hz at the Vector's cruise, as in the reference.
    buildEngine() {
      const c = this.ctx;
      this.eg = c.createGain();
      this.eg.gain.value = 0;
      this.eg.connect(this.master);
      this.sub = c.createOscillator();
      this.sub.type = "sine";
      const subGain = c.createGain();
      subGain.gain.value = 0.9;
      this.sub.connect(subGain);
      subGain.connect(this.eg);
      this.saw = c.createOscillator();
      this.saw.type = "sawtooth";
      this.sawFilter = c.createBiquadFilter();
      this.sawFilter.type = "lowpass";
      this.sawFilter.Q.value = 6;
      this.sawFilter.frequency.value = 400;
      const sawGain = c.createGain();
      sawGain.gain.value = 0.35;
      this.saw.connect(this.sawFilter);
      this.sawFilter.connect(sawGain);
      sawGain.connect(this.eg);
      // Filter movement: a slow wobble on the corner.
      this.lfo = c.createOscillator();
      this.lfo.frequency.value = 0.7;
      const lfoDepth = c.createGain();
      lfoDepth.gain.value = 140;
      this.lfo.connect(lfoDepth);
      lfoDepth.connect(this.sawFilter.frequency);
      this.air = c.createBufferSource();
      this.air.buffer = this.noiseBuffer;
      this.air.loop = true;
      this.airFilter = c.createBiquadFilter();
      this.airFilter.type = "bandpass";
      this.airFilter.Q.value = 0.8;
      this.airFilter.frequency.value = 900;
      this.airGain = c.createGain();
      this.airGain.gain.value = 0.05;
      this.air.connect(this.airFilter);
      this.airFilter.connect(this.airGain);
      this.airGain.connect(this.eg);
      for (const n of [this.sub, this.saw, this.lfo, this.air]) n.start();
    }
    // Where a sound goes: dry to the master, and some to the reverb.
    out(node, wet = 0) {
      node.connect(this.master);
      if (wet > 0) {
        const send = this.ctx.createGain();
        send.gain.value = wet;
        node.connect(send);
        send.connect(this.reverb);
      }
    }
    tone(a, b, d = 0.13, vol = 0.15, type = "square", delay = 0, wet = 0) {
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
      this.out(g, wet);
      o.start(t);
      o.stop(t + d + 0.01);
    }
    // A burst of filtered noise: `attack` s up to `vol`, then an exponential
    // fall over `decay` s. `filter` is a BiquadFilter type; its corner moves
    // from `freq` to `to` over the sound.
    noise(vol, attack, decay, filter = "highpass", freq = 2000, delay = 0, wet = 0, to = freq) {
      if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
      const c = this.ctx,
        t = c.currentTime + delay,
        src = c.createBufferSource(),
        f = c.createBiquadFilter(),
        g = c.createGain();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      f.type = filter;
      f.frequency.setValueAtTime(freq, t);
      f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + attack + decay);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0005, t + attack + decay);
      src.connect(f);
      f.connect(g);
      this.out(g, wet);
      src.start(t);
      src.stop(t + attack + decay + 0.02);
    }
    // A short metallic ping: two inharmonic partials that die fast.
    ping(f, vol = 0.1, delay = 0) {
      this.tone(f, f, 0.12, vol, "sine", delay, 0.25);
      this.tone(f * 2.76, f * 2.76, 0.07, vol * 0.5, "sine", delay, 0.25);
      this.tone(f * 5.4, f * 5.4, 0.04, vol * 0.25, "sine", delay);
    }
    // A sub thump and a long low tail: every explosion.
    boom(size = 1) {
      this.tone(95, 32, 0.38 * size, 0.3 * size, "sine");
      this.noise(0.3 * size, 0.005, 0.25, "bandpass", 900, 0, 0.3, 300);
      this.noise(0.22 * size, 0.01, 1.2 * size, "lowpass", 600, 0, 0.5, 80);
    }
    event(e, g) {
      switch (e.type) {
        case "laser":
          // A punchy downward zap with a crack of noise.
          this.tone(1400, 170, 0.09, 0.09, "square", 0, 0.12);
          this.noise(0.12, 0.002, 0.03, "highpass", 3500);
          break;
        case "shot": // a flyer firing: lower and buzzier than ours
          this.tone(700, 120, 0.16, 0.08, "sawtooth", 0, 0.2);
          break;
        case "star":
          // A short metallic ping; the same pitch every time.
          this.ping(1320, 0.09);
          break;
        case "checkpoint":
        case "pickup":
          this.ping(880, 0.11);
          this.ping(1175, 0.08, 0.06);
          break;
        case "boost":
          // A heavy surge: a swelling sub, a rising filtered saw and a rush
          // of noise, as in the reference's buzz and rush.
          this.tone(48, 96, 0.7, 0.25, "sine");
          this.noise(0.28, 0.15, 0.9, "lowpass", 400, 0, 0.3, 5000);
          this.tone(110, 220, 0.6, 0.1, "sawtooth", 0, 0.2);
          break;
        case "shock":
          // Noise across the range at once, the middle fading within a
          // second, the hiss in about 2 s, a low rumble for about 2.6 s
          // (reference), on a deep thump.
          this.boom(1.4);
          this.noise(0.25, 0.01, 0.9, "bandpass", 1000, 0, 0.4);
          this.noise(0.15, 0.01, 2.2, "highpass", 4000, 0, 0.4);
          this.noise(0.35, 0.02, 2.6, "lowpass", 300);
          break;
        case "explode":
          this.boom(1);
          break;
        case "hit":
          this.boom(0.8);
          this.tone(300, 90, 0.18, 0.12, "sawtooth");
          break;
        case "hitlight":
          this.tone(520, 260, 0.05, 0.07, "square");
          break;
        case "mine": // a truck dropping a mine: a heavy clank
          this.tone(180, 120, 0.12, 0.14, "square", 0, 0.2);
          this.ping(420, 0.08, 0.02);
          break;
        case "chaser": // a chaser coming up behind: a rising whine
          this.tone(220, 660, 0.7, 0.08, "sawtooth", 0, 0.3);
          this.noise(0.12, 0.3, 0.5, "bandpass", 600, 0, 0.2, 2400);
          break;
        case "count":
          this.tone(420, 420, 0.15, 0.12, "square", 0, 0.2);
          break;
        case "go":
          this.tone(840, 840, 0.3, 0.14, "square", 0, 0.3);
          break;
        case "land":
          this.tone(110, 50, 0.1, 0.12, "sine");
          break;
        case "finish":
          // Short metallic chord, not an arpeggio: all at once, twice.
          for (const delay of [0, 0.2])
            for (const f of [523, 659, 784]) this.ping(f, 0.08, delay);
          break;
        case "fail":
          this.tone(350, 45, 0.9, 0.15, "sawtooth", 0, 0.4);
          this.boom(0.6);
          break;
        case "warning": // hull breach: two low beeps
          this.tone(240, 200, 0.14, 0.12, "square");
          this.tone(240, 200, 0.14, 0.12, "square", 0.2);
          break;
        case "install":
          this.tone(130, 240, 0.38, 0.1, "sawtooth", 0, 0.2);
          break;
        case "bolt":
          for (let i = 0; i < 4; i++)
            this.tone(260, 100, 0.07, 0.13, "square", i * 0.075);
          break;
        case "tick": // a tally line counting up
          this.tone(1250, 1250, 0.022, 0.045, "square");
          break;
        case "chime": // the star target bonus
          this.ping(880, 0.1);
          this.ping(1320, 0.1, 0.11);
          break;
        case "total": // the total landing in the balance
          this.boom(0.5);
          this.ping(392, 0.09);
          break;
        case "thrust": // a side thruster: a soft puff of air
          this.noise(0.05, 0.015, 0.12, "bandpass", 1400);
          break;
        case "thrustback": // reversing a turn: a little more of it
          this.noise(0.075, 0.015, 0.17, "bandpass", 1100);
          break;
        case "engine": // the sound test: the engine revving up and down
          this.demo = 2.5;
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
        const now = this.ctx.currentTime;
        this.master.gain.setTargetAtTime(g.sound ? 0.25 : 0, now, 0.05);
        // The engine runs in play, and on the sound test while its demo
        // lasts (revving from idle to boost and back).
        this.demo = Math.max(0, this.demo - 1 / 60);
        const demo = this.demo > 0,
          speed = demo
            ? 1200 * (0.4 + 1.1 * Math.sin((Math.PI * (2.5 - this.demo)) / 2.5))
            : g.p.v,
          share = speed / 1200;
        this.eg.gain.setTargetAtTime(
          g.mode === "play" || demo ? 0.16 : 0,
          now,
          0.08,
        );
        const pitch = Math.max(14, speed * 0.0767);
        this.saw.frequency.setTargetAtTime(pitch, now, 0.04);
        this.sub.frequency.setTargetAtTime(pitch / 2, now, 0.04);
        this.sawFilter.frequency.setTargetAtTime(250 + pitch * 4.5, now, 0.06);
        this.airFilter.frequency.setTargetAtTime(500 + 900 * share, now, 0.1);
        this.airGain.gain.setTargetAtTime(0.02 + 0.08 * share, now, 0.1);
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
