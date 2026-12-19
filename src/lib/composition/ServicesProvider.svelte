<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { Services } from '#lib/services'
	import * as context from '#lib/composition/context'

	let {
		services,
		children,
	}: {
		services: Services
		children: Snippet
	} = $props()

	untrack(() => {
		context.setServices(services)
	})
</script>

{@render children()}
