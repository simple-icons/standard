import {createElement} from 'react';
import {renderToString} from 'react-dom/server';
import {StaticRouter} from 'react-router';
import react from '@vitejs/plugin-react';
import {defineConfig, type Connect} from 'vite';
import {App} from './src/app.tsx';
import {metadata, pages, type Page} from './src/pages.ts';
import {
	contentFiles,
	path,
	read,
	siteContent,
} from './build/content.ts';

const favicon = () => read('mark.svg').replace('<path', '<style>@media (prefers-color-scheme: dark) {path {fill: white}}</style><path');
const content = siteContent();
const sitemap = [
	'<?xml version="1.0" encoding="UTF-8"?>',
	'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
	...pages.map(page => '\t<url><loc>' + metadata(page).url + '</loc></url>'),
	'</urlset>',
	'',
].join('\n');

// Match the directory URLs served by Cloudflare Pages, including direct links with query strings.
const canonicalRoutes: Connect.NextHandleFunction = (request, response, next) => {
	const {pathname, search} = new URL(request.url ?? '/', 'http://localhost');
	const page = pages.find(({route}) => pathname === route + 'index.html' || pathname === route.slice(0, -1));
	if (page) {
		response.writeHead(308, {location: page.route + search}).end();
		return;
	}

	next();
};

function render(template: string, page: Page) {
	const app = createElement(StaticRouter, {location: page.route}, createElement(App, {content}));
	const data = metadata(page);
	return template.replaceAll(/\{\{(\w+)\}\}/gu, (_, key: keyof typeof data) => data[key])
		.replace('<div id="root"></div>', () => '<div id="root">' + renderToString(app) + '</div>');
}

export default defineConfig({
	root: path('./'),
	appType: 'mpa',
	define: {siteContentData: JSON.stringify(content)},
	server: {fs: {allow: [path('../')]}},
	plugins: [
		react(),
		{
			name: 'standard-site',
			enforce: 'post',
			configResolved(config) {
				config.configFileDependencies.push(...contentFiles);
			},
			configurePreviewServer(server) {
				server.middlewares.use(canonicalRoutes);
			},
			configureServer(server) {
				server.middlewares.use(canonicalRoutes);
				server.middlewares.use((request, response, next) => {
					const {pathname, search} = new URL(request.url ?? '/', 'http://localhost');
					if (pathname === '/sitemap.xml') {
						response.writeHead(200, {'Content-Type': 'application/xml'}).end(sitemap);
						return;
					}

					if (pages.some(page => page.route === pathname)) {
						request.url = '/index.html' + search;
					}

					next();
				});
			},
			transformIndexHtml(html, context) {
				const {pathname} = new URL(context.originalUrl ?? context.path, 'http://localhost');
				const page = pages.find(item => item.route === pathname);
				return {
					html: context.server && page ? render(html, page) : html,
					tags: [{
						tag: 'link',
						attrs: {rel: 'icon', type: 'image/svg+xml', href: context.server ? 'data:image/svg+xml,' + encodeURIComponent(favicon()) : '/favicon.svg'},
					}],
				};
			},
			generateBundle: {
				order: 'post',
				handler(_options, bundle) {
					const index = bundle['index.html'];
					if (index?.type !== 'asset' || typeof index.source !== 'string') {
						this.error('Missing HTML template');
					}

					const template = index.source;
					for (const page of pages) {
						const source = render(template, page);
						if (page.route === '/') {
							index.source = source;
						} else {
							this.emitFile({type: 'asset', fileName: page.route.slice(1) + 'index.html', source});
						}
					}

					this.emitFile({type: 'asset', fileName: 'favicon.svg', source: favicon()});
					this.emitFile({type: 'asset', fileName: 'sitemap.xml', source: sitemap});
				},
			},
		},
	],
	worker: {format: 'es'},
});
