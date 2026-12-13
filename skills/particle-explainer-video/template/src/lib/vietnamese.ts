/** Text helpers shared by the TTS script (Node) and the composition (browser). No DOM, no Node APIs. */
export type TimedWord = { text: string; start: number; end: number };

/** Split on whitespace; a token that is only punctuation is glued to the previous word. */
export const tokenize = (text: string): string[] => {
  const out: string[] = [];
  for (const raw of text.normalize('NFC').split(/\s+/).filter(Boolean)) {
    if (!/[\p{L}\p{N}]/u.test(raw) && out.length) out[out.length - 1] += ` ${raw}`;
    else out.push(raw);
  }
  return out;
};

/** Comparison key: NFC, lower case, letters and digits only. */
export const keyOf = (s: string) => s.normalize('NFC').toLocaleLowerCase('vi').replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Upper-case for display. Codes that mix digits with lower case (bc1q, 0x3f) keep their case,
 * as does anything listed in `preserve`.
 */
export const displayCase = (token: string, preserve: string[] = []): string => {
  const t = token.normalize('NFC');
  if (preserve.some((p) => keyOf(p) === keyOf(t))) return t;
  if (/\d/.test(t) && /[a-z]/.test(t) && /^[\x21-\x7e]+$/.test(t) && /^(0x|bc1|[a-z]+\d)/.test(t)) return t;
  return t.toLocaleUpperCase('vi');
};

const groupSyllables = (n: number, hasHigher: boolean): number => {
  const h = Math.floor(n / 100);
  const t = Math.floor((n % 100) / 10);
  const u = n % 10;
  let s = 0;
  if (h || hasHigher) s += 2; // "hai tram"
  if (t) s += t === 1 ? 1 : 2; // "muoi" / "hai muoi"
  else if (u && (h || hasHigher)) s += 1; // "linh"
  if (u) s += 1;
  return s;
};

/** How many syllables a Vietnamese voice needs for an integer. */
export const numberSyllables = (value: number): number => {
  if (value === 0) return 1;
  const groups: number[] = [];
  for (let v = Math.floor(value); v > 0; v = Math.floor(v / 1000)) groups.push(v % 1000);
  let s = 0;
  for (let i = groups.length - 1; i >= 0; i--) {
    if (!groups[i]) continue;
    s += groupSyllables(groups[i], i < groups.length - 1) + (i ? 1 : 0);
  }
  return s;
};

/** Spoken length of one token. Vietnamese words are one syllable each; numbers and codes are longer. */
export const syllables = (token: string): number => {
  const t = token.normalize('NFC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}%]+$/gu, '');
  if (!t) return 0;
  const pct = t.endsWith('%') ? 2 : 0;
  const num = t.replace(/%$/, '');
  if (/^\d{1,3}([.,]\d{3})+$/.test(num) || /^\d+$/.test(num)) return numberSyllables(Number(num.replace(/[.,]/g, ''))) + pct;
  if (/^\d+[.,]\d+$/.test(num)) {
    const [a, b] = num.split(/[.,]/);
    return numberSyllables(Number(a)) + 1 + numberSyllables(Number(b)) + pct;
  }
  if (/\d/.test(num)) return Math.min(12, num.length); // bc1q, SHA256: spelled out
  if (/^[A-Z]{2,5}$/.test(num) && !/[AEIOUY]/.test(num)) return num.length; // BTC, NFT
  if (/^[\x00-\x7f]+$/.test(num) && num.length > 6) {
    return Math.max(1, (num.toLowerCase().match(/[aeiouy]+/g) ?? []).length); // bitcoin, blockchain
  }
  return 1;
};

export const pauseAfter = (token: string): number => (/[.!?…:]["”)]*$/.test(token) ? 1.4 : /[,;–—]["”)]*$/.test(token) ? 0.7 : 0);

/**
 * Split [start, end] over tokens by syllable count. `silences` are real pauses measured in the audio:
 * when there are enough of them they pin the punctuation boundaries.
 */
export const syllableTiming = (
  tokens: string[],
  start: number,
  end: number,
  silences: { start: number; end: number }[] = [],
): TimedWord[] => {
  const breaks = tokens.map((t, i) => (i < tokens.length - 1 && pauseAfter(t) > 0 ? i : -1)).filter((i) => i >= 0);
  const inner = silences.filter((s) => s.start > start + 0.05 && s.end < end - 0.05);
  if (breaks.length && inner.length >= breaks.length) {
    const chosen = [...inner]
      .sort((a, b) => b.end - b.start - (a.end - a.start))
      .slice(0, breaks.length)
      .sort((a, b) => a.start - b.start);
    const out: TimedWord[] = [];
    let from = 0;
    let t0 = start;
    breaks.forEach((b, k) => {
      out.push(...spread(tokens.slice(from, b + 1), t0, chosen[k].start));
      from = b + 1;
      t0 = chosen[k].end;
    });
    out.push(...spread(tokens.slice(from), t0, end));
    return out;
  }
  return spread(tokens, start, end);
};

