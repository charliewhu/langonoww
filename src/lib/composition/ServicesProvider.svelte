<script lang="ts">
	import { untrack, type Snippet } from 'svelte'
	import type { IUnitOfWork, Services } from '#lib/services'
	import { setUow } from '#lib/runtime/context'
	import { setServices } from './context'

	let {
		services,
		uow,
		children,
	}: {
		services: Services
		uow: IUnitOfWork
		children: Snippet
	} = $props()

	untrack(() => {
		setServices(services)
		setUow(uow)
	})
</script>

{@render children()}
