# Conversion examples

Use Node.js 22.18 or later and run the [CLI](../SKILL.md#run-the-cli) with `npx`. Use a fresh scratch directory for drafts.

## Playground

[Open the playground](https://standard.simpleicons.org/playground/) and drop in a file or paste SVG markup. Conversion runs in the browser. For multicolor imports, **Auto** shows its choice, confidence and reason. Select **Union**, **Cutout**, **Gap** or **Mixed** when available to override it. Choosing **Pick from Iconify** contacts Iconify and may also load a collection from jsDelivr. Search by keyword, browse a collection or enter an ID such as `tabler:fish`. Check the source and license linked in the picker before reusing an icon.

- Open [Ladybug](https://standard.simpleicons.org/playground/?example=ladybug) and choose **Edit regions**. The single region uses **Mixed**. Keep the spot paint selected and change **Gap placement** from **Layered** to **Centered**. Compare the wing edges and check that all six spots stay open. Mixed appears for regions with at least three paints. Leave at least two for Gap.
- Open [Launch](https://standard.simpleicons.org/playground/?example=launch). **Mixed** cuts out the window and separates the flames. Choose **Edit regions** and click the flames in the source or select them in the list. Change **Gap width** to 0.8 and compare the previews at 16, 24 and 32 px. **Auto** restores one recommendation, **Reset all** restores the entire draft and **Cancel** discards unsaved changes.
- Choose **Done** to save a **Custom** result. Switch strategies and return to **Custom** to export the edited icon. Changing the source or reloading clears edits. To replay them later, open **Use these settings in code** while **Custom** is active and save both `icon.svg` and [`plan.json`](strategies.md#edit-a-conversion-plan).
- Try `ph:airplane-duotone`. **Union** gives you a solid plane. **Cutout** lets you remove the 20% fill and keep the outline.
- Try **Target**. Auto chooses Cutout to keep the central dot and outer ring. Select **Gap** and change the width to 0.3 to see the two circular gaps.
- Try **Layers**. **Gap** keeps the three layers distinct. In **Cutout**, select the swatches to remove. **Suggest** selects paints to remove and **Invert** swaps the paints to keep and remove.
- Try **Bloom → Areas**. Hover over a numbered thumbnail or focus it with Tab to highlight its petal. Choose **Color areas**, recolor petal 2, then change **Order** to **Counterclockwise**. The same petal now appears as number 12 and keeps its color. Switch back to **SVG** for the single path.

Open **Use these settings in code** to copy the CLI, Node.js or Vite example. With **Areas** selected, the Node.js example includes your [area order](integration.md#area-order).

## Start from an Iconify ID

For `ph:airplane-duotone`, install the Phosphor collection and Iconify utilities in your project.

```sh
npm install --save-dev @iconify-json/ph @iconify/utils
```

Resolve aliases, transforms and dimensions with the Iconify utilities. A bare `body` fragment can lose the collection's viewBox. For a different ID, change the collection import and icon name together. Preserve the ID, source and license alongside the deliverable.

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

If the requested collection is unavailable locally, use an SVG export or select **Pick from Iconify** in the playground. Inspect this example and [compare both treatments](strategies.md#compare-a-duotone-icon) before selecting an output.

## Outline strokes

Use the [single-file commands](../SKILL.md#run-the-cli) with a Tabler or Lucide camera SVG. Pass the complete SVG including its inherited stroke attributes. The converter outlines strokes as part of conversion. Check that open ends, rounded joins and gaps survive. No separate unstroke step is needed.

Omitting `-o` writes SVG bytes to stdout. Redirecting stdout to a file bypasses the CLI's overwrite protection.

## Separate overlapping layers

Save the [Layers example](../fixtures/layers.svg) as `layers.svg` in your working directory. Compare the foreground edge with the lower edges.

```sh
work=$(mktemp -d)
npx simple-icons-standard convert layers.svg --title Layers --strategy gap --gap 0.5 --gap-mode layered -o "$work/layers.svg"
npx simple-icons-standard validate "$work/layers.svg"
```

Set `output="$work/layers.svg"` to try [exporting areas](integration.md#recoloring). Recoloring each layer requires retaining the gaps during conversion.

## Process a directory

Set `sources` to a directory of SVG files and `destination` to a fresh directory outside it. Omit `--title`. The CLI recurses, mirrors subdirectories, refuses existing files and continues after individual failures.

```sh
npx simple-icons-standard convert "$sources" -o "$destination"
```

Capture the exit code before running another command. Read JSON lines from both streams. Successes go to stdout and diagnostics go to stderr. For each success, check `report.strategy`. Flag any result with `report.auto?.confidence === 'low'` for visual review, even on exit 0. Manual strategies omit `report.auto`.

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | All files succeeded | Validate the saved directory. |
| 2 | At least one file needs review, with no errors | Review the affected files separately. |
| 1 | An error occurred, possibly alongside review items | Inspect each diagnostic and preserve successful outputs. |

Run `npx simple-icons-standard validate "$destination"` if files were saved. Reconcile that result with the input list. Validating a partial directory only checks the files that exist. Retry individual pending files with their own options and fresh destinations.
