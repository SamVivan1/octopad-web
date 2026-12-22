import { defineConfig } from 'vite';

// The 3D code is a lazy chunk. Tell the browser about it in the HTML, so it downloads
// alongside the page and not after the main script has run.
const preload3d = {
  name: 'preload-3d',
  transformIndexHtml: {
    order: 'post',
    handler(_, { bundle }) {
      if (!bundle) return [];
      const chunk = Object.values(bundle).find((c) => c.type === 'chunk' && c.facadeModuleId?.endsWith('/src/pad.js'));
      if (!chunk) throw new Error('3D chunk not found');
      return [
        ...[chunk.fileName, ...chunk.imports].map((f) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${f}` }, injectTo: 'head' })),
        { tag: 'link', attrs: { rel: 'preload', as: 'fetch', crossorigin: true, href: './models/switch.stl' }, injectTo: 'head' },
      ];
    },
  },
};

export default defineConfig({
  base: './', // works on the custom domain and under github.io/octopad-web
  build: { chunkSizeWarningLimit: 700 }, // three.js is one lazy chunk
  plugins: [preload3d],
});
