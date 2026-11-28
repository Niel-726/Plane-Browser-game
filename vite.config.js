import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    preserveSymlinks: true,
  },
  server: {
    port: 5173,
    // If 5173 is already in use, Vite moves to the next free port instead of
    // failing to start — friendlier for a fresh clone with other projects open.
    strictPort: false,
  },
})
