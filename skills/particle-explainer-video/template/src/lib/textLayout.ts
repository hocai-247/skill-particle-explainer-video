import { theme } from '../theme';

export type Token = { text: string; scale: number; group?: number };
export type Placed = { index: number; text: string; x: number; y: number; size: number; width: number };

let ctx: CanvasRenderingContext2D | null = null;
/** Width of `text` at 1px font size, measured with the real font. Only call after fonts have loaded. */
export const unitWidth = (text: string, family: string = theme.fonts.display, weight = 800) => {
  ctx ??= document.createElement('canvas').getContext('2d')!;
  ctx.font = `${weight} 200px "${family}"`;
  return ctx.measureText(text).width / 200;
};
const SPACE = 0.24;

const lineWidth = (tokens: Token[], from: number, to: number) => {
  let w = 0;
  for (let i = from; i < to; i++) {
    w += unitWidth(tokens[i].text) * tokens[i].scale;
    if (i > from) w += SPACE * Math.max(tokens[i].scale, tokens[i - 1].scale);
  }
  return w;
};

/** Split into `n` lines, as even as possible, avoiding breaks inside a highlighted phrase. Null when it cannot fit. */
const balance = (tokens: Token[], n: number, maxUnits: number): number[] | null => {
  const N = tokens.length;
  if (n > N) return null;
  const ideal = lineWidth(tokens, 0, N) / n;
  const best = Array.from({ length: n + 1 }, () => new Array<number>(N + 1).fill(Infinity));
  const prev = Array.from({ length: n + 1 }, () => new Array<number>(N + 1).fill(-1));
  best[0][0] = 0;
  for (let l = 1; l <= n; l++)
    for (let end = l; end <= N; end++)
      for (let start = l - 1; start < end; start++) {
        if (best[l - 1][start] === Infinity) continue;
        const w = lineWidth(tokens, start, end);
        if (w > maxUnits) continue;
        const g = tokens[start].group;
        const splitsPhrase = start > 0 && g !== undefined && tokens[start - 1].group === g;
        const cost = best[l - 1][start] + ((w - ideal) / ideal) ** 2 + (splitsPhrase ? 0.6 : 0);
        if (cost < best[l][end]) {
          best[l][end] = cost;
          prev[l][end] = start;
        }
      }
  if (best[n][N] === Infinity) return null;
  const cuts = [N];
  for (let l = n, e = N; l > 0; l--) cuts.unshift((e = prev[l][e]));
  return cuts;
};

export const placeLines = (tokens: Token[], cuts: number[], sizes: number[], opts: { centerX: number; lineGap: number }): { words: Placed[]; height: number; baselines: number[] } => {
  const words: Placed[] = [];
  const baselines: number[] = [];
  let y = 0;
  for (let l = 0; l + 1 < cuts.length; l++) {
    const line = tokens.slice(cuts[l], cuts[l + 1]);
    const size = sizes[l];
    const tallest = size * Math.max(...line.map((t) => t.scale));
    y += l === 0 ? tallest : tallest * opts.lineGap;
    baselines.push(y);
    let x = opts.centerX - (lineWidth(tokens, cuts[l], cuts[l + 1]) * size) / 2;
    line.forEach((t, i) => {
      if (i) x += SPACE * Math.max(t.scale, line[i - 1].scale) * size;
      const width = unitWidth(t.text) * t.scale * size;
      words.push({ index: cuts[l] + i, text: t.text, x, y, size: size * t.scale, width });
      x += width;
    });
  }
  return { words, height: y, baselines };
};

/** Largest font that fits the caption in min..max lines. Null when it needs more than one page. */
const fitCaption = (tokens: Token[]) => {
  const c = theme.caption;
  for (let size = c.maxFont; size >= c.minFont; size -= 4) {
    const maxUnits = theme.text.maxWidth / size;
    const first = Math.min(c.minLines, tokens.length);
    for (let n = first; n <= c.maxLines; n++) {
      const cuts = balance(tokens, n, maxUnits);
      if (cuts) return { cuts, size };
    }
  }
  return null;
};

export type CaptionPage = { from: number; to: number; words: Placed[]; height: number };

/** Caption pages of 2 to 4 lines. Long captions are split, preferably after punctuation. */
export const layoutCaption = (tokens: Token[], offset = 0): CaptionPage[] => {
  const fit = fitCaption(tokens);
  if (fit || tokens.length === 1) {
    // A single word wider than the frame shrinks below the minimum instead of overflowing.
    const size = fit?.size ?? theme.text.maxWidth / (unitWidth(tokens[0].text) * tokens[0].scale);
    const cuts = fit?.cuts ?? [0, 1];
    const placed = placeLines(tokens, cuts, cuts.slice(1).map(() => size), { centerX: theme.width / 2, lineGap: theme.caption.lineGap });
    return [{ from: offset, to: offset + tokens.length, words: placed.words.map((w) => ({ ...w, index: w.index + offset })), height: placed.height }];
  }
  const total = lineWidth(tokens, 0, tokens.length);
  let cut = 1;
  let bestCost = Infinity;
  for (let i = 1; i < tokens.length; i++) {
    const share = lineWidth(tokens, 0, i) / total;
    const punct = /[.!?…,;:]["”)]*$/.test(tokens[i - 1].text);
    const inPhrase = tokens[i].group !== undefined && tokens[i].group === tokens[i - 1].group;
    const cost = Math.abs(share - 0.5) - (punct ? 0.22 : 0) + (inPhrase ? 0.4 : 0);
    if (cost < bestCost) {
      bestCost = cost;
      cut = i;
    }
  }
  return [...layoutCaption(tokens.slice(0, cut), offset), ...layoutCaption(tokens.slice(cut), offset + cut)];
};

/** Statement: one shared size for normal lines; a line made only of the accent grows to fill the width. */
export const layoutStatement = (lines: Token[][], isAccent: (t: Token) => boolean, centerY: number) => {
  const tokens = lines.flat();
  const cuts = [0];
  for (const l of lines) cuts.push(cuts[cuts.length - 1] + l.length);
  const fits = lines.map((_, i) => theme.text.maxWidth / lineWidth(tokens, cuts[i], cuts[i + 1]));
  const solo = lines.map((l) => l.every(isAccent));
  const normal = Math.min(170, ...fits.filter((_, i) => !solo[i]));
  const sizes = fits.map((f, i) => (solo[i] ? Math.min(f, 340 / lines[i][0].scale) : normal));
  const placed = placeLines(tokens, cuts, sizes, { centerX: theme.width / 2, lineGap: 1.14 });
  const top = centerY - placed.height / 2;
  return placed.words.map((w) => ({ ...w, y: w.y + top }));
};
