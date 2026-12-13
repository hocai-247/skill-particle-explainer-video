import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** One piece of a model. Density and accent steer how particles are shared out and coloured. */
export type Part = {
  geometry: THREE.BufferGeometry;
  /** Particles per unit of area, relative to the other parts. */
  density?: number;
  /** Chance that a particle of this part is orange. Default: the model's `orange` prop. */
  accent?: number;
  /** Relative particle brightness/size. */
  gain?: number;
  /** Share of this part's particles drawn along its sharp edges, 0..1. */
  edges?: number;
};
/** Text stamped on the model, sampled from the real font. */
export type Glyph = { text: string; size: number; z: number; share: number; accent: number; y?: number };
export type ModelDef = { parts: Part[]; glyph?: Glyph };

export const at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(
    new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
      new THREE.Vector3(1, 1, 1),
    ),
  );
  return g;
};
export const merge = (list: THREE.BufferGeometry[]) => {
  const flat = list.map((g) => (g.index ? g.toNonIndexed() : g));
  for (const g of flat) for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  const m = mergeGeometries(flat, false);
  if (!m) throw new Error('Could not merge model geometry');
  return m;
};
export const disc = (r: number, h: number, y: number) => at(new THREE.CylinderGeometry(r, r, h, 72, 1), 0, y, 0);
export const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
  const d = b.clone().sub(a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 10, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
};
export const tube = (pts: THREE.Vector3[], r: number, closed = false, seg = 90) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.5), seg, r, 8, closed);
export const roundedRect = (w: number, h: number, r: number) => {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};
export const extrude = (s: THREE.Shape, depth: number, bevel = 0.02) => {
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 20 });
  g.translate(0, 0, -depth / 2);
  return g;
};

/** Dilution-refrigerator look: stacked plates, support rods, coiled lines, processor can at the bottom. */
const quantumChandelier = (): ModelDef => {
  const tiers = [
    { y: 1.3, r: 0.98 },
    { y: 0.78, r: 0.84 },
    { y: 0.26, r: 0.7 },
    { y: -0.2, r: 0.56 },
    { y: -0.6, r: 0.42 },
  ];
  const plates = tiers.map((t) => disc(t.r, 0.055, t.y));
  const rims = tiers.map((t) => at(new THREE.TorusGeometry(t.r, 0.022, 8, 90), 0, t.y, 0, Math.PI / 2));
  const rods: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  for (let i = 0; i < tiers.length - 1; i++) {
    const a = tiers[i];
    const b = tiers[i + 1];
    const n = 6;
    for (let k = 0; k < n; k++) {
      const ang = (k / n) * Math.PI * 2 + i * 0.26;
      const r = b.r * 0.9;
      rods.push(rod(new THREE.Vector3(Math.cos(ang) * r, a.y, Math.sin(ang) * r), new THREE.Vector3(Math.cos(ang) * r, b.y, Math.sin(ang) * r), 0.02));
    }
    const m = 9;
    for (let k = 0; k < m; k++) {
      const ang = (k / m) * Math.PI * 2 + 0.2 + i * 0.5;
      const pts: THREE.Vector3[] = [];
      const turns = k % 3 === 0 ? 3 : 0;
      for (let s = 0; s <= 24; s++) {
        const u = s / 24;
        const rr = b.r * 0.55 + Math.sin(u * Math.PI) * 0.1;
        const loop = turns ? Math.sin(Math.PI * u) * 0.055 : 0;
        const la = u * Math.PI * 2 * turns;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * (rr + Math.cos(la) * loop),
            a.y + (b.y - a.y) * u,
            Math.sin(ang) * (rr + Math.cos(la) * loop) + Math.sin(la) * loop,
          ),
        );
      }
      lines.push(tube(pts, 0.009, false, 60));
    }
  }
  const stem = disc(0.07, 2.1, 0.3);
  const can = at(new THREE.CylinderGeometry(0.24, 0.2, 0.56, 48, 1), 0, -0.98, 0);
  const canRings = [-0.78, -0.98, -1.2].map((y) => at(new THREE.TorusGeometry(0.235, 0.016, 8, 60), 0, y, 0, Math.PI / 2));
  return {
    parts: [
      { geometry: merge(plates), density: 0.6, edges: 0.08 },
      { geometry: merge(rims), density: 2.2, accent: 0.95, gain: 1.15 },
      { geometry: merge(rods), density: 3.6, accent: 0.3 },
      { geometry: merge(lines), density: 6.5, accent: 0.9 },
      { geometry: stem, density: 1.2, accent: 0.6 },
      { geometry: can, density: 2, accent: 0.75, gain: 1.15 },
      { geometry: merge(canRings), density: 4, accent: 0.2, gain: 1.3 },
    ],
  };
};

