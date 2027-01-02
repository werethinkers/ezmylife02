# EZYOURLIFE design guide

The whole site has one look, the **editorial bento look**, in light and dark. The older pages take it from the shared
colour tokens in `src/index.css`. A few private or stand-alone pages still draw their own older look (`/kit`, the creator
dashboard, the admin pages).

## Look

Cream page with a dot grid and soft colour glows, white glass cards with big corners, one black "obsidian" card per section
at most, lime for what is selected, pink for the one main button.

- **Where it lives:** `src/components/modern/`, with surfaces and motion in `src/editorial.css`. Wrap a page in
  `<ModernPage section="…">` (header, footer, glows, light/dark) and add its path to `modernPaths.ts` so the phone tab bar matches.
- **Colours:** page `#FAF7F2` (`cream`) / `#111110` (`creamDark`); cards white / `#1A1A18` (`surfaceDark`); accents
  `limePill` `#C8E967`, `pinkCta` `#F472D0`, `orangeCta` `#EA580C` (small labels only). Quiet text is `TEXT_SOFT` or `TEXT_FAINT`.
- **Fonts:** Unbounded for headings (`font-display`), Hind for everything else and for Hindi.
- **Class names** (`styles.ts`): `CARD`, `CARD_DARK`, `CARD_MOTION`, `TILE`, `HERO_PANEL`, `STICKER`, `EYEBROW`, `LIME_CHIP`,
  `QUIET_CHIP`, `BTN_PRIMARY` (pink, one per view), `BTN_INK`, `BTN_OUTLINE`, `BTN_QUIET`, `pillClass`, `PILL_ROW`.
- **Pieces:** `ShowcaseCard` (see "The catalogue card"), `SectionHead`, `PageHeader`, `CtaBand`, `EmptyState`,
  `SearchField`, `ShowMore`, and `SidePanel` / `PopModal` in `Overlay.tsx` for every drawer and dialog.
- **`.card-surface` holds no `position: fixed` children** (its blur traps them). Use `.panel-surface` for a box with an app inside.
- **Dark mode:** every colour needs its `dark:` partner. `dark:` looks for a parent marked dark, so an element that carries the
  `dark` class itself (an overlay) needs `[&.dark]:` instead. The choice is remembered in the browser (`ez.theme.v1`).
- **Motion:** by class name, run by one `MotionLayer`: `card-reveal`, `spotlight-card`, `tilt-card`, `magnetic-btn`, `<Kinetic>`
  headings, `<CountUp>` numbers. It is off for people who ask for reduced motion, and nothing may depend on it.
- **Real numbers only:** counts, prices and packs come from the live data. No sample figures.

## Page width

The header, every section and the footer share one width, `CONTAINER_CLASS` in `src/components/Container.tsx` (1440px at most, padding
included). Do not put a narrower `max-w-*` on a page; give long text its own. Something that runs from edge to edge, like the moving strip on
Home, goes outside the container.

## The catalogue card

One card for every app, studio, website and card: `ShowcaseCard`, filled by `ToolCard` and `DesignCard`. Change it there, never on one page.

- **Stage:** six pastels (`.card-stage` in `src/editorial.css`) that go round by the card's place in its grid (`:nth-child`), so neighbours
  never match. Put cards straight into the grid, with no wrapper round each one.
- **What it says** (`src/components/modern/cardFacts.ts`): category pill, badge, three chips and which doodles. It is worked out from real
  data: the price lists tell which apps run in the browser, are sheets, calculators or converters; the product tells its hosting days and looks.
  One-of-a-kind apps have their chips in `OWN_CHIPS`. Only write what the app does: "Stays on Your Device" is for apps that upload nothing.
- **Doodles** (`CardDoodles.tsx`): `ART` holds the drawings, `SETS` puts three together for a subject. A new item gets its set from the
  words in its id or name, else from its category, so check the match when you add one. Narrow rules go before wide ones.
- **Actions:** picture, name and "View page" go to the landing page, "Quick preview" opens the side drawer, the button goes straight in.

## Landing pages

Every app, studio, website and card has its own page: `/promo/<name>` (`src/pages/PromoPage.tsx`) and `/make/<id>`
(`src/pages/instant/ProductPromo.tsx`). They share the parts in `src/components/modern/landing.tsx`. Link to them with the helpers
in `src/lib/promoPath.ts`: an app's address uses its name, because pages written in Admin are stored under it.

- **One hero for all four:** `LandingHero` in `landing.tsx`, a light `CARD` right under the header. Only the Back button sits
  over it (no breadcrumb or step pills).
  Left: three pills (kind, "By EZYOURLIFE", pink category) and share, the name, two or three lines of text, four lime ticks, then the
  pink button with the price beside it. Right: the phone, with its label and "Slide 1/5" on top, words, one pink button, and dots under it.
  Change it there, never on one page only.
- **Back button:** `LandingBackButton` (`src/components/modern/LandingBackButton.tsx`) is over the hero of every landing page, also the
  ones with their own layout. It returns to the page the visitor came from; opened straight from a link or a search, it goes to
  `fallbackTo`, the page's own section. `LandingHero` and `LandingBody` already draw it, so a page that uses them must not add another.
