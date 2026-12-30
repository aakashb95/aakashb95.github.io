import * as T from "three";
import { roadOffset, worksLength, curvature } from "./route.js";

// All coordinates here are in the dashboard artwork's 1672 by 941 frame.
// Keeping the displays in this scene lets the steering wheel occlude them.
export function panel(parent, x, y, w, h, z, scale = 2) {
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.translate(-x, -y);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.generateMipmaps = false;
  map.minFilter = T.LinearFilter;
  const screen = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
  );
  screen.position.set(x + w / 2 - 836, 470.5 - y - h / 2, z);
  screen.renderOrder = z < 0 ? -2 : 2;
  parent.add(screen);
  return { ctx, map, screen };
}
function gauge(c, x, max, step, reading) {
  c.save();
  c.translate(x, 829);
  const g = c.createRadialGradient(0, 10, 20, 0, 0, 85);
  g.addColorStop(0, "#11171a");
  g.addColorStop(0.83, "#0c1012");
  g.addColorStop(1, "#070709");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, 84, 0, Math.PI * 2);
  c.fill();
  c.textAlign = "center";
  c.textBaseline = "middle";
  const angle = (value) => ((146 + (248 * value) / max) * Math.PI) / 180;
  c.lineWidth = 1.6;
  c.strokeStyle = "#545656";
  c.beginPath();
  c.arc(0, 0, 81, angle(0), angle(max));
  c.stroke();
  for (let j = 0; j <= (max / step) * 4; j++) {
    const v = (j * step) / 4,
      a = angle(v),
      dx = Math.cos(a),
      dy = Math.sin(a);
    const major = j % 4 === 0,
      r = major ? 68 : 74;
    c.strokeStyle = max === 8 && v >= 6.5 ? "#ff4f32" : major ? "#f7efdc" : "#808486";
    c.lineWidth = major ? 2 : 1.25;
    c.beginPath();
    c.moveTo(dx * r, dy * r);
    c.lineTo(dx * 78, dy * 78);
    c.stroke();
    if (major) {
      c.font = (max === 8 ? "bold 15px" : "bold 13px") + " Arial";
      c.fillStyle = "#f3f5f4";
      c.fillText(v, dx * 56, dy * 56);
    }
  }
  c.font = "11px Arial";
  c.fillStyle = "#c8caca";
  c.fillText(max === 8 ? "×1000 rpm" : "km/h", 0, 42);
  c.rotate(angle(reading));
  c.fillStyle = "#ff713a";
  c.shadowColor = "#ff5522";
  c.shadowBlur = 6;
  c.beginPath();
  c.moveTo(-11, -2.9);
  c.lineTo(71, -0.85);
  c.lineTo(71, 0.85);
  c.lineTo(-11, 2.9);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#373a3b";
  c.beginPath();
  c.arc(0, 0, 7, 0, Math.PI * 2);
  c.fill();
  c.restore();
}
function navigation(c, s) {
  c.save();
  c.beginPath();
  c.moveTo(176, 716);
  c.lineTo(472, 714);
  c.lineTo(458, 894);
  c.lineTo(157, 895);
  c.clip();
  c.fillStyle = "#12232f";
  c.fillRect(150, 709, 330, 195);
  const y = (z) => 854 - (z - s.distance) * 0.7;
  const current = roadOffset(s.area, s.distance);
  const centre = (z) => 315 + curvature(s.distance) * (z - s.distance) ** 2 * 1.85 - current * 4.1;
  const route = (z) => centre(z) + roadOffset(z >= s.next.base ? s.next : s.area, z) * 4.1;
  function line(points, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    c.stroke();
  }
  const start = Math.floor((s.distance - 95) / 50) * 50;
  for (let i = start; i < start + 420; i += 50) {
    const a = Math.cos(i * 0.008);
    line(
      [
        [125, y(i) - a * 30],
        [centre(i), y(i)],
        [475, y(i) + a * 28],
      ],
      "#243b49",
      3
    );
    for (const j of [-142, -86, 69, 114]) {
      line(
        [
          [centre(i) + j, y(i)],
          [centre(i + 50) + j, y(i + 50)],
        ],
        "#203643",
        4
      );
    }
  }
  const points = [],
    main = [];
  for (let i = start; i <= start + 420; i += 4) {
    points.push([route(i), y(i)]);
    main.push([centre(i), y(i)]);
  }
  line(main, "#4b5d63", 9);
  for (const a of [s.area, s.next]) {
    const z = a.opening;
    line(
      [
        [155, y(z) + 29],
        [centre(z), y(z)],
        [483, y(z) - 22],
      ],
      "#61727a",
      8
    );
    c.setLineDash([6, 5]);
    line(
      main.filter(([, py]) => py > y(a.works + worksLength + 40) && py < y(a.works - 40)),
      "#f58f42",
      6
    );
    c.setLineDash([]);
  }
  line(points, "#061924", 14);
  line(points, "#21abbf", 10);
  line(points, "#67e6ef", 4);
  c.translate(315 + s.x * 4.1, 854);
  c.rotate(s.yaw + s.wheel * 0.24);
  c.beginPath();
  c.moveTo(0, -22);
  c.lineTo(-15, 12);
  c.lineTo(0, 6);
  c.lineTo(15, 12);
  c.closePath();
  c.fillStyle = "#1c99ff";
  c.strokeStyle = "#ecffff";
  c.lineWidth = 2.5;
  c.fill();
  c.stroke();
  c.restore();
}
export function instruments(dash) {
  const gauges = panel(dash, 715, 735, 566, 184, 129);
  const gps = panel(dash, 154, 710, 322, 190, 125);
  let last,
    clock = -1,
    previous;
  return (s) => {
    const speed = s.speed * 3.6;
    const rpm = 0.84 + speed * 0.031 + Math.max(0, s.accel) * 0.29;
    const key = [Math.round(speed * 2), Math.round(rpm * 40), s.flash].join("/");
    if (key !== last) {
      last = key;
      const c = gauges.ctx;
      c.clearRect(715, 735, 566, 184);
      gauge(c, 807, 8, 1, rpm);
      gauge(c, 1186, 200, 20, speed);
      if (s.flash) {
        c.save();
        c.translate(992 + s.flash * 67, 779);
        c.scale(s.flash, 1);
        c.fillStyle = "#59ff85";
        c.shadowColor = "#20ff45";
        c.shadowBlur = 13;
        c.beginPath();
        c.moveTo(18, 0);
        c.lineTo(2, -13);
        c.lineTo(2, -5);
        c.lineTo(-15, -5);
        c.lineTo(-15, 5);
        c.lineTo(2, 5);
        c.lineTo(2, 13);
        c.closePath();
        c.fill();
        c.restore();
      }
      gauges.map.needsUpdate = true;
    }
    if (previous !== s || s.time - clock >= 1 / 30) {
      navigation(gps.ctx, s);
      gps.map.needsUpdate = true;
      previous = s;
      clock = s.time;
    }
  };
}
