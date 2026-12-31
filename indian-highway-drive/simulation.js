import {
  taper,
  wallOffset,
  playerHalfWidth,
  heightAt,
  roadOffset,
  laneWidth,
  lanes,
  section,
  surface,
  worksLength,
  random,
  clamp,
  smooth,
} from "./route.js";
import { back, trailerLength, hitch, rigLength, settle, contact, barriers } from "./collision.js";
export { rigLength } from "./collision.js";
const mergeDistance = 125;
const dimensions = {
  bike: [0.85, 2, "bike"],
  cane: [2.84, rigLength, "sugarcane tractor"],
  truck: [2.55, 13, "truck"],
  hatch: [1.69, 3.76, "hatchback"],
  cab: [1.86, 4.57, "taxi"],
  bus: [2.54, 11.4, "bus"],
  tempo: [1.86, 4.8, "goods tempo"],
  car: [1.88, 4.3, "car"],
  wrong: [1.88, 4.3, "oncoming car"],
};
// Leave a little clearance between the oncoming car and the outer rail.
function wrongWayLine(area, pos, width) {
  return -wallOffset(area, pos, -1) - playerHalfWidth + width / 2 + 0.38;
}
function spawn(s, kind, lane, gap, kmh, event = "") {
  const [width, length, name] = dimensions[kind];
  const v = {
    id: s.nextId++,
    kind,
    lane,
    gap,
    width,
    length,
    name,
    speed: kmh / 3.6,
    cruise: kmh / 3.6,
    x: lane * laneWidth,
    event,
    angle: 0,
    heading: 0,
    travel: 0,
    drift: 0,
    shift: 0,
    frontHitch: lane * laneWidth,
    rearHitch: lane * laneWidth,
    shove: 0,
    lean: 0,
    spin: 0,
    twist: 0,
    rock: 0,
    braking: 0,
    touch: -1,
    passed: false,
    reconsider: s.time + 2 + s.drivers() * 3,
    pace: s.drivers(),
  };
  const pos = s.distance + gap;
  const zone = pos >= s.next.base ? s.next : s.area;
  const d = pos - zone.works;
  if (kind === "wrong") {
    v.x = wrongWayLine(zone, pos, width);
  } else if (d > -85 - length && d < worksLength + 40) {
    v.x = v.frontHitch = v.rearHitch = 0;
    v.speed = Math.min(v.speed, 8.6);
  }
  s.traffic.push(v);
  return v;
}
export function initial(seed = Math.floor(Math.random() * 4294967296)) {
  const s = {
    seed,
    rand: random(seed),
    drivers: random(seed ^ 0x7f429a11),
    nextCut: 3,
    time: 0,
    distance: 0,
    speed: 52 / 3.6,
    accel: 0,
    x: 0,
    vx: 0,
    wheel: 0,
    kick: 0,
    hitTime: -1,
    kickSide: 0,
    slip: 0,
    spin: 0,
    yaw: 0,
    pitch: 0,
    pitchRate: 0,
    rub: 0,
    dents: [0, 0, 0],
    cracks: [],
    bounce: 0,
    roll: 0,
    bump: 0,
    bumpTime: -1,
    onBump: false,
    nextFollower: 6 + random(seed ^ 0x39ff5281)() * 5,
    signal: 0,
    signalStart: -10,
    signalUntil: -1,
    flash: 0,

    traffic: [],
    nextId: 0,
    passes: 0,
    mud: 0,
    posted: 60,
    incidents: 0,
    area: section(seed, 0),
    next: section(seed, 1),
    events: new Set(),
    nextPack: 130,
    nextSign: 0,
    horn: -6,
  };
  const r = s.rand;
  const spacing = r();
  spawn(s, "bike", -1, 9 + r() * (spacing < 0.55 ? 6 : 43), 34 + r() * 10);
  spawn(s, "cane", 0, 21 + r() * 2, 26 + r() * 2);
  const truck = spawn(s, "truck", 1, 10 + r() * (spacing < 0.55 ? 7 : 52), 39 + r() * 6);
  truck.cruise = 71 / 3.6;
  // A short convoy behind the car is visible from the start.
  spawn(s, "truck", 1, -48 - r() * 14, 55 + r() * 12);
  spawn(s, passenger[Math.floor(s.drivers() * 3)], 0, -35, 84, "overtake");
  spawn(s, "bike", -1, -18 - r() * 11, 46 + r() * 14);
  addPack(s, 89 + r() * 34);
  addPack(s, 177 + r() * 35);
  return s;
}
const passenger = ["car", "cab", "hatch"];
function vehicleKind(lane, r) {
  if (r() < (lane === -1 ? 0.58 : 0.018)) return "bike";
  const n = r();
  if (n < 0.26) return "truck";
  if (n < 0.36) return "cane";
  if (n < 0.5) return "bus";
  if (n < 0.66) return "tempo";
  return passenger[Math.floor(r() * passenger.length)];
}
const speeds = {
  bike: [35, 65],
  car: [70, 111],
  hatch: [58, 97],
  cab: [67, 108],
  truck: [43, 70],
  tempo: [39, 68],
  cane: [21, 34],
  bus: [56, 87],
};
// Long gaps on open stretches alternate with staggered groups moving at
// different speeds. A pair of lorries sometimes leaves room for a car.
function addPack(s, ahead = 251) {
  const r = s.rand,
    order = [...lanes];
  const count = r() < 0.48 ? 1 : r() < 0.65 ? 2 : 3;
  const pair = count > 1 && r() < 0.34;
  const room = (lane, gap, length) => {
    const d = s.distance + gap - s.area.works;
    const funnel = d > -mergeDistance - length && d < worksLength + 55;
    return !s.traffic.some(
      (v) => (funnel || v.lane === lane) && v.gap < gap + length + 12 && v.gap + v.length > gap - 13
    );
  };
  const base = ahead + r() * 9;
  for (let i = 0; i < count; i++) {
    const lane = order.splice(Math.floor(r() * order.length), 1)[0];
    const gap = base + (i === 0 ? 0 : 12 + r() * 47);
    const kind = pair && i === 0 ? "truck" : pair && i === 1 ? passenger[Math.floor(r() * 3)] : vehicleKind(lane, r);
    if (!room(lane, gap, dimensions[kind][1])) continue;
    const [low, high] = speeds[kind];
    const pace = low + r() * (high - low);
    spawn(s, kind, lane, gap, pace);
    if (pair && i === 0) {
      const lead = gap + 43 + r() * 23;
      if (room(lane, lead, 13)) spawn(s, "truck", lane, lead, pace + 1 + r() * 4);
    }
  }
  s.nextPack = s.distance + (r() < 0.27 ? 166 + r() * 108 : 60 + r() * 80);
}

