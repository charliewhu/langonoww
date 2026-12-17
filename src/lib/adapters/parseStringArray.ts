export function parseStringArray(raw: unknown) {
	if (typeof raw !== 'string' || raw.length === 0) return undefined
	try {
		const parsed: unknown = JSON.parse(raw)
		if (Array.isArray(parsed) && parsed.every((value) => typeof value === 'string')) {
			return parsed
		}
	} catch {
		// malformed value
	}
	return undefined
}
