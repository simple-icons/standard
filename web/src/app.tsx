import {
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type MouseEvent,
} from 'react';
import {
	Link,
	NavLink,
	Route,
	Routes,
	useLocation,
	useNavigate,
} from 'react-router';
import {
	ArrowUpRight,
	LockKeyhole,
	Moon,
	Sun,
} from 'lucide-react';
import type {siteContent} from '../build/content.ts';
import {pages, type Page} from './pages.ts';

type Content = ReturnType<typeof siteContent>;
type Mount = (root: HTMLElement, page: Page) => (() => void) | undefined;

function ThemeButton() {
	const [night, setNight] = useState(false);
	useLayoutEffect(() => {
		setNight(document.documentElement.classList.contains('night'));
	}, []);

	function toggle() {
		document.documentElement.classList.toggle('night', !night);
		localStorage.setItem('theme', night ? 'light' : 'dark');
		setNight(!night);
	}

	return (
		<button id='theme' type='button' className='small' aria-label='Toggle dark theme' title='Toggle dark theme' aria-pressed={night} onClick={toggle}>
			{night ? <Sun/> : <Moon/>}
		</button>
	);
}

function PageBody({html, page, mount}: {html: string; page: Page; mount: Mount | undefined}) {
	const root = useRef<HTMLDivElement>(null);
	const navigate = useNavigate();
	const markup = useMemo(() => ({__html: html}), [html]);
	useLayoutEffect(() => mount?.(root.current!, page), [mount, page, html]);

	// The articles and examples contain ordinary links, including links generated from Markdown.
	function follow(event: MouseEvent<HTMLElement>) {
		if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}

		const link = (event.target as Element).closest<HTMLAnchorElement>('a[href]');
		if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin || pages.every(item => item.route !== link.pathname)) {
			return;
		}

		event.preventDefault();
		void navigate(link.pathname + link.search + link.hash);
	}

	return <div ref={root} className='page' onClick={follow} dangerouslySetInnerHTML={markup}/>;
}

export function App({content, mount}: {content: Content; mount?: Mount}) {
	const {pathname, search} = useLocation();
	return (
		<>
			<header>
				<div className='wrap bar'>
					<Link className='brand' to='/'>
						<img alt='' height='32' src={content.mark} width='32'/>
						Simple Icons Standard
					</Link>
					<nav aria-label='Main'>
						{pages.map(({route, label}) => <NavLink key={route} end to={route}>{label}</NavLink>)}
					</nav>
					<div className='utilities'>
						<a className='small github' aria-label='GitHub repository' href='https://github.com/simple-icons/standard' title='GitHub' dangerouslySetInnerHTML={{__html: content.github}}/>
						<ThemeButton/>
					</div>
				</div>
			</header>
			<Routes>
				{pages.map(page => (
					<Route key={page.route} path={page.route} element={<PageBody key={page.route + search} html={content.bodies[page.route]} page={page} mount={mount}/>}/>
				))}
			</Routes>
			<footer className='wrap'>
				{pathname === '/playground/'
					? <span><LockKeyhole/>Converted locally in your browser</span>
					: <a href='https://github.com/simple-icons/standard/blob/main/LICENSE'>MIT License</a>}
				<p>
					Built by <a href='https://github.com/LitoMore' rel='noreferrer' target='_blank'>LitoMore</a>,
					a member of the <a href='https://simpleicons.org' rel='noreferrer' target='_blank'>Simple Icons</a> team
				</p>
				<span>Powered by <a href='https://github.com/LitoMore/singlepath' rel='noreferrer' target='_blank'>Singlepath <ArrowUpRight/></a></span>
			</footer>
		</>
	);
}
