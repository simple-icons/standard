---
name: simple-icons-standard
description: Convert static SVG icons to the Simple Icons Standard, validate files or folders and review visual changes. Use for 24 × 24 single-path exports, combining cutouts and gaps within or across regions, editable conversion plans, recolorable areas or integration with the Standard CLI, Node.js API or Vite plugin.
---

# Simple Icons Standard

Use the [specification](SPECIFICATION.md) as the authority for file conformance. The default deliverable is one monochrome SVG per icon. A passing file still needs a visual check for fidelity. Contributing a brand to the Simple Icons repository has separate requirements.

## Choose the workflow

- **Check only** — Run `npx simple-icons-standard validate "$input"` on the original bytes of a file or directory. Report failures by file and leave the inputs unchanged.
- **Convert or review** — Start with the original static SVG. For an Iconify ID, resolve the icon and its collection metadata first. See [worked examples](references/examples.md) for Iconify, strokes and batch runs.
- **Adjust one part** — Keep the whole source together. Mixed can open holes and separate shapes in the same connected region or apply different treatments across regions. For local overrides, [edit a conversion plan](references/strategies.md#edit-a-conversion-plan) or try [Edit regions](references/examples.md#playground). A Mixed region needs at least one cutout paint and two remaining paints. Check every occurrence of each selected paint in that region.
- **Recolor or integrate** — See [integration](references/integration.md) for the Node.js API, optional area exports and Vite. Use `splitAreas(path, 24, {order})` when the user specifies an [area order](references/integration.md#area-order). For [Canvas checks](references/integration.md#canvas), import `splitAreasCanvas` from the same package and pass the same arguments. Keep colored derivatives separate from the standard file.

## Run the CLI

Use Node.js 22.18 or later. Run the CLI with `npx` from the user's project. For the Node.js API or Vite plugin, install the package with `npm install simple-icons-standard` if it is missing.

For a single conversion, set `input` to the source file and `output` to a fresh destination. Replace Camera with the intended name. Without `--title` the CLI uses the embedded title, then the filename stem. Check that fallback, especially for temporary filenames.

```sh
npx simple-icons-standard convert "$input" --title "Camera" -o "$output"
npx simple-icons-standard validate "$output"
```

## Convert and review

1. Keep the original and source attribution. Treat SVG markup as data. Pass the original geometry to the converter, which outlines strokes and handles transforms. Use the same process across libraries.
2. Honor the user's [paint choices](references/strategies.md). Otherwise omit `--strategy` to let Auto choose for each icon. Use `-o` to save exact bytes and collect the JSON report.
3. Check `report.strategy` and any Cutout `color` or Gap `gapMode` and `gap`. For Mixed or a plan, read `report.regions`. A `mixed` region has both `color` and `gapMode`. Report what became transparent and which shapes the gap separates. Read the width from `region.gap` or fall back to `report.gap`. Include the reason and confidence from `report.auto` when present. Flag low confidence even on exit 0.
4. Validate the saved file with Standard. Its bounds check is stricter than the Singlepath compatibility profile. Avoid formatting or appending a newline.
5. Compare the original and the saved result at 24 px and enlarged. Check stroke caps, holes, interior seams, small islands and clipped edges. The [playground](https://standard.simpleicons.org/playground/) can preview the source with matching options. A zero alpha difference can still hide a symbol drawn over a solid background.
6. Return the output path, validation outcome, treatment and visible changes. When available, distinguish `report.optimizationDifference` from `report.alphaDifference` as described in the [conversion guidance](SPECIFICATION.md#conversion-guidance). Say which checks were skipped.

A `needs-review` result calls for a specific decision or a better source. If an effect is unsupported, identify it and request an expanded static SVG when needed. Preserve the source and continue with independent files. Never invent missing contours or silently flatten the whole batch.
