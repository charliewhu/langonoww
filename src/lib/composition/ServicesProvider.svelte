<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { Services } from '#lib/services'
	import { setServices } from './context'

	let {
		services,
		children,
	}: {
		services: Services
		children: Snippet
	} = $props()

	untrack(() => {
		setServices(services)
	})
</script>

{@render children()}