function trigger(s, area) {
  const d = area.works - s.distance;
  const once = (key, condition) => {
    key = area.index + key;
    if (!condition || s.events.has(key)) return false;
    s.events.add(key);
    return true;
  };
  if (once("queue", d < 257)) {
    // A queue starts upstream of the taper. The last rider breaks out to
    // overtake via the opposing carriageway at the temporary median opening.
    const queueLane = 0;
    const count = 1 + Math.floor(s.rand() * 3);
    for (let i = 0; i < count; i++) {
      const gap = d + 18 - i * 24;
      // Use traffic already approaching the bottleneck when the slot is occupied.
      const nearby = s.traffic.find((v) => Math.abs(v.gap - gap) < 30);
      if (nearby) {
        if (!nearby.event) nearby.event = "queue";
        continue;
      }
      const v = spawn(s, ["cane", "truck", "tempo", "bus"][Math.floor(s.rand() * 4)], queueLane, gap, 21, "queue");
      v.cruise = 16;
    }
    if (area.jumper) {
      const v = spawn(s, "bike", queueLane, d - 133, 22, "jumper");
      v.origin = area.works;
      v.startX = v.x;
    }
  }
  if (once("wrong", area.wrongWay && s.distance > area.wrongAt)) {
    const v = spawn(s, "wrong", -area.closed, 110 + s.rand() * 44, -31 - s.rand() * 16, "wrong");
    v.angle = v.heading = Math.PI;
  }
  if (once("turn", area.turning && area.opening - s.distance < clamp(56 + s.speed * 3.4, 86, 125))) {
    const v = spawn(s, "bike", 1, area.opening - s.distance - 25, 26, "turn");
    v.origin = area.opening;
  }
}