const coin = (symbol = '₿'): ModelDef => {
  const body = at(new THREE.CylinderGeometry(1, 1, 0.2, 96, 1, true), 0, 0, 0, Math.PI / 2);
  const ridges: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    ridges.push(rod(new THREE.Vector3(Math.cos(a), Math.sin(a), -0.1), new THREE.Vector3(Math.cos(a), Math.sin(a), 0.1), 0.008));
  }
  const face = (z: number) => {
    const g = new THREE.CircleGeometry(0.86, 72);
    if (z < 0) g.rotateY(Math.PI);
    return at(g, 0, 0, z);
  };
  const ring = (r: number, t: number, z: number) => at(new THREE.TorusGeometry(r, t, 10, 110), 0, 0, z);
  return {
    parts: [
      { geometry: body, density: 1, accent: 0.8 },
      { geometry: merge(ridges), density: 2.5, accent: 0.9 },
      { geometry: merge([ring(0.97, 0.035, 0.1), ring(0.97, 0.035, -0.1)]), density: 2.6, accent: 0.9, gain: 1.2 },
      { geometry: merge([ring(0.84, 0.012, 0.1), ring(0.84, 0.012, -0.1)]), density: 3, accent: 0.1 },
      { geometry: merge([face(0.085), face(-0.085)]), density: 0.5, gain: 0.7 },
    ],
    glyph: { text: symbol, size: symbol.length > 1 ? 1.15 / Math.sqrt(symbol.length) : 1.25, z: 0.13, share: 0.3, accent: 1 },
  };
};

const key = (): ModelDef => {
  const bow = at(new THREE.TorusGeometry(0.46, 0.13, 18, 80), 0, 0.82, 0);
  const inner = at(new THREE.TorusGeometry(0.3, 0.018, 8, 70), 0, 0.82, 0);
  const shaft = at(new THREE.CylinderGeometry(0.1, 0.1, 1.62, 28, 1), 0, -0.45, 0);
  const collars = [0.3, 0.18].map((y) => at(new THREE.TorusGeometry(0.135, 0.04, 10, 40), 0, y, 0, Math.PI / 2));
  const tooth = (w: number, h: number, y: number) => at(new THREE.BoxGeometry(w, h, 0.13), 0.08 + w / 2, y, 0);
  const teeth = [tooth(0.42, 0.16, -1.14), tooth(0.3, 0.14, -0.9), tooth(0.4, 0.12, -0.68)];
  return {
    parts: [
      { geometry: bow, density: 1.1, accent: 0.85 },
      { geometry: inner, density: 3, accent: 0.1 },
      { geometry: shaft, density: 1.3, accent: 0.75, edges: 0.08 },
      { geometry: merge(collars), density: 1.8, accent: 0.2, gain: 1.2 },
      { geometry: merge(teeth), density: 1.5, accent: 0.9, edges: 0.35, gain: 1.1 },
    ],
  };
};

const lockBox = (): ModelDef => {
  const shackle = tube(
    [
      new THREE.Vector3(-0.52, -0.1, 0),
      new THREE.Vector3(-0.52, 0.45, 0),
      new THREE.Vector3(-0.45, 0.82, 0),
      new THREE.Vector3(-0.22, 1.08, 0),
      new THREE.Vector3(0, 1.14, 0),
      new THREE.Vector3(0.22, 1.08, 0),
      new THREE.Vector3(0.45, 0.82, 0),
      new THREE.Vector3(0.52, 0.45, 0),
      new THREE.Vector3(0.52, -0.1, 0),
    ],
    0.11,
  );
  const body = at(extrude(roundedRect(1.7, 1.3, 0.14), 0.62, 0.04), 0, -0.6, 0);
  const hole = at(new THREE.TorusGeometry(0.17, 0.035, 10, 50), 0, -0.48, 0.37);
  const slot = at(new THREE.BoxGeometry(0.1, 0.36, 0.04), 0, -0.78, 0.36);
  const band = at(extrude(roundedRect(1.74, 0.07, 0.03), 0.66, 0.02), 0, -0.1, 0);
  const band2 = band.clone().translate(0, -1.0, 0);
  return {
    parts: [
      { geometry: shackle, density: 1.1, accent: 0.15 },
      { geometry: body, density: 0.75, edges: 0.22 },
      { geometry: merge([hole, slot]), density: 7, accent: 1, gain: 1.4 },
      { geometry: merge([band, band2]), density: 1.8, accent: 0.9 },
    ],
  };
};