const spread = (tokens: string[], start: number, end: number): TimedWord[] => {
  const w = tokens.map((t) => Math.max(0.5, syllables(t)));
  const p = tokens.map((t, i) => (i < tokens.length - 1 ? pauseAfter(t) : 0));
  const total = w.reduce((a, b) => a + b, 0) + p.reduce((a, b) => a + b, 0);
  const unit = (end - start) / total;
  let t = start;
  return tokens.map((text, i) => {
    const s = t;
    const e = s + w[i] * unit;
    t = e + p[i] * unit;
    return { text, start: s, end: e };
  });
};

/** Map provider chunks (characters, words or phrases with times) onto our tokens. Null when the texts differ. */
export const mapChunksToTokens = (chunks: TimedWord[], tokens: string[]): TimedWord[] | null => {
  const chars: { c: string; start: number; end: number }[] = [];
  for (const ch of chunks) {
    const k = [...keyOf(ch.text)];
    const d = (ch.end - ch.start) / Math.max(1, k.length);
    k.forEach((c, i) => chars.push({ c, start: ch.start + i * d, end: ch.start + (i + 1) * d }));
  }
  let pos = 0;
  const out: TimedWord[] = [];
  for (const token of tokens) {
    const k = [...keyOf(token)];
    if (!k.length) return null;
    for (let i = 0; i < k.length; i++) if (chars[pos + i]?.c !== k[i]) return null;
    out.push({ text: token, start: chars[pos].start, end: chars[pos + k.length - 1].end });
    pos += k.length;
  }
  return pos === chars.length ? out : null;
};

/**
 * Times for caption tokens that may differ from the spoken text ("22.000" vs "hai muoi hai nghin").
 * Equal words are anchors (longest common subsequence); gaps are filled by syllable count.
 */
export const alignCaption = (caption: string[], spoken: TimedWord[]): TimedWord[] => {
  if (!caption.length) return [];
  if (!spoken.length) return caption.map((text) => ({ text, start: 0, end: 0 }));
  const a = caption.map(keyOf);
  const b = spoken.map((w) => keyOf(w.text));
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      L[i][j] = a[i] && a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out: TimedWord[] = [];
  let i = 0;
  let j = 0;
  const flush = (i1: number, j1: number) => {
    if (i1 > i) {
      const t0 = j1 > j ? spoken[j].start : (out[out.length - 1]?.end ?? spoken[0].start);
      const t1 = j1 > j ? spoken[j1 - 1].end : (spoken[j1]?.start ?? spoken[spoken.length - 1].end);
      out.push(...spread(caption.slice(i, i1), t0, Math.max(t0, t1)));
    }
    i = i1;
    j = j1;
  };
  let x = 0;
  let y = 0;
  while (x < a.length && y < b.length) {
    if (a[x] && a[x] === b[y] && L[x][y] === L[x + 1][y + 1] + 1) {
      flush(x, y);
      out.push({ text: caption[x], start: spoken[y].start, end: spoken[y].end });
      x++;
      y++;
      i = x;
      j = y;
    } else if (L[x + 1][y] >= L[x][y + 1]) x++;
    else y++;
  }
  flush(a.length, b.length);
  return out;
};

/** Mark caption tokens covered by a highlight phrase. Returns unmatched phrases too, so the checker can report them. */
export const markHighlights = (tokens: string[], phrases: string[]) => {
  const keys = tokens.map(keyOf);
  const hit = tokens.map(() => false);
  const missed: string[] = [];
  for (const phrase of phrases) {
    const p = tokenize(phrase).map(keyOf).filter(Boolean);
    let found = false;
    for (let i = 0; p.length && i + p.length <= keys.length; i++) {
      if (p.every((k, n) => keys[i + n] === k)) {
        p.forEach((_, n) => (hit[i + n] = true));
        found = true;
      }
    }
    if (!found) missed.push(phrase);
  }
  return { hit, missed };
};

/** 22000 -> "22.000" without Intl, so the output never depends on the machine's locale data. */
export const formatNumber = (value: number, decimals = 0, locale: 'vi' | 'en' = 'vi') => {
  const [int, frac] = Math.abs(value).toFixed(decimals).split('.');
  const group = int.replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'vi' ? '.' : ',');
  return `${value < 0 ? '-' : ''}${group}${frac ? (locale === 'vi' ? ',' : '.') + frac : ''}`;
};
