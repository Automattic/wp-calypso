import {
	availableTldsQuery,
	bundleForDomainQuery,
	bundleSuggestionQuery,
	bundleTriggersQuery,
	domainAvailabilityQuery,
	domainSuggestionsQuery,
	freeSuggestionQuery,
	namePulseAvailabilityQuery,
	namePulseSuggestionsQuery,
	namePulseTldsQuery,
} from '@automattic/api-queries';
import { useEvent } from '@wordpress/compose';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { isBlogSubdomainQuery } from '../helpers';
import { DEFAULT_FILTER } from './constants';
import { type DomainSearchProps, type DomainSearchContextType, type SearchTrigger } from './types';

const noop = () => {};

export const DEFAULT_CONTEXT_VALUE: DomainSearchContextType = {
	events: {
		onContinue: noop,
		onSkip: noop,
		onExternalDomainClick: noop,
		onMakePrimaryAddressClick: noop,
		onMoveDomainToSiteClick: noop,
		onRegisterDomainClick: noop,
		onCheckTransferStatusClick: noop,
		onMapDomainClick: noop,
		onSubmitButtonClick: noop,
		onQueryChange: noop,
		onSearchStart: noop,
		onQueryClear: noop,
		onAddDomainToCart: noop,
		onQueryAvailabilityCheck: noop,
		onDomainAddAvailabilityPreCheck: noop,
		onFilterApplied: noop,
		onFilterReset: noop,
		onShowMoreResults: noop,
		onSuggestionsReceive: noop,
		onSuggestionRender: noop,
		onSuggestionInteract: noop,
		onSuggestionNotFound: noop,
		onTrademarkClaimsNoticeShown: noop,
		onTrademarkClaimsNoticeAccepted: noop,
		onTrademarkClaimsNoticeClosed: noop,
		onPageView: noop,
		onBundleShown: noop,
		onBundleAddToCart: noop,
		onNamePulseSearch: noop,
		onNamePulseTracksEvent: noop,
	},
	queries: {
		availableTlds: ( search?: string, vendor?: string ) => availableTldsQuery( vendor, search ),
		domainSuggestions: ( query: string, params?: Partial< typeof domainSuggestionsQuery > ) =>
			domainSuggestionsQuery( query, params ),
		domainAvailability: ( domainName: string ) => domainAvailabilityQuery( domainName ),
		freeSuggestion: ( query: string ) => freeSuggestionQuery( query ),
		bundleSuggestion: ( query: string ) => bundleSuggestionQuery( query ),
		bundleTriggers: ( query: string ) => bundleTriggersQuery( query ),
		bundleForDomain: ( fqdn: string ) => bundleForDomainQuery( fqdn ),
		namePulseSuggestions: ( params ) => namePulseSuggestionsQuery( params ),
		namePulseAvailability: ( domainNames ) => namePulseAvailabilityQuery( domainNames ),
		namePulseTlds: () => namePulseTldsQuery(),
	},
	cart: {
		items: [],
		total: '',
		hasItem: () => false,
		onAddItem: () => Promise.resolve(),
		onRemoveItem: () => Promise.resolve(),
	},
	isFullCartOpen: false,
	closeFullCart: () => {},
	openFullCart: () => {},
	query: '',
	setQuery: () => {},
	config: {
		vendor: 'variation2_front',
		skippable: false,
		showSkipSuggestionForFqdn: false,
		hideFreeSubdomainSuggestion: false,
		deemphasizedTlds: [],
		includeDotBlogSubdomain: false,
		allowsUsingOwnDomain: false,
		includeOwnedDomainInSuggestions: false,
		allowedTlds: [],
		numberOfDomainsResultsPerPage: 10,
		showBundleSuggestions: false,
		showNamePulseSearch: false,
		showNamePulseTypedExamples: false,
		hidePremiumSuggestions: false,
		priceRules: {
			hidePrice: false,
			oneTimePrice: false,
			freeForFirstYear: false,
		},
	},
	filter: {
		exactSldMatchesOnly: false,
		tlds: [],
	},
	setFilter: () => {},
	resetFilter: () => {},
	lastSearchTrigger: {},
};

export const DomainSearchContext =
	createContext< DomainSearchContextType >( DEFAULT_CONTEXT_VALUE );

export const useDomainSearch = () => {
	const context = useContext( DomainSearchContext );

	if ( context === DEFAULT_CONTEXT_VALUE ) {
		throw new Error( 'useDomainSearch must be used within a DomainSearchContext' );
	}

	return context;
};

