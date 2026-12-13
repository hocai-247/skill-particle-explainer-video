import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import type { Glyph, ModelDef } from '../models/builders';
import { theme } from '../theme';
import { mulberry32, type Rng } from './prng';

/** Structure of arrays for one particle cloud. `mix`: 0 ivory, 1 orange. */
export type Cloud = {
  count: number;
  position: Float32Array;
  normal: Float32Array;
  mix: Float32Array;
  gain: Float32Array;
};

const FIT = { width: 2.2, height: 2.7 };

const areaOf = (g: THREE.BufferGeometry) => {
  const p = g.getAttribute('position');
  const idx = g.index;
  const n = idx ? idx.count : p.count;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  let sum = 0;
  for (let i = 0; i < n; i += 3) {
    a.fromBufferAttribute(p, idx ? idx.getX(i) : i);
    b.fromBufferAttribute(p, idx ? idx.getX(i + 1) : i + 1);
    c.fromBufferAttribute(p, idx ? idx.getX(i + 2) : i + 2);
    sum += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return sum;
};

/** Alpha pixels of a rendered glyph, as points centred on 0 with the glyph height equal to 1. */
export const glyphPixels = (text: string): { x: number; y: number }[] => {
  const size = 320;
  const canvas = document.createElement('canvas');
  const font = `800 ${size}px "${theme.fonts.display}", "${theme.fonts.mono}"`;
  let ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 40;
  canvas.width = w;
  canvas.height = Math.ceil(size * 1.6);
  ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.font = font;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(text, 20, size * 1.2);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px: { x: number; y: number }[] = [];
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < canvas.height; y += 2)
    for (let x = 0; x < canvas.width; x += 2)
      if (data[(y * canvas.width + x) * 4 + 3] > 127) {
        px.push({ x, y });
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  if (!px.length) throw new Error(`Glyph "${text}" rendered empty. Is the font loaded?`);
  const h = y1 - y0 || 1;
  return px.map((p) => ({ x: (p.x - (x0 + x1) / 2) / h, y: ((y0 + y1) / 2 - p.y) / h }));
};

const sampleGlyph = (g: Glyph, n: number, rng: Rng, push: (p: THREE.Vector3, nrm: THREE.Vector3, mix: number, gain: number) => void) => {
  const px = glyphPixels(g.text);
  const p = new THREE.Vector3();
  const nrm = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const q = px[Math.floor(rng() * px.length)];
    const side = rng() < 0.5 ? 1 : -1;
    p.set((q.x + (rng() - 0.5) * 0.006) * g.size * side, (q.y + (rng() - 0.5) * 0.006) * g.size + (g.y ?? 0), g.z * side);
    push(p, nrm.set(0, 0, side), rng() < g.accent ? 1 : 0, 1.25);
  }
};