- **Apps and studios:** slide 1 is the app's catalogue picture, framed on its photo or document (`CARD_FOCUS`), then up to four store
  pictures. Ticks are only what is true of the app (`SPLIT_ENGINES`, `exportLine`). Text written in Admin
  (`tool_promo_pages`) is used when there is any, except closing lines that claim users nobody counted.
- **Websites and cards:** the slides and the sample message come from the design's own sample (`src/instant/landing.ts`), the selling
  words from `src/instant/promo.ts`, the looks from the product's own `themes`. The live sample runs the real page.
- `/make/<id>?design=<look>` skips the landing page and opens the builder; that is what "Customize" uses.

## App screens

`src/pages/ToolViewer.tsx` draws one bar for every app (`ToolBar`: back, name, price, Input → Preview → Export). The app itself is
built from `src/apps/shell/Workspace.tsx`: the form on the left as sections that open and close, the live result on the right
(`OutputPanel`) with Copy, PDF, Word and WhatsApp, then "Pairs well with". On a phone the two sides are tabs. Mark the sides with
`data-pane="edit"` and `data-pane="preview"`; `src/apps/shell/panes.ts` lists the other marks the bar reads.

### The pinned preview

Beside a form, the preview column (`PREVIEW_COL`, class `.preview-pane` in `src/index.css`) is pinned under the bar from 1024px up
and is never taller than the window. In a single card (`PreviewFrame`, `OutputPanel`) the head stays and only the body scrolls; a column
of several cards scrolls as one. Below 1024px it is an ordinary block: no pinning and no box that scrolls inside the page. `--tool-top`
(set in `src/pages/ToolViewer.tsx`) is where the space under the bar starts. Never put `overflow-hidden` on something around a pinned
part; use `overflow-x-clip`.

### Back buttons

Back always goes up one level, never through the browser's history: app or builder → its landing page → its hub (`/ai-apps`,
`/studios`, `/websites`, `/cards`). Landing pages use `<LandingBackButton hub="…" />`. Cards on a hub pass `state={useFromHub()}`
(`src/components/modern/hubs.ts`), so Back returns to the same search or filter.

### Step by step

A form with more than one step shows one step at a time. This is the same on tools, studios, websites and cards, and it comes from
`useSteps` in `src/apps/shell/steps.tsx` (the rules are in `stepLogic.ts`, checked by `npm run test:steps`). Don't build it again on a page.

- At first only step 1 is on the page. "Continue to Step 2" checks that step's own fields and shows what is missing under each field.
- A finished step closes to a green tick and one line of what was typed. It opens again on a tap, and nothing typed is lost.
- The main button (Generate, Download, Publish) comes with the last step. A form with one step shows it straight away.
- "Fill an example" opens everything (`unlockAll`), a saved draft or Recent opens the first unfinished step (`arrive`, `resume`), and
  "Clear" goes back to step 1 (`reset`).

## Words

Plain words a shop owner understands at first look.

- Say what people get, not what the tech is. "You get a ready PDF you can send", not "AI-powered document generation".
- Use sentence case: "Business apps", not "Business Apps".
- Use the same names everywhere: Business apps, Websites, Cards & invites, Prices, My websites and cards.
- Every price claim must be true: credits are used only when an app gives a result; websites and cards are paid once.
- Don't show ratings, reviews, user counts or testimonials unless they are real.

## The 4-step flow

Every app, website and card shows the same steps with `<FlowSteps flow="app|website|card" step={n} />`
(`<ModernSteps>` on modern pages, same words):

| | 1 | 2 | 3 | 4 |
|---|---|---|---|---|
| App | See what it does (`/promo/…`) | Use it (`/tool/…`) | Get your result | Save or share |
| Website | Pick a design (`/make/…`) | Add your details (`/make/…?design=`) | Pay once | Go live |
| Card | Pick a design | Add your details | Pay once | Send it |

Pair it with `<GiveGet give="…" get="…" />` so the purpose is clear at a glance.

## Where things live

- **Goals, categories, "you give / you get", how an app opens:** `src/data/goals.ts`. Add new catalogue categories here.
- **How an app opens (from its engine):** `src/data/appKind.ts`.
- **Menu sections and the website/card split:** `src/components/brand/nav.ts`.
- **Header, phone tab bar and footer:** `src/components/Navbar.tsx`, `src/components/MobileDock.tsx`, `src/components/SEOFooter.tsx`
  (modern pages: `ModernHeader`, `ModernFooter`; the tab bar switches by itself). Their links all come from `src/components/brand/nav.ts`.
- **Shared app frame:** `src/apps/shell/` (`AppShell`, `OutputPanel`, `StepLabel`).

## Design ideas (private)

`/admin/design-ideas` (admins only) lists new looks that are not live yet, each with a preview and its own full page at `/admin/design-ideas/<id>` (`?view=phone` for a phone frame). The ideas and their parts live in `src/design-ideas/` (`registry.tsx` lists them). They read the real catalogue and prices; only the shop and thali grouping is design (`src/design-ideas/data.ts`). The first idea is the Bazaar home page. A "Campaigns" tab on the same page holds the stand-up style voice (roast machine, home line, loading lines, 404, price tags, refund line, push notes, Instagram posts), in `src/design-ideas/campaigns/`. Nothing here is linked from the public site.
