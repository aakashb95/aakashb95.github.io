import { createWorld } from "./scene.js";
import { initial, step } from "./simulation.js";
import { unlock, sound, honk } from "./audio.js";

const $ = (id) => document.getElementById(id);
const text = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};
const held = new Set();
let mode = "loading",
  state = initial(),
  world,
  muted = true,
  last = 0,
  animation;

function clearKeys() {
  held.clear();
  document.querySelectorAll(".held").forEach((el) => el.classList.remove("held"));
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
  let remaining = Math.min((now - last) / 1000, 0.15);
  last = now;
  while (remaining > 1e-8) {
    const dt = Math.min(remaining, 1 / 120);
    step(state, dt, held.has("gas"), held.has("brake"), Number(held.has("right")) - Number(held.has("left")));
    remaining -= dt;
  }
}
function frame(now) {
  if (mode !== "driving") return;
  advance(now);
  draw();
  sound(!muted, state, held.has("gas"));
  animation = requestAnimationFrame(frame);
}

$("start").onclick = () => start();
$("pause").onclick = pause;
$("restart").onclick = () => start(true);
$("sound").onclick = () => {
  muted = !muted;
  if (!muted) unlock();
  sound(mode === "driving" && !muted, state, held.has("gas"));
  $("sound").classList.toggle("muted", muted);
  $("sound").ariaLabel = $("sound").title = muted ? "Enable sound" : "Mute sound";
};
$("expand").hidden = !document.fullscreenEnabled;
$("expand").onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
document.addEventListener("fullscreenchange", () => {
  $("expand").ariaLabel = $("expand").title = document.fullscreenElement ? "Exit full screen" : "Full screen";
});
function press(key) {
  if (mode !== "driving") return;
  if (key === "horn") {
    if (muted) $("sound").click();
    honk();
    return;
  }
  advance(performance.now());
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
for (const button of document.querySelectorAll("[data-key]")) {
  const key = button.dataset.key;
  button.onpointerdown = (e) => {
    button.setPointerCapture(e.pointerId);
    button.classList.add("held");
    press(key);
  };
  button.onpointerup =
    button.onpointercancel =
    button.onlostpointercapture =
      () => {
        release(key);
        button.classList.remove("held");
      };
  button.oncontextmenu = (e) => e.preventDefault();
}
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
