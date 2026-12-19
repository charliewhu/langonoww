import { resolve } from 'node:path'
import { ESLint } from 'eslint'

const eslint = new ESLint({ cwd: process.cwd() })

export async function lintRuleLines(filePath: string, source: string, ruleId: string) {
	const [result] = await eslint.lintText(source, {
		filePath: resolve(process.cwd(), filePath),
	})
	return result.messages
		.filter((message) => message.ruleId === ruleId)
		.map((message) => message.line)
}
