/**
 * Chaos Loupe editor button - custom insert action.
 *
 * Registered via Joomla's editor-api module (see PHP class docblock for
 * confidence notes on how this is wired up). Opens a small self-contained
 * form, then inserts an <img> tag carrying the data-attributes the
 * plg_system_chaosloupe front-end viewer looks for.
 *
 * Scope note: this inserts a NEW image. It does not read an existing
 * selection to augment an image already in the article - that would need
 * a documented way to read the editor's current selection HTML, which
 * this plugin doesn't rely on since it wasn't confirmed. If your workflow
 * is "I already inserted a photo, now tag it," the simplest path today is
 * to delete it and re-insert it through this button instead.
 *
 * The "Browse" picker fetches file listings from the system plugin's
 * com_ajax endpoint (onAjaxChaosloupeBrowse) rather than Joomla's native
 * Media Manager widget - see that PHP method's docblock for why. It
 * degrades gracefully: any fetch failure just leaves manual URL entry as
 * the way to fill the field, exactly as it worked before this existed.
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
};

// Script-bearing schemes have no legitimate business in an <img src>.
// Browsers largely block javascript: there anyway, but there's no reason
// to rely on that alone rather than catching it before it's inserted.
const UNSAFE_URL_SCHEMES = ['javascript:', 'vbscript:', 'data:text/html'];

// Same restriction, and same reason, as the global/per-image watermark
// image field in the system plugin: canvas compositing for watermarked
// downloads doesn't reliably support other formats.
const WATERMARK_IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png'];

function escapeAttr(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function isSafeImageUrl(value) {
    const lower = value.trim().toLowerCase();
    return !UNSAFE_URL_SCHEMES.some((scheme) => lower.startsWith(scheme));
}

function getFileExtension(value) {
    const clean = value.split('?')[0].split('#')[0];
    const parts = clean.split('/');
    const filename = parts[parts.length - 1] || '';
    const dotIndex = filename.lastIndexOf('.');
    return dotIndex === -1 ? '' : filename.slice(dotIndex + 1).toLowerCase();
}

function fieldHtml(id, label, placeholder, required, browsable) {
    const browseButton = browsable
        ? `<button type="button" class="cl-btn-browse" data-browse-target="${id}">Browse…</button>`
        : '';

    return `
        <label class="cl-field">
            <span>${label}${required ? ' <em>*</em>' : ''}</span>
            <span class="cl-field-row">
                <input type="text" id="${id}" placeholder="${placeholder}" ${required ? 'required' : ''} aria-describedby="${id}-error" />
                ${browseButton}
            </span>
            <span class="cl-field-error" id="${id}-error" role="alert"></span>
        </label>
    `;
}

/**
 * Keeps Tab/Shift+Tab cycling within the modal's own focusable elements
 * instead of leaking focus out to the editor page behind it - the same
 * fix already applied to the main viewer's modal, which this one had
 * missed.
 */
function trapFocus(container, e) {
    if (e.key !== 'Tab') {
        return;
    }

    const focusable = Array.from(
        container.querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]):not([hidden]), [href], [tabindex]:not([tabindex="-1"])')
    );

    if (!focusable.length) {
        return;
    }

    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;

    if (e.shiftKey && (active === first || !container.contains(active))) {
        e.preventDefault();
        last.focus();
    } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
    }
}

function showFieldError(input, message) {
    const errorEl = document.getElementById(`${input.id}-error`);
    input.classList.add('is-invalid');

    if (errorEl) {
        errorEl.textContent = message;
    }
}

function clearFieldError(input) {
    const errorEl = document.getElementById(`${input.id}-error`);
    input.classList.remove('is-invalid');

    if (errorEl) {
        errorEl.textContent = '';
    }
}

/**
 * Small transient notification, independent of the insert modal (which
 * is already closed by the time success/failure of the actual editor
 * insertion is known - the modal resolves a promise on "Insert", the
 * real editor.replaceSelection() call happens afterward). Same visual
 * language as the modal, but its own element so it isn't tied to the
 * modal's lifecycle.
 */
