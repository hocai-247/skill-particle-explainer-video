import { Audio } from '@remotion/media';
import { AbsoluteFill, Sequence, staticFile } from 'remotion';
import { useAssets } from './lib/assets';
import { lerp, prog } from './lib/ease';
import type { TimedScene } from './lib/timeline';
import { visualsOf, type Script } from './schema';
import { Scene } from './Scene';
import { theme } from './theme';

export type VideoProps = {
  slug: string;
  /** Skip all visuals: used by scripts/render.ts to export the sound track quickly. */
  audioOnly?: boolean;
  script?: Script;
  scenes?: TimedScene[];
};

/** Music level at an absolute frame: ducked while anyone speaks, with short ramps. */
export const musicVolume = (frame: number, scenes: TimedScene[], total: number, volume: number, duckTo: number) => {
  const ramp = 9;
  let speech = 0;
  for (const s of scenes) {
    if (!s.audio) continue;
    const a = s.from;
    const b = s.from + s.speechEnd;
    speech = Math.max(speech, Math.min(prog(frame, a - ramp, a), 1 - prog(frame, b, b + ramp)));
  }
  return lerp(volume, duckTo, speech) * prog(frame, 0, 15) * (1 - prog(frame, total - 30, total - 1));
};

const Visuals: React.FC<{ script: Script; scenes: TimedScene[] }> = ({ script, scenes }) => {
  const names = scenes.flatMap((s) => visualsOf(s.config).flatMap((v) => (v.type === 'ParticleModel' ? [v.model] : v.type === 'ParticleMorph' ? v.models : [])));
  const models = useAssets(names);
  if (!models) return null;
  return (
    <>
      {scenes.map((s) => (
        <Sequence key={s.config.id} name={s.config.id} from={s.from} durationInFrames={s.frames}>
          <Scene scene={s} script={script} models={models} />
        </Sequence>
      ))}
    </>
  );
};

export const Video: React.FC<VideoProps> = ({ slug, script, scenes, audioOnly }) => {
  if (!script || !scenes) throw new Error('Timeline missing: calculateMetadata did not run');
  const total = scenes.reduce((n, s) => n + s.frames, 0);
  const music = script.music;
  return (
    <AbsoluteFill style={{ backgroundColor: theme.colors.bg }}>
      {audioOnly ? null : <Visuals script={script} scenes={scenes} />}
      {scenes.map((s) =>
        s.audio ? (
          <Sequence key={s.config.id} name={`voice ${s.config.id}`} from={s.from} durationInFrames={s.frames} layout="none">
            <Audio src={staticFile(`${slug}/${s.audio}`)} />
          </Sequence>
        ) : null,
      )}
      {music ? <Audio loop src={staticFile(`music/${music.file}`)} volume={(f) => musicVolume(f, scenes, total, music.volume ?? 0.35, music.duckTo ?? 0.1)} /> : null}
    </AbsoluteFill>
  );
};
