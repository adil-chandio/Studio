// The town of Kestrel Green and the hill above it. Units are metres, y is up; the square is at the origin and
// the camera mostly looks towards -z (the hill and the tower).
//
// Places: the square (cobbles, house fronts, a lamp post, a cart), the kite maker's work table by her door,
// the wind tower with its bell, the hill gate, and the old man's summit with forty years of kites on it.
// Everything is built once in buildWorld() and the handles the film animates are returned.
import * as THREE from 'three';
import { boxUVs, canvasTexture, paint, planeUVs } from '../../engine/paint';
import { rng } from '../../engine/util';

const R = rng(77);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- the spots the shots aim at
export const MAKER_MARK = V(4.05, 0, -3.15); // where the kite maker stands, by her table
export const TABLE = V(5.6, 0.86, -4.4); // the work table's top (nine kites lie on it)
export const LAMP = V(-1.2, 0, 1.6); // the lamp post's foot
export const TOWER = V(-7.5, 0, -13.5); // the wind tower's foot
export const BELL = V(-7.5, 12.4, -13.5); // the bell in its belfry
export const GATE = V(9.0, 0, -20.0); // the hill gate
export const SUMMIT = V(14.5, 8.6, -33.0); // the old man's seat: the top of the hill
export const BENCH = V(14.5, 9.1, -34.2);
export const SQUARE = V(0, 0, 0);
/** Towards the sun: morning, front right, so the house fronts are lit and the shadows fall back left. */
export const SUN_DIR = V(0.45, 0.72, 0.52).normalize();
/** Towards the moon: behind the town and to the right of the hill, so the fronts sit in blue shade. */
export const MOON_DIR = V(0.42, 0.5, -0.76).normalize();
/** Where the moon's disc hangs: over the hill's shoulder, on the bearing the night wides look along. */
export const MOON_SKY = V(-0.30, 0.30, -0.90).normalize();

function mesh(g: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x = 0, y = 0, z = 0, shadow = true) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = true;
  parent.add(o);
  return o;
}
function box(w: number, h: number, d: number, m: THREE.Material | THREE.Material[], parent: THREE.Object3D, x: number, y: number, z: number) {
  const g = new THREE.BoxGeometry(w, h, d);
  boxUVs(g, w, h, d, R);
  return mesh(g, m, parent, x, y, z);
}

// ---------------------------------------------------------------- a kite: the film's one prop, and its subject
/** A paper kite drawn on a canvas: a diamond with a spar, two ribbon tails and (optionally) a name written on it.
 *  A billboard, like the cast, so it always faces the lens the way a flat object in this style should. */
