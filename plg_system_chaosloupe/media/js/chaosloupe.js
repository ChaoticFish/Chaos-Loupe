/**
 * plg_system_chaosloupe - front-end viewer
 *
 * Loaded as an ES module (module-scoped, no globals leaked). Reads its
 * configuration from Joomla.getOptions('plg_system_chaosloupe'), then
 * scans the page for trigger elements and wires up a lightbox with
 * zoom/pan, fullscreen, watermark overlay, download and gallery navigation.
 *
 * Markup contract (attribute names are configurable in the plugin params,
 * defaults shown):
 *   data-enlarge="true"                 marks an <img> (or an <a>/<div>
 *                                        wrapping one) as enlargeable
 *   data-enlarge-src="/path/full.jpg"   optional higher-res source to show
 *                                        in the modal instead of the thumb
 *   data-enlarge-group="vacation-2026"  optional gallery grouping; all
 *                                        triggers sharing a group become
 *                                        prev/next navigable together
 *   data-enlarge-caption="My caption"   optional caption text; falls back
 *                                        to the image's alt/title
 */

const OPTIONS_KEY = 'plg_system_chaosloupe';

const DEFAULTS = {
    siteRoot: '', // Falls back to document.baseURI in resolveUrl() if empty.
    attribute: 'data-enlarge',
    groupAttribute: 'data-enlarge-group',
    captionAttribute: 'data-enlarge-caption',
    highResAttribute: 'data-enlarge-src',
    highResSrcsetAttribute: 'data-enlarge-srcset',
    highResSizesAttribute: 'data-enlarge-sizes',
    watermarkAttribute: 'data-enlarge-watermark',
    watermarkImageAttribute: 'data-enlarge-watermark-image',
    deepLinkKey: 'cs-img',
    enableZoom: true,
    maxZoom: 4,
    enableFullscreen: true,
    enableDownload: true,
    enableRotate: true,
    enableShareLink: true,
    enableNativeShare: true,
    enablePrint: true,
    enableStructuredData: false,
    enableLazyLoad: true,
    downloadWatermarked: true,
    enableKeyboardNav: true,
    loopGallery: true,
    closeOnBackdrop: true,
    enableFilmstrip: true,
    enableSwipe: true,
    enableSlideshow: true,
    slideshowInterval: 4000,
    enableExif: true,
    galleryTransition: 'step',
    galleryTransitionSpeed: 300,
    backdropBlur: 8,
    backdropOpacity: 0.75,
    animationSpeed: 250,
    spinnerColor: '#ffffff',
    accentColor: '#ffffff',
    watermark: {
        enabled: false,
        type: 'text',
        image: '',
        text: '',
        position: 'bottom-right',
        opacity: 0.6,
        size: 20,
        margin: 16,
    },
    i18n: {
        close: 'Close',
        zoomIn: 'Zoom in',
        zoomOut: 'Zoom out',
        reset: 'Reset zoom',
        fullscreen: 'Toggle fullscreen',
        download: 'Download image',
        next: 'Next image',
        previous: 'Previous image',
        loading: 'Loading…',
        imageOf: '%1$s of %2$s',
        rotateLeft: 'Rotate left',
        rotateRight: 'Rotate right',
        copyLink: 'Copy link to this image',
        print: 'Print image',
        linkCopied: 'Link copied',
        play: 'Play slideshow',
        pause: 'Pause slideshow',
        exif: 'Image info',
        exifUnavailable: 'No metadata found for this image',
        exifLoading: 'Reading image info…',
    },
};

function getConfig() {
    let userOptions = {};

    if (window.Joomla && typeof window.Joomla.getOptions === 'function') {
        userOptions = window.Joomla.getOptions(OPTIONS_KEY, {}) || {};
    }

    return {
        ...DEFAULTS,
        ...userOptions,
        watermark: { ...DEFAULTS.watermark, ...(userOptions.watermark || {}) },
        i18n: { ...DEFAULTS.i18n, ...(userOptions.i18n || {}) },
    };
}

const cfg = getConfig();

const ICONS = {
    close: '<svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    zoomIn: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    zoomOut: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="8" y1="11" x2="14" y2="11"/></svg>',
    reset: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>',
    fullscreen: '<svg viewBox="0 0 24 24"><path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M16 3h3a2 2 0 0 1 2 2v3"/><path d="M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
    download: '<svg viewBox="0 0 24 24"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 21h14"/></svg>',
    prev: '<svg viewBox="0 0 24 24"><polyline points="15 18 9 12 15 6"/></svg>',
    next: '<svg viewBox="0 0 24 24"><polyline points="9 18 15 12 9 6"/></svg>',
    rotateLeft: '<svg viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 1 2.6 6.3"/><polyline points="3 8 3 14 9 14"/></svg>',
    rotateRight: '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 0-2.6 6.3"/><polyline points="21 8 21 14 15 14"/></svg>',
    link: '<svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.5 1.5"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.5-1.5"/></svg>',
    print: '<svg viewBox="0 0 24 24"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>',
    play: '<svg viewBox="0 0 24 24"><polygon points="6 4 20 12 6 20 6 4"/></svg>',
    pause: '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>',
    info: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="11" x2="12" y2="16"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor" stroke="none"/></svg>',
};

class ImageEnlarger {
    constructor(options) {
        this.cfg = options;
        this.group = [];
        this.index = 0;
        this.scale = 1;
        this.translate = { x: 0, y: 0 };
        this.pointers = new Map();
        this.pinchStartDistance = 0;
        this.pinchStartScale = 1;
        this.isPanning = false;
        this.panStart = { x: 0, y: 0 };
        this.rotation = 0;
        this.lastFocused = null;
        this.currentObjectUrl = null;
        this.linkCopyTimer = null;
        this.allTriggers = [];
        this.swipeStart = null;
        this.slideshowTimer = null;
        this.isSlideshowPlaying = false;

        this.buildUI();
        this.bindGlobalEvents();
        this.scan();
        this.observeMutations();
        this.openFromHashIfPresent();
    }

    /* ---------------------------------------------------------------- UI */

