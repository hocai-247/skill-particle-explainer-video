import * as THREE from 'three';
import type { SceneConfig } from '../schema';
import { theme } from '../theme';
import { lerp } from './ease';

type Pair = [number, number];
type Orbit = { distance: Pair; azimuth: Pair; elevation: Pair; targetY: Pair };
const D = theme.camera.distance;

const PRESETS: Record<string, Orbit> = {
  static: { distance: [D, D], azimuth: [0, 0], elevation: [6, 6], targetY: [0, 0] },
  'push-in': { distance: [D * 1.12, D * 0.94], azimuth: [-6, 4], elevation: [8, 4], targetY: [0, 0] },
  'pull-out': { distance: [D * 0.72, D * 1.15], azimuth: [6, -4], elevation: [2, 9], targetY: [0.15, 0] },
  orbit: { distance: [D, D * 0.96], azimuth: [-38, 38], elevation: [10, 6], targetY: [0, 0] },
  'low-angle': { distance: [D * 1.04, D * 0.9], azimuth: [14, -10], elevation: [-16, -9], targetY: [0.05, 0.05] },
  'crane-down': { distance: [D * 1.1, D * 0.94], azimuth: [-10, 8], elevation: [38, 5], targetY: [0.1, 0] },
  'field-glide': { distance: [8.6, 6.8], azimuth: [-9, 7], elevation: [15, 11], targetY: [0, 0] },
  'field-rise': { distance: [7.2, 10.5], azimuth: [10, -8], elevation: [8, 30], targetY: [0.2, -0.3] },
};

export type Pose = { position: [number, number, number]; quaternion: [number, number, number, number]; distance: number };

/** Camera pose as the inverse transform of the world group: pure function of scene progress. */
export const cameraPose = (camera: SceneConfig['camera'], hasField: boolean, t: number, distanceScale: number): Pose => {
  const cfg = typeof camera === 'string' ? { preset: camera } : (camera ?? { preset: hasField ? 'field-glide' : 'push-in' });
  const o: Orbit = { ...PRESETS[cfg.preset], ...Object.fromEntries(Object.entries(cfg).filter(([k, v]) => k !== 'preset' && v !== undefined)) };
  // Gentle ease so the move never starts or stops abruptly.
  const e = t * t * (3 - 2 * t) * 0.5 + t * 0.5;
  const at = (p: Pair) => lerp(p[0], p[1], e);
  const az = THREE.MathUtils.degToRad(at(o.azimuth));
  const el = THREE.MathUtils.degToRad(at(o.elevation));
  const dist = at(o.distance) * distanceScale;
  const target = new THREE.Vector3(0, at(o.targetY), 0);
  const eye = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(dist).add(target);
  const inv = new THREE.Matrix4().lookAt(eye, target, new THREE.Vector3(0, 1, 0)).setPosition(eye).invert();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  inv.decompose(p, q, new THREE.Vector3());
  return { position: p.toArray(), quaternion: q.toArray() as Pose['quaternion'], distance: dist };
};
