import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {marked} from 'marked';
import {convert, validate} from '../../src/index.ts';
import {showcase} from '../src/showcase.ts';
import {pages, type Page} from '../src/pages.ts';

export const path = (name: string) => fileURLToPath(new URL('../' + name, import.meta.url));
export const contentFiles = new Set<string>();
export function read(name: string) {
	const file = path(name);
	contentFiles.add(file);
	return readFileSync(file, 'utf8');
}

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

// Use the reference implementation at build time. Only the playground needs a browser worker.
function overview(html: string) {
	const drawings: string[] = [];
	const choices: string[] = [];
	const samples = showcase(read('../fixtures/layers.svg'), read('../fixtures/launch.svg'), read('../fixtures/ladybug.svg'));
	for (const [index, sample] of samples.entries()) {
		const {name, xml, library, options, caption} = sample;
		const {svg} = convert(xml, {title: name, ...options});
		validate(svg);
		const label = library ? library + ' · ' + name : name;
		drawings.push(`<div class="pair" ${index ? 'hidden' : ''}><div class="before">${xml}</div><div class="after">${svg}</div></div>`);
		choices.push(`<button type="button" aria-pressed="${!index}" aria-label="${label}" title="${label}" data-caption="${caption}" data-example="${name.toLowerCase()}">${xml}</button>`);
	}

	return html
		.replace('<!-- artwork -->', () => drawings.join(''))
		.replace('<!-- choices -->', () => choices.join(''))
		.replace('<!-- caption -->', () => samples[0].caption)
		.replace('{{example}}', () => samples[0].name.toLowerCase());
}

function documentPage(content: string, label: string) {
	const headings = content.matchAll(/<h2 id="([\w-]+)">([^<]+)<\/h2>/gu);
	const links = Array.from(headings, ([, id, title]) => `<a href="#${id}">${title}</a>`).join('');
	return `<main class="wrap docs">
		<aside aria-label="On this page"><strong>On this page</strong>${links}</aside>
		<article class="prose">
			<div class="eyebrow">${label === 'Specification' ? 'Specification · Draft 0.1' : 'Simple Icons Standard'}</div>
			${content}
			<a class="text-link" href="/playground/">Try the playground <i data-symbol="arrow-right"></i></a>
		</article>
		<div id="toast" role="status" hidden></div>
	</main>`;
}

function body({route, label, type}: Page) {
	const section = route.slice(1, -1) || 'overview';
	const html = section === 'specification' ? '' : read('content/' + section + '.html');
	let content = html;
	if (route === '/') {
		content = overview(html);
	} else if (type === 'TechArticle') {
		if (route === '/specification/') {
			// The SVG example must remain a single line when copied from the code block.
			content = marked.parse(read('../SPECIFICATION.md'), {async: false})
				.replaceAll('\n</code></pre>', '</code></pre>')
				.replaceAll(/<h2>([^<]+)<\/h2>/gu, (_, heading: string) => `<h2 id="${heading.toLowerCase().replaceAll(' ', '-')}">${heading}</h2>`);
		} else if (route === '/skill/') {
			content = html.replace('<!-- skill-source -->', () => escapeText(read('../SKILL.md')));
		}

		content = documentPage(content, label);
	}

	if (content.includes('<!-- licenses -->')) {
		const licenses = ['lucide', 'tabler', 'phosphor', 'singlepath'].map(name => read(name + '-license.txt')).join('\n');
		content = content.replace('<!-- licenses -->', () => escapeText(licenses));
	}

	return content;
}

export function siteContent() {
	return {
		github: read('github.svg'),
		mark: 'data:image/svg+xml,' + encodeURIComponent(read('mark.svg')),
		bodies: Object.fromEntries(pages.map(page => [page.route, body(page)])),
	};
}
