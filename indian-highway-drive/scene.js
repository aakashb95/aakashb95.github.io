import { mirrors } from "./mirrors.js";
import hillsURL from "./art/ghats.webp";
import * as T from "three";
import { trailerLength, hitch } from "./collision.js";
import { fleet } from "./models.js";
import { cockpit } from "./cockpit.js";
import {
  playerHalfWidth,
  shoulderWidth,
  taper,
  curvature,
  stripPitch,
  stripCount,
  section,
  roadOffset,
  laneWidth,
  interval,
  worksLength,
  smooth,
  diversion,
  displacement,
  wallOffset,
} from "./route.js";
import treeURL from "./art/trees.webp";

let seed = 215;
function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}

function texture(canvas) {
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;

  return map;
}

function paint(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d"), width, height);
  return texture(canvas);
}

function roadSurface() {
  return paint(1536, 2048, (ctx, w, h) => {
    const data = ctx.createImageData(w, h);
    const lanes = (laneWidth * w) / 16;
    const grain = Array.from({ length: w }, (_, x) => {
      const u = Math.abs(x - w / 2);
      const tracks = Math.abs(((u + lanes / 2) % lanes) - lanes / 2) / lanes;
      return (
        91 +
        random() * 6 -
        14 * Math.exp(-Math.pow((tracks - 0.26) * 12, 2)) +
        Math.sin(x * 0.055) * 2 +
        Math.sin(x * 0.026) * 2 +
        (u > lanes * 1.51 ? 13 : 0)
      );
    });
    for (let i = 0; i < w * h; i++) {
      const v = grain[i % w] + (random() + random() - 1) * 54;
      const p = i * 4;
      data.data[p] = v + 2;
      data.data[p + 1] = v;
      data.data[p + 2] = v - 1;
      data.data[p + 3] = 255;
    }
    ctx.putImageData(data, 0, 0);
    for (let i = 0; i < 3500; i++) {
      ctx.fillStyle = i % 2 ? "#231f1610" : "#eee4d30c";
      ctx.fillRect(random() * w, random() * h, random() * 5, random() * 190);
    }
    // Tar seams, aggregate and dusty shoulders sit under the lane paint.
    const edgeShade = ctx.createLinearGradient(0, 0, w, 0);
    for (const [t, color] of [
      [0, "#b1855199"],
      [0.154, "#af85514d"],
      [0.22, "#6b523000"],
      [0.78, "#6b523000"],
      [0.85, "#5b443747"],
      [1, "#98734599"],
    ])
      edgeShade.addColorStop(t, color);
    ctx.fillStyle = edgeShade;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i++) {
      const x = random() * w,
        y = random() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let j = 0; j < 12; j++) ctx.lineTo(x + j * 4 + random() * 9, y + j * 10 + random() * 15);
      ctx.lineWidth = 0.8 + random() * 2.7;
      ctx.strokeStyle = "#231e182f";
      ctx.stroke();
    }
    for (let i = 0; i < 420; i++) {
      const x = random() * w,
        y = random() * h;
      ctx.fillStyle = i % 2 ? "#d8c7a80c" : "#16100d12";
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + random() * 13, 10 + random() * 99, random() * 0.18 - 0.09, 0, 7);
      ctx.fill();
    }
    for (const side of [-1, 1]) {
      for (const edge of [0.5, 1.5]) {
        const x = w / 2 + side * edge * lanes;
        ctx.fillStyle = "#efece0";
        if (edge === 1.5) ctx.fillRect(x - 7, 0, 14, h);
        else for (let y = 0; y < h; y += h / 2) ctx.fillRect(x - 7, y, 14, h / 6);
        for (let i = 0; i < 4500; i++) {
          ctx.fillStyle = "#403d3344";
          ctx.fillRect(x + random() * 18 - 9, random() * h, random() * 4, random() * 4);
        }
      }
    }
  });
}

// Bend the entire scene along the same road centreline in camera-relative metres.
// Instanced scenery, vehicles and lane markings use the same displacement.
const bypass = { value: new T.Vector3() };
const bend = { value: 0 };
function material(options, fixed = false) {
  const mat = new T.MeshBasicMaterial(options);
  if (fixed) mat.defines = { MAINLINE: 1 };
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.shiftBounds = { value: new T.Vector4(...diversion) };
    shader.uniforms.bend = bend;
    shader.uniforms.bypass = bypass;
    shader.vertexShader =
      "uniform float bend;uniform vec3 bypass;uniform vec4 shiftBounds;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        T.ShaderChunk.project_vertex.replace(
          "mvPosition = modelViewMatrix * mvPosition;",
          `
        mvPosition = modelMatrix * mvPosition;
        mvPosition.x += bend * mvPosition.z * mvPosition.z;
        float d=bypass.x-mvPosition.z;
        float offset=smoothstep(shiftBounds.x,shiftBounds.y,d)-smoothstep(shiftBounds.z,shiftBounds.w,d);
        float centre=smoothstep(shiftBounds.x,shiftBounds.y,bypass.x)-smoothstep(shiftBounds.z,shiftBounds.w,bypass.x);
        #ifdef MAINLINE
          offset=0.;
        #endif
        mvPosition.x += bypass.y*(offset-centre) + bypass.z * mvPosition.z;
        mvPosition = viewMatrix * mvPosition;
      `
        )
      );
  };
  return mat;
}

function mesh(parent, geo, mat, x, y, z) {
  const item = new T.Mesh(geo, mat);
  item.position.set(x, y, z);
  parent.add(item);
  return item;
}

