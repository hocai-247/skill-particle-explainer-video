import { useThree } from '@react-three/fiber';
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Cloud } from '../lib/sample';
import { randomAttribute } from '../lib/sample';
import { hexToRgb, theme } from '../theme';

/** Everything that changes over time. Always computed from the current frame by the caller. */
export type CloudState = {
  /** 0 dust, 1 formed. */
  assemble?: number;
  /** 0 formed, 1 gone with the wind. */
  dissolve?: number;
  /** 0 cloud A, 1 cloud B. */
  morph?: number;
  /** Local time in seconds. */
  time: number;
  opacity?: number;
  /** Radius of the light ring travelling from the origin on the XZ plane. Negative: off. */
  wave?: number;
};

export type CloudLook = {
  size?: number;
  glow?: number;
  /** 1: shaded by its normals, 0: flat (fields, text dust). */
  lit?: number;
  /** Screen offset in NDC, [right, up]. */
  offset?: [number, number];
  dof?: number;
  focus?: number;
  /** Wind for dissolve, world units. */
  wind?: [number, number, number];
  /** Wander radius of the starting dust. */
  dustRadius?: number;
  /** 1: particles swing around the centre while morphing, 0: straight lines. */
  arc?: number;
  /** Idle drift in world units. */
  drift?: number;
  /** Distance where particles start fading to the background. 0: off. */
  fogStart?: number;
  fogEnd?: number;
  /** How far apart particles with rand.x 0 and 1 start their morph. Higher: more one after the other. */
  stagger?: number;
  /** Endless movement along z: [speed, length of the loop, z shift]. */
  flow?: [number, number, number];
  /** Overall brightness, for a backdrop behind text. */
  dim?: number;
};

