import * as THREE from 'three';
import { at, disc, extrude, merge, rod, roundedRect, tube, type ModelDef } from './builders';

/** More models for explainers. Each is plain geometry; sampling, colour and motion are shared. */
const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);
const box = (w: number, h: number, d: number, x = 0, y = 0, z = 0, rz = 0) => at(new THREE.BoxGeometry(w, h, d), x, y, z, 0, 0, rz);
const ring = (r: number, t: number, x = 0, y = 0, z = 0, rx = 0, ry = 0) => at(new THREE.TorusGeometry(r, t, 8, 90), x, y, z, rx, ry);
const ball = (r: number, x: number, y: number, z: number) => at(new THREE.SphereGeometry(r, 12, 10), x, y, z);
const FLAT = Math.PI / 2;

const bank = (): ModelDef => {
  const steps = [0, 1, 2].map((i) => box(2.5 - i * 0.2, 0.12, 1.5 - i * 0.16, 0, -1.1 + i * 0.12));
  const columns: THREE.BufferGeometry[] = [];
  const flutes: THREE.BufferGeometry[] = [];
  const caps: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++)
    for (const z of [0.46, -0.46]) {
      const x = -0.88 + i * 0.44;
      columns.push(at(new THREE.CylinderGeometry(0.105, 0.125, 1.2, 24, 1, true), x, -0.18, z));
      if (z > 0) for (let k = 0; k < 6; k++) flutes.push(rod(V(x + Math.cos((k / 5) * Math.PI) * 0.115, -0.76, z + Math.sin((k / 5) * Math.PI) * 0.115), V(x + Math.cos((k / 5) * Math.PI) * 0.1, 0.4, z + Math.sin((k / 5) * Math.PI) * 0.1), 0.006));
      caps.push(box(0.31, 0.07, 0.31, x, 0.46, z), box(0.31, 0.06, 0.31, x, -0.8, z));
    }
  const roof = new THREE.Shape([new THREE.Vector2(-1.28, 0), new THREE.Vector2(1.28, 0), new THREE.Vector2(0, 0.62)]);
  return {
    parts: [
      { geometry: merge(steps), density: 0.7, edges: 0.45, accent: 0.3 },
      { geometry: merge(columns), density: 1.1, accent: 0.12 },
      { geometry: merge(flutes), density: 6, accent: 0.25 },
      { geometry: merge(caps), density: 1.6, accent: 0.85, edges: 0.3 },
      { geometry: box(2.36, 0.16, 1.34, 0, 0.58), density: 0.9, accent: 0.7, edges: 0.4 },
      { geometry: at(extrude(roof, 1.3, 0.02), 0, 0.69), density: 0.6, edges: 0.4, accent: 0.5 },
      { geometry: ring(0.15, 0.03, 0, 0.9, 0.7), density: 9, accent: 1, gain: 1.35 },
    ],
  };
};

