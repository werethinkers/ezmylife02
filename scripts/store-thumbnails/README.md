# Store thumbnails

Makes one 16:9 card thumbnail for every store item: 1200 × 675 WebP, quality 88.

| Category | Count | Folder |
| --- | --- | --- |
| Business apps / tools | 247 | `public/app-previews/<id>.webp` |
| Studios | 201 | `public/app-previews/<id>.webp` |
| Websites | 539 | `public/design-previews/<id>.webp` |
| Cards & invites | 52 | `public/design-previews/<id>.webp` |

`inventory.json` lists every item with its file. The cards read the pictures through
`src/data/previewManifest.ts` (`appPreviewUrl`, `designPreviewUrl`).

Each picture is drawn in HTML/CSS from the app's own data, so it shows real details, not placeholders:

- **Tools:** one zoomed-in app window. Trackers show their sample rows and totals, calculators
  their worked result, document apps the filled form and the finished document, photo tools
  their effect on a real photo (before/after, sizes, crops), converters the files in and out.
- **Studios:** the finished deliverable (plan, report, scorecard, resume, book, photo set) with
  the sample input as a small prompt pill beside it.
- **Websites:** a desktop browser with the template's sample business, headline, prices and
  buttons, and a phone view over the bottom-right corner.
- **Cards & invites:** the card face with its own greeting, names, date and message, with two
  colour swatches for its other looks.

The pages are laid out at 600 × 338 and shot at 2x with Playwright, then cut to 1200 × 675 and
saved with sharp. Only fonts and photos already in `public/` are used, so nothing is fetched.

## Run it (Ubuntu or Windows)

```bash
cd scripts/store-thumbnails
npm install
npx playwright install chromium   # once, about 150 MB
node make.mjs                     # reads the items from the code, then makes all 1,039 (a few minutes)
node manifest.mjs --clean         # lists them in previewManifest.ts, removes old .jpg app pictures
```

| Command | What it does |
| --- | --- |
| `node make.mjs tools,studios` | Only these categories (`tools`, `studios`, `websites`, `cards-invites`) |
| `node make.mjs --only tool-1,diwali` | Only these ids (see `inventory.json`) |
| `node make.mjs --out ./samples` | Write somewhere else, to look before replacing |
| `node make.mjs --inventory` | Read the items from the code again first (after adding apps) |
| `node make.mjs --jobs 6` | Pages at once (default 4) |

Set `CHROME_PATH` to use a Chrome or Edge you already have instead of Playwright's own.

## Where the layouts live

`lib/tools.mjs`, `lib/image-tools.mjs`, `lib/studios.mjs`, `lib/websites.mjs`, `lib/cards.mjs`,
with the shared look (canvas, glass, type) in `lib/common.mjs` and the window parts in
`lib/blocks.mjs`. The few hand-written screens (older tools without an app definition) are in
`special()` in `lib/tools.mjs`.

`public/design-previews/*.jpg` are the older phone-shaped pictures of 32 designs. They are kept
for the hanging rail and the ring on the home page (`designPhoneUrl`), which need a phone shape.
