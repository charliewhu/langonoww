<script lang="ts">
	import { goto } from '$app/navigation'
	import { resolve } from '$app/paths'
	import { page } from '$app/state'

	import { DEFAULT_USER_ID, readerIdFor } from '#lib/domain'
	import { getUow } from '#lib/runtime/context'
	import * as services from '#lib/services'

	const uow = getUow()
	let lang = $derived(page.params.lang!)
	let readerId = $derived(readerIdFor(DEFAULT_USER_ID, lang))

	let title = $state('')
	let content = $state('')

	async function addText(event: Event) {
		event.preventDefault()
		await services.createText(uow, readerId, { title, content })
		await goto(resolve('/[lang]/texts', { lang }))
	}
</script>

<div class="mb-4">
	<a href={resolve('/[lang]/texts', { lang })} class="link text-base-content/50 link-hover">
		Back to texts
	</a>
</div>

<div>
	<h1 class="mb-4 text-3xl font-bold">Add Text</h1>

	<form onsubmit={addText}>
		<fieldset class="fieldset">
			<label class="fieldset-legend" for="title">Title</label>
			<input
				type="text"
				class="input w-full"
				id="title"
				placeholder="Le Petit Prince"
				bind:value={title}
			/>
		</fieldset>
		<fieldset class="fieldset">
			<label class="fieldset-legend" for="content">Content</label>
			<textarea
				class="textarea h-24 w-full"
				id="content"
				placeholder="Lorsque j'avais six ans j'ai vu..."
				bind:value={content}></textarea>
		</fieldset>
		<button type="submit" class="btn btn-block btn-primary">Create</button>
	</form>
</div>
