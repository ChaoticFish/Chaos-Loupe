<?php

/**
 * @package     ChaoticFishDesign.Plugin.System.ChaosLoupe
 * @subpackage  src.Extension
 */

namespace ChaoticFishDesign\Plugin\System\ChaosLoupe\Extension;

defined('_JEXEC') or die;

use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Event\Result\ResultAwareInterface;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\CMS\Uri\Uri;
use Joomla\Event\Event;
use Joomla\Event\SubscriberInterface;

/**
 * System plugin: robust front-end "click to enlarge" image viewer.
 *
 * The plugin itself only does two things server-side:
 *   1. Enqueues the CSS/JS assets on the front end.
 *   2. Serialises the admin-configured params into a JS options object.
 *
 * All detection of enlargeable images, and all interaction (zoom, pan,
 * fullscreen, watermark, download, gallery navigation) happens client-side
 * in media/js/chaosloupe.js, driven entirely by data-attributes in the
 * markup. This keeps the plugin framework-agnostic: it works on articles,
 * modules, custom HTML, third-party components - anywhere an <img> with the
 * configured attribute ends up in the rendered page.
 */
class ChaosLoupe extends CMSPlugin implements SubscriberInterface
{
    /**
     * Load the language file automatically.
     *
     * @var  boolean
     */
    protected $autoloadLanguage = true;

    /**
     * Returns an array of events this subscriber will listen to.
     *
     * @return  array
     */
    public static function getSubscribedEvents(): array
    {
        return [
            'onBeforeCompileHead' => 'onBeforeCompileHead',
            'onAjaxChaosloupeBrowse' => 'onAjaxChaosloupeBrowse',
        ];
    }

