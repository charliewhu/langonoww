import { describe, expect, it } from 'vitest'
import { lintRuleLines } from '../test-utils/eslint'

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

	it('rejects explicit annotations on getters and setters', async () => {
		const source = [
			'class Person {',
			'\tget name(): string {',
			"\t\treturn 'Ada'",
			'\t}',
			'\tset name(value: string): void {',
			'\t\tvoid value',
			'\t}',
			'\tget age() {',
			'\t\treturn 1',
			'\t}',
			'\tset age(value: number) {',
			'\t\tvoid value',
			'\t}',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([2, 5])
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
			'\tget label(): string',
			'\tset label(value: string)',
			'}',
			'type Callback = (value: number) => string',
			'declare function overloaded(value: string): string',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([])
	})

	it('allows ambient, abstract, overload and other signature-only contexts', async () => {
		const source = [
			'declare const ambientCallback: (value: number) => number',
			'declare class AmbientClass {',
			'\tmethod(value: string): string',
			'}',
			'abstract class Base {',
			'\tabstract method(value: string): string',
			'\tabstract get name(): string',
			'}',
			'class Overloaded {',
			'\tmethod(value: string): string',
			'\tmethod(value: number): number',
			'\tmethod(value: string | number) {',
			'\t\treturn value',
			'\t}',
			'}',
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
			'class Parser {',
			'\tparse(value: string): number',
			'\tparse(value: string | number): string | number {',
			'\t\treturn value',
			'\t}',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([8, 13])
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

	it('allows recursive inference annotations with a leading explanatory comment', async () => {
		const source = [
			'// Recursive self-reference prevents TypeScript from inferring the return type.',
			'function flatten(items: unknown[]): unknown[] {',
			'\treturn items.flatMap((item) =>',
			'\t\tArray.isArray(item) ? flatten(item) : item,',
			'\t)',
			'}',
			'// Recursive inference requires an explicit return type.',
			'const walk = (node: TreeNode): number => node.children.reduce((sum, child) => sum + walk(child), 1)',
			'// recursive inference: annotation breaks the circular type',
			'const depth = (node: TreeNode): number => node.children.length',
			'/* Recursive inference needs an explicit return type. */',
			'function multiline(',
			'\titems: unknown[],',
			'): unknown[] {',
			'\treturn items',
			'}',
			'/* Recursive self-reference prevents TypeScript',
			' * from inferring the return type. */',
			'const multilineWalk = (',
			'\tnode: TreeNode,',
			'): number => node.children.length',
			'type TreeNode = { children: TreeNode[] }',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([])
	})

	it('rejects recursive inference comments that are not adjacent leading explanations', async () => {
		const source = [
			'/* recursive inference */',
			'function bare(items: unknown[]): unknown[] {',
			'\treturn items',
			'}',
			'// Not recursive inference because annotation is unnecessary.',
			'function negated(items: unknown[]): unknown[] {',
			'\treturn items',
			'}',
			'// Recursive inference is not required because annotation is unnecessary.',
			'function negatedRequirement(items: unknown[]): unknown[] {',
			'\treturn items',
			'}',
			'function trailing(items: unknown[]): unknown[] {',
			'\treturn items',
			'} // Recursive inference requires an explicit return type.',
			'function inBody(items: unknown[]): unknown[] { /* Recursive inference requires an explicit return type. */',
			'\treturn items',
			'}',
			'// Recursive inference requires an explicit return type.',
			'',
			'function separated(items: unknown[]): unknown[] {',
			'\treturn items',
			'}',
			'function inBodyNextLine(items: unknown[]): unknown[] {',
			'\t// Recursive inference requires an explicit return type.',
			'\treturn items',
			'}',
		].join('\n')

		expect(await lintRuleLines('src/lib/example.ts', source, RULE_ID)).toEqual([
			2, 6, 10, 13, 16, 21, 24,
		])
	})

	it('applies to tests, scripts and Svelte component scripts', async () => {
		const source = 'function explicitlyTyped(): number {\n\treturn 1\n}\n'

		expect(await lintRuleLines('src/lib/__tests__/example.test.ts', source, RULE_ID)).toEqual([1])
		expect(await lintRuleLines('scripts/example.ts', source, RULE_ID)).toEqual([1])

		const svelteSource = `<script lang="ts">
	function explicitlyTyped(): number {
		return 1
	}
	const arrow = (): void => {}
</script>

<p>{explicitlyTyped()}</p>
`

		expect(await lintRuleLines('src/routes/AppShell.svelte', svelteSource, RULE_ID)).toEqual([2, 5])
	})
})
