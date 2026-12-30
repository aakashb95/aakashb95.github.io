import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import * as T from "three";
import { random } from "./route.js";
import { movingMaterial, vehicleAtlas, surface } from "./finishes.js";
import truckURL from "./art/truck.webp";

// Model space is in metres. Every vehicle starts at its rear bumper and
// extends down -Z. Bake rigid parts into one indexed mesh per articulated body.
const unit = new T.BoxGeometry(),
  sphere = new T.SphereGeometry(1, 12, 8),
  drum = new T.CylinderGeometry(1, 1, 1, 16);
const stalk = new T.CylinderGeometry(0.71, 1, 1, 4, 1, true),
  rod = new T.CylinderGeometry(1, 1, 1, 6),
  pebble = new T.IcosahedronGeometry(1, 0);
const up = new T.Vector3(0, 1, 0);
class Body {
  position = [];
  normal = [];
  color = [];
  index = [];
  axle = [];
  finish = [];
  // Map artwork to each part before merging. UVs rotate with the mesh.
  map(name, project, kind) {
    this.texture = name ? surface(name, project, kind) : null;
  }
  panel(name, x, y, z, w, h, d, side = 0, kind = 1) {
    this.map(name, (px, py, pz) => [0.5 + (side ? (z - pz) / d : (px - x) / w), 0.5 + (y - py) / h], kind);
    this.box(0x665443, x, y, z, w, h, d);
    this.map();
  }
  part(shape, c, x, y, z, w, h, d, rotation) {
    const rgb = new T.Color(c),
      vector = new T.Vector3(),
      q = new T.Quaternion();
    if (rotation?.isQuaternion) q.copy(rotation);
    else if (rotation) q.setFromEuler(new T.Euler(...rotation));
    const base = this.position.length / 3;
    const { position, normal } = shape.attributes;
    for (let i = 0; i < position.count; i++) {
      vector.fromBufferAttribute(position, i);
      vector.set(vector.x * w, vector.y * h, vector.z * d).applyQuaternion(q);
      this.position.push(vector.x + x, vector.y + y, vector.z + z);
      vector.fromBufferAttribute(normal, i);
      vector
        .set(vector.x / w, vector.y / h, vector.z / d)
        .normalize()
        .applyQuaternion(q);
      this.normal.push(vector.x, vector.y, vector.z);
      if (this.texture)
        this.finish.push(...this.texture(this.position.at(-3), this.position.at(-2), this.position.at(-1), vector));
      else this.finish.push(0, 0, c === steel ? 6 : c === glass ? 7 : 0);
      this.color.push(rgb.r, rgb.g, rgb.b);
      this.axle.push(this.spin || 0, this.center || 0);
    }
    if (shape.index) for (const i of shape.index.array) this.index.push(base + i);
    else for (let i = 0; i < position.count; i++) this.index.push(base + i);
  }
  box(...args) {
    this.part(unit, ...args);
  }
  ball(...args) {
    this.part(sphere, ...args);
  }
  bar(c, r, a, b, shape = rod) {
    const start = new T.Vector3(...a),
      delta = new T.Vector3(...b).sub(start);
    const len = delta.length();
    const mid = start.addScaledVector(delta, 0.5);
    this.part(shape, c, mid.x, mid.y, mid.z, r, len, r, new T.Quaternion().setFromUnitVectors(up, delta.normalize()));
  }
  geometry() {
    const g = new T.BufferGeometry();
    for (const name of ["position", "normal", "color", "axle", "finish"])
      g.setAttribute(name, new T.Float32BufferAttribute(this[name], name === "axle" ? 2 : 3));
    g.setIndex(this.index);
    return g;
  }
}
const rubber = 0x252429,
  black = 0x191a1c,
  steel = 0x98958d,
  glass = 0x384953,
  white = 0xe6e3d8,
  red = 0xff3622,
  amber = 0xffb425,
  alloy = 0xb9bbbc;
const sides = [-1, 1];
// Revolve a radial section around the axle to round off the shoulder of
// each tyre. The rim sits inside the sidewall instead of over the tread.
function wheels(m, z, r, width, gauge, hub = steel, bike = false) {
  const disk = (c, x, radius, w) => m.part(drum, c, x, r, z, radius, w, radius, [0, 0, Math.PI / 2]);
  if (!bike) m.bar(black, r * 0.19, [-gauge, r, z], [gauge, r, z]);
  m.spin = r;
  m.center = z;
  const profile = [
    [0.58, -0.45],
    [0.68, -0.49],
    [0.82, -0.51],
    [0.94, -0.46],
    [1, -0.34],
    [1, -0.15],
    [0.981, -0.14],
    [0.981, -0.11],
    [1, -0.1],
    [1, 0.1],
    [0.981, 0.11],
    [0.981, 0.14],
    [1, 0.15],
    [1, 0.34],
    [0.94, 0.46],
    [0.82, 0.51],
    [0.68, 0.49],
    [0.58, 0.45],
  ];
  const tyre = new T.LatheGeometry(
    profile.map(([a, b]) => new T.Vector2(r * a, b * width)),
    32
  );
  for (const side of sides) {
    const x = gauge * side;
    const face = x + side * width * 0.47;
    if (bike) {
      if (side < 0) continue;
      for (const [radius, section, color] of [
        [r - width / 2, width / 2, rubber],
        [r - width, 0.016, steel],
        [r - width + 0.022, 0.012, 0x3f3936],
      ]) {
        m.part(new T.TorusGeometry(radius, section, 10, 36), color, 0, r, z, 1, 1, 1, [0, Math.PI / 2, 0]);
      }
      for (let j = 0; j < 9; j++) m.box(0x857e73, 0, r, z, 0.016, 2 * r - 0.217, 0.009, [(j * Math.PI) / 9, 0, 0]);
      disk(0x817c72, 0, 0.077, 0.154);
      disk(steel, 0.046, 0.121, 0.015);
      disk(black, 0.059, 0.086, 0.014);
    } else {
      m.part(tyre, 0x252321, x, r, z, 1, 1, 1, [0, 0, -Math.PI / 2]);
      if (r > 0.7) {
        for (let i = 0; i < 32; i++) {
          const a = (Math.PI * i) / 16;
          for (const k of sides)
            m.box(
              0x35312f,
              x + k * width * 0.206,
              r + 0.989 * r * Math.cos(a),
              z + 0.989 * r * Math.sin(a),
              width * 0.55,
              0.043,
              0.066,
              [a, k * 0.47, 0]
            );
        }
      }
      if (hub === alloy) {
        // Passenger cars: a dished alloy that stays inside the wheel arch.
        const rim = x + side * width * 0.4;
        disk(black, rim - side * 0.01, r * 0.6, 0.014);
        m.part(new T.TorusGeometry(0.585 * r, 0.012, 6, 28), steel, rim + side * 0.008, r, z, 1, 1, 1, [
          0,
          Math.PI / 2,
          0,
        ]);
        for (let i = 0; i < 10; i++) {
          // Pair the spokes to make five split arms.
          const a = (Math.PI * 2 * (Math.floor(i / 2) + (i % 2 ? 0.17 : -0.17))) / 5;
          m.box(
            steel,
            rim + side * 0.007,
            r + 0.34 * r * Math.cos(a),
            z + 0.34 * r * Math.sin(a),
            0.02,
            r * 0.5,
            r * 0.075,
            [a, 0, 0]
          );
        }
        disk(steel, rim + side * 0.01, r * 0.15, 0.024);
        disk(black, rim + side * 0.023, r * 0.09, 0.008);
        continue;
      }
      const sideImage = hub === steel ? "tyre" : "rearWheel";
      // The radial texture covers the outboard face only.
      m.map(sideImage, (_, y, d) => [0.5 + ((z - d) / r) * 0.456, 0.5 + ((r - y) / r) * 0.456]);
      disk(0x3a342e, face, r * 0.904, 0.014);
      m.map();
      m.part(new T.TorusGeometry(0.542 * r, 0.013, 6, 32), 0x946e48, face + side * 0.017, r, z, 1, 1, 1, [
        0,
        Math.PI / 2,
        0,
      ]);
      disk(0x554036, face + side * 0.029, r * 0.216, 0.068);
      disk(0x886d54, face + side * 0.077, r * 0.135, 0.032);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        m.part(
          rod,
          0x998574,
          face + side * 0.041,
          r + r * 0.28 * Math.sin(a),
          z + r * 0.28 * Math.cos(a),
          0.017,
          0.05,
          0.017,
          [0, 0, Math.PI / 2]
        );
      }
    }
  }
  m.spin = 0;
}
function lights(m, x, y, z) {
  for (const side of sides) {
    m.box(black, x * side, y, z, 0.48, 0.19, 0.09);
    m.panel("lamp", x * side, y, z + 0.051, 0.34, 0.145, 0.027, 0, 5);
    for (const dy of [-0.07, 0, 0.07]) m.box(0x372d26, x * side, y + dy, z + 0.067, 0.37, 0.008, 0.01);
    m.box(amber, (x + 0.165) * side, y, z + 0.051, 0.07, 0.125, 0.025);
  }
}
function truck(color, tipper = false) {
  const m = new Body(),
    length = tipper ? 7.5 : 13,
    distance = length - 2.62;
  m.box(black, 0, 0.77, -length / 2, 1.86, 0.46, length - 0.25);
  for (const z of tipper ? [-1.2, -2.52, -6.25] : [-1.4, -2.62, -3.84, -11.68]) wheels(m, z, 0.53, 0.39, 1.01);
  m.box(0x403735, 0, 1.09, -distance / 2, 2.55, 0.25, distance);
  const h = tipper ? 1.46 : 2.6;
  m.map("container", (_, y, z) => [-z / distance, 1 - (y - 1.2) / h], 2);
  m.box(color, 0, 1.2 + h / 2, -distance / 2, 2.44, h, distance);
  m.map();
  for (const side of sides) {
    m.map("container", (_, y, z) => [-z / distance, 1 - (y - 1.2) / h], 2);
    const ribs = tipper ? 7 : 40;
    for (let j = 0; j < ribs; j++)
      m.box(color, side * 1.224, 1.2 + h / 2, (-(j + 0.5) * distance) / ribs, 0.074, h - 0.04, tipper ? 0.112 : 0.116);
    m.map();
    for (const y of [1.22, 1.18 + h]) m.box(color, side * 1.235, y, -distance / 2, 0.092, 0.085, distance);
    for (let j = 0.28; j < distance; j += 1.2) m.box(0xe8a535, side * 1.285, 1.23, -j, 0.012, 0.038, 0.32);
    for (const y of [0.51, 0.77])
      m.panel("guard", side * 1.17, y, -distance * 0.659, 0.064, 0.131, distance * 0.411, side);
    for (const j of [0.47, 0.83]) m.box(0x543b30, side * 1.095, 0.761, -distance * j, 0.09, 0.612, 0.075);
    m.panel("diesel", side * 1.045, 0.704, -distance * 0.927, 0.414, 0.593, distance * 0.137, side);
    m.box(0x2b2624, side * 0.98, 0.65, -0.77, 0.48, 0.91, 0.065);
    // Cab surrounds, door frames, visor and split steps.
    m.panel("cab", side * 1.218, 2.039, -length + 1.253, 0.049, 1.783, 2.334, side);
    m.box(glass, side * 1.245, 2.385, -length + 0.956, 0.017, 0.717, 0.653);
    m.box(0x29201c, side * 1.249, 2.385, -length + 1.304, 0.035, 0.746, 0.037);
    m.box(steel, side * 1.266, 1.853, -length + 1.37, 0.043, 0.053, 0.201);
    for (const y of [0.46, 0.7, 0.94]) m.box(0x524639, side * 1.13, y, -length + 0.299, 0.324, 0.051, 0.487);
    for (let i = 0; i < 11; i++) {
      const a = (Math.PI * i) / 10;
      m.box(
        0x663f2d,
        side * 1.18,
        0.536 + 0.648 * Math.sin(a),
        -length + 1.324 + 0.648 * Math.cos(a),
        0.22,
        0.084,
        0.204,
        [a, 0, 0]
      );
    }
    for (const y of [2.99, 3.125]) m.box(0x86381e, side * 1.238, y, -length + 1.199, 0.097, 0.064, 2.453);
    m.bar(black, 0.035, [side * 1.2, 2.76, -length + 0.21], [side * 1.48, 2.65, -length + 0.12]);
    m.box(black, side * 1.45, 2.46, -length + 0.15, 0.17, 0.39, 0.1);
    m.box(0xffefc6, side * 0.93, 0.98, -length, 0.4, 0.18, 0.07);
  }
  m.box(tipper ? amber : 0xbf5128, 0, 2.071, -length + 1.23, 2.42, 2.015, 2.41);
  m.box(0x563527, 0, 0.82, -length + 0.22, 2.31, 0.55, 0.47);
  m.box(glass, 0, 2.3, -length, 2.19, 0.9, 0.05);
  m.box(white, 0, 3.09, -length + 1.12, 2.52, 0.13, 2.39);
  m.box(black, 0, 1.19, -length, 1.35, 0.64, 0.05);
  m.box(steel, 0, 0.56, -length, 2.44, 0.23, 0.11);
  for (let j = 0; j < 5; j++) m.box(steel, 0, 0.94 + j * 0.109, -length - 0.04, 1.33, 0.026, 0.02);
  m.box(0x634842, 0, 0.52, 0, 2.46, 0.13, 0.14);
  m.panel("bumper", 0, 0.52, 0.073, 2.415, 0.146, 0.02);
  m.panel("plate", 0, 0.753, 0.079, 0.487, 0.24, 0.035);
  for (const side of sides) {
    for (const x of [0.51, 0.58, 1.09]) m.box(0x271e19, side * x, 0.74, 0.018, 0.034, 0.32, 0.077);
    m.box(0x58322c, side * 0.624, 0.632, 0.057, 0.213, 0.037, 0.058);
    for (let j = 0; j < 7; j++)
      m.box(j % 2 ? 0x29211d : 0x594337, side * (0.781 + j * 0.067), 0.29, -0.777, 0.011, 0.162, 0.02);
  }
  for (const side of sides)
    for (const y of [1.79, 2.638, 3.36]) m.box(0x984730, side * 1.175, y, 0.04, 0.129, 0.028, 0.031);
  m.box(0x413331, 0, 0.78, -0.11, 2.4, 0.4, 0.18);
  lights(m, 0.92, 0.799, 0.01);
  if (!tipper)
    for (const x of [-0.178, 0.285]) {
      m.bar(0x826a50, 0.017, [x, 1.583, 0.045], [x, 3.73, 0.045]);
      for (const y of [1.68, 2.406, 2.98, 3.615]) m.box(0x624032, x, y, 0.063, 0.086, 0.047, 0.037);
      m.bar(0x604531, 0.018, [x, 2.028, 0.066], [x + Math.sign(x) * 0.337, 2.028, 0.063]);
    }
  return m.geometry();
}

