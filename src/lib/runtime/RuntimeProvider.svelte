<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { Store } from 'tinybase/with-schemas'
	import type { TinybaseSchema } from '#lib/adapters/tinybase'
	import { createRuntime } from './runtime'
	import { setUow } from './context'

	let { store, children }: { store: Store<TinybaseSchema>; children: Snippet } = $props()

	const runtime = untrack(() => createRuntime(store))
	setUow(runtime.uow)
</script>

{@render children()}
