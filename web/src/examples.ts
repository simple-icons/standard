import ladybug from '../../fixtures/ladybug.svg?raw';
import launch from '../../fixtures/launch.svg?raw';
import layers from '../../fixtures/layers.svg?raw';
import {showcase, type Sample} from './showcase.ts';

const svg = (content: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`;

const colors = [
	'#ff512a',
	'#ff7726',
	'#ffac14',
	'#ffd024',
	'#99ce30',
	'#32c585',
	'#0ab2b2',
	'#1995f3',
	'#5155ea',
	'#8c4bea',
	'#d642c3',
	'#f73378',
];
const bloom = svg(
	colors
		.map(
			(color, i) =>
				`<path fill="${color}" transform="rotate(${i * 30} 12 12)" d="M11.33 8.67L9.86 3.17C9.03-.08 14.97-.08 14.14 3.17L12.67 8.67Q12.55 9.1 12 9.1Q11.45 9.1 11.33 8.67Z"/>`,
		)
		.join(''),
);

export const examples: Sample[] = [
	{name: 'Bloom', xml: bloom},
	...showcase(layers, launch, ladybug),
	{name: 'Camera', library: 'Lucide', xml: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M13.997 4a2 2 0 0 1 1.76 1.05l.486.9A2 2 0 0 0 18.003 7H20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.997a2 2 0 0 0 1.759-1.048l.489-.904A2 2 0 0 1 10.004 4z"/><circle cx="12" cy="13" r="3"/></g></svg>'},
	{
		name: 'Target',
		xml: svg(
			'<circle cx="12" cy="12" r="11" fill="#ff632e"/><circle cx="12" cy="12" r="7" fill="white"/><circle cx="12" cy="12" r="3.5" fill="#ff632e"/>',
		),
	},
	{name: 'Rocket', library: 'Tabler', xml: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3-5a9 9 0 0 0 6-8a3 3 0 0 0-3-3a9 9 0 0 0-8 6a6 6 0 0 0-5 3"/><path d="M7 14a6 6 0 0 0-3 6a6 6 0 0 0 6-3m4-8a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/></g></svg>'},
];
