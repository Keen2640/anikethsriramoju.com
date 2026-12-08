import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// BASE_PATH is set by the GitHub Pages workflow: "/anikethsriramoju.com/" while the site is served from
// keen2640.github.io, and "/" once the custom domain is connected.
export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [react()],
})
