import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { PAGES, withHead } from './seo'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), { name: 'dev-head', apply: 'serve', transformIndexHtml: html => withHead(html, PAGES[0]) }],
})
