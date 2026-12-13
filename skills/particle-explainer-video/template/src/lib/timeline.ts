import { theme } from '../theme';
import type { SceneConfig, Script, WordsFile } from '../schema';
import { syllables, syllableTiming, tokenize, type TimedWord } from './vietnamese';

export type TimedScene = {
  index: number;
  config: SceneConfig;
  from: number;
  frames: number;
  /** Frame where speech ends, local to the scene. */
  speechEnd: number;
  audio: string | null;
  words: TimedWord[];
};

export const silentScene = (voice: string) => {
  const tokens = tokenize(voice);
  const n = tokens.reduce((s, t) => s + Math.max(0.5, syllables(t)), 0);
  const duration = Math.max(0.8, n / theme.timing.syllablesPerSec);
  return { duration, words: syllableTiming(tokens, 0, duration) };
};

/** Pure: same script + words always give the same timeline. Scenes without a recording use the silent estimate. */
export const buildTimeline = (script: Script, words: WordsFile | null): TimedScene[] => {
  let from = 0;
  return script.scenes.map((config, index) => {
    const rec = words?.scenes[config.id];
    const usable = rec && rec.voice === config.voice ? rec : null;
    const timing = usable ?? { ...silentScene(config.voice), audio: null };
    const speechEnd = Math.ceil(timing.duration * theme.fps);
    const frames = Math.ceil((timing.duration + theme.timing.scenePadSec + (config.hold ?? 0)) * theme.fps);
    const scene: TimedScene = { index, config, from, frames, speechEnd, audio: timing.audio, words: timing.words };
    from += frames;
    return scene;
  });
};

export const totalFrames = (t: TimedScene[]) => t.reduce((s, x) => s + x.frames, 0);
