<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import type { DictionaryTinybaseSchema, TinybaseSchema } from '#lib/adapters/tinybase'
	import { createRuntime } from './runtime'
	import { setUow } from './context'

	let {
		store,
		dictionaryStore,
		persist,
		children,
	}: {
		store: Store<TinybaseSchema>
		dictionaryStore: Store<DictionaryTinybaseSchema>
		persist?: () => Promise<unknown>
		children: Snippet
	} = $props()

	const runtime = untrack(() => createRuntime(store, dictionaryStore, persist))
	setUow(runtime.uow)
</script>

{@render children()}
