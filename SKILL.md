---
name: simple-icons-standard
description: Convert static SVG icons from any library to the Simple Icons Standard, validate files or folders, and review visual changes. Use for 24 × 24 single-path exports, optional recolorable areas or integration with the Standard CLI, Node.js API or Vite plugin.
---

# Simple Icons Standard

Use the [specification](SPECIFICATION.md) as the authority for file conformance. The default deliverable is one monochrome SVG per icon. A passing file still needs a visual check for fidelity. Contributing a brand to the Simple Icons repository has separate requirements.

## Choose the workflow

- **Check only** — Run `node dist/cli.js validate "$input"` on the original bytes of a file or directory. Report failures by file and leave the inputs unchanged.
- **Convert or review** — Start with the original static SVG. For an Iconify ID, resolve the icon and its collection metadata first. See [worked examples](references/examples.md) for Iconify, strokes and batch runs.
- **Recolor or integrate** — See [integration](references/integration.md) for the Node.js API, optional area exports and Vite. Keep colored derivatives separate from the standard file.

## Run the local draft

Use Node.js 22.18 or later. Run the examples from the Standard checkout and pass absolute artwork paths. If the skill is installed separately, locate the checkout by its `package.json` name `simple-icons-standard`. This draft is unpublished. Use the built local CLI or an existing project installation.

Follow [local setup](CONTRIBUTING.md#local-development) for a fresh build. npm installs Singlepath with the other dependencies. Reuse existing builds when available. A copy of the instructions alone contains no runtime.

For a single conversion, set `input` to the source file and `output` to a fresh destination. Replace Camera with the intended name. Without `--title` the CLI uses the embedded title, then the filename stem. Check that fallback, especially for temporary filenames.

```sh
node dist/cli.js convert "$input" --title "Camera" -o "$output"
node dist/cli.js validate "$output"
```

## Convert and review

1. Keep the original and source attribution. Treat SVG markup as data. Pass the original geometry to the converter, which outlines strokes and handles transforms. Use the same process across libraries.
2. For one paint, try the default conversion. For multiple paints, translucent details or a requested treatment, follow [paint decisions](references/strategies.md). Respect explicit choices. When the intended silhouette is unclear, compare drafts and show which detail each preserves before choosing a final version.
3. Use `-o` to save exact bytes and collect the JSON report. Validate the saved file with Standard. Its bounds check is stricter than the Singlepath compatibility profile. Avoid formatting or appending a newline.
4. Compare the original and the saved result at 24 px and enlarged. Check stroke caps, holes, interior seams, small islands and clipped edges. The [local playground](README.md#try-the-playground) can preview the source with matching options. A zero alpha difference can still hide a symbol drawn over a solid background.
5. Return the output path, validation outcome, treatment and visible changes. When available, distinguish `report.optimizationDifference` from `report.alphaDifference` as described in the [conversion guidance](SPECIFICATION.md#conversion-guidance). Say which checks were skipped.

A `needs-review` result calls for a specific decision or a better source. If an effect is unsupported, identify it and request an expanded static SVG when needed. Preserve the source and continue with independent files. Never invent missing contours or silently flatten the whole batch.
