import { DomainAvailabilityStatus } from '@automattic/api-core';
import { useQuery } from '@tanstack/react-query';
import { useViewportMatch } from '@wordpress/compose';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getTld } from '../../helpers/get-tld';
import { useDomainSearch } from '../../page/context';
import {
	applyNamePulseVerdict,
	excludeDomains,
	excludePremium,
	filterNamePulseSuggestions,
	generateExactMatches,
	getAiTopResults,
	getNamePulseExactMatch,
	getNamePulseExactTarget,
	getNamePulseNotice,
	getResultsLayout,
	getTopResults,
	NAME_PULSE_INITIAL_CHECK_MULTI_WORD,
	NAME_PULSE_INITIAL_CHECK_SINGLE_WORD,
	NAME_PULSE_QUERY_SETTLE_MS,
	NAME_PULSE_TOP_RESULTS_COUNT,
	NAME_PULSE_TOP_RESULTS_COUNT_TABLET,
	NamePulseDomainStatus,
	pickPricing,
	sanitizeKeywordInput,
	type NamePulseDomainResult,
	type NamePulseSource,
} from '../helpers';
import { useNamePulseVerdicts } from './use-name-pulse-verdicts';
import type { NamePulseSuggestion } from '@automattic/api-core';

const EMPTY_RESULTS: NamePulseDomainResult[] = [];

/**
 * Suggestions come back pre-filtered for availability by the providers, so they
 * render as AVAILABLE straight away; the real-time check on add-to-cart is the guard.
 */
const toSuggestionResults = (
	suggestions: NamePulseSuggestion[] | undefined,
	source: NamePulseSource
): NamePulseDomainResult[] => {
	if ( ! suggestions || suggestions.length === 0 ) {
		return EMPTY_RESULTS;
	}

	return [ ...suggestions ]
		.sort( ( a, b ) => b.relevance - a.relevance )
		.map( ( suggestion ) => ( {
			domain_name: suggestion.domain_name,
			suffix: getTld( suggestion.domain_name ),
			status: NamePulseDomainStatus.AVAILABLE,
			...pickPricing( suggestion ),
			source,
		} ) );
};

/**
 * One suggestions request for the settled query. Its rows are never
 * bulk-checked, but they read the verdict cache so a real-time verdict on click
 * reaches them. Reports loading while the query is still being typed so the
 * section holds its skeletons.
 *
 * Keyword suggestions are filtered by the endpoint. AI suggestions ignore
 * `tlds`, so they are filtered here.
 */
const useNamePulseSuggestions = ( {
	suggestionsQuery,
	isSettled,
	show,
	source,
	selectedTlds,
}: {
	suggestionsQuery: string;
	isSettled: boolean;
	show: boolean;
	source: Extract< NamePulseSource, 'keyword' | 'ai' >;
	selectedTlds: readonly string[];
} ) => {
	const {
		queries,
		config: { hidePremiumSuggestions },
	} = useDomainSearch();
	const useAi = source === 'ai';
	const active = show && isSettled;
	// Sorted so the same endings in any order share a cache entry.
	const requestTlds = useMemo(
		() => ( useAi || selectedTlds.length === 0 ? [] : [ ...selectedTlds ].sort() ),
		[ useAi, selectedTlds ]
	);
	const { data, isPending, isError } = useQuery( {
		...queries.namePulseSuggestions( {
			query: active ? suggestionsQuery : '',
			use_ai: useAi,
			...( requestTlds.length > 0 ? { tlds: requestTlds } : {} ),
			...( hidePremiumSuggestions ? { allow_premium: false } : {} ),
		} ),
		enabled: active,
	} );

	const rows = useMemo( () => {
		if ( ! active ) {
			return EMPTY_RESULTS;
		}

		const results = toSuggestionResults( data?.suggestions, source );

		return useAi ? filterNamePulseSuggestions( results, selectedTlds ) : results;
	}, [ active, data, source, useAi, selectedTlds ] );
	const names = useMemo( () => rows.map( ( row ) => row.domain_name ), [ rows ] );
	const verdicts = useNamePulseVerdicts( names, false );
	const results = useMemo( () => {
		const checked = rows.map( ( row ) =>
			applyNamePulseVerdict( row, verdicts[ row.domain_name ] )
		);

		return hidePremiumSuggestions ? excludePremium( checked ) : checked;
	}, [ rows, verdicts, hidePremiumSuggestions ] );

	return { results, isLoading: show && ( ! isSettled || isPending ), isError: active && isError };
};