export class Kite {
  readonly group = new THREE.Group();
  readonly sail: THREE.Mesh;
  private readonly sky: THREE.Mesh; // the reverse side, so a kite seen from behind still reads as paper
  constructor(color = '#d8452f', name = '') {
    const tex = Kite.texture(color, name);
    const g = new THREE.PlaneGeometry(1, 1.18);
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, side: THREE.FrontSide, alphaTest: 0.35 });
    const m2 = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, side: THREE.BackSide, alphaTest: 0.35 });
    this.sail = new THREE.Mesh(g, m);
    this.sky = new THREE.Mesh(g, m2);
    this.group.add(this.sail, this.sky);
    this.group.traverse((o) => {
      (o as THREE.Mesh).castShadow = false;
    });
  }
  private static cache = new Map<string, THREE.Texture>();
  static texture(color: string, name: string) {
    const key = `${color}|${name}`;
    const hit = Kite.cache.get(key);
    if (hit) return hit;
    const tex = canvasTexture(256, 302, (c) => {
      c.clearRect(0, 0, 256, 302);
      // the diamond
      c.beginPath();
      c.moveTo(128, 6);
      c.lineTo(250, 120);
      c.lineTo(128, 296);
      c.lineTo(6, 120);
      c.closePath();
      c.fillStyle = color;
      c.fill();
      // a lighter panel and the ink edge
      c.globalAlpha = 0.22;
      c.fillStyle = '#ffffff';
      c.beginPath();
      c.moveTo(128, 6);
      c.lineTo(250, 120);
      c.lineTo(128, 120);
      c.closePath();
      c.fill();
      c.globalAlpha = 1;
      c.strokeStyle = '#20161c';
      c.lineWidth = 9;
      c.stroke();
      // the spars
      c.strokeStyle = '#e8cfa0';
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(128, 10);
      c.lineTo(128, 292);
      c.moveTo(10, 120);
      c.lineTo(246, 120);
      c.stroke();
      if (name) {
        c.save();
        c.translate(128, 196);
        c.rotate(-0.04);
        c.fillStyle = '#2b1a18';
        c.font = '900 44px Inter';
        c.textAlign = 'center';
        c.fillText(name, 0, 0);
        c.restore();
      }
      // the tails, wavy ribbons off the bottom point
      c.strokeStyle = color;
      for (const s of [-1, 1]) {
        c.lineWidth = 8;
        c.beginPath();
        c.moveTo(128 + s * 8, 292);
        for (let i = 1; i <= 6; i++) {
          const y = 292 + i * 0.1; // off the paper; the mesh clips it (see geometry size)
          const x = 128 + s * (8 + Math.sin(i * 1.4) * 14);
          c.lineTo(x, y);
        }
        c.stroke();
      }
    });
    Kite.cache.set(key, tex);
    return tex;
  }
  /** Put it in the air: p is the kite's centre, cam makes it face the lens, roll/tilt give it a life of its own. */
  place(p: THREE.Vector3, cam: THREE.Camera, o: { scale?: number; roll?: number; pitch?: number; yaw?: number } = {}) {
    const s = o.scale ?? 1;
    this.group.position.copy(p);
    this.group.scale.setScalar(s);
    this.group.quaternion.copy(cam.quaternion);
    this.group.rotateY(o.yaw ?? 0);
    this.group.rotateX(o.pitch ?? 0);
    this.group.rotateZ(o.roll ?? 0);
    this.group.visible = true;
    return this;
  }
  hide() {
    this.group.visible = false;
    return this;
  }
}

/** The nine kites of the film, plus the tenth (the one that comes back with a name on it). */
export const KITE_COLOURS = ['#d8452f', '#e08a2a', '#c9a227', '#3f8a6a', '#2f6f9a', '#7a4a9a', '#c2456a', '#4a8a3a', '#d0622a'];

// ---------------------------------------------------------------- the world
export interface World {
  lampLight: THREE.PointLight;
  lampGlass: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial[];
  /** the bell: swings on its yoke (z rotation), and its plate (the town's name board) can be turned over */
  bell: THREE.Group;
  /** the kite maker's table: nine kites laid flat, and the brush */
  tableKites: THREE.Mesh[];
  /** the old man's summit: forty years of kites leaning on each other */
  pile: THREE.Group;
  /** the red string that runs from her hand up to the hill: it is scaled along its length per shot */
  strings: THREE.Mesh[];
  /** the closing two kites */
  skyKites: Kite[];
}

