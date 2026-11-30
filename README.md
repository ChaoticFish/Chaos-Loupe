# Chaos Loupe (package)

Click-to-enlarge image viewer for Joomla 5 and 6 (PHP 8.2+), with an editor button that inserts pre-tagged images.

The package installs:

- **Chaos Loupe** system plugin (`plg_system_chaosloupe`)
- **Chaos Loupe** editor button (`plg_editors-xtd_chaosloupe`)

Pairs well with ShrinkRay (resized WebP/AVIF copies).

## Installing

Install `pkg_chaosloupe-<version>.zip` from System → Install → Extensions.

- **New site:** both plugins are enabled on first install.
- **Site that already has the separate plugins (system 1.4.2, button 1.4.1):** installing the package upgrades them in place. Settings and each plugin's enabled or disabled state are kept, and nothing is re-enabled.
- Updates after that come through System → Update → Extensions (the package carries the update server).

Uninstall: the child plugins can't be removed on their own (`blockChildUninstall`); uninstall the package.

## Building

```
python3 build.py [--no-minify] [--no-release]
```

Checks the version in every manifest, asset file and source header, the README changelog entry and CSS property order (the system plugin's CSS must be sorted; the CSS embedded in the button's JS is checked the same way), writes `.min.css` and `.min.js` for the system plugin (`pip install rjsmin rcssmin`), then writes `dist/pkg_chaosloupe-<version>.zip` and the source zip. If the `cfd-updates` folder is found (`$CFD_UPDATES`, else `../cfd-updates`) it also writes the update-server XML with `cfd_update.release()`.

## Changelog

### 1.8.4 (viewer click-outside fix, new demo)

- Fixed: clicking the empty area around the enlarged image now closes the viewer. The stage and figure wrappers were swallowing the click, so only the far edges worked. The press must also start outside the image, so dragging a pan that ends outside no longer closes it.
- New bundled demo (Demo tab) matching the Chaotic Fish Design site, with a live "Tune the loupe" panel and a Back to top button. It loads its fonts from Google Fonts; the old self-hosted font files are removed from the package.

### 1.8.3 (wider Media Manager dialog)

- The Media Manager dialog opens up to 1280px wide and 760px tall (it was 900x640). Joomla's own media field sets no size, so its iframe defaults to 1024px wide and 720px tall. On narrow screens the dialog still shrinks to fit.

### 1.8.2 (Media Manager fix)

- **Browse showed the whole admin (sidebar and menus) inside the Media Manager dialog.** The URL handed to the dialog had `&` HTML-escaped to `&amp;`, so `tmpl=component` was lost. The URL is now built without escaping, and the script also decodes any `&amp;` it receives.

### 1.8.1 (popup dark mode)

- The popup now has its own light and dark colors. In Joomla's dark mode (or when the OS is dark and Joomla is on auto) the dialog, sections, hints, labels, inputs, checkboxes and buttons all follow it. Before, the dialog background and text fell back to light values while the inputs went dark.

### 1.8.0 (extras for the editor button)

- **Alt-text nudge:** the popup shows a note when an image has neither alt text nor a caption. Insert is still allowed.
- **Caption from the file:** picking a JPEG from `images/` prefills an empty caption with its embedded title (IPTC object name, else IPTC caption). Never overwrites a caption you typed or cleared. New `onAjaxChaosloupeMeta` com_ajax endpoint in the system plugin (same permission and path checks as Browse); needs the system plugin enabled.
- **Copy tag button** in the preview (single tag or the whole gallery).
- **Shrinkray hint:** when `plg_system_shrinkray` is enabled, the High-resolution and Srcset fields say Shrinkray fills them at render time. Nothing is written into articles, so Shrinkray's own copies stay in charge.
- New button plugin settings (all on by default): *Warn when alt text is missing*, *Show Copy tag button*, *Prefill caption from the file*.

### 1.7.0 (Stage 3: editor popup restyle)

Editor button popup, rebuilt on the shared CFD editor popup style:

