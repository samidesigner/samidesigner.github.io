// Builds responsive WebP copies of every image in /assets and records their sizes.
//
// You never need to edit this file. Put images in /assets/projects/<project-slug>/
// (PNG, JPG or WebP, ideally 2400px wide or less) and this script creates the
// smaller versions the website needs. It runs automatically before every build.

import { readdir, mkdir, stat, writeFile, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SRC = path.join(ROOT, 'assets');
const OUT = path.join(ROOT, 'public', 'img');
const DATA = path.join(ROOT, 'src', 'data', 'images.generated.json');
const WIDTHS = [480, 960, 1600, 2400];
const EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (EXT.has(path.extname(entry.name).toLowerCase())) out.push(full);
  }
  return out;
}

const files = await walk(SRC);
const manifest = {};
let made = 0;

await Promise.all(
  files.map(async (file) => {
    const rel = path.relative(SRC, file).replace(/\\/g, '/');
    const key = rel.replace(/\.[^.]+$/, ''); // e.g. projects/fernwell/case-01
    const meta = await sharp(file).metadata();
    const w = meta.width;
    const h = meta.height;
    const widths = [...new Set([...WIDTHS.filter((x) => x < w), Math.min(w, 2400)])].sort((a, b) => a - b);
    const srcTime = (await stat(file)).mtimeMs;
    await mkdir(path.join(OUT, path.dirname(key)), { recursive: true });
    for (const width of widths) {
      const target = path.join(OUT, `${key}-${width}.webp`);
      if (existsSync(target) && (await stat(target)).mtimeMs >= srcTime) continue;
      made++;
      // Full-size WebP sources are copied as they are, so they are never compressed twice.
      if (width === w && path.extname(file).toLowerCase() === '.webp') {
        await copyFile(file, target);
        continue;
      }
      await sharp(file)
        .resize({ width, withoutEnlargement: true })
        .webp({ quality: 88, effort: 4, smartSubsample: true })
        .toFile(target);
    }
    manifest[key] = { w, h, widths };
  })
);

const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
await mkdir(path.dirname(DATA), { recursive: true });
await writeFile(DATA, JSON.stringify(sorted, null, 1));
console.log(`images: ${files.length} sources, ${made} new files written`);
