import ghats from "./art/ghats.webp";
import trees from "./art/trees.webp";
import { random } from "./route.js";
import cars from "./art/cars.webp";
import * as T from "three";
import truck from "./art/truck.webp";
import sides from "./art/sides.webp";
import tractor from "./art/tractor.webp";
import rider from "./art/rider.webp";
import bikes from "./art/bikes.webp";

// The original artwork supplies individual surfaces, in a single texture
// shared by every model. Source rectangles are in reference-image pixels.
const sheets = [
  [sides, 960, 260],
  [tractor, 960, 320],
  [rider, 300, 654],
  [truck, 420, 580],
  [bikes, 960, 320],
  [cars, 760, 253],
];
const regions = {
  container: [0, 10, 6, 775, 169, 1200, 265],
  cab: [0, 795, 47, 142, 108, 280, 215],
  guard: [0, 405, 190, 252, 12, 320, 18],
  diesel: [0, 669, 190, 75, 36, 144, 64],
  tyre: [0, 180, 180, 83, 83, 156, 156],
  bumper: [3, 26, 473, 365, 24, 433, 32],
  plate: [3, 174, 438, 78, 40, 112, 58],
  lamp: [3, 33, 434, 67, 33, 95, 48],
  sideLoad: [1, 294, 31, 359, 183, 825, 418],
  rearLoad: [1, 41, 37, 158, 174, 370, 405],
  bed: [1, 296, 213, 344, 42, 792, 100],
  gate: [1, 44, 212, 149, 43, 352, 106],
  motor: [1, 826, 211, 116, 34, 244, 74],
  roof: [1, 726, 131, 99, 17, 190, 33],
  rearWheel: [1, 703, 218, 105, 104, 224, 224],
  iron: [1, 69, 256, 98, 21, 218, 42],
  jacket: [2, 94, 103, 114, 187, 172, 258],
  sleeve: [2, 120, 135, 63, 104, 108, 137],
  jeans: [2, 44, 316, 44, 111, 64, 148],
  helmet: [2, 103, 12, 92, 72, 133, 106],
  number: [2, 113, 409, 75, 42, 115, 62],
  stop: [2, 118, 357, 62, 30, 90, 46],
  rubber: [2, 135, 517, 33, 123, 49, 181],
  tank: [4, 448, 143, 53, 29, 106, 58],
  engine: [4, 449, 192, 55, 37, 110, 74],
  registration: [5, 164, 157, 45, 12, 110, 30],
  seat: [4, 379, 153, 56, 12, 110, 24],
};
const boards = {
  karad: ["कराड  •  सातारा", "#271f19", "#ffd282"],
  kolhapur: ["कोल्हापूर  •  पुणे", "#171e1e", "#ffc357"],
  local: ["महाराष्ट्र परिवहन", "#9c231d", "#ffedc9"],
  travels: ["SAHYADRI  TRAVELS", "#112a42", "#e8dfb8"],
  goods: ["माल वाहतूक", "#f8df98", "#8c201b"],
  horn: ["HORN  OK  PLEASE", "#203947", "#f7d275"],
  taxi: ["TAXI", "#f3b627", "#211c12"],
};
for (const name of Object.keys(boards)) regions[name] = [-1, 0, 0, 0, 0, 412, 92];
regions.canvasCover = [-2, 0, 0, 0, 0, 520, 312];
regions.pressedSteel = [-2, 0, 0, 0, 0, 624, 384];
for (const [type, plates] of Object.entries({
  route: ["MH 11 BV 6251", "MH 12 TX 1437", "MH 09 BH 3426"],
  cargo: ["MH 09 CL 2746", "MH 10 AU 2931", "MH 11 CO 1896"],
  car: ["MH 12 VA 7036", "KA 22 CB 4895", "MH 10 AX 8124"],
  hatch: ["MH 09 QK 2497", "MH 12 GP 7341", "MH 11 RZ 0518"],
  cab: ["MH 09 TC 5197", "MH 12 TU 3178", "MH 43 AC 2658"],
})) {
  plates.forEach((text, i) => {
    const name = type + "Plate" + i;
    boards[name] = [text, ["car", "hatch"].includes(type) ? "#ecede8" : "#ffbf24", "#151310"];
    regions[name] = [-1, 0, 0, 0, 0, 246, 58];
  });
}
const atlasSize = 2048;
const tiles = {};
let left = 4,
  top = 4,
  height = 0;
