<script lang="ts">
	import { DEFAULT_READER_ID } from '#lib/domain'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let words = $derived(await services.getWords(uow, DEFAULT_READER_ID))
</script>

<div>
	{#each words as word (word.id)}
		<p data-testid="word-row">
			{`${word.name} - ${word.status} - seen ${word.seenCount === 1 ? '1 time' : `${word.seenCount} times`}`}
		</p>
	{/each}
</div>
