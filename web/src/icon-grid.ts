import {
	elementScroll,
	observeElementOffset,
	observeElementRect,
	Virtualizer,
} from '@tanstack/virtual-core';

export function iconGrid(grid: HTMLElement, count: number, signal: AbortSignal, preview: (index: number, slot: HTMLElement) => void) {
	const rows = document.createElement('div');
	rows.className = 'icon-rows';
	let columns = 0;
	let stride = 0;
	let unmount: () => void;

	function render(virtualizer: Virtualizer<HTMLElement, HTMLElement>) {
		const items = virtualizer.getVirtualItems();
		const visible = new Set(items.map(item => item.index));
		rows.style.height = virtualizer.getTotalSize() + 'px';
		// Keep overlapping rows mounted so scrolling preserves focus and pending previews.
		for (const row of rows.querySelectorAll<HTMLElement>('.icon-row')) {
			if (!visible.has(Number(row.dataset.index))) {
				row.remove();
			}
		}

		for (const [position, item] of items.entries()) {
			const current = rows.children.item(position);
			if (current instanceof HTMLElement && current.dataset.index === String(item.index)) {
				continue;
			}

			const row = document.createElement('div');
			row.className = 'icon-row';
			row.dataset.index = String(item.index);
			row.style.top = item.start + 'px';
			if (current) {
				current.before(row);
			} else {
				rows.append(row);
			}

			const start = item.index * columns;
			for (let index = start; index < Math.min(start + columns, count); index++) {
				const slot = document.createElement('div');
				slot.className = 'loading';
				row.append(slot);
				preview(index, slot);
			}
		}
	}

	function layout() {
		const style = getComputedStyle(grid);
		const nextColumns = Number(style.getPropertyValue('--columns'));
		const height = Number(style.getPropertyValue('--row-height').replace('px', ''));
		const gap = Number(style.getPropertyValue('--grid-gap').replace('px', ''));
		if (nextColumns === columns && height + gap === stride) {
			return;
		}

		// Keep the first visible icon in view when the number of columns changes.
		const first = stride ? Math.floor(grid.scrollTop / stride) * columns : 0;
		const initialOffset = stride ? Math.floor(first / nextColumns) * (height + gap) : grid.scrollTop;
		columns = nextColumns;
		stride = height + gap;
		unmount?.();
		rows.replaceChildren();
		grid.replaceChildren(rows);
		const virtualizer = new Virtualizer<HTMLElement, HTMLElement>({
			count: Math.ceil(count / columns),
			getScrollElement: () => grid,
			estimateSize: () => height,
			gap,
			initialOffset,
			overscan: 2,
			observeElementRect,
			observeElementOffset,
			scrollToFn: elementScroll,
			onChange: render,
		});
		unmount = virtualizer._didMount();
		virtualizer._willUpdate();
	}

	layout();
	globalThis.addEventListener('resize', layout, {signal});
	signal.addEventListener('abort', () => {
		unmount();
	}, {once: true});
}
