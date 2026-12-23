<script lang="ts">
	import * as domain from '#lib/domain'
	import { getServices } from '#lib/app/context'

	const services = getServices()
	const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
	let reader = $derived(services.reader.getReader(spanish))
</script>

<ul>
	{#each reader?.words ?? [] as word (word.id)}
		<li data-testid="word-status">{`${word.name}: ${word.status}`}</li>
	{/each}
</ul>
