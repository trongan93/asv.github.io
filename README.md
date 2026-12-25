
# AeroSat Vision Lab Website

Website for the **AeroSat Vision Lab** at National Taipei University of Technology (Taipei Tech), led by Prof. Trong-An Bui. We research neural networks, computer vision, and remote sensing for intelligent, autonomous satellite systems.

Visit **[asvlab.com](https://asvlab.com)**

## Adding things

Everything below appears by itself in the lists, the search window and the totals. Texts are plain Markdown; write the Chinese paragraph first and the English one after it, and headings as `## 中文｜English`.

| What | Where | Copy from |
|---|---|---|
| A post | `_posts/2026-12-05-short-name.md`, pictures in `images/blogs/` | the newest post |
| A member | `_members/15.name.md`, portrait in `images/members/` | any member; `crop:` is explained in `_includes/team/face.html` |
| A grant | an entry in `_data/grants.yaml` | the entries there |
| A paper | comes from ORCID into `_data/citations.yaml` | corrections and pictures go into `_data/sources.yaml` |
| A course | `_courses/name.md` | any course |

- `news_category` of a post is one of the ids in `_data/news-categories.yaml`. A poster or a figure as the main picture: `cover: plate`. A date of revision, if readers should see one: `updated: 2026-12-25`.
- After adding pictures run `python _tools/pictures.py` (needs Python with Pillow): it makes the small copies that phones load. Without it the page works, but it is slow.

## How it is built

Jekyll on GitHub Pages, no build step of our own. `_sass/` holds the styles (one file per part, `_sass/pages/` one per page), `assets/js/` the scripts (`site.js` loads the parts a page uses), `_includes/` the building blocks; each file says at its top how it is used. `assets/js/scene/` is the live Earth, Moon and satellites.

Chinese titles: words listed in `_data/words.yaml` are not cut in two at the end of a line. The Chinese font is one file with the characters of this site; after many new texts run `python _tools/font.py` (a page with a missing character still shows it, from Google Fonts).

## Credits

- 3D: [three.js](https://threejs.org), copyright three.js authors, MIT licence (`assets/craft/LICENSE-three.txt`), bundled in `assets/craft/craft.js`.
- Fonts: [Hanken Grotesk](https://fonts.google.com/specimen/Hanken+Grotesk) and [Noto Sans TC](https://fonts.google.com/noto/specimen/Noto+Sans+TC), both SIL Open Font License 1.1 (`assets/fonts/OFL.txt`).
- Earth, Moon and stars: NASA Earth Observatory Blue Marble Next Generation (Reto Stöckli); NASA Black Marble; imagery from NASA's Global Imagery Browse Services (GIBS), part of ESDIS; NASA's Scientific Visualization Studio, CGI Moon Kit; Bright Star Catalogue, 5th ed., via NASA HEASARC. Dates and licences: `assets/space/README.md`.
- Ground of Taiwan and the satellite pictures: contains modified Copernicus Sentinel data.
- Map data: © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.

Built with the [Lab Website Template](https://github.com/greenelab/lab-website-template).
