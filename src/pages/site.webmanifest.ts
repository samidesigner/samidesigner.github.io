import type { APIRoute } from 'astro';
import profile from '../data/profile.json';
export const GET: APIRoute = () => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return new Response(
    JSON.stringify({
      name: profile.site.title,
      short_name: profile.name,
      start_url: `${base}/`,
      display: 'standalone',
      background_color: profile.site.themeColor,
      theme_color: profile.site.themeColor,
      icons: [
        { src: `${base}/icon-192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${base}/icon-512.png`, sizes: '512x512', type: 'image/png' },
      ],
    }),
    { headers: { 'Content-Type': 'application/manifest+json' } }
  );
};
