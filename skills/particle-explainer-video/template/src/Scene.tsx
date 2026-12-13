import { ThreeCanvas } from '@remotion/three';
import { useMemo } from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';
import { AmbientDust, Background, CaptionScrim, Grain, Vignette } from './components/Atmosphere';
import { BigStatement, StatementDust } from './components/BigStatement';
import { BloomLayer } from './components/BloomLayer';
import { CodeReveal } from './components/CodeReveal';
import { KineticCaption, type CaptionWord } from './components/KineticCaption';
import { NumberReveal } from './components/NumberReveal';
import { ParticleField } from './components/ParticleField';
import { ParticleModel, ParticleMorph, type SceneClock } from './components/ParticleModel';
import { ParticleBlocks, ParticleChart, ParticleNetwork, ParticleTunnel } from './components/ParticleScenes';
import { FxLayer, sceneFx } from './components/Transitions';
import type { Models } from './lib/assets';
import { cameraPose } from './lib/camera';
import type { TimedScene } from './lib/timeline';
import { alignCaption, displayCase, markHighlights, tokenize } from './lib/vietnamese';
import { captionShown, visualsOf, type Script } from './schema';
import { theme } from './theme';

const captionWords = (scene: TimedScene, script: Script): CaptionWord[] => {
  const { config } = scene;
  const raw = tokenize(config.caption ?? config.voice);
  const timed = alignCaption(raw, scene.words);
  const { hit } = markHighlights(raw, config.highlight ?? []);
  const accent = script.theme ? markHighlights(raw, script.theme.accentWords).hit : [];
  let group = 0;
  return timed.map((w, i) => {
    if (i && hit[i] !== hit[i - 1]) group++;
    return { ...w, text: displayCase(w.text, config.preserveCase), hot: hit[i], group: hit[i] ? group : undefined, color: accent[i] ? script.theme!.accent : undefined };
  });
};

/** One self-contained scene. Everything below is a function of the local frame and the config. */
export const Scene: React.FC<{ scene: TimedScene; script: Script; models: Models }> = ({ scene, script, models }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  const { config, frames } = scene;
  const visuals = visualsOf(config);
  const withCaption = captionShown(config);
  const words = useMemo(() => captionWords(scene, script), [scene, script]);
  const fx = sceneFx(frame, frames, config.enter, config.exit);
  const hasField = visuals.some((v) => v.type === 'ParticleField');
  const pose = cameraPose(config.camera, hasField, frame / Math.max(1, frames - 1), fx.cameraScale);
  const clock: SceneClock = {
    frame,
    frames,
    fps,
    fromDust: fx.fromDust,
    dissolve: fx.dissolve,
    dof: (script.look?.dof ?? 0.25) * 0.5,
    focus: pose.distance,
    // The subject sits in the upper half when a caption is on screen.
    defaultOffset: [0, withCaption ? 0.47 : 0],
    defaultScale: withCaption ? 0.78 : 1,
  };
  const preserve = config.preserveCase ?? [];

  return (
    <AbsoluteFill style={{ backgroundColor: theme.colors.bg }}>
      <Background />
      <FxLayer fx={fx}>
        <ThreeCanvas width={width} height={height} flat linear camera={{ fov: theme.camera.fov, near: 0.1, far: 60, position: [0, 0, 0] }} gl={{ alpha: true, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}>
          <group position={pose.position} quaternion={pose.quaternion}>
            {visuals.map((v, i) => {
              if (v.type === 'ParticleModel') return <ParticleModel key={i} {...v} clock={clock} models={models} />;
              if (v.type === 'ParticleMorph') return <ParticleMorph key={i} config={v} clock={clock} models={models} />;
              if (v.type === 'ParticleField') return <ParticleField key={i} {...v} clock={clock} />;
              if (v.type === 'ParticleNetwork') return <ParticleNetwork key={i} {...v} clock={clock} />;
              if (v.type === 'ParticleChart') return <ParticleChart key={i} {...v} clock={clock} />;
              if (v.type === 'ParticleBlocks') return <ParticleBlocks key={i} {...v} clock={clock} />;
              if (v.type === 'ParticleTunnel') return <ParticleTunnel key={i} {...v} clock={clock} />;
              return null;
            })}
            <AmbientDust sceneId={config.id} time={frame / fps} focus={pose.distance} />
          </group>
          {visuals.map((v, i) => (v.type === 'BigStatement' ? <StatementDust key={i} {...v} preserve={preserve} frame={frame} frames={frames} /> : null))}
          {script.look?.bloom ? <BloomLayer /> : null}
        </ThreeCanvas>
      </FxLayer>
      {withCaption ? <CaptionScrim /> : null}
      <Vignette />
      {visuals.map((v, i) => {
        if (v.type === 'NumberReveal') return <NumberReveal key={i} {...v} frame={frame} fps={fps} opacity={fx.textOpacity} />;
        if (v.type === 'CodeReveal') return <CodeReveal key={i} {...v} frame={frame} fps={fps} opacity={fx.textOpacity} />;
        if (v.type === 'BigStatement') return <BigStatement key={i} {...v} spoken={scene.words} preserve={preserve} frame={frame} frames={frames} fadeOut={fx.textOpacity} />;
        return null;
      })}
      {withCaption ? <KineticCaption words={words} frame={frame} opacity={fx.textOpacity} /> : null}
      <Grain sceneId={config.id} frame={frame} />
    </AbsoluteFill>
  );
};
