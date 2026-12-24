import process from 'node:process';
import {Buffer} from 'node:buffer';
import {spawnSync} from 'node:child_process';
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {test} from 'node:test';
import {build, createServer} from 'vite';
import {
	analyze,
	convert,
	Review,
	splitAreas,
	splitAreasCanvas,
	validate,
} from 'simple-icons-standard';
import simpleIcons from 'simple-icons-standard/vite';

const launch = readFileSync('fixtures/launch.svg', 'utf8');
const square = '<svg viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20"/></svg>';
const icon = '<svg viewBox="0 0 24 24"><title>Dots</title><circle cx="6" cy="12" r="4"/><circle cx="18" cy="12" r="4"/></svg>';
const colors = '<svg viewBox="0 0 24 24"><rect width="24" height="24"/><circle cx="12" cy="12" r="5" fill="white"/></svg>';
const cli = (...args) => spawnSync(process.execPath, ['dist/cli.js', ...args], {encoding: 'utf8'});
function workspace(t) {
	const root = mkdtempSync(path.join(tmpdir(), 'simple-icons-'));
	t.after(() => rmSync(root, {recursive: true, force: true}));
	return root;
}

test('canonical, portable output and strict bounds', t => {
	const {svg, path: data} = convert(square, {title: '猫 & Dog'});
	t.assert.strictEqual(svg, `<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><title>&#29483; &amp; Dog</title><path d="${data}"/></svg>`);
	t.assert.strictEqual(validate(svg).title, '猫 & Dog');
	t.assert.strictEqual(convert(svg).svg, svg);
	t.assert.throws(() => validate(svg.replace(data, 'M-1 0H25V24H-1Z')), /GEO-001/u);
	t.assert.throws(() => validate(svg.replace('<path', '<path fill="red"')), /SER-001/u);
	t.assert.throws(() => convert(square), Review);
});

test('Auto chooses a cutout by default, and splitting the ring keeps its hole', t => {
	const {report, svg} = convert(colors, {title: 'Ring'});
	t.assert.strictEqual(report.strategy, 'cutout');
	t.assert.strictEqual(report.auto.strategy, report.strategy);
	t.assert.strictEqual(report.color, '#ffffff');
	t.assert.strictEqual(convert(colors, {title: 'Ring', strategy: 'auto'}).svg, svg);
	t.assert.notStrictEqual(convert(colors, {title: 'Ring', strategy: 'union'}).svg, svg);
	const {path: data, svg: manual} = convert(colors, {title: 'Ring', strategy: 'cutout', color: 'white'});
	t.assert.strictEqual(manual, svg);
	const parts = splitAreas(data);
	t.assert.strictEqual(parts.length, 1);
	t.assert.strictEqual(parts[0].match(/M/gu).length, 2);
	t.assert.strictEqual(splitAreas(convert(icon).path).length, 2);
});

test('Mixed preserves the window and separates the flames with an editable plan', t => {
	const auto = convert(launch);
	t.assert.strictEqual(auto.report.strategy, 'mixed');
	t.assert.strictEqual(auto.report.auto.strategy, 'mixed');
	t.assert.deepStrictEqual(auto.report.regions.map(region => region.strategy), ['cutout', 'gap']);
	const plan = analyze(launch);
	t.assert.strictEqual(convert(launch, {plan}).svg, auto.svg);
	t.assert.deepStrictEqual(plan.regions[0].color, ['#59dfff']);
	t.assert.strictEqual(plan.regions[1].gapMode, 'layered');
	plan.regions[1].gap = 0.8;
	const manual = convert(launch, {plan});
	t.assert.strictEqual(manual.report.auto, undefined);
	t.assert.strictEqual(manual.report.regions[1].gap, 0.8);
	t.assert.strictEqual(manual.svg, convert(launch, {strategy: 'mixed', gap: 0.8}).svg);
	t.assert.notStrictEqual(manual.svg, auto.svg);
	t.assert.strictEqual(validate(manual.svg).title, 'Launch');
	t.assert.throws(() => convert(launch + ' ', {plan}), Review);
	t.assert.throws(() => convert(launch, {plan, strategy: 'auto'}), /plan cannot/u);
	t.assert.throws(() => convert(colors, {title: 'Ring', strategy: 'mixed'}), Review);
});

