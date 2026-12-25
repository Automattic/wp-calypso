import {
	activateSitePlugin,
	deactivateSitePlugin,
	disableSitePluginAutoupdate,
	enableSitePluginAutoupdate,
	installPlugin,
	installSitePlugin,
	removeSitePlugin,
	updateSitePlugin,
} from '@automattic/api-core';
import { mutationOptions } from '@tanstack/react-query';
import { invalidatePlugins } from './plugin-list';
import { invalidateSitePlugins } from './site-plugins';

export const installPluginMutation = () =>
	mutationOptions( {
		meta: { statId: 'plugin-install' },
		mutationFn: ( vars: { siteId: number; slug: string } ) =>
			installPlugin( vars.siteId, vars.slug ),
		onSuccess: ( _data, vars ) => {
			// Refresh the plugin data so usePlugin sees the newly installed plugin.
			// We invalidate both the per-site plugins list and the aggregated plugins
			// query that `usePlugin` relies on to compute sitesWith/WithoutThisPlugin.
			invalidateSitePlugins( vars.siteId );
			invalidatePlugins();
		},
	} );

const invalidatePluginsForSite = ( siteId: number ) => {
	invalidateSitePlugins( siteId );
	invalidatePlugins();
};

// Mutations for site-level plugin operations

export const sitePluginActivateMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-plugin-activate' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			activateSitePlugin( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidatePluginsForSite( vars.siteId ),
	} );

export const sitePluginDeactivateMutation = ( invalidateQueriesOnSuccess = true ) =>
	mutationOptions( {
		meta: { statId: 'site-plugin-deactivate' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			deactivateSitePlugin( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => {
			if ( invalidateQueriesOnSuccess ) {
				invalidatePluginsForSite( vars.siteId );
			}
		},
	} );

export const sitePluginUpdateMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-plugin-update' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			updateSitePlugin( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidatePluginsForSite( vars.siteId ),
	} );

export const sitePluginAutoupdateEnableMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-plugin-auto-enable' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			enableSitePluginAutoupdate( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidatePluginsForSite( vars.siteId ),
	} );

export const sitePluginAutoupdateDisableMutation = ( invalidateQueriesOnSuccess = true ) =>
	mutationOptions( {
		meta: { statId: 'site-plugin-auto-disable' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			disableSitePluginAutoupdate( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => {
			if ( invalidateQueriesOnSuccess ) {
				invalidatePluginsForSite( vars.siteId );
			}
		},
	} );

export const sitePluginInstallMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-plugin-install' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			installSitePlugin( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidatePluginsForSite( vars.siteId ),
	} );

export const sitePluginRemoveMutation = ( invalidateQueriesOnSuccess = true ) =>
	mutationOptions( {
		meta: { statId: 'site-plugin-remove' },
		mutationFn: ( vars: { siteId: number; pluginId: string } ) =>
			removeSitePlugin( vars.siteId, vars.pluginId ),
		onSuccess: ( _data, vars: { siteId: number } ) => {
			if ( invalidateQueriesOnSuccess ) {
				invalidatePluginsForSite( vars.siteId );
			}
		},
	} );
