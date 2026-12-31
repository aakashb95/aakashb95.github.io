// Use browser touch input on the actual offline build, with one contact.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ args: ["--enable-gpu"] });
const game = new URL("./dist/index.html", import.meta.url).href;
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(game);
  const mode = (value) => page.locator('body[data-mode="' + value + '"]').waitFor({ state: "attached" });
  await mode("ready");
  assert.ok(await page.isVisible("#how"));
  assert.ok(await page.isHidden("#keys"));
  await page.tap("#expand");
  await page.waitForFunction(() => document.fullscreenElement || document.querySelector("#displayHelp").open);
  if (await page.isVisible("#displayHelp")) {
    await page.tap("#displayHelp button");
  } else {
    await page.tap("#expand");
    await page.waitForFunction(() => !document.fullscreenElement);
  }
  await page.tap("#start");
  await mode("driving");
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, x, y) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x == null ? [] : [{ x, y, id: 1 }] });
  const read = (pressure, sign) =>
    page.waitForFunction(
      ([pressure, sign]) => {
        const grip = document.querySelector("#grip"),
          x = grip.getBoundingClientRect().left + grip.offsetWidth / 2;
        const pad = document.querySelector("#pad"),
          center = pad.getBoundingClientRect().left + pad.offsetWidth / 2;
        return (
          document.querySelector("#pressure").textContent === pressure &&
          (sign ? sign * (x - center) > 8 : Math.abs(x - center) < 2)
        );
      },
      [pressure, sign],
      { timeout: 3000 }
    );
  const speed = async () => Number(await page.textContent("#speed"));
  await page.waitForFunction(() => Number(document.querySelector("#speed").textContent) > 52);
  await touch("touchStart", 239, 670);
  await touch("touchMove", 188, 672);
  await read("Cruise", -1);
  const before = await speed();
  await touch("touchMove", 192, 730);
  await read("Brake", -1);
  await page.waitForFunction((s) => Number(document.querySelector("#speed").textContent) < s - 4, before);
  await touch("touchMove", 289, 610);
  await read("Gas", 1);
  await touch("touchEnd");
  await read("Cruise", 0);
  await touch("touchStart", 135, 460);
  await touch("touchMove", 135, 520);
  await read("Brake", 0);
  await touch("touchCancel");
  await read("Cruise", 0);
  await page.tap("#horn");
  assert.equal(await page.getAttribute("#sound", "aria-label"), "Mute sound");
  await page.tap("#sound");
  await page.tap("#pause");
  await mode("paused");
  await page.tap("#start");
  await mode("driving");
  await page.tap("#pause");
  await page.tap("#restart");
  await mode("driving");
  await read("Cruise", 0);
  assert.deepEqual(errors, []);
  await page.close();

  const desktop = await browser.newPage({ viewport: { width: 1440, height: 860 } });
  await desktop.goto(game);
  await desktop.waitForSelector('body[data-mode="ready"]', { state: "attached" });
  assert.ok(await desktop.isVisible("#keys"));
  await desktop.keyboard.press("Space");
  assert.ok(await desktop.isHidden("#touch"));
  await desktop.waitForFunction(() => Number(document.querySelector("#speed").textContent) < 52);
  await desktop.keyboard.down("ArrowUp");
  await desktop.waitForFunction(() => Number(document.querySelector("#speed").textContent) > 52);
  console.log("Portrait controls and desktop throttle passed.");
} finally {
  await browser.close();
}
