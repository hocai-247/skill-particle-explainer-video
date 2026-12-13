import { useEffect, useState } from 'react';
import { staticFile, useDelayRender } from 'remotion';
import { theme } from '../theme';
import type { ModelDef, Part } from '../models/builders';
import { BUILDERS } from '../models';

const FACES = [
  { family: theme.fonts.display, file: 'fonts/BarlowCondensed-ExtraBold.woff2', weight: '800' },
  { family: theme.fonts.mono, file: 'fonts/JetBrainsMono-Bold.woff2', weight: '700' },
];
export const VIETNAMESE_PROBE = 'ĐỊA CHỈ VÍ KHÓA BÍ MẬT Ữ Ỹ Ặ ữ ỹ ặ Ướ Ở Ể Ẫ';

let fonts: Promise<void> | null = null;
/** Local files only, so a render never depends on Google Fonts. Rejects instead of falling back silently. */
const loadFonts = () =>
  (fonts ??= (async () => {
    await Promise.all(
      FACES.map(async (f) => {
        const face = new FontFace(f.family, `url(${staticFile(f.file)}) format("woff2")`, { weight: f.weight, style: 'normal' });
        await face.load();
        document.fonts.add(face);
      }),
    );
    await document.fonts.ready;
    const ctx = document.createElement('canvas').getContext('2d')!;
    for (const f of FACES) {
      // A character missing from the font falls back, and its width then depends on the fallback family.
      for (const ch of VIETNAMESE_PROBE.replace(/\s/g, '')) {
        const widths = ['serif', 'monospace', 'cursive'].map((fb) => {
          ctx.font = `${f.weight} 200px "${f.family}", ${fb}`;
          return ctx.measureText(ch).width;
        });
        if (Math.max(...widths) - Math.min(...widths) > 0.01) throw new Error(`Font ${f.family} has no glyph for "${ch}"`);
      }
    }
  })());

const glbs = new Map<string, Promise<ModelDef>>();
const loadGlb = (name: string) => {
  let p = glbs.get(name);
  if (!p) {
    p = (async () => {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const gltf = await new GLTFLoader().loadAsync(staticFile(`models/${name}`));
      gltf.scene.updateMatrixWorld(true);
      const parts: Part[] = [];
      gltf.scene.traverse((o) => {
        const mesh = o as import('three').Mesh;
        if (!mesh.isMesh) return;
        const geometry = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
        if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
        parts.push({ geometry, edges: 0.1 });
      });
      if (!parts.length) throw new Error(`public/models/${name} contains no mesh`);
      return { parts };
    })();
    glbs.set(name, p);
  }
  return p;
};

export type Models = (name: string, symbol?: string) => ModelDef;

/** Holds the render until fonts and .glb files are in. Returns null until then; render nothing in that case. */
export const useAssets = (modelNames: string[]): Models | null => {
  const { delayRender, continueRender, cancelRender } = useDelayRender();
  const [models, setModels] = useState<{ get: Models } | null>(null);
  const [handle] = useState(() => delayRender('Loading fonts and models'));
  const list = modelNames.join('|');
  useEffect(() => {
    let live = true;
    const names = [...new Set(list.split('|').filter((n) => n.endsWith('.glb')))];
    Promise.all([loadFonts(), ...names.map(async (n) => [n, await loadGlb(n)] as const)])
      .then(([, ...loaded]) => {
        if (!live) return;
        const map = new Map(loaded);
        setModels({
          get: (name, symbol) => {
            const def = map.get(name) ?? BUILDERS[name]?.(symbol);
            if (!def) throw new Error(`Unknown model "${name}"`);
            return def;
          },
        });
      })
      .catch((e) => cancelRender(e));
    return () => {
      live = false;
    };
  }, [list, cancelRender]);
  useEffect(() => {
    if (models) continueRender(handle);
  }, [models, handle, continueRender]);
  return models?.get ?? null;
};
