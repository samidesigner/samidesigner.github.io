// Checks projects.json and profile.json before the site is built.
// If something is wrong (a missing image, a repeated URL), the build stops
// and this message tells you exactly what to fix.

import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const errors = [];
const warnings = [];
const read = async (f) => {
  try { return JSON.parse(await readFile(path.join(ROOT, f), 'utf8')); }
  catch (e) { errors.push(`${f} is not valid JSON: ${e.message}`); return null; }
};
const projects = await read('src/data/projects.json');
const profile = await read('src/data/profile.json');

const hasImage = async (id, name) => {
  const dir = path.join(ROOT, 'assets', 'projects', id);
  if (!existsSync(dir)) return false;
  const files = await readdir(dir);
  return files.some((f) => f.replace(/\.[^.]+$/, '') === name);
};

if (Array.isArray(projects)) {
  const slugs = new Set();
  const ids = new Set();
  for (const p of projects) {
    const where = `Project "${p.title || p.id}"`;
    for (const k of ['id', 'slug', 'title', 'subtitle', 'summary', 'cover', 'sections']) if (!p[k]) errors.push(`${where}: "${k}" is missing`);
    if (ids.has(p.id)) errors.push(`${where}: id "${p.id}" is used twice`);
    if (slugs.has(p.slug)) errors.push(`${where}: slug "${p.slug}" is used twice`);
    ids.add(p.id); slugs.add(p.slug);
    if (p.slug && !/^[a-z0-9-]+$/.test(p.slug)) errors.push(`${where}: slug may only contain lowercase letters, numbers and hyphens`);
    if (!p.published) continue;
    const names = [p.cover?.src, p.card, p.homeImage, ...(p.hero || [])];
    for (const s of p.sections || []) {
      for (const r of s.images || []) {
        const n = typeof r === 'string' ? r : r.src;
        names.push(n);
        if (typeof r === 'string' || !r.alt) warnings.push(`${where}: image "${n}" has no description (alt)`);
      }
      if (s.poster) names.push(s.poster);
      for (const c of s.clips || []) {
        if (c.poster) names.push(c.poster);
        if (!existsSync(path.join(ROOT, 'public', c.src))) errors.push(`${where}: video public/${c.src} not found`);
      }
      if (s.type === 'video' && s.src && !existsSync(path.join(ROOT, 'public', s.src))) errors.push(`${where}: video public/${s.src} not found`);
    }
    for (const n of new Set(names.filter(Boolean))) {
      if (!(await hasImage(p.id, n))) errors.push(`${where}: image "${n}" not found in assets/projects/${p.id}/`);
    }
    for (const r of p.related || []) if (!projects.some((x) => x.id === r && x.published)) warnings.push(`${where}: related project "${r}" does not exist or is hidden`);
  }
}
if (profile) {
  if (!profile.contact?.email) errors.push('profile.json: contact.email is empty');
  if (profile.resume?.file && !existsSync(path.join(ROOT, 'public', profile.resume.file))) errors.push(`profile.json: CV file public/${profile.resume.file} not found`);
}

warnings.forEach((w) => console.warn(`warning: ${w}`));
if (errors.length) {
  console.error(`\nContent check failed:\n${errors.map((e) => `  - ${e}`).join('\n')}\n`);
  process.exit(1);
}
console.log(`content: ${projects?.length ?? 0} projects checked, ${warnings.length} warnings`);
