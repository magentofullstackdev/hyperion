# Changelog

All notable changes to Hyperion are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Release automation: `frontend/build/release.mjs <version>` writes the version into every Composer and npm manifest (found by glob, the development sample modules as a separate group that is never published), into the version marked regions of the documentation and into `CHANGELOG.md`, and refuses a release section without the four upgrade note lines; `--check` verifies that every manifest carries one version (and the version of the tag in CI), `--dist-tag` prints the npm dist-tag of a version.
- `.github/workflows/release.yml` on a `v*` tag (by hand: a rehearsal that publishes nothing, unless `dry_run` is switched off on a tag): the frontend and PHP gates of the tagged commit, the version and tag checks, the Composer repository (Satis) with an install smoke test into a new Mage-OS project, the npm tarballs with their checksums and a CycloneDX SBOM, npm trusted publishing (off until configured), the GitHub Pages deploy and a GitHub Release with the changelog section. It replaces `satis.yml`.
- End-to-end CI: `.github/workflows/e2e.yml` runs the Playwright scripts every night against Mage-OS 4.0 with the Luma sample data behind the shipped VCL (`.github/e2e/`, a Docker Compose stack that also serves as a local store in three commands, see `CONTRIBUTING.md`), plus Lighthouse on four page types; `.github/workflows/ci-image.yml` publishes the prebuilt Mage-OS image it starts from.
- `HyperionCore/etc/nginx/hyperion-edge.conf.sample`: a complete nginx configuration for the TLS edge in front of Varnish and the backend behind it (PURGE refused at the edge, proxy buffers, a rate limited sign in location, HTTP/2). The end-to-end stack renders its web server from it.
- CI: the VCL test suite on Varnish 7.7 and 8, a Node 24 leg, `pnpm audit --prod`, a size budget of the entry script, the theme stylesheet and the checkout bundle (`frontend/build/size-budget.json`), static contract checks of the theme against the installed Mage-OS (every template override has an upstream file, every referenced block or container exists; reported, not blocking yet), an install of `HyperionCore` into a project without reCAPTCHA UI, review and wish list, Dependabot version updates and CodeQL.
- `frontend/build/upstream-drift.mjs`: compares the upstream files of the theme's overrides between two Magento or Mage-OS trees.
- `BUILD_INFO.json` next to the theme and checkout manifests (package version, Node, pnpm and Vite versions), and `frontend/.nvmrc`.
- `docs/upgrading.md`: the steps of an upgrade and the recovery from a Composer checksum error.

### Changed

- `docs/varnish.md`: why the health probe of the VCL can mark the backend sick on a Mage-OS 4.0 install without a page cache backend (every page answers 503) and the setting that avoids it.
- `SECURITY.md` states the supported versions by tier, the response times (acknowledgement within five working days, a fix or a disclosed plan within 30 days) and a scope that includes the VCL, the nginx sample and the demo store.
- The Composer archives of the modules no longer contain their `Test/` directories (`archive.exclude`); the tests stay in the repository. Archives of earlier releases are unchanged.

### Upgrade notes

- **VCL or nginx change:** none (the nginx sample is new; no change is required).
- **Schema or data patch:** none.
- **Configuration default change:** none.
- **Child theme contract change:** none.

## [0.9.0-beta.8] - 2026-12-02

A storefront release: listings get a filter drawer on phones, a Load previous link and their position back after Back; the product page gets a 4:5 gallery that downloads only what it shows, swatches operable from the keyboard, a phone add bar, a size guide and JSON-LD structured data; the header search is a combobox with an instant panel; fragments render on a layout of their own; the Varnish VCL is hardened and ships with a test suite. Read the upgrade notes at the end of this section before you update.

### Added

**Listing**
- Phones (below 768 px): the layered navigation is a drawer (`<hyperion-dropdown id="hyperion-filter-drawer" drawer-below="md">`) opened from a sticky Filter and Sort bar (`Magento_Catalog::product/list/filter-bar.phtml`), with a row of active filter chips and a footer with "Show N products" and Clear all. From 768 px the listing looks as before.
- Infinite loading: a Load more answer replaces the address with the URL of the appended page, so a reload or a shared link opens page N. Such a page shows a "Load previous products" link above the tiles, which inserts the page before without moving the visible products, and the status line names the range ("Showing 13 to 36 of 50 products").
- Back from a product page to a listing restores the position of the product's tile without fetching the earlier pages again (`sessionStorage` key `hyperion_listing_return`, one record per tab).
- First and last page links and jump links in the pager; the jump follows Stores > Configuration > General > Design > Pagination > "Pagination Frame Skip".
- Without JavaScript (`@media (scripting: none)`) phone listings hide the Filters button and the drawer's "Show N products" button, and the layered navigation is part of the page.
- A live region for the listing status, `[data-hyperion-listing-status]`, on category and search result pages.
- Hover image: with a mouse a grid tile shows the product's second gallery image, and a color dot its variant image. Nothing is requested before the hover and touch screens never swap. Category grids load the gallery for it (one query per page, grid mode only); search results show no hover image yet.
- Tile badges, Stores > Configuration > Hyperion Theme > Hyperion Theme > Catalog > "Product tile badges" (`hyperion/catalog/tile_badges`, default New and On sale): at most two per tile, "New" inside the product's Set Product as New dates, the discount in percent, and "Only N left" for Low stock (off by default, it reads the stock of every tile).
- Quick add: with "Quick add on product tiles" (`hyperion/catalog/quick_add`, Yes) and Add to Cart from listings on, a configurable tile shows up to five color dots that open the product page with that color selected, and its "Choose options" link opens a quick add dialog in place of the option pickers (a sheet on phones, a card from 640 px). The dialog lists every option of the product, preselects the option of a filtered listing, keeps the image ratio of `category_page_grid` and adds to the cart without leaving the listing; a modified click, a page without script or a chunk that fails to load opens the product page.
- "Hide Reviews on Product Tiles on Phones" (`hyperion/catalog/tile_hide_rating_mobile`, Yes): below 768 px listing tiles leave out their rating row; the product page and the quick add dialog keep the rating.
- Product image transition: in browsers with cross-document view transitions the tile image grows into the product image on the way from a listing or a product widget to the product page ("Animate the Product Image from Listings to the Product Page", `hyperion/performance/product_transition`, Yes; body class `hyperion-vt-product`, transition name `hyperion-product-image`). Nothing moves under reduced motion, for a new tab, a tile out of view or while the quick add dialog is open.

**Product page**
- Gallery: a 4:5 stage with four framed candidates (image ids `hyperion_gallery_400`, `hyperion_gallery_600`, `hyperion_gallery_800`, `hyperion_gallery_1200` in the theme's `etc/view.xml`) and a `sizes` value that matches the real column at every breakpoint; variant images carry the same candidates. Only the active image and its neighbors are downloaded (the others load when they become a neighbor), with two or more images the scroll track is the gallery's one tab stop (`role="group"`, `aria-roledescription="carousel"`, arrow keys, Home and End), zoom shows only where the primary pointer hovers precisely (the large image is requested on the first hover), and the lightbox adds one history entry, so Back closes it.
- Swatches: options are toggle buttons in labeled groups with one focus stop per group and one announcement per change; a missing option is reported under its group before the form is sent. Links of the form `#<attributeId>=<optionId>&...` or `?<attributeCode>=<optionId>` preselect options.
- Phone add to cart bar (block `hyperion.product.sticky_atc`, template `Magento_Catalog::product/view/sticky-bar.phtml`), revealed by script once the main button leaves the screen. A hidden bar is not focusable, it stays hidden without JavaScript or before the script runs, and the focus inside a bar that hides moves to the button it stands in for. A quantity stepper on the main form.
- Size guide: configurable products with swatches show a "Size guide" button under the options that opens the CMS block named in `hyperion/catalog/size_guide_block` (default `hyperion_size_guide`; empty hides the button), served by the edge cached endpoint `/hyperion/block/sizeguide`. Creating, enabling, editing or disabling the block purges the product pages.
- Buy box content: an enabled CMS block with the identifier `hyperion_pdp_buybox` shows under the Add to Cart button of every product page (block `hyperion.product.buybox.cms` in `hyperion.product.info.after_addtocart`). Saving it, or any CMS block placed in a product page container, purges the product pages.
- Below 768 px the product detail tabs are an accordion (`<hyperion-tabs accordion-below="md">`): several items may be open, and closed panels are `hidden="until-found"`, so find in page and links to an anchor inside them reach them.
- Structured data in JSON-LD: one `Product` or `ProductGroup` per product page (up to 50 salable variants as `hasVariant`, an `AggregateOffer` above that and for bundle and grouped products; `aggregateRating` and the 10 newest approved reviews while reviews are on), a `BreadcrumbList` on every page with at least two breadcrumbs, an `Organization` on every page from the store information (Stores > Configuration > General > Store Information, the header logo), and a `WebSite` with a `SearchAction` on the home page. The offer price is the price of the cached context (guests and crawlers see the NOT LOGGED IN price); `priceValidUntil` is the end date of a special price only while that price is the one offered today (store time zone), and a product or variant whose page hides its price behind the MSRP (MAP) carries no offer, as it carries no `product:price:*` Open Graph tags and no `price` / `price_formatted` in its client side record (`data-hyperion-product-meta` of tiles and the product page, the wish list sidebar, the search suggestions; recently viewed cards then show no price). Nothing of it is printed while the structured data of `MageOS_Seo` is on (`mageos_seo_general/structured_data/enabled`).
- Product document settings, Stores > Configuration > Hyperion Theme > Hyperion Theme > SEO, all empty by default: `hyperion/seo/brand_attribute` and `hyperion/seo/gtin_attribute` (attribute codes; a GTIN prints only as 8 to 14 digits), `hyperion/seo/shipping_rate` with `hyperion/seo/shipping_country` (both set: `shippingDetails`; one country in the admin, a comma separated list of ISO codes through `config:set`), `hyperion/seo/return_days` (an integer adds `hasMerchantReturnPolicy`, `0` means no returns) and `hyperion/seo/return_fees` (`free` or `customer`).

**Search**
- The header search is an ARIA combobox (arrow keys, Enter, Escape), a sheet on screens below 1024 px; Ctrl or Cmd+K opens it unless the focus is in a field.
- An empty search field opens an instant panel: recent searches (with a "Clear recent searches" option) and recently viewed products from the browser, popular terms and top categories from `hyperion/search/suggest?q=` (one request per page view, edge cached, purged by category saves).
- In the typed suggestions the Add to Cart and Select Options controls of the product cards sit outside the list of options: the listbox holds options only, the field keeps the focus while the arrow keys move through the options, and Tab reaches the first card action. The popup shows at most 20 products.

**Navigation and header**
- Drawers (`<hyperion-dropdown placement="drawer">`, the mini-cart) have a header with their title and a close button, move the focus to their first control, make the rest of the page inert, and close on Escape or on the backdrop. New on `<hyperion-dropdown>`: the attributes `drawer-below="sm|md|lg|xl"` and `close-label`, the methods `show()` and `close()`, the events `hyperion-dropdown-open` and `hyperion-dropdown-close`, the shadow parts `header`, `title`, `close` and `body`.
- In the phone menu a category with children opens with a "Shop all <category>" link, in the category menu and in the mega menu.
- Header autohide on phones and tablets: the header slides away while the page scrolls down and comes back on the way up ("Hide the header while scrolling down", `hyperion/design/header_autohide`, Yes; the header carries `data-hyperion-header-autohide`).
- Announcement bar: an enabled CMS block with the identifier `hyperion_announcement` prints above the header (container `hyperion.header.announcement`, class `.hyperion-announcement`, not sticky).
- "Category Menu Depth" (`hyperion/navigation/max_depth`, 4; 0 renders every level).
- Mega menu: hover intent (100 ms to switch, 250 ms of grace), an underline on the current item, promotional images of CMS block items in a 4:3 frame (`[data-hyperion-mega-panel] [data-hyperion-mega-block] img`) and loaded lazily (a `loading` attribute in the block content wins).
- Speculation rules in Chromium browsers: same-origin links are prefetched on hover ("Prefetch Pages on Hover", `hyperion/performance/speculation_prefetch`, Yes) and may be prerendered ("Prerender Pages on Hover", `hyperion/performance/speculation_prerender`, No). Session routes (checkout, customer account, wish list, orders and the like), logout, form key and store switch URLs are excluded, and so are links with `data-hyperion-no-prefetch`, `hx-get`, `hx-post`, `data-post`, `rel="nofollow"`, `download` or `target="_blank"`. Save Data and energy saver modes turn them off. `<hyperion-gtag>` waits for the activation of a prerendered page.

**Cart and mini-cart**
- Cross-sell products in the mini-cart ("Show cross-sell products in the mini-cart", `hyperion/cart/minicart_crosssell`, Yes; block `hyperion.minicart.crosssell`, class `HyperionCheckout\Block\Minicart\Crosssell`, template `Magento_Checkout::minicart/crosssell.phtml`). The drawer reads the last added product without clearing it, so the cart page still lists that product's cross-sells first.
- "Open the mini-cart after adding a product" (`hyperion/cart/open_minicart_after_add`, No).
- The add to cart toast carries a "View cart" link and stays 6 seconds; a successful htmx add answers `HX-Trigger: hyperion:cart-added` (an add from an express button does not).
- The mini-cart follows cart changes made in another tab (BroadcastChannel `hyperion-cart`), shows "We could not load your cart." with "Try again" when its content fails, and requests nothing without a session cookie.
- Phone checkout bar on the cart page (block `hyperion.cart.sticky_bar`, template `Magento_Checkout::cart/sticky-bar.phtml`, handle `hyperion_cart_extensions`), revealed by script while the summary's checkout button is off screen, with the same rules as the product page bar.
- `<hyperion-notification>` is a popover in the top layer where the browser supports it, listens to `hyperion:notify` on `document` (`detail: { tone, text, autoClose }`), exports `notify()` from `components/notification.js` and closes on Escape; on phones it rises from the bottom center. A toast shown while a modal dialog is open moves into the dialog and can be used.

**Content and CMS**
- 404 page: a new head block (`hyperion.cms.noroute`, template `Magento_Cms::noroute.phtml`) with links to the top categories and the home page; `HyperionNavigation\ViewModel\TopCategories::getLinks(int $limit = 6)` gives the first level of the category menu to any template.
- Content typography (`_prose.css`) for CMS pages and blocks, PageBuilder text, the product and category descriptions and the size guide; the class `not-prose` takes an element and its subtree out of it. New Tailwind utility `tracking-heading`.
- Carousels: `<hyperion-carousel>` and `<hyperion-slider>` are named regions (`label`, `roledescription-label`; the slider also `slide-label`), with a pause button while autoplay runs (`pause-label`, `play-label`). Autoplay stops for good at the first touch, key, focus or arrow use and waits while the carousel is off screen or in a hidden tab. Carousel arrows are disabled at the ends without `loop`, hidden for a coarse pointer, and placed outside the track from `lg` when there is room (`--carousel-arrow-size`, `--carousel-fade`).
- `_forced-colors.css`: forced colors rules for tiles, badges, chips and controls (Add to Cart buttons and the cart bar's checkout link get an outline), for child themes to extend.
- PageBuilder elements the filter rewrote carry `data-hyperion-pb="1"` and are left alone by a later pass (a CMS block inside a CMS page); a module that renders its own element can set the attribute to make the filter skip it.

**Images**
- Responsive tile images: the ids `category_page_grid_240` and `category_page_grid_600` next to `category_page_grid`.
- A zero-byte `.skip` file next to an image whose WebP or AVIF came out larger than the source (with `skip_if_larger`) stops the retries until the source changes; it is removed with the companions.
- Camera photos with an EXIF orientation get upright companions (with GD, `ext-exif` is suggested).
- Deleting an image in the WYSIWYG image browser or in the media gallery removes its WebP and AVIF companions, every resized variant and their `.skip` files; only paths that resolve inside the media directory are touched.

**Security and rate limiting**
- `hyperion/security/trusted_proxies` accepts CIDR ranges (`10.0.0.0/8`, `fd00::/64`) next to single addresses; addresses are compared in binary form (an IPv4 mapped IPv6 address equals its IPv4 address), and a port suffix in `X-Forwarded-For` entries is ignored.
- `bin/magento hyperion:shield:whoami --peer=<REMOTE_ADDR> [--xff="<X-Forwarded-For>"]` prints the client key the rate limiter would use for a request (read only).
- The review list fragment (`/hyperion/review_product/listajax`) has a rate limit group of its own, `review_list` ("Review List Requests per 10 Seconds", `hyperion/security/review_list_limit`, 30, 0 disables).
- With trusted proxies configured, a private peer that is missing from the list and forwards `X-Forwarded-For` logs a warning, at most once per 10 minutes.
- An htmx request with an invalid or missing form key (a tab left open past the session) answers 422 with the toast "Your session has expired" instead of core's redirect, on every state-changing storefront action (quantity change, remove, coupon, add to cart, compare, wish list): `HyperionCore\Plugin\Framework\App\Request\CsrfValidatorPlugin` changes only what the refusal answers, core's validation always runs, and a request without `HX-Request` keeps core's behavior. The cart keeps its lines, and a quantity field goes back to the last value the cart confirmed whenever a change is refused.
- "Cache Debug Token" (`hyperion/security/debug_token`, default scope): a reference value documented next to the debug access list of the VCL; PHP does not read it.

**Performance and caching**
- The header state is requested only when a session marker cookie exists (`private_content_version`, `persistent_shopping_cart`, a non-empty `mage-messages`, `hyperion_state`), again after a back and forward cache restore, after a cart change in another tab, and when a tab becomes visible after its markers changed; a failed request is retried once after 2 seconds. The guest account menu is part of the cached page.
- Cookie `hyperion_state` (value `1`, path `/`, ten years, `SameSite=Lax`, readable by scripts): set at sign in and when a cart is assigned to the session, removed at sign out. It carries no identifier.
- Product pages carry the cache tag of every category of their breadcrumb trail: renaming or disabling one of them purges the page.
- The asset manifest is cached in the application cache per build; a new build is picked up without a flush.
- htmx requests time out after 20 seconds.
- After a deploy a page that still points at removed chunks reloads once per path (`sessionStorage` key `hyperion_reloaded`); otherwise it stays usable through plain links and forms.
- Listing tiles from the ninth on of each rendered page carry `data-hyperion-tile-deferred` and render with `content-visibility: auto` (estimates of 380 px on phones with the rating row hidden, 400 px with it, and 460 px from `md`); the tiles of a "Load previous" answer never carry it.

**Varnish**
- `acl debug` (`localhost`, `127.0.0.1` by default): only its clients get the cache verdict of the `X-Magento-Debug` request header; for everyone else the header is removed before it reaches Magento.
- A test suite for the VCL under `HyperionCore/etc/varnish/tests/` (`sh tests/run.sh`), passing on Varnish 7.4, 7.6, 7.7 and 8.0; a case covers the `X-Magento-Vary` cookie of private answers. It ships in the Composer package.

**Developer experience and child themes**
- Icon sprite. The recurring icons of the server-rendered markup are symbols of one sprite, printed once per page as the first child of `<body>` and referenced with `<use href="#hi-<name>">`: one file per icon in `frontend/packages/theme-default/src/icons/<name>.svg`, validated and assembled by the build into `assets/icons.<hash>.svg` (manifest key `icons`). Templates print an icon with `HyperionCore\ViewModel\Icon::render('<name>', '<classes>', [attributes])`; `Icon::has()` tells whether a name exists. Icons inside a shadow root (the Lit components, the mini-cart body) stay inline, because a shadow tree cannot reference the document's sprite, and so do one-off drawings (empty states, the review form stars).
- `HyperionCore\Block\AssetManifest::getInlineAsset()`, `getIconSymbols()` and `getStaticImportUrls()`; the page prints one `<link rel="modulepreload">` for each chunk the entry imports statically.
- Motion tokens in `@magentofullstackdev/hyperion-shared` (`tokens/motion.css`): the durations `--hyperion-motion-instant` (80 ms), `--hyperion-motion-fast` (120 ms, same name and value as before), `--hyperion-motion-base` (200 ms) and `--hyperion-motion-slow` (320 ms), the curves `--hyperion-ease-standard`, `--hyperion-ease-out`, `--hyperion-ease-in` and `--hyperion-ease-drawer`, and the Tailwind utilities `duration-instant`, `duration-fast`, `duration-base`, `duration-slow`, `ease-standard`, `ease-out`, `ease-in`. Under `prefers-reduced-motion: reduce` every duration token is 0.01 ms. Shadow root components share one reduced motion block (`lib/motion-styles.js`).
- Component overrides for child themes: `hyperion.define('<tag>', Class)` registers a class for a component tag before the theme does, and the theme then never defines its own class for that tag (nor downloads its chunk, unless the component lives in a chunk group); `hyperion.isClaimed('<tag>')` tells whether a tag is claimed; `hyperion.define('<tag>', null)` removes a component; `hyperion.version` is the theme version. Two exceptions: the confirm dialog is part of the entry (it can be replaced, not removed), and a chunk that defines two elements (`hyperion-tabs` with `hyperion-tab`, `hyperion-accordion` with `hyperion-accordion-item`) is skipped only when both are claimed. Every component is now a class module without side effects (`components/gallery.js` exports `HyperionGallery`) next to its registration module (`components/hyperion-gallery.js`), so a child theme can import and extend the class. A child entry that replaces components carries `data-hyperion-claims` on its `<script type="module">` tag (the scaffold of `hyperion create` writes it): the theme then registers its confirm dialog and requests its chunks after that script ran.
- `@magentofullstackdev/hyperion-theme` has an `exports` map (`.`, `./components/*`, `./lib/*`, `./css/*`, `./tailwind`, `./package.json`) and ships type declarations (`types/`, generated by `build:types` when the package is packed).
- One tile template, `Magento_Catalog::product/list/tile.phtml`, for the category and search grids and the CatalogWidget grid: per-tile data in the block's `hyperion_tile`, render options in `hyperion_tile_options` (keys in the file's docblock). `HyperionCatalog\ViewModel\TileBadges` computes the badges.
- `HyperionCore\Model\Htmx\FragmentLayoutFactory` (`@api`, `get($handle, $extraHandles = [])`): fragment controllers and `FragmentRenderer` render on a layout that loads only the fragment handle, after the new base handle `hyperion_fragment_root` (containers `content` and `sidebar.main`, blocks `product.price.render.default` and `formkey`).
- `HyperionCore\ViewModel\JsonLd`: the JSON-LD encoder and the `MageOS_Seo` precedence rule shared by every structured data document; `HyperionCatalog\Model\Gallery\StageSources`: the responsive candidates of the gallery stage and of the variant images.
- `HyperionCore\Model\Htmx\RequestContext::markFragmentResponse()`, `isFragmentResponse()`, `markVaryChanged()` and `isVaryChanged()`; `MessageCollector::collectFailure(string $text)`. `RequestContext`, `Model\Session\StateMarker` and `FragmentLayoutFactory` implement `ResetAfterRequestInterface`.
- Listing behavior is one chunk, `lib/listing.js` (`installListing(document)`), loaded when `[data-hyperion-product-grid]` or `[data-hyperion-tile]` is in the page. `lib/scroll-lock.js` exports `setPageInert(on, except)`, `lib/search-history.js` exports `clear(scope)`, and `HyperionConfirm.ask(message, { confirmLabel })` is public.
- `#hyperion-notification` carries the texts of the theme's own error toasts: `data-error-generic`, `data-error-network`, `data-error-status`, `data-error-rate-limit`.
- Theme stylesheets in the mini-cart: every `link[data-hyperion-theme-css]` is adopted in order, and a stylesheet on another origin is linked inside the shadow root (no CORS setup needed). New shadow parts `title`, `close`, `error`, `notice`, `footer`, `item-list`; the fragment's footer is `data-hyperion-minicart-footer`.
- Button component classes `.btn-primary`, `.btn-secondary`, `.btn-icon` and `.btn-link` (`_components.css`; their hover and focus states and the hit areas for coarse pointers in `_component-states.css`).
- Layered navigation component classes `hyperion-filter-card`, `hyperion-filter-summary`, `hyperion-filter-option`, `hyperion-filter-count` (`_listing.css`).
- End to end tools: `frontend/e2e/pw-snapshot.mjs` (deterministic full-page and fold screenshots of 20 pages and states on four viewports, and a pixel comparison of two captures) and the flags `--assert`, `--json <file>` and `--manifest <path>` of `pw-perf.mjs` (document bytes, inline SVG count, JavaScript requests on a cold first load, size of the entry and of its static imports; with `--assert` also the document sizes: category and search 350,000 B, product 260,000 B). New `pw-mobile-ux.mjs` (filter drawer, phone add bar, Back restore, header, as guest and customer), new parts of `pw-cls.mjs` (`interactions`, `drawers`, `overflow`, `prepend`) and of `pw-a11y.mjs` (`forced-colors`, `reduced-motion`, `targets`), and `--with-customer` for `pw-listing-state.mjs`.

### Changed

**Listing**
- On desktop the toolbar starts with the sort select and its direction and ends with the product count, the view switch and the page size (`[data-hyperion-toolbar-summary]`); its source order is its visual order at every width.
- Category pages with the page layout "Empty" show the filters as the inline row above the grid (`Magento_LayeredNavigation/page_layout/empty.xml`); inline filter dropdowns close on Escape and on an outside click.
- The layered navigation prints much lighter markup: `hx-target` and `hx-swap` are declared once on `#hyperion-layered-nav`, `#hyperion-active-filters`, the option lists and the chips row of the filter bar, and filter, chip and Clear all links carry only `href` and `hx-get`. The address bar follows the fragment answer's `HX-Push-Url` header (links no longer carry `hx-push-url`), and a degraded answer leaves it unchanged.
- "Remember Category Pagination" (`catalog/frontend/remember_pagination`) applies to the sort, filter, page size and mode swaps of category and search pages: the remembered page size applies to a filter swap, and a fragment answer that changes a remembered value is private.
- The category grid fragment answers 404 for a category in "Static block only" display mode.
- "Automatic Loads Before the Button" (`hyperion/catalog/infinite_scroll_auto_pages`) counts from the page the listing was opened at: `?p=3` with a value of 2 loads pages 4 and 5 by itself.
- Tiles show wish list and compare as icon buttons on the image (compare from `md`), and the review summary as stars and "(count)"; a tile whose product has no review yet prints "Be the first to review this product" in the same row, linked to the product's review form (`#review-form`), while reviews are on (`catalog/review/active`). The image boxes of the tiles, the quick add dialog, the related, upsell and cross-sell cards and the gallery stage follow the ratio their image id has in `etc/view.xml` (1:1, 4:5, 3:4, 2:3, 3:2, 4:3 and 16:9; any other ratio is held by the image's `width` and `height`): images are never cropped. `category_page_grid` is 4:5 now.
- Recently viewed and recently compared products follow core's "Lifetime" settings (`catalog/recently_products/recently_viewed_lifetime`, `recently_compared_lifetime`, in seconds), show no price once a record is an hour old, and keep only links of the store's origin.
- `SwatchConfig` builds a smaller listing configuration; the product page configuration carries the FPT (`weee`) of each variant when FPT descriptions are displayed, and lists each variant image list once (`imageSets`, with `images` mapping a child id to its index), so children with the same pictures share one list.

