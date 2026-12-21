const origin = 'https://standard.simpleicons.org';
export const pages = [
	{
		route: '/', label: 'Overview', type: 'WebSite',
		imageAlt: 'Simple Icons Standard · One SVG format for icons from any library. Bloom shows its original colors on the left and a single black path on a grid on the right.',
		description: 'Simple Icons Standard defines a 24 × 24 SVG format with a title and one monochrome path. Read the specification or convert and validate icons in your browser.',
	},
	{
		route: '/specification/', label: 'Specification', type: 'TechArticle',
		imageAlt: 'Specification · A single diamond path on a 24 × 24 grid.',
		description: 'Read draft 0.1 of Simple Icons Standard, including the SVG structure, path precision, geometry, conversion guidance and optional areas.',
	},
	{
		route: '/playground/', label: 'Playground', type: 'WebApplication',
		imageAlt: 'Playground · A slider compares the original colored layers with the gaps in the single-path icon.',
		description: 'Import an SVG or pick an icon from Iconify. Convert it to a single monochrome path, compare it with the original and download the validated SVG.',
	},
	{
		route: '/integration/', label: 'Integration', type: 'TechArticle',
		imageAlt: 'Integration · Use the CLI, Node.js API and Vite plugin.',
		description: 'Use the Simple Icons Standard CLI, Node.js API and Vite plugin to convert SVGs, validate files and export recolorable areas.',
	},
	{
		route: '/skill/', label: 'Agent skill', type: 'TechArticle',
		imageAlt: 'Agent skill · Convert and validate SVG icons with an agent.',
		description: 'Install the Simple Icons Standard agent skill to batch convert SVGs, validate files and flag icons that need a color decision.',
	},
];

export type Page = typeof pages[number];

export function metadata(page: Page) {
	const {route, label, description, type} = page;
	const url = origin + route;
	const section = route.slice(1, -1) || 'overview';
	const image = origin + (route === '/' ? '/og.png' : '/social/' + section + '.png');
	const title = route === '/' ? 'Simple Icons Standard — A single-path format for SVG icons' : label + ' · Simple Icons Standard';
	const schema = {
		'@context': 'https://schema.org',
		'@type': type,
		name: route === '/' ? 'Simple Icons Standard' : title,
		url, image, description,
		author: {'@type': 'Person', name: 'LitoMore', url: 'https://github.com/LitoMore'},
		...(type === 'WebApplication' && {
			applicationCategory: 'DesignApplication',
			operatingSystem: 'Any',
			isAccessibleForFree: true,
			offers: {'@type': 'Offer', price: '0', priceCurrency: 'USD'},
		}),
	};
	return {
		section, title, description, url, image, imageAlt: page.imageAlt, schema: JSON.stringify(schema),
	};
}
