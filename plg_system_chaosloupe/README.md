# Chaos Loupe — Joomla 6.x System Plugin

A dependency-free, click-to-enlarge image viewer: zoom + pan, fullscreen,
watermark overlay (text or image), download (clean or watermarked), blurred
modal backdrop, and gallery navigation across grouped images.

## Branding

Namespaced under `ChaoticFishDesign\Plugin\System\ChaosLoupe` (across
`chaosloupe.xml`, `services/provider.php`, and
`src/Extension/ChaosLoupe.php`), with the manifest's author set to
Chaotic Fish Design Studio.

Note: `authorEmail` (`hello@chaoticfishdesign.com`) and `authorUrl`
(`https://chaoticfishdesign.com`) in `chaosloupe.xml` are the confirmed
intended values, but the domain hasn't been purchased yet as of this
writing — so `authorUrl` currently points at a site that doesn't resolve.
Nothing to fix on my end; just don't be surprised if that link 404s
until the domain's live.

## Installing

1. Zip the contents of this folder (or the folder itself) and install it
   via **System → Manage → Install** in the Joomla admin, exactly as you
   would any other extension.
2. Enable the plugin under **System → Manage → Plugins** — search for
   "Image Enlarger".
3. Configure options in the plugin's parameters (trigger attribute,
   watermark, appearance, etc).

## Marking up images

Add the trigger attribute (default `data-enlarge="true"`) to any `<img>`:

```html
<img src="/images/thumb.jpg"
     data-enlarge="true"
     data-enlarge-src="/images/full-res.jpg"
     data-enlarge-caption="Sunset over the harbour"
     alt="Sunset over the harbour">
```

- `data-enlarge="true"` — required, marks the image as enlargeable.
- `data-enlarge-src` — optional; a higher-resolution version to show in the
  modal instead of the thumbnail.
- `data-enlarge-srcset` / `data-enlarge-sizes` — optional; a full
  `srcset`/`sizes` pair for the enlarged image, e.g.
  `data-enlarge-srcset="med.jpg 800w, large.jpg 1600w"` so the browser
  picks the best candidate for the viewport instead of always loading one
  fixed file.
- `data-enlarge-caption` — optional; falls back to `alt`/`title` if omitted.
- `data-enlarge-group="name"` — optional; group multiple images to enable
  prev/next gallery navigation, a thumbnail filmstrip, and rotate/zoom
  state that resets cleanly between images.

All attribute names are configurable in the plugin's General tab if they
clash with something else on your site.

## Admin settings overview

Settings are organized into seven tabs:

- **Demo** — an interactive, bundled copy of the live demo page, embedded
  directly in the plugin's own settings screen via an iframe. It's a
  static, self-contained reference (own sample images, own baked-in
  config) — it doesn't reflect whatever you've set in the tabs below.
- **General** — the attribute names above, plus the share-link hash key.
- **Features** — zoom, rotate, fullscreen, download (and whether the
  downloaded file is watermarked), the copy-link button, EXIF info
  button, lazy-loading of trigger images, keyboard navigation, and loop
  behavior.
- **Gallery** — the thumbnail filmstrip toggle, swipe navigation, the
  slideshow autoplay toggle and interval, and the transition used when
  moving between images in a group (step / fade / slide, with a
  configurable speed).
- **Appearance** — backdrop blur/darkness, animation speed, and icon/
  spinner colors.
- **Watermark** — text or image watermark, position, opacity, size, and
  whether it appears in downloads.
- **Overrides** — per-menu-item or per-category setting overrides; see
  below.

## Copy-link / deep linking

The toolbar's link icon copies a URL that points at whichever image is
currently open (e.g. `yoursite.com/page#cs-img=group:vacation-2026:2`).
Loading a page with a matching hash reopens the same image automatically.

This is intentionally lightweight: it only handles the *initial* page
load. It does not push browser history entries as you navigate the
gallery, so the back button will not step backward through images or
close the modal — it's a "shareable link," not full deep-link routing. If
you need that, it'd be a separate enhancement (listening for
`hashchange` and calling `history.pushState` on each navigation).

## Lazy-loading & responsive images

When "Lazy-load trigger images" is on (default), the plugin adds
`loading="lazy"` and `decoding="async"` to any matched `<img>` that
doesn't already declare them — it never overrides values you've set
explicitly. This only affects the *thumbnail* on the page; it has no
effect on the enlarged image shown in the modal, which always loads on
demand when opened.

