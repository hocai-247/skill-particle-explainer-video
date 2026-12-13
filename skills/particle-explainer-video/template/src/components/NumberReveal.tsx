import { AbsoluteFill } from 'remotion';
import { easeOut, lerp, prog } from '../lib/ease';
import { unitWidth } from '../lib/textLayout';
import { displayCase, formatNumber } from '../lib/vietnamese';
import type { VisualOf } from '../schema';
import { rgba, theme } from '../theme';

const text = (size: number, color: string): React.CSSProperties => ({ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: size, lineHeight: 1.2, color, whiteSpace: 'pre', textAlign: 'center' });
const fit = (s: string, max: number, width: number) => Math.min(max, width / unitWidth(s));

/** A large glowing number that counts up. Digits sit in fixed cells, so the number does not jitter. */
export const NumberReveal: React.FC<VisualOf<'NumberReveal'> & { frame: number; fps: number; opacity: number }> = ({ frame, fps, opacity, ...v }) => {
  const decimals = v.decimals ?? 0;
  const [c0, c1] = v.count ?? [0.15, 1.35];
  const t = prog(frame, c0 * fps, c1 * fps);
  const shown = formatNumber(t >= 1 ? v.value : lerp(v.from ?? 0, v.value, easeOut(t)), decimals);
  const digit = Math.max(...Array.from('0123456789', (d) => unitWidth(d)));
  const widest = [formatNumber(v.value, decimals), formatNumber(v.from ?? 0, decimals)].reduce((a, b) => (b.length > a.length ? b : a));
  const units = [...`${v.prefix ?? ''}${widest}`].reduce((s, ch) => s + (/\d/.test(ch) ? digit : unitWidth(ch)), 0);
  const size = Math.min(400, theme.text.maxWidth / units);
  const enter = easeOut(prog(frame, c0 * fps - 4, c0 * fps + 8));
  // One pulse of light when the count lands.
  const hit = frame >= c1 * fps ? Math.exp(-(frame - c1 * fps) / 9) : 0;
  const glow = 0.55 + hit * 0.45;
  const label = v.label ? displayCase(v.label) : null;
  const suffix = v.suffix ? displayCase(v.suffix) : null;
  return (
    <AbsoluteFill style={{ opacity: opacity * enter }}>
      <div style={{ position: 'absolute', left: 0, width: theme.width, top: (v.y ?? 0.3) * theme.height, translate: '0 -50%', scale: String((0.86 + 0.14 * enter) * (1 + hit * 0.04)) }}>
        {label ? <div style={text(fit(label, 76, theme.text.maxWidth), theme.colors.ivory)}>{label}</div> : null}
        <div
          style={{
            ...text(size, theme.colors.orange),
            lineHeight: 1,
            textShadow: `0 0 ${size * 0.07}px ${rgba(theme.colors.orange, glow)}, 0 0 ${size * 0.28}px ${rgba(theme.colors.orange, glow * 0.7)}, 0 0 ${size * 0.7}px ${rgba(theme.colors.orange, glow * 0.45)}`,
          }}
        >
          {[...`${v.prefix ?? ''}${shown}`].map((ch, i) => (
            <span key={i} style={{ display: 'inline-block', width: /\d/.test(ch) ? digit * size : undefined }}>
              {ch}
            </span>
          ))}
        </div>
        {suffix ? <div style={text(fit(suffix, 150, theme.text.maxWidth), theme.colors.ivory)}>{suffix}</div> : null}
      </div>
    </AbsoluteFill>
  );
};
