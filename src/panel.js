/* Hidden tuning panel: live sliders over TR.TUNING, for playtesting only.
   The backtick key shows and hides it. Nothing here is saved. */
(() => {
  const T = TR.TUNING;
  // Each row: [path in TUNING, label, lowest, highest, step].
  const perVehicle = (name) => ({
    title: name + " WEIGHT",
    rows: [
      [`weight.${name}.ramp`, "steering ramp, s", 0, 0.4, 0.01],
      [`weight.${name}.roadCoast`, "road coast damping", 0, 12, 0.1],
      [`weight.${name}.tunnelCoast`, "tunnel coast damping", 0, 12, 0.1],
      [`weight.${name}.climbSpin`, "tunnel climb speed cap, rad/s", 0.3, 6, 0.05],
    ],
  });
  const GROUPS = [
    ...TR.SHIPS.map((s) => perVehicle(s.name)),
    {
      title: "CAMERA",
      rows: [
        ["camera.sideFollow", "road side follow", 0, 1, 0.01],
        ["camera.sideReach", "road side reach (on screen)", 40, 140, 1],
        ["camera.tubeSideFollow", "tunnel side follow", 0, 1, 0.01],
        ["camera.sideRate", "side follow rate (lag)", 1, 20, 0.5],
        ["camera.flatRoll", "camera roll on road", 0, 1, 0.01],
      ],
    },
    {
      title: "BODY",
      rows: [
        ["body.rollSteer", "roll at full steer", 0, 0.8, 0.01],
        ["body.rollRoad", "roll per road side speed", 0, 0.003, 0.0001],
        ["body.rollTunnel", "roll per tunnel spin", 0, 0.15, 0.005],
        ["body.yawSteer", "nose yaw at full steer", 0, 0.5, 0.01],
        ["body.yawRoad", "yaw per road side speed", 0, 0.002, 0.0001],
        ["body.yawTunnel", "yaw per tunnel spin", 0, 0.1, 0.005],
        ["body.spring", "body spring", 20, 400, 5],
        ["body.damping", "body damping (low rocks)", 0.1, 1.2, 0.05],
        ["body.rollLift", "roll about the low side", 0, 1, 0.05],
      ],
    },
    {
      title: "STEERING FORCE",
      rows: [
        ["flat.steerAccel", "road steer force", 400, 3000, 10],
        ["flat.dampSteer", "road damping, steering", 0, 12, 0.1],
        ["flat.maxSideSpeed", "road top side speed", 100, 500, 5],
        ["tunnel.steerForce", "tunnel steer force", 5, 60, 0.1],
        ["tunnel.dampSteer", "tunnel damping, steering", 0, 12, 0.1],
      ],
    },
  ];
  const ROWS = GROUPS.flatMap((g) => g.rows).map(
    ([path, label, min, max, step]) => ({ path, label, min, max, step }),
  );
  const read = (path) => path.split(".").reduce((o, k) => o[k], T);
  const write = (path, value) => {
    const keys = path.split("."),
      last = keys.pop();
    keys.reduce((o, k) => o[k], T)[last] = value;
  };
  // The values as shipped, taken once, for the reset.
  const DEFAULTS = Object.fromEntries(ROWS.map((r) => [r.path, read(r.path)]));
  // The panel's values, nested the way TUNING is, ready to paste back.
  const values = () => {
    const out = {};
    for (const { path } of ROWS) {
      const keys = path.split("."),
        last = keys.pop();
      keys.reduce((o, k) => (o[k] ??= {}), out)[last] = read(path);
    }
    return out;
  };
  const reset = () => {
    for (const { path } of ROWS) write(path, DEFAULTS[path]);
  };
  // Round to the row's step, so that 0.30000000000000004 reads 0.3.
  const tidy = (row, value) => {
    const places = (String(row.step).split(".")[1] || "").length;
    return Number(TR.clamp(value, row.min, row.max).toFixed(places));
  };
  const CSS = {
    panel:
      "position:fixed;top:0;right:0;width:300px;max-height:100vh;" +
      "overflow:auto;box-sizing:border-box;padding:8px 10px;" +
      "background:rgba(9,14,23,.92);color:#dfe8ea;z-index:10;" +
      "font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;" +
      "border-left:1px solid #344957",
    title: "margin:8px 0 3px;color:#efc471;letter-spacing:1px",
    row: "display:grid;grid-template-columns:1fr 56px;gap:0 6px;margin:2px 0",
    slider: "grid-column:1/3;width:100%;margin:0",
    value: "text-align:right;color:#9fe0d0",
    button:
      "font:inherit;margin:8px 6px 0 0;padding:3px 8px;cursor:pointer;" +
      "background:#22323e;color:#f4ead3;border:1px solid #547386",
    json:
      "display:block;width:100%;height:70px;margin-top:8px;" +
      "box-sizing:border-box;font:inherit;background:#0d151f;" +
      "color:#a5bbc5;border:1px solid #344957",
  };
  class TuningPanel {
    constructor(doc, nav) {
      this.doc = doc;
      this.nav = nav;
      this.el = null; // built the first time it is shown
      this.inputs = {};
      this.shown = false;
    }
    make(tag, style, text) {
      const el = this.doc.createElement(tag);
      if (style) el.style.cssText = style;
      if (text !== undefined) el.textContent = text;
      return el;
    }
    build() {
      const el = (this.el = this.make("div", CSS.panel));
      el.id = "tuning-panel";
      el.appendChild(
        this.make("div", "color:#f4ead3", "TUNING (` hides) - not saved"),
      );
      for (const group of GROUPS) {
        el.appendChild(this.make("div", CSS.title, group.title));
        for (const [path, label] of group.rows) {
          const row = ROWS.find((r) => r.path === path),
            box = this.make("label", CSS.row),
            value = this.make("span", CSS.value),
            slider = this.make("input", CSS.slider);
          slider.type = "range";
          slider.min = row.min;
          slider.max = row.max;
          slider.step = row.step;
          slider.dataset.path = path;
          slider.addEventListener("input", () => {
            write(path, tidy(row, Number(slider.value)));
            this.refresh();
          });
          // Hand the keys back to the game once the slider is let go.
          slider.addEventListener("change", () => slider.blur());
          box.append(this.make("span", "", label), value, slider);
          el.appendChild(box);
          this.inputs[path] = { slider, value };
        }
      }
      const resetButton = this.make("button", CSS.button, "RESET"),
        copyButton = this.make("button", CSS.button, "COPY VALUES");
      resetButton.id = "tuning-reset";
      copyButton.id = "tuning-copy";
      this.note = this.make("span", "color:#9fe0d0");
      this.json = this.make("textarea", CSS.json);
      this.json.readOnly = true;
      resetButton.addEventListener("click", () => {
        reset();
        this.refresh();
        resetButton.blur();
      });
      copyButton.addEventListener("click", () => {
        this.copy();
        copyButton.blur();
      });
      el.append(resetButton, copyButton, this.note, this.json);
      this.doc.body.appendChild(el);
    }
    refresh() {
      for (const { path } of ROWS) {
        const now = read(path),
          { slider, value } = this.inputs[path];
        slider.value = now;
        value.textContent = String(now);
        value.style.color = now === DEFAULTS[path] ? "#9fe0d0" : "#ffb86b";
      }
      this.json.value = JSON.stringify(values(), null, 1);
      this.note.textContent = "";
    }
    // Put the values on the clipboard as JSON. They are always in the text
    // box as well, in case the browser refuses.
    copy() {
      const text = JSON.stringify(values(), null, 1);
      this.json.value = text;
      const done = () => (this.note.textContent = "COPIED");
      const byHand = () => {
        this.json.focus();
        this.json.select();
        try {
          if (this.doc.execCommand("copy")) done();
          else this.note.textContent = "COPY FROM THE BOX";
        } catch {
          this.note.textContent = "COPY FROM THE BOX";
        }
        this.json.blur();
      };
      const clip = this.nav && this.nav.clipboard;
      if (clip && clip.writeText) clip.writeText(text).then(done, byHand);
      else byHand();
    }
    toggle() {
      if (!this.el) this.build();
      this.shown = !this.shown;
      this.el.style.display = this.shown ? "block" : "none";
      if (this.shown) this.refresh();
    }
  }
  TR.TuningPanel = TuningPanel;
  TR.tuningRows = ROWS;
  TR.tuningValues = values;
  TR.tuningReset = reset;
})();
