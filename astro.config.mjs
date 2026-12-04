import { defineConfig } from 'astro/config';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://fareedfauzi.github.io',
  base: '/offensive-ai-intel',
  output: 'static',
  trailingSlash: 'always',
  vite: { plugins: [tailwind()] },
});
