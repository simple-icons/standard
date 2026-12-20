import {isFileServingAllowed, type Plugin, type ViteDevServer} from 'vite';
import {convertFile} from './file.js';
import {splitAreas, type Options} from './index.js';

export default function simpleIcons(options: Options = {}): Plugin {
	let server: ViteDevServer | undefined;
	return {
		name: 'simple-icons-standard',
		enforce: 'pre',
		configureServer(instance) {
			server = instance;
		},
		load(id) {
			const [file, query] = id.split('?', 2);
			if (!query || !/\.svg$/iu.test(file) || file.startsWith('\0')) {
				return;
			}

			const parameters = new URLSearchParams(query);
			if (!parameters.has('singlepath')) {
				return;
			}

			if (server && !isFileServingAllowed(file, server)) {
				this.error('SVG is outside the Vite server file allowlist.');
			}

			const isPathOnly = parameters.has('path');
			const isAreas = parameters.has('areas');
			if ((isAreas && isPathOnly) || parameters.has('raw') || parameters.has('url')) {
				this.error('Choose one SVG output mode.');
			}

			this.addWatchFile(file);
			const {svg, path} = convertFile(file, options);
			const result = isAreas ? splitAreas(path) : (isPathOnly ? path : svg);
			return `export default ${JSON.stringify(result)};`;
		},
	};
}
