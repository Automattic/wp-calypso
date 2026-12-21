import { bigSkyPluginQuery, queryClient, siteAdminBarQuery } from '@automattic/api-queries';
import { isEnabled } from '@automattic/calypso-config';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { AdminBarResponse } from '@automattic/api-core';

interface AgentsManagerRoute {
	pattern: RegExp;
	isInternalOnly: boolean;
}

export interface AgentsManagerEligibility {
	routeIsEnabled: boolean;
	isInternalOnly: boolean;
}

function isMarketplaceRoute( route?: string | null ): boolean {
	const path = route?.split( '?' )[ 0 ];
	if (
		! path ||
		/^\/plugins\/(manage|upload|setup|scheduled-updates|active|inactive|updates|plans)(\/|$)/.test(
			path
		)
	) {
		return false;
	}

	return (
		/^\/plugins\/?$/.test( path ) ||
		/^\/plugins\/browse\/[^/]+(?:\/[^/]+)?\/?$/.test( path ) ||
		/^\/plugins\/(?!browse(?:\/|$))[^/]+(?:\/[^/]+)?\/?$/.test( path )
	);
}

const ENABLED_ROUTES: AgentsManagerRoute[] = [
	{ pattern: /^\/sites\/[^/]+\/?$/, isInternalOnly: true },
];

export function getAgentsManagerEligibility(
	currentRoute: string | null | undefined,
	isWordPressAgentEnabled: boolean,
	isMarketplace = false
): AgentsManagerEligibility {
	if ( isMarketplace && isMarketplaceRoute( currentRoute ) ) {
		return { routeIsEnabled: true, isInternalOnly: false };
	}

	const route = currentRoute
		? ENABLED_ROUTES.find( ( candidate ) => candidate.pattern.test( currentRoute ) )
		: undefined;
	const isInternalOnly = route?.isInternalOnly ?? false;

	return {
		routeIsEnabled:
			!! route &&
			isWordPressAgentEnabled &&
			( ! isInternalOnly || isEnabled( 'calypso/agents-manager-internal' ) ),
		isInternalOnly,
	};
}

const SITE_ROUTE = /^\/sites\/[^/]+(?:\/|$)/;

// While the Agents Everywhere experiment is on, Jetpack adds this class to the chat node of sites
// with the WordPress Agent on.
const selectHasAgentsEverywhere = ( { nodes }: AdminBarResponse ) =>
	nodes.some(
		( { id, meta } ) =>
			id === 'agents-manager-ai-chat' &&
			meta?.class?.split( ' ' ).includes( 'is-agents-everywhere' )
	);

export default function useShouldLoadAgentsManager(
	currentRoute?: string | null,
	siteId?: number | null,
	isMarketplace = false
): AgentsManagerEligibility {
	const routeEligibility = useMemo(
		() => getAgentsManagerEligibility( currentRoute, true, isMarketplace ),
		[ currentRoute, isMarketplace ]
	);
	const { data: pluginStatus } = useQuery(
		{
			...bigSkyPluginQuery( siteId ?? 0 ),
			enabled: routeEligibility.routeIsEnabled && ! isMarketplaceRoute( currentRoute ) && !! siteId,
			staleTime: 5 * 60 * 1000,
		},
		queryClient
	);

	// Read without fetching: the omnibar fetches the site's admin bar.
	const { data: hasAgentsEverywhere = false } = useQuery(
		{
			...siteAdminBarQuery( siteId ?? 0 ),
			select: selectHasAgentsEverywhere,
			enabled: false,
		},
		queryClient
	);

	if ( hasAgentsEverywhere && currentRoute && SITE_ROUTE.test( currentRoute ) ) {
		return { routeIsEnabled: true, isInternalOnly: false };
	}

	return {
		...routeEligibility,
		routeIsEnabled:
			routeEligibility.routeIsEnabled &&
			( isMarketplaceRoute( currentRoute ) || pluginStatus?.enabled === true ),
	};
}