/** Scatter `count` points over a model. Same inputs and seed always give the same cloud. */
export const sampleModel = (def: ModelDef, count: number, seed: number, orange: number): Cloud => {
  const rng = mulberry32(seed);
  const raw = { position: new Float32Array(count * 3), normal: new Float32Array(count * 3), mix: new Float32Array(count), gain: new Float32Array(count) };
  let k = 0;
  const push = (p: THREE.Vector3, n: THREE.Vector3, mix: number, gain: number) => {
    if (k >= count) return;
    p.toArray(raw.position, k * 3);
    n.toArray(raw.normal, k * 3);
    raw.mix[k] = mix;
    raw.gain[k] = gain;
    k++;
  };

  const glyphN = def.glyph ? Math.round(count * def.glyph.share) : 0;
  if (def.glyph) sampleGlyph(def.glyph, glyphN, rng, push);

  const weights = def.parts.map((p) => areaOf(p.geometry) * (p.density ?? 1));
  const totalW = weights.reduce((a, b) => a + b, 0);
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  def.parts.forEach((part, i) => {
    const target = i === def.parts.length - 1 ? count - k : Math.min(count - k, Math.round(((count - glyphN) * weights[i]) / totalW));
    // The `orange` prop shifts each part's own accent instead of flattening it.
    const accent = part.accent === undefined ? orange : Math.min(1, part.accent * (0.5 + orange));
    const gain = part.gain ?? 1;
    const edgeN = Math.round(target * (part.edges ?? 0));
    if (edgeN) {
      const e = new THREE.EdgesGeometry(part.geometry, 28).getAttribute('position');
      const cum: number[] = [];
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      let len = 0;
      for (let s = 0; s < e.count; s += 2) cum.push((len += a.fromBufferAttribute(e, s).distanceTo(b.fromBufferAttribute(e, s + 1))));
      for (let s = 0; s < edgeN && cum.length; s++) {
        const r = rng() * len;
        let lo = 0;
        let hi = cum.length - 1;
        while (lo < hi) {
          const mid = (lo + hi) >> 1;
          if (cum[mid] < r) lo = mid + 1;
          else hi = mid;
        }
        a.fromBufferAttribute(e, lo * 2);
        b.fromBufferAttribute(e, lo * 2 + 1);
        p.lerpVectors(a, b, rng());
        n.copy(p).normalize();
        push(p, n, rng() < Math.max(accent, 0.6) ? 1 : 0, gain * 1.2);
      }
    }
    const sampler = new MeshSurfaceSampler(new THREE.Mesh(part.geometry));
    // Present at runtime, missing from @types/three 0.187. Without it the sampler uses Math.random and frames flicker.
    (sampler as unknown as { setRandomGenerator(f: Rng): void }).setRandomGenerator(rng);
    sampler.build();
    const surfN = i === def.parts.length - 1 ? count - k : Math.max(0, target - edgeN);
    for (let s = 0; s < surfN; s++) {
      sampler.sample(p, n);
      push(p, n, rng() < accent ? 1 : 0, gain);
    }
  });

  // Fit to the frame, centred.
  const box = new THREE.Box3();
  for (const part of def.parts) {
    part.geometry.computeBoundingBox();
    box.union(part.geometry.boundingBox!);
  }
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const s = Math.min(FIT.width / Math.max(size.x, 1e-6), FIT.height / Math.max(size.y, 1e-6), FIT.height / Math.max(size.z, 1e-6));
  for (let i = 0; i < count; i++) {
    raw.position[i * 3] = (raw.position[i * 3] - c.x) * s;
    raw.position[i * 3 + 1] = (raw.position[i * 3 + 1] - c.y) * s;
    raw.position[i * 3 + 2] = (raw.position[i * 3 + 2] - c.z) * s;
  }
  return { count, ...raw };
};

const reorder = (c: Cloud, order: Uint32Array): Cloud => {
  const out: Cloud = { count: c.count, position: new Float32Array(c.count * 3), normal: new Float32Array(c.count * 3), mix: new Float32Array(c.count), gain: new Float32Array(c.count) };
  order.forEach((from, to) => {
    for (let k = 0; k < 3; k++) {
      out.position[to * 3 + k] = c.position[from * 3 + k];
      out.normal[to * 3 + k] = c.normal[from * 3 + k];
    }
    out.mix[to] = c.mix[from];
    out.gain[to] = c.gain[from];
  });
  return out;
};

/**
 * Pair particles of several clouds so a morph flows instead of crossing over itself:
 * sort each cloud by height band then by angle, then apply one shared shuffle.
 */
export const pairClouds = (clouds: Cloud[], seed: number): Cloud[] => {
  const n = clouds[0].count;
  const rng = mulberry32(seed ^ 0x5bd1e995);
  const shuffle = Uint32Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffle[i], shuffle[j]] = [shuffle[j], shuffle[i]];
  }
  return clouds.map((c) => {
    const byY = Array.from({ length: n }, (_, i) => i).sort((a, b) => c.position[a * 3 + 1] - c.position[b * 3 + 1] || a - b);
    const bands = 48;
    const per = Math.ceil(n / bands);
    const sorted: number[] = [];
    for (let b = 0; b < bands; b++)
      sorted.push(
        ...byY
          .slice(b * per, (b + 1) * per)
          .sort((i, j) => Math.atan2(c.position[i * 3 + 2], c.position[i * 3]) - Math.atan2(c.position[j * 3 + 2], c.position[j * 3]) || i - j),
      );
    return reorder(c, shuffle.map((i) => sorted[i]));
  });
};

/** Random vec4 per particle, used by the shader for stagger, drift and halo selection. */
export const randomAttribute = (count: number, seed: number) => {
  const rng = mulberry32(seed ^ 0x9e3779b9);
  return Float32Array.from({ length: count * 4 }, () => rng());
};
