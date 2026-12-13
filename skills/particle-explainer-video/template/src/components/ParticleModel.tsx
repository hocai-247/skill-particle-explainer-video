import { useMemo } from 'react';
import type { Models } from '../lib/assets';
import { clamp01, easeInOut, prog } from '../lib/ease';
import { hashString } from '../lib/prng';
import { pairClouds, sampleModel } from '../lib/sample';
import { DEFAULT_COUNT, type VisualOf } from '../schema';
import { ParticlePoints } from './ParticlePoints';

export type SceneClock = { frame: number; frames: number; fps: number; fromDust: boolean; dissolve: number; dof: number; focus: number; defaultOffset: [number, number]; defaultScale: number };

const RAD = Math.PI / 180;
export const turn = (rotation: [number, number, number] | undefined, spin: number, time: number): [number, number, number] => [
  (rotation?.[0] ?? 0) * RAD,
  ((rotation?.[1] ?? 0) + spin * time) * RAD,
  (rotation?.[2] ?? 0) * RAD,
];
export const toNdc = (o: [number, number] | undefined, fallback: [number, number]): [number, number] => (o ? [o[0] * 2, o[1] * 2] : fallback);

export const assembleAt = (c: SceneClock, range?: [number, number]) => {
  if (!range && !c.fromDust) return 1;
  const [a, b] = range ?? [0, 1.25];
  // Start at 8% so frame 0 already shows drifting dust.
  return 0.08 + 0.92 * prog(c.frame, a * c.fps, b * c.fps);
};
export const dissolveAt = (c: SceneClock, sec?: number) => (sec === undefined ? c.dissolve : sec === 0 ? 0 : prog(c.frame, c.frames - 1 - sec * c.fps, c.frames - 1));

/** One object made of particles: forms from dust, can dissolve. Use inside <ThreeCanvas>. */
export const ParticleModel: React.FC<VisualOf<'ParticleModel'> & { clock: SceneClock; models: Models }> = ({ clock, models, ...v }) => {
  const count = v.count ?? DEFAULT_COUNT.ParticleModel;
  const seed = v.seed ?? hashString(`${v.model}:${v.symbol ?? ''}`);
  const cloud = useMemo(() => sampleModel(models(v.model, v.symbol), count, seed, v.orange ?? 0.45), [models, v.model, v.symbol, count, seed, v.orange]);
  const time = clock.frame / clock.fps;
  return (
    <group rotation={turn(v.rotation, v.spin ?? 14, time)} scale={(v.scale ?? 1) * clock.defaultScale}>
      <ParticlePoints
        a={cloud}
        seed={seed}
        state={{ time, assemble: assembleAt(clock, v.assemble), dissolve: dissolveAt(clock, v.dissolve) }}
        look={{ size: v.size, glow: v.glow, offset: toNdc(v.offset, clock.defaultOffset), dof: clock.dof, focus: clock.focus }}
      />
    </group>
  );
};

/** The same particles flow from one model to the next. */
export const ParticleMorph: React.FC<{ config: VisualOf<'ParticleMorph'>; clock: SceneClock; models: Models }> = ({ clock, models, config: v }) => {
  const count = v.count ?? DEFAULT_COUNT.ParticleMorph;
  const key = v.models.join('>');
  const seed = v.seed ?? hashString(key);
  const clouds = useMemo(
    () =>
      pairClouds(
        key.split('>').map((name, i) => sampleModel(models(name, v.symbol), count, seed + i, v.orange ?? 0.5)),
        seed,
      ),
    [models, key, count, seed, v.orange, v.symbol],
  );
  const { frame, fps, frames } = clock;
  const n = clouds.length;
  const dur = (v.morphSec ?? 1) * fps;
  const start = (i: number) => (v.at?.[i] !== undefined ? v.at[i] * fps : ((i + 1) / n) * frames - dur / 2);
  // Which pair is on screen depends only on the frame.
  let seg = 0;
  while (seg < n - 2 && frame >= start(seg + 1)) seg++;
  const morph = easeInOut(clamp01((frame - start(seg)) / dur)) * 0.5 + clamp01((frame - start(seg)) / dur) * 0.5;
  const time = frame / fps;
  return (
    <group rotation={turn(v.rotation, v.spin ?? 14, time)} scale={(v.scale ?? 1) * clock.defaultScale}>
      <ParticlePoints
        a={clouds[seg]}
        b={clouds[seg + 1]}
        seed={seed}
        state={{ time, morph, assemble: assembleAt(clock, v.assemble), dissolve: dissolveAt(clock, v.dissolve) }}
        look={{ size: v.size, glow: v.glow, offset: toNdc(v.offset, clock.defaultOffset), dof: clock.dof, focus: clock.focus }}
      />
    </group>
  );
};