const vertexShader = /* glsl */ `
attribute vec3 aPosB;
attribute vec3 aNormalB;
attribute vec4 aRand;
attribute float aMix;
attribute float aMixB;
attribute float aGain;
uniform float uAssemble, uDissolve, uMorph, uTime, uSize, uLit, uDof, uFocus, uHalo, uOpacity, uPixelRatio;
uniform float uArc, uWave, uDust, uDrift, uFogStart, uFogEnd, uStagger;
uniform vec2 uOffset;
uniform vec3 uWind, uOrange, uIvory, uFlow;
varying vec3 vColor;
varying float vAlpha;

vec3 swirl(vec3 p, float t) {
  return vec3(
    sin(p.y * 2.1 + t) + 0.5 * sin(p.z * 4.3 - t * 1.3),
    sin(p.z * 1.9 - t * 0.9) + 0.5 * sin(p.x * 4.7 + t * 1.1),
    sin(p.x * 2.3 + t * 0.7) + 0.5 * sin(p.y * 3.9 - t)
  );
}

void main() {
  float fade = uOpacity;

  // Morph: staggered, with an arc so particles travel around the centre.
  float m = clamp(uMorph * (1.0 + uStagger) - aRand.x * uStagger, 0.0, 1.0);
  m = m * m * (3.0 - 2.0 * m);
  vec3 p = mix(position, aPosB, m);
  vec3 n = mix(normal, aNormalB, m);
  float tint = mix(aMix, aMixB, m);
  float arc = sin(m * 3.14159265) * uArc;
  if (arc > 0.001) {
    float a = arc * (0.5 + aRand.y * 0.7);
    p.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * p.xz;
    p += (aRand.yzw - 0.5) * 0.55 * arc;
  }

  if (uFlow.y > 0.0) p.z = mod(p.z + uFlow.x * uTime, uFlow.y) - uFlow.z;
  p += uDrift * sin(uTime * vec3(1.1, 1.3, 0.9) + aRand.xyz * 6.2831853);

  // Assemble: dust spirals in, bottom first.
  float h = clamp((p.y + 1.4) / 2.8, 0.0, 1.0);
  float at = clamp(uAssemble * 1.9 - (aRand.x * 0.5 + h * 0.4), 0.0, 1.0);
  at = 1.0 - pow(1.0 - at, 3.0);
  if (at < 0.9999) {
    vec3 dir = normalize(aRand.yzw - 0.5 + 1e-4);
    vec3 from = p * 0.35 + dir * uDust * (0.45 + aRand.x * 0.75);
    from += swirl(from * 0.6, uTime * 0.5) * 0.25;
    float a = (1.0 - at) * (1.2 + aRand.y);
    from.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * from.xz;
    p = mix(from, p, at);
    fade *= mix(0.3, 1.0, at * at);
  }

  // Dissolve: wind front crossing left to right, plus turbulence.
  float dt = clamp(uDissolve * 2.0 - (clamp((p.x + 1.2) / 2.4, 0.0, 1.0) * 0.6 + aRand.z * 0.4), 0.0, 1.0);
  if (dt > 0.0) {
    p += uWind * dt * dt * (0.6 + aRand.w * 0.9);
    p += swirl(p * 1.3 + aRand.xyz, uTime * 0.8) * 0.32 * dt;
    fade *= 1.0 - smoothstep(0.2, 1.0, dt);
  }

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  float dist = max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
  gl_Position.xy += uOffset * gl_Position.w;

  // Light from upper left; back-facing particles stay faint so the shape reads as solid.
  float solid = uLit * at * (1.0 - dt) * (1.0 - arc * 0.8);
  vec3 vn = normalize(normalMatrix * n + vec3(0.0, 0.0, 1e-5));
  float facing = dot(vn, normalize(-mv.xyz));
  float shade = 0.3 + 0.85 * max(0.0, dot(vn, normalize(vec3(-0.45, 0.65, 0.65))));
  shade += 0.5 * pow(1.0 - abs(facing), 3.0);
  shade *= facing < 0.0 ? 0.22 : 1.0;
  float bright = mix(0.75, shade, solid) * mix(1.0, aGain, at);

  if (uWave >= 0.0) {
    float ring = abs(length(p.xz) - uWave);
    float w = exp(-ring * ring * 5.0);
    bright *= 1.0 + w * 2.2;
    tint = max(tint, smoothstep(0.35, 0.8, w));
  }
  if (uFogEnd > 0.0) fade *= 1.0 - smoothstep(uFogStart, uFogEnd, dist);
  // A looping tunnel wraps right at the lens: fade it out there.
  if (uFlow.y > 0.0) fade *= smoothstep(0.7, 2.6, dist);

  // Size in pixels. Depth of field widens the sprite and spreads its light.
  float base = uSize * uPixelRatio * (0.65 + aRand.y * 0.7) * aGain * 8.0 / dist;
  float coc = uDof * uPixelRatio * 26.0 * abs(dist - uFocus) / dist;
  float size = base + coc;
  float alpha = fade * bright * pow(base / max(size, 1e-3), 1.5);
  // Below ~2px a moving point would twinkle: keep the size, lower the light instead.
  float minSize = 2.2 * uPixelRatio;
  if (size < minSize) { alpha *= (size * size) / (minSize * minSize); size = minSize; }
  if (uHalo > 0.5) {
    if (aRand.w > 0.14) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); size = 0.0; }
    size = size * 8.0 + 10.0 * uPixelRatio;
    alpha *= 0.085;
  }
  gl_PointSize = min(size, 190.0 * uPixelRatio);
  vColor = mix(uIvory, uOrange, tint);
  vAlpha = alpha;
}`;

const fragmentShader = /* glsl */ `
uniform float uHalo;
varying vec3 vColor;
varying float vAlpha;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  if (r >= 1.0 || vAlpha < 0.002) discard;
  float a = uHalo > 0.5 ? exp(-r * r * 4.0) * (1.0 - r) : pow(1.0 - r * r, 1.6);
  a *= vAlpha;
  // Premultiplied additive: light adds up, and the canvas stays composable over the page background.
  gl_FragColor = vec4(vColor * a, a * max(vColor.r, max(vColor.g, vColor.b)));
}`;

