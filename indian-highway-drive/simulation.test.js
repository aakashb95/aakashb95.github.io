import { thumbInput, thumbPedals } from "./thumb.js";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, step, rigLength, requestWay } from "./simulation.js";
import {
  section,
  interval,
  roadOffset,
  heightAt,
  worksLength,
  laneWidth,
  wallOffset,
  playerHalfWidth,
  shoulderWidth,
  diversion,
} from "./route.js";

function run(s, seconds, gas = false, brake = false, input = 0) {
  for (let i = 0; i < seconds * 120; i++) step(s, 1 / 120, gas, brake, input);
}

test("short corrections stay between lanes and held steering crosses lane markings", () => {
  const s = initial(1);
  s.traffic = [];
  run(s, 0.15, false, false, 1);
  run(s, 0.6);
  const x = s.x;
  assert.ok(x > 0.35 && x < 0.95);
  run(s, 0.8);
  assert.ok(Math.abs(s.x - x) < 0.002);
  run(s, 1, false, false, -1);
  assert.ok(s.x < -3.65);
  run(s, 0.15, false, false, 1);
  assert.ok(s.vx > 0);
});

test("a stopped car can turn its wheels without sliding", () => {
  const s = initial(3);
  run(s, 3, false, true);
  assert.equal(s.speed, 0);
  run(s, 5, false, true, -1);
  assert.equal(s.x, 0);
  run(s, 1, true, false, -1);
  assert.ok(s.x < 0);
});

test("traffic does not brake or steer for the player before impact", () => {
  const s = initial(8),
    empty = initial(8);
  empty.traffic = [];
  run(s, 1.5, true);
  run(empty, 1.5, true);
  assert.equal(s.speed, empty.speed);
  assert.equal(s.x, 0);
  assert.equal(s.incidents, 0);
  run(s, 1, true);
  run(empty, 1, true);
  assert.equal(s.incidents, 1);
  assert.ok(s.speed < empty.speed);
  const distance = s.distance;
  run(s, 2, true, false, -1);
  assert.ok(s.distance > distance + 10);
  assert.ok(s.x < -2.5);
});

test("an occupied lane accepts steering and a side impact keeps both vehicles in play", () => {
  const s = initial(1);
  const truck = s.traffic[2];
  s.traffic = [truck];
  truck.gap = -5;
  run(s, 0.5, false, false, 1);
  assert.equal(s.incidents, 1);
  assert.ok(s.x > 1 && s.x < 2);
  assert.ok(truck.shift > 0);
  assert.ok(s.kick > 0);
  run(s, 1, true, false, -1);
  assert.ok(s.x < 0);
  assert.equal(s.traffic[0], truck);
  assert.equal(s.incidents, 1);
});

test("both cane trailers have solid sides and follow the tow vehicle in order", () => {
  const s = initial(1);
  const cane = s.traffic[1];
  assert.ok(rigLength > 20);
  s.traffic = [cane];
  cane.gap = -13;
  s.x = 3.5;
  run(s, 0.42, false, false, -1);
  assert.equal(s.incidents, 1);
  cane.lane = -1;
  run(s, 0.6);
  assert.ok(cane.x < cane.frontHitch && cane.frontHitch < cane.rearHitch);
});

function emptyRoad() {
  const s = initial(4);
  s.traffic = [];
  s.nextPack = s.nextFollower = Infinity;
  s.events.add("0queue").add("0wrong").add("0turn");
  return s;
}

test("neutral steering holds the same line on the highway, diversion and rejoin", () => {
  assert.ok(diversion[3] - diversion[0] <= 260);
  for (const x of [-laneWidth, -0.6, 0, 0.6]) {
    const s = emptyRoad();
    s.x = x;
    while (s.distance < s.area.works + diversion[3] + 100 && s.time < 40) {
      step(s, 1 / 120, true, false);
      assert.equal(s.x, x);
      assert.equal(s.vx, 0);
    }
    assert.ok(s.distance > s.area.works + diversion[3]);
    assert.equal(s.incidents, 0);
  }
});

