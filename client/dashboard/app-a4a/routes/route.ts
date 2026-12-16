import { activeAgencyQuery, agencyQuery, queryClient } from '@automattic/api-queries';
import { createRoute, createLazyRoute } from '@tanstack/react-router';
import { needsPreviousAgencyDashboard } from '../../agency/lib/dashboard-opt-in';
import { dashboardRedirect, redirectAsNotAllowed } from '../../app/router/redirect';
import { rootRoute } from '../../app/router/root';
import { a4aLink } from '../../utils/link';
import type { AgencyCapability } from '@automattic/api-core';
import type { AnyRoute, StaticDataRouteOption } from '@tanstack/react-router';

/**
 * Any-of (OR): true when `capabilities` contains at least one required capability.
 */
export function hasAnyCapability(
	capabilities: readonly string[],
	required: AgencyCapability | AgencyCapability[]
): boolean {
	const list = Array.isArray( required ) ? required : [ required ];
	return list.some( ( capability ) => capabilities.includes( capability ) );
}

function satisfiesStaticData(
	staticData: StaticDataRouteOption | undefined,
	capabilities: readonly string[]
): boolean {
	const required = staticData?.requiresAgencyCapability;
	return ! required || hasAnyCapability( capabilities, required );
}

/**
 * True when every matched agency route's declared capability requirement is
 * satisfied. Routes without `requiresAgencyCapability` are unrestricted.
 */
export function isAllowedByCapabilities(
	matches: ReadonlyArray< { staticData?: StaticDataRouteOption } >,
	capabilities: readonly string[]
): boolean {
	return matches.every( ( match ) => satisfiesStaticData( match.staticData, capabilities ) );
}

/**
 * The same check against a route object, for surfaces that decide whether to
 * link to a route at all (the sidebar) rather than guarding a navigation to it.
 * Reading the requirement off the route keeps the menu and the guard in sync.
 */
export function isRouteAllowedByCapabilities(
	route: AnyRoute,
	capabilities: readonly string[]
): boolean {
	return satisfiesStaticData( route.options.staticData, capabilities );
}

// Pathless layout route that guards every agency route (blocks client users).
export const agencyRoute = createRoute( {
	getParentRoute: () => rootRoute,
	id: 'agency',
	beforeLoad: async ( { cause, matches } ) => {
		if ( cause === 'preload' ) {
			return; // Don't redirect on hover/intent preloads.
		}

		const [ agency, activeAgency ] = await Promise.all( [
			queryClient.ensureQueryData( agencyQuery() ),
			queryClient.ensureQueryData( activeAgencyQuery() ),
		] );
		if ( agency.isClientUser ) {
			throw redirectAsNotAllowed( { to: '/client/subscriptions' } );
		}

		if ( needsPreviousAgencyDashboard( activeAgency ) ) {
			throw dashboardRedirect( { href: a4aLink( '/overview' ), reloadDocument: true } );
		}

		const capabilities = activeAgency?.user?.capabilities ?? [];
		if ( ! isAllowedByCapabilities( matches, capabilities ) ) {
			throw redirectAsNotAllowed( { to: '/overview' } );
		}
	},
} ).lazy( () =>
	import( '../../agency/layout' ).then( ( d ) =>
		createLazyRoute( 'agency' )( {
			component: d.default,
		} )
	)
);
