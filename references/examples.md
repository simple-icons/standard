# Local conversion examples

Run the shell examples from the [built Standard checkout](../CONTRIBUTING.md#local-development). Use a fresh scratch directory for drafts.

## Playground

[Open the local playground](../CONTRIBUTING.md#playground) and drop in a file or paste SVG markup. Conversion runs in the browser. Choosing **Pick from Iconify** contacts Iconify and may also load a collection from jsDelivr. Search by keyword, browse a collection or enter an ID such as `tabler:fish`. Check the source and license linked in the picker before reusing an icon.

- Try `ph:airplane-duotone`. **Union** gives you a solid plane. **Cutout** lets you remove the 20% fill and keep the outline.
- Try **Layers**. **Gap** keeps the three layers distinct. In **Cutout**, select the swatches to remove. **Auto** suggests a selection and **Invert** swaps the paints to keep and remove.
- Try **Bloom → Areas → Color areas** for a separate multicolor download. Switch back to **SVG** for the single path.

Open **Integration** to copy the CLI, Node.js or Vite example with your current settings.

## Start from an Iconify ID

For `ph:airplane-duotone`, use the installed `@iconify-json/ph` collection. Resolve aliases, transforms and dimensions with the Iconify utilities. A bare `body` fragment can lose the collection's viewBox. For a different ID, change the collection import and icon name together. Preserve the ID, source and license alongside the deliverable.

```sh
work=$(mktemp -d)
input="$work/airplane.svg"
node --input-type=module - "$input" <<'JS'
import {writeFile} from 'node:fs/promises';
import {icons} from '@iconify-json/ph';
import {getIconData, iconToHTML, iconToSVG} from '@iconify/utils';

const icon = getIconData(icons, 'airplane-duotone');
if (!icon) throw new Error('Unknown icon in this collection');
const {body, attributes} = iconToSVG(icon);
await writeFile(process.argv[2], iconToHTML(body, attributes), {flag: 'wx'});
JS
```

These packages are development fixtures. If the requested collection is unavailable locally, use an SVG export or select **Pick from Iconify** in the playground. Inspect this example and [compare both treatments](strategies.md#compare-a-duotone-icon) before selecting an output.

## Outline strokes

Use the [single-file commands](../SKILL.md#run-the-local-draft) with a Tabler or Lucide camera SVG. Pass the complete SVG including its inherited stroke attributes. The converter outlines strokes as part of conversion. Check that open ends, rounded joins and gaps survive. No separate unstroke step is needed.

Omitting `-o` writes SVG bytes to stdout. Redirecting stdout to a file bypasses the CLI's overwrite protection.

## Separate overlapping layers

Use the layers fixture in this project to compare the foreground edge with the lower edges. Use a fresh `work` directory.

```sh
node dist/cli.js convert fixtures/layers.svg --title Layers --strategy gap --gap 0.5 --gap-mode layered -o "$work/layers.svg"
node dist/cli.js validate "$work/layers.svg"
```

Set `output="$work/layers.svg"` to try [exporting areas](integration.md#recoloring). Recoloring each layer requires retaining the gaps during conversion.

## Process a directory

Set `sources` to a directory of SVG files and `destination` to a fresh directory outside it. Omit `--title`. The CLI recurses, mirrors subdirectories, refuses existing files and continues after individual failures.

```sh
node dist/cli.js convert "$sources" -o "$destination"
```

Capture the exit code before running another command. Read JSON lines from both streams. Successes go to stdout and diagnostics go to stderr.

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | All files succeeded | Validate the saved directory. |
| 2 | At least one file needs review, with no errors | Review the affected files separately. |
| 1 | An error occurred, possibly alongside review items | Inspect each diagnostic and preserve successful outputs. |

Run `node dist/cli.js validate "$destination"` if files were saved. Reconcile that result with the input list. Validating a partial directory only checks the files that exist. Retry individual pending files with their own options and fresh destinations.
