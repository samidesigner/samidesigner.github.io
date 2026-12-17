# samiullah.pk

Portfolio website of **Sami Ullah**, graphic and UI/UX designer.
Live at **https://samiullah-coder.github.io/samiullah.pk/**

Selected projects in brand identity, social media campaigns, print and UI design.

## How it works, in one minute

| You want to… | Edit this |
| --- | --- |
| Add, remove, reorder or feature a project | `src/data/projects.json` (or use `tools/portfolio-manager.html`) |
| Change your bio, contact details, experience, tools | `src/data/profile.json` |
| Add images for a project | `assets/projects/<project-id>/` |
| Replace your CV | `public/resume/Sami-Ullah-CV.pdf` |
| Change colours, fonts, spacing, motion | `src/styles/global.css` (tokens at the top) |

Every change pushed to the `main` branch is published automatically by GitHub Actions in about two minutes.

**Full beginner guide:** [docs/MAINTENANCE.md](docs/MAINTENANCE.md)

## Built with

- [Astro](https://astro.build) static site, no client framework
- Hand-written CSS with a token-based design system
- Small vanilla TypeScript for interactions (lightbox, filters, hero deck, cursor)
- Native View Transitions for page and image transitions, with reduced-motion support
- `sharp` to generate responsive WebP images at build time
- GitHub Pages + GitHub Actions for free hosting and automatic deploys

## Commands

```bash
npm install        # once
npm run dev        # local preview at http://localhost:4321/samiullah.pk/
npm run check      # check projects.json for mistakes
npm run build      # production build into dist/
```

## Folder map

```
assets/
  profile/portrait.webp
  projects/<project-id>/      one folder of images per project
src/data/projects.json        all projects
src/data/profile.json         personal info, contact, SEO
src/pages/                    home, work, project pages, about, 404
src/components/               header, contact, cards, images
src/scripts/                  interactions
public/                       fonts, CV, favicons, share images, video
tools/portfolio-manager.html  local editor for projects.json
scripts/                      image builder and content checker
```

© Sami Ullah. Client work belongs to the respective clients. Please don't reuse project images without permission.
