/**
 * npm run tts -- <slug> [--provider vbee|elevenlabs|edge|silent] [--voice ID] [--scene id,id] [--force]
 * npm run tts -- --status                                 which providers have keys (never prints the keys)
 * npm run tts -- --list-voices --provider vbee|elevenlabs
 * The provider is the user's choice, so there is no automatic pick: without one the command stops.
 * Writes public/<slug>/<scene>.mp3 and words.json. Scenes whose text and voice did not change are kept.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import type { WordsFile } from '../src/schema';
import { silentScene } from '../src/lib/timeline';
import { mapChunksToTokens, syllableTiming, tokenize, type TimedWord } from '../src/lib/vietnamese';
import { fail, loadEnv, parseArgs, probeDuration, readScript, readWords, ROOT, run } from './lib';

type Provider = 'vbee' | 'elevenlabs' | 'edge' | 'silent';
type Speech = { file: string; chunks: TimedWord[] | null };

const { flags, rest } = parseArgs();
const env = loadEnv([path.join(ROOT, '.env'), process.env.VBEE_ENV ?? ''].filter(Boolean));
const DEFAULT_VOICE: Record<Provider, string | null> = {
  vbee: env.VBEE_VOICE_ID || 'hn_male_manhdung_news_48k-fhg',
  elevenlabs: env.ELEVENLABS_VOICE_ID || null,
  edge: 'vi-VN-NamMinhNeural',
  silent: null,
};
const hasVbee = Boolean(env.VBEE_APP_ID && env.VBEE_TOKEN);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Errors carry status and a short body only, never headers or keys. */
const http = async (url: string, init: RequestInit, label: string) => {
  for (let attempt = 1; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, { ...init, signal: AbortSignal.timeout(60_000) });
    } catch (e) {
      // A POST may already have been billed, so only reads are repeated after a network error.
      if (init.method === 'POST' || attempt >= 4) throw new Error(`${label}: ${(e as Error).message}`);
      await sleep(attempt * 1500);
      continue;
    }
    if (res.ok) return res;
    const body = (await res.text()).slice(0, 300);
    if (!(res.status === 429 || (res.status >= 500 && init.method !== 'POST')) || attempt >= 4) throw new Error(`${label}: HTTP ${res.status} ${body}`);
    await sleep(attempt * 2000);
  }
};

const vbeeHeaders = () => ({ Authorization: `Bearer ${env.VBEE_TOKEN}`, 'App-Id': env.VBEE_APP_ID, 'Content-Type': 'application/json' });

const vbee = async (text: string, voice: string, speed: number, out: string): Promise<Speech> => {
  // Async mode works on every plan and with every voice. `webhookUrl` is mandatory but unused: we poll instead.
  const url = 'https://api.vbee.vn/v1/tts';
  const created = await http(
    url,
    { method: 'POST', headers: vbeeHeaders(), body: JSON.stringify({ text, voiceCode: voice, mode: 'async', outputFormat: 'mp3', bitrate: 128, speed, webhookUrl: 'https://webhook.invalid/unused' }) },
    'Vbee create',
  );
  const { requestId } = (await created.json()) as { requestId?: string };
  if (!requestId) throw new Error('Vbee create: no requestId in the answer');
  for (let i = 0; i < 80; i++) {
    await sleep(1500);
    const s = (await (await http(`${url}/requests/${requestId}`, { headers: vbeeHeaders() }, 'Vbee status')).json()) as { status: string; audioLink?: string };
    if (s.audioLink) {
      const audio = await http(s.audioLink, {}, 'Vbee download');
      fs.writeFileSync(out, Buffer.from(await audio.arrayBuffer()));
      return { file: out, chunks: null }; // Vbee returns no word times.
    }
    if (!/PROCESS|PROGRESS|PENDING|QUEUE/i.test(s.status)) throw new Error(`Vbee request ended with status ${s.status}`);
  }
  throw new Error('Vbee: no audio after 2 minutes');
};

const elevenlabs = async (text: string, voice: string, speed: number, out: string, model: string): Promise<Speech> => {
  const base = env.ELEVENLABS_API_BASE || 'https://api.elevenlabs.io';
  const res = await http(
    `${base}/v1/text-to-speech/${encodeURIComponent(voice)}/with-timestamps?output_format=mp3_44100_128`,
    { method: 'POST', headers: { 'xi-api-key': env.ELEVENLABS_API_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ text, model_id: model, voice_settings: { speed: Math.min(1.2, Math.max(0.7, speed)) } }) },
    'ElevenLabs',
  );
  const data = (await res.json()) as { audio_base64: string; alignment: { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] } | null };
  fs.writeFileSync(out, Buffer.from(data.audio_base64, 'base64'));
  const a = data.alignment;
  return { file: out, chunks: a ? a.characters.map((c, i) => ({ text: c, start: a.character_start_times_seconds[i], end: a.character_end_times_seconds[i] })) : null };
};