function eventMotion(s, v, dt, pos) {
  if (v.event === "skid") {
    // Roll around the tyre contact line, settle on the bars, then slide to rest.
    const t = s.time - v.fellAt;
    v.fall = smooth(t / 0.46) - (t > 0.46 ? 0.065 * Math.sin(Math.min(Math.PI, (t - 0.46) * 16)) : 0);
    const grip = 6.5 - 3 * s.mud;
    const speed = Math.hypot(v.speed, v.shove);
    const factor = Math.max(0, 1 - (grip * dt) / Math.max(0.01, speed));
    v.speed *= factor;
    v.shove *= factor;
    v.gap += (v.speed - s.speed) * dt;
    return true;
  }
  if (v.event === "wrong") {
    if (v.struck) {
      v.speed *= Math.exp(-dt * 1.35);
      v.gap += (v.speed - s.speed) * dt;
      return true;
    }
    v.x = wrongWayLine(s.area, pos + v.speed * dt, v.width);
    v.gap += (v.speed - s.speed) * dt;
    return true;
  }
  if (v.event === "turn" && (v.angle > 0 || pos >= v.origin)) {
    // A half circle through a real break in the central barrier.
    v.angle = Math.min(Math.PI, v.angle + dt * 1.05);
    v.x = laneWidth + 4.34 * (1 - Math.cos(v.angle));
    if (v.angle < Math.PI) v.gap = v.origin + 4.34 * Math.sin(v.angle) - s.distance - s.speed * dt;
    else v.gap -= (s.speed + 11) * dt;
    return true;
  }
  if (v.event === "jumper") {
    const offset = pos - v.origin;
    const out = smooth((offset + 68) / 60),
      backIn = smooth((offset - worksLength - 5) / 64);
    v.x = v.startX + (10.2 - roadOffset(s.area, pos) - v.startX) * out * (1 - backIn);
    v.speed += clamp((offset < -60 ? 7.8 : 14.2) - v.speed, -dt * 3, dt * 3);
    v.gap += (v.speed - s.speed) * dt;
    if (offset > worksLength + 69) v.event = "";
    return true;
  }
  return false;
}
function changeLine(v, target, dt) {
  const speed = v.changeSpeed || 1.8;
  const desired = clamp((target - v.x) * 1.9, -speed, speed);
  v.drift += (desired - v.drift) * (1 - Math.exp(-dt * 4));
  v.x += v.drift * dt;
}

function trafficStep(s, dt) {
  for (const v of s.traffic) {
    v.lastSpeed = v.speed;
    v.previousX = v.x;
    v.previousGap = v.gap;
  }
  moveTraffic(s, dt);
  for (const v of s.traffic) {
    const vz = (v.gap - v.previousGap) / dt + s.speed;
    const vx = (v.x - v.previousX) / dt;
    v.forward = vz;
    v.lateral = vx;
    v.braking += ((v.speed < v.lastSpeed - dt * 0.65 ? 1 : 0) - v.braking) * (1 - Math.exp(-12 * dt));
    if (v.event === "skid") {
      const x = v.x + v.shift;
      const bounded = clamp(x, -6.72, 5.93);
      if (bounded !== x) {
        v.shift = bounded - v.x;
        v.shove *= -0.14;
      }
    }
    v.travel += Math.hypot(vx, vz) * dt * (1 - (v.fall || 0));
    // Face the direction of travel, keeping the U-turn continuous through 180 degrees.
    const angle = v.angle || Math.atan2(vx, Math.max(v.kind === "bike" ? 3 : 8, vz));
    if (v.kind === "cane") {
      // Integrate each tow joint from the one in front of it.
      const fraction = 1 - Math.exp((-dt * Math.max(0, vz)) / (trailerLength + hitch));
      v.frontHitch += (v.x - v.frontHitch) * fraction;
      v.rearHitch += (v.frontHitch - v.rearHitch) * fraction;
    }
    const target = v.kind === "wrong" ? Math.PI - Math.atan2(vx, Math.max(1, -vz)) : angle;
    const rate = v.event === "skid" ? 0 : (target - v.heading) * 7;
    v.heading += rate * dt;
    v.lean += (clamp((rate * Math.hypot(vz, vx)) / 10, -0.32, 0.32) - v.lean) * (1 - Math.exp(-dt * 6));
    v.spin += (-11 * v.twist - 4.8 * v.spin) * dt;
    v.twist += v.spin * dt;
    v.rock *= Math.exp(-dt * 4);
    if (v.event === "skid") {
      v.heading += v.tumble * dt;
      v.tumble *= Math.exp(-dt * 2.7);
      v.lean *= Math.exp(-dt * 6);
    } else v.shove += clamp(-9 * v.shift - 5 * v.shove, -8, 8) * dt;
    v.shift += v.shove * dt;
  }
}

