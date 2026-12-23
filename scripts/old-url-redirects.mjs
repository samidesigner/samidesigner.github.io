// When the site is served from the root (samidesigner.github.io), keep every old
// samidesigner.github.io/samiullah.pk/... link working by writing a small page at
// that old address that sends visitors to the same page at the new one.
// Projects that are switched off (published: false) get one too, leading to the Work page.
import { readdir, mkdir, writeFile, stat, copyFile } from 'node:fs/promises';
import path from 'node:path';
import profile from '../src/data/profile.json' with { type: 'json' };
import projects from '../src/data/projects.json' with { type: 'json' };

const repo = process.env.GITHUB_REPOSITORY || '';
const base = process.env.SITE_BASE || (repo.endsWith('.github.io') ? '/' : profile.site.base || '/');
if (base !== '/') process.exit(0);

const old = (profile.site.oldBase || '').replace(/^\/|\/$/g, '');
if (!old) process.exit(0);
const dist = path.resolve('dist');
const site = profile.site.url.replace(/\/$/, '');

async function walk(dir, rel = '') {
  for (const name of await readdir(dir)) {
    if (rel === '' && name === old) continue;
    const full = path.join(dir, name);
    const r = rel ? `${rel}/${name}` : name;
    if ((await stat(full)).isDirectory()) await walk(full, r);
    else if (name === 'index.html') await page(rel);
  }
}
async function page(rel, to = `/${rel ? rel + '/' : ''}`, at = [old, rel]) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Moved</title>
<meta name="robots" content="noindex"><link rel="canonical" href="${site}${to}">
<meta http-equiv="refresh" content="0; url=${to}">
<script>location.replace(${JSON.stringify(to)} + location.search + location.hash)</script>
</head><body><p>This page has moved to <a href="${to}">${site}${to}</a>.</p></body></html>`;
  const dir = path.join(dist, ...at);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'index.html'), html);
}
await walk(dist);
const hidden = projects.filter((p) => !p.published).map((p) => `work/${p.slug}`);
for (const rel of hidden) { await page(rel, '/work/', [rel]); await page(rel, '/work/', [old, rel]); }
// Old CV link: serve the same file at the old address.
await mkdir(path.join(dist, old, 'resume'), { recursive: true });
await copyFile(path.join(dist, 'resume', 'Sami-Ullah-CV.pdf'), path.join(dist, old, 'resume', 'Sami-Ullah-CV.pdf'));
console.log('redirects: old', old, 'links now point to the site root;', hidden.length, 'hidden projects lead to /work/');
