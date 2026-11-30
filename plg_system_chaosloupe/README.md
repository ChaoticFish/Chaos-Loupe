# Chaos Loupe — Joomla 5/6 System Plugin

A dependency-free, click-to-enlarge image viewer: zoom + pan, fullscreen,
watermark overlay (text or image), download (clean or watermarked), blurred
modal backdrop, and gallery navigation across grouped images.

> **1.8.4** ships inside the `pkg_chaosloupe` package. See the package README for the changelog.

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
- `data-enlarge-watermark` / `data-enlarge-watermark-image` — optional;
  override the watermark shown on this specific image (text or logo),
  independent of the global Watermark tab setting — see
  [Per-image watermark override](#per-image-watermark-override) below.

All attribute names are configurable in the plugin's General tab if they
clash with something else on your site.

## Per-image watermark override

The Watermark tab controls one watermark for the whole site — same text
or logo, same position, on every enlarged image. Two attributes let a
specific image override that:

- `data-enlarge-watermark-image` — a logo/image watermark just for this
  image, JPG/PNG only (same restriction, same reason, as the global
  watermark image field — see below).
- `data-enlarge-watermark` — text instead, e.g. photo credit.

```html
<img src="thumb.jpg"
     data-enlarge="true"
     data-enlarge-watermark="Photo by Jane Doe">
```

```html
<img src="thumb.jpg"
     data-enlarge="true"
     data-enlarge-watermark-image="images/logos/jane-doe.png">
```

If an image carries **both** attributes, the image override wins — it's
a more deliberate, specific choice than text, so it makes sense as the
stronger signal. Text is only used as a fallback when no image override
is present (or when the image override isn't a valid JPG/PNG — an
invalid one is silently ignored rather than breaking the page, falling
through to text or the global config).

**No watermark on one image:** set `data-enlarge-watermark="none"` and that
image shows no watermark and downloads clean, even when the site-wide
watermark is on. `none` wins over a watermark image attribute on the same
image.

```html
<img src="thumb.jpg" data-enlarge="true" data-enlarge-watermark="none">
```

Both overrides are deliberately independent of the Watermark tab's
on/off toggle — an image carrying either attribute shows its own
watermark even if watermarking is switched off globally, since the
entire point is a per-image opt-in that doesn't depend on a site-wide
setting. Position, opacity, size, and margin still come from the
Watermark tab either way; only the content (and whether a watermark
shows at all) is overridden per image.

**Why the image override is JPG/PNG only, and why that's enforced
differently than the global field**: the global watermark image (set
through the Watermark tab, via Joomla's media picker) is validated
server-side, because there's a picker in front of it to gate what gets
selected. This per-image attribute is a value written directly into
page HTML — by hand, or through the editor button — with no picker to
gate it, so the same restriction is enforced client-side in the viewer
instead. Same underlying reason for the restriction either way: canvas
compositing for watermarked downloads doesn't reliably support other
formats.

Applies to downloads too, respecting the existing "Download includes
watermark" setting — if that's off, downloads stay clean regardless of
these attributes; if it's on, the downloaded file gets the same
per-image watermark the on-screen preview shows (unless the *content*
image itself is an SVG — see the SVG section below for why that case is
handled differently).

## Admin settings overview

Settings are organized into seven tabs:

- **Demo** — an interactive, bundled copy of the live demo page, embedded
  directly in the plugin's own settings screen via an iframe. It's a
  static, self-contained reference (own sample images, own baked-in
  config) — it doesn't reflect whatever you've set in the tabs below.
- **General** — the attribute names above, plus the share-link hash key.
- **Features** — zoom, rotate, fullscreen, download (and whether the
  downloaded file is watermarked), the copy-link button (and whether it
  prefers the native OS share sheet), the print button, Schema.org
  structured data, EXIF info button, lazy-loading of trigger images,
  keyboard navigation, and loop behavior.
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

On devices that support the [Web Share API](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share)
(mostly mobile), the same button opens the OS share sheet instead of
only copying to the clipboard — sharing straight to Messages, Mail,
Instagram, etc. Turn this off ("Prefer native share sheet" in Features)
if you'd rather it always just copy the link. If the visitor cancels the
share sheet, nothing happens (that's not treated as a failure); if the
share sheet fails for any other reason, it falls back to the clipboard
automatically so the button still does something.

## Print button

A dedicated print button opens a distraction-free view of just the
enlarged image, in a new tab, and triggers the browser's print dialog
once the image has actually loaded. Deliberately built as a separate
popup rather than `@media print` CSS overrides on the host page — this
plugin gets embedded in all kinds of page layouts, and injecting global
print stylesheet rules to hide "everything except the modal" risks
fighting whatever print styles the host theme already has in ways that
are hard to predict across different sites. If the popup is blocked, it
falls back to opening the image directly, which most browsers still let
you print from (right-click → Print, or Ctrl/Cmd+P).

## Schema.org structured data

Off by default, and deliberately so. When enabled (Features tab), the
plugin emits [Schema.org `ImageObject`](https://schema.org/ImageObject)
structured data as JSON-LD for every enlargeable image on the page,
which can help images surface better in Google Image search and other
rich results.

This is a genuinely valuable feature for a site owner who specifically
wants better image SEO and knows how to verify it — but for most sites
it's not something worth turning on by default: structured data sitting
in a page's `<head>` that nobody asked for and nobody checks is more
likely to go stale or silently wrong than to actually help. If you turn
it on, spot-check the result afterward with Google's
[Rich Results Test](https://search.google.com/test/rich-results) rather
than assuming it's correct — this plugin can generate the markup, it
can't verify Google is happy with it.

It only populates fields this plugin has reliable data for: the image
URL, its caption (if set), and a thumbnail URL (when it differs from the
full-size image). It does **not** attempt to guess a photographer or
copyright field out of the per-image watermark text — that's free-form
text with no guaranteed format ("Photo by Jane Doe," "© 2026 J. Doe,"
anything else), and parsing a name out of it would be an unreliable
inference presented as structured fact, which is worse than leaving the
field out entirely.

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

**Supported keys** (a curated set, not every global setting). Values outside
a setting's own range, or of the wrong kind, are ignored:

- On/off (`1`/`0`, `true`/`false`, `yes`/`no`, `on`/`off`): `watermark_enabled`,
  `enable_download`, `download_watermarked`, `enable_slideshow`, `enable_exif`,
  `enable_zoom`, `enable_fullscreen`, `enable_rotate`, `enable_share_link`,
  `enable_native_share`, `enable_print`, `enable_filmstrip`, `enable_swipe`,
  `enable_keyboard_nav`, `loop_gallery`, `close_on_backdrop`.
- Text and choices: `watermark_text`, `watermark_position`
  (`top-left`, `top-right`, `bottom-left`, `bottom-right`, `center`),
  `gallery_transition` (`step`, `fade`, `slide`).
- Colors (hex): `accent_color`, `spinner_color`.
- Numbers: `backdrop_opacity` (0-1), `backdrop_blur` (0-40),
  `animation_speed` (0-1000), `gallery_transition_speed` (0-1000),
  `slideshow_interval` (1000-30000), `max_zoom` (1.5-10),
  `watermark_opacity` (0.05-1), `watermark_size` (5-80), `watermark_margin` (0-200).

Unrecognized keys are silently ignored rather than erroring, so a typo
just has no effect instead of breaking the page.

**Category matching is best-effort and currently only recognizes core
Joomla content (com_content)** article and category pages (an article
page matches on the article's own category) — category ID
isn't a concept every component shares, so third-party components with
their own category systems won't match a `category:` rule. Menu-item
matching works for any page reached through a Joomla menu item,
regardless of which component renders it.

## Browsing images from the editor button

If you're also using the companion `plg_editors-xtd_chaosloupe` (editor
button) plugin, this plugin exposes a small JSON endpoint that lets that
button's "Browse…" affordance list image files under your site's
`images/` folder, instead of only typing a path by hand.

Reachable at `administrator/index.php?option=com_ajax&plugin=chaosloupeBrowse&format=json&path=...`,
built on Joomla's core `com_ajax` bridge rather than the Web Services API
— the latter needs a separately-generated API token and doesn't ride the
admin's existing session, which made it a worse fit for something meant
to work out of the box. `com_ajax` does ride the normal admin session,
no extra setup required.

**Fix history worth knowing about**: the first shipped version of this
endpoint always returned `{"success":true,"data":[]}` — empty, no
matter what was actually in the folder. Root cause: this plugin uses
Joomla's modern `SubscriberInterface`/event-object system throughout,
and under that system a plain `return $value;` from an event listener
is a legacy backward-compatibility shim that Joomla's own docs say may
disappear in Joomla 6 — it wasn't reliably capturing the method's
return value at all. Confirmed by checking the endpoint's raw JSON
response directly on a live install, not assumed from reading the code.
Fixed by setting the result on the event object instead
(`$event->addResult()`), matching Joomla's own official `com_ajax`
plugin example precisely, including its defensive check for whether the
dispatched event actually supports that method. If you're building your
own `onAjax*` handler on a modern-style plugin, this is the thing to get
right up front — it produces no error, no warning, just a quietly empty
response that's easy to misdiagnose as a folder/permission problem
instead of a result-passing one.

Worth knowing what's actually enforced here, since this endpoint is
reachable by anyone who can construct the URL, not just by clicking the
button:

- **Permission-gated**: requires the logged-in user to have `core.edit`
  on `com_content` — any Author/Editor-level user, not just Super
  Users. If you want it tighter for your site, that's a one-line change
  in `onAjaxChaosloupeBrowse()`.
- **Path-traversal defended, and actually tested against real attack
  vectors** during development — not just written and assumed correct.
  Resolves every request to a real, canonical filesystem path and
  confirms it's still inside the images root before touching it, which
  also correctly blocks symlinks that point outside that root (verified
  directly, not just reasoned about). One real bug was found and fixed
  during that testing: an early version used a bare string-prefix check
  for the containment boundary, which incorrectly allowed a sibling
  directory that merely shared a name prefix (`../images-secret`
  resolves to a path that literally starts with the same characters as
  `.../images`, even though it's a completely different folder). Fixed
  by requiring an exact match or a match followed by a path separator,
  not a bare prefix.
- **Capped at 200 files per folder**, to keep the picker responsive on a
  large image library rather than trying to render everything at once.
- **Only lists formats your site's own Media Manager settings already
  allow** — see the SVG section below.
- File and folder names are rendered in the picker via `textContent`/DOM
  APIs, not raw HTML interpolation, even though they're already
  constrained to real filesystem entries — cheap extra safety that
  doesn't rely on that constraint being the only thing standing between
  a crafted filename and the page.

If the endpoint is ever unreachable — plugin disabled, permission
denied, network hiccup — the editor button's Browse feature fails
gracefully and manual URL entry keeps working exactly as it always has.

## SVG support

SVG works fine as a regular content image throughout the viewer —
zooming, panning, the filmstrip, downloading — since it's just rendered
via `<img src>` like any other format, which browsers treat as a
sandboxed static image regardless of what the file contains.

Two places specifically special-case SVG rather than just hoping it
behaves like a raster image:

- **Watermarked downloads skip SVG content images entirely**, falling
  back to a clean download instead, regardless of the watermark/download
  settings. Compositing a watermark means drawing onto a `<canvas>`,
  which has real sizing-correctness risk for SVG sources (intrinsic
  dimensions aren't guaranteed the way they are for raster formats — the
  same issue documented for SVG watermark *logos* below). Even if that
  went perfectly, canvas export is always raster, which would throw away
  the entire point of the file being a vector image. Not worth the risk
  either way.
- **The print feature's popup-blocked fallback skips SVG sources.**
  Normally, if a print popup is blocked, this plugin falls back to
  opening the image directly in a new tab. For everything except SVG,
  that's inert — the browser just displays it. But navigating *directly*
  to an SVG file (as opposed to referencing it via `<img>`, which is
  what the primary print path always does) makes the browser treat it as
  the top-level document, and SVG files can contain embedded
  `<script>` tags that *do* execute in that context. Given this plugin
  may end up used on sites where not every image was vetted by someone
  careful, that's a real gap worth closing rather than a theoretical
  one — so for SVG specifically, this fallback shows a message asking to
  allow popups instead of opening the file directly.
- **Whether SVG appears in the editor button's Browse picker at all
  mirrors your site's own Media Manager settings** (Content → Media →
  Options → "Legal Image Extensions"), rather than this plugin deciding
  independently. If you've already opted into SVG uploads site-wide,
  the picker offers SVG too, consistent with a decision you've already
  made. If you haven't, it doesn't — regardless of what this plugin's
  own author thinks about the risk. That setting is also intersected
  with a hardcoded safe list on this plugin's side, so a site
  configuration containing something unexpected in that field can't
  expand what the picker will ever serve beyond formats actually
  accounted for.

The watermark *image* fields (both the global one in the Watermark tab
and the per-image `data-enlarge-watermark-image` override) remain
JPG/PNG only, unaffected by any of the above — that's a separate
restriction, for a different reason (the same canvas-compositing
concern, applied to the watermark logo itself rather than the content
image), not something this SVG support changes.

## Notes and known limitations

- **Download format (1.4.2).** Watermarked downloads, and any download
  whose source is WebP or AVIF (e.g. Shrinkray copies), are drawn on a
  canvas and saved as **JPEG** (quality 0.92), which is several times
  smaller than PNG for photos and opens anywhere. If the image has any
  transparent pixels it's saved as **PNG** instead, so logos and cut-outs
  keep their transparency. Clean downloads of JPG/PNG/GIF sources are
  still the original file, untouched.
- **The full viewer only initializes on pages that actually have an
  enlargeable image.** Most pages on a typical site won't have one, and
  building the modal DOM/listeners for nothing on every single page load
  was pure waste. This does *not* break support for images added later
  via AJAX/JS-rendered content: on a page with zero matches at load time,
  a lightweight observer watches for one to appear and boots the real
  viewer the moment it does, rather than skipping initialization forever.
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
  exception: it pulls its sample photos from picsum.photos (a
  placeholder-image service) and its fonts (Caveat, Atkinson Hyperlegible,
  Space Mono, all SIL Open Font License) from Google Fonts, so it needs
  internet access to display as designed. Nothing is loaded from outside
  your site unless you open the Demo tab.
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
