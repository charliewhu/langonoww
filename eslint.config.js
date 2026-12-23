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
 * @param {string} message
 * @param {string} regex
 * @returns {['error', { patterns: { regex: string; caseSensitive: boolean; message: string }[] }]}
 */
const noRestrictedImports = (message, regex) => [
	'error',
	{
		patterns: [{ regex, caseSensitive: true, message }],
	},
]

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
				'Domain may import only domain code and utilities.',
				domainForbiddenImports,
			),
		},
	},
	{
		files: ['src/lib/services/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				'Services may import only domain code and services ports or internals.',
				servicesForbiddenImports,
			),
		},
	},
	{
		files: ['src/lib/adapters/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				'Adapters may import only domain, service ports and adapter internals.',
				adaptersForbiddenImports,
			),
		},
	},
	{
		files: ['src/lib/catalogue/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			'no-restricted-imports': noRestrictedImports(
				'Catalogue may import only domain code and catalogue internals.',
				catalogueForbiddenImports,
			),
		},
	},
	{
		files: ['src/routes/**/*.{ts,js,svelte}'],
		// Root layout is the composition entry point; it may import bootstrap and providers.
		ignores: [...testFiles, 'src/routes/+layout.svelte'],
		rules: {
			'no-restricted-imports': noRestrictedImports(
				'Routes and UI consume injected services rather than adapters, runtime, test helpers or app wiring.',
				routesForbiddenImports,
			),
		},
	},
	{
		files: ['src/lib/app/**/*.{ts,js,svelte}'],
		ignores: testFiles,
		rules: {
			// App composition is the sole layer allowed to import adapters and services.
			'no-restricted-imports': noRestrictedImports(
				'Production code must not import test utilities.',
				productionTestUtilsForbiddenImports,
			),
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
