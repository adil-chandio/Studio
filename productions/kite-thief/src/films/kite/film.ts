// The Kite Thief. 109 s, 30 fps, 1080x1920. Everything drawn in code (three.js scene, Remotion composition).
//
// Structure, from the narration (src/films/kite/script.txt, timed by scripts/words_from_silence.py):
//   0:00  the square in the morning, kites up          0:21  her table: the rule, and the nine kites
//   0:40  the tenth kite, the name that is not hers    0:46  the string, through the town and up the hill
//   0:55  the hill gate at dusk                        0:59  the summit: the old man among forty years of kites
//   1:09  why he cuts them                             1:29  the wrist, the town pulling, the two kites
//
// Twelve cuts in 109 s (6.6 a minute), each on a sentence start, because the narration does the story work:
// the camera holds and travels instead of cutting on every line (the worked example's reference: 5.5 to 21 a
// minute). Three moves that would be cuts are joins (a camera move through the place change).
import * as THREE from 'three';
import { Core, DEFAULT_GRADE, Grade } from '../../engine/core';
import { Actor, Pose } from '../../engine/cast';
import { Sky } from '../../engine/sky';
import { easeInOutCubic, easeInOutSine, easeOutCubic, lerp, noise1, remap, smoothstep } from '../../engine/util';
import { Word } from '../../types';
import {
  BELL, BENCH, GATE, HOUSES, KITE_COLOURS, Kite, LAMP, MAKER_MARK, MOON_SKY, SUMMIT, TABLE, TOWER,
  World, buildWorld, hillHeight, setString,
} from './world';
import { DUSK, EnvKind, Look, LOOKS, Mode, NIGHT, NIGHT_SQ, ROOM, SUMMIT_N, TABLE_D, TABLE_N, skyLight, TRIM } from './looks';
import words from './words.json';

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const D = 9 / 30; // a dissolve's length: 9 frames
const UP = V(0, 1, 0);
export interface Cam { pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number; roll?: number }

// ---------------------------------------------------------------- shots
export interface Shot {
  id: string;
  a: number;
  b: number;
  dissolve?: boolean;
  look: Look;
  cam: (t: number) => Cam;
  act?: (t: number, f: Film) => void;
  blur?: number;
  shutter?: number;
  shutterMax?: number;
  grade?: (t: number) => Partial<Grade>;
  aperture?: number;
  hand?: number;
  focus?: (t: number) => number;
  part?: (t: number) => Shot;
  mix?: (t: number) => { A: Shot; B: Shot; k: number } | null;
}

function join(A: Shot, B: Shot, at: number, blend = 0.9, lift = 0, turn = false): Shot {
  const cam = (t: number): Cam => {
    if (t <= at - blend / 2) return A.cam(t);
    if (t >= at + blend / 2) return B.cam(t);
    const k = easeInOutCubic(remap(t, at - blend / 2, at + blend / 2));
    const ca = A.cam(t);
    const cb = B.cam(t);
    const pos = ca.pos.clone().lerp(cb.pos, k);
    pos.y += lift * Math.sin(Math.PI * k);
    const da = ca.tgt.clone().sub(ca.pos);
    const db = cb.tgt.clone().sub(cb.pos);
    let tgt = ca.tgt.clone().lerp(cb.tgt, k);
    if (turn && da.angleTo(db) > 1.75) {
      const la = da.length();
      const lb = db.length();
      const ya = Math.atan2(da.x, da.z);
      let dy = Math.atan2(db.x, db.z) - ya;
      while (dy > Math.PI) dy -= 2 * Math.PI;
      while (dy < -Math.PI) dy += 2 * Math.PI;
      const yaw = ya + dy * k;
      const pitch = lerp(Math.asin(da.y / la), Math.asin(db.y / lb), k);
      tgt = pos.clone().add(V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(lerp(la, lb, k)));
    }
    return { pos, tgt, fov: lerp(ca.fov ?? 50, cb.fov ?? 50, k), roll: lerp(ca.roll ?? 0, cb.roll ?? 0, k) };
  };
  const mix = (t: number): { A: Shot; B: Shot; k: number } | null => {
    if (Math.abs(t - at) < blend / 2) return { A, B, k: easeInOutCubic(remap(t, at - blend / 2, at + blend / 2)) };
    const x = t < at ? A : B;
    return x.mix ? x.mix(t) : null;
  };
  const part = (t: number): Shot => {
    const x = t < at ? A : B;
    return x.part ? x.part(t) : x;
  };
  return { ...A, id: `${A.id} + ${B.id}`, b: B.b, dissolve: A.dissolve, cam, part, mix, blur: Math.max(A.blur ?? 2, B.blur ?? 2, 3) };
}