/** An open ledger, tilted towards the viewer, with rows of entries. */
const ledger = (): ModelDef => {
  const lift = (x: number) => 0.3 * Math.sin(Math.min(1, Math.abs(x) / 1.2) * Math.PI * 0.8) * (1 - Math.abs(x) * 0.28);
  const page = (side: number, drop: number) => {
    const g = new THREE.PlaneGeometry(1.2, 1.7, 24, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const x = side * (p.getX(i) + 0.6);
      p.setXYZ(i, x, p.getY(i), lift(x) - drop);
    }
    g.computeVertexNormals();
    return g;
  };
  const lines: THREE.BufferGeometry[] = [];
  const marks: THREE.BufferGeometry[] = [];
  const rows = 9;
  for (const side of [-1, 1])
    for (let r = 0; r < rows; r++) {
      const y = 0.66 - r * 0.165;
      const end = [0.98, 0.8, 0.92, 0.7, 1.0, 0.86, 0.76, 0.95, 0.6][(r + (side > 0 ? 3 : 0)) % rows];
      const pts = Array.from({ length: 9 }, (_, i) => side * (0.2 + (end - 0.2) * (i / 8))).map((x) => V(x, y, lift(x) + 0.02));
      lines.push(tube(pts, 0.011, false, 20));
      marks.push(ball(0.028, side * 1.08, y, lift(1.08) + 0.03));
    }
  const edge = (side: number) => tube([V(side * 0.02, 0.85, 0), ...[0.3, 0.6, 0.9, 1.2].map((x) => V(side * x, 0.85, lift(x))), ...[1.2, 0.9, 0.6, 0.3].map((x) => V(side * x, -0.85, lift(x))), V(side * 0.02, -0.85, 0)], 0.014, true, 160);
  const cover = at(extrude(roundedRect(2.56, 1.86, 0.06), 0.05, 0.01), 0, 0, -0.16);
  const parts = [
    { geometry: merge([page(-1, 0), page(1, 0)]), density: 0.55, accent: 0.06, gain: 0.8 },
    { geometry: merge([page(-1, 0.05), page(1, 0.05), page(-1, 0.1), page(1, 0.1)]), density: 0.12, accent: 0.1 },
    { geometry: merge([edge(-1), edge(1)]), density: 3, accent: 0.15 },
    { geometry: cover, density: 0.3, accent: 0.9, edges: 0.5 },
    { geometry: merge(lines), density: 6.5, accent: 1, gain: 1.15 },
    { geometry: merge(marks), density: 7, accent: 0, gain: 1.4 },
  ];
  for (const p of parts) p.geometry.rotateX(-0.62);
  return { parts };
};

const CUBES = [V(-0.46, 1.14, 0.1), V(0.44, 0.42, -0.1), V(-0.44, -0.34, 0.1), V(0.46, -1.08, -0.1)];
const blockChain = (): ModelDef => {
  const cube = (c: THREE.Vector3, s: number) => at(new THREE.BoxGeometry(s, s, s), c.x, c.y, c.z, 0.22, 0.6, 0);
  const links = CUBES.slice(1).map((b, i) => {
    const a = CUBES[i];
    return [0.4, 0.5, 0.6].map((t, k) => {
      const p = a.clone().lerp(b, t);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const g = new THREE.TorusGeometry(0.1, 0.028, 8, 36);
      g.scale(1.35, 1, 1);
      return at(g, p.x, p.y, p.z, k % 2 ? FLAT : 0, 0, ang);
    });
  });
  return {
    parts: [
      { geometry: merge(CUBES.map((c) => cube(c, 0.66))), density: 0.55, edges: 0.6, accent: 0.25 },
      { geometry: merge(CUBES.map((c) => cube(c, 0.26))), density: 2.6, edges: 0.3, accent: 1, gain: 1.25 },
      { geometry: merge(links.flat()), density: 3, accent: 0.9, gain: 1.1 },
    ],
  };
};

const pickaxe = (): ModelDef => {
  const head = new THREE.Shape();
  head.moveTo(-1.12, -0.36);
  head.quadraticCurveTo(-0.6, 0.2, 0, 0.22);
  head.quadraticCurveTo(0.6, 0.2, 1.12, -0.36);
  head.quadraticCurveTo(0.55, -0.02, 0.16, -0.06);
  head.lineTo(-0.16, -0.06);
  head.quadraticCurveTo(-0.55, -0.02, -1.12, -0.36);
  const parts = [
    { geometry: at(extrude(head, 0.14, 0.02), 0, 1.0), density: 1.5, accent: 0.85, edges: 0.3, gain: 1.1 },
    { geometry: at(new THREE.CylinderGeometry(0.07, 0.085, 2.3, 24, 1), 0, -0.1), density: 1.2, accent: 0.12 },
    { geometry: box(0.3, 0.36, 0.26, 0, 1.06), density: 1.6, accent: 0.2, edges: 0.5, gain: 1.15 },
    { geometry: merge([-0.8, -0.92, -1.04, -1.16].map((y) => ring(0.09, 0.016, 0, y, 0, FLAT))), density: 5, accent: 1 },
  ];
  for (const p of parts) p.geometry.rotateZ(-0.55);
  return { parts };
};

