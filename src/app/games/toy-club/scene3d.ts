import * as THREE from 'three';
import { MAP_THEMES, paintTable } from './art';
import { driftTier, PLAYER, positionAt, TABLE_HEIGHT as H, TABLE_WIDTH as W, WALL, type MapDef, type MapId, type Race, type Track } from './race';

// Chase-camera view of the tabletop. The 2D race model maps onto the ground
// plane as world (x, y) -> three (x, 0, y); a heading angle `a` becomes a
// rotation of -a about the Y axis so local +X is "forward" and local +Z is the
// positive lane side.

export type CameraMode = 'overview' | 'chase' | 'orbit';

const TEX_SCALE = 2.4;
const WALL_HEIGHT = 10;
const SPARKS = 90;
const turn = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));

type Prop =
  | { kind: 'mug'; x: number; z: number; r: number; h: number; color: string }
  | { kind: 'tape'; x: number; z: number; r: number; color: string }
  | { kind: 'pencil'; x: number; z: number; a: number; length: number; color: string }
  | { kind: 'box'; x: number; z: number; a: number; w: number; d: number; h: number; color: string; y?: number; top?: string }
  | { kind: 'brick'; x: number; z: number; a: number; studs: number; color: string }
  | { kind: 'sphere'; x: number; z: number; r: number; color: string; y?: number; stripes?: string[] }
  | { kind: 'glass'; x: number; z: number; r: number; h: number; color: string };

// 3D props stay clear of the road so they never block the camera.
const PROPS: Record<MapId, Prop[]> = {
  desk: [
    { kind: 'mug', x: 930, z: 58, r: 38, h: 46, color: '#597f82' },
    { kind: 'tape', x: 722, z: 285, r: 34, color: '#eeaa80' },
    { kind: 'tape', x: 757, z: 322, r: 20, color: '#c1b685' },
    { kind: 'pencil', x: 392, z: 326, a: 2.95, length: 110, color: '#edba50' },
    { kind: 'pencil', x: 375, z: 341, a: 3.0, length: 88, color: '#c9614a' },
    { kind: 'pencil', x: 722, z: 20, a: -0.08, length: 137, color: '#587d84' },
    { kind: 'box', x: 930, z: 522, a: 0.33, w: 112, d: 40, h: 16, color: '#dc947b', top: '#e8d9ba' }
  ],
  kitchen: [
    { kind: 'box', x: 680, z: 310, a: -0.12, w: 150, d: 88, h: 9, color: '#d9a066', top: '#e6b47a' },
    { kind: 'sphere', x: 650, z: 300, r: 17, color: '#f19a33', y: 9 },
    { kind: 'sphere', x: 700, z: 325, r: 14, color: '#f19a33', y: 9 },
    { kind: 'mug', x: 930, z: 58, r: 38, h: 46, color: '#c8574a' },
    { kind: 'glass', x: 42, z: 514, r: 30, h: 70, color: '#f7b84b' }
  ],
  playroom: [
    { kind: 'brick', x: 610, z: 300, a: 0.3, studs: 3, color: '#ef5a5a' },
    { kind: 'brick', x: 420, z: 330, a: -0.4, studs: 2, color: '#4f8de0' },
    { kind: 'brick', x: 950, z: 540, a: 0.2, studs: 3, color: '#f4c430' },
    { kind: 'brick', x: 40, z: 60, a: -0.2, studs: 2, color: '#53b36f' },
    { kind: 'sphere', x: 955, z: 62, r: 36, color: '#f8f3ea', stripes: ['#ef5a5a', '#f8f3ea', '#4f8de0', '#f8f3ea'] },
    { kind: 'pencil', x: 70, z: 540, a: -0.3, length: 90, color: '#ef7a85' },
    { kind: 'pencil', x: 92, z: 556, a: -0.25, length: 80, color: '#62b6a5' }
  ]
};

const lambert = (color: string, extra: THREE.MeshLambertMaterialParameters = {}) => new THREE.MeshLambertMaterial({ color, ...extra });

