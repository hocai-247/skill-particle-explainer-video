import { useLayoutEffect, useMemo, useRef } from 'react';
import { AbsoluteFill } from 'remotion';
import { hashString, mulberry32 } from '../lib/prng';
import type { Cloud } from '../lib/sample';
import { rgba, theme } from '../theme';
import { ParticlePoints } from './ParticlePoints';

export const Background: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% 38%, #17110B 0%, ${theme.colors.bg} 62%)`, backgroundColor: theme.colors.bg }} />
);

export const Vignette: React.FC = () => (
  <AbsoluteFill style={{ background: `radial-gradient(95% 75% at 50% 46%, rgba(0,0,0,0) 45%, rgba(0,0,0,${theme.vignette}) 100%)` }} />
);

/** Darkens the floor behind the caption so text keeps its contrast over particles. */
export const CaptionScrim: React.FC = () => (
  <AbsoluteFill
    style={{
      background: `linear-gradient(to bottom, ${rgba(theme.colors.bg, 0)} 48%, ${rgba(theme.colors.bg, 0.78)} 62%, ${rgba(theme.colors.bg, 0.86)} 84%, ${rgba(theme.colors.bg, 0.7)} 100%)`,
    }}
  />
);

/** Film grain, redrawn from a seed every frame. The seed uses the scene id and the local frame, so a scene renders the same on its own. */
export const Grain: React.FC<{ sceneId: string; frame: number }> = ({ sceneId, frame }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  const w = theme.width / theme.grain.cell;
  const h = theme.height / theme.grain.cell;
  useLayoutEffect(() => {
    const ctx = ref.current!.getContext('2d')!;
    const img = ctx.createImageData(w, h);
    const px = new Uint32Array(img.data.buffer);
    let s = (hashString(sceneId) ^ Math.imul(frame + 1, 0x9e3779b1)) >>> 0 || 1;
    for (let i = 0; i < px.length; i++) {
      s ^= s << 13;
      s ^= s >>> 17;
      s ^= s << 5;
      const v = s & 255;
      px[i] = (255 << 24) | (v << 16) | (v << 8) | v;
    }
    ctx.putImageData(img, 0, 0);
  }, [sceneId, frame, w, h]);
  return (
    <AbsoluteFill style={{ opacity: theme.grain.opacity, mixBlendMode: 'screen', pointerEvents: 'none' }}>
      <canvas ref={ref} width={w} height={h} style={{ width: theme.width, height: theme.height }} />
    </AbsoluteFill>
  );
};

/** A few hundred out-of-focus motes around the subject. */
export const AmbientDust: React.FC<{ sceneId: string; time: number; focus: number }> = ({ sceneId, time, focus }) => {
  const seed = hashString(`${sceneId}:ambient`);
  const cloud = useMemo<Cloud>(() => {
    const n = theme.particles.ambient;
    const rng = mulberry32(seed);
    const c: Cloud = { count: n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), mix: new Float32Array(n), gain: new Float32Array(n) };
    for (let i = 0; i < n; i++) {
      c.position.set([(rng() - 0.5) * 5.5, (rng() - 0.5) * 7, (rng() - 0.6) * 8], i * 3);
      c.normal.set([0, 0, 1], i * 3);
      c.mix[i] = rng() < 0.6 ? 1 : 0;
      c.gain[i] = 0.5 + rng() * 0.6;
    }
    return c;
  }, [seed]);
  return <ParticlePoints a={cloud} seed={seed} state={{ time: time * 0.35, opacity: 0.85 }} look={{ lit: 0, size: 1.3, glow: 1, dof: 0.5, focus, drift: 0.16 }} />;
};
