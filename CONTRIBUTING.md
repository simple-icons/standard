# Local development

Use Node.js 22.18 or newer. The root package contains the API, CLI and Vite plugin. The private `web` workspace contains the website and browser tests. Both share the root `package-lock.json`.

Run these commands from the project root.

```sh
npm ci
npm run build
```

For package-only development, run `npm ci --workspaces=false` and `npm test`. For the playground alone, run `npm ci -w web` and `npm run dev -w web`. Use the full installation for `npm run check`.

[Package CI](.github/workflows/ci.yml) uses the latest Node.js release to build and test the package, run XO and TypeScript checks, and run both Iconify suites. It runs on pull requests and pushes to `main` that touch the package. You can also run it manually from the Actions tab.

The root uses Vite to type-check and test the plugin. Vite is an optional peer for consumers. The playground declares its own Vite development dependency for the site build.

To run the test suites separately from setup, use the following commands.

```sh
npm run check
npm run test:iconify
npm run test:iconify -- --strokes
```

The default tests cover the file format, CLI and Vite development and production imports. The Iconify tests use pinned data packages as development fixtures. They select common names and evenly spaced entries from nine sorted icon sets, 24 per set. The stroke run samples 100 entries per set across four sets and checks that split areas render correctly. These samples can overlap. Use `--verbose` to see individual review reasons. Check changes to the expected review list against the original artwork before updating it.

## Use the package locally

After the [local build](#local-development), run this command in the consuming project. Replace the path with the absolute path to this checkout.

```sh
npm install /absolute/path/to/simple-icons-standard
```

Keep the Standard checkout available while using the local link. The [quick start](README.md#quick-start) now works in the consuming project.

## Code style

This project uses the same XO and TypeScript presets as Singlepath. Run `npm run lint -- --fix` to apply automatic fixes. The workspace settings enable format on save with the XO extension for VS Code.

Run `npm run check` to lint the project, type-check the package and playground, and run the default tests. Use `npm run typecheck` for type checks alone. Only `npm run build` emits the package files into `dist/`. The browser and Iconify tests run separately.

## Playground

After `npm ci`, run `npm run dev -w web` and open the printed URL. Select Playground or visit `/playground/` for the converter. The playground imports `src/index.ts` directly, so the package needs no separate build for local development. Vite renders the specification from this package's Markdown file.

The playground runs conversions in a module worker and uses `reference` from [Singlepath](https://github.com/LitoMore/singlepath) for the original preview. Import from `singlepath` in both the worker and the shared API. Vite selects the browser build, which bundles its WebAssembly modules and releases native paths automatically.

Keep the root and web workspace versions of Singlepath in sync. The region editor uses Standard's `analyze` and `convert` wrappers so plans use the same strict fit as the CLI. Test Mixed in one region with `/playground/?example=ladybug` and across regions with `/playground/?example=launch`. Check that local cutout paints, gap placement and width survive JSON replay. The editor matches the solid silhouette to source bounds because the output area order can differ from the plan's region IDs.

Use Atom to test replaying a browser plan in Node.js. The two engines can compute slightly different bounds for outlined strokes. If Singlepath reports a changed region after verifying the source and layout checksum, Standard retries with local bounds only when IDs and paint keys match and the differences are within 0.001% of each region's longest side. Recheck that diagnostic and the stale-plan tests when upgrading Singlepath.

The package exports both `splitAreas` and `splitAreasCanvas`. The playground and Vite plugin use `splitAreas` to check the silhouette with resvg. Switching the worker to `splitAreasCanvas` would still leave resvg in the bundle because conversion and validation need it. Canvas antialiasing can also change which icons trigger `Review` near the error threshold.

| Workspace command | Root shortcut | Purpose |
| --- | --- | --- |
| `npm run dev -w web` | `npm run dev` | Run the development server |
| `npm run build -w web` | `npm run build:web` | Type-check and build the static site in `web/dist/` |
| `npm run preview -w web` | `npm run preview` | Preview the production build |
| `npm test -w web` | `npm run test:web` | Build and test the site using locally installed Google Chrome |

Serve the contents of `web/dist/` at the web root. Vite pre-renders each route into a complete HTML document with React Router's `StaticRouter`. The browser hydrates the same layout with `BrowserRouter`, so internal navigation keeps the header and footer in place. No server runtime or catch-all rewrite is needed.

Define routes and social metadata in `web/src/pages.ts`. The Vite plugin generates the sitemap from those routes. Edit the shared navigation and footer in `web/src/app.tsx`. The build reads trusted HTML fragments from `web/content/` and prepares them in `web/build/content.ts`.

The overview uses the reference converter at build time to prepare its comparisons. The examples in `web/src/showcase.ts` also open in the playground via `?example=`. The specification and agent instructions come from `SPECIFICATION.md` and `SKILL.md`. Social images are 1200 × 630 PNGs. Keep `web/public/og.png` and `web/public/social/*.png` in sync with the vector sources in `assets/og.svg` and `assets/social/`.

## Cloudflare Pages

The root [Wrangler configuration](wrangler.jsonc) selects the `si-standard` Pages project and serves `web/dist`. For Git integration, use the repository root, production branch `main`, build command `npm run build:web` and output directory `web/dist`. The root `dist` directory contains the npm package.

To preview the production build locally, run `npm run build:web` and then `npx wrangler pages dev` from the repository root. For a manual deployment, authenticate with Wrangler and run `npm run deploy:web`. This builds the site and uploads it to Pages.

In the Pages project, add `standard.simpleicons.org` under **Custom domains** and follow the [DNS setup instructions](https://developers.cloudflare.com/pages/configuration/custom-domains/). This is a one-time step.