// Wait for a gap on the right, pass on the left if necessary, and
// only return to the original lane once the rear bumper is clear.
function passPlayer(s, v, d) {
  if (v.gap > 60 || v.contact) {
    v.event = "";
    return;
  }
  if (d > -mergeDistance - 18 && d < worksLength + 57) return;
  const clear = (lane) =>
    !s.traffic.some(
      (u) =>
        u !== v &&
        (u.lane === lane || Math.abs(u.x + u.shift - lane * laneWidth) < 1.9) &&
        u.gap + u.length > v.gap - 10 &&
        u.gap < v.gap + v.length + 12 + Math.max(0, v.speed - u.speed) * 1.15
    );
  if (v.returnLane !== undefined) {
    const slot = laneGap(s, v, v.returnLane);
    const truckGap = freight(slot.lead) && freight(slot.tail);
    const cut =
      v.kind !== "bus" && v.gap >= 13 && v.gap < 22 && v.pace > (truckGap ? 0.58 : 0.79) && s.time >= s.nextCut;
    if ((cut && slot.front > 8 && slot.rear > 6) || (v.gap >= 22 && clear(v.returnLane))) {
      v.lastChange = { lane: v.returnLane, cut, truckGap, time: s.time };
      v.changeSpeed = cut ? 1.65 : 1.38;
      if (cut) s.nextCut = s.time + 18;
      v.lane = v.returnLane;
      v.event = "";
    }
  } else if (v.gap < -7 && v.gap > -46 && Math.abs(v.x - s.x) < 2.45) {
    for (const lane of [v.lane + 1, v.lane - 1]) {
      if (Math.abs(lane) > 1 || Math.abs(lane * laneWidth - s.x) < 2.5 || !clear(lane)) continue;
      v.returnLane = v.lane;
      v.lane = lane;
      break;
    }
  }
}