const fingerprint = (): ModelDef => {
  const ridges: { g: THREE.BufferGeometry; hot: boolean }[] = [];
  const bend = (x: number, y: number) => V(x, y, -0.16 * (x * x + y * y * 0.5));
  const arc = (r: number, from: number, to: number, hot: boolean) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 30; i++) {
      const a = THREE.MathUtils.degToRad(from + ((to - from) * i) / 30);
      pts.push(bend(Math.cos(a) * r, Math.sin(a) * r * 1.28 + 0.08 + 0.05 * Math.sin(a * 3 + r * 5)));
    }
    ridges.push({ g: tube(pts, 0.03, false, 110), hot });
  };
  // Each ring is cut in other places, which is what makes it read as a print and not as a target.
  const cuts: [number, number][][] = [
    [[-60, 215]],
    [[-95, 60], [85, 235]],
    [[-40, 160], [182, 290]],
    [[-100, 20], [38, 200], [218, 252]],
    [[-28, 118], [134, 262], [280, 318]],
    [[-70, 78], [94, 190], [206, 276]],
    [[-12, 60], [74, 206], [222, 250], [300, 334]],
    [[-46, -20], [-4, 104], [120, 188]],
  ];
  cuts.forEach((list, i) => list.forEach(([a, b], k) => arc(0.13 + i * 0.125, a, b, (i + k) % 3 !== 0)));
  return {
    parts: [
      { geometry: merge(ridges.filter((r) => r.hot).map((r) => r.g)), density: 1.2, accent: 0.95, gain: 1.1 },
      { geometry: merge(ridges.filter((r) => !r.hot).map((r) => r.g)), density: 1.2, accent: 0.08, gain: 1.1 },
    ],
  };
};

const hourglass = (): ModelDef => {
  const profile = (k: number) => Array.from({ length: 41 }, (_, i) => -1 + i / 20).map((y) => new THREE.Vector2((0.06 + 0.62 * Math.pow(Math.sin(Math.min(1, Math.abs(y) * 1.06) * FLAT), 1.5)) * k, y));
  const sandTop = new THREE.LatheGeometry([...profile(0.9).filter((p) => p.y >= 0.02 && p.y <= 0.5), new THREE.Vector2(0.001, 0.42)], 48);
  const sandLow = at(new THREE.ConeGeometry(0.56, 0.5, 48, 6), 0, -0.72);
  const posts = [0, 1, 2].map((k) => (k / 3) * Math.PI * 2 + 0.5).map((a) => rod(V(Math.cos(a) * 0.74, -1.08, Math.sin(a) * 0.74), V(Math.cos(a) * 0.74, 1.08, Math.sin(a) * 0.74), 0.035));
  return {
    parts: [
      { geometry: new THREE.LatheGeometry(profile(1), 64), density: 1.15, accent: 0.02, gain: 1.05 },
      { geometry: merge([disc(0.86, 0.1, 1.12), disc(0.86, 0.1, -1.12)]), density: 0.9, accent: 0.6, edges: 0.1 },
      { geometry: merge([1.07, 1.17, -1.07, -1.17].map((y) => ring(0.87, 0.016, 0, y, 0, FLAT))), density: 3.4, accent: 0.9, gain: 1.15 },
      { geometry: merge(posts), density: 1.6, accent: 0.2 },
      { geometry: merge([sandTop, sandLow]), density: 2, accent: 1, gain: 1.1 },
      { geometry: rod(V(0, 0.1), V(0, -0.6), 0.014), density: 16, accent: 1, gain: 1.3 },
    ],
  };
};

