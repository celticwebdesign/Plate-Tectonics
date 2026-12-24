# Drifting continents

Open `index.html` (double-click works, no server or internet needed).

- `src/` – page, styles, wording (`story.js`) and app code. After a change run `node build.mjs`.
- `data/` – packed plate data. `vendor/` – three.js 0.188.0 (MIT).
- `tools/` – how the data was made, run in order against a folder of raw downloads:
  - `dl_coast/coast.gpml`: unzipped from https://repo.gplates.org/webdav/pmm/merdith2021/Coastlines.zip, then gunzipped
  - `snaps/{0..1000 step 5}.json`: https://gws.gplates.org/topology/plate_boundaries?time=T&model=MERDITH2021

Data: Merdith et al. (2021), Earth-Science Reviews 214, 103477, via GPlates.

## Publishing

Cloudflare Pages, connected to this repo, redeploys on every push to `main`:

- Build command: `node build.mjs && mkdir -p dist && cp index.html dist/`
- Output directory: `dist`