// Predict clearance at the start and middle of a lane change. The player
// is deliberately excluded from this check so traffic can cut across them.
function laneGap(s, v, lane) {
  let front = Infinity,
    rear = Infinity,
    lead,
    tail;
  for (const u of s.traffic) {
    if (u === v || u.kind === "wrong" || u.fall || u.angle > 0) continue;
    if (u.lane !== lane && Math.abs(u.x + u.shift - lane * laneWidth) > (u.width + v.width) * 0.5 + 0.25) continue;
    const dz = u.gap - v.gap;
    if (dz > 0) {
      const space = dz - v.length - Math.max(0, v.speed - u.speed) * 1.4;
      if (space < front) {
        front = space;
        lead = u;
      }
    } else {
      const space = -dz - u.length - Math.max(0, u.speed - v.speed) * 1.4;
      if (space < rear) {
        rear = space;
        tail = u;
      }
    }
  }
  return { front, rear, lead, tail };
}
const freight = (v) => v?.kind === "truck" || v?.kind === "cane";
function chooseLane(s, v) {
  if (v.contact || v.speed < 5 || Math.abs(v.x - v.lane * laneWidth) > 0.35 || v.kind === "cane") return;
  const r = s.drivers;
  v.reconsider = s.time + 1.8 + r() * 1.8;
  const light = passenger.includes(v.kind) || v.kind === "tempo" || v.kind === "bike";
  const own = laneGap(s, v, v.lane);
  let best,
    score = 0;
  for (const lane of [v.lane - 1, v.lane + 1]) {
    if (Math.abs(lane) > 1 || (v.kind === "bike" && lane === 1)) continue;
    const { front, rear, lead, tail } = laneGap(s, v, lane);
    if (front < (light ? 5 : 13) || rear < (light ? 3 : 10)) continue;
    const truckGap = freight(lead) && freight(tail) && front + rear < 94;
    const inPath = Math.abs(s.x + clamp(s.vx * 0.48, -1.4, 1.4) - lane * laneWidth) < 1.95;
    const cut = inPath && v.gap < 39 && v.gap + v.length > -12;
    if (cut && (!light || s.time < s.nextCut || v.gap < 13 + Math.max(0, s.speed - v.speed) * 1.8)) continue;
    const blocked = own.front < 22 && front > own.front + 7;
    const chance = cut
      ? truckGap
        ? 0.35
        : blocked
          ? 0.18
          : 0.045
      : light
        ? blocked
          ? 0.35
          : truckGap
            ? 0.17
            : 0.012
        : blocked
          ? 0.12
          : 0.004;
    if (r() > chance) continue;
    const value = Number(truckGap) + 2 * Number(blocked) + r();
    if (value > score) {
      score = value;
      best = { lane, cut, truckGap };
    }
  }
  if (!best) return;
  v.lane = best.lane;
  v.changeSpeed = best.cut ? 1.65 : light ? 1.28 + v.pace * 0.26 : 1.12;
  v.lastChange = { ...best, time: s.time };
  v.reconsider = s.time + 6 + r() * 8;
  if (best.cut) s.nextCut = s.time + 16 + r() * 12;
}

// A horn is for the nearest driver ahead. A driver's willingness is stable
// across repeated taps, and the gap is checked when the driver reacts.
export function requestWay(s) {
  let ahead;
  for (const v of s.traffic) {
    if (
      v.gap < 2 ||
      v.gap > 48 ||
      v.kind === "wrong" ||
      v.fall ||
      v.angle ||
      Math.abs(v.x + v.shift - s.x) > v.width / 2 + 0.65
    )
      continue;
    if (!ahead || v.gap < ahead.gap) ahead = v;
  }
  if (!ahead || ahead.event || ahead.contact || ahead.yieldAt || Math.abs(ahead.x - ahead.lane * laneWidth) > 0.4)
    return;
  const courtesy = random(Math.imul(s.seed, 0x9e3779b1) ^ Math.imul(ahead.id + 1, 0x85ebca6b))();
  if (courtesy > (freight(ahead) ? 0.4 : 0.64)) return;
  ahead.yieldAt = s.time + 0.4 + ahead.pace * 0.55;
  ahead.reconsider = Math.max(ahead.reconsider, ahead.yieldAt + 2);
}
function giveWay(s, v, d) {
  v.yieldAt = 0;
  if (
    v.contact ||
    v.event ||
    v.gap < 2 ||
    v.gap > 52 ||
    Math.abs(s.x - v.x) > 1.85 ||
    v.speed < 3 ||
    (d > -mergeDistance - v.length - 4 * v.speed && d < worksLength + 64)
  )
    return;
  for (const lane of [v.lane - 1, v.lane + 1]) {
    if (Math.abs(lane) > 1 || (v.kind === "bike" && lane === 1)) continue;
    const { front, rear } = laneGap(s, v, lane);
    if (front < 10 || rear < 9) continue;
    v.lane = lane;
    v.changeSpeed = freight(v) ? 1.14 : 1.45;
    v.lastChange = { lane, time: s.time, yielded: true };
    v.reconsider = s.time + 12;
    return;
  }
}

