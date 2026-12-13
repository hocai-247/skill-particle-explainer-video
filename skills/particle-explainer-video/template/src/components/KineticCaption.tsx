import { useMemo } from 'react';
import { AbsoluteFill } from 'remotion';
import { easeOut, prog } from '../lib/ease';
import { layoutCaption, type CaptionPage, type Placed } from '../lib/textLayout';
import type { TimedWord } from '../lib/vietnamese';
import { rgba, theme } from '../theme';

export type CaptionWord = TimedWord & { hot: boolean; group?: number; color?: string };

export const wordStyle = (w: Placed, color: string, glow: boolean): React.CSSProperties => ({
  position: 'absolute',
  left: w.x,
  // The font's ascent is exactly 1em, so a 1.2 line box puts the baseline at top + 1em.
  top: w.y - w.size,
  fontFamily: theme.fonts.display,
  fontWeight: 800,
  fontSize: w.size,
  lineHeight: 1.2,
  whiteSpace: 'pre',
  color,
  textShadow: glow ? `0 0 ${w.size * 0.16}px ${rgba(color, 0.55)}, 0 0 ${w.size * 0.5}px ${rgba(color, 0.35)}` : '0 2px 18px rgba(0,0,0,0.75)',
});

const Page: React.FC<{ page: CaptionPage; words: CaptionWord[]; frame: number; reflected?: boolean }> = ({ page, words, frame, reflected }) => {
  const top = theme.caption.floorY - page.height;
  return (
    <>
      {page.words.map((w) => {
        const word = words[w.index];
        const start = word.start * theme.fps;
        const t = prog(frame, start - 2, start + 5);
        if (t <= 0) return null;
        const e = easeOut(t);
        const blur = reflected ? 0 : (1 - e) * 9;
        return (
          <span
            key={w.index}
            style={{
              ...wordStyle({ ...w, y: w.y + top }, word.color ?? (word.hot ? theme.colors.orange : theme.colors.ivory), !reflected && (word.hot || Boolean(word.color))),
              opacity: e,
              translate: `0px ${(1 - e) * 24}px`,
              scale: String(word.hot ? 1 + (1 - easeOut(prog(frame, start, start + 9))) * 0.14 : 1),
              filter: blur > 0.1 ? `blur(${blur.toFixed(2)}px)` : undefined,
            }}
          >
            {w.text}
          </span>
        );
      })}
    </>
  );
};

/** 2 to 4 lines in the lower half, word by word, standing on a glossy floor. */
export const KineticCaption: React.FC<{ words: CaptionWord[]; frame: number; opacity: number }> = ({ words, frame, opacity }) => {
  const pages = useMemo(
    () => layoutCaption(words.map((w) => ({ text: w.text, scale: w.hot || w.color ? theme.caption.highlightScale : 1, group: w.group }))),
    [words],
  );
  const starts = pages.map((p) => words[p.from].start * theme.fps - 3);
  let i = 0;
  while (i < pages.length - 1 && frame >= starts[i + 1]) i++;
  const page = pages[i];
  const out = i < pages.length - 1 ? 1 - prog(frame, starts[i + 1] - 4, starts[i + 1]) : 1;
  const floor = theme.caption.floorY + 26;
  const fromBottom = theme.height - floor;
  const mask = `linear-gradient(to top, transparent ${fromBottom}px, rgba(0,0,0,0.9) ${fromBottom + 1}px, rgba(0,0,0,0.3) ${fromBottom + 100}px, transparent ${fromBottom + 165}px)`;
  return (
    <AbsoluteFill style={{ opacity: opacity * out }}>
      <AbsoluteFill style={{ transform: 'scaleY(-1)', transformOrigin: `50% ${floor}px`, filter: 'blur(3px)', opacity: 0.34 }}>
        <AbsoluteFill style={{ maskImage: mask, WebkitMaskImage: mask }}>
          <Page page={page} words={words} frame={frame} reflected />
        </AbsoluteFill>
      </AbsoluteFill>
      <Page page={page} words={words} frame={frame} />
    </AbsoluteFill>
  );
};