Since detection happens client-side and re-scans the DOM on mutation
(via `MutationObserver`), images injected later by AJAX or JS-rendered
components are picked up automatically — no extra wiring needed.

## Slideshow autoplay

The play button in the toolbar (hidden automatically for single images)
advances through a gallery on the interval set in Gallery settings.
Autoplay stops the instant a visitor interacts manually — zooming,
panning, swiping, pressing an arrow key, or clicking a filmstrip thumb —
so it never fights against someone actively browsing.

## EXIF / image info

The (i) button reads and displays camera metadata embedded in the image
file itself: camera make/model, aperture, ISO, exposure time, focal
length, and date taken. It works by fetching the image and parsing its
raw JPEG bytes client-side — no server component, no external service.

Two real limitations, not configurable:

- **Only works on JPEG files that still have EXIF data intact.** Most
  camera and phone JPEGs qualify. Images that have been re-saved,
  stripped, or heavily optimized by some upload pipelines or CDNs may
  have had this metadata removed before the plugin ever sees them — in
  that case it correctly shows "no metadata found" rather than an error.
- **GPS location tags are deliberately never read, even when present.**
  Showing a visitor's exact shot location by default would be a privacy
  problem waiting to happen, so this plugin doesn't do it. If EXIF GPS
  data matters for your use case, that'd need to be a conscious opt-in
  addition, not a default.

## Custom JS events

The viewer dispatches three `CustomEvent`s on `window`, so other
scripts on the page (analytics, custom integrations, etc.) can react to
it without editing this plugin:

```js
window.addEventListener('chaosloupe:open', (e) => {
  console.log(e.detail); // { node, index, total }
});

window.addEventListener('chaosloupe:navigate', (e) => {
  console.log(e.detail); // { node, index, total }
});

window.addEventListener('chaosloupe:close', (e) => {
  console.log(e.detail); // { node }
});
```

`node` is the trigger element (the `<img>` or its wrapper) for the
currently active image. These fire whether or not anything is
listening — there's no admin toggle for them, since an event nobody
listens to is harmless.

## Per-menu / per-category overrides

The Overrides tab lets you change specific settings on specific pages
without touching the global defaults — e.g. a stricter watermark only on
a "Press" menu item, or a different gallery transition only in a
"Portfolio" category.

Syntax, one rule per line:

```
scope:ids | key=value | key=value ...
```

- `scope` is `menu` or `category`.
- `ids` is one or more comma-separated numeric IDs. Find a menu item's ID
  in the admin URL while editing it (`...&id=23`); category IDs work the
  same way under **Content → Categories**.
- Lines starting with `#` are comments; blank lines are ignored.
- If multiple rules match the current page, they're all applied in
  order, with later rules winning on any key both set.

Example:

```
# Press page: stricter watermark
menu:23 | watermark_enabled=1 | watermark_text=Press use only

# Portfolio categories: subtle fade transition
category:12,15 | gallery_transition=fade | accent_color=#e2a33d
```

**Supported keys** (a curated subset of the full settings — the ones
most likely to reasonably differ page-to-page, not everything):
`watermark_enabled`, `watermark_text`, `watermark_position`,
`gallery_transition`, `accent_color`, `backdrop_opacity`,
`backdrop_blur`, `enable_download`, `enable_slideshow`, `enable_exif`.
Unrecognized keys are silently ignored rather than erroring, so a typo
just has no effect instead of breaking the page.

**Category matching is best-effort and currently only recognizes core
Joomla content (com_content)** article and category pages — category ID
isn't a concept every component shares, so third-party components with
their own category systems won't match a `category:` rule. Menu-item
matching works for any page reached through a Joomla menu item,
regardless of which component renders it.

## Notes and known limitations

- **`data-enlarge-src`/`data-enlarge-srcset` are resolved against the
  Joomla site root, not the current page's URL.** Revised explanation —
  an earlier version of this fix resolved these against the *current
  page's* URL (`document.baseURI`), mirroring generic browser behavior
  for a native `<img src>`. That turned out to be wrong for Joomla
  specifically, confirmed against a real 404 on a live install: relative
  asset paths in article content (e.g. `images/articles/photo.jpg`, as
  written by both Joomla's native Image button and this plugin's own
  editor button) are a Joomla convention meaning "relative to the Joomla
  install root," not "relative to whatever page URL the visitor
  currently happens to be on." Those are usually the same thing — until
  Joomla's **Search Engine Friendly URLs: Yes** + **Use URL Rewriting:
  No** setting combination, which produces URLs like `/index.php/about`
  instead of a flat `/index.php`. Resolving a relative path against that
  kind of URL incorrectly inherits the extra `/about` segment, producing
  a request for `site.com/index.php/about/images/articles/photo.jpg` —
  which doesn't correspond to any real file. Fixed by resolving against
  the actual Joomla site root instead (passed from PHP via `Uri::root()`,
  which also correctly accounts for subdirectory installs), matching
  Joomla's own relative-path convention regardless of how the current
  page's URL is formatted. This only affects plain relative paths —
  root-relative (leading `/`) and fully-absolute URLs were never
  affected either way, and are still the most unambiguous choice if
  you'd rather not depend on this at all.