function moveTraffic(s, dt) {
  for (const v of s.traffic) {
    const pos = s.distance + v.gap;
    if (eventMotion(s, v, dt, pos)) continue;
    const zone = pos >= s.next.base ? s.next : s.area;
    const d = pos - zone.works;
    if (v.yieldAt && s.time >= v.yieldAt) giveWay(s, v, d);
    const merging = d > -mergeDistance - v.length && d < worksLength + 14;
    if (v.event === "queue" && d > worksLength + 58) v.event = "";
    if (v.event === "overtake") passPlayer(s, v, d);
    if (v.event === "overtake" && v.gap > 5 && v.returnLane === undefined) v.event = "";
    if (
      !v.event &&
      s.time >= v.reconsider &&
      v.gap > -18 &&
      v.gap < 112 &&
      (d < -mergeDistance - 25 - v.length || d > worksLength + 62)
    )
      chooseLane(s, v);
    let target = v.cruise;
    if (v.id === 2 && s.time < 1.35) target = v.speed;
    let tx = laneWidth * v.lane;
    if (merging || (d >= worksLength + 14 && d < worksLength + 58)) {
      const approaching = smooth((d + mergeDistance + v.length) / (mergeDistance - taper));
      const queued = approaching * smooth((worksLength + 22 - d) / 28);
      target = Math.min(target, (v.event === "queue" ? 7 : 8 + v.pace * 2.4) + 24 * (1 - queued));
      const center = v.kind === "bike" ? -1.29 : (v.pace - 0.5) * 0.55;
      tx += (center - tx) * approaching * smooth((worksLength + 58 - d) / 51);
    }
    let maxMove = Infinity;
    // Traffic coming up from behind must also leave room for the player.
    if (v.gap + v.length < -back && Math.abs(v.x + v.shift - s.x) < v.width / 2 + 1.1) {
      const behind = -back - v.gap - v.length;
      target = Math.min(target, Math.max(0, s.speed + (behind - 4 - v.speed * 0.72) * 0.52));
      maxMove = Math.max(0, behind - 1) + s.speed * dt;
    }
    for (const u of s.traffic) {
      if (
        u === v ||
        u.kind === "wrong" ||
        u.fall > 0.7 ||
        u.angle > 0 ||
        u.gap <= v.gap ||
        (!merging && Math.abs(u.x + u.shift - v.x - v.shift) > (u.width + v.width) * 0.5 + 0.16)
      )
        continue;
      const space = u.gap - v.gap - v.length;
      // Stagger vehicles that arrived abreast before they squeeze together.
      if (merging && space < 1.5 && Math.abs(u.x - v.x) > (u.width + v.width) * 0.5) tx = v.x;
      target = Math.min(target, Math.max(0, u.speed + (space - 4 - v.speed * 0.8) * 0.5));
      maxMove = Math.min(maxMove, Math.max(0, space - 2));
    }
    changeLine(v, tx, dt);
    v.speed += clamp(target - v.speed, -5 * dt, dt * 1.8);
    v.gap += Math.min(maxMove, v.speed * dt) - s.speed * dt;
  }
}

function drive(s, dt, gas, brake, steering) {
  s.mud = surface(s.area, s.distance);
  const drag = 0.21 + 0.00086 * s.speed * s.speed + s.mud * 0.8;
  // Keyboard pedals use zero or full pressure. A thumb can vary either.
  const demand = brake ? -9.6 * brake : gas * (5.4 - 0.096 * s.speed) - drag;
  s.accel += (demand - s.accel) * (1 - Math.exp(-dt / (brake ? 0.065 : 0.14)));
  s.speed = clamp(s.speed + s.accel * dt, 0, 145 / 3.6);
  if (s.speed === 0 && s.accel < 0) s.accel = 0;
  // Steering is continuous in road coordinates. Release straightens the
  // wheels at the current lateral position, with no target lane.
  const target = clamp(steering, -1, 1);
  const response = target === 0 ? 0.046 : target * s.wheel < 0 ? 0.072 : 0.118;
  s.wheel += (target - s.wheel) * (1 - Math.exp(-dt / response));
  // A deliberate steering input starts a three-blink lane-change signal.
  // Small corrections and collision deflections do not trigger it.
  if (Math.abs(s.wheel) > 0.56 && steering * s.wheel > 0 && s.speed > 1) {
    const side = Math.sign(steering);
    if (s.signal !== side) {
      s.signal = side;
      s.signalStart = s.time;
    }
    s.signalUntil = Math.max(s.signalStart + 2.04, s.time + 0.54);
  }
  if (s.time >= s.signalUntil) s.signal = 0;
  s.flash = s.signal && (s.time - s.signalStart) % 0.68 < 0.34 ? s.signal : 0;
  settle(s, dt);
  s.vx = s.wheel * (5.9 - 0.55 * s.mud) * Math.tanh(s.speed / 12) + s.slip;
  s.x += s.vx * dt;
  s.kick *= Math.exp(-dt * 7.5);
}

