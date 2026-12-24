import type {Plan, PlanRegion} from '../../src/index.ts';
import {paintButton} from './paint.ts';
import type {RegionRequest, Reply} from './worker.ts';
import './regions.css';

type Meta = NonNullable<Reply['meta']>;
export type Custom = {plan: Plan; edited: Set<number>; gap: number};

function summary(region: PlanRegion) {
	if ('gap' in region) {
		const placement = region.gapMode === 'layered' ? 'Layered' : 'Centered';
		const label = region.strategy === 'mixed' ? 'Mixed' : placement + ' gap';
		return label + ' · ' + region.gap.toFixed(1);
	}

	return region.strategy === 'union' ? 'Union' : 'Cutout';
}

// The splitter orders normalized output paths independently of the source IDs.
// Undo the 24-unit fit and match bounds before enabling contour selection.
function drawMap(map: SVGSVGElement, regions: PlanRegion[], contours: string[]) {
	const boxes = regions.map(region => region.box);
	const left = Math.min(...boxes.map(box => box.x));
	const top = Math.min(...boxes.map(box => box.y));
	const width = Math.max(...boxes.map(box => box.x + box.w)) - left;
	const height = Math.max(...boxes.map(box => box.y + box.h)) - top;
	const size = Math.max(width, height);
	const scale = size / 24;
	const x = left + ((width - size) / 2);
	const y = top + ((height - size) / 2);
	const shapes = contours.map(d => {
		const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
		path.setAttribute('d', d);
		path.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + scale + ')');
		return path;
	});
	map.replaceChildren(...shapes);
	const paths = shapes.map(path => ({path, bounds: path.getBBox()}));

	const targets = boxes.map(box => {
		const index = paths.findIndex(({bounds}) => Math.max(
			Math.abs((bounds.x * scale) + x - box.x), Math.abs((bounds.y * scale) + y - box.y), Math.abs((bounds.width * scale) - box.w), Math.abs((bounds.height * scale) - box.h),
		) < 0.01 * scale);
		if (index !== -1) {
			return paths.splice(index, 1)[0].path;
		}

		const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
		rect.setAttribute('x', String(box.x));
		rect.setAttribute('y', String(box.y));
		rect.setAttribute('width', String(box.w));
		rect.setAttribute('height', String(box.h));
		return rect;
	});
	map.replaceChildren(...targets.toSorted((a, b) => Number(a.tagName === 'path') - Number(b.tagName === 'path')));
	return targets;
}

