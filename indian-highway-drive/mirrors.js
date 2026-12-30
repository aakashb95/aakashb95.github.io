import * as T from "three";

// One wide rear camera feeds three mirror faces. The outer faces sample
// a wider field of view than the interior glass. Flip horizontally once.
export function mirrors(renderer, world, hills) {
  const rear = new T.PerspectiveCamera(40, 4, 0.18, 145);
  const target = new T.WebGLRenderTarget(1280, 320, { stencilBuffer: true });
  target.texture.colorSpace = T.SRGBColorSpace;
  const horizon = new T.Mesh(
    new T.PlaneGeometry(430, 122),
    new T.MeshBasicMaterial({ map: hills, fog: false, depthWrite: false })
  );
  horizon.rotation.y = Math.PI;
  horizon.position.set(0, 38, 118);
  horizon.renderOrder = -2;
  world.add(horizon);
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(0, 1, 1, 0, 0.1, 10);
  camera.position.z = 4;
  const mirrors = [];
  for (const side of [-1, 0, 1]) {
    const w = side ? 402 : 760,
      h = 224;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    if (side === -1) {
      c.translate(w, 0);
      c.scale(-1, 1);
    }
    const frame = new Path2D(),
      glass = new Path2D();
    if (side) {
      frame.moveTo(14, 165);
      frame.quadraticCurveTo(6, 54, 38, 29);
      frame.bezierCurveTo(90, -2, 318, 0, 375, 40);
      frame.quadraticCurveTo(409, 64, 388, 169);
      frame.bezierCurveTo(374, 218, 143, 219, 65, 195);
      frame.lineTo(0, 214);
      frame.lineTo(0, 166);
      glass.moveTo(35, 157);
      glass.quadraticCurveTo(26, 61, 51, 45);
      glass.bezierCurveTo(106, 15, 309, 18, 362, 54);
      glass.quadraticCurveTo(385, 72, 370, 155);
      glass.bezierCurveTo(356, 192, 57, 203, 35, 157);
    } else {
      frame.roundRect(4, 30, w - 8, 188, 48);
      glass.roundRect(20, 44, w - 40, 156, 34);
      c.fillStyle = "#18191a";
      c.fillRect(w / 2 - 23, 0, 46, 52);
    }
    const trim = c.createLinearGradient(0, 0, 0, h);
    for (const [t, color] of [
      [0, "#918e84"],
      [0.25, "#303133"],
      [0.6, "#181819"],
      [0.9, "#090a0b"],
      [1, "#464443"],
    ])
      trim.addColorStop(t, color);
    if (side) {
      c.fillStyle = "#181a1c";
      c.beginPath();
      c.moveTo(0, 165);
      c.lineTo(64, 159);
      c.quadraticCurveTo(128, 219, w, 173);
      c.lineTo(w, 222);
      c.quadraticCurveTo(155, 216, 0, 205);
      c.fill();
    }
    c.fillStyle = trim;
    c.fill(frame);
    c.lineWidth = 4;
    c.strokeStyle = "#121317";
    c.stroke(frame);
    c.save();
    c.clip(glass);
    c.clearRect(0, 0, w, h);
    const tint = c.createLinearGradient(0, 25, 0, h);
    tint.addColorStop(0, "#263640a8");
    tint.addColorStop(0.18, "#62869825");
    tint.addColorStop(0.6, "#526b771c");
    tint.addColorStop(1, "#07152377");
    c.fillStyle = tint;
    c.fillRect(0, 0, w, h);
    if (side) {
      const flank = c.createLinearGradient(30, 0, 91, 0);
      flank.addColorStop(0, "#1b2229");
      flank.addColorStop(0.75, "#858d93");
      flank.addColorStop(1, "#c0b6a4");
      c.fillStyle = flank;
      c.beginPath();
      c.moveTo(22, 20);
      c.quadraticCurveTo(77, 49, 83, 104);
      c.lineTo(54, 196);
      c.lineTo(0, 195);
      c.fill();
      c.fillStyle = "#283640";
      c.beginPath();
      c.moveTo(22, 30);
      c.lineTo(73, 103);
      c.lineTo(22, 119);
      c.fill();
    }
    c.restore();
    c.strokeStyle = "#09090a";
    c.stroke(glass);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const group = new T.Group();
    const housing = new T.Mesh(new T.PlaneGeometry(), new T.MeshBasicMaterial({ map, transparent: true }));
    housing.position.z = 0.02;
    const pane = new T.PlaneGeometry();
    // Only the glass aperture should show the reflection. Use the same
    // curved path as a mask, including the corner radii of the side glass.
    const maskCanvas = document.createElement("canvas");
    maskCanvas.width = w;
    maskCanvas.height = h;
    const mask = maskCanvas.getContext("2d");
    if (side === -1) {
      mask.translate(w, 0);
      mask.scale(-1, 1);
    }
    mask.fillStyle = "white";
    mask.fill(glass);
    const uv = pane.attributes.uv;
    pane.setAttribute("uv1", uv.clone());
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        0.5 - side * 0.233 - (uv.getX(i) - 0.5) * (side ? 0.381 : 0.373),
        0.455 + (uv.getY(i) - 0.5) * (side ? 0.91 : 0.451)
      );
    }
    const alphaMap = new T.CanvasTexture(maskCanvas);
    alphaMap.channel = 1;
    const view = new T.Mesh(pane, new T.MeshBasicMaterial({ map: target.texture, alphaMap, alphaTest: 0.45 }));
    group.add(view, housing);
    scene.add(group);
    mirrors.push({ group, side, aspect: w / h });
  }
  let last = -1,
    run;
  function resize(w, h) {
    camera.right = w;
    camera.top = h;
    camera.updateProjectionMatrix();
    for (const { group, side, aspect } of mirrors) {
      const width = side
        ? Math.min(w * (w < h ? 0.227 : 0.141), h * 0.275)
        : Math.min(w * (w < h ? 0.36 : 0.245), h * 0.465);
      group.scale.set(width, width / aspect, 1);
      group.position.set(
        side ? w * 0.5 + side * (w * 0.5 - width * 0.475) : w * (w < h ? 0.28 : 0.38),
        side
          ? w < h
            ? Math.min(h * 0.407, Math.min(h * 0.14, 100) + w * 0.383)
            : h * 0.392
          : h - (width / aspect) * 0.47,
        0
      );
    }
    last = -1;
  }
  return {
    resize,
    draw(s, driver) {
      if (document.body.dataset.mode !== "driving") return;
      if (run !== s || s.time - last >= 1 / 32 || last === -1) {
        last = s.time;
        run = s;
        rear.position.set(s.x, 1.43, 0.9);
        rear.rotation.set(0.043, Math.PI + driver.rotation.y, 0, "YXZ");
        renderer.setRenderTarget(target);
        renderer.render(world, rear);
        renderer.setRenderTarget(null);
      }
      renderer.autoClear = false;
      renderer.setScissorTest(false);
      renderer.clearDepth();
      renderer.render(scene, camera);
      renderer.autoClear = true;
      renderer.setScissorTest(true);
    },
  };
}