const cube = new T.BoxGeometry();
function box(parent, x, y, z, w, h, d, color) {
  const b = mesh(parent, cube, material({ color }), x, y, z);
  b.scale.set(w, h, d);
  return b;
}

function plane(parent, map, x, y, z, w, h, options = {}) {
  return mesh(parent, new T.PlaneGeometry(w, h), material({ map, ...options }), x, y, z);
}

// Keep placement data until the complete section can be grouped by tile.
function instances(parent, geo, mat, items) {
  (parent.userData.placements ??= []).push({ geo, mat, items });
}

function shadowMap() {
  return paint(128, 256, (ctx, w, h) => {
    ctx.translate(w / 2, h / 2);
    ctx.scale(w / 2, h / 2);
    const radial = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    radial.addColorStop(0, "#120d0af5");
    radial.addColorStop(0.65, "#16110cd0");
    radial.addColorStop(1, "#16110c00");
    ctx.fillStyle = radial;
    ctx.fillRect(-1, -1, 2, 2);
  });
}

function gantry(parent, distance) {
  const frame = new T.Group();
  parent.add(frame);
  frame.position.z = -distance;
  const steel = 0x777675;
  for (const x of [-7.1, 6.4]) box(frame, x, 3.95, 0, 0.21, 7.9, 0.25, steel);
  for (const y of [5.65, 7.65]) box(frame, -0.35, y, 0, 13.7, 0.13, 0.25, steel);
  for (let i = 0; i < 14; i++)
    box(frame, i - 6.85, 6.65, 0, 0.07, 2.2, 0.07, steel).rotation.z = (i % 2 ? 1 : -1) * 0.46;
  const board = (gantry.board ??= paint(1536, 320, (c, w, h) => {
    c.fillStyle = "#076348";
    c.fillRect(0, 0, w, h);
    c.lineWidth = 6;
    c.strokeStyle = "#fffde6";
    c.strokeRect(9, 9, w - 18, h - 18);
    c.fillStyle = c.strokeStyle;
    c.fillRect(540, 10, 5, 300);
    c.textAlign = "center";
    c.font = "bold 86px sans-serif";
    c.fillText("कराड", 307, 125);
    c.fillText("सातारा", 1030, 125);
    c.font = "bold 88px Arial";
    c.fillText("Karad", 307, 240);
    c.fillText("Satara", 1030, 240);
    for (const x of [84, 698, 1352]) {
      c.save();
      c.translate(x, 160);
      c.rotate(x < 100 ? -0.76 : 0);
      c.lineWidth = 17;
      c.beginPath();
      c.moveTo(0, 72);
      c.lineTo(0, -70);
      c.moveTo(-46, -18);
      c.lineTo(0, -72);
      c.lineTo(46, -18);
      c.stroke();
      c.restore();
    }
  }));
  box(frame, -0.22, 6.74, 0.117, 11.53, 2.43, 0.115, 0x49514c);
  plane(frame, board, -0.22, 6.74, 0.18, 11.5, 2.4);
}

