import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOTS = ['src/routes', 'src/lib/app']

// Recursive self-reference prevents TypeScript from inferring the return type.
function svelteFiles(directory: string): string[] {
	return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
		const path = join(directory, entry.name)
		if (entry.isDirectory()) return svelteFiles(path)
		return entry.name.endsWith('.svelte') ? [path] : []
	})
}

function productionRouteFiles(directory: string) {
	return readdirSync(directory, { recursive: true, withFileTypes: true })
		.filter((entry) => entry.isFile() && /\.(?:[cm]?[jt]s|svelte)$/.test(entry.name))
		.map((entry) => join(entry.parentPath, entry.name))
		.filter((file) => !/(?:\.(?:test|spec)|\.svelte\.(?:test|spec))\.(?:[cm]?[jt]s)$/.test(file))
}

describe('route and component boundaries', () => {
	it('do not wire composition or pass a Unit of Work into services', () => {
		const violations = ROOTS.flatMap((root) => svelteFiles(root)).flatMap((file) => {
			const source = readFileSync(file, 'utf8')
			const matches = source.match(
				/\bgetUow\b|\bsetUow\b|#lib\/services\/unitOfWork|\bcreateServices\b|\bservices\.\w+\([^)]*\buow\b/g,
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
})
