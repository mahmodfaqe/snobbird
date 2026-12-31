import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

const here = import.meta.dirname;
/** Files that nobody needs without a connection: pictures for links and home screens, the licences, and what search engines read. */
const OUTSIDE = /^((og|icon|touch|shot)-.*|licenses\.txt|CNAME|robots\.txt|sitemap\.xml|google.*\.html)$/;

/** Tells the worker in src/app/sw.ts which files there are, with a version made from their contents. */
function offline(): Plugin {
  return {
    name: 'offline',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const worker = bundle['sw.js'];
        if (worker?.type !== 'chunk') return this.error('sw.js was not built');
        const files: string[] = [];
        const hash = createHash('sha256');
        const add = (name: string, content: string | Uint8Array): void => {
          files.push(name);
          hash.update(name).update(content);
        };
        for (const name of Object.keys(bundle).sort()) {
          const part = bundle[name];
          if (part !== worker) add(name, part.type === 'chunk' ? part.code : part.source);
        }
        for (const name of readdirSync(resolve(here, 'public')).sort()) {
          if (!OUTSIDE.test(name)) add(name, readFileSync(resolve(here, 'public', name)));
        }
        const version = hash.update(worker.code).digest('hex').slice(0, 12);
        worker.code = `const FILES=${JSON.stringify(files)},VERSION="${version}";\n${worker.code}`;
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [offline()],
  build: {
    target: ['chrome90', 'edge90', 'firefox90', 'safari15', 'ios15'],
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      input: {
        main: resolve(here, 'index.html'),
        veldrah: resolve(here, 'veldrah/index.html'),
        lost: resolve(here, '404.html'),
        sw: resolve(here, 'src/app/sw.ts'),
      },
      output: {
        // the worker has to keep its name and its place above the pages it serves
        entryFileNames: ({ name }) => (name === 'sw' ? 'sw.js' : 'assets/[name]-[hash].js'),
        codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three/ }] },
      },
    },
  },
});
