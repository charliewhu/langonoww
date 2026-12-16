<script lang="ts">
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let words = $derived(await services.getWords(uow))
</script>

<div>
	{#each words as word (word.id)}
		<p>{word.name} - {word.status}</p>
	{/each}
</div>
