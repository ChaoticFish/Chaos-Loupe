# Chaos Loupe — Insert Image (Editor Button)

A Joomla 6.x editors-xtd plugin. Adds a "Chaos Loupe" button below the
article editor that inserts an `<img>` tag already tagged with the
`data-enlarge*` attributes the [Chaos Loupe system plugin](../plg_system_chaosloupe)
looks for — filled in through a small form instead of hand-writing HTML.

This is a **separate, companion plugin** to `plg_system_chaosloupe`, not
a feature bolted onto it — Joomla editor buttons are their own plugin
group (`editors-xtd`) and install/enable independently.

## How confident is this build?

Worth being upfront about, since this is exactly the area flagged
earlier in development as the least certain part of the whole project:

- **Fixed bug, found via real-world testing**: the first shipped version
  registered the JS action with `registerScript()` alone — mirroring
  Joomla's own official docs example verbatim. That turned out to be
  incomplete: `registerScript()` only adds an asset to Joomla's known-
  assets registry, it doesn't attach a `<script>` tag to the page by
  itself. Result: the file never loaded, and clicking the button threw
  `Uncaught Error: Handler for "chaosloupe-insert" action not found` in
  the console. Fixed by switching to `registerAndUseScript()`, confirmed
  against several independent copies of Joomla's Web Asset Manager
  documentation after the actual error message pointed at the cause —
  not fixed speculatively. Worth knowing that the official docs example,
  followed exactly, produces a button that doesn't work.
- **Second fix, round 2**: after the first fix, the script *still*
  didn't load — Network tab confirmed `insert-image.css` requested
  fine while `insert-image.js` never appeared at all. Cause: the
  script's asset URI omitted the `media/` prefix
  (`'plg_editors_xtd_chaosloupe/js/insert-image.js'`), copied verbatim
  from Joomla's docs example. That short form appears to only resolve
  for extensions shipping their own `joomla.asset.json` manifest
  declaring it as a known alias — which neither Joomla's example nor
  this plugin does. Fixed by using the same explicit `media/`-prefixed
  path already proven to work for the paired stylesheet and throughout
  the system plugin. Two real bugs found in the same handful of lines,
  both traceable directly to following Joomla's own official example
  literally — worth knowing if you're writing an editors-xtd plugin
  yourself from that doc.
- **The PHP side otherwise (event name, `Button` class) is based
  directly on Joomla's official 6.1 developer documentation**, fetched
  and verified while building this rather than recalled from memory.
  Good confidence here.
- **The one still-unverified piece**: whether the third argument to `new
  Button(...)` (used to pass the system plugin's configured attribute
  names through to the JS side) is actually delivered to *custom*
  registered actions the same way Joomla's docs show it working for the
  built-in `insert` action. I couldn't test this against a live Joomla
  install. The JS defends against this being wrong with hardcoded
  fallback defaults matching the system plugin's own defaults — so
  **the button will insert working markup either way** — but if you
  customize the system plugin's attribute names and this button doesn't
  pick them up, that's the next thing to check.
- Everything else (the modal form, markup building, escaping) is plain
  vanilla JS/CSS with no Joomla-specific uncertainty.

Please test on a staging site before production use, same as with any
new extension — but especially this one.

## Installing

1. Zip this folder's contents and install via **System → Manage →
   Install**, same as any Joomla extension.
2. Enable it under **System → Manage → Plugins** — search for "Chaos
   Loupe - Insert Image."
3. Open any article (or other field using a Joomla editor with xtd
   button support) — the "Chaos Loupe" button appears below the editor
   toolbar.

## Using it

Click the button, fill in:

- **Image URL** (required) — the thumbnail/display image. Has a
  **Browse…** button — see below.
- **Caption** (optional) — also used as the inserted `<img>`'s `alt`
  text.
- **Gallery group** (optional) — set the same value across several
  inserted images to make them navigable together in the viewer.
- **High-res / zoom source URL** (optional) — a larger version shown
  when the image is opened, if different from the display image. Also
  has a Browse button.
