# Choosing a monochrome treatment

Auto is the default in the CLI, Node.js API, Vite plugin and playground. It compares valid results for Union, Cutout and both Gap placements. With a single paint it uses Union. Review the choice at 24 px, especially when `report.auto.confidence` is low.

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

Repeat `--color` for multiple cutouts, for example `--color '#ffffff' --color 'url(#g)'` when both keys are present. Keep at least one visible paint. Selection applies to every occurrence of a key. If the same paint must be kept in one place and removed in another, get a source that distinguishes those regions. Gap width uses the output canvas units.

## Compare a duotone icon

For [the airplane example](examples.md#start-from-an-iconify-id), use two fresh paths in the same scratch directory. The key below comes from inspection.

```sh
npx simple-icons-standard convert "$input" --title Airplane --strategy union -o "$work/solid.svg"
npx simple-icons-standard convert "$input" --title Airplane --strategy cutout --color 'currentColor@0.2' -o "$work/outline.svg"
npx simple-icons-standard validate "$work/solid.svg"
npx simple-icons-standard validate "$work/outline.svg"
```

Union makes the translucent interior solid. Cutout removes it while keeping the opaque outline. Compare the wing and tail shapes. If a transparent interior is requested, choose the outline. If the user needs both opacity levels, retain the source as a separate variant. Splitting the flattened silhouette cannot restore the hidden boundary.