test("left and right inputs travel equally far and settle promptly after release", () => {
  const left = emptyRoad(),
    right = emptyRoad();
  for (const s of [left, right]) {
    run(s, 0.65, true, false, s === left ? -1 : 1);
    const release = s.x;
    run(s, 0.5);
    assert.ok(Math.abs(s.x - release) < 0.25);
    assert.ok(Math.abs(s.vx) < 0.001);
  }
  assert.equal(left.x, -right.x);
});

test("the closing right lane still leads into the barrier without steering", () => {
  const s = emptyRoad();
  s.distance = s.area.works - 86;
  s.x = laneWidth;
  run(s, 1.5, true);
  assert.equal(s.x, laneWidth);
  assert.equal(s.incidents, 0);
  run(s, 3, true);
  assert.ok(s.incidents > 0);
  assert.ok(s.x <= s.area.serviceWidth / 2 - playerHalfWidth);
  assert.equal(s.posted, 30);
});

test("a driver can pass both cane trailers and return before the narrowest diversion ends", () => {
  const s = emptyRoad();
  const cane = initial(1).traffic[1];
  s.traffic.push(cane);
  s.area.serviceWidth = 1.25 * laneWidth;
  s.distance = s.area.works - 12;
  s.speed = 19;
  cane.gap = 16;
  run(s, 0.8, false, false, -1);
  run(s, 3, true);
  assert.ok(s.x < -s.area.serviceWidth / 2);
  assert.equal(s.passes, 1);
  run(s, 0.8, false, false, 1);
  run(s, 0.5);
  assert.ok(Math.abs(s.x) < 0.5);
  assert.ok(s.distance < s.area.works + worksLength);
  assert.equal(s.incidents, 0);
});

test("the turning rider crosses the divider at the opening and heads back", () => {
  const s = initial(7);
  s.distance = s.area.opening - 80;
  s.speed = 10;
  s.traffic = [];
  s.nextPack = Infinity;
  s.events.add("0queue").add("0wrong");
  run(s, 5);
  const bike = s.traffic.find((v) => v.event === "turn");
  assert.ok(bike.angle > 0 && bike.angle < Math.PI);
  assert.ok(Math.abs(s.distance + bike.gap - s.area.opening) < 5);
  run(s, 2);
  assert.equal(bike.angle, Math.PI);
  assert.ok(bike.x > 10);
  assert.ok(s.distance + bike.gap < s.area.opening - 4);
});

test("signs and events vary across sections and repeat with the same seed", () => {
  const areas = Array.from({ length: 30 }, (_, i) => section(1, i));
  assert.deepEqual(areas[5], section(1, 5));
  for (const key of ["flyover", "turning", "wrongWay", "jumper"])
    assert.equal(new Set(areas.map((a) => a[key])).size, 2);
  const speeds = new Set(areas.flatMap((a) => a.signs.map((pair) => pair[1])));
  for (const limit of [30, 60, 100]) assert.ok(speeds.has(limit));
  for (let i = 1; i < areas.length; i++) assert.ok(Math.abs(areas[i].works - areas[i - 1].works - interval) <= 105);
});

test("ten five-minute drives keep running even through repeated impacts", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const s = initial(seed),
      events = new Set();
    for (let i = 0; i < 18000; i++) {
      const x = s.x;
      step(s, 1 / 60, true, false, Math.sin(i / 113) * 0.83);
      assert.ok(s.traffic.length < 40);
      assert.ok(Math.abs(s.x - x) < 0.28, "sideways jump at seed " + seed + " step " + i);
      for (const v of s.traffic) {
        assert.ok(Number.isFinite(v.heading) && Math.abs(v.speed) < 46, "unbounded vehicle speed or heading");
        if (v.event && v.event !== "skid") events.add(v.event);
      }
    }
    assert.ok(s.distance > 3000 && s.passes > 15 && s.incidents > 0);
    const expected = new Set(["turn", "queue", "wrong", "overtake"]);
    // Only expect a queue jumper on drives that reach a scheduled one.
    for (let i = 0; i <= s.area.index; i++) {
      const area = section(seed, i);
      if (area.jumper && (i < s.area.index || s.events.has(i + "queue"))) expected.add("jumper");
    }
    assert.deepEqual(events, expected);
  }
});

