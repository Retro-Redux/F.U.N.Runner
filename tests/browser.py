"""Browser smoke test: menu, vehicle select, launch, finish, service, next course.

Needs Python Playwright. It uses the first Chrome or Chromium it finds; set
CHROME_PATH to choose one. If none is found it falls back to the browser that
`playwright install chromium` downloads.
"""

import os
import shutil
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
SHOTS = Path(tempfile.gettempdir())

CANDIDATES = [
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/snap/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    str(Path.home() / "Applications/Google Chrome.app/Contents/MacOS/Google Chrome"),
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
]
COMMANDS = ["chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome"]


def find_browser():
    """Return the path of a Chrome or Chromium binary, or None."""
    chosen = os.environ.get("CHROME_PATH")
    if chosen:
        if not Path(chosen).exists():
            sys.exit(f"CHROME_PATH does not exist: {chosen}")
        return chosen
    for path in CANDIDATES:
        if Path(path).exists():
            return path
    for command in COMMANDS:
        found = shutil.which(command)
        if found:
            return found
    return None


def main():
    browser_path = find_browser()
    with sync_playwright() as p:
        options = {"args": ["--no-sandbox"]}
        if browser_path:
            options["executable_path"] = browser_path
        browser = p.chromium.launch(**options)
        page = browser.new_page(viewport={"width": 640, "height": 400})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))

        def mode():
            return page.evaluate("__tr.game.mode")

        def shot(name):
            page.screenshot(path=str(SHOTS / f"tr-{name}.png"))

        # The standalone HTML is injected to avoid file URL restrictions.
        page.set_content((ROOT / "index.html").read_text(encoding="utf-8"))
        page.wait_for_timeout(150)
        shot("menu")

        # The tuning panel is hidden until the backtick key asks for it.
        # A slider changes its value at once, RESET puts it back, COPY
        # VALUES hands over JSON, and the key hides the panel again.
        assert page.locator("#tuning-panel").count() == 0
        page.keyboard.press("Backquote")
        assert page.locator("#tuning-panel").is_visible()
        shot("tuning")
        result = page.evaluate(
            """() => {
              const out = { copied: null };
              Object.defineProperty(navigator, "clipboard", { configurable: true,
                value: { writeText: (t) => { out.copied = t; return Promise.resolve(); } } });
              const slider = document.querySelector("#tuning-panel input[type=range]");
              const path = slider.dataset.path.split(".");
              const read = () => path.reduce((o, k) => o[k], TR.TUNING);
              out.before = read();
              slider.value = slider.max;
              slider.dispatchEvent(new Event("input"));
              out.moved = read();
              out.max = Number(slider.max);
              document.querySelector("#tuning-copy").click();
              document.querySelector("#tuning-reset").click();
              out.after = read();
              return out;
            }"""
        )
        assert result["moved"] == result["max"] != result["before"], result
        assert result["after"] == result["before"], result
        assert '"' in result["copied"] and "{" in result["copied"], result
        page.keyboard.press("Backquote")
        assert not page.locator("#tuning-panel").is_visible()
        assert mode() == "menu"

        # Menu -> vehicle select.
        page.keyboard.press("ArrowDown")
        page.keyboard.press("ArrowDown")
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        assert mode() == "garage"

        # Pick the next vehicle, confirm, start the campaign.
        page.keyboard.press("ArrowRight")
        page.keyboard.press("Enter")
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        assert mode() == "map"

        # Launch: no countdown, the race starts at once.
        page.keyboard.press("Enter")
        page.wait_for_timeout(100)
        assert mode() in ("play", "tip"), mode()
        page.wait_for_timeout(3000)
        # The first star brings up its first-time banner: play waits until
        # it is put away, then goes on. The rest of this run has them off.
        assert mode() == "tip", mode()
        assert page.evaluate("__tr.game.tip.kind") == "star"
        clock = page.evaluate("__tr.game.time")
        page.wait_for_timeout(700)
        assert page.evaluate("__tr.game.time") == clock
        shot("tip")
        page.keyboard.press("Enter")
        assert mode() == "play"
        page.evaluate("__tr.game.tips = false")
        page.wait_for_timeout(100)
        assert mode() == "play"
        shot("race")

        # Steering fires a side thruster: a puff is in the air a moment
        # after a steering key goes down.
        page.keyboard.down("ArrowRight")
        page.wait_for_timeout(60)
        assert page.evaluate(
            "__tr.game.fx.some(f => f.col === TR.TUNING.thruster.color)"
        )
        assert page.evaluate("__tr.game.p.steer") > 0
        page.keyboard.up("ArrowRight")
        page.wait_for_timeout(300)

        # A gamepad (faked here): the stick steers as a float with the
        # deadzone removed, the d-pad steers fully, and Start pauses.
        page.evaluate(
            """() => {
              window.fakePad = { connected: true, axes: [0, 0],
                buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) };
              navigator.getGamepads = () => [window.fakePad];
            }"""
        )
        zone = page.evaluate("TR.TUNING.input.deadzone")
        page.evaluate("window.fakePad.axes[0] = 0.56")
        page.wait_for_timeout(80)
        steer = page.evaluate("__tr.pad.steer")
        assert abs(steer - (0.56 - zone) / (1 - zone)) < 1e-6, steer
        page.evaluate("window.fakePad.axes[0] = 0.05")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.pad.steer") == 0
        page.evaluate("window.fakePad.buttons[14].pressed = true")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.pad.steer") == -1
        page.evaluate("window.fakePad.buttons[14].pressed = false")
        page.evaluate("window.fakePad.buttons[9].pressed = true")
        page.wait_for_timeout(80)
        assert mode() == "paused"
        page.evaluate("window.fakePad.buttons[9].pressed = false")
        page.wait_for_timeout(80)
        page.evaluate("window.fakePad.buttons[9].pressed = true")
        page.wait_for_timeout(80)
        assert mode() == "play"
        # Whichever device moved last steers: the stick, then a key, then
        # the stick again once it moves.
        page.evaluate("window.fakePad.axes[0] = 0.8")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.device") == "pad"
        assert page.evaluate("__tr.steer.control") > 0.7
        page.keyboard.down("ArrowLeft")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.control") == -1
        page.evaluate("window.fakePad.axes[0] = 0.6")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.device") == "pad"
        assert 0 < page.evaluate("__tr.steer.control") < 0.7
        page.keyboard.up("ArrowLeft")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.control") == 0

        # While the window is not in front the pad is ignored: no steering,
        # and Start does not pause. A button still held when the window
        # comes back does nothing until it is let go and pressed again.
        page.evaluate(
            """() => {
              document.hasFocus = () => false;
              window.fakePad.axes[0] = 0.9;
              window.fakePad.buttons[9].pressed = true;
            }"""
        )
        page.wait_for_timeout(80)
        assert mode() == "play"
        assert page.evaluate("__tr.pad.steer") == 0
        assert page.evaluate("__tr.steer.control") == 0
        page.evaluate("() => { delete document.hasFocus; }")
        page.wait_for_timeout(80)
        assert mode() == "play"
        assert page.evaluate("__tr.pad.steer") > 0.8
        page.evaluate("window.fakePad.buttons[9].pressed = false")
        page.wait_for_timeout(80)
        page.evaluate("window.fakePad.buttons[9].pressed = true")
        page.wait_for_timeout(80)
        assert mode() == "paused"
        page.evaluate("window.fakePad.buttons[9].pressed = false")
        page.wait_for_timeout(80)
        page.evaluate("window.fakePad.buttons[9].pressed = true")
        page.wait_for_timeout(80)
        assert mode() == "play"
        page.evaluate("window.fakePad.buttons[9].pressed = false")
        page.evaluate("window.fakePad.axes[0] = 0")

        # A gamepad read that throws does not stop the game.
        page.evaluate(
            """() => {
              navigator.getGamepads = () => { throw new Error("blocked"); };
              window.zBefore = __tr.game.p.z;
            }"""
        )
        page.wait_for_timeout(200)
        assert page.evaluate("__tr.game.p.z > window.zBefore")
        assert page.evaluate("__tr.pad.connected") is False
        assert mode() == "play"
        assert errors == [], errors
        page.evaluate("() => { navigator.getGamepads = () => []; }")

        # Touch: a finger steers by sliding from where it lands and fires
        # while down; the on-screen SHOCK and PAUSE buttons work.
        page.evaluate(
            """() => {
              const cv = document.querySelector("canvas");
              window.touchAt = (type, x, y, id) => {
                const r = cv.getBoundingClientRect();
                cv.dispatchEvent(new PointerEvent(type, { pointerType: "touch",
                  pointerId: id, bubbles: true, button: 0,
                  clientX: r.left + (x * r.width) / 640,
                  clientY: r.top + (y * r.height) / 400 }));
              };
            }"""
        )
        page.evaluate("touchAt('pointerdown', 300, 200, 7)")
        page.evaluate("touchAt('pointermove', 360, 200, 7)")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.device") == "touch"
        assert page.evaluate("__tr.steer.control") > 0.8
        assert page.evaluate("__tr.game.touch") is True
        assert page.evaluate("__tr.game.bullets.length") > 0
        shot("touch")
        page.evaluate("touchAt('pointerup', 360, 200, 7)")
        page.wait_for_timeout(80)
        assert page.evaluate("__tr.steer.control") == 0
        page.evaluate("__tr.game.charges = 2")
        box = page.evaluate("TR.TUNING.input.touch.shock")
        page.evaluate(f"touchAt('pointerdown', {box[0] + 10}, {box[1] + 10}, 8)")
        page.evaluate(f"touchAt('pointerup', {box[0] + 10}, {box[1] + 10}, 8)")
        assert page.evaluate("__tr.game.charges") == 1
        box = page.evaluate("TR.TUNING.input.touch.pause")
        page.evaluate(f"touchAt('pointerdown', {box[0] + 10}, {box[1] + 10}, 9)")
        assert mode() == "paused"
        page.keyboard.press("Escape")
        assert mode() == "play"
        assert errors == [], errors

        # Force the finish and let the service stop begin.
        page.evaluate("__tr.game.p.z=__tr.game.track.len-2")
        page.wait_for_timeout(1600)
        assert mode() == "service"
        shot("service")

        # The credit tally plays first. Enter skips it, Enter again opens
        # the shop, and the shop takes input once it has slid in.
        page.wait_for_timeout(600)
        shot("tally")
        assert not page.evaluate("__tr.game.shopOpen")
        page.keyboard.press("Enter")
        assert page.evaluate("__tr.game.tally.done")
        shot("tally-done")
        page.keyboard.press("Enter")
        assert page.evaluate("__tr.game.shopOpen")
        page.wait_for_timeout(1100)

        # Buy the first upgrade and watch it install. The forced finish pays
        # little, so top the balance up first.
        page.evaluate("__tr.game.credits=1000")
        page.keyboard.press("Enter")
        page.wait_for_timeout(1100)
        shot("install")
        assert page.evaluate("__tr.game.up.engine") == 1
        page.wait_for_timeout(1000)
        assert page.evaluate("__tr.game.install") is None
        shot("installed")

        # Next course keeps the upgrade.
        page.evaluate("__tr.game.action(5)")
        assert mode() == "map"
        assert page.evaluate("__tr.game.up.engine") == 1

        assert not errors, errors
        print(
            "Browser menu, selection, launch, racing, service transition, "
            "installation, and next course passed."
        )
        browser.close()


if __name__ == "__main__":
    main()
