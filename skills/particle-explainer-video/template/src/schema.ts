import { z } from 'zod';

const pair = z.tuple([z.number(), z.number()]);
export const MODEL_NAMES = [
  ...(['quantumChandelier', 'coin', 'key', 'lockBox', 'wallet', 'serverRack', 'chainLink'] as const),
  ...(['bank', 'ledger', 'blockChain', 'pickaxe', 'fingerprint', 'hourglass', 'shield', 'phone', 'chip', 'globe', 'anonymous', 'coinStack', 'magnifier', 'scales'] as const),
] as const;
export type ModelName = (typeof MODEL_NAMES)[number];

const modelRef = z.union([
  z.enum(MODEL_NAMES),
  z.string().regex(/^[\w./-]+\.glb$/, 'a built-in model name, or a .glb file name inside public/models'),
]);

const cloud = {
  /** Number of particles. */
  count: z.number().int().min(100).max(60_000).optional(),
  /** Share of orange particles, 0..1. The rest are ivory. */
  orange: z.number().min(0).max(1).optional(),
  /** Particle size multiplier. */
  size: z.number().min(0.2).max(4).optional(),
  /** Glow multiplier. */
  glow: z.number().min(0).max(3).optional(),
  scale: z.number().min(0.1).max(3).optional(),
  /** Screen offset as a fraction of the frame: [right, up]. */
  offset: pair.optional(),
  /** Rotation in degrees, and spin in degrees per second. */
  rotation: z.tuple([z.number(), z.number(), z.number()]).optional(),
  spin: z.number().optional(),
  seed: z.number().int().optional(),
};

const particleModel = z.strictObject({
  type: z.literal('ParticleModel'),
  model: modelRef,
  /** Glyph drawn on the model: coin, phone, chip, anonymous. */
  symbol: z.string().min(1).max(4).optional(),
  ...cloud,
  /** Seconds from scene start when the dust starts and finishes forming the model. */
  assemble: pair.optional(),
  /** Seconds before scene end when it turns to dust. 0 disables. */
  dissolve: z.number().min(0).optional(),
});

const particleMorph = z.strictObject({
  type: z.literal('ParticleMorph'),
  models: z.array(modelRef).min(2).max(5),
  symbol: z.string().min(1).max(4).optional(),
  /** Second at which each morph starts; one value per change. Default: spread evenly. */
  at: z.array(z.number()).optional(),
  morphSec: z.number().min(0.2).optional(),
  ...cloud,
  assemble: pair.optional(),
  dissolve: z.number().min(0).optional(),
});

const particleField = z.strictObject({
  type: z.literal('ParticleField'),
  shape: z.enum(['flat', 'columns', 'blocks']).optional(),
  count: z.number().int().min(1000).max(60_000).optional(),
  orange: z.number().min(0).max(1).optional(),
  size: z.number().min(0.2).max(4).optional(),
  glow: z.number().min(0).max(3).optional(),
  offset: pair.optional(),
  height: z.number().min(0.1).max(4).optional(),
  /** Seconds when the columns rise. */
  grow: pair.optional(),
  /** Seconds between light waves. 0 disables. */
  waveEvery: z.number().min(0).optional(),
  dissolve: z.number().min(0).optional(),
  seed: z.number().int().optional(),
});

const particleNetwork = z.strictObject({
  type: z.literal('ParticleNetwork'),
  /** mesh: everyone linked to their neighbours. hub: everything depends on the centre. */
  layout: z.enum(['mesh', 'hub']).optional(),
  nodes: z.number().int().min(6).max(60).optional(),
  ...cloud,
  assemble: pair.optional(),
  dissolve: z.number().min(0).optional(),
});

const particleChart = z.strictObject({
  type: z.literal('ParticleChart'),
  shape: z.enum(['candles', 'line', 'bars']).optional(),
  /** Invented shape, for an idea such as "prices swing". For real figures use `values`. */
  trend: z.enum(['up', 'down', 'volatile']).optional(),
  values: z.array(z.number()).min(2).max(60).optional(),
  /** Seconds when it draws itself from left to right. */
  grow: pair.optional(),
  ...cloud,
  dissolve: z.number().min(0).optional(),
});

const particleBlocks = z.strictObject({
  type: z.literal('ParticleBlocks'),
  blocks: z.number().int().min(2).max(6).optional(),
  /** Seconds when the blocks arrive one by one. [0, 0]: already linked. */
  grow: pair.optional(),
  /** Second when block number `breakBlock` (default 2) is altered and the later ones come loose. */
  breakAt: z.number().min(0).optional(),
  breakBlock: z.number().int().min(1).optional(),
  ...cloud,
  dissolve: z.number().min(0).optional(),
});

