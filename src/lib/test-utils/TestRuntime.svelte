<script lang="ts">
	import { untrack, type Component as SvelteComponent } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import { createStoreWithSchema, seedDefaultReader } from '#lib/adapters/db'
	import type { TinybaseSchema } from '#lib/adapters/tinybase'
	import { createRuntime } from '#lib/runtime/runtime'
	import { setUow } from '#lib/runtime/context'
	import type { IUnitOfWork } from '#lib/services'

	let {
		store = createStoreWithSchema(),
		setup,
		component: Component,
	}: {
		store?: Store<TinybaseSchema>
		setup?: (uow: IUnitOfWork) => unknown
		component?: SvelteComponent
	} = $props()

	const ready = untrack(() => {
		seedDefaultReader(store)
		const { uow } = createRuntime(store)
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
