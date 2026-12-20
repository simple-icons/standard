import {getIconData} from '@iconify/utils/lib/icon-set/get-icon';
import {iconToSVG} from '@iconify/utils/lib/svg/build';
import {iconToHTML} from '@iconify/utils/lib/svg/html';
import {iconGrid} from './icon-grid.ts';
import './iconify.css';

type Collection = {
	name: string;
	total: number;
	samples?: string[];
	author?: {name: string};
	license?: {title: string; url?: string};
};
type Index = {
	uncategorized?: string[];
	categories?: Record<string, string[]>;
	aliases?: Record<string, string>;
	hidden?: string[];
};
type IconSet = Parameters<typeof getIconData>[0];
const api = 'https://api.iconify.design/';
const batchSize = 24;
const maxCachedBatches = 12;
const searchLimit = 120;
const validPrefix = /^[0-9a-z]+(?:-[0-9a-z]+)*$/u;
const validId = /^[0-9a-z]+(?:-[0-9a-z]+)*:[0-9a-z]+(?:-[0-9a-z]+)*$/u;

async function json<T>(url: string, signal: AbortSignal): Promise<T> {
	const response = await fetch(url, {
		signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
		referrerPolicy: 'no-referrer',
	});
	if (!response.ok) {
		throw new Error('Icon request failed');
	}

	return response.json() as Promise<T>;
}

async function collection(prefix: string, signal: AbortSignal) {
	let data: IconSet | undefined;
	let names: string[];
	try {
		const index = await json<Index>(api + 'collection?prefix=' + prefix, signal);
		const hidden = new Set(index.hidden);
		names = [
			...(index.uncategorized ?? []),
			...Object.values(index.categories ?? {}).flat(),
			...Object.keys(index.aliases ?? {}),
		].filter(name => !hidden.has(name));
		if (names.length === 0) {
			throw new Error('Empty index');
		}
	} catch {
		// A rate-limited index should not prevent browsing. Keep only the active set in memory.
		signal.throwIfAborted();
		data = await json<IconSet>(
			'https://cdn.jsdelivr.net/npm/@iconify-json/' + prefix + '/icons.json',
			signal,
		);
		names = [...Object.keys(data.icons), ...Object.keys(data.aliases ?? {})];
	}

	return {
		prefix,
		data,
		ids: [...new Set(names)]
			.toSorted()
			.map(name => prefix + ':' + name)
			.filter(id => validId.test(id)),
	};
}

function credit(id: string, info?: Collection) {
	const row = document.createDocumentFragment();
	function link(text: string, url: string) {
		const a = document.createElement('a');
		a.textContent = text;
		a.href = url;
		a.target = '_blank';
		a.rel = 'noreferrer';
		return a;
	}

	row.replaceChildren(link(id, 'https://icon-sets.iconify.design/' + id.replace(':', '/') + '/'));
	if (info?.author) {
		row.append(' · ' + info.author.name);
	}

	const license = info?.license;
	if (license) {
		row.append(' · ', license.url?.startsWith('https://') === true ? link(license.title, license.url) : license.title);
	}

	return row;
}