const particleTunnel = z.strictObject({
  type: z.literal('ParticleTunnel'),
  shape: z.enum(['rings', 'data']).optional(),
  count: z.number().int().min(1000).max(60_000).optional(),
  orange: z.number().min(0).max(1).optional(),
  size: z.number().min(0.2).max(4).optional(),
  glow: z.number().min(0).max(3).optional(),
  offset: pair.optional(),
  /** World units per second. */
  speed: z.number().min(0).max(12).optional(),
  /** Overall brightness; about 0.35 behind text. */
  dim: z.number().min(0.05).max(1).optional(),
  seed: z.number().int().optional(),
});

const bigStatement = z.strictObject({
  type: z.literal('BigStatement'),
  lines: z.array(z.string()).min(1).max(6),
  /** Word or phrase shown in orange and largest. */
  accent: z.string(),
  /** Lines appear when the matching words are spoken. */
  exit: z.enum(['dust', 'fade']).optional(),
  exitSec: z.number().min(0.2).optional(),
  y: z.number().min(0).max(1).optional(),
});

const numberReveal = z.strictObject({
  type: z.literal('NumberReveal'),
  value: z.number(),
  from: z.number().optional(),
  decimals: z.number().int().min(0).max(4).optional(),
  prefix: z.string().optional(),
  suffix: z.string().optional(),
  label: z.string().optional(),
  /** Seconds when counting starts and ends. */
  count: pair.optional(),
  y: z.number().min(0).max(1).optional(),
});

const codeReveal = z.strictObject({
  type: z.literal('CodeReveal'),
  text: z.string().min(1).max(160),
  /** Leading characters shown large, e.g. "bc1q". Must be the start of `text`. */
  prefix: z.string().optional(),
  label: z.string().optional(),
  icon: z.enum(['key', 'lock', 'none']).optional(),
  reveal: pair.optional(),
  y: z.number().min(0).max(1).optional(),
});

export const visualSchema = z.discriminatedUnion('type', [
  particleModel,
  particleMorph,
  particleField,
  particleNetwork,
  particleChart,
  particleBlocks,
  particleTunnel,
  bigStatement,
  numberReveal,
  codeReveal,
]);

export const CAMERA_PRESETS = ['static', 'push-in', 'pull-out', 'orbit', 'low-angle', 'crane-down', 'field-glide', 'field-rise'] as const;
const cameraSchema = z.union([
  z.enum(CAMERA_PRESETS),
  z.strictObject({
    preset: z.enum(CAMERA_PRESETS),
    /** Each pair is [scene start, scene end]. Angles in degrees. */
    distance: pair.optional(),
    azimuth: pair.optional(),
    elevation: pair.optional(),
    targetY: pair.optional(),
  }),
]);

export const TRANSITIONS = ['dust', 'push-in', 'rack-focus', 'fade', 'cut'] as const;

export const sceneSchema = z.strictObject({
  id: z.string().regex(/^[a-z0-9-]+$/, 'lower-case letters, digits and dashes only'),
  voice: z.string().min(1),
  caption: z.string().optional(),
  /** Default: true, except when the scene has a BigStatement. */
  showCaption: z.boolean().optional(),
  highlight: z.array(z.string()).optional(),
  preserveCase: z.array(z.string()).optional(),
  visual: z.union([visualSchema, z.array(visualSchema).min(1).max(4)]),
  camera: cameraSchema.optional(),
  enter: z.enum(TRANSITIONS).optional(),
  exit: z.enum(TRANSITIONS).optional(),
  /** Extra seconds held after the voice ends. */
  hold: z.number().min(0).max(10).optional(),
});

