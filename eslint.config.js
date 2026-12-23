import prettier from 'eslint-config-prettier'
import { fileURLToPath } from 'node:url'
import { includeIgnoreFile } from '@eslint/compat'
import js from '@eslint/js'
import svelte from 'eslint-plugin-svelte'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import ts from 'typescript-eslint'
import noExplicitFunctionReturnType from './eslint-rules/no-explicit-function-return-type.ts'
import noNamedInternalImports from './eslint-rules/no-named-internal-imports.ts'
import noRelativeLibraryImports from './eslint-rules/no-relative-library-imports.ts'

const gitignorePath = fileURLToPath(new URL('./.gitignore', import.meta.url))

const langonoww = {
	rules: {
		'no-explicit-function-return-type': noExplicitFunctionReturnType,
		'no-named-internal-imports': noNamedInternalImports,
		'no-relative-library-imports': noRelativeLibraryImports,
	},
}

const testFiles = ['**/*.test.ts', '**/*.test.js', '**/*.spec.ts', '**/*.spec.js']

/**
 * @param {...[string, string]} patterns
 * @returns {['error', { patterns: { regex: string; caseSensitive: boolean; message: string }[] }]}
 */
const noRestrictedImports = (...patterns) => [
	'error',
	{
		patterns: patterns.map(([message, regex]) => ({
			regex,
			caseSensitive: true,
			message,
		})),
	},
]

const serverRuntimeImportPattern = [
	'node:',
	'ws(?:/|$)',
	'(?:assert|async_hooks|buffer|child_process|cluster|console|crypto|dgram|diagnostics_channel|dns|domain|events|fs|http|http2|https|module|net|os|path|perf_hooks|process|punycode|querystring|readline|repl|stream|string_decoder|timers|tls|trace_events|tty|url|util|v8|vm|wasi|worker_threads|zlib)(?:/|$)',
].join('|')
const serverOnlyImportPattern = [
	serverRuntimeImportPattern,
	'tinybase/synchronizers/synchronizer-ws-server(?:[^/]*)?(?:/|$)',
	'tinybase/persisters/persister-(?:sqlite-node|better-sqlite3|bun|libsql|pglite|postgres|pg|mssql|expo-sqlite|capacitor-sqlite|react-native-sqlite-storage|durable-object-(?:sql-)?storage|partykit-server|remote|supabase)(?:/|$)',
].join('|')

const serverRuntimeForbiddenImports = `^(?:${serverRuntimeImportPattern})`
const serverOnlyForbiddenImports = `^(?:${serverOnlyImportPattern})`
const serverOnlyMessage =
	'Only the app server module may import Node, ws or TinyBase server packages.'

const domainForbiddenImports =
	'^(?:#lib/(?:catalogue|services|adapters|app|runtime|test-utils)(?:/|$)|#lib/dictionary(?:/|$)|(?:.*/)?(?:catalogue|services|adapters|app|runtime|test-utils)/|svelte(?:/|$)|tinybase(?:/|$)|\\$app(?:/|$)|@sveltejs/)'

const servicesForbiddenImports =
	'^(?:#lib/(?:catalogue|adapters|app|runtime|test-utils)(?:/|$)|#lib/dictionary(?:/|$)|(?:.*/)?(?:catalogue|adapters|app|runtime|test-utils)/|svelte(?:/|$)|tinybase(?:/|$)|\\$app(?:/|$)|@sveltejs/)'

const adaptersForbiddenImports =
	'^(?:#lib/(?:catalogue|app|runtime|test-utils)(?:/|$)|#lib/dictionary(?:/|$)|#lib/services(?:$|/(?!ports$).*)|(?:.*/)?(?:catalogue|app|runtime|test-utils)/|.*\\.svelte$|svelte$|\\$app(?:/|$)|@sveltejs/)'

const catalogueForbiddenImports =
	'^(?:#lib/(?:services|adapters|app|runtime|test-utils)(?:/|$)|#lib/dictionary(?:/|$)|(?:.*/)?(?:services|adapters|app|runtime|test-utils)/|svelte(?:/|$)|tinybase(?:/|$)|\\$app(?:/|$)|@sveltejs/)'

