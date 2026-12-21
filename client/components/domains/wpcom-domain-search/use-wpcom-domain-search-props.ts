import { isEnabled } from '@automattic/calypso-config';
import { DomainSearch } from '@automattic/domain-search';
import {
	isDomainForGravatarFlow,
	isHundredYearDomainFlow,
	isHundredYearPlanFlow,
} from '@automattic/onboarding';
import { useMemo, type ComponentProps, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { mergeObjectFunctions } from '../../../lib/merge-object-functions';
import { recordDomainSearchStepSubmit } from './analytics';
import {
	type ContinuedDomainProduct,
	useWPCOMDomainSearchCart,
} from './use-wpcom-domain-search-cart';
import {
	getSearchUiVersion,
	useWPCOMDomainSearchEvents,
	withSearchUiVersion,
} from './use-wpcom-domain-search-events';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

export type WPCOMDomainSearchProps = Omit<
	ComponentProps< typeof DomainSearch >,
	'cart' | 'events'
> & {
	currentSiteId?: number;
	flowName: string;
	events: Omit< Required< ComponentProps< typeof DomainSearch > >[ 'events' ], 'onContinue' > & {
		onContinue: ( items: ContinuedDomainProduct[] ) => void;
		beforeAddDomainToCart?: ( domain: MinimalRequestCartProduct ) => MinimalRequestCartProduct;
	};
	isFirstDomainFreeForFirstYear?: boolean;
	flowAllowsMultipleDomainsInCart: boolean;
	/** A domain in the cart that the next one added takes the place of. */
	domainToReplace?: string;
	analyticsSection: string;
};

export const getCartKey = ( {
	isLoggedIn,
	currentSiteId,
}: {
	isLoggedIn: boolean;
	currentSiteId?: number;
} ) => {
	const sitelessCartKey = isLoggedIn ? 'no-site' : 'no-user';
	return currentSiteId ?? sitelessCartKey;
};

export const useWPCOMDomainSearchProps = ( {
	currentSiteId,
	flowName,
	isFirstDomainFreeForFirstYear = false,
	flowAllowsMultipleDomainsInCart,
	domainToReplace,
	analyticsSection,
	query,
	config: externalConfig,
	events: externalEvents,
}: WPCOMDomainSearchProps ) => {
	const dispatch = useDispatch();
	const isLoggedIn = useSelector( isUserLoggedIn );
	const isNamePulse = !! externalConfig?.showNamePulseSearch;

	const {
		onContinue: externalOnContinue,
		beforeAddDomainToCart: externalBeforeAddDomainToCart,
		...otherExternalEvents
	} = externalEvents;

	const onContinueWithStepSubmissionTracking = useCallback(
		( items: ContinuedDomainProduct[] ) => {
			const firstItem = items[ 0 ];
			const action = recordDomainSearchStepSubmit(
				{ domain_name: firstItem.meta },
				analyticsSection
			);
			dispatch( withSearchUiVersion( action, getSearchUiVersion( isNamePulse ) ) );
			externalOnContinue( items );
		},
		[ dispatch, analyticsSection, externalOnContinue, isNamePulse ]
	);

	const { cart, isNextDomainFree, freeDomainName, freeForFirstYearTlds, onContinue } =
		useWPCOMDomainSearchCart( {
			cartKey: getCartKey( { isLoggedIn, currentSiteId } ),
			flowName,
			isFirstDomainFreeForFirstYear,
			freeForFirstYearTlds: externalConfig?.priceRules?.freeForFirstYearTlds,
			flowAllowsMultipleDomainsInCart,
			onContinue: onContinueWithStepSubmissionTracking,
			beforeAddDomainToCart: externalBeforeAddDomainToCart,
			domainToReplace,
		} );

	const config = useMemo( () => {
		// Bundles are fixed one-year registrations of multiple TLDs, so they
		// don't fit flows that sell a single special-purpose registration —
		// and those flows' beforeAddDomainToCart transforms (100-year term,
		// Gravatar extras) are not applied to bundle members.
		const flowSupportsBundles =
			! isHundredYearPlanFlow( flowName ) &&
			! isHundredYearDomainFlow( flowName ) &&
			! isDomainForGravatarFlow( flowName );

		return {
			...externalConfig,
			showBundleSuggestions: isEnabled( 'domain-bundling' ) && flowSupportsBundles,
			priceRules: {
				...externalConfig?.priceRules,
				freeForFirstYear: isNextDomainFree,
				// Keep the already-added free domain showing as $0 in the suggestion list,
				// matching what the user saw when they clicked and what appears in their cart.
				freeForFirstYearDomains: freeDomainName ? [ freeDomainName ] : undefined,
				freeForFirstYearTlds,
			},
		};
	}, [ externalConfig, isNextDomainFree, freeDomainName, freeForFirstYearTlds, flowName ] );

	const analyticsEvents = useWPCOMDomainSearchEvents( {
		vendor: config.vendor,
		flowName,
		analyticsSection,
		query: query,
		isNamePulse,
	} );

	const events: ComponentProps< typeof DomainSearch >[ 'events' ] = useMemo( () => {
		return {
			...mergeObjectFunctions( analyticsEvents, otherExternalEvents ),
			onContinue,
		};
	}, [ analyticsEvents, otherExternalEvents, onContinue ] );

	return {
		config,
		cart,
		events,
	};
};