for (const [name, region] of Object.entries(regions).sort((a, b) => b[1][6] - a[1][6])) {
  const [w, h] = region.slice(-2);
  if (left + w + 4 > atlasSize) {
    left = 4;
    top += height + 8;
    height = 0;
  }
  if (top + h > atlasSize) throw Error("Vehicle texture exceeds sheet");
  tiles[name] = { left, top, w, h };
  left += w + 8;
  height = Math.max(h, height);
}

// Dust settles below ribs and fasteners. Bake it once, in local panel space.
function weather(c, tile, cloth) {
  const rng = random(3953),
    { w, h } = tile;
  c.save();
  c.translate(tile.left, tile.top);
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  c.fillStyle = "#919191";
  c.fillRect(0, 0, w, h);
  if (cloth) {
    for (let i = 0; i < 46; i++) {
      const x = rng() * w,
        y = rng() * h;
      const run = (rng() - 0.5) * 160;
      const size = 4 + rng() * 24;
      const fold = c.createLinearGradient(x, 0, x + size, 0);
      fold.addColorStop(0, "#bcbcbc00");
      fold.addColorStop(0.4, "#363636a2");
      fold.addColorStop(0.62, "#eeeeee8a");
      fold.addColorStop(1, "#aaaaaa00");
      c.save();
      c.transform(1, 0, run / h, 1, -run * 0.45, 0);
      c.fillStyle = fold;
      c.beginPath();
      c.moveTo(x + size * 0.45, y - 160);
      c.lineTo(x + size, y);
      c.lineTo(x + size * 0.38, y + 210);
      c.lineTo(x, y);
      c.fill();
      c.restore();
    }
  } else {
    for (let i = 0; i < 6; i++) {
      const y = (i * h) / 6,
        g = c.createLinearGradient(0, y, 0, y + h / 6);
      for (const [a, b] of [
        [0, "#393939"],
        [0.04, "#686868"],
        [0.13, "#8b8b8b"],
        [0.72, "#989898"],
        [0.9, "#aaa"],
        [0.96, "#777"],
        [1, "#494949"],
      ])
        g.addColorStop(a, b);
      c.fillStyle = g;
      c.fillRect(0, y, w, h / 6);
    }
    for (let x = 12; x < w; x += 64) {
      for (let y = 7; y < h; y += h / 6) {
        c.fillStyle = "#343434";
        c.beginPath();
        c.arc(x, y, 2.6, 0, 7);
        c.fill();
        c.fillStyle = "#cecece";
        c.fillRect(x - 2, y - 2, 2, 2);
        c.fillStyle = "#22222238";
        c.fillRect(x, y + 3, 1.2, rng() * 29);
      }
    }
  }
  for (let i = 0; i < 18000; i++) {
    const y = h * (1 - rng() ** 2);
    c.fillStyle = rng() < 0.45 ? "#2323234c" : "#d9d9d940";
    c.fillRect(rng() * w, y, 1 + rng() * 3, 1 + rng() * 2.5);
  }
  c.restore();
}

// A reflection panorama built once from the same hills and trees as the road.
// Use the camera-to-surface ray to keep highlights moving during a pass.
async function environment(paint) {
  const loader = new T.ImageLoader();
  const [sky, leaves] = await Promise.all([loader.loadAsync(ghats), loader.loadAsync(trees)]);
  const r = random(3861);
  const map = paint(1536, 384, (c, w, h) => {
    const ground = c.createLinearGradient(0, 0, 0, h);
    for (const [t, col] of [
      [0, "#76adc6"],
      [0.5, "#ccb78e"],
      [0.55, "#4d493b"],
      [0.73, "#655e55"],
      [1, "#292729"],
    ])
      ground.addColorStop(t, col);
    c.fillStyle = ground;
    c.fillRect(0, 0, w, h);
    c.drawImage(sky, 0, 0, w, 235);
    for (let i = 0; i < 110; i++) {
      const x = (i * w) / 110,
        d = Math.pow(Math.abs(Math.sin((x * 2 * Math.PI) / w)), 0.7);
      const size = 12 + (26 + r() * 55) * d;
      c.drawImage(leaves, 0, 0, leaves.width * 0.324, leaves.height, x - size / 2, 209 - size, size * 0.92, size);
      if (i % 11 === 6) {
        c.fillStyle = "#474844";
        c.fillRect(x, 104, 2, 111);
        c.fillRect(x - 10, 104, 20, 2);
      }
    }
    for (const [y, color] of [
      [203, "#777264"],
      [206, "#393631"],
      [211, "#aca18a"],
    ]) {
      c.fillStyle = color;
      c.fillRect(0, y, w, 3);
    }
    c.fillStyle = "#514f48";
    c.fillRect(0, 218, w, 43);
    c.fillStyle = "#b2ac99";
    c.fillRect(0, 232, w, 3);
  });
  map.wrapS = T.RepeatWrapping;
  return map;
}