function move(t: number, a: number, b: number, p0: THREE.Vector3, p1: THREE.Vector3, ease = easeInOutCubic) {
  return p0.clone().lerp(p1, ease(remap(t, a, b)));
}
function drift(p: THREE.Vector3, t: number, k = 1) {
  return p.clone().add(V(noise1(t * 0.6, 11) * 0.03 * k, noise1(t * 0.5, 12) * 0.02 * k, noise1(t * 0.55, 13) * 0.03 * k));
}
function handheld(c: Cam, t: number, k = 1) {
  const d = c.pos.distanceTo(c.tgt);
  const a = 0.006 * k;
  const yaw = (noise1(t * 2.4, 21) + 0.6 * noise1(t * 5.5, 22)) * a;
  const pitch = (noise1(t * 2.2, 23) + 0.6 * noise1(t * 4.7, 24)) * a * 0.8;
  const fw = c.tgt.clone().sub(c.pos).normalize();
  const r = fw.clone().cross(UP).normalize();
  const u = r.clone().cross(fw).normalize();
  c.tgt = c.tgt.clone().addScaledVector(r, yaw * d).addScaledVector(u, pitch * d);
  c.roll = (c.roll ?? 0) + noise1(t * 1.2, 25) * 0.005 * k;
  return c;
}
/** A curved move through a control point (a flight over the roofs, up the hill). */
function bez(t: number, a: number, b: number, p0: THREE.Vector3, c: THREE.Vector3, p1: THREE.Vector3, ease = easeInOutCubic) {
  const k = ease(remap(t, a, b));
  const q0 = p0.clone().lerp(c, k);
  const q1 = c.clone().lerp(p1, k);
  return q0.lerp(q1, k);
}
/** One continuous camera through keyframes: straight segments with eased timings. Predictable by design (a spline
 *  through dense keyframes is what put two cameras inside a wall in the first test render). */
function keyPath(keys: { t: number; pos: THREE.Vector3; tgt: THREE.Vector3; fov?: number }[]) {
  return (t: number): Cam => {
    if (t <= keys[0].t) return { pos: keys[0].pos.clone(), tgt: keys[0].tgt.clone(), fov: keys[0].fov ?? 50 };
    const last = keys[keys.length - 1];
    if (t >= last.t) return { pos: last.pos.clone(), tgt: last.tgt.clone(), fov: last.fov ?? 50 };
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    const k1 = keys[i];
    const k2 = keys[i + 1];
    const u = easeInOutSine(remap(t, k1.t, k2.t));
    return { pos: k1.pos.clone().lerp(k2.pos, u), tgt: k1.tgt.clone().lerp(k2.tgt, u), fov: lerp(k1.fov ?? 50, k2.fov ?? 50, u) };
  };
}

// ---------------------------------------------------------------- the words the film cuts on
const WORDS = words as Word[];
function at(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w.toLowerCase() === w.toLowerCase())[n];
  if (!hit) throw new Error(`kite: "${w}" (#${n}) is not in words.json`);
  return hit.s;
}
function endOf(w: string, n = 0) {
  const hit = WORDS.filter((x) => x.w.toLowerCase() === w.toLowerCase())[n];
  if (!hit) throw new Error(`kite: "${w}" (#${n}) is not in words.json`);
  return hit.e;
}
export const DURATION = WORDS[WORDS.length - 1].e + 0.5;

// ---------------------------------------------------------------- the cast and the places they stand
const HEAD = MAKER_MARK.clone().add(V(0, 1.28, 0)); // her head: a 1.55 m actor's head centre is at 0.82 of her height
const MAKER_AT_TABLE = V(4.05, 0, -3.15);
const THIEF_WRIST = SUMMIT.clone().add(V(0, 1.05, 0.15)); // the old man's wrist, handed up on the pull
const HILL_TOP = V(SUMMIT.x, SUMMIT.y, SUMMIT.z);

type Who = 'maker' | 'thief' | 'crowd1' | 'crowd2' | 'crowd3';

/** Lip sync off-screen is never seen: only the two characters on screen say anything, and the narrator is off. */
function mouth(t: number) {
  for (const x of WORDS) {
    if (t < x.s - 0.03 || t >= x.e) continue;
    const k = Math.floor((t - x.s + 0.03) * 15);
    const h = Math.abs(Math.sin(k * 12.9898 + x.s * 78.233) * 43758.5453) % 1;
    return k === 0 ? 2 : h < 0.4 ? 3 : h < 0.65 ? 2 : h < 0.85 ? 4 : 1;
  }
  return 1;
}

/** Where the string's far end is at time t, for the shot that shows it going up. */
function stringTarget(t: number) {
  const start = V(5.1, 1.1, -4.1);
  const byLamp = V(LAMP.x + 0.5, 4.6, LAMP.z - 1.0); // up, and over the roofs from the first second
  const byGate = V(GATE.x - 0.4, 7.4, GATE.z + 0.4);
  const summit = V(SUMMIT.x - 1.2, SUMMIT.y + 1.8, SUMMIT.z + 1.2);
  const k1 = smoothstep(45.9, 48.6, t);
  const k2 = smoothstep(48.6, 51.6, t);
  const k3 = smoothstep(51.6, 54.8, t);
  return start.clone().lerp(byLamp, k1).lerp(byGate, k2).lerp(summit, k3);
}

/** A camera inside a house is a bug that a still shows as "a wall": catch it at load, not in a render. */
function checkCams(S: Shot[]) {
  for (const s of S) {
    for (let i = 0; i <= 40; i++) {
      const t = lerp(s.a, s.b, i / 40);
      const p = s.cam(t).pos;
      for (const h of HOUSES) {
        const m = 0.5; // a camera this close to a wall is already inside the frame's problem
        if (p.x > h.x0 - m && p.x < h.x1 + m && p.z > h.z0 - m && p.z < h.z1 + m && p.y > h.y0 && p.y < h.y1 + m) {
          throw new Error(`kite: camera of "${s.id}" is inside a house at t=${t.toFixed(2)} (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)})`);
        }
      }
    }
  }
}

