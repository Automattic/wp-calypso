import {
	fetchAvailableTlds,
	fetchBundleForDomain,
	fetchBundleMetadata,
	fetchDomainSuggestions,
	fetchFreeDomainSuggestion,
	type BundleMetadata,
	type DomainSuggestionQuery,
} from '@automattic/api-core';
import { queryOptions } from '@tanstack/react-query';

export const domainSuggestionsQuery = (
	query: string,
	params: Partial< DomainSuggestionQuery > = {}
) =>
	queryOptions( {
		queryKey: [ 'domain-suggestions', query, params ],
		queryFn: () => fetchDomainSuggestions( query, params ),
		meta: { persist: false },
	} );

export const freeSuggestionQuery = (
	query: string,
	params: Partial< DomainSuggestionQuery > = {}
) =>
	queryOptions( {
		queryKey: [ 'free-suggestion', query, params ],
		queryFn: () => fetchFreeDomainSuggestion( query, params ),
		meta: { persist: false },
	} );

// One request, two typed views. `bundle_suggestion` (top BundleCard) and
// `bundle_triggers` (inline-bundle catalogue) both come from the same
// `with_bundles=1` `/domains/suggestions` call, so they share a query key and
// React Query dedupes them to a single network request even when both consumers
// are enabled on the same query. The two exports below spread this query and add
// a `select` picking their half of the response. `params` mirror the plain
// suggestions request so the two lists match (DOMAINS-2238); they are part of
// the key because a different filter is a different list.
export const bundleMetadataQuery = (
	query: string,
	params: Partial< DomainSuggestionQuery > = {}
) =>
	queryOptions( {
		queryKey: [ 'domain-bundle-metadata', query, params ],
		queryFn: () => fetchBundleMetadata( query, params ),
		meta: { persist: false },
	} );

// Module-level selectors so React Query sees a stable `select` reference across
// renders instead of a fresh closure per call.
const selectBundleSuggestion = ( data: BundleMetadata ) => data.bundle_suggestion;
const selectBundleTriggers = ( data: BundleMetadata ) => data.bundle_triggers;

export const bundleSuggestionQuery = (
	query: string,
	params: Partial< DomainSuggestionQuery > = {}
) =>
	queryOptions( {
		...bundleMetadataQuery( query, params ),
		select: selectBundleSuggestion,
	} );

export const bundleTriggersQuery = (
	query: string,
	params: Partial< DomainSuggestionQuery > = {}
) =>
	queryOptions( {
		...bundleMetadataQuery( query, params ),
		select: selectBundleTriggers,
	} );

export const bundleForDomainQuery = ( fqdn: string ) =>
	queryOptions( {
		queryKey: [ 'bundle-for-domain', fqdn ],
		queryFn: () => fetchBundleForDomain( fqdn ),
		meta: { persist: false },
	} );

export const availableTldsQuery = ( query?: string, vendor?: string ) =>
	queryOptions( {
		queryKey: [ 'available-tlds', query, vendor ],
		queryFn: () => fetchAvailableTlds( query, vendor ),
		meta: { persist: false },
	} );