const routesForbiddenImports =
	'^(?:#lib/(?:adapters|runtime|test-utils)(?:/|$)|#lib/app(?:$|/(?!context$).*)|#lib/catalogue(?:$|/(?!languages$).*)|#lib/dictionary(?:/|$)|(?:.*/)?(?:adapters|runtime|test-utils)/|tinybase(?:/|$))'

const productionTestUtilsForbiddenImports = '^(?:#lib/test-utils(?:/|$)|(?:.*/)?test-utils/)'

export default defineConfig(
	includeIgnoreFile(gitignorePath),
	js.configs.recommended,
	...ts.configs.recommended,
	...svelte.configs.recommended,
	prettier,
	...svelte.configs.prettier,
	{
		languageOptions: { globals: { ...globals.browser, ...globals.node } },

		rules: {
			// typescript-eslint strongly recommend that you do not use the no-undef lint rule on TypeScript projects.
			// see: https://typescript-eslint.io/troubleshooting/faqs/eslint/#i-get-errors-from-the-no-undef-rule-about-global-variables-not-being-defined-even-though-there-are-no-typescript-errors
			'no-undef': 'off',
		},
	},
	{
		files: ['src/lib/domain/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				['Domain may import only domain code and utilities.', domainForbiddenImports],
				[serverOnlyMessage, serverRuntimeForbiddenImports],
			),
		},
	},
	{
		files: ['src/lib/services/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				[
					'Services may import only domain code and services ports or internals.',
					servicesForbiddenImports,
				],
				[serverOnlyMessage, serverRuntimeForbiddenImports],
			),
		},
	},
	{
		files: ['src/lib/adapters/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				[
					'Adapters may import only domain, service ports and adapter internals.',
					adaptersForbiddenImports,
				],
				[serverOnlyMessage, serverOnlyForbiddenImports],
			),
		},
	},
	{
		files: ['src/lib/catalogue/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				[
					'Catalogue may import only domain code and catalogue internals.',
					catalogueForbiddenImports,
				],
				[serverOnlyMessage, serverRuntimeForbiddenImports],
			),
		},
	},
	{
		files: ['src/routes/**/*.{ts,js,svelte}'],
		// Root layout is the composition entry point; it may import bootstrap and providers.
		ignores: [...testFiles, 'src/routes/+layout.svelte'],
		rules: {
			'no-restricted-imports': noRestrictedImports(
				[
					'Routes and UI consume injected services rather than adapters, runtime, test helpers or app wiring.',
					routesForbiddenImports,
				],
				[serverOnlyMessage, serverRuntimeForbiddenImports],
			),
		},
	},
	{
		files: ['src/lib/app/**/*.{ts,js,svelte}'],
		ignores: [...testFiles, 'src/lib/app/server/**/*.{ts,js,svelte}'],
		rules: {
			// Client app composition wires adapters and services but never server-only code.
			'no-restricted-imports': noRestrictedImports(
				['Production code must not import test utilities.', productionTestUtilsForbiddenImports],
				[
					'Client app composition must not import the server module, Node, ws or TinyBase server packages.',
					`^(?:#lib/app/server(?:/|$)|${serverOnlyImportPattern})`,
				],
			),
		},
	},
	{
		files: ['src/lib/app/server/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			// The server-only app module may import Node, ws and TinyBase server packages.
			'no-restricted-imports': noRestrictedImports([
				'Production code must not import test utilities.',
				productionTestUtilsForbiddenImports,
			]),
		},
	},
	{
		files: ['**/*.{ts,js,svelte}'],
		plugins: { langonoww },
		rules: {
			'langonoww/no-explicit-function-return-type': 'error',
		},
	},
	{
		files: ['src/**/*.{ts,js,svelte}'],
		ignores: [...testFiles, 'src/lib/test-utils/**'],
		plugins: { langonoww },
		rules: {
			'langonoww/no-named-internal-imports': 'error',
		},
	},
	{
		files: ['src/lib/**/*.{ts,js,svelte}'],
		ignores: [...testFiles, 'src/lib/test-utils/**'],
		rules: {
			'langonoww/no-relative-library-imports': 'error',
		},
	},
	{
		files: testFiles,
		rules: {
			'no-restricted-imports': 'off',
		},
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts', '**/*.svelte.js'],

		languageOptions: {
			parserOptions: {
				projectService: true,
				extraFileExtensions: ['.svelte'],
				parser: ts.parser,
			},
		},
	},
)