export const HOUSES: { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }[] = [];
function house(parent: THREE.Object3D, x: number, z: number, w: number, d: number, h: number, rise: number, walls: string, roof: string, seed: number, side: number) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  parent.add(g);
  HOUSES.push({ x0: x - w / 2, x1: x + w / 2, z0: z - d, z1: z, y0: 0, y1: h + rise });
  const plaster = paint('plaster', { base: walls, seed, grime: 0.32 });
  const plaster2 = paint('plaster', { base: walls, seed: seed + 1, grime: 0.42 });
  const tiles = paint('tiles', { base: roof, seed: seed + 2, grime: 0, rotate: true });
  const brick = paint('brick', { base: '#8e4a3c', seed: seed + 3, grime: 0.25 });
  const wood = paint('wood', { base: '#5a3a26', seed: seed + 4, grime: 0 });
  const stone = paint('stone', { base: '#b0a89a', seed: seed + 5, grime: 0.3 });
  box(w, h, d, plaster, g, 0, h / 2, -d / 2);
  box(w + 0.1, 0.5, d + 0.1, brick, g, 0, 0.25, -d / 2);
  // the gables, one per side, and the two roof slabs
  const tri = new THREE.Shape();
  tri.moveTo(0, h);
  tri.lineTo(d, h);
  tri.lineTo(d / 2, h + rise);
  tri.closePath();
  for (const sx of [-1, 1]) {
    const eg = new THREE.ExtrudeGeometry(tri, { depth: 0.3, bevelEnabled: false });
    eg.rotateY(Math.PI / 2);
    mesh(eg, plaster2, g, sx > 0 ? w / 2 - 0.3 : -w / 2, 0, 0);
  }
  const over = 0.35;
  const slope = Math.atan2(rise, d / 2);
  const run = (d / 2 + over) / Math.cos(slope);
  for (const s of [1, -1]) {
    const slab = box(w + 0.7, 0.14, run, tiles, g, 0, h + rise / 2 - (over * Math.tan(slope)) / 2 + 0.08, -d / 2 + (s * (d / 2 + over)) / 2);
    slab.rotation.x = s * slope;
  }
  box(w + 0.75, 0.18, 0.24, new THREE.MeshStandardMaterial({ color: '#4a2e26', roughness: 0.8 }), g, 0, h + rise + 0.08, -d / 2);
  box(0.6, 1.4, 0.6, brick, g, side * (w / 3), h + rise - 0.2, -d / 2 - 0.8);
  // a door and a window on the front (+z) face
  box(1.3, 2.3, 0.12, stone, g, side * (w / 2 - 1.3), 1.15, 0.02);
  box(1.0, 2.05, 0.1, wood, g, side * (w / 2 - 1.3), 1.02, 0.07);
  const frame = new THREE.MeshStandardMaterial({ color: '#2f4f62', roughness: 0.6 });
  for (const [wx, wy, ww, wh] of [[-side * (w / 2 - 1.6), 1.9, 1.0, 1.0]] as number[][]) {
    box(ww + 0.16, wh + 0.16, 0.1, frame, g, wx, wy, 0.03);
    const glass = box(ww, wh, 0.06, new THREE.MeshStandardMaterial({ color: '#8fa7b4', roughness: 0.2, metalness: 0.1 }), g, wx, wy, 0.05);
    glass.castShadow = false;
  }
  return { g, wood, stone };
}