function showToast(message, isError) {
    const toast = document.createElement('div');
    toast.className = `cl-editor-toast${isError ? ' is-error' : ''}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    document.body.appendChild(toast);

    window.requestAnimationFrame(() => toast.classList.add('is-visible'));

    const duration = isError ? 5000 : 2200;

    window.setTimeout(() => {
        toast.classList.remove('is-visible');
        window.setTimeout(() => toast.remove(), 250);
    }, duration);
}

async function copyToClipboardSafe(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (err) {
            // Fall through to the legacy method below.
        }
    }

    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    } catch (err) {
        return false;
    }
}

/**
 * Builds the com_ajax URL for the browse endpoint. Relative to the
 * CURRENT admin page's own URL (this script only ever runs in the
 * article editor, which is always under /administrator/), so this
 * correctly handles a subdirectory Joomla install automatically without
 * needing to know or guess the site's base path.
 */
function buildAjaxUrl(path) {
    const url = new URL('index.php', window.location.href);
    url.searchParams.set('option', 'com_ajax');
    url.searchParams.set('plugin', 'chaosloupeBrowse');
    url.searchParams.set('format', 'json');
    url.searchParams.set('path', path || '');
    return url.href;
}

async function fetchBrowseListing(path) {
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

    // com_ajax's addResult() collects results as an array, designed for
    // multiple plugins potentially answering the same event - since
    // exactly one plugin answers this one, "data" might come back as the
    // object directly, or as a one-element array wrapping it, depending
    // on how the framework normalizes a single result. Not confirmed
    // which without a live install (the fix that made this endpoint
    // return real data at all - addResult() instead of a bare return -
    // was itself only confirmed via a live install's raw JSON response),
    // so this handles both shapes rather than assuming one.
    let data = json.data;

    if (Array.isArray(data)) {
        [data] = data;
    }

    if (!data || typeof data !== 'object') {
        throw new Error('Unexpected response shape');
    }

    return data;
}

/**
 * Renders the browse panel's current state (loading / error / empty /
 * listing) using DOM APIs and textContent throughout, not innerHTML
 * string interpolation, for the parts that come from the server
 * (filenames, folder names). Those are already constrained to real
 * filesystem entries under images/ by the PHP side, but rendering them
 * safely costs nothing and removes any dependency on that being the only
 * line of defense.
 */
function renderBrowsePanel(panel, state, handlers) {
    panel.innerHTML = '';

    const header = document.createElement('div');
    header.className = 'cl-browse-header';

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'cl-btn cl-btn-cancel';
    backBtn.textContent = '\u2190 Back';
    backBtn.addEventListener('click', handlers.onBack);
    header.appendChild(backBtn);

    const breadcrumb = document.createElement('span');
    breadcrumb.className = 'cl-browse-breadcrumb';
    breadcrumb.textContent = `images/${state.path || ''}`;
    header.appendChild(breadcrumb);

    panel.appendChild(header);

    if (state.loading) {
        const status = document.createElement('p');
        status.className = 'cl-browse-status';
        status.textContent = 'Loading\u2026';
        panel.appendChild(status);
        return;
    }

    if (state.error) {
        const status = document.createElement('p');
        status.className = 'cl-browse-status is-error';
        status.textContent = `Couldn't load files: ${state.error}. You can still type a path in the field.`;
        panel.appendChild(status);
        return;
    }

    const folders = state.folders || [];
    const files = state.files || [];

    if (folders.length === 0 && files.length === 0) {
        const status = document.createElement('p');
        status.className = 'cl-browse-status';
        status.textContent = 'No images in this folder.';
        panel.appendChild(status);
        return;
    }

    const grid = document.createElement('div');
    grid.className = 'cl-browse-grid';

    if (state.path) {
        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'cl-browse-item cl-browse-folder';
        const parentPath = state.path.split('/').slice(0, -1).join('/');
        upBtn.addEventListener('click', () => handlers.onNavigate(parentPath));

        const icon = document.createElement('span');
        icon.className = 'cl-browse-icon';
        icon.textContent = '\u{1F4C1}';
        const label = document.createElement('span');
        label.className = 'cl-browse-label';
        label.textContent = '..';

        upBtn.append(icon, label);
        grid.appendChild(upBtn);
    }

    folders.forEach((folder) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cl-browse-item cl-browse-folder';
        btn.addEventListener('click', () => handlers.onNavigate(folder.path));

        const icon = document.createElement('span');
        icon.className = 'cl-browse-icon';
        icon.textContent = '\u{1F4C1}';
        const label = document.createElement('span');
        label.className = 'cl-browse-label';
        label.textContent = folder.name;

        btn.append(icon, label);
        grid.appendChild(btn);
    });

    files.forEach((file) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cl-browse-item cl-browse-file';
        btn.addEventListener('click', () => handlers.onSelect(file));

        const thumb = document.createElement('img');
        thumb.src = file.url;
        thumb.alt = '';
        thumb.loading = 'lazy';
        const label = document.createElement('span');
        label.className = 'cl-browse-label';
        label.textContent = file.name;

        btn.append(thumb, label);
        grid.appendChild(btn);
    });

    panel.appendChild(grid);

    if (state.truncated) {
        const note = document.createElement('p');
        note.className = 'cl-browse-status';
        note.textContent = 'Showing the first 200 files in this folder.';
        panel.appendChild(note);
    }
}

