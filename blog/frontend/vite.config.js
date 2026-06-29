import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  plugins: [react()],
  // Base relativa: las url() de las fuentes en el CSS quedan relativas al
  // propio index.css. Asi resuelven igual en la raiz (lab) que bajo un prefijo
  // como /44189119/static/app/ (NAP), sin necesidad de un build distinto.
  base: "./",
  build: {
    outDir: "../static/app",
    emptyOutDir: true,
    assetsDir: ".",
    cssCodeSplit: false,
    rollupOptions: {
      // El HTML real lo sirve Go desde templates/index.html. Usar el JS como
      // entry evita que Vite emita un index.html con rutas absolutas en Windows.
      input: "src/main.jsx",
      output: {
        entryFileNames: "index.js",
        chunkFileNames: "[name].js",
        assetFileNames: (assetInfo) => {
          const name = assetInfo.names?.[0] ?? assetInfo.name ?? ""
          if (name.endsWith(".css")) return "index.css"
          // Fuentes self-hosted y demas assets conservan su nombre, en /fonts
          return "fonts/[name][extname]"
        },
      },
    },
  },
})