const makeMaterial = (halo: boolean) =>
  new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    uniforms: {
      uAssemble: { value: 1 },
      uDissolve: { value: 0 },
      uMorph: { value: 0 },
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uWave: { value: -1 },
      uArc: { value: 1 },
      uSize: { value: 4 },
      uLit: { value: 1 },
      uDof: { value: 0 },
      uFocus: { value: theme.camera.distance },
      uHalo: { value: halo ? 1 : 0 },
      uPixelRatio: { value: 1 },
      uDust: { value: 2.4 },
      uDrift: { value: 0.006 },
      uFogStart: { value: 0 },
      uFogEnd: { value: 0 },
      uStagger: { value: 0.45 },
      uFlow: { value: new THREE.Vector3() },
      uOffset: { value: new THREE.Vector2() },
      uWind: { value: new THREE.Vector3(2.4, 0.7, 0.8) },
      // Additive overlap pushes orange towards yellow, so the sprite starts a little redder than theme orange.
      uOrange: { value: new THREE.Vector3(0.97, 0.47, 0.055) },
      uIvory: { value: new THREE.Vector3(...hexToRgb(theme.colors.ivory)).multiplyScalar(0.8) },
    },
  });

/** The single particle renderer used by every component. Must be inside <ThreeCanvas>. */
export const ParticlePoints: React.FC<{ a: Cloud; b?: Cloud; seed: number; rand?: Float32Array; state: CloudState; look?: CloudLook }> = ({ a, b, seed, rand, state, look = {} }) => {
  const dpr = useThree((s) => s.viewport.dpr);
  const geometry = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const to = b ?? a;
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
    g.setAttribute('aPosB', new THREE.BufferAttribute(to.position, 3));
    g.setAttribute('aNormalB', new THREE.BufferAttribute(to.normal, 3));
    g.setAttribute('aMix', new THREE.BufferAttribute(a.mix, 1));
    g.setAttribute('aMixB', new THREE.BufferAttribute(to.mix, 1));
    g.setAttribute('aGain', new THREE.BufferAttribute(a.gain, 1));
    g.setAttribute('aRand', new THREE.BufferAttribute(rand ?? randomAttribute(a.count, seed), 4));
    return g;
  }, [a, b, seed, rand]);
  const core = useMemo(() => makeMaterial(false), []);
  const halo = useMemo(() => makeMaterial(true), []);
  useLayoutEffect(() => () => geometry.dispose(), [geometry]);
  useLayoutEffect(
    () => () => {
      core.dispose();
      halo.dispose();
    },
    [core, halo],
  );

  // Layout effects run before @remotion/three draws the frame, so uniforms are always in sync.
  useLayoutEffect(() => {
    for (const m of [core, halo]) {
      const u = m.uniforms;
      u.uAssemble.value = state.assemble ?? 1;
      u.uDissolve.value = state.dissolve ?? 0;
      u.uMorph.value = state.morph ?? 0;
      u.uTime.value = state.time;
      u.uWave.value = state.wave ?? -1;
      u.uOpacity.value = (state.opacity ?? 1) * (look.dim ?? 1) * (m === halo ? (look.glow ?? 1) : 1);
      u.uSize.value = 3.3 * (look.size ?? 1);
      u.uLit.value = look.lit ?? 1;
      u.uDof.value = look.dof ?? 0;
      u.uFocus.value = look.focus ?? theme.camera.distance;
      u.uPixelRatio.value = dpr;
      u.uArc.value = look.arc ?? 1;
      u.uDust.value = look.dustRadius ?? 2.4;
      u.uDrift.value = look.drift ?? 0.006;
      u.uFogStart.value = look.fogStart ?? 0;
      u.uFogEnd.value = look.fogEnd ?? 0;
      u.uStagger.value = look.stagger ?? 0.45;
      u.uFlow.value.set(...(look.flow ?? [0, 0, 0]));
      u.uOffset.value.set(...(look.offset ?? [0, 0]));
      u.uWind.value.set(...(look.wind ?? [2.4, 0.7, 0.8]));
    }
  });

  return (
    <>
      <points geometry={geometry} material={halo} frustumCulled={false} renderOrder={0} />
      <points geometry={geometry} material={core} frustumCulled={false} renderOrder={1} />
    </>
  );
};
