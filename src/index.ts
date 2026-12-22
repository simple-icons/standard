import {
	analyze as analyzeSource,
	convert as normalize,
	loadProfile,
	Review,
	validate as check,
	type Options as SinglepathOptions,
	type PlanRegion,
} from 'singlepath';

export {
	inspect, Review, splitAreas, splitAreasCanvas, type Plan, type PlanRegion,
} from 'singlepath';
export type Options = Pick<SinglepathOptions, 'plan' | 'title' | 'strategy' | 'gap' | 'gapMode' | 'color'>;

// Compatibility mode in Singlepath accepts overshoot with a warning.
// A new standard icon must fit entirely inside the canvas.
const profile = {...loadProfile('simple-icons'), fit: 'longest'};

export function validate(svg: string) {
	return check(svg, profile);
}

export function analyze(source: string, options: {title?: string; gap?: number} = {}) {
	return analyzeSource(source, profile, options);
}

function sameRegion(local: PlanRegion, saved: PlanRegion) {
	const {box, paints} = local;
	const tolerance = Math.max(box.w, box.h) / 100_000;
	return paints.length === saved.paints.length
		&& paints.every((key, index) => key === saved.paints[index])
		&& Math.abs(box.x - saved.box.x) <= tolerance
		&& Math.abs(box.y - saved.box.y) <= tolerance
		&& Math.abs(box.w - saved.box.w) <= tolerance
		&& Math.abs(box.h - saved.box.h) <= tolerance;
}

function normalizeIcon(source: string, options: Options) {
	try {
		return normalize(source, profile, options);
	} catch (error) {
		// Native and browser stroke outlines can differ slightly. Singlepath
		// reaches this geometry check only after validating the source, profile,
		// layout checksum, IDs and treatments. Never retry stale or invalid plans.
		const {plan} = options;
		if (!plan || !(error instanceof Review) || !/^Region \d+ changed\. Run analyze again\.$/u.test(error.message)) {
			throw error;
		}

		const title = options.title ?? plan.title;
		const local = analyze(source, {title});
		const saved = plan.regions.toSorted((a, b) => a.id - b.id);
		if (local.regions.length !== saved.length || local.regions.some(region => !sameRegion(region, saved[region.id]))) {
			throw error;
		}

		local.regions = local.regions.map(({id, box}) => ({...saved[id], box}));
		return normalize(source, profile, {title, plan: local});
	}
}

export function convert(source: string, options: Options = {}): {svg: string; path: string; report: ReturnType<typeof normalize>['report']} {
	const {output: svg, report} = normalizeIcon(source, options);
	const path = /<path d="([^"]+)"\/>/u.exec(svg)?.[1];
	if (!path) {
		throw new Error('Expected one path in the normalized SVG.');
	}

	return {svg, path, report};
}
