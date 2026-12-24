import {Buffer} from 'node:buffer';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {preview} from 'vite';
import {convert, Review, validate} from '../../src/index.ts';

async function openSite(t, options, pathname = 'playground/') {
	const server = await preview({preview: {host: '127.0.0.1', port: 0}});
	t.after(() => server.close());
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(() => browser.close());
	const page = await browser.newPage(options);
	page.setDefaultTimeout(8000);
	const errors = [];
	page.on('pageerror', error => {
		errors.push(error.message);
	});
	const local = server.resolvedUrls.local[0];
	await page.route('**/*', route => {
		const url = new URL(route.request().url());
		if (url.protocol.startsWith('http') && url.origin !== new URL(local).origin) {
			errors.push(url.origin);
			return route.abort();
		}

		return route.continue();
	});
	await page.goto(local + pathname);
	t.after(() => t.assert.deepStrictEqual(errors, []));
	return page;
}

test('crawlers receive social metadata and a real PNG without running JavaScript', async t => {
	const page = await openSite(t, {javaScriptEnabled: false}, '');
	const site = 'https://standard.simpleicons.org/';
	const meta = selector => page.getAttribute('meta' + selector, 'content');
	const image = await meta('[property="og:image"]');
	t.assert.strictEqual(await page.getAttribute('link[rel="canonical"]', 'href'), site);
	t.assert.strictEqual(await meta('[property="og:url"]'), site);
	t.assert.strictEqual(image, site + 'og.png');
	t.assert.strictEqual(await meta('[name="twitter:card"]'), 'summary_large_image');
	t.assert.strictEqual(await meta('[name="twitter:image"]'), image);
	const app = JSON.parse(await page.textContent('script[type="application/ld+json"]'));
	t.assert.strictEqual(app.url, site);
	t.assert.strictEqual(app.image, image);

	const asset = path => page.request.get(new URL(path, page.url()).href);
	const response = await asset(new URL(image).pathname);
	t.assert.strictEqual(response.headers()['content-type'], 'image/png');
	const png = await response.body();
	t.assert.strictEqual(png.readUInt32BE(16), Number(await meta('[property="og:image:width"]')));
	t.assert.strictEqual(png.readUInt32BE(20), Number(await meta('[property="og:image:height"]')));
	const robots = await asset('robots.txt').then(file => file.text());
	const sitemap = await asset('sitemap.xml').then(file => file.text());
	t.assert.ok(robots.includes('Sitemap: ' + site + 'sitemap.xml'));
	t.assert.ok(sitemap.includes('<loc>' + site + '</loc>'));
});

test('local playground converts, splits and downloads separate exports', async t => {
	const page = await openSite(t);
	const code = () => page.locator('#code').textContent();
	const check = async () => {
		await page.waitForSelector('#valid:visible');
		const output = await code();
		t.assert.strictEqual(output.match(/<path /gu).length, 1);
	};

	await check();
	const original = await code();
	await page.click('[data-tab="areas"]');
	await page.click('.area-controls button');
	t.assert.strictEqual(await page.locator('#valid').isVisible(), false);
	const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
	t.assert.strictEqual(file.suggestedFilename(), 'Bloom-colored.svg');
	t.assert.strictEqual(readFileSync(await file.path(), 'utf8').match(/<path /gu).length, 12);
	await page.click('[data-tab="svg"]');
	t.assert.strictEqual(await code(), original);

	for (const button of await page.locator('#samples button').all()) {
		// Each sample replaces the current result on the same page.
		// eslint-disable-next-line no-await-in-loop
		await button.click();
		// eslint-disable-next-line no-await-in-loop
		await check();
	}

	await page.setInputFiles('#file', {
		name: 'Line.svg',
		mimeType: 'image/svg+xml',
		buffer: Buffer.from(
			'<svg viewBox="0 0 24 24"><path d="M2 2H22" stroke="currentColor" fill="none"/></svg>',
		),
	});
	await page.locator('#code').filter({hasText: '<title>Line</title>'}).waitFor();
	await check();
	await page.click('[data-tab="areas"]');
	await page.waitForSelector('#area-order:visible');
	t.assert.ok(await page.isDisabled('#area-order'));

	await page.setViewportSize({width: 360, height: 800});
	await page.click('#paste');
	await page.fill(
		'#markup',
		'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="red"/><circle cx="12" cy="12" r="5" fill="white"/></svg>',
	);
	await page.click('form .primary');
	await check();
	t.assert.strictEqual(await page.getAttribute('[data-mode="auto"]', 'aria-pressed'), 'true');
	t.assert.match(await page.textContent('#recommendation'), /Auto chose cutout/u);
	t.assert.ok(await page.isEnabled('#download'));
	const automatic = await code();
	await page.click('[data-mode="cutout"]');
	await check();
	t.assert.strictEqual(await code(), automatic);
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
	await page.click('#paste');
	await page.fill('#markup', '<svg viewBox="0 0 24 24"><script>throw Error("executed")</script></svg>');
	await page.click('form .primary');
	await page.getByText(/remove <script>/u).waitFor();
	t.assert.ok(await page.locator('#download').isDisabled());
});

async function downloadPlan(page) {
	const download = async selector => {
		const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
		return readFileSync(await file.path(), 'utf8');
	};

	const plan = JSON.parse(await download('#save-plan'));
	const xml = await download('#save-source');
	return {xml, plan};
}

