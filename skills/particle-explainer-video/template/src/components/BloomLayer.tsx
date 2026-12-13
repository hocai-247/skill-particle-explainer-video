import { useThree } from '@react-three/fiber';
import { BloomEffect, EffectComposer, EffectPass, RenderPass } from 'postprocessing';
import { useEffect, useMemo } from 'react';
import { HalfFloatType, Vector2 } from 'three';

/**
 * Optional bloom (look.bloom). Must be the LAST child of <ThreeCanvas>: its effect then runs after @remotion/three has
 * drawn the frame, and replaces the canvas with the bloomed picture.
 *
 * Built on `postprocessing` directly. The <EffectComposer> of @react-three/postprocessing creates its composer in an
 * effect followed by a state update, so the first frame of every render tab comes out blank.
 */
export const BloomLayer: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const composer = useMemo(() => {
    const c = new EffectComposer(gl, { frameBufferType: HalfFloatType, multisampling: 0 });
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new EffectPass(camera, new BloomEffect({ mipmapBlur: true, intensity: 0.6, luminanceThreshold: 0.3, luminanceSmoothing: 0.3, radius: 0.7 })));
    return c;
  }, [gl, scene, camera]);
  useEffect(() => () => composer.dispose(), [composer]);
  useEffect(() => {
    const size = gl.getSize(new Vector2());
    composer.setSize(size.x, size.y, false);
    composer.render(0);
  });
  return null;
};
