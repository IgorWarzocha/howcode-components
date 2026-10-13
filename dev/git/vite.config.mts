import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const root = fileURLToPath(new URL('.', import.meta.url))

export default defineConfig({
  root,
  plugins: [react(), tailwindcss()],
  resolve: {
    // Only public package subpaths are mapped, inside their owning workspace.
    alias: [
      { find: /^@howaboua\/howcode-git\/(.+)$/, replacement: `${root}../../packages/git/src/$1` },
      { find: /^@howaboua\/howcode-sdk\/(.+)$/, replacement: `${root}../../packages/sdk/src/$1` },
    ],
    dedupe: ['react', 'react-dom', '@tanstack/react-query'],
  },
  server: {
    host: '127.0.0.1',
    port: 5184,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5185',
        headers: { 'x-harness-token': process.env.GIT_HARNESS_TOKEN ?? '' },
      },
    },
  },
  build: { outDir: '../../node_modules/.cache/git-harness/frontend', emptyOutDir: true },
})
