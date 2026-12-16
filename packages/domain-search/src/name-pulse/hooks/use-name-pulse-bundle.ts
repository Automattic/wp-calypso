import { useQueries, useQuery } from '@tanstack/react-query';
import { getBundlePrimaryDomain } from '../../helpers/get-bundle-primary-domain';
import { getTld } from '../../helpers/get-tld';
import { useDomainSearch } from '../../page/context';
import type { BundleSuggestion } from '@automattic/api-core';

// Mirrors the backend's `bundle_triggers` list, which Name Pulse does not fetch:
// that would cost a suggestions request to save a few bundle ones.
const isBundleTrigger = ( fqdn: string ) => fqdn.endsWith( '.com' );

const hasCompanion = ( bundle: BundleSuggestion | null | undefined ): bundle is BundleSuggestion =>
	!! bundle && bundle.domains.length > 1;

// A bundle can't be split, so one companion with an ending the page does not
// allow rules the whole bundle out.
const hasAllowedCompanions = ( bundle: BundleSuggestion, allowedTlds: readonly string[] ) =>
	allowedTlds.length === 0 ||
	bundle.domains.every(
		( { domain, role } ) => role === 'primary' || allowedTlds.includes( getTld( domain ) )
	);

// The search's own bundle may anchor on a name no anchor reached. Like the
// classic page, it needs that name listed; no member may be one found taken.
const isOffered = (
	bundle: BundleSuggestion,
	listedNames: ReadonlyMap< string, boolean >,
	allowedTlds: readonly string[]
) => {
	const primary = getBundlePrimaryDomain( bundle );

	return bundle.domains.every( ( member ) => {
		const isTaken = listedNames.get( member.domain.toLowerCase() );

		return (
			( member === primary ? isTaken === false : isTaken !== true ) &&
			( allowedTlds.length === 0 || allowedTlds.includes( getTld( member.domain ) ) )
		);
	} );
};

/**
 * The backend only anchors a bundle on a trigger TLD (`.com` today), and only
 * while that name is available, so a typed `.blog` or a taken `.com` has none of
 * its own. Each anchor is asked in order and the first with a companion wins;
 * a later answer never replaces an earlier anchor's, so the card does not swap.
 * Anchors share the `bundleForDomain` cache with the classic inline bundle rows.
 *
 * When no anchor has one, the search's own bundle (the one the classic page
 * shows, anchored by the backend) is asked for last.
 */
export const useNamePulseBundle = ( {
	anchors,
	query,
	listedNames,
}: {
	anchors: string[] | null;
	query: string;
	/** Every name the page lists, mapped to whether it was found taken. */
	listedNames: ReadonlyMap< string, boolean >;
} ) => {
	const { queries, config } = useDomainSearch();
	const enabled = config.showBundleSuggestions && anchors !== null;
	const allowedTlds = config.allowedTlds ?? [];

	const results = useQueries( {
		queries: ( enabled ? anchors.filter( isBundleTrigger ) : [] ).map( ( fqdn ) => ( {
			...queries.bundleForDomain( fqdn ),
			enabled: true,
		} ) ),
	} );

	const anchorBundle = ( () => {
		for ( const result of results ) {
			if ( result.isPending ) {
				return { bundle: undefined, isLoading: true };
			}

			if ( hasCompanion( result.data ) && hasAllowedCompanions( result.data, allowedTlds ) ) {
				return { bundle: result.data, isLoading: false };
			}
		}

		return { bundle: undefined, isLoading: false };
	} )();

	const needsFallback = enabled && ! anchorBundle.bundle && ! anchorBundle.isLoading;
	const { data: searchBundle, isPending: isPendingSearchBundle } = useQuery( {
		...queries.bundleSuggestion( query ),
		enabled: needsFallback,
	} );

	if ( ! enabled ) {
		return { bundle: undefined, isLoading: config.showBundleSuggestions };
	}

	if ( ! needsFallback ) {
		return anchorBundle;
	}

	if ( isPendingSearchBundle ) {
		return { bundle: undefined, isLoading: true };
	}

	return {
		bundle:
			hasCompanion( searchBundle ) && isOffered( searchBundle, listedNames, allowedTlds )
				? searchBundle
				: undefined,
		isLoading: false,
	};
};
