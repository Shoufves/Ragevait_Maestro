import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import tailwind from '@tailwindcss/vite'
import { readdirSync, unlinkSync } from 'node:fs'
import { resolve } from 'node:path'

export default defineConfig({
  base: './',
  build: { emptyOutDir: true },
  plugins: [vue(), tailwind(), {
    name: 'current-offline-bundle',
    apply: 'build',
    writeBundle(options, bundle) {
      const assets = resolve(options.dir!, 'assets')
      // Both native wrappers copy the entire directory, including any old hashed chunks.
      for (const entry of readdirSync(assets, {withFileTypes:true})) {
        if (entry.isFile() && /^(?:index|web)-[\w-]+\.(?:css|js)$/.test(entry.name) &&
            !Object.hasOwn(bundle, 'assets/' + entry.name)) {
          unlinkSync(resolve(assets, entry.name))
        }
      }
    },
  }],
})