// A loft joins cross-sections listed from the bottom up. The extra rings
// form the rounded shoulders of loads, jacket folds and helmet openings.
function loft(m, color, rows, segments = 24, power = 1, variation = 0, faces) {
  const positions = [],
    indices = [];
  const shape = (t) => Math.sign(t) * Math.pow(Math.abs(t), power);
  for (let i = 0; i < rows.length; i++) {
    const [y, rx, rz, z, x = 0] = rows[i];
    for (let j = 0; j < segments; j++) {
      const a = (2 * Math.PI * j) / segments;
      const r = 1 + variation * (Math.sin(7 * a + y) + Math.sin(11 * a - y * 2) + Math.sin(5 * a + 3 * y));
      positions.push(
        x + r * rx * shape(Math.sin(a)),
        y + variation * Math.cos(j * 4.8 + i),
        z + r * rz * shape(Math.cos(a))
      );
      if (i) {
        const n = i * segments + j,
          k = i * segments + ((j + 1) % segments);
        indices.push(n - segments, k - segments, n, n, k - segments, k);
      }
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  if (faces) {
    // Split vertices at projection seams so a triangle can never interpolate
    // between unrelated regions of the shared texture.
    const flat = geometry.toNonIndexed(),
      normals = flat.attributes.normal;
    let index = 0;
    m.texture = (x, y, z) => {
      const i = index - (index % 3);
      index++;
      const nz = (normals.getZ(i) + normals.getZ(i + 1) + normals.getZ(i + 2)) / 3;
      return faces[Math.abs(nz) > 0.58 ? 0 : 1](x, y, z);
    };
    m.part(flat, color, 0, 0, 0, 1, 1, 1);
    m.map();
  } else m.part(geometry, color, 0, 0, 0, 1, 1, 1);
}
function trailer() {
  const m = new Body(),
    rand = random(725);
  m.box(black, 0, 0.74, -3.8, 1.9, 0.27, 7.58);
  wheels(m, -1.48, 0.51, 0.34, 1.06);
  wheels(m, -5.97, 0.51, 0.34, 1.06);
  m.box(0x674930, 0, 0.924, -3.8, 2.647, 0.172, 7.57);
  m.box(0x445550, 0, 1.285, -3.8, 2.597, 0.576, 7.56);
  m.panel("gate", 0, 1.323, 0.009, 2.647, 0.671, 0.056);
  m.panel("iron", 0, 0.826, 0.015, 1.594, 0.307, 0.054);
  m.panel("plate", 0.535, 0.824, 0.054, 0.383, 0.185, 0.032);
  lights(m, 0.999, 0.803, 0.028);
  for (const side of sides) {
    m.panel("bed", side * 1.323, 1.313, -3.8, 0.062, 0.704, 7.55, side);
    m.bar(0xc53a17, 0.017, [side * 0.275, 1.124, 0.059], [0, 1.597, 0.059]);
    for (let j = 0; j < 6; j++) {
      const z = -0.24 - j * 1.416;
      m.bar(0x765132, 0.038, [side * 1.341, 0.941, z], [side * 1.428, 2.507 + rand() * 0.36, z]);
      for (const y of [0.993, 1.599]) {
        m.box(0xc18f4f, side * 1.395, y, z, 0.076, 0.078, 0.131);
        m.box(0x422e21, side * 1.438, y, z, 0.026, 0.041, 0.045);
      }
    }
    for (const x of [0.412, 1.27]) m.box(0x805330, x * side, 1.331, 0.056, 0.043, 0.713, 0.042);
    for (let j = 0; j < 4; j++)
      m.box(0x704226, side * 0.979, 0.753 + j * 0.046, -1.472, 0.112, 0.027, 1.68 - j * 0.188);
  }
  m.bar(0x593c26, 0.075, [0, 0.743, -7.423], [0, 0.719, -8.874]);
  // Each face gets its own projection onto the same continuous load.
  const rear = surface("rearLoad", (x, y) => [0.5 + x / 3.27, (4.06 - y) / 2.47]);
  const flank = surface("sideLoad", (x, y, z) => [-z / 7.6, (4.05 - y) / 2.46]);

  loft(
    m,
    0x78603e,
    [
      [1.5, 1.26, 3.75, -3.8],
      [1.87, 1.364, 3.856, -3.8],
      [2.3, 1.42, 3.9, -3.82],
      [2.71, 1.435, 3.941, -3.836],
      [3.09, 1.414, 3.884, -3.812],
      [3.41, 1.363, 3.787, -3.796],
      [3.68, 1.161, 3.721, -3.78],
      [3.887, 0.821, 3.303, -3.8],
      [4.003, 0.441, 2.72, -3.98],
      [4.08, 0.018, 0.012, -3.95],
    ],
    64,
    0.33,
    0.013,
    [rear, flank]
  );
  m.map();
  const colors = [0x826235, 0xd2b06e, 0x998345, 0x746130, 0x978353, 0xbd9252, 0x9a9647, 0x67562e, 0xb89162];
  const leaf = (a, b, c, r) => {
    const tint = colors[Math.floor(rand() * colors.length)];
    // Curve the drooping tips instead of bending each leaf at one sharp elbow.
    let last = a;
    for (let k = 1; k <= 5; k++) {
      const t = k / 5,
        u = 1 - t;
      const point = a.map(
        (value, i) => u * u * value + 2 * t * u * (b[i] * 1.45 - 0.225 * (a[i] + c[i])) + t * t * c[i]
      );
      m.bar(tint, r * (1 - 0.76 * t), last, point, stalk);
      last = point;
    }
  };
  for (let i = 0; i < 216; i++) {
    const x = rand() * 2.64 - 1.32,
      y = 3.82 - 0.423 * x * x + rand() * 0.32,
      z = rand() * 0.36;
    const spread = (rand() - 0.5) * 0.52;
    leaf(
      [x * 0.68, y, -0.512],
      [x, y - 0.11, z],
      [x * 1.235 + spread, y - 0.35 - rand() * 1.68, z + 0.11 + rand() * 0.226],
      0.006 + rand() * 0.013
    );
    const low = 1.812 + rand() * 1.61;
    const end = [x, low, 0.183 + rand() * 0.127];
    m.bar(colors[i % 9], 0.018, [x * 0.84, low + 0.166, -0.093], end, rod);
    m.bar(i % 4 ? 0xc09868 : 0x50311d, 0.014, end, [x, low - 0.003, end[2] + 0.012], rod);
  }
  for (let i = 0; i < 238; i++) {
    const z = -rand() * 7.454,
      side = i % 2 ? 1 : -1,
      y = 3.35 + rand() * 0.7;
    const d = rand() * 0.967 - 0.48;
    leaf(
      [side * 0.74, y, z],
      [side * 1.426, y - 0.305, z + d],
      [side * (1.46 + rand() * 0.326), y - 0.43 - rand() * 1.72, z + d * 1.9],
      0.009 + rand() * 0.012
    );
    const h = 1.76 + rand() * 1.66;
    m.bar(
      colors[i % 9],
      0.018,
      [side * 1.481, h, z + 0.37],
      [side * 1.456, h + 0.127, Math.max(-7.8, z - 1.055)],
      stalk
    );
  }
  for (let i = 0; i < 118; i++) {
    const z = -rand() * 7.62,
      x = rand() * 1.98 - 0.99;
    m.bar(colors[i % 9], 0.016, [x, 3.63, z], [x * 1.46, 3.91 + rand() * 0.29, z + 0.583], stalk);
  }
  for (const side of sides) {
    for (const z of [-0.35, -2.07, -4.78, -6.94]) {
      const rope = [
        [side * 1.354, 0.945, z],
        [side * 1.589, 2.697, z - 0.22],
        [side * 1.454, 3.627, z - 0.19],
        [side * 0.879, 3.997, z],
        [0, 4.092, z],
      ];
      for (let i = 1; i < rope.length; i++) m.bar(0x4a301d, 0.022, rope[i - 1], rope[i]);
    }
    m.bar(0x614126, 0.017, [side * 1.239, 1.622, 0.132], [side * 0.625, 3.56, 0.361]);
    m.bar(0x614126, 0.017, [side * 0.625, 3.56, 0.361], [0, 4.09, -0.291]);
  }
  return m.geometry();
}
function tractor() {
  const m = new Body();
  m.box(0x383330, 0, 0.73, -1.85, 1.18, 0.55, 3.66);
  wheels(m, -0.93, 0.82, 0.41, 0.87, 0xd55928);
  wheels(m, -3, 0.48, 0.26, 0.77, 0xe6ac41);
  m.box(0xb9381b, 0, 1.24, -2.65, 1.1, 0.89, 1.88);
  m.box(black, 0, 1.27, -3.61, 0.89, 0.57, 0.03);
  m.bar(black, 0.08, [0.36, 1.43, -2.68], [0.36, 2.47, -2.68]);
  for (const i of sides) {
    m.box(0xda4b28, 0.88 * i, 1.74, -0.93, 0.52, 0.1, 1.65);
    m.bar(black, 0.035, [0.81 * i, 1.48, -0.41], [0.81 * i, 2.74, -0.41]);
    m.bar(black, 0.03, [0.81 * i, 1.5, -1.73], [0.81 * i, 2.74, -1.73]);
  }
  m.box(0x9e886b, 0, 2.755, -1.16, 2.023, 0.09, 2.06);
  m.panel("roof", 0, 2.724, -0.13, 2.044, 0.16, 0.08);
  m.ball(0xb8a480, 0, 2.768, -1.164, 1.08, 0.166, 1.24);
  m.box(0x473127, 0, 1.14, -0.33, 0.703, 0.598, 0.34);
  m.box(0x884735, 0, 1.375, -0.118, 0.651, 0.472, 0.125);
  lights(m, 0.824, 1.683, -0.065);
  for (const i of sides) {
    m.box(0x7b3727, i * 0.91, 1.7, -0.976, 0.554, 0.064, 1.694);
    m.bar(0x514135, 0.041, [i * 0.189, 0.643, -0.214], [i * 0.364, 0.54, 0.284]);
    m.bar(0x2a251f, 0.02, [i * 0.366, 1.455, -0.687], [i * 0.364, 0.54, 0.284]);
  }
  for (const side of sides) {
    m.panel("roof", side * 1.016, 2.72, -1.16, 0.028, 0.217, 2.089, side);
    m.panel("motor", side * 0.56, 1.31, -2.65, 0.032, 0.54, 1.873, side);
    m.panel("engine", side * 0.499, 0.739, -2.625, 0.102, 0.516, 1.31, side);
    for (const y of [0.52, 0.719]) m.box(steel, side * 0.637, y, -1.986, 0.42, 0.051, 0.308);
    m.bar(0xe4dbc7, 0.078, [side * 0.218, 1.936, -1.179], [side * 0.251, 1.675, -1.512]);
    m.bar(0x835341, 0.054, [side * 0.251, 1.675, -1.512], [side * 0.153, 1.788, -1.81]);
    m.bar(0x3c3433, 0.121, [side * 0.128, 1.414, -1.078], [side * 0.223, 1.244, -1.68]);
    m.bar(0x3c3433, 0.082, [side * 0.223, 1.244, -1.68], [side * 0.338, 0.857, -1.84]);
  }
  m.bar(black, 0.032, [0, 1.239, -1.939], [0, 1.732, -1.79]);
  m.part(new T.TorusGeometry(0.209, 0.019, 7, 22), black, 0, 1.75, -1.79, 1, 1, 1, [1.1, 0, 0]);
  m.box(black, 0, 1.37, -0.836, 0.619, 0.681, 0.112);
  m.ball(0xe1d8bd, 0, 2.317, -1.223, 0.163, 0.083, 0.185);
  m.ball(0xb9ae96, 0, 2.334, -1.23, 0.168, 0.034, 0.191, [-0.12, 0, 0.06]);
  m.map("jacket", (x, y) => [0.5 + x * 1.79, (2.09 - y) * 1.74], 3);
  loft(
    m,
    0xd6cbb7,
    [
      [1.29, 0.197, 0.132, -1.06],
      [1.47, 0.234, 0.153, -1.071],
      [1.74, 0.219, 0.177, -1.15],
      [1.935, 0.262, 0.135, -1.203],
      [2.083, 0.094, 0.093, -1.226],
    ],
    22,
    0.85,
    0.01
  );
  m.map();
  m.ball(0x74432a, 0, 2.197, -1.232, 0.136, 0.17, 0.151);
  m.ball(0x996349, 0, 2.19, -1.385, 0.032, 0.04, 0.027);
  for (const side of sides) m.ball(0x8d5336, 0.131 * side, 2.186, -1.218, 0.021, 0.041, 0.029);
  return m.geometry();
}
function motorcycle(shirt) {
  const m = new Body();
  wheels(m, -0.34, 0.32, 0.122, 0, steel, true);
  wheels(m, -1.68, 0.32, 0.117, 0, steel, true);
  m.box(black, 0, 0.49, -1, 0.316, 0.36, 0.51);
  m.ball(0x241d1c, 0, 0.798, -1.22, 0.181, 0.168, 0.327);
  m.ball(0x242021, 0, 0.754, -0.636, 0.171, 0.092, 0.531);
  m.box(black, 0, 0.524, -0.134, 0.155, 0.37, 0.055, [0.29, 0, 0]);
  m.panel("number", 0, 0.574, -0.072, 0.243, 0.138, 0.024);
  m.panel("stop", 0, 0.722, -0.079, 0.19, 0.103, 0.06, 0, 5);
  m.box(black, 0, 0.714, -0.182, 0.22, 0.136, 0.17);
  m.ball(0xffefd3, 0, 0.932, -1.607, 0.119, 0.115, 0.088);
  m.bar(steel, 0.052, [0.19, 0.322, -0.022], [0.19, 0.298, -0.89], drum);
  m.bar(black, 0.036, [0.19, 0.322, -0.011], [0.19, 0.322, -0.035], drum);
  m.bar(steel, 0.029, [0.19, 0.298, -0.89], [0.13, 0.311, -1.279]);
  m.bar(steel, 0.018, [-0.158, 0.823, -0.137], [0.158, 0.823, -0.137]);
  m.bar(black, 0.024, [-0.207, 0.315, -0.866], [0.207, 0.315, -0.866]);
  for (const side of sides) {
    m.panel("tank", side * 0.167, 0.802, -1.24, 0.028, 0.158, 0.354, side);
    m.panel("engine", side * 0.169, 0.496, -1.047, 0.024, 0.278, 0.431, side);
    m.panel("seat", side * 0.148, 0.738, -0.609, 0.03, 0.087, 0.79, side);
    m.bar(steel, 0.018, [side * 0.158, 0.823, -0.137], [side * 0.152, 0.776, -0.454]);
    m.bar(steel, 0.023, [side * 0.088, 0.32, -1.68], [side * 0.088, 1.03, -1.46]);
    m.bar(0x5a5a59, 0.035, [side * 0.088, 0.32, -1.68], [side * 0.088, 0.644, -1.584]);
    m.bar(steel, 0.021, [side * 0.111, 0.32, -0.34], [side * 0.111, 0.66, -0.444]);
    m.bar(black, 0.032, [side * 0.114, 0.32, -0.34], [side * 0.114, 0.356, -0.952]);
    for (let j = 0; j < 9; j++)
      m.bar(
        j % 2 ? steel : black,
        0.032,
        [side * 0.111, 0.376 + j * 0.028, -0.36 - j * 0.0085],
        [side * 0.111, 0.397 + j * 0.028, -0.368 - j * 0.0085],
        drum
      );
    m.bar(black, 0.019, [0, 1, -1.46], [side * 0.34, 1.063, -1.3]);
    m.bar(black, 0.009, [side * 0.27, 1.06, -1.36], [side * 0.405, 1.229, -1.4]);
    m.ball(steel, side * 0.407, 1.234, -1.403, 0.062, 0.043, 0.022);
    m.ball(black, side * 0.407, 1.234, -1.4, 0.071, 0.048, 0.018);
    m.ball(amber, side * 0.158, 0.681, -0.149, 0.044, 0.032, 0.036);
    m.bar(black, 0.017, [0, 0.686, -0.184], [side * 0.14, 0.686, -0.181]);
    const knee = [side * 0.215, 0.716, -1.069],
      foot = [side * 0.219, 0.393, -0.868];
    m.map("jeans", (x, y, z) => [0.5 + (0.94 + z) * 3.9, (0.91 - y) * 1.85]);
    m.bar(0x644831, 0.101, [side * 0.103, 0.895, -0.681], knee, drum);
    m.ball(0x644831, ...knee, 0.097, 0.098, 0.093);
    m.bar(0x644831, 0.074, knee, foot, drum);
    m.map();
    m.ball(0x403124, side * 0.219, 0.347, -0.913, 0.073, 0.061, 0.143);
    m.box(0x211e1a, side * 0.219, 0.298, -0.916, 0.145, 0.026, 0.246);
    const elbow = [side * 0.298, 1.107, -0.938];
    m.map("sleeve", (x, y, z) => [0.5 + side * (Math.abs(x) - 0.247) * 4.9, (1.363 - y) * 3.5], 3);
    m.ball(shirt, side * 0.192, 1.312, -0.807, 0.083, 0.086, 0.091);
    m.bar(shirt, 0.074, [side * 0.198, 1.316, -0.802], elbow, drum);
    m.ball(shirt, ...elbow, 0.072, 0.068, 0.066);
    m.bar(shirt, 0.061, elbow, [side * 0.317, 1.101, -1.088], drum);
    m.bar(shirt, 0.067, [side * 0.314, 1.097, -1.066], [side * 0.316, 1.091, -1.103], drum);
    m.map();
    m.bar(0x965732, 0.045, [side * 0.317, 1.095, -1.091], [side * 0.322, 1.062, -1.278], drum);
    m.ball(0x784c36, side * 0.325, 1.062, -1.308, 0.052, 0.042, 0.064);
  }
  m.map("jeans", (x, y) => [0.5 + x * 2.36, (0.972 - y) * 4]);
  m.ball(0x5d422d, 0, 0.867, -0.7, 0.19, 0.081, 0.14);
  m.map();
  m.map("jacket", (x, y) => [0.5 + x * 1.96, (1.431 - y) * 1.957], 3);
  loft(
    m,
    shirt,
    [
      [0.861, 0.157, 0.132, -0.669],
      [0.904, 0.206, 0.154, -0.672],
      [0.956, 0.191, 0.13, -0.69],
      [0.983, 0.197, 0.146, -0.698],
      [1.016, 0.178, 0.129, -0.703],
      [1.052, 0.189, 0.141, -0.728],
      [1.086, 0.184, 0.128, -0.737],
      [1.224, 0.211, 0.142, -0.769],
      [1.326, 0.222, 0.133, -0.799],
      [1.368, 0.197, 0.12, -0.824],
      [1.411, 0.102, 0.107, -0.835],
      [1.423, 0.103, 0.104, -0.844],
    ],
    28,
    0.88,
    0.009
  );
  m.map();
  m.bar(0x623821, 0.085, [0, 1.395, -0.836], [0, 1.529, -0.862]);
  m.map("helmet", (x, y) => [0.5 + x * 3.2, (1.75 - y) * 3.27], 4);
  loft(m, 0x27252a, [
    [1.459, 0.114, 0.143, -0.879],
    [1.484, 0.139, 0.164, -0.88],
    [1.516, 0.144, 0.177, -0.881],
    [1.607, 0.145, 0.18, -0.883],
    [1.671, 0.13, 0.159, -0.886],
    [1.716, 0.096, 0.121, -0.888],
    [1.739, 0.046, 0.068, -0.889],
    [1.745, 0.001, 0.001, -0.89],
  ]);
  m.map();
  m.ball(glass, 0, 1.578, -0.975, 0.147, 0.088, 0.106);
  m.bar(0x393332, 0.012, [-0.112, 1.481, -0.786], [0.112, 1.481, -0.786]);
  for (const side of sides) m.ball(0x484647, side * 0.143, 1.593, -0.922, 0.011, 0.023, 0.025);
  return m.geometry();
}
// The two bus liveries share a full chassis, opening windows and roof rails.
function bus(variant) {
  const m = new Body(),
    local = variant !== 1;
  const paint = [0xb7251e, 0x15467a, 0xb03c27][variant],
    cream = 0xf4ddaa;
  const round = (c, x, y, z, w, h, d, r) => m.part(new RoundedBoxGeometry(w, h, d, 2, r), c, x, y, z, 1, 1, 1);
  wheels(m, -2.21, 0.514, 0.305, 1.118);
  wheels(m, -8.97, 0.514, 0.305, 1.118);
  m.box(black, 0, 0.537, -5.7, 2.11, 0.41, 10.95);
  m.map("pressedSteel", (x, y, z, n) => [Math.abs(n.x) > 0.7 ? -z / 11.4 : 0.5 + x / 2.49, 1 - (y - 0.447) / 2.604], 9);
  round(paint, 0, 1.749, -5.7, 2.48, 2.604, 11.26, 0.18);
  m.map();
  round(local ? cream : 0xe4e6de, 0, 2.446, -5.7, 2.492, 1.42, 11.27, 0.18);
  round(0xccc3ac, 0, 3.147, -5.7, 2.47, 0.22, 11.21, 0.11);
  for (const z of [-2.5, -5.2, -7.9]) round(steel, 0, 3.27, z, 1.12, 0.11, 1.02, 0.04);
  for (const side of sides) {
    const x = 1.25 * side;
    for (const z of [-2.21, -8.97]) {
      m.part(drum, black, x, 0.523, z, 0.545, 0.026, 0.545, [0, 0, Math.PI / 2]);
      m.part(new T.TorusGeometry(0.56, 0.038, 6, 24, Math.PI), rubber, x * 1.013, 0.515, z, 1, 1, 1, [
        0,
        Math.PI / 2,
        0,
      ]);
      m.box(black, x * 0.918, 0.321, z + 0.62, 0.279, 0.401, 0.05);
    }
    m.box(0x342f30, x, 2.326, -5.7, 0.03, 1.09, 10.73);
    for (let j = 0; j < 10; j++) {
      const z = -0.94 - j * 1.056;
      m.box(glass, x * 1.015, 2.324, z, 0.02, 0.976, 0.958);
      m.box(local ? cream : steel, x * 1.018, 2.33, z + 0.51, 0.019, 1.09, 0.044);
      if (local) {
        m.box(black, x * 1.023, 2.39, z, 0.01, 0.05, 0.97);
        m.box(steel, x * 1.024, 2.11, z, 0.014, 0.023, 0.97);
        m.box(steel, x * 1.023, 2.11, z + 0.08, 0.012, 0.53, 0.02);
      } else m.box(0x494c66, x * 1.026, 2.33, z - 0.37, 0.02, 0.98, 0.19);
    }
    for (const [y, c, h] of [
      [0.56, black, 0.1],
      [1.48, cream, 0.13],
      [1.6, amber, 0.046],
      [1.773, steel, 0.03],
      [2.916, paint, 0.09],
    ]) {
      m.box(c, x, y, -5.7, 0.029, h, 10.92);
    }
    for (let i = 0; i < 4; i++) {
      m.box(0x2e2422, x, 0.992, -3.51 - i * 1.13, 0.012, 0.76, 0.017);
      m.box(steel, x, 1.246, -4.07 - i * 1.13, 0.023, 0.048, 0.173);
    }
    for (const z of [-0.48, -3, -6, -8, -10.9]) m.box(amber, x, 0.744, z, 0.028, 0.071, 0.155);
    m.bar(black, 0.026, [side * 1.13, 2.81, -10.97], [side * 1.48, 2.6, -11.69]);
    round(black, side * 1.46, 2.42, -11.63, 0.23, 0.49, 0.122, 0.053);
    if (local) {
      m.bar(steel, 0.025, [side * 1.05, 3.465, -0.47], [side * 1.05, 3.465, -8.92]);
      for (let i = 0; i < 7; i++) m.box(steel, side * 1.05, 3.346, -0.49 - 1.396 * i, 0.043, 0.236, 0.043);
    }
    round(black, 0.991 * side, 1.05, -0.055, 0.273, 0.721, 0.104, 0.052);
    m.panel("lamp", 0.991 * side, 1.193, 0.011, 0.21, 0.19, 0.03, 0, 5);
    m.box(amber, 0.991 * side, 0.972, 0.018, 0.21, 0.134, 0.027);
    m.box(white, 0.991 * side, 0.81, 0.018, 0.21, 0.088, 0.027);
    m.box(0xffeac7, side * 0.92, 1.05, -11.347, 0.44, 0.23, 0.047);
    for (const y of [3.012, 1.505]) m.box(y > 2 ? red : amber, side * 0.995, y, -0.066, 0.19, 0.075, 0.051);
  }
  for (const z of [-0.04, -11.36]) {
    round(black, 0, 0.554, z, 2.42, 0.23, 0.15, 0.066);
    round(black, 0, 2.235, z, 2.16, 1.019, 0.094, 0.045);
    round(glass, 0, 2.232, z + (z < -1 ? -0.05 : 0.05), 2.035, 0.93, 0.04, 0.018);
  }
  m.box(black, 0, 2.232, -11.444, 0.042, 0.979, 0.027);
  for (let i = 0; i < 5; i++) m.box(black, 0, 0.88 + i * 0.085, -11.351, 1.142, 0.042, 0.022);
  m.box(cream, 0, 1.544, -0.062, 2.286, 0.111, 0.037);
  m.panel(variant === 2 ? "kolhapur" : "karad", local ? 0.176 : 0, 2.927, -0.023, 1.389, 0.269, 0.045);
  m.panel(local ? "local" : "travels", local ? 0.135 : 0, 1.241, -0.022, 1.31, 0.286, 0.048);
  m.panel("routePlate" + variant, 0, 0.837, -0.022, 0.58, 0.151, 0.048);
  for (let j = 0; j < 7; j++) m.box(black, 0, 1.875 + j * 0.115, 0.04, 2.026, 0.016, 0.015);
  if (local) {
    for (const x of [-0.915, -0.592]) m.bar(steel, 0.019, [x, 0.655, 0.107], [x, 3.394, 0.107]);
    for (let j = 0; j < 10; j++)
      m.bar(steel, 0.017, [-0.915, 0.724 + j * 0.284, 0.107], [-0.592, 0.724 + j * 0.284, 0.107]);
  }
  return m.geometry();
}

function tempo(variant) {
  const m = new Body(),
    cab = [0xeadfc3, 0xe19621, 0xdfebe3][variant],
    bed = [0x37707b, 0xa84c24, 0x586548][variant];
  wheels(m, -0.965, 0.353, 0.218, 0.825);
  wheels(m, -4.02, 0.353, 0.218, 0.825);
  m.box(black, 0, 0.457, -2.356, 1.55, 0.272, 4.415);
  m.part(new RoundedBoxGeometry(1.764, 1.71, 1.626, 2, 0.172), cab, 0, 1.26, -3.921, 1, 1, 1);
  m.box(glass, 0, 1.636, -4.702, 1.554, 0.633, 0.059, [0.138, 0, 0]);
  m.box(black, 0, 0.902, -4.744, 0.886, 0.259, 0.03);
  m.box(black, 0, 0.519, -4.726, 1.742, 0.176, 0.13);
  m.box(0x393634, 0, 0.638, -1.59, 1.829, 0.224, 2.95);
  m.map("pressedSteel", (x, y, z, n) => [Math.abs(n.x) > 0.7 ? -z / 3.08 : 0.5 + x / 1.79, 1 - (y - 0.724) / 0.968], 9);
  m.box(bed, 0, 1.208, -1.57, 1.795, 0.968, 2.924);
  m.map();
  for (let j = 0; j < 4; j++) {
    const y = 0.804 + j * 0.242;
    m.box(0x49372c, 0, y, -0.09, 1.827, 0.027, 0.057);
    for (const side of sides) m.box(0x483b32, side * 0.91, y, -1.568, 0.04, 0.028, 2.927);
  }
  if (variant !== 1) {
    const cover = variant === 0 ? 0x325885 : 0x6c6b50;
    const sheet = new RoundedBoxGeometry(1.805, 0.89, 2.956, 7, 0.203);
    const pos = sheet.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i);
      pos.setY(i, y + 0.027 * Math.cos(z * 10.05) + 0.011 * Math.sin(x * 11 + z * 9));
      if (z > 1.22) pos.setZ(i, z + 0.016 * Math.sin(26 * x + 5 * y) + 0.009 * Math.sin(12 * x - 6 * y));
    }
    sheet.computeVertexNormals();
    m.map(
      "canvasCover",
      (x, y, z, n) => [Math.abs(n.z) > 0.6 ? 0.5 + x / 1.805 : -z / 3.05, 0.5 + (1.935 - y) / 0.89],
      8
    );
    m.part(sheet, cover, 0, 1.935, -1.559, 1, 1, 1);
    m.map();
    for (const sign of sides) {
      m.bar(0xd5c49c, 0.013, [sign * 0.714, 2.264, -0.065], [-sign * 0.772, 1.642, -0.065]);
      m.bar(0xd5c49c, 0.015, [sign * 0.73, 2.275, -0.065], [sign * 0.736, 1.62, -0.065]);
    }
    for (let i = 0; i < 5; i++) {
      const z = -0.32 - i * 0.625;
      m.bar(0xbca882, 0.017, [-0.76, 2.39, z], [0.76, 2.39, z]);
      for (const side of sides) m.bar(0xbca882, 0.017, [side * 0.76, 2.39, z], [side * 0.94, 1.24, z + 0.147]);
    }
  } else {
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 4; j++) {
        m.box(
          [0x94743d, 0x305749, 0xb57f36][(i + j) % 3],
          (i - 1) * 0.554,
          1.863,
          -0.508 - j * 0.64,
          0.538,
          0.521,
          0.627
        );
      }
  }
  for (const side of sides) {
    for (const z of [-0.965, -4.02]) {
      m.part(drum, black, side * 0.907, 0.398, z, 0.359, 0.027, 0.359, [0, 0, Math.PI / 2]);
      m.part(new T.TorusGeometry(0.379, 0.033, 6, 22, Math.PI), rubber, side * 0.92, 0.35, z, 1, 1, 1, [
        0,
        Math.PI / 2,
        0,
      ]);
    }
    m.box(glass, side * 0.885, 1.643, -3.914, 0.035, 0.637, 1.232);
    m.box(black, side * 0.89, 1.599, -3.673, 0.049, 0.727, 0.046);
    m.box(amber, side * 0.891, 1.18, -3.919, 0.034, 0.098, 1.465);
    m.box(0xf7eec3, side * 0.639, 1.03, -4.716, 0.29, 0.203, 0.032);
    m.box(black, side * 0.987, 1.523, -4.56, 0.166, 0.284, 0.083);
    for (let j = 0; j < 5; j++) m.box(cab, side * 0.917, 1.216, -0.123 - j * 0.719, 0.05, 1.021, 0.054);
    for (let j = 0; j < 3; j++) m.box(cab, side * 0.92, 1.739 + j * 0.138, -1.574, 0.041, 0.04, 2.96);
    m.box(cab, side * 0.783, 1.193, -0.043, 0.065, 0.986, 0.053);
    m.box(black, side * 0.719, 0.562, -0.062, 0.363, 0.21, 0.08);
    m.panel("lamp", side * 0.719, 0.562, -0.008, 0.29, 0.147, 0.026, 0, 5);
    m.box(rubber, side * 0.794, 0.323, -0.548, 0.259, 0.416, 0.038);
  }
  m.panel("goods", 0, 1.444, -0.041, 1.044, 0.211, 0.026);
  m.panel("horn", 0, 1.101, -0.041, 1.31, 0.232, 0.026);
  for (const sign of sides) {
    for (const y of [0.852, 1.528]) {
      m.box(0x3f352c, sign * 0.76, y, 0.009, 0.171, 0.114, 0.042);
      m.box(steel, sign * 0.76, y, 0.035, 0.116, 0.046, 0.015);
    }
    m.box(0xd39d29, sign * 0.715, 0.698, -0.022, 0.288, 0.038, 0.04);
    m.box(0x84231c, sign * 0.564, 0.313, -0.019, 0.314, 0.042, 0.037);
    m.bar(black, 0.018, [sign * 0.681, 0.384, -0.102], [sign * 0.414, 0.535, -0.094]);
  }
  m.panel("cargoPlate" + variant, 0, 0.567, -0.037, 0.484, 0.137, 0.04);
  m.box(steel, 0, 0.313, -0.089, 1.73, 0.083, 0.12);
  return m.geometry();
}