- **Advanced: responsive images & watermark** (optional, collapsed by
  default):
  - **Responsive srcset** and **Responsive sizes**, matching the system
    plugin's `data-enlarge-srcset`/`data-enlarge-sizes` support. Use
    these if you want the enlarged view to pick from multiple image
    sizes based on viewport width instead of loading one fixed file —
    see the system plugin's README for the full explanation of the
    syntax.
  - **Watermark text** — per-image watermark override, e.g. photo
    credit. Independent of the system plugin's global watermark
    setting.
  - **Watermark image** (JPG/PNG only, with a Browse button) — same
    idea, but a logo/image instead of text. If both are filled in, the
    image wins — see the system plugin's README for the full precedence
    explanation. An invalid file type here is caught immediately with an
    inline error rather than silently failing later when the image is
    viewed.

Click Insert. The resulting markup looks like:

```html
<img src="https://example.com/photo.jpg"
     data-enlarge="true"
     data-enlarge-caption="Sunset over the harbour"
     data-enlarge-group="vacation-2026"
     data-enlarge-src="https://example.com/photo-full.jpg"
     alt="Sunset over the harbour">
```

Or, with the advanced fields filled in too:

```html
<img src="thumb.jpg"
     data-enlarge="true"
     data-enlarge-srcset="med.jpg 800w, large.jpg 1600w, xl.jpg 2400w"
     data-enlarge-sizes="90vw"
     data-enlarge-watermark-image="images/logos/jane-doe.png"
     data-enlarge-watermark="Photo by Jane Doe"
     alt="">
```

All eight attribute names (srcset/sizes pair, both watermark overrides
included) are read from the Chaos Loupe system plugin's actual
configured values if it's installed, so this stays correct even if
you've renamed them away from the defaults — see
`getSharedAttributeConfig()` in `src/Extension/ChaosLoupe.php`.

## Browsing images (v1.3.0, empty-response bug fixed in v1.3.2, missing images/ prefix fixed in v1.4.1)