test('a browser plan for outlined strokes replays in Node and rejects source or bounds changes', async t => {
	const page = await openSite(t, {}, 'playground/?example=atom');
	await page.click('#edit-regions');
	await page.click('[data-treatment="cutout"]');
	await page.click('#region-done');
	await page.waitForSelector('#valid:visible');
	await page.click('[data-open="usage"]');
	const {xml, plan} = await downloadPlan(page);
	const {svg, report} = convert(xml, {plan});
	t.assert.strictEqual(validate(svg).title, 'Atom');
	t.assert.strictEqual(report.strategy, 'mixed');
	t.assert.deepStrictEqual(report.regions[0].color, plan.regions[0].color);
	t.assert.strictEqual(report.regions[1].strategy, 'union');
	t.assert.throws(() => convert(xml + ' ', {plan}), Review);
	plan.regions[0].box.x += 0.000001;
	t.assert.throws(() => convert(xml, {plan}), Review);
});

test('Ladybug combines cutout paints and gap settings in one editable region', async t => {
	const page = await openSite(t, {viewport: {width: 320, height: 740}}, 'playground/?example=ladybug');
	await page.waitForSelector('#valid:visible');
	const original = await page.textContent('#code');
	t.assert.match(await page.textContent('#region-summary'), /1 cutout \+ layered gap/u);
	await page.click('#edit-regions');
	await page.waitForSelector('#region-done:enabled');
	t.assert.strictEqual(await page.locator('#region-list button').count(), 1);
	t.assert.match(await page.textContent('#region-auto'), /Mixed/u);
	t.assert.ok(await page.locator('#regions').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth));
	const selected = page.locator('#region-cut [aria-pressed="true"]');
	t.assert.strictEqual(await selected.getAttribute('data-paint'), '#1c203c');
	t.assert.strictEqual(await page.inputValue('#region-gap select'), 'layered');
	await page.click('[data-treatment="cutout"]');
	t.assert.ok(await page.isHidden('#region-gap'));
	await page.click('#region-cut [data-paint="#303861"]');
	await page.click('[data-treatment="mixed"]');
	t.assert.strictEqual(await selected.count(), 2);
	await page.click('#region-cut [data-paint="#ff6042"]');
	t.assert.strictEqual(await selected.getAttribute('data-paint'), '#ff6042');
	await page.click('[data-treatment="auto"]');
	t.assert.strictEqual(await selected.getAttribute('data-paint'), '#1c203c');
	await page.click('[data-treatment="gap"]');
	t.assert.ok(await page.isHidden('#region-cut'));
	await page.selectOption('#region-gap select', 'centered');
	await page.locator('#region-width').fill('0.8');
	await page.click('[data-treatment="mixed"]');
	await page.click('#region-done');
	await page.waitForSelector('#valid:visible');
	t.assert.notStrictEqual(await page.textContent('#code'), original);
	t.assert.match(await page.textContent('#region-summary'), /1 cutout \+ centered gap/u);
	await page.click('[data-open="usage"]');
	const {xml, plan} = await downloadPlan(page);
	const [region] = plan.regions;
	t.assert.strictEqual(region.strategy, 'mixed');
	t.assert.deepStrictEqual(region.color, ['#1c203c']);
	t.assert.strictEqual(region.gap, 0.8);
	t.assert.strictEqual(region.gapMode, 'centered');
	t.assert.strictEqual(validate(convert(xml, {plan}).svg).title, 'Ladybug');
});

