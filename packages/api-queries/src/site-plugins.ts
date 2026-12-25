import {
	activateSiteCorePlugin,
	fetchSiteCorePlugins,
	fetchSitePlugin,
	fetchSitePlugins,
	installSiteCorePlugin,
} from '@automattic/api-core';
import { mutationOptions, queryOptions } from '@tanstack/react-query';
import { queryClient } from './query-client';

export const sitePluginQuery = ( siteId: number, pluginSlug: string ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'plugins', pluginSlug ],
		queryFn: () => fetchSitePlugin( siteId, pluginSlug ),
	} );

export const sitePluginsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'plugins' ],
		queryFn: () => fetchSitePlugins( siteId ),
	} );

export const siteCorePluginsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'core-plugins' ],
		queryFn: () => fetchSiteCorePlugins( siteId ),
	} );

export const invalidateSitePlugins = ( siteId: number ) => {
	queryClient.invalidateQueries( sitePluginsQuery( siteId ) );
};

export const invalidateSiteCorePlugins = ( siteId: number ) => {
	queryClient.invalidateQueries( siteCorePluginsQuery( siteId ) );
};

export const siteCorePluginInstallMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-core-plugin-install' },
		mutationFn: ( vars: { siteId: number; slug: string } ) =>
			installSiteCorePlugin( vars.siteId, vars.slug ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidateSiteCorePlugins( vars.siteId ),
	} );

export const siteCorePluginActivateMutation = () =>
	mutationOptions( {
		meta: { statId: 'site-core-plugin-activate' },
		mutationFn: ( vars: { siteId: number; plugin: string } ) =>
			activateSiteCorePlugin( vars.siteId, vars.plugin ),
		onSuccess: ( _data, vars: { siteId: number } ) => invalidateSiteCorePlugins( vars.siteId ),
	} );
