import { browserLocation } from '@automattic/calypso-url';
import {
	isNewSiteMigrationFlow,
	isTailoredSignupFlow,
	SITE_MIGRATION_FLOW,
	STATIC_SITE_IMPORT_FLOW,
	STATIC_SITE_IMPORT_PREVIEW_FLOW,
} from '@automattic/onboarding';
import { useShoppingCart } from '@automattic/shopping-cart';
import { addQueryArgs, getQueryArg } from '@wordpress/url';
import debugFactory from 'debug';
import { useCallback } from 'react';
import { navigate } from 'calypso/lib/navigate';
import {
	clearSignupDestinationCookie,
	getSignupCompleteFlowName,
	retrieveSignupDestination,
} from 'calypso/signup/storageUtils';
import { useSelector } from 'calypso/state';
import getPreviousRoute from 'calypso/state/selectors/get-previous-route';
import { getGiftCheckoutBackUrl } from './get-gift-checkout-back-url';
// Not from the folder's index: the masterbar loads this file, and would load all of the redesign with it.
import { useSignupLeaveUrl } from './src/components/checkout-redesign/use-signup-leave';
import { sendMessageToOpener } from './src/lib/popup';
import useValidCheckoutBackUrl, { getAllowedCancelToUrl } from './use-valid-checkout-back-url';
import type { CheckoutLeaveRequest } from './src/hooks/use-checkout-host';
import type { CartKey } from '@automattic/shopping-cart';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';

const debug = debugFactory( 'calypso:leave-checkout' );

const getCloseURL = ( {
	userHasClearedCart,
	previousPath,
	siteSlug,
}: {
	userHasClearedCart: boolean;
	previousPath?: string;
	siteSlug?: string;
} ): string => {
	if (
		previousPath &&
		previousPath !== '' &&
		previousPath !== window.location.href &&
		! previousPath.includes( '/checkout/' )
	) {
		/* Regex to match /domains/add/abc123/email/def456? */
		const emailUpsellRegex = /\/domains\/add\/[^/]+\/email\/[^/]+(\?|\/|$)/;

		if ( userHasClearedCart && emailUpsellRegex.test( previousPath ) ) {
			return '/domains/add/' + siteSlug;
		}
		return previousPath;
	}

	return siteSlug ? '/plans/' + siteSlug : '/start';
};

export const leaveCheckout = ( {
	siteSlug,
	forceCheckoutBackUrl,
	previousPath,
	createUserAndSiteBeforeTransaction,
	userHasClearedCart = false,
	signupLeaveUrl,
}: {
	siteSlug?: string;
	/** Single-page signup's way out, the pricing page: it wins over everything else. */
	signupLeaveUrl?: string;
	forceCheckoutBackUrl?: string;
	previousPath?: string;
	createUserAndSiteBeforeTransaction?: boolean;
	userHasClearedCart?: boolean;
} ): void => {
	debug( 'leaving checkout with args', {
		siteSlug,
		forceCheckoutBackUrl,
		previousPath,
		createUserAndSiteBeforeTransaction,
	} );

	// Single-page signup starts on the pricing page and never falls back to onboarding.
	if ( signupLeaveUrl ) {
		if ( createUserAndSiteBeforeTransaction ) {
			try {
				window.localStorage.removeItem( 'shoppingCart' );
				window.localStorage.removeItem( 'siteParams' );
			} catch ( err ) {}
		}
		browserLocation.assign( signupLeaveUrl );
		return;
	}

	const signupFlowName = getSignupCompleteFlowName();
	const redirectToParam = getQueryArg( window.location.href, 'redirect_to' );
	const launchpadURLRegex = /^\/setup\/[a-z][a-z\-_]*[a-z]\/launchpad\b/g;
	const launchpadURLRegexMatch = redirectToParam?.toString().match( launchpadURLRegex );

	if (
		siteSlug &&
		sendMessageToOpener( siteSlug, 'checkoutCancelled' ) &&
		! [ SITE_MIGRATION_FLOW, STATIC_SITE_IMPORT_FLOW, STATIC_SITE_IMPORT_PREVIEW_FLOW ].includes(
			signupFlowName
		)
	) {
		return;
	}

	if ( isTailoredSignupFlow( signupFlowName ) ) {
		const urlFromCookie = addQueryArgs( retrieveSignupDestination(), { skippedCheckout: 1 } );
		if ( urlFromCookie ) {
			browserLocation.assign( urlFromCookie );
		}
	}

	if ( redirectToParam && launchpadURLRegexMatch ) {
		const launchpadUrl = addQueryArgs( redirectToParam?.toString(), { skippedCheckout: 1 } );
		browserLocation.assign( launchpadUrl );
		return;
	}

	// A site move's checkout gives way to the step it came from, so that step's Back doesn't return here.
	const goTo = ( url: string ) =>
		isNewSiteMigrationFlow( getQueryArg( window.location.href, 'flow' )?.toString() ?? null )
			? browserLocation.replace( url )
			: browserLocation.assign( url );

	if ( forceCheckoutBackUrl ) {
		goTo( forceCheckoutBackUrl );
		return;
	}

	const closeUrl = getCloseURL( { userHasClearedCart, previousPath, siteSlug } );

	try {
		const searchParams = new URLSearchParams( window.location.search );

		if ( searchParams.has( 'signup' ) ) {
			clearSignupDestinationCookie();
		}

		if ( createUserAndSiteBeforeTransaction ) {
			try {
				window.localStorage.removeItem( 'shoppingCart' );
				window.localStorage.removeItem( 'siteParams' );
			} catch ( err ) {}
		}

		if ( searchParams.has( 'history_back' ) ) {
			window.history.back();
			return;
		}

		if ( searchParams.has( 'cancel_to' ) ) {
			const allowedUrl = getAllowedCancelToUrl( searchParams.get( 'cancel_to' ) ?? '' );
			if ( allowedUrl ) {
				// We use a full page load instead of navigate() because navigate() uses page.show()
				// which silently fails for /setup/ Stepper routes. Since we're leaving checkout entirely,
				// the SPA optimization from navigate() provides no meaningful benefit.
				goTo( allowedUrl );
				return;
			}
			// If cancel_to is invalid (e.g., external URL), fall through to default close URL.
		}
	} catch ( error ) {
		// Silently ignore query string errors (eg: which may occur in IE since it doesn't support URLSearchParams).
		// eslint-disable-next-line no-console
		console.error( 'Error getting query string in close button' );
	}

	if ( createUserAndSiteBeforeTransaction ) {
		// We use a full page load instead of page.redirect() so that if the user already has an account and site at
		// this point, the page reloads with the cookies applied and takes them to the /plans page.
		// (page.redirect() will take to the log in page instead).
		browserLocation.assign( closeUrl );
		return;
	}

	navigate( closeUrl );
};

