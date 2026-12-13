/**
 * npm run stills -- <slug> [--scene id] [--frames 10,200] [--all]
 * Default: the fullest frame of every scene (all words on screen). --all adds the forming and the leaving frames.
 * Writes out/<slug>/stills/*.png and sheet.png.
 */
import fs from 'node:fs';
import path from 'node:path';
import { renderStill } from '@remotion/renderer';
import { theme } from '../src/theme';
import { openProject, pickGl } from './engine';
import { fail, parseArgs, readScript, ROOT, run } from './lib';

const { flags, rest } = parseArgs();
const slug = rest[0] ?? fail('Usage: npm run stills -- <slug>');
readScript(slug);
const p = await openProject(slug, pickGl(flags.gl));
const shots: { frame: number; name: string }[] = [];
if (flags.frames) for (const f of flags.frames.split(',').map(Number)) shots.push({ frame: f, name: `f${f}` });
else
  for (const s of p.scenes) {
    if (flags.scene && !flags.scene.split(',').includes(s.config.id)) continue;
    const lastWord = Math.round((s.words[s.words.length - 1]?.start ?? 0) * theme.fps);
    // The last word may land after the scene has started to leave; show it as it arrives.
    const full = Math.min(s.frames - 9, Math.max(lastWord + 3, Math.min(s.frames - 18, Math.round(1.6 * theme.fps))));
    if (flags.all) shots.push({ frame: s.from + Math.round(0.4 * theme.fps), name: `${s.index + 1}-${s.config.id}-a` });
    shots.push({ frame: s.from + Math.max(0, full), name: `${s.index + 1}-${s.config.id}-b` });
    if (flags.all) shots.push({ frame: s.from + s.frames - 10, name: `${s.index + 1}-${s.config.id}-c` });
  }
if (!shots.length) fail('Nothing to render: check --scene');
const dir = path.join(ROOT, 'out', slug, 'stills');
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(dir, { recursive: true });
const files: string[] = [];
for (const s of shots) {
  if (s.frame < 0 || s.frame >= p.composition.durationInFrames) fail(`Frame ${s.frame} is outside 0..${p.composition.durationInFrames - 1}`);
  const output = path.join(dir, `${s.name}.png`);
  await renderStill({ ...p.common, composition: p.composition, inputProps: { slug }, frame: s.frame, output, imageFormat: 'png' });
  files.push(output);
  console.log(`  frame ${s.frame} -> ${path.relative(ROOT, output)}`);
}
await p.close();
const cols = flags.all ? 3 : Math.min(3, files.length);
run('ffmpeg', [
  '-y', '-v', 'error',
  ...files.flatMap((f) => ['-i', f]),
  '-filter_complex',
  `${files.map((_, i) => `[${i}]scale=540:-1[s${i}]`).join(';')};${files.map((_, i) => `[s${i}]`).join('')}concat=n=${files.length}:v=1:a=0,tile=${cols}x${Math.ceil(files.length / cols)}:padding=8:color=0x444444`,
  '-frames:v', '1', path.join(dir, 'sheet.png'),
]);
console.log(`Sheet: ${path.relative(ROOT, path.join(dir, 'sheet.png'))}`);
