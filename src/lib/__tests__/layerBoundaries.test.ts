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
			'#lib/domain/reader',
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/bootstrap',
			'#lib/dictionary/config',
			'#lib/test-utils/dictionary',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/domain/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8, 9,
		])
	})

	it('keeps services free of adapters, app composition, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'#lib/services/reader',
			'#lib/adapters/store/tinybaseTransaction',
			'#lib/app/bootstrap',
			'#lib/dictionary/config',
			'#lib/test-utils/services',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/services/example.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9,
		])
	})

	it('keeps adapters free of app, the services index and service internals beyond contracts', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'#lib/services/unitOfWork',
			'#lib/adapters/reading/schema',
			'#lib/app/bootstrap',
			'#lib/dictionary/config',
			'#lib/services',
			'#lib/services/reader',
		]

		expect(await restrictedImportLines('src/lib/adapters/reading/example.ts', imports)).toEqual([
			5, 7, 8,
		])
	})

	it('keeps routes free of adapters, test helpers and app wiring other than services context', async () => {
		const imports = [
			'#lib/services',
			'#lib/app/context',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/bootstrap',
			'#lib/test-utils/TestRuntime.svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/routes/example.ts', imports)).toEqual([3, 4, 5, 6])
	})

	it('allows app composition to wire adapters, services and dictionary support but not test utilities', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services',
			'#lib/services/unitOfWork',
			'#lib/adapters/reading/readerRepository',
			'#lib/adapters/store/tinybaseTransaction',
			'#lib/dictionary/config',
			'#lib/test-utils/services',
		]

		expect(await restrictedImportLines('src/lib/app/example.ts', imports)).toEqual([7])
	})

	it('keeps dictionary support free of higher layers, adapters, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/dictionary/conversion',
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/reading/schema',
			'#lib/app/bootstrap',
			'#lib/test-utils/dictionary',
			'svelte',
			'tinybase',
			'node:fs',
		]

		expect(await restrictedImportLines('src/lib/dictionary/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8,
		])
	})

	it('keeps production composition free of test utilities', async () => {
		expect(
			await restrictedImportLines('src/lib/app/example.ts', ['#lib/test-utils/dictionary']),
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
			'#lib/adapters/reading/readerRepository',
			'#lib/services/unitOfWork',
		]

		expect(await restrictedImportLines('src/routes/example.spec.ts', imports)).toEqual([])
		expect(
			await restrictedImportLines('src/lib/services/__tests__/example.test.ts', imports),
		).toEqual([])
		expect(
			await restrictedImportLines('src/lib/adapters/__tests__/example.test.ts', imports),
		).toEqual([])
	})
})
