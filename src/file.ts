import {readFileSync} from 'node:fs';
import {basename, extname} from 'node:path';
import {convert, inspect, type Options} from './index.js';

export function readIcon(file: string, override?: string) {
	const xml = readFileSync(file, 'utf8');
	const title = override ?? (inspect(xml).title.trim() || basename(file, extname(file)));
	return {xml, title};
}

export function convertFile(file: string, options: Options): ReturnType<typeof convert> {
	const {xml, title} = readIcon(file, options.title ?? options.plan?.title);
	return convert(xml, {...options, title});
}
