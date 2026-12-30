// Road features are anchored to distance, independently of frame rate and traffic.
export const interval = 1500;
export const worksLength = 206;
export const lanes = [-1, 0, 1];
export const laneWidth = 3.65;
export const serviceCenter = -1.75;
export const playerHalfWidth = 0.91;
export const taper = 48;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export function smooth(x) {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
}
export function random(seed) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// The same bend determines the road projection and the navigation display.
export const curvature = (distance) => 0.00042 * Math.sin(distance / 159 + 0.56);
export function section(seed, index) {
  const r = random(seed ^ Math.imul(index + 1, 0x9e3779b1));
  const base = index * interval;
  const works = base + 420 + Math.floor(r() * 105);
  const opening = base + 950 + Math.floor(r() * 225);
  // The live lanes always pass to the left of the unfinished highway.
  const closed = 1;
  const schedule = random(seed ^ 0x339e87ac);
  schedule();
  const first = Math.floor(schedule() * 2);
  const second = schedule() < 0.5 ? first + 2 + Math.floor(schedule() * 3) : -1;
  const wrongWay = index === first || index === second;
  const rumblers = [base + 130 + r() * 55, works - 115 - r() * 25, opening - 100 - r() * 22, opening - 38, base + 1210];
  if (r() < 0.6) rumblers.push(works + worksLength + 96);

  const holes = Array.from({ length: 17 + Math.floor(r() * 13) }, (_, i) => ({
    z: works + 12 + r() * (worksLength - 24),
    x: serviceCenter + (i % 2 ? -0.83 : 0.83) + (r() - 0.5) * 1.1,
    w: 0.32 + r() * 0.65,
    l: 0.34 + r() * 0.75,
    depth: 0.035 + r() * 0.066,
  }));
  const signs = [
    [base + 68, 60],
    [base + 210 + Math.floor(r() * 60), r() < 0.5 ? 80 : 100],
    [works - 72, 30],
    [works + worksLength + 20, r() < 0.5 ? 100 : 60],
    [opening - 65, r() < 0.5 ? 40 : 60],
    [opening + 128, r() < 0.5 ? 80 : 100],
    [base + 1410, r() < 0.5 ? 30 : 50],
  ];
  return {
    index,
    base,
    works,
    opening,
    closed,
    signs,
    turning: index === 0 || r() > 0.23,
    wrongWay,
    wrongAt: works - 60 + r() * 124,
    holes,
    rumblers,
    jumper: r() > 0.44,
    underpass: index === 0 || r() > 0.34,
    flyover: r() > 0.36,
    serviceWidth: laneWidth * (1.25 + r() * 0.25),
  };
}
export function surface(section, distance) {
  const d = distance - section.works;
  return smooth((d + 30) / 35) * smooth((worksLength + 24 - d) / 30);
}

// Start and end of each lateral shift, in metres relative to the roadworks.
// The road shader reads these same coordinates.
export const diversion = [-122, 0, worksLength, worksLength + 124];
export const displacement = 9.2;
export function roadOffset(area, distance) {
  const d = distance - area.works;
  const [a, b, c, e] = diversion;
  return -area.closed * displacement * (smooth((d - a) / (b - a)) - smooth((d - c) / (e - c)));
}

export function wallOffset(area, distance, side) {
  const d = distance - area.works;
  const edge = side === 1 ? 5.27 : 6.25;
  if (area.underpass) {
    const local = distance - area.base;
    const walls = smooth((local - 1239) / 17) * smooth((1442 - local) / 17);
    if (walls > 0) return edge - (edge - 4.84) * walls;
  }
  const narrow = area.serviceWidth / 2 + side * serviceCenter - playerHalfWidth;
  const blend = smooth((d + taper) / taper) * smooth((worksLength + taper - d) / taper);
  return edge + (narrow - edge) * blend;
}

// Height at a tyre contact patch. Strip spacing and pothole radii are also
// used by the meshes, so a hole between the wheels has no effect.
export const stripPitch = 1.4,
  stripCount = 8;
export function heightAt(area, x, z) {
  for (const start of area.rumblers) {
    const d = z - start + 0.45;
    if (d >= 0 && d < stripCount * stripPitch && Math.abs(x) < 5.5)
      return 0.033 * Math.sin(Math.PI * Math.min(1, (d % stripPitch) / 0.9)) ** 2;
  }
  if (z < area.works || z > area.works + worksLength) return 0;
  let height = 0;
  for (const h of area.holes) {
    if (Math.abs(z - h.z) > h.l) continue;
    const r = ((x - h.x) / h.w) ** 2 + ((z - h.z) / h.l) ** 2;
    if (r < 1) height = Math.min(height, -h.depth * smooth(1 - r));
  }
  return height;
}