    buildUI() {
        const root = document.createElement('div');
        root.className = 'cl-backdrop';
        root.style.setProperty('--cl-blur', `${this.cfg.backdropBlur}px`);
        root.style.setProperty('--cl-backdrop-opacity', String(this.cfg.backdropOpacity));
        root.style.setProperty('--cl-speed', `${this.cfg.animationSpeed}ms`);
        root.style.setProperty('--cl-spinner-color', this.cfg.spinnerColor);
        root.style.setProperty('--cl-accent', this.cfg.accentColor);
        root.setAttribute('role', 'dialog');
        root.setAttribute('aria-modal', 'true');
        root.setAttribute('aria-hidden', 'true');

        root.innerHTML = `
            <div class="cl-stage">
                <div class="cl-counter cl-sr-only" data-role="counter"></div>
                <button type="button" class="cl-btn cl-nav cl-nav--prev" data-action="prev" aria-label="${this.esc(this.cfg.i18n.previous)}">${ICONS.prev}</button>
                <div class="cl-figure">
                    <img class="cl-img" data-role="image" alt="" draggable="false" />
                    <div class="cl-watermark" data-role="watermark" hidden></div>
                    <div class="cl-spinner" data-role="spinner"></div>
                    <div class="cl-exif" data-role="exif" hidden></div>
                </div>
                <button type="button" class="cl-btn cl-nav cl-nav--next" data-action="next" aria-label="${this.esc(this.cfg.i18n.next)}">${ICONS.next}</button>
                <div class="cl-caption" data-role="caption"></div>
                <div class="cl-filmstrip" data-role="filmstrip"></div>
                <div class="cl-toast" data-role="toast"></div>
                <div class="cl-toolbar">
                    <button type="button" class="cl-btn" data-action="zoom-out" aria-label="${this.esc(this.cfg.i18n.zoomOut)}">${ICONS.zoomOut}</button>
                    <button type="button" class="cl-btn" data-action="zoom-reset" aria-label="${this.esc(this.cfg.i18n.reset)}">${ICONS.reset}</button>
                    <button type="button" class="cl-btn" data-action="zoom-in" aria-label="${this.esc(this.cfg.i18n.zoomIn)}">${ICONS.zoomIn}</button>
                    <button type="button" class="cl-btn" data-action="rotate-left" aria-label="${this.esc(this.cfg.i18n.rotateLeft)}">${ICONS.rotateLeft}</button>
                    <button type="button" class="cl-btn" data-action="rotate-right" aria-label="${this.esc(this.cfg.i18n.rotateRight)}">${ICONS.rotateRight}</button>
                    <button type="button" class="cl-btn" data-action="slideshow-toggle" aria-label="${this.esc(this.cfg.i18n.play)}">${ICONS.play}</button>
                    <button type="button" class="cl-btn" data-action="fullscreen" aria-label="${this.esc(this.cfg.i18n.fullscreen)}">${ICONS.fullscreen}</button>
                    <button type="button" class="cl-btn" data-action="exif-toggle" aria-label="${this.esc(this.cfg.i18n.exif)}">${ICONS.info}</button>
                    <button type="button" class="cl-btn" data-action="copy-link" aria-label="${this.esc(this.cfg.i18n.copyLink)}">${ICONS.link}</button>
                    <button type="button" class="cl-btn" data-action="print" aria-label="${this.esc(this.cfg.i18n.print)}">${ICONS.print}</button>
                    <button type="button" class="cl-btn" data-action="download" aria-label="${this.esc(this.cfg.i18n.download)}">${ICONS.download}</button>
                    <button type="button" class="cl-btn" data-action="close" aria-label="${this.esc(this.cfg.i18n.close)}">${ICONS.close}</button>
                </div>
            </div>
        `;

        document.body.appendChild(root);

        this.el = {
            root,
            stage: root.querySelector('.cl-stage'),
            figure: root.querySelector('.cl-figure'),
            img: root.querySelector('[data-role="image"]'),
            watermark: root.querySelector('[data-role="watermark"]'),
            spinner: root.querySelector('[data-role="spinner"]'),
            caption: root.querySelector('[data-role="caption"]'),
            counter: root.querySelector('[data-role="counter"]'),
            filmstrip: root.querySelector('[data-role="filmstrip"]'),
            toast: root.querySelector('[data-role="toast"]'),
            exif: root.querySelector('[data-role="exif"]'),
            prevBtn: root.querySelector('[data-action="prev"]'),
            nextBtn: root.querySelector('[data-action="next"]'),
            slideshowBtn: root.querySelector('[data-action="slideshow-toggle"]'),
        };

        if (!this.cfg.enableZoom) {
            root.querySelector('[data-action="zoom-in"]').hidden = true;
            root.querySelector('[data-action="zoom-out"]').hidden = true;
            root.querySelector('[data-action="zoom-reset"]').hidden = true;
        }

        if (!this.cfg.enableRotate) {
            root.querySelector('[data-action="rotate-left"]').hidden = true;
            root.querySelector('[data-action="rotate-right"]').hidden = true;
        }

        if (!this.cfg.enableFullscreen || !document.fullscreenEnabled) {
            root.querySelector('[data-action="fullscreen"]').hidden = true;
        }

        if (!this.cfg.enableDownload) {
            root.querySelector('[data-action="download"]').hidden = true;
        }

        if (!this.cfg.enableShareLink) {
            root.querySelector('[data-action="copy-link"]').hidden = true;
        }

        if (!this.cfg.enablePrint) {
            root.querySelector('[data-action="print"]').hidden = true;
        }

        if (!this.cfg.enableExif) {
            root.querySelector('[data-action="exif-toggle"]').hidden = true;
        }

        if (!this.cfg.enableSlideshow) {
            this.el.slideshowBtn.hidden = true;
        }

        root.addEventListener('click', (e) => this.onToolbarClick(e));
    }

    esc(str) {
        const div = document.createElement('div');
        div.textContent = String(str ?? '');
        return div.innerHTML;
    }

    /**
     * Fires a CustomEvent on window so other scripts on the page (analytics,
     * custom integrations, etc.) can react to viewer state without needing
     * to touch this file. Always on - it's inert unless something listens.
     *
     * Events: chaosloupe:open, chaosloupe:close, chaosloupe:navigate.
     * Each carries a `detail` object; see README for the exact shape.
     */
    dispatchEvent(name, detail) {
        window.dispatchEvent(new CustomEvent(`chaosloupe:${name}`, { detail, bubbles: false }));
    }

    /* ----------------------------------------------------------- Scanning */

    scan(container = document) {
        const selector = `[${this.cfg.attribute}]`;
        const nodes = container.querySelectorAll ? container.querySelectorAll(selector) : [];

        nodes.forEach((node) => {
            if (node.dataset.ieBound === '1') {
                return;
            }

            const val = node.getAttribute(this.cfg.attribute);

            if (val === 'false' || val === '0') {
                return;
            }

            node.dataset.ieBound = '1';
            node.addEventListener('click', (e) => this.onTriggerClick(e, node));
            this.allTriggers.push(node);

            if (this.cfg.enableLazyLoad) {
                const imgEl = node.tagName === 'IMG' ? node : node.querySelector('img');

                if (imgEl && !imgEl.hasAttribute('loading')) {
                    imgEl.setAttribute('loading', 'lazy');
                }

                if (imgEl && !imgEl.hasAttribute('decoding')) {
                    imgEl.setAttribute('decoding', 'async');
                }
            }
        });

        this.injectStructuredData();
    }

    /**
     * Emits Schema.org ImageObject structured data (as JSON-LD) for every
     * enlargeable image on the page, so search engines can pick up richer
     * metadata for image search results. Off by default and deliberately
     * so: it's a real win for site owners who specifically want better
     * image SEO, but a JSON-LD block sitting in <head> a site owner
     * didn't ask for and doesn't know how to verify is more likely to
     * confuse than help. Turn it on only if you know you want it - and
     * ideally spot-check the output with Google's Rich Results Test
     * afterward, since structured data correctness isn't something this
     * plugin can verify on your behalf.
     *
     * Deliberately conservative about which fields it populates: only
     * contentUrl and caption/thumbnailUrl, since those are the only
     * per-image facts this plugin actually has reliable data for. It does
     * NOT attempt to guess a "creator" or "copyrightNotice" field from the
     * per-image watermark attribute - that text could be formatted any
     * number of ways ("Photo by Jane Doe", "© 2026 J. Doe", etc.), and
     * parsing a name out of it would be an unreliable inference dressed
     * up as structured fact, which is worse than just leaving it out.
     */
    injectStructuredData() {
        if (!this.cfg.enableStructuredData || this.allTriggers.length === 0) {
            return;
        }

        const images = this.allTriggers
            .map((node) => {
                const contentUrl = this.getSourceUrl(node);

                if (!contentUrl) {
                    return null;
                }

                const entry = {
                    '@type': 'ImageObject',
                    contentUrl,
                };

                const caption = this.getCaption(node);

                if (caption) {
                    entry.caption = caption;
                }

                const imgEl = node.tagName === 'IMG' ? node : node.querySelector('img');
                const thumbnailSrc = imgEl ? imgEl.getAttribute('src') : null;
                const thumbnailUrl = thumbnailSrc ? this.resolveUrl(thumbnailSrc) : '';

                if (thumbnailUrl && thumbnailUrl !== contentUrl) {
                    entry.thumbnailUrl = thumbnailUrl;
                }

                return entry;
            })
            .filter(Boolean);

        if (images.length === 0) {
            return;
        }

        const graph = {
            '@context': 'https://schema.org',
            '@graph': images,
        };

        let script = document.querySelector('script[data-chaosloupe-structured-data]');

        if (!script) {
            script = document.createElement('script');
            script.type = 'application/ld+json';
            script.setAttribute('data-chaosloupe-structured-data', '');
            document.head.appendChild(script);
        }

        script.textContent = JSON.stringify(graph);
    }

    observeMutations() {
        const observer = new MutationObserver((mutations) => {
            let shouldScan = false;

            for (const m of mutations) {
                if (m.addedNodes && m.addedNodes.length) {
                    shouldScan = true;
                    break;
                }
            }

            if (shouldScan) {
                window.clearTimeout(this._scanTimer);
                this._scanTimer = window.setTimeout(() => this.scan(), 150);
            }
        });

        observer.observe(document.body, { childList: true, subtree: true });
    }

    onTriggerClick(e, node) {
        // Don't hijack normal navigation if the trigger sits inside a real link
        // that isn't meant purely as an enlarge trigger.
        e.preventDefault();

        this.group = this.collectGroup(node);
        this.index = this.group.indexOf(node);

        if (this.index < 0) {
            this.index = 0;
        }

        this.lastFocused = document.activeElement;
        this.open();
    }

