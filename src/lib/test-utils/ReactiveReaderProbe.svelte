<script lang="ts">
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let reader = $derived(services.getReader(uow, '1:es'))
</script>

<ul>
	{#each reader?.words ?? [] as word (word.id)}
		<li data-testid="word-status">{`${word.name}: ${word.status}`}</li>
	{/each}
</ul>
