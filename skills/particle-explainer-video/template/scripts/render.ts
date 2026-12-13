/**
 * npm run render -- <slug> [--scene id,id] [--force] [--gl angle|swangle] [--concurrency N] [--out file.mp4]
 * Each scene is rendered to its own segment and cached by content, then joined with `ffmpeg -c copy`.
 * Editing one scene therefore re-renders only that scene. The sound track is exported separately, in one piece.
 */
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { renderMedia, renderStill } from '@remotion/renderer';
import { theme } from '../src/theme';
import { checkProject } from './check';
import { codeHash, openProject, pickConcurrency, pickGl } from './engine';
import { fail, parseArgs, ROOT, run } from './lib';

const { flags, rest } = parseArgs();
const slug = rest[0] ?? fail('Usage: npm run render -- <slug>');
const t0 = Date.now();
const check = checkProject(slug);
for (const w of check.warnings) console.log(`WARN  ${w}`);
if (check.errors.length) fail(`\n  ${check.errors.join('\n  ')}`);

const gl = pickGl(flags.gl);
const concurrency = pickConcurrency(gl, flags.concurrency);
const outDir = path.join(ROOT, 'out', slug);
const segDir = path.join(outDir, 'segments');
fs.mkdirSync(segDir, { recursive: true });
const final = path.resolve(flags.out ?? path.join(outDir, `${slug}.mp4`));
const CRF = 18;
const code = codeHash();
const { script } = check;

const forced = flags.scene?.split(',') ?? [];
for (const id of forced) if (!script.scenes.some((s) => s.id === id)) fail(`--scene ${id}: no such scene`);

const p = await openProject(slug, gl);
const segments = p.scenes.map((s) => {
  // Only what the picture depends on. `from` is left out: moving a scene in time does not change its frames.
  const key = JSON.stringify([code, gl, CRF, s.config, s.words, s.frames, script.look, script.theme]);
  const hash = crypto.createHash('sha1').update(key).digest('hex').slice(0, 12);
  return { scene: s, file: path.join(segDir, `${s.config.id}-${hash}.mp4`) };
});

const fresh = new Map<string, Buffer>();
/**
 * Share of 8x8 blocks that look different. Block means remove grain and compression noise, and the median
 * removes the even 2/255 darkening of the RGB to TV-range conversion.
 */
const blocksChanged = (a: Buffer, b: Buffer) => {
  const { width, height } = theme;
  const diffs: number[] = [];
  for (let by = 0; by < height; by += 8)
    for (let bx = 0; bx < width; bx += 8) {
      let d = 0;
      for (let y = by; y < by + 8; y++) for (let i = (y * width + bx) * 3, end = i + 24; i < end; i++) d += a[i] - b[i];
      diffs.push(d / 192);
    }
  const median = [...diffs].sort((x, y) => x - y)[diffs.length >> 1];
  return diffs.filter((d) => Math.abs(d - median) > 8).length / diffs.length;
};
/** A page's first frame must look like the same frame drawn later in a run, otherwise the first frames of every tab are wrong. */
const assertMatchesStill = (file: string, frame: number, id: string) => {
  const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `select=eq(n\\,${frame})`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout;
  if (raw.length !== theme.width * theme.height * 3) fail(`${id}: could not decode frame ${frame} of the segment`);
  const d = blocksChanged(raw, fresh.get(id)!) * 100;
  if (flags.verbose) console.log(`  ${id}: ${d.toFixed(2)}% of blocks differ between video and a fresh page`);
  if (!(d < 0.5)) fail(`${id}: frame ${frame} of the segment does not match a freshly drawn page (${d.toFixed(1)}% of the picture differs). A layer is missing on the first frame of each tab.`);
};

/**
 * The same frame drawn by two fresh pages must match; if not, render tabs disagree and the video flickers.
 * Chrome's GPU text blur rounds a few edge pixels differently by 1/255, so that much is allowed and nothing more.
 */
const assertRepeatable = async (frame: number, id: string) => {
  const shot = async (n: number) => {
    const png = path.join(segDir, `repeat-${n}.png`);
    await renderStill({ ...p.common, composition: p.composition, inputProps: { slug }, frame, output: png, imageFormat: 'png', logLevel: 'error' });
    const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }).stdout;
    fs.rmSync(png);
    if (raw.length !== theme.width * theme.height * 3) fail(`${id}: could not read back frame ${frame}`);
    return raw;
  };
  const a = await shot(1);
  fresh.set(id, a);
  const b = await shot(2);
  let changed = 0;
  let worst = 0;
  for (let i = 0; i < a.length; i += 3) {
    const d = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
    if (d) changed++;
    if (d > worst) worst = d;
  }
  if (worst > 2 || changed > (theme.width * theme.height) / 2000) {
    await p.close();
    fail(`${id}: frame ${frame} came out different twice (${changed} pixels, up to ${worst}/255). Something is not derived from the frame or a seed.`);
  }
};