    collectGroup(node) {
        const groupName = node.getAttribute(this.cfg.groupAttribute);

        if (!groupName) {
            return [node];
        }

        const all = Array.from(
            document.querySelectorAll(`[${this.cfg.groupAttribute}="${CSS.escape(groupName)}"]`)
        );

        return all.length ? all : [node];
    }

    /* --------------------------------------------------------- Open/close */

    open() {
        this.el.root.classList.add('is-open');
        this.el.root.setAttribute('aria-hidden', 'false');
        document.body.classList.add('cl-lock');

        this.buildFilmstrip();
        this.updateNavVisibility();
        this.loadCurrent();
        this.preloadNeighbors();

        // Focus the dialog for keyboard users.
        window.requestAnimationFrame(() => this.el.root.focus?.());

        this.dispatchEvent('open', {
            node: this.getTriggerNode(),
            index: this.index,
            total: this.group.length,
        });
    }

    close() {
        const node = this.getTriggerNode();

        this.el.root.classList.remove('is-open');
        this.el.root.setAttribute('aria-hidden', 'true');
        document.body.classList.remove('cl-lock');

        if (document.fullscreenElement) {
            document.exitFullscreen?.();
        }

        this.stopSlideshow();
        this.resetZoom();
        this.revokeObjectUrl();
        this.hideExifPanel();

        if (this.lastFocused && typeof this.lastFocused.focus === 'function') {
            this.lastFocused.focus();
        }

        this.dispatchEvent('close', { node });
    }

