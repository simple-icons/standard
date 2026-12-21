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
	convert,
	Review,
	splitAreas,
	splitAreasCanvas,
	validate,
} from 'simple-icons-standard';
import simpleIcons from 'simple-icons-standard/vite';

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
