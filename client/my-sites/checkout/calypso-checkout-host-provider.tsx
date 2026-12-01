import { useSelector } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { useCalypsoCheckoutLeave } from './calypso-checkout-leave';
import { getCalypsoCheckoutUrl, getCalypsoPendingPageOrigin } from './calypso-checkout-return-urls';
import { useCalypsoCheckoutSignupFlow } from './calypso-checkout-signup-flow';
import { CheckoutHostProvider } from './src/hooks/use-checkout-host';
import useCartKey from './use-cart-key';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';
import type { PropsWithChildren } from 'react';

const SITELESS_CHECKOUT_PATH_PREFIXES: [ string, SitelessCheckoutType ][] = [
	[ '/checkout/jetpack/', 'jetpack' ],
	[ '/checkout/akismet/', 'akismet' ],
	[ '/checkout/marketplace/', 'marketplace' ],
	[ '/checkout/passport/', 'marketplace' ],
	[ '/checkout/unified/', 'unified' ],
	[ '/checkout/wpcom/', 'wpcom' ],
	[ '/checkout/studio/', 'studio' ],
	[ '/checkout/agency/', 'a4a' ],
];

/**
 * Returns the siteless checkout type that the checkout route for a path starts
 * checkout with (see `index.js`).
 *
 * The generic `/checkout/:product` route can also start a logged-out Jetpack
 * or domain-only checkout, which the path alone doesn't show, so those come
 * back `undefined`.
 */
function getSitelessCheckoutTypeFromPath( pathname: string ): SitelessCheckoutType | undefined {
	return SITELESS_CHECKOUT_PATH_PREFIXES.find( ( [ prefix ] ) =>
		pathname.startsWith( prefix )
	)?.[ 1 ];
}

/**
 * Renders `CheckoutHostProvider` with the cart, site, user and kind of checkout
 * of the current Calypso page, for Calypso pages that render checkout
 * components outside `CheckoutMain`. Render it inside the shopping cart
 * provider.
 */
export default function CalypsoCheckoutHostProvider( {
	siteSlug,
	children,
}: PropsWithChildren< {
	/** The site leaving checkout returns to, if the page has one. */
	siteSlug?: string;
} > ) {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const siteId = useSelector( getSelectedSiteId );
	const user = useSelector( getCurrentUser );
	const { pathname } = window.location;
	const sitelessCheckoutType = getSitelessCheckoutTypeFromPath( pathname );
	const onLeave = useCalypsoCheckoutLeave( {
		cartKey,
		siteSlug,
		siteId: siteId ?? undefined,
		sitelessCheckoutType,
	} );
	return (
		<CheckoutHostProvider
			cartKey={ cartKey }
			siteId={ siteId }
			user={ user }
			sitelessCheckoutType={ sitelessCheckoutType }
			isGiftPurchase={ pathname.startsWith( '/checkout/' ) && pathname.includes( '/gift/' ) }
			getCheckoutUrl={ getCalypsoCheckoutUrl }
			pendingPageOrigin={ getCalypsoPendingPageOrigin( sitelessCheckoutType ) }
			signupFlow={ signupFlow }
			onLeave={ onLeave }
		>
			{ children }
		</CheckoutHostProvider>
	);
}
