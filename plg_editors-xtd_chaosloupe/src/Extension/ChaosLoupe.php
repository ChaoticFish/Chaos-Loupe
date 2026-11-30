<?php

/**
 * @package     ChaoticFishDesign.Plugin.EditorsXtd.ChaosLoupe
 * @subpackage  src.Extension
 */

namespace ChaoticFishDesign\Plugin\EditorsXtd\ChaosLoupe\Extension;

defined('_JEXEC') or die;

use Joomla\CMS\Editor\Button\Button;
use Joomla\CMS\Event\Editor\EditorButtonsSetupEvent;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\Event\SubscriberInterface;
use Joomla\Registry\Registry;

/**
 * Editors-xtd button plugin: adds a "Chaos Loupe" button below the article
 * editor that inserts an <img> tag pre-tagged with the data-attributes the
 * Chaos Loupe system plugin (plg_system_chaosloupe) looks for - caption,
 * gallery group, and a high-resolution zoom source, filled in through a
 * small form rather than hand-writing HTML.
 *
 * This plugin inserts markup on its own; it doesn't require the system
 * plugin to be installed to function. But without plg_system_chaosloupe
 * enabled on the front end, the data-attributes it writes are inert -
 * they're only meaningful together.
 *
 * FIX HISTORY: the first version of this file registered the JS action
 * with registerScript() alone, mirroring Joomla's own official docs
 * example verbatim. That turned out not to be enough - registerScript()
 * only adds an asset to Joomla's known-assets registry, it doesn't
 * output a <script> tag by itself. The result: the file never loaded,
 * and clicking the button threw "Handler for chaosloupe-insert action
 * not found" in the console. Fixed by switching to
 * registerAndUseScript(), confirmed against multiple independent copies
 * of Joomla's own Web Asset Manager documentation, and verified this was
 * the actual cause via the real browser console error rather than
 * assumed. Worth noting since it means the official docs example, taken
 * at face value, produces a button that doesn't work.
 *
 * REMAINING CONFIDENCE NOTE: the onEditorButtonsSetup event and the
 * Button class are taken directly from Joomla's official 6.1 developer
 * documentation, so I have good confidence in that part. The one thing
 * still NOT verified against a live install: whether the third Button
 * constructor argument (used below to pass the system plugin's
 * configured attribute names through) is actually forwarded to *custom*
 * registered JS actions the same way it's documented to work for
 * Joomla's built-in "insert" action. The paired JS file defends against
 * this being wrong with hardcoded fallback defaults matching the system
 * plugin's own defaults, so the button inserts working markup either way
 * - but if attribute names don't reflect a customized system-plugin
 * config, that's the next thing to check.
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
        return ['onEditorButtonsSetup' => 'onEditorButtonsSetup'];
    }

    /**
     * Registers the Chaos Loupe editor button.
     *
     * @param   EditorButtonsSetupEvent  $event  The event.
     *
     * @return  void
     */
    public function onEditorButtonsSetup(EditorButtonsSetupEvent $event): void
    {
        $subject  = $event->getButtonsRegistry();
        $disabled = $event->getDisabledButtons();

        if (\in_array('chaosloupe-insert', $disabled, true)) {
            return;
        }

        $wa = $this->getApplication()->getDocument()->getWebAssetManager();

        // Registers our custom JS action and declares a dependency on the
        // Registers AND attaches our custom JS action to this page.
        // registerScript() alone only adds the asset to Joomla's known-
        // assets registry - it does NOT output a <script> tag on its own.
        // That first version of this file used registerScript() alone
        // (mirroring Joomla's own official docs example verbatim), which
        // meant the file never actually loaded and the button did nothing
        // when clicked: Joomla's editor bridge looked for a registered
        // 'chaosloupe-insert' action and found none, because the script
        // that registers it had never run. registerAndUseScript() does
        // both steps in one call. Also declares a dependency on the core
        // 'editors' asset, which is what makes the 'editor-api' module
        // (used in insert-image.js) available to import from.
        //
        // FIX HISTORY (round 2): the URI here originally omitted the
        // 'media/' prefix, copied verbatim from Joomla's own docs
        // example ('plg_editors_xtd_example/example-cat.js'). That short
        // form appears to only resolve for extensions that ship their
        // own joomla.asset.json manifest declaring it as a known alias -
        // which neither Joomla's example nor this plugin does. Without
        // that manifest, the asset silently never resolved to a
        // fetchable URL: no console error, no network request, nothing -
        // confirmed via the Network tab showing insert-image.css (which
        // already used the explicit 'media/' path) loading fine while
        // insert-image.js never appeared at all. Fixed by using the same
        // explicit, always-resolves 'media/' path already proven to work
        // for the style below and throughout the system plugin.
        $wa->registerAndUseScript(
            'editor-button.chaosloupe-insert',
            'media/plg_editors_xtd_chaosloupe/js/insert-image.js',
            [],
            ['type' => 'module'],
            ['editors']
        );

        $wa->registerAndUseStyle(
            'plg_editors_xtd_chaosloupe.style',
            'media/plg_editors_xtd_chaosloupe/css/insert-image.css'
        );

        $button = new Button(
            'chaosloupe-insert',
            [
                'text'   => Text::_('PLG_EDITORS-XTD_CHAOSLOUPE_BUTTON_TEXT'),
                'icon'   => 'file-add',
                'action' => 'chaosloupe-insert', // Custom action, handled in insert-image.js.
            ],
            $this->getSharedAttributeConfig()
        );

        $subject->add($button);
    }

    /**
     * Reads the Chaos Loupe system plugin's configured attribute names, if
     * that plugin is installed, so this button writes markup using
     * whatever attribute names the front-end viewer actually listens for
     * - even if an admin has customized them away from the defaults.
     * Falls back to the system plugin's own documented defaults if it
     * isn't installed, or if its params can't be read for any reason.
     *
     * @return  array
     */
    private function getSharedAttributeConfig(): array
    {
        $defaults = [
            'attribute'         => 'data-enlarge',
            'groupAttribute'    => 'data-enlarge-group',
            'captionAttribute'  => 'data-enlarge-caption',
            'highResAttribute'  => 'data-enlarge-src',
            'srcsetAttribute'   => 'data-enlarge-srcset',
            'sizesAttribute'    => 'data-enlarge-sizes',
            'watermarkAttribute' => 'data-enlarge-watermark',
            'watermarkImageAttribute' => 'data-enlarge-watermark-image',
        ];

        $plugin = PluginHelper::getPlugin('system', 'chaosloupe');

        if (!$plugin) {
            return $defaults;
        }

        $params = new Registry($plugin->params ?? '{}');

        return [
            'attribute'        => (string) $params->get('attribute', $defaults['attribute']),
            'groupAttribute'   => (string) $params->get('group_attribute', $defaults['groupAttribute']),
            'captionAttribute' => (string) $params->get('caption_attribute', $defaults['captionAttribute']),
            'highResAttribute' => (string) $params->get('highres_attribute', $defaults['highResAttribute']),
            'srcsetAttribute'  => (string) $params->get('highres_srcset_attribute', $defaults['srcsetAttribute']),
            'sizesAttribute'   => (string) $params->get('highres_sizes_attribute', $defaults['sizesAttribute']),
            'watermarkAttribute' => (string) $params->get('watermark_attribute', $defaults['watermarkAttribute']),
            'watermarkImageAttribute' => (string) $params->get('watermark_image_attribute', $defaults['watermarkImageAttribute']),
        ];
    }
}