export function regionEditor(root: HTMLElement, send: (request: RegionRequest) => void, save: (custom: Custom | undefined, width: number) => void) {
	const dialog = root.querySelector<HTMLDialogElement>('#regions')!;
	const get = <T extends Element = HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
	const map = get<SVGSVGElement>('#region-map');
	const list = get('#region-list');
	const status = get('#region-status');
	const done = get<HTMLButtonElement>('#region-done');
	const reset = get<HTMLButtonElement>('#region-reset');
	const width = get<HTMLInputElement>('#region-width');
	const placement = get<HTMLSelectElement>('select');
	const modes = [...dialog.querySelectorAll<HTMLButtonElement>('[data-treatment]')];
	const previews = [...dialog.querySelectorAll<HTMLImageElement>(':scope .region-result img')];
	let request: RegionRequest;
	let meta: Meta;
	let saved: Custom | undefined;
	let recommended: Plan;
	let draft: Plan;
	let edited: Set<number>;
	let selected = 0;
	let rows: HTMLButtonElement[];
	let targets: SVGGraphicsElement[];
	let timer: ReturnType<typeof setTimeout>;
	let isPending = false;

	function highlight(id: number) {
		for (const [index, target] of targets.entries()) {
			target.classList.toggle('highlighted', index === id);
			rows[index].classList.toggle('highlighted', index === id);
		}
	}

	function update(region?: PlanRegion) {
		if (region) {
			edited.add(selected);
		} else {
			edited.delete(selected);
		}

		draft.regions[selected] = region ?? recommended.regions[selected];
		render();
		done.disabled = true;
		status.textContent = '';
		get('.region-result').ariaBusy = 'true';
		clearTimeout(timer);
		isPending = true;
		timer = setTimeout(() => {
			isPending = false;
			send({...request, draft});
		}, 70);
	}

	function drawPaints(region: Extract<PlanRegion, {strategy: 'cutout' | 'mixed'}>) {
		const {color, paints} = region;
		const maximum = paints.length - (region.strategy === 'mixed' ? 2 : 1);
		const group = get('.paints');
		const active = document.activeElement;
		const index = active ? [...group.children].indexOf(active) : -1;
		group.replaceChildren(...paints.map(key => {
			const button = paintButton(key, meta);
			const isChosen = color.includes(key);
			button.setAttribute('aria-pressed', String(isChosen));
			button.disabled = isChosen && color.length === 1;
			button.addEventListener('click', () => {
				const next = isChosen ? color.filter(paint => paint !== key) : [...color, key];
				update({...region, color: next.length > maximum ? [key] : next});
			});
			return button;
		}));
		group.querySelectorAll('button')[index]?.focus();
	}

	function render() {
		const current = draft.regions[selected];
		highlight(selected);
		for (const [id, row] of rows.entries()) {
			row.setAttribute('aria-pressed', String(id === selected));
			row.lastElementChild!.textContent = summary(draft.regions[id]);
			row.classList.toggle('edited', edited.has(id));
		}

		reset.disabled = edited.size === 0;
		get('#region-title').textContent = 'Region ' + (selected + 1);
		get('#region-auto').textContent = 'Auto · ' + summary(recommended.regions[selected]);
		const isSingle = current.paints.length < 2;
		for (const button of modes) {
			const key = button.dataset.treatment;
			button.hidden = key === 'mixed' && current.paints.length < 3;
			button.disabled = isSingle && (key === 'cutout' || key === 'gap');
			button.setAttribute('aria-pressed', String(key === (edited.has(selected) ? current.strategy : 'auto')));
		}

		get('#region-union').hidden = current.strategy !== 'union';
		get('#region-cut').hidden = !('color' in current);
		get('#region-hint').hidden = current.strategy !== 'mixed';
		get('#region-gap').hidden = !('gap' in current);
		if ('gap' in current) {
			width.value = String(current.gap);
			get('output').textContent = current.gap.toFixed(1);
			placement.value = current.gapMode;
		}

		if ('color' in current) {
			drawPaints(current);
		} else if (current.strategy === 'union') {
			get('#region-union').textContent = isSingle ? 'Cutout and Gap need at least two visible paints.' : 'Keep every paint in this region solid.';
		}
	}

	function layout(plan: Plan, contours: string[]) {
		recommended = plan;
		const initial = saved?.plan.regions ?? plan.regions;
		draft = {...plan, regions: [...initial]};
		edited = new Set(saved?.edited);
		selected = [...edited][0] ?? plan.regions.find(region => region.paints.length > 1)?.id ?? 0;
		get('#region-tools').hidden = false;
		targets = drawMap(map, plan.regions, contours);
		rows = targets.map((target, id) => {
			const row = document.createElement('button');
			const label = 'Region ' + (id + 1);
			row.append(label, document.createElement('span'));
			target.setAttribute('aria-label', 'Select region ' + (id + 1));
			function choose() {
				selected = id;
				render();
				row.scrollIntoView({block: 'nearest'});
			}

			function restore() {
				highlight(selected);
			}

			row.addEventListener('focus', () => {
				highlight(id);
			});
			row.addEventListener('blur', restore);
			for (const item of [row, target]) {
				item.addEventListener('pointerenter', () => {
					highlight(id);
				});
				item.addEventListener('pointerleave', restore);
				item.addEventListener('click', choose);
			}

			return row;
		});
		list.replaceChildren(...rows);
		render();
		rows[selected].scrollIntoView({block: 'nearest'});
	}

	function changeMode(strategy: string) {
		const current = draft.regions[selected];
		const {id, paints, box} = current;
		const base = {id, paints, box};
		if (strategy === 'auto') {
			update();
		} else if (strategy === 'union') {
			update({...base, strategy});
		} else {
			const choices = [current, recommended.regions[id]];
			const color = choices.find(region => 'color' in region)?.color ?? [paints[0]];
			const spacing = choices.find(region => 'gap' in region);
			const gap = spacing?.gap ?? request.gap;
			const gapMode = spacing?.gapMode ?? 'layered';
			if (strategy === 'cutout') {
				update({...base, strategy, color});
			} else if (strategy === 'mixed') {
				update({
					...base, strategy, gap, gapMode, color: color.slice(0, paints.length - 2),
				});
			} else {
				update({
					...base, strategy: 'gap', gapMode, gap,
				});
			}
		}
	}

	for (const button of modes) {
		button.addEventListener('click', () => {
			changeMode(button.dataset.treatment!);
		});
	}

	function changeGap() {
		const region = draft.regions[selected];
		if ('gap' in region) {
			update({...region, gap: width.valueAsNumber, gapMode: placement.value === 'centered' ? 'centered' : 'layered'});
		}
	}

	width.addEventListener('input', changeGap);
	placement.addEventListener('change', changeGap);
	reset.addEventListener('click', () => {
		edited.clear();
		draft.regions = [...recommended.regions];
		update();
	});
	done.addEventListener('click', () => {
		dialog.close();
		save(edited.size > 0 ? {plan: draft, edited, gap: request.gap} : undefined, request.gap);
	});
	function cancel() {
		clearTimeout(timer);
	}

	dialog.addEventListener('close', cancel);

	return {
		cancel,
		open(settings: RegionRequest, data: Meta, custom?: Custom) {
			request = settings;
			meta = data;
			saved = custom;
			isPending = false;
			get<HTMLImageElement>('.original img').src = 'data:image/svg+xml,' + encodeURIComponent(meta.source);
			map.setAttribute('viewBox', meta.viewBox);
			map.replaceChildren();
			reset.disabled = true;
			done.disabled = true;
			get('#region-tools').hidden = true;
			status.textContent = 'Analyzing regions…';
			get('.region-result').ariaBusy = 'true';
			for (const image of previews) {
				image.hidden = true;
			}

			dialog.showModal();
			send(request);
		},
		receive(reply: Reply) {
			if (!dialog.open || isPending) {
				return;
			}

			if (reply.plan) {
				layout(reply.plan, reply.contours ?? []);
				if (saved) {
					send({...request, draft});
					return;
				}
			}

			status.textContent = reply.error ?? '';
			get('.region-result').ariaBusy = 'false';
			done.disabled = !reply.preview;
			for (const image of previews) {
				image.hidden = !reply.preview;
				if (reply.preview) {
					image.src = 'data:image/svg+xml,' + encodeURIComponent(reply.preview);
				}
			}
		},
	};
}