export function buildWorld(scene: THREE.Scene): World {
  const root = new THREE.Group();
  scene.add(root);

  // ---------------- the ground: grass to the hills, a cobbled square and the lane that climbs to the gate
  const grassG = new THREE.PlaneGeometry(320, 320);
  planeUVs(grassG, 320, 320);
  grassG.rotateX(-Math.PI / 2);
  mesh(grassG, paint('grass', { seed: 3, grime: 0, tint: '#9ab48e' }), root, 0, -0.02, 0, false);
  const sq = new THREE.Shape();
  sq.moveTo(-16, 10);
  for (const [x, z] of [[16, 10], [16, -16], [12, -22], [6, -26], [-6, -26], [-12, -18], [-16, -12]] as [number, number][]) sq.lineTo(x, z);
  const sqG = new THREE.ShapeGeometry(sq);
  sqG.rotateX(-Math.PI / 2);
  mesh(sqG, paint('cobbles', { seed: 5, grime: 0, bump: 1.1 }), root, 0, 0.012, 0, false);
  // the path up the hill, from the gate to the summit: painted slabs, laid as a strip of quads
  const pathM = paint('slabs', { seed: 12, grime: 0.45, tint: '#8a8070' });
  for (let i = 0; i < 26; i++) {
    const k = i / 25;
    const p = V(GATE.x, 0, GATE.z).lerp(V(SUMMIT.x, 0, SUMMIT.z), k);
    const y = hillHeight(p.x, p.z) + 0.03;
    const s = mesh(new THREE.PlaneGeometry(1.7, 1.25), pathM, root, p.x, y, p.z, false);
    s.rotation.x = -Math.PI / 2;
    s.rotation.z = Math.atan2(GATE.x - SUMMIT.x, GATE.z - SUMMIT.z);
  }

  // ---------------- the hill: a mound west-north of the square, its summit where the old man sits
  const hillM = paint('grass', { seed: 21, grime: 0.1, tint: '#8aa07c' });
  const rockM = paint('stone', { base: '#8d8478', seed: 22, grime: 0.35 });
  const hill = new THREE.Group();
  root.add(hill);
  // one mound (a hemisphere scaled), so its slope has no terraces; the summit's flat top sits in it
  const mound = mesh(new THREE.SphereGeometry(1, 44, 22, 0, Math.PI * 2, 0, Math.PI / 2), hillM, hill, SUMMIT.x, -0.6, SUMMIT.z);
  mound.scale.set(18.5, SUMMIT.y + 0.55, 17.0);
  mesh(new THREE.CylinderGeometry(4.6, 5.6, 0.9, 28), hillM, hill, SUMMIT.x, SUMMIT.y - 0.42, SUMMIT.z, false);

  // ---------------- the gate: a stone arch and a wall at the foot of the hill
  const gateM = paint('stone', { base: '#a8a094', seed: 31, grime: 0.4 });
  for (const s of [-1, 1]) box(1.1, 4.2, 1.1, gateM, root, GATE.x + s * 1.9, 2.1, GATE.z);
  box(5.4, 0.75, 1.2, gateM, root, GATE.x, 4.5, GATE.z);
  box(9.0, 1.5, 0.6, gateM, root, GATE.x - 5.4, 0.75, GATE.z); // a low wall running off to the left
  // a name board over the arch
  const board = canvasTexture(256, 64, (c) => {
    c.fillStyle = '#3a2a24';
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#e8dcc0';
    c.font = '900 30px Inter';
    c.textAlign = 'center';
    c.fillText('KESTREL GREEN', 128, 42);
  });
  const bm = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.48), new THREE.MeshStandardMaterial({ map: board, roughness: 0.85 }));
  bm.position.set(GATE.x, 5.5, GATE.z + 0.62);
  root.add(bm);

  // ---------------- the wind tower: a stone shaft, a belfry, and the bell that calls the season
  const tower = new THREE.Group();
  tower.position.copy(TOWER);
  root.add(tower);
  const twM = paint('stone', { base: '#b8b0a2', seed: 41, grime: 0.45 });
  box(3.0, 11.4, 3.0, twM, tower, 0, 5.7, 0);
  // buttress courses so the shaft reads as built, not extruded
  for (let i = 0; i < 9; i++) box(3.16, 0.16, 3.16, twM, tower, 0, 1.1 + i * 1.22, 0);
  const belfry = new THREE.Group();
  belfry.position.set(0, 12.0, 0);
  tower.add(belfry);
  for (const [dx, dz] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]] as [number, number][]) {
    box(0.42, 3.0, 0.42, twM, belfry, dx, 1.5, dz);
  }
  box(3.4, 0.34, 3.4, twM, belfry, 0, 3.05, 0);
  // the spire
  const spire = mesh(new THREE.ConeGeometry(2.05, 3.2, 4), paint('tiles', { base: '#7a4038', seed: 44, grime: 0 }), belfry, 0, 4.8, 0);
  spire.rotation.y = Math.PI / 4;
  // the bell: swings on its yoke (the film turns this group's z)
  const bellGroup = new THREE.Group();
  bellGroup.position.set(0, 2.9, 0);
  belfry.add(bellGroup);
  box(1.5, 0.16, 0.16, paint('wood', { base: '#4a3020', seed: 45 }), bellGroup, 0, 0.1, 0);
  const bronze = new THREE.MeshStandardMaterial({ color: '#c08a3a', roughness: 0.38, metalness: 0.75 });
  const bellM = new THREE.Group();
  bellGroup.add(bellM);
  mesh(new THREE.CylinderGeometry(0.16, 0.62, 1.0, 20), bronze, bellM, 0, -0.55, 0);
  mesh(new THREE.TorusGeometry(0.58, 0.07, 8, 20), bronze, bellM, 0, -1.02, 0).rotation.x = Math.PI / 2;
  mesh(new THREE.SphereGeometry(0.14, 12, 8), bronze, bellM, 0, -1.16, 0);
  mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 8), bronze, bellM, 0, -0.05, 0);
  // the tower's name plate (the town's roll of names: the film has the town take one off it)
  const plate = canvasTexture(192, 256, (c) => {
    c.fillStyle = '#8a6a3a';
    c.fillRect(0, 0, 192, 256);
    c.fillStyle = '#e8dcc0';
    c.font = '900 26px Inter';
    c.textAlign = 'center';
    ['OREN', 'MIRA', 'TAL', 'JUNO', 'KES', 'AVI', 'SOL'].forEach((n, i) => c.fillText(n, 96, 52 + i * 30));
    c.strokeStyle = '#5a4020';
    c.lineWidth = 8;
    c.strokeRect(4, 4, 184, 248);
  });
  const plateM = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), new THREE.MeshStandardMaterial({ map: plate, roughness: 0.8 }));
  plateM.position.set(0, 2.1, 1.52);
  tower.add(plateM);

  // ---------------- the square's house fronts: a row facing the camera, three behind the table
  house(root, -8.5, -8.5, 7.5, 5.2, 4.2, 2.0, '#e6d2ae', '#8a4a3a', 51, 1);
  house(root, 0.5, -9.6, 7.4, 5.4, 3.3, 1.25, '#dcc8a0', '#7c4234', 61, -1);
  house(root, 9.5, -8.2, 7.0, 5.0, 4.0, 1.9, '#e8d8bc', '#93513c', 71, 1);
  house(root, 15.0, 1.5, 6.0, 8.0, 4.4, 1.8, '#d8c2a2', '#84463a', 81, -1); // the east side, in profile
  house(root, -15.2, 0.5, 6.0, 8.0, 4.6, 2.0, '#e2cca8', '#7e4436', 91, 1);

  // ---------------- the kite maker's table, outside her door: nine kites laid out, a brush, a pot of ink
  const woodM = paint('wood', { base: '#7a5636', seed: 101, grime: 0 });
  const table = new THREE.Group();
  table.position.set(TABLE.x, 0, TABLE.z);
  root.add(table);
  box(3.1, 0.12, 1.5, woodM, table, 0, 0.86, 0);
  for (const [dx, dz] of [[-1.4, -0.6], [1.4, -0.6], [-1.4, 0.6], [1.4, 0.6]] as [number, number][]) box(0.12, 0.86, 0.12, woodM, table, dx, 0.43, dz);
  const tableKites: THREE.Mesh[] = [];
  for (let i = 0; i < 9; i++) {
    const k = mesh(new THREE.PlaneGeometry(0.72, 0.85), new THREE.MeshStandardMaterial({ map: Kite.texture(KITE_COLOURS[i], ''), transparent: true, alphaTest: 0.35, roughness: 0.9, side: THREE.DoubleSide }), table, -1.28 + (i % 3) * 0.42, 0.93 + Math.floor(i / 3) * 0.012, -0.4 + Math.floor(i / 3) * 0.46, false);
    k.rotation.x = -Math.PI / 2 + 1.15; // leaning up on the table, so the lens sees the kite and not its edge
    k.rotation.y = (i % 3 - 1) * 0.22;
    k.rotation.z = (i % 2 ? 1 : -1) * 0.1;
    tableKites.push(k);
  }
  const brush = new THREE.Group();
  table.add(brush);
  brush.position.set(0.9, 0.95, 0.35);
  mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.34, 8), paint('wood', { base: '#c8a06a', seed: 102 }), brush, 0, 0, 0).rotation.z = Math.PI / 2.3;
  mesh(new THREE.ConeGeometry(0.035, 0.1, 8), new THREE.MeshStandardMaterial({ color: '#1a1216', roughness: 0.7 }), brush, -0.18, -0.05, 0).rotation.z = Math.PI / 2.3 + Math.PI;
  mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.14, 12), new THREE.MeshStandardMaterial({ color: '#2a2024', roughness: 0.5 }), brush, 0.42, -0.02, -0.2);
  // a stool, and a lantern on the table for the night writing
  mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.06, 12), woodM, table, -0.4, 0.5, 1.3);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), woodM, table, -0.4 + Math.cos(a) * 0.2, 0.25, 1.3 + Math.sin(a) * 0.2);
  }

  // ---------------- the lamp post, and a cart with barrels (the square's clutter)
  const iron = new THREE.MeshStandardMaterial({ color: '#23222a', roughness: 0.45, metalness: 0.5 });
  const post = new THREE.Group();
  post.position.copy(LAMP);
  root.add(post);
  mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.3, 14), iron, post, 0, 0.15, 0);
  mesh(new THREE.CylinderGeometry(0.05, 0.07, 3.6, 10), iron, post, 0, 1.95, 0);
  const lampGlass = new THREE.MeshStandardMaterial({ color: '#f2e6cc', emissive: '#ffb860', emissiveIntensity: 0, roughness: 0.25 });
  mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.4, 8), lampGlass, post, 0, 3.62, 0, false);
  mesh(new THREE.ConeGeometry(0.22, 0.2, 8), iron, post, 0, 3.94, 0);
  const lampLight = new THREE.PointLight('#ffb366', 0, 0, 2);
  lampLight.position.copy(LAMP).add(V(0, 3.6, 0));
  scene.add(lampLight);

  const cart = new THREE.Group();
  cart.position.set(-4.6, 0, -1.2);
  cart.rotation.y = 0.5;
  root.add(cart);
  box(1.9, 0.16, 1.05, woodM, cart, 0, 0.72, 0);
  for (const [dx, dz] of [[-0.8, -0.42], [0.8, -0.42], [-0.8, 0.42], [0.8, 0.42]] as [number, number][]) box(0.1, 0.7, 0.1, woodM, cart, dx, 0.35, dz);
  for (const s of [-1, 1]) {
    const wheel = mesh(new THREE.TorusGeometry(0.44, 0.07, 8, 18), woodM, cart, s * 0.78, 0.5, 0.56);
    wheel.rotation.y = Math.PI / 2;
  }
  const barrelM = paint('wood', { base: '#8a6040', seed: 103 });
  for (const [dx, dz] of [[-0.4, 0], [0.45, 0.1]] as [number, number][]) mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.62, 14), barrelM, cart, dx, 1.1, dz);

  // ---------------- the windows: glowing by night
  const windowGlass: THREE.MeshStandardMaterial[] = [];
  const room = canvasTexture(128, 128, (c) => {
    const g = c.createRadialGradient(50, 46, 6, 64, 64, 96);
    g.addColorStop(0, '#fff1d0');
    g.addColorStop(0.4, '#e8b878');
    g.addColorStop(1, '#5a3a2a');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  for (const [x, y, z, ry] of [[-8.0, 1.9, -8.4, 0], [2.9, 2.0, -9.5, 0], [8.0, 1.9, -8.1, 0], [-12.3, 2.0, 0.5, Math.PI / 2], [12.2, 1.9, 1.5, -Math.PI / 2]] as number[][]) {
    const m = new THREE.MeshStandardMaterial({ map: room, emissiveMap: room, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.15, color: '#3a4652' });
    const p = mesh(new THREE.PlaneGeometry(0.9, 0.95), m, root, x, y, z, false);
    p.rotation.y = ry;
    windowGlass.push(m);
  }

  // ---------------- the old man's summit: forty years of kites, leaning on each other
  const pile = new THREE.Group();
  pile.position.set(SUMMIT.x, SUMMIT.y, SUMMIT.z);
  root.add(pile);
  const poleM = new THREE.MeshStandardMaterial({ color: '#6a4a30', roughness: 0.8 });
  for (let i = 0; i < 34; i++) {
    // the front sector (towards +z, where the lens is) stays clear, so nothing stands between the lens and him
    const a = (R() * Math.PI * 0.86) + Math.PI * 1.07 + (R() - 0.5) * 0.5;
    const r = 1.5 + R() * 2.6;
    const h = 0.9 + R() * 1.5;
    const pole = mesh(new THREE.CylinderGeometry(0.022, 0.028, h, 5), poleM, pile, Math.cos(a) * r, h / 2, Math.sin(a) * r);
    pole.rotation.z = (R() - 0.5) * 0.5;
    pole.rotation.x = (R() - 0.5) * 0.5;
    const km = new THREE.MeshStandardMaterial({ map: Kite.texture(KITE_COLOURS[i % 9], ''), transparent: true, alphaTest: 0.35, roughness: 0.9, side: THREE.DoubleSide });
    const k = mesh(new THREE.PlaneGeometry(0.6, 0.7), km, pile, Math.cos(a) * r, h - 0.2, Math.sin(a) * r);
    k.rotation.y = a + Math.PI / 2 + (R() - 0.5) * 0.7;
    k.rotation.z = (R() - 0.5) * 0.6;
  }
  // a stone bench at the summit, and a cairn of stones beside it
  box(2.2, 0.22, 0.62, paint('stone', { base: '#9a9184', seed: 111 }), pile, 0, 0.55, -0.9);
  for (const dx of [-0.85, 0.85]) box(0.3, 0.55, 0.55, paint('stone', { base: '#8a8174', seed: 112 }), pile, dx, 0.28, -0.9);
  for (let i = 0; i < 5; i++) mesh(new THREE.SphereGeometry(0.3 - i * 0.045, 10, 8), paint('stone', { base: '#8a8174', seed: 113 + i }), pile, 3.1, 0.26 + i * 0.3, -0.6);

  // ---------------- the kites in the sky (the film places them per shot)
  const skyKites: Kite[] = [];
  for (let i = 0; i < 10; i++) {
    const k = new Kite(KITE_COLOURS[i % 9], '');
    scene.add(k.group);
    k.hide();
    skyKites.push(k);
  }

  // ---------------- the red strings: thin cylinders the film stretches between two points
  const redM = new THREE.MeshStandardMaterial({ color: '#c83232', emissive: '#3a0808', roughness: 0.7 });
  const strings: THREE.Mesh[] = [];
  for (let i = 0; i < 12; i++) {
    const s = mesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 5), redM, scene, 0, 0, 0, false);
    s.visible = false;
    strings.push(s);
  }

  return { lampLight, lampGlass, windowGlass, bell: bellM, tableKites, pile, strings, skyKites };
}

/** The hill's height at (x, z): one smooth mound, so the path and the cast can sit on it. */
export function hillHeight(x: number, z: number) {
  const dx = (x - SUMMIT.x) / 17.5;
  const dz = (z - SUMMIT.z) / 16.0;
  const d = Math.sqrt(dx * dx + dz * dz);
  return d >= 1 ? 0 : SUMMIT.y * Math.pow(Math.cos((d * Math.PI) / 2), 1.35);
}

/** Stretch a string mesh between two points (the film calls this every frame for the red line). */
export function setString(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(1, len, 1);
  m.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
  m.visible = true;
  return m;
}
