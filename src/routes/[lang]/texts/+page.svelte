<script lang="ts">
	import { resolve } from '$app/paths'
	import { page } from '$app/state'
	import { languageScope } from '#lib/app/languageScope'
	import { getServices } from '#lib/composition/context'
	import { getTextUnfamiliarStats } from '#lib/services'

	const services = getServices()
	let scope = $derived(languageScope(page.params.lang))
	let languageCode = $derived(scope.languageCode)
	let readerId = $derived(scope.readerId)
	let reader = $derived(services.reader.getReader(readerId))

	function formatDate(timestamp: number) {
		return new Date(timestamp).toLocaleDateString()
	}
</script>

<a href={resolve('/[lang]/texts/add', { lang: languageCode })} class="link">Add Text</a>

{#if !reader}
	<p class="text-center text-base-content/50">Loading texts...</p>
{:else if !reader.texts}
	<p class="text-center text-base-content/50">
		No texts yet.
		<a href={resolve('/[lang]/texts/add', { lang: languageCode })} class="link">
			Add your first text
		</a>
		.
	</p>
{:else}
	<ul class="list">
		{#each reader.texts as row (row.id)}
			{@const stats = getTextUnfamiliarStats(row)}
			<li class="list-row">
				<div>
					<a
						href={resolve('/[lang]/texts/[id]', { lang: languageCode, id: row.id })}
						class="link link-hover"
					>
						{row.title}
					</a>
					<p class="text-sm text-base-content/60">
						{`${stats.unfamiliarCount} unfamiliar · ${stats.unfamiliarPercentage}%`}
					</p>
					{#if row.completed}
						<p class="mt-1">
							<span class="badge badge-sm badge-success">
								{`Completed · ${formatDate(row.lastCompletedAt!)}`}
							</span>
						</p>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{/if}
