// Both sides follow the same curve, with opposite translations on the SVGs.
function sweep(element: Element, direction: number) {
	const translate = (percent: number) => 'translateX(' + (direction * percent) + '%)';
	return element.animate([
		{transform: translate(50), offset: 0, easing: 'ease-out'},
		{transform: translate(85), offset: 0.25, easing: 'ease-in-out'},
		{transform: translate(15), offset: 0.75, easing: 'ease-in'},
		{transform: translate(50), offset: 1},
	], {delay: 1000, duration: 8000, iterations: Infinity});
}

export function mountOverview(root: HTMLElement) {
	const track = root.querySelector<HTMLElement>('.track')!;
	const drawing = root.querySelector<HTMLElement>('.drawing')!;
	const slider = root.querySelector<HTMLInputElement>('#compare')!;
	const caption = root.querySelector('#caption')!;
	const playground = root.querySelector<HTMLAnchorElement>('#try')!;
	const choices = root.querySelectorAll<HTMLButtonElement>(':scope .choices button');
	const artwork = root.querySelectorAll<HTMLElement>('.pair');
	const reducedMotion = globalThis.matchMedia('(prefers-reduced-motion: reduce)');
	let animations: Animation[] = [];
	let isVisible = false;
	let isHovering = globalThis.matchMedia('(hover: hover)').matches && drawing.matches(':hover');

	function setValue(position: number) {
		const value = Math.round(position);
		slider.valueAsNumber = value;
		slider.setAttribute('aria-valuetext', value + '% original, ' + (100 - value) + '% standard');
	}

	function stop() {
		for (const animation of animations) {
			animation.cancel();
		}

		animations = [];
	}

	function updatePlayback() {
		if (animations.length === 0) {
			return;
		}

		const isPaused = reducedMotion.matches || isHovering || !isVisible || document.hidden || slider.matches(':focus');
		for (const animation of animations) {
			if (isPaused) {
				animation.pause();
			} else {
				animation.play();
			}
		}

		// Synchronize the keyboard control only at handoff. Autoplay runs on the compositor.
		if (!isPaused) {
			return;
		}

		const bounds = slider.getBoundingClientRect();
		if (bounds.width) {
			setValue(100 * (track.getBoundingClientRect().left - bounds.left) / bounds.width);
		}
	}

	function restart() {
		stop();
		track.style.removeProperty('--split');
		setValue(50);
		const icons = track.querySelectorAll(':scope .pair:not([hidden]) svg');
		animations = [sweep(track, 1), ...Array.from(icons, icon => sweep(icon, -1))];
		updatePlayback();
	}

	slider.addEventListener('input', () => {
		stop();
		track.style.setProperty('--split', slider.value + '%');
		setValue(slider.valueAsNumber);
	});
	slider.addEventListener('focus', updatePlayback);
	slider.addEventListener('blur', updatePlayback);
	drawing.addEventListener('pointerenter', event => {
		isHovering = event.pointerType === 'mouse';
		updatePlayback();
	});
	drawing.addEventListener('pointerleave', () => {
		isHovering = false;
		updatePlayback();
	});

	for (const [index, button] of choices.entries()) {
		button.addEventListener('click', () => {
			for (const [position, item] of choices.entries()) {
				item.setAttribute('aria-pressed', String(index === position));
				artwork[position].hidden = index !== position;
			}

			caption.textContent = button.dataset.caption!;
			playground.href = '/playground/?example=' + button.dataset.example;
			restart();
		});
	}

	const observer = new IntersectionObserver(([entry]) => {
		isVisible = entry.isIntersecting;
		updatePlayback();
	});
	observer.observe(drawing);
	document.addEventListener('visibilitychange', updatePlayback);
	reducedMotion.addEventListener('change', updatePlayback);
	restart();

	return () => {
		observer.disconnect();
		document.removeEventListener('visibilitychange', updatePlayback);
		reducedMotion.removeEventListener('change', updatePlayback);
		stop();
	};
}
