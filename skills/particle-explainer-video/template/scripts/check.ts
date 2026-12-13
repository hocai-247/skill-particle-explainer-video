/** npm run check -- <slug>   Static checks before spending time on a render. Exits 1 on any error. */
import fs from 'node:fs';
import path from 'node:path';
import { captionShown, MODEL_NAMES, picturesOf, repeatedPictures, sceneParticles, visualsOf } from '../src/schema';
import { buildTimeline, totalFrames } from '../src/lib/timeline';
import { keyOf, markHighlights, tokenize } from '../src/lib/vietnamese';
import { theme } from '../src/theme';
import { fail, parseArgs, probeDuration, readScript, readWords, ROOT } from './lib';

export const checkProject = (slug: string) => {
  const script = readScript(slug);
  const words = readWords(slug);
  const errors: string[] = [];
  const warnings: string[] = [];
  const dir = path.join(ROOT, 'public', slug);
  if (!words) errors.push(`no voice timing yet: run "npm run tts -- ${slug}" (add --provider silent for no voice)`);
  if (script.music && !fs.existsSync(path.join(ROOT, 'public/music', script.music.file))) errors.push(`public/music/${script.music.file} does not exist`);

  for (const s of script.scenes) {
    const e = (m: string) => errors.push(`${s.id}: ${m}`);
    const w = (m: string) => warnings.push(`${s.id}: ${m}`);
    const rec = words?.scenes[s.id];
    if (words && !rec) e('no recording, run tts again');
    if (rec && rec.voice !== s.voice) e('the voice text changed after the recording, run tts again');
    if (rec?.audio) {
      const file = path.join(dir, rec.audio);
      if (!fs.existsSync(file)) e(`missing public/${slug}/${rec.audio}`);
      else if (Math.abs(probeDuration(file) - rec.duration) > 0.05) e('audio length differs from words.json, run tts with --force');
    }
    const caption = tokenize(s.caption ?? s.voice);
    const { missed } = markHighlights(caption, s.highlight ?? []);
    if (captionShown(s) && missed.length) e(`highlight not found in the caption: ${missed.join(', ')}`);
    if (captionShown(s) && caption.length > 24) w(`caption has ${caption.length} words and will be split into pages; consider two scenes`);
    const n = sceneParticles(s);
    if (n > theme.particles.maxPerScene) e(`${n} particles, limit ${theme.particles.maxPerScene}`);
    const visuals = visualsOf(s);
    if (visuals.filter((v) => v.type === 'BigStatement').length && captionShown(s)) w('BigStatement with a caption: the text appears twice');
    for (const v of visuals) {
      if (v.type === 'BigStatement') {
        const flat = v.lines.flatMap(tokenize);
        if (markHighlights(flat, [v.accent]).missed.length) e(`accent "${v.accent}" is not in lines`);
        const spoken = new Set(tokenize(s.voice).map(keyOf));
        if (!flat.some((t) => spoken.has(keyOf(t)))) w('no statement word matches the voice, timing is only estimated');
        if (Math.max(...v.lines.map((l) => [...l].length)) > 20) w('a statement line is longer than 20 characters and will look small');
      }
      if (v.type === 'CodeReveal' && v.prefix && !v.text.startsWith(v.prefix)) e(`prefix "${v.prefix}" is not the start of text`);
      if (v.type === 'ParticleBlocks' && (v.breakBlock ?? 2) > (v.blocks ?? 4)) e(`breakBlock ${v.breakBlock} is more than the number of blocks`);
      if (v.type === 'ParticleMorph' && v.at && v.at.length !== v.models.length - 1) e(`"at" needs ${v.models.length - 1} values`);
      const models = v.type === 'ParticleModel' ? [v.model] : v.type === 'ParticleMorph' ? v.models : [];
      for (const m of models) if (m.endsWith('.glb') && !fs.existsSync(path.join(ROOT, 'public/models', m))) e(`public/models/${m} does not exist`);
    }
  }
  const repeats = repeatedPictures(script.scenes);
  if (repeats.length) {
    const used = new Set(script.scenes.flatMap(picturesOf));
    warnings.push(...repeats.map((r) => `repeated picture: ${r}`), `models not used yet: ${MODEL_NAMES.filter((m) => !used.has(m)).join(', ')}`);
  }
  const text = script.scenes.map((s) => visualsOf(s).some((v) => v.type === 'BigStatement'));
  if (script.scenes.length >= 8 && text.filter(Boolean).length > script.scenes.length / 4) warnings.push(`${text.filter(Boolean).length} of ${script.scenes.length} scenes are BigStatement; keep it to a quarter`);

  // Anything that differs between render tabs shows up as flicker.
  const banned = /Math\.random\s*\(|Date\.now|new Date\(|performance\.now|\buseFrame\b|requestAnimationFrame|generateUUID/;
  const scan = (d: string) => {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const file = path.join(d, f.name);
      if (f.isDirectory()) scan(file);
      else if (/\.tsx?$/.test(f.name))
        fs.readFileSync(file, 'utf8')
          .split('\n')
          .forEach((line, i) => {
            if (banned.test(line.replace(/\/\/.*$/, '').replace(/^\s*\/?\*.*$/, ''))) errors.push(`${path.relative(ROOT, file)}:${i + 1} uses a source of randomness or wall-clock time: ${line.trim()}`);
          });
    }
  };
  scan(path.join(ROOT, 'src'));

  const timeline = buildTimeline(script, words);
  for (const t of timeline) if (t.frames < 1.8 * theme.fps && visualsOf(t.config).some((v) => v.type === 'ParticleModel' || v.type === 'ParticleMorph')) warnings.push(`${t.config.id}: only ${(t.frames / theme.fps).toFixed(1)}s, models need about 1.3s to form; add "hold"`);
  return { script, words, timeline, errors, warnings, seconds: totalFrames(timeline) / theme.fps };
};

if (process.argv[1]?.endsWith('check.ts')) {
  const slug = parseArgs().rest[0] ?? fail('Usage: npm run check -- <slug>');
  const r = checkProject(slug);
  for (const t of r.timeline) console.log(`  ${t.config.id.padEnd(18)} frames ${String(t.from).padStart(5)}-${String(t.from + t.frames - 1).padEnd(5)} ${(t.frames / theme.fps).toFixed(2)}s`);
  console.log(`  total ${r.seconds.toFixed(2)}s`);
  for (const w of r.warnings) console.log(`WARN  ${w}`);
  if (r.errors.length) fail(`\n  ${r.errors.join('\n  ')}`);
  console.log('OK');
}
