/**
 * @version 1.8.4
 * Chaos Loupe editor button: the "Insert Chaos Loupe image" popup.
 *
 * Registered through Joomla's editor-api (JoomlaEditorButton.registerAction). Opens a native
 * <dialog> in the shared CFD popup style (prefix "clp-", CSS injected once as <style id="clp-style">),
 * then inserts an <img> (or a <figure>, or several of them for a gallery) carrying the data
 * attributes the plg_system_chaosloupe viewer looks for.
 *
 * Browse opens Joomla's Media Manager first (administrator, users who may open it); the
 * built-in picker, fed by the system plugin's com_ajax endpoint (onAjaxChaosloupeBrowse), is the
 * fallback and is one click away from the Media Manager's header ("Simple picker").
 *
 * This inserts new markup. It does not read an existing selection to edit an image that is
 * already in the article.
 */

import { JoomlaEditorButton } from 'editor-api';

const DEFAULTS = {
    attribute: 'data-enlarge',
    groupAttribute: 'data-enlarge-group',
    captionAttribute: 'data-enlarge-caption',
    highResAttribute: 'data-enlarge-src',
    srcsetAttribute: 'data-enlarge-srcset',
    sizesAttribute: 'data-enlarge-sizes',
    watermarkAttribute: 'data-enlarge-watermark',
    watermarkImageAttribute: 'data-enlarge-watermark-image',
    siteRoot: '',
    mediaManager: null,
};

// Script-bearing schemes have no business in an <img src>. Browsers mostly block them anyway,
// but they are caught here before they are inserted.
const UNSAFE_URL_SCHEMES = ['javascript:', 'vbscript:', 'data:text/html'];

// Same restriction, and same reason, as the watermark image field in the system plugin:
// canvas compositing for watermarked downloads only reliably supports these.
const WATERMARK_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png'];

// The picker's endpoint lists files under images/ (see its PHP docblock), so a picked file is
// inserted as images/<path>.
const PICKER_ROOT = 'images/';