// Use the same approach speed and contact position to isolate the effect
// of mass, contact point and direction on momentum transfer.
function impact(kind, offset = 0, speed = 24) {
  const s = initial(1);
  const v = s.traffic.find((v) => v.kind === kind) ?? s.traffic[0];
  s.traffic = [v];
  s.x = offset;
  s.speed = speed;
  Object.assign(v, { gap: 2.261, x: 0, lane: 0, cruise: 10, speed: 10 });
  if (kind === "wrong") {
    s.x = v.x = -wallOffset(s.area, s.distance, -1) - playerHalfWidth + 1.88 / 2 + 0.38;
    Object.assign(v, {
      kind,
      width: 1.88,
      length: 4.3,
      heading: Math.PI,
      angle: Math.PI,
      speed: -10,
      cruise: -10,
      event: "wrong",
    });
  }
  step(s, 1 / 120, false, false);
  return { s, v };
}
test("a straight hit transfers momentum without creating kinetic energy", () => {
  for (const [kind, kg] of [
    ["truck", 19500],
    ["cane", 15600],
    ["bike", 215],
    ["wrong", 1320],
  ]) {
    const { s, v } = impact(kind);
    const prior = kind === "wrong" ? -10 : 10;
    assert.ok(Math.abs(1460 * s.speed + kg * v.speed - (1460 * 24 + kg * prior)) < 2);
    assert.ok(1460 * s.speed ** 2 + kg * v.speed ** 2 < 1460 * 24 ** 2 + kg * prior ** 2);
    assert.ok(Math.abs(s.spin) < 0.01);
    assert.equal(s.incidents, 1);
  }
  assert.ok(impact("truck").s.speed < impact("bike").s.speed);
  assert.ok(impact("wrong").s.speed < impact("truck").s.speed);
  assert.ok(impact("truck", 0, 15).s.kick < impact("truck").s.kick);
});
test("left and right corner impacts rotate the car in opposite directions and settle", () => {
  const left = impact("truck", -1.25).s,
    right = impact("truck", 1.25).s;
  assert.ok(left.spin > 0.4 && right.spin < -0.4);
  assert.ok(Math.abs(left.spin + right.spin) < 0.001);
  assert.ok(right.pitchRate > 0);
  right.traffic = [];
  run(right, 2);
  assert.ok(Math.abs(right.yaw) < 0.002 && Math.abs(right.pitch) < 0.001);
});
test("a turning rider leaves the turn arc after impact without gaining speed repeatedly", () => {
  const s = initial(2),
    v = s.traffic[0];
  s.traffic = [v];
  Object.assign(v, { event: "turn", angle: 0.8, heading: 0.8, origin: -0.86, gap: 2.26, x: 4.96 });
  s.x = 4.96;
  s.speed = 23;
  run(s, 0.05);
  assert.equal(v.event, "skid");
  for (let i = 0; i < 360; i++) {
    step(s, 1 / 120, false, false);
    assert.ok(Math.hypot(v.speed, v.shove) < 32);
  }
  assert.equal(v.event, "skid");
  assert.equal(v.fall, 1);
  run(s, 3);
  assert.equal(Math.abs(v.speed), 0);
});
test("a light scrape loses less speed than a rear impact and does not repeat the thud each frame", () => {
  const s = initial(3),
    v = s.traffic[2];
  s.traffic = [v];
  v.gap = -5;
  s.speed = 24;
  run(s, 0.6, false, false, 1);
  assert.equal(s.incidents, 1);
  assert.ok(s.speed > impact("truck").s.speed + 6);
  assert.ok(s.rub > 0);
});

