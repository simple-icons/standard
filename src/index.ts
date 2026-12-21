import {
	convert as normalize,
	loadProfile,
	validate as check,
	type Options as SinglepathOptions,
} from 'singlepath';

export {
	inspect, Review, splitAreas, splitAreasCanvas,
} from 'singlepath';
export type Options = Pick<SinglepathOptions, 'title' | 'strategy' | 'gap' | 'gapMode' | 'color'>;

// Compatibility mode in Singlepath accepts overshoot with a warning.
// A new standard icon must fit entirely inside the canvas.
const profile = {...loadProfile('simple-icons'), fit: 'longest'};

export function validate(svg: string) {
	return check(svg, profile);
}

export function convert(source: string, options: Options = {}) {
	const {output: svg, report} = normalize(source, profile, options);
	const path = /<path d="([^"]+)"\/>/u.exec(svg)?.[1];
	if (!path) {
		throw new Error('Expected one path in the normalized SVG.');
	}

	return {svg, path, report};
}