    /**
     * com_ajax bridge for the editor button's "Browse" picker: lists
     * image files/folders under the site's images directory.
     *
     * Reachable at:
     *   administrator/index.php?option=com_ajax&plugin=chaosloupeBrowse&format=json&path=...
     *
     * Hosted on this system plugin rather than the editors-xtd plugin
     * deliberately - the "system" plugin group is reliably loaded on
     * every single Joomla request, front and admin. I'm not confident
     * the "editors-xtd" group is generically loaded for an arbitrary
     * com_ajax request the same way (it's normally only invoked via the
     * specific onEditorButtonsSetup event during editor rendering), and
     * given this project's history with assuming Joomla plugin-loading
     * behavior that turned out to need a live install to actually
     * confirm, I'd rather build on the mechanism I'm certain about.
     *
     * Deliberately built on plain PHP filesystem functions (scandir,
     * realpath, pathinfo) rather than Joomla's Filesystem abstraction
     * classes. This is a small, fully-bounded task - list entries in one
     * directory under a known root - where the extra abstraction doesn't
     * buy correctness, and every additional Joomla-specific class name
     * is one more thing that could be subtly wrong without a live
     * install to verify it against.
     *
     * Access control: this endpoint is reachable by constructing the URL
     * directly, not just by clicking the button in the editor - the
     * check below has to actually gate on the logged-in user's
     * permissions, not just assume only the editor button will call it.
     *
     * FIX HISTORY: the first version of this method had a plain `()`
     * signature and did `return $result;` to hand back its data - the
     * legacy JPlugin convention, where Joomla's old dispatcher collected
     * listener return values automatically. This plugin uses the modern
     * SubscriberInterface/event-object system throughout, and under that
     * system a bare `return` is a backward-compatibility shim Joomla's
     * own docs explicitly say may disappear in Joomla 6 - which is
     * exactly what happened: com_ajax's response came back as
     * {"success":true,"data":[]} every time, regardless of what this
     * method actually computed, confirmed via the raw JSON response on a
     * real install rather than assumed. Fixed by setting the result on
     * the event object instead (`$event->addResult()`), matching
     * Joomla's own official com_ajax plugin example exactly - including
     * its defensive ResultAwareInterface check, since com_ajax may
     * dispatch either a concrete event class or a GenericEvent depending
     * on context, and only some guarantee addResult() exists.
     *
     * @param   Event  $event  The event to set the result on.
     *
     * @return  void
     *
     * @throws  \Exception  On invalid input or insufficient permission.
     */
    public function onAjaxChaosloupeBrowse(Event $event)
    {
        $app  = $this->getApplication();
        $user = $app->getIdentity();

        if (!$user || $user->guest || !$user->authorise('core.edit', 'com_content')) {
            throw new \Exception('Not authorised.', 403);
        }

        $imagesRoot = realpath(JPATH_ROOT . '/images');

        if ($imagesRoot === false) {
            throw new \Exception('Images folder not found.', 404);
        }

        $requestedPath = trim((string) $app->getInput()->getString('path', ''), '/');

        // Resolve to a real, canonical path and confirm it's still
        // inside the images root before touching it - blocks path
        // traversal (../../ etc) regardless of what was passed in.
        //
        // The boundary check requires an exact match OR a match followed
        // by a path separator - not a bare string prefix. A bare prefix
        // check (strpos($target, $imagesRoot) !== 0) would incorrectly
        // allow a sibling directory that merely shares a name prefix,
        // e.g. requesting "../images-secret" resolves to
        // ".../images-secret", which literally starts with the string
        // ".../images" as characters even though it's a completely
        // different directory outside the images folder. Confirmed this
        // was a real, exploitable gap via a standalone test against a
        // deliberately-crafted sibling directory before fixing it here.
        $target = realpath($imagesRoot . ($requestedPath !== '' ? '/' . $requestedPath : ''));
        $withinRoot = $target !== false
            && ($target === $imagesRoot || strpos($target, $imagesRoot . DIRECTORY_SEPARATOR) === 0);

        if (!$withinRoot) {
            throw new \Exception('Invalid path.', 400);
        }

        if (!is_dir($target) || !is_readable($target)) {
            throw new \Exception('Folder not readable.', 400);
        }

        // Mirror the site's own "Legal Image Extensions" setting
        // (Content -> Media -> Options) rather than deciding independently
        // whether to offer a format like SVG. If the site owner has
        // already opted into SVG site-wide through that setting, this
        // picker offers it too; if they haven't, it doesn't - staying
        // consistent with a decision they've already made rather than an
        // independent one of our own. Intersected with our own safe list
        // as a ceiling, so a site's config containing something
        // unexpected can't expand what this endpoint will serve beyond
        // formats we've actually accounted for.
        $ourSafeExtensions = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'];
        $mediaParams = ComponentHelper::getParams('com_media');
        $siteExtensions = array_map(
            'strtolower',
            array_map('trim', explode(',', (string) $mediaParams->get('image_extensions', 'bmp,gif,jpg,jpeg,png,webp')))
        );
        $allowedExtensions = array_intersect($ourSafeExtensions, $siteExtensions);

        $folders = [];
        $files   = [];
        $fileLimit = 200;
        $truncated = false;

        foreach (scandir($target) as $entry) {
            // Skip ".", "..", and dotfiles (.htaccess, .DS_Store, etc).
            if ($entry === '' || $entry[0] === '.') {
                continue;
            }

            $fullPath     = $target . '/' . $entry;
            $relativePath = $requestedPath !== '' ? $requestedPath . '/' . $entry : $entry;

            if (is_dir($fullPath)) {
                $folders[] = ['name' => $entry, 'path' => $relativePath];
                continue;
            }

            if (count($files) >= $fileLimit) {
                $truncated = true;
                continue;
            }

            $extension = strtolower((string) pathinfo($entry, PATHINFO_EXTENSION));

            if (in_array($extension, $allowedExtensions, true)) {
                // Encode each path segment individually, not the whole
                // path at once - that would also encode the "/"
                // separators we want to keep. A filename with a space or
                // other special character would otherwise produce a
                // malformed URL.
                $encodedSegments = array_map('rawurlencode', explode('/', $relativePath));

                $files[] = [
                    'name' => $entry,
                    'path' => $relativePath,
                    'url'  => Uri::root() . 'images/' . implode('/', $encodedSegments),
                ];
            }
        }

        usort($folders, static fn ($a, $b) => strcasecmp($a['name'], $b['name']));
        usort($files, static fn ($a, $b) => strcasecmp($a['name'], $b['name']));

        $result = [
            'path'      => $requestedPath,
            'folders'   => $folders,
            'files'     => $files,
            'truncated' => $truncated,
        ];

        if ($event instanceof ResultAwareInterface) {
            $event->addResult($result);
        } else {
            $existing = $event->getArgument('result', []);
            $existing[] = $result;
            $event->setArgument('result', $existing);
        }
    }