const shield = (): ModelDef => {
  const outline = (k: number) => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.3 * k);
    s.quadraticCurveTo(0.5 * k, 1.06 * k, 1.02 * k, 1.0 * k);
    s.lineTo(1.02 * k, 0.1 * k);
    s.quadraticCurveTo(0.98 * k, -0.85 * k, 0, -1.35 * k);
    s.quadraticCurveTo(-0.98 * k, -0.85 * k, -1.02 * k, 0.1 * k);
    s.lineTo(-1.02 * k, 1.0 * k);
    s.quadraticCurveTo(-0.5 * k, 1.06 * k, 0, 1.3 * k);
    return s;
  };
  const rim = (k: number, r: number, z: number) => tube(outline(k).getSpacedPoints(110).slice(0, -1).map((p) => V(p.x, p.y, z)), r, true, 260);
  return {
    parts: [
      { geometry: extrude(outline(0.97), 0.2, 0.03), density: 0.42, accent: 0.25, gain: 0.85 },
      { geometry: merge([rim(1, 0.045, 0.1), rim(1, 0.045, -0.1)]), density: 1.5, accent: 0.9, gain: 1.15 },
      { geometry: rim(0.83, 0.014, 0.16), density: 3, accent: 0.05 },
      { geometry: merge([rod(V(-0.42, 0, 0.2), V(-0.1, -0.36, 0.2), 0.075), rod(V(-0.12, -0.36, 0.2), V(0.5, 0.42, 0.2), 0.075)]), density: 4.2, accent: 0, gain: 1.3 },
    ],
  };
};

const phone = (symbol = '₿'): ModelDef => {
  const rows = [0, 1, 2].flatMap((i) => [ball(0.06, -0.42, -0.52 - i * 0.2, 0.12), box(0.5 - i * 0.07, 0.035, 0.02, -0.04 - i * 0.035, -0.52 - i * 0.2, 0.12), box(0.16, 0.035, 0.02, 0.43, -0.52 - i * 0.2, 0.12)]);
  const frame = tube(roundedRect(1.42, 2.72, 0.2).getSpacedPoints(120).slice(0, -1).map((p) => V(p.x, p.y, 0)), 0.045, true, 280);
  return {
    parts: [
      { geometry: extrude(roundedRect(1.4, 2.7, 0.2), 0.14, 0.02), density: 0.35, accent: 0.1 },
      { geometry: frame, density: 2, accent: 0.15, gain: 1.1 },
      { geometry: ring(0.43, 0.022, 0, 0.42, 0.12), density: 5, accent: 1, gain: 1.15 },
      { geometry: merge(rows), density: 4, accent: 0.75 },
      { geometry: box(0.34, 0.05, 0.03, 0, 1.2, 0.11), density: 5, accent: 0 },
    ],
    glyph: { text: symbol, size: 0.5 / Math.sqrt(symbol.length), z: 0.13, share: 0.12, accent: 1, y: 0.42 },
  };
};