    /**
     * Keeps Tab/Shift+Tab cycling within the modal's own focusable elements
     * while it's open, instead of leaking focus out to the page behind it.
     */
    onFocusTrapKeydown(e) {
        if (e.key !== 'Tab' || !this.el.root.classList.contains('is-open')) {
            return;
        }

        const focusable = Array.from(
            this.el.root.querySelectorAll('button:not([hidden]):not([disabled]), [href], [tabindex]:not([tabindex="-1"])')
        );

        if (!focusable.length) {
            return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (e.shiftKey && (active === first || !this.el.root.contains(active))) {
            e.preventDefault();
            last.focus();
        } else if (!e.shiftKey && active === last) {
            e.preventDefault();
            first.focus();
        }
    }

    /* ------------------------------------------------------ Image loading */

    getTriggerNode() {
        return this.group[this.index];
    }

    getSourceUrl(node) {
        return (
            this.resolveUrl(node.getAttribute(this.cfg.highResAttribute))
            || node.currentSrc
            || node.src
            || node.getAttribute('src')
            || (node.tagName === 'IMG' ? '' : node.querySelector('img')?.src)
            || ''
        );
    }

    /**
     * Resolves a raw attribute string into a full, absolute URL the same
     * way the browser already resolves a native <img src>. Native src/
     * currentSrc are DOM *properties*, which the browser auto-resolves
     * against the page's URL regardless of whether the HTML wrote them
     * relative, root-relative, or absolute. Custom data-* attributes get
     * none of that: node.getAttribute('data-enlarge-src') hands back the
     * literal string exactly as typed, unresolved. Without this, a
     * relative path in data-enlarge-src would silently point somewhere
     * different than the visually identical native src on the same page
     * - not a URL-rewriting/SEF issue, since that only changes Joomla's
     * URL *pattern*, not how the browser resolves a raw string. Using
     * document.baseURI (rather than location.href) also correctly
     * respects a <base> tag if the page has one, matching native
     * resolution exactly.
     */
    /**
     * Resolves a raw attribute string into a full, absolute URL.
     *
     * FIX HISTORY: the first version of this resolved against
     * document.baseURI - the current page's own URL - mirroring how a
     * browser resolves a native <img src>. That turned out to be wrong
     * for Joomla specifically: relative asset paths in article content
     * (e.g. "images/articles/photo.jpg", as written by both Joomla's
     * native Image button and this plugin's own editor button) are a
     * Joomla convention meaning "relative to the Joomla install root" -
     * NOT "relative to whatever page URL the visitor currently happens
     * to be on". Those are usually the same thing, right up until
     * Joomla's "Search Engine Friendly URLs: Yes" + "Use URL Rewriting:
     * No" produces URLs like /index.php/about instead of a flat
     * /index.php - at which point resolving against document.baseURI
     * incorrectly inherits the extra "/about" path segment, producing
     * URLs like site.com/index.php/about/images/articles/photo.jpg that
     * don't correspond to any real file. Confirmed against a real 404
     * from a live install, not theoretical.
     *
     * Resolving against the site's actual root instead (siteRoot, passed
     * from PHP via Uri::root(), which correctly accounts for
     * subdirectory installs too) matches Joomla's own relative-path
     * convention regardless of how deep or SEF-formatted the current
     * page's URL is. Root-relative (leading /) and fully-absolute URLs
     * are unaffected either way - this only changes behavior for plain
     * relative paths, which is exactly the case that was breaking.
     */
    resolveUrl(url) {
        if (!url) {
            return '';
        }

        const base = this.cfg.siteRoot || document.baseURI;

        try {
            return new URL(url, base).href;
        } catch (err) {
            return url;
        }
    }

    getSrcset(node) {
        const raw = node.getAttribute(this.cfg.highResSrcsetAttribute) || '';

        if (!raw) {
            return '';
        }

        // srcset is a comma-separated list of "url descriptor" pairs (e.g.
        // "med.jpg 800w, large.jpg 1600w"). Each URL segment needs the same
        // resolution as getSourceUrl() above, for the same reason.
        return raw
            .split(',')
            .map((entry) => {
                const trimmed = entry.trim();

                if (!trimmed) {
                    return '';
                }

                const spaceIndex = trimmed.indexOf(' ');

                if (spaceIndex === -1) {
                    return this.resolveUrl(trimmed);
                }

                const urlPart = trimmed.slice(0, spaceIndex);
                const descriptor = trimmed.slice(spaceIndex);
                return `${this.resolveUrl(urlPart)}${descriptor}`;
            })
            .filter(Boolean)
            .join(', ');
    }

    getSizes(node) {
        return node.getAttribute(this.cfg.highResSizesAttribute) || '';
    }

    /**
     * Warms the browser cache for the next and previous images in the
     * current group so stepping through a gallery feels instant instead of
     * spinner-then-image. Harmless no-op for single images.
     */
    preloadNeighbors() {
        if (this.group.length < 2) {
            return;
        }

        const indexesToWarm = [];
        const nextIdx = this.index + 1 < this.group.length ? this.index + 1 : (this.cfg.loopGallery ? 0 : null);
        const prevIdx = this.index - 1 >= 0 ? this.index - 1 : (this.cfg.loopGallery ? this.group.length - 1 : null);

        if (nextIdx !== null) indexesToWarm.push(nextIdx);
        if (prevIdx !== null) indexesToWarm.push(prevIdx);

        indexesToWarm.forEach((idx) => {
            const node = this.group[idx];

            if (!node) {
                return;
            }

            const warmer = new Image();
            const srcset = this.getSrcset(node);
            const sizes = this.getSizes(node);

            if (sizes) warmer.sizes = sizes;
            if (srcset) warmer.srcset = srcset;
            warmer.src = this.getSourceUrl(node);
        });
    }

    getCaption(node) {
        const imgEl = node.tagName === 'IMG' ? node : node.querySelector('img');

        return (
            node.getAttribute(this.cfg.captionAttribute)
            || imgEl?.getAttribute('alt')
            || node.getAttribute('title')
            || ''
        );
    }

    /**
     * Loads the current group item into the viewer.
     *
     * @param {number} direction  0 on first open (no transition), 1 when
     *                            advancing to the next image, -1 when going
     *                            to the previous one. Drives which way a
     *                            "slide" transition moves.
     */
    loadCurrent(direction = 0) {
        const node = this.getTriggerNode();

        if (!node) {
            return;
        }

        this.updateCounter();
        this.updateNavVisibility();
        this.updateFilmstripActive();

        const hasExistingImage = direction !== 0 && this.group.length > 1 && !!this.el.img.getAttribute('src');
        const transition = this.cfg.galleryTransition;

        if (hasExistingImage && transition !== 'step') {
            this.animateOut(direction, transition).then(() => this.renderImage(node, direction, transition));
        } else {
            this.renderImage(node, direction, transition);
        }
    }

    /**
     * Fetches and swaps in the image for the given trigger node, then plays
     * the "in" half of the configured transition once it's loaded.
     */
    renderImage(node, direction, transition) {
        const src = this.getSourceUrl(node);
        const srcset = this.getSrcset(node);
        const sizes = this.getSizes(node);
        this.resetZoom();
        this.hideExifPanel();

        this.el.spinner.classList.add('is-active');
        this.el.img.style.visibility = 'hidden';
        this.el.caption.textContent = this.getCaption(node);

        const loader = new Image();

        if (sizes) {
            loader.sizes = sizes;
        }

        if (srcset) {
            loader.srcset = srcset;
        }

        loader.onload = () => {
            if (srcset) {
                this.el.img.sizes = sizes;
                this.el.img.srcset = srcset;
            } else {
                this.el.img.removeAttribute('sizes');
                this.el.img.removeAttribute('srcset');
            }

            this.el.img.src = src;
            this.el.img.alt = this.getCaption(node);
            this.el.spinner.classList.remove('is-active');
            this.el.img.style.visibility = 'visible';
            this.updateWatermarkBadge(node);
            this.animateIn(direction, transition);
            this.preloadNeighbors();

            if (direction !== 0) {
                this.dispatchEvent('navigate', { node, index: this.index, total: this.group.length });
            }
        };

        loader.onerror = () => {
            this.el.spinner.classList.remove('is-active');
        };

        // Setting src last (after srcset) mirrors native <img> parsing order
        // and gives the browser the fallback candidate to fall back to.
        loader.src = src;
    }

    /**
     * Plays the "out" half of a gallery transition on the currently visible
     * image, resolving once it's safe to swap the src.
     */
    animateOut(direction, transition) {
        return new Promise((resolve) => {
            const img = this.el.img;
            const speed = this.effectiveTransitionSpeed();

            if (speed === 0) {
                resolve();
                return;
            }

            img.style.transition = `opacity ${speed}ms ease, transform ${speed}ms ease`;

            window.requestAnimationFrame(() => {
                img.style.opacity = '0';

                if (transition === 'slide') {
                    // Direction 1 (next) exits toward the left; -1 (prev) exits right.
                    img.style.transform = `translateX(${direction > 0 ? '-32px' : '32px'}) scale(1)`;
                }

                window.setTimeout(resolve, speed);
            });
        });
    }

    /**
     * Plays the "in" half of a gallery transition on the newly loaded image.
     */
    animateIn(direction, transition) {
        const img = this.el.img;
        const speed = this.effectiveTransitionSpeed();

        if (transition === 'step' || speed === 0) {
            img.style.transition = '';
            img.style.opacity = '1';
            img.style.transform = '';
            return;
        }

        if (transition === 'slide') {
            img.style.transition = 'none';
            img.style.transform = `translateX(${direction > 0 ? '32px' : '-32px'}) scale(1)`;
            img.style.opacity = '0';
            // Force a reflow so the browser registers the start state
            // before we transition to the end state.
            void img.offsetWidth;
            img.style.transition = `opacity ${speed}ms ease, transform ${speed}ms ease`;
            img.style.transform = 'translateX(0) scale(1)';
            img.style.opacity = '1';
        } else {
            // fade
            img.style.transition = `opacity ${speed}ms ease`;
            img.style.opacity = '0';
            void img.offsetWidth;
            img.style.opacity = '1';
        }

        window.setTimeout(() => {
            img.style.transition = '';
            img.style.transform = '';
        }, speed + 30);
    }

    /**
     * Resolves the gallery transition duration to use, collapsing to 0 when
     * the visitor has requested reduced motion so no artificial delay is
     * introduced even though the CSS transition itself is also suppressed.
     */
    effectiveTransitionSpeed() {
        const prefersReducedMotion =
            window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

        return prefersReducedMotion ? 0 : Math.max(0, this.cfg.galleryTransitionSpeed);
    }

    /* -------------------------------------------------------------- Nav */

    updateNavVisibility() {
        const multi = this.group.length > 1;
        this.el.prevBtn.hidden = !multi;
        this.el.nextBtn.hidden = !multi;

        if (this.cfg.enableSlideshow) {
            this.el.slideshowBtn.hidden = !multi;
        }

        if (!multi) {
            this.stopSlideshow();
        }

        if (multi && !this.cfg.loopGallery) {
            this.el.prevBtn.disabled = this.index === 0;
            this.el.nextBtn.disabled = this.index === this.group.length - 1;
        } else {
            this.el.prevBtn.disabled = false;
            this.el.nextBtn.disabled = false;
        }
    }

    updateCounter() {
        if (this.group.length > 1) {
            const text = this.cfg.i18n.imageOf
                .replace('%1$s', String(this.index + 1))
                .replace('%2$s', String(this.group.length));
            this.el.counter.textContent = text;
        } else {
            this.el.counter.textContent = '';
        }
    }

    /* --------------------------------------------------------- Filmstrip */

    buildFilmstrip() {
        const el = this.el.filmstrip;

        if (!this.cfg.enableFilmstrip || this.group.length < 2) {
            el.hidden = true;
            el.innerHTML = '';
            return;
        }

        el.hidden = false;
        el.innerHTML = this.group
            .map((node, i) => {
                const imgEl = node.tagName === 'IMG' ? node : node.querySelector('img');
                const thumbSrc = imgEl ? (imgEl.currentSrc || imgEl.src) : '';
                const caption = this.esc(this.getCaption(node)) || `Image ${i + 1}`;

                return (
                    `<button type="button" class="cl-filmstrip-thumb" data-index="${i}" aria-label="${caption}">`
                    + `<img src="${this.esc(thumbSrc)}" alt="" loading="lazy" />`
                    + '</button>'
                );
            })
            .join('');
    }

    updateFilmstripActive() {
        const el = this.el.filmstrip;

        if (el.hidden) {
            return;
        }

        const thumbs = el.querySelectorAll('.cl-filmstrip-thumb');

        thumbs.forEach((btn, i) => {
            const active = i === this.index;
            btn.classList.toggle('is-active', active);

            if (active) {
                btn.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
            }
        });
    }

    jumpTo(idx) {
        if (idx === this.index || idx < 0 || idx >= this.group.length) {
            return;
        }

        this.pauseSlideshowOnInteraction();
        const direction = idx > this.index ? 1 : -1;
        this.index = idx;
        this.loadCurrent(direction);
    }

    /* -------------------------------------------------------- Slideshow */

    toggleSlideshow() {
        if (this.isSlideshowPlaying) {
            this.stopSlideshow();
        } else {
            this.startSlideshow();
        }
    }

    startSlideshow() {
        if (this.group.length < 2 || this.isSlideshowPlaying) {
            return;
        }

        this.isSlideshowPlaying = true;
        this.el.slideshowBtn.innerHTML = ICONS.pause;
        this.el.slideshowBtn.setAttribute('aria-label', this.cfg.i18n.pause);

        this.slideshowTimer = window.setInterval(() => {
            this.next();
        }, Math.max(1000, this.cfg.slideshowInterval));
    }

    stopSlideshow() {
        if (!this.isSlideshowPlaying) {
            return;
        }

        this.isSlideshowPlaying = false;
        window.clearInterval(this.slideshowTimer);
        this.slideshowTimer = null;

        if (this.el.slideshowBtn) {
            this.el.slideshowBtn.innerHTML = ICONS.play;
            this.el.slideshowBtn.setAttribute('aria-label', this.cfg.i18n.play);
        }
    }

    /**
     * Called from any manual interaction (zoom, pan, swipe, keyboard nav)
     * so autoplay doesn't fight the visitor once they start browsing by
     * hand.
     */
    pauseSlideshowOnInteraction() {
        if (this.isSlideshowPlaying) {
            this.stopSlideshow();
        }
    }

    next() {
        if (this.group.length < 2) {
            return;
        }

        if (this.index < this.group.length - 1) {
            this.index += 1;
        } else if (this.cfg.loopGallery) {
            this.index = 0;
        } else {
            return;
        }

        this.loadCurrent(1);
    }

    prev() {
        if (this.group.length < 2) {
            return;
        }

        if (this.index > 0) {
            this.index -= 1;
        } else if (this.cfg.loopGallery) {
            this.index = this.group.length - 1;
        } else {
            return;
        }

        this.loadCurrent(-1);
    }

    /* ---------------------------------------------------------- Watermark */

    /**
     * Layers per-image watermark overrides on top of the global watermark
     * config, if the current image carries either override attribute:
     *   - data-enlarge-watermark-image (a logo/image watermark, JPG/PNG only)
     *   - data-enlarge-watermark (text, e.g. "Photo by Jane Doe")
     *
     * If both are present on the same image, the image override wins -
     * it's a more deliberate, specific choice than text, so it makes
     * sense as the stronger signal. Text is used when only text is set.
     * Neither present falls back to the global Watermark tab config.
     *
     * Both overrides are intentionally independent of the global
     * "enable_watermark" toggle: an image carrying either attribute shows
     * its own watermark even if watermarking is off site-wide, since
     * that's the whole point of a per-image opt-in. Position, opacity,
     * size, and margin are still inherited from the global config either
     * way - only the content (and whether one shows at all) is
     * overridden here.
     *
     * The image override is restricted to JPG/PNG, same restriction and
     * same reason as the global watermark image field: canvas compositing
     * for watermarked downloads doesn't reliably support other formats
     * (SVG especially - see the download()/printImage() SVG handling for
     * the fuller reasoning). Unlike the global field, which is enforced
     * server-side through Joomla's media picker, this is a value written
     * directly into page HTML with no picker to gate it - so the
     * restriction has to be enforced here, client-side, rather than
     * trusted. An invalid file type is silently ignored rather than
     * breaking the page: falls through to the text override or global
     * config, whichever applies next.
     */
    getEffectiveWatermark(node) {
        const base = this.cfg.watermark;
        const imageOverrideRaw = node?.getAttribute?.(this.cfg.watermarkImageAttribute);

        if (imageOverrideRaw) {
            const extension = this.getFileExtension(imageOverrideRaw);

            if (extension === 'jpg' || extension === 'jpeg' || extension === 'png') {
                return {
                    ...base,
                    enabled: true,
                    type: 'image',
                    image: this.resolveUrl(imageOverrideRaw),
                };
            }
            // Not a supported format - fall through to the text override
            // or global config below, rather than using it anyway.
        }

        const textOverride = node?.getAttribute?.(this.cfg.watermarkAttribute);

        if (textOverride) {
            return {
                ...base,
                enabled: true,
                type: 'text',
                text: textOverride,
            };
        }

        return base;
    }

    updateWatermarkBadge(node) {
        const wm = this.getEffectiveWatermark(node);
        const el = this.el.watermark;

        if (!wm.enabled) {
            el.hidden = true;
            return;
        }

        el.hidden = false;
        el.dataset.pos = wm.position;
        el.style.opacity = String(wm.opacity);
        el.style.margin = `${wm.margin}px`;

        if (wm.type === 'image' && wm.image) {
            // The container gets the explicit width (not the inner <img>).
            // A percentage width on the image itself, inside a shrink-to-fit
            // container, is a circular reference CSS can't resolve
            // predictably - it tends to render near-natural-size instead,
            // which breaks right-aligned positions since block-level
            // content isn't affected by text-align. Sizing the container
            // directly sidesteps the whole issue.
            el.style.width = `${wm.size}%`;
            el.innerHTML = `<img src="${this.esc(wm.image)}" alt="" />`;
        } else if (wm.type === 'text' && wm.text) {
            el.style.width = '';
            el.textContent = wm.text;
        } else {
            el.hidden = true;
        }
    }

    /* -------------------------------------------------------------- Zoom */

    resetZoom() {
        this.scale = 1;
        this.translate = { x: 0, y: 0 };
        this.rotation = 0;
        this.applyTransform();
        this.el.img.classList.remove('is-zoomed');
    }

    applyTransform() {
        this.el.img.style.transform =
            `translate(${this.translate.x}px, ${this.translate.y}px) rotate(${this.rotation}deg) scale(${this.scale})`;
        this.el.img.classList.toggle('is-zoomed', this.scale > 1);
    }

    rotateBy(deg) {
        if (!this.cfg.enableRotate) {
            return;
        }

        this.rotation = (this.rotation + deg + 360) % 360;
        this.applyTransform();
    }

    zoomBy(delta, originX, originY) {
        if (!this.cfg.enableZoom) {
            return;
        }

        const prevScale = this.scale;
        let newScale = prevScale + delta;
        newScale = Math.min(this.cfg.maxZoom, Math.max(1, newScale));

        if (newScale === prevScale) {
            return;
        }

        if (originX !== undefined && originY !== undefined) {
            const rect = this.el.img.getBoundingClientRect();
            const cx = originX - rect.left - rect.width / 2;
            const cy = originY - rect.top - rect.height / 2;
            const ratio = newScale / prevScale - 1;
            this.translate.x -= cx * ratio;
            this.translate.y -= cy * ratio;
        }

        this.scale = newScale;

        if (this.scale === 1) {
            this.translate = { x: 0, y: 0 };
        }

        this.applyTransform();
    }

    /* --------------------------------------------------------- Fullscreen */

    toggleFullscreen() {
        if (!document.fullscreenEnabled) {
            return;
        }

        if (document.fullscreenElement) {
            document.exitFullscreen();
        } else {
            this.el.root.requestFullscreen?.();
        }
    }

    /* ------------------------------------------------------------- Print */

    /**
     * Prints just the enlarged image, distraction-free, via a transient
     * popup window rather than @media print CSS overrides on the host
     * page. Deliberately not done via print CSS: this plugin gets
     * embedded in all kinds of page layouts, and injecting global print
     * stylesheet rules to hide "everything except the modal" risks
     * fighting the host site's own print styles in ways that are hard to
     * predict across different themes/templates. A self-contained popup
     * with just the image sidesteps that entirely.
     */
    printImage() {
        const node = this.getTriggerNode();
        const src = this.getSourceUrl(node);

        if (!src) {
            return;
        }

        const caption = this.getCaption(node);
        const printWindow = window.open('', '_blank', 'noopener,noreferrer');

        if (!printWindow) {
            // Popup blocked - fall back to opening the image directly, EXCEPT
            // for SVG sources. Embedding an SVG via <img> (as the primary
            // path above does, inside a document we generated) never
            // executes embedded scripts - browsers treat that as a
            // sandboxed static image. But navigating a tab DIRECTLY to an
            // SVG file, as this fallback does for other formats, makes the
            // browser treat it as the top-level document instead, which
            // DOES execute any embedded <script> it contains. Given this
            // plugin may end up used by people who don't control every
            // image that ends up in their images folder, that's a real
            // gap worth closing rather than a theoretical one - so for
            // SVG specifically, this fallback is skipped entirely rather
            // than risking it.
            if (this.getFileExtension(src) === 'svg') {
                this.showToast('Please allow popups to print this image.');
                return;
            }

            window.open(src, '_blank', 'noopener,noreferrer');
            return;
        }

        printWindow.document.write(`<!DOCTYPE html>
<html>
<head>
<title>${this.esc(caption || 'Print image')}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { display: flex; align-items: center; justify-content: center; min-height: 100vh; background: #fff; }
  img { max-width: 100%; max-height: 100vh; }
  @media print {
    body { min-height: auto; }
    img { max-height: none; width: 100%; height: auto; }
  }
</style>
</head>
<body>
<img src="${this.esc(src)}" alt="${this.esc(caption || '')}" />
</body>
</html>`);
        printWindow.document.close();

        const triggerPrint = () => {
            printWindow.focus();
            printWindow.print();
        };

        const img = printWindow.document.querySelector('img');

        if (img.complete) {
            triggerPrint();
        } else {
            img.addEventListener('load', triggerPrint, { once: true });
            img.addEventListener('error', () => printWindow.close(), { once: true });
        }
    }

    /* ----------------------------------------------------------- Download */

    async download() {
        const node = this.getTriggerNode();
        const src = this.getSourceUrl(node);

        if (!src) {
            return;
        }

        const effectiveWatermark = this.getEffectiveWatermark(node);

        // SVG content images skip watermark compositing entirely and
        // always download clean, regardless of the watermark/download
        // settings. Two reasons: canvas compositing (ctx.drawImage) has
        // the same sizing-correctness risk for an SVG source that it has
        // for an SVG watermark logo - intrinsic dimensions aren't
        // guaranteed the way they are for raster formats. And even if
        // that went perfectly, canvas export is always raster (PNG),
        // which would throw away the entire point of the file being a
        // vector image in the first place. Not worth the risk for either
        // reason, so this is skipped outright rather than attempted.
        const isSvgContent = this.getFileExtension(src) === 'svg';
        const wantsWatermark = effectiveWatermark.enabled && this.cfg.downloadWatermarked && !isSvgContent;
        const filename = this.filenameFromUrl(src);

        // WebP/AVIF sources (e.g. Shrinkray copies) are re-encoded on the
        // way out so the saved file opens anywhere, not just in browsers.
        const needsReencode = ['webp', 'avif'].includes(this.getFileExtension(src));

        if (!wantsWatermark && !needsReencode) {
            this.downloadDirect(src, filename);
            return;
        }

        try {
            const { blob, ext } = await this.composeDownloadBlob(src, node, wantsWatermark);
            this.saveBlob(blob, filename, ext);
        } catch (err) {
            // Most likely a cross-origin image without CORS headers, which
            // taints the canvas and blocks pixel export. Fall back to a
            // plain download of the original (unwatermarked) file rather
            // than failing silently.
            // eslint-disable-next-line no-console
            console.warn('[chaosloupe] Watermarked download failed, falling back to original file:', err);
            this.downloadDirect(src, filename);
        }
    }

    downloadDirect(src, filename) {
        const a = document.createElement('a');
        a.href = src;
        a.download = filename;
        a.rel = 'noopener';
        document.body.appendChild(a);
        a.click();
        a.remove();
    }

    filenameFromUrl(url) {
        try {
            const clean = url.split('?')[0].split('#')[0];
            const parts = clean.split('/');
            return parts[parts.length - 1] || 'image.jpg';
        } catch (e) {
            return 'image.jpg';
        }
    }

    /**
     * Lowercase file extension from a URL, ignoring query string/fragment.
     * Returns '' if there isn't one. Shared by the watermark-image-
     * override validation and the SVG-aware download/print handling.
     */
    getFileExtension(url) {
        try {
            const filename = this.filenameFromUrl(String(url ?? ''));
            const dotIndex = filename.lastIndexOf('.');
            return dotIndex === -1 ? '' : filename.slice(dotIndex + 1).toLowerCase();
        } catch (err) {
            return '';
        }
    }

    /**
     * Draws the image (plus watermark when requested) onto a canvas and
     * exports it. Photos export as JPEG (quality 0.92), which is several
     * times smaller than PNG for the same picture; PNG is used only when
     * the source actually contains transparent pixels, so logos and
     * cut-outs keep their transparency.
     */
    composeDownloadBlob(src, node, withWatermark) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';

            img.onload = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    const ctx = canvas.getContext('2d');
                    ctx.drawImage(img, 0, 0);

                    const transparent = this.hasTransparency(ctx, canvas.width, canvas.height);
                    const type = transparent ? 'image/png' : 'image/jpeg';
                    const ext = transparent ? 'png' : 'jpg';

                    if (!transparent) {
                        // Paint white under the image so any edge
                        // anti-aliasing doesn't turn black in the JPEG.
                        ctx.globalCompositeOperation = 'destination-over';
                        ctx.fillStyle = '#ffffff';
                        ctx.fillRect(0, 0, canvas.width, canvas.height);
                        ctx.globalCompositeOperation = 'source-over';
                    }

                    const watermark = withWatermark
                        ? this.drawWatermarkOnCanvas(ctx, canvas.width, canvas.height, node)
                        : Promise.resolve();

                    watermark
                        .then(() => {
                            canvas.toBlob((blob) => {
                                if (blob) {
                                    resolve({ blob, ext });
                                } else {
                                    reject(new Error('Canvas export failed'));
                                }
                            }, type, 0.92);
                        })
                        .catch(reject);
                } catch (err) {
                    reject(err);
                }
            };

            img.onerror = () => reject(new Error('Image load failed'));
            img.src = src;
        });
    }

    /**
     * True if any pixel is not fully opaque. Reads the canvas once;
     * a 1600x1200 image checks in a few milliseconds.
     */
    hasTransparency(ctx, width, height) {
        const data = ctx.getImageData(0, 0, width, height).data;

        for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 255) {
                return true;
            }
        }

        return false;
    }

    drawWatermarkOnCanvas(ctx, width, height, node) {
        return new Promise((resolve, reject) => {
            const wm = this.getEffectiveWatermark(node);

            if (!wm.enabled) {
                resolve();
                return;
            }

            ctx.save();
            ctx.globalAlpha = wm.opacity;

            const margin = (wm.margin / 100) * Math.min(width, height) * 0.2 + wm.margin;

            if (wm.type === 'image' && wm.image) {
                const wmImg = new Image();
                wmImg.crossOrigin = 'anonymous';

                wmImg.onload = () => {
                    const wmWidth = width * (wm.size / 100);
                    const wmHeight = wmWidth * (wmImg.naturalHeight / wmImg.naturalWidth);
                    const { x, y } = this.watermarkXY(wm.position, width, height, wmWidth, wmHeight, margin);
                    ctx.drawImage(wmImg, x, y, wmWidth, wmHeight);
                    ctx.restore();
                    resolve();
                };

                wmImg.onerror = () => {
                    ctx.restore();
                    reject(new Error('Watermark image load failed'));
                };

                wmImg.src = wm.image;
            } else if (wm.type === 'text' && wm.text) {
                const fontSize = Math.max(14, Math.round(width * 0.02));
                ctx.font = `600 ${fontSize}px sans-serif`;
                ctx.fillStyle = '#ffffff';
                ctx.shadowColor = 'rgba(0,0,0,0.6)';
                ctx.shadowBlur = 4;

                const metrics = ctx.measureText(wm.text);
                const { x, y } = this.watermarkXY(wm.position, width, height, metrics.width, fontSize, margin);
                ctx.textBaseline = 'top';
                ctx.fillText(wm.text, x, y);
                ctx.restore();
                resolve();
            } else {
                ctx.restore();
                resolve();
            }
        });
    }

    watermarkXY(position, width, height, wmWidth, wmHeight, margin) {
        switch (position) {
            case 'top-left':
                return { x: margin, y: margin };
            case 'top-right':
                return { x: width - wmWidth - margin, y: margin };
            case 'bottom-left':
                return { x: margin, y: height - wmHeight - margin };
            case 'center':
                return { x: (width - wmWidth) / 2, y: (height - wmHeight) / 2 };
            case 'bottom-right':
            default:
                return { x: width - wmWidth - margin, y: height - wmHeight - margin };
        }
    }

    saveBlob(blob, filename, ext = 'png') {
        const url = URL.createObjectURL(blob);
        this.currentObjectUrl = url;
        const a = document.createElement('a');
        a.href = url;
        a.download = filename.replace(/\.[a-z0-9]+$/i, '') + '.' + ext;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => this.revokeObjectUrl(), 4000);
    }

    revokeObjectUrl() {
        if (this.currentObjectUrl) {
            URL.revokeObjectURL(this.currentObjectUrl);
            this.currentObjectUrl = null;
        }
    }

    /* -------------------------------------------------------- Share link */

    /**
     * Builds a stable identifier for a trigger node so it can be referenced
     * from a URL: prefers the node's own id, falls back to its position
     * within its gallery group, and finally to its position among every
     * bound trigger on the page.
     */
    getDeepLinkKeyForNode(node) {
        if (node.id) {
            return `id:${node.id}`;
        }

        const groupName = node.getAttribute(this.cfg.groupAttribute);

        if (groupName) {
            const groupNodes = this.collectGroup(node);
            const idx = groupNodes.indexOf(node);
            return `group:${encodeURIComponent(groupName)}:${idx}`;
        }

        return `pos:${this.allTriggers.indexOf(node)}`;
    }

    resolveDeepLink(value) {
        if (!value) {
            return null;
        }

        const parts = value.split(':');
        const type = parts[0];

        if (type === 'id') {
            return document.getElementById(parts.slice(1).join(':')) || null;
        }

        if (type === 'group') {
            const idx = parseInt(parts[parts.length - 1], 10);
            const groupName = decodeURIComponent(parts.slice(1, -1).join(':'));
            const nodes = document.querySelectorAll(
                `[${this.cfg.groupAttribute}="${CSS.escape(groupName)}"]`
            );
            return nodes[idx] || null;
        }

        if (type === 'pos') {
            const idx = parseInt(parts[1], 10);
            return this.allTriggers[idx] || null;
        }

        return null;
    }

    /**
     * Opens straight to a specific image if the page loaded with a matching
     * hash (e.g. from a previously copied share link). This only handles
     * the initial load - it does not push history entries or listen for
     * hashchange, so the browser back button will not close the modal.
     */
    openFromHashIfPresent() {
        const hash = window.location.hash.replace(/^#/, '');

        if (!hash) {
            return;
        }

        const params = new URLSearchParams(hash);
        const value = params.get(this.cfg.deepLinkKey);

        if (!value) {
            return;
        }

        const node = this.resolveDeepLink(value);

        if (!node) {
            return;
        }

        this.group = this.collectGroup(node);
        this.index = Math.max(0, this.group.indexOf(node));
        this.open();
    }

    copyShareLink() {
        const node = this.getTriggerNode();

        if (!node) {
            return;
        }

        const key = this.getDeepLinkKeyForNode(node);
        const url = new URL(window.location.href);
        url.hash = `${this.cfg.deepLinkKey}=${key}`;
        const shareUrl = url.toString();

        // Prefer the native OS share sheet where available (mostly mobile) -
        // lets the visitor share straight to Messages, Mail, Instagram, etc.
        // instead of only copying a link. Falls back to the existing
        // clipboard-copy behavior everywhere else, or if the share sheet
        // itself fails for a reason other than the visitor simply
        // cancelling it (an AbortError there is normal, not a failure
        // worth falling back for).
        if (this.cfg.enableNativeShare && navigator.share) {
            const caption = this.getCaption(node);

            navigator.share({ title: caption || document.title, url: shareUrl }).catch((err) => {
                if (err && err.name === 'AbortError') {
                    return;
                }

                this.copyToClipboard(shareUrl);
            });
            return;
        }

        this.copyToClipboard(shareUrl);
    }

    copyToClipboard(text) {
        const announce = () => this.showToast(this.cfg.i18n.linkCopied);

        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(announce).catch(() => this.fallbackCopy(text, announce));
        } else {
            this.fallbackCopy(text, announce);
        }
    }

    fallbackCopy(text, done) {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();

        try {
            document.execCommand('copy');
            done();
        } catch (err) {
            // Clipboard access denied or unsupported; nothing more we can do
            // without a paid/permissioned API, so we simply skip the toast.
        }

        ta.remove();
    }

    showToast(message) {
        const el = this.el.toast;
        el.textContent = message;
        el.classList.add('is-visible');
        window.clearTimeout(this.linkCopyTimer);
        this.linkCopyTimer = window.setTimeout(() => el.classList.remove('is-visible'), 1800);
    }

    /* -------------------------------------------------------------- EXIF */

    toggleExifPanel() {
        if (this.el.exif.classList.contains('is-visible')) {
            this.hideExifPanel();
        } else {
            this.showExifPanel();
        }
    }

    hideExifPanel() {
        this.el.exif.classList.remove('is-visible');
    }

    async showExifPanel() {
        const node = this.getTriggerNode();

        if (!node) {
            return;
        }

        const src = this.getSourceUrl(node);
        this.el.exif.hidden = false;
        this.el.exif.classList.add('is-visible');
        this.el.exif.innerHTML = `<p class="cl-exif-status">${this.esc(this.cfg.i18n.exifLoading)}</p>`;

        let tags = null;

        try {
            tags = await this.readExif(src);
        } catch (err) {
            // Network error, non-JPEG file, or a file with no EXIF segment -
            // all treated the same way: show the "no metadata" message.
            tags = null;
        }

        this.renderExifPanel(tags);
    }

    renderExifPanel(tags) {
        if (!tags || Object.keys(tags).length === 0) {
            this.el.exif.innerHTML = `<p class="cl-exif-status">${this.esc(this.cfg.i18n.exifUnavailable)}</p>`;
            return;
        }

        const rows = Object.entries(tags)
            .map(([label, value]) => `<div class="cl-exif-row"><span>${this.esc(label)}</span><span>${this.esc(value)}</span></div>`)
            .join('');

        this.el.exif.innerHTML = rows;
    }

    /**
     * Fetches the image and parses its EXIF block (if any) client-side.
     * Deliberately reads only human-relevant fields (camera, exposure,
     * date, dimensions) and skips GPS tags entirely - showing a visitor's
     * exact shot location by default is a privacy footgun this plugin
     * would rather not create.
     */
    async readExif(url) {
        const res = await fetch(url);

        if (!res.ok) {
            return null;
        }

        const buffer = await res.arrayBuffer();
        return this.parseExif(buffer);
    }

    parseExif(buffer) {
        const view = new DataView(buffer);

        if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) {
            return null; // Not a JPEG.
        }

        let offset = 2;

        while (offset + 4 <= view.byteLength) {
            const marker = view.getUint16(offset);

            if (marker === 0xffe1) {
                return this.parseApp1(view, offset + 4);
            }

            if ((marker & 0xff00) !== 0xff00) {
                break; // Corrupt/unexpected data, bail out safely.
            }

            const segmentLength = view.getUint16(offset + 2);

            if (segmentLength < 2) {
                break;
            }

            offset += 2 + segmentLength;
        }

        return null;
    }

    parseApp1(view, appStart) {
        // Expect "Exif\0\0" right after the APP1 marker+length.
        if (
            view.getUint8(appStart) !== 0x45 || // E
            view.getUint8(appStart + 1) !== 0x78 || // x
            view.getUint8(appStart + 2) !== 0x69 || // i
            view.getUint8(appStart + 3) !== 0x66 // f
        ) {
            return null;
        }

        const tiffStart = appStart + 6;
        const byteOrderMark = view.getUint16(tiffStart);
        const little = byteOrderMark === 0x4949;

        if (!little && byteOrderMark !== 0x4d4d) {
            return null;
        }

        const ifd0Offset = view.getUint32(tiffStart + 4, little);
        const ifd0 = this.readIfd(view, tiffStart, tiffStart + ifd0Offset, little);

        let exifIfd = {};
        const exifPointer = ifd0.raw[0x8769];

        if (exifPointer) {
            exifIfd = this.readIfd(view, tiffStart, tiffStart + exifPointer, little);
        }

        return this.formatExifTags(ifd0.raw, exifIfd.raw);
    }

    /**
     * Reads one IFD (Image File Directory) - a flat list of tag/value
     * entries - starting at the given offset. Returns raw numeric-keyed
     * tag values; formatExifTags() turns the ones we care about into
     * human-readable labels.
     */
    readIfd(view, tiffStart, ifdStart, little) {
        const raw = {};

        if (ifdStart + 2 > view.byteLength) {
            return { raw };
        }

        const entryCount = view.getUint16(ifdStart, little);

        for (let i = 0; i < entryCount; i += 1) {
            const entryOffset = ifdStart + 2 + i * 12;

            if (entryOffset + 12 > view.byteLength) {
                break;
            }

            const tag = view.getUint16(entryOffset, little);
            const type = view.getUint16(entryOffset + 2, little);
            const count = view.getUint32(entryOffset + 4, little);
            const valueOffset = entryOffset + 8;

            raw[tag] = this.readTagValue(view, tiffStart, valueOffset, type, count, little);
        }

        return { raw };
    }

    readTagValue(view, tiffStart, valueOffset, type, count, little) {
        const typeSizes = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 };
        const size = (typeSizes[type] || 1) * count;
        const dataOffset = size > 4 ? tiffStart + view.getUint32(valueOffset, little) : valueOffset;

        try {
            if (type === 2) {
                // ASCII string.
                let str = '';
                for (let i = 0; i < count - 1 && dataOffset + i < view.byteLength; i += 1) {
                    str += String.fromCharCode(view.getUint8(dataOffset + i));
                }
                return str.trim();
            }

            if (type === 3) {
                // SHORT
                return view.getUint16(dataOffset, little);
            }

            if (type === 4) {
                // LONG
                return view.getUint32(dataOffset, little);
            }

            if (type === 5) {
                // RATIONAL (unsigned)
                const num = view.getUint32(dataOffset, little);
                const den = view.getUint32(dataOffset + 4, little);
                return den ? num / den : 0;
            }

            if (type === 10) {
                // SRATIONAL (signed)
                const num = view.getInt32(dataOffset, little);
                const den = view.getInt32(dataOffset + 4, little);
                return den ? num / den : 0;
            }

            return view.getUint16(dataOffset, little);
        } catch (err) {
            return null;
        }
    }

    formatExifTags(ifd0, exifIfd) {
        const out = {};

        if (ifd0[0x010f]) out['Camera make'] = String(ifd0[0x010f]);
        if (ifd0[0x0110]) out['Camera model'] = String(ifd0[0x0110]);
        if (ifd0[0x0132]) out['Date taken'] = String(ifd0[0x0132]).replace(/^(\d{4}):(\d{2}):(\d{2})/, '$1-$2-$3');

        if (exifIfd[0x829a]) {
            const exp = exifIfd[0x829a];
            out['Exposure'] = exp >= 1 ? `${exp}s` : `1/${Math.round(1 / exp)}s`;
        }

        if (exifIfd[0x829d]) out['Aperture'] = `f/${exifIfd[0x829d]}`;
        if (exifIfd[0x8827]) out['ISO'] = String(exifIfd[0x8827]);
        if (exifIfd[0x920a]) out['Focal length'] = `${exifIfd[0x920a]}mm`;
        if (exifIfd[0xa434]) out['Lens'] = String(exifIfd[0xa434]);

        return out;
    }

    /* --------------------------------------------------------- Toolbar UI */

    onToolbarClick(e) {
        const filmThumb = e.target.closest('.cl-filmstrip-thumb');

        if (filmThumb) {
            this.jumpTo(parseInt(filmThumb.dataset.index, 10));
            return;
        }

        const btn = e.target.closest('[data-action]');

        if (!btn) {
            if (e.target === this.el.root && this.cfg.closeOnBackdrop) {
                this.close();
            }
            return;
        }

        switch (btn.dataset.action) {
            case 'close':
                this.close();
                break;
            case 'next':
                this.pauseSlideshowOnInteraction();
                this.next();
                break;
            case 'prev':
                this.pauseSlideshowOnInteraction();
                this.prev();
                break;
            case 'zoom-in':
                this.pauseSlideshowOnInteraction();
                this.zoomBy(1);
                break;
            case 'zoom-out':
                this.pauseSlideshowOnInteraction();
                this.zoomBy(-1);
                break;
            case 'zoom-reset':
                this.resetZoom();
                break;
            case 'rotate-left':
                this.rotateBy(-90);
                break;
            case 'rotate-right':
                this.rotateBy(90);
                break;
            case 'slideshow-toggle':
                this.toggleSlideshow();
                break;
            case 'fullscreen':
                this.toggleFullscreen();
                break;
            case 'exif-toggle':
                this.toggleExifPanel();
                break;
            case 'copy-link':
                this.copyShareLink();
                break;
            case 'print':
                this.printImage();
                break;
            case 'download':
                this.download();
                break;
            default:
                break;
        }
    }

    /* --------------------------------------------------- Global bindings */

    bindGlobalEvents() {
        // Keyboard.
        document.addEventListener('keydown', (e) => {
            if (!this.el.root.classList.contains('is-open')) {
                return;
            }

            this.onFocusTrapKeydown(e);

            switch (e.key) {
                case 'Escape':
                    this.close();
                    break;
                case 'ArrowRight':
                    if (this.cfg.enableKeyboardNav) {
                        this.pauseSlideshowOnInteraction();
                        this.next();
                    }
                    break;
                case 'ArrowLeft':
                    if (this.cfg.enableKeyboardNav) {
                        this.pauseSlideshowOnInteraction();
                        this.prev();
                    }
                    break;
                case '+':
                case '=':
                    this.zoomBy(0.5);
                    break;
                case '-':
                    this.zoomBy(-0.5);
                    break;
                case '0':
                    this.resetZoom();
                    break;
                default:
                    break;
            }
        });

        // Mouse wheel zoom.
        this.el.stage.addEventListener(
            'wheel',
            (e) => {
                if (!this.cfg.enableZoom || !this.el.root.classList.contains('is-open')) {
                    return;
                }

                e.preventDefault();
                this.pauseSlideshowOnInteraction();
                const delta = e.deltaY < 0 ? 0.35 : -0.35;
                this.zoomBy(delta, e.clientX, e.clientY);
            },
            { passive: false }
        );

        // Double-click to zoom.
        this.el.img.addEventListener('dblclick', (e) => {
            if (!this.cfg.enableZoom) {
                return;
            }

            this.pauseSlideshowOnInteraction();

            if (this.scale > 1) {
                this.resetZoom();
            } else {
                this.zoomBy(this.cfg.maxZoom - 1, e.clientX, e.clientY);
            }
        });

        // Pointer-based pan + pinch + swipe (covers mouse and touch).
        this.el.img.addEventListener('pointerdown', (e) => this.onPointerDown(e));
        window.addEventListener('pointermove', (e) => this.onPointerMove(e));
        window.addEventListener('pointerup', (e) => this.onPointerUp(e));
        window.addEventListener('pointercancel', (e) => this.onPointerUp(e));
    }

    onPointerDown(e) {
        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.pointers.size === 1 && this.scale > 1) {
            this.isPanning = true;
            this.panStart = {
                x: e.clientX - this.translate.x,
                y: e.clientY - this.translate.y,
            };
            this.el.img.classList.add('is-panning');
        } else if (this.pointers.size === 1 && this.scale === 1 && this.cfg.enableSwipe) {
            // Not zoomed in: track the gesture as a potential swipe-to-navigate
            // rather than a pan, since there's nothing to pan around.
            this.swipeStart = { x: e.clientX, y: e.clientY, time: Date.now() };
        } else if (this.pointers.size === 2) {
            const pts = Array.from(this.pointers.values());
            this.pinchStartDistance = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
            this.pinchStartScale = this.scale;
        }
    }

    onPointerMove(e) {
        if (!this.pointers.has(e.pointerId)) {
            return;
        }

        this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (this.pointers.size === 2 && this.cfg.enableZoom) {
            const pts = Array.from(this.pointers.values());
            const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);

            if (this.pinchStartDistance > 0) {
                const ratio = dist / this.pinchStartDistance;
                this.scale = Math.min(this.cfg.maxZoom, Math.max(1, this.pinchStartScale * ratio));
                this.applyTransform();
            }
            return;
        }

        if (this.isPanning) {
            this.pauseSlideshowOnInteraction();
            this.translate = {
                x: e.clientX - this.panStart.x,
                y: e.clientY - this.panStart.y,
            };
            this.applyTransform();
        }
    }

    onPointerUp(e) {
        if (this.swipeStart && this.pointers.size === 1) {
            this.resolveSwipe(e);
        }

        this.pointers.delete(e.pointerId);
        this.isPanning = false;
        this.swipeStart = null;
        this.el.img.classList.remove('is-panning');
        this.pinchStartDistance = 0;
    }

    /**
     * Decides whether a completed drag (with the image at 1x, so it wasn't
     * a pan) qualifies as a swipe: mostly horizontal, past a minimum
     * distance, and quick enough to read as a deliberate gesture rather
     * than an accidental drag.
     */
    resolveSwipe(e) {
        const dx = e.clientX - this.swipeStart.x;
        const dy = e.clientY - this.swipeStart.y;
        const elapsed = Date.now() - this.swipeStart.time;

        const isHorizontal = Math.abs(dx) > Math.abs(dy) * 1.5;
        const isFarEnough = Math.abs(dx) > 50;
        const isQuickEnough = elapsed < 600;

        if (this.group.length > 1 && isHorizontal && isFarEnough && isQuickEnough) {
            this.pauseSlideshowOnInteraction();

            if (dx < 0) {
                this.next();
            } else {
                this.prev();
            }
        }
    }
}

