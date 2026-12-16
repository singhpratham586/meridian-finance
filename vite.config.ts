import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { copyFileSync, mkdirSync } from 'node:fs'

// Ship CPython alongside the app. No CDN fetch or upload endpoint is required.
mkdirSync('public/runtime',{ recursive:true })
for(const file of ['pyodide.mjs','pyodide-lock.json','pyodide.asm.wasm','pyodide.asm.js','python_stdlib.zip']) {
  copyFileSync('node_modules/pyodide/'+file,'public/runtime/'+file)
}
export default defineConfig({
  plugins:[react()],
  optimizeDeps:{include:['@e965/xlsx','pptxgenjs','echarts/core','echarts/charts','echarts/renderers','echarts/components']},
  worker:{format:'es'},
  build:{
    target:'es2022',chunkSizeWarningLimit:1150,
    rollupOptions:{input:{dashboard:'index.html',pipeline:'pipeline/index.html'}},
  },
  server:{host:'127.0.0.1'},
})