function canvasTexture(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d');
  if (c) paint(c);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function numberTexture(number: string) {
  return canvasTexture(64, 64, (c) => {
    c.fillStyle = '#fff1cb';
    c.beginPath();
    c.arc(32, 32, 30, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#243d44';
    c.font = '900 40px Arial, sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(number, 32, 35);
  });
}

type Car = { root: THREE.Group; lift: THREE.Group; shadow: THREE.Mesh; flame: THREE.Group; flameMaterial: THREE.MeshBasicMaterial };

function buildCar(color: string, number: string): Car {
  const root = new THREE.Group();
  const lift = new THREE.Group();
  root.add(lift);
  const paint = lambert(color);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z = 0) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    lift.add(mesh);
    return mesh;
  };
  add(new THREE.BoxGeometry(36, 8, 19), paint, -1, 8.5);
  add(new THREE.BoxGeometry(9, 5.5, 18), paint, 20, 7.2);
  add(new THREE.BoxGeometry(17, 7, 15), lambert('#24434d'), -3, 16);
  add(new THREE.BoxGeometry(14, 1.6, 14), paint, -4, 20.2);
  const plate = add(new THREE.PlaneGeometry(10, 10), new THREE.MeshBasicMaterial({ map: numberTexture(number), transparent: true }), -4, 21.1);
  plate.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  add(new THREE.BoxGeometry(1.2, 3, 14), new THREE.MeshBasicMaterial({ color: '#bde0d3' }), 5.6, 16.5);
  add(new THREE.BoxGeometry(3, 1.4, 21), lambert('#182e36'), -18, 16.5);
  for (const z of [-6, 6]) add(new THREE.BoxGeometry(2, 4, 2), lambert('#182e36'), -18, 13.5, z);
  for (const z of [-6, 6]) add(new THREE.BoxGeometry(1, 2.4, 4), new THREE.MeshBasicMaterial({ color: '#fcdf9c' }), 24.6, 8, z);
  const tyre = new THREE.CylinderGeometry(5.4, 5.4, 4.4, 14);
  const hub = new THREE.CylinderGeometry(2.4, 2.4, 4.8, 10);
  const tyreMaterial = lambert('#162831'),
    hubMaterial = lambert('#d8d2c0');
  for (const x of [-12, 13])
    for (const z of [-9.8, 9.8]) {
      add(tyre, tyreMaterial, x, 5.4, z).rotation.x = Math.PI / 2;
      add(hub, hubMaterial, x, 5.4, z).rotation.x = Math.PI / 2;
    }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.28, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.scale.set(24, 13, 1);
  shadow.position.y = 0.4;
  root.add(shadow);
  const flame = new THREE.Group();
  const flameMaterial = new THREE.MeshBasicMaterial({ color: '#ffb347', transparent: true, opacity: 0.85, depthWrite: false });
  for (const z of [-5, 5]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 18, 10), flameMaterial);
    cone.rotation.z = Math.PI / 2;
    cone.position.set(-28, 8, z);
    flame.add(cone);
  }
  flame.visible = false;
  lift.add(flame);
  return { root, lift, shadow, flame, flameMaterial };
}

function place(object: THREE.Object3D, track: Track, distance: number, lane: number, y = 0) {
  const p = positionAt(track, distance, lane);
  object.position.set(p.x, y, p.y);
  object.rotation.y = -p.angle;
  return object;
}