    /**
     * Injects CSS/JS and the front-end configuration before the document head is compiled.
     *
     * @return  void
     */
    public function onBeforeCompileHead(): void
    {
        $app = $this->getApplication();

        // Front end only.
        if (!$app->isClient('site')) {
            return;
        }

        $doc = $app->getDocument();

        // Only for HTML documents (skip feeds, JSON, raw, etc).
        if (!$doc || $doc->getType() !== 'html') {
            return;
        }

        $wa = $doc->getWebAssetManager();

        $wa->registerAndUseStyle(
            'plg_system_chaosloupe.style',
            'media/plg_system_chaosloupe/css/chaosloupe.css',
            [],
            ['version' => 'auto']
        );

        $wa->registerAndUseScript(
            'plg_system_chaosloupe.script',
            'media/plg_system_chaosloupe/js/chaosloupe.js',
            [],
            ['type' => 'module', 'version' => 'auto'],
            []
        );

        $doc->addScriptOptions('plg_system_chaosloupe', $this->buildConfig());
    }

    /**
     * Builds the configuration array passed to the front-end script.
     *
     * @return  array
     */
    private function buildConfig(): array
    {
        $params = $this->params;

        $watermarkImage = '';

        if (
            (int) $params->get('enable_watermark', 0) === 1
            && $params->get('watermark_type', 'text') === 'image'
        ) {
            $img = trim((string) $params->get('watermark_image', ''));

            // Joomla's core media field has no way to restrict selection to
            // specific extensions (only broad categories like "images"), so
            // whatever the site's Global Configuration allows through -
            // could be GIF, WEBP, sometimes SVG - is selectable here
            // regardless of what we'd prefer. Enforcing JPG/PNG only
            // therefore has to happen here, not in the field itself: canvas
            // compositing for watermarked downloads only reliably supports
            // raster formats, so anything else is silently ignored rather
            // than risking a broken or distorted watermark on export.
            $allowedExtensions = ['jpg', 'jpeg', 'png'];
            $cleanPath = strtok($img, '?'); // defensive: strip any query string before reading the extension
            $extension = strtolower((string) pathinfo((string) $cleanPath, PATHINFO_EXTENSION));

            if ($img !== '' && in_array($extension, $allowedExtensions, true)) {
                // Build an absolute URL so the JS can load it (and so canvas
                // compositing for the watermarked download works reliably).
                $watermarkImage = Uri::root() . ltrim($img, '/');
            }
        }

        $config = [
            'siteRoot'            => Uri::root(),
            'attribute'           => (string) $params->get('attribute', 'data-enlarge'),
            'groupAttribute'      => (string) $params->get('group_attribute', 'data-enlarge-group'),
            'captionAttribute'    => (string) $params->get('caption_attribute', 'data-enlarge-caption'),
            'highResAttribute'    => (string) $params->get('highres_attribute', 'data-enlarge-src'),
            'highResSrcsetAttribute' => (string) $params->get('highres_srcset_attribute', 'data-enlarge-srcset'),
            'highResSizesAttribute'  => (string) $params->get('highres_sizes_attribute', 'data-enlarge-sizes'),
            'watermarkAttribute'     => (string) $params->get('watermark_attribute', 'data-enlarge-watermark'),
            'watermarkImageAttribute' => (string) $params->get('watermark_image_attribute', 'data-enlarge-watermark-image'),
            'deepLinkKey'         => (string) $params->get('deep_link_key', 'cs-img'),

            'enableZoom'          => (bool) (int) $params->get('enable_zoom', 1),
            'maxZoom'             => (float) $params->get('max_zoom', 4),
            'enableFullscreen'    => (bool) (int) $params->get('enable_fullscreen', 1),
            'enableDownload'      => (bool) (int) $params->get('enable_download', 1),
            'enableRotate'        => (bool) (int) $params->get('enable_rotate', 1),
            'enableShareLink'     => (bool) (int) $params->get('enable_share_link', 1),
            'enableNativeShare'   => (bool) (int) $params->get('enable_native_share', 1),
            'enablePrint'         => (bool) (int) $params->get('enable_print', 1),
            'enableStructuredData' => (bool) (int) $params->get('enable_structured_data', 0),
            'enableLazyLoad'      => (bool) (int) $params->get('enable_lazy_load', 1),
            'downloadWatermarked' => (bool) (int) $params->get('download_watermarked', 1),
            'enableKeyboardNav'   => (bool) (int) $params->get('enable_keyboard_nav', 1),
            'loopGallery'         => (bool) (int) $params->get('loop_gallery', 1),
            'closeOnBackdrop'     => (bool) (int) $params->get('close_on_backdrop', 1),

            'enableFilmstrip'        => (bool) (int) $params->get('enable_filmstrip', 1),
            'enableSwipe'            => (bool) (int) $params->get('enable_swipe', 1),
            'enableSlideshow'        => (bool) (int) $params->get('enable_slideshow', 1),
            'slideshowInterval'      => (int) $params->get('slideshow_interval', 4000),
            'enableExif'             => (bool) (int) $params->get('enable_exif', 1),
            'galleryTransition'      => (string) $params->get('gallery_transition', 'step'),
            'galleryTransitionSpeed' => (int) $params->get('gallery_transition_speed', 300),

            'backdropBlur'        => (int) $params->get('backdrop_blur', 8),
            'backdropOpacity'     => (float) $params->get('backdrop_opacity', 0.75),
            'animationSpeed'      => (int) $params->get('animation_speed', 250),
            'spinnerColor'        => (string) $params->get('spinner_color', '#ffffff'),
            'accentColor'         => (string) $params->get('ui_accent_color', '#ffffff'),

            'watermark' => [
                'enabled'  => (bool) (int) $params->get('enable_watermark', 0),
                'type'     => (string) $params->get('watermark_type', 'text'),
                'image'    => $watermarkImage,
                'text'     => (string) $params->get('watermark_text', ''),
                'position' => (string) $params->get('watermark_position', 'bottom-right'),
                'opacity'  => (float) $params->get('watermark_opacity', 0.6),
                'size'     => (float) $params->get('watermark_size', 20),
                'margin'   => (int) $params->get('watermark_margin', 16),
            ],

            'i18n' => [
                'close'       => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_CLOSE'),
                'zoomIn'      => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_ZOOM_IN'),
                'zoomOut'     => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_ZOOM_OUT'),
                'reset'       => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_RESET'),
                'fullscreen'  => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_FULLSCREEN'),
                'download'    => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_DOWNLOAD'),
                'next'        => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_NEXT'),
                'previous'    => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_PREVIOUS'),
                'loading'     => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_LOADING'),
                'imageOf'     => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_IMAGE_OF'),
                'rotateLeft'  => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_ROTATE_LEFT'),
                'rotateRight' => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_ROTATE_RIGHT'),
                'copyLink'    => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_COPY_LINK'),
                'linkCopied'  => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_LINK_COPIED'),
                'print'       => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_PRINT'),
                'play'        => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_PLAY'),
                'pause'       => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_PAUSE'),
                'exif'        => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_EXIF'),
                'exifUnavailable' => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_EXIF_UNAVAILABLE'),
                'exifLoading' => Text::_('PLG_SYSTEM_CHAOSLOUPE_JS_EXIF_LOADING'),
            ],
        ];

        return $this->applyOverrides($config);
    }