export function iconPicker(root: HTMLElement, select: (svg: string, id: string, credit: DocumentFragment) => void) {
	const picker = root.querySelector<HTMLDialogElement>('#picker')!;
	const filter = picker.querySelector<HTMLInputElement>('#filter')!;
	const query = picker.querySelector<HTMLInputElement>('#query')!;
	const sets = picker.querySelector<HTMLElement>('#sets')!;
	const all = picker.querySelector<HTMLButtonElement>('#all-sets')!;
	const choose = picker.querySelector<HTMLButtonElement>('#choose-set')!;
	const grid = picker.querySelector<HTMLElement>('#icon-grid')!;
	const matches = picker.querySelector<HTMLElement>('#matches')!;
	const batches = new Map<string, Promise<IconSet>>();
	let catalog: Record<string, Collection> | undefined;
	let active: Awaited<ReturnType<typeof collection>> | undefined;
	let prefix = '';
	let ids: string[] = [];
	let controller: AbortController | undefined;
	let timer: ReturnType<typeof setTimeout>;
	let isEnter = false;

	function scope(value: string) {
		prefix = value;
		choose.setAttribute('aria-expanded', 'false');
		choose.querySelector('span')!.textContent = catalog?.[value]?.name ?? 'All collections';
		if (query.value.includes(':')) {
			query.value = '';
		}

		filter.value = '';
		list();
		query.focus();
		search();
	}

	function list() {
		const term = filter.value.trim().toLowerCase();
		all.setAttribute('aria-pressed', String(!prefix));
		sets.replaceChildren();
		for (const [key, info] of Object.entries(catalog ?? {})) {
			if (!(key + ' ' + info.name).toLowerCase().includes(term)) {
				continue;
			}

			const button = document.createElement('button');
			button.title = key;
			button.setAttribute('aria-pressed', String(key === prefix));
			const count = document.createElement('small');
			count.textContent = info.total.toLocaleString();
			button.append(info.name, count);
			button.addEventListener('click', () => {
				scope(key);
			});
			sets.append(button);
		}

		if (!sets.childElementCount && catalog) {
			sets.textContent = 'No matching collections';
		}

		sets.scrollTop = 0;
		if (!term) {
			sets.querySelector('[aria-pressed="true"]')?.scrollIntoView({block: 'nearest'});
		}
	}

	function retry(message: string) {
		const button = document.createElement('button');
		button.className = 'button';
		button.textContent = 'Retry';
		button.addEventListener('click', () => {
			search();
		});
		matches.textContent = message;
		grid.replaceChildren(button);
	}

	function tile(id: string, data: IconSet) {
		const [key, name] = id.split(':', 2);
		const icon = getIconData(data, name);
		if (!icon) {
			return;
		}

		const {body, attributes} = iconToSVG(icon);
		const svg = iconToHTML(body, attributes);
		const button = document.createElement('button');
		button.title = id;
		button.setAttribute('aria-label', id);
		const image = new Image();
		image.alt = '';
		image.src = 'data:image/svg+xml,' + encodeURIComponent(svg);
		const label = document.createElement('span');
		label.textContent = name;
		button.append(image, label);
		if (!prefix || query.value.includes(':')) {
			const source = document.createElement('small');
			source.textContent = key;
			button.append(source);
		}

		button.addEventListener('click', () => {
			picker.close();
			select(svg, id, credit(id, catalog?.[key]));
		});

		return button;
	}

	async function icons(index: number, signal: AbortSignal) {
		const [key] = ids[index].split(':', 1);
		if (active?.prefix === key && active.data) {
			return active.data;
		}

		// Align requests to fixed batches so overlapping rows share the same in-flight request.
		const start = Math.floor(index / batchSize) * batchSize;
		const batch = key + ':' + start;
		let request = batches.get(batch);
		if (!request) {
			const names = ids.slice(start, start + batchSize)
				.filter(id => id.startsWith(key + ':'))
				.map(id => id.slice(key.length + 1))
				.toSorted();
			request = json<IconSet>(api + key + '.json?icons=' + names.join(','), signal);
			if (prefix && batches.size >= maxCachedBatches) {
				batches.delete(batches.keys().next().value!);
			}

			batches.set(batch, request);
			void request.catch(() => {
				if (batches.get(batch) === request) {
					batches.delete(batch);
				}
			});
		}

		return request;
	}

	async function preview(index: number, slot: HTMLElement, signal: AbortSignal) {
		const id = ids[index];
		try {
			const data = await icons(index, signal);
			if (signal.aborted || !slot.isConnected) {
				return;
			}

			const button = tile(id, data);
			if (button) {
				slot.replaceWith(button);
				if (isEnter) {
					button.click();
				}
			} else {
				slot.className = '';
				if (ids.length === 1) {
					matches.textContent = 'No icons found. Check the icon ID.';
				}
			}
		} catch {
			if (signal.aborted || !slot.isConnected || matches.querySelector('button')) {
				return;
			}

			const button = document.createElement('button');
			button.textContent = 'Retry';
			button.addEventListener('click', () => {
				showResults(startRequest());
			});
			matches.replaceChildren('Some icons could not load. ', button);
		}
	}

	function showResults(signal: AbortSignal) {
		if (ids.length === 0) {
			matches.textContent = 'No icons found. Try another name.';
			return;
		}

		if (!prefix && !query.value.trim()) {
			matches.textContent = 'Featured icons · ' + Object.keys(catalog!).length + ' collections';
		} else if (!prefix && ids.length === searchLimit) {
			matches.textContent = 'Top ' + searchLimit + ' matches';
		} else {
			matches.textContent = ids.length.toLocaleString() + (ids.length === 1 ? ' icon' : ' icons');
		}

		iconGrid(grid, ids.length, signal, (index, slot) => {
			void preview(index, slot, signal);
		});
	}

	async function results(signal: AbortSignal) {
		const term = query.value.trim().toLowerCase();
		if (/[<>]/u.test(term)) {
			return [];
		}

		if (term.includes(':')) {
			return validId.test(term) ? [term] : [];
		}

		if (prefix) {
			if (active?.prefix !== prefix) {
				const set = await collection(prefix, signal);
				signal.throwIfAborted();
				active = set;
			}

			return active.ids.filter(id => id.slice(prefix.length + 1).includes(term.replaceAll(' ', '-')));
		}

		if (term) {
			const found = await json<{icons: string[]}>(
				api + 'search?query=' + encodeURIComponent(term) + '&limit=' + searchLimit,
				signal,
			);
			return found.icons.filter(id => validId.test(id));
		}

		return ['lucide', 'tabler', 'logos', 'twemoji']
			.flatMap(key => (catalog?.[key]?.samples ?? []).map(name => key + ':' + name))
			.filter(id => validId.test(id));
	}

	function startRequest() {
		clearTimeout(timer);
		controller?.abort();
		controller = new AbortController();
		return controller.signal;
	}

	function search(delay = 0) {
		const signal = startRequest();
		ids = [];
		batches.clear();
		isEnter = false;
		grid.scrollTop = 0;
		grid.replaceChildren();
		matches.textContent = 'Loading icons…';
		timer = setTimeout(() => {
			void updateResults(signal);
		}, delay);
	}

	async function updateResults(signal: AbortSignal) {
		try {
			if (!catalog) {
				const data = await json<Record<string, Collection>>(api + 'collections', signal);
				if (signal.aborted) {
					return;
				}

				catalog = Object.fromEntries(Object.entries(data).filter(([key]) => validPrefix.test(key)));
				list();
			}

			const found = await results(signal);
			if (signal.aborted) {
				return;
			}

			ids = found;
			showResults(signal);
		} catch {
			if (!signal.aborted) {
				retry('Could not reach Iconify.');
			}
		}
	}

	function open() {
		picker.showModal();
		query.select();
		if (ids.length > 0) {
			showResults(startRequest());
		} else {
			search();
		}
	}

	function cancel() {
		isEnter = false;
		clearTimeout(timer);
		controller?.abort();
		choose.setAttribute('aria-expanded', 'false');
	}

	picker.addEventListener('close', cancel);
	choose.addEventListener('click', () => {
		const isOpen = choose.getAttribute('aria-expanded') !== 'true';
		choose.setAttribute('aria-expanded', String(isOpen));
		if (isOpen) {
			filter.focus();
		}
	});

	filter.addEventListener('input', list);
	all.addEventListener('click', () => {
		scope('');
	});
	query.addEventListener('input', () => {
		search(260);
	});
	query.addEventListener('keydown', event => {
		if (!(event.key === 'Enter' && validId.test(query.value.trim().toLowerCase()))) {
			return;
		}

		isEnter = true;
		grid.querySelector<HTMLButtonElement>('button:not(.button)')?.click();
	});

	return {open, cancel};
}
