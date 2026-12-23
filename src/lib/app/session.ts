import * as domain from '#lib/domain'
import * as readingSchema from '#lib/adapters/reading/schema'

const USER_STORAGE_KEY = 'langonoww.user'
const LEGACY_USER_ID = '1'

function readStoredUserId() {
	try {
		const stored = globalThis.localStorage?.getItem(USER_STORAGE_KEY)
		return stored && stored.trim() !== '' ? stored : undefined
	} catch {
		return undefined
	}
}

function storeUserId(userId: string) {
	try {
		globalThis.localStorage?.setItem(USER_STORAGE_KEY, userId)
	} catch {
		return
	}
}

async function hasExistingLegacyReadingData() {
	try {
		return await readingSchema.hasExistingLocalReadingData()
	} catch {
		return false
	}
}

export async function resolveCurrentUser() {
	const storedId = readStoredUserId()
	if (storedId !== undefined) return domain.User.reconstitute({ id: storedId })

	const hasLegacyReadingData = await hasExistingLegacyReadingData()
	const user = hasLegacyReadingData
		? domain.User.reconstitute({ id: LEGACY_USER_ID })
		: domain.User.create()
	storeUserId(user.id)
	return user
}
