<script lang="ts">
	import { resolve } from '$app/paths'
	import * as services from '#lib/services/index.js'
	import { uow } from '#lib/services/uow.svelte.js'

	let reader = $derived(services.getReader(uow, '1'))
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
				<a href={resolve('/texts/[id]', { id: row.id })} class="link link-hover">{row.title}</a>
			</li>
		{/each}
	</ul>
{/if}