The **Browse…** button next to Image URL, High-res, and Watermark image
opens a picker that lists files and folders under your site's `images/`
directory, fetched from the system plugin's `onAjaxChaosloupeBrowse`
endpoint (see that plugin's README for the full endpoint design,
including the security work that went into it — path-traversal defense,
permission gating, a real bug that was found and fixed during testing,
not just written and assumed correct — and a second real bug: the
endpoint's first shipped version always returned an empty result
regardless of what was actually in the folder, root-caused to a
Joomla event-system return-value mismatch rather than anything about
folder scanning; see that plugin's README for the fix).

This plugin's own JS is deliberately defensive about one more thing on
top of that fix: `com_ajax`'s `addResult()` mechanism is designed to
collect answers from potentially multiple plugins responding to the
same event, so it's not fully confirmed whether a single plugin's
result comes back as the object directly or as a one-element array
wrapping it. Rather than assume one, the fetch handling here accepts
either shape.

Click a folder to navigate into it, click a file to select it — the
picker fills whichever field you clicked Browse from and returns you to
the form. This entirely depends on the system plugin (`plg_system_chaosloupe`)
being installed and enabled; if it isn't, or the request fails for any
reason (permission denied, network issue, whatever), the Browse button's
panel shows a plain error and manual URL entry keeps working exactly as
it did before this feature existed — nothing about the core insert flow
depends on this succeeding.

**Remembers where you were, per field, for the rest of the page load
(v1.4.0):** browsing Image URL to `images/feline/tati/`, inserting an
image, then clicking Browse on Image URL again for the next photo
resumes in that same folder instead of starting back at the root every
time. This is tracked *per field*, not as one shared "last folder" —
Watermark image very plausibly lives in a completely different folder
than content photos (e.g. `images/logos/` vs. `images/feline/`), so
browsing for one doesn't reset where you were for the other. This is
in-memory only, scoped to the current page load — reloading the editor
or navigating to a different article starts fresh, deliberately, rather
than carrying state from what might be an unrelated editing session.

**Gallery group is remembered the same way** — insert several images
into the same gallery and the field stays pre-filled (still editable,
never locked) so you're not re-typing the same group name each time.
Inserting a single standalone image with the group field left empty
doesn't erase the memory for the next one; only typing an actual
different value overwrites what's remembered.

**Fixed in v1.4.1**: a selected file's path was being inserted without
the `images/` prefix (e.g. `feline/tati/photo.jpg` instead of
`images/feline/tati/photo.jpg`), breaking the resulting markup. Root
cause: the PHP endpoint's `path` field is deliberately relative to the
images folder itself, not the site root, because that same field is
also used for server-side folder navigation, where it needs to stay
relative to `images/` for the path-resolution logic to work correctly.
Selecting a *file*, though, is a different action from navigating with
a *folder* path — the value becomes something inserted into HTML at
that point, and needed the prefix the site's markup convention actually
expects. Fixed in the one place that distinction actually matters: the
file-selection handler, not the navigation handler.

Which file formats appear in the picker (specifically, whether SVG shows
up) mirrors your site's own Media Manager settings rather than this
plugin deciding independently — see the system plugin's README for the
full reasoning.

## Robustness fixes (v1.2.0)

A pass specifically aimed at hardening the modal, prompted by a direct
code review rather than a reported bug:

- **Focus trap.** Tab/Shift+Tab now cycle within the modal's own fields
  and buttons instead of leaking out to the editor page behind it — the
  same accessibility fix already applied to the main viewer's modal,
  which this one had missed.
- **Failed insertion is no longer silent.** `editor.replaceSelection()`
  runs *after* the modal has already closed (it resolves a promise on
  "Insert"; the actual editor insertion happens in the continuation
  afterward). If that call throws — a stale editor context, focus having
  changed during the async gap — the previous version gave no feedback
  at all: the modal just closed and nothing happened. Now it's wrapped
  in a try/catch, and on failure the generated `<img>` markup is copied
  to your clipboard automatically (with a toast telling you so), so you
  can paste it straight into the source view rather than re-filling the
  whole form. Particularly fitting for a CodeMirror/raw-HTML workflow,
  where the markup is exactly what you'd want to paste anyway.
- **Image URL validation.** Previously only checked for "not empty." Now
  also rejects `javascript:`, `vbscript:`, and `data:text/html` values
  with a clear inline error rather than inserting them — browsers
  largely block script-bearing schemes in `<img src>` anyway, but there
  was no reason to rely on that alone rather than catching it before
  insertion.
- **Placeholder examples now match real Joomla usage.** The Image URL
  and High-res fields previously suggested `https://example.com/...`,
  which actively pointed toward absolute URLs when the actual, working
  convention for this site (and for Joomla content generally) is
  relative paths like `images/articles/photo--500.jpg`. Updated to
  match.

## Known scope limits (v1)

- **Inserts a new image; doesn't tag an existing one.** If you've
  already inserted a photo through the editor's native Image button and
  want to add Chaos Loupe attributes to it, the simplest path today is
  to remove it and re-insert through this button instead. Reading and
  augmenting the current editor selection would need a documented way to
  pull selection HTML out of the editor, which wasn't confirmed while
  building this, so it isn't relied on.
- **File browsing exists now, but isn't Joomla's native Media Manager
  widget.** That native widget turned out to be the wrong integration
  point — it uses an older, iframe+callback architecture
  (`window.parent.Joomla.editors.instances[editor].replaceSelection(...)`)
  that doesn't fit this plugin's `editor-api`/`registerAction()`
  foundation, and its callback wiring is built for the `type="media"`
  form-field scenario specifically, with no confirmed way to hook an
  arbitrary caller into it. Instead, the Browse feature (see above) is
  built on the system plugin's own `com_ajax` endpoint and a picker UI
  we control — see that plugin's README for the design and the security
  work behind it.

## File structure

```
plg_editors-xtd_chaosloupe/
├─ chaosloupe.xml              Manifest
├─ services/provider.php       DI service provider
├─ src/Extension/ChaosLoupe.php  Registers the button (onEditorButtonsSetup)
├─ media/js/insert-image.js    Modal + markup insertion (custom JS action)
├─ media/css/insert-image.css  Modal styling
└─ language/en-GB/*.ini        Admin + button label strings
```
