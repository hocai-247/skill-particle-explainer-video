import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';
import { buildTimeline, totalFrames } from './lib/timeline';
import { explainIssues, scriptSchema, wordsSchema, type Script, type WordsFile } from './schema';
import { theme } from './theme';
import { Video, type VideoProps } from './Video';

type Context = { keys(): string[]; (id: string): unknown };
declare const require: { context(dir: string, deep: boolean, re: RegExp): Context };

// Every videos/<slug>/script.json and examples/<slug>/script.json is found by itself.
const load = (ctx: Context) => new Map(ctx.keys().map((k) => [k.split('/')[1], ctx(k)]));
const scripts = new Map([...load(require.context('../examples', true, /script\.json$/)), ...load(require.context('../videos', true, /script\.json$/))]);

const readScript = (slug: string): Script => {
  const raw = scripts.get(slug);
  if (!raw) throw new Error(`No videos/${slug}/script.json. Found: ${[...scripts.keys()].join(', ') || 'none'}`);
  const parsed = scriptSchema.safeParse((raw as { default?: unknown }).default ?? raw);
  if (!parsed.success) throw new Error(`videos/${slug}/script.json: ${explainIssues(parsed.error.issues as never).join('; ')}`);
  return parsed.data;
};

const readWords = async (slug: string): Promise<WordsFile | null> => {
  const res = await fetch(staticFile(`${slug}/words.json`));
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return null;
  return wordsSchema.parse(await res.json());
};

const calculateMetadata: CalculateMetadataFunction<VideoProps> = async ({ props }) => {
  const script = readScript(props.slug);
  const scenes = buildTimeline(script, await readWords(props.slug));
  return { durationInFrames: totalFrames(scenes), props: { ...props, script, scenes }, defaultOutName: props.slug };
};

export const Root: React.FC = () => (
  <>
    {[...scripts.keys()].map((slug) => (
      <Composition key={slug} id={slug} component={Video} width={theme.width} height={theme.height} fps={theme.fps} durationInFrames={300} defaultProps={{ slug } as VideoProps} calculateMetadata={calculateMetadata} />
    ))}
  </>
);
