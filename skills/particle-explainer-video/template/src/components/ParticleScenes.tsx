import { useMemo } from 'react';
import * as THREE from 'three';
import { clamp01, prog } from '../lib/ease';
import { hashString, mulberry32 } from '../lib/prng';
import { randomAttribute, type Cloud } from '../lib/sample';
import { DEFAULT_COUNT, type VisualOf } from '../schema';
import { assembleAt, dissolveAt, toNdc, turn, type SceneClock } from './ParticleModel';
import { ParticlePoints } from './ParticlePoints';

const empty = (n: number): Cloud => ({ count: n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), mix: new Float32Array(n), gain: new Float32Array(n).fill(1) });
type Clocked<T> = T & { clock: SceneClock };

// ---------------------------------------------------------------- network

const LINK_KEY = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
/** Nodes spread over a ball. `hub`: everything hangs on the centre. `mesh`: everyone is linked to their neighbours. */
export const buildGraph = (layout: 'mesh' | 'hub', nodes: number, seed: number) => {
  const rng = mulberry32(seed);
  const golden = Math.PI * (3 - Math.sqrt(5));
  const pts = Array.from({ length: nodes }, (_, i) => {
    const y = 1 - ((i + 0.5) / nodes) * 2;
    const r = Math.sqrt(1 - y * y);
    const k = layout === 'hub' ? 0.9 + rng() * 0.16 : 0.72 + rng() * 0.36;
    return new THREE.Vector3(Math.cos(i * golden) * r * 1.12 * k, y * 1.3 * k, Math.sin(i * golden) * r * 1.0 * k);
  });
  const links = new Map<string, [number, number]>();
  if (layout === 'hub') {
    pts.push(new THREE.Vector3(0, 0, 0));
    for (let i = 0; i < nodes; i++) links.set(LINK_KEY(i, nodes), [i, nodes]);
  } else
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => [p.distanceTo(q), j] as const).filter(([, j]) => j !== i).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      for (const [, j] of near.slice(0, 3)) links.set(LINK_KEY(i, j), [i, j]);
    });
  return { pts, links: [...links.values()] };
};

const PULSES = 44;
const TRAIL = 18;

