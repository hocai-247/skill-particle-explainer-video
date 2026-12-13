import { Config } from '@remotion/cli/config';

// Same settings as scripts/render.ts, for plain `npx remotion still|render`.
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(95);
Config.setCodec('h264');
Config.setCrf(18);
Config.setColorSpace('bt709');
Config.setOverwriteOutput(true);
Config.setDelayRenderTimeoutInMilliseconds(120_000);
Config.setChromiumOpenGlRenderer(process.platform === 'linux' ? 'swangle' : 'angle');
