import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';
import {marked} from 'marked';

const path = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const spec = path('../SPECIFICATION.md');
const mark = path('mark.svg');
export default defineConfig({
	root: path('./'),
	base: './',
	server: {fs: {allow: [path('../')]}},
	plugins: [
		{
			name: 'playground-html',
			transformIndexHtml(html) {
				// Only the browser tab needs its own color scheme. Keep mark.svg a standard single path.
				const favicon = readFileSync(mark, 'utf8').replace('<path', '<style>@media (prefers-color-scheme: dark) {path {fill: white}}</style><path');
				return {
					html: html.replace('<!-- specification -->', () => marked.parse(readFileSync(spec, 'utf8'), {async: false})),
					tags: [{
						tag: 'link',
						attrs: {rel: 'icon', href: 'data:image/svg+xml,' + encodeURIComponent(favicon)},
					}],
				};
			},
		},
	],
	worker: {format: 'es'},
});
