/** The whole look lives here. Videos never override these values, only `theme.accent` in script.json. */
export const theme = {
  width: 1080,
  height: 1920,
  fps: 30,
  colors: {
    bg: '#0A0806',
    orange: '#F7931A',
    ivory: '#EDE6DA',
    gray: '#6B6256',
  },
  fonts: {
    display: 'PEV Barlow Condensed',
    mono: 'PEV JetBrains Mono',
  },
  /** Horizontal limits for every piece of text. */
  text: { maxWidth: 920, left: 80 },
  caption: {
    maxFont: 112,
    minFont: 80,
    minLines: 2,
    maxLines: 4,
    highlightScale: 1.2,
    /** Baseline of the last line; the reflection sits below it. */
    floorY: 1560,
    lineGap: 1.17,
  },
  grain: { opacity: 0.042, cell: 2 },
  vignette: 0.62,
  timing: { scenePadSec: 0.3, syllablesPerSec: 3 },
  particles: { maxPerScene: 60_000, ambient: 420 },
  camera: { fov: 35, distance: 8 },
} as const;

export const hexToRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

export const rgba = (hex: string, a: number) => {
  const [r, g, b] = hexToRgb(hex).map((v) => Math.round(v * 255));
  return `rgba(${r},${g},${b},${a})`;
};
