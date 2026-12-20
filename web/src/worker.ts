import {reference, type AreaOrder} from 'singlepath/browser';
import {
	convert,
	inspect,
	validate,
	splitAreas,
	type Options,
} from '../../src/index.ts';

export type Payload = {xml: string; options: Options; fallbackTitle: string} | {path: string; order: AreaOrder};
export type Request = {id: number} & Payload;
export type Reply = {
	id: number;
	meta?: {
		source: string;
		count: number;
		colors: string[];
		translucent: ReturnType<typeof inspect>['translucent'];
		gradients: ReturnType<typeof inspect>['gradients'];
		title: string;
		inputValid: boolean;
	};
	icon?: ReturnType<typeof convert>;
	areas?: string[];
	error?: string;
};

globalThis.addEventListener('message', ({data}: MessageEvent<Request>) => {
	const reply: Reply = {id: data.id};
	try {
		if ('path' in data) {
			reply.areas = splitAreas(data.path, 24, {order: data.order});
		} else {
			const {xml, options} = data;
			const source = inspect(xml);
			const [x, y, w, h] = source.viewBox;
			// Rebuild only the supported primitives for preview. User-supplied
			// markup is never inserted into the page or passed to the browser.
			const preview = reference(
				source,
				[1, 0, 0, 1, -x + (h > w ? (h - w) / 2 : 0), -y + (w > h ? (w - h) / 2 : 0)],
				Math.max(w, h),
			);
			let isInputValid = false;
			try {
				validate(xml);
				isInputValid = true;
			} catch {
				// Most source icons are not yet in standard form.
			}

			reply.meta = {
				source: preview,
				count: source.parts.length,
				colors: source.colors,
				translucent: source.translucent,
				gradients: source.gradients,
				title: source.title,
				inputValid: isInputValid,
			};
			if (source.colors.length === 1 || options.strategy) {
				// Resolve Auto in Singlepath and expose the chosen paints in the integration snippets.
				const settings = {
					...options,
					title: options.title ?? (source.title || data.fallbackTitle),
					suggestCutout: options.strategy === 'cutout' && options.color === undefined,
				};
				reply.icon = convert(xml, settings);
				validate(reply.icon.svg);
			}
		}
	} catch (error) {
		reply.error = error instanceof Error ? error.message : String(error);
	}

	globalThis.postMessage(reply);
});

globalThis.postMessage('ready');
