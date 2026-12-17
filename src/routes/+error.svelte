<script lang="ts">
	import { page } from '$app/state'
</script>

<div class="py-12 text-center">
	{#if page.status === 404}
		<h1 class="mb-2 text-3xl font-bold">Not found</h1>
		<p class="text-base-content/60">This page or Language is not available.</p>
	{:else}
		<h1 class="mb-2 text-3xl font-bold">Something went wrong</h1>
		<p class="text-base-content/60">{page.error?.message}</p>
	{/if}
</div>
