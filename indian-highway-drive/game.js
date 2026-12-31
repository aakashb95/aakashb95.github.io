import { createWorld } from "./scene.js";
import { initial, step, requestWay } from "./simulation.js";
import { thumbInput, thumbPedals } from "./thumb.js";
import { unlock, sound, honk } from "./audio.js";

const $ = (id) => document.getElementById(id);
const text = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};
const held = new Set();
const mobile = matchMedia("(pointer: coarse)");
let origin,
  steering = 0,
  pedal = 0,
  accelerating = false;
let mode = "loading",
  state = initial(),
  world,
  muted = true,
  last = 0,
  animation;

function clearKeys() {
  held.clear();
  accelerating = false;
  releaseThumb();
}
function show(next) {
  cancelAnimationFrame(animation);
  mode = next;
  document.body.dataset.mode = mode;
  clearKeys();
  const driving = mode === "driving";
  $("intro").hidden = mode !== "ready";
  $("result").hidden = mode !== "paused";
  $("action").hidden = driving;
  $("keys").hidden = driving;
  $("restart").hidden = mode !== "paused";
  for (const id of ["pause", "touch"]) $(id).hidden = !driving;
  text("label", { ready: "Start drive", paused: "Resume" }[mode] || "");
  if (mode === "paused") {
    text("status", "Paused");
    text("record", stats());
  }
  sound(driving && !muted, state, false);
}
function start(fresh = false) {
  if (!world || mode === "driving") return;
  if (fresh) state = initial();
  if (!muted) unlock();
  show("driving");
  last = performance.now();
  draw();
  animation = requestAnimationFrame(frame);
}
function pause() {
  if (mode === "driving") show("paused");
}

function stats() {
  return (
    (state.distance / 1000).toFixed(2) +
    " km   /   " +
    state.passes +
    " passed   /   " +
    state.incidents +
    (state.incidents === 1 ? " collision" : " collisions")
  );
}
function draw() {
  world.draw(state);
  const kmh = state.speed * 3.6;
  text("speed", String(Math.round(kmh)));
}
// Integrate up to each input transition, including taps between display frames.
function advance(now) {
  if (mode !== "driving" || now <= last) return;
  const auto = mobile.matches && !held.has("gas") && !held.has("brake");
  const { gas, brake } = auto ? thumbPedals(state.speed, pedal) : { gas: held.has("gas"), brake: held.has("brake") };
  accelerating = Boolean(gas);
  const turn = steering || Number(held.has("right")) - Number(held.has("left"));
  let remaining = Math.min((now - last) / 1000, 0.15);
  last = now;
  while (remaining > 1e-8) {
    const dt = Math.min(remaining, 1 / 120);
    step(state, dt, gas, brake, turn);
    remaining -= dt;
  }
}
function frame(now) {
  if (mode !== "driving") return;
  advance(now);
  draw();
  sound(!muted, state, accelerating);
  animation = requestAnimationFrame(frame);
}

