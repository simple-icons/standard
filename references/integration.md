# Using Standard in a project

Use Node.js 22.18 or later. Install the package in your project for the Node.js API and Vite plugin.

```sh
npm install simple-icons-standard
```

For one-off conversions, [run the CLI](../SKILL.md#run-the-cli) with `npx`.

## Agent skill

Point your agent at [SKILL.md](../SKILL.md) or invoke the installed skill with a request like this.

> Use $simple-icons-standard to convert the SVGs in `icons/` into a new folder. Validate each file, report the strategy chosen for each icon and flag low-confidence results.

## Node.js

```js
import {readFile} from 'node:fs/promises';
import {convert, validate} from 'simple-icons-standard';

const source = await readFile('camera.svg', 'utf8');
const {svg, path, report} = convert(source, {title: 'Camera'});
validate(svg);
```

The result includes the complete `svg`, the `path` data for rendering and a conversion `report` with the chosen strategy and visual differences. Pass a title when the source lacks one. The API receives no filename.

By default, Auto selects a [treatment](strategies.md) for each icon. Read `report.strategy` for the selected strategy. Auto also returns `report.auto` with confidence, reason and scores. A multicolor input can now return a validated SVG even when confidence is low.

```js
if (report.auto?.confidence === 'low') {
  console.warn(report.title, report.strategy, report.auto.reason);
}
```

To override Auto, pass a strategy alongside the title. For example, use `{strategy: 'cutout', color: 'currentColor@0.2'}` to remove a faint fill or `{strategy: 'gap', gap: 0.5, gapMode: 'layered'}` to separate overlapping layers. Cutout accepts an array of paint keys. Catch the exported `Review` class to distinguish icons that need a decision from other failures.

## Conversion plans

Use `inspect(source)` for source parts and paints. Use `analyze(source, {title, gap})` for an editable plan of connected source regions. The options are optional when the SVG already has a title. This example changes only the gap on the [Launch](../fixtures/launch.svg) flames.

```js
import {readFile} from 'node:fs/promises';
import {analyze, convert, validate} from 'simple-icons-standard';

const source = await readFile('launch.svg', 'utf8');
const plan = analyze(source);
const flames = plan.regions.find(region => region.paints.includes('#ff502e'));
if (flames && 'gap' in flames) {
  flames.gap = 0.8;
}
const {svg, report} = convert(source, {plan});
validate(svg);
console.log(report.regions);
```

The `'gap' in region` check covers both Gap and Mixed. For [Ladybug](../fixtures/ladybug.svg), the only region uses `strategy: 'mixed'`. Changing its `gap` widens the seams while its `color` array keeps the spots transparent.

The package exports the TypeScript types `Plan` and `PlanRegion`. Save plans as JSON and reuse the exact source. See [plan fields and CLI replay](strategies.md#edit-a-conversion-plan). To let Mixed choose all local treatments with a shared width, use `convert(source, {strategy: 'mixed', gap: 0.8})`.

Source regions describe the artwork before conversion. Output areas describe the final path. A gap can split one source region into several output areas, so their indices can differ.

## Recoloring

For a single display color, style the SVG where it is rendered. To recolor disconnected areas independently, derive an additional export from the validated path. This example takes an already validated file and writes a sibling JSON array of path strings.

```sh
node --input-type=module - "$output" <<'JS'
import {readFile, writeFile} from 'node:fs/promises';
import {convert, splitAreas, validate} from 'simple-icons-standard';

const file = process.argv[2];
const svg = await readFile(file, 'utf8');
validate(svg);
const {path} = convert(svg);
const areas = splitAreas(path);
await writeFile(file + '.areas.json', JSON.stringify(areas), {flag: 'wx'});
JS
```

Render each string as its own path on the original 24 × 24 canvas. Preserve all subpaths in that string so holes stay transparent. Check the combined silhouette in one color before applying fills. One connected area can yield just one entry. Keep the original SVG if separate source layers are needed later.

### Canvas

Use `splitAreas` to match the resvg checks in the playground and Vite plugin. To check the silhouette with Canvas, import `splitAreasCanvas` directly from `simple-icons-standard`. No extra installation is needed.

```js
import {splitAreasCanvas} from 'simple-icons-standard';

const path = 'M14 0H24V24H14ZM0 0H10V24H0Z';
const areas = splitAreasCanvas(path, 24, {order: 'reading'});
```

Both functions take the same arguments and use the same geometry and ordering. Differences in antialiasing can cause one renderer to trigger `Review` near the 0.5% error threshold while the other passes.

### Area order

Both `splitAreas(path)` and `splitAreasCanvas(path)` return an array of path strings in automatic order. The canvas size defaults to 24. To choose a different order, pass the canvas size followed by an options object.

```js
const areas = splitAreas(path, 24, {order: 'counterclockwise'});
```

| `order` | How regions are numbered |
| --- | --- |
| `auto` (default) | Clockwise for regular rings, in reading order otherwise |
| `clockwise` | Start near twelve o’clock, move clockwise and finish at the center |
| `counterclockwise` | Start near twelve o’clock, move counterclockwise and finish at the center |
| `reading` | Top row first, left to right within each row |

Nested islands are grouped by the hole that contains them. The splitter visits each enclosing area first, then the islands in each occupied hole. Check any colors assigned by index when upgrading or changing the artwork or order.

See [How sorting works](https://litomore.github.io/singlepath/#how-sorting-works) for an interactive walkthrough of how Singlepath distinguishes a ring from a grid. For the calculations behind each step, read [How Singlepath orders areas](https://github.com/LitoMore/singlepath/blob/main/references/area-order.md).

## Vite

For Vite 8 or later, add `simpleIcons()` to the existing plugin list.

```js
import {defineConfig} from 'vite';
import simpleIcons from 'simple-icons-standard/vite';

export default defineConfig({plugins: [simpleIcons()]});
```

Opt in on each import. Vite runs conversion on the development server or at build time. Plain SVG imports retain Vite's normal behavior.

```js
import svg from './camera.svg?singlepath';
import path from './camera.svg?singlepath&path';
import parts from './camera.svg?singlepath&areas';
```

The plugin accepts one set of conversion options for all opted-in imports. Use `simpleIcons({plan})` only when all of them use the source that produced the plan. Preconvert exceptions individually when icons need conflicting treatments.

`?singlepath&areas` uses the default [area order](#area-order). To choose another order, call `splitAreas` in a Node.js script.

The three imports return an SVG string, its path data and an array of area path strings respectively. Use the exact suffixes above for the included TypeScript declarations. Add `/// <reference types="simple-icons-standard/client" />` to the project's environment declarations if needed. Keep ordinary SVG imports intact. Avoid combining output modes or adding `raw` or `url`. A pending review fails that import. Inspect the original and resolve the specific decision before retrying.

Verify the requested import in development and in the production build. For an SVG string, run `validate` on the returned value. For area imports, compare the combined geometry with the canonical SVG.
