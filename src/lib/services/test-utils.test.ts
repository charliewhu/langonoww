import { describe, expect, it } from 'vitest'
import * as domain from '#lib/domain'
import { MockUnitOfWork } from './test-utils'

describe('MockUnitOfWork', () => {
	it('exposes only the Reader repository and transaction scope', () => {
		const uow = new MockUnitOfWork()

		expect('dictionaries' in uow).toEqual(false)
	})

	function setup() {
		const uow = new MockUnitOfWork()
		const reader = domain.Reader.create({
			user: domain.User.reconstitute({ id: '1' }),
			language: new domain.Language({ code: 'es', name: 'Spanish' }),
		})
		uow.readers.save(reader)
		return { uow, reader }
	}

	it('rolls back when work throws', async () => {
		const { uow, reader } = setup()

		await expect(
			uow.execute(async (uow) => {
				reader.addText({ title: 'title', content: 'hello world' })
				uow.readers.save(reader)
				throw new Error('boom')
			}),
		).rejects.toThrow('boom')

		expect(uow.readers.get('1:es')?.texts).toHaveLength(0)
	})

	it('keeps work automatically when work resolves', async () => {
		const { uow, reader } = setup()

		await uow.execute(async (uow) => {
			reader.addText({ title: 'title', content: 'hello world' })
			uow.readers.save(reader)
		})

		expect(uow.readers.get('1:es')?.texts).toHaveLength(1)
	})
})
