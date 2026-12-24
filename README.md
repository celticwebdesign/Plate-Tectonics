# Drifting continents

Watch 1,000 million years of plate tectonics on a 3D globe, played backwards or forwards, then carry on 250 million years into a forecast future. Runs in your browser.

**[Open the live site → plate-tectonics.pages.dev](https://plate-tectonics.pages.dev)**

[![North America 90 million years ago, split by a shallow inland sea, with plate boundaries drawn around it](docs/images/inland-sea.jpg)](https://plate-tectonics.pages.dev)

## What you can do

- **Play time both ways** at four speeds, or drag the timeline. The page takes the colour of each geological period.
- **See ancient seas and mountains** back to 540 million years ago: flooded continents, exposed shelves and vanished mountain chains.
- **See a possible future**: Africa splitting, the Atlantic closing and the next supercontinent, Pangaea Ultima.
- **Jump to 16 key moments**, from Rodinia to Pangaea to India meeting Asia and beyond, each with a short explanation.
- **Follow a place.** Choose a city or click any land to see its path, its latitude through time, its speed, and whether it was land or sea.
- **Match fossils across oceans.** Four classic fossils, found on lands now thousands of kilometres apart, slide together as you go back in time.
- **Share what you see.** "Copy link to this view" makes a link that reopens the same date, angle, followed place, fossil and layers.
- **Show or hide** spreading ridges, subduction zones, other boundaries, names, and colouring by today's continent.

Keys: space plays or pauses, left and right arrows step through time, comma and full stop jump between moments.

## Run it on your computer

Download `index.html` and double-click it. It is one self-contained file that needs no server or internet connection.

## Change it

- `src/` has the page, styles, wording (`story.js`) and app code. After a change, run `node build.mjs` (Node 20.11 or later) to rebuild `index.html`.
- `data/` has the packed plate and elevation data.
- `vendor/` has three.js 0.188.0.
- `tools/` shows how the data was made. Run the numbered scripts in order against a folder of raw downloads:
  - `dl_coast/coast.gpml`: unzipped from [Coastlines.zip](https://repo.gplates.org/webdav/pmm/merdith2021/Coastlines.zip), then gunzipped
  - `snaps/{0..1000 step 5}.json`: `https://gws.gplates.org/topology/plate_boundaries?time=T&model=MERDITH2021`
  - `dl_dem/nc/*.nc`: from `Scotese_Wright_2018_Maps_1-88_1degX1deg_PaleoDEMS_nc.zip` in the [PaleoDEM record](https://zenodo.org/records/5460860)
  - `dl_pmodel/`: `PALEOMAP_PlateModel.rot` and `PALEOMAP_PlatePolygons.gpmlz` from [EarthByte](https://www.earthbyte.org/webdav/ftp/incoming/mchin/plate-models/PALEOMAP/)

## How it is hosted

Cloudflare Pages redeploys the live site on every push to `main`:

| Setting | Value |
|---|---|
| Framework preset | None |
| Build command | `node build.mjs && mkdir -p dist && cp index.html dist/` |
| Build output directory | `dist` |

## How accurate is it?

- Outlines are today's coastlines carried back on their plates. Positions, especially east to west, get less certain with age.
- The elevation maps were drawn for a different plate model, so each height has been moved to the same rock in this one. Small gaps and overlaps appear where the two disagree.
- The future is one published forecast among several, and it is mostly guesswork beyond the first few tens of millions of years. Land keeps today's shape, and no plate boundaries are drawn.
- Heights are broad estimates on a 1° grid (about 100 km). Ice sheets are not drawn.

## Data and credits

- Plate motions, coastlines and boundaries: Merdith et al. (2021), *Earth-Science Reviews* 214, 103477, via [GPlates](https://www.gplates.org/).
- Ancient elevation: Scotese, C.R. and Wright, N. (2018), [PALEOMAP Paleodigital Elevation Models for the Phanerozoic](https://zenodo.org/records/5460860), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Adapted here: refitted to the Merdith plate model and reduced in precision.
- Future motion: Scotese, C.R. (2016), [PALEOMAP PaleoAtlas for GPlates](https://zenodo.org/records/10596610), CC BY 4.0. Adapted here: matched to the Merdith plates.
- Fossil sites: [Paleobiology Database](https://paleobiodb.org/), CC BY 4.0.
- 3D drawing: [three.js](https://threejs.org/), MIT licence.
