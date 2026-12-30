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
  permit: ["MH 09  CL 2746", "#ffbf24", "#151310"],
  plateBus: ["MH 11  BV 6251", "#ffbf24", "#151310"],
  plateCab: ["MH 12  TU 3178", "#ffbf24", "#151310"],
};
for (const name of Object.keys(boards)) regions[name] = [-1, 0, 0, 0, 0, 412, 92];
const atlasSize = 2048;
const tiles = {};
let left = 4,
  top = 4,
  height = 0;
for (const [name, region] of Object.entries(regions)) {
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

export async function vehicleAtlas(paint) {
  const images = await Promise.all(sheets.map(([url]) => new T.ImageLoader().loadAsync(url)));
  const texture = paint(atlasSize, atlasSize, (c) => {
    c.fillStyle = "#65574b";
    c.fillRect(0, 0, atlasSize, atlasSize);
    for (const [name, [index, x, y, w, h]] of Object.entries(regions)) {
      const image = images[index],
        tile = tiles[name];
      if (index === -1) {
        const [title, bg, fg] = boards[name];
        c.fillStyle = bg;
        c.fillRect(tile.left, tile.top, tile.w, tile.h);
        c.fillStyle = fg;
        c.font = "bold 62px Arial, sans-serif";
        c.textAlign = "center";
        c.fillText(title, tile.left + tile.w / 2, tile.top + 66, tile.w - 20);
        continue;
      }
      const sx = image.width / sheets[index][1],
        sy = image.height / sheets[index][2];
      c.drawImage(image, x * sx, y * sy, w * sx, h * sy, tile.left, tile.top, tile.w, tile.h);
    }
  });
  texture.anisotropy = 4;
  return texture;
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
    atlas: { value: atlas },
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
  uniform sampler2D atlas;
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
    float grain=hash31(floor(localPos*142.));
    float dirt=(1.-smoothstep(.06,1.25,localPos.y));
    float metal=float(coat>5.5 && coat<6.5);
    float glass=float(coat>6.5 && coat<7.5);
    float gloss=max(metal,max(glass,float(coat>3.5 && coat<4.5)));
    float sunlit=max(dot(n,sun),0.)*(1.-cover);
    vec3 diffuse=vec3(.43,.46,.51)+.23*n.y+vec3(.87,.74,.57)*sunlit;
    float occlusion=mix(.49,1.,smoothstep(.01,.5,localPos.y));
    diffuse*=occlusion*(1.-cover*.51);
    vec3 reflection=reflect(-v,n);
    vec3 sky=mix(vec3(.052,.046,.032),vec3(.64,.72,.8),smoothstep(-.1,.26,reflection.y));
    float fresnel=pow(1.-clamp(dot(v,n),0.,1.),4.);
    vec3 reflected=sky*(.032+metal*.48+glass*.29+fresnel*.27);
    float hotspot=pow(max(0.,dot(reflection,sun)),48.);
    vec3 lit=base*diffuse+gloss*(reflected+hotspot*vec3(1.,.72,.41))*(1.-cover*.78);
    lit*=.98+(.12+.29*dirt)*(grain-.5);
    lit+=vec3(.036,.021,.01)*dirt*grain;
    if(coat>4.5 && coat<5.5)lit+=vec3(1.,.035,.006)*(.07+braking*.91)*smoothstep(.07,.5,base.r);
    diffuseColor.rgb=lit;
  `
      );
  };
  return mat;
}
