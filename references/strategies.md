# Choosing a monochrome treatment

Auto is the default in the CLI, Node.js API, Vite plugin and playground. It compares valid results for Union, Cutout, both Gap placements and Mixed when available. With a single paint it uses Union. Review the choice at 24 px, especially when `report.auto.confidence` is low.

See [How strategy selection works](https://litomore.github.io/singlepath/#how-strategy-selection-works) to compare the scores. Use `--gap` to adjust the gap width considered by Auto. To choose paints or placement yourself, use `--strategy cutout` with `--color` or `--strategy gap` with `--gap-mode`.

Inspect the original when paint affects the result. The inspection script uses the Node.js API. [Install the package](integration.md) in your project and set `input` to the SVG file path.

```sh
node --input-type=module - "$input" <<'JS'
import {readFile} from 'node:fs/promises';
import {inspect} from 'simple-icons-standard';

const source = await readFile(process.argv[2], 'utf8');
const {title, colors, translucent, gradients} = inspect(source);
console.log(JSON.stringify({title, colors, translucent, gradients}, null, 2));
JS
```

Use the exact keys in `colors`. White is opaque. A faint layer can complete the outline. Treat `currentColor` and `currentColor@0.2` as separate choices. Check `translucent` for opacity and `gradients` for paint servers. Fully transparent paint contributes no visible area.

| Intended result | CLI options | Inspect at icon size |
| --- | --- | --- |
| Automatic selection | `--strategy auto` (default) | Are the important details still visible? |
| One solid silhouette | `--strategy union` | Do letters, counters or overlapping shapes disappear? |
| Interior detail becomes transparent | `--strategy cutout --color '#ffffff'` | Does the surrounding rim stay intact? |
| Preserve an overlapping foreground shape | `--strategy gap --gap 0.5 --gap-mode layered` | Does removing space from the lower shape break a thin edge? |
| Separate adjacent peers | `--strategy gap --gap 0.5 --gap-mode centered` | Does sharing the gap remove a small part? |
| Combine treatments within or across regions | `--strategy mixed --gap 0.5` | Are holes open and adjacent layers still distinct? |

Repeat `--color` for multiple cutouts, for example `--color '#ffffff' --color 'url(#g)'` when both keys are present. Keep at least one visible paint. Global Cutout removes every visible occurrence of a key. Use a plan to remove it in just one connected region. Within that region the key still affects every occurrence.

## Mixed

Mixed can remove enclosed details and separate the remaining paints in one connected region. It also works when separate multicolor regions call for different treatments or gap placements. Single-paint islands stay solid. Auto skips unavailable candidates. An explicit `--strategy mixed` request exits 2 if the icon does not qualify.

Use `--strategy mixed --gap 0.8` to widen all gaps from the default of 0.5 units on the 24 × 24 canvas. Mixed chooses the paints and gap placements, so omit `--color` and `--gap-mode`. Read the shared width in `report.gap` and compare the entries in `report.regions`.

- [Ladybug](../fixtures/ladybug.svg) has one `mixed` region. Cutout removes all six spots painted `#1c203c`. Layered Gap separates the head from the wings and the wings from each other.
- [Launch](../fixtures/launch.svg) has two regions. Cutout opens the rocket window in one. Layered Gap separates the flames in the other.

## Edit a conversion plan

Use a plan to set local treatments even when Auto recommends a single strategy. For one source file, generate a plan in a fresh directory.

```sh
work=$(mktemp -d)
npx simple-icons-standard analyze "$input" -o "$work/plan.json"
```

Omit `-o` to print JSON. Use `--title` to set the name and `--gap` to set the width considered by Auto. Locate features by `box` in source coordinates and the exact paint keys in `paints`. Keep `source`, the top-level recommended `strategy` and each region's zero-based `id`, `box` and `paints` intact.

| Region strategy | Editable settings |
| --- | --- |
| `union` | Keep all paints solid. |
| `cutout` | Set `color` to an array of local paint keys. Remove at least one and retain at least one. |
| `gap` | Set `gapMode` to `centered` or `layered` and `gap` to a number greater than 0 and less than 24. |
| `mixed` | Set `color` as for Cutout, leaving at least two paints. Set `gapMode` and `gap` as for Gap. |

For Ladybug, change `regions[0].gap` to 0.8 and keep `color` set to `["#1c203c"]` and `gapMode` to `layered`. For Launch, change the flames' `gap` to 0.8 and keep the window's `color` array unchanged. Apply the plan to the same SVG text. Even whitespace changes require a new plan.

```sh
npx simple-icons-standard convert "$input" --plan "$work/plan.json" -o "$work/edited.svg"
npx simple-icons-standard validate "$work/edited.svg"
```

With `--plan`, omit `--strategy`, `--color`, `--gap` and `--gap-mode`. The plan title applies unless overridden with `--title`. Check the applied treatments in `report.regions`, including individual gap widths. When widths differ, the report omits the top-level `gap`. Use Standard for both steps because the plan records the conversion profile. See the [Node.js example](integration.md#conversion-plans) for scripted edits.

## Compare a duotone icon

For [the airplane example](examples.md#start-from-an-iconify-id), use two fresh paths in the same scratch directory. The key below comes from inspection.

```sh
npx simple-icons-standard convert "$input" --title Airplane --strategy union -o "$work/solid.svg"
npx simple-icons-standard convert "$input" --title Airplane --strategy cutout --color 'currentColor@0.2' -o "$work/outline.svg"
npx simple-icons-standard validate "$work/solid.svg"
npx simple-icons-standard validate "$work/outline.svg"
```

Union makes the translucent interior solid. Cutout removes it while keeping the opaque outline. Compare the wing and tail shapes. If a transparent interior is requested, choose the outline. If the user needs both opacity levels, retain the source as a separate variant. Splitting the flattened silhouette cannot restore the hidden boundary.
