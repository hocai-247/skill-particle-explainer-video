import { AbsoluteFill } from 'remotion';
import { easeIn, easeOut, lerp, prog } from '../lib/ease';
import type { TRANSITIONS } from '../schema';

export type Transition = (typeof TRANSITIONS)[number];
const ENTER: Record<Transition, number> = { dust: 8, 'push-in': 20, 'rack-focus': 26, fade: 12, cut: 0 };
const EXIT: Record<Transition, number> = { dust: 15, 'push-in': 14, 'rack-focus': 18, fade: 12, cut: 0 };

export type SceneFx = {
  /** Models start as dust when true, already formed when false. */
  fromDust: boolean;
  dissolve: number;
  cameraScale: number;
  blur: number;
  opacity: number;
  textOpacity: number;
};

/** All transition values for one frame. Each scene carries its own ends, so scenes never overlap and can be rendered alone. */
export const sceneFx = (frame: number, frames: number, enter: Transition = 'dust', exit: Transition = 'dust'): SceneFx => {
  const p = prog(frame, 0, ENTER[enter]);
  const last = frames - 1;
  const q = prog(frame, last - EXIT[exit], last);
  return {
    fromDust: enter === 'dust',
    dissolve: exit === 'dust' ? q : 0,
    cameraScale: (enter === 'push-in' ? lerp(1.9, 1, easeOut(p)) : 1) * (exit === 'push-in' ? lerp(1, 0.4, easeIn(q)) : 1),
    blur:
      (enter === 'rack-focus' ? 30 * (1 - easeOut(p)) : enter === 'push-in' ? 10 * (1 - easeOut(p)) : 0) +
      (exit === 'rack-focus' ? 30 * easeIn(q) : exit === 'push-in' ? 14 * easeIn(q) : 0),
    opacity: (enter === 'cut' ? 1 : Math.min(1, p * 1.6 + 0.15)) * (exit === 'cut' || exit === 'dust' ? 1 : 1 - easeIn(q)),
    textOpacity: exit === 'cut' ? 1 : 1 - prog(frame, last - 7, last),
  };
};

/** Applies blur and opacity to the 3D layer. */
export const FxLayer: React.FC<{ fx: SceneFx; children: React.ReactNode }> = ({ fx, children }) => (
  <AbsoluteFill style={{ opacity: fx.opacity, filter: fx.blur > 0.05 ? `blur(${fx.blur.toFixed(2)}px)` : undefined }}>{children}</AbsoluteFill>
);
