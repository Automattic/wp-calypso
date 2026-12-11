import { browserLocation } from '@automattic/calypso-url';
import { Visibility } from '@automattic/data-stores';
import { __ } from '@wordpress/i18n';
import { addQueryArgs } from '@wordpress/url';
import { pathToUrl } from 'calypso/lib/url';
import {
	setSignupCompleteSlug,
	persistSignupDestination,
	setSignupCompleteFlowName,
	setSignupCompleteStepName,
} from 'calypso/signup/storageUtils';

export const goToUnifiedCheckout = ( {
	flowName,
	plan,
	userIsLoggedIn,
	destination,
	cancelDestination,
	siteIntent,
}: {
	flowName: string;
	plan: string;
	userIsLoggedIn: boolean;
	destination: string;
	cancelDestination: string;
	siteIntent?: string;
} ) => {
	const siteParams = {
		blog_name: '',
		blog_title: __( 'My Site' ),
		public: Visibility.PublicNotIndexed,
		options: {
			site_creation_flow: flowName,
			wpcom_public_coming_soon: 1,
			...( siteIntent && { site_intent: siteIntent } ),
		},
		find_available_url: true,
		validate: false,
	};

	try {
		window.localStorage.setItem( 'siteParams', JSON.stringify( siteParams ) );
	} catch {
		// Checkout can use its default site settings when storage is unavailable.
	}

	setSignupCompleteFlowName( flowName );
	persistSignupDestination( destination );

	const currentQuery = new URLSearchParams( window.location.search );
	// Checkout takes the page's place in history, as with `goToCheckout()`, so leaving it back to the
	// page doesn't leave checkout behind that page's Back.
	browserLocation.replace(
		addQueryArgs( `/checkout/unified/${ encodeURIComponent( plan ) }`, {
			...Object.fromEntries(
				[ 'coupon', 'ref', 'source' ]
					.filter( ( param ) => currentQuery.has( param ) )
					.map( ( param ) => [ param, currentQuery.get( param ) ] )
			),
			flow: flowName,
			redirect_to: destination,
			cancel_to: cancelDestination,
			// Once checkout has created the account, cancelling ignores cancel_to.
			checkoutBackUrl: pathToUrl( cancelDestination ),
			...( ! userIsLoggedIn && { signup: 1 } ),
		} )
	);
};

interface GoToCheckoutProps {
	flowName: string;
	stepName: string;
	siteSlug: string;
	destination: string;
	from?: string;
	plan?: string;
	cancelDestination?: string;
	extraProducts?: string[];
	forceRedirection?: boolean;
	extraQueryParams?: Record< string, string >;
	historyBack?: boolean;
}

export const goToCheckout = ( {
	flowName,
	stepName,
	siteSlug,
	destination,
	plan,
	cancelDestination,
	extraProducts = [],
	historyBack = false,
	extraQueryParams: extraParams = {},
}: GoToCheckoutProps ) => {
	const relativeCurrentPath = window.location.href.replace( window.location.origin, '' );
	const params = {
		redirect_to: destination,
		cancel_to: cancelDestination || relativeCurrentPath,
		signup: '1',
		...( historyBack && { history_back: '1' } ),
		...extraParams,
	};

	persistSignupDestination( destination );
	setSignupCompleteSlug( siteSlug );
	setSignupCompleteFlowName( flowName );
	setSignupCompleteStepName( stepName );

	const products = [ ...( plan ? [ plan ] : [] ), ...extraProducts ];
	const productSlugs = products.length > 0 ? `/${ products.join( ',' ) }` : '';

	// If no products are provided, we might have added plan to the cart so we just go to the checkout page directly.
	// If the flag forceRedirection is true, we also go to the checkout page via redirection.
	// The theme upsell link does not work with siteId and requires a siteSlug.
	// See https://github.com/Automattic/wp-calypso/pull/64899
	browserLocation.replace(
		addQueryArgs( `/checkout/${ encodeURIComponent( siteSlug ) }${ productSlugs }`, params )
	);
};
