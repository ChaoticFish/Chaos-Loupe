<?php

/**
 * @package     ChaoticFishDesign.Plugin.EditorsXtd.ChaosLoupe
 * @subpackage  services
 * @version     1.8.4
 *
 * Service provider - registers the plugin class with Joomla's DI container.
 * Same modern namespaced pattern as the Chaos Loupe system plugin.
 */

defined('_JEXEC') or die;

use ChaoticFishDesign\Plugin\EditorsXtd\ChaosLoupe\Extension\ChaosLoupe;
use Joomla\CMS\Extension\PluginInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Event\DispatcherInterface;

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
                    (array) PluginHelper::getPlugin('editors-xtd', 'chaosloupe')
                );
                $plugin->setApplication(Factory::getApplication());

                return $plugin;
            }
        );
    }
};
