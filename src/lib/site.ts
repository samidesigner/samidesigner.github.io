import profileData from '../data/profile.json';
import projectsData from '../data/projects.json';
import images from '../data/images.generated.json';
import { existsSync } from 'node:fs';

export const profile = profileData;

export type ImageRef = string | { src: string; alt?: string; caption?: string };
export interface Section {
  type: 'text' | 'gallery' | 'video' | 'statement' | 'palette';
  label?: string;
  title?: string;
  text?: string;
  body?: string[];
  layout?: 'grid' | 'row' | 'stack' | 'tall' | 'full';
  cols?: number;
  images?: ImageRef[];
  src?: string;
  poster?: string;
  ratio?: string;
  size?: 'phone' | 'wide'; // column width of a sideways row: phone screens or slides
  clips?: { src: string; poster?: string; ratio?: string; label?: string }[]; // short silent films side by side
  loop?: boolean; // short silent film that plays by itself while on screen
  bg?: string; // colour behind a full-width film
  quote?: string;
  colors?: { name: string; hex: string; note?: string }[];
}
export interface Project {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  client: string;
  type: string;
  year: number;
  categories: string[];
  tags: string[];
  summary: string;
  role: string;
  deliverables: string[];
  tools: string[];
  featured: boolean;
  order: number;
  published: boolean;
  accent: string;
  cover: { src: string; alt: string };
  coverFull?: boolean; // cover runs edge to edge on the project page
  card?: string;
  homeImage?: string;
  homeFill?: string;
  hero?: string[];
  sections: Section[];
  related: string[];
}

/** Adds the site base path (e.g. /samiullah.pk/) to an internal link. */
export function url(path = ''): string {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  if (/^(https?:|mailto:|tel:|#)/.test(path)) return path;
  const clean = path.replace(/^\//, '');
  return `${base}/${clean}`;
}

export interface ImageData {
  key: string;
  w: number;
  h: number;
  widths: number[];
  src: string;
  srcset: string;
}

/** Looks up an image. `key` is relative to /assets, e.g. "projects/fernwell/case-01". */
export function image(key: string): ImageData {
  const data = (images as Record<string, { w: number; h: number; widths: number[] }>)[key];
  if (!data) throw new Error(`Image not found: assets/${key} (check the file name in projects.json)`);
  const srcset = data.widths.map((w) => `${url(`img/${key}-${w}.webp`)} ${w}w`).join(', ');
  const mid = data.widths.find((w) => w >= 960) ?? data.widths[data.widths.length - 1];
  return { key, ...data, src: url(`img/${key}-${mid}.webp`), srcset };
}

export function largest(key: string): string {
  const d = image(key);
  return url(`img/${key}-${d.widths[d.widths.length - 1]}.webp`);
}

/** Is there a lighter version of this film for phones ("name-sm.mp4")? */
export const hasSmall = (src: string) => existsSync(`public/${src.replace(/\.mp4$/, '-sm.mp4')}`);

export function projectImage(p: Project, ref: ImageRef) {
  const r = typeof ref === 'string' ? { src: ref } : ref;
  const img = image(`projects/${p.id}/${r.src}`);
  return { ...img, alt: r.alt ?? `${p.title}, image`, caption: r.caption };
}

export const projects: Project[] = (projectsData as Project[])
  .filter((p) => p.published)
  .sort((a, b) => a.order - b.order);

export const featured = projects.filter((p) => p.featured);

export function projectUrl(p: Project) {
  return url(`work/${p.slug}/`);
}

export function categoriesInUse(): string[] {
  const preferred = ['Brand Identity', 'Print & Packaging', 'Campaigns', 'Social Media', 'Exhibition', 'Editorial', 'UI/UX', 'Web Design', 'Presentations', 'Motion'];
  const used = new Set(projects.flatMap((p) => p.categories));
  return [...preferred.filter((c) => used.has(c)), ...[...used].filter((c) => !preferred.includes(c))];
}

export const slugify = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

export function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function byId(id: string) {
  return projects.find((p) => p.id === id);
}
