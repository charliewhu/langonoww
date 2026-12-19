import { describe, expect, it } from 'vitest'
import { lintRuleLines } from './test-utils/eslint'

const RULE_ID = 'langonoww/no-named-internal-imports'

describe('internal namespace import convention', () => {
	it('rejects named value imports from internal paths in production source', async () => {
		const source = [
			"import { Reader } from '#lib/domain'",
			"import { parseText } from './parseText'",
			"import { markWordKnown } from '../word'",
			"import { createServices, type Services } from '#lib/services'",
			"import * as domain from '#lib/domain'",
			"import type { Services } from '#lib/services'",
			"import AppShell from '#lib/app/AppShell.svelte'",
			"import './side-effect'",
			"import { readable } from 'svelte/store'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/reader.ts', source, RULE_ID)).toEqual([1, 2, 3, 4])
	})

	it('rejects exact current and parent directory specifiers', async () => {
		const source = [
			"import { Reader } from '.'",
			"import { Text } from '..'",
			"import * as language from '.'",
			"import type { Word } from '..'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/reader.ts', source, RULE_ID)).toEqual([1, 2])
	})

	it('rejects named internal re-exports outside barrel files', async () => {
		const source = [
			"export { Reader } from '#lib/domain'",
			"export type { Services } from '#lib/services'",
			"export * from '#lib/domain'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/reader.ts', source, RULE_ID)).toEqual([1, 2])
	})

	it('allows named internal re-exports in library barrel files', async () => {
		const source = [
			"export { Reader } from '#lib/domain/reader'",
			"export type { Services } from '#lib/services/container'",
		].join('\n')

		expect(await lintRuleLines('src/lib/index.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/domain/index.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/services/index.ts', source, RULE_ID)).toEqual([])
	})

	it('applies to Svelte production components', async () => {
		const source = `<script lang="ts">
	import { getTextUnfamiliarStats } from '#lib/services'
	import type { Services } from '#lib/services'
	import { languageScope } from '#lib/app/languageScope'
</script>

<p>{getTextUnfamiliarStats}</p>
`

		expect(await lintRuleLines('src/routes/[lang]/texts/+page.svelte', source, RULE_ID)).toEqual([
			2, 4,
		])
	})

	it('allows named internal imports in tests and test utilities', async () => {
		const source = [
			"import { Reader } from '#lib/domain'",
			"import { createSpanishDictionarySeed } from './dictionary'",
		].join('\n')

		expect(await lintRuleLines('src/lib/domain/reader.test.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/routes/texts/page.svelte.spec.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/test-utils/services.ts', source, RULE_ID)).toEqual([])
		expect(await lintRuleLines('src/lib/test-utils/TestRuntime.svelte', source, RULE_ID)).toEqual(
			[],
		)
	})
})
