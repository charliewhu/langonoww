<script lang="ts">
	import { untrack, type Component as SvelteComponent } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import {
		createDictionaryStoreWithSchema,
		createStoreWithSchema,
		seedDefaults,
	} from '#lib/adapters/db'
	import type { DictionaryTinybaseSchema, TinybaseSchema } from '#lib/adapters/tinybase'
	import { createRuntime } from '#lib/runtime/runtime'
	import { setUow } from '#lib/runtime/context'
	import type { IUnitOfWork } from '#lib/services'

	let {
		store = createStoreWithSchema(),
		dictionaryStore = createDictionaryStoreWithSchema(),
		setup,
		component: Component,
	}: {
		store?: Store<TinybaseSchema>
		dictionaryStore?: Store<DictionaryTinybaseSchema>
		setup?: (uow: IUnitOfWork) => unknown
		component?: SvelteComponent
	} = $props()

	const ready = untrack(() => {
		seedDefaults(store)
		const { uow } = createRuntime(store, dictionaryStore)
		setUow(uow)
		return setup ? Promise.resolve(setup(uow)) : undefined
	})
</script>

{#if ready}
	{#await ready}
		<p>Loading...</p>
	{:then}
		{#if Component}
			<Component />
		{/if}
	{:catch error}
		<p role="alert">{error instanceof Error ? error.message : String(error)}</p>
	{/await}
{:else if Component}
	<Component />
{/if}
