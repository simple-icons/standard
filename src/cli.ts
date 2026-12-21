#!/usr/bin/env node
import process from 'node:process';
import {
	mkdirSync,
	readFileSync,
	readdirSync,
	statSync,
	writeFileSync,
} from 'node:fs';
import {
	dirname,
	join,
	relative,
	resolve,
} from 'node:path';
import {parseArgs} from 'node:util';
import {convertFile} from './file.js';
import {Review, validate, type Options} from './index.js';

const usage = `simple-icons-standard convert INPUT.svg [-o OUTPUT.svg] [--title TEXT]
simple-icons-standard convert INPUT_DIR -o OUTPUT_DIR
simple-icons-standard validate FILE_OR_DIR

Conversion options
  --strategy auto|union|cutout|gap  (default: auto)
  --color PAINT   Repeat with --strategy cutout to remove multiple paints
  --gap WIDTH     Gap in 24-unit output coordinates for auto or gap
  --gap-mode centered|layered  (with --strategy gap)

Exit codes  0 passed, 1 failed, 2 needs review`;

function filesIn(directory: string): string[] {
	return readdirSync(directory, {recursive: true, withFileTypes: true})
		.filter(entry => entry.isFile() && /\.svg$/iu.test(entry.name))
		.map(entry => join(entry.parentPath, entry.name))
		.toSorted();
}

function main() {
	const {values, positionals} = parseArgs({
		allowPositionals: true,
		options: {
			help: {type: 'boolean', short: 'h'},
			output: {type: 'string', short: 'o'},
			title: {type: 'string'},
			strategy: {type: 'string'},
			color: {type: 'string', multiple: true},
			gap: {type: 'string'},
			'gap-mode': {type: 'string'},
		},
	});
	if (values.help === true) {
		console.log(usage);
		return;
	}

	const [command, input] = positionals;
	if (positionals.length !== 2 || !['convert', 'validate'].includes(command)
		|| (command === 'validate' && Object.keys(values).length > 0)) {
		throw new Error(usage);
	}

	const root = resolve(input);
	const isDirectory = statSync(root).isDirectory();
	if (isDirectory && command === 'convert' && (!values.output || values.title !== undefined)) {
		throw new Error('For a directory, supply -o OUTPUT_DIR and omit --title.');
	}

	const files = isDirectory ? filesIn(root) : [root];
	if (files.length === 0) {
		throw new Error('No SVG files found.');
	}

	const options: Options = {
		title: values.title,
		color: values.color,
		...(values.strategy !== undefined && {strategy: values.strategy as NonNullable<Options['strategy']>}),
		...(values.gap !== undefined && {gap: Number(values.gap)}),
		...(values['gap-mode'] !== undefined && {gapMode: values['gap-mode'] as NonNullable<Options['gapMode']>}),
	};

	let exit = 0;
	for (const file of files) {
		try {
			if (command === 'validate') {
				validate(readFileSync(file, 'utf8'));
				console.log(JSON.stringify({file, status: 'valid'}));
				continue;
			}

			const {svg, report} = convertFile(file, options);
			if (values.output === undefined) {
				process.stdout.write(svg);
			} else {
				const output = isDirectory ? join(values.output, relative(root, file)) : values.output;
				mkdirSync(dirname(output), {recursive: true});
				writeFileSync(output, svg, {flag: 'wx'});
				console.log(JSON.stringify({
					file, output, status: 'converted', report,
				}));
			}
		} catch (error) {
			const isReview = error instanceof Review;
			exit = isReview && exit !== 1 ? 2 : 1;
			console.error(JSON.stringify({
				file, status: isReview ? 'needs-review' : 'error',
				reason: error instanceof Error ? error.message : String(error),
			}));
		}
	}

	process.exitCode = exit;
}

try {
	main();
} catch (error) {
	console.error(error instanceof Error ? error.message : error);
	process.exitCode = 1;
}