test("front impacts leave local damage that lasts until restart", () => {
  const { s } = impact("truck", -1.25);
  assert.ok(s.dents[2] > 0 && s.dents[0] === 0);
  assert.equal(s.cracks[0].side, 1);
  s.traffic = [];
  run(s, 2);
  assert.equal(s.cracks.length, 1);
  assert.deepEqual(initial(s.seed).dents, [0, 0, 0]);
  assert.equal(impact("truck", 0, 11).s.cracks.length, 0);
});
test("a bike falls progressively instead of snapping back upright", () => {
  const { s, v } = impact("bike");
  run(s, 0.23, false, true);
  assert.ok(v.fall > 0.2 && v.fall < 0.8);
  run(s, 0.6, false, true);
  assert.equal(v.fall, 1);
  assert.equal(s.incidents, 1);
});
test("a lane change flashes three times and cancels, while a small correction stays quiet", () => {
  const s = initial(8);
  s.traffic = [];
  run(s, 0.05, false, false, 1);
  run(s, 0.3);
  assert.equal(s.signal, 0);
  run(s, 0.2, false, false, -1);
  assert.equal(s.flash, -1);
  for (const flash of [0, -1, 0, -1, 0, 0]) {
    run(s, 0.34);
    assert.equal(s.flash, flash);
  }
  assert.equal(s.signal, 0);
  run(s, 0.2, false, false, 1);
  assert.equal(s.flash, 1);
});
test("a following driver pulls out, clears the player and comes back", () => {
  const s = initial(2);
  const car = s.traffic.find((v) => v.event === "overtake");
  s.traffic = [car];
  assert.ok(car.gap < 0);
  run(s, 2);
  assert.ok(car.x > 2 && car.gap < 0);
  run(s, 3.8);
  assert.ok(car.gap > 0 && car.x > 3);
  run(s, 5);
  assert.ok(car.gap > 22 && Math.abs(car.x) < 0.4);
  assert.equal(s.incidents, 0);
});
test("one or two wrong-way cars are scheduled per drive and the first stretch varies", () => {
  const starts = new Set(),
    counts = new Set(),
    packs = new Set();
  const trucks = new Set();
  let left = 0,
    bikes = 0;
  for (let seed = 0; seed < 100; seed++) {
    const list = Array.from({ length: 14 }, (_, i) => section(seed, i)).filter((a) => a.wrongWay);
    starts.add(list[0].index);
    counts.add(list.length);
    const traffic = initial(seed).traffic.filter((v) => v.gap > 80);
    packs.add(traffic.map((v) => v.kind + v.lane).join(","));
    for (const v of traffic) {
      if (v.kind === "truck") trucks.add(v.lane);
      if (v.kind === "bike") {
        bikes++;
        if (v.lane === -1) left++;
      }
    }
  }
  assert.deepEqual(counts, new Set([1, 2]));
  assert.equal(starts.size, 2);
  assert.ok(packs.size > 40);
  assert.equal(trucks.size, 3);
  assert.ok(left / bikes > 0.78);
});
test("the service road turns left then rejoins, and the wheels respond to holes and strips", () => {
  const s = initial(2),
    a = s.area;
  assert.equal(Math.abs(roadOffset(a, a.works - 125)), 0);
  assert.ok(roadOffset(a, a.works + 60) < -8);
  assert.equal(Math.abs(roadOffset(a, a.works + worksLength + 125)), 0);
  assert.ok(a.rumblers.filter((z) => z < a.opening && z > a.opening - 130).length >= 2);
  const h = a.holes[0];
  assert.ok(heightAt(a, h.x, h.z) < -0.03);
  assert.equal(heightAt(a, 5, h.z), 0);
  s.traffic = [];
  s.nextPack = Infinity;
  s.events.add("0queue").add("0wrong");
  s.distance = h.z - 1.32;
  s.x = h.x - 0.76;
  step(s, 1 / 120, false, false);
  assert.ok(s.bounce < 0 && s.bumpTime > 0);
  assert.equal(s.incidents, 0);
});

