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

describe('route and component boundaries', () => {
	it('do not import the transitional Unit of Work context or pass a Unit of Work into services', () => {
		const violations = ROOTS.flatMap((root) => svelteFiles(root)).flatMap((file) => {
			const source = readFileSync(file, 'utf8')
			const matches = source.match(
				/\bgetUow\b|\bsetUow\b|#lib\/runtime\/context|\bservices\.\w+\([^)]*\buow\b/g,
			)
			return matches ? [`${file}: ${[...new Set(matches)].join(', ')}`] : []
		})

		expect(violations).toEqual([])
	})
})
