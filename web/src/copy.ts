let toastTimer: ReturnType<typeof setTimeout>;

export function toast(text: string) {
	const bar = document.querySelector<HTMLElement>('#toast')!;
	bar.textContent = text;
	bar.hidden = false;
	clearTimeout(toastTimer);
	toastTimer = setTimeout(() => {
		bar.hidden = true;
	}, 3400);
}

export async function copyText(content: HTMLElement, label: string) {
	try {
		await navigator.clipboard.writeText(content.textContent);
		toast(label + ' copied to clipboard');
	} catch {
		const range = document.createRange();
		range.selectNodeContents(content);
		globalThis.getSelection()?.removeAllRanges();
		globalThis.getSelection()?.addRange(range);
		toast(label + ' selected. Use your keyboard to copy.');
	}
}
