import path from "path"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vitest/config"
import { inspectAttr } from 'kimi-plugin-inspect-react'

// https://vite.dev/config/
export default defineConfig({
  base: '/',
  plugins: [inspectAttr(), react()],
  server: {
    host: '0.0.0.0',
    port: 7100,
    // Igual que Netlify: /api/ usa el backend sin duplicar /api/v1.
    // VITE_API_URL=/api/v1 funciona en desarrollo y en producción.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    include: ["src/**/*.test.{ts,tsx}"],
    coverage: {
      provider: "v8",
      // Mantener también los reportes JSON/Clover ya usados por el proyecto.
      reporter: ["text", "html", "lcov", "json", "clover"],
      // Medir el código de la aplicación, sin scripts de mantenimiento ni
      // componentes UI genéricos que no representan lógica de negocio propia.
      include: ["src/**/*.{ts,tsx}"],
      exclude: [
        "src/**/*.test.{ts,tsx}",
        "src/**/*.d.ts",
        "src/components/ui/**",
        "src/main.tsx",
        "src/App.tsx",
      ],
    },
  },
});
