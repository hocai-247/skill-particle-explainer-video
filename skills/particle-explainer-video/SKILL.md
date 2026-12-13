---
name: particle-explainer-video
description: Makes vertical 9:16 explainer videos in a fixed "3D particle explainer" style with Remotion. Warm black background, 3D models built from glowing orange and ivory particles, kinetic Vietnamese captions that follow the voice, keywords in orange. Use it when the user asks for "làm video giải thích kiểu particle", "video explainer hạt 3D", "video dọc giải thích crypto/AI/công nghệ", "particle explainer", or hands over a script and wants a video in this style. Ships a ready Remotion template, so a new video only needs a script.json, never new effect code. Covers voice (Vbee, ElevenLabs, edge-tts or silent), word timing, preview stills, rendering and checks. Not for editing filmed footage or talking-head clips.
---

# Particle explainer video

A video is one file: `videos/<slug>/script.json`. The look, the effects and the timing live in the template. **Do not write new effect code for a video, and do not edit `src/theme.ts`.** If an idea does not fit a component, choose another component from the table.

Read `references/component-catalog.md` (props and pictures) before writing a script.json. Read `references/troubleshooting.md` when something fails.

## Ask first: which voice

Ask this once per video, before recording anything: **"Bạn muốn dùng giọng đọc nào: Vbee, ElevenLabs, hay Edge (miễn phí, không cần key)?"** Use the question dialog if there is one. The user chooses; never pick for them because a key happens to exist. Skip the question only when the request already names the provider, or when you are editing a video that already has one.

- Always offer these three choices: **Vbee** (paid, needs a key), **ElevenLabs** (needs a key), **Edge** (free, no account, no key). Someone with no key can start right away with Edge. Mention `silent` only when they want no voice.
- In the project, `npm run tts -- --status` shows which keys are present without printing them. If the key for their choice is missing, tell them which lines to fill in `.env` (copy `.env.example`), and wait, or let them choose Edge instead. Do not switch provider on your own.
- Then the voice. Vbee: say the default is Mạnh Dũng (`hn_male_manhdung_news_48k-fhg`) and use it unless they name another. ElevenLabs has no default: list the voices on their account and let them choose. Edge, let them pick: native voices `vi-VN-NamMinhNeural` (male, the default) and `vi-VN-HoaiMyNeural` (female), which are sometimes busy; or the steadier multilingual voices `en-US-BrianMultilingualNeural` (male) and `en-US-EmmaMultilingualNeural` (female), which read Vietnamese with a possible foreign accent. If a native voice keeps failing, ask before switching, and then use one voice for the whole video.
- Edge is an unofficial route to Microsoft's online voices: it has no guarantee of staying available. Say so once when they choose it.

Background music: none by default. Do not add it, ask about it or compose it. Add it only when the user asks (see `music` below).

## Workflow

### 1. Create a project

```bash
<skill>/scripts/new-project.sh <target-dir>
```

Copies the template, runs `npm ci` and fetches the render browser. Needs Node 20+ and ffmpeg. Versions are pinned exactly (Remotion 4.0.549). Do not upgrade them and do not use `npm install <pkg>@latest`. An existing project can hold many videos: reuse it.

### 2. Write `videos/<slug>/script.json`

One idea per scene, one sentence per scene, about 2 to 5 seconds. Start from `examples/quantum-bitcoin-demo/script.json`.

| Kind of idea | Component |
| --- | --- |
| A number, price, duration | `NumberReveal` |
| Denial, twist, conclusion | `BigStatement` |
| Technical mechanism: address, hash, key | `CodeReveal`, or `ParticleMorph` when A becomes B |
| Scale, "tens of thousands of ..." | `ParticleField`, often with `NumberReveal` on top |
| Who depends on whom: one centre, or everyone together | `ParticleNetwork` (`hub`, `mesh`) |
| Rising, falling, swinging; a comparison of real figures | `ParticleChart` (`line`, `candles`, `bars` with `values`) |
| Steps or records that build on each other, or break | `ParticleBlocks`, with `breakAt` |
| Speed, data, entering a topic; backdrop behind text | `ParticleTunnel` (`rings`, `data`; `dim` 0.35 behind text) |
| An object, person, place or tool | `ParticleModel` |

Models: `coin`, `coinStack`, `wallet`, `key`, `lockBox`, `shield`, `bank`, `ledger`, `scales`, `blockChain`, `chainLink`, `pickaxe`, `serverRack`, `chip`, `quantumChandelier`, `phone`, `globe`, `anonymous`, `fingerprint`, `magnifier`, `hourglass`.

Rules that keep videos good:

- The first scene is the hook: an object plus the boldest claim.
- `highlight` holds 1 to 3 keywords per scene, copied from the caption. More orange means no emphasis.
- Write `voice` the way it is spoken ("hai mươi hai nghìn", "bê xê một quy"). Put the written form in `caption` ("22.000", "bc1q"). Times are aligned automatically.
- **No repeated pictures.** List the picture of every scene before writing the file, and give each its own. A picture may come back once, at least five scenes later and for a reason (the coin at the start and the end). `npm run check` prints `repeated picture` and the models not used yet: fix these before recording. Two neighbouring scenes with the same picture are fine when they are one continued shot (`exit` and `enter`: `cut`).
- Show what the sentence says. "Cuốn sổ" is a `ledger`, not a server; "mã băm" is a `fingerprint`; "thợ đào" is a `pickaxe`. When a sentence moves from one thing to another, use `ParticleMorph` and set `at` to the moment the second word is spoken.
- At most a quarter of the scenes are `BigStatement`. Change the camera from scene to scene as well.
- A `ParticleChart` with `trend` is an invented shape. For real figures use `values`, and name the source.
- `BigStatement` needs `hold` of 0.6 or more, so the text can be read before it turns to dust.
- Do not invent figures. If the user's script has a number without a source, ask or flag it.
- For an example address or hash, use a published test vector, never a real person's wallet.