/** Nodes and links with signals running along them. */
export const ParticleNetwork: React.FC<Clocked<VisualOf<'ParticleNetwork'>>> = ({ clock, ...v }) => {
  const layout = v.layout ?? 'mesh';
  const nodes = v.nodes ?? (layout === 'hub' ? 18 : 30);
  const count = v.count ?? DEFAULT_COUNT.ParticleNetwork;
  const seed = v.seed ?? hashString(`network:${layout}`);
  const orange = v.orange ?? 0.35;
  const graph = useMemo(() => buildGraph(layout, nodes, seed), [layout, nodes, seed]);
  const cloud = useMemo(() => {
    const rng = mulberry32(seed + 1);
    const c = empty(count);
    const hub = layout === 'hub' ? nodes : -1;
    const lengths = graph.links.map(([a, b]) => graph.pts[a].distanceTo(graph.pts[b]));
    const total = lengths.reduce((s, l) => s + l, 0);
    const onHub = hub >= 0 ? Math.round(count * 0.2) : 0;
    const onNodes = Math.round(count * 0.4);
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      if (i < onHub + onNodes) {
        const k = i < onHub ? hub : (i - onHub) % nodes;
        const y = rng() * 2 - 1;
        const a = rng() * Math.PI * 2;
        const r = Math.sqrt(1 - y * y);
        p.set(Math.cos(a) * r, y, Math.sin(a) * r);
        p.toArray(c.normal, i * 3);
        // A bright core inside a thin shell.
        const shell = rng() < 0.6;
        p.multiplyScalar((k === hub ? 0.3 : 0.07 + (k % 3) * 0.018) * (shell ? 1 : 0.45)).add(graph.pts[k]);
        c.mix[i] = k === hub || k % 3 === 0 ? 1 : shell ? 0 : 1;
        c.gain[i] = k === hub ? 1.1 : 1.15;
      } else {
        let t = rng() * total;
        let l = 0;
        while (l < lengths.length - 1 && t > lengths[l]) t -= lengths[l++];
        p.lerpVectors(graph.pts[graph.links[l][0]], graph.pts[graph.links[l][1]], clamp01(t / lengths[l]));
        c.normal.set([0, 0, 1], i * 3);
        c.mix[i] = rng() < orange ? 1 : 0;
        c.gain[i] = 0.7;
      }
      p.toArray(c.position, i * 3);
    }
    return c;
  }, [graph, count, seed, orange, layout, nodes]);

  const time = clock.frame / clock.fps;
  const pulseRand = useMemo(() => randomAttribute(PULSES * TRAIL, seed + 2), [seed]);
  // Signals are placed per frame from the clock alone: each one repeats its own link at its own pace.
  const pulses = useMemo(() => {
    const c = empty(PULSES * TRAIL);
    c.mix.fill(1);
    const p = new THREE.Vector3();
    for (let k = 0; k < PULSES; k++) {
      const r = mulberry32(seed * 31 + k);
      const [a, b] = graph.links[Math.floor(r() * graph.links.length)];
      const back = r() < 0.5;
      const head = ((time * (0.45 + r() * 0.4) + r()) % 1) * 1.25;
      for (let j = 0; j < TRAIL; j++) {
        const i = k * TRAIL + j;
        const u = clamp01(head - j * 0.013);
        p.lerpVectors(graph.pts[a], graph.pts[b], back ? 1 - u : u).toArray(c.position, i * 3);
        c.gain[i] = head > 1 || head < 0.02 ? 0.01 : 2.1 * (1 - j / TRAIL);
      }
    }
    return c;
  }, [graph, seed, time]);

  const assemble = assembleAt(clock, v.assemble);
  const dissolve = dissolveAt(clock, v.dissolve);
  const look = { size: v.size, glow: v.glow, offset: toNdc(v.offset, clock.defaultOffset), dof: clock.dof, focus: clock.focus };
  return (
    <group rotation={turn(v.rotation, v.spin ?? 12, time)} scale={(v.scale ?? 1) * clock.defaultScale}>
      <ParticlePoints a={cloud} seed={seed} state={{ time, assemble, dissolve }} look={{ ...look, lit: 0.6 }} />
      <ParticlePoints a={pulses} seed={seed + 2} rand={pulseRand} state={{ time, dissolve, opacity: prog(clock.frame, clock.fps * 0.7, clock.fps * 1.3) }} look={{ ...look, lit: 0, drift: 0 }} />
    </group>
  );
};

// ---------------------------------------------------------------- chart

/** Closing prices between 0 and 1. Seeded, and only a shape: it never stands for real data unless `values` is given. */
export const chartSeries = (trend: 'up' | 'down' | 'volatile', n: number, seed: number): number[] => {
  const rng = mulberry32(seed);
  const raw = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1);
    const noise = (rng() - 0.5) * (trend === 'volatile' ? 0.34 : 0.16);
    if (trend === 'up') return 0.12 + 0.72 * t ** 1.4 + noise + 0.07 * Math.sin(t * 11);
    if (trend === 'down') return 0.86 - 0.7 * t ** 0.8 + noise + 0.07 * Math.sin(t * 11);
    return 0.5 + 0.4 * Math.sin(t * 8.6 + 0.4) * (0.65 + 0.5 * t) + noise;
  });
  return normalise(raw);
};
const normalise = (raw: number[]) => {
  const lo = Math.min(...raw);
  const hi = Math.max(...raw);
  return raw.map((v) => (hi === lo ? 0.5 : (v - lo) / (hi - lo)));
};