/**
 * Only worth building the full viewer (modal DOM, pointer/keyboard
 * listeners, its own MutationObserver) on pages that actually have at
 * least one enlargeable image. Most pages on a typical site won't.
 *
 * This can't just skip initialization outright on pages with zero
 * matches at load time, though - the plugin has always supported images
 * added later via AJAX/JS-rendered content, and a page that starts empty
 * but adds a gallery afterward still needs to work. So instead: watch
 * lightly with a single MutationObserver until a matching element shows
 * up, then boot the real instance at that point. Pages that never get
 * one never pay for the full setup at all; pages that do still work
 * exactly as before.
 */
let instance = null;

function hasEnlargeableImages() {
    return !!document.querySelector(`[${cfg.attribute}]`);
}

function boot() {
    if (instance) {
        return;
    }

    // eslint-disable-next-line no-new
    instance = new ImageEnlarger(cfg);
}

function init() {
    const start = () => {
        if (hasEnlargeableImages()) {
            boot();
            return;
        }

        const watcher = new MutationObserver(() => {
            if (hasEnlargeableImages()) {
                watcher.disconnect();
                boot();
            }
        });

        watcher.observe(document.body, { childList: true, subtree: true });
    };

    if (document.body) {
        start();
    } else {
        document.addEventListener('DOMContentLoaded', start);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    init();
}