/**
 * Remembered across multiple opens of the modal within the same page
 * load (i.e. while still editing the same article, without a reload) -
 * not persisted beyond that, so a fresh page load starts clean rather
 * than carrying state from a previous, possibly unrelated editing
 * session.
 *
 * Folder memory is kept PER TARGET FIELD rather than as one shared
 * value: a watermark logo very plausibly lives in a completely
 * different folder than content photos (e.g. images/logos/ vs.
 * images/articles/), so sharing one "last folder" across all three
 * browsable fields would make browsing for a watermark image
 * immediately after browsing for a photo more annoying, not less.
 */
const lastBrowsePathByField = Object.create(null);
let lastGroupValue = '';

function openModal() {
    return new Promise((resolve) => {
        const backdrop = document.createElement('div');
        backdrop.className = 'cl-insert-backdrop';
        backdrop.innerHTML = `
            <div class="cl-insert-modal" role="dialog" aria-modal="true" aria-label="Insert Chaos Loupe image">
                <button type="button" class="cl-btn-close" data-action="cancel" aria-label="Close">&times;</button>
                <div class="cl-form-view">
                    <h2>Insert enlargeable image</h2>
                    ${fieldHtml('cl-src', 'Image URL', 'images/articles/photo--500.jpg', true, true)}
                    ${fieldHtml('cl-caption', 'Caption', 'Optional caption text', false, false)}
                    ${fieldHtml('cl-group', 'Gallery group', 'Optional, e.g. vacation-2026', false, false)}
                    ${fieldHtml('cl-highres', 'High-res / zoom source URL', 'images/articles/photo--1500.jpg', false, true)}
                    <details class="cl-advanced">
                        <summary>Advanced: responsive images &amp; watermark</summary>
                        <div class="cl-advanced-grid">
                            ${fieldHtml('cl-srcset', 'Responsive srcset', 'e.g. med.jpg 800w, large.jpg 1600w, xl.jpg 2400w', false, false)}
                            ${fieldHtml('cl-sizes', 'Responsive sizes', 'e.g. 90vw (pairs with srcset above)', false, false)}
                            <label class="cl-field">
                                <span>Watermark text</span>
                                <input type="text" id="cl-watermark" placeholder="e.g. Photo by Jane Doe" />
                                <span class="cl-field-error" id="cl-watermark-error" role="alert"></span>
                            </label>
                            ${fieldHtml('cl-watermark-image', 'Watermark image (JPG/PNG only)', 'images/logos/jane-doe.png', false, true)}
                        </div>
                    </details>
                    <div class="cl-insert-actions">
                        <button type="button" class="cl-btn cl-btn-cancel" data-action="cancel">Cancel</button>
                        <button type="button" class="cl-btn cl-btn-insert" data-action="insert">Insert</button>
                    </div>
                </div>
                <div class="cl-browse-panel" hidden></div>
            </div>
        `;

        document.body.appendChild(backdrop);

        const modal = backdrop.querySelector('.cl-insert-modal');
        const formView = backdrop.querySelector('.cl-form-view');
        const browsePanel = backdrop.querySelector('.cl-browse-panel');
        const srcInput = backdrop.querySelector('#cl-src');
        const groupInput = backdrop.querySelector('#cl-group');
        const watermarkImageInput = backdrop.querySelector('#cl-watermark-image');

        // Pre-filled, not locked - still just a normal editable field, so
        // switching to a different gallery (or clearing it entirely) for
        // this particular image is one click away, not a fight against
        // the remembered value.
        if (lastGroupValue) {
            groupInput.value = lastGroupValue;
        }

        window.requestAnimationFrame(() => srcInput.focus());

        let browseTargetInput = null;

        const browseState = { path: '', loading: false, error: null, folders: [], files: [], truncated: false };

        function showBrowsePanel() {
            formView.hidden = true;
            browsePanel.hidden = false;
        }

        function showFormView() {
            browsePanel.hidden = true;
            formView.hidden = false;
        }

        async function loadBrowsePath(path) {
            browseState.path = path;
            browseState.loading = true;
            browseState.error = null;
            renderBrowsePanel(browsePanel, browseState, browseHandlers);

            try {
                const data = await fetchBrowseListing(path);
                browseState.loading = false;
                browseState.folders = data.folders || [];
                browseState.files = data.files || [];
                browseState.truncated = !!data.truncated;
                // Server's own idea of the path (e.g. normalized) wins,
                // in case anything about the requested value got adjusted.
                browseState.path = typeof data.path === 'string' ? data.path : path;

                // Remembered per target field (see the comment on
                // lastBrowsePathByField above) so the next time Browse is
                // clicked - for this same field, whether on this image or
                // the next one inserted in the same session - it resumes
                // here instead of starting back at the root every time.
                if (browseTargetInput) {
                    lastBrowsePathByField[browseTargetInput.id] = browseState.path;
                }
            } catch (err) {
                browseState.loading = false;
                browseState.error = err && err.message ? err.message : 'unknown error';
            }

            renderBrowsePanel(browsePanel, browseState, browseHandlers);
        }

        const browseHandlers = {
            onNavigate: (path) => loadBrowsePath(path),
            onSelect: (file) => {
                if (browseTargetInput) {
                    // file.path is relative to the images/ folder itself
                    // (e.g. "feline/tati/photo.jpg"), not the site root -
                    // that's deliberate, since the same field is also used
                    // for server-side folder navigation, where it needs to
                    // stay relative to images/ for the PHP side's path
                    // resolution to work. But a SELECTED file is being
                    // inserted into HTML here, not navigated with, and the
                    // site's actual markup convention expects the images/
                    // prefix included (matching the PHP browse endpoint's
                    // own hardcoded root - see its README for why that's
                    // hardcoded rather than configurable).
                    browseTargetInput.value = `images/${file.path}`;
                    clearFieldError(browseTargetInput);
                }
                showFormView();
                (browseTargetInput || srcInput).focus();
            },
            onBack: () => showFormView(),
        };

        const onKeydown = (e) => {
            if (e.key === 'Escape') {
                if (!browsePanel.hidden) {
                    showFormView();
                    return;
                }
                close(null);
                return;
            }

            trapFocus(modal, e);
        };

        function close(result) {
            backdrop.remove();
            document.removeEventListener('keydown', onKeydown);
            resolve(result);
        }

        document.addEventListener('keydown', onKeydown);

        backdrop.addEventListener('click', (e) => {
            if (e.target === backdrop) {
                close(null);
                return;
            }

            const browseBtn = e.target.closest('[data-browse-target]');

            if (browseBtn) {
                browseTargetInput = backdrop.querySelector(`#${browseBtn.dataset.browseTarget}`);
                showBrowsePanel();
                loadBrowsePath(lastBrowsePathByField[browseTargetInput.id] || '');
                return;
            }

            const action = e.target.closest('[data-action]')?.dataset.action;

            if (action === 'cancel') {
                close(null);
            } else if (action === 'insert') {
                const src = srcInput.value.trim();
                clearFieldError(srcInput);

                if (!src) {
                    showFieldError(srcInput, 'An image URL is required.');
                    srcInput.focus();
                    return;
                }

                if (!isSafeImageUrl(src)) {
                    showFieldError(srcInput, "That doesn't look like a valid image URL.");
                    srcInput.focus();
                    return;
                }

                const watermarkImage = watermarkImageInput.value.trim();
                clearFieldError(watermarkImageInput);

                if (watermarkImage && !WATERMARK_IMAGE_EXTENSIONS.includes(getFileExtension(watermarkImage))) {
                    showFieldError(watermarkImageInput, 'Watermark image must be a JPG or PNG file.');
                    watermarkImageInput.focus();
                    return;
                }

                const group = groupInput.value.trim();

                // Only overwrite the remembered value when a group was
                // actually used - otherwise inserting one standalone image
                // with no group in between gallery images would wipe the
                // memory for the next one, which isn't what "remember the
                // last gallery name" should mean in practice.
                if (group) {
                    lastGroupValue = group;
                }

                close({
                    src,
                    caption: backdrop.querySelector('#cl-caption').value.trim(),
                    group,
                    highres: backdrop.querySelector('#cl-highres').value.trim(),
                    srcset: backdrop.querySelector('#cl-srcset').value.trim(),
                    sizes: backdrop.querySelector('#cl-sizes').value.trim(),
                    watermark: backdrop.querySelector('#cl-watermark').value.trim(),
                    watermarkImage,
                });
            }
        });
    });
}

