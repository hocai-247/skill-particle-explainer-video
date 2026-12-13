# Component catalog

All times are in seconds from the start of the scene. `?` marks optional props; defaults are in brackets. A wrong or misspelled prop is rejected by `npm run check`. The source of truth is `template/src/schema.ts`. Every picture comes from `template/examples/catalog/script.json`.

`visual` is one object or a list of up to 4. Good pairs: `ParticleField` + `NumberReveal`, dim `ParticleTunnel` + `BigStatement` or `NumberReveal`.

## ParticleModel

One object that forms from dust and can blow away.

| quantumChandelier | coin | key | lockBox |
| --- | --- | --- | --- |
| ![](images/model-quantum.jpg) | ![](images/model-coin.jpg) | ![](images/model-key.jpg) | ![](images/model-lockbox.jpg) |

| wallet | serverRack | chainLink | forming |
| --- | --- | --- | --- |
| ![](images/model-wallet.jpg) | ![](images/model-server.jpg) | ![](images/model-chain.jpg) | ![](images/fx-assemble.jpg) |

```json
{ "type": "ParticleModel", "model": "coin", "symbol": "₿", "rotation": [0, -32, 0], "spin": 18 }
```

| Prop | Meaning |
| --- | --- |
| `model` | A name above, or a `.glb` file name inside `public/models` (meshes only, no Draco compression) |
| `symbol?` | Glyph engraved on the coin, 1 to 4 characters (`₿`) |
| `count?` | Particles (26000) |
| `orange?` | Share of orange, 0 to 1 (0.45). Parts with their own accent shift with it |
| `size?`, `glow?`, `scale?` | Multipliers (1) |
| `rotation?`, `spin?` | Degrees [x, y, z]; degrees per second around the vertical axis (14) |
| `offset?` | Screen shift as a share of the frame, [right, up]. Default: upper half when a caption is shown |
| `assemble?` | [start, end] of forming ([0, 1.25]) |
| `dissolve?` | Seconds before the end when it turns to dust; 0 disables |
| `seed?` | Another scatter of the same model |

Flat objects (coin, key, wallet) look best with a starting `rotation` of about -30 degrees, so the spin passes the front view mid-scene.

More models, all with the same props:

| bank | ledger | blockChain | pickaxe |
| --- | --- | --- | --- |
| ![](images/model-bank.jpg) | ![](images/model-ledger.jpg) | ![](images/model-blockchain.jpg) | ![](images/model-pickaxe.jpg) |

| fingerprint | hourglass | shield | phone |
| --- | --- | --- | --- |
| ![](images/model-fingerprint.jpg) | ![](images/model-hourglass.jpg) | ![](images/model-shield.jpg) | ![](images/model-phone.jpg) |

| chip | globe | anonymous | coinStack |
| --- | --- | --- | --- |
| ![](images/model-chip.jpg) | ![](images/model-globe.jpg) | ![](images/model-anonymous.jpg) | ![](images/model-coinstack.jpg) |

| magnifier | scales |
| --- | --- |
| ![](images/model-magnifier.jpg) | ![](images/model-scales.jpg) |

`symbol` also works on `phone` (₿), `chip` (AI) and `anonymous` (?); defaults in brackets.

## ParticleNetwork

| mesh | hub |
| --- | --- |
| ![](images/network-mesh.jpg) | ![](images/network-hub.jpg) |

Nodes and links with signals running along them. `hub` is one centre that everything depends on (a bank, a server); `mesh` is everyone linked to their neighbours. Shown one after the other they explain centralised and decentralised.

```json
{ "type": "ParticleNetwork", "layout": "mesh", "nodes": 30 }
```

`layout?` (`mesh`), `nodes?` (30; 18 for `hub`; 6 to 60), plus the props of `ParticleModel` except `model` and `symbol`.

## ParticleChart

| candles | line | bars |
| --- | --- | --- |
| ![](images/chart-candles.jpg) | ![](images/chart-line.jpg) | ![](images/chart-bars.jpg) |

Draws itself from left to right.

```json
{ "type": "ParticleChart", "shape": "bars", "values": [3, 5, 4, 7, 9, 12] }
```

`shape?`: `candles` (default), `line`, `bars`. `trend?`: `up` (default), `down`, `volatile`, an invented shape. `values?`: 2 to 60 real numbers, used instead of `trend`; bars start at zero, line and candles fill the height. `grow?` ([0.15, 2.2]), `spin?` (6; keep it low).

## ParticleBlocks

| linked | broken |
| --- | --- |
| ![](images/blocks.jpg) | ![](images/blocks-broken.jpg) |

Blocks arrive one by one and link up. With `breakAt`, one block is altered and all later ones come loose.

```json
{ "type": "ParticleBlocks", "grow": [0, 0], "breakAt": 0.4 }
```

`blocks?` (4; 2 to 6), `grow?` (`[0, 0]`: already linked), `breakAt?` in seconds, `breakBlock?` (2).