const wallet = (): ModelDef => {
  const body = extrude(roundedRect(2.1, 1.45, 0.16), 0.3, 0.05);
  const flap = at(extrude(roundedRect(2.12, 0.5, 0.14), 0.05, 0.02), 0, 0.5, 0.24);
  const strap = at(extrude(roundedRect(0.72, 0.42, 0.16), 0.08, 0.02), 0.78, -0.05, 0.25);
  const button = at(new THREE.TorusGeometry(0.1, 0.03, 10, 40), 0.62, -0.05, 0.33);
  const cards = [0, 1, 2].map((i) => at(extrude(roundedRect(1.7 - i * 0.12, 0.5, 0.07), 0.02, 0), 0.04 * i, 0.78 + i * 0.12, -0.04 - i * 0.07));
  return {
    parts: [
      { geometry: body, density: 0.7, edges: 0.2 },
      { geometry: flap, density: 1, accent: 0.6, edges: 0.3 },
      { geometry: strap, density: 1.8, accent: 0.9, edges: 0.3 },
      { geometry: button, density: 7, accent: 0.1, gain: 1.4 },
      { geometry: merge(cards), density: 1, accent: 0.85, edges: 0.4 },
    ],
  };
};

const serverRack = (): ModelDef => {
  const frame: THREE.BufferGeometry[] = [];
  for (const x of [-0.72, 0.72]) for (const z of [-0.5, 0.5]) frame.push(at(new THREE.BoxGeometry(0.09, 2.6, 0.09), x, 0, z));
  for (const y of [-1.28, 1.28]) frame.push(at(new THREE.BoxGeometry(1.53, 0.08, 1.09), 0, y, 0));
  const units: THREE.BufferGeometry[] = [];
  const leds: THREE.BufferGeometry[] = [];
  const vents: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 8; i++) {
    const y = -1.04 + i * 0.297;
    units.push(at(new THREE.BoxGeometry(1.3, 0.23, 0.92), 0, y, 0));
    for (let k = 0; k < 4; k++) leds.push(at(new THREE.SphereGeometry(0.022, 8, 6), 0.34 + k * 0.08, y, 0.48));
    for (let k = 0; k < 3; k++) vents.push(at(new THREE.BoxGeometry(0.62, 0.014, 0.02), -0.24, y - 0.05 + k * 0.05, 0.47));
  }
  return {
    parts: [
      { geometry: merge(frame), density: 1.3, accent: 0.2, edges: 0.4 },
      { geometry: merge(units), density: 0.5, edges: 0.5 },
      { geometry: merge(leds), density: 26, accent: 1, gain: 1.6 },
      { geometry: merge(vents), density: 5, accent: 0.75 },
    ],
  };
};

const chainLink = (): ModelDef => {
  const link = (y: number, turn: number) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.38, Math.sin(a) * 0.38 + (Math.sin(a) >= 0 ? 0.24 : -0.24), 0));
    }
    return at(tube(pts, 0.115, true, 140), 0, y, 0, 0, turn, 0);
  };
  return {
    parts: [
      { geometry: link(0.92, 0.35), accent: 0.15 },
      { geometry: link(0, 0.35 + Math.PI / 2), accent: 0.95, gain: 1.15, density: 1.1 },
      { geometry: link(-0.92, 0.35), accent: 0.15 },
    ],
  };
};

export const CORE = {
  quantumChandelier,
  coin,
  key,
  lockBox,
  wallet,
  serverRack,
  chainLink,
} satisfies Record<string, (symbol?: string) => ModelDef>;