export const useDomainSearchContextValue = ( {
	currentSiteUrl: externalSiteUrl,
	currentSiteId,
	query: externalQuery,
	cart,
	events,
	slots,
	config,
}: DomainSearchProps ): typeof DEFAULT_CONTEXT_VALUE => {
	const currentSiteUrl = externalSiteUrl?.replace( /^https?:\/\//, '' );

	const [ isFullCartOpen, setIsFullCartOpen ] = useState( false );
	const [ filter, setFilter ] = useState( DEFAULT_FILTER );

	const closeFullCart = useCallback( () => {
		setIsFullCartOpen( false );
	}, [] );

	const openFullCart = useCallback( () => {
		setIsFullCartOpen( true );
	}, [] );

	const lastSearchTrigger = useRef< SearchTrigger | undefined >( undefined );

	const normalizedEvents = useMemo( () => {
		const merged = { ...DEFAULT_CONTEXT_VALUE.events, ...events };

		return {
			...merged,
			onSearchStart: ( query: string, trigger: SearchTrigger ) => {
				lastSearchTrigger.current = trigger;
				merged.onSearchStart( query, trigger );
			},
		};
	}, [ events ] );

	const normalizedConfig = useMemo( () => {
		return {
			...DEFAULT_CONTEXT_VALUE.config,
			...config,
		};
	}, [ config ] );

	// The search input debounces setQuery, and useDebounce cancels the pending
	// call whenever the callback identity changes. Consumers rebuild `events`
	// and `cart` on every render, so a setQuery recreated with the memo below
	// would drop the query typed just before an unrelated re-render.
	const setQuery = useEvent( ( query: string, trigger: SearchTrigger ) => {
		const normalizedQuery = query
			.trim()
			.toLowerCase()
			.replace( /^(https?:\/\/)?(www[0-9]?\.)?/, '' )
			.replace( /[^a-zA-ZÀ-ÖÙ-öù-ÿĀ-žḀ-ỿ0-9-. ]/g, '' );

		if ( normalizedQuery ) {
			normalizedEvents.onQueryChange( normalizedQuery );
			normalizedEvents.onSearchStart( normalizedQuery, trigger );
		}
	} );

	return useMemo( () => {
		const allowedTlds = normalizedConfig.allowedTlds?.length
			? normalizedConfig.allowedTlds
			: undefined;

		// One params object for the plain suggestions request and the wrapped
		// with_bundles request: the backend anchors a bare-term bundle on its own
		// suggestion list (DOMAINS-2238), so both requests must see the same list.
		const suggestionParams = {
			quantity: 30,
			vendor: normalizedConfig.vendor,
			tlds: filter.tlds.length > 0 ? filter.tlds : allowedTlds,
			exact_sld_matches_only: filter.exactSldMatchesOnly,
			include_internal_move_eligible: normalizedConfig.includeOwnedDomainInSuggestions,
			site_slug: currentSiteUrl,
		};

		return {
			...DEFAULT_CONTEXT_VALUE,
			events: normalizedEvents,
			config: normalizedConfig,
			queries: {
				domainSuggestions: ( query ) => ( {
					...domainSuggestionsQuery( query, suggestionParams ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				freeSuggestion: ( query ) => ( {
					...freeSuggestionQuery( query, {
						include_dotblogsubdomain:
							normalizedConfig.includeDotBlogSubdomain && isBlogSubdomainQuery( query ),
					} ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				bundleSuggestion: ( query ) => ( {
					...bundleSuggestionQuery( query, suggestionParams ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				bundleTriggers: ( query ) => ( {
					...bundleTriggersQuery( query, suggestionParams ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				bundleForDomain: ( fqdn ) => ( {
					...bundleForDomainQuery( fqdn ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				domainAvailability: ( domainName, isCartPreCheck = false ) => ( {
					...domainAvailabilityQuery( domainName, {
						vendor: normalizedConfig.vendor,
						blog_id: currentSiteId,
						is_cart_pre_check: isCartPreCheck,
					} ),
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				namePulseSuggestions: ( params ) => ( {
					...namePulseSuggestionsQuery( params ),
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				namePulseAvailability: ( domainNames ) => namePulseAvailabilityQuery( domainNames ),
				namePulseTlds: () => ( {
					...namePulseTldsQuery(),
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
				availableTlds: ( vendor, search ) => ( {
					...availableTldsQuery( vendor, search ),
					select: ( data ) => {
						if ( allowedTlds ) {
							return data.filter( ( tld ) => allowedTlds.includes( tld ) );
						}

						return data;
					},
					enabled: false,
					staleTime: Infinity,
					refetchOnMount: false,
					refetchOnWindowFocus: false,
				} ),
			},
			cart,
			isFullCartOpen,
			closeFullCart,
			openFullCart,
			query: externalQuery ?? '',
			setQuery,
			slots,
			currentSiteUrl,
			currentSiteId,
			filter,
			setFilter: ( filter ) => {
				setFilter( filter );
				normalizedEvents.onFilterApplied( filter );
				normalizedEvents.onSearchStart( externalQuery ?? '', 'filter_apply' );
			},
			lastSearchTrigger,
			resetFilter: () => {
				setFilter( DEFAULT_FILTER );
				normalizedEvents.onFilterReset( DEFAULT_FILTER, [ 'tlds', 'exactSldMatchesOnly' ] );
				normalizedEvents.onSearchStart( externalQuery ?? '', 'filter_reset' );
			},
		};
	}, [
		isFullCartOpen,
		closeFullCart,
		openFullCart,
		externalQuery,
		setQuery,
		cart,
		normalizedEvents,
		slots,
		currentSiteUrl,
		currentSiteId,
		normalizedConfig,
		filter,
		setFilter,
	] );
};