test('Mixed opens six spots and separates the wings in one Ladybug region', t => {
	const source = readFileSync('fixtures/ladybug.svg', 'utf8');
	const auto = convert(source);
	t.assert.strictEqual(auto.report.strategy, 'mixed');
	t.assert.strictEqual(auto.report.gap, 0.5);
	const plan = analyze(source);
	t.assert.strictEqual(plan.regions.length, 1);
	const [region] = plan.regions;
	t.assert.strictEqual(region.strategy, 'mixed');
	t.assert.deepStrictEqual(region.color, ['#1c203c']);
	t.assert.strictEqual(region.gapMode, 'layered');
	t.assert.strictEqual(region.gap, auto.report.gap);
	t.assert.strictEqual(convert(source, {plan}).svg, auto.svg);
	region.gap = 0.8;
	const edited = convert(source, {plan});
	t.assert.strictEqual(edited.svg, convert(source, {strategy: 'mixed', gap: 0.8}).svg);
	t.assert.notStrictEqual(edited.svg, auto.svg);
	t.assert.strictEqual(validate(edited.svg).title, 'Ladybug');
	// The head has one contour. Each wing has an outline and three holes.
	t.assert.deepStrictEqual(splitAreas(edited.path).map(area => area.match(/M/gu).length).toSorted((a, b) => a - b), [1, 4, 4]);
	region.color = region.paints.slice(1);
	t.assert.throws(() => convert(source, {plan}), Review);
});

test('CLI writes a plan once and replays local edits on the original file', t => {
	const root = workspace(t);
	const source = path.join(root, 'shuttle.svg');
	writeFileSync(source, launch.replace('<title>Launch</title>', ''));
	const file = path.join(root, 'plans', 'plan.json');
	const output = path.join(root, 'out.svg');
	const result = cli('analyze', source, '--gap', '0.8', '-o', file);
	t.assert.strictEqual(result.status, 0, result.stderr);
	const plan = JSON.parse(readFileSync(file, 'utf8'));
	t.assert.deepStrictEqual(plan, JSON.parse(cli('analyze', source, '--gap', '0.8').stdout));
	t.assert.strictEqual(plan.title, 'shuttle');
	t.assert.strictEqual(plan.regions[1].gap, 0.8);
	t.assert.strictEqual(cli('analyze', source, '-o', file).status, 1);
	plan.title = 'Edited';
	plan.regions[1].strategy = 'union';
	writeFileSync(file, JSON.stringify(plan));
	const run = cli('convert', source, '--plan', file, '-o', output);
	t.assert.strictEqual(run.status, 0, run.stderr);
	t.assert.strictEqual(JSON.parse(run.stdout).report.regions[1].strategy, 'union');
	t.assert.strictEqual(validate(readFileSync(output, 'utf8')).title, 'Edited');
	t.assert.strictEqual(validate(cli('convert', source, '--plan', file, '--title', 'Override').stdout).title, 'Override');
	t.assert.strictEqual(cli('convert', source, '--plan', file, '--gap', '1').status, 1);
	t.assert.strictEqual(cli('analyze', source, '--color', 'white').status, 1);
	t.assert.strictEqual(cli('analyze', root).status, 1);
	t.assert.strictEqual(cli('convert', root, '--plan', file, '-o', root).status, 1);
	writeFileSync(source, launch);
	t.assert.strictEqual(cli('convert', source, '--plan', file).status, 2);
});

test('Vite applies a plan to its matching source', async t => {
	const root = workspace(t);
	writeFileSync(path.join(root, 'launch.svg'), launch);
	const plan = analyze(launch);
	plan.regions[1].gap = 0.9;
	const server = await createServer({
		root, configFile: false, logLevel: 'silent', plugins: [simpleIcons({plan})], server: {middlewareMode: true, hmr: false},
	});
	t.after(() => server.close());
	const result = await server.transformRequest('/launch.svg?singlepath&path');
	t.assert.ok(result.code.includes(convert(launch, {plan}).path));
});