const EDGE = 'edge-tts==7.4.2';
const edge = async (text: string, voice: string, speed: number, out: string): Promise<Speech> => {
  const script = path.join(ROOT, 'scripts/edge_tts_words.py');
  const args = [voice, `${speed >= 1 ? '+' : ''}${Math.round((speed - 1) * 100)}%`, out];
  const attempts: [string, string[]][] = [
    ['uv', ['run', '-q', '--no-project', '--with', EDGE, 'python3', script, ...args]],
    ['python3', [script, ...args]],
  ];
  const errors: string[] = [];
  for (const [cmd, a] of attempts) {
    const r = spawnSync(cmd, a, { input: text, encoding: 'utf8', timeout: 300_000 }); // The script repeats dropped requests itself.
    if (r.status === 0) return { file: out, chunks: JSON.parse(r.stdout) as TimedWord[] };
    errors.push(`${cmd}: ${(r.error?.message || r.stderr || `exit ${r.status}`).trim().split('\n').pop() ?? ''}`);
  }
  throw new Error(`edge-tts failed. ${[...new Set(errors)].join(' | ')}\nBusy voice: run the same command again in a few minutes (finished scenes are kept), or choose a steadier free voice for the whole video: en-US-BrianMultilingualNeural (male) or en-US-EmmaMultilingualNeural (female).\nOtherwise: needs network access and either uv or "pip install ${EDGE}".`);
};

const silencesOf = (file: string, duration: number) => {
  const { stderr } = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-af', 'silencedetect=noise=-38dB:d=0.1', '-f', 'null', '-']);
  const out: { start: number; end: number }[] = [];
  for (const line of stderr.split('\n')) {
    const s = /silence_start: (-?[\d.]+)/.exec(line);
    const e = /silence_end: ([\d.]+)/.exec(line);
    if (s) out.push({ start: Math.max(0, Number(s[1])), end: duration });
    else if (e && out.length) out[out.length - 1].end = Number(e[1]);
  }
  return out;
};