/**
 * Returns the `onLeave` a Calypso host gives checkout: it sends the buyer to the
 * onboarding step they picked, to the back URL in the checkout URL's query
 * (`checkoutBackUrl`, or `checkoutBackUrlDomains` once they've emptied the
 * cart), to the gifted site, or wherever `leaveCheckout()` picks from the
 * query and the route history.
 *
 * Call it inside the shopping cart and query client providers that checkout
 * uses: it reads the cart's gift details and the site.
 */
export function useCalypsoCheckoutLeave( {
	cartKey,
	siteSlug,
	siteId,
	sitelessCheckoutType,
	previousPath: previousPathFromHost,
}: {
	cartKey: CartKey;
	/** The site checkout is for, which leaving can return to. */
	siteSlug: string | undefined;
	siteId?: number;
	sitelessCheckoutType: SitelessCheckoutType | undefined;
	/** Where to go instead of the previous route, like an A4A page. */
	previousPath?: string;
} ): ( request: CheckoutLeaveRequest ) => void {
	const previousRoute = useSelector( getPreviousRoute );
	const checkoutBackUrl = useValidCheckoutBackUrl( siteSlug, { siteId, sitelessCheckoutType } );
	const checkoutBackUrlDomains = useValidCheckoutBackUrl( siteSlug, {
		siteId,
		queryArgName: 'checkoutBackUrlDomains',
		sitelessCheckoutType,
	} );
	const { responseCart } = useShoppingCart( cartKey );
	const giftBackUrl = getGiftCheckoutBackUrl( {
		giftDetails: responseCart.gift_details,
		referrer: document.referrer,
	} );
	// A logged-out siteless checkout keeps signup's cart in local storage until
	// its account and site are created. Forget it only once the buyer empties
	// the cart.
	const isLoggedOutSitelessCheckout = Boolean( sitelessCheckoutType ) && cartKey === 'no-user';
	const getSignupLeaveUrl = useSignupLeaveUrl();

	return useCallback(
		( { step, hasClearedCart }: CheckoutLeaveRequest ) => {
			leaveCheckout( {
				siteSlug,
				forceCheckoutBackUrl: getBackUrl( {
					step,
					hasClearedCart,
					checkoutBackUrl,
					checkoutBackUrlDomains,
					giftBackUrl,
				} ),
				previousPath: previousPathFromHost || previousRoute,
				createUserAndSiteBeforeTransaction: isLoggedOutSitelessCheckout && hasClearedCart,
				userHasClearedCart: hasClearedCart,
				signupLeaveUrl: getSignupLeaveUrl(),
			} );
		},
		[
			getSignupLeaveUrl,
			siteSlug,
			checkoutBackUrl,
			checkoutBackUrlDomains,
			giftBackUrl,
			previousPathFromHost,
			previousRoute,
			isLoggedOutSitelessCheckout,
		]
	);
}

/**
 * Picks the back URL to leave checkout by. A step the buyer picked wins when
 * the flow gave a URL for it. When a flow supplies a dedicated "back to
 * domains" URL, emptying the cart goes there rather than to the plan-step back
 * URL: the plan they were choosing no longer exists, so the domain step is the
 * right restart point.
 */
export function getBackUrl( {
	step,
	hasClearedCart,
	checkoutBackUrl,
	checkoutBackUrlDomains,
	giftBackUrl,
}: CheckoutLeaveRequest & {
	checkoutBackUrl: string | undefined;
	checkoutBackUrlDomains: string | undefined;
	giftBackUrl: string | undefined;
} ): string | undefined {
	if ( step === 'domains' && checkoutBackUrlDomains ) {
		return checkoutBackUrlDomains;
	}
	if ( step === 'plans' && checkoutBackUrl ) {
		return checkoutBackUrl;
	}
	if ( hasClearedCart && checkoutBackUrlDomains ) {
		return checkoutBackUrlDomains;
	}
	return checkoutBackUrl ?? giftBackUrl;
}
