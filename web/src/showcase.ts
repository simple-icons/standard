import type {Options} from '../../src/index.ts';

const svg = (content: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`;

export type Sample = {name: string; xml: string; options?: Options; library?: string};
type Comparison = Sample & {caption: string};

const cloud = svg(
	'<rect x="1" y="10" width="22" height="10" rx="5" fill="#5c54ef"/>'
	+ '<circle cx="13" cy="10" r="6" fill="#269bfa"/>'
	+ '<circle cx="6" cy="15" r="5" fill="#17c5cb"/>',
);

// Lucide's Atom with separate paints for the orbits and nucleus. Close the
// loops explicitly so coincident round caps do not break region analysis.
const atom = svg('<g fill="none" stroke="#ff5478" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><circle cx="12" cy="12" r="1"/><path stroke="#9355fa" d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9c-4.54-4.52-9.87-6.54-11.9-4.5c-2.04 2.03-.02 7.36 4.5 11.9c4.54 4.52 9.87 6.54 11.9 4.5Z"/><path stroke="#009ddc" d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9c-2.03-2.04-7.36-.02-11.9 4.5c-4.52 4.54-6.54 9.87-4.5 11.9c2.03 2.04 7.36.02 11.9-4.5Z"/></g>');

// Phosphor's duotone Ghost uses the same paint at two opacities.
const ghost = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><g fill="currentColor"><path d="M216 120v96l-29.33-24l-29.34 24L128 192l-29.33 24l-29.34-24L40 216v-96a88 88 0 0 1 176 0" opacity=".2"/><path d="M112 116a12 12 0 1 1-12-12a12 12 0 0 1 12 12m44-12a12 12 0 1 0 12 12a12 12 0 0 0-12-12m68 16v96a8 8 0 0 1-13.07 6.19l-24.26-19.85l-24.27 19.85a8 8 0 0 1-10.13 0L128 202.34l-24.27 19.85a8 8 0 0 1-10.13 0l-24.27-19.85l-24.26 19.85A8 8 0 0 1 32 216v-96a96 96 0 0 1 192 0m-16 0a80 80 0 0 0-160 0v79.12l16.27-13.31a8 8 0 0 1 10.13 0l24.27 19.85l24.26-19.85a8 8 0 0 1 10.14 0l24.26 19.85l24.27-19.85a8 8 0 0 1 10.13 0L208 199.12Z"/></g></svg>';

export function showcase(layers: string, launch: string, ladybug: string): Comparison[] {
	return [
		{
			name: 'Layers', xml: layers, caption: 'Separate layers',
			options: {strategy: 'gap', gapMode: 'layered', gap: 0.8},
		},
		{
			name: 'Launch', library: 'Singlepath', xml: launch, caption: 'Mix treatments',
		},
		{
			name: 'Ladybug', library: 'Singlepath', xml: ladybug, caption: 'Mix in one region',
		},
		{
			name: 'Atom', library: 'Lucide', xml: atom, caption: 'Outline strokes',
			options: {strategy: 'gap', gapMode: 'layered', gap: 0.6},
		},
		{
			name: 'Cloud', xml: cloud, caption: 'Merge shapes',
			options: {strategy: 'union'},
		},
		{
			name: 'Ghost', library: 'Phosphor', xml: ghost, caption: 'Cut out the eyes',
			options: {strategy: 'cutout', color: 'currentColor'},
		},
	];
}
