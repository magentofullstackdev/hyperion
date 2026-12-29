# Child themes

Customize Hyperion the Magento way: a child theme with
`Magentofullstackdev/hyperion` as parent, template and layout overrides at
the same paths, and an optional Vite + Tailwind build for your own CSS and
components. The parent's bundle (components, HTMX, base stylesheet) keeps
loading unchanged; your build only adds what your overrides need.

Which template paths, layout names, markup hooks, tokens and view models an
override may rely on across releases is in [API stability](./api-stability.md).

Requirements for the build: Node.js 22, the three npm packages listed at the
end of this page. A child theme without JavaScript or CSS additions needs no
Node at all.

## The `hyperion` CLI

`@magentofullstackdev/hyperion-theme` ships the `hyperion` command. Its first
use creates a theme, from the Magento root:

```bash
npx -p @magentofullstackdev/hyperion-theme hyperion create Vendor/Theme
```

Keep the `-p @magentofullstackdev/hyperion-theme` part: a bare `npx hyperion`
resolves to this CLI only inside a project where
`@magentofullstackdev/hyperion-theme` is already installed locally (then
`npx hyperion create Vendor/Theme` works); anywhere else `npx` downloads and
runs an unrelated third-party `hyperion` package from the npm registry.

A scaffolded theme has the package installed, so in the theme directory every
other command is `npx hyperion ...`:

