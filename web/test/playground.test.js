import {Buffer} from 'node:buffer';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {chromium} from 'playwright-core';
import {preview} from 'vite';

async function playground(t) {
	const server = await preview({preview: {host: '127.0.0.1', port: 0}});
	t.after(() => server.close());
	const browser = await chromium.launch({channel: 'chrome'});
	t.after(() => browser.close());
	const page = await browser.newPage();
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
	await page.goto(local);
	t.after(() => t.assert.deepStrictEqual(errors, []));
	return page;
}

test('local playground converts, splits and downloads separate exports', async t => {
	const page = await playground(t);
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

	await page.setViewportSize({width: 360, height: 800});
	await page.click('#paste');
	await page.fill(
		'#markup',
		'<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="red"/><circle cx="12" cy="12" r="5" fill="white"/></svg>',
	);
	await page.click('form .primary');
	await page.getByText(/Choose a strategy/u).waitFor();
	t.assert.ok(await page.locator('#download').isDisabled());
	await page.click('[data-mode="cutout"]');
	await check();
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
	await page.click('#paste');
	await page.fill('#markup', '<svg viewBox="0 0 24 24"><script>throw Error("executed")</script></svg>');
	await page.click('form .primary');
	await page.getByText(/remove <script>/u).waitFor();
	t.assert.ok(await page.locator('#download').isDisabled());
});

test('Cutout swatches support multiple paints, gradients, Auto, Invert and repeatable snippets', async t => {
	const page = await playground(t);
	const xml
		= '<svg viewBox="0 0 24 24"><defs><linearGradient id="g"><stop stop-color="blue"/><stop offset="1" stop-color="white"/></linearGradient></defs>'
			+ '<rect width="24" height="24"/><circle fill="red" cx="7" cy="12" r="4"/><circle fill="url(#g)" cx="17" cy="12" r="4"/></svg>';
	await page.click('#paste');
	await page.fill('#markup', xml);
	await page.click('#editorForm .primary');
	await page.getByText(/Choose a strategy/u).waitFor();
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
	const page = await playground(t);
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

test('Iconify picker browses arbitrary collections, searches and imports through the local converter', async t => {
	const page = await playground(t);
	const names = Array.from({length: 25}, (_, i) => 'shape-' + String(i).padStart(2, '0'));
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
			total: 25,
			author: {name: 'Test author'},
			license: {title: 'MIT', url: 'https://example.org/license'},
		},
		backup: {name: 'Backup', total: 1},
	};
	let isOffline = true;
	await page.route('https://api.iconify.design/**', route => {
		const {pathname, searchParams} = new URL(route.request().url());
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
			'/search': {icons: searchParams.get('query') === 'shape' ? ['other:shape-01', 'lucide:camera'] : []},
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
	t.assert.strictEqual(await page.textContent('#matches'), '1–24 of 26');
	await page.click('#next-page');
	await page.click('[title="other:shape-24"]');
	await page.waitForSelector('#valid:visible');
	t.assert.match(await page.textContent('#code'), /<title>shape-24<\/title>/u);
	t.assert.match(await page.textContent('#credit'), /other:shape-24 · Test author · MIT/u);
	await page.click('#browse');
	await page.click('#all-sets');
	await page.fill('#query', 'shape');
	await page.waitForSelector('[title="other:shape-01"]');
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
	await page.getByText(/convert opacity levels/u).waitFor();
	t.assert.ok(await page.isDisabled('#download'));
	await page.click('[data-mode="cutout"]');
	await page.waitForSelector('#valid:visible');
	const dim = page.locator('[data-paint="currentColor@0.4"]');
	t.assert.strictEqual(await dim.getAttribute('aria-pressed'), 'true');
	t.assert.match(await dim.getAttribute('aria-label'), /40%/u);
	t.assert.strictEqual(await dim.locator('span').evaluate(element => element.ownerDocument.defaultView.getComputedStyle(element).opacity), '0.4');
	await page.click('[data-paint="currentColor"]');
	await page.waitForSelector('#valid:visible');
	t.assert.strictEqual(await dim.getAttribute('aria-pressed'), 'false');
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
	const page = await playground(t);
	await page.locator('body').evaluate(body => {
		Object.defineProperty(navigator, 'clipboard', {
			value: {
				async writeText(text) {
					body.dataset.copied = text;
				},
			},
		});
	});
	await page.getByRole('button', {name: 'Agent skill'}).click();
	const skill = page.getByRole('dialog', {name: 'Agent skill'});
	await skill.getByRole('button', {name: 'Copy install command'}).click();
	t.assert.strictEqual(await page.getAttribute('body', 'data-copied'), 'npx skills add simple-icons/standard');
	await skill.getByRole('button', {name: 'Copy prompt'}).click();
	t.assert.match(await page.getAttribute('body', 'data-copied'), /^Use \$simple-icons-standard /u);
	await skill.locator('summary').click();
	t.assert.strictEqual(await skill.locator('#skill-source').textContent(), readFileSync(new URL('../../SKILL.md', import.meta.url), 'utf8'));
});

test('the close button stays clickable at the bottom of long dialogs', async t => {
	const page = await playground(t);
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

	await check('[data-open="spec"]');
	await check('[data-open="usage"]', true);
	await page.setViewportSize({width: 320, height: 568});
	await page.click('#theme');
	t.assert.ok(await page.locator('html').evaluate(root => root.scrollWidth <= root.clientWidth));
	await check('[data-open="skill"]', true);
	await check('[data-open="spec"]');
	await page.setViewportSize({width: 640, height: 320});
	await check('#paste');
});
