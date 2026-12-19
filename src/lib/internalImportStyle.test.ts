import { resolve } from 'node:path'
import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ cwd: process.cwd() })
const RULE_ID = 'langonoww/no-named-internal-imports'

async function lint(filePath: string, source: string) {
	const [result] = await eslint.lintText(source, {
		filePath: resolve(process.cwd(), filePath),
	})
	return result.messages
		.filter((message) => message.ruleId === RULE_ID)
		.map((message) => message.line)
}

describe('internal namespace import convention', () => {
	it('rejects named value imports from internal paths in production source', async () => {
		const source = [
			"import { Reader } from '#lib/domain'",
			"import { parse } from './parse'",
			"import { value } from '../value'",
			"import { alpha, type Beta } from '#lib/mixed'",
			"import * as domain from '#lib/domain'",
			"import type { Thing } from '#lib/types'",
			"import DefaultComponent from '#lib/app/Component.svelte'",
			"import './side-effect'",
			"import { external } from 'svelte'",
			"export { Reader } from '#lib/domain'",
		].join('\n')

		expect(await lint('src/lib/example.ts', source)).toEqual([1, 2, 3, 4])
	})

	it('applies to Svelte production components', async () => {
		const source = `<script lang="ts">
	import { getTextUnfamiliarStats } from '#lib/services'
	import type { Services } from '#lib/services'
	import { languageScope } from '#lib/app/languageScope'
</script>

<p>{getTextUnfamiliarStats}</p>
`

		expect(await lint('src/routes/[lang]/texts/+page.svelte', source)).toEqual([2, 4])
	})

	it('allows named internal imports in tests and test utilities', async () => {
		const source = [
			"import { Reader } from '#lib/domain'",
			"import { helper } from './helper'",
		].join('\n')

		expect(await lint('src/lib/example.test.ts', source)).toEqual([])
		expect(await lint('src/routes/example.spec.ts', source)).toEqual([])
		expect(await lint('src/lib/test-utils/example.ts', source)).toEqual([])
		expect(await lint('src/lib/test-utils/TestRuntime.svelte', source)).toEqual([])
	})
})