/** Candles, bars or a line that grow from left to right. */
export const ParticleChart: React.FC<Clocked<VisualOf<'ParticleChart'>>> = ({ clock, ...v }) => {
  const shape = v.shape ?? 'candles';
  const trend = v.trend ?? 'up';
  const count = v.count ?? DEFAULT_COUNT.ParticleChart;
  const seed = v.seed ?? hashString(`chart:${shape}:${trend}`);
  const values = v.values?.join(',') ?? '';
  const { flat, tall, rand } = useMemo(() => {
    const given = values ? values.split(',').map(Number) : null;
    // Bars start at zero so their heights stay honest; lines and candles use the full height.
    const series = given ? (shape === 'bars' ? given.map((x) => Math.max(0, x) / Math.max(...given, 1e-9)) : normalise(given)) : chartSeries(trend, shape === 'line' ? 40 : 15, seed);
    const rng = mulberry32(seed + 1);
    const W = 2.5;
    const H = 2.1;
    const n = series.length;
    const step = W / n;
    const X = (i: number) => -W / 2 + step * (i + 0.5);
    const Y = (u: number) => -H / 2 + (0.06 + 0.94 * u) * H;
    const a = empty(count);
    const b = empty(count);
    const r4 = new Float32Array(count * 4);
    const axis = Math.round(count * 0.08);
    for (let i = 0; i < count; i++) {
      let x: number;
      let y: number;
      let z = (rng() - 0.5) * 0.02;
      let mix = 0;
      let gain = 1;
      let turnOf = -1; // a bar rises as one piece
      if (i < axis) {
        // Dotted grid, four levels.
        x = (rng() - 0.5) * W * 1.04;
        y = -H / 2 + (Math.floor(rng() * 5) / 4) * H;
        gain = 0.55;
      } else if (shape === 'line') {
        const u = rng() * (n - 1);
        const k = Math.floor(u);
        const s = series[k] + (series[Math.min(n - 1, k + 1)] - series[k]) * (u - k);
        x = -W / 2 + (u / (n - 1)) * W;
        const under = rng() < 0.62;
        const d = rng() ** 1.6;
        y = under ? Y(s) - d * (Y(s) + H / 2) : Y(s) + (rng() - 0.5) * 0.035;
        mix = 1;
        gain = under ? 0.75 * (1 - d * 0.5) : 1.5;
      } else {
        const k = Math.floor(rng() * n);
        const open = shape === 'bars' ? 0 : k ? series[k - 1] : series[0] * 0.8;
        const close = series[k];
        turnOf = k / (n - 1);
        const lo = shape === 'bars' ? -H / 2 : Math.min(Y(open), Y(close));
        const hi = Math.max(shape === 'bars' ? -H / 2 + close * H : Y(close), shape === 'bars' ? lo : Y(open), lo + 0.05);
        const half = step * 0.32;
        const sx = (rng() * 2 - 1) * half;
        const sz = (rng() * 2 - 1) * half;
        const q = rng();
        if (shape === 'candles' && q < 0.1) {
          const wick = mulberry32(seed * 7 + k);
          x = X(k);
          y = lo - 0.05 - wick() * 0.14 + rng() * (hi - lo + 0.1 + wick() * 0.28);
          gain = 1.1;
        } else if (q < 0.5) {
          // Outline of the box: this is what makes it readable.
          const side = Math.floor(rng() * 3);
          x = X(k) + (side === 0 ? sx : rng() < 0.5 ? -half : half);
          z = side === 1 ? sz : rng() < 0.5 ? -half : half;
          y = side === 2 ? lo + rng() * (hi - lo) : rng() < 0.5 ? lo : hi;
          gain = 1.25;
        } else {
          x = X(k) + sx;
          z = rng() < 0.5 ? -half : half;
          y = lo + rng() * (hi - lo);
          gain = 0.85;
        }
        mix = shape === 'bars' || close >= open ? 1 : 0;
      }
      b.position.set([x, y, z], i * 3);
      a.position.set([x, i < axis ? y : -H / 2, z], i * 3);
      a.mix[i] = b.mix[i] = mix;
      a.gain[i] = b.gain[i] = gain;
      r4.set([turnOf >= 0 ? turnOf : clamp01((x + W / 2) / W), rng(), rng(), rng()], i * 4);
    }
    return { flat: a, tall: b, rand: r4 };
  }, [shape, trend, count, seed, values]);
  const { frame, fps } = clock;
  const [g0, g1] = v.grow ?? [0.15, 2.2];
  return (
    <group rotation={turn(v.rotation ?? [0, -14, 0], v.spin ?? 6, frame / fps)} scale={(v.scale ?? 1) * clock.defaultScale}>
      <ParticlePoints
        a={flat}
        b={tall}
        seed={seed}
        rand={rand}
        state={{ time: frame / fps, morph: prog(frame, g0 * fps, g1 * fps), opacity: 0.25 + 0.75 * prog(frame, 0, 14), dissolve: dissolveAt(clock, v.dissolve) }}
        look={{ lit: 0, arc: 0, stagger: 2.5, drift: 0.003, size: (v.size ?? 1) * 1.05, glow: v.glow, offset: toNdc(v.offset, clock.defaultOffset), dof: clock.dof, focus: clock.focus }}
      />
    </group>
  );
};

// ---------------------------------------------------------------- blocks

