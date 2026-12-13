import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ root: here('.'), publicDir: here('../public'), build: { outDir: here('../dist-egg'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1000 } });