test("a small rebound into the same trailer counts as one crash", () => {
  const s = initial(9);
  run(s, 2.45, true);
  assert.equal(s.incidents, 1);
  assert.equal(s.cracks.length, 1);
});

test("a driver cuts across the player between two lorries only when the car fits", () => {
  for (const open of [true, false]) {
    const s = initial(42);
    const vehicle = (id, kind, lane, gap, length, width) => ({
      ...s.traffic[4],
      id,
      kind,
      lane,
      gap,
      length,
      width,
      x: lane * laneWidth,
      speed: 14,
      cruise: 14,
      event: "",
      reconsider: 30,
    });
    // Ask an unusually eager driver to take the gap.
    s.drivers = () => 0.05;
    const hatch = vehicle(10, "hatch", 1, 16, 3.76, 1.69);
    hatch.reconsider = 0;
    s.traffic = [vehicle(6, "truck", 0, -24, 13, 2.55), vehicle(8, "truck", 0, open ? 39 : 17, 13, 2.55), hatch];
    s.time = 10;
    s.nextFollower = Infinity;
    run(s, 1.2);
    assert.ok(hatch.x > 1.7);
    run(s, 0.7);
    if (open) {
      assert.ok(hatch.lastChange.cut && hatch.lastChange.truckGap);
      assert.ok(hatch.x > 0 && hatch.x < 1.5 && hatch.gap > 5);
    } else assert.equal(hatch.x, laneWidth);
  }
});
test("the barriers leave a passing shoulder beside the narrow service lane and flare at both ends", () => {
  const widths = new Set();
  for (let i = 0; i < 64; i++) {
    const a = section(431, i);
    const width = (d) => wallOffset(a, a.works + d, 1) + wallOffset(a, a.works + d, -1) + 2 * playerHalfWidth;
    widths.add(a.serviceWidth.toFixed(2));
    assert.ok(a.serviceWidth / laneWidth >= 1.25 && a.serviceWidth / laneWidth <= 1.5);
    for (const d of [0, 50, worksLength]) assert.ok(Math.abs(width(d) - shoulderWidth - a.serviceWidth) < 1e-6);
    assert.ok(width(-60) > width(-20) && width(-20) > width(0));
    assert.ok(width(worksLength + 20) > width(worksLength));
    assert.ok(a.holes.every((h) => Math.abs(h.x) < a.serviceWidth / 2));
  }
  assert.ok(widths.size > 25);
});
test("traffic from multiple lanes queues in the diversion before returning to its lanes", () => {
  const s = initial(6);
  s.distance = s.area.works - 180;
  s.events.add("0queue").add("0wrong");
  s.nextPack = Infinity;
  s.nextFollower = Infinity;
  const truck = s.traffic[2],
    car = s.traffic[4];
  s.traffic = [truck, car];
  Object.assign(truck, { gap: 30, speed: 13, cruise: 16 });
  Object.assign(car, { gap: 13, speed: 15, cruise: 18, event: "", lane: -1, x: -laneWidth });
  let queued = false;
  for (let i = 0; i < 120 * 70; i++) {
    // Follow slowly so the vehicles stay inside the active stretch of road.
    s.speed = 5;
    step(s, 1 / 120, false, false);
    const d = s.distance + car.gap - s.area.works;
    if (d > 12 && d < worksLength - 60) {
      queued = true;
      for (const v of [truck, car]) assert.ok(Math.abs(v.x) + v.width / 2 < s.area.serviceWidth / 2);
      assert.ok(car.gap + car.length < truck.gap);
    }
    if (d > worksLength + 90) break;
  }
  assert.ok(queued);
  assert.ok(car.x < -2.5 && truck.x > 2.5);
});
test("the extra vehicle types occur across highway drives", () => {
  const seen = new Set();
  for (let i = 0; i < 64; i++) for (const v of initial(i).traffic) seen.add(v.kind);
  for (const kind of ["car", "cab", "hatch", "bus", "tempo", "bike", "cane", "truck"]) assert.ok(seen.has(kind));
});