function shots(): Shot[] {
  const S: Shot[] = [
    // ---------------------------------------------------------------- 1. morning: the square, the wind tower, kites up
    {
      id: 'morning: the square and the kites',
      a: 0, b: at('So', 0), look: TABLE_D,
      hand: 0.5,
      cam: (t) => {
        const k = easeInOutSine(remap(t, 0, at('So', 0)));
        return { pos: drift(V(7.2, 6.4, 15.5).lerp(V(4.6, 4.2, 10.4), k), t, 1.2), tgt: V(-1.5, 6.0, -8).lerp(V(0.2, 5.0, -8.5), k), fov: lerp(58, 50, k) };
      },
      act: (t, f) => {
        // nine kites hanging over the town, each on its own slow tug
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + t * 0.05;
          const r = 6 + (i % 3) * 3.4;
          const p = V(Math.cos(a) * r - 1, 8.4 + Math.sin(i * 1.7) * 1.9 + Math.sin(t * 0.8 + i) * 0.22, -9 - Math.sin(a) * r * 0.7);
          f.kite(i, p, { roll: Math.sin(t * 1.1 + i * 0.7) * 0.16, pitch: Math.sin(t * 0.9 + i) * 0.1 });
        }
        f.put('maker', MAKER_AT_TABLE, { face: 'neutral', arms: 'down', turn: -0.4 });
      },
    },
    // ---------------------------------------------------------------- 2. the tower's bell rings the season
    {
      id: 'the wind tower rings its bell',
      a: at('So', 0), b: at('Every', 2), look: TABLE_D,
      hand: 0.7,
      cam: (t) => ({ pos: move(t, at('So', 0), at('Every', 2) + 0.4, V(1.5, 4.2, -4.0), V(-1.2, 6.4, -6.4), easeInOutSine), tgt: V(BELL.x + 1.4, BELL.y - 0.6, BELL.z), fov: 46 }),
      act: (t, f) => {
        // the bell swings on the line "rings its bell", then settles
        const k = easeInOutCubic(remap(t, at('rings'), at('rings') + 4.2));
        f.swingBell(Math.sin((t - at('rings')) * 5.2) * 0.34 * (1 - k));
        const p = V(-0.5, 4.2, -3.0);
        f.kite(0, p, { scale: 0.6, roll: 0.2 });
        f.kite(1, V(1.9, 5.0, -4.4), { scale: 0.45, roll: -0.3 });
      },
    },
    // ---------------------------------------------------------------- 3. one kite comes back cut
    {
      id: 'one kite comes back cut',
      a: at('Every', 2), b: at('Nobody', 0) - 0.1, look: TABLE_D,
      hand: 0.6,
      cam: (t) => {
        const k = easeInOutSine(remap(t, at('Every', 2), at('Nobody', 1)));
        return { pos: drift(V(2.75, 1.5, -1.9).lerp(V(2.35, 1.55, -2.6), k), t), tgt: HEAD.clone().add(V(0, -0.12, 0)), fov: lerp(42, 38, k) };
      },
      act: (t, f) => {
        f.put('maker', MAKER_AT_TABLE, { face: t < at('comes') ? 'neutral' : 'worried', arms: 'down', armsFrom: 'down', turn: 0.2 });
        // the kite that comes back: its string hangs cut, loose, out over the table
        const p = V(4.05, 1.22 + Math.sin(t * 1.4) * 0.03, -3.25);
        f.kite(9, p, { scale: 0.34, roll: 0.22 + Math.sin(t) * 0.05, pitch: 0.12 });
        f.looseString(V(4.0, 1.05, -3.2), V(3.72, 0.62, -3.05));
        f.tableCrowd(t < at('comes') ? 9 : 8);
      },
    },
    // ---------------------------------------------------------------- 4. the town has a name for him
    {
      id: 'the town has a name for him: the Hill Thief',
      a: at('Nobody', 0) - 0.1, b: at('So', 1) - 0.1, look: TABLE_D, dissolve: true,
      hand: 0.8,
      cam: (t) => {
        const a = at('Nobody', 0) - 0.1;
        const k = easeInOutSine(remap(t, a, at('So', 1)));
        return { pos: drift(V(-2.6, 1.5, -0.4).lerp(V(-3.4, 1.35, 1.2), k), t), tgt: HEAD.clone().add(V(0, -0.1, 0)), fov: 40 };
      },
      act: (t, f) => {
        const named = t > at('name');
        f.put('maker', MAKER_AT_TABLE, {
          face: named ? 'worried' : 'neutral',
          arms: named ? 'hips' : 'down',
          armsFrom: 'down', armsK: smoothstep(at('name'), at('name') + 0.5, t),
          turn: -0.15, look: named ? -0.3 : 0.2,
        });
      },
    },
    // ---------------------------------------------------------------- 5. her table: the rule, and the nine kites
    {
      id: 'the rule, and the nine kites',
      a: at('So', 1) - 0.1, b: at('Nine', 2) - 0.1, look: TABLE_D,
      hand: 0.45,
      cam: keyPath([
        { t: at('So', 1) - 0.1, pos: V(5.9, 1.75, -1.9), tgt: V(5.2, 1.05, -4.2), fov: 46 },
        { t: at('Her'), pos: V(5.5, 1.6, -1.75), tgt: V(4.9, 1.1, -4.1), fov: 42 },
        { t: at('Nine', 1), pos: V(5.35, 1.95, -1.95), tgt: V(5.3, 0.98, -4.25), fov: 36 },
        { t: at('Nine', 2) - 0.1, pos: V(5.9, 2.15, -2.2), tgt: V(5.45, 0.95, -4.3), fov: 32 },
      ]),
      act: (t, f) => {
        const n = 9 - Math.min(3, Math.floor(Math.max(0, t - at('Nine', 0)) / 1.15));
        f.tableCrowd(n);
        f.put('maker', MAKER_AT_TABLE, { face: 'determined', arms: 'point', armsFrom: 'down', armsK: smoothstep(at('writes'), at('writes') + 0.6, t), turn: -0.3, lean: 0.1 });
      },
    },
    // ---------------------------------------------------------------- 6. the tenth kite comes back with her name on it
    {
      id: 'the tenth kite, with her name on it',
      a: at('Nine', 2) - 0.1, b: at('So', 2) - 0.1, look: TABLE_N, dissolve: true,
      hand: 0.6, aperture: 3.0, shutterMax: 0.3,
      cam: (t) => {
        const k = easeInOutSine(remap(t, at('Nine', 2), at('So', 2)));
        return { pos: drift(V(5.35, 1.45, -2.05).lerp(V(5.25, 1.5, -2.35), k), t), tgt: V(5.1, 1.15, -4.1), fov: lerp(42, 34, k) };
      },
      act: (t, f) => {
        f.put('maker', MAKER_AT_TABLE, { face: t < at('A', 1) ? 'smug' : 'shock', arms: 'raise', armsFrom: 'down', armsK: smoothstep(at('A', 1), at('A', 1) + 0.4, t), turn: 0.1 });
        f.tableCrowd(9);
        // the tenth kite standing on the table, small and lit by the lantern: HER name on it
        f.kite(2, V(5.15, 1.2, -3.55), { scale: 0.46, roll: 0.06, name: 'MIRA' });
        f.addLamp(TABLE.clone().add(V(-0.7, 1.3, 0.5)), 6.0);
      },
    },
    // ---------------------------------------------------------------- 7. the string: through the town and up the hill
    {
      id: 'the red string, past the lamp, past the roof, to the gate',
      a: at('So', 2) - 0.1, b: at('Up', 0) - 0.1, look: NIGHT_SQ, dissolve: true,
      hand: 0.9,
      cam: keyPath([
        // a slow track forward in the open square, the lens following the string over the roofs to the hill: the
        // whole street's roofs are between the square and the gate, so a camera that flies there is always in one
        { t: at('So', 2) - 0.1, pos: V(5.6, 3.4, 3.2), tgt: V(5.0, 7.6, -4.6), fov: 52 },
        { t: at('the'), pos: V(5.2, 4.4, 1.6), tgt: V(8.4, 9.6, -14.0), fov: 50 },
        { t: at('It'), pos: V(5.0, 5.4, 0.4), tgt: V(12.6, 10.6, -24.0), fov: 46 },
        { t: at('Up', 0) - 0.1, pos: V(5.2, 6.2, 0.0), tgt: V(16.0, 11.4, -33.0), fov: 44 },
      ]),
      act: (t, f) => {
        f.put('maker', MAKER_AT_TABLE, { face: 'determined', arms: 'point', armsFrom: 'down', armsK: smoothstep(at('So', 2), at('So', 2) + 0.5, t), turn: -0.2 });
        // the red string: from her hand, up over the roofs, on to the gate (it rises before it travels)
        f.redString(V(5.1, 1.1, -4.1), stringTarget(t));
        f.kite(3, V(3.2, 9.4, -5.0), { scale: 0.4, roll: 0.2 });
      },
    },
    // ---------------------------------------------------------------- 8. the gate, at dusk, and the hill above
    {
      id: 'up there, there is no thief',
      a: at('Up', 0) - 0.1, b: at('There', 1) - 0.1, look: DUSK, dissolve: true,
      hand: 0.7,
      cam: keyPath([
        { t: at('Up', 0) - 0.1, pos: V(3.4, 4.2, -3.0), tgt: V(GATE.x - 2.0, 6.0, GATE.z + 0.5), fov: 44 },
        { t: at('There', 1) - 0.1, pos: V(4.2, 6.6, -12.0), tgt: V(GATE.x - 1.0, 7.2, GATE.z - 2.0), fov: 42 },
      ]),
      act: (t, f) => {
        f.redString(V(GATE.x + 0.6, 5.6, GATE.z + 0.6), V(SUMMIT.x - 1.4, SUMMIT.y + 2.2, SUMMIT.z + 1.4));
        f.kite(4, V(GATE.x - 3.4, 9.0, GATE.z - 3.0), { scale: 0.7, roll: 0.1 });
        f.kite(5, V(GATE.x - 5.2, 11.0, GATE.z - 6.0), { scale: 0.55, roll: -0.2 });
      },
    },
    // ---------------------------------------------------------------- 9. the summit: the old man, forty years of kites
    {
      id: 'the old man on a hill of kites',
      a: at('There', 1) - 0.1, b: at('Forty', 0) - 0.1, look: SUMMIT_N, dissolve: true,
      hand: 0.6,
      cam: (t) => {
        const a = at('There', 1) - 0.1;
        const b = at('Forty', 0) - 0.1;
        const k = easeInOutSine(remap(t, a, b));
        return { pos: move(t, a, b, V(SUMMIT.x - 6.6, SUMMIT.y + 2.6, SUMMIT.z + 4.6), V(SUMMIT.x - 4.2, SUMMIT.y + 2.0, SUMMIT.z + 3.4)), tgt: BENCH.clone().add(V(0, 0.9, 0)).lerp(BENCH.clone().add(V(-0.2, 1.15, 0)), k), fov: lerp(52, 40, k) };
      },
      act: (t, f) => {
        f.put('thief', BENCH.clone().add(V(0, 0.11, 0)), { face: 'neutral', arms: 'hang', turn: -0.4, lean: 0.12, look: -0.4 });
        f.redString(V(SUMMIT.x - 1.6, SUMMIT.y + 1.4, SUMMIT.z + 1.4), V(SUMMIT.x + 0.2, SUMMIT.y + 1.15, SUMMIT.z + 0.2));
      },
    },
    // ---------------------------------------------------------------- 10. why he cuts them
    {
      id: 'why he cuts them: the name off the bell',
      a: at('Forty', 0) - 0.1, b: at('So', 3) - 0.1, look: SUMMIT_N,
      hand: 0.5, aperture: 3.4, shutterMax: 0.3,
      cam: (t) => {
        const a = at('Forty', 0) - 0.1;
        const b = at('So', 3) - 0.1;
        const k = easeInOutSine(remap(t, a, b));
        return { pos: move(t, a, b, V(SUMMIT.x - 2.2, SUMMIT.y + 1.9, SUMMIT.z + 2.6), V(SUMMIT.x - 1.9, SUMMIT.y + 1.8, SUMMIT.z + 2.2)), tgt: BENCH.clone().add(V(0, 0.92, 0)), fov: lerp(38, 32, k) };
      },
      act: (t, f) => {
        const sad = t > at('wind');
        f.put('thief', BENCH.clone().add(V(0, 0.11, 0)), { face: sad ? 'worried' : 'neutral', arms: sad ? 'cross' : 'hang', armsFrom: 'hang', armsK: smoothstep(at('wind'), at('wind') + 0.8, t), turn: 0.2, lean: 0.16, talk: sad ? 0 : mouth(t) });
        // forty years of kites, leaning around him (the pile is built; this is the near handful the lens sees)
        f.redString(V(SUMMIT.x + 0.2, SUMMIT.y + 1.15, SUMMIT.z + 0.2), V(SUMMIT.x + 0.9, SUMMIT.y + 0.2, SUMMIT.z - 0.6));
      },
    },
    // ---------------------------------------------------------------- 11. the wrist, the town, the pull
    {
      id: 'the string to the wrist, and the town pulls',
      a: at('So', 3) - 0.1, b: at('Now', 0) - 0.1, look: SUMMIT_N, dissolve: true,
      hand: 1.0,
      cam: (t) => {
        const a = at('So', 3) - 0.1;
        const b = at('Now', 0) - 0.1;
        const k = easeInOutSine(remap(t, a, b));
        return { pos: move(t, a, b, V(SUMMIT.x + 5.4, SUMMIT.y + 3.0, SUMMIT.z + 3.0), V(SUMMIT.x + 3.4, SUMMIT.y + 2.5, SUMMIT.z + 2.4)), tgt: BENCH.clone().add(V(0, 1.0, 0)), fov: lerp(52, 44, k) };
      },
      act: (t, f) => {
        const pulling = t > at('town');
        f.put('thief', BENCH.clone().add(V(0, 0.11 + (pulling ? 0.1 : 0), 0)), { face: pulling ? 'shock' : 'worried', arms: pulling ? 'up' : 'hang', armsFrom: 'cross', armsK: smoothstep(at('town'), at('town') + 0.5, t), turn: -0.3, lean: pulling ? -0.1 : 0.1, shake: pulling ? 2 : 0 });
        // her red string from the town's hands below, to his wrist
        f.redString(V(SUMMIT.x + 7.4, SUMMIT.y - 2.4, SUMMIT.z + 7.0), THIEF_WRIST.clone().add(V(0, pulling ? 0.45 : 0.05, 0)));
        // three of the town, on the path below the gate, holding it
        for (const [i, dx] of [0, 1, 2].entries()) {
          const x = GATE.x - 2.2 + i * 1.5;
          const z = GATE.z + 7.0 + (i % 2) * 1.1;
          f.put((['crowd1', 'crowd2', 'crowd3'] as Who[])[i], V(x, Math.max(0, hillHeight(x, z)), z), { face: i === 1 ? 'laugh' : 'determined', arms: 'raise', turn: i === 2 ? 0.2 : -0.2 });
          void dx;
        }
      },
    },
    // ---------------------------------------------------------------- 12. two kites every spring
    {
      id: 'two kites, one for the wind, one for the man on the hill',
      a: at('Now', 0) - 0.1, b: DURATION, look: DUSK,
      hand: 0.4,
      cam: (t) => {
        const a = at('Now', 0) - 0.1;
        const b = DURATION;
        const k = easeOutCubic(remap(t, a, b));
        return { pos: move(t, a, b, V(6.0, 3.2, 9.0), V(8.6, 6.2, 16.0), easeOutCubic), tgt: move(t, a, b, V(1.0, 6.0, -8.0), V(-0.5, 9.0, -14.0), easeOutCubic), fov: lerp(46, 54, k) };
      },
      act: (t, f) => {
        const up = smoothstep(at('Now'), at('Now') + 3.4, t);
        // the two of them, side by side, climbing
        f.kite(6, V(-2.4 + up * 0.6, 6.4 + up * 6.2, -12.0), { scale: 2.1, roll: 0.1 + Math.sin(t * 0.9) * 0.12 });
        f.kite(7, V(1.1 - up * 0.3, 6.9 + up * 6.8, -13.4), { scale: 1.8, roll: -0.14 + Math.sin(t * 1.1 + 1) * 0.12 });
        f.redString(V(-2.4 + up * 0.6, 0.2, 4.0), V(-2.4 + up * 0.6, 6.4 + up * 6.2, -12.0));
        f.redString(V(1.1 - up * 0.3, 0.2, 4.4), V(1.1 - up * 0.3, 6.9 + up * 6.8, -13.4));
        f.put('maker', V(-2.4, 0, 4.4), { face: 'laugh', arms: 'raise', turn: 0.1 });
      },
    },
  ];
  checkCams(S);
  return S;
}