### 3. Voice

```bash
npm run tts -- --list-voices --provider vbee        # or elevenlabs
npm run tts -- <slug>
```

| Provider | Needs | Word times |
| --- | --- | --- |
| `vbee` | `VBEE_APP_ID`, `VBEE_TOKEN` | Syllable split, pinned to the pauses measured in the audio |
| `elevenlabs` | `ELEVENLABS_API_KEY`, `voice.voiceId` | Exact |
| `edge` (free) | network, and `uv` or `pip install edge-tts` | Exact |
| `silent` | nothing | 3 syllables per second |

Write the user's choice in `script.json` under `voice` (the demo file says `edge`: change it if they chose another). Without a provider the command stops. Keys are read from the environment, the project's `.env`, then the file named by `$VBEE_ENV`. Never ask the user to paste a key into chat.

- Vbee and ElevenLabs charge per character. Scenes whose text did not change are not sent again.
- ElevenLabs uses `eleven_flash_v2_5`. `eleven_multilingual_v2` does not support Vietnamese.

### 4. Look before rendering

```bash
npm run check -- <slug>
npm run stills -- <slug>
```

Open `out/<slug>/stills/sheet.png` and look at it. Check: no text touches the edges, Vietnamese marks are complete, text is readable over particles, the model is fully in frame, one clear focus per scene. Fix script.json and repeat. `--all` adds the forming and leaving phases, `--scene id` limits to some scenes, `--frames 10,200` picks frames. For long videos look at 4 to 6 of the busiest scenes at full size.

### 5. Render

```bash
npm run render -- <slug>
```

1080x1920, 30 fps, H.264 CRF 18. Every scene is its own cached segment, joined with `ffmpeg -c copy`. After an edit, run the same command: only changed scenes are rendered. `--scene id` forces one, `--force` forces all.

The command ends with its own checks: each new scene is drawn twice and compared, the video is compared with a freshly drawn frame, then frame count, size, frame rate, audio and brightness spikes. Deliver only when it prints `Checks passed`.

GPU: `--gl=angle` on macOS and Windows, `swangle` on Linux without an NVIDIA card (picked automatically). Plain `npx remotion studio`, `still` and `render` also work, with the slug as composition id; a single scene is `--frames=<from>-<to>` with the ranges printed by `npm run check`.

**Time:** the 18.9 s demo (5 scenes) took 82 to 168 s on an Apple M1 Pro with `angle`, concurrency 5. The spread comes from other programs running (load average 18 to 55). Plan 4 to 9 s of rendering per second of video. Editing one scene of that demo took 35 s. With `swangle` (no GPU) on the same machine, 5 s of video took 161 s: plan about 30 s per second of video. File size is about 2.6 MB per second.

### 6. Deliver

The file is `out/<slug>/<slug>.mp4`. Extract a few frames from that file and look at them before handing it over. Report the length, the voice used and anything you had to assume.

## script.json

```json
{
  "title": "Máy tính lượng tử và Bitcoin",
  "voice": { "provider": "vbee", "voiceId": "hn_male_manhdung_news_48k-fhg", "speed": 1 },
  "scenes": [
    {
      "id": "quy-mo",
      "voice": "Khoảng hai mươi hai nghìn địa chỉ.",
      "caption": "Khoảng 22.000 địa chỉ",
      "highlight": ["22.000"],
      "visual": [
        { "type": "ParticleField", "shape": "columns", "count": 22000 },
        { "type": "NumberReveal", "value": 22000, "y": 0.24 }
      ],
      "camera": "field-glide",
      "hold": 0.7
    }
  ]
}
```

`theme`, `look`, `camera`, `enter`, `exit` and `hold` are optional. A scene lasts as long as its audio, plus 0.3 s, plus `hold`.

### Adding music later

Only on request. Put a file the user may use in `public/music`, add `"music": { "file": "nen.mp3", "volume": 0.22, "duckTo": 0.13 }` next to `voice`, and run `npm run render` again: the picture is cached, so only the sound is rebuilt. The music gets quieter while someone speaks. Keep it about 15 dB under the voice. To keep the version without music, make a second slug.

## Changing the template itself

Only when the user asks for a new component or a new look. Then:

- Everything is computed from the frame. No `useFrame`, `Math.random`, `Date.now` or CSS animation. `npm run check` rejects them.
- 3D goes inside `<ThreeCanvas width height>`; a `<Sequence>` inside it needs `layout="none"`.
- At most 60,000 particles per scene.
- Render `examples/catalog` afterwards: it shows every component.
- If installed, use the `remotion-best-practices` skill for Remotion rules (its `3d.md` first), `motion-design` for timing and easing, and `video-making` for script and pacing. They are not repeated here.

## Common failures

| Symptom | Cause and fix |
| --- | --- |
| Boxes or a thin font, broken marks | Font not loaded. Fonts are local in `public/fonts` and the render stops if one is missing: restore the files |
| Flicker, "came out different twice" | Something random without a seed, or clock time. Use `mulberry32(seed)` |
| Timeout, very slow frames | Too many particles or too many tabs. Lower `count`, then `--concurrency 2` |
| Text too small or split into pages | Sentence too long. Split the scene; text never leaves the frame, it shrinks |
| Words appear too early or late | Vbee has no word times. Add punctuation at pauses, or use `edge` or `elevenlabs` |

More in `references/troubleshooting.md`.