// Wrap foliage around a volume so nearby hedges retain depth when passed.
function canopy() {
  const shape = new T.SphereGeometry(0.5, 8, 5);
  const { position, uv } = shape.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i);
    uv.setXY(i, x + 0.5, y + 0.5);
    position.setX(i, x * 1.17);
    position.setY(i, y * 1.13);
  }
  return shape;
}
function roadside(parent, plants, area) {
  const rails = [],
    posts = [],
    highlights = [],
    shadows = [],
    reflectors = [],
    stripes = [],
    concrete = [];
  const poles = [],
    arms = [],
    lights = [];
  const leaves = plants.map(() => []);
  for (const sign of [-1, 1]) {
    const x = sign === 1 ? 6.48 : -7.35;
    for (let z = 0; z < interval; z += 4) {
      const temporaryRail =
        sign < 0 && z + area.base >= area.works - taper && z + area.base < area.works + worksLength + taper;
      if (sign < 0 && Math.abs(z + area.base - area.opening) < 11) continue;
      if (area.underpass && z > 1256 && z < 1425) continue;
      if (
        sign > 0 &&
        (Math.abs(z + area.base - area.opening) < 17 ||
          (z + area.base > area.works - 65 && z + area.base < area.works + worksLength + 59))
      )
        continue;
      if (!temporaryRail) {
        if (sign > 0 && Math.floor(z / 200) % 2 === 1) {
          concrete.push([x, 0.46, -z - 2, 0.42, 0.92, 4.03]);
          for (let i = 0; i < 4; i += 2) stripes.push([x - 0.22, 0.45, -z - i - 0.5, 0.03, 0.89, 1]);
        } else {
          posts.push([x, 0.39, -z, 0.135, 0.78, 0.16]);
          rails.push([x - sign * 0.1, 0.61, -z - 2, 0.1, 0.34, 4.01]);
          for (const y of [0.49, 0.66, 0.79]) highlights.push([x - sign * 0.16, y, -z - 2, 0.06, 0.048, 4.01]);
          shadows.push([x - sign * 0.16, 0.56, -z - 2, 0.04, 0.058, 4.01]);
        }
        if (z % 12 === 0) reflectors.push([x - sign * 0.25, 0.76, -z, 0.1, 0.13, 0.09]);
      }
      if (sign > 0 && z % 40 === 8) {
        poles.push([x + 0.67, 5.15, -z, 0.105, 10.3, 0.105]);
        arms.push([x + 0.67, 10.26, -z, 3.5, 0.07, 0.08]);
        for (const i of [-1, 1]) lights.push([x + 0.67 + 1.8 * i, 10.23, -z, 0.67, 0.135, 0.24]);
      }
      for (let j = 0; j < 3; j++) {
        const scale = 0.58 + random() * 0.76,
          kind = random() > 0.48 ? 2 : 3;
        leaves[kind].push([
          x + sign * (1.2 + random() * 0.6),
          0.55 * scale - 0.07,
          -z - j * 1.4,
          2.9 * scale,
          1.1 * scale,
          1,
          random() * 0.7 - 0.35,
        ]);
      }
      for (let row = 0; row < 2; row++) {
        const h = 1.5 + random() * 2.1;
        leaves[2].push([
          sign * ((sign > 0 ? 24 : 11) + row * 6 + random() * 3),
          h * 0.43,
          -z + random() * 3,
          5.6 + random() * 3,
          h,
          h * 0.63,
          sign * -0.4,
        ]);
      }
      if (random() < 0.65) {
        const h = 3 + random() * 6,
          kind = random() < 0.21 ? 1 : 0;
        leaves[kind].push([
          sign * ((sign > 0 ? 23 : 12) + random() * 27),
          h * 0.5 - 0.3,
          -z,
          h * (kind === 1 ? 0.45 : 1.12),
          h,
          h * 0.63,
        ]);
      }
    }
  }
  // Project nearby tree silhouettes along the afternoon sun. One
  // instanced draw per species keeps them aligned with the roadside.
  for (const k of [0, 1]) {
    const near = leaves[k].filter(([x, , , , h]) => x < 0 && x + 1.85 * h > -8);
    if (!near.length) continue;
    const geometry = new T.PlaneGeometry(1, 1, 3, 4);
    const shade = material({ map: plants[k], transparent: true, color: 0x0d1120, opacity: 0.33, depthWrite: false });
    const batch = new T.InstancedMesh(geometry, shade, near.length);
    near.forEach(([x, , z, w, h], i) => {
      const m = new T.Matrix4();
      m.set(0, h * 1.85, 0, x + h * 0.925, 0, 0, 1, 0.016, w, -0.48 * h, 0, z - h * 0.24, 0, 0, 0, 1);
      batch.setMatrixAt(i, m);
    });
    parent.add(batch);
  }
  for (const [rows, color] of [
    [posts, 0x514f48],
    [rails, 0x797875],
    [highlights, 0xc0bdb1],
    [shadows, 0x4b4944],
    [reflectors, 0xffbb3b],
    [stripes, 0x292829],
    [concrete, 0xd3d0c3],
    [poles, 0x625e54],
    [arms, 0x59574e],
    [lights, 0x43423c],
  ]) {
    instances(parent, cube, material({ color }), rows);
  }
  leaves.forEach((items, i) =>
    instances(
      parent,
      canopy(),
      material({ map: plants[i], alphaTest: 0.5, color: i === 2 ? 0xb0a37d : 0xe2d4b6 }),
      items
    )
  );
  for (const z of [93, 813]) gantry(parent, z);
}

// Opposing carriageway, beyond the hedge. Vehicles are well outside the
// player's road and need no collision checks.
function oncoming(scene, asphalt, build) {
  const other = asphalt.clone();
  other.position.x = 16.02;
  other.material = material({ map: asphalt.material.map }, true);
  scene.add(other);
  const cars = Array.from({ length: 7 }, (_, i) => {
    const car = build(["car0", "tempo1", "bus0", "hatch1", "cab0", "truck1", "car2"][i]);
    car.rotation.y = Math.PI;
    scene.add(car);
    return car;
  });
  return (s) =>
    cars.forEach((car, i) => {
      const lane = i % 3,
        travel = s.time * (22 - lane * 3);
      const z = ((s.distance + travel + i * 48 + 31) % 350) - 310;
      car.position.set(12 + lane * 3.65 - roadOffset(s.area, s.distance - z), 0, z);
      car.children[0].material.userData.travel.value = travel;
      car.children[0].userData.cast.visible = z > -66;
      car.visible = z < 40 && z > -180;
    });
}

function groundTexture() {
  const map = paint(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#877546";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 44000; i++) {
      ctx.fillStyle = ["#f4cf8b66", "#45482199", "#3c421490", "#ccc36a55"][i % 4];
      ctx.fillRect(random() * w, random() * h, random() * 9, random() * 6);
    }
  });
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.repeat.set(20, 36);
  return map;
}

