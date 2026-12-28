# Looking after your portfolio

This guide is written for you, Sami, as a designer, not a developer. You never need to touch code to keep the site up to date. Everything lives in two text files and a few folders.

Your site: **https://samidesigner.github.io/**
Your repository: **https://github.com/samidesigner/samidesigner.github.io**

---

## 1. The easiest way to edit: on github.com

You can do almost everything in your browser.

1. Open the repository on github.com.
2. Click into a file, for example `src/data/profile.json`.
3. Click the pencil icon (Edit), make your change, then click **Commit changes**.
4. Wait about two minutes. The **Actions** tab shows a yellow dot while the site is being published and a green tick when it's live.

If the tick turns into a red cross, open it: the message at the bottom says exactly what's wrong (for example "image case-05 not found"). Fix that and commit again. The live site stays as it was until the fix goes through.

---

## 2. Add a new project

### Step 1: prepare the images

- Export each image as **PNG, JPG or WebP**, ideally **2400 px wide** (never more than 2400).
- Name them simply, with no spaces: `cover.jpg`, `image-01.png`, `image-02.png`…
- You don't need to make small versions. The site creates them automatically.

### Step 2: upload the images

1. On github.com, open the folder `assets/projects/`.
2. Click **Add file → Upload files**.
3. In the box at the top that shows the path, type a new folder name after `assets/projects/`, for example `assets/projects/acme-rebrand/`. The folder name is the project **ID**: lowercase, with hyphens.
4. Drag your images in and click **Commit changes**.

### Step 3: add the project text

**Option A, the Portfolio Manager (recommended)**

1. Download the repository to your computer (green **Code** button → **Download ZIP**) and unzip it.
2. Double-click `tools/portfolio-manager.html`. It opens in your browser and works offline.
3. Click **Open projects.json** and choose `src/data/projects.json`.
4. Optional: click **Choose assets/projects folder** and select the `assets/projects` folder. The manager then shows your images and warns you about missing files.
5. Click **+ New project**, use the same ID as your image folder, and fill in the fields. Galleries take one image per line:
   ```
   image-01 | Front of the packaging on a white table
   image-02 | Logo in green on cream
   ```
6. Tick **Published** when it's ready. Every published project appears on the home page wall and on the Work page. **Featured** only affects the "page not found" page.
7. Click **Download updated projects.json**.
8. On github.com, open `src/data/projects.json`, click the three dots → **Upload files** in the same folder (or open the file, click the pencil, select all, paste the new content) and commit.

**Option B, edit the file directly**

Copy an existing project block in `src/data/projects.json`, paste it at the end (mind the commas between `{ … }` blocks) and change the text. The fields are:

| Field | What it does |
| --- | --- |
| `id` | Same as the image folder name |
| `slug` | The web address: `/work/<slug>/` |
| `title`, `subtitle` | Shown on cards and the project page |
| `client`, `type`, `year`, `role` | Facts on the project page |
| `categories` | Used for the filters. Use: Brand Identity, Social Media, Campaigns, Print & Packaging, UI/UX, Web Design, Presentations, Editorial, Motion |
| `summary` | Two sentences under the cover |
| `deliverables`, `tools` | Lists. Leave `[]` to hide |
| `featured` | `true` makes it one of the projects suggested on the "page not found" page |
| `order` | Position. 1 is first |
| `published` | `false` hides it everywhere |
| `accent` | Background colour behind the cover, like `#E8E0D2` |
| `cover` | `{ "src": "cover", "alt": "Describe the image" }` |
| `card` | Image used on cards (usually the same as the cover) |
| `sections` | The story: text blocks, galleries and videos, in order |
| `related` | IDs of up to two similar projects |

Gallery layouts: `grid` (with `cols` 2, 3 or 4), `row` (slides that scroll sideways, good for carousels), `stack` (full-width images, good for presentation boards), `tall` (three tall pieces like standees), `full` (boards that run edge to edge with no gap, used for the full case studies; set `"coverFull": true` on the project to run the cover edge to edge too). A `row` can also take `"size": "phone"` for app screens or `"size": "wide"` for slides.

Films: a `video` section with `"loop": true` plays silently by itself while on screen and has a pause button. Without `loop` it shows normal controls, so use that when the sound matters. To show two or more short films side by side, list them under `clips` in one section.

Hidden projects: set `"published": false` to take a project off the site without deleting it. Its old link then leads to the Work page.

**Always write a short description (`alt`) for every image.** It helps blind visitors and search engines.

---

## 3. Reorder, feature or hide projects

- **Order:** change the `order` numbers, or use the ↑ ↓ arrows in the Portfolio Manager.
- **Home page:** every published project is on the wall that opens the page, in `order`. Each one needs a 3:2 picture called `card` (2400 x 1600) that shows the design whole, because the tiles are exactly 3:2. `"featured": true` only decides which projects the "page not found" page suggests.
- **Hide without deleting:** `"published": false`.

---

## 4. Update your CV

1. Export your new CV as PDF. Remove your phone number if you don't want it public.
2. On github.com open `public/resume/`, click **Add file → Upload files**, upload it with the exact name `Sami-Ullah-CV.pdf` and commit. It replaces the old one.

---

## 5. Update contact details, bio and experience

Everything is in `src/data/profile.json`:

