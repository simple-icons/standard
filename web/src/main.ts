import {
	ArrowRight,
	ArrowUpRight,
	Blend,
	Check,
	ChevronDown,
	CircleMinus,
	ClipboardPaste,
	CodeXml,
	Combine,
	Copy,
	Download,
	Layers,
	Maximize2,
	Pencil,
	Scan,
	Search,
	Upload,
	WandSparkles,
	X,
	createElement,
	createIcons,
} from 'lucide';
import type {AreaOrder} from 'singlepath';
import type {Options} from '../../src/index.ts';
import {copyText, toast} from './copy.ts';
import {areaEditor} from './areas.ts';
import {paintButton} from './paint.ts';
import {regionEditor, type Custom} from './regions.ts';
import {examples} from './examples.ts';
import type {Payload, Reply, Request} from './worker.ts';

export function mountPlayground(root: HTMLElement) {
	const element = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
	const buttons = (selector: string) => [...root.querySelectorAll<HTMLButtonElement>(selector)];
	const imageUrl = (svg: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
	const editor = element<HTMLDialogElement>('#editor');
	const title = element<HTMLInputElement>('#title');
	const markup = element<HTMLTextAreaElement>('#markup');
	const paint = element('#paint');
	let savedCutout: Options['color'];
	const gap = element<HTMLInputElement>('#gap');
	const placement = element<HTMLSelectElement>('#placement');
	const source = element<HTMLImageElement>('#source');
	const result = element<HTMLImageElement>('#result');
	const code = element('#code');
	const parts = element('#parts');
	const order = element<HTMLSelectElement>('#area-order');
	const areaControls = areaEditor(root, showOutput);
	const copy = element<HTMLButtonElement>('#copy');
	const download = element<HTMLButtonElement>('#download');
	const file = element<HTMLInputElement>('#file');
	const editRegions = element<HTMLButtonElement>('#edit-regions');
	let custom: Custom | undefined;
	let hasMixed = false;
	let options: Options = {};
	let xml = '';
	let iconifyPreview: string | undefined;
	let name = '';
	let tab = 'svg';
	let icon: Reply['icon'];
	let meta: Reply['meta'];
	let isSplitting = false;
	let areasError = '';
	let requestId = 0;
	let sequence = 0;
	let worker: Worker | undefined;
	let isReady = false;
	let pending: Request;
	let timer: ReturnType<typeof setTimeout>;

	createIcons({
		root,
		nameAttr: 'data-tool-icon',
		/* eslint-disable @typescript-eslint/naming-convention -- Lucide looks up these keys by their exported PascalCase names. */
		icons: {
			ArrowRight,
			ArrowUpRight,
			Blend,
			Check,
			ChevronDown,
			CircleMinus,
			ClipboardPaste,
			CodeXml,
			Combine,
			Copy,
			Download,
			Layers,
			Maximize2,
			Pencil,
			Scan,
			Search,
			Upload,
			WandSparkles,
		},
		/* eslint-enable @typescript-eslint/naming-convention */
		attrs: {'aria-hidden': 'true'},
	});

	function notice(text: string) {
		element('#notice').textContent = text;
		element('#notice').hidden = !text;
	}

	function coloredPreview() {
		return tab === 'areas' && icon ? areaControls.preview(icon.svg) : undefined;
	}

	function showOutput() {
		const areas = areaControls.paths;
		if (tab === 'areas' && icon && !areas && !areasError && !isSplitting) {
			requestAreas();
		}

		parts.hidden = tab !== 'areas' || !areas;
		element('.order-help').hidden = parts.hidden;
		if (parts.hidden) {
			areaControls.clearHighlight();
		}

		const coloredSvg = coloredPreview();
		const output =
			coloredSvg
			?? (tab === 'areas' ? areas && JSON.stringify(areas, null, 2) : (tab === 'path' ? icon?.path : icon?.svg));
		if (icon) {
			result.src = imageUrl(coloredSvg ?? icon.svg);
		}

		result.classList.toggle('colored', Boolean(coloredSvg));
		element('.standard h2').textContent = coloredSvg ? 'Color preview' : 'Standard';
		element('#valid').hidden = !icon || Boolean(coloredSvg);
		element('#metrics span:last-child').textContent =
			coloredSvg && areas ? areas.length + (areas.length === 1 ? ' path' : ' paths') : '1 path';
		const label = coloredSvg ? 'Download colored SVG' : 'Download SVG';
		element('#download span').textContent = label;
		download.title = label;
		download.setAttribute('aria-label', label);
		for (const button of buttons('[data-tab]')) {
			button.setAttribute('aria-pressed', String(tab === button.dataset.tab));
		}

		const isSorting = tab === 'areas' && isSplitting;
		copy.disabled = !output || isSorting;
		download.disabled = !icon || isSorting;
		code.scrollTop = 0;
		if (!output) {
			code.textContent = icon ? areasError || 'Separating areas…' : 'The converted code will appear here.';
			return;
		}

		// Keep the actual single-line SVG intact when selecting or copying code.
		code.replaceChildren();
		for (const [index, text] of output.split(/("[^"]*")/u).entries()) {
			const span = document.createElement('span');
			if (index % 2 === 0 && (tab === 'svg' || coloredSvg)) {
				span.className = 'tag';
			}

			span.textContent = text;
			code.append(span);
		}
	}

	function selectedPaints() {
		const {color} = options;
		return new Set(Array.isArray(color) ? color : (color ? [color] : []));
	}

	function choosePaints(selected: Set<string>) {
		if (!meta) {
			return;
		}

		if (selected.size === meta.colors.length) {
			toast('Keep at least one paint in the icon.');
			return;
		}

		const colors = meta.colors.filter(key => selected.has(key));
		options.color = colors.length === 1 ? colors[0] : colors;
		run();
	}

	function cutoutButton(key: string, data: NonNullable<Reply['meta']>) {
		const button = paintButton(key, data);
		button.addEventListener('click', () => {
			const selected = selectedPaints();
			if (data.colors.length === 2) {
				selected.clear();
			}

			if (!selected.delete(key)) {
				selected.add(key);
			}

			choosePaints(selected);
		});

		return button;
	}

	element('#auto-cut').addEventListener('click', () => {
		delete options.color;
		run();
	});

	element('#invert-cut').addEventListener('click', () => {
		const selected = selectedPaints();
		if (meta) {
			choosePaints(new Set(meta.colors.filter(key => !selected.has(key))));
		}
	});

	const regions = regionEditor(root, send, (saved, width) => {
		custom = saved;
		options = saved
			? {title: options.title, plan: saved.plan}
			: {title: options.title, strategy: 'auto', ...(width !== 0.5 && {gap: width})};
		run();
	});
	editRegions.addEventListener('click', () => {
		if (meta) {
			regions.open({edit: xml, title: options.title ?? name, gap: custom?.gap ?? options.gap ?? 0.5}, meta, custom);
		}
	});

	function settings() {
		const isMulti = (meta?.colors.length ?? 0) > 1;
		const mode = options.plan ? 'custom' : options.strategy;
		element('[data-mode="mixed"]').hidden = !hasMixed;
		element('[data-mode="custom"]').hidden = !custom;
		editRegions.hidden = !isMulti;
		editRegions.disabled = !icon || isSplitting;
		for (const button of buttons('[data-mode]')) {
			button.setAttribute('aria-pressed', String(button.dataset.mode === (isMulti ? mode : 'union')));
			button.disabled = !isMulti;
		}

		element('#cut').hidden = options.strategy !== 'cutout' || !isMulti;
		element('#size').hidden = (mode !== 'gap' && mode !== 'mixed') || !isMulti;
		placement.hidden = mode !== 'gap';
		const summary = element('#region-summary');
		const decisions = icon?.report.regions;
		summary.hidden = !decisions;
		if (decisions) {
			const counts = new Map<string, number>();
			for (const region of decisions) {
				const prefix = region.strategy === 'mixed' ? 'cutout + ' : '';
				const label = 'gapMode' in region ? prefix + region.gapMode + ' gap' : region.strategy;
				counts.set(label, (counts.get(label) ?? 0) + 1);
			}

			summary.textContent = Array.from(counts, ([label, count]) => count + ' ' + label).join(' · ');
		}

		const auto = icon?.report.auto;
		element('#recommendation').hidden = !isMulti || !auto;
		if (isMulti && auto) {
			const treatment = auto.gapMode ? auto.gapMode + ' gap' : auto.strategy;
			element('#recommendation strong').textContent = 'Auto chose ' + treatment + ' · ' + auto.confidence + ' confidence';
			element('#recommendation span').textContent = auto.reason;
		}

		element('#settings').hidden = !isMulti || (!auto && !decisions && mode !== 'cutout' && mode !== 'gap' && mode !== 'mixed');
		if (meta && element('#cut').hidden === false) {
			// Keep the same buttons on each conversion to preserve keyboard focus.
			const data = meta;
			if (!paint.childElementCount) {
				paint.replaceChildren(...data.colors.map(key => cutoutButton(key, data)));
			}

			const selected = selectedPaints();
			for (const button of buttons('#paint button')) {
				button.setAttribute('aria-pressed', String(selected.has(button.dataset.paint!)));
			}

			element('#cut-count').textContent = selected.size + ' of ' + data.colors.length + ' selected';
			element<HTMLButtonElement>('#invert-cut').disabled = selected.size === 0;
		}

		gap.value = String(options.gap ?? 0.5);
		element('#size output').textContent = gap.value;
		placement.value = options.gapMode ?? 'layered';
	}

	function requestAreas() {
		if (!icon) {
			return;
		}

		isSplitting = true;
		editRegions.disabled = true;
		copy.disabled = true;
		download.disabled = true;
		send({path: icon.path, order: order.value as AreaOrder});
	}

	order.addEventListener('change', requestAreas);

	function receive(reply: Reply) {
		if (reply.id !== requestId) {
			return;
		}

		clearTimeout(timer);
		if ('edit' in pending) {
			regions.receive(reply);
			return;
		}

		if (icon) {
			editRegions.disabled = false;
			isSplitting = false;
			const {areas} = reply;
			areaControls.setPaths(areas);
			areasError = reply.error ?? '';
			if (areas) {
				element('#area-count').textContent = areas.length === 1 ? '1 area' : areas.length + ' areas';
				order.disabled = areas.length === 1;
			}

			showOutput();
			return;
		}

		meta = reply.meta;
		icon = reply.icon;
		if (icon?.report.auto) {
			hasMixed = Object.hasOwn(icon.report.auto.scores, 'mixed');
		}

		if (icon && options.strategy === 'cutout') {
			options.color = icon.report.color;
		}

		source.hidden = !meta && !iconifyPreview;
		if (!meta && iconifyPreview) {
			source.src = iconifyPreview;
		}

		if (meta) {
			source.src = imageUrl(meta.source);
			element('#count').textContent = meta.inputValid
				? 'Already standard'
				: meta.count + (meta.count === 1 ? ' element' : ' elements');
			options.title ??= meta.title || name;
		}

		result.hidden = !icon;
		element('#metrics').hidden = !icon;
		notice(reply.error ?? '');
		settings();
		showOutput();
	}

	function send(payload: Payload) {
		const id = ++requestId;
		clearTimeout(timer);
		function stop(message: string) {
			worker?.terminate();
			worker = undefined;
			isReady = false;
			receive({id: requestId, error: message});
		}

		if (!worker) {
			worker = new Worker(new URL('worker.ts', import.meta.url), {type: 'module'});
			worker.addEventListener('message', ({data}: MessageEvent<Reply | 'ready'>) => {
				if (data === 'ready') {
					isReady = true;
					worker?.postMessage(pending);
				} else {
					receive(data);
				}
			});

			worker.addEventListener('error', () => {
				stop('Cannot load the conversion engine. Reload the page or try another browser.');
			});
		}

		timer = setTimeout(() => {
			stop('Conversion timed out. Try a simpler SVG.');
		}, 20_000);
		pending = {id, ...payload};
		if (isReady) {
			worker.postMessage(pending);
		}
	}

	function run() {
		icon = undefined;
		isSplitting = false;
		areaControls.setPaths(undefined);
		areasError = '';
		result.hidden = true;
		element('#metrics').hidden = true;
		element('#valid').hidden = true;
		notice('Converting…');
		settings();
		showOutput();
		send({xml, options, fallbackTitle: name});
	}

	function load(text: string, filename: string, initial: Options = {}, selected = -1) {
		sequence++;
		iconifyPreview = undefined;
		element('#credit').hidden = true;
		const isSameSource = text === xml;
		if (!isSameSource) {
			hasMixed = false;
			custom = undefined;
		}

		xml = text;
		name = filename.replace(/\.svg$/iu, '') || 'Icon';
		element('#filename').textContent = name + '.svg';
		meta = undefined;
		source.hidden = true;
		element('#count').textContent = '';
		tab = 'svg';
		order.value = 'auto';
		options = initial.plan ? initial : {strategy: 'auto', ...initial};
		savedCutout = undefined;
		paint.replaceChildren();
		for (const [i, button] of buttons('#samples button').entries()) {
			button.setAttribute('aria-pressed', String(i === selected));
		}

		run();
	}

	const events = new AbortController();
	const browse = element<HTMLButtonElement>('#browse');
	let picker: ReturnType<typeof loadPicker> | undefined;

	function selectIcon(svg: string, id: string, credit: DocumentFragment) {
		load(svg, id.replace(':', '-'), {title: id.split(':', 2)[1]});
		// Only Iconify images can use this fallback if inspection rejects an effect.
		iconifyPreview = imageUrl(svg);
		element('#credit').replaceChildren(credit);
		element('#credit').hidden = false;
	}

	async function loadPicker() {
		try {
			const {iconPicker} = await import('./iconify.ts');
			if (!events.signal.aborted) {
				const dialog = iconPicker(root, selectIcon);
				events.signal.addEventListener('abort', dialog.cancel, {once: true});
				return dialog;
			}
		} catch {
			picker = undefined;
		}

		return undefined;
	}

	function preloadPicker() {
		picker ??= loadPicker();
	}

	browse.addEventListener('pointerenter', preloadPicker, {once: true});
	browse.addEventListener('focus', preloadPicker, {once: true});
	browse.addEventListener('click', () => {
		if (browse.ariaBusy === 'true') {
			return;
		}

		browse.ariaBusy = 'true';
		picker ??= loadPicker();
		void picker.then(dialog => {
			browse.ariaBusy = null;
			if (events.signal.aborted) {
				return;
			}

			if (dialog) {
				dialog.open();
			} else {
				toast('Could not load the icon picker. Refresh the page and try again.');
			}
		});
	});

	for (const [index, sample] of examples.entries()) {
		const button = document.createElement('button');
		button.title = sample.name + (sample.library ? ' · ' + sample.library : '');
		const img = new Image();
		img.alt = sample.name;
		img.src = imageUrl(sample.xml);
		button.append(img);
		element('#samples').append(button);
		button.addEventListener('click', () => {
			load(sample.xml, sample.name, {title: sample.name, ...sample.options}, index);
		});
	}

	function changeStrategy(button: HTMLButtonElement) {
		const strategy = button.dataset.mode as NonNullable<Options['strategy']> | 'custom';
		if (strategy === (options.plan ? 'custom' : options.strategy)) {
			return;
		}

		if (options.strategy === 'cutout') {
			savedCutout = options.color;
		}

		if (strategy === 'custom') {
			options = {title: options.title, plan: custom!.plan};
			run();
			return;
		}

		options = {title: options.title, strategy};
		if (strategy === 'cutout' && meta) {
			const {colors, translucent} = meta;
			options.color = savedCutout ?? icon?.report.color ?? colors.find(key => translucent[key]);
		}

		if (strategy === 'gap' || strategy === 'mixed') {
			options.gap = icon?.report.gap ?? 0.5;
		}

		if (strategy === 'gap') {
			options.gapMode = icon?.report.gapMode ?? 'layered';
		}

		run();
	}

	for (const button of buttons('[data-mode]')) {
		button.addEventListener('click', () => {
			changeStrategy(button);
		});
	}

	gap.addEventListener('input', () => {
		element('#size output').textContent = gap.value;
	});
	gap.addEventListener('change', () => {
		options.gap = Number(gap.value);
		run();
	});

	placement.addEventListener('change', () => {
		options.gapMode = placement.value as NonNullable<Options['gapMode']>;
		run();
	});

	function changeTab(button: HTMLButtonElement) {
		if (tab === button.dataset.tab) {
			return;
		}

		tab = button.dataset.tab!;
		showOutput();
	}

	for (const button of buttons('[data-tab]')) {
		button.addEventListener('click', () => {
			changeTab(button);
		});
	}

	copy.addEventListener('click', () => {
		void copyText(code, 'Code');
	});

	function saveFile(filename: string, content: string, type = 'image/svg+xml') {
		const link = document.createElement('a');
		link.download = filename;
		link.href = URL.createObjectURL(new Blob([content], {type}));
		link.click();
		setTimeout(() => {
			URL.revokeObjectURL(link.href);
		}, 1500);
	}

	element('#save-source').addEventListener('click', () => {
		saveFile('icon.svg', xml);
	});
	element('#save-plan').addEventListener('click', () => {
		if (!options.plan) {
			return;
		}

		const plan = {...options.plan, title: options.title ?? options.plan.title};
		saveFile('plan.json', JSON.stringify(plan, null, 2) + '\n', 'application/json');
	});

	download.addEventListener('click', () => {
		if (!icon) {
			return;
		}

		const coloredSvg = coloredPreview();
		const filename = name.replaceAll(/[^\p{Letter}\p{Number}\-._]/gu, '-') + (coloredSvg ? '-colored.svg' : '-standard.svg');
		saveFile(filename, coloredSvg ?? icon.svg);
	});

	function edit(isEditing: boolean) {
		element('#editorTitle').textContent = isEditing ? 'Edit SVG' : 'Paste SVG';
		markup.value = isEditing ? xml : '';
		title.value = isEditing ? (options.title ?? name) : '';
		element('#editorError').textContent = '';
		editor.showModal();
		markup.focus();
	}

	element('#paste').addEventListener('click', () => {
		edit(false);
	});
	element('#edit').addEventListener('click', () => {
		edit(true);
	});
	element<HTMLFormElement>('#editorForm').addEventListener('submit', event => {
		event.preventDefault();
		const text = markup.value;
		if (!text.trim() || new Blob([text]).size > 2_000_000) {
			element('#editorError').textContent = 'Enter an SVG up to 2 MB.';
			return;
		}

		const label = title.value.trim();
		const isKeep = xml === text;
		load(text, isKeep ? name : label || 'Icon', {...(isKeep && options), title: label || undefined});
		editor.close();
	});

	async function read(input: File | undefined) {
		if (!input) {
			return;
		}

		if (!/\.svg$/iu.test(input.name) || input.size > 2_000_000) {
			toast('Choose an SVG file up to 2 MB.');
			return;
		}

		const current = ++sequence;
		try {
			const text = await input.text();
			if (current === sequence) {
				load(text, input.name);
			}
		} catch {
			toast('Could not read this file.');
		}
	}

	element('#import').addEventListener('click', () => {
		file.click();
	});
	file.addEventListener('change', () => {
		void read(file.files?.[0]);
		file.value = '';
	});

	globalThis.addEventListener('dragover', event => {
		event.preventDefault();
		if (event.dataTransfer?.types.includes('Files') === true && !root.querySelector('dialog[open]')) {
			element('#drop').hidden = false;
		}
	}, {signal: events.signal});
	globalThis.addEventListener('dragleave', event => {
		if (!event.relatedTarget) {
			element('#drop').hidden = true;
		}
	}, {signal: events.signal});
	globalThis.addEventListener('drop', event => {
		event.preventDefault();
		element('#drop').hidden = true;
		if (!root.querySelector('dialog[open]')) {
			void read(event.dataTransfer?.files[0]);
		}
	}, {signal: events.signal});
	globalThis.addEventListener('paste', event => {
		if (root.querySelector('dialog[open]')) {
			return;
		}

		const text = event.clipboardData?.getData('text/plain') ?? '';
		if (/<svg[\s>]/iu.test(text)) {
			load(text, 'Icon');
		}
	}, {signal: events.signal});

	function snippets() {
		const config = options.plan ? '{plan}' : JSON.stringify(options, null, 2);
		const planImport = options.plan ? 'import plan from \'./plan.json\' with {type: \'json\'};\n' : '';
		element('#plan-files').hidden = !options.plan;
		const isAreas = tab === 'areas';
		element('#api').textContent = `import {readFile} from 'node:fs/promises';
${planImport}import {convert${isAreas ? ', splitAreas' : ''}} from 'simple-icons-standard';

const source = await readFile('icon.svg', 'utf8');
const {svg, path} = convert(source, ${config});`;
		if (isAreas) {
			element('#api').textContent += `\nconst areas = splitAreas(path, 24, {order: '${order.value}'});`;
		}

		const quote = (value: string) => '\'' + value.replaceAll('\'', String.raw`'\''`) + '\'';
		const flags = Object.entries(options)
			.filter(([, value]) => value !== undefined)
			.flatMap(([key, value]) => {
				if (typeof value === 'object' && !Array.isArray(value)) {
					return ['--plan plan.json'];
				}

				const flag = '--' + (key === 'gapMode' ? 'gap-mode' : key);
				return (Array.isArray(value) ? value : [value]).map(item => flag + ' ' + quote(String(item)));
			});
		element('#cli').textContent = ['npx simple-icons-standard convert icon.svg', ...flags, '-o standard.svg'].join(
			' ',
		);
		element('#vite').textContent = `${planImport}import simpleIcons from 'simple-icons-standard/vite';

export default {
  plugins: [simpleIcons(${config.replaceAll('\n', '\n  ')})],
};

// In your app
import svg from './icon.svg?singlepath';`;
	}

	for (const dialog of root.querySelectorAll('dialog')) {
		const close = document.createElement('button');
		close.type = 'button';
		close.className = 'small close';
		close.setAttribute('aria-label', 'Close');
		close.append(createElement(X));
		const heading = dialog.querySelector(':scope > h1, :scope > h2');
		if (heading) {
			const bar = document.createElement('div');
			bar.className = 'dialog-heading';
			heading.before(bar);
			bar.append(heading, close);
		} else {
			dialog.append(close);
		}

		dialog.addEventListener('click', event => {
			if ((event.target as Element).closest('.close, [data-close]')) {
				dialog.close();
			}
		});
	}

	for (const button of buttons('[data-open]')) {
		button.addEventListener('click', () => {
			snippets();
			const dialog = element<HTMLDialogElement>('#' + button.dataset.open);
			dialog.showModal();
			dialog.scrollTop = 0;
		});
	}

	for (const button of buttons('[data-expand]')) {
		button.addEventListener('click', () => {
			const isInput = button.dataset.expand === 'source';
			const from = isInput ? source : result;
			if (from.hidden === true) {
				return;
			}

			const dialog = element<HTMLDialogElement>('#large');
			const image = element<HTMLImageElement>('#large img');
			dialog.classList.toggle('result', !isInput);
			image.classList.toggle('colored', from.classList.contains('colored'));
			image.src = from.src;
			dialog.showModal();
		});
	}

	const requested = new URL(location.href).searchParams.get('example');
	const selected = examples.findIndex(entry => entry.name.toLowerCase() === requested);
	buttons('#samples button')[Math.max(0, selected)].click();

	return () => {
		sequence++;
		events.abort();
		regions.cancel();
		clearTimeout(timer);
		worker?.terminate();
	};
}
