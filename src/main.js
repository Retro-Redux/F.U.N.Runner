(() => {
  const cv = document.querySelector("canvas"),
    game = new TR.Game(),
    renderer = new TR.Renderer(cv),
    audio = new TR.Audio(),
    held = new Set(),
    steer = new TR.Steer(),
    // Hidden: only the backtick key ever shows it.
    panel = new TR.TuningPanel(document, navigator);
  let pointer = 320,
    activePointer = false;
  // Touch: the finger that steers (its id, where it landed, where it is).
  const touch = { id: null, from: 0, at: 0 };
  const inBox = ([x, y], [bx, by, bw, bh]) =>
    x >= bx && x <= bx + bw && y >= by && y <= by + bh;
  const keyControl = () =>
    (held.has("ArrowRight") || held.has("KeyD") ? 1 : 0) -
    (held.has("ArrowLeft") || held.has("KeyA") ? 1 : 0);
  const coord = (e) => {
    const r = cv.getBoundingClientRect();
    return [
      ((e.clientX - r.left) * 640) / r.width,
      ((e.clientY - r.top) * 400) / r.height,
    ];
  };
  addEventListener("keydown", (e) => {
    const k = e.code;
    if (
      [
        "ArrowLeft",
        "ArrowRight",
        "ArrowUp",
        "ArrowDown",
        "Space",
        "Enter",
        "Escape",
        "KeyP",
        "KeyX",
        "ShiftLeft",
        "ShiftRight",
      ].includes(k)
    )
      e.preventDefault();
    held.add(k);
    audio.init();
    if (e.repeat) return;
    if (k === "Backquote") {
      panel.toggle();
      return;
    }
    if (k === "KeyM") {
      game.toggle("sound");
      return;
    }
    // A first-time banner: fire, Enter, Space or Escape puts it away.
    if (game.mode === "tip") {
      if (["Enter", "Space", "KeyZ", "Escape", "KeyP"].includes(k))
        game.closeTip();
      return;
    }
    if (k === "Escape" || k === "KeyP") {
      if (["play", "countdown", "paused"].includes(game.mode)) game.pause();
      else if (["garage", "options", "sounds", "map"].includes(game.mode)) game.back();
      else if (game.mode === "retry" && k === "Escape") game.giveUp();
      return;
    }
    if (game.mode === "play") {
      if (["KeyX", "ShiftLeft", "ShiftRight"].includes(k)) game.shock();
      return;
    }
    if (game.mode === "countdown") return;
    if (game.mode === "garage") {
      if (k === "ArrowLeft" || k === "KeyA") game.cycle(-1);
      else if (k === "ArrowRight" || k === "KeyD") game.cycle(1);
      else if (k === "Enter" || k === "Space") game.confirmShip();
      return;
    }
    if (k === "ArrowUp" || k === "KeyW") game.move(-1);
    else if (k === "ArrowDown" || k === "KeyS") game.move(1);
    else if (k === "ArrowLeft" || k === "KeyA") game.adjust(-1);
    else if (k === "ArrowRight" || k === "KeyD") game.adjust(1);
    else if (k === "Enter" || k === "Space") game.action();
  });
  addEventListener("keyup", (e) => held.delete(e.code));
  addEventListener("blur", () => {
    held.clear();
    activePointer = false;
    if (game.mode === "play" || game.mode === "countdown") game.pause();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      held.clear();
      activePointer = false;
      if (game.mode === "play" || game.mode === "countdown") game.pause();
    }
  });
  cv.addEventListener("pointermove", (e) => {
    const [x, y] = coord(e);
    if (e.pointerId === touch.id) {
      touch.at = x;
      return;
    }
    if (e.pointerType === "touch") return;
    pointer = x;
    const i = renderer.buttons.findIndex(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
    );
    cv.style.cursor = i >= 0 ? "pointer" : "default";
  });
  cv.addEventListener("pointerdown", (e) => {
    audio.init();
    const [x, y] = coord(e);
    // A finger in a race: the SHOCK and PAUSE buttons, or else it steers
    // and fires. In menus a tap is a click.
    if (e.pointerType === "touch") {
      game.touch = true;
      if (game.mode === "play" || game.mode === "countdown") {
        const T = TR.TUNING.input.touch;
        if (inBox([x, y], T.pause)) game.pause();
        else if (inBox([x, y], T.shock)) {
          if (game.mode === "play") game.shock();
        } else if (touch.id === null) {
          touch.id = e.pointerId;
          touch.from = touch.at = x;
          try {
            cv.setPointerCapture(e.pointerId);
          } catch {}
        }
        return;
      }
    }
    if (e.pointerType !== "touch") pointer = x;
    if (game.mode === "tip") {
      game.closeTip();
      return;
    }
    if (game.mode === "play") {
      if (e.button === 2) game.shock();
      else {
        activePointer = true;
        cv.setPointerCapture(e.pointerId);
      }
      return;
    }
    if (e.button !== 0) return;
    const b = renderer.buttons.find(
      (b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h,
    );
    if (b) b.action();
    // During the credit tally a click anywhere skips it, then opens the shop.
    else if (game.mode === "service" && !game.shopOpen) game.action();
    // A click anywhere takes the retry offer.
    else if (game.mode === "retry") game.action();
  });
  for (const event of ["pointerup", "pointercancel", "lostpointercapture"])
    cv.addEventListener(event, (e) => {
      if (e.pointerId === touch.id) touch.id = null;
      else activePointer = false;
    });
  cv.addEventListener("contextmenu", (e) => e.preventDefault());
  // Gamepad: polled every frame. The stick steers as a float from -1 to 1
  // with the deadzone removed; buttons act on the frame they go down.
  const PAD = TR.TUNING.input;
  // `digital`: the d-pad is steering, which is eased as a key is.
  const pad = {
    steer: 0,
    digital: false,
    fire: false,
    was: {},
    connected: false,
  };
  // Every button counted as held, so that none "goes down" until released.
  const ALL_HELD = Object.fromEntries(
    ["confirm", "back", "shock", "pause", "up", "down", "left", "right"].map(
      (k) => [k, true],
    ),
  );
  const pauseOrBack = () => {
    if (["play", "countdown", "paused"].includes(game.mode)) game.pause();
    else if (["garage", "options", "sounds", "map"].includes(game.mode)) game.back();
    else if (game.mode === "retry") game.giveUp();
  };
  function pollPad() {
    pad.steer = 0;
    pad.digital = false;
    pad.fire = false;
    // While the window is not in front the pad is not read at all: it may
    // be steering some other program. A button still down when the window
    // comes back does nothing until it is let go.
    if (!document.hasFocus()) {
      pad.connected = false;
      pad.was = ALL_HELD;
      return;
    }
    const gp = TR.firstPad(navigator);
    pad.connected = !!gp;
    if (!gp) {
      pad.was = {};
      return;
    }
    const down = (i) =>
      !!(gp.buttons[i] && (gp.buttons[i].pressed || gp.buttons[i].value > 0.5));
    const x = gp.axes[0] || 0,
      y = gp.axes[1] || 0;
    const now = {
      confirm: down(PAD.buttons.fire),
      back: down(PAD.buttons.back),
      shock: down(PAD.buttons.shock),
      pause: down(PAD.buttons.pause),
      up: down(12) || y < -PAD.menuThreshold,
      down: down(13) || y > PAD.menuThreshold,
      left: down(14) || x < -PAD.menuThreshold,
      right: down(15) || x > PAD.menuThreshold,
    };
    const hit = (k) => now[k] && !pad.was[k];
    if (Object.values(now).some(Boolean)) audio.init();
    if (game.mode === "tip") {
      if (hit("confirm") || hit("back") || hit("pause")) game.closeTip();
    } else if (hit("pause")) pauseOrBack();
    else if (game.mode === "play") {
      pad.digital = down(14) || down(15);
      pad.steer = down(14) ? -1 : down(15) ? 1 : TR.deadzone(x, game.deadzone);
      pad.fire = now.confirm || down(PAD.buttons.fireAlt);
      if (hit("shock")) game.shock();
    } else if (game.mode === "garage") {
      if (hit("left")) game.cycle(-1);
      else if (hit("right")) game.cycle(1);
      else if (hit("confirm")) game.confirmShip();
      else if (hit("back")) game.back();
    } else if (game.mode !== "countdown") {
      if (hit("up")) game.move(-1);
      else if (hit("down")) game.move(1);
      else if (hit("left")) game.adjust(-1);
      else if (hit("right")) game.adjust(1);
      else if (hit("confirm")) game.action();
      else if (hit("back")) pauseOrBack();
    }
    pad.was = now;
  }
  let last = performance.now(),
    acc = 0;
  function tick(now) {
    let dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    acc += dt;
    pollPad();
    // Steering is one float in -1..1: keys give the ends, the mouse and the
    // stick anything between. Whichever of them moved last steers.
    steer.report("keys", keyControl());
    if (game.mouse)
      steer.report("mouse", TR.clamp((pointer - 320) / 110, -1, 1));
    else steer.drop("mouse");
    if (pad.connected) steer.report("pad", pad.steer);
    else steer.drop("pad");
    if (touch.id !== null)
      steer.report(
        "touch",
        TR.clamp((touch.at - touch.from) / TR.TUNING.input.touch.span, -1, 1),
      );
    else steer.drop("touch");
    // Something new ahead: a banner says what it is, and play waits.
    game.checkTip();
    const control = steer.control,
      // The mouse, the stick and a finger steer by degrees; keys and the
      // d-pad do not.
      analog =
        steer.device === "mouse" ||
        steer.device === "touch" ||
        (steer.device === "pad" && !pad.digital);
    while (acc >= TR.STEP) {
      game.update(
        TR.STEP,
        control,
        activePointer ||
          touch.id !== null ||
          held.has("Space") ||
          held.has("KeyZ") ||
          pad.fire,
        analog,
      );
      acc -= TR.STEP;
    }
    audio.update(game);
    renderer.render(game);
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
  window.__tr = {
    game,
    renderer,
    pad,
    steer,
    panel,
    touch,
    step(n, control = 0, fire = false, analog = false) {
      for (let i = 0; i < n; i++) game.update(TR.STEP, control, fire, analog);
      renderer.render(game);
    },
    start(i = 0) {
      game.newRun(false);
      game.index = i;
      game.loadTrack();
      game.mode = "play";
      renderer.render(game);
    },
  };
})();