const chip = (symbol = 'AI'): ModelDef => {
  const pins: THREE.BufferGeometry[] = [];
  const traces: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) {
    const o = -0.8 + i * 0.2;
    for (const s of [-1, 1]) pins.push(box(0.07, 0.3, 0.05, o, s * 1.16), box(0.3, 0.07, 0.05, s * 1.16, o));
    if (i % 2 === 0) {
      const k = o * 0.45;
      for (const s of [-1, 1]) {
        traces.push(tube([V(k, s * 0.56, 0.12), V(k, s * 0.66, 0.12), V(o, s * 0.8, 0.12), V(o, s * 0.97, 0.12)], 0.012, false, 24));
        traces.push(tube([V(s * 0.56, k, 0.12), V(s * 0.66, k, 0.12), V(s * 0.8, o, 0.12), V(s * 0.97, o, 0.12)], 0.012, false, 24));
      }
    }
  }
  return {
    parts: [
      { geometry: extrude(roundedRect(2, 2, 0.1), 0.18, 0.02), density: 0.4, accent: 0.12, edges: 0.3 },
      { geometry: at(extrude(roundedRect(1.08, 1.08, 0.06), 0.06, 0.01), 0, 0, 0.13), density: 0.8, accent: 0.4, edges: 0.5 },
      { geometry: merge(pins), density: 2, accent: 0.9, edges: 0.3, gain: 1.1 },
      { geometry: merge(traces), density: 7, accent: 1, gain: 1.15 },
    ],
    glyph: { text: symbol, size: symbol.length > 2 ? 0.34 : 0.48, z: 0.2, share: 0.16, accent: 0 },
  };
};

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const globe = (): ModelDef => {
  const lat = [-50, -25, 0, 25, 50].map((d) => THREE.MathUtils.degToRad(d)).map((a) => ring(Math.cos(a), 0.008, 0, Math.sin(a), 0, FLAT));
  const lon = [0, 1, 2, 3, 4, 5].map((k) => ring(1, 0.008, 0, 0, 0, 0, (k * Math.PI) / 6));
  const city = Array.from({ length: 34 }, (_, i) => {
    const y = 1 - ((i + 0.5) / 34) * 2;
    const r = Math.sqrt(1 - y * y);
    return V(Math.cos(i * GOLDEN) * r, y, Math.sin(i * GOLDEN) * r);
  });
  const arcs = city.slice(0, 26).map((a, i) => {
    const b = city[i + 5];
    return tube([0, 0.25, 0.5, 0.75, 1].map((t) => a.clone().lerp(b, t).normalize().multiplyScalar(1 + Math.sin(t * Math.PI) * 0.22)), 0.007, false, 36);
  });
  return {
    parts: [
      { geometry: new THREE.SphereGeometry(0.985, 48, 32), density: 0.35, accent: 0.05, gain: 0.8 },
      { geometry: merge([...lat, ...lon]), density: 2.4, accent: 0.1 },
      { geometry: merge(arcs), density: 5, accent: 1, gain: 1.05 },
      { geometry: merge(city.map((c) => ball(0.035, c.x, c.y, c.z))), density: 7, accent: 0.9, gain: 1.5 },
    ],
  };
};

/** Hooded figure without a face: an unknown author, a hacker, an anonymous user. */
const anonymous = (symbol = '?'): ModelDef => {
  const hood = new THREE.SphereGeometry(0.68, 56, 36, 0, Math.PI * 2, 0, Math.PI * 0.86);
  hood.scale(0.95, 1.16, 0.95);
  const opening = new THREE.TorusGeometry(0.46, 0.04, 10, 90);
  opening.scale(0.92, 1.22, 1);
  const inner = new THREE.TorusGeometry(0.55, 0.014, 8, 90);
  inner.scale(0.92, 1.2, 1);
  const body = new THREE.LatheGeometry([[0.34, 0], [0.5, -0.1], [0.82, -0.28], [1.08, -0.55], [1.2, -0.9], [1.22, -1.22]].map(([x, y]) => new THREE.Vector2(x, y)), 64);
  body.scale(1, 1, 0.55);
  const folds = [-0.62, -0.3, 0.3, 0.62].map((x) => tube([V(x * 0.5, -0.32, 0.36), V(x * 0.95, -0.66, 0.54), V(x * 1.2, -1.2, 0.58)], 0.012, false, 30));
  return {
    parts: [
      { geometry: at(hood, 0, 0.42), density: 0.6, accent: 0.12 },
      { geometry: at(opening, 0, 0.36, 0.5), density: 2.4, accent: 0.9, gain: 1.15 },
      { geometry: at(inner, 0, 0.38, 0.42), density: 2.4, accent: 0.1 },
      { geometry: body, density: 0.55, accent: 0.15 },
      { geometry: merge(folds), density: 5, accent: 0.8 },
    ],
    glyph: { text: symbol, size: 0.6, z: 0.56, share: 0.11, accent: 1, y: 0.36 },
  };
};