    /**
     * Applies per-menu-item or per-category overrides on top of the base
     * config, parsed from the plain-text "overrides" admin field.
     *
     * Syntax, one rule per line:
     *   scope:ids | key=value | key=value ...
     *
     * scope is "menu" or "category", ids is one or more comma-separated
     * numeric IDs. Lines starting with # are treated as comments and
     * blank lines are ignored. Example:
     *
     *   # Press page uses a stricter watermark
     *   menu:23 | watermark_enabled=1 | watermark_text=Press use only
     *   category:12,15 | gallery_transition=fade | accent_color=#e2a33d
     *
     * This intentionally covers a curated subset of settings (the ones
     * most likely to differ page-to-page) rather than every single param -
     * see the field description in the admin for the full supported key
     * list.
     *
     * @param   array  $config  The base config built from the plugin's
     *                          global params.
     *
     * @return  array
     */
    private function applyOverrides(array $config): array
    {
        $rulesRaw = (string) $this->params->get('overrides', '');

        if (trim($rulesRaw) === '') {
            return $config;
        }

        $menuId = $this->getActiveMenuId();
        $catId  = $this->getActiveCategoryId();

        $lines = preg_split('/\r\n|\r|\n/', $rulesRaw) ?: [];

        foreach ($lines as $line) {
            $line = trim($line);

            if ($line === '' || $line[0] === '#') {
                continue;
            }

            $parts = array_map('trim', explode('|', $line));
            $scopePart = array_shift($parts);

            if (!preg_match('/^(menu|category)\s*:\s*(.+)$/i', $scopePart, $m)) {
                continue;
            }

            $scopeType = strtolower($m[1]);
            $ids = array_map('intval', explode(',', $m[2]));

            $matches = ($scopeType === 'menu' && $menuId > 0 && in_array($menuId, $ids, true))
                || ($scopeType === 'category' && $catId > 0 && in_array($catId, $ids, true));

            if (!$matches) {
                continue;
            }

            foreach ($parts as $pair) {
                if (strpos($pair, '=') === false) {
                    continue;
                }

                [$key, $value] = array_map('trim', explode('=', $pair, 2));
                $config = $this->applyOverrideKey($config, $key, $value);
            }
        }

        return $config;
    }

