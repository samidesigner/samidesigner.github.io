// Site settings come from src/data/profile.json (site.url and site.base),
// so moving to a custom domain later only means editing that file.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import profile from './src/data/profile.json' with { type: 'json' };

// When the repository is the user site (samidesigner.github.io) the site is served
// from the root; otherwise it uses site.base from profile.json (/samiullah.pk).
const repo = process.env.GITHUB_REPOSITORY || '';
const base = process.env.SITE_BASE || (repo.endsWith('.github.io') ? '/' : profile.site.base || '/');

export default defineConfig({
  site: profile.site.url,
  base,
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'always' },
  integrations: [sitemap({ filter: (page) => !page.includes('/404') })],
  prefetch: { prefetchAll: false, defaultStrategy: 'hover' },
  devToolbar: { enabled: false },
});