test('Mixed and Custom let Launch keep its window while adjusting the flames', async t => {
	const page = await openSite(t, {}, 'playground/?example=launch');
	const code = async () => {
		await page.waitForSelector('#valid:visible');
		return page.textContent('#code');
	};

	const original = await code();
	t.assert.match(await page.textContent('#recommendation'), /Auto chose mixed/u);
	t.assert.match(await page.textContent('#region-summary'), /1 cutout · 1 layered gap/u);
	await page.click('[data-mode="mixed"]');
	t.assert.strictEqual(await code(), original);
	t.assert.ok(await page.isHidden('#placement'));
	await page.locator('#gap').fill('0.8');
	const widened = await code();
	t.assert.notStrictEqual(widened, original);
	await page.click('[data-mode="auto"]');
	await page.click('#edit-regions');
	await page.waitForSelector('#region-done:enabled');
	t.assert.strictEqual(await page.locator('#regions .region-result img:visible').count(), 4);
	t.assert.strictEqual(await page.locator('#region-map path').count(), 2);
	await page.click('#region-map path:last-child');
	t.assert.ok(await page.isHidden('[data-treatment="mixed"]'));
	t.assert.strictEqual(await page.textContent('#region-title'), 'Region 2');
	await page.selectOption('#region-gap select', 'centered');
	await page.waitForSelector('#region-done:enabled');
	t.assert.match(await page.textContent('#region-list'), /Centered gap/u);
	await page.selectOption('#region-gap select', 'layered');
	await page.locator('#region-width').fill('0.8');
	await page.waitForSelector('#region-done:enabled');
	const previewUrl = await page.getAttribute('#regions .region-result .art', 'src');
	t.assert.strictEqual(decodeURIComponent(previewUrl.split(',', 2)[1]), widened);
	await page.click('#region-done');
	t.assert.strictEqual(await code(), widened);
	await page.click('[data-mode="union"]');
	t.assert.notStrictEqual(await code(), widened);
	await page.click('[data-mode="custom"]');
	t.assert.strictEqual(await code(), widened);

	await page.click('[data-open="usage"]');
	t.assert.match(await page.textContent('#cli'), /--plan plan.json/u);
	t.assert.doesNotMatch(await page.textContent('#cli'), /--strategy|--gap|object Object/u);
	const {xml, plan} = await downloadPlan(page);
	t.assert.deepStrictEqual(plan.regions[0].color, ['#59dfff']);
	t.assert.strictEqual(plan.regions[1].gap, 0.8);
	t.assert.strictEqual(validate(convert(xml, {plan}).svg).title, 'Launch');
	await page.keyboard.press('Escape');

	await page.setViewportSize({width: 320, height: 740});
	await page.click('#theme');
	await page.click('#edit-regions');
	await page.waitForSelector('#region-done:enabled');
	t.assert.strictEqual(await page.inputValue('#region-width'), '0.8');
	t.assert.ok(await page.locator('#regions').evaluate(dialog => dialog.scrollWidth <= dialog.clientWidth));
	await page.click('#region-list button:first-child');
	await page.click('#region-cut [data-paint="#315bff"]');
	t.assert.strictEqual(await page.getAttribute('#region-cut [aria-pressed="true"]', 'data-paint'), '#315bff');
	await page.click('[data-treatment="auto"]');
	t.assert.strictEqual(await page.getAttribute('#region-cut [aria-pressed="true"]', 'data-paint'), '#59dfff');
	await page.click('#region-reset');
	await page.click('#regions [data-close]');
	t.assert.strictEqual(await code(), widened);
	await page.click('#edit-regions');
	await page.click('#region-reset');
	await page.click('#region-done');
	t.assert.strictEqual(await code(), original);
	t.assert.ok(await page.isHidden('[data-mode="custom"]'));
	await page.click('#edit-regions');
	await page.click('[data-treatment="union"]');
	await page.click('#region-done');
	await code();
	await page.locator('#samples button').first().click();
	await code();
	t.assert.ok(await page.isHidden('[data-mode="mixed"]'));
	t.assert.ok(await page.isHidden('[data-mode="custom"]'));
	await page.click('#edit-regions');
	await page.waitForSelector('#region-done:enabled');
	t.assert.ok(await page.isDisabled('[data-treatment="gap"]'));
	t.assert.ok(await page.isDisabled('[data-treatment="cutout"]'));
});

test('Target keeps circular gaps and can return to Auto after manual adjustments', async t => {
	const page = await openSite(t, {}, 'playground/?example=target');
	await page.waitForSelector('#recommendation:visible');
	const original = await page.textContent('#code');
	await page.click('[data-mode="gap"]');
	await page.waitForSelector('#valid:visible');
	const checkGap = async gap => {
		await page.locator('#gap').fill(String(gap));
		await page.waitForSelector('#valid:visible');
		const {error, contours} = await page.locator('#code').evaluate((code, width) => {
			const path = code.ownerDocument.createElementNS('http://www.w3.org/2000/svg', 'path');
			const d = code.textContent.match(/ d="([^"]+)"/u)[1];
			path.setAttribute('d', d);
			const middle = 7 * 12 / 11;
			const inner = middle / 2;
			const radii = [12, middle + width, middle, inner + width, inner];
			const length = path.getTotalLength();
			let worst = 0;
			for (let i = 0; i < 1000; i++) {
				const {x, y} = path.getPointAtLength(length * i / 1000);
				const radius = Math.hypot(x - 12, y - 12);
				worst = Math.max(worst, Math.min(...radii.map(r => Math.abs(radius - r))));
			}

			return {error: worst, contours: d.match(/m/giu).length};
		}, gap);
		t.assert.strictEqual(contours, 5);
		t.assert.ok(error < 0.005, 'Radius error at gap ' + gap + ' was ' + error);
	};

	await checkGap(0.1);
	await checkGap(0.3);
	await checkGap(0.6);
	await page.click('[data-mode="auto"]');
	await page.waitForSelector('#recommendation:visible');
	t.assert.strictEqual(await page.textContent('#code'), original);
	await page.click('[data-open="usage"]');
	t.assert.match(await page.textContent('#cli'), /--strategy 'auto'/u);
	t.assert.doesNotMatch(await page.textContent('#cli'), /--gap|--color/u);
});

