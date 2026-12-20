import {readFileSync} from 'node:fs';
import {basename, extname} from 'node:path';
import {convert, inspect, type Options} from './index.js';

export function convertFile(file: string, options: Options) {
	const xml = readFileSync(file, 'utf8');
	const title = options.title ?? (inspect(xml).title.trim() || basename(file, extname(file)));
	return convert(xml, {...options, title});
}