test("wrong-way traffic follows the outside of the left lane through the taper", () => {
  const s = emptyRoad();
  s.area.wrongWay = true;
  s.events.delete("0wrong");
  s.distance = s.area.works - 65;
  s.area.wrongAt = s.distance - 1;
  s.speed = 0;
  step(s, 1 / 120, false, true);
  const wrong = s.traffic.find((v) => v.kind === "wrong");
  let highway = false,
    shoulder = false;
  while (wrong.gap > -10 && s.time < 30) {
    const z = s.distance + wrong.gap;
    const margin = wrong.x + wallOffset(s.area, z, -1) + playerHalfWidth - wrong.width / 2;
    assert.ok(margin > 0.2 && margin < 0.6);
    assert.ok(wrong.x < -laneWidth + 0.1);
    highway ||= z < s.area.works - 50;
    shoulder ||= z > s.area.works;
    step(s, 1 / 120, false, true);
  }
  assert.ok(highway && shoulder);
  assert.equal(s.incidents, 0);
});

test("a horn prompts some drivers to move after a delay and others ignore repeated honks", () => {
  let moved = 0;
  for (let seed = 0; seed < 24; seed++) {
    const s = initial(seed);
    const cane = s.traffic[1];
    s.traffic = [cane];
    s.nextFollower = s.nextPack = Infinity;
    s.speed = cane.speed;
    requestWay(s);
    run(s, 0.35);
    assert.equal(cane.x, 0);
    for (let i = 0; i < 8; i++) {
      requestWay(s);
      run(s, 0.55);
    }
    if (cane.lastChange?.yielded) {
      assert.ok(cane.x < -3);
      moved++;
    } else assert.equal(cane.x, 0);
  }
  assert.ok(moved > 0 && moved < 24);
});

test("a willing driver rechecks both lanes before giving way", () => {
  const s = initial(0);
  const [bike, cane, truck] = s.traffic;
  s.traffic = [cane];
  requestWay(s);
  assert.ok(cane.yieldAt);
  for (const v of [bike, truck]) {
    v.gap = cane.gap;
    v.speed = v.cruise = cane.speed;
    s.traffic.push(v);
  }
  run(s, 1.5);
  assert.equal(cane.x, 0);
  assert.equal(cane.lane, 0);
});

test("one thumb can steer and change speed independently on a phone", () => {
  for (const width of [320, 390, 430]) {
    const slight = thumbInput(23, 9, width);
    assert.ok(slight.steering > 0 && slight.steering < 0.5);
    assert.equal(Math.abs(slight.pedal), 0);
    assert.deepEqual(thumbInput(-80, 60, width), { steering: -1, pedal: -1 });
    assert.deepEqual(thumbInput(80, -60, width), { steering: 1, pedal: 1 });
    const braking = thumbInput(2, 29, width);
    assert.equal(braking.steering, 0);
    const { gas, brake } = thumbPedals(18, braking.pedal);
    assert.equal(gas, 0);
    assert.ok(brake > 0 && brake < 1);
  }
});

test("mobile cruise accelerates, allows a pass and resumes after braking", () => {
  const s = emptyRoad();
  function hold(seconds, pedal) {
    for (let i = 0; i < seconds * 120; i++) {
      const { gas, brake } = thumbPedals(s.speed, pedal);
      step(s, 1 / 120, gas, brake);
    }
  }
  hold(9, 0);
  assert.ok(s.speed * 3.6 > 73 && s.speed * 3.6 < 78);
  hold(1, 1);
  assert.ok(s.speed * 3.6 > 82);
  assert.deepEqual(thumbPedals(s.speed, 0), { gas: 0, brake: 0 });
  hold(3, -1);
  assert.equal(s.speed, 0);
  hold(1, 0);
  assert.ok(s.speed > 1);
  assert.equal(s.x, 0);
});
