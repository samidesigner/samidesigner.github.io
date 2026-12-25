// What a visitor can ask for. The same six words are used on the home page wall
// ("What do you need?"), in the footer and in the contact form, and in the form each
// one is answered with a project. `bg` is the paper colour behind it, `at` the part of the
// picture to keep when it is cropped.
import { projects, byId, projectUrl, image, url, slugify, profile } from './site';

const list = [
  { label: 'Brand identity', category: 'Brand Identity', text: 'Brand identity', project: 'inn', src: 'slide-09', bg: '#f0dfa8', at: '40% 50%' },
  { label: 'Packaging', category: 'Print & Packaging', text: 'Print & packaging', project: 'knuckle', src: 'slide-06', bg: '#c3da45', at: '50% 50%' },
  { label: 'App or website', category: 'UI/UX', text: 'UI/UX & web design', project: 'elsewhere', src: 'slide-07', bg: '#f3b3bf', at: '26% 50%' },
  { label: 'Social media', category: 'Social Media', text: 'Social media & campaigns', project: 'vitruvia', src: 'cover', bg: '#d5e0ec', at: '50% 50%' },
  { label: 'Ad campaign', category: 'Campaigns', text: 'Advertising creatives', project: 'overcast', src: 'slide-07', bg: '#9ed3df', at: '46% 50%' },
  { label: 'Pitch deck', category: 'Presentations', text: 'Presentation design', project: 'sill', src: 'film-poster', bg: '#f47b52', at: '0% 50%' },
];

export const needs = list.flatMap((n) => {
  const p = byId(n.project);
  if (!p) return [];
  const count = projects.filter((x) => x.categories.includes(n.category)).length;
  return [{
    ...n,
    id: slugify(n.label),
    p,
    href: projectUrl(p),
    img: image(`projects/${n.project}/${n.src}`),
    text: profile.expertise.find((e) => e.title === n.text)?.text ?? '',
    all: count > 1 ? { href: `${url('work/')}?category=${slugify(n.category)}`, label: count === 2 ? 'See both projects' : `See all ${count} projects` } : null,
  }];
});
