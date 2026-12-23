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
			'#lib/catalogue/languages',
			'#lib/dictionary/seed',
			'#lib/services',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/bootstrap',
			'#lib/adapters/dictionary/seed',
			'#lib/test-utils/dictionary',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/domain/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8, 9, 10, 11,
		])
	})

	it('keeps services free of adapters, app composition, catalogue, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'#lib/services/reader',
			'#lib/catalogue/languages',
			'#lib/dictionary/seed',
			'#lib/adapters/unitOfWork',
			'#lib/app/bootstrap',
			'#lib/adapters/dictionary/seed',
			'#lib/test-utils/services',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/services/example.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9, 10, 11,
		])
	})

	it('keeps adapters free of app, the services index, catalogue and service internals beyond contracts', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services/ports',
			'#lib/services/container',
			'#lib/adapters/reading/schema',
			'#lib/adapters/unitOfWork',
			'#lib/catalogue/languages',
			'#lib/dictionary/seed',
			'#lib/app/bootstrap',
			'#lib/adapters/dictionary/conversion',
			'#lib/services',
			'#lib/services/reader',
		]

		expect(await restrictedImportLines('src/lib/adapters/reading/example.ts', imports)).toEqual([
			3, 6, 7, 8, 10, 11,
		])
	})

	it('keeps catalogue free of other layers, Svelte and TinyBase', async () => {
		const imports = [
			'#lib/domain',
			'#lib/catalogue/languages',
			'#lib/dictionary/seed',
			'#lib/services',
			'#lib/adapters/reading/schema',
			'#lib/app/bootstrap',
			'#lib/test-utils/dictionary',
			'svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/catalogue/example.ts', imports)).toEqual([
			3, 4, 5, 6, 7, 8, 9,
		])
	})

	it('keeps routes free of adapters, test helpers, removed layers and app wiring other than services context', async () => {
		const imports = [
			'#lib/services',
			'#lib/app/context',
			'#lib/catalogue/languages',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/bootstrap',
			'#lib/app/session',
			'#lib/catalogue/manifest.json',
			'#lib/dictionary/seed',
			'#lib/test-utils/TestRuntime.svelte',
			'tinybase',
		]

		expect(await restrictedImportLines('src/routes/example.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9, 10,
		])
	})

	it('allows app composition to wire adapters and services but not test utilities', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/reading/readerRepository',
			'#lib/adapters/unitOfWork',
			'#lib/adapters/dictionary/seed',
			'#lib/test-utils/services',
		]

		expect(await restrictedImportLines('src/lib/app/example.ts', imports)).toEqual([6])
	})

	it('keeps production composition free of test utilities', async () => {
		expect(
			await restrictedImportLines('src/lib/app/example.ts', ['#lib/test-utils/dictionary']),
		).toEqual([1])
	})

	it('keeps client app composition free of the server module, Node, ws and TinyBase server packages', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/server/syncServer',
			'#lib/test-utils/services',
			'node:sqlite',
			'node:http',
			'ws',
			'tinybase/synchronizers/synchronizer-ws-server',
			'tinybase/persisters/persister-sqlite-node',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/app/bootstrap.ts', imports)).toEqual([
			4, 5, 6, 7, 8, 9, 10,
		])
	})

	it('allows the app server module to import Node, ws, TinyBase server packages and composition dependencies', async () => {
		const imports = [
			'#lib/domain',
			'#lib/services',
			'#lib/adapters/reading/readerRepository',
			'#lib/app/server/syncServer',
			'#lib/test-utils/services',
			'node:sqlite',
			'node:http',
			'node:fs',
			'node:path',
			'ws',
			'tinybase/synchronizers/synchronizer-ws-server',
			'tinybase/persisters/persister-sqlite-node',
			'tinybase',
		]

		expect(await restrictedImportLines('src/lib/app/server/example.ts', imports)).toEqual([5])
	})

	it('allows the sync adapter to use the client synchronizer and status port but not server packages', async () => {
		const imports = [
			'tinybase',
			'tinybase/synchronizers/synchronizer-ws-client',
			'#lib/services/ports',
			'ws',
			'node:net',
			'tinybase/synchronizers/synchronizer-ws-server',
			'#lib/app/server/syncServer',
		]

		expect(await restrictedImportLines('src/lib/adapters/sync/example.ts', imports)).toEqual([
			4, 5, 6, 7,
		])
	})

	it('keeps Node, ws and TinyBase server packages out of other production layers', async () => {
		const imports = [
			'node:sqlite',
			'node:fs',
			'ws',
			'tinybase/synchronizers/synchronizer-ws-server',
			'tinybase/persisters/persister-sqlite-node',
			'#lib/app/server/syncServer',
		]

		expect(await restrictedImportLines('src/lib/domain/example.ts', imports)).toEqual([
			1, 2, 3, 4, 5, 6,
		])
		expect(await restrictedImportLines('src/lib/services/example.ts', imports)).toEqual([
			1, 2, 3, 4, 5, 6,
		])
		expect(await restrictedImportLines('src/lib/adapters/reading/example.ts', imports)).toEqual([
			1, 2, 3, 4, 5, 6,
		])
		expect(await restrictedImportLines('src/lib/catalogue/example.ts', imports)).toEqual([
			1, 2, 3, 4, 5, 6,
		])
		expect(await restrictedImportLines('src/routes/example.ts', imports)).toEqual([
			1, 2, 3, 4, 5, 6,
		])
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
			'#lib/adapters/unitOfWork',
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