    /**
     * Applies a single "key=value" override onto the config array. Only
     * recognised keys have any effect - unknown keys are silently ignored
     * so a typo in the admin field can't throw a fatal error on the front
     * end.
     *
     * @param   array   $config  The config array being built.
     * @param   string  $key     The override key, e.g. "watermark_text".
     * @param   string  $value   The raw string value from the admin field.
     *
     * @return  array
     */
    private function applyOverrideKey(array $config, string $key, string $value): array
    {
        switch ($key) {
            case 'watermark_enabled':
                $config['watermark']['enabled'] = (bool) (int) $value;
                break;

            case 'watermark_text':
                $config['watermark']['text'] = $value;
                $config['watermark']['type'] = 'text';
                break;

            case 'watermark_position':
                if (in_array($value, ['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'], true)) {
                    $config['watermark']['position'] = $value;
                }
                break;

            case 'gallery_transition':
                if (in_array($value, ['step', 'fade', 'slide'], true)) {
                    $config['galleryTransition'] = $value;
                }
                break;

            case 'accent_color':
                $config['accentColor'] = $value;
                break;

            case 'backdrop_opacity':
                $config['backdropOpacity'] = (float) $value;
                break;

            case 'backdrop_blur':
                $config['backdropBlur'] = (int) $value;
                break;

            case 'enable_download':
                $config['enableDownload'] = (bool) (int) $value;
                break;

            case 'enable_watermark':
                // Alias of watermark_enabled, kept for readability in rules
                // that only toggle the watermark without changing its text.
                $config['watermark']['enabled'] = (bool) (int) $value;
                break;

            case 'enable_slideshow':
                $config['enableSlideshow'] = (bool) (int) $value;
                break;

            case 'enable_exif':
                $config['enableExif'] = (bool) (int) $value;
                break;

            default:
                // Unrecognised key: ignored on purpose (see method docblock).
                break;
        }

        return $config;
    }

    /**
     * @return  int  The active menu item ID, or 0 if there isn't one
     *               (e.g. component output with no matching menu item).
     */
    private function getActiveMenuId(): int
    {
        $menu = $this->getApplication()->getMenu();

        if (!$menu) {
            return 0;
        }

        $active = $menu->getActive();

        return $active ? (int) $active->id : 0;
    }

    /**
     * Best-effort active category ID, for com_content article/category
     * views only. Third-party components with their own category systems
     * aren't recognised here - the request's "catid" isn't a universal
     * convention, so this can't reliably generalise beyond core content
     * without knowing the specific component.
     *
     * @return  int
     */
    private function getActiveCategoryId(): int
    {
        $input = $this->getApplication()->getInput();

        if ($input->getCmd('option') !== 'com_content') {
            return 0;
        }

        return $input->getInt('catid', 0);
    }
}