function propMesh(prop: Prop) {
  const group = new THREE.Group();
  group.position.set(prop.x, 0, prop.z);
  const add = (mesh: THREE.Mesh) => {
    group.add(mesh);
    return mesh;
  };
  if (prop.kind === 'mug') {
    add(new THREE.Mesh(new THREE.CylinderGeometry(prop.r, prop.r * 0.92, prop.h, 28), lambert(prop.color))).position.y = prop.h / 2;
    const coffee = add(new THREE.Mesh(new THREE.CircleGeometry(prop.r * 0.84, 28), lambert('#593d32')));
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.y = prop.h - 3;
    const handle = add(new THREE.Mesh(new THREE.TorusGeometry(prop.r * 0.38, 4, 8, 16), lambert(prop.color)));
    handle.position.set(-prop.r - 6, prop.h / 2, 0);
  } else if (prop.kind === 'tape') {
    const ring = add(new THREE.Mesh(new THREE.CylinderGeometry(prop.r, prop.r, 14, 28, 1, true), lambert(prop.color, { side: THREE.DoubleSide })));
    ring.position.y = 7;
    const inner = add(new THREE.Mesh(new THREE.CylinderGeometry(prop.r * 0.55, prop.r * 0.55, 14, 24, 1, true), lambert('#f0d7ac', { side: THREE.DoubleSide })));
    inner.position.y = 7;
    const top = add(new THREE.Mesh(new THREE.RingGeometry(prop.r * 0.55, prop.r, 28), lambert('#8d795e')));
    top.rotation.x = -Math.PI / 2;
    top.position.y = 14;
  } else if (prop.kind === 'pencil') {
    group.position.set(prop.x + (Math.cos(prop.a) * prop.length) / 2, 0, prop.z + (Math.sin(prop.a) * prop.length) / 2);
    group.rotation.y = -prop.a;
    const body = add(new THREE.Mesh(new THREE.CylinderGeometry(5, 5, prop.length, 6), lambert(prop.color)));
    body.rotation.z = Math.PI / 2;
    body.position.y = 5;
    const tip = add(new THREE.Mesh(new THREE.ConeGeometry(5, 16, 6), lambert('#e5b887')));
    tip.rotation.z = Math.PI / 2;
    tip.position.set(-prop.length / 2 - 8, 5, 0);
    const eraser = add(new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 10, 6), lambert('#eba897')));
    eraser.rotation.z = Math.PI / 2;
    eraser.position.set(prop.length / 2 + 5, 5, 0);
  } else if (prop.kind === 'box') {
    group.rotation.y = -prop.a;
    const base = prop.y ?? 0;
    add(new THREE.Mesh(new THREE.BoxGeometry(prop.w, prop.h, prop.d), lambert(prop.color))).position.y = base + prop.h / 2;
    if (prop.top) {
      const top = add(new THREE.Mesh(new THREE.PlaneGeometry(prop.w * 0.6, prop.d * 0.96), lambert(prop.top)));
      top.rotation.x = -Math.PI / 2;
      top.position.y = base + prop.h + 0.2;
    }
  } else if (prop.kind === 'brick') {
    group.rotation.y = -prop.a;
    const w = prop.studs * 16;
    add(new THREE.Mesh(new THREE.BoxGeometry(w, 18, 30), lambert(prop.color))).position.y = 9;
    const stud = new THREE.CylinderGeometry(5, 5, 4, 14);
    const material = lambert(prop.color);
    for (let i = 0; i < prop.studs; i++) for (const z of [-7, 7]) add(new THREE.Mesh(stud, material)).position.set(-w / 2 + 8 + i * 16, 20, z);
  } else if (prop.kind === 'sphere') {
    const map = prop.stripes
      ? canvasTexture(128, 64, (c) => {
          prop.stripes!.forEach((color, i) => {
            c.fillStyle = color;
            c.fillRect((i * 128) / prop.stripes!.length, 0, 128 / prop.stripes!.length, 64);
          });
        })
      : undefined;
    add(new THREE.Mesh(new THREE.SphereGeometry(prop.r, 24, 16), lambert(prop.color, map ? { map, color: '#ffffff' } : {}))).position.y = (prop.y ?? 0) + prop.r;
  } else {
    add(new THREE.Mesh(new THREE.CylinderGeometry(prop.r * 0.88, prop.r * 0.88, prop.h * 0.7, 24), lambert(prop.color))).position.y = prop.h * 0.35;
    add(new THREE.Mesh(new THREE.CylinderGeometry(prop.r, prop.r * 0.9, prop.h, 24, 1, true), new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true, opacity: 0.35, side: THREE.DoubleSide }))).position.y =
      prop.h / 2;
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.18, depthWrite: false }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(4, 0.3, 6);
  const size = prop.kind === 'box' ? Math.max(prop.w, prop.d) * 0.55 : prop.kind === 'pencil' ? prop.length * 0.5 : prop.kind === 'brick' ? prop.studs * 9 : prop.r * 1.1;
  shadow.scale.set(size, prop.kind === 'pencil' ? 8 : size * 0.8, 1);
  group.add(shadow);
  return group;
}

