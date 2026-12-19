import { describe, expect, it } from 'vitest'
import { convertSource } from './convert-internal-imports'

describe('convert internal imports to namespace imports', () => {
	it('converts named internal value imports and updates nested references', () => {
		const source = `import { Foo, bar as baz } from '#lib/example'
import { helper } from './helper'
import DefaultThing from '#lib/thing.svelte'
import 'side-effect'
import type { OnlyType } from '#lib/types'
import { readFile } from 'node:fs'

export function run() {
	const inner = () => baz(Foo)
	return inner() + helper()
}
`

		expect(convertSource(source, { fileName: 'src/example.ts' }))
			.toBe(`import * as example from '#lib/example'
import * as helper from './helper'
import DefaultThing from '#lib/thing.svelte'
import 'side-effect'
import type { OnlyType } from '#lib/types'
import { readFile } from 'node:fs'

export function run() {
	const inner = () => example.bar(example.Foo)
	return inner() + helper.helper()
}
`)
	})

	it('converts mixed imports and references types through the namespace', () => {
		const source = `import { createServices, type Services } from '#lib/services'

export function make(): Services {
	return createServices()
}
`

		expect(convertSource(source, { fileName: 'src/make.ts' }))
			.toBe(`import * as services from '#lib/services'

export function make(): services.Services {
	return services.createServices()
}
`)
	})

	it('merges duplicate imports from the same source into one namespace import', () => {
		const source = `import { first } from './shared'
import { second } from './shared'

export const value = first() + second()
`

		expect(convertSource(source, { fileName: 'src/value.ts' }))
			.toBe(`import * as shared from './shared'

export const value = shared.first() + shared.second()
`)
	})

	it('merges named imports into an existing namespace import', () => {
		const source = `import * as domain from '#lib/domain'
import { Reader, type Token } from '#lib/domain'

export const make = (token: Token): Reader => new Reader(token)
`

		expect(convertSource(source, { fileName: 'src/make.ts' }))
			.toBe(`import * as domain from '#lib/domain'

export const make = (token: domain.Token): domain.Reader => new domain.Reader(token)
`)
	})

	it('keeps module namespace names and renames colliding locals in every scope', () => {
		const source = `import { getTextUnfamiliarStats } from '#lib/services'

export function summarize(texts: unknown[]) {
	const services = { stats: getTextUnfamiliarStats }
	const inner = (services: number) => services + getTextUnfamiliarStats()
	return { services, result: inner(1) }
}
`

		expect(convertSource(source, { fileName: 'src/summarize.ts' })).toBe(
			`import * as services from '#lib/services'

export function summarize(texts: unknown[]) {
	const service = { stats: services.getTextUnfamiliarStats }
	const inner = (service: number) => service + services.getTextUnfamiliarStats()
	return { services: service, result: inner(1) }
}
`,
		)
	})

	it('keeps property keys and public fields when renaming colliding locals', () => {
		const source = `import { createLanguage } from './language'

export class Dictionary {
	readonly language: ReturnType<typeof createLanguage>
	constructor({ language }: { language: ReturnType<typeof createLanguage> }) {
		this.language = language
	}
}

export function make() {
	const language = createLanguage()
	return { language }
}
`

		expect(convertSource(source, { fileName: 'src/dictionary.ts' })).toBe(
			`import * as language from './language'

export class Dictionary {
	readonly language: ReturnType<typeof language.createLanguage>
	constructor({ language: currentLanguage }: { language: ReturnType<typeof language.createLanguage> }) {
		this.language = currentLanguage
	}
}

export function make() {
	const currentLanguage = language.createLanguage()
	return { language: currentLanguage }
}
`,
		)
	})

	it('converts Svelte script and markup references', () => {
		const source = `<script lang="ts">
	import { languageScope } from '#lib/app/languageScope'
	import { getTextUnfamiliarStats } from '#lib/services'

	const service = getTextUnfamiliarStats
	const services = { active: true }
	let scope = $derived(languageScope(page.params.lang))
	let stats = $derived(getTextUnfamiliarStats(text))
</script>

<p data-testid="stats">
	{getTextUnfamiliarStats(text)} {services.active} {service === getTextUnfamiliarStats}
</p>
`

		expect(convertSource(source, { fileName: 'src/routes/[lang]/texts/+page.svelte' })).toBe(
			`<script lang="ts">
	import * as languageScope from '#lib/app/languageScope'
	import * as services from '#lib/services'

	const service = services.getTextUnfamiliarStats
	const serviceValue = { active: true }
	let scope = $derived(languageScope.languageScope(page.params.lang))
	let stats = $derived(services.getTextUnfamiliarStats(text))
</script>

<p data-testid="stats">
	{services.getTextUnfamiliarStats(text)} {serviceValue.active} {service === services.getTextUnfamiliarStats}
</p>
`,
		)
	})
})
