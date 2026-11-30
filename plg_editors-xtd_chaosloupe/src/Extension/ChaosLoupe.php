<?php

/**
 * @package     ChaoticFishDesign.Plugin.EditorsXtd.ChaosLoupe
 * @subpackage  src.Extension
 * @version     1.8.4
 */

namespace ChaoticFishDesign\Plugin\EditorsXtd\ChaosLoupe\Extension;

defined('_JEXEC') or die;

use Joomla\CMS\Editor\Button\Button;
use Joomla\CMS\Event\Editor\EditorButtonsSetupEvent;
use Joomla\CMS\Component\ComponentHelper;
use Joomla\CMS\Factory;
use Joomla\CMS\Helper\MediaHelper;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\CMS\Router\Route;
use Joomla\CMS\Uri\Uri;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;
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
 * The button's options (the third Button argument) are the attribute names read from the
 * system plugin's settings. Joomla serialises them into the button's
 * data-joomla-editor-button-options attribute and passes them to the registered JS action
 * as its second argument (checked against the Joomla 5.4 and 6.3 sources); insert-image.js
 * falls back to the default names if they are missing.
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

        // registerAndUseScript() registers the asset AND outputs it (registerScript() alone
        // only adds it to the known-assets list). The explicit 'media/' path is required:
        // the short form only resolves for extensions that ship a joomla.asset.json.
        // Dependencies: 'editors' provides the editor-api module imported in insert-image.js,
        // 'joomla.dialog' provides the dialog the Media Manager opens in. The popup's CSS is
        // injected by the script itself (one <style id="clp-style">), so there is no stylesheet.
        $wa->registerAndUseScript(
            'editor-button.chaosloupe-insert',
            'media/plg_editors_xtd_chaosloupe/js/insert-image.js',
            [],
            ['type' => 'module', 'version' => 'auto'],
            ['editors', 'joomla.dialog']
        );

        $button = new Button(
            'chaosloupe-insert',
            [
                'text'   => Text::_('PLG_EDITORS-XTD_CHAOSLOUPE_BUTTON_TEXT'),
                'icon'   => 'file-add',
                'action' => 'chaosloupe-insert', // Custom action, handled in insert-image.js.
            ],
            $this->getButtonOptions()
        );

        $subject->add($button);
    }

    /**
     * The options handed to the JS action (the third Button argument): the attribute names
     * from the system plugin's settings, the site root, and what the Media Manager needs.
     *
     * @return  array
     */
    private function getButtonOptions(): array
    {
        return $this->getSharedAttributeConfig() + [
            'siteRoot'     => Uri::root(),
            'mediaManager' => $this->getMediaManagerOptions(),
            'features'     => [
                'altNudge'    => (bool) (int) $this->params->get('alt_nudge', 1),
                'copyButton'  => (bool) (int) $this->params->get('copy_button', 1),
                'captionFile' => (bool) (int) $this->params->get('caption_from_file', 1)
                    && PluginHelper::isEnabled('system', 'chaosloupe'),
                'shrinkray'   => PluginHelper::isEnabled('system', 'shrinkray'),
            ],
        ];
    }

    /**
     * Whether the popup's Browse can open Joomla's Media Manager, and where.
     *
     * Only in the administrator, only for a user who may open the Media Manager
     * (core.manage on com_media), only when the site's Media options list at least one
     * image extension, and only when the images folder is one of the Media Manager's local
     * folders. Anything else returns null and the popup uses its built-in picker.
     *
     * @return  array|null
     */
    private function getMediaManagerOptions(): ?array
    {
        $app  = $this->getApplication();
        $user = $app->getIdentity();

        if (!$app->isClient('administrator') || !$user || !$user->authorise('core.manage', 'com_media')) {
            return null;
        }

        $params    = ComponentHelper::getParams('com_media');
        $imagePath = trim((string) $params->get('image_path', 'images'), '/');

        if (trim((string) $params->get('image_extensions', '')) === '' || $imagePath === '' || str_contains($imagePath, '/')) {
            return null;
        }

        if (method_exists(MediaHelper::class, 'isValidLocalDirectory') && !MediaHelper::isValidLocalDirectory($imagePath)) {
            return null;
        }

        return [
            // xhtml=false: the URL travels as JSON, so "&" must stay "&" (not "&amp;"),
            // otherwise tmpl=component is lost and the iframe shows the full admin.
            'url'       => Route::_(
                'index.php?option=com_media&view=media&tmpl=component&mediatypes=0&asset=com_content&author=' . (int) $user->id,
                false
            ),
            'imagePath' => $imagePath,
        ];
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

        // Read the system plugin's params straight from the database, so custom attribute
        // names still apply when that plugin is switched off (PluginHelper::getPlugin()
        // only sees enabled plugins).
        $raw = $this->getSystemPluginParams();

        if ($raw === null) {
            return $defaults;
        }

        $params = new Registry($raw);

        return [
            'attribute'        => ((string) $params->get('attribute', '') ?: $defaults['attribute']),
            'groupAttribute'   => ((string) $params->get('group_attribute', '') ?: $defaults['groupAttribute']),
            'captionAttribute' => ((string) $params->get('caption_attribute', '') ?: $defaults['captionAttribute']),
            'highResAttribute' => ((string) $params->get('highres_attribute', '') ?: $defaults['highResAttribute']),
            'srcsetAttribute'  => ((string) $params->get('highres_srcset_attribute', '') ?: $defaults['srcsetAttribute']),
            'sizesAttribute'   => ((string) $params->get('highres_sizes_attribute', '') ?: $defaults['sizesAttribute']),
            'watermarkAttribute' => ((string) $params->get('watermark_attribute', '') ?: $defaults['watermarkAttribute']),
            'watermarkImageAttribute' => ((string) $params->get('watermark_image_attribute', '') ?: $defaults['watermarkImageAttribute']),
        ];
    }

    /**
     * @return  string|null  The system plugin's params JSON, or null if it isn't installed.
     */
    private function getSystemPluginParams(): ?string
    {
        try {
            $db      = Factory::getContainer()->get(DatabaseInterface::class);
            $type    = 'plugin';
            $folder  = 'system';
            $element = 'chaosloupe';
            $query   = method_exists($db, 'createQuery') ? $db->createQuery() : $db->getQuery(true);
            $query
                ->select($db->quoteName('params'))
                ->from($db->quoteName('#__extensions'))
                ->where($db->quoteName('type') . ' = :type')
                ->where($db->quoteName('folder') . ' = :folder')
                ->where($db->quoteName('element') . ' = :element')
                ->bind(':type', $type, ParameterType::STRING)
                ->bind(':folder', $folder, ParameterType::STRING)
                ->bind(':element', $element, ParameterType::STRING);
            $raw = $db->setQuery($query)->loadResult();

            return $raw === null ? null : (string) $raw;
        } catch (\Throwable $e) {
            return null;
        }
    }
}
