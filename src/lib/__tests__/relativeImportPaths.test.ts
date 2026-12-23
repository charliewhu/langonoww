import { describe, expect, it } from 'vitest'
import { lintRuleLines } from '../test-utils/eslint'

const RULE_ID = 'langonoww/no-relative-library-imports'

describe('library relative import ban', () => {
	it('rejects relative imports and exports in production library modules', async () => {
		const source = [
			"import * as reader from './reader'",
			"import type { Word } from '../word'",
			"export { parseText } from './parseText'",
			"export * from './dictionary'",
			"const seed = await import('./seed.json')",
			"import * as current from '.'",
			"import * as parent from '..'",
			"import * as domain from '#lib/domain'",
			"import { readable } from 'svelte/store'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/reader.ts', source, RULE_ID)).toEqual([
			1, 2, 3, 4, 5, 6, 7,
		])
	})

	it('applies to production library Svelte components', async () => {
		const source = `<script lang="ts">
	import * as context from './context'
	import * as domain from '#lib/domain'
</script>

<p>{domain.Reader}</p>
`

		expect(await lintRuleLines('src/lib/app/ServicesProvider.svelte', source, RULE_ID)).toEqual([2])
	})

	it('allows relative imports in tests, test utilities and routes', async () => {
		const source = [
			"import * as compareText from './compareText'",
			"import * as current from '.'",
			"import * as parent from '..'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/__tests__/reader.test.ts', source, RULE_ID)).toEqual(
			[],
		)
		expect(
			await lintRuleLines(
				'src/lib/adapters/reading/__tests__/reactiveTables.svelte.test.ts',
				source,
				RULE_ID,
			),
		).toEqual([])
		expect(await lintRuleLines('src/routes/texts/page.svelte.spec.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/test-utils/services.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/test-utils/TestRuntime.svelte', source, RULE_ID)).toEqual(
			[],
		)
		expect(await lintRuleLines('src/routes/texts/+page.ts', source, RULE_ID)).toEqual([])
	})
})
