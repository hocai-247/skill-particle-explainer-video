import { useMemo } from 'react';
import { prog } from '../lib/ease';
import { hashString, mulberry32 } from '../lib/prng';
import type { Cloud } from '../lib/sample';
import { DEFAULT_COUNT, type VisualOf } from '../schema';
import { dissolveAt, type SceneClock } from './ParticleModel';
import { ParticlePoints } from './ParticlePoints';

const SPAN = { x: 6.4, z: 13 };
/** Share of points that stay on the floor, so the ground plane keeps reading as a grid. */
const FLOOR = 0.34;

const empty = (n: number): Cloud => ({ count: n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3).fill(0), mix: new Float32Array(n), gain: new Float32Array(n).fill(1) });

/** Flat grid (A) and its raised version (B), both with exactly `n` points. */
const buildField = (n: number, shape: 'flat' | 'columns' | 'blocks', height: number, orange: number, seed: number) => {
  const rng = mulberry32(seed);
  const flat = empty(n);
  const tall = empty(n);
  const rand = new Float32Array(n * 4);
  const cols = Math.round(Math.sqrt((n * SPAN.x) / SPAN.z));
  const rows = Math.ceil(n / cols);
  const cell = shape === 'blocks' ? 0.62 : 0.32;
  const cellHash = (cx: number, cz: number) => mulberry32(hashString(`${seed}:${cx}:${cz}`))();
  const cache = new Map<string, number>();
  const heightOf = (cx: number, cz: number) => {
    const k = `${cx}:${cz}`;
    let h = cache.get(k);
    if (h === undefined) {
      const r = cellHash(cx, cz);
      const d = Math.hypot(cx * cell, cz * cell) / 5;
      h = (0.08 + Math.pow(r, 3) * 1.2) * (0.35 + 0.9 * Math.exp(-d * d)) * height;
      cache.set(k, h);
    }
    return h;
  };
  for (let i = 0; i < n; i++) {
    const gx = ((i % cols) / (cols - 1) - 0.5) * SPAN.x;
    const gz = (Math.floor(i / cols) / Math.max(1, rows - 1) - 0.66) * SPAN.z;
    flat.position.set([gx, 0, gz], i * 3);
    let p = [gx, 0.03 * Math.sin(gx * 1.7) * Math.cos(gz * 1.3), gz];
    let isTop = false;
    if (shape !== 'flat' && rng() > FLOOR) {
      const cx = Math.round(gx / cell);
      const cz = Math.round(gz / cell);
      const h = heightOf(cx, cz);
      const u = rng();
      if (shape === 'columns') {
        isTop = u > 0.86;
        p = [cx * cell + (rng() - 0.5) * 0.02, isTop ? h : u * h * 1.16, cz * cell + (rng() - 0.5) * 0.02];
      } else {
        const half = cell * 0.36;
        const a = (rng() * 2 - 1) * half;
        const b = (rng() * 2 - 1) * half;
        const sx = rng() < 0.5 ? -half : half;
        const sz = rng() < 0.5 ? -half : half;
        isTop = u < 0.42;
        // Roof outline, roof, vertical edges, then walls: the outline is what makes a block readable.
        if (u < 0.3) p = rng() < 0.5 ? [cx * cell + a, h, cz * cell + sz] : [cx * cell + sx, h, cz * cell + b];
        else if (isTop) p = [cx * cell + a, h, cz * cell + b];
        else if (u < 0.6) p = [cx * cell + sx, rng() * h, cz * cell + sz];
        else if (u < 0.74) p = [cx * cell + a, rng() * h, cz * cell + half];
        else if (u < 0.87) p = [cx * cell + half, rng() * h, cz * cell + b];
        else p = [cx * cell - half, rng() * h, cz * cell + b];
      }
    }
    tall.position.set(p, i * 3);
    const tint = rng() < orange ? 1 : 0;
    flat.mix[i] = tint;
    tall.mix[i] = isTop ? 1 : tint;
    flat.gain[i] = tall.gain[i] = isTop ? 1.5 : 1.1;
    // x staggers the rise: the centre goes first.
    rand.set([Math.min(1, Math.hypot(gx, gz) / 9) * 0.75 + rng() * 0.25, rng(), rng(), rng()], i * 4);
  }
  return { flat, tall, rand };
};

/** A floor of tens of thousands of points in perspective, rising into columns or blocks, with travelling light. */
export const ParticleField: React.FC<VisualOf<'ParticleField'> & { clock: SceneClock }> = ({ clock, ...v }) => {
  const n = v.count ?? DEFAULT_COUNT.ParticleField;
  const seed = v.seed ?? 4711;
  const shape = v.shape ?? 'columns';
  const { flat, tall, rand } = useMemo(() => buildField(n, shape, v.height ?? 1.5, v.orange ?? 0.3, seed), [n, shape, v.height, v.orange, seed]);
  const { frame, fps } = clock;
  const time = frame / fps;
  const [g0, g1] = v.grow ?? [0.1, 1.6];
  const every = v.waveEvery ?? 1.8;
  const wave = every > 0 ? ((time % every) / every) * 9.5 : -1;
  return (
    <group position={[0, -1.15, -0.6]}>
      <ParticlePoints
        a={flat}
        b={tall}
        seed={seed}
        rand={rand}
        state={{ time, morph: prog(frame, g0 * fps, g1 * fps), wave, opacity: 0.5 + 0.65 * prog(frame, 0, 14), dissolve: dissolveAt(clock, v.dissolve) }}
        look={{
          lit: 0,
          arc: 0,
          size: (v.size ?? 1) * 1.5,
          glow: v.glow ?? 1.2,
          offset: v.offset ? [v.offset[0] * 2, v.offset[1] * 2] : [0, clock.defaultOffset[1] * 0.35],
          drift: 0.004,
          fogStart: 9,
          fogEnd: 19,
          dof: clock.dof,
          focus: clock.focus,
          wind: [2.2, 1.5, 0.4],
        }}
      />
    </group>
  );
};