// Turn a grid of points into one smooth, single-sided panel facing `out`.
function sheet(m, color, grid, out) {
  const cols = grid[0].length,
    index = [];
  for (let i = 1; i < grid.length; i++)
    for (let j = 1; j < cols; j++) {
      const d = i * cols + j,
        b = d - cols;
      index.push(b - 1, b, d - 1, d - 1, b, d);
    }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(grid.flat(2), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const normal = g.attributes.normal;
  let facing = 0;
  for (let i = 0; i < normal.count; i++)
    facing += normal.getX(i) * out[0] + normal.getY(i) * out[1] + normal.getZ(i) * out[2];
  if (facing < 0) {
    g.setIndex(index.reverse());
    g.computeVertexNormals();
  }
  m.part(g, color, 0, 0, 0, 1, 1, 1);
}
const lerp = (a, b, t) => a + (b - a) * t;
function lookup(table, v) {
  if (v <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [b, y] = table[i],
      [a, x] = table[i - 1];
    if (v <= b) return lerp(x, y, (v - a) / (b - a));
  }
  return table.at(-1)[1];
}
// How far the skin tucks in at each height, as a fraction of the belt line:
// doors with a shoulder crease, then the rear and front bumper profiles.
const flankInset = [
    [0.25, 0.05],
    [0.36, 0.028],
    [0.5, 0.012],
    [0.66, 0.006],
    [0.76, 0],
    [0.8, 0.012],
    [0.92, 0.022],
    [1, 0.055],
  ],
  tailInset = [
    [0.25, 0.09],
    [0.33, 0.02],
    [0.42, 0],
    [0.57, 0],
    [0.62, 0.035],
    [0.88, 0.045],
    [1, 0.1],
  ],
  noseInset = [
    [0.25, 0.1],
    [0.36, 0.02],
    [0.48, 0],
    [0.6, 0.012],
    [0.72, 0.04],
    [0.85, 0.12],
    [1, 0.2],
  ];
// Compact SUV, Innova-style MPV and Swift-style hatchback, in metres. `rear`
// and `front` give the glass position at the belt line and at the roof.
const carShapes = {
  car: {
    L: 4.3,
    W: 0.925,
    H: 1.59,
    belt: 1,
    sill: 0.27,
    r: 0.338,
    axles: [-0.8, -3.49],
    rear: [-0.2, -0.62],
    front: [-3.08, -2.25],
    tuck: 0.2,
    crown: 0.06,
    lamp: [40, 0.8, 0.93],
    quarter: 62,
    clad: 0.12,
    lip: 0.05,
  },
  cab: {
    L: 4.54,
    W: 0.92,
    H: 1.72,
    belt: 1.02,
    sill: 0.27,
    r: 0.338,
    axles: [-0.844, -3.68],
    rear: [-0.14, -0.36],
    front: [-3.5, -2.55],
    tuck: 0.18,
    crown: 0.08,
    lamp: [50, 0.66, 0.96],
    quarter: 52,
    clad: 0.045,
    lip: 0.022,
  },
  hatch: {
    L: 3.73,
    W: 0.83,
    H: 1.46,
    belt: 0.9,
    sill: 0.25,
    r: 0.304,
    axles: [-0.694, -3.029],
    rear: [-0.18, -0.52],
    front: [-2.72, -1.95],
    tuck: 0.18,
    crown: 0.06,
    lamp: [50, 0.7, 0.95],
    quarter: 75,
    clad: 0.045,
    lip: 0.022,
  },
};
function car(color, kind = "car", variant = 0) {
  const m = new Body(),
    s = carShapes[kind],
    { L, W, belt, sill, r } = s;
  const R = r + 0.065,
    seam = 0x26282b,
    cab = kind === "cab",
    suv = kind === "car";
  const rounded = (paint, x, y, z, w, h, d, radius, angle) =>
    m.part(new RoundedBoxGeometry(w, h, d, 2, radius), paint, x, y, z, 1, 1, 1, angle);
  for (const z of s.axles) wheels(m, z, r, 0.21, W - 0.14, alloy);

  // Plan outline: straight flanks joined to superellipse bumper corners.
  const tail = 0.32,
    nose = 0.6,
    tailPower = 3.2,
    nosePower = 2.6;
  const range = (a, b, step = 10) => {
    const n = Math.round((b - a) / step);
    return Array.from({ length: n + 1 }, (_, i) => a + i * step);
  };
  const cosine = (a, power) => Math.pow(Math.max(0, Math.cos((a * Math.PI) / 180)), 2 / power);
  // Corner angles run from the centre line (0) round to the flank (90).
  const tailZ = (a) => tail * (cosine(a, tailPower) - 1);
  const noseZ = (a) => -L + nose * (1 - cosine(a, nosePower));
  const skin = (side, z, y, off = 0) => {
    const back = z > -tail,
      end = back || z < nose - L;
    const depth = back ? tail : nose,
      n = back ? tailPower : nosePower;
    const u = end ? Math.min(1, (back ? z + tail : nose - L - z) / depth) : 0;
    const w = Math.pow(Math.max(0, 1 - Math.pow(u, n)), 1 / n);
    let nx = Math.pow(w, n - 1) / W,
      nz = Math.pow(u, n - 1) / depth;
    const len = Math.hypot(nx, nz);
    nx /= len;
    nz /= len;
    const inset = lookup(back ? tailInset : noseInset, y / belt) * nz * nz;
    return [side * (w * (W - lookup(flankInset, y / belt)) + off * nx), y, z + (back ? 1 : -1) * (off * nz - inset)];
  };
  const shoulder = [
    [-L, 0.74 * belt],
    [-L + 0.35, 0.84 * belt],
    [s.front[0], 0.97 * belt],
    [s.front[0] + 0.6, belt],
  ];
  const top = (z) => lookup(shoulder, z);
  // The lower edge of the skin follows the sill and cuts around each wheel.
  const lower = (z) => {
    for (const axle of s.axles) if (Math.abs(z - axle) < R) return r + Math.sqrt(R * R - (z - axle) ** 2);
    return sill;
  };
  const stations = [...range(0, 90).map(tailZ), ...range(0, 90).map(noseZ), -L / 2, s.front[0]].map((z) => [
    z,
    lower(z),
  ]);
  const arc = range(0, 180, 12).map((a) => [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)]);
  for (const z of s.axles) {
    stations.push([z + R, sill]);
    for (const [c, h] of arc) stations.push([z + R * c, r + R * h]);
    stations.push([z - R, sill]);
  }
  stations.sort((a, b) => b[0] - a[0]);
  const levels = [...new Set([...flankInset, ...tailInset, ...noseInset].map(([y]) => y))]
    .sort((a, b) => a - b)
    .map((y) => y * belt);
  for (const side of sides)
    sheet(
      m,
      color,
      stations.map(([z, low]) => levels.map((y) => skin(side, z, Math.min(top(z), Math.max(low, y))))),
      [side, 0, 0]
    );
  // Bonnet, cowl and tailgate shelf in one crowned lid.
  sheet(
    m,
    color,
    stations.map(([z]) => {
      const [x, y, d] = skin(1, z, top(z));
      const crown = lerp(0.012, s.crown, Math.min(1, Math.max(0, -z - L / 2))) * (x / W) ** 2;
      return [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((t) => [x * t, y + crown * (1 - t * t), d]);
    }),
    [0, 1, 0]
  );
  m.box(black, 0, (0.2 + 0.76 * belt) / 2, -L / 2, W * 1.2, 0.76 * belt - 0.2, L - 0.7);

  // Trim that hugs the skin. Heights are fractions of the belt line and may
  // slope from the first station to the last.
  const trim = (paint, side, zs, y0, y1, off = 0.01) => {
    const at = (v, k) => (Array.isArray(v) ? lerp(v[0], v[1], k) : v) * belt;
    const rows = Math.max(1, Math.ceil((at(y1, 0) - at(y0, 0) || 0) / 0.035));
    sheet(
      m,
      paint,
      zs.map((z, i) => {
        const k = i / (zs.length - 1);
        return Array.from({ length: rows + 1 }, (_, j) => skin(side, z, lerp(at(y0, k), at(y1, k), j / rows), off));
      }),
      [side, 0, 0]
    );
  };

  // Glasshouse: one tapered glass shell with painted pillars laid over it.
  const gy0 = belt * 0.95,
    gy1 = s.H - 0.054,
    corner = 0.3;
  const house = (t) => {
    const back = lerp(...s.rear, t),
      front = lerp(...s.front, t);
    return {
      y: lerp(gy0, gy1, t),
      x: W - 0.085 - s.tuck * t,
      d: (back - front) / 2,
      z: (back + front) / 2,
    };
  };
  const bend = (v) => Math.sign(v) * Math.pow(Math.abs(v), corner);
  const row = (t, off = 0) => {
    const g = house(t);
    return [g.y, g.x + off, g.d + off, g.z];
  };
  // Normalized cabin coordinates keep the glass detail at the same
  // height across the hatch, taxi and SUV despite their different roofs.
  m.texture = (x, y) => [x / W, (y - gy0) / (gy1 - gy0), 10];
  loft(m, glass, [row(0), row(0.38, 0.008), row(0.72, 0.006), row(1)], 48, corner);
  m.map();
  const [, roofX, roofD, roofZ] = row(1);
  loft(
    m,
    color,
    [
      row(0.92, 0.014),
      row(1, 0.012),
      [gy1 + 0.022, roofX * 0.965, roofD * 0.98, roofZ],
      [gy1 + 0.038, roofX * 0.86, roofD * 0.91, roofZ],
      [gy1 + 0.05, roofX * 0.5, roofD * 0.6, roofZ],
      [gy1 + 0.054, 0.001, 0.001, roofZ],
    ],
    48,
    corner
  );
  // Wrap a band around the glass between two angles; 0 is the rear centre.
  const wrap = (paint, side, a0, a1, t0, t1, out, off = 0.012) => {
    const n = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 7.5));
    sheet(
      m,
      paint,
      Array.from({ length: n + 1 }, (_, i) => {
        const a = (lerp(a0, a1, i / n) * Math.PI) / 180;
        return [t0, t1].map((t) => {
          const g = house(t);
          return [side * (g.x + off) * bend(Math.sin(a)), g.y, g.z + (g.d + off) * bend(Math.cos(a))];
        });
      }),
      out
    );
  };
  // Upright door pillar at a fixed distance along the car.
  const post = (paint, side, z, width, lean) =>
    sheet(
      m,
      paint,
      [0.5, -0.5].map((k) =>
        [0.05, 0.35, 0.65, 0.94].map((t) => {
          const g = house(t),
            d = z + k * width + lean * t;
          const v = Math.min(1, Math.abs((d - g.z) / g.d));
          return [side * (g.x * Math.pow(1 - Math.pow(v, 2 / corner), corner / 2) + 0.012), g.y, d];
        })
      ),
      [side, 0, 0]
    );
  // Black ceramic edges on both screens.
  for (const [a, out] of [
    [0, [0, 0, 1]],
    [180, [0, 0, -1]],
  ])
    for (const [t0, t1] of [
      [0.04, 0.17],
      [0.86, 0.94],
    ])
      wrap(black, 1, a - 37.5, a + 37.5, t0, t1, out, 0.007);

  const doors = [s.axles[0] - R - 0.045, 0, s.axles[1] + R + 0.055];
  doors[1] = lerp(doors[0], doors[2], 0.49);
  const [lampAngle, lamp0, lamp1] = s.lamp;
  const base = sill / belt,
    clad = base + s.clad;
  for (const side of sides) {
    const out = [side, 0, 0];
    for (const axle of s.axles) {
      // Arch outline including the short vertical drops down to the sill.
      const edge = [[1, 0, sill], ...arc.map(([c, h]) => [c, h, r]), [-1, 0, sill]];
      const rim = (radius, off) => edge.map(([c, h, y]) => skin(side, axle + radius * c, y + radius * h, off));
      sheet(m, suv ? black : color, [rim(R, 0.014), rim(R + s.lip, 0.012)], out);
      const mouth = rim(R, 0.014);
      sheet(m, 0x111214, [mouth, mouth.map(([, y, z]) => [side * W * 0.6, y, z])], [0, -1, 0]);
      m.box(rubber, side * (W - 0.15), 0.27, axle + R - 0.03, 0.2, 0.19, 0.016);
    }
    // Bumper undersides and sills.
    const behind = Math.min(-tail - 0.001, s.axles[0] + R + 0.02),
      ahead = s.axles[1] - R - 0.01;
    const chin = range(0, 90)
      .map(noseZ)
      .reverse()
      .filter((z) => z < ahead);
    trim(black, side, [...range(0, 90).map(tailZ), behind], base, clad + 0.03);
    trim(black, side, [s.axles[0] - R - 0.02, s.axles[1] + R + 0.02], base, clad);
    trim(black, side, [ahead, ...chin], base, base + 0.05);
    if (suv) trim(black, side, [doors[0] - 0.05, doors[2] + 0.02], [0.47, 0.43], [0.53, 0.5], 0.014);

    // Shut lines, handles and window furniture.
    for (const z of doors) trim(seam, side, [z, z - 0.011], clad + 0.01, 0.985, 0.004);
    trim(seam, side, [doors[0], doors[2]], clad + 0.005, clad + 0.016, 0.004);
    for (const z of [doors[0] - 0.17, doors[1] - 0.17]) {
      const [x, y] = skin(side, z, 0.87 * belt);
      m.box(seam, x + side * 0.002, y - 0.004, z, 0.008, 0.055, 0.17);
      rounded(cab ? steel : color, x + side * 0.018, y + 0.004, z, 0.028, 0.03, 0.19, 0.012);
    }
    wrap(black, side, s.quarter - 2, 134, 0.05, 0.14, out, 0.01);
    if (cab) wrap(steel, side, s.quarter - 2, 134, 0.09, 0.115, out, 0.016);
    wrap(black, side, 45, 135, 0.89, 0.93, out, 0.01);
    wrap(color, side, 30, s.quarter, 0.04, 0.94, out, 0.014);
    wrap(cab || suv ? color : black, side, 128, 144, 0.04, 0.94, out, 0.014);
    post(black, side, doors[1], 0.1, 0.05);
    post(black, side, doors[0] + 0.03, 0.06, 0.04);

    const mirror = doors[2] + 0.17;
    m.bar(black, 0.022, [side * (W - 0.09), belt * 1.02, mirror], [side * (W + 0.02), belt * 1.05, mirror]);
    rounded(color, side * (W + 0.025), belt * 1.1, mirror - 0.012, 0.21, 0.135, 0.11, 0.045);
    rounded(black, side * (W + 0.025), belt * 1.045, mirror, 0.19, 0.05, 0.1, 0.02);
    rounded(glass, side * (W + 0.025), belt * 1.1, mirror + 0.044, 0.172, 0.1, 0.012, 0.005);
    m.box(amber, side * (W + 0.035), belt * 1.085, mirror - 0.069, 0.12, 0.014, 0.01);

    // Tail lamps wrap around the corner: housing, lit lens, then the clear
    // reversing lamp and indicator below it.
    const lens = [...range(lampAngle, 90).map(tailZ), -tail - (cab ? 0.03 : 0.1)];
    trim(black, side, lens, lamp0 - 0.012, [lamp1 + 0.012, lamp1 - 0.01], 0.008);
    trim(0x8e1512, side, lens, lamp0, [lamp1, lamp1 - 0.025], 0.014);
    const inner = Math.abs(skin(1, lens[0], lamp1 * belt)[0]);
    const low = lerp(lamp0, lamp1, 0.36);
    m.map(
      "lamp",
      (x, y) => [
        Math.min(0.97, Math.max(0.03, (Math.abs(x) - inner) / (W - inner))),
        Math.min(0.97, Math.max(0.03, (lamp1 * belt - y) / ((lamp1 - low) * belt))),
      ],
      5
    );
    trim(0x665443, side, range(lampAngle, 80).map(tailZ), low, lamp1 - 0.02, 0.02);
    m.map();
    const mid = lampAngle + 20;
    trim(white, side, range(lampAngle, mid).map(tailZ), lamp0 + 0.015, low - 0.015, 0.02);
    trim(0xd97a1c, side, range(mid, 80).map(tailZ), lamp0 + 0.015, low - 0.015, 0.02);
    // Tailgate shut lines and bumper reflectors.
    trim(seam, side, range(0, 40).map(tailZ), 0.605, 0.617, 0.005);
    trim(seam, side, [tailZ(40), tailZ(41.2)], 0.61, lamp0, 0.005);
    trim(0xa91a14, side, range(50, 70).map(tailZ), 0.44, 0.475, 0.012);
    if (suv) {
      trim(black, side, range(0, lampAngle).map(tailZ), 0.845, 0.905, 0.008);
      trim(0xb51c16, side, range(0, lampAngle).map(tailZ), 0.866, 0.886, 0.014);
    } else trim(cab ? steel : seam, side, range(0, lampAngle).map(tailZ), 0.83, 0.855, 0.012);

    // Headlamps, grille and lower intake.
    const head = range(50, 80).map(noseZ);
    trim(black, side, head, [0.625, 0.7], [0.755, 0.83], 0.008);
    trim(0xfff1cc, side, head, [0.645, 0.72], [0.74, 0.81], 0.014);
    trim(amber, side, range(70, 80).map(noseZ), 0.725, 0.785, 0.019);
    const grille = range(0, 40).map(noseZ);
    trim(black, side, grille, 0.575, 0.715, 0.008);
    for (const y of cab ? [0.59, 0.62, 0.65, 0.68] : [0.61, 0.65]) trim(0x55585a, side, grille, y, y + 0.012, 0.016);
    trim(steel, side, grille, 0.7, 0.718, 0.018);
    trim(black, side, range(0, 50).map(noseZ), 0.34, 0.47, 0.008);
    const fog = skin(side, noseZ(60), 0.42 * belt, 0.004);
    m.ball(black, ...fog, 0.07, 0.055, 0.03);
    m.ball(white, fog[0], fog[1], fog[2] - 0.014, 0.042, 0.038, 0.026);
    m.box(steel, side * W * 0.5, sill - 0.01, -0.13, 0.08, 0.05, 0.14);

    if (!cab && suv) {
      const rail = [roofZ + roofD * 0.8, roofZ - roofD * 0.72],
        x = side * roofX * 0.86;
      m.bar(steel, 0.017, [x, s.H + 0.03, rail[0]], [x, s.H + 0.03, rail[1]]);
      for (const z of [...rail, roofZ]) m.box(black, x, s.H + 0.002, z, 0.035, 0.05, 0.09);
    }
  }

  // Number plates, badges, spoiler and wipers sit on the centre line.
  const plate = kind + "Plate" + variant;
  const rearZ = skin(1, 0, 0.72 * belt)[2];
  rounded(black, 0, 0.715 * belt, rearZ + 0.002, 0.6, 0.17, 0.028, 0.012);
  m.panel(plate, 0, 0.71 * belt, rearZ + 0.014, 0.49, 0.126, 0.016);
  m.ball(steel, 0, 0.935 * belt, skin(1, 0, 0.935 * belt)[2] + 0.006, 0.05, 0.036, 0.014);
  const frontY = 0.41 * belt,
    frontZ = skin(1, -L, frontY)[2] - 0.016;
  // Flip the artwork so it reads correctly from in front of the car.
  m.map(plate, (x, y) => [0.5 - x / 0.49, 0.5 + (frontY - y) / 0.126], 1);
  m.box(0x665443, 0, frontY, frontZ, 0.49, 0.126, 0.016);
  m.map();
  m.ball(steel, 0, 0.65 * belt, skin(1, -L, 0.65 * belt)[2] - 0.018, 0.062, 0.042, 0.014);
  const spoiler = s.rear[1] + 0.03;
  rounded(suv ? black : color, 0, gy1 + 0.004, spoiler, roofX * 1.72, 0.045, 0.24, 0.02);
  m.box(0xb51c16, 0, gy1 - 0.002, spoiler + 0.118, 0.34, 0.02, 0.014);
  const wipe = (x0, t0, x1, t1, rear) => {
    const end = (x, t) => {
      const g = house(t);
      return [x, g.y, g.z + (rear ? 1 : -1) * (g.d + 0.022)];
    };
    m.bar(black, 0.011, end(x0, t0), end(x1, t1));
  };
  wipe(0, 0.15, 0.36, 0.24, true);
  wipe(-0.5, 0.2, 0.02, 0.23, false);
  wipe(0.08, 0.2, 0.56, 0.23, false);
  if (cab) {
    const y = s.H + 0.075;
    for (const side of sides) {
      const x = side * roofX * 0.84;
      m.bar(black, 0.018, [x, y, roofZ + roofD * 0.78], [x, y, roofZ - roofD * 0.72]);
      for (const k of [0.6, 0, -0.6]) m.box(black, x, s.H + 0.025, roofZ + roofD * k, 0.035, 0.1, 0.06);
    }
    for (const k of [0.6, 0.2, -0.2, -0.6]) m.box(steel, 0, y - 0.012, roofZ + roofD * k, roofX * 1.68, 0.024, 0.037);
    const z = roofZ - roofD * 0.4;
    rounded(amber, 0, y + 0.05, z, 0.5, 0.15, 0.17, 0.03);
    m.panel("taxi", 0, y + 0.052, z + 0.08, 0.447, 0.121, 0.024);
    for (const side of sides) trim(amber, side, [-0.42, -L / 2, -L + 0.72], 0.785, 0.835, 0.013);
  } else m.bar(black, 0.006, [0, s.H - 0.01, s.rear[1] - 0.18], [0, s.H + 0.16, s.rear[1] - 0.06]);
  return m.geometry();
}
function excavator() {
  const m = new Body();
  for (const side of sides) {
    m.box(black, side * 0.935, 0.409, 0, 0.6, 0.789, 3.98);
    for (let j = -2; j <= 2; j++)
      m.part(drum, 0x514b40, side * 1.221, 0.41, j * 0.721, 0.32, 0.086, 0.32, [0, 0, Math.PI / 2]);
  }
  m.box(0xaa681b, 0, 1, 0, 2.04, 0.6, 2.86);
  m.box(amber, 0, 1.5, 0.59, 2.58, 0.989, 2.57);
  m.box(glass, -0.711, 2.159, -0.733, 1.178, 1.88, 1.58);
  m.box(amber, -0.711, 3.123, -0.733, 1.239, 0.126, 1.69);
  for (const x of [-1.28, -0.133]) for (const z of [-1.49, -0.04]) m.box(black, x, 2.25, z, 0.091, 1.838, 0.09);
  for (const [a, b] of [
    [
      [0.54, 1.547, -0.72],
      [0.54, 3.933, -2.036],
    ],
    [
      [0.54, 3.933, -2.036],
      [0.54, 4.185, -4.15],
    ],
    [
      [0.54, 4.185, -4.15],
      [0.54, 1.03, -4.578],
    ],
  ]) {
    m.bar(amber, 0.294, a, b);
    m.bar(0x635841, 0.066, [a[0] - 0.258, a[1], a[2]], [b[0] - 0.258, b[1], b[2]]);
    m.ball(black, ...b, 0.319, 0.29, 0.29);
  }
  m.box(0x5f4a32, 0.54, 0.728, -4.47, 1.48, 1.049, 1, [-0.44, 0, 0]);
  return m.geometry();
}
function gravel() {
  const m = new Body(),
    rng = random(93);
  for (let i = 0; i < 81; i++) {
    const x = rng() * 2 - 1,
      z = rng() * 2 - 1;
    const h = 0.22 + 1.46 * Math.max(0, 1 - Math.hypot(x, z));
    m.part(
      pebble,
      [0x9e6241, 0x78402a, 0x955037, 0x874829][i % 4],
      x * 1.65,
      h * 0.34,
      z * 3,
      0.35 + rng() * 0.41,
      h,
      0.48 + rng() * 0.37,
      [rng(), rng(), 0]
    );
  }
  return m.geometry();
}

