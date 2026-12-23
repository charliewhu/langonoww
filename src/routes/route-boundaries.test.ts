import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

function productionRouteFiles(directory: string) {
	return readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && /\.(?:[cm]?[jt]s|svelte)$/.test(entry.name))
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((file) => !/(?:\.(?:test|spec)|\.svelte\.(?:test|spec))\.(?:[cm]?[jt]s)$/.test(file))
}

function productionFiles() {
	return [
		...productionRouteFiles('src/routes'),
		...productionRouteFiles('src/lib/app').filter((file) => file.endsWith('.svelte')),
	]
}

describe('route and component boundaries', () => {
	it('do not wire composition or pass a Unit of Work into services', () => {
		const violations = productionFiles().flatMap((file) => {
			const source = readFileSync(file, 'utf8')
			const matches = source.match(
				/\bgetUow\b|\bsetUow\b|#lib\/adapters\/unitOfWork|\bcreateServices\b|\bservices\.\w+\([^)]*\buow\b/g,
			)
			return matches ? [`${file}: ${[...new Set(matches)].join(', ')}`] : []
		})

		expect(violations).toEqual([])
	})

	it('do not compute or pass Reader ids', () => {
		const violations = productionRouteFiles('src/routes').flatMap((file) => {
			const source = readFileSync(file, 'utf8')
			const matches = source.match(/\breaderId\b|\breaderIdFor\b/g)
			return matches ? [`${file}: ${[...new Set(matches)].join(', ')}`] : []
		})

		expect(violations).toEqual([])
	})

	it('do not hardcode a default User or resolve the session outside the root layout entry point', () => {
		const violations = productionRouteFiles('src/routes').flatMap((file) => {
			const source = readFileSync(file, 'utf8')
			const matches = source.match(
				/\bDEFAULT_USER\b|\bUser\.(?:create|reconstitute)\b|#lib\/app\/session|LEGACY_USER_ID/g,
			)
			const allowedSessionImport =
				file === join('src/routes', '+layout.svelte')
					? matches?.filter((match) => match !== '#lib/app/session')
					: matches
			return allowedSessionImport?.length
				? [`${file}: ${[...new Set(allowedSessionImport)].join(', ')}`]
				: []
		})

		expect(violations).toEqual([])
	})
})