function wallGeometry(track: Track, side: number) {
  const samples = track.samples;
  const count = samples.length;
  // Drop the barrier on the inside of hairpins tighter than its own offset.
  const height: number[] = samples.map((s, i) => {
    const prev = samples[Math.max(0, i - 3)],
      next = samples[Math.min(count - 1, i + 3)];
    const curvature = turn(next.angle - prev.angle) / Math.max(1, next.distance - prev.distance);
    const inside = side * curvature > 0;
    return inside && 1 / Math.max(1e-5, Math.abs(curvature)) < WALL * 1.25 ? 0 : WALL_HEIGHT;
  });
  for (let pass = 0; pass < 4; pass++) for (let i = 1; i < count - 1; i++) height[i] = Math.min(height[i], (height[i - 1] + height[i] + height[i + 1]) / 3 + 0.01);
  const positions: number[] = [],
    uvs: number[] = [],
    index: number[] = [];
  samples.forEach((s, i) => {
    const x = s.x - Math.sin(s.angle) * side * WALL,
      z = s.y + Math.cos(s.angle) * side * WALL;
    positions.push(x, 0, z, x, height[i], z);
    uvs.push(s.distance / 36, 0, s.distance / 36, 1);
    if (i < count - 1) {
      const a = i * 2;
      index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function disposeTree(object: THREE.Object3D) {
  object.traverse((node) => {
    const mesh = node as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    materials.forEach((material) => {
      const map = (material as THREE.MeshBasicMaterial).map;
      map?.dispose();
      material.dispose();
    });
  });
}

export class ToyScene {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(60, 1, 2, 4000);
  private floor: THREE.Mesh;
  private trackGroup: THREE.Group | null = null;
  private track: Track | null = null;
  private batteries = new Map<number, THREE.Object3D>();
  private player: Car;
  private rivals: Car[];
  private sparks: THREE.Points;
  private sparkLife = new Float32Array(SPARKS);
  private sparkVelocity = new Float32Array(SPARKS * 3);
  private sparkCursor = 0;
  private mode: CameraMode = 'overview';
  private blend = 1;
  private camHeading = 0;
  private camLane = 0;
  private eye = new THREE.Vector3(W / 2, 600, H + 400);
  private focus = new THREE.Vector3(W / 2, 0, H / 2);
  private clock = 0;
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement, rivals: readonly { color: string; number: string }[]) {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(coarse ? 1.75 : 2, window.devicePixelRatio || 1));
    this.scene.add(new THREE.HemisphereLight('#fffaf0', '#8a7a66', 2.1));
    const sun = new THREE.DirectionalLight('#ffffff', 1.6);
    sun.position.set(-300, 700, -200);
    this.scene.add(sun);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(8000, 8000), lambert('#9c7253'));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(W / 2, -26, H / 2);
    this.scene.add(this.floor);
    this.player = buildCar(PLAYER.color, PLAYER.number);
    this.rivals = rivals.map((r) => buildCar(r.color, r.number));
    [this.player, ...this.rivals].forEach((car) => this.scene.add(car.root));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3).fill(-1000), 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(SPARKS * 3), 3));
    const dot = canvasTexture(32, 32, (c) => {
      const glow = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.45, '#ffffffcc');
      glow.addColorStop(1, '#ffffff00');
      c.fillStyle = glow;
      c.fillRect(0, 0, 32, 32);
    });
    this.sparks = new THREE.Points(geometry, new THREE.PointsMaterial({ size: 2.6, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.sparks.frustumCulled = false;
    this.scene.add(this.sparks);
  }

  setTrack(map: MapDef, track: Track, workshop: boolean, slot: number) {
    if (this.trackGroup) {
      this.scene.remove(this.trackGroup);
      disposeTree(this.trackGroup);
    }
    this.track = track;
    const theme = MAP_THEMES[map.id];
    // Room wall behind the table: lighter towards the ceiling.
    const previous = this.scene.background;
    if (previous instanceof THREE.Texture) previous.dispose();
    this.scene.background = canvasTexture(4, 256, (c) => {
      const wall = c.createLinearGradient(0, 0, 0, 256);
      wall.addColorStop(0, '#ffffff');
      wall.addColorStop(0.55, theme.sky);
      wall.addColorStop(1, theme.floor);
      c.fillStyle = wall;
      c.fillRect(0, 0, 4, 256);
    });
    this.scene.fog = new THREE.Fog(theme.sky, 900, 2600);
    (this.floor.material as THREE.MeshLambertMaterial).color.set(theme.floor);
    const group = new THREE.Group();
    const texture = canvasTexture(W * TEX_SCALE, H * TEX_SCALE, (c) => {
      c.scale(TEX_SCALE, TEX_SCALE);
      paintTable(c, map, track, workshop, slot);
    });
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: texture }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(W / 2, 0, H / 2);
    group.add(ground);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(W + 16, 24, H + 16), lambert(theme.tableEdge));
    slab.position.set(W / 2, -12.2, H / 2);
    group.add(slab);
    const stripes = canvasTexture(64, 8, (c) => {
      c.fillStyle = theme.kerb;
      c.fillRect(0, 0, 32, 8);
      c.fillStyle = '#fbf3e4';
      c.fillRect(32, 0, 32, 8);
    });
    stripes.wrapS = THREE.RepeatWrapping;
    for (const side of [-1, 1]) group.add(new THREE.Mesh(wallGeometry(track, side), lambert('#ffffff', { map: side === 1 ? stripes : stripes.clone(), side: THREE.DoubleSide })));
    // Start gantry.
    const gate = place(new THREE.Group(), track, 0, 0);
    const postMaterial = lambert('#263f42');
    for (const z of [-1, 1]) {
      // Tall enough that the over-the-roof camera always passes underneath.
      const post = new THREE.Mesh(new THREE.BoxGeometry(5, 84, 5), postMaterial);
      post.position.set(0, 42, z * (WALL + 6));
      gate.add(post);
    }
    const banner = new THREE.Mesh(
      new THREE.BoxGeometry(4, 12, (WALL + 8) * 2),
      lambert('#ffffff', {
        map: canvasTexture(256, 24, (c) => {
          for (let x = 0; x < 32; x++)
            for (let y = 0; y < 3; y++) {
              c.fillStyle = (x + y) % 2 ? '#fff1cb' : '#253e47';
              c.fillRect(x * 8, y * 8, 8, 8);
            }
        })
      })
    );
    banner.position.y = 78;
    gate.add(banner);
    group.add(gate);
    // Track parts that stand off the printed kit.
    for (const part of track.slots) {
      if (part.item === 'R') {
        const ramp = place(new THREE.Group(), track, part.distance - 12, part.lane);
        const slabMesh = new THREE.Mesh(new THREE.BoxGeometry(46, 2, 32), lambert('#e0b070'));
        slabMesh.rotation.z = 0.2;
        slabMesh.position.y = 4.6;
        ramp.add(slabMesh);
        group.add(ramp);
      } else if (part.item === 'B') {
        const eraser = place(new THREE.Group(), track, part.distance, part.lane);
        const body = new THREE.Mesh(new THREE.BoxGeometry(14, 12, 26), lambert('#e69e83'));
        body.position.y = 6;
        const sleeve = new THREE.Mesh(new THREE.BoxGeometry(14.4, 12.4, 14), lambert('#efdec0'));
        sleeve.position.y = 6;
        eraser.add(body, sleeve);
        group.add(eraser);
      }
    }
    for (const hazard of track.hazards) {
      if (hazard.kind !== 'block') continue;
      const brick = place(new THREE.Group(), track, hazard.distance, hazard.lane);
      const material = lambert('#ef5a5a');
      const body = new THREE.Mesh(new THREE.BoxGeometry(28, 16, 32), material);
      body.position.y = 8;
      brick.add(body);
      for (const x of [-7, 7]) for (const z of [-8, 8]) {
        const stud = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.5, 4, 12), material);
        stud.position.set(x, 18, z);
        brick.add(stud);
      }
      group.add(brick);
    }
    this.batteries.clear();
    const cellBody = new THREE.CylinderGeometry(4.6, 4.6, 13, 14),
      cellCap = new THREE.CylinderGeometry(4.7, 4.7, 3.5, 14),
      cellTip = new THREE.CylinderGeometry(1.8, 1.8, 2.4, 8);
    const cellMaterial = lambert('#46d49a', { emissive: '#1d6b4b' }),
      capMaterial = lambert('#e7fbf1'),
      tipMaterial = lambert('#c9d3cf');
    for (const cell of track.batteries) {
      const holder = place(new THREE.Group(), track, cell.distance, cell.lane);
      const spin = new THREE.Group();
      spin.position.y = 11;
      const body = new THREE.Mesh(cellBody, cellMaterial);
      const cap = new THREE.Mesh(cellCap, capMaterial);
      cap.position.y = 6.5;
      const tip = new THREE.Mesh(cellTip, tipMaterial);
      tip.position.y = 9;
      spin.add(body, cap, tip);
      spin.rotation.z = 0.35;
      holder.add(spin);
      group.add(holder);
      this.batteries.set(cell.id, spin);
    }
    PROPS[map.id].forEach((prop) => group.add(propMesh(prop)));
    this.trackGroup = group;
    this.scene.add(group);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  setMode(mode: CameraMode) {
    if (mode === this.mode) return;
    this.mode = mode;
    this.blend = 0;
  }

  /** True while the camera is still easing between modes. */
  get settling() {
    return this.blend < 1;
  }

  private emit(origin: THREE.Vector3, color: THREE.Color, spread: number) {
    const positions = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    const colors = this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute;
    const i = this.sparkCursor;
    this.sparkCursor = (i + 1) % SPARKS;
    positions.setXYZ(i, origin.x, origin.y, origin.z);
    colors.setXYZ(i, color.r, color.g, color.b);
    this.sparkVelocity[i * 3] = (Math.random() - 0.5) * spread;
    this.sparkVelocity[i * 3 + 1] = 30 + Math.random() * 40;
    this.sparkVelocity[i * 3 + 2] = (Math.random() - 0.5) * spread;
    this.sparkLife[i] = 0.35 + Math.random() * 0.2;
  }

  private poseCar(car: Car, distance: number, lane: number, yaw: number, lift: number) {
    if (!this.track) return;
    const p = positionAt(this.track, distance, lane);
    car.root.position.set(p.x, 0, p.y);
    car.root.rotation.y = -(p.angle + yaw);
    car.lift.position.y = lift;
    const shrink = 1 / (1 + lift * 0.04);
    car.shadow.scale.set(24 * shrink, 13 * shrink, 1);
  }

  update(race: Race, dt: number) {
    const track = this.track;
    if (!track) return;
    this.clock += dt;
    const live = race.phase === 'racing';
    const lift = race.jump > 0 ? Math.sin((Math.PI * race.jump) / 0.7) * 16 : 0;
    this.poseCar(this.player, race.distance, race.lane, race.yaw, lift);
    race.rivals.forEach((rv, i) => this.poseCar(this.rivals[i], rv.distance, rv.lane, rv.yaw, 0));
    const flame = this.player.flame;
    flame.visible = live && (race.nitroOn || race.boost > 0.05);
    if (flame.visible) {
      this.player.flameMaterial.color.set(race.nitroOn ? '#6cc4ff' : '#ffb347');
      flame.scale.set(0.8 + Math.random() * 0.5 + (race.nitroOn ? 0.4 : 0), 1, 1);
    }
    for (const [id, cell] of this.batteries) {
      cell.visible = !race.picked.has(id);
      cell.rotation.y = this.clock * 3 + id;
      cell.position.y = 11 + Math.sin(this.clock * 4 + id) * 2;
    }
    // Sparks: drift tiers, puddle spray.
    const tier = driftTier(race.drift);
    if (live && (race.drift > 0.1 || race.spin > 0)) {
      const color = new THREE.Color(race.spin > 0 ? '#f7c46c' : tier === 2 ? '#ff9a3c' : tier === 1 ? '#5fb7ff' : '#d8d2c0');
      for (const z of [-10, 10]) for (let n = 0; n < (tier ? 2 : 1); n++) this.emit(this.player.root.localToWorld(new THREE.Vector3(-14, 2, z)), color, tier ? 90 : 50);
    }
    const positions = this.sparks.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < SPARKS; i++) {
      if (this.sparkLife[i] <= 0) continue;
      this.sparkLife[i] -= dt;
      this.sparkVelocity[i * 3 + 1] -= 260 * dt;
      if (this.sparkLife[i] <= 0) positions.setXYZ(i, 0, -1000, 0);
      else positions.setXYZ(i, positions.getX(i) + this.sparkVelocity[i * 3] * dt, Math.max(0.5, positions.getY(i) + this.sparkVelocity[i * 3 + 1] * dt), positions.getZ(i) + this.sparkVelocity[i * 3 + 2] * dt);
    }
    positions.needsUpdate = true;
    (this.sparks.geometry.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true;
    this.moveCamera(race, dt);
  }

  private moveCamera(race: Race, dt: number) {
    const track = this.track!;
    const aspect = this.width / this.height;
    const portrait = aspect < 1;
    const eye = new THREE.Vector3(),
      focus = new THREE.Vector3();
    let fov = 60;
    if (this.mode === 'overview') {
      const tilt = 0.62;
      fov = 42;
      const t = Math.tan(THREE.MathUtils.degToRad(fov / 2));
      const distance = Math.max(330 / t, 560 / (t * aspect));
      focus.set(W / 2, 0, H / 2 + 10);
      eye.set(W / 2, Math.cos(tilt) * distance, H / 2 + 10 + Math.sin(tilt) * distance);
    } else if (this.mode === 'orbit') {
      const car = this.player.root.position;
      const angle = this.clock * 0.35;
      fov = 50;
      focus.set(car.x, 10, car.z);
      eye.set(car.x + Math.cos(angle) * 110, 58, car.z + Math.sin(angle) * 110);
    } else {
      // Chase: heading follows the track ahead, the camera trails the car's lane.
      const lookahead = positionAt(track, race.distance + 18);
      this.camHeading += turn(lookahead.angle - this.camHeading) * (this.blend === 0 ? 1 : 1 - Math.exp(-2.8 * dt));
      // Follow the lane loosely so steering moves the car, not the whole world.
      this.camLane += (race.lane * 0.6 - this.camLane) * (1 - Math.exp(-2.5 * dt));
      const base = positionAt(track, race.distance, this.camLane);
      const speedFactor = Math.min(1, race.speed / 260);
      // Over-the-roof chase: camera sits well above the car (roof ≈ 21) and
      // looks down the road at ~15° (portrait ~17°).
      const back = (portrait ? 70 : 64) + speedFactor * 6;
      const rise = portrait ? 54 : 48;
      const ahead = portrait ? 100 : 110;
      const dir = new THREE.Vector3(Math.cos(this.camHeading), 0, Math.sin(this.camHeading));
      eye.set(base.x - dir.x * back, rise, base.y - dir.z * back);
      focus.set(base.x + dir.x * ahead, 0, base.y + dir.z * ahead);
      fov = (portrait ? 64 : 58) + (race.nitroOn ? 5 : race.boost > 0.05 ? 3 : 0) + speedFactor * 2;
    }
    if (this.blend < 1) {
      this.blend = Math.min(1, this.blend + dt * 1.1);
      const k = this.blend >= 1 ? 1 : 1 - Math.exp(-6 * dt);
      this.eye.lerp(eye, k);
      this.focus.lerp(focus, k);
    } else {
      this.eye.copy(eye);
      this.focus.copy(focus);
    }
    this.camera.position.copy(this.eye);
    if (race.shake > 0) this.camera.position.add(new THREE.Vector3((Math.random() - 0.5) * race.shake * 4, (Math.random() - 0.5) * race.shake * 3, (Math.random() - 0.5) * race.shake * 4));
    this.camera.lookAt(this.focus);
    const nextFov = this.mode !== 'chase' && this.blend >= 1 ? fov : this.camera.fov + (fov - this.camera.fov) * (this.blend < 1 ? 1 - Math.exp(-6 * dt) : 1 - Math.exp(-2 * dt));
    if (Math.abs(nextFov - this.camera.fov) > 0.01) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }

  /** Snap the chase camera behind the car (new race or resume). */
  snapBehind(race: Race) {
    if (!this.track) return;
    this.camHeading = positionAt(this.track, race.distance + 18).angle;
    this.camLane = race.lane;
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  /** Screen position (CSS px) of a ground point, for workshop hit-testing. */
  project(x: number, z: number, y = 0) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height };
  }

  dispose() {
    if (this.trackGroup) disposeTree(this.trackGroup);
    [this.player, ...this.rivals].forEach((car) => disposeTree(car.root));
    disposeTree(this.floor);
    this.sparks.geometry.dispose();
    (this.sparks.material as THREE.PointsMaterial).map?.dispose();
    (this.sparks.material as THREE.Material).dispose();
    if (this.scene.background instanceof THREE.Texture) this.scene.background.dispose();
    this.renderer.dispose();
  }
}
