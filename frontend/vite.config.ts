import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { pageHeads } from './seo'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), pageHeads()],
})
