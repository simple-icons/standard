import {
	Camera,
	Ghost,
	Rocket,
	createElement,
	type IconNode,
} from 'lucide';
import layers from '../../fixtures/layers.svg?raw';
import type {Options} from '../../src/index.ts';

const svg = (content: string) =>
	`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${content}</svg>`;
const lucide = (shape: IconNode) => {
	const node = createElement(shape);
	node.removeAttribute('class');
	return node.outerHTML;
};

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

export const examples: Array<{name: string; xml: string; options?: Options; library?: string}> = [
	{name: 'Bloom', xml: bloom, options: {strategy: 'union'}},
	{name: 'Camera', xml: lucide(Camera), library: 'Lucide'},
	{name: 'Layers', xml: layers, options: {strategy: 'gap', gapMode: 'layered'}},
	{name: 'Ghost', xml: lucide(Ghost), library: 'Lucide'},
	{
		name: 'Target',
		xml: svg(
			'<circle cx="12" cy="12" r="11" fill="#ff632e"/><circle cx="12" cy="12" r="7" fill="white"/><circle cx="12" cy="12" r="3.5" fill="#ff632e"/>',
		),
		options: {strategy: 'cutout', color: '#ffffff'},
	},
	{name: 'Rocket', xml: lucide(Rocket), library: 'Lucide'},
];