- `contact.email`: the email shown in the contact section and used by "Copy email".
- `contact.whatsapp`: add your number in international format (for example `+923001234567`) to show a WhatsApp link. Leave it `""` to hide it.
- `social`: LinkedIn, Behance… Add Instagram the same way: `{ "label": "Instagram", "url": "https://instagram.com/yourname" }`. Links with an empty URL are hidden.
- `availability`: the line with the green dot.
- `hero`: the statement on the first screen and the introduction under it.
- **First screen:** `src/components/Wall.astro` shows every project at once. Four projects get a large tile (the `big` list at the top of the file). On a computer the wall is 8 columns by 5 rows, or 7 by 6 on squarer screens, and it is laid out for 20 projects: with more or fewer, change the columns, the large tiles or the two extra tiles (showreel and list) so that no holes are left. Phones and tablets adapt by themselves. Do not bring back an opening that depends on scrolling. Left alone, the wall plays the light films named in `tour` (same file), one at a time and once each, only on computers and with a pause button.
- **Opening screen, smoothness:** the first picture is on the page as a normal image and the flight takes over once it is ready. When scrolling stops between two projects, the camera finishes the move by itself. Slower machines get a smaller canvas automatically.
- **"What do you need?":** choosing a service moves the matching projects to the front of the wall, makes the first ones large and gives the wall that service's colour. The words, category, leading project, picture and colour are in `src/lib/needs.ts`. The contact form and the buttons in the footer use the same list, so a change there shows everywhere.
- **End of a project page:** `src/components/MiniWall.astro` shows every published project small. It fills whole rows with 20 projects.
- **"Up close":** the detail pictures on the home page are listed at the top of `src/pages/index.astro`, in rows of four.
- **"Four to start with":** the four projects are named at the top of `src/pages/index.astro`. Every other project is on the Work page.
- **Contact form:** `src/components/ContactModal.astro`. The picture beside the fields is always shown whole, at its own proportions, so any landscape picture works. Any link to `#contact` opens it. Add `data-need="Packaging"` to a link and the form opens with that choice ticked.
- **Films on phones:** next to `name.mp4` there can be a lighter `name-sm.mp4` (about 960 px) in `public/media/`. Phones then use it by themselves. When you replace a film, replace or delete its `-sm` file too, or phones keep showing the old one.
- **Showreel:** it opens from "Watch the work in 37 seconds" under the introduction. The film is `public/media/showreel.mp4`, and its still picture is `assets/reel/poster.webp`. Replace both under the same names, and change the number of seconds in `src/components/Reel.astro` if the length changes.
- `bio`, `approach`, `expertise`, `tools`, `experience`, `education`: the About page.
- `site.title`, `site.description`: what Google and LinkedIn show.

---

## 6. Change the look

Open `src/styles/global.css`. The first block (`:root`) holds every colour, size and timing:

- `--accent: #2b45ff;` the electric blue
- `--paper` and `--ink`: background and text
- `--t-reveal`, `--t-page`: how fast things animate

Change a value, commit, and it updates across the whole site.

---

## 7. Share previews (LinkedIn, WhatsApp)

Each page has its own share image in `public/og/` (1200 × 630). When you add a project you can add `public/og/<slug>.jpg`; without it the link still works but shows no picture. LinkedIn caches previews: paste your link into https://www.linkedin.com/post-inspector/ to refresh it.

---

## 8. Use your own domain later (for example samiullah.pk)

1. Buy the domain and, at your domain provider, add the DNS records GitHub lists here: https://docs.github.com/pages/configuring-a-custom-domain-for-your-github-pages-site
2. On github.com: **Settings → Pages → Custom domain**, type the domain, save, and tick **Enforce HTTPS** once it's available.
3. In `src/data/profile.json` change:
   ```json
   "url": "https://samiullah.pk",
   "base": "/"
   ```
4. Commit. All links, share images and the sitemap update automatically.

---

## 9. Working on your computer (optional)

If you ever want to preview changes before publishing:

1. Install Node.js 22 from https://nodejs.org.
2. In the website folder, open a terminal and run `npm install` once.
3. Run `npm run dev` and open http://localhost:4321/

---

## 10. Things to keep out of the repository

The repository is public. Never upload:

- client source files (.ai, .psd, .fig) or anything a client hasn't approved for public use
- contracts, invoices, passwords or private documents
- drafts you don't want seen (keep them on your computer, or set `"published": false` only for text that's fine to be public)

## CV

The CV that visitors download is `public/resume/Sami-Ullah-CV.pdf`. Its source is `tools/cv/cv.html`: edit the text, open the file in Chrome, then Print, Save as PDF, A4, no margins, background graphics on, and save it over the PDF. Keep it at two pages, and keep the jobs and dates the same as in `src/data/profile.json`, which the About page uses.

## The gallery on the front page

The front page opens in two round rooms with all projects on their walls. "See all 20 at once"
changes to the wall of all projects, and the site remembers the choice. Visitors whose computer
can't draw the rooms get the wall by itself.

- **Which project hangs where:** the `hang` list at the top of `src/components/Gallery.astro`.
  The number is the place on the wall, counted to the right from the lettering. Room 1 has places
  1 to 11 (10 is the door), room 2 has 1 to 13 (7 is the door). A published project without a
  place stops the build with a message that names it.
- **Picture, title and text** come from `src/data/projects.json`, like everywhere else.
- **How it works:** `src/scripts/gallery/rooms.ts` builds the shape of the rooms, `gl.ts` holds the
  drawing code and `gallery.ts` moves the visitor around. No library is used.
- **The light** in `public/gallery/light-1.webp` and `light-2.webp` is calculated once with
  `tools/gallery/light.cpp`. Its first lines say how. Run it again only if the shape of a room
  changes; `rooms.ts` and `light.cpp` describe the same rooms and must match.
- **First stills:** `public/gallery/first.webp` (2160 x 1080) and `first-tall.webp` (780 x 1600) are
  shown until the room is ready. If the first pictures change, open the page at those sizes, run
  `__gallery.still(true)` in the browser console and save the picture that it returns.
