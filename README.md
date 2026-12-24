![Simple Icons Standard — twelve colored petals converted into one monochrome SVG path](assets/cover.svg)

**[Simple Icons Standard](https://standard.simpleicons.org/)** is a [file format](SPECIFICATION.md) and toolkit for using icons from different libraries together. Each icon has a title and one monochrome SVG path, centered on a 24 × 24 canvas.

## Why one path?

A toolbar might use a Lucide camera, a Tabler pencil and a custom logo. Each SVG can have different strokes, fills and viewBox dimensions. Convert them once, then render all three with the same component. Set `fill="currentColor"` on the component and each icon follows the text color.

The converter uses [Singlepath](https://github.com/LitoMore/singlepath) to turn strokes into filled outlines. For multicolor icons, Auto compares Union, Cutout, Gap and, when available, Mixed. Mixed can combine cutouts and gaps in the same region or apply different treatments to separate regions. You can [override the choice](references/strategies.md) to preserve specific details. The validator can check a whole icon set in CI without rewriting any files.

## Try the playground

[Open the playground](https://standard.simpleicons.org/playground/) or [run it locally](CONTRIBUTING.md#playground) to try **Bloom**, the example on the cover. Choose **Areas** and hover over a number to highlight its petal. Change **Order** to see how the petals are numbered, or choose **Color areas** to [recolor individual petals](references/integration.md#recoloring) in a separate export.

Open [Ladybug](https://standard.simpleicons.org/playground/?example=ladybug) and choose **Edit regions**. The head and wings form one region. Widen the gap between the wings and watch all six spots stay open.

Try [Launch](https://standard.simpleicons.org/playground/?example=launch). Choose **Edit regions**, select the flames and set **Gap width** to 0.8. The window stays transparent. Choose **Done** to compare **Custom** with the automatic result or download the edited SVG.

Drop in your own SVG or [pick an icon from Iconify](references/examples.md#playground). Your files stay in the browser.

## Quick start

Use Node.js 22.18 or later. Install [simple-icons-standard](https://www.npmjs.com/package/simple-icons-standard) in your project.

```sh
npm install simple-icons-standard
```

For a one-off conversion, skip the install and run the [CLI](#cli) with `npx`.

### Agent skill

Install the [Simple Icons Standard skill](SKILL.md) from GitHub in your project folder.

```sh
npx skills add simple-icons/standard
```

Then try this prompt.

> Use $simple-icons-standard to convert the SVGs in `icons/` into a new folder. Validate each file, report the strategy chosen for each icon and flag low-confidence results.

### CLI

Convert a file and check the saved SVG. You can also [process a whole folder](references/examples.md#process-a-directory).

```sh
npx simple-icons-standard convert camera.svg --title Camera -o camera-icon.svg
npx simple-icons-standard validate camera-icon.svg
```

To change a specific region, run `npx simple-icons-standard analyze camera.svg -o plan.json`. [Edit the plan](references/strategies.md#edit-a-conversion-plan) and apply it with `convert camera.svg --plan plan.json -o edited.svg`.

### Node.js API

Get the complete SVG and its path data in a [Node.js script](references/integration.md#nodejs).

```js
import {readFile} from 'node:fs/promises';
import {convert} from 'simple-icons-standard';

const source = await readFile('camera.svg', 'utf8');
const {svg, path} = convert(source, {title: 'Camera'});
```

Use [`analyze(source, {title})`](references/integration.md#conversion-plans) to edit source regions before conversion. For a separate path per output area, import `splitAreas` from the same package. Call `splitAreas(path)` for the default order or `splitAreas(path, 24, {order: 'reading'})` to [choose an order](references/integration.md#area-order). The package also exports [`splitAreasCanvas`](references/integration.md#canvas) for checking the silhouette with Canvas.

### Vite plugin

Add the [Vite plugin](references/integration.md#vite) to `vite.config.js`.

```js
import simpleIcons from 'simple-icons-standard/vite';

export default {plugins: [simpleIcons()]};
```

In your app, append `?singlepath` to convert an icon at build time.

```js
import camera from './camera.svg?singlepath';
```

If the source has no title, the plugin uses the filename stem (`camera` here).

## License

MIT
