<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { DEFAULT_LANGUAGE_CODE } from '#lib/domain'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let id = $derived(page.params.id!)

	let text = $derived(await services.getText(uow, id))

	async function complete() {
		await services.completeText(uow, id)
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
	const maxTooltipTranslations = 5

	function translationLinesFor(wordName: string) {
		const lines: string[] = []
		for (const translation of services.lookupTranslations(uow, DEFAULT_LANGUAGE_CODE, wordName)) {
			const line = translation.format()
			if (lines.includes(line)) continue
			lines.push(line)
			if (lines.length === maxTooltipTranslations) break
		}
		return lines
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
					<div class="tooltip-content delay-200" role="tooltip">
						<div>Word status: {word.word!.status}</div>
						<div class="mt-2 space-y-1 italic">
							{#each translationLinesFor(word.name) as translation (translation)}
								<div>{translation}</div>
							{:else}
								<div>No translation</div>
							{/each}
						</div>
					</div>
					<button
						class={`${buttonStyle} ${statusClasses[word.word!.status]}`}
						onclick={() => nextStatus[word.word!.status](uow, word.word!.id)}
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
