import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { explainIssues, scriptSchema, wordsSchema, type Script, type WordsFile } from '../src/schema';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const fail = (msg: string): never => {
  console.error(`\nERROR: ${msg}`);
  process.exit(1);
};

/** `--name value`, `--name=value` and bare `--flag`; the rest are positional. */
export const parseArgs = (argv = process.argv.slice(2)) => {
  const flags: Record<string, string> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) rest.push(argv[i]);
    else if (argv[i].includes('=')) {
      const [k, ...v] = argv[i].slice(2).split('=');
      flags[k] = v.join('=');
    } else if (argv[i + 1] !== undefined && !argv[i + 1].startsWith('--')) flags[argv[i].slice(2)] = argv[++i];
    else flags[argv[i].slice(2)] = 'true';
  }
  return { flags, rest };
};

export const scriptPath = (slug: string) => {
  for (const dir of ['videos', 'examples']) {
    const p = path.join(ROOT, dir, slug, 'script.json');
    if (fs.existsSync(p)) return p;
  }
  return fail(`No videos/${slug}/script.json`);
};

export const readScript = (slug: string): Script => {
  const p = scriptPath(slug);
  let json: unknown;
  try {
    json = JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch (e) {
    return fail(`${p} is not valid JSON: ${(e as Error).message}`);
  }
  const r = scriptSchema.safeParse(json);
  if (!r.success) return fail(`${p}\n${explainIssues(r.error.issues as never).map((m) => `  ${m}`).join('\n')}`);
  const ids = r.data.scenes.map((s) => s.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup) return fail(`Scene id "${dup}" is used twice`);
  return r.data;
};

export const readWords = (slug: string): WordsFile | null => {
  const p = path.join(ROOT, 'public', slug, 'words.json');
  return fs.existsSync(p) ? wordsSchema.parse(JSON.parse(fs.readFileSync(p, 'utf8'))) : null;
};

/** Run a program; on failure print the end of its output and stop. */
export const run = (cmd: string, args: string[], opts: { stdin?: string } = {}) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28, input: opts.stdin });
  if (r.error) return fail(`Cannot run ${cmd}: ${r.error.message}${cmd.startsWith('ff') ? '. Install ffmpeg first.' : ''}`);
  if (r.status !== 0) return fail(`${cmd} failed (${r.status})\n${(r.stderr || r.stdout).slice(-2000)}`);
  return { stdout: r.stdout, stderr: r.stderr };
};

export const probeDuration = (file: string) => Number(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).stdout.trim());

/** Read KEY=value files without printing anything. The environment wins over files. */
export const loadEnv = (files: string[]) => {
  const env: Record<string, string> = {};
  for (const f of files) {
    if (!fs.existsSync(f)) continue;
    for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
      const m = /^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
      if (m && m[2] && !(m[1] in env)) env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
    }
  }
  return { ...env, ...(Object.fromEntries(Object.entries(process.env).filter(([, v]) => v)) as Record<string, string>) };
};