function blendObj(a: object, b: object, k: number): object {
  const A = a as Record<string, unknown>;
  const B = b as Record<string, unknown>;
  const o: Record<string, unknown> = { ...(k < 0.5 ? A : B) };
  for (const key of Object.keys(B)) {
    const x = A[key];
    const y = B[key];
    if (typeof x === 'number' && typeof y === 'number') o[key] = lerp(x, y, k);
    else if (Array.isArray(x) && Array.isArray(y) && key !== 'shadow') o[key] = y.map((v: number, i: number) => lerp(x[i] as number, v, k));
    else if (typeof x === 'string' && typeof y === 'string' && /^#[0-9a-f]{6}$/i.test(x) && /^#[0-9a-f]{6}$/i.test(y)) o[key] = '#' + new THREE.Color(x).lerp(new THREE.Color(y), k).getHexString();
    else if (x instanceof THREE.Vector3 && y instanceof THREE.Vector3) o[key] = x.clone().lerp(y, k).normalize();
    else if (x && y && typeof x === 'object' && typeof y === 'object' && !Array.isArray(x) && !(x instanceof THREE.Vector3)) o[key] = blendObj(x, y, k);
  }
  return o;
}

// ---------------------------------------------------------------- the film
export class Film {
  core: Core;
  scene = new THREE.Scene();
  world: World;
  sky = new Sky();
  cast: Record<Who, Actor>;
  hemi = new THREE.HemisphereLight();
  key = new THREE.DirectionalLight('#ffffff', 1);
  fog = new THREE.FogExp2('#000000', 0.01);
  env: Record<EnvKind, THREE.Texture>;
  readonly shots: Shot[];
  private trim: Partial<Grade>;
  private placed = new Set<Who>;
  private redraw = true;
  private curT = 0;
  private probeCams = [new THREE.PerspectiveCamera(), new THREE.PerspectiveCamera()];
  private kites: Kite[];
  private extraLamp = new THREE.PointLight('#ffb060', 0, 0, 2);
  private writingArm = 0;

  static create(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    return new Film(canvas, o);
  }

  private constructor(canvas: HTMLCanvasElement, o: { width: number; height: number; scale: number }) {
    this.core = new Core(canvas, o);
    this.shots = shots();
    this.trim = { exposure: 1, gamma: 1, lift: 1, contrast: 1, sat: 1 };
    this.env = skyLight(this.core.renderer);
    const s = this.scene;
    s.fog = this.fog;
    s.add(this.hemi, this.key, this.key.target, this.sky.mesh);
    this.key.castShadow = true;
    const SH = Number(process.env.KITE_SHADOW ?? 2048);
    this.key.shadow.mapSize.set(SH, SH);
    this.key.shadow.bias = -0.0003;
    this.key.shadow.normalBias = 0.025;
    this.key.shadow.camera.near = 1;
    this.key.shadow.camera.far = 140;
    this.sky.mat.uniforms.uMoonDir.value.copy(MOON_SKY);
    this.world = buildWorld(s);
    this.kites = this.world.skyKites;
    s.add(this.extraLamp);
    // the cast: the kite maker, the old man, three of the town
    this.cast = {
      maker: new Actor({ body: '#3f6a8a', shirt: '#f3efe6', hat: 'none', hatColor: '#c0452f', hair: '#2b2028', apron: '#d8a03a', scarf: '#c0452f', blush: true, height: 1.55, seed: 31 }),
      thief: new Actor({ body: '#4a3a52', shirt: '#c8b8a0', hat: 'beanie', hatColor: '#7a3a3a', hair: '#8a8a8a', mustache: true, scarf: '#5a4a3a', height: 1.5, seed: 47, belly: 0.25 }),
      crowd1: new Actor({ body: '#8a4a3a', shirt: '#efe6d6', hat: 'flatcap', hatColor: '#4a3a5a', hair: '#4a3020', height: 1.4, seed: 53 }),
      crowd2: new Actor({ body: '#4a7a5a', shirt: '#f0e8d8', hat: 'cap', hatColor: '#2f4f62', hair: '#c9844a', height: 1.35, seed: 59 }),
      crowd3: new Actor({ body: '#7a5a2a', shirt: '#efe6d6', hat: 'flatcap', hatColor: '#6a3e5e', hair: '#2b2028', height: 1.45, seed: 61 }),
    };
    for (const a of Object.values(this.cast)) {
      s.add(a.mesh, a.blob);
      a.hide();
    }
    this.core.collect(s);
  }

  put(who: Who, p: THREE.Vector3, pose: Pose, flip = false) {
    const a = this.cast[who];
    a.place(p.x, p.y, p.z, this.core.camera, flip);
    if (this.redraw) a.draw(this.alive(who, pose));
    this.placed.add(who);
  }

  private alive(who: Who, pose: Pose): Pose {
    const T = this.curT;
    const ph = 1.7 * (Object.keys(this.cast).indexOf(who) + 1);
    const closed = pose.face === 'laugh' || pose.face === 'sleepy' || pose.face === 'blow';
    return {
      ...pose,
      tilt: (pose.tilt ?? 0) + 0.05 * Math.sin(T * 1.6 + ph) + 0.02 * Math.sin(T * 3.3 + 2 * ph),
      lean: (pose.lean ?? 0) + 0.02 * Math.sin(T * 1.05 + 3 * ph),
      bob: (pose.bob ?? 0) + 2.5 * Math.sin(T * 2.3 + ph),
      blink: pose.blink || (!closed && (T + ph * 0.61) % 3.2 < 0.09),
    };
  }

  /** A kite in the air, at slot i (0-9), facing the lens. */
  kite(i: number, p: THREE.Vector3, o: { scale?: number; roll?: number; pitch?: number; name?: string } = {}) {
    const k = this.kites[i];
    if (o.name) {
      // a named kite gets its own material (the name is baked into the canvas): swap it once
      const m = new THREE.MeshStandardMaterial({ map: Kite.texture(KITE_COLOURS[i % 9], o.name), transparent: true, alphaTest: 0.35, roughness: 0.9, side: THREE.DoubleSide });
      (k.sail as THREE.Mesh).material = m;
      (k.group.children[1] as THREE.Mesh).material = m;
    }
    k.place(p, this.core.camera, o);
  }

  /** The nine kites on the table: n of them showing (she writes them one at a time, and one flies away). */
  tableCrowd(n: number) {
    this.world.tableKites.forEach((m, i) => (m.visible = i < n));
  }

  /** The red string of the story: the first of the twelve string meshes. */
  redString(a: THREE.Vector3, b: THREE.Vector3) {
    setString(this.world.strings[0], a, b);
  }
  looseString(a: THREE.Vector3, b: THREE.Vector3) {
    setString(this.world.strings[1], a, b);
  }
  /** A warm practical light at p (her lantern over the table, by the door at night). */
  addLamp(p: THREE.Vector3, intensity: number) {
    this.extraLamp.position.copy(p);
    this.extraLamp.intensity = intensity;
  }
  /** The bell's swing, radians (the shot sets it on its own line, and lets it die away). */
  swingBell(r: number) {
    this.world.bell.rotation.z = r;
  }

  private shotsAt(t: number): [Shot, number][] {
    const out: [Shot, number][] = [];
    const S = this.shots;
    for (let i = 0; i < S.length; i++) {
      const s = S[i];
      const inD = s.dissolve ? D / 2 : 0;
      const outD = S[i + 1]?.dissolve ? D / 2 : 0;
      if (t < s.a - inD || t >= s.b + outD) continue;
      let w = 1;
      if (inD > 0 && t < s.a + inD) w = remap(t, s.a - inD, s.a + inD);
      if (outD > 0 && t > s.b - outD) w = Math.min(w, 1 - remap(t, s.b - outD, s.b + outD));
      if (w > 0.001) out.push([s, w]);
    }
    if (!out.length) out.push([S[S.length - 1], 1]);
    return out;
  }

  private setLook(look: Look, cam: Cam) {
    const s = this.scene;
    this.hemi.color.set(look.hemiSky);
    this.hemi.groundColor.set(look.hemiGround);
    this.hemi.intensity = look.hemi;
    s.environment = this.env[look.envKind];
    s.environmentIntensity = look.env;
    this.key.color.set(look.keyColor);
    this.key.intensity = look.key;
    const [cx, cz, half] = look.shadow;
    this.key.target.position.set(cx, 0, cz);
    this.key.position.set(cx, 0, cz).addScaledVector(look.keyDir, 60);
    const sc = this.key.shadow.camera;
    if (sc.right !== half) {
      sc.left = sc.bottom = -half;
      sc.right = sc.top = half;
      sc.updateProjectionMatrix();
    }
    this.fog.color.set(look.fog);
    this.fog.density = look.fogDensity;
    const u = this.sky.mat.uniforms;
    const k = look.sky;
    u.uTop.value.set(k.top);
    u.uHorizon.value.set(k.horizon);
    u.uBottom.value.set(k.bottom);
    u.uCloudCol.value.set(k.cloudCol);
    [u.uClouds.value, u.uStars.value, u.uMoon.value, u.uBands.value, u.uRanges.value] = [k.clouds, k.stars, k.moon, k.bands, 0];
    this.sky.mesh.position.copy(cam.pos);
    const w = this.world;
    w.lampLight.intensity = 12 * look.lamp;
    w.lampGlass.emissiveIntensity = 3.4 * look.lamp;
    for (const m of w.windowGlass) {
      m.emissiveIntensity = look.lamp > 0 ? 1.5 : 0;
      m.color.set(look.lamp > 0 ? '#2a2420' : '#6a7480');
    }
    for (const a of Object.values(this.cast)) {
      (a.colorMat.uniforms.uTint.value as THREE.Color).setRGB(...look.tint);
      (a.colorMat.uniforms.uRim.value as THREE.Color).setRGB(0, 0, 0);
    }
  }

  private aim(q: THREE.PerspectiveCamera, c: Cam) {
    q.fov = c.fov ?? 50;
    q.updateProjectionMatrix();
    q.position.copy(c.pos);
    q.up.set(0, 1, 0);
    q.lookAt(c.tgt);
    if (c.roll) q.rotateZ(c.roll);
    q.updateMatrixWorld();
  }

  private shutterPx(shot: Shot, t0: number, t1: number) {
    const { W: w, H } = this.core;
    const [a, b] = this.probeCams;
    for (const [q, tt] of [[a, t0], [b, t1]] as [THREE.PerspectiveCamera, number][]) {
      q.aspect = w / H;
      this.aim(q, handheld(shot.cam(tt), tt, shot.hand ?? 1));
    }
    let px = 0;
    for (const nx of [-0.8, 0, 0.8])
      for (const ny of [-0.8, 0, 0.8])
        for (const d of [2.5, 5, 15]) {
          const v = V(nx, ny, 0.5).unproject(a).sub(a.position).normalize().multiplyScalar(d).add(a.position);
          const p0 = v.clone().project(a);
          const p1 = v.clone().project(b);
          if (Math.abs(p1.z) <= 1) px = Math.max(px, Math.hypot(((p1.x - p0.x) * w) / 2, ((p1.y - p0.y) * H) / 2));
        }
    return px;
  }

  private renderShot(shot: Shot, t: number, weight: number) {
    const tc = (globalThis as { __thumbCam?: { pos: number[]; tgt: number[]; fov: number } | null }).__thumbCam;
    const bl = this.blendAt(shot, t);
    const p: Shot = { ...(shot.part ? shot.part(t) : shot), look: bl.look, aperture: bl.aperture };
    const cam = tc ? { pos: V(tc.pos[0], tc.pos[1], tc.pos[2]), tgt: V(tc.tgt[0], tc.tgt[1], tc.tgt[2]), fov: tc.fov } : handheld(shot.cam(t), t, p.hand ?? 1);
    this.aim(this.core.camera, cam);
    this.placed.clear();
    this.curT = t;
    // reset the per-frame extras; the shot's act puts them back
    this.extraLamp.intensity = 0;
    for (const m of this.world.strings) m.visible = false;
    for (const k of this.kites) k.hide();
    p.act?.(t, this);
    for (const k of Object.keys(this.cast) as Who[]) if (!this.placed.has(k)) this.cast[k].hide();
    this.sky.mat.uniforms.uTime.value = t;
    this.setLook(p.look, cam);
    this.scene.updateMatrixWorld();
    this.core.view(this.scene, weight, {
      clear: new THREE.Color(p.look.clear),
      ink: p.look.ink,
      inkFar: 70,
      bloom: p.look.bloom,
      bloomThreshold: p.look.bloomThreshold,
      focus: p.focus ? p.focus(t) : cam.pos.distanceTo(cam.tgt),
      aperture: p.aperture ?? 0,
    });
  }

  private blendAt(s0: Shot, t: number): { look: Look; aperture: number } {
    const m = s0.mix ? s0.mix(t) : null;
    if (!m) {
      const x = s0.part ? s0.part(t) : s0;
      return { look: x.look, aperture: x.aperture ?? 0 };
    }
    const a = this.blendAt(m.A, t);
    const b = this.blendAt(m.B, t);
    return { look: blendObj(a.look, b.look, m.k) as Look, aperture: lerp(a.aperture, b.aperture, m.k) };
  }

  frame(t: number, fps: number, quality: number) {
    const shots = this.shotsAt(t);
    const two = shots.length === 2;
    this.core.begin();
    shots.forEach(([shot, w], li) => {
      this.core.setLayer(two ? li : 0);
      let n = quality > 0 ? shot.blur ?? 2 : 1;
      const fast = shot.shutter === undefined && quality > 0 ? smoothstep(25, 70, this.shutterPx(shot, t - 0.5 / fps, t + 0.5 / fps)) : 0;
      const shutter = Math.min(shot.shutterMax ?? 1, shot.shutter ?? lerp(0.15, 0.3, fast)) / fps;
      if (n > 1) n = Math.max(n, Math.min(24, Math.ceil(this.shutterPx(shot, t - shutter / 2, t + shutter / 2) / 5)));
      for (let s = 0; s < n; s++) {
        this.redraw = s === 0;
        this.renderShot(shot, n > 1 ? t + ((s + 0.5) / n - 0.5) * shutter : t, (two ? 1 : w) / n);
      }
    });
    this.core.setLayer(0);
    const gradeOf = (s0: Shot): Grade => {
      const m = s0.mix ? s0.mix(t) : null;
      if (m) return blendObj(gradeOf(m.A), gradeOf(m.B), m.k) as Grade;
      const s = s0.part ? s0.part(t) : s0;
      const g: Grade = { ...DEFAULT_GRADE, ...s.look.grade, ...(s.grade ? s.grade(t) : {}) };
      for (const k of ['exposure', 'gamma', 'lift', 'contrast', 'sat'] as const) g[k] = (g[k] ?? 1) * (this.trim[k] ?? 1);
      return g;
    };
    if (two) {
      const [[s0, w0], [s1, w1]] = shots;
      this.core.finish(gradeOf(s0), gradeOf(s1), w1 / Math.max(1e-6, w0 + w1));
    } else this.core.finish(gradeOf(shots[0][0]));
  }

  dispose() {
    this.core.dispose();
  }
}
