import { AbsoluteFill } from 'remotion';
import { easeInOut, easeOut, prog } from '../lib/ease';
import { hashString, mulberry32 } from '../lib/prng';
import { unitWidth } from '../lib/textLayout';
import { displayCase } from '../lib/vietnamese';
import type { VisualOf } from '../schema';
import { rgba, theme } from '../theme';

const ICONS = {
  key: ['M100 74 m-46 0 a46 46 0 1 0 92 0 a46 46 0 1 0 -92 0', 'M100 74 m-18 0 a18 18 0 1 0 36 0 a18 18 0 1 0 -36 0', 'M90 119 L90 262 L110 262 L110 119', 'M110 248 L146 248 L146 228 L110 228', 'M110 210 L136 210 L136 192 L110 192'],
  lock: ['M48 130 h104 a12 12 0 0 1 12 12 v96 a12 12 0 0 1 -12 12 h-104 a12 12 0 0 1 -12 -12 v-96 a12 12 0 0 1 12 -12', 'M62 130 V92 a38 38 0 0 1 76 0 V130', 'M100 178 m-13 0 a13 13 0 1 0 26 0 a13 13 0 1 0 -26 0', 'M100 191 V220'],
};

const OutlineIcon: React.FC<{ icon: 'key' | 'lock'; t: number; height: number }> = ({ icon, t, height }) => (
  <svg viewBox="20 10 160 270" style={{ height, overflow: 'visible', filter: `drop-shadow(0 0 10px ${rgba(theme.colors.orange, 0.8)}) drop-shadow(0 0 34px ${rgba(theme.colors.orange, 0.5)})` }}>
    {ICONS[icon].map((d, i) => {
      const p = easeInOut(Math.min(1, Math.max(0, t * 1.5 - i * 0.12)));
      return <path key={i} d={d} pathLength={1} fill="none" stroke={theme.colors.orange} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1.1" strokeDashoffset={1 - p} opacity={p > 0 ? 1 : 0} />;
    })}
  </svg>
);

/** An address or hash revealed character by character, with a large prefix and an optional outline icon over it. */
export const CodeReveal: React.FC<VisualOf<'CodeReveal'> & { frame: number; fps: number; opacity: number }> = ({ frame, fps, opacity, ...v }) => {
  const prefix = v.prefix && v.text.startsWith(v.prefix) ? v.prefix : '';
  const rest = v.text.slice(prefix.length);
  const [r0, r1] = v.reveal ?? [0.1, 1.6];
  const total = v.text.length;
  // Runs past the last character so its flash also cools down.
  const head = Math.max(0, ((frame - r0 * fps) / ((r1 - r0) * fps)) * (total + 1));
  const mono = unitWidth('0', theme.fonts.mono, 700);
  const perLine = rest.length <= 14 ? Math.max(8, rest.length) : rest.length <= 48 ? 13 : 16;
  const restSize = Math.min(104, theme.text.maxWidth / (perLine * mono));
  const prefixSize = prefix ? Math.min(270, theme.text.maxWidth / (prefix.length * mono)) : 0;
  const lines: string[] = [];
  for (let i = 0; i < rest.length; i += perLine) lines.push(rest.slice(i, i + perLine));
  const tick = Math.floor(frame / 2);
  const scramble = (i: number) => '0123456789abcdefghjkmnpqrstuvwxyz'[Math.floor(mulberry32(hashString(`${i}:${tick}`))() * 33)];

  const char = (ch: string, i: number, big: boolean) => {
    const done = head >= i + 1;
    const near = !done && head > i - 3;
    const flash = done ? Math.exp(-(head - i - 1) / 3) : 0;
    const color = big ? theme.colors.orange : flash > 0.15 ? theme.colors.orange : theme.colors.ivory;
    return (
      <span
        key={i}
        style={{
          color: done ? color : theme.colors.gray,
          opacity: done ? 1 : near ? 0.8 : 0,
          textShadow: big && done ? `0 0 22px ${rgba(theme.colors.orange, 0.7)}, 0 0 80px ${rgba(theme.colors.orange, 0.45)}` : flash > 0.15 ? `0 0 18px ${rgba(theme.colors.orange, flash)}` : undefined,
        }}
      >
        {done ? ch : near ? scramble(i) : ch}
      </span>
    );
  };
  const base: React.CSSProperties = { fontFamily: theme.fonts.mono, fontWeight: 700, whiteSpace: 'pre', fontVariantLigatures: 'none' };
  const icon = v.icon ?? 'none';
  const iconT = prog(frame, (r0 + (r1 - r0) * 0.55) * fps, (r1 + 0.5) * fps);
  const dim = icon === 'none' ? 1 : 1 - 0.5 * easeOut(iconT);
  const label = v.label ? displayCase(v.label) : null;
  return (
    <AbsoluteFill style={{ opacity }}>
      <div style={{ position: 'absolute', left: 0, width: theme.width, top: (v.y ?? 0.3) * theme.height, translate: '0 -50%' }}>
        {label ? (
          <div style={{ fontFamily: theme.fonts.display, fontWeight: 800, fontSize: Math.min(64, theme.text.maxWidth / unitWidth(label)), lineHeight: 1.3, color: theme.colors.ivory, textAlign: 'center', whiteSpace: 'pre', opacity: easeOut(prog(frame, 0, 10)) }}>{label}</div>
        ) : null}
        {prefix ? <div style={{ ...base, fontSize: prefixSize, lineHeight: 1.1, textAlign: 'center' }}>{[...prefix].map((c, i) => char(c, i, true))}</div> : null}
        <div style={{ position: 'relative' }}>
          <div style={{ ...base, fontSize: restSize, lineHeight: 1.22, width: perLine * mono * restSize, margin: '0 auto', opacity: dim }}>
            {lines.map((l, n) => (
              <div key={n}>{[...l].map((c, i) => char(c, prefix.length + n * perLine + i, false))}</div>
            ))}
          </div>
          {icon !== 'none' ? (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', rotate: icon === 'key' ? '-32deg' : undefined }}>
              <OutlineIcon icon={icon} t={iconT} height={Math.max(440, lines.length * restSize * 1.22 * 1.3)} />
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
