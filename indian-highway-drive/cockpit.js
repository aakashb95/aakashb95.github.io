import { damage } from "./damage.js";
import { instruments } from "./instruments.js";
import * as T from "three";
import dashURL from "./art/dash.webp";

// The fixed camera uses the same coordinates as the instruments. Give the
// cowl and the passenger side of the fascia different depths under movement.
export async function cockpit(renderer) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, 1672, 941, 0, 1, 2200);
  camera.position.z = 1200;
  const skin = await new T.TextureLoader().loadAsync(dashURL);
  skin.colorSpace = T.SRGBColorSpace;
  const fascia = new T.PlaneGeometry(1672, 941, 52, 32);
  const p = fascia.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + 836,
      y = 470.5 - p.getY(i);
    p.setZ(i, 90 * Math.exp(-(((x - 991) / 456) ** 2)) + Math.min(0, (y - 670) * 0.83) - Math.abs(x - 995) * 0.11);
  }
  const dash = new T.Mesh(fascia, new T.MeshBasicMaterial({ map: skin, transparent: true, alphaTest: 0.04 }));
  dash.position.set(836, 470.5, 0);
  scene.add(dash);
  const instrumentsDraw = instruments(dash),
    damageDraw = damage(dash);
  const wheel = new T.Group();
  scene.add(wheel);
  const wheelCenter = 995;
  wheel.position.set(wheelCenter, -214, 253);
  const light = new T.DirectionalLight(0xffecd5, 2.85);
  light.position.set(-1, 0.84, -0.16);
  scene.add(light, new T.HemisphereLight(0xddeaff, 0x655441, 1.7));
  const surface = document.createElement("canvas");
  surface.width = 1024;
  surface.height = 128;
  const c = surface.getContext("2d");
  c.fillStyle = "#26252a";
  c.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 42000; i++) {
    c.fillStyle = i % 2 ? "#7c726f55" : "#07090b88";
    c.fillRect(Math.random() * 1024, Math.random() * 128, Math.random() * 1.77, 0.93);
  }
  const leather = new T.CanvasTexture(surface);
  leather.wrapS = T.RepeatWrapping;
  leather.repeat.set(4, 1);
  leather.colorSpace = T.SRGBColorSpace;
  const rim = new T.Mesh(
    new T.TorusGeometry(536, 55, 24, 160),
    new T.MeshPhongMaterial({ map: leather, bumpMap: leather, bumpScale: 0.76, shininess: 19, specular: 0x474340 })
  );
  wheel.add(rim);
  const thread = new T.MeshBasicMaterial({ color: 0x86725d });
  const stitch = new T.BoxGeometry(6, 1.95, 2);
  const stitching = new T.InstancedMesh(stitch, thread, 252);
  const dummy = new T.Object3D();
  for (let i = 0; i < 252; i++) {
    const a = (2 * Math.PI * i) / 252;
    dummy.position.set(496 * Math.sin(a), 496 * Math.cos(a), 39);
    dummy.rotation.z = -a;
    dummy.updateMatrix();
    stitching.setMatrixAt(i, dummy.matrix);
  }
  wheel.add(stitching);
  const seam = new T.MeshBasicMaterial({ color: 0x171619 });
  for (const a of [-0.77, 0.77]) {
    const joint = new T.Mesh(new T.TorusGeometry(55.6, 2.1, 6, 28), seam);
    joint.position.set(536 * Math.sin(a), 536 * Math.cos(a), 0);
    joint.rotation.set(0, Math.PI / 2, -a, "ZXY");
    wheel.add(joint);
  }
  const marker = new T.Mesh(
    new T.TorusGeometry(536, 55.75, 24, 5, 0.037),
    new T.MeshPhongMaterial({ color: 0xd97b41 })
  );
  marker.rotation.z = Math.PI / 2 - 0.0185;
  wheel.add(marker);
  let scale, verticalScale;
  function resize(w, h, phone) {
    const portrait = w <= h,
      width = portrait ? w * 1.28 : Math.max(w + 16, h * 1.37),
      height = portrait ? w * 0.74 : h * 0.82;
    const inset = phone ? Math.max(82, Math.min(h * 0.16, 117)) : portrait ? Math.min(h * 0.14, 100) : 0;
    verticalScale = height / 941;
    document.documentElement.style.setProperty("--pedals", inset + "px");
    scale = width / 1672;
    camera.left = 836 - ((phone ? 0.46 : portrait ? 0.54 : 0.5) * w) / scale;
    camera.right = camera.left + w / scale;
    camera.bottom = ((1 - inset) * 941) / height;
    camera.top = camera.bottom + (h * 941) / height;
    camera.updateProjectionMatrix();
    return { wheelX: (wheelCenter - camera.left) * scale, inset };
  }
  const overlay = document.getElementById("cockpit");
  return {
    resize,
    draw(s, shadow, shake) {
      instrumentsDraw(s);
      damageDraw(s);
      const offset = -s.vx * 0.98 + shake * 3;
      const rise = shake * 5;
      dash.position.x = 836 + offset / scale;
      dash.position.y = 470.5 - rise;
      wheel.position.x = wheelCenter + (offset * 0.48) / scale;
      wheel.position.y = -214 - rise * 0.62;
      wheel.rotation.z = -s.wheel * 0.73;
      const dim = 1 - shadow * 0.66;
      dash.material.color.setScalar(dim);
      light.intensity = dim * 2.85;
      overlay.style.transform = "translate3d(calc(-50% + " + offset + "px)," + rise * verticalScale + "px,0)";
      renderer.autoClear = false;
      renderer.setScissorTest(false);
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.setScissorTest(true);
      renderer.autoClear = true;
    },
  };
}