- **External dependencies**: the plugin itself (the front-end viewer and
  the editor button) loads nothing from outside your Joomla site — no
  CDN scripts, no external fonts. The bundled Demo tab/page is the one
  exception, and even there, only partially: it pulls its sample photos
  from picsum.photos (a placeholder-image service), which requires
  internet access to view. Its fonts (Fraunces, Inter, IBM Plex Mono, all
  SIL Open Font License) are self-hosted as base64 data URIs directly in
  `media/demo/index.html` rather than loaded from Google Fonts — no
  request to Google is made when viewing the demo. The original `.woff2`
  files and license texts are also kept as-is under
  `media/demo/fonts/` for attribution/provenance, even though the demo
  page itself uses its own embedded copies; that's intentional
  duplication, not a bug. One small fidelity tradeoff from self-hosting:
  Google's version of Fraunces is a variable font with an optical-size
  axis that adjusts letterforms continuously between display and text
  sizes; the self-hosted version uses fixed weights (400/600/700)
  instead, trading that subtlety for a much simpler bundle. Won't be
  noticeable outside a side-by-side comparison.
- **Watermark image format is restricted to JPG/PNG, enforced server-side**:
  the `type="media"` field Joomla provides has no way to filter selection
  down to specific extensions (only broad categories like "images"), so it
  may let you pick a GIF, WEBP, or SVG if your site's Global Configuration
  allows those. The plugin checks the file extension when building its
  config and silently ignores anything that isn't `.jpg`/`.jpeg`/`.png`
  rather than risking a broken or distorted watermark — canvas
  compositing for watermarked downloads only reliably supports raster
  formats. If your watermark isn't appearing, check the file extension
  first.
- **Watermarked downloads and CORS**: compositing a watermark onto a
  downloaded image is done via `<canvas>`, which requires the source image
  to be served with permissive CORS headers (or be same-origin) — otherwise
  the canvas is "tainted" and pixel export is blocked by the browser. If
  that happens, the plugin automatically falls back to downloading the
  original, unwatermarked file rather than failing. The on-screen watermark
  *preview* inside the modal always works regardless of CORS, since it's a
  plain overlay element, not a canvas composite.
- **Downloads and srcset**: the download button fetches the same source
  used for `data-enlarge-src` (or the plain `src`), not whichever
  `srcset` candidate the browser happened to render — there's no reliable
  way to know which candidate is "best" for a saved file, so it always
  downloads the same base source.
- **Rotate is visual, not a reflow**: the 90°/270° rotate buttons rotate
  the image in place via CSS transform. For very wide or very tall images
  this can visually exceed the modal's frame at high zoom — it's meant for
  quick orientation fixes (e.g. a sideways phone photo), not as a general
  editing tool. Rotation always resets when moving to another image.
- **Fullscreen API**: some mobile browsers (notably iOS Safari) restrict or
  don't support the Fullscreen API. The fullscreen button is hidden
  automatically (`document.fullscreenEnabled` check) when unsupported.
- Built with vanilla JS/CSS and no third-party dependencies, loaded as an
  ES module so it won't leak globals or collide with other plugins/scripts.

## File structure

```
plg_system_chaosloupe/
├─ chaosloupe.xml            Manifest + admin params form
├─ services/provider.php     DI service provider (Joomla 4/5/6 pattern)
├─ src/Extension/ChaosLoupe.php   Main plugin class
├─ src/Field/DemoField.php   Custom field: embeds the demo page (Demo tab)
├─ media/js/chaosloupe.js    Front-end viewer logic
├─ media/css/chaosloupe.css  Front-end styles
├─ media/demo/index.html     Bundled standalone demo page (see Demo tab)
└─ language/en-GB/*.ini      Admin + front-end UI strings
```
