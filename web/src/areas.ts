// The colored SVG is a separate export. Keep the canonical path untouched.
const palette = ['#ff6745', '#ffb330', '#69cf98', '#4fb7ff', '#a78bfa', '#fa6ba4'];

export function areaEditor(
	paths: string[],
	svg: string,
	container: HTMLElement,
	update: (value?: string) => void,
) {
	const controls = document.createElement('div');
	controls.className = 'area-controls';
	const heading = document.createElement('span');
	heading.textContent = paths.length === 1 ? '1 area' : paths.length + ' areas';
	const toggle = document.createElement('button');
	const list = document.createElement('div');
	list.className = 'swatches';
	controls.append(heading, toggle);
	container.replaceChildren(controls, list);

	const colors = paths.map((_, i) => palette[i % palette.length]);
	let isColored = false;
	function refresh() {
		const content = paths.map((path, i) => `<path fill="${colors[i]}" d="${path}"/>`).join('');
		update(isColored ? svg.replace(/<path d="[^"]+"\/>/u, () => content) : undefined);
	}

	function draw() {
		toggle.textContent = isColored ? 'Back to path data' : 'Color areas';
		toggle.setAttribute('aria-pressed', String(isColored));
		list.replaceChildren();
		const isShowColors = isColored;
		for (const [index, path] of paths.entries()) {
			const chip = document.createElement('label');
			chip.className = 'swatch';
			const img = new Image();
			img.alt = '';
			function paint() {
				const fill = isShowColors ? colors[index] : '#242529';
				const body = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${fill}" d="${path}"/></svg>`;
				img.src = 'data:image/svg+xml,' + encodeURIComponent(body);
				chip.style.borderBottomColor = fill;
			}

			paint();
			chip.append(img);
			if (isColored) {
				const input = document.createElement('input');
				input.type = 'color';
				input.value = colors[index];
				chip.title = 'Color area ' + (index + 1);
				input.setAttribute('aria-label', chip.title);
				input.addEventListener('input', () => {
					colors[index] = input.value;
					paint();
					refresh();
				});

				chip.append(input);
			}

			list.append(chip);
		}
	}

	toggle.addEventListener('click', () => {
		isColored = !isColored;
		draw();
		refresh();
	});

	draw();
}