$("start").onclick = () => start();
$("pause").onclick = pause;
$("restart").onclick = () => start(true);
$("sound").onclick = () => {
  muted = !muted;
  if (!muted) unlock();
  sound(mode === "driving" && !muted, state, accelerating);
  $("sound").classList.toggle("muted", muted);
  $("sound").ariaLabel = $("sound").title = muted ? "Enable sound" : "Mute sound";
};
// A same-origin blog embed can fill the browser viewport even when
// native full screen isn't available. Keep its place in the article.
let restoreEmbed;
function expandEmbed(frame) {
  const previous = frame.style.cssText;
  const placeholder = frame.ownerDocument.createElement("div");
  placeholder.style.height = frame.getBoundingClientRect().height + "px";
  frame.before(placeholder);
  Object.assign(frame.style, {
    position: "fixed",
    inset: "0",
    zIndex: "2147483647",
    width: "100%",
    maxWidth: "none",
    height: "100dvh",
    maxHeight: "none",
    margin: "0",
    borderRadius: "0",
  });
  restoreEmbed = () => {
    frame.style.cssText = previous;
    placeholder.remove();
    restoreEmbed = null;
    updateFullscreen();
  };
  updateFullscreen();
}
function updateFullscreen() {
  const active = Boolean(document.fullscreenElement || restoreEmbed);
  const installed = navigator.standalone || matchMedia("(display-mode: standalone)").matches;
  $("expand").hidden = !active && (installed || (!mobile.matches && !document.fullscreenEnabled));
  $("expand").ariaLabel = $("expand").title = active ? "Exit full screen" : "Full screen";
  $("expand").classList.toggle("expanded", active);
}
updateFullscreen();
document.addEventListener("fullscreenchange", updateFullscreen);
$("expand").onclick = async () => {
  if (restoreEmbed) return restoreEmbed();
  try {
    if (document.fullscreenElement) return await document.exitFullscreen();
    if (document.fullscreenEnabled) {
      await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      return;
    }
  } catch {
    // Some embedded browsers expose the API but refuse the request.
  }
  if (mobile.matches && window.frameElement) return expandEmbed(window.frameElement);
  pause();
  const embedded = window.self !== window.top;
  $("openGame").hidden = !embedded;
  $("openGame").href = location.href;
  text(
    "helpText",
    embedded
      ? "Open the game outside the article for more room."
      : /iPhone|iPad|iPod/.test(navigator.userAgent)
        ? "In Safari, open the page menu and tap Hide Toolbar. To play without browser bars, use Share, then Add to Home Screen and Open as Web App."
        : "This browser doesn’t allow full screen here. Open the game in your phone’s browser or add it to your home screen."
  );
  $("displayHelp").showModal();
};
function press(key) {
  if (mode !== "driving") return;
  advance(performance.now());
  if (key === "horn") {
    requestWay(state);
    if (muted) $("sound").click();
    honk();
    return;
  }
  held.add(key);
}
const keys = {
  KeyH: "horn",
  ArrowLeft: "left",
  KeyA: "left",
  ArrowRight: "right",
  KeyD: "right",
  ArrowUp: "gas",
  KeyW: "gas",
  ArrowDown: "brake",
  KeyS: "brake",
};
window.addEventListener("keydown", (event) => {
  if ($("displayHelp").open) return;
  if (event.metaKey || event.altKey || event.ctrlKey) return;
  const key = keys[event.code];
  if (key || event.code === "Space") event.preventDefault();
  if (event.repeat) return;
  if (event.code === "KeyM") $("sound").click();
  else if (key) press(key);
  else if (event.code === "Escape" || event.code === "KeyP" || event.code === "Space") {
    if (mode === "driving") pause();
    else if (mode === "paused" || event.code === "Space") start();
  }
});
function release(key) {
  if (!held.has(key)) return;
  advance(performance.now());
  held.delete(key);
}
window.addEventListener("keyup", (event) => release(keys[event.code]));
// The entire play surface accepts a thumb, including the dashboard. The
// gauge stays below the road so the hand doesn't need to cover traffic.
const surface = document.querySelector("main");
function setThumb(dx, dy) {
  ({ steering, pedal } = thumbInput(dx, dy, innerWidth));
  $("grip").style.transform = "translate(" + steering * 80 + "%," + -pedal * 30 + "%)";
  $("touch").dataset.pedal = pedal < 0 ? "brake" : pedal > 0 ? "gas" : "auto";
  text("pressure", pedal < 0 ? "Brake" : pedal > 0 ? "Gas" : "Cruise");
}
function releaseThumb() {
  if (!origin) return;
  origin = null;
  setThumb(0, 0);
}
surface.addEventListener("pointerdown", (e) => {
  if (!mobile.matches || mode !== "driving" || origin || e.target.closest("button,dialog")) return;
  advance(performance.now());
  origin = { id: e.pointerId, x: e.clientX, y: e.clientY };
  surface.setPointerCapture(e.pointerId);
});
surface.addEventListener("pointermove", (e) => {
  if (e.pointerId !== origin?.id) return;
  advance(performance.now());
  setThumb(e.clientX - origin.x, e.clientY - origin.y);
});
for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
  surface.addEventListener(event, (e) => {
    if (e.pointerId !== origin?.id) return;
    advance(performance.now());
    releaseThumb();
  });
}
$("horn").onclick = () => press("horn");
mobile.addEventListener("change", () => {
  clearKeys();
  updateFullscreen();
});
window.matchMedia("(orientation: landscape)").addEventListener("change", clearKeys);
window.addEventListener("blur", pause);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
window.addEventListener("resize", () => {
  if (world) {
    world.resize();
    draw();
  }
});
async function load() {
  [world] = await Promise.all([createWorld($("world")), document.fonts.ready]);
  draw();
  $("start").disabled = false;
  show("ready");
}
load().catch((err) => {
  console.error(err);
  text("label", "Could not load the game. Check WebGL 2.");
});
