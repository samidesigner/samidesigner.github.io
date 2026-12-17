// Site settings come from src/data/profile.json (site.url and site.base),
// so moving to a custom domain later only means editing that file.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import profile from './src/data/profile.json' with { type: 'json' };

export default defineConfig({
  site: profile.site.url,
  base: profile.site.base || '/',
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (page) => !page.includes('/404') })],
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
});