test('area hover and keyboard focus highlight only the preview without moving the page', async t => {
	const page = await openSite(t, {viewport: {width: 1366, height: 768}});
	await page.waitForSelector('#valid:visible');
	const layout = () => page.locator('.output').evaluate(output => {
		const {top, height} = output.getBoundingClientRect();
		return {top, height, pageHeight: output.ownerDocument.documentElement.scrollHeight};
	});

	const before = await layout();
	t.assert.strictEqual(before.pageHeight, 768);
	await page.click('[data-tab="areas"]');
	const chip = page.getByRole('img', {name: 'Area 3', exact: true});
	await chip.waitFor();
	const help = page.getByRole('link', {name: 'How sorting works'});
	t.assert.ok(await help.isVisible());
	t.assert.strictEqual(await help.getAttribute('href'), 'https://litomore.github.io/singlepath/#how-sorting-works');
	t.assert.strictEqual(await help.getAttribute('target'), '_blank');
	t.assert.deepStrictEqual(await layout(), before);
	const code = await page.textContent('#code');
	const paths = JSON.parse(code);
	const highlight = page.locator('#area-highlight');
	const opacity = () => page.locator('#result').evaluate(image => image.ownerDocument.defaultView.getComputedStyle(image).opacity);
	await chip.hover();
	t.assert.strictEqual(await highlight.getAttribute('d'), paths[2]);
	t.assert.strictEqual(await page.textContent('#area-number'), 'Area 3');
	t.assert.ok(Number(await opacity()) < 1);
	t.assert.strictEqual(await page.textContent('#code'), code);
	await page.hover('#area-order');
	t.assert.strictEqual(await highlight.getAttribute('d'), null);
	t.assert.strictEqual(await opacity(), '1');
	await chip.focus();
	t.assert.strictEqual(await highlight.getAttribute('d'), paths[2]);
	await page.keyboard.press('Tab');
	t.assert.strictEqual(await highlight.getAttribute('d'), paths[3]);

	await page.click('.area-controls button');
	const colored = await page.textContent('#code');
	const input = page.getByLabel('Color area 4');
	await input.hover();
	t.assert.strictEqual(await highlight.getAttribute('d'), paths[3]);
	t.assert.strictEqual(await highlight.getAttribute('fill'), await input.inputValue());
	t.assert.strictEqual(await page.textContent('#code'), colored);
	t.assert.deepStrictEqual(await layout(), before);
	await page.click('[data-tab="path"]');
	t.assert.strictEqual(await highlight.getAttribute('d'), null);
	t.assert.ok(await help.isHidden());
	t.assert.deepStrictEqual(await layout(), before);

	await page.setViewportSize({width: 621, height: 800});
	await page.click('[data-tab="areas"]');
	t.assert.ok(await page.getByRole('link', {name: 'Sorting guide'}).isVisible());
	t.assert.ok(await page.locator('.code-bar').evaluate(bar => bar.scrollWidth <= bar.clientWidth));
	await page.click('[data-tab="path"]');
	await page.setViewportSize({width: 320, height: 740});
	const mobile = await layout();
	await page.click('[data-tab="areas"]');
	t.assert.ok(await page.getByRole('link', {name: /^guide$/iu}).isVisible());
	t.assert.deepStrictEqual(await layout(), mobile);
	t.assert.ok(await page.locator('.swatches').evaluate(list => list.scrollWidth > list.clientWidth));
	t.assert.ok(await page.locator('#code').evaluate(box => box.clientHeight > 0 && box.scrollHeight > box.clientHeight));
	await page.click('.area-controls button');
	t.assert.deepStrictEqual(await layout(), mobile);
});

test('area order updates the path list and colored export while colors stay with the same petals', async t => {
	const page = await openSite(t, {viewport: {width: 360, height: 800}});
	const code = () => page.textContent('#code');
	const order = page.getByRole('combobox', {name: 'Order'});
	const sort = async value => {
		await order.selectOption(value);
		await page.waitForSelector('#copy:enabled');
	};

	await page.waitForSelector('#valid:visible');
	const original = await code();
	await page.click('[data-tab="areas"]');
	await order.waitFor();
	t.assert.strictEqual(await order.inputValue(), 'auto');
	const petals = JSON.parse(await code());
	await sort('reading');
	const rows = JSON.parse(await code());
	t.assert.deepStrictEqual(rows.slice(0, 3), [petals[11], petals[0], petals[1]]);
	await sort('clockwise');
	t.assert.deepStrictEqual(JSON.parse(await code()), petals);

	await page.click('.area-controls button');
	await page.getByLabel('Color area 2', {exact: true}).fill('#123456');
	await sort('counterclockwise');
	const colored = await code();
	const paths = colored.matchAll(/<path fill="([^"]+)" d="([^"]+)"\/>/gu).toArray();
	t.assert.deepStrictEqual(paths.map(match => match[2]), [petals[0], ...petals.slice(1).toReversed()]);
	t.assert.strictEqual(paths.at(-1)[1], '#123456');
	t.assert.strictEqual(await page.getByLabel('Color area 12').inputValue(), '#123456');
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
	const [file] = await Promise.all([page.waitForEvent('download'), page.click('#download')]);
	t.assert.strictEqual(readFileSync(await file.path(), 'utf8'), colored);
	await page.click('[data-open="usage"]');
	t.assert.match(await page.textContent('#api'), /splitAreas\(path, 24, \{order: 'counterclockwise'\}\)/u);
	await page.keyboard.press('Escape');
	await page.click('[data-tab="svg"]');
	t.assert.strictEqual(await code(), original);
	await page.click('[data-tab="areas"]');
	t.assert.strictEqual(await code(), colored);
	await page.click('.area-controls button');
	await sort('auto');
	t.assert.deepStrictEqual(JSON.parse(await code()), petals);
});