/** Blocks that slide in one after the other and link up. With `breakAt`, one is changed and all later ones come loose. */
export const ParticleBlocks: React.FC<Clocked<VisualOf<'ParticleBlocks'>>> = ({ clock, ...v }) => {
  const blocks = v.blocks ?? 4;
  const count = v.count ?? DEFAULT_COUNT.ParticleBlocks;
  const bad = Math.min(v.breakBlock ?? 2, blocks) - 1;
  const seed = v.seed ?? 2009;
  const c = useMemo(() => {
    const rng = mulberry32(seed);
    const gap = 1.98 / (blocks - 1);
    const size = Math.min(0.58, gap * 0.86);
    const centre = (k: number) => new THREE.Vector3(k % 2 ? 0.42 : -0.42, 1.06 - k * gap, k % 2 ? -0.12 : 0.12);
    const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.22, 0.6, 0));
    const away = empty(count);
    const chain = empty(count);
    const broken = empty(count);
    const arrive = new Float32Array(count * 4);
    const fall = new Float32Array(count * 4);
    const p = new THREE.Vector3();
    const local = new THREE.Vector3();
    const h = size / 2;
    const loose = Array.from({ length: blocks }, (_, k) => {
      const r = mulberry32(seed * 13 + k);
      return {
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5) * 1.7, (r() - 0.5) * 1.4, (k % 2 ? -1 : 1) * (0.35 + r() * 0.5))),
        d: new THREE.Vector3((k % 2 ? 1 : -1) * (0.1 + r() * 0.2), -0.08 - (k - bad) * 0.06, (r() - 0.4) * 0.5),
      };
    });
    const inLinks = Math.round(count * 0.14);
    for (let i = 0; i < count; i++) {
      const link = i < inLinks;
      const k = link ? 1 + (i % (blocks - 1)) : i % blocks;
      const q = rng();
      let inner = false;
      if (link) {
        // Three small rings between block k-1 and block k.
        const a = centre(k - 1);
        const b = centre(k);
        const m = Math.floor(rng() * 3);
        const ang = rng() * Math.PI * 2;
        const dir = b.clone().sub(a).normalize();
        const side = m % 2 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(-dir.y, dir.x, 0);
        p.lerpVectors(a, b, 0.4 + m * 0.1).addScaledVector(dir, Math.cos(ang) * 0.12).addScaledVector(side, Math.sin(ang) * 0.085);
        p.addScaledVector(local.set(rng() - 0.5, rng() - 0.5, rng() - 0.5), 0.03);
      } else {
        inner = q > 0.72;
        const s = inner ? h * 0.4 : h;
        const axis = Math.floor(rng() * 3);
        const e = [rng() < 0.5 ? -s : s, rng() < 0.5 ? -s : s, rng() < 0.5 ? -s : s];
        e[axis] = (rng() * 2 - 1) * s; // on an edge
        if (q > 0.5) e[(axis + 1) % 3] = (rng() * 2 - 1) * s; // on a face
        p.set(e[0], e[1], e[2]).applyQuaternion(tilt).add(centre(k));
      }
      const left = k % 2 ? 1 : -1;
      away.position.set([p.x + left * 2.4, p.y + 0.5, p.z + 1.2], i * 3);
      p.toArray(chain.position, i * 3);
      // The altered block turns, everything after it drifts off; the links in between scatter.
      const moves = k >= bad;
      const g = p.clone();
      if (link && k > bad) g.add(local.set((rng() - 0.5) * 1.1, -0.25 - rng() * 0.7, (rng() - 0.5) * 1.1));
      else if (!link && moves) g.sub(centre(k)).applyQuaternion(loose[k].q).add(centre(k)).add(k === bad ? new THREE.Vector3() : loose[k].d);
      g.toArray(broken.position, i * 3);
      const hot = link || inner || rng() < 0.22;
      away.mix[i] = chain.mix[i] = hot ? 1 : 0;
      broken.mix[i] = k === bad ? 1 : moves ? (rng() < 0.15 ? 1 : 0) : chain.mix[i];
      const gain = link ? 1.1 : inner ? 1.15 : 1;
      away.gain[i] = chain.gain[i] = broken.gain[i] = gain;
      const u = blocks > 1 ? k / (blocks - 1) : 0;
      arrive.set([link ? Math.min(1, u + 0.05) : u, rng(), rng(), rng()], i * 4);
      fall.set([moves ? (k - bad) / Math.max(1, blocks - bad) : 0, rng(), rng(), rng()], i * 4);
    }
    return { away, chain, broken, arrive, fall };
  }, [blocks, count, bad, seed]);
  const { frame, fps } = clock;
  const time = frame / fps;
  const [g0, g1] = v.grow ?? [0.1, 0.5 + blocks * 0.45];
  const broke = v.breakAt !== undefined && frame >= v.breakAt * fps;
  const look = { lit: 0, arc: 0, drift: 0.004, size: v.size, glow: v.glow, offset: toNdc(v.offset, clock.defaultOffset), dof: clock.dof, focus: clock.focus };
  const common = { time, dissolve: dissolveAt(clock, v.dissolve), opacity: prog(frame, 0, 8) };
  return (
    <group rotation={turn(v.rotation, v.spin ?? 5, time)} scale={(v.scale ?? 1) * clock.defaultScale}>
      {broke ? (
        <ParticlePoints key="b" a={c.chain} b={c.broken} seed={seed} rand={c.fall} state={{ ...common, morph: prog(frame, v.breakAt! * fps, (v.breakAt! + 1.1) * fps) }} look={{ ...look, stagger: 0.8 }} />
      ) : (
        <ParticlePoints key="a" a={c.away} b={c.chain} seed={seed} rand={c.arrive} state={{ ...common, morph: g1 <= g0 ? 1 : prog(frame, g0 * fps, g1 * fps) }} look={{ ...look, stagger: 2.2 }} />
      )}
    </group>
  );
};

