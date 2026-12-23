import { describe, expect, it, vi } from 'vitest'
import * as domain from '#lib/domain'
import { createTestServices } from '#lib/test-utils/services'

const spanish = new domain.Language({ code: 'es', name: 'Spanish' })
const french = new domain.Language({ code: 'fr', name: 'French' })

describe('ensure Reader', () => {
	it('returns no Reader until ensured, then creates and saves it only once', async () => {
		const persist = vi.fn(async () => {})
		const { services, store } = createTestServices({ persist })
		store.delRow('readers', '1:es')

		expect(services.reader.getReader(spanish)).toBeUndefined()

		const created = await services.reader.ensureReader(spanish)

		expect(created.id).toEqual('1:es')
		expect(services.reader.getReader(spanish)?.id).toEqual('1:es')
		expect(persist).toHaveBeenCalledTimes(1)

		await services.reader.ensureReader(spanish)

		expect(persist).toHaveBeenCalledTimes(1)
		expect(services.reader.getReader(spanish)?.id).toEqual('1:es')
	})

	it('creates the Reader for the current User', async () => {
		const user = domain.User.reconstitute({ id: '42' })
		const { services } = createTestServices({ user })

		const created = await services.reader.ensureReader(french)

		expect(created.id).toEqual('42:fr')
		expect(created.user.id).toEqual('42')
		expect(services.reader.getReader(french)?.id).toEqual('42:fr')
	})

	it('does not overwrite Texts, Words, statuses, Seen counts or completions on duplicate ensure', async () => {
		const { services } = createTestServices()
		const text = await services.text.createText(spanish, {
			title: 'title',
			content: 'hola amigo hola',
		})
		const amigo = text.words.find((textWord) => textWord.name === 'amigo')!.word!
		await services.word.markWordDifficult(spanish, amigo.id)
		await services.text.completeText(spanish, text.id)

		await services.reader.ensureReader(spanish)
		await services.reader.ensureReader(spanish)

		const reader = services.reader.getReader(spanish)!
		expect(
			reader.texts.map((savedText) => [
				savedText.title,
				savedText.completed,
				savedText.completionCount,
			]),
		).toEqual([['title', true, 1]])
		expect(reader.words.map((word) => [word.name, word.status, word.seenCount])).toEqual([
			['hola', 'known', 2],
			['amigo', 'difficult', 2],
		])
	})

	it('creates a Reader defensively when creating a Text for a Language with no Reader yet', async () => {
		const { services } = createTestServices()

		expect(services.reader.getReader(french)).toBeUndefined()

		const text = await services.text.createText(french, { title: 'fr', content: 'bonjour' })

		expect(text.title).toEqual('fr')
		expect(services.reader.getReader(french)?.texts.map((savedText) => savedText.title)).toEqual([
			'fr',
		])
	})
})
