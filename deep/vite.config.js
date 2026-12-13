import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ root: here('.'), publicDir: false, build: { outDir: here('../dist-deep'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1000 } });
