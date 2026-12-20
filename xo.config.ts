import type {FlatXoConfig} from 'xo';

const config: FlatXoConfig = [
	{
		files: ['**/*.{ts,tsx}'],
		rules: {
			'@typescript-eslint/strict-boolean-expressions': [
				'error',
				{allowNumber: true, allowString: true, allowNullableString: true},
			],
		},
	},
	{
		files: ['**/*.{ts,tsx,js}'],
		rules: {
			// Keep numeric captures and Unicode mode compatible with the browser build.
			'require-unicode-regexp': ['error', {requireFlag: 'u'}],
			'regexp/prefer-named-capture-group': 'off',
			'unicorn/prefer-simple-condition-first': 'off',
			// Keep literal SVG data and XML header patterns intact.
			'@stylistic/max-len': [
				'error',
				{
					code: 200,
					ignoreStrings: true,
					ignoreRegExpLiterals: true,
					ignorePattern: '<path d=',
				},
			],
			'unicorn/max-nested-calls': ['error', {max: 5}],
		},
	},
	{
		files: ['src/*.ts', 'web/src/main.ts'],
		rules: {
			// The CLI and playground handle several SVG conversion options.
			complexity: ['error', 100],
		},
	},
	{
		files: ['**/test/**/*.{ts,js}'],
		// The same checks run for each input in table-driven tests.
		rules: {'node-test/no-conditional-assertion': 'off'},
	},
	{
		files: ['web/public/404.html'],
		// Missing URLs have no canonical share target.
		rules: {'@html-eslint/require-open-graph-protocol': 'off'},
	},
	{
		files: ['package.json'],
		// The root package ships the CLI, API and Vite plugin. Only the website is private.
		rules: {'package-json/require-private-when-workspaces': 'off'},
	},
	{
		files: ['**/package.json'],
		// Keep the conversion engine and development tools pinned.
		rules: {
			'package-json/dependency-version-range': 'off',
		},
	},
];

export default config;
