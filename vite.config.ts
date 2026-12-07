import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => ({
  base: './',
  // Local reference models under public/ref are for comparison in the editor.
  publicDir: mode === 'pages' ? false : 'public',
  server: { port: 5173 },
}));