// ---------------------------------------------------------------- tunnel

const TUNNEL = 26;
/** Flight through a tube of light rings, or through streams of data. Also works as a dim backdrop behind text. */
export const ParticleTunnel: React.FC<Clocked<VisualOf<'ParticleTunnel'>>> = ({ clock, ...v }) => {
  const shape = v.shape ?? 'rings';
  const count = v.count ?? DEFAULT_COUNT.ParticleTunnel;
  const seed = v.seed ?? hashString(`tunnel:${shape}`);
  const orange = v.orange ?? 0.4;
  const cloud = useMemo(() => {
    const rng = mulberry32(seed);
    const c = empty(count);
    const rings = 20;
    const streams = 260;
    for (let i = 0; i < count; i++) {
      let a: number;
      let r: number;
      let z: number;
      if (shape === 'rings') {
        const k = Math.floor(rng() * rings);
        const wall = rng() < 0.3;
        a = wall ? (Math.floor(rng() * 14) / 14) * Math.PI * 2 : rng() * Math.PI * 2;
        z = wall ? rng() * TUNNEL : (k / rings) * TUNNEL + (rng() - 0.5) * 0.05;
        r = 1.15 + (rng() - 0.5) * 0.03;
        c.mix[i] = wall ? 0 : k % 3 === 0 || rng() < orange * 0.4 ? 1 : 0;
        c.gain[i] = wall ? 1 : 1.7;
      } else {
        const k = Math.floor(rng() * streams);
        const s = mulberry32(seed * 17 + k);
        a = s() * Math.PI * 2;
        r = 0.45 + s() ** 0.8 * 2.2;
        z = s() * TUNNEL + rng() ** 1.5 * (0.8 + s() * 2.2);
        c.mix[i] = s() < orange ? 1 : 0;
        c.gain[i] = 1.4;
      }
      c.position.set([Math.cos(a) * r, Math.sin(a) * r * 1.25, z], i * 3);
      c.normal.set([0, 0, 1], i * 3);
    }
    return c;
  }, [shape, count, seed, orange]);
  const { frame, fps } = clock;
  const time = frame / fps;
  return (
    <group rotation={[0, 0, time * 0.12]}>
      <ParticlePoints
        a={cloud}
        seed={seed}
        state={{ time, opacity: prog(frame, 0, 18) * (1 - clock.dissolve), dissolve: 0 }}
        look={{ lit: 0, size: (v.size ?? 1) * 1.1, glow: v.glow, dim: v.dim, offset: toNdc(v.offset, [0, clock.defaultOffset[1] * 0.7]), drift: 0.01, flow: [v.speed ?? 3.2, TUNNEL, TUNNEL - 7.4], fogStart: 11, fogEnd: 26, dof: clock.dof * 0.4, focus: clock.focus }}
      />
    </group>
  );
};