const CSS = `
.clp{background:var(--clp-bg);border:1px solid var(--clp-border);border-radius:6px;box-shadow:0 10px 40px rgba(0,0,0,.25);color:var(--clp-fg);font-family:inherit;max-height:min(90vh,860px);max-width:640px;padding:0;width:92%}
.clp {
  --clp-bg: #fff;
  --clp-border: #dee2e6;
  --clp-err: #b02a37;
  --clp-fg: #212529;
  --clp-field: #fff;
  --clp-link: #0a7d89;
  --clp-muted: #5c636a;
  --clp-surface: #f1f3f5;
  --clp-warn-bg: #fff3cd;
  --clp-warn-fg: #664d03;
  color-scheme: light;
}
:root[data-bs-theme="dark"] .clp,
:root[data-color-scheme="dark"] .clp {
  --clp-bg: #1c212b;
  --clp-border: #3a4252;
  --clp-err: #ea868f;
  --clp-fg: #e6e9ef;
  --clp-field: #11151c;
  --clp-link: #4dd4e0;
  --clp-muted: #a3acb9;
  --clp-surface: #2a303c;
  --clp-warn-bg: #3d3210;
  --clp-warn-fg: #ffda6a;
  color-scheme: dark;
}
@media (prefers-color-scheme: dark) {
  :root:not([data-bs-theme="light"]):not([data-color-scheme="light"]) .clp {
    --clp-bg: #1c212b;
    --clp-border: #3a4252;
    --clp-err: #ea868f;
    --clp-fg: #e6e9ef;
    --clp-field: #11151c;
    --clp-link: #4dd4e0;
    --clp-muted: #a3acb9;
    --clp-surface: #2a303c;
    --clp-warn-bg: #3d3210;
    --clp-warn-fg: #ffda6a;
    color-scheme: dark;
  }
}
.clp[open]{display:flex;flex-direction:column}
.clp::backdrop{background:rgba(0,0,0,.45)}
.clp *{box-sizing:border-box}
.clp-head{align-items:center;display:flex;gap:12px;justify-content:space-between;padding:1.25rem 1.25rem .75rem}
.clp-head h3{font-size:1.1rem;font-weight:600;margin:0}
.clp-x{align-items:center;background:none;border:0;border-radius:6px;color:inherit;cursor:pointer;display:flex;flex:none;font-size:1.4rem;height:32px;justify-content:center;line-height:1;opacity:.6;padding:0;width:32px}
.clp-x:hover{background:var(--clp-surface);opacity:1}
.clp-body{display:flex;flex:1;flex-direction:column;gap:.75rem;min-height:0;overflow-y:auto;padding:0 1.25rem 1rem}
.clp-note{background:var(--clp-warn-bg);border-radius:6px;color:var(--clp-warn-fg);font-size:.88em;margin:0;padding:.6rem .8rem}
.clp-hint{color:var(--clp-muted);font-size:.85em;margin:0}
.clp-sec,.clp-build{background:transparent;border:1px solid var(--clp-border);border-radius:6px}
.clp-sec>summary{align-items:center;cursor:pointer;display:flex;font-size:.95em;font-weight:600;gap:.5rem;list-style:none;padding:.65rem .9rem;user-select:none}
.clp-sec>summary::-webkit-details-marker{display:none}
.clp-sec>summary::before{content:"▸";display:inline-block;font-size:.8em;opacity:.6;transition:transform .15s}
.clp-sec[open]>summary::before{transform:rotate(90deg)}
.clp-sec[open]>summary{border-bottom:1px solid var(--clp-border)}
.clp-count{background:#05b5c3;border-radius:999px;color:#fff;font-size:.72rem;font-weight:700;line-height:1.5;padding:0 .5rem}
.clp-grid{display:grid;gap:.9rem 1rem;grid-template-columns:repeat(2,minmax(0,1fr));padding:.9rem}
.clp-field{display:flex;flex-direction:column;gap:.3rem;min-width:0}
.clp-wide{grid-column:1/-1}
.clp-field>label{font-size:.92em;font-weight:600;margin:0}
.clp-check{align-items:center;flex-direction:row;flex-wrap:wrap;gap:.5rem}
.clp-check>label{font-weight:400}
.clp-check input{flex:none;height:1.05em;margin:0;width:1.05em}
.clp-check .clp-hint,.clp-check .clp-note{flex-basis:100%}
.clp-changed>label::after{color:#05b5c3;content:" •";font-weight:700}
.clp-row{display:flex;gap:.5rem}
.clp-row>input{flex:1;min-width:0}
.clp-browse{flex:none;white-space:nowrap}
.clp-field[hidden],.clp-picker[hidden],.clp-body[hidden],.clp-note[hidden],.clp-err[hidden],.clp-count[hidden],.clp-tagbox[hidden],.clp-foot[hidden],.clp-listwrap[hidden]{display:none}
.clp-build{display:flex;flex-direction:column;gap:.75rem;padding:.9rem}
.clp-build-head{align-items:center;display:flex;gap:.5rem}
.clp-build-head input{flex:none;height:1.05em;margin:0;width:1.05em}
.clp-build-head label{font-size:.95em;font-weight:600;margin:0}
.clp-listwrap{display:flex;flex-direction:column;gap:.6rem}
.clp-list{counter-reset:clp;display:flex;flex-direction:column;gap:.4rem;list-style:none;margin:0;padding:0}
.clp-li{align-items:center;background:var(--clp-surface);border-radius:6px;display:flex;gap:.4rem;padding:.35rem .6rem}
.clp-li::before{content:counter(clp) ".";counter-increment:clp;flex:none;min-width:1.5rem;opacity:.6}
.clp-li-name{flex:1;font-size:.9em;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.clp-li-name small{margin-left:.4rem;opacity:.65}
.clp-li .btn{flex:none;padding:.1rem .45rem}
.clp-li-edit{background:var(--clp-bg);outline:2px solid #05b5c3}
.clp-buildbtns{display:flex;flex-wrap:wrap;gap:.5rem}
.clp-taghead{align-items:center;display:flex;justify-content:space-between}
.clp-tagbox{border-top:1px solid var(--clp-border);display:flex;flex-direction:column;gap:.35rem;padding:.75rem 1.25rem}
.clp-tag{background:#1b1b2b;border-radius:6px;color:#f5f7ff;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:.82rem;margin:0;max-height:5.5em;overflow:auto;overflow-wrap:anywhere;padding:.6rem .75rem;white-space:pre-wrap}
.clp-err{color:var(--clp-err);font-size:.85em;margin:0}
.clp-foot{align-items:center;display:flex;flex-wrap:wrap;gap:8px;padding:0 1.25rem 1.25rem}
.clp-foot .btn{white-space:nowrap}
.clp-foot .clp-reset{margin-right:auto;padding-left:0;padding-right:0}
.clp-picker{padding-top:.25rem}
.clp-bar{align-items:center;display:flex;flex-wrap:wrap;gap:.5rem 1rem}
.clp-crumb{align-items:center;display:flex;flex:1;flex-wrap:wrap;font-size:.88em;gap:.25rem;min-width:0}
.clp-crumb button{background:none;border:0;color:var(--clp-link);cursor:pointer;padding:0}
.clp-crumb button:hover{text-decoration:underline}
.clp-crumb span{opacity:.5}
.clp-files{display:grid;gap:.6rem;grid-template-columns:repeat(auto-fill,minmax(120px,1fr))}
.clp-item{align-items:center;background:var(--clp-surface);border:1px solid transparent;border-radius:6px;color:inherit;cursor:pointer;display:flex;flex-direction:column;font:inherit;gap:.35rem;min-width:0;padding:.6rem .4rem}
.clp-item:hover{border-color:#05b5c3}
.clp-item:focus-visible{outline:2px solid #05b5c3;outline-offset:1px}
.clp-item.is-picked{border-color:#05b5c3;box-shadow:inset 0 0 0 1px #05b5c3}
.clp-item svg{height:40px;opacity:.75;width:40px}
.clp-item img{border-radius:4px;height:64px;object-fit:cover;width:100%}
.clp-item.clp-svgthumb img{object-fit:contain}
.clp-name{font-size:.8em;line-height:1.3;overflow:hidden;text-align:center;text-overflow:ellipsis;white-space:nowrap;width:100%}
.clp-status{color:var(--clp-muted);font-size:.9em;margin:0;padding:1.5rem 0;text-align:center}
.clp-status.is-error{color:var(--clp-err)}
.clp .btn-link{color:var(--clp-link)}
.clp .btn-outline-secondary{border-color:var(--clp-muted);color:var(--clp-fg)}
.clp .btn-outline-secondary:hover{background-color:var(--clp-surface)}
.clp .form-check-input:not(:checked){background-color:var(--clp-field);border-color:var(--clp-muted)}
.clp .form-control,.clp .form-select{background-color:var(--clp-field);border-color:var(--clp-border);color:var(--clp-fg)}
.clp .form-control::placeholder{color:var(--clp-muted);opacity:.8}
.clp label,.clp summary,.clp-head h3{color:var(--clp-fg)}
@media (max-width: 560px) {
  .clp-grid {
    grid-template-columns: 1fr;
  }
  .clp-foot .clp-reset {
    flex-basis: 100%;
    text-align: left;
  }
  .clp-foot .btn:not(.clp-reset) {
    flex: 1;
  }
}
@media (prefers-reduced-motion: reduce) {
  .clp-sec > summary::before {
    transition: none;
  }
}
`;

/* ------------------------------------------------------------------ helpers */

function escapeAttr(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function el(tag, className, text) {
    const node = document.createElement(tag);

    if (className) {
        node.className = className;
    }

    if (text !== undefined) {
        node.textContent = text;
    }

    return node;
}

function getFileExtension(value) {
    const clean = String(value || '').split('#')[0].split('?')[0];
    const name = clean.split('/').pop() || '';
    const dot = name.lastIndexOf('.');

    return dot === -1 ? '' : name.slice(dot + 1).toLowerCase();
}

function getFileName(value) {
    return (String(value || '').split('#')[0].split('?')[0].split('/').pop() || '').trim();
}

function isSafeUrl(value) {
    const lower = String(value).trim().toLowerCase();

    return !UNSAFE_URL_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

function joomlaText(key, fallback) {
    try {
        const text = window.Joomla?.Text?._?.(key);

        return text && text !== key ? text : fallback;
    } catch (err) {
        return fallback;
    }
}

function notify(message, isError) {
    try {
        window.Joomla.renderMessages({ [isError ? 'error' : 'message']: [message] });
    } catch (err) {
        // No message area on this page: nothing else to do.
    }
}

async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);

        return true;
    } catch (err) {
        const area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
        document.body.appendChild(area);
        area.select();
        let ok = false;

        try {
            ok = document.execCommand('copy');
        } catch (e) {
            ok = false;
        }

        area.remove();

        return ok;
    }
}

