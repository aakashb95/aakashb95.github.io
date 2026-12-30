import { clamp, wallOffset, roadOffset, playerHalfWidth as halfWidth } from "./route.js";

export const trailerLength = 7.6,
  hitch = 1.2,
  tractorLength = 3.8;
const span = trailerLength + hitch;
export const rigLength = 2 * span + tractorLength;
export const back = 2.15,
  front = 2.25;

// Kilograms, metres and seconds. These are representative game values.
const playerMass = 1460;
const mass = {
  car: 1320,
  hatch: 1040,
  cab: 1510,
  bus: 11800,
  tempo: 2580,
  truck: 19500,
  cane: 15600,
  bike: 215,
  wrong: 1320,
};
const invInertia = (kg, w, d) => 12 / (kg * (w * w + d * d));
const playerInvI = invInertia(playerMass, 2 * halfWidth, front + back);

function box(x, z, width, length, yaw) {
  return { x, z, w: width * 0.5, l: length * 0.5, c: Math.cos(yaw), s: Math.sin(yaw) };
}
// The same pivot and hitch angles drive both the renderer and the solver.
// Coordinates are right and forward, relative to the driver's position.
export function bodies(v) {
  if (v.kind !== "cane") return [box(v.x + v.shift, v.gap + v.length * 0.5, v.width, v.length, v.heading + v.twist)];
  const section = (x, next, offset, len, width, yaw) => {
    const angle = yaw ?? Math.atan2(next - x, span);
    return box(
      x + v.shift + Math.sin(angle) * len * 0.5,
      v.gap + offset + len * 0.5 * Math.cos(angle),
      width,
      len,
      angle
    );
  };
  return [
    section(v.rearHitch, v.frontHitch, 0, trailerLength, 2.84),
    section(v.frontHitch, v.x, span, trailerLength, 2.84),
    section(v.x, 0, span * 2, tractorLength, 2.08, v.heading + v.twist),
  ];
}

function radius(b, x, z) {
  return Math.abs(b.c * x - b.s * z) * b.w + Math.abs(b.s * x + b.c * z) * b.l;
}
// Test the two face normals of each rectangle. On the shallowest axis,
// the centre of the overlapping edge is the point where the impulse acts.
function manifold(a, b) {
  const dx = a.x - b.x,
    dz = a.z - b.z;
  let depth = Infinity,
    nx,
    nz;
  for (const shape of [a, b]) {
    for (let j = 0; j < 2; j++) {
      const x = j ? shape.s : shape.c,
        z = j ? shape.c : -shape.s;
      const separation = dx * x + dz * z;
      const overlap = radius(a, x, z) + radius(b, x, z) - Math.abs(separation);
      if (overlap <= 0) return null;
      if (overlap < depth) {
        depth = overlap;
        const sign = separation < 0 ? -1 : 1;
        nx = sign * x;
        nz = sign * z;
      }
    }
  }
  const tx = -nz,
    tz = nx;
  const ar = radius(a, tx, tz),
    br = radius(b, tx, tz);
  const shift = -dx * tx - dz * tz;
  const along = (Math.max(-ar, shift - br) + Math.min(ar, shift + br)) * 0.5;
  const normal = depth * 0.5 - radius(a, nx, nz);
  const x = along * tx + normal * nx,
    z = along * tz + normal * nz;
  return { nx, nz, depth, x, z, bx: x + dx, bz: z + dz };
}

function feedback(s, strength, side) {
  if (strength < 0.58 || s.time - s.hitTime < 0.28) return;
  s.incidents++;
  s.hitTime = s.time;
  s.kick = clamp(strength * 0.084, 0.1, 1);
  s.kickSide = clamp(side, -1, 1);
}