**Product page**
- No microdata in the theme (product view, prices, bundle price, reviews, breadcrumbs): structured data is JSON-LD only, and the product page `<body>` no longer carries `itemtype` / `itemscope`. The price container carries `data-hyperion-price-scope`.
- The product section no longer adds a container of its own inside the page container (its content is 32 px wider); the main button has `id="product-addtocart-button"`.
- `hyperion:gallery-update` carries the configurable product's id in `detail.productId` (it was the child's id); the child is in `hyperion-swatch-change`. When it connects, the gallery dispatches `hyperion:gallery-request` on the document, and swatches that already hold a selection answer with `hyperion:gallery-update`, so a preselected variant (a link from a tile's color dot, the cart line edit page) shows its own images whatever the order the two chunks load in. `<hyperion-swatches>`: `price-target` is a selector list (every match is written), new `summary-target`, `select-label`, `tier-price-label`, `tier-save-label`, `tier-list-label`.
- PayPal on the product page shows one button (Pay Later through the Pay Later message, when enabled near the button); its box reserves one button height (the configured height, 45 px by default) and shows an "Express checkout" placeholder bar until the button is ready. Cart and mini-cart are unchanged.
- The breadcrumbs of a product page depend on the URL only: the URL's category when the URL carries one, else the deepest active category of the product under the store root (the lowest id on a tie), never the category the visitor saw last. Store roots other than the default one work.

**Navigation and header**
- Drawers close on their backdrop, Escape or their close button, no longer on any outside click. The phone menu dialog is named "Menu".
- `page.wrapper` is a flex column (`page-wrapper flex flex-col grow`) and the footer container carries `page-footer mt-auto`, so the footer sits at the bottom of short pages.
- The category menu depth is `hyperion/navigation/max_depth`; Hyperion no longer sets core's `catalog/navigation/max_depth`.

**Cart and mini-cart**
- The mini-cart dialog is named by its title (`title-label`, through `aria-labelledby`) instead of `trigger-label`; its `title` slot is no longer rendered; `--panel-header-background` defaults to `rgb(var(--color-surface))`.
- Cart thumbnails are `<picture>` elements with the WebP and AVIF companions; the discount code row has no card chrome and the gift message rows are quieter. `<hyperion-coupon-form>` has a `required-label` attribute and sends no empty code.

**Content and CMS**
- Headings: `--color-heading` is slate-900 (was slate-500), and `h1` and `h2` get -0.01em letter-spacing where no tracking utility is set. Content typography: PageBuilder text, HTML Code and banner text use a 28 px line height and 20 px paragraph margins, plain CMS pages and the 404 content use the prose scale.
- The warning toast is filled with `--color-warning-strong` (amber-700), `--color-error-hover` is red-700, and `--font-family-base` drives `font-sans` and the document font.
- The theme no longer styles the Luma sample content (home promo grid, content headings, "Left Menu" category blocks, the sample privacy page): `Magentofullstackdev_HyperionSampleData` ships those styles (`view/frontend/web/css/source/luma-sample.css`) and writes them into `pub/media/styles.css` at `setup:upgrade`. The module no longer removes the `{{MEDIA_URL}}styles.css` link from the head includes; a one-time data patch adds it back for the Hyperion store views that lack it.
- `HyperionSampleData` creates the CMS blocks `hyperion_pdp_buybox` and `hyperion_size_guide` once, when no block with that identifier exists.

**Images**
- `category_page_grid` is 400 x 500 (4:5) instead of 400 x 400.
- The customer and shared wish list cards, the image row of the compare page and the item thumbnails of the PayPal Express review page show the whole image in a box that follows their image id (`wishlist_thumbnail`, `product_comparison_list`, `cart_page_product_thumbnail`) instead of cropping it to a square.
- `bin/magento catalog:images:resize` writes the WebP and AVIF companions of every size in the same run and then invalidates the cached pages of those products; a resize triggered by a web request queues one message per product image instead of one per cache file, and the `hyperion.image.convert` consumer looks the cache files up under every hash directory of the product image cache, one created while it runs included (a new image size, quality or watermark).
- A multi-width `<source>` of a format (tiles, gallery, CMS images) is printed only when every width of the `<img>` has its companion in that format; until then that format is left out and the JPEG candidates serve.
- `hyperion:image:convert --force` replaces companions in place, and stale companions (older than their source) are encoded again the same way.
- The CMS image rewrite (picture, intrinsic sizes, priority hint) runs only on storefronts that render with Hyperion (or a theme in the `themes` argument of `HyperionCore\Model\Design\ThemeScope`), only in the frontend area and never in emails. On a CMS page route (`cms_index_index`, `cms_page_view`, `cms_noroute_index`) exactly one image per request gets `fetchpriority="high"`: the first `<img>`, in render order, of the main content (the CMS page block, or a CMS block or widget block inside the `content` container); when that image is lazy or the output already declares a `fetchpriority`, no other image gets it. Other routes get no hint from HyperionImage.
- `conversion_mode`, `max_pixels`, the WebP and AVIF `quality` and `skip_if_larger`, and the `variants` settings of `hyperion_image` are default scope only. For `enabled` (general, WebP, AVIF) the default value decides what is converted, the website value whether that website prints `<source>`.
- On remote media storage (a `remote-storage` driver other than `file`) HyperionImage converts nothing: it logs one warning per process, `hyperion:image:convert` prints it and exits 0, and the storefront prints no `<source>`.
- Imagick decodes with the coder of the file header (`jpeg:` or `png:`) and refuses anything else.

**Security and rate limiting**
- IPv6 clients share one rate limit bucket per /64 network, and `100.64.0.0/10` (carrier grade NAT) counts as a non-public address, so such a peer is treated as a local proxy.
- A rate limited page route answers a small HTML page (still HTTP 429, `private, no-store`, `Retry-After`, `noindex`); fragments and scripts keep the text body.
- Plain messages of `HyperionCore\Model\Htmx\MessageCollector` are escaped (allowed tags `a`, `b`, `strong`, `i`, `em`, `u`, `span`, `div`).

**Performance and caching**
- The `public` cache header of the `/hyperion/*` fragments reaches the client only behind Varnish (`system/full_page_cache/caching_application` 2 with the full page cache on); with the built-in cache they keep the kernel's headers, with the full page cache off they answer `private, no-store`.
- Private fragment answers never send a vary value of their own: they renew the `X-Magento-Vary` cookie the request carried when it still equals the value computed for the request (with core's cookie metadata), and let core delete it when the session has the default context. A request that changed a context value marks it with `RequestContext::markVaryChanged()` and sends core's cookie.
- The tile settings (Add to Cart from listings, quick add, badges, the phone rating, swatches in the listing, reviews, low stock, wish list, catalog mode, image formats) are part of the block cache key of the category grid and of the CatalogWidget products list (`HyperionCatalog\Model\Listing\TileSettings`): a changed setting shows once the page cache is refreshed, without a block cache flush.
- The product page templates, `Magento_Theme::html/header.phtml` and `html/footer.phtml` print their markup flush left, like the tile and the layered navigation (less HTML on every page). An override keeps working with its own indentation; a copy keeps a space or a newline after an echo that a word or an attribute follows, because PHP drops the newline after `?>`.
- The review star distribution reads the product's reviews instead of scanning the votes table; `CompareData` skips the item collection when the compare list is empty.
- Markup and styles use logical properties and utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `text-end`, `border-s`, `rounded-s`, `margin-inline-start`, `inset-inline-end`) instead of the physical ones, in the theme templates, the module templates, the CSS partials and the shadow sheets. Left to right rendering is unchanged (pixel comparison of 136 captures); the direction-aware behavior (drawer side, carousel and slider direction) is not part of this change.
- Product ratings are one element, `<span class="hyperion-stars" role="img" aria-label="..." data-rating="0..10">`, drawn by `_stars.css`, instead of five inline SVG stars.
- The entry loads a component chunk when its element is present in the page (at the start, after an htmx swap, inside a `<template>`), instead of importing 24 chunks on every page; only the dropdown, the mini-cart and the notification are loaded everywhere. A new component needs a line in the loader maps of `src/js/entry.js` (`EAGER`, `ON_PRESENCE`, `ON_INTENT`) in addition to its file. Shared code and small components are bundled into four chunk groups (`header`, `lists`, `express`, `product-bar`, listed in `CHUNK_GROUPS` of `vite.config.ts`), the head preloads the entry only, and a cold first load requests 7 scripts on the home page, 11 on a category, 14 on a product page and 5 on an empty cart. A click on the size guide button, the search or a link that opens an on-intent component (the quick add link of a tile) that arrives while its chunk loads is held and performed by the component once the chunk is there; a link is followed when the chunk fails.
- Transitions follow the motion tokens: Tailwind's default transition duration is 120 ms instead of 150 ms (also in the checkout build, which uses the same preset), `ease-out` is `cubic-bezier(0.2, 0, 0, 1)`, the off-canvas drawers (navigation, mini-cart) open in 320 ms on a spring-like curve and close in 200 ms. On `<hyperion-dropdown>` and `<hyperion-mini-cart>`, `--transition-duration` is now the opening duration (default `var(--hyperion-motion-slow)`) and the new `--transition-exit-duration` (default `var(--hyperion-motion-base)`) the closing one; `--dropdown-overshoot-color` and `--panel-overshoot-color` (default: the surface color) paint the strip that covers the curve's overshoot at the panel's edge. `--slide-transition-duration` defaults to `var(--hyperion-motion-slow)`.

**Varnish**
- Marketing parameters are stripped only as whole parameter names (anchored on `?` and `&`): a parameter whose name merely ends with a listed one is no longer cut, and a listed parameter's value is removed whole.
- `/hyperion/review_product/` and the private fragment URLs with a store code in front (`/default/hyperion/header/state`) are passed.
- A PURGE whose `X-Forwarded-For` holds a list (relayed by a proxy) answers 405 before the ACL check.
- A background refresh of a stale object answered with a 5xx or a 429 is abandoned: the stale copy keeps being served (within 300 seconds of its TTL while the backend is healthy, the whole grace while it is sick). A foreground miss answered with an error is unchanged.
- ESI is parsed only in responses flagged `X-Esi: 1` (set by Hyperion on every frontend response whose body holds `<esi:include`).
- The VCL header states the supported Varnish line, 7.4 to 8.

**Developer experience and child themes**
- `HyperionCore\Model\Htmx\NotificationRendererInterface::render()` has a fourth parameter, `?array $action = null` (`['label' => string, 'url' => string]`).
- Child themes that import the theme partials: the htmx busy states moved from `_components.css` to `_component-states.css`; the order document, cart and checkout skeleton rules from `_components.css` to `_cart-account.css`; the open state of the desktop flyout from `_topmenu.css` to `_topmenu-open.css`.
- The critical sheets are built from the fold templates without interaction variants and with a core of the content typography: tables, quotes or code in a CMS fold are styled once the theme stylesheet applies.
- The sidebar templates have a `count-labels` attribute; the phrases `%1 items (few)` and `%1 items (many)` are translated only in the catalogs whose language has those plural forms.
- `--hyperion-motion-fast` is declared in the shared `tokens/motion.css` instead of the theme's `_theme.css` (same name, same value).
- `dismissAllNotifications()` is exported by `lib/scroll-lock.js` instead of the notification component.

### Removed

- The unused components `<hyperion-checkout>`, `<hyperion-image-zoom>` and `<hyperion-rating>` with their chunks, and the custom properties `--zoom-scale`, `--checkout-border-radius`, `--checkout-section-gap` and `--rating-star-size`.
- Deep imports of `@magentofullstackdev/hyperion-theme` outside the `exports` map no longer resolve: `src/js/components/hyperion-x.js` is `components/hyperion-x` (or `components/x` for the class), `src/js/lib/x.js` is `lib/x`, `src/css/x` is `css/x`, `tailwind.config.ts` is `tailwind`.
- The PageBuilder accordion renderer `HyperionCms\PageBuilder\Renderer\Accordion` (pool key `accordion`): core PageBuilder has no accordion content type. The component `<hyperion-accordion>` stays.
- `HyperionCore\Model\Cache\TtlPolicy`, `HyperionCore\Block\Category\LayoutWrapper::getGridClass()`, `HyperionCore\Observer\CheckoutEmptyCartRedirect` (core already redirects an empty cart), the empty `HyperionCore/etc/events.xml` and `HyperionCatalog\Model\Listing\FragmentPage`.
- `HyperionSampleData\Model\LumaStylesheetLinkRemover`: the module no longer removes the `{{MEDIA_URL}}styles.css` link (`Model\LumaStylesheetLinker` and a data patch add it back where it is missing).
- `ProductList::hasPriceRenderFailed()` and `getHtmxAttributes()`, `ProductView::hasPriceRenderFailed()` and `getSuperAttributeInputName()` (`HyperionCatalog\ViewModel`); the layout handle `hyperion_catalog_product_addtocart`, which was never loaded.

### Fixed

- Varnish VCL: the marker of an uncacheable answer (an error, a redirect, a `private` response, the HTTP 400 of the listing filter limit) now lives 120 seconds, with no grace and no keep. It lived one day plus the 3 days of grace, as in Magento's own VCL, and each marker holds the response headers in the transient storage: a crawler walking filter combinations filled that storage with several gigabytes. Cached pages and their grace are unchanged. Install the new `default.vcl` (`HyperionCore/etc/varnish/default.vcl`, with your own backend and purge ACL) and reload Varnish.
- The PageBuilder filter rewrites only the elements it handles (slider, map) and keeps every other byte of the stored content. It re-serialized the whole content through libxml, which nested an `<img>` inside the preceding `<source>` of a `<picture>`, reformatted entities and, on libxml 2.14 or later, left an `<!--?xml encoding="UTF-8"-->` comment at the start of the content. A handled element nested in an element whose renderer leaves it alone is now rewritten, and a malformed element that the parser would close early keeps its stored bytes instead of losing part of its content.
- With "Remember Category Pagination" on, the header state request and the other private fragments no longer rewrite the `X-Magento-Vary` cookie, which split the page cache.
- With "Remember Category Pagination" on, the public fragments (the menu, the listing swaps, the search suggestions) no longer clear the remembered toolbar values of the session: a remembered sort or page size survives the next page view, a listing swap honors it, and an answer rendered for another cache variation than the one the request named is not stored (`HyperionCore\Plugin\Framework\App\Action\CatalogContextPlugin` puts the remembered values into the HTTP context before every Hyperion action, as core does for its own pages).
- With "Remember Category Pagination" on, a remembered value equal to the listing default no longer puts listing answers and the other answers of the same visitor into different cache variations (the remembered values are registered the same way for every answer before the variation is computed). The redirect that core's category page answers after a toolbar change sends the vary cookie of the listing it leads to.
- Varnish: the `X-Magento-Vary` cookie is read only as a cookie of that exact name (at the start of the `Cookie` header or after a `;`); a longer cookie name or a value that merely contains the text no longer selects a cache variation.
- Category pages with the page layout "Empty" lost the layered navigation (also on a filtered page).
- The product gallery picked a 600 px image for the 728 px column of a 1920 px wide window; the `sizes` value follows the real column at every breakpoint.
- A key typed right after opening the search (a click on the toggle or Ctrl / Cmd+K) reaches the field: it takes the focus at once.
- `SwatchConfig` no longer leaves `current_product` registered after it rendered a tile configuration.
- The header wish list and compare links are named "N items in wish list" and "N items in compare list" ("1 item in ..." for one) while their count badge shows, so the name contains the visible number.

### Upgrade notes
1. **Commands.** `composer update "magentofullstackdev/*"`, `bin/magento setup:upgrade` (data patches of `HyperionSampleData`), `bin/magento setup:di:compile` on an emptied `generated/` (new classes, plugins, a console command, constructor signatures), `bin/magento setup:static-content:deploy -f`, `bin/magento cache:flush`, then ban Varnish. No schema change. A child theme built with the npm packages moves them to the new version and rebuilds its assets.
2. **Dependencies.** `module-hyperion-core` newly requires `magento/module-directory` and `symfony/http-foundation` (`^6.4 || ^7.0 || ^8.0`) and moves `magento/module-re-captcha-ui`, `magento/module-review` and `magento/module-wishlist` to `suggest` (`module-hyperion-catalog` and `module-hyperion-customer` still require review and wish list, so the suite installs them as before). `module-hyperion-catalog` requires `magento/module-cms` and sequences on `Magento_Cms`; `module-hyperion-image` requires `magento/module-email` and suggests `magento/module-media-gallery-api` and `ext-exif`. Without `Magento_ReCaptchaUi` no storefront form renders a reCAPTCHA. `module-hyperion-catalog` also requires `magento/module-catalog-widget` and sequences on `Magento_CatalogWidget`.
3. **Product images.** `category_page_grid` is 4:5 now (400 x 500) and the theme adds `category_page_grid_240`, `category_page_grid_600` and `hyperion_gallery_400` to `hyperion_gallery_1200`: run `bin/magento catalog:images:resize` once, which also writes the WebP and AVIF companions and invalidates the affected pages (or let the on demand resize fill the cache). Cache files made another way get their companions from `bin/magento hyperion:image:convert --paths=catalog/product/cache` or from the `hyperion.image.convert` consumer; until every width has its companion, that format is left out and the JPEG candidates serve. To change the image ratio, a child theme sets `category_page_grid`, `category_page_grid_240` and `category_page_grid_600` (listings) and the four `hyperion_gallery_*` ids (product page) to the new ratio in its `etc/view.xml`, then runs `bin/magento catalog:images:resize`; images are never cropped, and the `contain-intrinsic-block-size` estimate of the deferred tiles in `_listing.css` assumes 4:5 and may be overridden.
4. **Varnish VCL.** Install the new `default.vcl` (with your own backend and ACLs) and reload Varnish. Marketing parameters are matched as whole names (a store that copied the old regex into its own VCL copies it again), `/hyperion/review_product/` and store code prefixed fragment URLs are passed, and a stale object whose background refresh fails keeps being served.
5. **Purges and debug headers.** A PURGE with a list in `X-Forwarded-For` answers 405: a setup that relays purges through a proxy sends them to Varnish directly. The `X-Magento-Debug` verdict is answered only to the clients of the new `acl debug`; the ACL sees Varnish's peer, so listing a TLS terminator or a load balancer there opens the debug headers to every visitor. The shipped ACL lists the loopback address: when the TLS terminator runs on the Varnish host itself, empty the ACL.
6. **ESI.** Varnish parses ESI only in responses flagged `X-Esi: 1`, which Hyperion sets in the frontend area: another application behind the same Varnish that emits `<esi:include>` must send the header too. `feature=+esi_include_onerror` leaves out a failed Hyperion include (`onerror="continue"`) but aborts the page on a failed include of core's ttl blocks, so enable it only on stores without them.
7. **Fragment caching without Varnish.** With the built-in cache the `/hyperion/*` fragments keep the kernel's cache headers, and with the full page cache off they answer `private, no-store`. A proxy other than Varnish must not cache `/hyperion/*` on a `public` header alone.
8. **Fragment layouts.** Fragments render on a layout of their own handle only: no `default` handle, no page layout, no `layout_generate_blocks_*` events. A module that added blocks to a fragment through `default.xml` adds them to the fragment handle (`hyperion_cart_extensions` and the other fragment handles), and a session-bound fragment must not render a `Magento\Framework\Pricing\Render` price box. HTTP context values are set on `ActionInterface::beforeExecute`: a plugin on `AbstractAction::dispatch` is skipped by the fragment controllers.
9. **Constructors.** A subclass or a `di.xml` argument list follows these changes: `HyperionCore\Model\Htmx\FragmentRenderer` takes `(FragmentLayoutFactory $layoutFactory, LoggerInterface $logger)`; the listing controllers `HyperionCatalog\Controller\Category\Filter` and `Controller\Catalog\Search` take `HyperionCore\Model\Htmx\FragmentLayoutFactory` first (the note of 0.9.0-beta.7 named `FragmentPage`, now removed) and gained a last dependency; `ProductView` lost `ImageConfig` and gained `ScopeConfigInterface`, `StoreManagerInterface`, `GetBlockByIdentifierInterface` and `StageSources` at the end; `SwatchConfig` gained dependencies; `ReviewBreakdown` takes `Magento\Review\Model\ResourceModel\Review` first. In `HyperionCore`: `CacheHeaders`, `PublicRouteCacheHeadersPlugin`, `AbstractCartMutationPlugin`, the compare `AbstractHtmxPlugin` (a required `FormKeyValidator`), the cart `AddPlugin`, `Block\Hero`, `Block\AssetManifest`, `ViewModel\Recaptcha`, `Model\Security\TooManyRequests`, `Model\Security\ClientAddress`, `Observer\PopulateBreadcrumbs` and the controllers `Header\State` and `Review\Product\ListAjax` (a `RequestContext` last). `HyperionCatalog\Block\Product\ListProduct` gained `TileSettings $tileSettings` after `InfiniteScroll`.
10. **Removed PHP.** Code that referenced `HyperionCore\Model\Cache\TtlPolicy`, `LayoutWrapper::getGridClass()`, `Observer\CheckoutEmptyCartRedirect`, `HyperionCatalog\Model\Listing\FragmentPage`, `ProductList::hasPriceRenderFailed()`, `getHtmxAttributes()`, `ProductView::hasPriceRenderFailed()`, `getSuperAttributeInputName()`, the layout handle `hyperion_catalog_product_addtocart` or the PageBuilder renderer `HyperionCms\PageBuilder\Renderer\Accordion` (pool key `accordion`) drops the reference. `ProductList::isCompareEnabled()` always returns true.
11. **Notification renderers.** An implementation of `NotificationRendererInterface` adds the fourth parameter `?array $action = null` to `render()`. The contract is beta and may still change before 1.0.
12. **Menu depth.** Hyperion no longer sets core's `catalog/navigation/max_depth` to 4, so core's default 0 applies again to core code that reads it. The top menu reads `hyperion/navigation/max_depth` (4): a store that saved its own core value keeps it for core and sets the new path for the menu.
13. **Listing templates.** In an override of `toolbar.phtml` the sort select lives in `product/list/filter-bar.phtml`, and the count, view switch and page size share one row (`[data-hyperion-toolbar-summary]`). An override of `product/list.phtml` that still calls `getChildHtml('load_more')` prints only the foot: render the child with `getChildBlock('load_more')->setData('hyperion_load_part', 'previous'|'foot')->toHtml()` for Load previous. Tiles render from `Magento_Catalog::product/list/tile.phtml` only: override that file. An override of `product/list/load-more.phtml` adds `data-hyperion-load-more-auto-pages`, `data-hyperion-load-more-page` and `data-hyperion-load-more-first` to the foot (copy the shipped template again): the automatic loading cap is read from them. An override of `Magento_Review::helper/summary_short.phtml` that ignores `getDisplayIfEmpty()` prints nothing for tiles without reviews, as before.
14. **Filter links.** A link inside `#hyperion-layered-nav`, `#hyperion-active-filters` or the chips row of `filter-bar.phtml` inherits the grid target and the swap of its ancestor, and filter links no longer carry `hx-push-url`. A link that must swap something else declares its own `hx-target` and `hx-swap`; a script or a test that read these attributes from a filter link reads the ancestor (`closest('[hx-target]')`) or the `href`.
15. **Gallery and swatches CSS.** The current gallery thumbnail is `[aria-selected="true"]` (was `aria-current`) and the expand button is 44 px. Swatch options are buttons with `aria-pressed` in `role="group"` groups, and an unavailable option is `aria-disabled`, not `disabled`: `::part()` rules or scripts that targeted `[aria-checked]`, `role="radio"`, `radiogroup` or `[disabled]` follow. A listener of `hyperion:gallery-update` that used `detail.productId` as the child's id reads `hyperion-swatch-change` instead. A script that read `images[childId]` of the product page swatch configuration as a list resolves it through `imageSets[images[childId]]` (the tile and quick add configurations keep the list).
16. **Product tabs on phones.** Below 768 px `<hyperion-tabs accordion-below="md">` is an accordion, and every `<hyperion-tab>` gets `slot="tab-N"`. CSS that styled `hyperion-tab:not([active])` or relied on `display: none` of inactive tabs uses `hyperion-tab[hidden]`.
17. **Microdata.** The theme prints no `itemprop` / `itemscope` markup. A child theme or a script that read `[itemprop]` reads the JSON-LD or `data-hyperion-price-scope`. A store with an SEO extension that prints its own `Product` or `BreadcrumbList` documents removes one of the two (only `MageOS_Seo` is detected).
18. **Mini-cart and drawers.** The `title` slot of `<hyperion-mini-cart>` is no longer rendered (the title comes from `title-label`) and the dialog is named by its title. Drawers no longer close on an outside click, only on the backdrop, Escape or their close button.
19. **Notifications template.** An override of `Magento_Theme::html/notifications.phtml` adds the `data-error-generic`, `data-error-network`, `data-error-status` and `data-error-rate-limit` attributes to `#hyperion-notification` (copy them from the shipped template), or the theme shows no error toast and the quick add dialog no text for a failed add (a refused or failed add sent from the dialog is reported in the dialog's own line under the button, not by the toast). While a modal dialog is open (the quick add dialog, a confirm), the toast moves into it so it can be used, and moves back on close: keep `id="hyperion-notification"`, and do not assume its parent is `after.body.start`.
20. **Page layout.** `page.wrapper` is `page-wrapper flex flex-col grow` and the footer container `page-footer mt-auto`: a child theme that relied on block flow for the wrapper's direct children checks elements with auto margins and no width. The product section lost its inner container (the content is 32 px wider).
21. **CSS partials.** A child `entry.css` that lists the parent partials adds `_topmenu-open.css` after `_topmenu.css`, `_component-states.css` and `_cart-account.css` after `_components.css`, and the new `_product.css`, `_stars.css`, `_listing.css`, `_quick-add.css`, `_lightbox.css`, `_announcement.css`, `_header.css`, `_prose.css`, `_forced-colors.css` and `_motion-patterns.css`, in the order of the theme's `entry.css`. A child critical sheet may import `_prose-core.css` (the content typography of the fold) and, for CMS pages, `_prose-tables.css`.
22. **Rate limited pages.** A page route over its limit answers an HTML page with HTTP 429; fragments and scripts keep the text body. IPv6 clients share one bucket per /64 network, so an IPv6 office network now counts as one client per /64; `hyperion/security/trusted_proxies` takes CIDR ranges, and `bin/magento hyperion:shield:whoami` shows the key a request gets.
23. **Cookie `hyperion_state`.** A functional cookie without an identifier, set at sign in and when a cart is assigned to the session, removed at sign out. A cookie notice or a privacy page that lists cookies names it.
24. **Image settings.** `hyperion_image` settings saved at website scope for `conversion_mode`, `max_pixels`, `quality`, `skip_if_larger` and the `variants` group are ignored from now on: set them at default scope. The CMS image rewrite no longer runs in emails or on store views that render another theme.
25. **Recently viewed lifetime.** The recently viewed and recently compared widgets follow core's `catalog/recently_products/recently_viewed_lifetime` and `recently_compared_lifetime`, whose default is 1000 seconds: a product leaves the widget about 17 minutes after the view. Until 0.9.0-beta.7 a product stayed until 20 newer ones replaced it: raise the two values to keep products longer.
26. **Remember Category Pagination.** With `catalog/frontend/remember_pagination` on, the listing fragments read the catalog session, and a fragment answer that changes a remembered value is private.
27. **Tiles and badges by default.** Tiles show the New and On sale badges (`hyperion/catalog/tile_badges`) and, with "Quick add on product tiles" on (the default), color dots and a "Choose options" link that opens the quick add dialog in place of the option pickers of configurable products; below 768 px they hide the rating row (`hyperion/catalog/tile_hide_rating_mobile`). Set the badges to nothing, quick add or the phone setting to No to keep the earlier tiles, then refresh the page cache.
28. **Sample data.** A store that kept the Luma sample blocks needs `Magentofullstackdev_HyperionSampleData` and one `setup:upgrade`, which writes the styles into `pub/media/styles.css` and restores the stylesheet link; a hand edit of that file is overwritten while it carries the module's marker comment. The patch also creates `hyperion_pdp_buybox` and `hyperion_size_guide` when they are missing: disable them to hide the buy box lines and the Size guide button.
29. **Caches and translations.** Flush the full page cache and the block cache: the header, the listings, the product page, the cart, the mini-cart and the CMS pages changed markup. The thirteen shipped locales carry the new phrases.
30. **Strict script CSP with the built-in cache.** With the built-in page cache, a cached page loses the CSP nonce of every inline script (core's included, the speculation rules among them) when the storefront `script-src` forbids inline scripts, so those scripts are blocked. A strict script policy on cacheable pages needs Varnish; with the built-in cache keep the storefront policy in report-only mode.
31. **Chunk groups.** Components are no longer build inputs of their own: shared code and small components ship in `header`, `lists`, `express` and `product-bar` chunks (`assets/header.<hash>.js` and so on), and files such as `hyperion-dropdown`, `hyperion-notification` or `scroll-lock` are gone from `assets/`; the manifest keeps their source keys as aliases of the group file. Claiming a component of a group prevents its definition, not the download of the group file; a registration module of a child theme checks `window.hyperion.isClaimed(tag)` like the theme's.
32. **Header state request.** `hyperion/header/state` is requested only when a session marker cookie exists (see "Performance and caching"). A fragment registered on `HeaderStatePool`, or a script that waited for that answer, no longer runs for a visitor without a marker: a module that creates session state outside sign in and the cart writes one of the markers itself (for example `hyperion_state`, value `1`, path `/`).
33. **Template overrides.** A child theme that copied `Magento_Catalog::product/list.phtml`, `product/view.phtml`, `Magento_Theme::html/header.phtml`, `Magento_LayeredNavigation::layer/view.phtml`, `Magento_Checkout::minicart/fragment.phtml` or `cart/*.phtml` copies them again: tiles render from `product/list/tile.phtml`; the inline SVG icons of the light DOM are sprite icons printed with `HyperionCore\ViewModel\Icon::render()` (the mini-cart fragment, a shadow root, keeps inline SVG); physical utilities are logical ones (`ms-*`, `pe-*`, `start-*`, `text-start`); the gallery's main image is `<picture slot="main">` inside `<hyperion-gallery>`; microdata is gone (note 17); image boxes follow the ratio of their image id. An override of `Magento_Theme::html/header.phtml` marks the suggestions container of the header search with `data-hyperion-search-suggestions`; without the attribute the script uses the element with the id `header-search-suggestions`, and it sets `aria-controls` on the field itself while the list of suggestions exists.
34. **Motion.** Transitions use the motion tokens (`--hyperion-motion-instant|fast|base|slow`, `--hyperion-ease-standard|out|in|drawer`): the Tailwind default duration is 120 ms instead of 150 ms, and on `<hyperion-dropdown>` and `<hyperion-mini-cart>` `--transition-duration` is the opening time only; a closing time set there moves to `--transition-exit-duration`.
35. **HTML minification.** The shipped templates render the same with `dev/template/minify_html` on. A child template keeps the two rules of that minifier: no heredoc or nowdoc, and no `//` inside a PHP string (an XPath or a protocol-relative URL), which the minifier takes for a line comment.

## [0.9.0-beta.7] - 2026-11-27

An extension release: payment methods, express buttons, shipping options, checkout fields, gates and request filters of other modules plug into the Lit checkout through DI pools and plain custom elements, without a rebuild of the checkout bundle; the storefront gains named layout containers and two events; a visitor whom a persistent cart remembers, but who is not signed in, no longer receives the customer's personal data from the checkout page, the cart page, the guest cart web API or GraphQL. The browser contract is API version `1.0-beta` and may change before 1.0. Read the upgrade notes at the end of this section before you update.

### Added

**Extension API of the checkout** ([Extending Hyperion](./docs/extensions.md))
- Payment renderers: entries of `HyperionCheckout\Model\Payment\RendererPool` (`etc/frontend/di.xml`) for an exact method code or a pattern, of four types: `element` (a custom element loaded from the module's static files), `redirect` (order first, then a page of the module), `redirect-before-order` (the module's page first) and `form` (declared fields, no JavaScript). One order pipeline for the Place Order button, an element that owns Place Order and a wallet sheet: the checkout's gate, `validate()`, `getPaymentData()` on the settled quote with time limits and a busy heartbeat, the element's own `placeOrder()` or the order request, `afterPlaceOrder()`, redirects only to the store or a declared host. Stored payment tokens of core's vault are rows of their own. Hyperion's own methods (offline, purchase order, Braintree, PayPal Express) are entries of the same pool.
- Express buttons: entries of `Model\Payment\ExpressButtonPool` for the placements `product`, `cart`, `minicart` and `checkout-top`, rendered by `<hyperion-express-slot>` with their height reserved from the first paint and loaded when their box comes near the viewport; the context's loading policy (`whenWanted()`, `whenEngaged()`, `whenPageIdle()`) keeps a wallet SDK out of a page nobody uses. `Api\ExpressButtonProviderInterface` decides availability and options. A cart read for buttons on cached pages: `GET hyperion/cart/summary`, rate limited (`hyperion/security/cart_summary_limit`, 20 requests per 10 seconds).
- Shipping extensions: entries of `Model\Shipping\ExtensionPool` matched to a carrier and method, under the selected rate, under the rate list or in place of the address. Their values travel in the extension attributes of the shipping save, a summary shows under the shipping row, an address override sends the parcel to a pickup point, and a required extension holds the shipping save and Place Order until it reports valid. `Api\ShippingExtensionValueProviderInterface` restores the choice after a reload.
- Checkout extensions: modules of `Model\Checkout\ExtensionPool` (`extensions`) receive an API with seven named slots (`after-email`, `after-shipping-address`, `after-shipping-methods`, `before-payment-methods`, `after-agreements`, `before-place-order`, `summary-after-totals`) whose elements may define `validate()` (asked on every order attempt after the payment element and the active shipping extension elements, before the payment data is collected; `false`, a throw or a timeout stops the order), gates that keep Place Order closed with a reason, and request filters on the shipping information, payment information and billing address bodies. DOM events on `<checkout-app>`: `hyperion:checkout:ready`, `shipping-method-applied`, `payment-method-selected`, `totals-updated`, `before-place-order` (cancelable), `order-placed`, `error`.
- Address fields: items of the `address_fields` argument add fields (text, telephone, email, date, select, checkbox) to the shipping and / or billing form, per country, with required, pattern and length rules, carried as `custom_attributes` or `extension_attributes`.
- `Api\ExtensionOptionsProviderInterface` and `Api\SkipExtensionException` for options computed from the quote.
- Diagnostics of hidden payment methods: disabled rows with the reason in developer mode, or in any mode with `?hyperion_debug_payments=1`, `bin/magento hyperion:checkout:payments [--store=<code>]`, an admin system message, and the read-only field Stores > Configuration > Hyperion Theme > Checkout > Payment methods > "Hidden payment methods".
- The types of the contract in `@magentofullstackdev/hyperion-checkout/extension-api`, and a testing kit in `@magentofullstackdev/hyperion-checkout/testing`: mock contexts, mount helpers, an event recorder and two contract suites (payment element, shipping element) for any test runner, plus a harness page (`dev:harness`). `pack:check` verifies what the npm package ships.
- Two development sample modules under `dev/modules/Magentofullstackdev/` (a fake payment provider, a sample extension with a pickup locker carrier), their installer `frontend/e2e/install-dev-modules.mjs` and the end to end scripts `pw-payment-api.mjs`, `pw-shipping-extensions.mjs` and `pw-extension-points.mjs`. They are not part of the Composer packages or of a release archive.

**Checkout**
- Order comment (`hyperion_checkout/order_comment/enabled`, `max_length` 500) and newsletter opt-in (`hyperion_checkout/newsletter/enabled`, `checked_by_default`), both off by default ([Checkout](./docs/checkout.md#order-comment-and-newsletter-opt-in)). The comment goes to the order history, visible to the customer; the opt-in subscribes the account, or a guest's order email when guests may subscribe.
- A press of Place Order with something missing lists every invalid field as a link under the hint; a change of the payment method list that drops the selection is announced ("Payment methods updated.").
- `pnpm --filter @magentofullstackdev/hyperion-checkout budget`: the size of what the checkout downloads before it starts, compared with `frontend/packages/module-checkout/bundle-budget.json`.
- The order summary announces a settled change of the grand total once to screen readers ("Order summary updated." with the new total), after a shipping, address, coupon or payment change; the first total and a total confirmed again stay silent.

**Storefront containers and events**
- Product page containers inside the cached product view: `hyperion.product.media.after`, `hyperion.product.info.top`, `hyperion.product.info.after_price`, `hyperion.product.info.before_addtocart`, `hyperion.product.form.additional`, `hyperion.express.product`, `hyperion.product.info.after_addtocart`, `hyperion.product.info.extra`, and `hyperion.product.tabs`, whose titled children become tabs. Core's `product.info.bundle.options.top` prints above the bundle options.
- Tile hooks of the listings: core's `category.product.list.additional`, `category.product.type.details.renderers` and `category.product.addto` / `catalogsearch.product.addto` print in the category and search grids, also in the htmx grid fragments (core's own RequireJS children are removed).
- Cart summary containers `hyperion.cart.totals.before`, `hyperion.cart.totals.after` and `hyperion.express.cart` in the handle `hyperion_cart_extensions`, which the cart page and its htmx fragment both load; `hyperion.express.minicart` in the mini-cart.
- Core's `top.links` prints in the account dropdown and the phone drawer; core's `customer.login.container` under the sign in form; the children of `customer_account_dashboard_top` above the recent orders; an extra order history column from core's `extra.column.header` / `extra.container`; the children of `sales.order.info.buttons` next to the order actions (view, invoice, shipment, credit memo, customer and guest).
- `HyperionCore` events `hyperion_htmx_action_response` (every htmx action answer) and `hyperion_header_state_render_after` (the header state answer): an observer appends out of band markup.
- Core's `login-as-customer-notice-links` container in the Login as Customer banner (handle `hyperion_customer_lac_notice`, uncacheable, rendered only for an impersonated session): its children print next to the "Close Session" form.
- The PayPal review pages (`paypal_express_review`, `paypal_payflowexpress_review` and the Braintree PayPal and Google Pay review pages) print the children of core's `paypal.additional.actions` under the address, shipping and payment cards; core's coupon child is never printed.
- `HyperionCore\Model\Htmx\MessageCollector::hasOnlySuccess()`: true when the queued messages hold at least one success and no error, warning or notice (read without clearing them).
- `HyperionCore\Model\Cache\ContainerIdentities`: the cache identities of blocks placed in the product page containers and the tile hooks are added to their cached parent block, so a save of the child's entity cleans it.
- `HyperionCore\Model\Design\ThemeScope`: one answer to "does this store view render with Hyperion or a child of it", extended per theme in `etc/frontend/di.xml`. `$hyperionViewModels` is available in every template.
- `@api` markers on the public classes and interfaces of `HyperionCore` (purchase rules, header state pool, public routes, rate limiter, cache headers, the htmx builders, degraded responses, the view model registry), on `HyperionNavigation\Model\Menu\SourceInterface` / `SourcePool` and on `HyperionCheckout\Model\Cart\TotalRowPool`; new interfaces `Model\Htmx\FragmentRendererInterface`, `NotificationRendererInterface` and `Model\CacheHeadersInterface`.
- `HyperionCheckout\Api\Cart\TotalRowRendererInterface`, the public contract of a cart total row renderer.

**Account, orders and storefront** ([Configuration](./docs/configuration.md#core-options-the-theme-follows))
- Recently Ordered sidebar on the account pages: the block `hyperion.reorder.sidebar` in `hyperion.account.sidebar` (`ifconfig="sales/reorder/allow"`, uncacheable, signed-in customers only), up to five products of the latest orders with a form that adds the ticked ones to the cart (`checkout/cart/addgroup`); an unavailable product is listed with a disabled checkbox and an "Out of stock" note, and catalog mode hides the form.
- Recently viewed products on the account dashboard: the block `hyperion.dashboard.recently_viewed`, fed by the browser's history like the widgets; it renders nothing while the history is empty.
- RSS: core's "Subscribe to RSS Feed" link next to the title of a top-level category (`rss/config/active`, `rss/catalog/category`), the "Subscribe to Order Status" link among the order actions of a signed-in customer (`rss/order/status`), and a styled feed list at `/rss/`.
- Custom customer and address attributes: the registration, account edit and address forms print the visible, user-defined attributes of the form (text, text area, date, yes / no, dropdown, multiple select, multiline) through `Magentofullstackdev_HyperionCustomer::form/user-attributes.phtml` and `HyperionCustomer\ViewModel\UserAttributes`. A module's own `customer_form_user_attributes` / `customer_form_address_user_attributes` block wins over the generic renderer; the `excludedAttributes` argument of the view model (`etc/frontend/di.xml`) leaves out an attribute a module renders itself ([Extending Hyperion](./docs/extensions.md#custom-customer-and-address-attributes)). File and image attributes are not rendered.
- Password hints on the registration and account edit forms from `customer/password/minimum_password_length` and `customer/password/required_character_classes_number`.
- A Print This Page button on the compare page; a button or link marked `data-hyperion-print` opens the print dialog (`lib/print.js`).

### Changed
- An active payment method that no renderer serves is no longer listed as "not supported by this checkout yet": it is not shown to shoppers at all and never preselected.
- Payment renderers are hosted elements (`hc-payment-*`, they were `payment-*`); the payment host, the generic types and the order pipeline are a chunk of their own, loaded before the first render when a method is already selected and otherwise on idle.
- The PayPal smart buttons on the product page, the cart and the mini-cart are the `paypal_express` entry of the express button pool; the product Pay Later message moves to `hyperion.product.info.after_addtocart` and the cart one to `hyperion.cart.totals.after`. The element `<hyperion-paypal-buttons>` dispatches `hyperion-express:ready`, `hyperion-express:unavailable` and `hyperion-express:error`.
- A wallet click blocked by the checkout's gate (PayPal Express, Google Pay) reveals the form errors like Place Order and shows its message in the banner.
- Every pattern of the extension pools (payment `pattern`, form field and address field `pattern`, shipping `match` expressions) matches the whole value, in PHP and in the browser; a pattern that only PCRE understands is refused.
- The reCAPTCHA client of the checkout is a chunk of its own, loaded and preloaded only when an action is protected (a store without reCAPTCHA keys never downloads it), and the order overlay with the dialog of an expired session is a chunk requested right after the mount.
- The storefront loading policy counts a focus move as an interaction, so a screen reader in browse mode or a switch device also starts a deferred SDK.
- The listing tiles follow core's `catalog/frontend/show_swatches_in_product_list` and `catalog/frontend/swatches_per_product` (core defaults 1 and 16: unchanged output for products with up to 16 options per attribute).
- `PublicRouteRegistry` matches a prefix on a path segment boundary (`/hyperion/category/filter` no longer matches `/hyperion/category/filterx`); `HeaderStatePool` logs an entry without `handle` or `block` (once per request).
- `$viewModels` is set by Hyperion only where the Hyperion theme (or a child) renders, or where no other module set it; the PageBuilder template rewrite of `HyperionCms` asks `ThemeScope` with its own theme list (the `enabledThemes` argument of `TemplateFilterPlugin`).
- `HyperionCheckout` and `HyperionCustomer` require `magento/module-eav`; `HyperionCheckout` suggests `magento/module-newsletter` and `magento/module-persistent`.
- Checkout texts in US spelling: "initialize", "authorize(d)", "canceled".
- The htmx Add to Cart follows `checkout/cart/redirect_to_cart`: with Yes a successful add answers with `HX-Redirect` to the cart page (no toast, no `hyperion_htmx_action_response` event, no GA4 `add_to_cart` event for that add); an add with an error keeps the toast, and an add made by an express button of the product page (request header `X-Hyperion-Express`) is never redirected. The core default No is unchanged.
- The storefront follows more core options: `wishlist/general/active` (header icon and count, phone drawer link, account menu entry), `newsletter/general/active` (the footer newsletter column), `contact/contact/enabled` (the footer contact link), `design/header/logo_width` / `logo_height` (the ratio of the logo at its drawn 40 px height, header and footer), `catalog/layered_navigation/display_product_count`, `cataloginventory/options/display_product_stock_status`, `catalog/search/max_query_length` (`maxlength` of the header search fields) and `customer/password/autocomplete_on_storefront` (the login form). The core options the theme does not read are listed in [Configuration](./docs/configuration.md#core-options-the-theme-does-not-read).
- Core's `sale.reorder.sidebar` stays removed on every page; the new Recently Ordered sidebar (`hyperion.reorder.sidebar`) is on the account pages only.
- The wish list header fragment reads its product to item map with one query, and the wish list sidebar lists the three newest in-stock items, like core's (the count still covers every item).
- The cart coupon form is rendered on the server in its three states (closed, applied coupon, refused code) with the boxes `<hyperion-coupon-form>` renders, so its upgrade moves nothing; the open form reserves its message line (two lines on a phone, one from `sm`), every answer of the coupon action keeps it open, the Apply button keeps its width while its request runs, and the markup is a working form without JavaScript. Its CAPTCHA and reCAPTCHA children print once, inside that form. A form the shopper opened stays open until the shopper closes it, and the button keeps its name for screen readers while its request runs (`aria-busy`).
- `<hyperion-recaptcha>` reserves the box of the v2 checkbox (78 px, 144 px compact) before Google's widget arrives.
- The date of birth field and the date fields of custom attributes carry `data-hyperion-date-format` (was `data-hyperion-dob-format`); the script that posts them in the store's date format is `Magentofullstackdev_HyperionCustomer::form/date-format-js.phtml`.
- The critical CSS of the home / CMS, category and product pages covers the header link templates (`Magento_Theme/templates/html/header/*.phtml`).
- `HyperionCore\Model\Htmx\FragmentRenderer` takes `Magento\Framework\App\ViewInterface` as a third constructor argument, so the view exists before the fragment page and the fragment keeps its layout builder.
- `HyperionCheckout\Block\Checkout` reads the checkout manifest only from the module's `view/frontend/web/.vite/manifest.json` and no longer takes a `Filesystem` constructor argument.
- The `checkoutConfig` fixtures of the checkout package are sanitized captures of Magento Open Source 2.4.9.
- Checkout contrast: alert and error box texts and the states of Place Order meet WCAG AA; the soft-disabled Place Order (still actionable: a press reveals what is missing) is a gray fill instead of half opacity, and the busy state keeps the full color.

### Removed
- The client side payment renderer registry of the checkout (`registerPaymentRenderer()`, `lazy-renderers.ts`, `payment-generic`, `payment-vault`, `vault-tokens.ts`) and the wallet gate `checkout-gate.ts` (`prepareCheckout()`, `getCheckoutBlocker()`).
- The theme layouts `Magento_Paypal/layout/hyperion_checkout_cart_fragment.xml` and `hyperion_checkout_minicart.xml`, and the `paypal_buttons` blocks of the product page, the cart and the mini-cart.
- The global preference for `Magento\Sales\Block\Reorder\Sidebar` (`HyperionCustomer/etc/di.xml`), and the unused templates and block of the account menu and sidebars: `HyperionCustomer/Block/AccountMenu.php`, `HyperionCustomer/view/frontend/templates/account/menu.phtml`, `sidebar/wishlist.phtml`, `sidebar/compare.phtml`, and the theme's `Magento_Sales/templates/reorder/sidebar.phtml`.
- The fallback of `HyperionCheckout\Block\Checkout` to a manifest in the deployed static directory.
- The `<template data-hyperion-coupon-children>` and `<noscript>` fallbacks of the cart coupon form (the server-rendered form replaces both).

### Fixed
- Cart: the discount code form no longer moves the cross-sell products under a short cart, neither at its first render (layout shift 0.01 on desktop) nor when a refused code or a Cancel answers.
- Order, invoice, credit memo and print pages: with the tax display "both" each item amount carries its "Incl. Tax" / "Excl. Tax" label, and the Fixed Product Tax lines of an item are shown expanded (core's detail toggle needs RequireJS, so they stayed hidden).
- The comments of invoices, shipments and credit memos on the customer and guest pages are styled like the order comments.
- Product page: an unavailable product says "Out of stock" once (it could say it twice), and the quantity field has one accessible name (the redundant `aria-label` is gone).
- Checkout: an order id the platform answers as a JSON string (Mage-OS 4.0) is read as a number, so the step of a payment renderer after the order (the redirect to a hosted payment page) runs there too.
- A footer service link whose label comes from its block's `getLabel()` (no `label` argument) was left out.
- Composer repository: the archives of the releases already published keep their bytes when a new release is published. Until now every publication built all archives again, and an archive kept its URL but got another checksum: a `composer install` from a `composer.lock` written before the latest publication failed with "The checksum verification of the file failed" on a machine without a Composer cache (a CI runner, a container build, a new server). The build now fetches the published archives, builds only the new ones and refuses to publish when a released archive would change or disappear (`.github/scripts/build-satis.sh`). A lock file written before `0.9.0-beta.6` was published stays affected: `composer update --lock` refreshes its checksums ([Install](./docs/install.md#upgrading)).

### Security
- Stores with Persistent Shopping Cart enabled: a visitor remembered by the persistent cookie but not signed in received the remembered customer's email, name, date of birth, customer id and addresses in the source of the checkout page, and the masked cart id printed there let anyone holding it read the customer record and every saved address through the guest cart web API (`GET /V1/guest-carts/<cartId>`, `GET /V1/guest-carts/<cartId>/billing-address` and the same services over SOAP). The checkout page now carries none of that data for such a visitor, and a guest cart read of a cart that belongs to a customer answers without the customer record, the email or any address, over REST and SOAP ([Checkout](./docs/checkout.md#persistent-shopping-cart)). The cart summary of the express buttons treats such a visitor as a guest, and the shipping estimator of the cart page no longer shows the postcode, region and country the customer left on the cart.
- Stores with Persistent Shopping Cart enabled: core's GraphQL endpoint treated the same visitor as the signed-in customer and answered the whole account (email, date of birth, addresses, orders, wish list) to whoever used that browser; core guards its REST and SOAP areas against this, not GraphQL. In the `graphql` area the session now identifies a customer only while that customer is signed in. A customer signed in on the storefront and a client that sends a customer token are not affected.
- The checkout: a typed address kept across an expired customer session is put back only for the same customer after the sign-in (it was put back for whoever opened the checkout next in that tab, a remembered visitor included), a sign-out removes the checkout drafts of the tab, and the checkout configuration no longer carries the id of the customer who wrote a gift message.
- These changes apply to every store view of the installation, whatever its theme. No data patch, no configuration change. What stays readable with the cart id: [Known limitations](./docs/known-limitations.md#should-have-features-missing-for-10).

### Upgrade notes
1. **Commands.** `composer update "magentofullstackdev/*"`, `bin/magento setup:upgrade`, `bin/magento setup:di:compile` on an emptied `generated/` (new classes, plugins and constructor signatures; the generated `PaymentExtensionInterface` gains a getter and a setter for each of the two new payment extension attributes), `bin/magento setup:static-content:deploy -f`, `bin/magento cache:flush`. No schema change, no data patch, no VCL change. A project that requires `0.9.0-beta.6` exactly raises the constraint to `^0.9.0-beta.7` first; a child theme built with the npm packages moves them to `0.9.0-beta.7` too and rebuilds its assets ([Child themes](./docs/child-themes.md#the-npm-packages)).
2. **Payment methods without a renderer are hidden.** An active payment method that no renderer serves was listed disabled in 0.9.0-beta.6 ("Not supported by this checkout yet") and is now not shown at all. `bin/magento hyperion:checkout:payments` (new in this release; `--store=<code>` for one store view) lists what each store view hides: run it on a staging copy updated first, or on the production store right after the update. A method of a module that ships no Hyperion renderer needs one ([Extending Hyperion](./docs/extensions.md#payment-renderers)) or stays invisible in the checkout.
3. **Custom payment renderers built into a fork of the checkout for 0.9.0-beta.6** must be ported: the client registry (`registerPaymentRenderer()`) and the wallet gate `checkout-gate.ts` (`prepareCheckout()`, `getCheckoutBlocker()`) are gone. Write the renderer as a custom element with a `RendererPool` entry in your module, with no rebuild of the bundle ([Extending Hyperion](./docs/extensions.md#payment-renderers)). The old hooks map as follows: `beforePlaceOrder` to `getPaymentData()`, `isReady` and `notReadyMessage` to the `hyperion-payment:valid` / `:invalid` events (`awaits_ready` with `hyperion-payment:ready` for a slow start), `afterPlaceOrderFailed` to `orderFailed()`, `placeOrder` to the element's `placeOrder()` or a `redirect` entry, `isAvailable` to the static `canMakePayment()` of an `eager` entry's element, `ownsPlaceOrder` and `savesOnSelection` to the entry keys `owns_place_order` and `saves_on_selection`, `prepareCheckout()` to `context.requestCheckoutValidation()` and `getCheckoutBlocker()` to `context.snapshot().blocker`. The first-party payment elements are `hc-payment-*` (they were `payment-*`): CSS or a script that selected `payment-offline`, `payment-braintree-card` and the like selects the new tags.
4. **PayPal buttons in child themes.** The `paypal_buttons` blocks are gone. An override of `product/view.phtml`, `cart/totals.phtml` or `minicart/fragment.phtml` that prints `getChildHtml('paypal_buttons')` prints `getChildHtml('express')` (the `hyperion.express.*` containers) instead, and the Pay Later message moved to blocks of its own: the product template also prints `getChildHtml('info_after_addtocart')`, the cart template `getChildHtml('totals_before')` and `getChildHtml('totals_after')` (the cart message carries the total the Pay Later banner reads). A copy of the new templates covers both. A layout that referenced `hyperion.paypal.<placement>.buttons` references `hyperion.express.<placement>.slot` (every express button of the placement) or the message blocks `hyperion.paypal.product.message` / `hyperion.paypal.cart.message`; PayPal alone is hidden with its own "Display on Product Details Page" / "Display on Shopping Cart" settings. A copy of `Magento_Paypal::hyperion/buttons.phtml` from an earlier release is deleted or copied again (the template now prints the message only; the old copy loses the product page message and leaves an empty box on the cart). `<hyperion-paypal-buttons>` is created by `<hyperion-express-slot>` only and lost its attributes (`config`, `form`, the messages); code that listened for `hyperion-paypal-ready` / `hyperion-paypal-error` listens for `hyperion-express:ready` / `hyperion-express:error` on an ancestor or the document.
5. **Patterns match the whole value.** A pattern in a pool entry matches the whole value, in PHP and in the browser: `^vendor_` matches only the code `vendor_`, write `vendor_.*` for every code that starts with it. Patterns with PCRE-only syntax (possessive quantifiers, atomic groups, inline flags, `\A`, `\z` and the like) are refused: a payment `pattern` or shipping `match` drops its entry, a field pattern is ignored; the log names the pattern.
6. **`internal` and `builtin` are reserved to Hyperion.** `internal` is honored only for an entry whose `module` belongs to a Hyperion module or which names a first-party `builtin`; with the `module` of another module it is ignored with an error line and the reserved tag prefixes apply. A `builtin` that is not a first-party id is ignored with an error line, and an entry left with nothing to load is dropped.
7. **Boolean items.** Every pool reads a boolean item the same way: an `xsi:type="boolean"` item as written, a string or a number as true only for `1`, `true`, `on` or `yes`, so a `required` item written as the string `"false"`, `"no"`, `"off"` or `"0"` means not required.
8. **Cart total renderers.** The interface moved to `HyperionCheckout\Api\Cart\TotalRowRendererInterface`. `Model\Cart\TotalRow\RendererInterface` still works in this release (it extends the new one) and is deprecated: implement the new interface. Register renderers on `TotalRowPool`, argument `renderers`, in `etc/frontend/di.xml` as class name strings (`xsi:type="string"`); an `xsi:type="object"` item still works but is built with the pool whether or not the quote carries its total. An unusable renderer is logged and its total prints as the plain row.
9. **DI scopes.** `HyperionNavigation/etc/di.xml` is removed: add navigation sources to `HyperionNavigation\Model\Menu\SourcePool`, argument `sources`, in your module's `etc/frontend/di.xml`. The themes of `HyperionCore\Model\Design\ThemeScope` and every extension pool are declared in `etc/frontend/di.xml` only; an item in a global `etc/di.xml` is lost on the storefront.
10. **Theme scope.** On a store view that renders another theme (Luma, Hyvä) a `$viewModels` set by another module is kept; the Hyperion registry is always available as `$hyperionViewModels`, the variable to read in a template that must also run under such a theme. A theme that is not a child of Hyperion but uses its templates is added to the `themes` argument of `HyperionCore\Model\Design\ThemeScope` to keep `$viewModels`, and to the `enabledThemes` argument of `HyperionCms\PageBuilder\Filter\TemplateFilterPlugin` to keep the PageBuilder rewrite, both in `etc/frontend/di.xml`.
11. **Guest cart web API.** A headless client that read a customer's cart with its masked id (`GET /V1/guest-carts/:cartId`, `GET /V1/guest-carts/:cartId/billing-address`, and the SOAP services `quoteGuestCartRepositoryV1Get` and `quoteGuestBillingAddressManagementV1Get`) now gets an empty `customer` (no email or name), an empty `billing_address`, and no `customer_note` or `extension_attributes` (`shipping_assignments` included). Code of your own that loads such a cart through `GuestCartRepositoryInterface::get()` in the REST or SOAP area receives the same redacted copy, a `CartInterface` that is not a `Quote`. A GraphQL client that relied on the storefront session cookie of a remembered, not signed-in visitor is now a guest; a signed-in session and a customer token work as before. Read a customer's cart with that customer's token (`/V1/carts/mine`). Guest carts are unchanged.
12. **Lazy chunks.** The reCAPTCHA client, the order overlay with the dialog of an expired session, the payment host and the extension runtimes are chunks of their own, preloaded or requested by the checkout itself: nothing to configure. A deployment that copies selected files of `HyperionCheckout/view/frontend/web/assets/` must copy the whole directory (the file set changed).
13. **New store settings** (Stores > Configuration > Hyperion Theme > Checkout), off by default: Order Comment (`hyperion_checkout/order_comment/enabled`, `max_length`) and Newsletter Opt-in (`hyperion_checkout/newsletter/enabled`, `checked_by_default`). The budget of the cart summary that express buttons read, `hyperion/security/cart_summary_limit` (20), is the field "Cart Summary Requests per 10 Seconds" of Stores > Configuration > Hyperion Theme > Hyperion Theme > Anti-Abuse Shield, shown while "Rate Limit Search and Filter Requests" is Yes.
14. **Caches.** Flush the full page cache and the block cache: the product page, the listings, the cart, the mini-cart, the header, the footer, the account and the order pages changed markup.
15. **Translations.** The checkout gained 43 strings, lost 3 and eight were reworded to US spelling ("initialize", "authorize", "canceled"); the thirteen shipped locales carry them. A merchant CSV or language pack that translated the reworded English texts needs the new source strings (compare `HyperionCheckout/i18n/en_US.csv`). Two more phrases are new in all thirteen locales: "There are no feeds available." (theme) and "%1 line %2" (`HyperionCustomer`). The theme catalogs translate "Out of stock", the text the templates print, instead of "Out of Stock" (which the stock row of the product page printed): a merchant CSV keyed on "Out of Stock" no longer applies there.
16. **Constructors.** `HyperionCore\Model\Htmx\FragmentRenderer` (`@api`) has a third argument, `Magento\Framework\App\ViewInterface $view`: a subclass that calls `parent::__construct($pageFactory, $logger)` passes the view too. `HyperionCheckout\Block\Checkout` lost its `Filesystem` argument: a subclass or a DI argument that passes it is updated. Other constructors a subclass may call changed too: `HyperionCore\Model\Htmx\HeaderStatePool` (a `$logger` before `$fragments`), `HyperionCheckout\Model\Cart\TotalRowPool` (`$objectManager` and `$logger` before `$renderers`), the listing fragment controllers `HyperionCatalog\Controller\Category\Filter` and `Controller\Catalog\Search` (`Model\Listing\FragmentPage` instead of `PageFactory` as the first argument), and the three abstract htmx action plugins of `HyperionCore\Plugin\` (cart, wish list, compare; now `@internal`), which take an `ActionResponse` last and declare an abstract `actionName()` that a subclass implements. `HyperionCustomer\ViewModel\SidebarWidgets` keeps only `getReorderItems()`. All of them need `setup:di:compile`.
17. **Checkout manifest.** The checkout reads `view/frontend/web/.vite/manifest.json` of the `HyperionCheckout` module only. A deployment that ships the module without its `view/frontend/web/` directory, or only the deployed static files, misses the manifest; the error names the path the block looked for.
18. **Reorder sidebar and account templates.** The global preference for `Magento\Sales\Block\Reorder\Sidebar` is gone and the Recently Ordered sidebar is the new block `hyperion.reorder.sidebar` (template `Magentofullstackdev_HyperionCustomer::sidebar/reorder.phtml`) on the account pages only; core's `sale.reorder.sidebar` stays removed. A child theme override of `Magento_Sales::reorder/sidebar.phtml`, `Magentofullstackdev_HyperionCustomer::account/menu.phtml`, `sidebar/wishlist.phtml` or `sidebar/compare.phtml` was not rendered in 0.9.0-beta.6 either and can be deleted (the block class `HyperionCustomer\Block\AccountMenu` is gone too). To change the new sidebar, override `Magentofullstackdev_HyperionCustomer::sidebar/reorder.phtml` with a copy of this release's template (a copy from 0.9.0-beta.6 prints nothing), or remove `hyperion.reorder.sidebar` by name.
19. **Cart coupon form.** A child theme override of `Magento_Checkout::cart/coupon.phtml` copied from 0.9.0-beta.6 calls `$block->isHtmxRequest()`, which no longer exists: the cart page throws in developer mode and shows no discount form in production. A copy from an earlier release prints its CAPTCHA and reCAPTCHA children inside a `<template>` that `<hyperion-coupon-form>` no longer reads. Copy the new template, which prints the server-rendered form.
20. **Date fields.** The date of birth input carries `data-hyperion-date-format` instead of `data-hyperion-dob-format`. A child theme override of `Magento_Customer::widget/dob.phtml` from an earlier release keeps its own inline script and works as before; CSS or a script that selected `[data-hyperion-dob-format]` selects `[data-hyperion-date-format]`.
21. **Store options now followed.** A store with "After Adding a Product Redirect to Shopping Cart" on Yes now opens the cart after an htmx add and sends no GA4 `add_to_cart` for it; an add made by an express button of the product page is never redirected. A store with the wish list, the newsletter or the contact form disabled no longer shows their header and footer links, a store with logo width and height set gets that ratio at 40 px, and the layered navigation counts and the product page stock row follow their settings ([Configuration](./docs/configuration.md#core-options-the-theme-follows)). The sign in form follows "Enable Autocomplete on login/forgot password forms", whose core default is No: a store that never set it now gets `autocomplete="off"` on the email and password fields. A child theme copy of `Magento_Theme::html/footer.phtml` or `Magento_Catalog::product/view.phtml` from 0.9.0-beta.6 does not follow these options (the old footer prints a "Contact us" link with an empty `href` while the contact form is off): copy the new templates.
22. **Removed theme layout files.** The theme's `Magento_Paypal/layout/hyperion_checkout_cart_fragment.xml` (now `hyperion_cart_extensions.xml`) and `Magento_Paypal/layout/hyperion_checkout_minicart.xml` are gone. A child theme that replaced one of them under `Magento_Paypal/layout/override/theme/Magentofullstackdev/hyperion/` deletes that file before the update: Magento refuses an override whose parent file does not exist, and every page of the theme fails.
23. **Core containers now printed.** `top.links` (the header), `customer.login.container`, the tile containers `category.product.list.additional`, `category.product.type.details.renderers`, `category.product.addto` and `catalogsearch.product.addto`, `product.info.bundle.options.top`, `customer_account_dashboard_top`, the order history extra column, `sales.order.info.buttons` and `paypal.additional.actions` print their children, which earlier releases dropped: blocks that other modules placed there appear after the update. Remove the ones written for Luma (RequireJS, Knockout) by name in your child theme. On Mage-OS 4.0 the order pages show the "Withdraw from purchase" link of `MageOS_RMA` ([Known limitations](./docs/known-limitations.md#third-party-extensions)).
24. **Custom attributes on the account forms.** The registration, account edit and address forms now print the visible, user-defined attributes of their form. An attribute that a module of yours already prints in another place of the form is added to the `excludedAttributes` argument of `HyperionCustomer\ViewModel\UserAttributes` (`etc/frontend/di.xml`), or it shows twice ([Extending Hyperion](./docs/extensions.md#custom-customer-and-address-attributes)).
25. **Checkout package exports.** `@magentofullstackdev/hyperion-checkout` declares an `exports` map: a deep import names `./extension-api`, `./testing`, `./fixtures/<name>.json` or a source file with its extension (`@magentofullstackdev/hyperion-checkout/src/<path>.ts`); any other path (`tailwind.config.ts`, `README.md`) fails with `ERR_PACKAGE_PATH_NOT_EXPORTED`.
26. **Order item prices.** The order, invoice, credit memo and print pages render an item's unit price and row total with `Magento_Weee::item/price/order-price.phtml`: a child theme override of core's `Magento_Weee::item/price/unit.phtml` or `row.phtml` no longer applies on those pages.

## [0.9.0-beta.6] - 2026-11-20

A checkout and cart release: the Lit checkout sends every change of the cart through one queue that Place Order waits for, every kind of failure has a translated message and a way out, typed input survives a reload or a sign-in, reCAPTCHA and the image CAPTCHA work on every form of the checkout, and the cart shows what the quote really contains. Read the upgrade notes at the end of this section before you update.

### Added

**Checkout flow**
- One serialized queue for every request that changes the cart (shipping information, billing address, payment method, coupon, gift message): one request at a time, in order, a waiting request replaced by a newer one of the same kind. Place Order empties the queue, lets the payment method do its step on the settled totals and sends the order with the queue closed.
- The checkout starts from what the cart already holds. When the cart has a shipping address and a method, the page is rendered with its rates, payment methods and applied method (`checkoutConfig.hyperion.initial`): a returning shopper, or a reload in the middle of the checkout, needs no request before Place Order is usable. The full rate list is read once in the background after the first paint.
- Store setting "Address fields that change shipping rates" (`hyperion_checkout/shipping/rate_fields`): the carriers are asked again only when one of these fields changes; an edit of a name or a telephone number saves the address without a rate request.
- Store setting "Preselected shipping method" (`hyperion_checkout/shipping/preselect`): the cheapest method, the first one listed, or none.
- The payment method is saved on the cart when the shopper selects it, so a cart price rule on the payment method shows in the totals before the order.
- A shipping method click shows the expected totals at once and the confirmed ones when the store answers.
- Applying or removing a coupon in the checkout reads the shipping rates again (a coupon can make shipping free) and the applied coupon follows what the store's totals say.
- A notice under the total names the amount charged in the base currency when the display currency differs.

**Errors and recovery**
- Every failed request is classified in one place and has one translated message and one recovery: offline, store unreachable, timeout, expired session, cart changed or expired, too many requests, store unavailable, request blocked, stock, CAPTCHA, a value the store refused. The table is in [Checkout](./docs/checkout.md#errors-and-recovery).
- Messages appear in the section they belong to (shipping, payment, coupon, gift message, order) with "Try again" where it helps, and never take the keyboard focus out of a field for something the checkout did on its own.
- Every request has a time limit (15 seconds for a read, 20 for a save, 60 for the order). A read, and a save that can be sent again without harm, are repeated automatically after a connection failure or a timeout before the failure is shown; the order request never is.
- Offline: the checkout says so and, when the connection is back, sends the saves that failed without a click.
- Too many requests (HTTP 429): the wait the store asked for is shown; a request the checkout made on its own is sent again once after it.
- Expired customer session: a dialog with "Sign in again"; the typed address is back after the sign-in.
- A cart that no longer exists (ordered in another tab, removed): the checkout stops, finds out whether an order exists and either moves on or offers "Return to cart".
- Lost answer to the order (the cart read that tells "placed" from "not placed" exists since 0.9.0-beta.5): the overlay says "Confirming your order..." while the cart is read; after a timeout, a proxy error or core's "cart is locked" the cart is read again for a while before the order counts as not placed; an outcome that cannot be read keeps Place Order locked and offers "Check again", with further reads on a timer and when the connection comes back. A wallet whose own endpoint loses its answer (PayPal Express) goes through the same check.
- Typed input is kept in the browser tab (`sessionStorage`) and restored after a reload, a sign-in or an expired session: email of a guest, addresses, selected methods, an unsent coupon code and gift message. Never a password, payment data or a CAPTCHA answer; cleared after the order and after 60 minutes. Store setting "Keep Typed Checkout Data in the Browser" (`hyperion_checkout/general/persist_drafts`, on by default). Privacy notes: [Checkout](./docs/checkout.md#drafts-typed-data-kept-in-the-browser).

**Layout and accessibility**
- The checkout page is rendered on the server as a skeleton with the geometry of the application, the head preloads the entry module and its application chunk, and every field reserves the line of its message: mounting the application and showing an error do not move the page.
- Phone layout: the order summary is a bar at the top with the number of items and the grand total, which opens to the items, the coupon form and the totals; the total is repeated beside Place Order.
- The Place Order label carries the amount once the totals are settled.
- A press on Place Order with something missing shows the errors of every form, names the first missing piece in one hint line and moves the focus to the first invalid field.
- Address form: the fields in the order of a postal address with the browser autofill attributes, a state required for the countries of `general/region/state_required` and shown for the others only with `general/region/display_all`, the countries of `general/country/destinations` first in the list.
- Customers: a customer without saved addresses gets the form with "Save in address book"; a saved address that is incomplete can be edited in place; "Cancel" returns to the previously selected address.
- Shipping methods: a text for an address without any rate ("No shipping method is available for this address..."), prices including, excluding or both as `tax/display/shipping` says, "Free" for a zero rate, placeholders of the final height while rates load.
- Payment methods: a message when the store offers none for the order.
- Agreements open in a dialog ("Read the terms"), and an unticked one is marked when Place Order is pressed.
- The summary links back to the cart ("Edit cart").
- Gift messages typed in the checkout are saved before the order and survive a reload.
- `/checkout/` is part of the layout shift check (`pw-cls.mjs`, as a flow) and of the accessibility check (`pw-a11y.mjs`, two scans).

**CAPTCHA and reCAPTCHA**
- reCAPTCHA v3, v2 invisible and v2 checkbox for the four forms the checkout can meet: `place_order`, `coupon_code`, `customer_login` and the `braintree` form of the Braintree module. Before, the checkout ran the v3 flow for `place_order` only.
- Magento's image CAPTCHA in the checkout for the forms Login (inline sign-in), Applying coupon code and Checkout/Placing Order, shown while Magento requires an answer, with a new image after every attempt.
- The image CAPTCHA on the coupon form of the cart page.
- `<hyperion-captcha>`: the theme's element for Magento's image CAPTCHA (reload button without RequireJS, image dimensions, case sensitivity note), used by `Magento_Captcha::default.phtml`.
- A styled checkout failure page (`checkout/onepage/failure`): the heading, the order number, the gateway's message when there is one, links to the cart, the store and the contact page.

**Cart and totals**
- The cart summary lists the totals the quote really collected, in the order of `sales/totals_sort/*`: a total of a third party module prints as a row with its title and value, in the cart and in the checkout summary. Own rows are registered per total code (`Model\Cart\TotalRowPool`).
- A payment method its gateway module marks as not presentable (`payment.<code>.isVisible` false in the checkout configuration, such as Payment Services before the merchant onboarding) is not listed. The same holds for a Braintree method that is active without a client token (credentials missing or refused): the row no longer shows for a moment and then goes.
- A refused CAPTCHA word at Place Order shows at the CAPTCHA field also on platforms that answer it with HTTP 429 (Mage-OS 4.0).
- At a zero grand total the checkout offers only the `free` method; a background refresh of the shipping rates never reorders the rows on screen; a payment row keeps its height while its gateway module loads.
- The checkout summary follows `sales/totals_sort/*` like the cart (`checkoutConfig.hyperion.totalsSort`), and a CAPTCHA refusal of a coupon shows at the CAPTCHA field, not at the code field.
- Minimum order amount and quote errors in the cart: the summary card states the reason, the checkout links of the cart and of the mini-cart are disabled, the express buttons are left out, and a quantity or coupon change that crosses the amount updates the state without a reload. A direct visit to `/checkout` comes back with the reason; inside the checkout a coupon that takes the total below the amount closes Place Order with the reason.
- Quantities update by themselves: a change posts the cart after a short pause (one request for a burst, a newer change replaces the one in flight), with minus / plus buttons and the focus kept on the edited line. "Update Cart" stays as the fallback without JavaScript.
- On a phone a bar with the grand total and the checkout link stays at the bottom of the screen while the cart is in view.
- A refused coupon code keeps the form open with the code in the field and the message under it.
- "Estimate Shipping and Tax" is rate limited per client (`hyperion/security/cart_estimate_limit`, 10 requests per 10 seconds by default).
- Fixed Product Tax on the product page and in the listings: the FPT lines and the final price of the four display modes (`tax/weee/display`, `tax/weee/display_list`) are styled under the amount.

**Braintree and PayPal**
- Stored Payment Methods lists the PayPal, Venmo and ACH Direct Debit accounts stored through Braintree, with their delete action, without RequireJS markup.
- PayPal Express: the billing agreement checkbox for a logged-in customer when the store asks for it, in the in-context and in the redirect flow.
- Braintree PayPal: the PayPal script is loaded with the page type, the locale and the Content Security Policy nonce the Braintree module provides.

**Platform**
- A gateway authorization is voided when the order fails after it. When core's order submission fails once the payment is authorized and the order could not be saved, nothing released the authorization: it stayed open at the gateway until it expired, and the shopper's next attempt created a second one. An observer of `sales_model_service_quote_submit_failure` (`HyperionCheckout\Observer\VoidPaymentOnSubmitFailureObserver`) now asks the payment method to void it, for any gateway method that supports a void (Braintree card, stored card, PayPal and Google Pay among them; Adobe Payment Services methods are left to that module, which does it itself), and logs the outcome. It never voids when the order was saved or when the payment was already captured (a warning is logged instead), and it never replaces the original error ([Checkout](./docs/checkout.md#order-safety)).
- "Proceed to Checkout" in the cart summary, the phone bar and the mini-cart shows a busy state (`aria-busy`, a spinner over the label, same size) from the click until the checkout page arrives; Back restores the link.
- Magento's HTML minification (`dev/template/minify_html`) is supported.
- End-to-end scripts `pw-checkout-resilience.mjs`, `pw-checkout-flow.mjs` and `pw-captcha.mjs`, new options of `pw-cls.mjs`, `pw-a11y.mjs` and `pw-cart-features.mjs`, and seven new fixtures ([Development](./docs/development.md#end-to-end-suite)).
- `@magentofullstackdev/hyperion-shared` exports `./captcha` (the base class of the image CAPTCHA element) and the radius tokens `--radius-control` / `--radius-card`, which the theme and the checkout share.

### Changed
- `HyperionCheckout\Controller\Index\Index` extends core's checkout controller and lets it run: core's guards, its checkout initialization and the plugins of other modules on `Magento\Checkout\Controller\Index\Index` apply. The layout handle of the Lit checkout is added by an observer of `layout_load_before`.
- Shipping method preselection: the cheapest rate by default (was the first available one); a single offered rate is always selected.
- Inline sign-in: an email that belongs to an account shows a notice with a "Sign in" control under the field, and the password form opens on a click (it used to open by itself when the answer arrived, moving the page). The form has a "Forgot your password?" link. The availability check runs once per value and never when "Enable Guest Checkout Login" is off.
- Checkout failures are shown in their section instead of the banner at the top; the banner is left for an order the store refused.
- An order whose outcome is unknown keeps Place Order locked and offers "Check again" (the next press used to read the cart).
- `checkoutConfig.hyperion.recaptcha` (one entry per protected form) replaces `checkoutConfig.recaptcha_for_place_order`; `checkoutConfig.hyperion.captcha` describes the image CAPTCHA forms.
- Cart: the discount row names the discount with the description core builds from the price rules (their labels, or the coupon code). Core's cart messages block (`checkout.cart.validationmessages`) is removed; the summary card states the same reasons.
- Cart estimator: a logged-in customer's default address rates are collected when the panel is opened, not on every cart page load.
- `CartData::getItems()`: `options` is a list of label / value pairs (two options with the same label are both kept), `product_url` follows core's cart rule and can be empty, and the thumbnail follows `checkout/cart/configurable_product_image` and `grouped_product_image`.
- Braintree: the web SDK is 3.123.1, the version the Braintree module 4.8 pins; PayPal line items and the Google Pay display items are built in the base currency, the one the gateway charges, and are left out when they would not add up to the total.
- Wallets (PayPal Express, Braintree PayPal, Google Pay) put every pending edit on the cart before they start; the PayPal buttons wait for it inside the click.
- Checkout visuals follow the theme: one card radius and one control radius from shared tokens, the theme's heading scale, the select chevron.
- The checkout renders no second `main` landmark; the overlay makes the page inert while an order is processed.
- Inline scripts of the templates are built from single-line strings instead of heredoc / nowdoc blocks.
- `module-hyperion-checkout` requires `magento/module-captcha`.
- The cart, the mini-cart and the order summary of the checkout show the image of the selected variant of a configurable product (the checkout summary now takes the image core computes for the line; it used the parent's thumbnail): `module-hyperion-checkout` sets the default of core's "Configurable Product Image" (`checkout/cart/configurable_product_image`) to "Product Thumbnail Itself" (core's default is the parent's image). A variant without an image of its own still shows the parent's. The module requires `magento/module-configurable-product` for it.
- `fixtures/weee-demo.php` no longer writes configuration; `pw-cart-features.mjs --with-fpt` sets `tax/weee/*` for its run and restores it.

### Fixed

**Checkout flow**
- With a billing address different from the shipping one, a shipping method change or an address correction made before the billing form was complete left the cart without the confirmed method, and Place Order stayed closed. On a physical cart the billing address travels with the shipping information, in one request; ticking "same as shipping" again sends the copy.
- A reload replaced a logged-in customer's chosen address (a saved address that is not the default) with the default one and saved it. The addresses of the cart win.
- A reload lost a partially typed address, an email typed before the address was complete, the selected payment method, an open coupon code and unsaved gift messages.
- A state that the country requires was not part of the "address is complete" rule: the form looked complete and the store refused the save.
- With "same as shipping" unticked the two address forms shared field ids, so labels and error messages pointed at the first form.
- A coupon the store dropped kept its "applied" card.
- At a zero total (a 100 percent coupon) every payment method stayed selectable although the store only accepts the free one. Only `free` is listed then, when the store offers it.

**Errors and recovery**
- A request without an answer waited forever: only the order request had a time limit.
- A raw transport text of the browser ("Failed to fetch") or a data model phrase of core ("No such entity with cartId") could reach the shopper.
- A failed background save showed in the banner at the top, far from the field, and was repeated only by another edit.
- An expired session or a cart ordered in another tab ended in an error message with no way forward.

**CAPTCHA and reCAPTCHA**
- With reCAPTCHA enabled for the coupon or the customer login, or with a v2 type (invisible or checkbox) for Place Order, the checkout sent no token for that request.
- With the Braintree module's own reCAPTCHA form (`braintree`) enabled, a Braintree card order carried no token and the store refused it.
- When another form of the page (the footer newsletter) had loaded Google's script first, for another key or type, the v3 token of Place Order could not be minted and Google's raw error text was shown. The token then comes from a widget rendered with the right key.
- With the image CAPTCHA required for the login, the coupon or the order, the checkout had no field for the code.

**Cart and totals**
- The cart summary printed a fixed set of rows from quote fields: a total added by another module was missing and the rows could differ from the order of the store's totals.
- Below the minimum order amount the cart offered the checkout, which sent the shopper back without saying why.
- A cart line of a grouped product's child, or of a product that is not visible in the store, linked to a product page that answers 404. The child links to its parent, the other has no link.
- Two options of a cart line with the same label showed as one; a file option prints the value core formats for it.
- A value that is not valid UTF-8 in the checkout configuration (an address field) made the checkout page fail; it is substituted, and a remaining failure is logged with the configuration key that caused it.
- A refused coupon code closed the form and emptied the field.
- A change of a quantity in the cart did nothing until "Update Cart" was pressed, and on a phone the checkout link sat far below the first screen.
- "Estimate Shipping and Tax" was offered on a virtual cart, where it has nothing to estimate.

**Braintree and PayPal**
- Braintree PayPal: an approval stayed valid after the shipping address changed. It is bound to the amount and the address PayPal was shown, and a change asks for a new authorization.
- Braintree stored cards: the CVV re-verification request uses the URL the module provides when it emits one. A card stored through Google Pay is ordered without a CVV step, as the module's own script does.
- A change of the payment method list no longer tears down and rebuilds the Braintree hosted fields of the selected card.
- Checkout page with Braintree active: every active Braintree method asked the gateway for its own client token while the page was rendered, one remote call after the other (about one second for card, PayPal and Google Pay on a sandbox). The token is now requested once per page and kept in the application cache for 30 minutes per store and merchant account (`HyperionCheckout\Plugin\Braintree\ClientTokenCachePlugin`, frontend area); a token asked for a customer is never stored. On the reference install the checkout page answers in about 0.2 s instead of 1.1 to 1.5 s.
- Checkout page with Braintree PayPal active: the Braintree module read its PayPal icon through an HTTP request to the store's own public URL to learn its size, which waits for seconds or fails with a PHP `TypeError` where the server cannot reach that URL (containers, firewalls, self-signed certificates). The icon is read from the module's files (`HyperionCheckout\Plugin\Braintree\PayPalIconPlugin`, frontend area).
- Storefront PayPal placements: a PayPal script that loaded without defining `paypal` (a blocked or truncated response) was cached as loaded; the next interaction requests it again.

### Upgrade notes
1. **Commands.** `composer update "magentofullstackdev/*"`, `bin/magento setup:upgrade`, `bin/magento setup:di:compile` (new classes, an observer, constructor signatures changed; without the compile the storefront answers an error), `bin/magento setup:static-content:deploy -f`, `bin/magento cache:flush`. No new database table, no VCL change.
2. **New dependency.** `module-hyperion-checkout` requires `magento/module-captcha` and sequences on `Magento_Captcha`. It also requires `magento/module-configurable-product` and sequences on `Magento_ConfigurableProduct` (see the note on the configurable product image below). A project that removed or disabled one of these core modules must restore it.
3. **New store settings** (Stores > Configuration > Hyperion Theme > Checkout), with their defaults: "Keep Typed Checkout Data in the Browser" (`hyperion_checkout/general/persist_drafts`, Yes), "Address fields that change shipping rates" (`hyperion_checkout/shipping/rate_fields`, country, state and postcode), "Preselected shipping method" (`hyperion_checkout/shipping/preselect`, the cheapest method). In Hyperion Theme > Anti-Abuse Shield: "Cart Estimate Requests per 10 Seconds" (`hyperion/security/cart_estimate_limit`, 10).
4. **Shipping preselection changed.** The cheapest rate is preselected instead of the first one listed. Set `hyperion_checkout/shipping/preselect` to `first` to keep the previous behavior, or to `none` to make the shopper choose.
5. **Drafts and privacy.** With the default setting the checkout keeps typed data (addresses, a guest's email) in the `sessionStorage` of the browser tab. Review your privacy notice, or set `hyperion_checkout/general/persist_drafts` to 0.
6. **Checkout controller.** `HyperionCheckout\Controller\Index\Index` now extends core's controller, so plugins on `Magento\Checkout\Controller\Index\Index` run on Hyperion stores, and core's checkout initialization runs on every visit of `/checkout`. The Hyperion layout handle (`hyperion_checkout_index`) comes from an observer of `layout_load_before`, after the page's own handles; a customization that added or tested the handle in the action must follow.
7. **`checkoutConfig`.** `checkoutConfig.recaptcha_for_place_order` is no longer read: custom code must read `checkoutConfig.hyperion.recaptcha.place_order` (`type` is `v3`, `v2-invisible` or `v2-checkbox`; the key is absent when no form is protected).
8. **Custom payment renderers.** A renderer must not write to the cart on its own: the order pipeline is `prepareOrder()`, the renderer's `beforePlaceOrder`, `submitOrder()`, and a renderer that owns Place Order calls `prepareCheckout()` from its click. New optional members: `recaptchaAction` and `savesOnSelection` ([Checkout](./docs/checkout.md#writing-a-payment-renderer)). Checkout failures are section statuses now; code that read every error from the global banner must read `failureMessage()` as well.
9. **Child themes that override cart templates.** `CartData::getItems()` returns `options` as a list of `['label' => ..., 'value' => ...]` pairs (it was a map by label): update the loop of an overridden `cart/items.phtml` or `minicart/fragment.phtml`. `product_url` may be an empty string: print the name without a link then. The quantity fields live in the new `cart/item/qty.phtml`, the cart form posts on a change of a `data-hyperion-qty` field, and the summary card prints the rows of `Block\Cart\Totals` (an overridden `cart/totals.phtml` that builds its own rows misses third party totals and the minimum order state).
10. **Cart layout.** The core block `checkout.cart.validationmessages` is removed on the cart page (the summary card shows the reasons). The image CAPTCHA block of the coupon form is declared in `checkout_cart_index.xml` and in the HTMX fragment handle `hyperion_checkout_cart_fragment`; a child theme that overrides one must keep the two in sync.
11. **Discount row.** The cart discount row shows the description of the price rules (their labels) where it showed the coupon code only. Give your cart price rules a label if you do not want the coupon code shown as the fallback.
12. **Inline sign-in.** The password form opens on a click on "Sign in" under the email field. Automated tests that waited for the password field after typing an email must click `[data-hyperion-login-open]` first.
13. **HTML minification** (`dev/template/minify_html`) is now supported and may be switched on; redeploy the static content and flush the cache after switching it. A child theme template with a heredoc or nowdoc block still breaks under it.
14. **Caches.** Flush the full page cache and the block cache after the upgrade: the cart markup, the checkout page and the head output of the checkout changed.
15. **Translations.** The checkout gained 45 strings and five were reworded; the thirteen shipped locales carry them. A merchant CSV or language pack that translated the reworded English texts needs the new source strings (compare `HyperionCheckout/i18n/en_US.csv`).
16. **Configurable product image in the cart.** The default of Stores > Configuration > Sales > Checkout > Shopping Cart > "Configurable Product Image" (`checkout/cart/configurable_product_image`) is now "Product Thumbnail Itself": the cart, the mini-cart and the checkout summary show the selected variant's image. A store that saved a value keeps it; a store that relied on the core default and wants the parent's image back sets it to "Parent Product Thumbnail".
17. **Braintree.** With the `PayPal_Braintree` module installed, two plugins run in the frontend area: the client token of the checkout page is cached for 30 minutes (per store, environment, merchant and public key, so a credentials change asks for a new token; `bin/magento cache:clean config` drops every stored one), and the PayPal icon is read from the module's files. Nothing to configure.
18. **Failed orders and open authorizations.** When the order submission fails after the gateway authorized the payment and the order was not saved, the authorization is voided (see Added). The outcome is in `var/log/system.log`; an error line, or a warning that says the transaction was left at the gateway, names a transaction to look at in the gateway's console (a warning about an order that was saved leaves the order to the payment module).

## [0.9.0-beta.5] - 2026-11-12

A correctness release: listings, the checkout's order safety, cart prices under tax display settings, the mega menu admin and the sample data module. Read the upgrade notes at the end of this section before you update.

### Fixed

**Listings**
- Sort, direction, grid / list, page size, the pager, "Load more" and the automatic loading keep the active layered navigation filters: their URLs come from one place (`HyperionCatalog\ViewModel\Listing::getStateFragmentUrl()` / `getAppendFragmentUrl()`), which carries the filters of the layer state. Before, a sort or a page change on a filtered listing answered the unfiltered one.
- A listing URL with a page size the store does not offer (`product_list_limit=1&p=9000`) answered HTTP 500 from the search engine window. Toolbar parameters are validated before the layer runs: a sort order, direction, mode or page size the store does not offer is dropped, and the page clamp uses the page size the toolbar will really apply.
- A search engine outage is no longer cached. With the engine down the category list block saved core's empty error state in the block cache and Varnish kept an empty listing after the engine came back. A listing that cannot load now says "We can't load the products right now. Please try again in a moment.", marks the request degraded (no block cache entry, private response, no pushed URL), the listing fragments answer that message instead of an error, and the search autocomplete does not store an answer computed during the outage.
- Two quick clicks on listing controls (two filters, a filter then a sort) ended in whichever answer arrived last. The grid and the layered navigation share one request queue (`hx-sync` on the grid, `replace`): a newer request aborts the one in flight.
- Back and Forward across a listing change, or an account page change, restored a DOM snapshot that htmx had saved in `sessionStorage` (stale prices, stale session state, components upgraded twice). htmx now keeps no history snapshot (`historyCacheSize: 0`, `refreshOnHistoryMiss: true`): Back and Forward request the public URL again, served from the edge cache.
- The Varnish tags of a listing fragment come from the list block's identities, so the category's product tag (`cat_c_p_<id>`) is part of them and a change of the category's product assignment purges the fragments as it purges the page.
- Session messages (for example "You added ... to your comparison list" after a redirect) show on category pages: the theme removed the container that holds them there.
- The wish list and compare labels of the tiles were escaped twice (a product name with an apostrophe or an ampersand read as entity text to screen readers).
- Marketing parameters (`gclid`, `utm_*`, ...) on a category URL never count against the filter rate limit; the PHP guard and the VCL read one list.

**Add to Cart, wish list, compare**
- A double click or a double tap on Add to Cart added the product twice. Every Add to Cart, wish list and compare form drops a second submit while the first is in flight (`hx-sync="this:drop"`); the button shows "Adding to cart..." in place of its label without changing size and keeps the keyboard focus.
- Mini-cart quantity stepper: rapid taps lost steps or ended at a wrong quantity. Steps are accumulated and sent as one update after a short pause; a tap during a request is followed by exactly one more request with the final quantity.

**Checkout**
- An order could be placed against the previous shipping address or shipping method when Place Order was pressed right after an edit. Place Order now waits for the pending address estimate and save, and never sends the order while the form is ahead of what the server confirmed. A press after a failed shipping save sends the save again, once.
- Place Order could be pressed a second time after a successful order while the browser was still on its way to the success page. The button stays locked from the server's answer until the success page loads, and a checkout page restored from the back / forward cache reloads.
- A lost answer to the order request (timeout after 60 seconds, connection dropped) left the shopper with a generic error and an order that might exist. The checkout now reads the cart: the order was placed (the shopper is sent to the success page), it was not placed (the error says so and the button opens again), or the outcome is unknown (the message says so and the next press checks again before sending anything). A timeout with a cart that is still active is reported as unknown, because the server may still be working on the order.
- An error page of a proxy or of the web server (an HTML body) was shown as the error message. A body that is not JSON is never data and never a message; the checkout shows its own text for the status.
- Shipping methods: a carrier's error rate ("This shipping method is not available...") was selectable and could be preselected. Error rates are listed as disabled notices, the first available rate is preselected, and the in-store pickup rate is not listed (the checkout has no pickup location step).
- Purchase Order: the number typed in the checkout did not reach the order. It travels as `paymentMethod.po_number`, the field is required, and an early press names it.
- Bank transfer and cash on delivery instructions, and the "Make Check payable to" / "Send Check to" details of Check / Money Order, render under the selected method.
- PayPal Express and Google Pay refuse to start while a shipping save or a totals refresh is in flight (one gate, shared with Place Order); PayPal saves a separately entered billing address before it opens.
- reCAPTCHA at Place Order: a failed load of Google's script was cached, so every later press failed until a reload. A failed load is retried on the next press.
- A guest whose cart holds a downloadable product is sent to the sign in page by core's "Disable Guest Checkout if Cart Contains Downloadable Items" (`catalog/downloadable/disable_guest_checkout`, on by default), and the notice read "Guest checkout is disabled." even with guest checkout allowed. The notice now names the downloadable products when they are the reason.

**Cart and prices**
- Cart lines ignored the cart tax display: with prices shown including tax (`tax/cart_display/price`) the row totals were the amounts excluding tax and did not add up to the subtotal. The cart now prints a unit price and a row total per line in the configured display (including, excluding, or both), the mini-cart row total follows the same rule, and Fixed Product Tax is part of the line price when `tax/weee/display_sales` says so.
- Cart estimator: the rates were shown in the base currency beside totals in the display currency. Rates are converted to the quote currency and follow `tax/display/shipping`; a carrier's error rate is listed as a notice and cannot be selected or posted.
- Cart estimator: choosing a second shipping method showed the new totals while the quote kept the previous method. The newly selected method is the one stored.
- Decimal quantities (products with "Qty Uses Decimals") were truncated in the cart and the mini-cart. Both quantity inputs carry the product's `step`, `min` and `max` (quantity increments included) and accept decimals; the header count follows `checkout/cart_link/use_qty`.
- Product widget tiles and cart cross-sells showed the price excluding tax whatever `tax/display/type` said, and a grouped product's "Starting at" amount was converted twice in a non-base currency. Those prices come from the product's price info now, with the excluding amount beside them in the "both" display; a configurable tile no longer loads its children.
- Bundle options: the option prices and the "Price as configured" total ignored the catalog tax display, and were converted twice in a non-base currency. A selection name with an HTML entity (`&trade;`) printed the entity in the summary.
- Configurable products: after a swatch pick the price was formatted with a dot and two decimals on every store view. It uses the store view's number format (decimal comma, grouping, precision).

**Mega menu admin**
- An item added in a store view scope was saved twice (once as a shared item); it is saved once, as an item of that store view.
- A store view could not override the target of a shared item: the form printed two "Use Default Value" boxes with one name. There is one box, and the override shows after a reload.
- Deselecting every customer group or every store view of an item did not clear the restriction.
- An item could be saved through the URL of another menu group; the save is refused.

**Sample data** (`Magentofullstackdev_HyperionSampleData`)
- The widget rebind moved every Luma widget of the store to Hyperion on each `setup:upgrade`. It now moves only the 17 CMS block widgets the Luma sample data creates (matched by type and title, and only while `Magento_WidgetSampleData` is enabled) and their layout links.
- `pub/media/styles.css` is replaced only when it is the Luma sample stylesheet, and the original is kept as `styles.css.luma.bak`; a merchant's own file is left alone and reported in the log.
- The `{{MEDIA_URL}}styles.css` link is removed from `design/head/includes` only for store views that run Hyperion or a child theme; a row shared with a store view on another theme stays.
- The sample products are created on any `setup:upgrade` when the Luma catalog is present, and a failure is logged instead of aborting the deploy.
- Two data patches keep the look of the sample store now that the brand and the footer text come from the store: the store name `HYPERION` when the store has none (the wordmark), and the CMS block `hyperion-footer-about` with the former footer sentence, translated through the module's `i18n/` files.

**Forms and messages**
- A form protected by reCAPTCHA resubmitted itself without end when Google's script was blocked or failed (content blocker, network). The form is submitted once without a token, the server answers with its reCAPTCHA message, and the next attempt asks Google again.
- A storefront message set while the landing page comes from the page cache (for example a reCAPTCHA refusal of the footer newsletter form) showed on the next page the shopper opened. It now shows on the page it belongs to: `<hyperion-messages>` reads the message cookie again after each htmx request.
- Registration form with address fields: the VAT number field was printed twice.
- The header search field aborts the previous autocomplete request when a newer one starts.

**Platform**
- Magento's JS and CSS minification (`dev/js/minify_files`, `dev/css/minify_files`) broke the storefront in production mode: Magento renamed the build output to `.min` files that the manifest and the chunks' own imports did not know (404 for the stylesheet, htmx and every component). `HyperionCore` ships `minify_exclude` defaults for the build output of the theme and of the checkout, which Vite already minifies; see [Install](./docs/install.md#production-checklist).
- Image cache flush: the plugin that removes leftover WebP / AVIF companions when the catalog image cache is flushed was declared on a class that has no such method and never ran. It targets `Magento\Catalog\Model\Product\Image::clearCache()`.
- Varnish: the backend probe no longer sets `.initial = 2`, which marked the backend sick for about 10 seconds after every VCL load (503 answers); one good poll marks it healthy.
- Varnish: the list of marketing parameters stripped from the cache key follows core 2.4.9 and adds `gad_campaignid`, `ttclid`, `twclid`, `li_fat_id`, `igshid`, `epik` and `yclid`.
- The rate limiter's counters are saved without a cache tag: nothing ever cleaned by that tag, and the counters expire on their own after the window.
- Persistent Shopping Cart: core's "remember me" configuration script (RequireJS only) is not printed on guest pages.
- A long store name in the header wordmark made the page scroll sideways on narrow phones: the wordmark truncates.
- Core's local storage notice (`web/browser_capabilities/local_storage`) printed a RequireJS script, a page error on this theme; the theme does not render that notice.

### Changed
- `head.additional` renders again. The theme used to remove the whole container; it now removes by name the core children that only feed RequireJS (`google_analytics`, `google_gtag_analytics`, `gtag_google_adwords`, `form_key_provider`, `csp.sri.hashes`, `translate-config`) and core's `opengraph.general`, so a head block of another module reaches the page as that module wrote it.
- Open Graph on Mage-OS 4.0: when `MageOS_Seo` is enabled with its Open Graph tags on (`mageos_seo_general/og_tags/enabled`), that module is the one source of the tags and Hyperion emits none; with the option off Hyperion emits its product tags as before. See [Compatibility](./docs/compatibility.md#mage-os-40-seo-module).
- Footer: the Customer service column lists the links modules add to core's `footer_links` block (Advanced Search, Search Terms, RSS, third-party links) after the four designed entries, without duplicates; a `referenceBlock remove` of one link is respected.
- Brand: the header and footer wordmark and the logo link's accessible name use the store's name (Stores > Configuration > General > Store Information > Store Name, then the store group name, the website name, the host), never "Hyperion". The footer tagline is gone; the paragraph under the footer logo is the optional CMS block `hyperion-footer-about`.
- Guest order lookup: the Invoices, Shipments and Refunds tabs render in the same shell as the guest order view (info card, items, totals, print links), and the tabs are styled.
- The demo store notice (`design/head/demonotice`) and the "JavaScript disabled" notice are styled bars above the header, without a layout shift.
- Product page: the first gallery image carries `srcset`, `sizes`, `width` and `height` (medium and large cache files), so a high density phone gets the large file and everything else the medium one.
- PayPal placements (the product page buttons, the Pay Later messages) request the PayPal SDK only after a sign of the shopper on the page (a pointer move, a scroll, a touch, a key), on top of the placement being near the viewport and the page idle. About 450 KB of script in three frames no longer runs on a page nobody interacts with, and a lab measurement of the product page (PageSpeed) no longer counts its long tasks; a shopper sees the buttons as before, the placement keeps its reserved height.
- The product history write of the product page runs in an idle slot; the product carousel measures its track from the resize observer's first report instead of forcing a layout right after its first render.
- Composer: `magento/framework ^103.0.8` in every package (was `^103.0.6`); `HyperionImage` requires `magento/module-catalog >=104.0.8` and `magento/module-media-storage >=100.4.7`; `mage-os/module-seo` is a `suggest` of `HyperionCatalog`.
- Child theme scaffold (`hyperion create`): the generated Vite config keeps `entry.js` and `entry.css` under fixed names and writes every other chunk and asset with a hash in its name, the shape the minification excludes match.
- Unit tests: data providers carry the `#[DataProvider]` attribute only (PHPUnit 10 and 12); the `@dataProvider` annotations are gone.
- End-to-end scripts: `pw-listing-state.mjs` is new; the scripts that change configuration snapshot the stored state of each setting and restore exactly that (`e2e/lib/config-snapshot.mjs`), instead of writing fixed defaults.
- CI: the PHP workflow gates on Mage-OS 4.0 with PHP 8.4 and 8.5; PHP 8.3 on Mage-OS 4.0, Mage-OS 3.6 and a nightly run on the newest Mage-OS are informative. Every leg checks that each plugin method targets an existing public method (`.github/scripts/check-plugin-targets.php`); the gate legs validate the twelve Composer manifests and check that the fifteen version fields agree.

### Removed
- Platform support for Magento Open Source 2.4.7 and Mage-OS 2.x. `0.9.0-beta.4` is the last release whose notes mention them; those rows were last verified on 2026-10-29. Magento 2.4.7 (`magento/framework` 103.0.7) no longer resolves this release and keeps `0.9.0-beta.4`. The supported platforms and their tiers are in [Compatibility](./docs/compatibility.md#support-policy).
- The code paths kept for those platforms: the `$headCritical` / `$headAssets` fallback of `root.phtml`, the PHPUnit 9 `@dataProvider` annotations.

### Upgrade notes
1. **Requirements.** `magento/framework ^103.0.8`: Magento Open Source 2.4.8 and 2.4.9, Mage-OS 3.6 and 4.0. A Magento 2.4.7 project keeps resolving `0.9.0-beta.4`. Mage-OS 2.3 still resolves (it replaces `magento/framework` 103.0.8) but is not supported.
2. **Commands.** `composer update "magentofullstackdev/*"`, `bin/magento setup:upgrade`, `bin/magento setup:di:compile` (constructor signatures changed and a plugin moved; without the compile the storefront answers an error), `bin/magento setup:static-content:deploy -f`, `bin/magento cache:flush`. No new database table.
3. **Varnish.** The shipped VCL changed (marketing parameters, backend probe). Regenerate your VCL from `HyperionCore/etc/varnish/default.vcl`, keeping your backend and purge ACL lines, and reload it. Until then URLs that carry the new marketing parameters get cache objects of their own, as before.
4. **Caches.** Flush the full page cache and the block cache after the upgrade: the header and footer markup, the listing controls and the head output changed.
5. **Head output.** `head.additional` renders again. A module that adds a script or a tag there now emits it; look at the page head once after the upgrade. A block that only prints `x-magento-init` does nothing on this theme: remove it by name in a child theme ([Child themes](./docs/child-themes.md#removing-a-head-block)).
6. **Minification.** If JS or CSS minification is on, the static content deploy of step 2 is what applies the fix: the build output is excluded from Magento's minification and keeps its file names. HTML minification (`dev/template/minify_html`) is not supported in this release and must stay off ([Known limitations](./docs/known-limitations.md)).
7. **Child themes scaffolded before this release** build unhashed chunk names. With a single chunk nothing changes; a theme that uses a dynamic `import()` needs the three `output` lines of a fresh scaffold when JS minification is on. See [Child themes](./docs/child-themes.md#minification).
8. **Cart prices** follow `tax/cart_display/price`, the estimator follows `tax/display/shipping`. A store that displays prices including tax will see the cart lines change to match the subtotal.
9. **Brand and footer.** The wordmark prints the store name: set Store Information > Store Name if the website name is not what you want to show. A store that relied on the footer tagline creates the CMS block `hyperion-footer-about`; `HyperionSampleData` sets the store name `HYPERION` (when none is set) and creates that block (when it does not exist) on its next `setup:upgrade`.
10. **`HyperionSampleData`.** The widget rebind only touches the Luma sample widgets; a store that relied on it to move its own Luma widgets rebinds them by hand. Not for a store that serves Luma to customers ([Install](./docs/install.md)).
11. **Mega menu.** No schema change, no data migration.
12. **CI of a fork.** The checks of the PHP workflow have new names (`gate / Mage-OS 4.0.* / PHP 8.4`, `gate / Mage-OS 4.0.* / PHP 8.5`); a branch protection rule that lists required checks must name them.
13. **Template and view model overrides.** `CartData::getItems()` rows: `row_total_display` is now the amount of the configured tax display (new keys `price_display`, `price_display_excl`, `row_total_display_excl`, `row_total_incl`, `is_qty_decimal`, `qty_step`, `qty_min`, `qty_max`); `CartData::getShippingRates()` rows may be unavailable (check `available` before rendering a radio); `CartData::getItemCount()` and `Minicart\Fragment::getItemCount()` return `float|int`; `BundleOptions::format()` formats without converting; the constructor of `HyperionCore\ViewModel\Pricing` changed. An override of a tile or of the product page copies the Add to Cart markup contract (`docs/child-themes.md`); the element `#hyperion-add-to-cart-indicator` is gone. An override of `footer.phtml` calls `$block->getServiceLinks()` to keep the extra links. Checkout bundle forks: `placeOrder()` of the flow actions can resolve with `'placed-unconfirmed'`, `normaliseMagentoError` is now `normalizeMagentoError`, `PaymentRenderer` gained the optional `notReadyMessage`.

## [0.9.0-beta.4] - 2026-11-09

### Changed
- Critical CSS per page type: the home and CMS pages, the category and search results pages and the product page inline a critical sheet that paints their fold on its own (built by a second Tailwind pass over the templates of that fold, `frontend/packages/theme-default/src/css/critical/`) and load the theme stylesheet without blocking the first paint; the entry module fetches the component chunks once the stylesheet applies, and a `<link rel="expect">` marker keeps the browser from painting a document that is still streaming in. The other pages keep the synchronous stylesheet. The layout argument `critical_css_type` on the `hyperion.head.scripts` block maps a handle to a sheet (an empty value restores the synchronous mode). `e2e/pw-critical.mjs` compares the fold painted by the critical sheet with the full stylesheet pixel by pixel.
- Development toolchain: ESLint 10 with the flat config (`frontend/eslint.config.js`, typescript-eslint 8), which removes the last minimatch 3 dependency of the toolchain; the `minimatch` of the ESLint tree is pinned to the 11 line glob already uses. The rules new to the recommended set led to small source changes with no change in behavior: a rethrown checkout error now carries the original as its `cause`, initial values that were always overwritten are gone, and stale `eslint-disable` comments are removed.

### Fixed
- Product page: the gallery sizes (`product_page_image_small`, `_medium`, `_large`) are resolved through Magento's image helper like every other product image of the theme, so a size that was never generated (fresh install without `catalog:images:resize`, media import, changed `view.xml` sizes) is written during the render instead of depending on the web server routing the miss to `get.php`; the files written that way get their WebP / AVIF companions scheduled immediately.
- Product page: the PayPal buttons under Add to Cart showed through the open mini-cart. The PayPal SDK positions its button iframe and its funding menu with their own z-index against the page, above the sticky header that contains the drawers; the component host now isolates them inside its own box (the Pay Later message too).
- Mini-cart and mobile navigation drawer: the closed panel sits just past the right edge of the viewport and its shadow shaded the page along that edge (visible on phones and in PageSpeed screenshots). The closed panel is hidden now; the slide in and out are unchanged.
- Product page: the tab strip (Details, More Information, Reviews) widened the page on viewports narrower than its labels (about 320px, wider with longer translations), leaving a gap beside the footer. The strip wraps onto a second row instead, and the server rendered skeleton does the same.

## [0.9.0-beta.3] - 2026-11-04

### Added
- Images: the first content image of a request (the hero banner of a landing page, the usual largest contentful paint) gets `fetchpriority="high"` from the CMS image rewriter, so the browser no longer queues it behind the stylesheet and the module preloads. An image with `loading="lazy"` or its own `fetchpriority` opts out.
- Images: resized variants of the content images (`media/wysiwyg`): a WebP / AVIF file at every configured width below the source width (`hyperion_image/variants/widths`, default 640 and 960) next to the full size companion, emitted as `srcset` with width descriptors and a `sizes` attribute on the `<picture>` sources, so phones download a banner cut to their width. Generated by the same conversion paths as the companions (conversion modes, render time safety net, `hyperion:image:convert`); `hyperion_image/variants/enabled` switches them off.
- SEO: a category, product or CMS page without a meta description (and no store default) gets one made from its own description, short description or content, cut at a word boundary within 160 characters (`hyperion/seo/meta_description_fallback`, on by default; a value typed in the admin is never replaced).
- Sample data: `setup:upgrade` removes the Luma `<link>` to `{{MEDIA_URL}}styles.css` from `design/head/includes` at every scope (`LumaStylesheetLinkRemover`), one render blocking request less; other includes of the scope are kept.

### Changed
- End to end scripts resolve the store's category / product URL suffix once at start (`e2e/lib/url-suffix.mjs`) instead of assuming `.html`, so they run against a store with an empty `catalog/seo/*_url_suffix`.
- Development toolchain: Vitest 4.1 and glob 14 (Dependabot advisories on `@vitest/mocker` and `minimatch`); no change to the shipped assets. `vi.fn()` mocks assigned to typed callbacks declare their signature, and tests that spy on `window.confirm` stub it first (happy-dom defines none).

## [0.9.0-beta.2] - 2026-11-03

### Added
- Checkout: Google Pay through Braintree (`braintree_googlepay`). The Braintree `google-payment` component and Google's `pay.js` load when the method is selected, `isReadyToPay` decides whether the official button renders, the sheet shows the order lines and total, a card that is not network tokenized goes through 3D Secure, and the button places the order (`payment_method_nonce`, `device_data`, `is_network_tokenized`, the vault choice). Cards stored through Google Pay (`braintree_googlepay_vault`) pay like stored Braintree cards.

### Fixed
- Header: the Sign in link rendered inside the header state fragment wrapped the login page's own URL as the referer when the fragment was requested from the login, create account or forgot password page, so every visit nested the previous referer once more (longer and longer URLs). An account page now passes the referer it already carries, or none, like core's own link.
- Mega menu: a category item with "Live subcategories" listed a subcategory twice when the same category was also added by hand under the item (an imported tree with the live option switched on later showed every column twice). The live subcategory now folds into the manual item, which keeps its title, badge and width and gains the live levels below it.

## [0.9.0-beta.1] - 2026-11-03

First public beta. See the README for supported Magento versions and
[Known limitations](./docs/known-limitations.md).

### Added
- Guest "Create an Account" offer on the order success page: core's `checkout.registration` block is kept and rendered with Hyperion's own template (a card with the order email and a link to `checkout/account/delegateCreate`, which pre-fills the registration form from the order).
- Layered navigation: visual swatch attributes render as color / image chips and text swatch attributes as pills (`LayerFilterSwatches` view model); every chip is a link with the HTMX grid swap and a "Label (count)" accessible name. Filter links carry the active filters in the fragment request, and the search results filters target the search fragment endpoint.
- Per variant stock notices on configurable products: "Only N left" for the chosen variant within `cataloginventory/options/stock_threshold_qty` (`SwatchConfig` `stockNotices`, `<hyperion-swatches stock-target>`).
- Cart line "Edit" (cart and mini-cart) opens core's `checkout/cart/configure` page with the line's options and quantity preselected (configurable, bundle, custom options); "Update Cart" replaces the line in place through `checkout/cart/updateItemOptions`.
- Mini-cart quantity stepper (minus, input, plus) posting to core's `checkout/cart/updatePost` like the cart page; a quantity the stock refuses, which core saves without a message, is reported as an error toast and printed under the line in the cart and in the drawer (`UpdatePostPlugin`, `CartData` item `messages`).
- Checkout: a guest's email and addresses survive a reload. The quote's data is emitted as `checkoutConfig.hyperion.guestQuote` (`GuestQuoteConfigProvider`) and hydrates the store at boot, the way a customer's quote already did.
- Checkout: a postcode that does not match the format of `zip_codes.xml` only raises a warning with the examples under the field, as in Luma; the address stays complete and the value is sent as typed. Only a missing postcode in a country outside `general/country/optional_zip_countries` blocks the order. Place Order is `aria-disabled` while something is missing, reveals the errors and focuses the first invalid field.
- Images: the storefront schedules the WebP / AVIF companion of a product image that has none (once per file and day, in the application cache), and core's resize service is hooked (`ScheduleCompanionsPlugin`), so `catalog:images:resize`, the admin save and `get.php` queue the companions too; `hyperion:image:convert --paths=catalog/product/cache` backfills a cache that predates the module in one pass. Local CMS images are wrapped in `<picture>` as soon as the companion exists.
- Listings: every toolbar, pager, filter and "Load more" request answers with the public listing URL as `HX-Push-Url` (one kind of URL in the history, never a fragment route), re-renders the layered navigation out of band while keeping the open cards and the focus, and a page number past the engine window (`p` x `limit` above 10000) is clamped and answered with a message and a link instead of an error.
- Popular Search Terms page (`/search/term/popular/`) rendered as pill links scaled by popularity, with an empty state (`Magento_Search::term.phtml`).
- Email a Friend: the form is styled without RequireJS (server rendered recipient rows up to the configured maximum, Add / Remove through `lib/sendfriend.js` loaded only on that page, reCAPTCHA and image CAPTCHA containers) and the product page action row shows the link when the feature is on and the visitor may use it (`HyperionCatalog\ViewModel\SendFriend`: guests need `sendfriend/email/allow_guest`).
- Storefront theme `Magentofullstackdev/hyperion` (no parent theme) with the
  `HyperionCore`, `HyperionCatalog`, `HyperionCatalogMode`, `HyperionCheckout`,
  `HyperionCustomer`, `HyperionNavigation`, `HyperionCms`, `HyperionImage`,
  `HyperionSearch` and `HyperionMegaMenu` modules and the optional
  `HyperionSampleData` module.
- Lit checkout application with offline payment methods, PayPal Express
  Checkout, Braintree (card, vault, 3D Secure) and lazily loaded payment
  renderers.
- PageBuilder support for every content type, PayPal smart buttons and Pay
  Later messages, MSRP, gift messages, self-service order cancellation, Login
  as Customer banner, store and currency switchers, downloadable, bundle,
  grouped and custom-option products.
- Varnish VCL with ESI fragments and tag-based invalidation.
- `hyperion` CLI (`npx -p @magentofullstackdev/hyperion-theme hyperion create Vendor/Theme`)
  that scaffolds a child theme.
- Catalog mode module (`Magentofullstackdev_HyperionCatalogMode`): purchasing
  limited to selected customer groups; Add to Cart, PayPal, reorder and the
  mini-cart disappear for everybody else and the cart / checkout routes
  redirect to the login page. Built on a purchase restriction pool in
  `HyperionCore` that other modules can extend.
- "Add to Cart from Listing Page" setting now controls the button on
  category, search and widget tiles.
- Search module (`Magentofullstackdev_HyperionSearch`): the header
  autocomplete queries the search engine (products), the search terms
  (popular queries with result counts) and the categories (with their path),
  and is cached at the edge and in the application cache; typo tolerance,
  SKU weight, promoted SKUs, stop words and a zero-results fallback on the
  search results page. The dropdown is a two-column layout on desktop
  (recent searches from the browser's localStorage, popular searches and
  categories beside a four-column product grid with the engine's total and
  a "View All (+N)" link) and a compact list on phones, with the query in
  bold wherever it occurs.
- Mega menu module (`Magentofullstackdev_HyperionMegaMenu`): menu groups per
  website and device built in the admin (Content > Menu > Menu Management:
  drag and drop tree, instant inspector form, import from categories, live
  subcategories, badges, customer group and store view limits, per store view
  values behind "Use Default Value"), rendered by the Hyperion navigation as
  a full width 12 column mega panel, a dropdown list or a vertical list, with
  CMS block columns, cached at the edge with the tags of everything it shows;
  the category tree stays the navigation until a group exists. A widget
  places any group on a page.
- Anti-abuse shield: rate limiter on the search and layered navigation
  routes (HTTP 429), parameter allowlist and maximum active filters on
  listings (HTTP 400), `noindex` on category pages with two or more filters,
  query string sorting in the Varnish VCL.
- Infinite loading of the listings: `Hyperion Theme > Catalog > Infinite
  Scroll` (`disabled`, `button`, `scroll` with a cap of automatic loads) and the
  per category override `hyperion_infinite_scroll`; the "Load more" link appends
  the next page of a category or of the search results in place. The search
  results grid has its own fragment endpoint (`hyperion/catalog/search`), so
  sort, page size, mode and page changes on search swap the grid like a category.
- Accessibility gate `frontend/e2e/pw-a11y.mjs` (axe-core on seven page
  types, fails on critical or serious violations); the mini-cart trigger is
  one control once upgraded (no link nested in the shadow button), the logo
  link's name starts with its visible text and the reCAPTCHA note reads at
  4.5:1 or better on light and inverted surfaces.
- No layout shift: server rendered skeletons for the swatch rows
  (tiles and product page) and the gallery thumbnail strip with the exact
  geometry of the components, columns kept from the first frame on pages with
  a rail, `width` and `height` added to local CMS images that carry neither;
  CLS 0 on every page type under throttling. Motion: a 120 ms
  cross-fade for page navigations (view transitions), htmx swaps fading in,
  the grid dimmed while it loads, components fading in; one knob
  (`--hyperion-motion-fast`), off under `prefers-reduced-motion`.
- Cart: "Estimate Shipping and Tax" in the summary card (destination, rates,
  applied method) and "Move to Wishlist" on every line for customers.
- Address forms (address book, registration) render the VAT number when
  `customer/create_account/vat_frontend_visibility` is on, and a
  `customer_form_address_user_attributes` child when a module schedules one.
- Checkout: gift message editor (order and item level, core web API), shipping
  policy dialog, Fixed Product Tax lines per item and FPT totals row; the
  mini-cart and the cart show the FPT lines too.
- Order pages (customer, guest, print): payment instructions and details
  (bank transfer, check / money order, purchase order number, the method's
  specific information) and the status comments visible on the storefront.
- Wishlist and compare sidebars on 2 / 3 column pages, rendered from the
  header-state fragments (no extra request); Recently Viewed / Recently
  Compared Products widgets rendered from a localStorage history written by
  product page views and compare clicks.
- Google Analytics 4 and Google Ads conversion (`google/gtag/*`) through
  `<hyperion-gtag>`: lazily loaded gtag.js honoring the cookie restriction
  mode, `view_item`, `view_item_list`, `add_to_cart`, `begin_checkout`,
  `purchase` and the Ads `conversion`.
- Accessibility: the mobile menu and mini-cart drawers are `inert` while
  closed, trap Tab while open, close on Escape and return the focus to the
  opener; carousel and slider arrows have default accessible names; the
  compare page has one `<h1>`.
- Styled pages: stored payment methods (delete behind the site dialog),
  tracking popup, print order / invoice / shipment / credit memo (customer
  and guest, with a document header and print stylesheet), single review
  page, Orders and Returns CMS widget (with form key).
- Product page: Open Graph and product price meta tags, "Only N left" and
  quantity increment notices with `min` / `max` / `step` on the quantity
  input, product videos in the gallery (privacy-enhanced iframe on a
  selected slide), MAP on configurable variants kept hidden by the swatches,
  bundle "Price as configured" running total with a selection summary,
  a star breakdown of the reviews.
- Listings: grid / list switch (list layout with the short description);
  the generic pager renders the per-page limiter.
- `setup:upgrade` creates the Terms and Conditions CMS page the footer links
  when it does not exist.
- The Playwright end-to-end suite ships in `frontend/e2e/` (`pnpm e2e`).
- Composer repository built with Satis from every release tag and published
  on GitHub Pages (`satis.json`, `.github/workflows/satis.yml`).
- Every Composer package (the 11 modules and the theme) carries its own `LICENSE`, and the two packages that ship a compiled bundle carry `THIRD_PARTY_LICENSES.txt` next to the assets (`web/` of the theme, `view/frontend/web/` of HyperionCheckout) with the full license text of every bundled library (lit, lit-html, lit-element, @lit/reactive-element, htmx.org, photoswipe, @lit-labs/signals, signal-polyfill); the file is written by the build, so it survives `emptyOutDir`, and the Satis script refuses an archive that lacks either file.
- Translations of every Hyperion phrase (theme templates, checkout, mega menu admin, module settings) in twelve locales next to the English source: `it_IT`, `de_DE`, `fr_FR`, `es_ES`, `pt_PT`, `nl_NL`, `pl_PL`, `ro_RO`, `uk_UA`, `nb_NO`, `sv_SE`, `da_DK` (`i18n/<locale>.csv` of the theme and of each module). Core strings still come from a Magento language pack (see [Languages](./docs/configuration.md#languages)). The `en_US.csv` catalogs were regenerated from `i18n:collect-phrases` minus the phrases core already lists.

### Changed
- The account dropdown is a disclosure (no `menu` role, no `aria-haspopup`); the store, language and currency switchers are plain lists. Arrow keys and Escape keep working inside the panel.
- Supported PHP versions are 8.3, 8.4 and 8.5 (`~8.3.0 || ~8.4.0 || ~8.5.0`, the range of `magento/framework` 103.0.9); PHP 8.2 is no longer declared.
- Drawers (mini-cart, mobile menu) lock the body scroll without the
  scrollbar layout jump (`scrollbar-gutter: stable`; where the gutter
  collapses the lock pads the body by the width the root actually gains),
  dismiss any open toast, and the mini-cart is 32rem wide.
- The account menu, the mobile menu and the mini-cart keep the footprint of
  their trigger until their component chunk defines them (no header flash
  on slow networks), and the dropdown's built-in trigger no longer takes
  space next to a slotted one.
- The header renders the wish list and compare icons in the cached markup
  with the same footprint as the fragments the header state swaps in, so
  the action bar no longer moves when the counts arrive.
- Success toasts close after 3.5 s (errors after 8 s).
- Category landing pages: a CMS widget bound to the category's own landing
  block renders once; the subcategory navigation of non-layered categories
  and the Luma "left menu" blocks are styled.

### Fixed
- The cart coupon form carries the `coupon_code` reCAPTCHA of `Magento_ReCaptchaCheckoutSalesRule` (`<hyperion-recaptcha>` rendered inside the HTMX form, token in the request body, a reCAPTCHA refusal answered as a toast instead of a redirect), sends `remove` only when canceling a coupon so the check really runs, and takes its five labels from translated attributes.
- The Luma sample "Privacy Policy" page menu toggles again: `lib/collapsible-nav.js` gives `.block-collapsible-nav > .title` button semantics on phones (role, tabindex, aria-expanded, aria-controls; click, Enter, Space) and `_widgets.css` styles the menu as a card.
- Every price box of the theme is guarded (related, upsell and cross-sell lists, the compare table, the product widgets, the cart cross-sells): a pricing failure prints `--` and degrades the request instead of an HTTP 500, and no block cache entry (`block_html`) is written during a degraded request, widgets included (`DegradedBlockCachePlugin`).
- PHP 8.5 deprecations removed: `imagedestroy()` in the GD encoder, `ReflectionProperty::setAccessible()` in the breadcrumbs observer and the image conversion plugin.
- A page or fragment that printed the `--` price fallback is no longer stored by the full page cache or Varnish, and the block cache skip now fires on the path the list and product templates really use (`ViewModel\Pricing`): a request-scoped `DegradedResponse` flag is raised by every price view model and applied once the page output is complete, because core sets the public headers again while price blocks render.
- Search autocomplete: the cached suggestions (tag `HYPERION_SEARCH_SUGGEST`,
  application cache and Varnish) are flushed whenever the
  `catalogsearch_fulltext` indexer runs, a category is saved or deleted, or
  the Hyperion Search configuration is saved; a query answered before a
  product was indexed shows the product after the reindex.
- Mega menu: the panel stays open while the pointer crosses the header strip
  between the root link and the panel (hover intent plus a hover bridge); the
  admin group form shows the saved websites again.
- Wishlist and compare sidebars follow the page layout (2columns-left: under
  the filters on the left; 2columns-right: on the right; 3columns: right rail;
  1column: under the inline filters of a category page; account pages: under
  the account menu) instead of always opening a right-hand column, and a
  disabled wishlist renders no sidebar at all.
- Search results sorted by relevance again: the layered navigation handed the
  toolbar its collection before the list block declared the search sort
  defaults, so every search page was sorted by category position and
  "Relevance" never showed as selected.
- Checkout: terms and conditions render again. Magento emits the agreement
  `mode` and `agreementId` as strings, which the bundle compared with
  numbers, so no checkbox was ever rendered and a required agreement made
  every order fail server-side; the config is normalized at boot. Accepted
  ids are sent as `paymentMethod.extension_attributes.agreement_ids`, where
  Magento's agreement validation reads them.
- Reduced motion is honored inside the shadow DOM components too (mini-cart, gallery, swatches, notification: each carries its own `prefers-reduced-motion` block, the document stylesheet never reaches a shadow root) and the JavaScript scroll calls take their `behavior` from `lib/reduced-motion.js`; the document rules shorten every duration instead of removing transforms, which would break the translate based panels.
- The header is sticky; every drawer returns the focus with `preventScroll`, otherwise Chrome scrolled the page on close, and `html:active-view-transition { overflow-x: clip }` removes the transient horizontal overflow of cross document transitions.
- Checkout: overlapping shipping estimates and shipping saves are tracked
  per request; a superseded response is ignored, an aborted estimate is not
  reported as an error, an address without rates clears the selected method
  and Place Order waits for the server to confirm the selected method.
- PageBuilder content types are rewritten only on storefront requests
  rendered by the Hyperion theme or one of its child themes.
- `ViewModelRegistry::optional()` logs a missing class, a construction
  failure or a non view model of an enabled module instead of returning null
  silently.
- The committed frontend assets are built from the repository lockfile
  (htmx 2.0.11); CI installs pnpm from `frontend/package.json`.
- Catalog mode guard: an exception thrown by the guarded action propagates
  instead of running the action a second time; the wishlist to cart, wishlist
  all to cart and reorder routes are guarded too.
- Review list fragment: the product must be assigned to the current website,
  enabled and visible, as in core's review controller; otherwise 404.
- Search autocomplete only offers products visible in search; the product
  description renders through the catalog output helper.
- Checkout: inline login signs in through the storefront AJAX login (session,
  quote merge, cookies) and reloads the checkout; REST and storefront URLs are
  built on the store's base URL emitted in the config, never on the static
  files host; a billing address entered on its own is put on the quote and
  the payment methods and totals are refreshed before the order; applying or
  removing a coupon refreshes the payment methods and the selection (`free`
  at a zero total); the address payload keeps VAT, fax, custom and extension
  attributes and identifies saved addresses; an optional or hidden telephone
  no longer blocks the order; `save_in_address_book` is always explicit.
- The search suggest and review fragments no longer carry `Pragma: cache`
  and a future `Expires` beside their private `Cache-Control`.
- Sample data: the Hyperion fixtures no longer abort `setup:install` when the
  Luma categories are missing (the products are created without a category
  and a warning is logged).
- Mage-OS 3.x: the theme removes the `MageOS_ThemeOptimization` view
  transitions opt-in and bfcache handler (Luma-specific, page error on
  redirected navigations) and keeps the speculation rules prefetch.
- A MAP variant wrote the struck MSRP over the whole `.map-old-price` wrapper and dropped its inner `.price` span (a selector list answers in document order); the inner span is now addressed first.
- Image conversion: `hyperion_image/general/max_pixels` (default 40 MP, 0 disables) refuses a source above the pixel budget before it is decoded (GD reads the header with `getimagesize`, Imagick with `pingImage`), and both encoders remove `<target>.tmp` in a single `finally` when a write or the rename fails.
- A product price that fails to render (the `--` fallback) is no longer stored in the block cache of the category grid or of the product page, and the cart page and mini-cart say "Unable to load cart details right now" instead of "Your cart is empty" when the quote or its totals could not be read (`CartData::hasLoadFailure()`).
- The footer showed the store views twice: core's language switcher duplicated Hyperion's store switcher (scope `all`) and is no longer rendered; the footer disclosures (store, currency) share a `name`, so opening one closes the other.
- Wishlist and compare sidebar cards were printed under the footer on 1column pages without the category view (home page, customer pages): the page layout moved their wrapper into a block that only category pages have, and Magento detaches an element whose move destination is missing. The wrapper now goes into the `hyperion.sidebar.inline` container, which every page has; the category handle moves that container under the inline filters (`Magento_Theme/page_layout/1column.xml`, `Magento_LayeredNavigation/page_layout/1column.xml`, `catalog_category_view.xml`). A hidden card no longer keeps its grid cell on the 1column row.
- Header on tablets: the top menu, the account, wish list and compare icons now appear from the `lg` breakpoint (1024px) and the burger drawer serves narrower screens; between 768 and 1023px the logo, six menu items and five icons overlapped.
- Product grid beside the layered navigation shows two tiles per row between 768 and 1279px (names, prices and buttons were breaking in three and four narrow columns); the wish list and compare labels of the tiles are icons only below `xl`; under 480px the Add to Cart label drops to one line (smaller text, no icon).
- Admin grids failed with "Not registered handle customer_listing_data_source" (Customers, Orders, every grid whose collection comes from the UI component `CollectionFactory`): the mega menu module registered its own grid collection in `etc/adminhtml/di.xml`, and an area di.xml replaces a global array argument instead of merging with it, so the adminhtml area kept one data source. The registration moved to the module's global `etc/di.xml`, where core registers its own.
- The Sign in link of the header account menu sent the customer to `/hyperion/header/state` after the login: the menu is rendered for the htmx header state request and core's `Customer\Model\Url` put that request's own URL in the `referer`. For an htmx request the login URL now carries the page the request came from (`HX-Current-URL`, own origin only; none when the "redirect to dashboard" setting is on) through `HyperionCore\Model\Htmx\RequestContext`.
- The wishlist and compare sidebars render on the category, search result and account pages only, as in Luma; they no longer appear on the home page, CMS pages, sign in, register and contact pages.
- `Magentofullstackdev_HyperionSampleData` replaces the Luma sample data stylesheet (`pub/media/styles.css`, linked by `design/head/includes`) at `setup:upgrade`: its floats and fixed widths squashed the privacy policy menu and the contact page, and everything else in it duplicated the theme's own styling of the sample content.
- Footer newsletter: the reCAPTCHA notice renders under the email field instead of between the lead text and the field.
- Luma sample data promo blocks: the "more" link arrow was printed as the text `\2192` (a doubled backslash in `_widgets.css`).
- Opening the mobile navigation drawer no longer focuses its search box, which raised the phone keyboard over the menu on every open; the focus goes to the first link, a tap on the box starts a search (`focusFirst(root, { avoidTextEntry: true })`).

### Security
- Rate limiter without configured trusted proxies: a public peer is the
  client and `X-Forwarded-For` is ignored; behind a proxy on a private
  network the bucket key is the peer plus the forwarded address left after
  dropping the known proxies (the peer, the literal IPs of
  `http_cache_hosts`) and at most one undeclared hop in the peer's subnet.
  The old key used the leftmost forwarded address, which let a visitor join
  another visitor's bucket or dodge the limit by rotating the header, and a
  walk to the first public address would have let a private client pick its
  bucket with a forged public prefix. The fallback is documented as a best
  effort; configure `hyperion/security/trusted_proxies` in production.
- Browser-facing HTML is never cacheable (Varnish still caches it), the purge
  ACL is restricted to localhost, HTML from cookies and responses is sanitized
  with an allowlist, htmx runs without eval or script tags.
- Frontend toolchain: Vite 6.4.5, Vitest 3.2.7, happy-dom 21, jsdom 30 and `pnpm.overrides` for `source-map-js`, `postcss-selector-parser`, `tinypool` and `minimatch` 9 take the workspace from 5 critical and 7 high advisories to none (`pnpm audit --prod` is clean; the three moderate ones left are in the Vitest runner, not in any shipped asset). The `hyperion create` scaffold pins the same Vite and writes the same overrides (`overrides` for npm, `pnpm.overrides` for pnpm), so a new child theme audits clean too; the root `frontend/package.json` scripts run through `pnpm -r` and `pnpm --filter`.

[Unreleased]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.8...HEAD
[0.9.0-beta.8]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.7...v0.9.0-beta.8
[0.9.0-beta.7]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.6...v0.9.0-beta.7
[0.9.0-beta.6]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.5...v0.9.0-beta.6
[0.9.0-beta.5]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.4...v0.9.0-beta.5
[0.9.0-beta.4]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.3...v0.9.0-beta.4
[0.9.0-beta.3]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.2...v0.9.0-beta.3
[0.9.0-beta.2]: https://github.com/magentofullstackdev/hyperion/compare/v0.9.0-beta.1...v0.9.0-beta.2
[0.9.0-beta.1]: https://github.com/magentofullstackdev/hyperion/releases/tag/v0.9.0-beta.1
