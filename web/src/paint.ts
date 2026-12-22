import {Check, createElement} from 'lucide';
import type {Reply} from './worker.ts';

export function paintButton(key: string, data: NonNullable<Reply['meta']>) {
	const layer = data.translucent[key];
	const base = layer?.paint ?? key;
	const gradient = data.gradients[base];
	const paintName = gradient
		? (gradient.name === 'radialGradient' ? 'Radial' : 'Linear') + ' gradient · ' + base
		: base;
	const label = layer ? paintName + ' · ' + Number((100 * layer.opacity).toPrecision(5)) + '%' : paintName;
	const button = document.createElement('button');
	button.dataset.paint = key;
	button.title = label;
	button.setAttribute('aria-label', 'Cut out ' + label);
	const chip = document.createElement('span');
	// Use only normalized solid colors or resolved stops, never an SVG paint URL.
	if (gradient) {
		const stops = gradient.stops.map(({color, offset}) => color + ' ' + (offset * 100) + '%');
		chip.style.background =
			stops.length === 1
				? gradient.stops[0].color
				: (gradient.name === 'radialGradient' ? 'radial-gradient(' : 'linear-gradient(90deg, ')
					+ stops.join(', ')
					+ ')';
	} else {
		chip.style.backgroundColor = base;
	}

	if (layer) {
		chip.style.opacity = String(layer.opacity);
	}

	const check = createElement(Check);
	check.setAttribute('aria-hidden', 'true');
	button.append(chip, check);
	return button;
}