export const scriptSchema = z.strictObject({
  $schema: z.string().optional(),
  title: z.string(),
  voice: z
    .strictObject({
      provider: z.enum(['vbee', 'elevenlabs', 'edge', 'silent']).optional(),
      voiceId: z.string().optional(),
      model: z.string().optional(),
      speed: z.number().min(0.5).max(1.9).optional(),
    })
    .optional(),
  music: z
    .strictObject({
      /** File inside public/music. */
      file: z.string(),
      volume: z.number().min(0).max(1).optional(),
      duckTo: z.number().min(0).max(1).optional(),
    })
    .optional(),
  theme: z
    .strictObject({
      /** One extra accent colour, used for captions wrapped in `accentWords`. */
      accent: z.string().regex(/^#[0-9a-fA-F]{6}$/),
      accentWords: z.array(z.string()).min(1),
    })
    .optional(),
  look: z
    .strictObject({
      /** Real bloom through postprocessing. Off by default: slower, and must be test-rendered. */
      bloom: z.boolean().optional(),
      /** Depth of field strength, 0 (off) to 1. Computed in the particle shader. */
      dof: z.number().min(0).max(1).optional(),
    })
    .optional(),
  scenes: z.array(sceneSchema).min(1),
});

type Issue = { code?: string; path: PropertyKey[]; message: string; errors?: Issue[][]; note?: string };
/** Readable schema errors. Zod reports a failed union as "Invalid input"; show the branch that came closest instead. */
export const explainIssues = (issues: Issue[], base: PropertyKey[] = []): string[] =>
  issues.flatMap((i) => {
    const path = [...base, ...i.path];
    const depth = (list: Issue[]) => Math.max(...list.map((x) => x.path.length + (x.errors?.length ? 1 : 0)));
    const branches = (i.errors ?? []).filter((b) => b.length);
    if (branches.length) return explainIssues([...branches].sort((a, b) => depth(b) - depth(a))[0], path);
    const hint = path[path.length - 1] === 'type' ? `unknown visual type, use one of ${visualSchema.options.map((o) => o.shape.type.value).join(', ')}` : i.message;
    return [`${path.join('.') || '(root)'}: ${hint}`];
  });

export type Script = z.infer<typeof scriptSchema>;
export type SceneConfig = z.infer<typeof sceneSchema>;
export type Visual = z.infer<typeof visualSchema>;
export type VisualOf<T extends Visual['type']> = Extract<Visual, { type: T }>;

export const wordsSchema = z.object({
  provider: z.string(),
  voiceId: z.string().nullable(),
  scenes: z.record(
    z.string(),
    z.object({
      /** Exact text that was spoken; used to detect a stale recording. */
      voice: z.string(),
      audio: z.string().nullable(),
      duration: z.number(),
      timing: z.enum(['provider', 'syllables']),
      words: z.array(z.object({ text: z.string(), start: z.number(), end: z.number() })),
    }),
  ),
});
export type WordsFile = z.infer<typeof wordsSchema>;

export const visualsOf = (scene: SceneConfig): Visual[] => (Array.isArray(scene.visual) ? scene.visual : [scene.visual]);
export const captionShown = (scene: SceneConfig) => scene.showCaption ?? !visualsOf(scene).some((v) => v.type === 'BigStatement');

/** Particles a scene draws, counting the defaults. Keep in sync with the components. */
export const DEFAULT_COUNT = { ParticleModel: 26_000, ParticleMorph: 22_000, ParticleField: 22_000, ParticleNetwork: 22_000, ParticleChart: 22_000, ParticleBlocks: 26_000, ParticleTunnel: 16_000, BigStatement: 14_000 } as const;
export const sceneParticles = (scene: SceneConfig): number =>
  visualsOf(scene).reduce((sum, v) => {
    if (v.type === 'BigStatement') return sum + DEFAULT_COUNT.BigStatement;
    if (v.type === 'NumberReveal' || v.type === 'CodeReveal') return sum;
    return sum + (v.count ?? DEFAULT_COUNT[v.type]);
  }, 420);

/** What the viewer recognises as "the same picture". Text scenes do not count, and neither does a dim backdrop. */
export const picturesOf = (scene: SceneConfig): string[] =>
  visualsOf(scene).flatMap((v) => {
    if (v.type === 'ParticleModel') return [v.model];
    if (v.type === 'ParticleMorph') return [...v.models];
    if (v.type === 'ParticleField') return [`field ${v.shape ?? 'columns'}`];
    if (v.type === 'ParticleNetwork') return [`network ${v.layout ?? 'mesh'}`];
    if (v.type === 'ParticleChart') return [`chart ${v.shape ?? 'candles'}`];
    if (v.type === 'ParticleBlocks') return ['blocks'];
    if (v.type === 'ParticleTunnel') return (v.dim ?? 1) <= 0.5 ? [] : [`tunnel ${v.shape ?? 'rings'}`];
    return [];
  });

/**
 * Pictures that come back: more than twice in the video, or again within four scenes.
 * Two neighbouring scenes with the same picture are one continued shot and count once.
 */
export const repeatedPictures = (scenes: SceneConfig[]): string[] => {
  const uses = new Map<string, number[]>();
  scenes.forEach((s, i) => new Set(picturesOf(s)).forEach((p) => uses.set(p, [...(uses.get(p) ?? []), i])));
  const out: string[] = [];
  for (const [picture, at] of uses) {
    const shots = at.filter((i, k) => k === 0 || i !== at[k - 1] + 1);
    const close = shots.some((i, k) => k > 0 && i - shots[k - 1] < 5);
    if (shots.length > 2 || close) out.push(`"${picture}" comes back in ${shots.map((i) => scenes[i].id).join(', ')}`);
  }
  return out;
};
