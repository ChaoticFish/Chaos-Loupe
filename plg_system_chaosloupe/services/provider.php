<?php

/**
 * @package     ChaoticFishDesign.Plugin.System.ChaosLoupe
 * @subpackage  services
 * @version     1.8.4
 *
 * Service provider - registers the plugin class with Joomla's DI container.
 * This is the modern (Joomla 4/5/6) namespaced plugin pattern.
 */

defined('_JEXEC') or die;

use Joomla\CMS\Extension\PluginInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Event\DispatcherInterface;
use ChaoticFishDesign\Plugin\System\ChaosLoupe\Extension\ChaosLoupe;

return new class () implements ServiceProviderInterface {
    /**
     * Registers the service provider with the DI container.
     *
     * @param   Container  $container  The DI container.
     *
     * @return  void
     */
    public function register(Container $container): void
    {
        $container->set(
            PluginInterface::class,
            function (Container $container) {
                $dispatcher = $container->get(DispatcherInterface::class);
                $plugin     = new ChaosLoupe(
                    $dispatcher,
                    (array) PluginHelper::getPlugin('system', 'chaosloupe')
                );
                $plugin->setApplication(Factory::getApplication());

                return $plugin;
            }
        );
    }
};
