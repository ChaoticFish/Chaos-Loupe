<?php

/**
 * @package     ChaosLoupe
 * @version     1.8.4
 * @copyright   (C) 2026 Chaotic Fish Design
 * @license     GNU General Public License version 2 or later
 */

\defined('_JEXEC') or die;

use Joomla\CMS\Application\AdministratorApplication;
use Joomla\CMS\Installer\InstallerAdapter;
use Joomla\CMS\Installer\InstallerScriptInterface;
use Joomla\CMS\Language\Text;
use Joomla\CMS\Version;
use Joomla\Database\DatabaseInterface;
use Joomla\Database\ParameterType;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;

return new class () implements ServiceProviderInterface {
    public function register(Container $container): void
    {
        $container->set(
            InstallerScriptInterface::class,
            new class ($container->get(AdministratorApplication::class), $container->get(DatabaseInterface::class)) implements InstallerScriptInterface {
                private const MIN_PHP = '8.2.0';
                private const MIN_JOOMLA = '5.0.0';
                private const ELEMENT = 'chaosloupe';
                private const GROUPS = ['system', 'editors-xtd'];

                /**
                 * Plugin rows that already existed before this install, keyed by folder,
                 * each with the enabled flag and params as they were.
                 *
                 * Joomla treats the first install of a package as an "install" even when
                 * the child plugins are already on the site (the separate 1.4.x plugins),
                 * so "first install" has to be decided from these rows, not from $type.
                 */
                private array $before = [];

                public function __construct(private AdministratorApplication $app, private DatabaseInterface $db)
                {
                }

                public function install(InstallerAdapter $adapter): bool
                {
                    return true;
                }

                public function update(InstallerAdapter $adapter): bool
                {
                    return true;
                }

                public function uninstall(InstallerAdapter $adapter): bool
                {
                    return true;
                }

                public function preflight(string $type, InstallerAdapter $adapter): bool
                {
                    if ($type === 'uninstall') {
                        return true;
                    }

                    // The package's own language file, from the zip (install) or the site (update).
                    $this->app->getLanguage()->load('pkg_chaosloupe.sys', __DIR__)
                        || $this->app->getLanguage()->load('pkg_chaosloupe.sys', JPATH_ADMINISTRATOR);

                    if (version_compare(PHP_VERSION, self::MIN_PHP, '<')) {
                        $this->app->enqueueMessage(Text::sprintf('PKG_CHAOSLOUPE_NEEDS_PHP', '8.2', PHP_VERSION), 'error');

                        return false;
                    }

                    if (version_compare(JVERSION, self::MIN_JOOMLA, '<')) {
                        $this->app->enqueueMessage(Text::sprintf('PKG_CHAOSLOUPE_NEEDS_JOOMLA', (new Version())->getShortVersion()), 'error');

                        return false;
                    }

                    $this->before = [];

                    foreach (self::GROUPS as $folder) {
                        $row = $this->getRow($folder);

                        if ($row) {
                            $this->before[$folder] = $row;
                        }
                    }

                    return true;
                }

                public function postflight(string $type, InstallerAdapter $adapter): bool
                {
                    if ($type === 'uninstall') {
                        return true;
                    }

                    $version = (string) $adapter->getManifest()->version;

                    $this->removeOrphans();

                    foreach (self::GROUPS as $folder) {
                        if (isset($this->before[$folder])) {
                            // Already on the site: keep the enabled state and the settings as they were.
                            $this->restore($folder, $this->before[$folder]);
                        } else {
                            // New to this site: switch it on, once.
                            $this->setEnabled($folder, 1);
                        }
                    }

                    if ($this->before === []) {
                        $this->app->enqueueMessage(Text::_('PKG_CHAOSLOUPE_INSTALLED'), 'message');
                    } elseif ($type === 'update') {
                        $this->app->enqueueMessage(Text::sprintf('PKG_CHAOSLOUPE_UPDATED', $version), 'message');
                    } else {
                        $this->app->enqueueMessage(Text::sprintf('PKG_CHAOSLOUPE_UPGRADED', $version), 'message');
                    }

                    return true;
                }

                /** Files from earlier versions that Joomla does not remove on its own. */
                private function removeOrphans(): void
                {
                    $dir = JPATH_ROOT . '/media/plg_editors_xtd_chaosloupe/css';
                    $file = $dir . '/insert-image.css';

                    if (is_file($file)) {
                        @unlink($file);
                    }

                    if (is_dir($dir) && count((array) scandir($dir)) <= 2) {
                        @rmdir($dir);
                    }
                }

                private function query()
                {
                    return method_exists($this->db, 'createQuery') ? $this->db->createQuery() : $this->db->getQuery(true);
                }

                private function getRow(string $folder): ?array
                {
                    $element = self::ELEMENT;
                    $query   = $this->query()
                        ->select($this->db->quoteName(['enabled', 'params']))
                        ->from($this->db->quoteName('#__extensions'))
                        ->where($this->db->quoteName('type') . ' = ' . $this->db->quote('plugin'))
                        ->where($this->db->quoteName('folder') . ' = :folder')
                        ->where($this->db->quoteName('element') . ' = :element')
                        ->bind(':folder', $folder, ParameterType::STRING)
                        ->bind(':element', $element, ParameterType::STRING);
                    $row = $this->db->setQuery($query)->loadAssoc();

                    return $row ?: null;
                }

                private function setEnabled(string $folder, int $enabled): void
                {
                    $element = self::ELEMENT;
                    $query   = $this->query()
                        ->update($this->db->quoteName('#__extensions'))
                        ->set($this->db->quoteName('enabled') . ' = :enabled')
                        ->where($this->db->quoteName('type') . ' = ' . $this->db->quote('plugin'))
                        ->where($this->db->quoteName('folder') . ' = :folder')
                        ->where($this->db->quoteName('element') . ' = :element')
                        ->bind(':enabled', $enabled, ParameterType::INTEGER)
                        ->bind(':folder', $folder, ParameterType::STRING)
                        ->bind(':element', $element, ParameterType::STRING);
                    $this->db->setQuery($query)->execute();
                }

                /**
                 * Puts a pre-existing plugin back to the enabled flag it had, and its
                 * params too if the install left them empty.
                 */
                private function restore(string $folder, array $row): void
                {
                    $this->setEnabled($folder, (int) $row['enabled']);

                    $now = $this->getRow($folder);

                    if ($now && trim((string) $row['params']) !== '' && trim((string) $now['params']) === '') {
                        $element = self::ELEMENT;
                        $params  = (string) $row['params'];
                        $query   = $this->query()
                            ->update($this->db->quoteName('#__extensions'))
                            ->set($this->db->quoteName('params') . ' = :params')
                            ->where($this->db->quoteName('type') . ' = ' . $this->db->quote('plugin'))
                            ->where($this->db->quoteName('folder') . ' = :folder')
                            ->where($this->db->quoteName('element') . ' = :element')
                            ->bind(':params', $params, ParameterType::STRING)
                            ->bind(':folder', $folder, ParameterType::STRING)
                            ->bind(':element', $element, ParameterType::STRING);
                        $this->db->setQuery($query)->execute();
                    }
                }
            }
        );
    }
};