function suspension(s, dt) {
  const z = s.distance;
  const left = heightAt(s.area, s.x - 0.76, z + 1.32);
  const right = heightAt(s.area, s.x + 0.76, z + 1.32);
  const rear = (heightAt(s.area, s.x - 0.76, z - 1.32) + heightAt(s.area, s.x + 0.76, z - 1.32)) * 0.5;
  const front = (left + right) * 0.5;
  const load = Math.max(Math.abs(left), Math.abs(right), Math.abs(rear));
  const gain = 1 - Math.exp(-dt * 33);
  s.bounce += ((front + rear) * 0.45 - s.bounce) * gain;
  s.roll += ((left - right) * 0.33 - s.roll) * gain;
  if (load > 0.012 && !s.onBump && s.speed > 1) {
    s.bumpTime = s.time;
    s.bump = Math.min(1, s.speed / 18) * Math.min(1, 0.22 + load * 6);
    s.pitchRate += clamp((front - rear) * s.speed * 0.23, -0.24, 0.24);
  }
  s.onBump = load > 0.006;
}

export function step(s, dt, gas, brake, steering = 0) {
  s.time += dt;
  if (s.distance >= s.next.base) {
    s.area = s.next;
    s.next = section(s.seed, s.area.index + 1);
    s.nextSign = 0;
    s.events.clear();
  }
  while (s.area.signs[s.nextSign]?.[0] <= s.distance) s.posted = s.area.signs[s.nextSign++][1];
  if (s.distance >= s.nextPack) addPack(s);
  if (s.time >= s.nextFollower) {
    const home = clamp(Math.round(s.x / laneWidth), -1, 1);
    // Some drivers are already passing in the next lane when they
    // enter the mirrors. Others follow first and wait to pull out.
    const passing = home === 1 ? 0 : home + 1;
    const lane = s.drivers() < 0.6 ? passing : home;
    const gap = -60 - s.rand() * 19;
    if (!s.traffic.some((v) => v.lane === lane && v.gap < gap + 15 && v.gap + v.length > gap - 15)) {
      const kind = s.rand() < 0.16 ? "bus" : passenger[Math.floor(s.rand() * 3)];
      const following = spawn(
        s,
        kind,
        lane,
        gap,
        kind === "bus" ? 83 + s.rand() * 14 : Math.max(87 + s.rand() * 30, Math.min(139, s.speed * 3.6 + 23)),
        "overtake"
      );
      if (lane !== home) following.returnLane = home;
      s.nextFollower = s.time + 10 + s.rand() * 17;
    } else s.nextFollower = s.time + 2;
  }
  trigger(s, s.area);
  drive(s, dt, gas, brake, steering);
  trafficStep(s, dt);
  s.distance += s.speed * dt;
  for (const v of s.traffic) {
    if (v.gap > 0) v.wasAhead = true;
    if (v.wasAhead && v.gap + v.length < -back && !v.passed && v.kind !== "wrong" && v.angle === 0) {
      v.passed = true;
      s.passes++;
    }
    if (
      !v.sounded &&
      (v.id !== 2 || s.time > 1.6) &&
      v.gap < 28 &&
      (v.kind === "truck" || v.kind === "bus" || v.kind === "wrong" || v.event === "jumper")
    ) {
      v.sounded = true;
      if (s.time - s.horn > 5 || v.kind === "wrong") s.horn = s.time;
    }
    contact(s, v, dt);
  }
  barriers(s);
  suspension(s, dt);
  s.traffic = s.traffic.filter((v) => v.gap + v.length > -105 && v.gap < 395);
}