| Command | What it does |
|---|---|
| `create <Vendor>/<Theme>` | scaffolds a child theme (below) |
| `add component <name> [--shadow]` | adds a Lit component, its registration and its test ([Your own component](#your-own-component)) |
| `override <Module_Name::path/file.phtml>` | copies a parent template into the theme ([Keeping overrides current](#keeping-overrides-current)) |
| `diff <Module_Name::path/file.phtml>` | shows what separates such a copy from the installed parent |
| `doctor [--json] [--vcl <file>]` | checks the install and its child themes ([Checking an install](#checking-an-install)) |
| `create-extension <Vendor_Module> --type payment\|shipping\|block` | scaffolds a module on the [extension contracts](./extensions.md#starting-from-a-scaffold) |

Options: `--force` overwrites files that exist; without it a command that
would replace one writes nothing. `--magento-root <dir>` names the install
(default: the nearest Magento root at or above the current directory, for
`create` the current directory), `--theme <Vendor/Theme>` the child theme
(default: the one the current directory is in, else the only one of the
install). `-h` / `--help`, `-v` / `--version`. Vendor and theme names must
start with a letter and contain letters, digits and underscores.

### What `create` writes

`app/design/frontend/Vendor/Theme/`:

| File | Purpose |
|---|---|
| `registration.php` | registers `frontend/Vendor/Theme` |
| `theme.xml` | title "Theme by Vendor", parent `Magentofullstackdev/hyperion`; the preview image of the admin is commented out until you add `media/preview.jpg` (Magento fails on one that is missing) |
| `composer.json` | type `magento2-theme`, requires `magentofullstackdev/theme-hyperion` |
| `package.json` | private package with `@magentofullstackdev/hyperion-shared` and `@magentofullstackdev/hyperion-theme` at `>=<hyperion version> <2` (a theme started on a beta reaches 1.0 and every 1.x release; the lockfile keeps the installed version) and `lit` (declared directly so pnpm resolves it too), Vite, Vitest, Tailwind, PostCSS; scripts `build`, `dev` (`vite build --watch`) and `test`; the field `pnpm` with the `overrides` and `onlyBuiltDependencies: ["esbuild"]` for pnpm 10, so it runs esbuild's binary install without a prompt or an "Ignored build scripts" notice (no other dependency script is enabled); pnpm 11 and 12 print one line saying that they no longer read it |
| `pnpm-workspace.yaml` | the same two settings where pnpm 11 and 12 read them (`allowBuilds`, `overrides`); npm ignores the file |
| `vite.config.js` | builds `src/js/entry.js` into `web/assets/`: `entry.js` and `entry.css` under fixed names, every other chunk and asset with a hash in its name (`<name>.<hash>.js`), `base: './'`, source maps, no manifest |
| `tailwind.config.js` | Hyperion preset; scans this theme's `*/templates/**/*.phtml`, `*/layout/**/*.xml` and `src/**/*.{js,ts}` only |
| `postcss.config.js` | Tailwind + autoprefixer |
| `src/js/entry.js` | imports `../css/entry.css`; add your components here |
| `src/css/entry.css` | `@tailwind components; @tailwind utilities;` (preflight comes from the parent), then, commented out, every color token with the parent's value and an `@font-face` example |
| `Magento_Theme/layout/default.xml` | adds a block after `hyperion.head.scripts` that links the built assets |
| `Magento_Theme/templates/html/theme-assets.phtml` | `<link>` and `<script type="module">` for `assets/entry.css` and `assets/entry.js`; the link carries `data-hyperion-theme-css`, so the sheet reaches the mini-cart drawer too |
| `i18n/en_US.csv` | your own phrases, or your wording of the parent's; add a file per locale |
| `jsconfig.json`, `.vscode/settings.json` | editor support: module resolution, `.phtml` as PHP, and the `<hyperion-*>` elements with their attributes (from the `vscode.html-custom-data.json` of the theme package) |
| `.gitignore` | `node_modules/`; `web/assets/` is yours to decide |
| `README.md` | the build steps |

Then:

```bash
cd app/design/frontend/Vendor/Theme
npm install
npm run build          # or: npm run dev (rebuild on change)
cd - && bin/magento setup:upgrade && bin/magento cache:flush
```

Assign "Theme by Vendor" in Content > Design > Configuration. In production
mode run `bin/magento setup:static-content:deploy` after every build.

### Toolchain

- **Node.js 22** is the minimum (`engines.node` is `>=22`), in 1.0 as in the
  0.9 releases. Release 1.1 raises it to Node.js 24; CI runs both today.
- **Tailwind CSS 3.4** serves the whole 1.x line (stated in December 2026).
  The preset, the tokens and the critical sheets are built for it; a move to
  Tailwind 4 changes how a child theme is configured and is left to 2.0.
- **htmx 2** serves the whole 1.x line, see
  [The htmx contract](#the-htmx-contract).

### Keeping overrides current

```bash
npx hyperion override Magento_Catalog::product/view.phtml
```

copies the template the installed parent ships (the theme's, or that of a
Hyperion module) to the same place in your theme and records in a comment
where it came from: `@hyperion-parent-version` and `@hyperion-parent-hash`
(the SHA-256 of the parent file). After an update of the parent, `hyperion
doctor` lists the copies whose parent changed, and

```bash
npx hyperion diff Magento_Catalog::product/view.phtml
```

prints a unified diff from the parent's current file to yours. Merge what you
need, then raise the two values: `override --force` on a copy kept in git is
the shortest way to the new ones.

### Checking an install

`npx hyperion doctor` reads an install and its child themes and changes
nothing. It exits 1 when a check finds an error and 0 with warnings; `--json`
prints the report for a pipeline. Every finding comes with its remedy.

| Check | Looks at | Finding |
|---|---|---|
| `node` | the Node version | error |
| `parent-present`, `manifest` | the parent theme is installed, its `web/manifest.json` is complete and every file it names exists | error |
| `static-deployed` | the entry files in every deployed locale directory (not in developer mode) | error |
| `minify` | JS / CSS minification is on without the exclude of the hashed build files | error |
| `caching-application`, `http-cache-hosts`, `trusted-proxies` | Varnish is the page cache, Magento can purge it, shoppers are told apart behind it | warning |
| `vcl-version` | with `--vcl <file>`: the revision of a deployed VCL against the shipped one | warning |
| `checkout-flag`, `multishipping` | the Hyperion checkout is on, shipping to multiple addresses (which has no Hyperion pages) is off | warning |
| `consumers`, `image-companions` | fewer than 10,000 messages wait in the image queue, a sample of the resized catalog images has WebP companions | warning |
| `session-concurrency` | `max_concurrency` of the Redis or Valkey session is 12 or more | warning |
| `design-scripts` | a `<script` in "Scripts and Style Sheets" or "Miscellaneous HTML" of the design configuration, per store view; the content is never printed ([Third-party scripts](./third-party-scripts.md#why-not-the-design-configuration-fields)) | warning |
| `child-theme-xml` | the parent in `theme.xml` | error |
| `version-drift` | the installed npm packages are of the parent's version | warning |
| `child-build` | the build exists and is newer than the sources | warning |
| `stale-overrides` | copies whose parent changed | warning |
| `critical-fold` | overrides of templates the parent's critical sheets are built from ([How the assets are linked](#how-the-assets-are-linked)) | warning |
| `contract-attributes` | `data-hyperion-*` attributes the parent's scripts or styles read and an override lost | warning |
| `physical-utilities` | `ml-`, `text-left` and the like while a store uses a right to left locale | warning |

The configuration is read through PHP, with the values in effect in the
default scope, so the command belongs on a machine (or in a container) where
both `node` and `php` run and Magento boots. Where PHP cannot read it, those
checks answer `skipped` and the others still run. Nothing else of
`app/etc/env.php` is read into the report.

## How the assets are linked

The parent theme resolves its hashed bundles at request time through
`HyperionCore\Block\AssetManifest`, which reads the parent's
`web/manifest.json` only. A child theme therefore does not use the manifest:
its Vite config writes `web/assets/entry.js` and `web/assets/entry.css` with
fixed names, and `theme-assets.phtml` links them through
`$block->getViewFileUrl('assets/entry.js')`. Magento's static content signing
(`/static/version<timestamp>/...`) cache-busts them, and
`setup:static-content:deploy` materializes them like any theme file.

The block is inserted in the `after.body.start` container after
`hyperion.head.scripts`, so the parent's critical CSS, entry CSS, HTMX and
entry module are already in place when your code runs. The parent's own stylesheet link carries `data-hyperion-theme-css`: the mini-cart drawer adopts every `link[rel="stylesheet"][data-hyperion-theme-css]` of the page into its shadow root when it upgrades, in document order (fetched once per page, cached for every instance; a sheet on another origin is linked inside the shadow root instead, no CORS setup needed). Add the attribute to your own stylesheet link in `theme-assets.phtml` when your utilities or token overrides must reach the drawer body:

```html
<link rel="stylesheet" href="<?= $escaper->escapeUrl($block->getViewFileUrl('assets/entry.css')) ?>" media="all" data-hyperion-theme-css>
```

On the home, CMS, category, search and product pages the parent inlines a
critical sheet for that page type and loads its stylesheet without blocking
(`docs/development.md`, "Critical CSS per page type"); your own stylesheet
link stays synchronous, so your rules are in place at the first paint and
override the parent's as before. The parent's critical sheets are built from
the parent's own template files: the lists `FOLD_COMMON`, `FOLD_CMS`,
`FOLD_CATEGORY` and `FOLD_PRODUCT` of
`frontend/packages/theme-default/src/css/critical/tailwind.ts` name the
templates whose classes paint the fold of each page type, and a child theme
cannot add to them. An override of one of those templates (the header, the
tile, `product/view.phtml`, the toolbar) is painted by the parent's critical
sheet until the stylesheets apply: a class the parent's copy already uses is
in that sheet, a NEW class is not. Ship the rules of the new classes in the
child's own sheet (it is synchronous, so they are in place at the first
paint), or map the handle back to the synchronous mode with an empty
`critical_css_type` on the `hyperion.head.scripts` block in the child's layout
file for that handle.

### Minification

Magento's JS and CSS minification renames the files it processes to
`.min.js` / `.min.css`. That is harmless for the two entry files, because
the template links them through `getViewFileUrl()`, which adds `.min` by
itself; it would break every other chunk, because the entry imports those
by the file name Vite wrote. `HyperionCore` therefore excludes from
Magento's minification every hashed file directly under an `assets/`
directory (`name.<8 characters>.js`, `name-<8 characters>.js` and the `.css`
twins; see [Minification](./production.md#minification)), and the scaffold
writes exactly that shape:

```js
output: {
    entryFileNames: '[name].js',
    chunkFileNames: '[name].[hash].js',
    assetFileNames: (asset) => (isEntryStylesheet(asset) ? '[name][extname]' : '[name].[hash][extname]'),
},
```

- Do not change `chunkFileNames` / `assetFileNames` to unhashed names.
- A theme scaffolded before `0.9.0-beta.5` has `chunkFileNames: '[name].js'`.
  It keeps working while the build has a single chunk. As soon as it uses a
  dynamic `import()` and JS minification is on, the chunk is published as
  `<name>.min.js` while the entry still imports `./<name>.js` (a 404): copy
  the three `output` lines (and the `isEntryStylesheet` helper) from a fresh
  scaffold into your `vite.config.js`, or add a `minify_exclude` entry of
  your own.
- A file placed outside `web/assets/`, or in a subdirectory of it, is not
  covered by the exclude and is minified and renamed by Magento like any
  other static file.
- The entry files themselves are still processed by Magento's minifier when
  it is on. A deploy of a child theme under JS minification was not part of
  the test runs of this release: check your storefront once after the first
  production deploy.

## Design tokens

Colors are CSS custom properties declared by
`@magentofullstackdev/hyperion-shared/tokens/colors.css` as raw RGB channel
triplets (`37 99 235`, never hex or `rgb()`), which is what lets Tailwind's
opacity modifiers (`bg-primary/50`) work. Override them in your
`src/css/entry.css`:

```css
:root {
    --color-primary: 220 38 38;
    --color-primary-hover: 185 28 28;
}
```

The 42 tokens of `colors.css`:

| Group | Tokens |
|---|---|
| Brand | `--color-primary`, `--color-primary-hover`, `--color-primary-strong` (primary text on a primary tint such as `bg-primary/10`), `--color-secondary`, `--color-accent`, `--color-on-primary`, `--color-on-secondary` |
| Surfaces | `--color-surface`, `--color-surface-raised`, `--color-surface-sunken`, `--color-surface-overlay`, `--color-surface-inverted`, `--color-on-inverted`, `--color-on-inverted-muted` |
| Text | `--color-text-default`, `--color-text-secondary`, `--color-text-tertiary`, `--color-muted`, `--color-heading` (headings, slate-900) |
| Lines | `--color-subtle` (borders of cards and dividers), `--color-field` (the boundary of text fields, selects, checkboxes and steppers: 3:1 against the light surfaces), `--color-subtle-inverted`, `--color-border-default`, `--color-divider`, `--color-focus-ring` |
| States | `--color-error`, `--color-error-hover`, `--color-error-active`, `--color-error-strong` (error text on the `bg-error/10` tint), `--color-on-error`, `--color-success`, `--color-success-strong` (success text on the `bg-success/10` tint), `--color-success-subtle`, `--color-on-success`, `--color-warning`, `--color-warning-strong` (warning text on white and on the `bg-warning/10` tint, 4.5:1), `--color-warning-light`, `--color-on-warning`, `--color-info`, `--color-on-info`, `--color-info-strong` (info text on the `bg-info/10` tint) |
| Commerce | `--color-price-sale` (defaults to `var(--color-error)`) |

The file itself is the reference when a token is added. Spacing and
typography tokens live in `spacing.css` and `typography.css` next to it. The
Tailwind preset (`@magentofullstackdev/hyperion-shared/tailwind/preset`)
maps them to the semantic utilities used by the parent templates
(`bg-primary`, `text-muted`, `border-subtle`, ...), so a rebrand in the
tokens propagates to every template and to the checkout.

### Motion

Durations and curves are the tokens of
`@magentofullstackdev/hyperion-shared/tokens/motion.css`:
`--hyperion-motion-instant` (80ms), `--hyperion-motion-fast` (120ms),
`--hyperion-motion-base` (200ms), `--hyperion-motion-slow` (320ms) and the
curves `--hyperion-ease-standard`, `--hyperion-ease-out`, `--hyperion-ease-in`
and `--hyperion-ease-drawer`, with the Tailwind utilities `duration-instant`
to `duration-slow` and `ease-standard`, `ease-out`, `ease-in`. Custom
properties inherit into shadow roots, so an override on `:root` in your CSS
reaches the components too. Under `prefers-reduced-motion: reduce` every
duration token is 0.01ms. A pair of transitions follows one rule: the exit
uses the next shorter duration than the entry, with `--hyperion-ease-in`.
[How the storefront behaves](./storefront.md#motion) lists what uses which
token.

`--hyperion-motion-fast` is the knob of the fades: the cross-fade between
pages (cross-document view transitions), the fade-in of every htmx swap, the
dimming of the product grid while it loads and the fade-in of the components
that replace a server fallback. `0ms` turns them off.

The rules live in the parent's `_motion.css` and hook into three things a
child component can reuse: htmx keeps the `htmx-added` class on swapped-in
content for its settle delay, and the parent fades `.htmx-added` from
transparent to opaque over the knob; an element that is the `hx-indicator`
of its own request gets `htmx-request` and the product grid uses it to dim
itself to 0.6 while it loads (`hx-indicator="#<grid id>"` on the request
element, or `hx-indicator="this"`); a component that replaces a server
fallback fades in through its `:defined` selector
(`hyperion-swatches:defined`; the gallery does not fade, its first image is
the server's). A new component
opts in with one rule in your CSS, for example
`vendor-countdown:defined { animation: hyperion-fade-in var(--hyperion-motion-fast) both; }`
inside the same `@media (prefers-reduced-motion: no-preference)` block the
parent uses. A component with a shadow root does not see `_motion.css`: it
carries its own reduced motion rules, placed after the transitions they
override.

### Fonts

The theme ships no web font: `--font-family-base` (`tokens/typography.css`)
is the system stack, and the preset's `font-sans`, the document font and the
checkout (`--checkout-font-sans`) all read it. To use a font of your own, put
the files next to your sources (`src/fonts/`), declare them in your
`src/css/entry.css` and point the token at them; Vite copies each file it
finds in a `url()` into `web/assets/` with a hashed name and rewrites the
URL:

```css
@font-face {
    font-family: 'Brand Sans';
    src: url('../fonts/brand-sans.woff2') format('woff2');
    font-weight: 400 700;
    font-display: swap;
}

:root {
    --font-family-base: 'Brand Sans', ui-sans-serif, system-ui, sans-serif;
}
```

The URL is relative to the source file. Keep a fallback
whose metrics are close to the font (or `size-adjust` on a fallback
`@font-face`): a swap to a font of other metrics moves text, and
`pw-cls.mjs` reports it as a layout shift.

### Dark mode

Not shipped. What the tokens allow today: every surface, text, line and
state color of the templates and of the components is a token, so a child
theme can redefine them under `@media (prefers-color-scheme: dark) { :root { ... } }`
(or under a class it sets itself) and most of the storefront follows,
shadow roots and the checkout included. What does not follow: the shipped
templates use no `dark:` utilities (the preset leaves Tailwind's default
`media` strategy, so a `dark:` class in a child template follows
`prefers-color-scheme`; a class based switch needs `darkMode` in the child's
Tailwind config), a few templates use `text-white` on colored
fills, the gallery frames product pictures on white
(`<background>` of the `hyperion_gallery_*` ids in `etc/view.xml`), product
photos and CMS content keep their own colors, and the theme sets no
`color-scheme`, so form controls and scrollbars stay light until you set it.
The contrast pairs of the shipped tokens are checked by a unit test
(`color-contrast.test.js`); a dark palette needs its own check. What a
child theme must keep true for the accessibility claim of the parent is a
checklist in [Accessibility](./accessibility.md#what-a-store-and-a-child-theme-must-keep-true).

### Forced colors

`_forced-colors.css` (entry stylesheet only) keeps the storefront usable in
Windows contrast themes: a control drawn only by a fill or a shadow gets an
`outline` in `ButtonText` (an outline, so no box changes size), focus rings
become a `Highlight` outline, a selected state carried only by a color gets
one too, color swatches keep their color with a `CanvasText` boundary, and
badges, toasts and bottom bars get a boundary. A child component drawn the
same way adds its rule in an `@media (forced-colors: active)` block of its
own CSS; a shadow root component carries the block in its `static styles`.

### Logical properties

Margins, paddings, offsets, borders, corners and text alignment are written
with logical utilities and properties (`ms-*`, `me-*`, `ps-*`, `pe-*`,
`start-*`, `end-*`, `text-start`, `text-end`, `border-s`, `rounded-s`,
`margin-inline-start`, `inset-inline-end`): they render like the physical
ones left to right and follow the direction of a right to left document.
Write your overrides the same way. In the parent the guard test
`frontend/packages/theme-default/src/__tests__/logical-properties.test.js`
fails on a new physical utility or declaration; the few that keep a physical
meaning (the drawer side, carousel buttons, centered pairs) are listed there
with their reason. Right to left rendering as a whole (drawer side, carousel
direction) is not done yet. One trap: `text-align: start` on a table centers
its header cells, so give the `th` cells their own `text-start`.

### Icons

The recurring icons of the server rendered markup are symbols of one sprite,
built from `frontend/packages/theme-default/src/icons/<name>.svg` into
`assets/icons.<hash>.svg` (manifest key `icons`) and printed once per page as
the first child of `<body>` by `Magento_Theme::html/icons.phtml` (block
`hyperion.icons`). Templates draw one through the view model:

```php
<?php $icons = $viewModels->require(\Magentofullstackdev\HyperionCore\ViewModel\Icon::class); ?>
<?= /* @noEscape */ $icons->render('heart', 'w-5 h-5') ?>
<?= /* @noEscape */ $icons->render('close', 'w-4 h-4', ['aria-label' => (string) __('Close')]) ?>
```

It prints `<svg><use href="#hi-<name>"/></svg>`, decorative
(`aria-hidden="true"`) unless an `aria-label` or `aria-labelledby` is given;
the classes stay literal in your template, where Tailwind sees them.
`Icon::has('<name>')` tells whether the sprite holds a name, and a name it
does not hold prints nothing (logged once per request).

The sprite is the parent's build: a child theme cannot add a name to it.

- A new icon: inline its `<svg>` in your template, or print a hidden sprite
  of your own (a block in `after.body.start` with `<symbol id="...">`
  elements under an id prefix of your own) and reference it with a
  hand-written `<use href="#...">`. `Icon::render()` only knows the parent's
  names.
- A replaced icon: a second symbol with the same `hi-<name>` id loses to the
  parent's, which comes first. Override `Magento_Theme::html/icons.phtml`
  and print a sprite that holds every parent name (your drawing for the ones
  you replace), so `Icon::render()` keeps working for all of them.
- Inside a shadow root (the Lit components, the mini-cart drawer body) a
  `<use>` cannot reach the document's sprite: those icons are inline SVG in
  the component or the fragment template, and are replaced there.

### Product image ratios

Product images keep the ratio of their image id in the theme's
`etc/view.xml` on every screen and are never cropped; there is no admin
setting for it. The ids a child theme sets in its own `etc/view.xml`:

| Where | Image ids | Default |
|---|---|---|
| Listing tiles, the quick add dialog, the related, upsell and cart cross-sell cards | `category_page_grid` (the ratio), `category_page_grid_240` and `category_page_grid_600` (the other `srcset` widths of the tiles, same ratio) | 400 x 500 (4:5) |
| List mode tiles | `category_page_list` | 240 x 300 |
| Product page stage | `hyperion_gallery_400`, `hyperion_gallery_600`, `hyperion_gallery_800`, `hyperion_gallery_1200` (change the four together; `frame` pads each picture into the box) | 4:5 |
| Thumbnails, lightbox and zoom | `product_page_image_small`, `product_page_image_large` | 300 x 300, 1200 x 1800 |
| Cart items, wish list, compare page | `cart_page_product_thumbnail`, `wishlist_thumbnail`, `product_comparison_list` | as in the file |

The image boxes take a literal ratio class for 1:1, 4:5, 3:4, 2:3, 3:2, 4:3
and 16:9; any other ratio is held by the image's `width` and `height`
attributes. After a change run `bin/magento catalog:images:resize` once. The
`contain-intrinsic-block-size` estimate of the deferred tiles in
`_listing.css` assumes 4:5: a theme with another tile ratio overrides it with
the height its tiles measure.

## Markup contracts the parent JavaScript relies on

The parent's components and HTMX wiring find their markup by `data-hyperion-*`
attributes. An override that keeps them keeps the behavior (and the zero
layout shift); an override that drops them loses it silently. The attributes
below are the ones a template override is most likely to touch.

**Skeletons (no layout shift).** `<hyperion-swatches>` and `<hyperion-gallery>`
render after their chunk arrives, so the server renders a placeholder with
the exact geometry of the component: the swatch rows come from
`Magento_Catalog::product/swatches/skeleton.phtml` (rows from
`SwatchConfig::getSkeletonRows()`, the option texts in transparent ink so the
pills wrap like the real ones; the tile and the product page variants differ
in height), and `product/view.phtml` renders a strip of 5rem thumbnail boxes
under the first image. Both carry `data-hyperion-swatch-skeleton` /
`data-hyperion-gallery-skeleton`, which the parent hides once the host is
`:defined`. An override of a tile, of `product/view.phtml` or of the swatch
markup must keep the skeleton (or render the component's final size some
other way); `node e2e/pw-cls.mjs <baseUrl>` from `frontend/` measures the
result.

**Add to Cart.** Every Add to Cart form carries `hx-sync="this:drop"` (a
second submit while the first is in flight is dropped), no `hx-disabled-elt`
and no `hx-indicator`. Its submit button is `data-hyperion-atc` and holds two
sibling spans as direct children, after the optional icon:
`<span data-hyperion-atc-label>` with the label and
`<span data-hyperion-atc-busy aria-hidden="true">` with the busy text
("Adding to cart..."). The parent's `_components.css` lays the button out as
a grid in which the busy text overlays the row of the icon and the label, so
the button has the size of the larger state from the first paint, and swaps
them while the form has htmx's `htmx-request` class. An override of a tile or of the product page
copies that markup; without the spans the
form still works and only the busy text is missing. A third span is optional:
`<span data-hyperion-atc-added aria-hidden="true">` with the text shown for
a moment after a successful add ("Added" with the check icon on the tiles, the
product page, its phone bar and the quick add dialog), while the button
carries `data-hyperion-added`. A button without it keeps its label. The wish list and
compare forms carry `hx-sync="this:drop"` too. The former
`#hyperion-add-to-cart-indicator` element no longer exists.

**Listings and Load more.** `product/list.phtml` wraps its shell in
`if (!$append)` and marks the tiles list `data-hyperion-tiles`: an append
request (`append=1` on the fragment URL) answers with the tiles `<li>` only
plus the `load_more` child block (`product/list/load-more.phtml`) swapped
out of band. The link in that block carries
`hx-trigger="intersect once, click"` in scroll mode and a status line the
parent's `listing-load-more.js` moves the keyboard focus to after the swap.
An override of `list.phtml` must keep the `$append` branches, the
`data-hyperion-tiles` attribute and the `load_more` child; the toolbar and
pager share `HyperionCatalog\ViewModel\Listing`, which decides the mode and
builds every fragment URL (`getStateFragmentUrl()` for sort, direction, mode,
page size and the pager, `getAppendFragmentUrl()` for Load more): both carry
the active layered navigation filters, so never concatenate a query string
in a template. An override of `Magento_Theme::html/pager.phtml` asks
`isListingPager($block)` before it prints those URLs: a listing page can hold
other pagers, such as the one of a product widget. The grid root and the
layered navigation carry `hx-sync="#<grid id>:replace"`, which makes the listing controls one request
queue (a newer request aborts the one in flight); a form of your own inside
the grid needs its own `hx-sync`, or it joins that queue. Back and Forward
reload the public URL (htmx keeps no history snapshot), so a component must
not rely on `htmx:historyRestore`.

**Navigation and mega menu.** The top menu (category tree or mega menu
group) is one markup contract: `[data-hyperion-topmenu]` on the root list,
`[data-hyperion-submenu]` on every nested list, a toggle button per item with
children. A mega menu root item adds `data-hyperion-mega-item` and a
`div[data-hyperion-mega-panel]` child next to the link wrapper; the panel is
anchored to the header's full width by the rules in the parent's
`_topmenu.css`, the `::after` of the link wrapper bridges the strip of header
between link and panel, and `lib/mega-hover.js` keeps the panel open with an
`is-open` class for 250 ms after the pointer leaves. A header restyle must
keep those attributes and may restyle `[data-hyperion-mega-panel]` freely;
item-level selectors need `:not([data-hyperion-mega-panel])` because the
panel is a `div` child of the item like the link wrapper. The mobile drawer
renders the same tree as an accordion.

A root item with children prints its toggle button at every width, with
`data-hyperion-root-toggle` next to `data-hyperion-submenu-toggle` and
`aria-expanded`; on the desktop bar it is the disclosure of the item's panel
or flyout. The parent's `_topmenu.css` gives it a fixed 24 px box from the
first paint (the root link gives it half of its end padding), hides it with
a mouse until it has the keyboard focus (it stays focusable, never
`display: none`) and shows it always on a device without hover. A copy of a
`_topmenu.css` of an earlier release still hides every toggle from `lg`
(`lg:hidden` is gone from the markup): copy the shipped file again.
Once `lib/mega-hover.js` runs the menu carries `data-hyperion-hover-intent`
and a root item opens on its `is-open` class only, not on `:hover` or
`:focus-within`. The keyboard and touch model the markup must keep working:

| Input | Result |
|---|---|
| Tab | root link, its toggle, the next root link: the links of a closed panel are no Tab stops |
| Enter or Space on the toggle, a tap on it | opens or closes the panel; the focus stays on the toggle |
| Arrow Down on the root link or the toggle | opens the panel and moves the focus to its first link |
| Escape inside an open panel | closes it; the focus goes to the toggle (or stays on the root link) |
| Escape inside a nested flyout of the category tree | closes that flyout only and focuses the link of its item |
| Tab out of the item, a press outside it | closes the panel |
| Focus passing over a root link | opens nothing |
| A tap on a root link | follows the link |

The phone menu is an edge fragment of its own: the block
`hyperion.topmenu.mobile` is a `HyperionCore\Block\EsiFragment`, and the menu
inside it is `hyperion.topmenu.mobile.inline` (alias `inline`, argument
`device=mobile`). A layout that set a template or arguments on
`hyperion.topmenu.mobile` targets `hyperion.topmenu.mobile.inline`.
`HyperionNavigation\Block\Topmenu` does not build core's menu markup
(`getHtml()` of core returns an empty string; the events still run). Without
JavaScript the header prints one link to the footer's category list
(`#hyperion-footer-shop`, the `id` of its `<ul>` in `html/footer.phtml`): an
override of the footer keeps that `id`.

**Search dropdown.** The autocomplete fragment root is
`[data-hyperion-search-suggest]`; its aside holds a
`[data-hyperion-recent-searches]` section with a
`[data-hyperion-recent-searches-list]` list that the parent's
`lib/search-history.js` fills from `localStorage` (key
`hyperion_recent_searches`, per store path) after every swap, with DOM calls
only; the signed-out page removes that key, with the recently viewed and
compared products, as long as an override of
`Magento_Customer::logout.phtml` keeps `data-hyperion-signed-out`
([Checkout](./checkout.md#drafts-typed-data-kept-in-the-browser)). The
aside hides itself through a `:has()` rule in the parent's
`_components.css` when every section in it is hidden. An override of
`Magentofullstackdev_HyperionSearch::suggest.phtml` keeps those three
attributes to keep the recent searches.

**Print buttons.** A `<button>` or `<a>` that carries `data-hyperion-print`
opens the browser's print dialog on a click (`lib/print.js`, one delegated
listener; a disabled control is ignored and a link does not navigate). The
compare page's "Print This Page" button uses it. The attribute only acts on
buttons and links: the order print pages carry
`data-hyperion-print="invoice|shipment|creditmemo"` on their content
wrappers, which a click does not print.

**Announcements.** Every page prints two visually hidden live regions,
`#hyperion-announce-polite` (`role="status"`) and
`#hyperion-announce-assertive` (`role="alert"`), in
`Magento_Theme::html/notifications.phtml`. They are empty at load and only
their text changes: the toast carries no `role` and no `aria-live` and is
announced through them (assertively for `data-tone="error"`), also over an
open drawer or dialog. An override of that template keeps both elements; a
template of your own never inserts a live region together with its text.
On the cart page the status line `#hyperion-cart-status` (block
`hyperion.cart.status`) receives the result of every cart action as an out
of band swap, and the mini-cart drawer states its own changes: it reads the
product name from `[data-hyperion-minicart-item-name]` and the sentences
from the `line-updated-label` and `line-removed-label` attributes of
`<hyperion-mini-cart>`.

**Names, fields and tables.** A control whose accessible name is a visible
word plus a hidden part keeps the space OUTSIDE the hidden span
(`<?= __('Remove') ?> <span class="sr-only"><?= $name ?></span>`): HTML
minification drops a space that follows the start tag of a span with
attributes. Text fields, selects and checkboxes use `border-field`, not
`border-subtle`; primary text on a primary tint uses `text-primary-strong`.
The order lists keep their ARIA table roles (`table`, `row`, `columnheader`,
`cell`) on the grid boxes, and each value keeps its column
label for the card layout below 1280 px. `pnpm lint:a11y` of the parent
workspace reads these patterns ([Development](./development.md#accessibility)).

**Labels of icon-only controls (tooltips).** A link or button drawn as an
icon shows its word above itself while it is hovered (on a device that can
hover) or has the keyboard focus. The label is an element, the LAST child of
the control, hidden from the accessibility tree; the control keeps its own
`aria-label`, which contains the label's words:

```php
<a href="<?= $escaper->escapeUrl($viewUrl) ?>"
   aria-label="<?= $escaper->escapeHtmlAttr(__('View order %1', $incrementId)) ?>">
    <?= /* @noEscape */ $icons->render('eye', 'w-5 h-5') ?>
    <span data-hyperion-tooltip="end" aria-hidden="true"><?= $escaper->escapeHtml(__('View Order')) ?></span>
</a>
```

- Alignment, the attribute value: empty centers the label on the control,
  `start` puts its start edge on the control's start edge, `end` its end
  edge on the control's end edge (for a control at the end of a row, so the
  label grows toward the row instead of out of it).
- States: hidden at rest; shown on `:focus-visible` and on `:hover` under
  `(hover: hover)` (a tap on a touch screen shows nothing); Escape hides
  every shown label without moving the focus or the pointer and without
  consuming the key (a dialog or a menu still closes on it), until the
  control has neither the pointer nor the focus. The label is a child of the
  control, so the pointer can move onto it without hiding it. It fades in
  only under `prefers-reduced-motion: no-preference` and hides at once; in
  forced colors it gets a `CanvasText` border.
- Room: the label is out of the flow, 6 px above the control, 26 px high on
  one line and 42 px on two, wrapping at 10rem (40% of the viewport on a
  narrow screen). Keep it to two lines and give the control that much room
  above it. The control becomes `position: relative` through a rule of no
  specificity, so a rule of yours that positions it wins.
- What a child theme or a module needs: the span as the last child, the
  `aria-label` on the control, and nothing to register. The theme stylesheet
  styles it (`_tooltip.css`) and the entry loads `lib/tooltip.js` when the
  page holds a `[data-hyperion-tooltip]` element. Never reference the label
  with `aria-describedby`, and do not give the control a `title` as well. A
  label that a component renders on a page whose server markup has none
  needs the component's host to dispatch `hyperion:rendered`, or the library
  is never requested.

The order lists are the first use: View Order, Reorder and Cancel Order in
`Magento_Sales::order/history.phtml`, `order/recent.phtml` and their
`Magento_OrderCancellationUi` copies, in the table and in the cards;
`<hyperion-order-cancel>` renders the Cancel Order label from its
`tooltip-label` attribute. The sort direction control of the listings
(`Magento_Catalog::product/list/filter-bar.phtml`) shows its label under the
icon below `md` (`max-md:bottom-auto max-md:top-full` on the span): the header
covers what is above the sticky Filter and Sort bar.

## Overriding templates and layouts

Templates: copy the parent file to the same path in your theme, for example
`app/design/frontend/Vendor/Theme/Magento_Catalog/templates/product/view.phtml`.
The parent lives in `vendor/magentofullstackdev/theme-hyperion/` after a
Composer install. Keep the parent's conventions: escape with the
engine-provided `$escaper`, keep Tailwind class names literal in the file
(the JIT scanner reads `.phtml` files; string-built class names are not
generated), and give inline `<script>` tags an explicit `type`.

Layouts: always `referenceBlock` / `referenceContainer` an existing block.
Re-declaring a core block with `<block name="...">` discards the children
other modules scheduled inside it (this is how reCAPTCHA containers silently
disappear from forms). Example, showing address fields on the registration
form:

```xml
<?xml version="1.0"?>
<page xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
      xsi:noNamespaceSchemaLocation="urn:magento:framework:View/Layout/etc/page_configuration.xsd">
    <body>
        <referenceBlock name="customer_form_register">
            <arguments>
                <argument name="show_address_fields" xsi:type="boolean">true</argument>
            </arguments>
        </referenceBlock>
    </body>
</page>
```

(`Magento_Customer/layout/customer_account_create.xml` in your theme.)

Body classes: one `<attribute name="class" value="..."/>` per class; Magento
joins a multi-word value into a single hyphenated token.

### Removing a head block

The theme renders `head.additional`
([Storefront containers](./extensions.md#storefront-containers)), so a head
block of any module reaches the page. Core's own children that only feed RequireJS (the analytics and
Ads tags, the form key provider, the SRI hashes, the translation config)
and core's Open Graph block are removed by name in the parent's
`Magento_Theme/layout/default.xml`. To remove one more, for example a
third-party block that only prints `x-magento-init` (nothing processes it
on this theme), add to your theme's `Magento_Theme/layout/default.xml`:

```xml
<referenceBlock name="the.block.name" remove="true"/>
```

A removal in the `default` handle also removes a block that a page-specific
handle declares.

### Templates the optional modules print into

The in-store pickup and delivery modules ([Delivery](./delivery.md)) add to
theme templates without layout changes. An override of one of these files
merges the parts of the shipped file:

- `Magento_Sales::order/info.phtml` and `Magento_Sales::order/print/details.phtml`:
  the block at the top of the file (`$pickup`, `$pickupHtml`, `$deliveryHtml`)
  and its conditional parts print the pickup card in place of the shipping
  address and the delivery request under the shipping method (markers
  `data-hyperion-store-pickup`, `data-hyperion-order-delivery`; the request is
  `Magento_Sales::order/info/delivery.phtml`, data `delivery_lines`). The
  `<?php if ?>` lines start at column 0, so they print no whitespace.
- `Magento_Checkout::success.phtml`: the same top block (`$pickup`,
  `$pickupHtml`, `$pickupMessage`, `$deliveryLine`) prints the pickup card and the delivery line
  (`data-hyperion-delivery-summary`).
- `HyperionCheckout::checkout.phtml`: the `shipping-extensions` block of the
  skeleton (`data-hyperion-skeleton-part="shipping-extensions"`,
  `data-hyperion-skeleton-extension`, `data-hyperion-skeleton-kit`, rows from
  `CheckoutSkeleton::getShippingKitRows()`) reserves the space of the
  first-party kits; without it nothing breaks, the kits move the layout when
  they mount. `CheckoutSkeleton` is Internal: its rows may change in a minor
  release, so compare this block with the parent's after an update.
- `Magento_CatalogSearch::result.phtml`: the `data-hyperion-search-beacon`
  marker (`HyperionSearch\ViewModel\SearchBeacon`) counts the term of a
  results page served from the page cache.
- `Magento_Sales/layout/sales_order_printshipment.xml` keeps the block
  `hyperion.order.printshipment.private` (`cacheable="false"`): the customer
  print shipment page shows session data.

A child theme can delete its overrides of `Magento_Catalog::category/header.phtml`,
`Magento_Catalog::category/wrapper.phtml`, `Magento_Catalog::product/list/related.phtml`,
`Magento_Cms::html/hero.phtml` and `Magento_LayeredNavigation::layer/view-sidebar.phtml`:
the theme no longer ships them and nothing renders them.

### Footer links

The footer's Customer service column lists four designed entries (contact,
orders and returns, privacy, terms) and then every link modules add to
core's `footer_links` block, which the theme keeps under `hyperion.footer`:
Advanced Search, Search Terms when `catalog/seo/search_terms` is on, RSS
when `rss/config/active` is on, third-party links. A link to one of the four
designed pages is dropped as a duplicate.

- Remove a link by the name of its block:
  `<referenceBlock name="catalog-search-advanced-link" remove="true"/>`.
- Add one the core way, with a `Magento\Framework\View\Element\Html\Link\Current`
  block inside `<referenceBlock name="footer_links">`.
- An override of `Magento_Theme::html/footer.phtml` calls
  `$block->getServiceLinks()` (rows of `label` and `url`) to keep them.

The footer block (`HyperionNavigation\Block\Footer`) is not stored in the
block cache: the page cache already holds it on a cacheable page. To store
it, set a lifetime in seconds on the block in your theme's
`Magento_Theme/layout/default.xml`; it is then cached on pages that can be
stored, per store, vary string of the HTTP context and page URL, and purged
with the categories, CMS pages and the about block it shows:

```xml
<referenceBlock name="hyperion.footer">
    <arguments>
        <argument name="cache_lifetime" xsi:type="number">3600</argument>
    </arguments>
</referenceBlock>
```

### Brand name and footer text

The wordmark of the header and of the footer, and the accessible name of
the logo link, print the store's name: Store Information > Store Name, then
the store group name, the website name, the host
(`HyperionNavigation\Model\StoreBrand`). Nothing in the theme prints
"Hyperion". The paragraph under the footer logo is the optional CMS block
`hyperion-footer-about`; create it in the admin, no template override is
needed.

Template-side logic: prefer a view model passed as a layout argument (every
Hyperion `.phtml` also receives `$viewModels`, a registry provided by
`HyperionCore`) over block subclasses.

## Adding a Lit component

### How the parent loads its components

The parent's entry (`src/js/entry.js`) carries no component code of its own
besides the confirm dialog and the small libraries every page needs (form key,
error texts, the registry): every component and every page library is a
dynamic `import()`, nearly all of them in one of three loader maps, and its chunk is requested only when
the page needs it, once the theme stylesheet applies.

| Map | When the chunk is requested | Examples |
|---|---|---|
| `EAGER` | on every page | `hyperion-dropdown`, `hyperion-mini-cart`, `hyperion-notification` |
| `ON_PRESENCE` | when an element matching the key (a CSS selector) is in the document: at start, after every htmx swap, inside a `<template>`, or in a shadow root its host announces with a `hyperion:rendered` event (`detail.root`) | `hyperion-gallery`, `hyperion-tabs, hyperion-tab`, `[data-hyperion-product-grid], [data-hyperion-tile]` (the listing library) |
| `ON_INTENT` | on the first pointer enter, focus, touch or click inside a matching element; a click that arrives while the chunk loads is performed once it is there, and a link is followed when the chunk fails | the header search, the size guide, `[data-hyperion-quick-add]` |

Rollup gives each loaded module its own chunk, except the modules listed by
path in `CHUNK_GROUPS` of the parent's `vite.config.ts`, which share one
chunk per group: `header` (the drawers, the toast, the page messages and the
libraries they share), `lists` (wish list and compare toggles, the browser
lists), `express` (the express checkout slot and the PayPal buttons) and
`product-bar` (the sticky add bar and the quantity steppers). The manifest
keeps the source path of each grouped module as a key of its group's file.

Each component is a class module without side effects
(`components/gallery.js` exports `HyperionGallery`) next to a registration
module (`components/hyperion-gallery.js`) that defines the tag through
`window.hyperion.define()` unless it is already claimed.

### Your own component

```bash
npx hyperion add component size-note
```

writes `src/js/components/size-note.js` (the class),
`register-size-note.js` (defines `<vendor-size-note>`, the vendor name of
your theme being the prefix) and `size-note.test.js` (run by `npm test`),
imports the registration in `src/js/entry.js` and prints the markup for the
template. `--shadow` renders it into a shadow root. What follows is what it
wrote, and why.

A child theme's components live in the child's own bundle, not in the
parent's maps. Extend `HyperionLightElement` (a `LitElement` whose
`createRenderRoot()` returns the element itself, so Tailwind utilities reach
its markup), give the tag a prefix of your own (`hyperion-` is the parent's: a child tag
under it could collide with a later parent component), and register it from
your entry:

```ts
// src/js/components/countdown.ts
// SPDX-License-Identifier: MIT
import { html } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';

export class VendorCountdown extends HyperionLightElement {
    static properties = { until: { type: String } };
    until = '';

    render() {
        return html`<span class="text-sm text-muted">${this.until}</span>`;
    }
}
```

```js
// src/js/entry.js
import '../css/entry.css';
import { VendorCountdown } from './components/countdown.ts';

hyperionDefine('vendor-countdown', VendorCountdown); // the helper the scaffold writes
```

A component only some pages use can stay out of the entry the same way the
parent does it: `if (document.querySelector('vendor-countdown')) import('./components/register-countdown.js');`
gives it a chunk of its own (named `<name>.<hash>.js`, the shape the
minification exclude expects). Use the element in a template:
`<vendor-countdown until="2026-12-31"></vendor-countdown>`. Server-render the
initial markup where you can, with the geometry of the upgraded element, so
the page is complete and does not shift before the module loads.
HTMX-swapped fragments are upgraded automatically because custom elements are
defined globally (a lazily imported chunk needs its own check after a swap).

### Replacing, extending or removing a parent component

`window.hyperion.define('<tag>', Class)` registers a class for a parent tag
before the parent does; the parent then never defines its own class for that
tag. The [component reference](./components.md) lists every tag with its
attributes, events, slots and parts. In `src/js/entry.js`:

**Extend**: subclass the parent's class module to keep its behavior and
change one thing.

```js
import { HyperionGallery } from '@magentofullstackdev/hyperion-theme/components/gallery';

class VendorGallery extends HyperionGallery {
    connectedCallback() {
        super.connectedCallback();
        this.dataset.vendorReady = '';
    }
}
hyperionDefine('hyperion-gallery', VendorGallery);
```

The public surface of a parent class is what the reference documents; a
member that starts with `_` or `#` can change in any release.

**Replace**: a class of your own under the parent's tag. It receives the
markup and the attributes the template prints, so keep what other scripts read
(the events it fires, its `data-hyperion-*` attributes).

```js
import { html } from 'lit';
import { HyperionLightElement } from '@magentofullstackdev/hyperion-shared/lit';

class VendorRecentlyViewed extends HyperionLightElement {
    render() {
        return html`<p class="text-sm text-muted">Ask us about what you saw.</p>`;
    }
}
hyperionDefine('hyperion-recently-viewed', VendorRecentlyViewed);
```

**Remove**: claim the tag without a class. The element stays in the page as
the template printed it, so take its block out in the layout as well when
nothing of it should show.

```js
hyperionDefine('hyperion-recently-viewed', null);
```

- `hyperion.define('<tag>', null)` claims a tag without defining anything
  (the component is removed); `hyperion.isClaimed('<tag>')` tells whether a
  tag is claimed; `hyperion.version` is the parent's version.
- The claim works because the scaffold's script tag carries
  `data-hyperion-claims`: the parent then registers its confirm dialog and
  requests its chunks after your entry ran. Remove the attribute when the
  theme replaces nothing.
- A claimed tag of its own chunk is never downloaded. A chunk that defines
  two elements (`hyperion-tabs` with `hyperion-tab`, `hyperion-accordion`
  with `hyperion-accordion-item`) is skipped only when both are claimed.
- A claimed tag inside a chunk group (`hyperion-dropdown` and
  `hyperion-notification` in `header`, `hyperion-list-toggle` in `lists`,
  `hyperion-express-slot` and the PayPal buttons in `express`) is still
  downloaded with its group, because the group serves other elements of the
  page; only its definition is skipped. The mini-cart is in no group, so
  replacing it saves its download.
- The confirm dialog (`hyperion-confirm`) is part of the entry: it can be
  replaced, its code is downloaded anyway, and it cannot be removed because
  `hx-confirm` needs it.

For confirmations use `hx-confirm` (routed to the parent's
`<hyperion-confirm>` dialog), and for toasts rely on the single
`#hyperion-notification` placeholder the parent renders once per page; never
add a second one.

## The htmx contract

The parent loads htmx 2 and the whole 1.x line stays on it. A child theme may
rely on what follows; it must not load a second htmx.

- **Settings** (`HyperionCore\ViewModel\HtmxConfig`): no `eval` (so no
  `hx-on`, no `js:` values and no filter expressions in `hx-trigger`), no
  scripts in swapped markup, no history snapshots (Back and Forward reload
  the public URL), a 20 second time limit.
- **Inheritance** is htmx's own: `hx-target`, `hx-swap`, `hx-sync`,
  `hx-indicator`, `hx-confirm` and the others apply to everything inside the
  element that carries them. A form or link you add inside a parent region
  that has them (the product grid, the layered navigation, the cart form)
  names its own `hx-target`, `hx-swap` and `hx-sync`, or stops them with
  `hx-disinherit="*"` on its container.
- **htmx events** keep their version 2 names: `htmx:configRequest`,
  `htmx:confirm`, `htmx:beforeRequest`, `htmx:beforeSwap`, `htmx:afterSwap`,
  `htmx:oobBeforeSwap`, `htmx:oobAfterSwap`, `htmx:afterSettle`,
  `htmx:afterRequest`, `htmx:responseError`, `htmx:sendError`,
  `htmx:timeout`. Work on swapped markup in `htmx:afterSettle`.
- **Theme events** on the document: `hyperion:cart-added` and
  `hyperion:cart-changed`, `hyperion:notify` (shows a toast: `detail: { tone,
  text, autoClose }`), `hyperion:rendered` (an element that rendered parent
  components into its shadow root announces it: `detail.root`),
  `hyperion:cookie-consent`.
- **Request headers** your controllers can read: `HX-Request`, `HX-Target`,
  `HX-Current-URL`.
- **Response headers** the parent's controllers send, and yours may:
  `HX-Redirect` (the session ended, or the next step is a page),
  `HX-Push-Url` and `HX-Replace-Url` (listings: always the public URL, never
  the fragment's), `HX-Trigger` (`hyperion:cart-added`), `HX-Reswap: none`
  (nothing to swap, only out of band parts).

## The npm packages

All three are published as source (`src/`, `tailwind.config.ts`, README,
LICENSE); a TypeScript-aware bundler such as Vite is required. Versions move
together with the Composer packages (<!-- hyperion-version -->`0.9.0-beta.11`<!-- /hyperion-version -->).

| Package | Contents | Exports |
|---|---|---|
| `@magentofullstackdev/hyperion-shared` | design tokens, Tailwind preset, `HyperionLightElement`, HTML sanitizer | `.` (barrel), `./tokens/*` (`colors.css`, `motion.css`, `radius.css`, `spacing.css`, `typography.css`, `index.css`), `./tailwind/preset`, `./lit`, `./lit/*`, `./html`, `./captcha` (the base class of the image CAPTCHA field). Dependency: `@tailwindcss/typography`. Peer dependencies: `lit ^3.1.2`, `tailwindcss ^3.4.0` |
| `@magentofullstackdev/hyperion-theme` | theme entry, `hyperion-*` components, critical CSS sources, the `hyperion` CLI (`bin/hyperion.js`) | `.` (the entry), `./components/*` (class and registration modules), `./lib/*`, `./css/*`, `./tailwind`, `./package.json`, with type declarations, and at its root `custom-elements.json` (the [Custom Elements Manifest](./components.md)) and `vscode.html-custom-data.json`; bin `hyperion`. Dependencies: `hyperion-shared`, `lit`, `htmx.org`, `photoswipe` |
| `@magentofullstackdev/hyperion-checkout` | the Lit checkout application (`<checkout-app>`), payment renderers, REST client, signal store, the extension types and the testing kit | `main: ./src/main.ts`, `./extension-api` (types), `./testing`, `./testing/harness.html`, `./fixtures/*.json`, `./src/*`. Dependencies: `hyperion-shared`, `lit`, `@lit-labs/signals`, `signal-polyfill` |

The scaffolded child theme depends on all three. Note that the checkout is a
separate bundle served by the `HyperionCheckout` module, not by the theme. A
payment renderer, a shipping extension or a checkout field of another module
needs no rebuild of that bundle: it is a pool entry plus a custom element in
the module's own static files, see [Extending Hyperion](./extensions.md). A
change to the checkout itself means rebuilding the bundle, see
[Checkout](./checkout.md).
