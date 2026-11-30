<?php

/**
 * @package     ChaoticFishDesign.Plugin.System.ChaosLoupe
 * @subpackage  src.Field
 * @version     1.8.4
 */

namespace ChaoticFishDesign\Plugin\System\ChaosLoupe\Field;

defined('_JEXEC') or die;

use Joomla\CMS\Form\FormField;
use Joomla\CMS\Uri\Uri;

/**
 * Renders the plugin's bundled standalone demo page inside an iframe,
 * directly on the plugin's own admin settings screen (Demo tab).
 *
 * The demo file itself (media/demo/index.html) is the exact same
 * self-contained page shared separately during development - it carries
 * its own baked-in sample configuration and does NOT read this site's
 * actual Chaos Loupe settings. It's a general reference for what each
 * feature does and how to mark up images for it, not a live preview of
 * the current configuration.
 *
 * CONFIDENCE NOTE: the addfieldprefix mechanism used to register this
 * custom field type (see the "demo" fieldset in chaosloupe.xml) is a
 * long-standing, stable Joomla API, documented consistently across
 * versions - this is a different, better-established part of Joomla
 * than some of the more recently-refactored APIs touched elsewhere in
 * this project (e.g. editor buttons). Still, if the Demo tab shows a
 * plain fallback input instead of the iframe after install, the
 * addfieldprefix value is the first thing to check.
 */
class DemoField extends FormField
{
    /**
     * The form field type.
     *
     * @var  string
     */
    protected $type = 'Demo';

    /**
     * Builds the iframe pointing at the bundled demo page.
     *
     * @return  string
     */
    protected function getInput()
    {
        $src = Uri::root() . 'media/plg_system_chaosloupe/demo/index.html';

        return '<iframe src="' . htmlspecialchars($src, ENT_QUOTES, 'UTF-8') . '" '
            . 'style="width:100%;height:82vh;border:0;border-radius:8px;background:#15130f;" '
            . 'loading="lazy" title="Chaos Loupe live demo"></iframe>';
    }
}
