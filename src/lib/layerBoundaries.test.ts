import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: process.cwd() })

async function restrictedImportLines(filePath: string, imports: string[]) {
	const source = imports.map((specifier) => `import '${specifier}'`).join('\n') + '\n'
	const [result] = await eslint.lintText(source, {
		filePath: resolve(process.cwd(), filePath),
	})
	return result.messages
		.filter((message) => message.ruleId === 'no-restricted-imports')
		.map((message) => message.line)
}

describe('layer import boundaries', () => {
	it('keeps domain dependent only on domain code and utilities', async () => {
		const imports = [
			'#lib/domain/compareText',
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/uow',
			'#lib/composition/bootstrap',
			'#lib/app/languages',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/domain/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8,
		])
	})

	it('keeps services free of adapters, composition, app, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'#lib/services/reader',
			'#lib/adapters/uow',
			'#lib/composition/bootstrap',
			'#lib/app/languages',
			'#lib/test-utils/services',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/services/example.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9,
		])
	})

	it('keeps adapters free of app, composition and the services index', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'svelte/reactivity',
			'#lib/adapters/readingStore',
			'#lib/app/languages',
			'#lib/composition/bootstrap',
			'#lib/services',
			'#lib/services/reader',
		]

		expect(await restrictedImportLines('src/lib/adapters/example.ts', imports)).toEqual([
			5, 6, 7, 8,
		])
	})

	it('keeps routes, components and app free of adapters, runtime and test helpers', async () => {
		const imports = [
			'#lib/services',
			'#lib/composition/context',
			'#lib/adapters/db',
			'#lib/runtime/context',
			'#lib/test-utils/TestRuntime.svelte',
		]

		expect(await restrictedImportLines('src/routes/example.ts', imports)).toEqual([3, 4, 5])
		expect(await restrictedImportLines('src/lib/app/example.ts', imports)).toEqual([3, 4, 5])
	})

	it('keeps dictionary support free of higher layers, adapters, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/dictionary/conversion',
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/uow',
			'#lib/composition/bootstrap',
			'#lib/app/languages',
			'#lib/routing/redirect',
			'#lib/test-utils/dictionary',
			'svelte',
			'tinybase',
			'node:fs',
		]

		expect(await restrictedImportLines('src/lib/dictionary/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8, 9, 10,
		])
	})

	it('keeps routing free of adapters, runtime, test helpers and TinyBase', async () => {
		const imports = [
			'#lib/app/languages',
			'@sveltejs/kit',
			'#lib/services',
			'#lib/adapters/db',
			'#lib/composition/bootstrap',
			'#lib/runtime/context',
			'#lib/test-utils/services',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/routing/example.ts', imports)).toEqual([
			4, 5, 6, 7, 8,
		])
	})

	it('keeps the library barrel free of adapters, composition, app, routing, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services',
			'#lib/dictionary/conversion',
			'#lib/adapters/db',
			'#lib/composition/bootstrap',
			'#lib/app/languages',
			'#lib/runtime/runtime',
			'#lib/routing/redirect',
			'#lib/test-utils/services',
			'svelte',
			'tinybase',
			'@sveltejs/kit',
		]

		expect(await restrictedImportLines('src/lib/index.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9, 10, 11, 12,
		])
	})

	it('keeps production composition free of test utilities', async () => {
		expect(
			await restrictedImportLines('src/lib/composition/example.ts', ['#lib/test-utils/dictionary']),
		).toEqual([1])
	})

	it('has no production file importing test utilities', () => {
		const productionFiles = readdirSync('src', { recursive: true, withFileTypes: true })
			.filter((entry) => entry.isFile() && /\.(?:[cm]?[jt]s|svelte)$/.test(entry.name))
			.map((entry) => join(entry.parentPath, entry.name))
			.filter(
				(file) =>
					!/(?:\.(?:test|spec)|\.svelte\.(?:test|spec))\.(?:[cm]?[jt]s)$/.test(file) &&
					!file.startsWith(join('src', 'lib', 'test-utils')),
			)
		const violations = productionFiles.filter((file) =>
			/(?:#lib\/test-utils|(?:^|['"/])test-utils['"/])/.test(readFileSync(file, 'utf8')),
		)

		expect(violations).toEqual([])
	})

	it('exempts test files from layer restrictions for test utilities and fixtures', async () => {
		const imports = [
			'#lib/test-utils/TestRuntime.svelte',
			'#lib/test-utils/services',
			'#lib/adapters/db',
			'#lib/composition/defaults',
		]

		expect(await restrictedImportLines('src/routes/example.spec.ts', imports)).toEqual([])
		expect(await restrictedImportLines('src/lib/services/example.test.ts', imports)).toEqual([])
		expect(await restrictedImportLines('src/lib/adapters/example.test.ts', imports)).toEqual([])
	})
})