JoomlaEditorButton.registerAction('chaosloupe-insert', async (editor, options) => {
    const cfg = { ...DEFAULTS, ...(options || {}) };
    const data = await openModal();

    if (!data) {
        return;
    }

    const attrs = [
        `src="${escapeAttr(data.src)}"`,
        `${cfg.attribute}="true"`,
    ];

    if (data.caption) {
        attrs.push(`${cfg.captionAttribute}="${escapeAttr(data.caption)}"`);
    }

    if (data.group) {
        attrs.push(`${cfg.groupAttribute}="${escapeAttr(data.group)}"`);
    }

    if (data.highres) {
        attrs.push(`${cfg.highResAttribute}="${escapeAttr(data.highres)}"`);
    }

    if (data.srcset) {
        attrs.push(`${cfg.srcsetAttribute}="${escapeAttr(data.srcset)}"`);
    }

    if (data.sizes) {
        attrs.push(`${cfg.sizesAttribute}="${escapeAttr(data.sizes)}"`);
    }

    // Image override takes precedence over text at view time (see the
    // viewer's getEffectiveWatermark()), so both can be inserted here
    // without conflict - whichever the viewer ends up using is decided
    // there, not here.
    if (data.watermarkImage) {
        attrs.push(`${cfg.watermarkImageAttribute}="${escapeAttr(data.watermarkImage)}"`);
    }

    if (data.watermark) {
        attrs.push(`${cfg.watermarkAttribute}="${escapeAttr(data.watermark)}"`);
    }

    attrs.push(`alt="${escapeAttr(data.caption || '')}"`);

    const markup = `<img ${attrs.join(' ')}>`;

    // The modal already closed (it resolves a promise on "Insert"; this
    // is the actual editor insertion, happening after that). If this
    // throws - stale editor context, focus changed during the async gap
    // while the modal was open - the visitor would otherwise see the
    // modal simply vanish with nothing inserted and no idea why. Recover
    // by copying the generated markup to the clipboard instead of losing
    // their work: for a CodeMirror/raw-HTML workflow specifically, that
    // means pasting it straight into the source view rather than
    // re-filling the whole form.
    try {
        editor.replaceSelection(markup);
        showToast('Image inserted.');
    } catch (err) {
        // eslint-disable-next-line no-console
        console.error('[chaosloupe-insert] Failed to insert into editor:', err);

        const copied = await copyToClipboardSafe(markup);

        showToast(
            copied
                ? "Couldn't insert automatically - markup copied to your clipboard, paste it into the source view."
                : "Couldn't insert the image markup. Please try again.",
            true
        );
    }
});
