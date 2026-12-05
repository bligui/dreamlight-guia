import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// Endereço final: https://bligui.github.io/dreamlight-guia/
export default defineConfig({
  site: 'https://bligui.github.io',
  base: '/dreamlight-guia',
  trailingSlash: 'always',
  integrations: [preact()],
  build: { format: 'directory' },
});
