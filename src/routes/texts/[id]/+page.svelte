<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { DEFAULT_READER_ID } from '#lib/domain'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let id = $derived(page.params.id!)

	let text = $derived(await services.getText(uow, DEFAULT_READER_ID, id))

	async function complete() {
		await services.completeText(uow, DEFAULT_READER_ID, id)
		await goto(resolve('/texts/[id]/completed', { id }))
	}

	const buttonStyle = 'rounded px-0.5 my-1'
	const statusClasses = {
		unknown: 'bg-success text-success-content',
		known: '',
		difficult: 'bg-warning text-warning-content',
	}
	const nextStatus = {
		unknown: services.markWordKnown,
		known: services.markWordDifficult,
		difficult: services.markWordUnknown,
	}
</script>

{#if !text}
	<p>Loading...</p>
{:else}
	<p class="mb-2 text-sm text-base-content/60" data-testid="text-stats">
		{`${text.unfamiliarCount} unfamiliar · ${text.unfamiliarPercentage}%`}
	</p>
	<div class="mb-6">
		{#each text.words as word (word.id)}
			{#if word.kind === 'newline'}
				<br />
			{:else if word.kind === 'word'}
				<div class="tooltip tooltip-bottom">
					<div class="tooltip-content delay-200">
						<div class="">Word status: {word.word!.status}</div>
					</div>
					<button
						class={`${buttonStyle} ${statusClasses[word.word!.status]}`}
						onclick={() => nextStatus[word.word!.status](uow, DEFAULT_READER_ID, word.word!.id)}
					>
						{word.name}
					</button>
				</div>
			{:else}
				<!-- Whitespace and punctuation -->
				<span>{word.name}</span>
			{/if}
		{/each}
	</div>

	<button class="btn btn-block btn-primary" onclick={complete}>Complete</button>
{/if}
