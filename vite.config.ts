import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' — работает на GitHub Pages при любом имени репозитория (навигация на hash)
export default defineConfig({ plugins: [react()], base: './' })
