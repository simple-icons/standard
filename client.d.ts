declare module '*.svg?singlepath' {
	const svg: string;
	export default svg;
}

declare module '*.svg?singlepath&path' {
	const path: string;
	export default path;
}

declare module '*.svg?singlepath&areas' {
	const areas: string[];
	export default areas;
}