test('Cutout swatches support multiple paints, gradients, Suggest, Invert and repeatable snippets', async t => {
	const page = await openSite(t);
	const xml
		= '<svg viewBox="0 0 24 24"><defs><linearGradient id="g"><stop stop-color="blue"/><stop offset="1" stop-color="white"/></linearGradient></defs>'
			+ '<rect width="24" height="24"/><circle fill="red" cx="7" cy="12" r="4"/><circle fill="url(#g)" cx="17" cy="12" r="4"/></svg>';
	await page.click('#paste');
	await page.fill('#markup', xml);
	await page.click('#editorForm .primary');
	await page.waitForSelector('#recommendation:visible');
	const check = async keys => {
		await page.waitForSelector('#valid:visible');
		const selected = await page
			.locator('[data-paint][aria-pressed=true]')
			.evaluateAll(items => items.map(item => item.dataset.paint));
		t.assert.deepStrictEqual(selected, keys);
	};

	const two = ['#ff0000', 'url(#g)'];
	await page.click('[data-mode="cutout"]');
	await check(two);
	const output = await page.textContent('#code');
	const gradient = page.locator('[data-paint="url(#g)"]');
	t.assert.match(await gradient.locator('span').evaluate(element => element.style.background), /linear-gradient/u);
	await gradient.focus();
	await page.keyboard.press('Space');
	await check(['#ff0000']);
	t.assert.ok(await gradient.evaluate(element => element === element.ownerDocument.activeElement));
	t.assert.notStrictEqual(await page.textContent('#code'), output);
	await gradient.click();
	await check(two);
	t.assert.strictEqual(await page.textContent('#code'), output);
	await page.click('[data-paint="#000000"]');
	await check(two);
	t.assert.match(await page.textContent('#toast'), /Keep at least one/u);
	await page.click('#invert-cut');
	await check(['#000000']);
	await page.click('[data-mode="union"]');
	await page.waitForSelector('#valid:visible');
	await page.click('[data-mode="cutout"]');
	await check(['#000000']);
	await page.click('#auto-cut');
	await check(two);
	await page.click('[data-open="usage"]');
	t.assert.match(await page.textContent('#cli'), /--color '#ff0000' --color 'url\(#g\)'/u);
	const snippets = await Promise.all([page.textContent('#api'), page.textContent('#vite')]);
	for (const snippet of snippets) {
		t.assert.deepStrictEqual(JSON.parse(snippet.match(/"color": (\[[^\]]+\])/u)[1]), two);
	}

	await page.keyboard.press('Escape');
	await page.setViewportSize({width: 360, height: 800});
	await page.locator('#samples button').first().click();
	await page.waitForSelector('#valid:visible');
	await page.click('[data-mode="cutout"]');
	await page.waitForSelector('#valid:visible');
	t.assert.strictEqual(await page.locator('[data-paint]').count(), 12);
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
});

test('standard preview and zoom follow the theme without recoloring area exports', async t => {
	const page = await openSite(t);
	await page.waitForSelector('#valid:visible');
	const original = await page.textContent('#code');
	const white = 'rgb(255, 255, 255)';
	const dark = 'rgb(27, 28, 32)';
	const check = async (background, filter) => {
		t.assert.strictEqual(
			await page.locator('.standard').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).backgroundColor),
			background,
		);
		t.assert.strictEqual(await page.locator('#result').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).filter), filter);
		await page.click('[data-expand="result"]');
		t.assert.strictEqual(
			await page.locator('#large').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).backgroundColor),
			background,
		);
		t.assert.strictEqual(await page.locator('#large img').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).filter), filter);
		await page.keyboard.press('Escape');
	};

	await check(white, 'none');
	await page.click('#theme');
	await check(dark, 'brightness(0) invert(1)');
	t.assert.strictEqual(await page.textContent('#code'), original);
	await page.click('[data-tab="areas"]');
	await page.click('.area-controls button');
	await check(dark, 'none');
	await page.click('#theme');
	await check(white, 'none');
});

test('Iconify loads on intent and waits for the picker to open before requesting icons', async t => {
	const page = await openSite(t, {viewport: {width: 360, height: 800}});
	await page.waitForSelector('#valid:visible');
	const assets = () => page.evaluate(() => performance.getEntriesByType('resource')
		.map(entry => new URL(entry.name).pathname)
		.filter(path => path.startsWith('/assets/iconify-')));
	t.assert.deepStrictEqual(await assets(), []);
	t.assert.ok(await page.locator('#browse').isVisible());
	await page.focus('#browse');
	await page.waitForFunction(() => performance.getEntriesByType('resource').filter(entry => entry.name.includes('/assets/iconify-')).length >= 2);
	const files = await assets();
	t.assert.ok(files.some(path => path.endsWith('.js')));
	t.assert.ok(files.some(path => path.endsWith('.css')));
	t.assert.ok(await page.isHidden('#picker'));
});