// Resolve the incoming normal velocity first. Sliding friction is bounded
// by the normal impulse. An off-centre contact also changes angular velocity.
function resolve(s, v, h, dt) {
  const { nx, nz, x, z, bx, bz, depth } = h;
  const inverse = 1 / playerMass,
    other = 1 / mass[v.kind];
  const otherInvI = invInertia(mass[v.kind], v.width, v.length);
  const rx = s.vx + s.spin * z - v.lateral - v.shove - v.spin * bz;
  const rz = s.speed - s.spin * x - v.forward + v.spin * bx;
  const closing = -(rx * nx + rz * nz);
  const tangent = -rx * nz + rz * nx;
  const arm = z * nx - x * nz,
    lever = bz * nx - bx * nz;
  const share = inverse / (inverse + other);
  const separation = Math.min(depth + 0.0001, dt * 9);
  s.x += nx * separation * share;
  // Keep the odometer monotonic. Correct longitudinal penetration in the
  // other body's player-relative coordinate, independent of the next step.
  v.gap -= nz * separation;
  v.shift -= nx * separation * (1 - share);
  if (closing <= 0) return;
  const restitution = v.contact || closing < 1 ? 0 : clamp(0.18 - 0.004 * closing, 0.042, 0.14);
  const j = ((1 + restitution) * closing) / (inverse + other + arm * arm * playerInvI + lever * lever * otherInvI);
  const friction = s.mud > 0.45 ? 0.22 : 0.36;
  const ta = -z * nz - x * nx,
    tb = -bz * nz - bx * nx;
  const f = clamp(
    -tangent / (inverse + other + ta * ta * playerInvI + tb * tb * otherInvI),
    -friction * j,
    friction * j
  );
  const ix = nx * j - nz * f,
    iz = nz * j + nx * f;
  const dvx = ix * inverse,
    dvz = iz * inverse;
  s.slip += dvx;
  s.vx += dvx;
  s.speed = Math.max(0, s.speed + dvz);
  s.spin = clamp(s.spin + (z * ix - x * iz) * playerInvI * (v.contact ? 0.18 : 1), -1.65, 1.65);
  v.shove -= ix * other;
  v.speed = v.forward - iz * other;
  // Once hit, a rider can no longer follow a prescribed U-turn arc. Carry
  // the measured velocity into the skid instead of replaying the same hit.
  if (v.kind === "bike" && (closing > 1.1 || v.event === "turn" || v.event === "jumper")) {
    if (v.event !== "skid") {
      v.shove += v.lateral;
      v.event = "skid";
      v.fellAt = s.time;
      v.fall = 0;
      v.fallSide = Math.sign(v.shove) || Math.sign(x) || (v.id % 2 ? 1 : -1);
      v.tumble = clamp((bx * iz - bz * ix) * otherInvI, -3.7, 3.7) + v.fallSide * 0.84;
      v.drift = 0;
    }
  }
  v.spin = clamp(v.spin - (bz * ix - bx * iz) * otherInvI, -2.6, 2.6);
  if (!v.contact) {
    const strength = Math.hypot(dvx, dvz);
    // A light second tap on the same bumper after rebounding belongs to
    // the first crash. Keep resolving contact without counting it twice.
    if (strength >= 2 || s.time - v.touch > 0.85) feedback(s, strength, nx + x * 0.63);
    if (z > 1 && strength > 1.85) {
      const side = clamp(Math.round(x * 1.55), -1, 1);
      const dent = clamp((strength - 1.8) / 11, 0, 1);
      s.dents[1 + side] = Math.min(1, s.dents[1 + side] + dent);
      if (strength > 4.1 && s.cracks.length < 4)
        s.cracks.push({ side, severity: Math.sqrt(dent), seed: s.seed + v.id * 7591 + s.incidents * 829 });
    }
    s.pitchRate += clamp(-dvz * 0.022, -0.34, 0.45);
    v.rock = clamp(-iz * other * 0.021, -0.12, 0.12);
    if (dvz < -1.6) s.accel = Math.min(0, s.accel);
    if (v.kind === "wrong") v.struck = true;
  }
  if (Math.abs(tangent) > 1.4 && Math.abs(nx) > 0.5) s.rub = Math.max(s.rub, clamp(Math.abs(tangent) * 0.056, 0, 1));
}

export function contact(s, v, dt) {
  if (v.fall > 0.86) return;
  if (v.gap > front + 1 || v.gap + v.length < -back - 1) {
    v.contact = false;
    return;
  }
  const player = box(s.x, (front - back) * 0.5, 2 * halfWidth, front + back, s.yaw);
  let best;
  for (const body of bodies(v)) {
    const hit = manifold(player, body);
    if (hit && (!best || hit.depth > best.depth)) best = hit;
  }
  if (best) {
    resolve(s, v, best, dt);
    v.contact = true;
    v.touch = s.time;
  } else if (s.time - v.touch > 0.13) v.contact = false;
}

export function barriers(s) {
  const nose = s.distance + front;
  for (const side of [-1, 1]) {
    const limit = wallOffset(s.area, nose, side);
    if (s.x * side <= limit) continue;
    const edge = (z) => wallOffset(s.area, z, side) + side * roadOffset(s.area, z);
    const slope = (edge(nose + 0.1) - edge(nose - 0.1)) / 0.2;
    const scale = 1 / Math.hypot(1, slope),
      nx = -side * scale,
      nz = slope * scale;
    const closing = Math.max(0, -(s.vx * nx + s.speed * nz));
    const rebound = closing * (s.scrape ? 1 : 1.12);
    if (!s.scrape) {
      feedback(s, closing, -side);
      s.spin = clamp(s.spin - side * closing * 0.067, -1, 1);
    }
    const friction = Math.min(s.speed * 0.25, rebound * 0.29);
    s.speed = Math.max(0, s.speed + rebound * nz - friction);
    s.slip += rebound * nx;
    s.vx += rebound * nx;
    s.x = side * limit;
    s.scrape = true;
    s.rub = Math.max(s.rub, clamp(s.speed * 0.042, 0, 1));
    return;
  }
  s.scrape = false;
}

export function settle(s, dt) {
  // Tyres regain lateral grip more slowly on loose dirt. Damp yaw and
  // suspension independently from steering and pedal inputs.
  s.slip *= Math.exp(-(5.3 - 2.8 * s.mud) * dt);
  s.spin += (-18 * s.yaw - 5.7 * s.spin) * dt;
  // At larger angles lateral tyre forces dominate repeated scraping torque.
  s.yaw = clamp(s.yaw + s.spin * dt, -0.43, 0.43);
  if (Math.abs(s.yaw) >= 0.43 && s.yaw * s.spin > 0) s.spin = 0;
  s.pitchRate += (-109 * s.pitch - 11 * s.pitchRate) * dt;
  s.pitch += s.pitchRate * dt;
  s.rub *= Math.exp(-dt * 11);
}
