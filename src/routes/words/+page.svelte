<script lang="ts">
	import * as services from '$lib/services'
	import { uow } from '$lib/services/uow.svelte'

	let words = $derived(await services.getWords(uow))
</script>

<div>
	{#each words as word}
		<p>{word.name} - {word.status}</p>
	{/each}
</div>
