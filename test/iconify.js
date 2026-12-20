import process from 'node:process';
import assert from 'node:assert/strict';
import {getIconData, iconToHTML, iconToSVG} from '@iconify/utils';
import {
	convert,
	inspect,
	Review,
	splitAreas,
	validate,
} from 'simple-icons-standard';

// These inputs deliberately require a paint decision, expansion or clipping
// review. Keep the cases visible so changes to this list can be reviewed.
const strokesOnly = process.argv.includes('--strokes');
const expectedReviews = new Set(strokesOnly
	? ['solar:pallete-2-linear', 'solar:qr-code-broken']
	: [
		'ph:approximate-equals-duotone',
		'ph:calendar-slash-duotone',
		'ph:chat-dots-duotone',
		'ph:dice-two-duotone',
		'ph:file-arrow-down-duotone',
		'ph:needle-duotone',
		'ph:sort-ascending-duotone',
		'simple-icons:carrd',
		'solar:file-bold-duotone',
		'solar:home-2-line-duotone',
		'solar:lightbulb-bold-duotone',
		'solar:play-line-duotone',
		'logos:atomic-icon',
		'logos:bash',
		'logos:datocms',
		'logos:ffmpeg-icon',
		'logos:imba',
		'logos:opsgenie',
		'logos:rxdb',
		'logos:sonarqube',
		'logos:suse',
		'logos:tuple',
		'logos:vivaldi',
		'logos:xero',
		'twemoji:camera',
		'twemoji:backpack',
		'twemoji:clapping-hands-medium-dark-skin-tone',
		'twemoji:cut-of-meat',
		'twemoji:farmer-medium-light-skin-tone',
		'twemoji:flag-for-flag-liberia',
		'twemoji:flag-south-korea',
		'twemoji:handshake-medium-dark-skin-tone-medium-light-skin-tone',
		'twemoji:kiss-person-person-light-skin-tone-medium-dark-skin-tone',
		'twemoji:mahjong-red-dragon',
		'twemoji:man-in-motorized-wheelchair-facing-right-medium-skin-tone',
		'twemoji:man-supervillain-medium-dark-skin-tone',
		'twemoji:merperson-light-skin-tone',
		'twemoji:owl',
		'twemoji:person-gesturing-ok-dark-skin-tone',
		'twemoji:person-swimming-light-skin-tone',
		'twemoji:raised-hand-medium-light-skin-tone',
		'twemoji:snowboarder-dark-skin-tone',
		'twemoji:up-exclamation-button',
		'twemoji:woman-factory-worker',
		'twemoji:woman-mountain-biking-dark-skin-tone',
		'twemoji:women-holding-hands-light-skin-tone',
	]);

const sets = strokesOnly ? ['lucide', 'tabler', 'heroicons', 'solar'] : ['tabler', 'lucide', 'heroicons', 'mdi', 'ph', 'simple-icons', 'solar', 'logos', 'twemoji'];

// Match the default code-unit ordering so the pinned sample set remains reproducible.
function compareNames(a, b) {
	return a === b ? 0 : (a < b ? -1 : 1);
}

function sample(icons) {
	if (strokesOnly) {
		const keys = Object.keys(icons).filter(key =>
			icons[key].body.includes('stroke=') && !icons[key].body.includes('opacity'),
		).toSorted(compareNames);
		return Array.from({length: 100}, (_, i) => keys[Math.floor(keys.length * (i + 0.3) / 100)]);
	}

	const anchors = ['camera', 'home', 'heart', 'search', 'plus', 'star'].filter(name => icons[name]);
	const rest = Object.keys(icons).toSorted(compareNames).filter(name => !anchors.includes(name));
	const count = 24 - anchors.length;
	return [...anchors, ...Array.from({length: count}, (_, i) => rest[Math.floor((i + 0.5) * rest.length / count)])];
}

function checkDuotone({id, title, svg, source}) {
	const color = source.colors.find(key => source.translucent[key]);
	assert.ok(color, id);
	for (const options of [{strategy: 'union'}, {strategy: 'cutout', color}]) {
		const result = convert(svg, {title, ...options});
		validate(result.svg);
		assert.ok(result.report.optimizationDifference <= 0.005, id);
		assert.doesNotMatch(result.svg, /opacity|currentColor/u);
	}
}

let strokes = 0;
let total = 0;
let duotones = 0;
const reviews = new Set();
for (const set of sets) {
	// Load one library at a time to keep the run sequential.
	// eslint-disable-next-line no-await-in-loop
	const {icons} = await import('@iconify-json/' + set);
	let passed = 0;
	for (const title of sample(icons.icons)) {
		const id = set + ':' + title;
		const {body, attributes} = iconToSVG(getIconData(icons, title));
		const svg = iconToHTML(body, attributes);
		try {
			const source = inspect(svg);
			if (title.endsWith('-duotone') && expectedReviews.has(id)) {
				checkDuotone({
					id, title, svg, source,
				});
				duotones++;
			}

			const icon = convert(svg, {title});
			validate(icon.svg);
			if (strokesOnly) {
				assert.ok(splitAreas(icon.path).length > 0, id);
			}

			assert.ok(icon.report.alphaDifference <= 0.005, id);
			assert.equal(convert(icon.svg).svg, icon.svg, id);
			if (source.parts.some(part => part.width > 0 && part.stroke !== 'none')) {
				strokes++;
			}

			passed++;
		} catch (error) {
			if (!(error instanceof Review)) {
				throw error;
			}

			reviews.add(id);
			if (!expectedReviews.has(id) || process.argv.includes('--verbose')) {
				console.error(id, error.message);
			}
		}
	}

	console.log(set, passed + (strokesOnly ? '/100' : '/24'));
	total += passed;
}

console.log({
	total, strokes, review: reviews.size, duotonesWithExplicitStrategy: duotones,
});
assert.equal(duotones, strokesOnly ? 0 : 11);
assert.deepEqual(reviews, expectedReviews);
assert.equal(strokes, strokesOnly ? 398 : 62);
