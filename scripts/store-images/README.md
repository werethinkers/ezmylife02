# Store images

Makes the Play Store style pictures for every app, studio, website and card, into `public/store-images/`:

- `<slug>_1.webp`, `<slug>_2.webp` … 4 to 6 portrait pictures, 1080 × 1920
- `<slug>_icon.webp` the icon, 512 × 512
- `inventory.json` / `inventory.md` the full list of items, with each item's slug and status

Each picture puts a real screen of the app into a phone or laptop frame with a short caption.
The screens show the app as it looks today, so run this again after the UI changes.

The script opens the app on your own computer (the dev server), so nothing is sent to the live site,
no credits are used and nothing is bought. Visits are not counted in analytics.

## Run it on Windows

You need Node.js 20 or newer (`node -v` in a terminal shows it).

1. Open PowerShell in the project folder (`ezmylife02`), and get the newest code:

   ```powershell
   git fetch origin
   git checkout store-image-fresh
   git pull
   ```

2. Install the app's packages, then this script's own packages (this also downloads a copy of Chrome for the script, about 150 MB, once):

   ```powershell
   npm install --no-package-lock
   cd scripts\store-images
   npm install
   ```

3. Make the website and card pictures (the default). The script starts the dev server itself:

   ```powershell
   node make.mjs
   ```

   It shows one line per item, like `12/591 ok   gym-website (5 pictures)`. All 591 take roughly 1 to 2 hours.
   You can stop it with Ctrl+C at any time; running `node make.mjs` again carries on from where it stopped.

4. If some items failed, the last line says how to retry just those.

5. Check a few pictures in `public\store-images`, then save them to the branch:

   ```powershell
   cd ..\..
   git add public/store-images src/data/storeImages.ts
   git commit -m "Store images: websites and cards"
   git push
   ```

## Other things it can do

| Command | What it does |
| --- | --- |
| `node make.mjs tools,studios` | Business apps and studios (made already; use this after their UI changes) |
| `node make.mjs all` | Every category |
| `node make.mjs --only gym-website,diwali` | Just these items (slugs from `inventory.md`) |
| `node make.mjs --redo` | Make done items again |
| `node make.mjs --icons` | Make icons again too (kept by default) |
| `node make.mjs --jobs 3` | Items at once (default 2; more is faster on a strong computer) |
| `node make.mjs --base http://localhost:8080` | Use a dev server you already started with `npm run dev` |
| `node make.mjs --index` | Only rewrite `src/data/storeImages.ts` from the files |

To use your installed Chrome or Edge instead of the downloaded one, set its path first:

```powershell
$env:CHROME_PATH = "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
```

## How the pictures are chosen

- **Business apps and studios:** the app's page, the app with an example filled in, the result, the settings, and the app on a laptop and phone.
- **Websites:** the design, its next page or further down, two other designs side by side, the page where people make their own, and the design on a laptop and phone.
- **Cards & invites:** the same, with the card opened for the second picture.
- **Icons:** a Lucide symbol picked from the app's name (apps and studios), or the item's own emoji from the catalogue (websites and cards), on a colour for its group.

The code is in `lib/`. `capture.html` and `capture.tsx` draw one website or card design with its sample content; they are only
opened by this script through the dev server and are not part of the site build. Working files go to `.work/` (ignored by git).