test('Iconify picker browses arbitrary collections, searches and imports through the local converter', async t => {
	const page = await openSite(t);
	const names = Array.from({length: 240}, (_, i) => 'shape-' + String(i).padStart(3, '0'));
	const line = {body: '<path d="M2 2H22" stroke="currentColor" fill="none"/>'};
	const shapes = {
		prefix: 'other',
		width: 24,
		height: 24,
		icons: Object.fromEntries(names.map(name => [name, line])),
		aliases: {mirror: {parent: names[0], vFlip: true}},
	};
	const catalog = {
		lucide: {name: 'Lucide', total: 1, samples: ['camera']},
		other: {
			name: 'New collection',
			total: names.length,
			author: {name: 'Test author'},
			license: {title: 'MIT', url: 'https://example.org/license'},
		},
		backup: {name: 'Backup', total: 1},
	};
	const requested = new Set();
	let isOffline = true;
	await page.route('https://api.iconify.design/**', route => {
		const {pathname, searchParams} = new URL(route.request().url());
		if (pathname === '/other.json') {
			for (const name of searchParams.get('icons').split(',')) {
				requested.add(name);
			}
		}

		if (isOffline || searchParams.get('prefix') === 'backup') {
			return route.fulfill({status: 429});
		}

		const responses = {
			'/collections': catalog,
			'/collection': {
				categories: {shapes: names.slice(0, 24)},
				uncategorized: names.slice(23),
				aliases: {mirror: names[0]},
			},
			'/search': {icons: searchParams.get('query') === 'shape' ? ['other:shape-001', 'lucide:camera'] : []},
			'/lucide.json': {prefix: 'lucide', icons: {camera: line}},
			'/other.json': shapes,
		};
		return route.fulfill({json: responses[pathname]});
	});
	await page.route('https://cdn.jsdelivr.net/npm/@iconify-json/backup/icons.json', route =>
		route.fulfill({
			json: {
				prefix: 'backup',
				icons: {
					dim: {
						body: '<path fill="currentColor" opacity=".4" d="M0 0H16V16H0Z"/><circle fill="currentColor" cx="8" cy="8" r="4"/>',
					},
					dashed: {body: '<path stroke-dasharray="2 2" d="M0 0H12V12Z"/>'},
				},
			},
		}),
	);
	await page.click('#browse');
	await page.click('#picker .button', {trial: true});
	isOffline = false;
	await page.click('#picker .button');
	await page.waitForSelector('[title="lucide:camera"]');
	await page.fill('#filter', 'new collection');
	await page.click('#sets [title="other"]');
	await page.waitForSelector('[title="other:mirror"]');
	t.assert.strictEqual(await page.textContent('#matches'), '241 icons');
	const grid = page.locator('#icon-grid');
	const last = grid.locator('[title="other:shape-239"]');
	t.assert.strictEqual(await last.count(), 0);
	t.assert.ok(!requested.has('shape-239'));
	isOffline = true;
	await grid.evaluate(element => {
		element.scrollTop = element.scrollHeight;
	});
	await page.waitForSelector('#matches button');
	isOffline = false;
	await page.click('#matches button');
	await last.waitFor();
	t.assert.ok(requested.has('shape-239'));
	t.assert.strictEqual(await grid.locator('[title="other:mirror"]').count(), 0);
	await last.click();
	await page.waitForSelector('#valid:visible');
	t.assert.match(await page.textContent('#code'), /<title>shape-239<\/title>/u);
	t.assert.match(await page.textContent('#credit'), /other:shape-239 · Test author · MIT/u);
	await page.click('#browse');
	await last.waitFor();
	await page.click('#all-sets');
	await page.fill('#query', 'shape');
	await page.waitForSelector('[title="other:shape-001"]');
	await page.waitForSelector('[title="lucide:camera"]');
	await page.fill('#query', 'other:mirror');
	await page.press('#query', 'Enter');
	await page.waitForSelector('#picker', {state: 'hidden'});
	await page.waitForSelector('#valid:visible');
	t.assert.match(await page.textContent('#code'), /<title>mirror<\/title>/u);
	await page.setViewportSize({width: 360, height: 800});
	await page.click('#browse');
	await page.click('#choose-set');
	await page.click('#sets [title="backup"]');
	await page.click('[title="backup:dim"]');
	await page.waitForSelector('#recommendation:visible');
	t.assert.ok(await page.isEnabled('#download'));
	const automatic = await page.textContent('#code');
	await page.click('[data-mode="cutout"]');
	await page.waitForSelector('#valid:visible');
	t.assert.strictEqual(await page.textContent('#code'), automatic);
	const dim = page.locator('[data-paint="currentColor@0.4"]');
	t.assert.strictEqual(await dim.getAttribute('aria-pressed'), 'false');
	t.assert.match(await dim.getAttribute('aria-label'), /40%/u);
	t.assert.strictEqual(await dim.locator('span').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).opacity), '0.4');
	await dim.click();
	await page.waitForSelector('#valid:visible');
	t.assert.strictEqual(await dim.getAttribute('aria-pressed'), 'true');
	t.assert.notStrictEqual(await page.textContent('#code'), automatic);
	t.assert.strictEqual(await page.locator('[data-paint][aria-pressed=true]').count(), 1);
	t.assert.doesNotMatch(await page.textContent('#code'), /opacity|currentColor/u);
	await page.click('[data-mode="union"]');
	await page.waitForSelector('#valid:visible');
	await page.click('#browse');
	await page.click('[title="backup:dashed"]');
	await page.getByText(/Resolve stroke-dasharray/u).waitFor();
	t.assert.ok(await page.isVisible('#source'));
	t.assert.ok(await page.isDisabled('#download'));
	await page.locator('#samples button').first().click();
	t.assert.ok(await page.isHidden('#credit'));
	await page.waitForSelector('#valid:visible');
});