export async function vehicleAtlas(paint) {
  const images = await Promise.all(sheets.map(([url]) => new T.ImageLoader().loadAsync(url)));
  const texture = paint(atlasSize, atlasSize, (c) => {
    c.fillStyle = "#65574b";
    c.fillRect(0, 0, atlasSize, atlasSize);
    for (const [name, [index, x, y, w, h]] of Object.entries(regions)) {
      const image = images[index],
        tile = tiles[name];
      if (index === -2) {
        weather(c, tile, name === "canvasCover");
        continue;
      }
      if (index === -1) {
        const [title, bg, fg] = boards[name];
        c.fillStyle = bg;
        c.fillRect(tile.left, tile.top, tile.w, tile.h);
        c.fillStyle = fg;
        c.font = "bold " + Math.floor(tile.h * 0.67) + "px Arial, sans-serif";
        c.textAlign = "center";
        c.fillText(title, tile.left + tile.w / 2, tile.top + tile.h * 0.72, tile.w - 20);
        continue;
      }
      const sx = image.width / sheets[index][1],
        sy = image.height / sheets[index][2];
      c.drawImage(image, x * sx, y * sy, w * sx, h * sy, tile.left, tile.top, tile.w, tile.h);
    }
  });
  texture.anisotropy = 4;
  return { texture, surroundings: await environment(paint) };
}

export function surface(name, project, kind = 1) {
  const tile = tiles[name];
  return (x, y, z, n) => {
    const [u, v] = project(x, y, z, n);
    return [
      (tile.left + 1 + (tile.w - 2) * Math.max(0, Math.min(1, u))) / atlasSize,
      1 - (tile.top + 1 + (tile.h - 2) * Math.max(0, Math.min(1, v))) / atlasSize,
      kind,
    ];
  };
}

