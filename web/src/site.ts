import {
	ArrowRight,
	ArrowUpRight,
	Bot,
	Braces,
	ChevronLeft,
	ChevronRight,
	CircleCheck,
	Contrast,
	Copy,
	Grid2X2,
	Scan,
	SlidersHorizontal,
	Terminal,
	Type,
	VectorSquare,
	Zap,
	createElement,
	createIcons,
} from 'lucide';
import {copyText} from './copy.ts';
import {mountOverview} from './overview.ts';
import type {Page} from './pages.ts';

function addCopyButton(button: HTMLButtonElement, content: HTMLElement) {
	button.addEventListener('click', () => {
		void copyText(content, content.id === 'skill-prompt' ? 'Prompt' : 'Code');
	});
}

export function mount(root: HTMLElement, page: Page) {
	createIcons({
		root,
		nameAttr: 'data-symbol',
		/* eslint-disable @typescript-eslint/naming-convention -- Lucide uses PascalCase icon names. */
		icons: {
			ArrowRight, ArrowUpRight, Bot, Braces, ChevronLeft, ChevronRight, CircleCheck, Contrast, Copy, Grid2X2,
			Scan, SlidersHorizontal, Terminal, Type, VectorSquare, Zap,
		},
		/* eslint-enable @typescript-eslint/naming-convention */
		attrs: {'aria-hidden': 'true'},
	});

	for (const button of root.querySelectorAll<HTMLButtonElement>('[data-copy]')) {
		addCopyButton(button, root.querySelector<HTMLElement>('#' + button.dataset.copy)!);
	}

	for (const pre of root.querySelectorAll<HTMLPreElement>(':scope .docs article > pre')) {
		const snippet = document.createElement('div');
		snippet.className = 'snippet';
		const button = document.createElement('button');
		button.type = 'button';
		button.className = 'small';
		button.setAttribute('aria-label', 'Copy code');
		button.append(createElement(Copy));
		addCopyButton(button, pre);
		pre.before(snippet);
		snippet.append(pre, button);
	}

	if (page.route === '/') {
		return mountOverview(root);
	}

	if (page.route === '/playground/') {
		let dispose: (() => void) | undefined;
		void import('./main.ts').then(({mountPlayground}) => {
			if (root.isConnected) {
				dispose = mountPlayground(root);
			}
		});
		return () => dispose?.();
	}

	return undefined;
}
