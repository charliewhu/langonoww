import { describe, expect, it } from 'vitest'
import { compareText } from './compareText'

describe('compareText', () => {
	it('orders strings lexicographically', () => {
		expect(compareText('a', 'b')).toEqual(-1)
		expect(compareText('b', 'a')).toEqual(1)
		expect(compareText('a', 'a')).toEqual(0)
	})
})
