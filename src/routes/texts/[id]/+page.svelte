<script lang="ts">
	import { page } from '$app/state'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let id = $derived(page.params.id!)

	let text = $derived(await services.getText(uow, id))

	const buttonStyle = 'rounded px-0.5 my-1'
</script>

<div class="mb-6">
	{#if !text}
		<p>Loading...</p>
	{:else}
		{#each text.words as word (word.id)}
			{#if word.kind === 'newline'}
				<br />
			{:else if word.kind === 'word'}
				<div class="tooltip tooltip-bottom">
					<div class="tooltip-content delay-200">
						<div class="">Word status: {word.word!.status}</div>
					</div>
					{#if word.word!.status === 'unknown'}
						<!-- New words -->
						<button
							class={`${buttonStyle} bg-success text-success-content`}
							onclick={() => services.markWordDifficult(uow, word.word!.id)}
						>
							{word.name}
						</button>
					{:else if word.word!.status === 'difficult'}
						<!-- Difficult words -->
						<button
							class={`${buttonStyle} bg-warning text-warning-content`}
							onclick={() => services.markWordKnown(uow, word.word!.id)}
						>
							{word.name}
						</button>
					{:else if word.word!.status === 'known'}
						<!-- Known words -->
						<button
							class={`${buttonStyle}`}
							onclick={() => services.markWordDifficult(uow, word.word!.id)}
						>
							{word.name}
						</button>
					{/if}
				</div>
			{:else}
				<!-- Whitespace and punctuation -->
				<span>{word.name}</span>
			{/if}
		{/each}
	{/if}
</div>

<button class="btn btn-block btn-primary" onclick={() => services.completeText(uow, text!.id)}>
	Complete
</button>
