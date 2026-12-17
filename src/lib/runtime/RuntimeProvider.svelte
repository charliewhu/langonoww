<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import type { TinybaseSchema } from '#lib/adapters/tinybase'
	import { createRuntime } from './runtime'
	import { setUow } from './context'

	let {
		store,
		persist,
		children,
	}: {
		store: Store<TinybaseSchema>
		persist?: () => Promise<unknown>
		children: Snippet
	} = $props()

	const runtime = untrack(() => createRuntime(store, persist))
	setUow(runtime.uow)
</script>

{@render children()}