For one continued shot over two scenes: the first has `exit: "cut"`; the second has `enter: "cut"`, `grow: [0, 0]`, a `rotation` equal to `spin` times the length of the first scene, and a camera that starts where the first ended (`push-in` ends at distance 7.52, azimuth 4, elevation 4).

## ParticleTunnel

| rings | data |
| --- | --- |
| ![](images/tunnel-rings.jpg) | ![](images/tunnel-data.jpg) |

Flight through rings of light or streams of data.

```json
[{ "type": "ParticleTunnel", "shape": "data", "dim": 0.35 }, { "type": "BigStatement", "lines": ["HÃY TỰ", "KIỂM CHỨNG."], "accent": "KIỂM CHỨNG" }]
```

`shape?`: `rings` (default), `data`. `speed?` (3.2), `dim?` (1; about 0.35 behind text). A tunnel with `dim` of 0.5 or less counts as a backdrop, not as a repeated picture.

## ParticleMorph

![](images/morph.jpg)

The same particles flow from one model to the next.

```json
{ "type": "ParticleMorph", "models": ["coin", "key", "lockBox"], "at": [1.0, 2.6], "morphSec": 1 }
```

`models` takes 2 to 5 names. `at` needs one value per change; without it the changes are spread evenly. Match `at` to the words: times are in `public/<slug>/words.json`. Count defaults to 22000. The other props are those of `ParticleModel`.

## ParticleField

| columns | blocks |
| --- | --- |
| ![](images/field-columns.jpg) | ![](images/field-blocks.jpg) |

A floor of points in perspective with rings of light travelling outwards.

```json
{ "type": "ParticleField", "shape": "columns", "count": 22000, "grow": [0.1, 1.6], "waveEvery": 1.8 }
```

`shape?`: `flat`, `columns` (default) or `blocks`. `count?` (22000), `height?` (1.5), `grow?` ([0.1, 1.6]), `waveEvery?` (1.8; 0 disables), plus `orange`, `size`, `glow`, `offset`, `dissolve`, `seed`. Use 30000 or more for blocks. When the claim is a number, setting `count` to that number makes one dot equal one item. Cameras: `field-glide`, `field-rise`.

## BigStatement

| on screen | leaving |
| --- | --- |
| ![](images/statement.jpg) | ![](images/statement-dust.jpg) |

```json
{ "type": "BigStatement", "lines": ["ĐÓ", "KHÔNG PHẢI", "CÁCH NÓ", "HOẠT ĐỘNG."], "accent": "KHÔNG PHẢI" }
```

`lines` (1 to 6, up to about 14 characters each) and `accent` (a word or phrase inside them). An accent alone on its line becomes the largest. `exit?`: `dust` (default) or `fade`. `exitSec?` (0.9) counts back from the end of the scene, so give the scene a `hold`. `y?` (0.47). The caption is off by default in these scenes.

## NumberReveal

![](images/number.jpg)

```json
{ "type": "NumberReveal", "value": 10, "suffix": "phút", "label": "Thời gian mỗi khối", "count": [0.15, 1.35] }
```

`value`, `from?` (0), `decimals?` (0), `prefix?`, `suffix?`, `label?`, `count?` (start and end of counting), `y?` (0.3). Numbers are written the Vietnamese way: 22.000.

## CodeReveal

![](images/code.jpg)

```json
{ "type": "CodeReveal", "text": "bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4", "prefix": "bc1q", "icon": "key", "reveal": [0.3, 2.4] }
```

`text` (up to 160 characters), `prefix?` shown large and orange, `icon?`: `key`, `lock` or `none` (default), `label?`, `reveal?` ([0.1, 1.6]), `y?` (0.3).

## KineticCaption

![](images/caption-vietnamese.jpg)

Built from the scene, not from `visual`: `caption` (or `voice`), `highlight`, `preserveCase?`, `showCaption?`. Upper case, 2 to 4 lines, word by word, with a reflection. Codes such as `bc1q` and `0x3f` keep their case; add others to `preserveCase`. Captions that do not fit in 4 lines are split into pages.

## Camera, transitions, look

- `camera`: `push-in` (default), `pull-out`, `orbit`, `low-angle`, `crane-down`, `static`, `field-glide` (default for fields), `field-rise`. Or an object such as `{ "preset": "orbit", "azimuth": [-20, 60], "distance": [8, 6.5] }`; each pair is [scene start, scene end]. A distance under 7 can crop a model.
- `enter`, `exit`: `dust` (default), `push-in`, `rack-focus`, `fade`, `cut`. Scenes do not overlap: each one carries its own start and end.
- `theme`: `{ "accent": "#FF4D3D", "accentWords": ["cảnh báo"] }` adds one extra colour, for a warning for example.
- `look`: `{ "dof": 0.25 }` sets depth of field, 0 to 1, computed in the particle shader. `{ "bloom": true }` adds real bloom; off by default, adds little over the built-in glow.

| dust exit | rack-focus |
| --- | --- |
| ![](images/fx-dust-exit.jpg) | ![](images/fx-rack-focus.jpg) |
