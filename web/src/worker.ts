import {reference, type AreaOrder} from 'singlepath';
import {
	analyze,
	convert,
	inspect,
	validate,
	splitAreas,
	type Options,
	type Plan,
} from '../../src/index.ts';

export type RegionRequest = {edit: string; title: string; gap: number; draft?: Plan};
export type Payload = RegionRequest | {xml: string; options: Options; fallbackTitle: string} | {path: string; order: AreaOrder};
export type Request = {id: number} & Payload;
export type Reply = {
	id: number;
	meta?: {
		source: string;
		viewBox: string;
		count: number;
		colors: string[];
		translucent: ReturnType<typeof inspect>['translucent'];
		gradients: ReturnType<typeof inspect>['gradients'];
		title: string;
		inputValid: boolean;
	};
	icon?: ReturnType<typeof convert>;
	areas?: string[];
	plan?: Plan;
	contours?: string[];
	preview?: string;
	error?: string;
};

globalThis.addEventListener('message', ({data}: MessageEvent<Request>) => {
	const reply: Reply = {id: data.id};
	try {
		if ('path' in data) {
			reply.areas = splitAreas(data.path, 24, {order: data.order});
		} else if ('edit' in data) {
			const {edit: xml, title, gap, draft} = data;
			const plan = draft ?? analyze(xml, {title, gap});
			if (!draft) {
				reply.plan = plan;
				try {
					// A plan describes source boxes. Get hit targets from the solid silhouette.
					reply.contours = splitAreas(convert(xml, {title, strategy: 'union'}).path);
				} catch {
					// The list and bounds still work when the union fails validation.
				}
			}

			reply.preview = convert(xml, {plan, title}).svg;
		} else {
			const {xml, options} = data;
			const source = inspect(xml);
			const [x, y, w, h] = source.viewBox;
			const size = Math.max(w, h);
			const left = x + ((w - size) / 2);
			const top = y + ((h - size) / 2);
			// Rebuild only the supported primitives for preview. User-supplied
			// markup is never inserted into the page or passed to the browser.
			const preview = reference(source, [1, 0, 0, 1, -left, -top], size);
			let isInputValid = false;
			try {
				validate(xml);
				isInputValid = true;
			} catch {
				// Most source icons are not yet in standard form.
			}

			reply.meta = {
				source: preview,
				viewBox: [left, top, size, size].join(' '),
				count: source.parts.length,
				colors: source.colors,
				translucent: source.translucent,
				gradients: source.gradients,
				title: source.title,
				inputValid: isInputValid,
			};
			const settings = {
				...options,
				title: options.title ?? (source.title || data.fallbackTitle),
				// The Cutout paint suggestion is independent of the Auto strategy.
				suggestCutout: options.strategy === 'cutout' && options.color === undefined,
			};
			reply.icon = convert(xml, settings);
			validate(reply.icon.svg);
		}
	} catch (error) {
		reply.error = error instanceof Error ? error.message : String(error);
	}

	globalThis.postMessage(reply);
});

globalThis.postMessage('ready');