/** Trim the silence at both ends, level to -16 LUFS, and move the word times along. */
const finish = (speech: Speech, tokens: string[], out: string) => {
  const raw = probeDuration(speech.file);
  const quiet = silencesOf(speech.file, raw);
  const head = quiet.find((s) => s.start < 0.02)?.end ?? 0;
  const lastQuiet = quiet[quiet.length - 1];
  const tail = lastQuiet && lastQuiet.end > raw - 0.08 ? lastQuiet.start : raw;
  if (tail <= head) return fail('The recording is silent');
  const from = Math.max(0, head - 0.04);
  const to = Math.min(raw, tail + 0.08);
  run('ffmpeg', ['-y', '-v', 'error', '-i', speech.file, '-af', `atrim=${from}:${to},asetpts=PTS-STARTPTS,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000`, '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '160k', out]);
  const duration = probeDuration(out);
  const mapped = speech.chunks ? mapChunksToTokens(speech.chunks, tokens) : null;
  const clamp = (t: number) => Number(Math.min(duration, Math.max(0, t - from)).toFixed(3));
  const words = mapped ?? syllableTiming(tokens, head, tail, quiet);
  return {
    duration: Number(duration.toFixed(3)),
    timing: mapped ? ('provider' as const) : ('syllables' as const),
    words: words.map((w) => ({ text: w.text, start: clamp(w.start), end: clamp(w.end) })),
  };
};

const status = () => {
  const line = (name: string, ok: boolean, need: string) => console.log(`${name.padEnd(11)} ${ok ? 'key found' : `no key (needs ${need})`}`);
  line('vbee', hasVbee, 'VBEE_APP_ID and VBEE_TOKEN');
  line('elevenlabs', Boolean(env.ELEVENLABS_API_KEY), 'ELEVENLABS_API_KEY');
  console.log('edge        free, no key (needs uv, or pip install edge-tts)');
};

const listElevenVoices = async () => {
  if (!env.ELEVENLABS_API_KEY) return fail('ELEVENLABS_API_KEY not found');
  const base = env.ELEVENLABS_API_BASE || 'https://api.elevenlabs.io';
  type Page = { voices: { voice_id: string; name?: string; labels?: Record<string, string> | null }[]; has_more?: boolean; next_page_token?: string | null };
  let token = '';
  let count = 0;
  do {
    const query = `page_size=100${token ? `&next_page_token=${encodeURIComponent(token)}` : ''}`;
    const page = (await (await http(`${base}/v2/voices?${query}`, { headers: { 'xi-api-key': env.ELEVENLABS_API_KEY } }, 'ElevenLabs voices')).json()) as Page;
    for (const v of page.voices) {
      console.log(`${v.voice_id.padEnd(24)} ${(v.labels?.gender ?? '').padEnd(8)} ${(v.labels?.language ?? '').padEnd(4)} ${v.name ?? "(no name)"}`);
      count++;
    }
    token = page.has_more ? (page.next_page_token ?? '') : '';
  } while (token);
  if (!count) console.log('This account has no voices yet: add one in the ElevenLabs voice library first.');
};

const listVoices = async () => {
  if (flags.provider === 'elevenlabs') return listElevenVoices();
  if (flags.provider !== 'vbee') return fail('Say whose voices to list: --provider vbee or --provider elevenlabs');
  if (!hasVbee) return fail('VBEE_APP_ID / VBEE_TOKEN not found');
  const r = await http('https://vbee.vn/api/public/v1/voices?voice_ownership=VBEE&language_code=vi-VN&limit=100', { headers: vbeeHeaders() }, 'Vbee voices');
  const { result } = (await r.json()) as { result: { voices: { code: string; name: string; gender: string; credit_factor: number }[] } };
  for (const v of result.voices) console.log(`${v.code.padEnd(40)} ${v.gender.padEnd(7)} x${v.credit_factor}  ${v.name}`);
};

const main = async () => {
  if (flags.status) return status();
  if (flags['list-voices']) return listVoices();
  const slug = rest[0] ?? fail('Usage: npm run tts -- <slug>');
  const script = readScript(slug);
  const cfg = script.voice ?? {};
  const provider = (flags.provider ?? cfg.provider ?? fail('No voice provider chosen. Ask the user: Vbee, ElevenLabs or Edge (free, no key)? Then set voice.provider in script.json.')) as Provider;
  if (!(provider in DEFAULT_VOICE)) fail(`Unknown provider "${provider}"`);
  // A voice id in script.json belongs to the provider named there; do not send it to another one.
  const ownVoice = !flags.provider || flags.provider === cfg.provider ? cfg.voiceId : undefined;
  const voice = flags.voice ?? ownVoice ?? DEFAULT_VOICE[provider];
  if (provider === 'vbee' && !hasVbee) fail('VBEE_APP_ID / VBEE_TOKEN not found. Put them in .env, or use --provider edge.');
  if (provider === 'elevenlabs' && !env.ELEVENLABS_API_KEY) fail('ELEVENLABS_API_KEY not found. Put it in .env, or use --provider edge.');
  if (provider === 'elevenlabs' && !voice) fail('ElevenLabs needs voice.voiceId in script.json. List the voices with --list-voices --provider elevenlabs');
  const speed = cfg.speed ?? 1;
  const model = cfg.model ?? 'eleven_flash_v2_5'; // eleven_multilingual_v2 does not include Vietnamese.

  const dir = path.join(ROOT, 'public', slug);
  fs.mkdirSync(dir, { recursive: true });
  const old = readWords(slug);
  const only = flags.scene?.split(',');
  const unknown = only?.find((id) => !script.scenes.some((s) => s.id === id));
  if (unknown) fail(`--scene ${unknown}: no such scene`);
  const result: WordsFile = { provider, voiceId: voice, scenes: {} };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pev-tts-'));
  console.log(`Voice: ${provider}${voice ? ` / ${voice}` : ''}`);

  for (const scene of script.scenes) {
    const tokens = tokenize(scene.voice);
    const sig = crypto.createHash('sha1').update(JSON.stringify([provider, voice, speed, provider === 'elevenlabs' ? model : '', scene.voice])).digest('hex').slice(0, 8);
    const name = `${scene.id}-${sig}.mp3`;
    const prev = old?.scenes[scene.id];
    const same = prev && prev.voice === scene.voice && (provider === 'silent' ? prev.audio === null : prev.audio === name && fs.existsSync(path.join(dir, name)));
    if (same && !flags.force && !only?.includes(scene.id)) {
      result.scenes[scene.id] = prev;
      console.log(`  ${scene.id}: unchanged`);
      continue;
    }
    if (only && !only.includes(scene.id) && prev) {
      result.scenes[scene.id] = prev;
      continue;
    }
    if (provider === 'silent') {
      result.scenes[scene.id] = { voice: scene.voice, audio: null, timing: 'syllables', ...silentScene(scene.voice) };
    } else {
      const raw = path.join(tmp, `${scene.id}.mp3`);
      const speech = await (provider === 'vbee' ? vbee(scene.voice, voice!, speed, raw) : provider === 'elevenlabs' ? elevenlabs(scene.voice, voice!, speed, raw, model) : edge(scene.voice, voice!, speed, raw));
      result.scenes[scene.id] = { voice: scene.voice, audio: name, ...finish(speech, tokens, path.join(dir, name)) };
    }
    const r = result.scenes[scene.id];
    console.log(`  ${scene.id}: ${r.duration.toFixed(2)}s, ${r.words.length} words, timing from ${r.timing}`);
    // Saved after every scene, so a failure later never loses (or re-bills) finished ones.
    fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify({ ...result, scenes: { ...old?.scenes, ...result.scenes } }, null, 1));
  }
  fs.writeFileSync(path.join(dir, 'words.json'), JSON.stringify(result, null, 1));
  const keep = new Set(Object.values(result.scenes).map((s) => s.audio));
  for (const f of fs.readdirSync(dir)) if (/-[0-9a-f]{8}\.mp3$/.test(f) && !keep.has(f)) fs.rmSync(path.join(dir, f));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`Wrote public/${slug}/words.json`);
};

main().catch((e) => fail((e as Error).message));
