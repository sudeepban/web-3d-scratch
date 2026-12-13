import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const net = { host: true, port: 8082, strictPort: true };
export default defineConfig({ root: here('.'), publicDir: false, server: net, preview: net, build: { outDir: here('../dist-deep'), emptyOutDir: true, target: 'es2022', chunkSizeWarningLimit: 1000 } });