// Project a second copy of the actual mesh in world coordinates. Stencil
// testing keeps overlapping triangles from darkening the same patch twice.
function roadShadow(material) {
  const mat = material({
    color: 0x161626,
    transparent: true,
    opacity: 0.29,
    side: T.DoubleSide,
    depthWrite: false,
    stencilWrite: true,
    stencilFunc: T.EqualStencilFunc,
    stencilRef: 0,
    stencilZPass: T.IncrementStencilOp,
  });
  mat.forceSinglePass = true;
  const base = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => "road-shadow";
  mat.onBeforeCompile = (shader) => {
    base(shader);
    shader.vertexShader = shader.vertexShader.replace(
      "mvPosition = modelMatrix * mvPosition;",
      `
     mvPosition=modelMatrix*mvPosition;
     mvPosition.xz+=vec2(1.04,-.39)*mvPosition.y;
     mvPosition.y=.018;
  `
    );
  };
  return mat;
}

export async function fleet(material, paint, shadow) {
  const [source, atlas] = await Promise.all([new T.ImageLoader().loadAsync(truckURL), vehicleAtlas(paint)]);
  const reds = [0xad442f, 0xc9862f, 0x29617b];
  const maps = [0, 38, 185].map((angle) =>
    paint(512, 544, (ctx, w, h) => {
      ctx.filter = "hue-rotate(" + angle + "deg)";
      ctx.drawImage(
        source,
        source.width * 0.046,
        source.height * 0.015,
        source.width * 0.91,
        source.height * 0.72,
        0,
        0,
        w,
        h
      );
    })
  );
  const geometries = {
    trailer: trailer(),
    tractor: tractor(),
    excavator: excavator(),
    tipper: truck(0xb37738, true),
    gravel: gravel(),
  };
  for (let i = 0; i < 3; i++) {
    geometries["bike" + i] = motorcycle([0x465677, 0xe7a427, 0x92342a][i]);
    geometries["truck" + i] = truck(reds[i]);
    geometries["bus" + i] = bus(i);
    geometries["tempo" + i] = tempo(i);
    geometries["cab" + i] = car([0xf0eee5, 0xd2cfc5, 0xfcf4de][i], "cab", i);
    geometries["hatch" + i] = car([0xba3133, 0x14649a, 0xa6a9a3][i], "hatch", i);
    geometries["car" + i] = car([0xecece5, 0x889498, 0x984531][i], "car", i);
  }
  const shade = material({ map: shadow, transparent: true, depthWrite: false });
  const patch = new T.PlaneGeometry();
  const projection = roadShadow(material);
  const rear = new T.PlaneGeometry(2.458, 2.864);

  return function build(type) {
    const group = new T.Group();
    function body(name, w, d, offset = 0) {
      const item = new T.Mesh(
        geometries[name],
        movingMaterial(material, atlas, type.startsWith("truck") ? Number(type.at(-1)) : 0)
      );
      item.position.z = -offset;
      const ground = new T.Mesh(patch, shade);
      ground.scale.set(w * 1.57, d * 1.19 + 0.9, 1);
      ground.position.set(0.14, 0.023, -d / 2);
      ground.rotation.x = -Math.PI / 2;
      const cast = new T.Mesh(geometries[name], projection);
      item.userData.cast = cast;
      item.userData.ground = ground;
      item.add(ground, cast);
      group.add(item);
      return item;
    }
    if (type === "cane") {
      body("trailer", 2.92, 7.6);
      body("trailer", 2.92, 7.6, 8.8);
      body("tractor", 2.05, 3.8, 17.6);
    } else if (type.startsWith("truck")) {
      const cargo = body(type, 2.57, 13);
      const door = new T.Mesh(rear, material({ map: maps[Number(type.at(-1))] }));
      cargo.userData.door = door;
      door.position.set(0, 2.35, 0.021);
      cargo.add(door);
    } else if (type.startsWith("bike")) body(type, 0.87, 2.04);
    else if (type.startsWith("bus")) body(type, 2.54, 11.4);
    else if (type.startsWith("tempo")) body(type, 1.86, 4.8);
    else if (type.startsWith("hatch")) body(type, 1.69, 3.76);
    else if (type.startsWith("cab")) body(type, 1.86, 4.57);
    else if (type.startsWith("car")) body(type, 1.87, 4.3);
    else body(type, 2.73, type === "tipper" ? 7.5 : 4);
    return group;
  };
}
