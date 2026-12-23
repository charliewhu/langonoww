import { defineConfig } from 'vite'

export default defineConfig({
	build: {
		ssr: 'src/lib/app/server/productionEntry.ts',
		outDir: 'build',
		emptyOutDir: false,
		target: 'node22',
		minify: false,
		rollupOptions: {
			output: {
				entryFileNames: 'productionEntry.js',
				format: 'es',
			},
		},
	},
	ssr: {
		target: 'node',
	},
})