test('the Canvas splitter returns the same paths in the requested order', t => {
	const {path: data} = convert(icon);
	t.assert.deepStrictEqual(splitAreasCanvas(data), splitAreas(data));
	const options = {order: 'clockwise'};
	t.assert.deepStrictEqual(splitAreasCanvas(data, 24, options), splitAreas(data, 24, options));
});

test('CLI preserves sources, creates nested files and continues past review items', t => {
	const root = workspace(t);
	const input = path.join(root, 'src');
	const output = path.join(root, 'dist');
	mkdirSync(path.join(input, 'shapes'), {recursive: true});
	const source = path.join(input, 'shapes/square.svg');
	writeFileSync(source, square);
	writeFileSync(path.join(input, 'colors.svg'), colors);
	writeFileSync(path.join(input, 'dashed.svg'), '<svg viewBox="0 0 24 24"><path stroke="red" stroke-dasharray="1 2" d="M0 12H24"/></svg>');
	const run = cli('convert', input, '-o', output);
	t.assert.strictEqual(run.status, 2, run.stderr);
	t.assert.match(run.stderr, /needs-review/u);
	t.assert.strictEqual(existsSync(path.join(output, 'dashed.svg')), false);
	const auto = cli('convert', path.join(input, 'colors.svg'), '--strategy', 'auto');
	t.assert.strictEqual(auto.status, 0, auto.stderr);
	t.assert.strictEqual(readFileSync(path.join(output, 'colors.svg'), 'utf8'), auto.stdout);
	t.assert.strictEqual(JSON.parse(run.stdout.split('\n', 1)[0]).report.auto.strategy, 'cutout');
	const normalized = readFileSync(path.join(output, 'shapes/square.svg'), 'utf8');
	t.assert.strictEqual(normalized, convert(square, {title: 'square'}).svg);
	t.assert.strictEqual(cli('validate', output).status, 0);
	t.assert.strictEqual(cli('convert', source, '-o', source).status, 1);
	t.assert.strictEqual(readFileSync(source, 'utf8'), square);
	t.assert.strictEqual(cli('convert', source, '--title', 'Square').stdout, convert(square, {title: 'Square'}).svg);
});

test('Vite emits data for explicit imports and leaves plain SVG imports to Vite', async t => {
	const root = workspace(t);
	writeFileSync(path.join(root, 'dots.svg'), icon);
	writeFileSync(path.join(root, 'ring.svg'), colors);
	writeFileSync(path.join(root, 'entry.js'), `
		import svg from './dots.svg?singlepath';
		import path from './dots.svg?singlepath&path';
		import areas from './dots.svg?singlepath&areas';
		import url from './dots.svg';
		export {default as ring} from './ring.svg?singlepath';
		export {svg, path, areas, url};
	`);
	const config = {root, configFile: false, logLevel: 'silent'};
	const result = await build({
		...config, plugins: [simpleIcons()], build: {
			write: false, lib: {entry: path.join(root, 'entry.js'), formats: ['es'], fileName: 'entry'},
		},
	});
	const chunk = [result].flat()[0].output.find(o => o.type === 'chunk');
	const module = await import('data:text/javascript;base64,' + Buffer.from(chunk.code).toString('base64'));
	const expected = convert(icon);
	t.assert.strictEqual(module.svg, expected.svg);
	t.assert.strictEqual(module.ring, convert(colors, {title: 'ring'}).svg);
	t.assert.strictEqual(module.path, expected.path);
	t.assert.deepStrictEqual(module.areas, splitAreas(expected.path));
	t.assert.match(module.url, /^data:image\/svg/u);
	t.assert.doesNotMatch(chunk.code, /@napi-rs|resvg|node:fs/u);

	const server = await createServer({...config, plugins: [simpleIcons()], server: {middlewareMode: true, hmr: false}});
	try {
		const dev = await server.transformRequest('/dots.svg?singlepath');
		t.assert.ok(dev.code.includes('Dots'));
		await t.assert.rejects(server.transformRequest('/dots.svg?singlepath&path&areas'), /one SVG output mode/u);
	} finally {
		await server.close();
	}
});