test('Agent skill shows the project instructions and copies the command and prompt', async t => {
	const page = await openSite(t, {}, 'skill/');
	await page.locator('body').evaluate(body => {
		Object.defineProperty(navigator, 'clipboard', {
			value: {
				async writeText(text) {
					body.dataset.copied = text;
				},
			},
		});
	});
	const skill = page.getByRole('article');
	await skill.getByRole('button', {name: 'Copy install command'}).click();
	t.assert.strictEqual(await page.getAttribute('body', 'data-copied'), 'npx skills add simple-icons/standard');
	await skill.getByRole('button', {name: 'Copy prompt'}).click();
	t.assert.match(await page.getAttribute('body', 'data-copied'), /^Use \$simple-icons-standard /u);
	await skill.locator('summary').click();
	t.assert.strictEqual(await skill.locator('#skill-source').textContent(), readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8'));
});

test('the close button stays clickable at the bottom of long dialogs', async t => {
	const page = await openSite(t);
	const check = async (trigger, expand) => {
		await page.click(trigger);
		const dialog = page.locator('dialog[open]');
		if (expand) {
			await dialog.locator('summary').click();
		}

		const close = dialog.getByRole('button', {name: 'Close', exact: true});
		const before = await close.boundingBox();
		const offset = await dialog.evaluate(node => {
			node.scrollTop = node.scrollHeight;
			return node.scrollTop;
		});
		t.assert.ok(offset > 0);
		t.assert.deepStrictEqual(await close.boundingBox(), before);
		await page.mouse.click(before.x + (before.width / 2), before.y + (before.height / 2));
		t.assert.strictEqual(await dialog.count(), 0);
	};

	await check('[data-open="usage"]', true);
	await page.setViewportSize({width: 320, height: 568});
	await page.click('#theme');
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
	await check('[data-open="usage"]', false);
	await page.setViewportSize({width: 640, height: 320});
	await check('#paste');
});

test('overview animates one comparison and yields to the user and reduced motion', async t => {
	const page = await openSite(t, {reducedMotion: 'reduce'}, '');
	const slider = page.locator('#compare');
	const track = page.locator('.track');
	const position = async time => track.evaluate((element, target) => {
		const animations = element.getAnimations({subtree: true});
		for (const animation of animations) {
			animation.currentTime = target;
		}

		const box = element.parentElement.getBoundingClientRect();
		const split = (element.getBoundingClientRect().left - box.left) / box.width;
		const icons = element.querySelectorAll(':scope .pair:not([hidden]) svg');
		const isAligned = [...icons].every(icon => Math.abs(icon.getBoundingClientRect().left - box.left) < 0.1);
		return {split: Math.round(100 * split), aligned: isAligned};
	}, time);
	const playback = async () => track.evaluate(element => element.getAnimations()[0]?.playState);
	t.assert.strictEqual(await playback(), 'paused');
	await page.emulateMedia({reducedMotion: 'no-preference'});
	await page.getByRole('button', {name: 'Phosphor · Ghost'}).click();
	t.assert.strictEqual(await playback(), 'running');
	t.assert.deepStrictEqual(await position(950), {split: 50, aligned: true});
	t.assert.deepStrictEqual(await position(3000), {split: 85, aligned: true});
	await slider.hover();
	t.assert.strictEqual(await playback(), 'paused');
	t.assert.strictEqual(await slider.inputValue(), '85');
	await page.mouse.move(0, 0);
	t.assert.strictEqual(await playback(), 'running');
	t.assert.deepStrictEqual(await position(7000), {split: 15, aligned: true});
	t.assert.strictEqual(await page.textContent('#caption'), 'Cut out the eyes');

	await slider.press('ArrowRight');
	await slider.blur();
	t.assert.strictEqual(await slider.inputValue(), '16');
	t.assert.strictEqual(await playback(), undefined);
	t.assert.deepStrictEqual(await position(9000), {split: 16, aligned: true});
	await page.getByRole('button', {name: 'Layers'}).click();
	t.assert.strictEqual(await playback(), 'running');
	t.assert.deepStrictEqual(await position(0), {split: 50, aligned: true});
});

test('overview compares real artwork and opens the selected icon in the playground', async t => {
	const page = await openSite(t, {reducedMotion: 'reduce'}, '');
	t.assert.strictEqual(page.workers().length, 0);
	t.assert.strictEqual(validate(await page.textContent('#diamond')).title, 'Diamond');
	await page.locator('#compare').press('ArrowRight');
	t.assert.match(await page.getAttribute('#compare', 'aria-valuetext'), /^51% original/u);
	t.assert.strictEqual(await page.getAttribute('.choices [aria-pressed="true"]', 'data-example'), 'layers');
	await page.click('#theme');
	const checkExample = async (name, strategy) => {
		if (name !== 'Layers') {
			await page.click('[data-example="' + name.toLowerCase() + '"]');
		}

		t.assert.strictEqual(await page.getAttribute('#try', 'href'), '/playground/?example=' + name.toLowerCase());
		const path = await page.locator('.pair:visible .after path').getAttribute('d');
		await page.click('#try');
		await page.waitForSelector('#valid:visible');
		t.assert.strictEqual(await page.getAttribute('html', 'class'), 'night');
		const code = await page.textContent('#code');
		t.assert.strictEqual(validate(code).title, name);
		t.assert.strictEqual(await page.getAttribute('#samples [aria-pressed="true"] img', 'alt'), name);
		t.assert.strictEqual(await page.getAttribute('[data-mode][aria-pressed="true"]', 'data-mode'), strategy);
		// The native and browser engines may serialize equivalent contours differently.
		const difference = await page.locator('body').evaluate((body, [expected, actual]) => {
			const canvas = body.ownerDocument.createElement('canvas');
			canvas.width = 512;
			canvas.height = 512;
			const context = canvas.getContext('2d');
			context.scale(512 / 24, 512 / 24);
			function draw(data) {
				context.clearRect(0, 0, 24, 24);
				const shape = new body.ownerDocument.defaultView.Path2D(data);
				// eslint-disable-next-line unicorn/no-array-fill-with-reference-type -- CanvasRenderingContext2D.fill accepts a Path2D.
				context.fill(shape);
				return context.getImageData(0, 0, 512, 512).data;
			}

			const a = draw(expected);
			const b = draw(actual);
			let error = 0;
			let coverage = 0;
			for (let i = 3; i < a.length; i += 4) {
				error += Math.abs(a[i] - b[i]);
				coverage += Math.max(a[i], b[i]);
			}

			return error / coverage;
		}, [path, code.match(/<path d="([^"]+)"/u)[1]]);
		t.assert.ok(difference < 0.005);
	};

	await checkExample('Layers', 'gap');
	await page.click('.brand');
	await checkExample('Launch', 'auto');
	await page.click('.brand');
	await checkExample('Ladybug', 'auto');
	await page.click('.brand');
	await checkExample('Atom', 'gap');
	await page.click('#edit-regions');
	await page.waitForSelector('#region-done:enabled');
	t.assert.strictEqual(await page.locator('#region-list button').count(), 2);
	await page.keyboard.press('Escape');
	await page.click('.brand');
	await checkExample('Cloud', 'union');
	await page.click('.brand');
	await checkExample('Ghost', 'cutout');
	await page.setViewportSize({width: 320, height: 740});
	t.assert.ok(await page.locator('.controls').evaluate(row => row.scrollWidth <= row.clientWidth));
	await page.getByRole('link', {name: 'Agent skill'}).click();
	await page.waitForSelector('#skill-install:visible');
});

test('the five static pages have unique metadata and working section links without JavaScript', async t => {
	const page = await openSite(t, {javaScriptEnabled: false}, '');
	const routes = await page.locator('nav a').evaluateAll(links => links.map(link => link.pathname));
	t.assert.deepStrictEqual(routes, ['/', '/specification/', '/playground/', '/integration/', '/skill/']);
	await page.setViewportSize({width: 320, height: 640});
	const images = new Set();
	const checkPage = async route => {
		await page.goto(new URL(route, page.url()).href);
		const canonical = 'https://standard.simpleicons.org' + route;
		t.assert.strictEqual(await page.getAttribute('link[rel="canonical"]', 'href'), canonical);
		t.assert.strictEqual(await page.getAttribute('meta[property="og:url"]', 'content'), canonical);
		const image = await page.getAttribute('meta[property="og:image"]', 'content');
		images.add(image);
		t.assert.strictEqual(await page.getAttribute('meta[name="twitter:image"]', 'content'), image);
		t.assert.strictEqual(JSON.parse(await page.textContent('script[type="application/ld+json"]')).image, image);
		t.assert.strictEqual(await page.getAttribute('meta[property="og:title"]', 'content'), await page.title());
		const response = await page.request.get(new URL(new URL(image).pathname, page.url()).href);
		t.assert.strictEqual(response.headers()['content-type'], 'image/png');
		const png = await response.body();
		t.assert.deepStrictEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
		t.assert.strictEqual(await page.getAttribute('nav [aria-current]', 'href'), route);
		t.assert.strictEqual(await page.locator('h1').count(), 1);
		if (route === '/specification/') {
			t.assert.strictEqual(validate(await page.textContent('article pre')).title, 'Square');
		}

		const sections = await page.locator('.docs aside a').count();
		t.assert.strictEqual(sections, await page.locator('.docs h2').count());
		t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
		t.assert.ok(await page.locator('.docs aside a').evaluateAll(links => links.every(link => link.ownerDocument.querySelector(link.hash))));
		return page.title();
	};

	const titles = new Set();
	for (const route of routes) {
		// Navigation must complete before the next route is visited in this tab.
		// eslint-disable-next-line no-await-in-loop
		titles.add(await checkPage(route));
	}

	t.assert.strictEqual(titles.size, routes.length);
	t.assert.strictEqual(images.size, routes.length);
});

test('React Router keeps the same header, updates metadata and handles hash links and history', async t => {
	const page = await openSite(t, {}, '');
	const requests = [];
	page.on('request', request => {
		if (request.isNavigationRequest()) {
			requests.push(request.url());
		}
	});
	await page.locator('header').evaluate(header => {
		header.dataset.initial = 'true';
	});
	await page.click('#theme');
	await page.click('.routes a[href="/integration/#node"]');
	await page.waitForSelector('body.integration #node');
	t.assert.strictEqual(new URL(page.url()).hash, '#node');
	const waitForHeading = async selector => {
		const heading = await page.waitForSelector(selector);
		await page.waitForFunction(node => {
			const style = node.ownerDocument.defaultView.getComputedStyle(node);
			return Math.abs(node.getBoundingClientRect().top - Number(style.scrollMarginTop.replace('px', ''))) < 2;
		}, heading);
	};

	await waitForHeading('#node');
	await page.click('aside a[href="#cli"]');
	await page.waitForURL('**/integration/#cli');
	await waitForHeading('#cli');
	await page.click('nav a[href="/playground/"]');
	await page.waitForSelector('#valid:visible');
	const url = 'https://standard.simpleicons.org/playground/';
	t.assert.strictEqual(await page.getAttribute('link[rel="canonical"]', 'href'), url);
	t.assert.strictEqual(await page.getAttribute('meta[property="og:url"]', 'content'), url);
	t.assert.strictEqual(await page.getAttribute('meta[property="og:title"]', 'content'), await page.title());
	t.assert.strictEqual(await page.getAttribute('meta[name="twitter:image"]', 'content'), 'https://standard.simpleicons.org/social/playground.png');
	t.assert.strictEqual(JSON.parse(await page.textContent('script[type="application/ld+json"]')).url, url);
	await page.click('.play-links a[href="/specification/"]');
	await page.waitForSelector('body.specification article');
	await page.goBack();
	await page.waitForSelector('#valid:visible');
	await page.goForward();
	await page.waitForSelector('body.specification article');
	await page.click('.brand');
	await page.waitForSelector('body.overview #compare');
	t.assert.strictEqual(await page.getAttribute('header', 'data-initial'), 'true');
	t.assert.strictEqual(await page.getAttribute('html', 'class'), 'night');
	t.assert.deepStrictEqual(requests, []);
});
