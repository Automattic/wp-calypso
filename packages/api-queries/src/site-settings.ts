import {
	fetchSitePremiumAnalyticsSettings,
	fetchSiteSettings,
	isWpError,
	updateSiteSettings,
	uploadAndSetSiteIcon,
} from '@automattic/api-core';
import { queryOptions, mutationOptions, type QueryClient } from '@tanstack/react-query';
import { queryClient } from './query-client';
import { readSiteQuery } from './read-site';
import { siteQueryFilter } from './site';
import type { SiteSettings } from '@automattic/api-core';

export const siteSettingsQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'settings' ],
		queryFn: () => fetchSiteSettings( siteId ),
	} );

export const siteSettingsMutation = ( siteId: number ) =>
	mutationOptions( {
		meta: { statId: 'site-settings-update' },
		mutationFn: ( data: Partial< SiteSettings > ) => updateSiteSettings( siteId, data ),
		onSuccess: ( newData ) => {
			queryClient.setQueryData( siteSettingsQuery( siteId ).queryKey, ( oldData ) => {
				if ( ! oldData ) {
					return oldData;
				}

				// If we're updating MCP abilities, preserve the full objects
				if ( 'mcp_abilities' in newData && oldData.mcp_abilities ) {
					// Transform the simplified response back to full objects
					const updatedAbilities = { ...oldData.mcp_abilities };
					// Check if newData.mcp_abilities has the expected structure for updates
					if ( newData.mcp_abilities && typeof newData.mcp_abilities === 'object' ) {
						Object.entries( newData.mcp_abilities ).forEach( ( [ abilityId, enabled ] ) => {
							if ( updatedAbilities[ abilityId ] && typeof enabled === 'number' ) {
								updatedAbilities[ abilityId ] = {
									...updatedAbilities[ abilityId ],
									enabled: enabled === 1,
								};
							}
						} );
					}

					return {
						...oldData,
						...newData,
						mcp_abilities: updatedAbilities,
					};
				}

				return {
					...oldData,
					...newData,
				};
			} );
			queryClient.invalidateQueries( siteQueryFilter( siteId ) );
		},
	} );

// Takes the caller's client: Calypso's Reader caches its queries in its own client, not this
// package's shared one.
export const siteIconMutation = ( siteId: number, client: QueryClient ) =>
	mutationOptions( {
		meta: { statId: 'site-icon-update' },
		mutationFn: ( file: File ) => uploadAndSetSiteIcon( siteId, file ),
		onSuccess: () => {
			client.invalidateQueries( siteQueryFilter( siteId ) );
			client.invalidateQueries( { queryKey: siteSettingsQuery( siteId ).queryKey } );
			// The Reader's site header reads the icon from here, and caches it for a day.
			client.invalidateQueries( { queryKey: readSiteQuery( siteId ).queryKey } );
		},
	} );

export const sitePremiumAnalyticsEnabledQuery = ( siteId: number ) =>
	queryOptions( {
		queryKey: [ 'site', siteId, 'premium-analytics-enabled' ],
		// `null` for a site that never registered the setting, since TanStack Query rejects `undefined` data.
		queryFn: async () => {
			const settings = await fetchSitePremiumAnalyticsSettings( siteId );
			return settings.jetpack_premium_analytics_enabled ?? null;
		},
		// Calypso's query client retries every error, and a 403 here will not change on a retry.
		retry: ( failureCount, error ) =>
			! ( isWpError( error ) && error.status >= 400 && error.status < 500 ) && failureCount < 3,
		// Switching the dashboard off happens in wp-admin, so a stored `true` would keep linking to a
		// page the site no longer serves until the refetch lands.
		meta: { persist: false },
	} );