// Keep two sections in memory. Reuse the same road textures at any distance.
function makeSigns() {
  const limits = new Map();
  for (const speed of [30, 40, 50, 60, 80, 100]) {
    limits.set(
      speed,
      paint(256, 256, (c, w, h) => {
        c.fillStyle = "#fffdf4";
        c.strokeStyle = "#d52719";
        c.lineWidth = 23;
        c.beginPath();
        c.arc(128, 128, 115, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        c.textAlign = "center";
        c.fillStyle = "#121417";
        c.font = "bold " + (speed === 100 ? 105 : 133) + "px Arial";
        c.fillText(speed, 128, speed === 100 ? 165 : 174);
      })
    );
  }
  const diversion = paint(768, 320, (c, w, h) => {
    c.fillStyle = "#ffc42a";
    c.fillRect(0, 0, w, h);
    c.lineWidth = 10;
    c.strokeRect(7, 7, w - 14, h - 14);
    c.fillStyle = "#211c13";
    c.textAlign = "center";
    c.font = "bold 83px Arial";
    c.fillText("DIVERSION", 384, 102);
    c.font = "bold 63px Arial";
    c.fillText("ROAD WORK", 384, 182);
    c.fillRect(182, 235, 405, 27);
    c.beginPath();
    c.moveTo(116, 249);
    c.lineTo(215, 193);
    c.lineTo(215, 303);
    c.fill();
  });
  const chevron = paint(256, 256, (c) => {
    c.fillStyle = "#22201c";
    c.fillRect(0, 0, 256, 256);
    c.fillStyle = "#ffbd17";
    c.beginPath();
    for (const [x, y] of [
      [130, 0],
      [243, 0],
      [124, 128],
      [243, 256],
      [130, 256],
      [10, 128],
    ])
      c.lineTo(x, y);
    c.fill();
  });
  const right = paint(768, 320, (c, w, h) => {
    c.drawImage(diversion.image, 0, 0);
    c.translate(w, 0);
    c.scale(-1, 1);
    c.drawImage(diversion.image, 0, 190, w, 130, 0, 190, w, 130);
  });
  return { limits, diversion, chevron, right };
}
function muddyRoad() {
  const map = paint(1024, 1024, (ctx, w, h) => {
    const data = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const drift = 4 * Math.sin((y * Math.PI) / 256) + 2 * Math.cos((y * Math.PI) / 128);
      for (let x = 0; x < w; x++) {
        const offset = (x + drift - w / 2) / ((w * laneWidth) / 16);
        const rut = Math.abs(offset - Math.round(offset)) - 0.255;
        const value =
          (random() + random() - 1) * 46 +
          10 * Math.sin(x * 0.042) +
          5 * Math.sin(x * 0.57) -
          Math.exp(-rut * rut * 130) * 42 +
          5 * Math.cos(y * 0.2 + x * 0.003);
        const p = 4 * (w * y + x);
        data.data[p] = 159 + value;
        data.data[p + 1] = 113 + value;
        data.data[p + 2] = 76 + value;
        data.data[p + 3] = 255;
      }
    }
    ctx.putImageData(data, 0, 0);
    for (let i = 0; i < 530; i++) {
      ctx.fillStyle = i % 3 ? "#432a1f38" : "#dfc39f2f";
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, random() * 23, random() * 9, random() * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 38; i++) {
      ctx.fillStyle = i % 2 ? "#bcad9273" : "#562d1e44";
      ctx.beginPath();
      ctx.ellipse(random() * w, random() * h, 2 + random() * 13, 14 + random() * 94, random() * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  map.wrapT = T.RepeatWrapping;
  map.repeat.y = (worksLength + 48) / 23;
  return map;
}
// Lighter compacted gravel, with wheel tracks and a ragged edge against the mud.
function shoulderTexture() {
  const map = paint(192, 768, (ctx, w, h) => {
    const pixels = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const drift = 3 * Math.sin((2 * Math.PI * y) / h);
      for (let x = 0; x < w; x++) {
        const track = (Math.abs(x - w / 2 + drift) - 52) / 12;
        const shade = (random() + random() - 1) * 79 - 32 * Math.exp(-track * track);
        const i = 4 * (x + w * y);
        pixels.data[i] = 179 + shade;
        pixels.data[i + 1] = 146 + shade;
        pixels.data[i + 2] = 109 + shade;
        pixels.data[i + 3] = 255 * smooth((w - x + drift - random() * 6) / 14);
      }
    }
    ctx.putImageData(pixels, 0, 0);
  });
  map.wrapT = T.RepeatWrapping;
  map.repeat.y = (worksLength + 48) / 11;
  map.anisotropy = 4;
  return map;
}
function construction(parent, area, art) {
  const site = new T.Group();
  parent.add(site);
  site.position.z = area.base - area.works;
  const side = area.closed;
  const mud = mesh(
    site,
    new T.PlaneGeometry(15.9, worksLength + 48, 1, 128),
    material({ map: art.mud }),
    0,
    0.008,
    -worksLength / 2
  );
  mud.rotation.x = -Math.PI / 2;
  const shoulder = mesh(
    site,
    new T.PlaneGeometry(shoulderWidth, worksLength + 48, 1, 96),
    material({ map: art.shoulder, alphaTest: 0.5 }),
    -(area.serviceWidth + shoulderWidth) / 2,
    0.012,
    -worksLength / 2
  );
  shoulder.rotation.x = -Math.PI / 2;
  // Use the same edge coordinates for the player, walls and entry cones.
  const edge = (sign, d) => sign * (wallOffset(area, area.works + d, sign) + playerHalfWidth);
  const concrete = [],
    stripes = [],
    markers = [],
    rail = [],
    posts = [];
  for (let d = -taper; d < worksLength + taper; d += 2) {
    for (const sign of [-1, 1]) {
      const x = edge(sign, d + 1),
        dx = edge(sign, d + 2) - edge(sign, d);
      const angle = -Math.atan(dx / 2),
        span = Math.hypot(2, dx) + 0.025;
      if (sign === 1) {
        concrete.push([x + 0.21, 0.49, -d - 1, 0.42, 0.98, span, angle]);
        stripes.push([x - 0.01 - dx * 0.25, 0.48, -d - 0.5, 0.026, 0.91, span * 0.5, angle]);
      } else {
        rail.push([x - 0.065, 0.59, -d - 1, 0.13, 0.315, span, angle]);
        rail.push([x - 0.04, 0.735, -d - 1, 0.105, 0.04, span, angle]);
        posts.push([x - 0.09, 0.4, -d - 1, 0.135, 0.8, 0.15]);
      }
      if ((d + taper) % 8 === 0) markers.push([x + sign * 0.08, sign === 1 ? 1.04 : 0.849, -d - 1, 0.13, 0.14, 0.13]);
    }
    if (d < 0 && d % 6 === 0) {
      const x = edge(1, d) + 0.28;
      mesh(site, new T.CylinderGeometry(0.04, 0.19, 0.65, 9), material({ color: 0xe55013 }), x, 1.305, -d);
      mesh(site, new T.CylinderGeometry(0.085, 0.12, 0.13, 9), material({ color: 0xffeddc }), x, 1.35, -d);
    }
  }
  for (const [rows, color] of [
    [concrete, 0xaca593],
    [stripes, 0x28251f],
    [markers, 0xff930e],
    [rail, 0xa39f96],
    [posts, 0x554f45],
  ])
    instances(site, cube, material({ color }), rows);
  for (const d of [-62, -6]) {
    const x = side * (d === -6 ? 3.9 : 5.96);
    box(site, x, 1, -d, 0.1, 2, 0.1, 0x715b45);
    box(site, x, 1.7, -d + 0.046, 3.26, 1.412, 0.065, 0x55472e);
    const sign = plane(site, art.diversion, x, 1.7, -d + 0.08, 3.25, 1.4);
    if (side < 0) sign.material.map = art.right;
  }
  for (let i = 0; i < 4; i++) {
    const z = -worksLength - 8 - i * 22;
    const x = edge(-1, -z) - 0.51;
    box(site, x, 1, z, 0.09, 2, 0.09, 0x595149);
    plane(site, art.chevron, x, 1.72, z + 0.06, 1.18, 1.18).scale.x = -1;
  }
  for (let d = 0; d < worksLength; d += 30) {
    const x = edge(side, d) + 0.48;
    box(site, x, 1.3, -d, 0.08, 1.1, 0.08, 0x6e6659);
    plane(site, art.chevron, x, 1.64, -d + 0.07, 1, 1, { side: T.DoubleSide }).scale.x = side;
  }
  for (let i = 0; i * 20 + 9 < worksLength; i++) {
    const type = ["gravel", "excavator", "gravel", "tipper", "gravel"][i % 5];
    const machine = art.build(type);
    machine.position.set(side * 4.7, 0, -i * 20 - 9);
    machine.rotation.y = side * 0.145;
    machine.userData.shared = true;
    site.add(machine);
  }
  if (area.flyover) {
    for (let i = 0; i * 29 + 18 <= worksLength; i++) {
      const z = -18 - i * 29,
        x = side * 6.2;
      const pier = box(site, x, 3.25, z, 2.15, 6.5, 2.32, 0xdfdacc);
      pier.material.map = art.cement;
      box(site, x, 6.92, z, 6.7, 1.2, 2.72, 0xede7d9).material.map = art.cement;
      box(site, x - side * 1.085, 3.28, z, 0.03, 6.4, 1.6, 0xb5afa6).material.map = art.cement;
      for (let j = 0; j < 8; j++) box(site, x - 1.05 + j * 0.3, 8.14, z, 0.035, 1.4, 0.035, 0x715445);
    }
    for (let i = 0; (i + 1) * 29 + 18 <= worksLength; i++)
      box(site, side * 6.2, 8.3, -32.5 - i * 29, 6.5, 1.55, 29.1, 0xc8bfb3).material.map = art.cement;
  }
}
function cement() {
  return paint(256, 256, (c, w, h) => {
    c.fillStyle = "#b6aea0";
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < 4500; i++) {
      c.fillStyle = i % 2 ? "#74696325" : "#f2eee61c";
      c.fillRect(random() * w, random() * h, random() * 4, random() * 9);
    }
    for (let x = 0; x < w; x += 64) {
      c.fillStyle = "#645d5130";
      c.fillRect(x, 0, 1, h);
      for (let y = 10; y < h; y += 48) c.fillRect(x + 9, y, 2, 2);
    }
    const shade = c.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "#2c211761");
    shade.addColorStop(0.14, "#2c211700");
    shade.addColorStop(0.8, "#332b1c0c");
    shade.addColorStop(1, "#31271b54");
    c.fillStyle = shade;
    c.fillRect(0, 0, w, h);
  });
}
function addUnderpass(parent, art) {
  const walls = [],
    ceilings = [],
    markings = [];
  for (let i = -16; i <= 16; i++) {
    const height = 6.6 - Math.max(0, Math.abs(i) - 3) * 0.48;
    const z = -1340 + i * 5;
    for (const side of [-1, 1]) {
      walls.push([side * 6.03, height / 2, z, 0.44, height, 5.03]);
      if (Math.abs(i) < 13) markings.push([side * 5.78, 0.45, z, 0.05, 0.8, 2.5]);
    }
    if (Math.abs(i) < 3) ceilings.push([0, 6.1, z, 13, 1.3, 5.01]);
  }
  instances(parent, cube, material({ map: art.cement, color: 0xede9e1 }), walls);
  instances(parent, cube, material({ map: art.cement, color: 0xafa69a }), ceilings);
  instances(parent, cube, material({ color: 0x3b3b38 }), markings);
  instances(
    parent,
    cube,
    material({ color: 0x292a29 }),
    Array.from({ length: 16 }, (_, i) => [-6 + i * 0.8, 6.1, -1327.45, 0.4, 1.26, 0.07])
  );
  plane(parent, art.shade, 0, 0.019, -1341, 14, 34, { transparent: true, depthWrite: false }).rotation.x = -Math.PI / 2;
}
function pothole() {
  return paint(256, 256, (c) => {
    c.translate(128, 128);
    const path = new Path2D();
    for (let i = 0; i < 87; i++) {
      const a = (i * 2 * Math.PI) / 87;
      const r = 99 + 6 * Math.sin(a * 6) + 10 * Math.sin(a * 3) + random() * 16;
      path.lineTo(r * Math.cos(a), r * Math.sin(a));
    }
    path.closePath();
    c.lineWidth = 7;
    c.strokeStyle = "#5c3d28ab";
    c.stroke(path);
    c.clip(path);
    const g = c.createRadialGradient(2, -18, 44, 0, -22, 135);
    g.addColorStop(0, "#483227");
    g.addColorStop(0.55, "#34241c");
    g.addColorStop(0.84, "#896045");
    g.addColorStop(1, "#e0a971");
    c.fillStyle = g;
    c.fillRect(-128, -128, 256, 256);
    for (let i = 0; i < 2000; i++) {
      const a = random() * 6.283,
        r = 65 + random() * 61;
      c.fillStyle = i % 2 ? "#efc79047" : "#180e09a6";
      c.fillRect(Math.sin(a) * r, Math.cos(a) * r, random() * 9, random() * 7);
    }
    c.fillStyle = "#a592796e";
    c.beginPath();
    c.ellipse(-5, 8, 70, 54, 0.14, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#ecd8ad99";
    c.fillRect(-46, 35, 62, 2);
  });
}
function strips(parent, z) {
  const red = [],
    white = [];
  for (let i = 0; i < stripCount; i++) {
    red.push([0, 0.012, -z - i * stripPitch, 10.9, 0.012, 0.9]);
    white.push([0, 0.014, -z - i * stripPitch + 0.45, 10.9, 0.015, 0.13]);
  }
  instances(parent, cube, material({ color: 0x9d5450 }), red);
  instances(parent, cube, material({ color: 0xe9dbc8 }), white);
}
// Batch static geometry sharing a texture, then cull whole stretches of road.
// Batches keep individual colours and transforms, including the tilted gantries.
function batchScenery(root) {
  root.updateMatrixWorld(true);
  const batches = new Map(),
    sources = [];
  function add(geo, mat, transform, row) {
    const tile = Math.floor(-(transform.elements[14] + (row ? row[2] : 0)) / 125);
    const key = geo === cube ? "box" : geo.type === "CylinderGeometry" ? "cone" + geo.parameters.radiusTop : "leaves";
    const name = [tile, key, mat.map?.id].join(":");
    if (!batches.has(name)) batches.set(name, { tile, geo, mat, rows: [] });
    batches.get(name).rows.push({ transform, row, color: mat.color });
  }
  root.traverse((obj) => {
    // Placement parents are translated groups. Individual meshes can also rotate.
    for (const { geo, mat, items } of obj.userData.placements || []) {
      for (const row of items) add(geo, mat, obj.matrixWorld, row);
    }
    delete obj.userData.placements;
    if (!obj.isMesh || obj.material.transparent) return;
    if (obj.geometry !== cube && obj.geometry.type !== "CylinderGeometry") return;
    sources.push(obj);
    add(obj.geometry, obj.material, obj.matrixWorld);
  });
  for (const source of sources) source.removeFromParent();
  const dummy = new T.Object3D();
  for (const { geo, mat, rows, tile } of batches.values()) {
    const m = new T.InstancedMesh(geo, material({ map: mat.map, alphaTest: mat.alphaTest }), rows.length);
    rows.forEach(({ transform, row, color }, i) => {
      if (row) {
        const [x, y, z, w, h, d, angle = 0] = row;
        dummy.position.set(x, y, z);
        dummy.scale.set(w, h, d);
        dummy.rotation.y = angle;
        dummy.updateMatrix();
        dummy.matrix.premultiply(transform);
      }
      m.setMatrixAt(i, row ? dummy.matrix : transform);
      m.setColorAt(i, color);
    });
    m.userData.start = tile * 125;
    m.matrixAutoUpdate = false;
    m.frustumCulled = false;
    root.add(m);
  }
}

function makeSection(area, plants, art) {
  const group = new T.Group();
  roadside(group, plants, area);
  construction(group, area, art);
  for (const start of area.rumblers) strips(group, start - area.base);
  for (const h of area.holes) {
    const pit = plane(group, art.pit, h.x, 0.014, area.base - h.z, h.w * 2.32, h.l * 2.32, { alphaTest: 0.25 });
    pit.rotation.x = -Math.PI / 2;
    pit.userData.start = h.z - area.base;
  }
  // The closed carriageway and opposing traffic stay on the original alignment.
  const oldRoad = mesh(
    group,
    new T.PlaneGeometry(13, worksLength + 220, 1, 120),
    material({ map: art.oldRoad }, true),
    0.4,
    -0.012,
    area.base - area.works - worksLength / 2
  );
  oldRoad.rotation.x = -Math.PI / 2;
  // Leave the rail open at the side road opposite the median break.
  const junction = area.base - area.opening;
  box(group, -24, -0.044, junction, 35, 0.062, 12, 0x605b57);
  for (const side of [-1, 1]) box(group, -24, 0.003, junction + 5.6 * side, 35, 0.009, 0.16, 0xd2c8ad);
  for (let i = -4; i <= 4; i++) box(group, -8.2, 0.016, junction + i, 1.8, 0.013, 0.34, 0xede3ca);
  if (area.underpass) addUnderpass(group, art);

  for (const [position, speed] of area.signs) {
    const z = area.base - position;
    const x = position < area.works ? -6.1 : 6.02;
    box(group, x, 1.17, z, 0.079, 2.34, 0.079, 0x50514a);
    mesh(
      group,
      new T.CylinderGeometry(0.645, 0.645, 0.064, 32),
      material({ color: 0x6b6661 }),
      x,
      2.35,
      z + 0.026
    ).rotation.x = Math.PI / 2;
    plane(group, art.limits.get(speed), x, 2.35, z + 0.06, 1.31, 1.31, { alphaTest: 0.46 });
  }
  batchScenery(group);
  return group;
}
function removeSection(scene, group) {
  scene.remove(group);
  group.traverse((o) => {
    if (o.parent?.userData.shared) {
      // Site models share their geometry, but each has a separate shader uniform.
      o.material.dispose();
      return;
    }
    if (o.parent?.parent?.userData.shared) return;
    if (o.isInstancedMesh) o.dispose();
    if (o.geometry && o.geometry !== cube) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
}

export async function createWorld(canvas) {
  const renderer = new T.WebGLRenderer({
    canvas,
    stencil: true,
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  const camera = new T.PerspectiveCamera(55, 1, 0.08, 275);
  const scene = new T.Scene();
  scene.fog = new T.FogExp2(0xc2b9a2, 0.0056);
  const [build, interior, plants, hills] = await Promise.all([
    fleet(material, paint, shadowMap()),
    cockpit(renderer),
    new T.ImageLoader().loadAsync(treeURL),
    new T.TextureLoader().loadAsync(hillsURL),
  ]);
  // Put the distant hills on a curved horizon. Its rotation now matches
  // the road camera during steering, bumps and impacts.
  hills.colorSpace = T.SRGBColorSpace;
  const sky = new T.Mesh(
    new T.PlaneGeometry(1, 1, 40, 1),
    new T.MeshBasicMaterial({ map: hills, depthWrite: false, fog: false })
  );
  sky.renderOrder = -2;
  sky.frustumCulled = false;
  scene.add(sky);
  function crop(x, y, w, h, shape) {
    const scale = 2 / 3;
    return paint(Math.ceil(w * scale), Math.ceil(h * scale), (ctx) => {
      ctx.scale(scale, scale);
      if (shape) ctx.clip(new Path2D(shape));
      ctx.drawImage(plants, x * scale, y * scale, w * scale, h * scale, 0, 0, w, h);
    });
  }
  const trees = [
    crop(0, 15, 690, 770, "M0 0H632V273L690 308V770H0Z"),
    crop(644, 0, 352, 782, "M0 0H352V362L164 524V782H0L54 340L0 275Z"),
    crop(854, 320, 597, 460, "M0 135L178 0H597V460H0Z"),
    crop(1453, 357, 530, 425),
  ];
  const road = roadSurface();
  road.anisotropy = 4;
  road.wrapT = T.RepeatWrapping;
  road.repeat.y = 18;
  const asphalt = mesh(scene, new T.PlaneGeometry(16, 432, 1, 216), material({ map: road }), 0, 0, -62);
  asphalt.rotation.x = -Math.PI / 2;
  const earthMap = groundTexture();
  const earth = mesh(scene, new T.PlaneGeometry(200, 432, 1, 108), material({ map: earthMap }), 0, -0.045, -62);
  earth.rotation.x = -Math.PI / 2;
  const sections = new Map();
  const oldRoad = road.clone();
  oldRoad.repeat.y = (worksLength + 220) / 24;
  const art = {
    oldRoad,
    pit: pothole(),
    cement: cement(),
    shade: paint(64, 256, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#110f0900");
      g.addColorStop(0.19, "#110f09a3");
      g.addColorStop(0.8, "#110f09a3");
      g.addColorStop(1, "#110f0900");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }),
    ...makeSigns(),
    mud: muddyRoad(),
    shoulder: shoulderTexture(),
    build,
  };
  art.mud.anisotropy = 4;
  const active = new Map(),
    pools = {};
  let routeSeed, previous;
  function updateRoad(s) {
    if (routeSeed !== s.seed) {
      for (const g of sections.values()) removeSection(scene, g);
      sections.clear();
      routeSeed = s.seed;
    }
    if (previous?.index !== s.area.index - 1 || previous.seed !== s.seed)
      previous = { ...section(s.seed, s.area.index - 1), seed: s.seed };
    for (const area of [previous, s.area, s.next]) {
      if (area.base - s.distance > 290) continue;
      if (!sections.has(area.index)) {
        seed = s.seed + area.index;
        const group = makeSection(area, trees, art);
        sections.set(area.index, group);
        scene.add(group);
      }
      const group = sections.get(area.index);
      const local = s.distance - area.base;
      group.position.z = local;
      for (const child of group.children) {
        const start = child.userData.start;
        if (start !== undefined) child.visible = start < local + 260 && start + 125 > local - 135;
      }
    }
    for (const [n, g] of sections)
      if (n < s.area.index - 1 || n > s.next.index) {
        removeSection(scene, g);
        sections.delete(n);
      }
    // Face along the local road so the bend passes under the car without
    // the lane markings sliding sideways. Mirrors use the same projection.
    const slope = (roadOffset(s.area, s.distance + 6) - roadOffset(s.area, s.distance - 6)) / 12;
    bypass.value.set(s.distance - s.area.works, -s.area.closed * displacement, slope);
  }
  const rear = mirrors(renderer, scene, hills);
  const moveCars = oncoming(scene, asphalt, build);
  let focal, horizon;
  function resize() {
    const w = innerWidth,
      h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.4, 2050 / w));
    renderer.setSize(w, h, false);
    const phone = w <= h && matchMedia("(pointer: coarse)").matches;
    const { wheelX, inset } = interior.resize(w, h, phone);
    rear.resize(w, h, inset);
    // Skip the part of the road always covered by the opaque dashboard.
    const covered = Math.floor(Math.min(h * 0.29, w * 0.32));
    renderer.setScissor(0, covered, w, h - covered);
    renderer.setScissorTest(true);
    focal = Math.min((phone ? 0.78 : 0.92) * w, 1.1 * h);
    horizon = h * (phone ? 0.445 : w < h ? 0.495 : 0.447);
    camera.fov = (2 * Math.atan((0.5 * h) / focal) * 180) / Math.PI;
    camera.setViewOffset(w, h, w * 0.5 - wheelX, h * 0.5 - horizon, w, h);
    camera.updateProjectionMatrix();
    const { position, uv } = sky.geometry.attributes;
    const span = w * (w < h ? 1.83 : 1.62);
    for (let i = 0; i < position.count; i++) {
      const slope = ((uv.getX(i) - 0.5) * span) / focal;
      const depth = 194 / Math.hypot(1, slope);
      const screenY = uv.getY(i) ? -0.05 * h : horizon + h * 0.075;
      position.setXYZ(i, slope * depth, ((horizon - screenY) * depth) / focal, -depth);
    }
    position.needsUpdate = true;
  }
  resize();
  function draw(s) {
    // Small changes in pitch and roll track the chassis under steering.
    const local = s.distance - s.area.base;
    const shadow = s.area.underpass ? smooth((local - 1320) / 9) * smooth((1360 - local) / 9) : 0;
    const bump = s.bounce;
    const drift = Math.max(-1, Math.min(1, s.vx / 5.9));
    const shake = s.kick * Math.sin((s.time - s.hitTime) * 49);
    const flick = shake * s.kickSide;
    // A short pitch forward keeps a sliding motorcycle in view over the bonnet.
    let dip = 0;
    for (const v of s.traffic) {
      if (v.fall) {
        const t = s.time - v.fellAt;
        dip = Math.max(dip, 0.163 * smooth(t / 0.35) * smooth((1.52 - t) / 0.74));
      }
    }
    camera.position.set(
      s.x + 0.34 + flick * 0.063,
      1.53 + bump + shake * 0.076 + (0.004 + s.mud * 0.014) * Math.sin(s.distance * 1.33),
      0
    );
    camera.rotation.set(
      (0.0008 + s.mud * 0.0016) * Math.sin(s.distance * 0.61) - s.accel * 0.0008 - s.pitch - dip,
      -0.072 * drift + flick * 0.032 - 0.126 * Math.tanh(s.yaw * 5.25),
      0.012 * drift + flick * 0.021 + s.roll
    );
    sky.position.copy(camera.position);
    sky.rotation.y = -0.021 * Math.sin(s.distance / 159 + 0.56);
    bend.value = curvature(s.distance);
    earthMap.offset.y = (s.distance % 12) / 12;
    moveCars(s);
    road.offset.y = (s.distance % 24) / 24;

    updateRoad(s);
    for (const [v, item] of active)
      if (!s.traffic.includes(v) || v.gap + v.length < -108 || v.gap > 260) {
        active.delete(v);
        pools[item.pool].push(item);
        item.visible = false;
      }
    for (const v of s.traffic) {
      if (v.gap + v.length < -108 || v.gap > 260) continue;
      let item = active.get(v);
      if (!item) {
        const color = v.id === 2 && v.kind === "truck" ? 0 : (v.id + (s.seed >>> 9)) % 3;
        const type = v.kind === "wrong" ? "car0" : v.kind === "cane" ? "cane" : v.kind + color;
        pools[type] ??= [];
        item = pools[type].pop();
        if (!item) {
          item = build(type);
          item.pool = type;
          scene.add(item);
        }
        active.set(v, item);
      }
      item.visible = true;
      const pivot = v.length * 0.5;
      const yaw = v.heading + v.twist;
      item.position.set(v.x + v.shift - Math.sin(yaw) * pivot, 0, -v.gap - pivot + Math.cos(yaw) * pivot);
      item.rotation.y = -yaw;
      if (v.kind === "cane") {
        item.position.set(v.x + v.shift, 0, -v.gap);
        item.rotation.y = 0;
        const [rear, lead, engine] = item.children;
        rear.position.x = v.rearHitch - v.x;
        lead.position.x = v.frontHitch - v.x;
        rear.rotation.y = -Math.atan2(v.frontHitch - v.rearHitch, trailerLength + hitch);
        lead.rotation.y = -Math.atan2(v.x - v.frontHitch, trailerLength + hitch);
        engine.rotation.y = -yaw;
      }
      const fall = v.fall || 0;
      item.rotation.order = "YXZ";
      item.rotation.z =
        v.kind === "bike" ? (-v.lean - v.twist * 0.52) * (1 - fall) - (v.fallSide || 0) * fall * 1.48 : -v.twist * 0.1;
      item.position.y = 0.33 * fall * fall;
      for (const body of item.children) {
        body.material.userData.braking.value = v.braking;
        body.material.userData.cover.value = s.area.underpass
          ? smooth((local + v.gap - 1320) / 9) * smooth((1360 - local - v.gap) / 9)
          : 0;
        const { ground, cast, door } = body.userData;
        cast.visible = v.gap < 74 && body.material.userData.cover.value < 0.45;
        if (door) door.material.color.setScalar(1 - 0.61 * body.material.userData.cover.value);
        body.rotation.x = v.rock * 0.26;
        // Keep contact shadows horizontal when the motorcycle leans.
        ground.visible = fall < 0.3;
        ground.rotation.set(-Math.PI / 2 - body.rotation.x, 0, -item.rotation.z, "ZXY");
        ground.position.x = 0.12;
        ground.position.y = 0.024 + body.rotation.x * ground.position.z - 0.12 * item.rotation.z;
      }
      for (const body of item.children) body.material.userData.travel.value = v.travel;
    }
    renderer.render(scene, camera);
    interior.draw(s, shadow, shake);
    rear.draw(s, camera);
  }
  return { draw, resize };
}
