import assert from 'node:assert/strict';
import test from 'node:test';
import { mulberry32 } from '../src/lib/prng';
import { buildTimeline, silentScene } from '../src/lib/timeline';
import { alignCaption, displayCase, formatNumber, mapChunksToTokens, markHighlights, numberSyllables, syllables, syllableTiming, tokenize } from '../src/lib/vietnamese';
import { explainIssues, MODEL_NAMES, repeatedPictures, scriptSchema, type SceneConfig, type Script } from '../src/schema';
import { BUILDERS } from '../src/models';
import { buildGraph, chartSeries } from '../src/components/ParticleScenes';

const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('upper case keeps Vietnamese marks and leaves codes alone', () => {
  assert.equal(displayCase('địa'), 'ĐỊA');
  assert.equal(displayCase('ữ ỹ ặ'), 'Ữ Ỹ Ặ');
  assert.equal(displayCase('khóa'.normalize('NFD')), 'KHÓA'.normalize('NFC'));
  assert.equal(displayCase('bc1q'), 'bc1q');
  assert.equal(displayCase('0x3f'), '0x3f');
  assert.equal(displayCase('DeFi', ['defi']), 'DeFi');
});

test('number syllables match how the numbers are read', () => {
  assert.equal(numberSyllables(60), 2); // sau muoi
  assert.equal(numberSyllables(10), 1); // muoi
  assert.equal(numberSyllables(22000), 4); // hai muoi hai nghin
  assert.equal(numberSyllables(105), 4); // mot tram linh nam
  assert.equal(syllables('22.000'), 4);
  assert.equal(syllables('ngày.'), 1);
});

test('numbers are grouped the Vietnamese way', () => {
  assert.equal(formatNumber(22000), '22.000');
  assert.equal(formatNumber(1234567.5, 1), '1.234.567,5');
  assert.equal(formatNumber(999), '999');
});

test('punctuation alone joins the previous word', () => assert.deepEqual(tokenize('Một  – hai !'), ['Một –', 'hai !']));

test('character times become word times', () => {
  const chunks = [...'Xin chào!'].map((c, i) => ({ text: c, start: i, end: i + 1 }));
  const w = mapChunksToTokens(chunks, ['Xin', 'chào!'])!;
  assert.deepEqual([w[0].start, w[0].end, w[1].start, w[1].end], [0, 3, 4, 8]);
  assert.equal(mapChunksToTokens(chunks, ['Xin', 'lỗi']), null);
});

test('measured pauses pin the sentence break', () => {
  const t = syllableTiming(['Không', 'có', 'nút', 'bấm.', 'Còn', 'sáu', 'mươi', 'năm.'], 0, 4, [{ start: 1.0, end: 2.5 }]);
  near(t[3].end, 1.0);
  near(t[4].start, 2.5);
  near(t[7].end, 4);
});

test('caption words take the time of the words they replace', () => {
  const spoken = 'Khoảng hai mươi hai nghìn địa chỉ.'.split(' ').map((text, i) => ({ text, start: i, end: i + 1 }));
  const c = alignCaption(['Khoảng', '22.000', 'địa', 'chỉ'], spoken);
  assert.deepEqual(c.map((w) => [w.start, w.end]), [[0, 1], [1, 5], [5, 6], [6, 7]]);
});

test('highlights match phrases and report misses', () => {
  const r = markHighlights(tokenize('Máy tính lượng tử sẽ phá Bitcoin.'), ['LƯỢNG TỬ', 'bitcoin', 'ví']);
  assert.deepEqual(r.hit, [false, false, true, true, false, false, true]);
  assert.deepEqual(r.missed, ['ví']);
});

test('scene length is audio + 0.3s + hold; a stale recording is ignored', () => {
  const scene = { id: 'a', voice: 'một hai ba', visual: { type: 'NumberReveal' as const, value: 1 }, hold: 1 };
  const script = { title: 't', scenes: [scene] } as Script;
  const rec = (voice: string) => ({ provider: 'x', voiceId: null, scenes: { a: { voice, audio: 'a.mp3', duration: 2, timing: 'provider' as const, words: [] } } });
  assert.equal(buildTimeline(script, rec('một hai ba'))[0].frames, 99);
  const stale = buildTimeline(script, rec('khác'))[0];
  assert.equal(stale.audio, null);
  near(silentScene('một hai ba').duration, 1); // 3 syllables per second
});

test('the PRNG is stable across versions of this template', () => {
  const r = mulberry32(42);
  assert.deepEqual([r(), r()].map((v) => v.toFixed(9)), ['0.601103752', '0.448290559']);
});

test('schema errors name the field, not just "Invalid input"', () => {
  const explain = (visual: unknown) => explainIssues(scriptSchema.safeParse({ title: 't', scenes: [{ id: 'a', voice: 'x', visual }] }).error!.issues as never).join(' | ');
  assert.match(explain({ type: 'ParticleMorf' }), /^scenes\.0\.visual\.type: unknown visual type.*ParticleMorph/);
  assert.match(explain({ type: 'ParticleModel', model: 'coin', count: 90000 }), /scenes\.0\.visual\.count: .*60000/);
  assert.match(explain([{ type: 'ParticleModel', model: 'coin', colour: 1 }]), /scenes\.0\.visual\.0: .*colour/);
});

test('every model in the schema builds finite geometry', () => {
  for (const name of MODEL_NAMES) {
    const def = BUILDERS[name]();
    assert.ok(def.parts.length, name);
    for (const part of def.parts) assert.ok(part.geometry.getAttribute('position').array.every(Number.isFinite), `${name} has a broken vertex`);
  }
});

test('a picture that returns is reported, a continued shot is not', () => {
  const scenes = (names: string[]) => names.map((m, i) => ({ id: `s${i}`, voice: 'x', visual: m === '-' ? { type: 'NumberReveal', value: 1 } : m === 'blocks' ? { type: 'ParticleBlocks' } : { type: 'ParticleModel', model: m } }) as SceneConfig);
  assert.deepEqual(repeatedPictures(scenes(['coin', 'key', 'bank', 'globe', 'chip', 'coin'])), []);
  assert.deepEqual(repeatedPictures(scenes(['coin', 'key', 'bank', 'globe', 'coin'])), ['"coin" comes back in s0, s4']);
  assert.deepEqual(repeatedPictures(scenes(['blocks', 'blocks', 'key'])), []);
  assert.equal(repeatedPictures(scenes(['coin', '-', '-', '-', '-', 'coin', '-', '-', '-', '-', 'coin'])).length, 1);
});

test('network and chart shapes are the same every time', () => {
  assert.deepEqual(buildGraph('mesh', 30, 7), buildGraph('mesh', 30, 7));
  assert.equal(buildGraph('hub', 18, 7).links.length, 18);
  const s = chartSeries('up', 15, 3);
  assert.deepEqual(s, chartSeries('up', 15, 3));
  assert.ok(Math.min(...s) === 0 && Math.max(...s) === 1 && s[14] > s[0]);
});
