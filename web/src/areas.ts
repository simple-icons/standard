// The colored SVG is a separate export. Keep the canonical path untouched.
const palette = ['#ff6745', '#ffb330', '#69cf98', '#4fb7ff', '#a78bfa', '#fa6ba4'];

export function areaEditor(root: HTMLElement, update: () => void) {
	const toggle = root.querySelector<HTMLButtonElement>(':scope .area-controls button')!;
	const list = root.querySelector('.swatches')!;
	const highlight = root.querySelector<SVGPathElement>('#area-highlight')!;
	const number = root.querySelector('#area-number')!;
	// Sorting changes indices, but each island keeps the same path data.
	const colors = new Map<string, string>();
	let paths: string[] | undefined;
	let isColored = false;

	// Only the preview overlay changes. The result image and exports stay intact.
	function clearHighlight() {
		list.querySelector('.active')?.classList.remove('active');
		highlight.removeAttribute('d');
		highlight.removeAttribute('fill');
		number.textContent = '';
	}

	function showHighlight(chip: HTMLElement, path: string, label: string) {
		clearHighlight();
		chip.classList.add('active');
		highlight.setAttribute('d', path);
		if (isColored) {
			highlight.setAttribute('fill', colors.get(path)!);
		}

		number.textContent = label;
	}

	function draw(ordered: string[]) {
		clearHighlight();
		toggle.textContent = isColored ? 'Show paths' : 'Color areas';
		toggle.setAttribute('aria-pressed', String(isColored));
		list.replaceChildren();
		for (const [index, path] of ordered.entries()) {
			if (!colors.has(path)) {
				colors.set(path, palette[index % palette.length]);
			}

			const chip = document.createElement(isColored ? 'label' : 'span');
			chip.className = 'swatch';
			const label = 'Area ' + (index + 1);
			chip.textContent = String(index + 1);
			const img = new Image();
			img.alt = '';
			function select() {
				showHighlight(chip, path, label);
			}

			chip.addEventListener('pointerenter', select);
			chip.addEventListener('pointerleave', clearHighlight);
			chip.addEventListener('focusin', select);
			chip.addEventListener('focusout', clearHighlight);

			function paint(fill: string) {
				const body = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${fill}" d="${path}"/></svg>`;
				img.src = 'data:image/svg+xml,' + encodeURIComponent(body);
				chip.style.borderBottomColor = fill;
			}

			const color = colors.get(path)!;
			paint(isColored ? color : '#242529');
			chip.append(img);
			if (isColored) {
				const input = document.createElement('input');
				input.type = 'color';
				input.value = color;
				input.setAttribute('aria-label', 'Color area ' + (index + 1));
				input.addEventListener('input', () => {
					colors.set(path, input.value);
					paint(input.value);
					if (chip.classList.contains('active')) {
						highlight.setAttribute('fill', input.value);
					}

					update();
				});

				chip.append(input);
			} else {
				chip.tabIndex = 0;
				chip.setAttribute('role', 'img');
				chip.setAttribute('aria-label', label);
			}

			list.append(chip);
		}
	}

	toggle.addEventListener('click', () => {
		if (!paths) {
			return;
		}

		isColored = !isColored;
		draw(paths);
		update();
	});

	return {
		clearHighlight,
		get paths() {
			return paths;
		},
		setPaths(ordered: string[] | undefined) {
			paths = ordered;
			if (!paths) {
				clearHighlight();
				isColored = false;
				colors.clear();
				list.replaceChildren();
				return;
			}

			draw(paths);
		},
		preview(svg: string) {
			if (!isColored || !paths) {
				return;
			}

			const content = paths.map(path => `<path fill="${colors.get(path)}" d="${path}"/>`).join('');
			return svg.replace(/<path d="[^"]+"\/>/u, () => content);
		},
	};
}
