import * as T from "three";
import { random } from "./route.js";
import { panel } from "./instruments.js";

function fracture(c, x, y, size, seed) {
  const r = random(seed);
  r();
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  const paths = new Path2D(),
    fine = new Path2D(),
    rays = [];
  for (let i = 0; i < 15; i++) {
    const dir = ((i + r() * 0.65) * Math.PI * 2) / 15;
    const points = [[0, 0]];
    let dx = 0,
      dy = 0,
      a = dir;
    const count = 6 + Math.floor(r() ** 1.7 * 44);
    paths.moveTo(0, 0);
    for (let j = 0; j < count; j++) {
      const length = 3 + r() * 9;
      a += (r() - 0.5) * 0.37 + (dir - a) * 0.12;
      dx += Math.cos(a) * length;
      dy += Math.sin(a) * length;
      paths.lineTo(dx, dy);
      points.push([dx, dy]);
      if (r() < 0.14) {
        fine.moveTo(dx, dy);
        let b = a + (r() > 0.5 ? 1 : -1) * (0.46 + r() * 0.6),
          px = dx,
          py = dy;
        for (let t = 0; t < 6; t++) {
          b += (r() - 0.5) * 0.41;
          px += Math.cos(b) * 7;
          py += Math.sin(b) * 7;
          fine.lineTo(px, py);
        }
      }
    }
    rays.push(points);
  }
  for (let i = 0; i < rays.length; i++) {
    const p = rays[i],
      q = rays[(i + 1) % rays.length];
    for (let j = 1; j < Math.min(p.length, q.length, 14); j += 1 + Math.floor(r() * 3)) {
      if (j > 4 && r() < 0.44) continue;
      fine.moveTo(...p[j]);
      fine.lineTo((p[j][0] + q[j][0]) * 0.46, (p[j][1] + q[j][1]) * 0.46);
      fine.lineTo(...q[j]);
    }
  }
  c.strokeStyle = "#121f2c9a";
  c.lineWidth = 2.3;
  c.stroke(paths);
  c.translate(0.64, 0.78);
  c.strokeStyle = "#f2ffffd9";
  c.lineWidth = 1.47;
  c.stroke(paths);
  c.strokeStyle = "#f4ffffb8";
  c.lineWidth = 1;
  c.stroke(fine);
  for (let i = 0; i < 132; i++) {
    c.fillStyle = i % 2 ? "#f4ffffc0" : "#bce1ef87";
    c.rotate(r() * 6.28);
    c.fillRect(r() ** 2 * 22, 0, 1 + r() * 5, r() * 2.5);
  }
  c.restore();
}

export function damage(dash) {
  const glass = panel(dash, 0, -230, 1672, 1024, -310, 1);
  const metal = panel(dash, 0, 458, 1480, 188, -240, 1);
  // Fold the leading edge in the same region as the contact. The warped
  // metal sits behind the wipers and dashboard, in front of the road.
  const geo = new T.PlaneGeometry(1480, 188, 185, 14);
  metal.screen.geometry.dispose();
  metal.screen.geometry = geo;
  const p = geo.attributes.position;
  const original = p.array.slice();
  let prev = "",
    run;
  return (s) => {
    const key = s.dents.join("/") + ":" + s.cracks.length;
    if (s === run && key === prev) return;
    run = s;
    prev = key;
    const glassCtx = glass.ctx;
    glassCtx.clearRect(0, -230, 1672, 1024);
    s.cracks.forEach(({ side, severity, seed }, i) => {
      const r = random(seed ^ 0x315f);
      const x = side === 0 ? (i % 2 ? 1150 : 540) : side < 0 ? 290 : 1320;
      fracture(glassCtx, x + r() * 132 - 66, 410 - r() * 235, 0.46 + severity * 0.68, seed);
    });
    glass.screen.visible = s.cracks.length > 0;
    glass.map.needsUpdate = true;
    const c = metal.ctx;
    c.clearRect(0, 458, 1480, 188);
    metal.screen.visible = s.dents.some((n) => n > 0);
    if (!metal.screen.visible) return;
    const fold = (x) =>
      s.dents.reduce((sum, level, i) => {
        const t = (x - [376, 794, 1190][i]) / 163;
        return (
          sum +
          level *
            Math.exp(-t * t * 0.8) *
            (41 + 20 * Math.cos(t * 5 + 0.5) + 11 * Math.sin(t * 11) + 6 * Math.cos(t * 20))
        );
      }, 0);
    for (let i = 0; i < p.count; i++) {
      const x = original[3 * i] + 740,
        y = 552 - original[3 * i + 1];
      const lift = fold(x) * Math.max(0, Math.min(1, (590 - y) / 48));
      p.setY(i, original[3 * i + 1] + lift);
      p.setZ(i, lift * 0.55);
    }
    p.needsUpdate = true;
    for (let x = 0; x < 1480; x++) {
      const h = fold(x);
      if (h < 1) continue;
      const top = 541 + 33 * ((x - 811) / 706) ** 2;
      const light = Math.round(148 + 68 * Math.tanh((fold(x + 3) - fold(x - 3)) * 0.37));
      const paint = c.createLinearGradient(x, top, x, 589);
      paint.addColorStop(0, "#f5e3c4");
      paint.addColorStop(0.08, "#545760");
      paint.addColorStop(0.17, "rgb(" + light + "," + (light + 3) + "," + (light + 10) + ")");
      paint.addColorStop(0.8, "#343942");
      paint.addColorStop(1, "#141416");
      c.globalAlpha = Math.min(1, h * 0.1);
      c.fillStyle = paint;
      c.fillRect(x, top, 1.25, 62);
    }
    c.globalAlpha = 1;
    metal.map.needsUpdate = true;
  };
}
