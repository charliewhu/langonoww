import { describe, expect, it } from 'vitest'
import { lintRuleLines } from './test-utils/eslint'

const RULE_ID = 'langonoww/no-explicit-function-return-type'

describe('no explicit function return type lint rule', () => {
	it('rejects return annotations on function declarations', async () => {
		const source = ['function greet(name: string): string {', '\treturn `hi ${name}`', '}'].join(
			'\n',
		)

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([1])
	})

	it('rejects return annotations on function expressions, arrows and methods', async () => {
		const source = [
			'const greet = function (name: string): string {',
			'\treturn name',
			'}',
			'const shout = (name: string): string => name.toUpperCase()',
			'const concise = async (): Promise<void> => {}',
			'const object = {',
			'\tmethod(value: number): number {',
			'\t\treturn value',
			'\t},',
			'}',
			'class Greeter {',
			'\tgreet(name: string): string {',
			'\t\treturn name',
			'\t}',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([1, 4, 5, 7, 12])
	})

	it('allows inferred functions and interface or type signatures', async () => {
		const source = [
			'function greet(name: string) {',
			'\treturn name',
			'}',
			'const shout = (name: string) => name.toUpperCase()',
			'interface Greeter {',
			'\tgreet(name: string): string',
			'\t(value: number): number',
			'\tnew (name: string): Greeter',
			'\treadonly name: string',
			'}',
			'type Callback = (value: number) => string',
			'declare function overloaded(value: string): string',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([])
	})

	it('allows function overload signatures but rejects annotated implementations', async () => {
		const source = [
			'function parse(value: string): number',
			'function parse(value: number): string',
			'function parse(value: string | number) {',
			'\treturn typeof value === "string" ? value.length : String(value)',
			'}',
			'function bad(value: string): string',
			'function bad(value: number): number',
			'function bad(value: string | number): string | number {',
			'\treturn value',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([8])
	})

	it('allows type predicate return annotations', async () => {
		const source = [
			'function isString(value: unknown): value is string {',
			'\treturn typeof value === "string"',
			'}',
			'function assertString(value: unknown): asserts value is string {',
			'\tif (typeof value !== "string") throw new Error("not a string")',
			'}',
			'const isNumber = (value: unknown): value is number => typeof value === "number"',
			'const assertNumber = (value: unknown): asserts value is number => {',
			'\tif (typeof value !== "number") throw new Error("not a number")',
			'}',
			'interface Guard {',
			'\tisString(value: unknown): value is string',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([])
	})

	it('allows recursive inference annotations with a nearby explanatory comment', async () => {
		const source = [
			'// Recursive inference requires an explicit return type.',
			'function flatten(items: unknown[]): unknown[] {',
			'\treturn items.flatMap((item) =>',
			'\t\tArray.isArray(item) ? flatten(item) : item,',
			'\t)',
			'}',
			'// recursive inference: annotation breaks the circular type',
			'const walk = (node: TreeNode): number => node.children.reduce((sum, child) => sum + walk(child), 1)',
			'const depth = (node: TreeNode): number => /* recursive inference */ node.children.length',
			'type TreeNode = { children: TreeNode[] }',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([])
	})

	it('rejects recursive-looking annotations without an adjacent recursive inference comment', async () => {
		const source = [
			'// This comment does not justify the annotation.',
			'function flatten(items: unknown[]): unknown[] {',
			'\treturn items.flatMap((item) =>',
			'\t\tArray.isArray(item) ? flatten(item) : item,',
			'\t)',
			'}',
			'',
			'// recursive inference comment is too far away',
			'',
			'const walk = (node: TreeNode): number => node.children.length',
			'type TreeNode = { children: TreeNode[] }',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([2, 10])
	})

	it('applies to tests, scripts and Svelte component scripts', async () => {
		const source = 'function explicitlyTyped(): number {\n\treturn 1\n}\n'

		expect(await lintRuleLines('src/lib/example.test.ts', source, RULE_ID)).toEqual([1])
		expect(await lintRuleLines('scripts/example.ts', source, RULE_ID)).toEqual([1])

		const svelteSource = `<script lang="ts">
	function explicitlyTyped(): number {
		return 1
	}
	const arrow = (): void => {}
</script>

<p>{explicitlyTyped()}</p>
`

		expect(await lintRuleLines('src/lib/app/AppShell.svelte', svelteSource, RULE_ID)).toEqual([
			2, 5,
		])
	})
})
