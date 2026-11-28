import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'node:path'

export default defineConfig(({ mode }) => {
  const isProd = mode === 'production'
  return {
    plugins: [vue()],
    base: isProd ? '/micro/dashboard-subapp/' : '/',
    resolve: {
      alias: { '@': path.resolve(__dirname, 'src') }
    },
    server: {
      port: 8003,
      strictPort: true,
      host: '0.0.0.0',
      cors: true,
      origin: 'http://localhost:8003',
      headers: { 'Access-Control-Allow-Origin': '*' }
    },
    build: {
      target: 'es2020',
      outDir: 'dist',
      sourcemap: false
    }
  }
})