// Shading stays attached to local coordinates as the wheels turn. Match
// the low, warm sun and the cooler sky reflected by curved metal and glass.
export function movingMaterial(material, atlas, tint = 0) {
  const mat = material({ vertexColors: true });
  const base = mat.onBeforeCompile;
  mat.customProgramCacheKey = () => "fleet-finish";
  const uniforms = {
    travel: { value: 0 },
    atlas: { value: atlas.texture },
    panorama: { value: atlas.surroundings },
    variant: { value: tint },
    braking: { value: 0 },
    cover: { value: 0 },
  };
  mat.userData = uniforms;
  mat.onBeforeCompile = (shader) => {
    base(shader);
    Object.assign(shader.uniforms, uniforms);
    const varyings = `
  varying vec3 localPos, modelNormal, eye, finishUV;
  `;
    shader.vertexShader =
      varyings +
      `
  attribute vec2 axle;
  attribute vec3 finish;
  uniform float travel;
  ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
    #include <begin_vertex>
    localPos=position;
    finishUV=finish;
    vec3 n=normal;
    if(axle.x>0.){
      float a=-travel/axle.x;
      mat2 spin=mat2(cos(a),sin(a),-sin(a),cos(a));
      transformed.yz=spin*(position.yz-axle)+axle;
      n.yz=spin*n.yz;
    }
    modelNormal=mat3(modelMatrix)*n;
    eye=cameraPosition-(modelMatrix*vec4(transformed,1.)).xyz;
  `
      );
    shader.fragmentShader =
      varyings +
      `
  uniform sampler2D atlas, panorama;
  uniform float variant,braking,cover;
  float hash31(vec3 p){
    p=fract(p*.1031);p+=dot(p,p.yzx+33.33);
    return fract((p.x+p.y)*p.z);
  }
  ` +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
    #include <color_fragment>
    vec3 n=normalize(modelNormal), v=normalize(eye),sun=normalize(vec3(-.82,.56,.27));
    vec3 base=diffuseColor.rgb;
    float coat=finishUV.z;
    vec4 swatch=texture2D(atlas,finishUV.xy);
    if(coat>.5 && coat<5.5){
      vec3 tex=swatch.rgb;
      if(coat>1.5 && coat<2.5 && variant>0.5){
        float paintMask=smoothstep(.03,.15,tex.r-max(tex.g,tex.b));
        tex=mix(tex,variant<1.5?vec3(tex.r,tex.r*.58,tex.b):vec3(tex.b,tex.r*.52,tex.r*.84),paintMask);
      }
      if(coat>2.5 && coat<3.5)tex=base*clamp(dot(tex,vec3(3.2,5.,1.8)),.31,2.35);
      base=mix(base,tex,swatch.a);
    }
    if(coat>7.5 && coat<9.5)base*=mix(1.,clamp(swatch.r*3.25,.24,1.8),coat>8.5?.56:.86);
    float grain=hash31(floor(localPos*142.));
    float dirt=(1.-smoothstep(.06,1.25,localPos.y));
    float metal=float(coat>5.5 && coat<6.5);
    float glass=float((coat>6.5 && coat<7.5)||coat>9.5);
    float gloss=max(metal,max(glass,float(coat>3.5 && coat<4.5)));
    float sunlit=max(dot(n,sun),0.)*(1.-cover);
    vec3 diffuse=vec3(.43,.46,.51)+.23*n.y+vec3(.87,.74,.57)*sunlit;
    float occlusion=mix(.49,1.,smoothstep(.01,.5,localPos.y));
    diffuse*=occlusion*(1.-cover*.51);
    // Automotive glass has a dark interior behind a reflective outer pane.
    // Panel curvature and windscreen rake are stronger near the edges.
    float body=float(coat<.5 || (coat>8.5 && coat<9.5))*smoothstep(.045,.32,max(base.r,max(base.g,base.b)));
    vec3 curved=normalize(n+vec3(.095*localPos.x,.18*sin(localPos.y*2.4-2.),.023*(localPos.z+2.))*(body*.64+glass));
    vec3 reflection=reflect(-v,curved);
    float fresnel=pow(1.-clamp(dot(v,curved),0.,1.),4.);
    float azimuth=atan(reflection.x,reflection.z)/6.2831853+.5;
    vec2 uvEnv=vec2(azimuth,.474+reflection.y*.73);
    vec3 reflected=texture2D(panorama,uvEnv,1.2-glass*.85).rgb;
    float hotspot=pow(max(0.,dot(reflection,sun)),96.);
    float sheen=metal*.55+glass*.25+body*.081+gloss*.05+fresnel*.29;
    vec3 interior=vec3(.012,.021,.028)*(.7+.35*sin(localPos.y*6.4));
    vec3 lit=mix(base*diffuse,interior,glass);
    lit+=(reflected*sheen+hotspot*vec3(1.2,.89,.59))*max(gloss,body)*(1.-cover*.88);
    if(coat>9.5){
      vec2 pane=finishUV.xy;
      float a=abs(pane.x+.11*v.x);
      float y=pane.y-.13*v.y;
      float rear=smoothstep(.46,.76,n.z);
      float side=smoothstep(.52,.8,abs(n.x));
      float top=smoothstep(.73,.92,y);
      float head=length(max(abs(vec2(a-.42,y-.43))-vec2(.105,.073),0.));
      float seat=1.-smoothstep(.055,.086,head);
      seat=max(seat,1.-smoothstep(.31,.36,y));
      float light=smoothstep(.33,.6,y)*(1.-top)*(1.-smoothstep(.55,.76,a));
      vec3 cabin=vec3(.074,.091,.087)*light*(1.-seat);
      float seal=smoothstep(.69,.77,a)+top;
      float heater=smoothstep(.43,.5,abs(fract(y*14.)-.5))*(1.-smoothstep(.012,.04,fwidth(y)));
      lit=lit*mix(.61,.36,rear)+rear*(cabin+vec3(.027,.018,.012)*heater);
      lit*=1.-.44*rear*clamp(seal,0.,1.);
      lit*=1.-side*.23;
    }
    float dust=(.34+.32*sin(localPos.y*17.+localPos.z*2.)+.27*grain)*dirt;
    lit=mix(lit,vec3(.23,.145,.079)*diffuse,clamp(dust*.27,0.,.22));
    lit*=.99+(.083+.27*dirt)*(grain-.5);
    lit+=vec3(.021,.013,.006)*dirt*grain;
    if(coat>4.5 && coat<5.5)lit+=vec3(1.,.035,.006)*(.07+braking*.91)*smoothstep(.07,.5,base.r);
    diffuseColor.rgb=lit;
  `
      );
  };
  return mat;
}
