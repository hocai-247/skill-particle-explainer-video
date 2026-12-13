import { useMemo } from 'react';
import * as THREE from 'three';
import { AbsoluteFill } from 'remotion';
import { easeOut, prog } from '../lib/ease';
import { hashString, mulberry32 } from '../lib/prng';
import type { Cloud } from '../lib/sample';
import { layoutStatement, type Placed } from '../lib/textLayout';
import { alignCaption, displayCase, markHighlights, tokenize, type TimedWord } from '../lib/vietnamese';
import { DEFAULT_COUNT, type VisualOf } from '../schema';
import { theme } from '../theme';
import { wordStyle } from './KineticCaption';
import { ParticlePoints } from './ParticlePoints';

type Props = VisualOf<'BigStatement'>;
const ACCENT_SCALE = 1.4;

const layout = (v: Props, preserve: string[]) => {
  const lines = v.lines.map((l) => tokenize(l));
  const flat = lines.flat();
  const { hit } = markHighlights(flat, [v.accent]);
  let k = 0;
  const tokens = lines.map((l) => l.map((text) => ({ text: displayCase(text, preserve), scale: hit[k++] ? ACCENT_SCALE : 1 })));
  return { flat, hit, placed: layoutStatement(tokens, (t) => t.scale === ACCENT_SCALE, (v.y ?? 0.47) * theme.height) };
};

const exitRange = (v: Props, frames: number): [number, number] => {
  const last = frames - 1;
  return [last - (v.exitSec ?? 0.9) * theme.fps, last];
};

/** Very large words in the middle of the frame. */
export const BigStatement: React.FC<Props & { spoken: TimedWord[]; preserve: string[]; frame: number; frames: number; fadeOut: number }> = ({ spoken, preserve, frame, frames, fadeOut, ...v }) => {
  const key = JSON.stringify([v.lines, v.accent, v.y, preserve]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const { flat, hit, placed } = useMemo(() => layout(v, preserve), [key]);
  const times = useMemo(() => alignCaption(flat, spoken), [flat, spoken]);
  const [x0] = exitRange(v, frames);
  const dust = (v.exit ?? 'dust') === 'dust';
  const opacity = dust ? 1 - prog(frame, x0, x0 + 6) : fadeOut;
  return (
    <AbsoluteFill style={{ opacity }}>
      {placed.map((w) => {
        const start = times[w.index].start * theme.fps;
        const t = prog(frame, start - 2, start + 6);
        if (t <= 0) return null;
        const e = easeOut(t);
        const blur = (1 - e) * 14;
        return (
          <span
            key={w.index}
            style={{
              ...wordStyle(w, hit[w.index] ? theme.colors.orange : theme.colors.ivory, hit[w.index]),
              opacity: e,
              scale: String(1 + (1 - e) * (hit[w.index] ? 0.35 : 0.16)),
              filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : undefined,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </AbsoluteFill>
  );
};

const VIEW_H = 2 * theme.camera.distance * Math.tan(THREE.MathUtils.degToRad(theme.camera.fov / 2));

/** Rasterise the laid-out words and scatter particles over them, in the same place on screen. */
const textCloud = (placed: Placed[], hit: boolean[], seed: number): Cloud => {
  const step = 3;
  const w = Math.ceil(theme.width / step);
  const h = Math.ceil(theme.height / step);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const px: number[] = [];
  for (const pass of [0, 1]) {
    ctx.clearRect(0, 0, w, h);
    for (const p of placed) {
      if (hit[p.index] !== Boolean(pass)) continue;
      ctx.font = `800 ${p.size / step}px "${theme.fonts.display}"`;
      ctx.fillText(p.text, p.x / step, p.y / step);
    }
    const { data } = ctx.getImageData(0, 0, w, h);
    for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 110) px.push(i % w, Math.floor(i / w), pass);
  }
  const n = DEFAULT_COUNT.BigStatement;
  const rng = mulberry32(seed);
  const unit = VIEW_H / theme.height;
  const c: Cloud = { count: n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), mix: new Float32Array(n), gain: new Float32Array(n).fill(1) };
  for (let i = 0; i < n; i++) {
    const k = Math.floor((rng() * px.length) / 3) * 3;
    c.position.set([((px[k] + rng()) * step - theme.width / 2) * unit, (theme.height / 2 - (px[k + 1] + rng()) * step) * unit, 0], i * 3);
    c.mix[i] = px[k + 2];
  }
  return c;
};

/** The statement turning to dust. Lives in the scene's 3D layer, outside the camera rig. */
export const StatementDust: React.FC<Props & { preserve: string[]; frame: number; frames: number }> = ({ preserve, frame, frames, ...v }) => {
  const key = JSON.stringify([v.lines, v.accent, v.y, preserve]);
  const seed = hashString(key);
  const cloud = useMemo(() => {
    const { hit, placed } = layout(v, preserve);
    return textCloud(placed, hit, seed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const [x0, x1] = exitRange(v, frames);
  if (v.exit === 'fade') return null;
  return (
    <group position={[0, 0, -theme.camera.distance]}>
      <ParticlePoints
        a={cloud}
        seed={seed}
        state={{ time: frame / theme.fps, opacity: prog(frame, x0, x0 + 4) * 0.95, dissolve: 0.96 * prog(frame, x0 + 2, x1) }}
        look={{ lit: 0, size: 1.5, glow: 0.9, drift: 0, wind: [0.95, 0.8, 1.4] }}
      />
    </group>
  );
};
