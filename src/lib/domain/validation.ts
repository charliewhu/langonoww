export function assertNonEmptyString(value: unknown, field: string): asserts value is string {
	if (typeof value !== 'string' || value.trim() === '') {
		throw new Error(`Invalid ${field}`)
	}
}

export function assertPresentString(value: unknown, field: string): asserts value is string {
	if (typeof value !== 'string' || value.length === 0) {
		throw new Error(`Invalid ${field}`)
	}
}

export function assertArray(value: unknown, field: string): asserts value is readonly unknown[] {
	if (!Array.isArray(value)) {
		throw new Error(`Invalid ${field}`)
	}
}

export function assertUniqueIds(items: readonly { id: string }[], field: string) {
	const ids = new Set<string>()
	for (const item of items) {
		if (ids.has(item.id)) throw new Error(`Duplicate ${field} id: ${item.id}`)
		ids.add(item.id)
	}
}

export function assertOptionalTimestamp(
	value: unknown,
	field: string,
): asserts value is number | undefined {
	if (value === undefined) return
	if (typeof value !== 'number' || !Number.isFinite(value)) {
		throw new Error(`Invalid ${field}`)
	}
}

export function assertStringArray(
	value: unknown,
	field: string,
): asserts value is readonly string[] {
	if (
		!Array.isArray(value) ||
		!value.every((item) => typeof item === 'string' && item.length > 0)
	) {
		throw new Error(`Invalid ${field}`)
	}
}

export function assertOrder(order: unknown, field: string): asserts order is number {
	if (typeof order !== 'number' || !Number.isInteger(order) || order < 0) {
		throw new Error(`Invalid ${field}`)
	}
}
