import react from '@vitejs/plugin-react'
import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // Use the same port as the backend.
  const serverDir = fileURLToPath(new URL('../server', import.meta.url))
  const { PORT } = loadEnv(mode, serverDir, 'PORT')

  return {
    plugins: [react()],
    server: {
      host: true,
      proxy: {
        '/api': {
          target: `http://localhost:${PORT || '5000'}`,
          changeOrigin: true,
        },
                '/socket.io': {
          target: `http://localhost:${PORT || '5000'}`,
          changeOrigin: true,
          ws: true,
        },
      },
    },
  }
})
