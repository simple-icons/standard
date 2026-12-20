import {useLayoutEffect} from 'react';
import {hydrateRoot} from 'react-dom/client';
import {
	BrowserRouter,
	NavigationType,
	useLocation,
	useNavigationType,
} from 'react-router';
import type {siteContent} from '../build/content.ts';
import {App} from './app.tsx';
import {metadata, pages} from './pages.ts';
import {mount} from './site.ts';
import './style.css';
import './site.css';

declare const siteContentData: ReturnType<typeof siteContent>;

function Site() {
	const {pathname, hash, key} = useLocation();
	const action = useNavigationType();
	useLayoutEffect(() => {
		const page = pages.find(item => item.route === pathname);
		if (!page) {
			return;
		}

		const {section, title, url, image, imageAlt, description, schema} = metadata(page);
		document.body.className = section;
		document.title = title;
		document.querySelector('link[rel="canonical"]')!.setAttribute('href', url);
		document.querySelector('script[type="application/ld+json"]')!.textContent = schema;
		document.querySelector('meta[name="description"]')!.setAttribute('content', description);
		document.querySelector('meta[property="og:url"]')!.setAttribute('content', url);
		for (const [name, value] of Object.entries({
			title, description, image, 'image:alt': imageAlt,
		})) {
			document.querySelector('meta[property="og:' + name + '"]')!.setAttribute('content', value);
			document.querySelector('meta[name="twitter:' + name + '"]')!.setAttribute('content', value);
		}

		if (hash) {
			document.querySelector('#' + CSS.escape(hash.slice(1)))?.scrollIntoView();
		} else if (action !== NavigationType.Pop) {
			globalThis.scrollTo(0, 0);
		}
	}, [pathname, hash, key, action]);

	return <App content={siteContentData} mount={mount}/>;
}

hydrateRoot(document.querySelector('#root')!, <BrowserRouter><Site/></BrowserRouter>);
