import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bundle } from '@remotion/bundler';
import { openBrowser, selectComposition, type ChromiumOptions } from '@remotion/renderer';
import type { TimedScene } from '../src/lib/timeline';
import { ROOT } from './lib';

export type Gl = 'angle' | 'swangle' | 'angle-egl' | 'vulkan' | 'egl' | 'swiftshader';

/** ANGLE needs a GPU. Linux boxes and sandboxes usually have none, so they use the software path. */
export const pickGl = (flag?: string): Gl => {
  if (flag) return flag as Gl;
  if (process.platform !== 'linux') return 'angle';
  return spawnSync('nvidia-smi', ['-L']).status === 0 ? 'angle-egl' : 'swangle';
};
export const pickConcurrency = (gl: Gl, flag?: string) => {
  if (flag) return Number(flag);
  const cpus = os.availableParallelism();
  return gl === 'swangle' || gl === 'swiftshader' ? Math.max(1, Math.floor(cpus / 4)) : Math.max(1, Math.min(6, Math.floor(cpus / 2)));
};

/** Everything that can change a pixel, except the script itself. */
export const codeHash = () => {
  const h = crypto.createHash('sha1');
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name !== '.DS_Store') h.update(path.relative(ROOT, p)).update(fs.readFileSync(p));
    }
  };
  for (const d of ['src', 'public/fonts', 'public/models']) walk(path.join(ROOT, d));
  h.update(fs.readFileSync(path.join(ROOT, 'scripts/render.ts')));
  return h.update(fs.readFileSync(path.join(ROOT, 'package.json'))).digest('hex');
};

export const openProject = async (slug: string, gl: Gl) => {
  const chromiumOptions: ChromiumOptions = { gl };
  console.log(`Bundling (gl=${gl}) ...`);
  const serveUrl = await bundle({ entryPoint: path.join(ROOT, 'src/index.ts') });
  // PEV_BROWSER: path of an installed Chrome/Chromium, for machines that cannot download Remotion's own.
  const browser = await openBrowser('chrome', { chromiumOptions, browserExecutable: process.env.PEV_BROWSER || null });
  const common = { serveUrl, chromiumOptions, puppeteerInstance: browser, timeoutInMilliseconds: 120_000 };
  const composition = await selectComposition({ ...common, id: slug, inputProps: { slug } });
  const scenes = (composition.props as { scenes: TimedScene[] }).scenes;
  return {
    common,
    composition,
    scenes,
    close: async () => {
      await browser.close({ silent: true });
      fs.rmSync(serveUrl, { recursive: true, force: true });
    },
  };
};
