<script lang="ts">
	import { getServices } from '#lib/composition/context'

	const services = getServices()
	let reader = $derived(services.reader.getReader('1:es'))
</script>

<ul>
	{#each reader?.words ?? [] as word (word.id)}
		<li data-testid="word-status">{`${word.name}: ${word.status}`}</li>
	{/each}
</ul>
