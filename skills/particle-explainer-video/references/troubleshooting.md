# Troubleshooting

## Fonts and Vietnamese

- **"Font ... has no glyph"**: a font file was replaced by one without Vietnamese. Restore `public/fonts`. Both files cover every Vietnamese letter in both cases. Barlow Condensed has no `₿` or `₫`; those come from JetBrains Mono on the coin. Avoid them in captions.
- **Marks cut or touching**: keep `lineHeight: 1.2` and `theme.caption.lineGap`. Stacked capitals such as Ữ and Ặ need that room.

## Flicker and frames that differ

- **"came out different twice"**: a value is not derived from the frame or a seed. `npm run check` finds the usual calls. Also look for state kept between frames. `MeshSurfaceSampler` uses `Math.random` unless `setRandomGenerator` is called.
- **"does not match a freshly drawn page"**: a layer is missing on the first frame a tab draws. Cause: something set up in an effect plus `setState`. Create it in `useMemo`. The `<EffectComposer>` of `@react-three/postprocessing` has this fault, so `BloomLayer.tsx` uses `postprocessing` directly.
- **"brightness spikes"**: look at the listed frames: `npm run stills -- <slug> --frames 333,334`.
- **How identical are two renders?** Particle, number and code scenes are identical bit for bit on one machine. In `BigStatement` scenes Chrome's GPU text blur rounds up to about 70 edge pixels by 1/255, which is invisible; H.264 then stores slightly different noise. Another machine or another `--gl` gives the same picture, not the same bits.

## Slow renders, timeouts, crashes

- Lower `count`, then `--concurrency 2`. The limit of 60,000 particles per scene is enforced.
- Without a GPU, `--gl swangle` is right. `--gl angle` there can give black frames or crash.
- Close other heavy programs. The same video took up to 2 times longer on a loaded machine.
- An interrupted render keeps its finished scenes: run the same command again.

## Text

- It never leaves the frame: captions shrink from 112 to 80 px, then split into pages; statements and numbers scale to 920 px. If text looks small, shorten the line.
- **"highlight not found"**: the phrase must appear in `caption`, or in `voice` when there is no caption. Case and punctuation do not matter; accents do.

## Voice

- **Vbee "This feature is not supported in user package"**: that is the sync mode. `tts.ts` uses async mode with polling, which worked on a plan where sync is refused, with a male voice that sync does not offer. The webhook address it sends is a placeholder.
- **"No voice provider chosen"**: `script.json` has no `voice.provider`. Ask the user: Vbee, ElevenLabs or Edge (free, no key).
- **ElevenLabs voices: HTTP 401**: the key is wrong, or it was created without permission to read voices. The user can allow it in the ElevenLabs key settings, or copy the voice id from the website.
- **edge-tts fails**: an unofficial free service. The native Vietnamese voices (`vi-VN-NamMinhNeural`, `vi-VN-HoaiMyNeural`) have busy periods when most requests are dropped; `tts.ts` tries each scene 8 times. Run the same command again in a few minutes (finished scenes are kept), or use a steadier voice for the whole video: `en-US-BrianMultilingualNeural`, `en-US-EmmaMultilingualNeural` or `en-US-AvaMultilingualNeural`. They read Vietnamese correctly, with a possible foreign accent. `fr-FR-RemyMultilingualNeural` does not read Vietnamese. Never mix two voices in one video without asking.
- **"the voice text changed after the recording"**: run `npm run tts` again; only that scene is recorded.
- A word is mispronounced: spell it in `voice`, keep the right form in `caption`.

## Restricted sandboxes (claude.ai)

- Voice services and the Chrome download may be blocked. Use `--provider silent`, or bring `public/<slug>/` (mp3 and words.json) made on another machine. For the browser, set `PEV_BROWSER=/path/to/chrome`.
- Expect software rendering (see the time note in SKILL.md). If the command is cut off, run it again: finished scenes are kept.

## Licence

Remotion is free for individuals and small companies; larger companies need a licence (remotion.dev/license). The fonts are under the SIL Open Font License, included in `public/fonts`.