- Native `<dialog>` popup with header, scrolling body, live tag preview and a pinned footer (Reset / Cancel / Insert). Dark mode and phone widths follow Joomla's theme.
- Sections: Image, Zoom image, Watermark, Gallery and size, each with a changed marker and count badge.
- **Browse** opens the Joomla Media Manager first (administrator, `core.manage` on `com_media`, image extensions configured), with the existing picker as fallback via **Simple picker**. The picker keeps the last folder per field and supports **Pick several…**.
- **Gallery builder:** tick *Build a gallery*, add images to a list (↑ ↓ Edit ×), one shared group name; inserts each image in its own paragraph.
- New fields: **Alt text** (falls back to the caption, except in figure mode), **Wrap in figure with figcaption** (unchecked by default), **Add width/height and loading="lazy"** (ticked by default; natural size read from the image).
- **Watermark for this image:** Site default / Custom text / Custom image / None. *None* writes `data-enlarge-watermark="none"`, which the viewer now honours.
- Values are escaped; `javascript:` and similar URLs are rejected; watermark images must be JPG/PNG.
- `media/css/insert-image.css` is gone (CSS is injected by the script); the installer removes the old file.
- Viewer: `data-enlarge-watermark="none"` turns the watermark off for that image and wins over a watermark image attribute. Bundled demo resynced.

### 1.6.0 (Stage 2: fixes)

Fixes:

- **Category overrides now match on article pages.** A `category:` rule used to look only for `catid` in the URL, which SEF article URLs don't have. Category views now use the category's `id`; article views look up the article's category once, and only when a `category:` rule is reached.
- **Watermark image path:** the `#joomlaImage://…` part Joomla's media field adds is stripped, so the URL handed to the viewer is the plain file path.
- **Bundled demo** (the plugin's Demo tab) now carries the current viewer JS and CSS. It still had the 1.4.1 download code (no WebP/AVIF re-encode, always PNG).
- **Editor button** reads the system plugin's attribute names from the database, so custom names still apply when the system plugin is switched off.
- **Override values are validated.** Numbers must be in the same range as the matching setting, colors must be hex, on/off keys accept 1/0, true/false, yes/no, on/off; anything else is ignored.

New:

- Swipe down closes the viewer (touch and pen only, not a mouse drag, and only when not zoomed in; follows the *Enable swipe navigation* setting).
- More override keys: `download_watermarked`, `enable_zoom`, `enable_fullscreen`, `enable_rotate`, `enable_share_link`, `enable_native_share`, `enable_print`, `enable_filmstrip`, `enable_swipe`, `enable_keyboard_nav`, `loop_gallery`, `close_on_backdrop`, `animation_speed`, `gallery_transition_speed`, `slideshow_interval`, `max_zoom`, `watermark_opacity`, `watermark_size`, `watermark_margin`, `spinner_color`.

Housekeeping:

- System plugin CSS properties sorted alphabetically; `chaosloupe.min.css` and `chaosloupe.min.js` added (Joomla serves them when debug is off).
- Removed the long FIX HISTORY comments and a stale duplicate comment block in the viewer JS; READMEs say Joomla 5/6.
- The button's third `Button` argument is verified against the Joomla 5.4 and 6.3 source (see the button README).
- `build.py` now requires sorted CSS for the system plugin and minifies by default.

### 1.5.0 (Stage 1: package)

- New: `pkg_chaosloupe` package (packagename `chaosloupe`) with the system plugin and the editor button as children, and the CFD update server (`updateservers` collection tag on the package only).
- `script.php`: refuses PHP below 8.2 and Joomla below 5. Upgrading over the separate 1.4.x plugins keeps their settings and enabled state; only plugins that were not on the site yet are enabled.
- `build.py`: version, header, changelog and CSS-order checks; child, package and source zips; calls `cfd_update.release()` when `cfd-updates` is present.
- Both plugins move to 1.5.0 (system from 1.4.2, button from 1.4.1). No code or behavior changes; only version numbers, `@version` headers and `creationDate`.

### Earlier

See the plugin READMEs: `plg_system_chaosloupe/README.md` (to 1.4.2) and `plg_editors-xtd_chaosloupe/README.md` (to 1.4.1).
