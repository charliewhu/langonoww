<script lang="ts">
	import * as services from '#lib/services/index.js'
	import { uow } from '#lib/services/uow.svelte.js'

	let words = $derived(await services.getWords(uow))
</script>

<div>
	{#each words as word (word.id)}
		<p>{word.name} - {word.status}</p>
	{/each}
</div>
