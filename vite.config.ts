import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: ['chrome90', 'edge90', 'firefox90', 'safari15', 'ios15'],
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        veldrah: resolve(import.meta.dirname, 'veldrah/index.html'),
        lost: resolve(import.meta.dirname, '404.html'),
      },
      output: {
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] },
      },
    },
  },
});
