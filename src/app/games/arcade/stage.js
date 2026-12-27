import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { clamp, tau, circle, path, text } from './base.js';
// A small instanced mesh pool shared by the three scenes. Coordinates are X, ground Z, height Y.
export function stage(E, canvas) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(35, 1, 0.05, 600);
  const hemi = new T.HemisphereLight(0xfffafa, 0xcac7ff, 1.95);
  const sun = new T.DirectionalLight(0xfff1dc, 2.16);
  sun.position.set(-6, 11, 4);
  scene.add(hemi, sun);
  const lit = new T.MeshLambertMaterial({ flatShading: true }),
    flat = new T.MeshBasicMaterial();
  const batches = [],
    cache = new Map(),
    mat = new T.Matrix4(),
    o = new T.Object3D(),
    vec = new T.Vector3();
  function ink(color) {
    if (!cache.has(color)) cache.set(color, new T.Color(color));
    return cache.get(color);
  }
  function batch(geo, material, cap) {
    const mesh = new T.InstancedMesh(geo, material, cap);
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(mesh);
    batches.push(mesh);
    return (x, z, y, w, d, h, color, rot = 0, rx = 0, rz = 0) => {
      if (mesh.count >= cap) return;
      if (rot || rx || rz) {
        o.position.set(x, y, z);
        o.rotation.set(rx, rot, rz, 'YXZ');
        o.scale.set(w, h, d);
        o.updateMatrix();
        mat.copy(o.matrix);
      } else mat.set(w, 0, 0, x, 0, h, 0, y, 0, 0, d, z, 0, 0, 0, 1);
      mesh.setColorAt(mesh.count, ink(color));
      mesh.setMatrixAt(mesh.count++, mat);
    };
  }
  const box = batch(new T.BoxGeometry(), lit, 20500),
    round = batch(new RoundedBoxGeometry(1, 1, 1, 1, 0.18), lit, 1100);
  const gem = batch(new T.DodecahedronGeometry(0.5), lit, 1700),
    cylinder = batch(new T.CylinderGeometry(0.5, 0.5, 1, 24), lit, 800);
  const bright = batch(new T.BoxGeometry(), flat, 2300),
    disc = batch(new T.CylinderGeometry(0.5, 0.5, 1, 64), flat, 120);
  const ring = batch(new T.TorusGeometry(0.5, 0.032, 8, 60).rotateX(Math.PI / 2), flat, 130);
  const cone = batch(new T.ConeGeometry(0.5, 1, 8), lit, 420);
  function texture(size, paint) {
    let a = document.createElement('canvas');
    a.width = a.height = size;
    paint(a.getContext('2d'), size);
    let m = new T.CanvasTexture(a);
    m.colorSpace = T.SRGBColorSpace;
    return m;
  }
  const shade = texture(96, (c, n) => {
    let g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, '#26325785');
    g.addColorStop(0.6, '#27375547');
    g.addColorStop(1, '#27385c00');
    c.fillStyle = g;
    c.fillRect(0, 0, n, n);
  });
  const shadowMap = batch(
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
    4000
  );
  const shadow = (x, z, w, d = w, y = 0.04) => shadowMap(x + 0.08 * w, z - 0.1 * d, y, w, d, 1, '#ffffff');
  let W, H, aspect, radius, theta, tilt, cx, cz, dpr;
  function begin(x, z, span, yaw, angle, color, fov = 35) {
    let { w, h } = E;
    if (!w || !h) return;
    const pixel = Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(2250000 / (w * h)));
    if (W !== w || H !== h || dpr !== pixel) {
      W = w;
      H = h;
      dpr = pixel;
      gl.setPixelRatio(pixel);
      gl.setSize(w, h, false);
    }
    for (let a of batches) a.count = 0;
    aspect = w / h;
    cx = x;
    cz = z;
    theta = yaw;
    tilt = angle;
    radius = (span * 0.5) / Math.tan((fov * Math.PI) / 360);
    camera.aspect = aspect;
    camera.fov = fov;
    camera.near = radius * 0.055;
    camera.far = radius * 4 + 140;
    camera.updateProjectionMatrix();
    camera.position.set(
      x + radius * Math.cos(angle) * Math.sin(yaw),
      radius * Math.sin(angle),
      z + radius * Math.cos(angle) * Math.cos(yaw)
    );
    camera.lookAt(x, 0, z);
    camera.updateMatrixWorld();
    scene.background = ink(color);
  }
  function show() {
    for (let a of batches) {
      a.visible = !!a.count;
      if (!a.count) continue;
      for (let attr of [a.instanceMatrix, a.instanceColor]) {
        attr.clearUpdateRanges();
        attr.addUpdateRange(0, a.count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    gl.render(scene, camera);
  }
  function project(x, z, y = 0) {
    vec.set(x, y, z).project(camera);
    return { x: ((vec.x + 1) * W) / 2, y: ((1 - vec.y) * H) / 2, depth: vec.z };
  }
  function visible(x, z, pad = 120) {
    vec.set(x, 0, z).project(camera);
    return vec.z < 1 && Math.abs(vec.x) < 1 + (pad * 2) / W && Math.abs(vec.y) < 1 + (pad * 2) / H;
  }
  function dispose() {
    for (let a of batches) {
      a.geometry.dispose();
      a.material.map?.dispose();
      a.material.dispose();
      a.dispose();
    }
    gl.dispose();
  }
  return {
    box,
    round,
    gem,
    cylinder,
    cone,
    bright,
    disc,
    ring,
    batch,
    texture,
    shadow,
    project,
    visible,
    show,
    begin,
    dispose
  };
}
export function label(c, s, x, y, accent = '#ff733b') {
  c.save();
  c.font = '600 13px "Microsoft YaHei",sans-serif';
  let a = c.measureText(s).width / 2 + 11;
  c.fillStyle = '#16203be6';
  c.beginPath();
  c.roundRect(x - a, y - 12, a * 2, 24, 12);
  c.fill();
  text(c, s, x, y, 13);
  path(
    c,
    [
      [x - 5, y + 14],
      [x + 5, y + 14],
      [x, y + 20]
    ],
    accent
  );
  c.restore();
}
export { pop } from './base.js';
export function bubbles(E) {
  const particles = [];
  function burst(x, y, col, n = 12, speed = 95) {
    for (let i = 0; i < n; i++) {
      let a = (tau * i) / n,
        v = speed * (0.4 + Math.random());
      particles.push({
        x,
        y,
        col,
        dx: Math.cos(a) * v,
        dy: Math.sin(a) * v - 35,
        life: 0.45 + Math.random() * 0.2,
        spin: a
      });
    }
  }
  function draw() {
    const c = E.c,
      dt = E.mode === 'run' ? E.dt : 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      let a = particles[i];
      a.life -= dt;
      if (a.life < 0) {
        particles.splice(i, 1);
        continue;
      }
      a.x += dt * a.dx;
      a.y += dt * a.dy;
      a.dy += 300 * dt;
      c.save();
      c.translate(a.x, a.y);
      c.rotate(a.spin + a.life * 7);
      c.fillStyle = i % 3 ? a.col : '#fffadc';
      c.globalAlpha = clamp(4 * a.life, 0, 1);
      c.fillRect(-2, -3, 4, 7);
      c.restore();
    }
  }
  return { burst, draw };
}
export function tree(v, x, z, r, style = 0, base = 0) {
  const { box, gem, cone, shadow } = v;
  shadow(x, z, r * 3.4, r * 2.45, base + 0.035);
  box(x, z, base + 0.81 * r, 0.38 * r, 0.4 * r, 1.6 * r, '#975c43');
  if (style === 2) {
    cone(x, z, base + 1.6 * r, r * 2.2, r * 2.2, 2 * r, '#278579');
    cone(x, z, base + 2.3 * r, r * 1.7, r * 1.7, 1.9 * r, '#eefbff');
  } else {
    gem(x, z, base + 1.98 * r, r * 1.92, r * 1.96, r * 2.44, style ? '#ff9d48' : '#4cc270', 0.4);
    gem(x - 0.27 * r, z + 0.1 * r, base + 2.56 * r, r * 1.55, r * 1.53, r * 1.55, style ? '#ffca58' : '#82d954');
  }
}
export function vehicle(v, x, z, r, col, a = 0, h = 0, truck = false) {
  const { box, round, bright, shadow } = v,
    cs = Math.cos(a),
    sn = Math.sin(a);
  const b = (u, y, w, l, f, d, color, kind = box) =>
    kind(x + r * (u * cs + w * sn), z + r * (w * cs - u * sn), h + y * r, l * r, d * r, f * r, color, a);
  if (h > -0.04) shadow(x, z, (1.86 + Math.abs(cs) * 1.47) * r, (1.86 + Math.abs(sn) * 1.47) * r, Math.max(0, h) + 0.035);
  b(0, 0.37, 0, 1.85, 0.45, 0.93, col, round);
  b(truck ? 0.44 : 0, 0.69, 0, truck ? 0.64 : 1.1, 0.43, 0.8, '#234264');
  b(truck ? 0.44 : 0, 0.91, 0, truck ? 0.69 : 1.07, 0.1, 0.86, col);
  if (truck) b(-0.43, 0.88, 0, 1, 0.82, 0.95, '#fff5da');
  for (let i of [-1, 1]) {
    for (let j of [-1, 1]) b(i * 0.54, 0.21, j * 0.454, 0.36, 0.38, 0.14, '#243151');
    b(0.93, 0.4, i * 0.284, 0.035, 0.125, 0.22, '#fff4ae', bright);
    b(-0.93, 0.4, i * 0.284, 0.035, 0.13, 0.22, '#ff3834', bright);
  }
}
export function coin(v, x, z, y, r, t) {
  v.cylinder(x, z, y, 2 * r, 2 * r, 0.39 * r, '#ffc329', t, Math.PI / 2);
  v.ring(x, z, y, r * 1.55, r * 1.55, r, '#fff399', t, Math.PI / 2);
  v.bright(x, z, y, 0.29 * r, 0.44 * r, r, '#fff9b3', t);
}