function injectStyle() {
    if (document.getElementById('clp-style')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'clp-style';
    style.textContent = CSS;
    document.head.appendChild(style);
}

function siteRootUrl(cfg) {
    try {
        return new URL(cfg.siteRoot || '../', window.location.href);
    } catch (err) {
        return new URL('../', window.location.href);
    }
}

function resolveUrl(value, cfg) {
    const v = String(value || '').trim();

    if (!v) {
        return '';
    }

    if (/^(https?:)?\/\//i.test(v)) {
        return v;
    }

    try {
        return new URL(v.replace(/^\/+/, ''), siteRootUrl(cfg)).href;
    } catch (err) {
        return '';
    }
}

const sizeCache = new Map();

/** Reads a file's natural size (null if it can't be loaded within a few seconds). */
function measure(url) {
    if (!url) {
        return Promise.resolve(null);
    }

    if (sizeCache.has(url)) {
        return Promise.resolve(sizeCache.get(url));
    }

    return new Promise((resolve) => {
        const img = new Image();
        const done = (value) => {
            sizeCache.set(url, value);
            resolve(value);
        };
        const timer = window.setTimeout(() => done(null), 5000);
        img.onload = () => {
            window.clearTimeout(timer);
            done(img.naturalWidth > 0 ? { w: img.naturalWidth, h: img.naturalHeight } : null);
        };
        img.onerror = () => {
            window.clearTimeout(timer);
            done(null);
        };
        img.src = url;
    });
}

/** images/a/b/x.jpg -> local-images:/a/b (the Media Manager's folder path), or '' if not under imagePath. */
function folderFor(value, imagePath) {
    const clean = String(value || '').trim().split('#')[0].split('?')[0].replace(/^\/+/, '');
    const prefix = `${imagePath}/`;

    if (!clean.startsWith(prefix)) {
        return '';
    }

    const rest = clean.slice(prefix.length).split('/');
    rest.pop();

    return `local-${imagePath}:/${rest.join('/')}`;
}

/* ----------------------------------------------------------- tag building */

const WM_MODES = [
    ['default', 'Site default'],
    ['text', 'Custom text'],
    ['image', 'Custom image'],
    ['none', 'No watermark on this image'],
];

/**
 * Builds one image's markup from its values.
 * Returns { html, problems } where problems maps a field name to a message; a field with a
 * problem is left out of the markup until it is fixed.
 */
function buildTag(item, shared, cfg) {
    const problems = {};
    const src = item.src.trim();

    if (src && !isSafeUrl(src)) {
        problems.src = "That kind of address isn't allowed in an image.";
    }

    if (!src || problems.src) {
        return { html: '', problems };
    }

    const caption = item.caption.trim();
    const useFigure = shared.figure && caption !== '';
    const alt = useFigure ? item.alt.trim() : (item.alt.trim() || caption);
    const attrs = [`src="${escapeAttr(src)}"`, `alt="${escapeAttr(alt)}"`];

    if (shared.dims && item.w > 0 && item.h > 0) {
        attrs.push(`width="${item.w}"`, `height="${item.h}"`, 'loading="lazy"');
    }

    attrs.push(`${cfg.attribute}="true"`);

    if (caption && !useFigure) {
        attrs.push(`${cfg.captionAttribute}="${escapeAttr(caption)}"`);
    }

    if (shared.group) {
        attrs.push(`${cfg.groupAttribute}="${escapeAttr(shared.group)}"`);
    }

    const highres = item.highres.trim();

    if (highres) {
        if (isSafeUrl(highres)) {
            attrs.push(`${cfg.highResAttribute}="${escapeAttr(highres)}"`);
        } else {
            problems.highres = "That kind of address isn't allowed.";
        }
    }

    if (item.srcset.trim()) {
        attrs.push(`${cfg.srcsetAttribute}="${escapeAttr(item.srcset.trim())}"`);
    }

    if (item.sizes.trim()) {
        attrs.push(`${cfg.sizesAttribute}="${escapeAttr(item.sizes.trim())}"`);
    }

    if (item.wmMode === 'text' && item.wmText.trim()) {
        attrs.push(`${cfg.watermarkAttribute}="${escapeAttr(item.wmText.trim())}"`);
    } else if (item.wmMode === 'none') {
        attrs.push(`${cfg.watermarkAttribute}="none"`);
    } else if (item.wmMode === 'image' && item.wmImage.trim()) {
        const image = item.wmImage.trim();

        if (!isSafeUrl(image)) {
            problems.wmimage = "That kind of address isn't allowed.";
        } else if (!WATERMARK_IMAGE_EXTENSIONS.includes(getFileExtension(image))) {
            problems.wmimage = 'Watermark images must be JPG or PNG.';
        } else {
            attrs.push(`${cfg.watermarkImageAttribute}="${escapeAttr(image)}"`);
        }
    }

    const img = `<img ${attrs.join(' ')}>`;

    return {
        html: useFigure ? `<figure>${img}<figcaption>${escapeAttr(caption)}</figcaption></figure>` : img,
        problems,
        figure: useFigure,
    };
}

/** Joins tags for insertion: bare <img> tags each go in their own <p>; figures stand alone. */
function joinTags(tags, several) {
    if (!several) {
        return tags[0].html;
    }

    return tags.map((tag) => (tag.figure ? tag.html : `<p>${tag.html}</p>`)).join('\n');
}

/* ----------------------------------------------------------- browse (API) */

function buildAjaxUrl(path) {
    const url = new URL('index.php', window.location.href);
    url.searchParams.set('option', 'com_ajax');
    url.searchParams.set('plugin', 'chaosloupeBrowse');
    url.searchParams.set('format', 'json');
    url.searchParams.set('path', path || '');

    return url.href;
}

function imagesRelative(value, cfg) {
    // "images/a/b.jpg", "/images/a/b.jpg#joomlaImage://…" or a full URL on this site -> "a/b.jpg"
    let v = String(value || '').trim().split('#')[0].split('?')[0];
    const root = siteRootUrl(cfg);

    if (/^(https?:)?\/\//i.test(v)) {
        if (!v.startsWith(root)) {
            return '';
        }

        v = v.slice(root.length);
    }

    v = v.replace(/^\/+/, '');

    if (!v.startsWith('images/')) {
        return '';
    }

    try {
        return decodeURIComponent(v.slice('images/'.length));
    } catch (err) {
        return '';
    }
}

const metaCache = new Map();

async function fetchTitle(relative) {
    if (metaCache.has(relative)) {
        return metaCache.get(relative);
    }

    const url = new URL('index.php', window.location.href);
    url.searchParams.set('option', 'com_ajax');
    url.searchParams.set('plugin', 'chaosloupeMeta');
    url.searchParams.set('format', 'json');
    url.searchParams.set('file', relative);

    let title = '';

    try {
        const response = await fetch(url.href, { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        const json = response.ok ? await response.json() : null;
        let data = json && json.success === true ? json.data : null;

        if (Array.isArray(data)) {
            [data] = data;
        }

        title = data && typeof data.title === 'string' ? data.title : '';
    } catch (err) {
        title = '';
    }

    metaCache.set(relative, title);

    return title;
}

async function fetchListing(path) {
    const response = await fetch(buildAjaxUrl(path), {
        credentials: 'same-origin',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
    });

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
    }

    const json = await response.json();

    if (!json || json.success !== true) {
        throw new Error((json && json.message) || 'Unexpected response');
    }

    // com_ajax collects results in an array, so "data" may be the object or a one-element array.
    let { data } = json;

    if (Array.isArray(data)) {
        [data] = data;
    }

    if (!data || typeof data !== 'object') {
        throw new Error('Unexpected response shape');
    }

    return data;
}

/* ------------------------------------------------------------ the popup */

const FOLDER_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';

// Remembered while the page stays open: the last folder opened per kind of file, and the last
// group name.
const lastFolder = Object.create(null);
let lastGroup = '';

const FIELD_DEFAULTS = {
    src: '', alt: '', caption: '', fig: false, highres: '', srcset: '', sizes: '',
    wmmode: 'default', wmtext: '', wmimage: '', group: '', dims: true,
};

const SECTIONS = {
    img: ['alt', 'caption', 'fig'],
    zoom: ['highres', 'srcset', 'sizes'],
    wm: ['wmmode', 'wmtext', 'wmimage'],
    opts: ['group', 'dims'],
};

function fieldHtml({ name, label, hint, browse, wide = true, placeholder = '', type = 'text' }) {
    const input = `<input id="clp-${name}" class="form-control form-control-sm" type="${type}" placeholder="${escapeAttr(placeholder)}" autocomplete="off">`;
    const control = browse
        ? `<div class="clp-row">${input}<button class="btn btn-sm btn-outline-secondary clp-browse" type="button" data-browse="${name}">Browse…</button></div>`
        : input;

    return `<div class="clp-field${wide ? ' clp-wide' : ''}" data-f="${name}">
        <label for="clp-${name}">${label}</label>${control}
        ${hint ? `<p class="clp-hint">${hint}</p>` : ''}
        <p class="clp-err" id="clp-${name}-err" hidden></p>
    </div>`;
}

function checkHtml({ name, label, hint, note }) {
    return `<div class="clp-field clp-wide clp-check" data-f="${name}">
        <input id="clp-${name}" class="form-check-input" type="checkbox">
        <label for="clp-${name}">${label}</label>
        ${hint ? `<p class="clp-hint">${hint}</p>` : ''}
        ${note ? `<p class="clp-note" id="clp-${name}-note" hidden>${note}</p>` : ''}
    </div>`;
}

function dialogHtml(cfg) {
    const features = (cfg && cfg.features) || {};
    const autoNote = features.shrinkray ? ' Shrinkray fills this in automatically when the page is shown; leave it empty unless you want to override it.' : '';
    const modes = WM_MODES.map(([value, text]) => `<option value="${value}">${text}</option>`).join('');

    return `
    <div class="clp-head"><h3 id="clp-title">Insert Chaos Loupe image</h3><button class="clp-x" type="button" aria-label="Close">×</button></div>
    <div class="clp-body" id="clp-form">
        <p class="clp-hint">Fill in the image, then Insert. Group names make several images open as one gallery in the viewer.</p>
        <div class="clp-build">
            <div class="clp-build-head"><input id="clp-gallery" class="form-check-input" type="checkbox"><label for="clp-gallery">Build a gallery (several images)</label></div>
            <div class="clp-listwrap" hidden>
                <p class="clp-hint">Fill in an image below and press Add. The images are inserted in this order, all with the gallery group name (set under Gallery and size).</p>
                <ol class="clp-list" aria-label="Gallery images"></ol>
                <div class="clp-buildbtns">
                    <button class="btn btn-sm btn-outline-secondary" type="button" data-act="add">Add to gallery</button>
                    <button class="btn btn-sm btn-outline-secondary" type="button" data-act="addmany">Pick several…</button>
                </div>
                <p class="clp-err" id="clp-list-err" hidden></p>
            </div>
        </div>
        <details class="clp-sec" data-sec="img" open>
            <summary>Image <span class="clp-count" hidden></span></summary>
            <div class="clp-grid">
                ${fieldHtml({ name: 'src', label: 'Image address <em>*</em>', hint: 'The image shown in the article. Browse opens the Media Manager.', browse: true, placeholder: 'images/…' })}
                ${fieldHtml({ name: 'alt', label: 'Alt text', hint: 'Describes the image for screen readers. If empty, the caption is used (not with the figure option).', wide: true })}
                ${features.altNudge ? '<div class="clp-field clp-wide"><p class="clp-note" id="clp-alt-nudge" hidden>No alt text or caption, so screen readers will skip this image. You can still insert it.</p></div>' : ''}
                ${fieldHtml({ name: 'caption', label: 'Caption', hint: 'Shown under the enlarged image in the viewer.', wide: true })}
                ${checkHtml({ name: 'fig', label: 'Wrap in &lt;figure&gt; with a visible &lt;figcaption&gt;', hint: 'The caption also shows under the image in the article. The viewer reads it from the figcaption.', note: 'Add a caption to use this. Until then the image is inserted without the figure.' })}
            </div>
        </details>
        <details class="clp-sec" data-sec="zoom">
            <summary>Zoom image <span class="clp-count" hidden></span></summary>
            <div class="clp-grid">
                ${fieldHtml({ name: 'highres', label: 'High-resolution address', hint: `Larger file used when zoomed. Empty means the image itself.${autoNote}`, browse: true, placeholder: 'Same as the image' })}
                ${fieldHtml({ name: 'srcset', label: 'Srcset', hint: `Candidate sizes, e.g. images/a-800.webp 800w, images/a-1600.webp 1600w.${autoNote}`, wide: true })}
                ${fieldHtml({ name: 'sizes', label: 'Sizes', hint: '', wide: true, placeholder: '100vw' })}
            </div>
        </details>
        <details class="clp-sec" data-sec="wm">
            <summary>Watermark <span class="clp-count" hidden></span></summary>
            <div class="clp-grid">
                <div class="clp-field clp-wide" data-f="wmmode">
                    <label for="clp-wmmode">Watermark for this image</label>
                    <select id="clp-wmmode" class="form-select form-select-sm">${modes}</select>
                    <p class="clp-hint">Site default follows the plugin's Watermark settings.</p>
                </div>
                ${fieldHtml({ name: 'wmtext', label: 'Watermark text', hint: '', placeholder: 'e.g. Photo by Jane Doe' })}
                ${fieldHtml({ name: 'wmimage', label: 'Watermark image', hint: 'JPG or PNG only.', browse: true, placeholder: 'images/logos/…' })}
            </div>
        </details>
        <details class="clp-sec" data-sec="opts" open>
            <summary>Gallery and size <span class="clp-count" hidden></span></summary>
            <div class="clp-grid">
                ${fieldHtml({ name: 'group', label: 'Gallery group', hint: 'Images with the same group name open as one gallery. Required for a gallery.', placeholder: 'e.g. summer-trip' })}
                ${checkHtml({ name: 'dims', label: 'Add width, height and lazy loading', hint: "Reads the file's size so the page doesn't jump while it loads." })}
            </div>
        </details>
    </div>
    <div class="clp-body clp-picker" id="clp-picker" hidden></div>
    <div class="clp-tagbox"><div class="clp-taghead"><span class="clp-hint" id="clp-tag-label">Your tag</span>${features.copyButton ? '<button class="btn btn-sm btn-outline-secondary" type="button" data-act="copy">Copy tag</button>' : ''}</div><pre class="clp-tag" id="clp-tag"></pre><p class="clp-err" id="clp-err" hidden></p></div>
    <div class="clp-foot">
        <button class="btn btn-link btn-sm clp-reset" type="button" data-act="reset">Reset</button>
        <button class="btn btn-outline-secondary" type="button" data-act="cancel">Cancel</button>
        <button class="btn btn-primary" type="button" data-act="insert" id="clp-insert">Insert</button>
    </div>`;
}

function openPopup(cfg) {
    injectStyle();

    return new Promise((resolve) => {
        const dlg = document.createElement('dialog');
        dlg.className = 'clp';
        dlg.setAttribute('aria-labelledby', 'clp-title');
        dlg.innerHTML = dialogHtml(cfg);
        document.body.appendChild(dlg);

        const $ = (id) => dlg.querySelector(`#clp-${id}`);
        const formView = $('form');
        const pickerView = $('picker');
        const tagBox = dlg.querySelector('.clp-tagbox');
        const foot = dlg.querySelector('.clp-foot');
        const listEl = dlg.querySelector('.clp-list');
        const listWrap = dlg.querySelector('.clp-listwrap');

        let items = [];
        let editIndex = null;
        let picker = null;
        let finished = false;
        let captionTouched = false;

        /* ---- field access ---- */
        const get = (name) => {
            const node = $(name);

            return node.type === 'checkbox' ? node.checked : node.value;
        };
        const set = (name, value) => {
            const node = $(name);

            if (node.type === 'checkbox') {
                node.checked = !!value;
            } else {
                node.value = value;
            }
        };
        const galleryOn = () => $('gallery').checked;

        const readItem = () => {
            const src = get('src').trim();
            const size = sizeCache.get(resolveUrl(src, cfg));

            return {
                src,
                alt: get('alt'),
                caption: get('caption'),
                highres: get('highres'),
                srcset: get('srcset'),
                sizes: get('sizes'),
                wmMode: get('wmmode'),
                wmText: get('wmtext'),
                wmImage: get('wmimage'),
                w: size ? size.w : 0,
                h: size ? size.h : 0,
            };
        };
        const readShared = () => ({
            figure: get('fig'),
            dims: get('dims'),
            group: get('group').trim(),
        });
        const clearItemFields = (keepSettings) => {
            ['src', 'alt', 'caption', 'highres', 'srcset'].forEach((name) => set(name, ''));
            captionTouched = false;

            if (!keepSettings) {
                ['sizes', 'wmtext', 'wmimage'].forEach((name) => set(name, ''));
                set('wmmode', 'default');
            }
        };

        const itemLabel = (item) => getFileName(item.src) || item.src;

        /* ---- errors ---- */
        const setFieldError = (name, message) => {
            const input = $(name);
            const err = $(`${name}-err`);

            if (input && input.classList) {
                input.classList.toggle('is-invalid', !!message);
            }

            if (err) {
                err.textContent = message || '';
                err.hidden = !message;
            }
        };
        const setMainError = (message) => {
            const err = $('err');
            err.textContent = message || '';
            err.hidden = !message;
        };

        /* ---- live preview, counts, notes ---- */
        const refresh = () => {
            const shared = readShared();
            const item = readItem();

            // wm sub-fields follow the mode
            const mode = get('wmmode');
            dlg.querySelector('[data-f="wmtext"]').hidden = mode !== 'text';
            dlg.querySelector('[data-f="wmimage"]').hidden = mode !== 'image';

            // changed markers and section counts
            Object.entries(SECTIONS).forEach(([key, names]) => {
                let changed = 0;

                names.forEach((name) => {
                    const isChanged = get(name) !== FIELD_DEFAULTS[name];
                    const wrap = dlg.querySelector(`[data-f="${name}"]`);
                    wrap.classList.toggle('clp-changed', isChanged);

                    if (isChanged) {
                        changed += 1;
                    }
                });

                const badge = dlg.querySelector(`[data-sec="${key}"] .clp-count`);
                badge.textContent = String(changed);
                badge.hidden = changed === 0;
            });

            // problems for the current form values
            const tag = buildTag(item, shared, cfg);
            ['src', 'highres', 'wmimage'].forEach((name) => setFieldError(name, tag.problems[name] || ''));
            $('fig-note').hidden = !(shared.figure && !item.caption.trim());

            const nudge = $('alt-nudge');

            if (nudge) {
                nudge.hidden = !(item.src && !item.alt.trim() && !item.caption.trim());
            }

            // preview strip
            const tags = items.map((entry) => buildTag(entry, shared, cfg)).filter((entry) => entry.html);

            if (galleryOn()) {
                const lines = tags.map((entry) => entry.html);

                if (tag.html && editIndex === null) {
                    lines.push(`${tag.html}   ← not added yet`);
                }

                $('tag-label').textContent = `Your gallery (${tags.length} image${tags.length === 1 ? '' : 's'})`;
                $('tag').textContent = lines.join('\n') || 'Add an image to start the gallery.';
            } else {
                $('tag-label').textContent = 'Your tag';
                $('tag').textContent = tag.html || 'Choose an image to see the tag.';
            }

            $('insert').textContent = galleryOn() ? 'Insert gallery' : 'Insert';
            dlg.querySelector('[data-act="add"]').textContent = editIndex === null ? 'Add to gallery' : 'Update image';
            setMainError('');
        };

        const renderList = () => {
            listEl.replaceChildren();

            items.forEach((item, index) => {
                const li = el('li', `clp-li${editIndex === index ? ' clp-li-edit' : ''}`);
                const name = el('span', 'clp-li-name', itemLabel(item));
                const detail = item.caption.trim() || item.alt.trim();

                if (detail) {
                    name.append(el('small', '', detail));
                }

                const mk = (text, label, act, disabled) => {
                    const b = el('button', 'btn btn-sm btn-outline-secondary', text);
                    b.type = 'button';
                    b.setAttribute('aria-label', `${label}: ${itemLabel(item)}`);
                    b.dataset.index = String(index);
                    b.dataset.act = act;
                    b.disabled = !!disabled;

                    return b;
                };

                li.append(
                    name,
                    mk('↑', 'Move up', 'up', index === 0),
                    mk('↓', 'Move down', 'down', index === items.length - 1),
                    mk('Edit', 'Edit', 'edit'),
                    mk('×', 'Remove', 'remove')
                );
                listEl.append(li);
            });
        };

        const showListError = (message) => {
            const err = $('list-err');
            err.textContent = message || '';
            err.hidden = !message;
        };

        /* ---- measuring ---- */
        let measureTimer = 0;
        const prefillCaption = async () => {
            const features = cfg.features || {};
            const requested = get('src');
            const relative = features.captionFile ? imagesRelative(requested, cfg) : '';

            if (!relative || captionTouched || get('caption').trim()) {
                return;
            }

            const title = await fetchTitle(relative);

            // Still the same image, and nothing typed into the caption meanwhile.
            if (finished || !title || get('src') !== requested || captionTouched || get('caption').trim()) {
                return;
            }

            set('caption', title);
            refresh();
        };

        const scheduleMeasure = () => {
            window.clearTimeout(measureTimer);
            measureTimer = window.setTimeout(async () => {
                const url = resolveUrl(get('src'), cfg);

                if (url && !sizeCache.has(url)) {
                    await measure(url);

                    if (!finished) {
                        refresh();
                    }
                }

                prefillCaption();
            }, 400);
        };

        /* ---- gallery list actions ---- */
        const addCurrent = async () => {
            const item = readItem();

            if (!item.src) {
                showListError('Choose an image first (the Image address is empty).');
                $('src').focus();

                return false;
            }

            if (!isSafeUrl(item.src)) {
                showListError("That kind of address isn't allowed in an image.");

                return false;
            }

            showListError('');

            if (!item.w) {
                const size = await measure(resolveUrl(item.src, cfg));
                item.w = size ? size.w : 0;
                item.h = size ? size.h : 0;
            }

            if (editIndex === null) {
                items.push(item);
            } else {
                items[editIndex] = item;
                editIndex = null;
            }

            clearItemFields(true);
            renderList();
            refresh();
            $('src').focus();

            return true;
        };

        const onListClick = (e) => {
            const btn = e.target.closest('button[data-index]');

            if (!btn) {
                return;
            }

            const index = Number(btn.dataset.index);

            if (btn.dataset.act === 'remove') {
                items.splice(index, 1);

                if (editIndex === index) {
                    editIndex = null;
                } else if (editIndex !== null && editIndex > index) {
                    editIndex -= 1;
                }
            } else if (btn.dataset.act === 'up' && index > 0) {
                [items[index - 1], items[index]] = [items[index], items[index - 1]];
                editIndex = null;
            } else if (btn.dataset.act === 'down' && index < items.length - 1) {
                [items[index + 1], items[index]] = [items[index], items[index + 1]];
                editIndex = null;
            } else if (btn.dataset.act === 'edit') {
                const item = items[index];
                set('src', item.src);
                set('alt', item.alt);
                set('caption', item.caption);
                set('highres', item.highres);
                set('srcset', item.srcset);
                set('sizes', item.sizes);
                set('wmmode', item.wmMode);
                set('wmtext', item.wmText);
                set('wmimage', item.wmImage);
                editIndex = index;
                $('src').focus();
            }

            renderList();
            refresh();
        };

        /* ---- views ---- */
        const showForm = () => {
            picker = null;
            pickerView.hidden = true;
            formView.hidden = false;
            tagBox.hidden = false;
            foot.hidden = false;
        };

        const showPicker = (state) => {
            picker = state;
            formView.hidden = true;
            pickerView.hidden = false;
            tagBox.hidden = true;
            foot.hidden = true;
            loadFolder(state.path);
        };

        const closePopup = (result) => {
            if (finished) {
                return;
            }

            finished = true;
            window.clearTimeout(measureTimer);

            if (dlg.open) {
                dlg.close();
            }

            dlg.remove();
            resolve(result);
        };

        /* ---- simple picker ---- */
        async function loadFolder(path) {
            const state = picker;

            if (!state) {
                return;
            }

            state.path = path;
            state.loading = true;
            state.error = null;
            renderPicker();

            try {
                const data = await fetchListing(path);

                if (picker !== state) {
                    return;
                }

                state.loading = false;
                state.folders = data.folders || [];
                state.files = data.files || [];
                state.truncated = !!data.truncated;
                state.path = typeof data.path === 'string' ? data.path : path;
                lastFolder[state.kind] = state.path;
            } catch (err) {
                if (picker !== state) {
                    return;
                }

                state.loading = false;
                state.error = err && err.message ? err.message : 'unknown error';
            }

            renderPicker();
        }

        function renderPicker() {
            const state = picker;
            pickerView.replaceChildren();

            if (!state) {
                return;
            }

            const bar = el('div', 'clp-bar');
            const back = el('button', 'btn btn-sm btn-outline-secondary', '← Back to the form');
            back.type = 'button';
            back.addEventListener('click', showForm);

            const crumb = el('nav', 'clp-crumb');
            crumb.setAttribute('aria-label', 'Folder');
            const segments = state.path ? state.path.split('/').filter(Boolean) : [];
            const rootBtn = el('button', '', 'images');
            rootBtn.type = 'button';
            rootBtn.addEventListener('click', () => loadFolder(''));
            crumb.append(rootBtn);
            segments.forEach((segment, index) => {
                crumb.append(el('span', '', '/'));
                const part = el('button', '', segment);
                part.type = 'button';
                part.addEventListener('click', () => loadFolder(segments.slice(0, index + 1).join('/')));
                crumb.append(part);
            });
            bar.append(back, crumb);

            if (state.multi) {
                const add = el('button', 'btn btn-sm btn-primary', `Add ${state.picked.size} selected`);
                add.type = 'button';
                add.disabled = state.picked.size === 0;
                add.addEventListener('click', addPicked);
                bar.append(add);
            }

            pickerView.append(bar);

            if (state.loading) {
                pickerView.append(el('p', 'clp-status', 'Loading…'));

                return;
            }

            if (state.error) {
                pickerView.append(el('p', 'clp-status is-error', `Couldn't load this folder (${state.error}). You can still type the address in the form.`));

                return;
            }

            if (!state.folders.length && !state.files.length) {
                pickerView.append(el('p', 'clp-status', 'This folder has no images or folders.'));

                return;
            }

            const grid = el('div', 'clp-files');

            state.folders.forEach((folder) => {
                const btn = el('button', 'clp-item');
                btn.type = 'button';
                btn.innerHTML = FOLDER_ICON;
                btn.append(el('span', 'clp-name', folder.name));
                btn.addEventListener('click', () => loadFolder(folder.path));
                grid.append(btn);
            });

            state.files.forEach((file) => {
                const isSvg = getFileExtension(file.name) === 'svg';
                const btn = el('button', `clp-item${isSvg ? ' clp-svgthumb' : ''}${state.picked.has(file.path) ? ' is-picked' : ''}`);
                btn.type = 'button';
                const thumb = document.createElement('img');
                thumb.loading = 'lazy';
                thumb.alt = '';
                thumb.src = file.url;
                btn.append(thumb, el('span', 'clp-name', file.name));
                btn.title = file.name;

                if (state.multi) {
                    btn.setAttribute('aria-pressed', state.picked.has(file.path) ? 'true' : 'false');
                }

                btn.addEventListener('click', () => {
                    if (state.multi) {
                        if (state.picked.has(file.path)) {
                            state.picked.delete(file.path);
                        } else {
                            state.picked.set(file.path, file);
                        }

                        renderPicker();

                        return;
                    }

                    state.onPick(`${PICKER_ROOT}${file.path}`);
                    showForm();
                    $(state.target).focus();
                });
                grid.append(btn);
            });

            pickerView.append(grid);

            if (state.truncated) {
                pickerView.append(el('p', 'clp-hint', 'Showing the first files only. Open a subfolder to see the rest.'));
            }
        }

        async function addPicked() {
            const state = picker;

            if (!state || !state.picked.size) {
                return;
            }

            const files = Array.from(state.picked.values());
            showForm();

            for (const file of files) {
                const src = `${PICKER_ROOT}${file.path}`;
                const size = await measure(resolveUrl(src, cfg));
                items.push({
                    src, alt: '', caption: '', highres: '', srcset: '', sizes: '',
                    wmMode: 'default', wmText: '', wmImage: '', w: size ? size.w : 0, h: size ? size.h : 0,
                });
            }

            renderList();
            refresh();
        }

        const startPicker = (target, kind, multi) => {
            const field = target === 'src' ? 'src' : target;
            const current = multi ? '' : get(field);
            let start = lastFolder[kind];

            if (!start && current.startsWith(PICKER_ROOT)) {
                start = current.slice(PICKER_ROOT.length).split('/').slice(0, -1).join('/');
            }

            showPicker({
                kind,
                target: field,
                multi: !!multi,
                picked: new Map(),
                path: start || '',
                loading: true,
                error: null,
                folders: [],
                files: [],
                truncated: false,
                onPick: (value) => {
                    set(field, value);
                    refresh();

                    if (field === 'src') {
                        scheduleMeasure();
                    }
                },
            });
        };

        /* ---- Media Manager ---- */
        const mmEnabled = () => !!(cfg.mediaManager && cfg.mediaManager.url && cfg.mediaManager.imagePath);

        const fileFromDetail = async (detail) => {
            // detail.path looks like local-images:/folder/file.jpg
            const match = /^local-([^:]+):\/(.*)$/.exec(detail.path || '');

            if (match) {
                return `${match[1]}/${match[2]}`;
            }

            // Another filesystem adapter: ask Joomla for the file's URL.
            const api = window.Joomla?.getOptions?.('media-picker-api', {})?.apiBaseUrl || 'index.php?option=com_media&format=json';
            const url = new URL(api, window.location.href);
            url.searchParams.set('task', 'api.files');
            url.searchParams.set('url', 'true');
            url.searchParams.set('path', detail.path);
            url.searchParams.set('mediatypes', '0');
            const token = window.Joomla?.getOptions?.('csrf.token');

            if (token) {
                url.searchParams.set(token, '1');
            }

            const response = await fetch(url, { credentials: 'same-origin' });
            const json = await response.json();
            const resolved = json && json.success && json.data && json.data[0] && json.data[0].url;

            if (!resolved) {
                throw new Error('No URL for that file');
            }

            const root = siteRootUrl(cfg).href;

            return resolved.startsWith(root) ? resolved.slice(root.length) : resolved;
        };

        const openMediaManager = async (target, kind, button) => {
            let JoomlaDialog;

            try {
                const mod = await import('joomla.dialog');
                JoomlaDialog = mod.default || mod.JoomlaDialog;
            } catch (err) {
                JoomlaDialog = null;
            }

            if (!JoomlaDialog) {
                startPicker(target, kind, false);

                return;
            }

            const { imagePath } = cfg.mediaManager;
            const url = String(cfg.mediaManager.url).replace(/&amp;/g, '&');
            const mainSrc = get('src');
            const folder = folderFor(get(target), imagePath)
                || lastFolder[`mm-${kind}`]
                || folderFor(mainSrc, imagePath)
                || `local-${imagePath}:/`;
            const src = `${url}${url.includes('?') ? '&' : '?'}path=${encodeURIComponent(folder)}`;
            let selected = null;

            const onSelected = (e) => {
                selected = e.detail && e.detail.path ? e.detail : null;
            };

            const dialog = new JoomlaDialog({
                popupType: 'iframe',
                src,
                textHeader: kind === 'wm' ? 'Choose a watermark image' : 'Choose an image',
                width: '1280px',
                height: '760px',
                popupButtons: [
                    {
                        label: joomlaText('JSELECT', 'Select'),
                        className: 'button button-success btn btn-success',
                        location: 'header',
                        onClick: async () => {
                            if (!selected || selected.type !== 'file') {
                                return;
                            }

                            try {
                                const value = await fetchValue(selected);
                                lastFolder[`mm-${kind}`] = folderFor(value, imagePath);
                                set(target, value);
                                refresh();

                                if (target === 'src') {
                                    scheduleMeasure();
                                }

                                dialog.close();
                            } catch (err) {
                                notify("Couldn't get that file's address. Try the simple picker.", true);
                            }
                        },
                    },
                    {
                        label: 'Simple picker',
                        className: 'button btn btn-outline-secondary',
                        location: 'header',
                        onClick: () => {
                            dialog.close();
                            startPicker(target, kind, false);
                        },
                    },
                    {
                        label: '',
                        ariaLabel: joomlaText('JCLOSE', 'Close'),
                        className: 'button-close btn-close',
                        data: { buttonClose: '', dialogClose: '' },
                        location: 'header',
                    },
                ],
            });

            const fetchValue = (detail) => fileFromDetail(detail);

            dialog.classList.add('joomla-dialog-media-field');
            document.addEventListener('onMediaFileSelected', onSelected);
            dialog.show();

            try {
                window.Joomla.Modal.setCurrent(dialog);
            } catch (err) {
                // Older Joomla builds without Modal.setCurrent: the dialog still works.
            }

            dialog.addEventListener('joomla-dialog:close', () => {
                document.removeEventListener('onMediaFileSelected', onSelected);

                try {
                    window.Joomla.Modal.setCurrent(null);
                    window.Joomla.selectedMediaFile = {};
                } catch (err) {
                    // see above
                }

                dialog.destroy();

                if (button && button.isConnected && !picker) {
                    button.focus();
                }
            });
        };

        const onBrowse = (e) => {
            const btn = e.target.closest('[data-browse]');

            if (!btn) {
                return;
            }

            const target = btn.dataset.browse;
            const kind = target === 'wmimage' ? 'wm' : 'img';

            if (mmEnabled()) {
                openMediaManager(target, kind, btn);
            } else {
                startPicker(target, kind, false);
            }
        };

        /* ---- insert ---- */
        const doInsert = async () => {
            const shared = readShared();
            setMainError('');

            if (galleryOn()) {
                if (get('src').trim() && editIndex === null) {
                    const added = await addCurrent();

                    if (!added) {
                        return;
                    }
                } else if (editIndex !== null) {
                    await addCurrent();
                }

                if (!items.length) {
                    setMainError('Add at least one image to the gallery.');

                    return;
                }

                if (!shared.group) {
                    setFieldError('group', 'Enter a gallery group name.');
                    dlg.querySelector('[data-sec="opts"]').open = true;
                    $('group').focus();
                    setMainError('A gallery needs a group name so the images open together.');

                    return;
                }

                lastGroup = shared.group;

                if (shared.dims) {
                    for (const item of items) {
                        if (!item.w) {
                            const size = await measure(resolveUrl(item.src, cfg));
                            item.w = size ? size.w : 0;
                            item.h = size ? size.h : 0;
                        }
                    }
                }

                const tags = items.map((item) => buildTag(item, shared, cfg)).filter((tag) => tag.html);
                const bad = items.find((item) => Object.keys(buildTag(item, shared, cfg).problems).length);

                if (bad) {
                    setMainError(`Fix the problem with ${itemLabel(bad)} first (use Edit).`);

                    return;
                }

                closePopup({ markup: joinTags(tags, tags.length > 1) });

                return;
            }

            const item = readItem();

            if (!item.src) {
                setFieldError('src', 'Enter or choose an image address.');
                dlg.querySelector('[data-sec="img"]').open = true;
                $('src').focus();

                return;
            }

            if (shared.dims && !item.w) {
                const size = await measure(resolveUrl(item.src, cfg));
                item.w = size ? size.w : 0;
                item.h = size ? size.h : 0;
            }

            const tag = buildTag(item, shared, cfg);

            if (!tag.html || Object.keys(tag.problems).length) {
                setMainError('Fix the highlighted fields first.');

                return;
            }

            if (shared.group) {
                lastGroup = shared.group;
            }

            closePopup({ markup: tag.html });
        };

        const reset = () => {
            Object.entries(FIELD_DEFAULTS).forEach(([name, value]) => set(name, value));
            items = [];
            editIndex = null;
            captionTouched = false;
            $('gallery').checked = false;
            listWrap.hidden = true;
            showListError('');
            renderList();
            refresh();
            $('src').focus();
        };

        const copyTag = async (button) => {
            const shared = readShared();
            const list = galleryOn() ? items.map((entry) => buildTag(entry, shared, cfg)) : [buildTag(readItem(), shared, cfg)];
            const valid = list.filter((entry) => entry.html);

            if (!valid.length) {
                setMainError('Nothing to copy yet. Choose an image first.');

                return;
            }

            const ok = await copyToClipboard(joinTags(valid, galleryOn()));
            const label = button.textContent;
            button.textContent = ok ? 'Copied' : 'Copy failed';
            window.setTimeout(() => { button.textContent = label; }, 1500);
        };

        /* ---- wiring ---- */
        dlg.addEventListener('click', (e) => {
            const act = e.target.closest('[data-act]');

            if (e.target.closest('.clp-x')) {
                closePopup(null);
            } else if (act && !act.dataset.index) {
                switch (act.dataset.act) {
                    case 'cancel': closePopup(null); break;
                    case 'insert': doInsert(); break;
                    case 'reset': reset(); break;
                    case 'copy': copyTag(act); break;
                    case 'add': addCurrent(); break;
                    case 'addmany':
                        startPicker('src', 'img', true);
                        break;
                    default: break;
                }
            }
        });
        listEl.addEventListener('click', onListClick);
        dlg.addEventListener('click', onBrowse);
        dlg.addEventListener('input', (e) => {
            if (e.target && e.target.id === 'clp-caption') {
                captionTouched = true;
            }

            refresh();

            if (document.activeElement && document.activeElement.id === 'clp-src') {
                scheduleMeasure();
            }
        });
        dlg.addEventListener('change', refresh);
        $('gallery').addEventListener('change', () => {
            listWrap.hidden = !galleryOn();

            if (galleryOn()) {
                dlg.querySelector('[data-sec="opts"]').open = true;
            }

            refresh();
        });
        dlg.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.target.matches('input.form-control')) {
                e.preventDefault();

                if (galleryOn()) {
                    addCurrent();
                } else {
                    doInsert();
                }
            }
        });

        // Escape: leaves the picker first, then closes the popup.
        dlg.addEventListener('cancel', (e) => {
            e.preventDefault();

            if (picker) {
                showForm();
            } else {
                closePopup(null);
            }
        });
        dlg.addEventListener('close', () => closePopup(null));

        set('dims', FIELD_DEFAULTS.dims);

        if (lastGroup) {
            set('group', lastGroup);
        }

        renderList();
        refresh();
        dlg.showModal();
        $('src').focus();
    });
}

JoomlaEditorButton.registerAction('chaosloupe-insert', async (editor, options) => {
    const cfg = { ...DEFAULTS, ...(options || {}) };
    const result = await openPopup(cfg);

    if (!result) {
        return;
    }

    try {
        editor.replaceSelection(result.markup);
    } catch (err) {
        // The editor changed or lost focus while the popup was open. Keep the work: copy the
        // markup so it can be pasted into the source view.
        // eslint-disable-next-line no-console
        console.error('[chaosloupe-insert] Failed to insert into the editor:', err);
        const copied = await copyToClipboard(result.markup);
        notify(
            copied
                ? "Couldn't insert the image automatically. The markup was copied to your clipboard: paste it into the source view."
                : "Couldn't insert the image markup. Please try again.",
            true
        );
    }
});