/**
 * Rows regenerate on every keystroke; availability and suggestion requests wait
 * for the query to settle. Every row reads its status from the per-domain
 * verdict cache, so a name that leaves the grid and comes back keeps its
 * verdict. Until the TLD list arrives no rows are generated.
 */
export const useNamePulseSearch = ( query: string ) => {
	const { queries, filter, events, currentSiteUrl, currentSiteId, config } = useDomainSearch();
	const { hidePremiumSuggestions } = config;
	// The endings picked in the filter, or else the ones the page allows (`?tld=`).
	const selectedTlds =
		filter.tlds.length > 0 || ! config.allowedTlds ? filter.tlds : config.allowedTlds;
	const [ settledQuery, setSettledQuery ] = useState( query );
	const isSettled = query === settledQuery;

	useEffect( () => {
		const timer = setTimeout( () => setSettledQuery( query ), NAME_PULSE_QUERY_SETTLE_MS );

		return () => clearTimeout( timer );
	}, [ query ] );

	const {
		data: tlds,
		isPending: isPendingTlds,
		isError: isTldsError,
		refetch: refetchTlds,
	} = useQuery( queries.namePulseTlds() );
	// Sections mount as the user types, but AI mode (the exact grid collapsing and
	// Top results switching source) follows the settled query, so crossing the
	// four-word boundary mid-word does not flash the grid away and back.
	const settledLayout = useMemo(
		() => getResultsLayout( settledQuery, tlds ?? [] ),
		[ settledQuery, tlds ]
	);
	const isAiMode = settledLayout.mode === 'ai';

	// A one-word search suggests around its name, so the ending of a typed domain
	// is left out. Several words are passed on as they were typed.
	const suggestionsQuery =
		settledLayout.wordCount > 1 ? sanitizeKeywordInput( settledQuery ) : settledLayout.baseName;
	const layout = useMemo( () => {
		const typed = getResultsLayout( query, tlds ?? [] );

		return { ...typed, exactGrid: { show: typed.top.show && ! isAiMode } };
	}, [ query, tlds, isAiMode ] );
	const { baseName, wordCount } = layout;
	const isBareWord = layout.mode === 'single';
	const showExactGrid = layout.exactGrid.show;
	const initialCheckCount =
		wordCount > 1 ? NAME_PULSE_INITIAL_CHECK_MULTI_WORD : NAME_PULSE_INITIAL_CHECK_SINGLE_WORD;
	// FQDN detection above uses the full list. A typed domain keeps its ending
	// so its row stays next to the notice about it.
	const typedTld = layout.fqdn?.tld;
	const gridTlds = useMemo(
		() =>
			tlds && selectedTlds.length > 0
				? tlds.filter( ( tld ) => selectedTlds.includes( tld ) || tld === typedTld )
				: tlds,
		[ tlds, selectedTlds, typedTld ]
	);
	const isLoadingTlds = isPendingTlds && showExactGrid;

	const exactRows = useMemo(
		() =>
			showExactGrid && gridTlds
				? generateExactMatches( baseName, gridTlds, { promoteMatchedTld: isBareWord } )
				: EMPTY_RESULTS,
		[ showExactGrid, baseName, gridTlds, isBareWord ]
	);

	// Names asked for beyond the initial slice ("Show more", top-results
	// backfill). Kept across searches; only the ones the current grid lists count.
	const [ requestedNames, setRequestedNames ] = useState< string[] >( [] );
	const requestNames = useCallback( ( domainNames: string[] ) => {
		setRequestedNames( ( prev ) => {
			const missing = domainNames.filter( ( name ) => ! prev.includes( name ) );

			return missing.length > 0 ? [ ...prev, ...missing ] : prev;
		} );
	}, [] );

	const checkedNames = useMemo( () => {
		const requested = new Set( requestedNames );

		return exactRows
			.filter( ( row, index ) => index < initialCheckCount || requested.has( row.domain_name ) )
			.map( ( row ) => row.domain_name );
	}, [ exactRows, initialCheckCount, requestedNames ] );

	const exactVerdicts = useNamePulseVerdicts( checkedNames, isSettled );

	// The bulk check is zone-file based: it says a domain is taken, not why.
	// Both wait for the query to settle, so half-typed input is not checked or flagged.
	const exactTarget = useMemo(
		() => getNamePulseExactTarget( layout, selectedTlds ),
		[ layout, selectedTlds ]
	);
	const exactDomain = isSettled ? ( exactTarget?.fullDomain ?? '' ) : '';
	const { data: exactDomainAvailability, isError: isExactDomainError } = useQuery( {
		...queries.domainAvailability( exactDomain ),
		enabled: Boolean( exactDomain ),
	} );
	// Only a typed domain gets a notice; a filtered one that is taken just stays
	// in the grid.
	const typedDomainAvailability = layout.fqdn ? exactDomainAvailability : undefined;
	const isTypedDomainError = Boolean( layout.fqdn ) && isExactDomainError;

	const typedDomain = layout.fqdn?.fullDomain;
	// The exact domain leaves the grid for its own card while it is checked, so
	// neither its row nor Top results quote a bulk price and a cart button the
	// notice may be about to contradict. A taken name comes back to the grid.
	const checkedExactMatch = useMemo(
		() => getNamePulseExactMatch( exactTarget, exactDomainAvailability, isExactDomainError ),
		[ exactTarget, exactDomainAvailability, isExactDomainError ]
	);
	const isHiddenPremium =
		hidePremiumSuggestions &&
		! typedDomain &&
		checkedExactMatch?.availability?.status === DomainAvailabilityStatus.AVAILABLE_PREMIUM;
	const exactMatch = isHiddenPremium ? null : checkedExactMatch;
	// Set for a hidden premium name too, which must not go back to the grid.
	const exactMatchName = checkedExactMatch?.domainName;

	// UNKNOWN rows (batch failed or timed out) stay in the grid so the rows
	// behind them do not slide into view unchecked.
	const rawExactList = useMemo( () => {
		const checked = exactRows
			.filter( ( row ) => row.domain_name !== exactMatchName )
			.map( ( row ) => applyNamePulseVerdict( row, exactVerdicts[ row.domain_name ] ) );

		return hidePremiumSuggestions ? excludePremium( checked, typedDomain ) : checked;
	}, [ exactRows, exactVerdicts, exactMatchName, hidePremiumSuggestions, typedDomain ] );

	const {
		results: rawKeywordResults,
		isLoading: isLoadingKeyword,
		isError: isKeywordError,
	} = useNamePulseSuggestions( {
		suggestionsQuery,
		isSettled,
		show: layout.suggestions.show,
		source: 'keyword',
		selectedTlds,
	} );
	const {
		results: rawCreativeResults,
		isLoading: isLoadingCreative,
		isError: isCreativeError,
	} = useNamePulseSuggestions( {
		suggestionsQuery,
		isSettled,
		show: layout.creative.show,
		source: 'ai',
		selectedTlds,
	} );

	const isLoadingTop = isAiMode ? isLoadingKeyword || isLoadingCreative : isLoadingTlds;
	// Capped here rather than hidden in CSS so a name dropped from Top results
	// falls back into the sections below instead of vanishing.
	const isSmallOrBigger = useViewportMatch( 'small', '>=' );
	const isLargeOrBigger = useViewportMatch( 'large', '>=' );
	const topResultsCount =
		isSmallOrBigger && ! isLargeOrBigger
			? NAME_PULSE_TOP_RESULTS_COUNT_TABLET
			: NAME_PULSE_TOP_RESULTS_COUNT;
	const topResults = useMemo( () => {
		if ( ! isAiMode ) {
			return getTopResults( rawExactList, topResultsCount );
		}

		// Both lists compete for the same slots, so featuring the faster one's
		// picks would swap every card once the other lands. The section stays on
		// skeletons until it can pick from the full pool.
		return isLoadingTop
			? EMPTY_RESULTS
			: getAiTopResults( [ rawKeywordResults, rawCreativeResults ], topResultsCount );
	}, [
		isAiMode,
		isLoadingTop,
		rawKeywordResults,
		rawCreativeResults,
		rawExactList,
		topResultsCount,
	] );

	// Top results backfill from rows outside the initial slice (for example
	// after that batch failed); make sure whatever is featured gets checked.
	// AI-mode picks are suggestions, which are never bulk-checked.
	useEffect( () => {
		if ( isAiMode ) {
			return;
		}

		const unchecked = topResults
			.map( ( result ) => result.domain_name )
			.filter( ( name ) => ! checkedNames.includes( name ) );

		if ( unchecked.length > 0 ) {
			requestNames( unchecked );
		}
	}, [ isAiMode, topResults, checkedNames, requestNames ] );

	const notice = useMemo(
		() =>
			isSettled
				? getNamePulseNotice( layout, typedDomainAvailability, {
						events,
						currentSiteUrl,
						currentSiteId,
						config,
					} )
				: null,
		[ isSettled, layout, typedDomainAvailability, events, currentSiteUrl, currentSiteId, config ]
	);

	// Each section drops domains already listed above it. Full lists are compared,
	// not only the visible rows, so expanding a section never makes rows vanish
	// from the one below.
	const exactList = useMemo(
		() => excludeDomains( rawExactList, topResults ),
		[ rawExactList, topResults ]
	);
	const keywordResults = useMemo(
		() => excludeDomains( rawKeywordResults, topResults, exactList ),
		[ rawKeywordResults, topResults, exactList ]
	);
	const creativeResults = useMemo(
		() => excludeDomains( rawCreativeResults, topResults, exactList, keywordResults ),
		[ rawCreativeResults, topResults, exactList, keywordResults ]
	);

	// Anchors wait for every verdict they depend on, so an answer arriving late
	// cannot slot in ahead of the bundle already shown.
	const readyAnchors = useMemo( () => {
		const isWaiting = ( result: NamePulseDomainResult ) =>
			result.status === NamePulseDomainStatus.WAITING;

		if (
			! isSettled ||
			isLoadingTop ||
			( exactMatch && ! exactMatch.availability ) ||
			topResults.some( isWaiting )
		) {
			return null;
		}

		return [
			...( exactMatch?.availability ? [ exactMatch.domainName ] : [] ),
			...topResults
				.filter( ( result ) => result.status === NamePulseDomainStatus.AVAILABLE )
				.map( ( result ) => result.domain_name ),
		];
	}, [ isSettled, isLoadingTop, exactMatch, topResults ] );

	// Once known, the anchors hold for the rest of the search: a Top result that
	// later leaves for an unchecked one must not take the bundle down with it.
	// Only a name found taken since then is dropped.
	const [ keptAnchors, setKeptAnchors ] = useState< { query: string; names: string[] } | null >(
		null
	);

	if ( readyAnchors && keptAnchors?.query !== settledQuery ) {
		setKeptAnchors( { query: settledQuery, names: readyAnchors } );
	}

	// Every name the page lists, mapped to whether it was found taken.
	const listedNames = useMemo( () => {
		const names = new Map< string, boolean >(
			[ ...rawExactList, ...rawKeywordResults, ...rawCreativeResults ].map( ( result ) => [
				result.domain_name,
				result.status === NamePulseDomainStatus.TAKEN,
			] )
		);

		if ( exactMatch?.availability ) {
			names.set( exactMatch.domainName, false );
		}

		return names;
	}, [ rawExactList, rawKeywordResults, rawCreativeResults, exactMatch ] );

	const bundleAnchors = useMemo( () => {
		if ( ! isSettled || keptAnchors?.query !== settledQuery ) {
			return null;
		}

		return keptAnchors.names.filter( ( name ) => ! listedNames.get( name ) );
	}, [ isSettled, keptAnchors, settledQuery, listedNames ] );

	const checkVisibleExact = useCallback(
		( domainNames: string[] ) =>
			requestNames( domainNames.filter( ( name ) => ! checkedNames.includes( name ) ) ),
		[ requestNames, checkedNames ]
	);

	return {
		layout,
		settledQuery,
		settledLayout,
		isSettled,
		hasTlds: tlds !== undefined || isTldsError,
		typedDomainAvailability,
		isTypedDomainError,
		isSuggestionsError: isKeywordError || isCreativeError,
		// Only the exact-match grid needs the TLD list, so its failure takes down
		// Top results with it but leaves the suggestion sections alone.
		hasTldsError: layout.exactGrid.show && isTldsError,
		notice,
		exactMatch,
		bundleAnchors,
		listedNames,
		exactList,
		keywordResults,
		creativeResults,
		topResults,
		topResultsCount,
		isLoadingTlds,
		isTldsError,
		refetchTlds,
		isLoadingTop,
		isLoadingKeyword,
		isLoadingCreative,
		checkVisibleExact,
	};
};