const coinStack = (): ModelDef => {
  const bodies: THREE.BufferGeometry[] = [];
  const rims: THREE.BufferGeometry[] = [];
  [
    { x: -0.82, z: 0.16, n: 4 },
    { x: 0, z: -0.1, n: 8 },
    { x: 0.82, z: 0.16, n: 13 },
  ].forEach((s) => {
    for (let i = 0; i < s.n; i++) {
      const dx = s.x + Math.sin(i * 2.4 + s.n) * 0.018;
      const y = -1.2 + i * 0.185;
      bodies.push(at(new THREE.CylinderGeometry(0.385, 0.385, 0.14, 44, 1), dx, y, s.z));
      rims.push(ring(0.385, 0.012, dx, y + 0.07, s.z, FLAT), ring(0.385, 0.012, dx, y - 0.07, s.z, FLAT));
    }
  });
  return {
    parts: [
      { geometry: merge(bodies), density: 0.4, accent: 0.3 },
      { geometry: merge(rims), density: 2.1, accent: 0.95, gain: 1.1 },
    ],
  };
};

const magnifier = (): ModelDef => {
  const parts = [
    { geometry: ring(0.78, 0.085, 0, 0.5), density: 1.5, accent: 0.9, gain: 1.1 },
    { geometry: ring(0.67, 0.014, 0, 0.5, 0.06), density: 3.5, accent: 0.05 },
    { geometry: at(new THREE.SphereGeometry(1.5, 60, 12, 0, Math.PI * 2, 0, 0.45), 0, 0.5, -1.36, FLAT), density: 0.3, accent: 0.05, gain: 0.7 },
    { geometry: merge([tube([V(-0.46, 0.66, 0.1), V(-0.38, 0.84, 0.1), V(-0.2, 0.98, 0.1)], 0.022, false, 30)]), density: 9, accent: 0, gain: 1.4 },
    { geometry: at(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 24, 1), 0, -0.5), density: 2, accent: 0.1, gain: 1.1 },
    { geometry: at(new THREE.CapsuleGeometry(0.13, 0.86, 8, 28), 0, -1.12), density: 1.3, accent: 0.7 },
    { geometry: merge([-0.78, -1.46].map((y) => ring(0.135, 0.018, 0, y, 0, FLAT))), density: 5, accent: 0.1, gain: 1.2 },
  ];
  for (const p of parts) p.geometry.rotateZ(0.62);
  return { parts };
};

const scales = (): ModelDef => {
  const pan = (x: number, y: number) => {
    const bowl = at(new THREE.SphereGeometry(0.42, 40, 14, 0, Math.PI * 2, FLAT, FLAT), 0, 0);
    bowl.scale(1, 0.42, 1);
    return {
      bowl: merge([at(bowl, x, y), ring(0.42, 0.018, x, y, 0, FLAT)]),
      cords: [0, 1, 2].map((k) => (k / 3) * Math.PI * 2 + 0.4).map((a) => rod(V(x, 0.98), V(x + Math.cos(a) * 0.42, y, Math.sin(a) * 0.42), 0.008)),
    };
  };
  const l = pan(-0.92, -0.14);
  const r = pan(0.92, -0.14);
  return {
    parts: [
      { geometry: merge([disc(0.6, 0.08, -1.22), disc(0.42, 0.08, -1.13)]), density: 0.45, accent: 0.5 },
      { geometry: at(new THREE.CylinderGeometry(0.05, 0.08, 2.1, 24, 1), 0, -0.06), density: 1.6, accent: 0.15 },
      { geometry: tube([V(-0.92, 0.98), V(-0.45, 1.08), V(0, 1.02), V(0.45, 1.08), V(0.92, 0.98)], 0.035, false, 90), density: 2.6, accent: 0.9, gain: 1.15 },
      { geometry: ball(0.1, 0, 1.16, 0), density: 3, accent: 1, gain: 1.2 },
      { geometry: merge([l.bowl, r.bowl]), density: 1.5, accent: 0.85 },
      { geometry: merge([...l.cords, ...r.cords]), density: 5, accent: 0.1 },
    ],
  };
};

export const LIBRARY = { bank, ledger, blockChain, pickaxe, fingerprint, hourglass, shield, phone, chip, globe, anonymous, coinStack, magnifier, scales } satisfies Record<string, (symbol?: string) => ModelDef>;
