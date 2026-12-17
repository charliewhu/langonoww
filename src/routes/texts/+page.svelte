<script lang="ts">
	import { resolve } from '$app/paths'
	import * as services from '#lib/services'
	import { getUow } from '#lib/runtime/context'

	const uow = getUow()
	let reader = $derived(services.getReader(uow, '1'))

	function formatDate(timestamp: number | undefined) {
		if (timestamp === undefined) return ''
		return new Date(timestamp).toLocaleDateString()
	}
</script>

<a href={resolve('/texts/add')} class="link">Add Text</a>

{#if !reader}
	<p class="text-center text-base-content/50">Loading texts...</p>
{:else if !reader.texts}
	<p class="text-center text-base-content/50">
		No texts yet. <a href={resolve('/texts/add')} class="link">Add your first text</a>
		.
	</p>
{:else}
	<ul class="list">
		{#each reader.texts as row (row.id)}
			<li class="list-row">
				<div>
					<a href={resolve('/texts/[id]', { id: row.id })} class="link link-hover">{row.title}</a>
					<p class="text-sm text-base-content/60">
						{`${row.unfamiliarCount} unfamiliar · ${row.unfamiliarPercentage}%`}
					</p>
					{#if row.completed}
						<p class="mt-1">
							<span class="badge badge-sm badge-success">
								{`Completed · ${formatDate(row.lastCompletedAt ?? row.firstCompletedAt)}`}
							</span>
						</p>
					{/if}
				</div>
			</li>
		{/each}
	</ul>
{/if}