let rendered = 0;
for (const { scene, file } of segments) {
  const id = scene.config.id;
  if (fs.existsSync(file) && !flags.force && !forced.includes(id)) {
    console.log(`  ${id}: cached`);
    continue;
  }
  const t = Date.now();
  const probe = Math.floor(scene.frames * 0.5);
  await assertRepeatable(scene.from + probe, id);
  const tmp = `${file}.part.mp4`;
  await renderMedia({
    ...p.common,
    composition: p.composition,
    inputProps: { slug },
    codec: 'h264',
    crf: CRF,
    x264Preset: 'medium',
    pixelFormat: 'yuv420p',
    colorSpace: 'bt709',
    imageFormat: 'jpeg',
    jpegQuality: 95,
    muted: true,
    concurrency,
    frameRange: [scene.from, scene.from + scene.frames - 1],
    outputLocation: tmp,
    overwrite: true,
    logLevel: 'error',
  });
  assertMatchesStill(tmp, probe, id);
  fs.renameSync(tmp, file);
  rendered += scene.frames;
  console.log(`  ${id}: ${scene.frames} frames in ${((Date.now() - t) / 1000).toFixed(1)}s`);
}

const hasSound = p.scenes.some((s) => s.audio) || Boolean(script.music);
const sound = path.join(outDir, 'sound.wav');
if (hasSound) {
  await renderMedia({ ...p.common, composition: p.composition, inputProps: { slug, audioOnly: true }, codec: 'wav', outputLocation: sound, overwrite: true, concurrency, logLevel: 'error' });
}
await p.close();

const list = path.join(segDir, 'list.txt');
fs.writeFileSync(list, segments.map((s) => `file '${s.file.replace(/'/g, "'\\''")}'`).join('\n'));
fs.mkdirSync(path.dirname(final), { recursive: true });
run('ffmpeg', [
  '-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list,
  ...(hasSound ? ['-i', sound, '-map', '0:v', '-map', '1:a', '-c:a', 'aac', '-b:a', '192k', '-shortest'] : ['-map', '0:v']),
  '-c:v', 'copy', '-movflags', '+faststart', final,
]);
const live = new Set(segments.map((s) => path.basename(s.file)));
for (const f of fs.readdirSync(segDir)) if (f.endsWith('.mp4') && !live.has(f)) fs.rmSync(path.join(segDir, f));

// --- Verify the finished file, not the intention ---
const problems: string[] = [];
const info = JSON.parse(run('ffprobe', ['-v', 'error', '-count_packets', '-show_entries', 'stream=codec_type,codec_name,width,height,avg_frame_rate,nb_read_packets,pix_fmt', '-of', 'json', final]).stdout) as { streams: Record<string, string | number>[] };
const v = info.streams.find((s) => s.codec_type === 'video')!;
const expected = p.composition.durationInFrames;
if (Number(v.nb_read_packets) !== expected) problems.push(`${v.nb_read_packets} frames instead of ${expected}`);
if (v.width !== theme.width || v.height !== theme.height) problems.push(`size ${v.width}x${v.height}`);
if (v.avg_frame_rate !== `${theme.fps}/1`) problems.push(`frame rate ${v.avg_frame_rate}`);
if (hasSound && !info.streams.some((s) => s.codec_type === 'audio')) problems.push('no audio stream');

/** Dropped or blank layers: a frame whose brightness leaves both neighbours while they agree with each other. Counting digits stay under 1. */
const yavg = [...run('ffmpeg', ['-v', 'error', '-i', final, '-vf', 'scale=270:480,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-', '-f', 'null', '-']).stdout.matchAll(/YAVG=([\d.]+)/g)].map((m) => Number(m[1]));
const cuts = new Set(p.scenes.map((s) => s.from));
const spikes: number[] = [];
for (let i = 1; i < yavg.length - 1; i++) {
  if (cuts.has(i) || cuts.has(i + 1)) continue;
  const [a, b, c] = [yavg[i - 1], yavg[i], yavg[i + 1]];
  if (Math.min(Math.abs(b - a), Math.abs(b - c)) > 1.5 && (b - a) * (b - c) > 0 && Math.abs(a - c) < Math.abs(b - a) / 2) spikes.push(i);
}
if (yavg.length !== expected) problems.push(`brightness check read ${yavg.length} of ${expected} frames`);
if (spikes.length) problems.push(`possible flicker at frames ${spikes.slice(0, 12).join(', ')}`);

const secs = (Date.now() - t0) / 1000;
console.log(`\n${path.relative(process.cwd(), final)}  ${(fs.statSync(final).size / 1e6).toFixed(1)} MB, ${(expected / theme.fps).toFixed(2)}s of video`);
console.log(`Rendered ${rendered} of ${expected} frames in ${secs.toFixed(0)}s (gl=${gl}, concurrency=${concurrency})`);
if (problems.length) fail(`The file was written but did not pass:\n  ${problems.join('\n  ')}`);
console.log('Checks passed: repeatable frames, frame count, size, frame rate, audio, no brightness spikes.');
