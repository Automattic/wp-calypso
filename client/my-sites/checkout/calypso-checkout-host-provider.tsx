import { useSelector } from 'calypso/state';
import { getCurrentUser } from 'calypso/state/current-user/selectors';
import { getSelectedSiteId } from 'calypso/state/ui/selectors';
import { AGENCY_CHECKOUT_PATH } from './agency-checkout/lib/agency-checkout-params';
import { useCalypsoCheckoutLeave } from './calypso-checkout-leave';
import { useCalypsoCheckoutLogOut } from './calypso-checkout-log-out';
import { useCalypsoCheckoutNotices } from './calypso-checkout-notices';
import { useCalypsoCheckoutQuantityChange } from './calypso-checkout-quantity-change';
import { getCalypsoCheckoutUrl, getCalypsoPendingPageOrigin } from './calypso-checkout-return-urls';
import { useCalypsoCheckoutSignupFlow } from './calypso-checkout-signup-flow';
import { CheckoutHostProvider } from './src/hooks/use-checkout-host';
import useCartKey from './use-cart-key';
import type { SitelessCheckoutType } from '@automattic/wpcom-checkout';
import type { ComponentProps, PropsWithChildren } from 'react';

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
 * Whether a path is the `/checkout/gift/:productSlug` route, which buys a new
 * plan as a gift. Gifting a renewal also has `/gift/` in its paths
 * (`/checkout/:product/gift/:purchaseId`, `/checkout/gift/thank-you/:site`).
 */
function isWpcomGiftCheckoutPath( pathname: string ): boolean {
	return /^\/checkout\/gift\/(?!thank-you\/)/.test( pathname );
}

/**
 * Returns the siteless checkout type that the checkout route for a path starts
 * checkout with (see `index.js`).
 *
 * The generic `/checkout/:product` route can also start a logged-out Jetpack
 * or domain-only checkout, which the path alone doesn't show, so those come
 * back `undefined`.
 */
function getSitelessCheckoutTypeFromPath( pathname: string ): SitelessCheckoutType | undefined {
	if ( isWpcomGiftCheckoutPath( pathname ) ) {
		return 'wpcom-gift';
	}
	return SITELESS_CHECKOUT_PATH_PREFIXES.find( ( [ prefix ] ) =>
		pathname.startsWith( prefix )
	)?.[ 1 ];
}

/**
 * Renders `CheckoutHostProvider` with the cart, site, user and kind of checkout
 * of the current Calypso page, for Calypso pages that render checkout
 * components outside `CheckoutMain`. Render it inside the shopping cart
 * provider.
 *
 * Leaving checkout does nothing unless `canLeave` is set, since building the
 * Calypso `onLeave` loads the cart and the site.
 */
export default function CalypsoCheckoutHostProvider( {
	canLeave = false,
	siteSlug,
	children,
}: PropsWithChildren< {
	/** Whether the page lets the buyer leave checkout, like the checkout masterbar. */
	canLeave?: boolean;
	/** The site leaving checkout returns to, if the page has one. */
	siteSlug?: string;
} > ) {
	const cartKey = useCartKey();
	const signupFlow = useCalypsoCheckoutSignupFlow();
	const siteId = useSelector( getSelectedSiteId );
	const user = useSelector( getCurrentUser );
	const logOut = useCalypsoCheckoutLogOut();
	const notices = useCalypsoCheckoutNotices();
	const { pathname } = window.location;
	const sitelessCheckoutType = getSitelessCheckoutTypeFromPath( pathname );
	const onQuantityChange = useCalypsoCheckoutQuantityChange( sitelessCheckoutType );
	const hostProps: HostProps = {
		cartKey,
		siteId,
		user,
		sitelessCheckoutType,
		isGiftPurchase:
			pathname.startsWith( '/checkout/' ) &&
			pathname.includes( '/gift/' ) &&
			! isWpcomGiftCheckoutPath( pathname ),
		isAgencyPurchase: pathname.startsWith( AGENCY_CHECKOUT_PATH ),
		getCheckoutUrl: getCalypsoCheckoutUrl,
		pendingPageOrigin: getCalypsoPendingPageOrigin( sitelessCheckoutType ),
		signupFlow,
		logOut,
		onQuantityChange,
		notices,
	};
	if ( canLeave ) {
		return (
			<HostProviderWithCalypsoLeave { ...hostProps } siteSlug={ siteSlug }>
				{ children }
			</HostProviderWithCalypsoLeave>
		);
	}
	return (
		<CheckoutHostProvider { ...hostProps } onLeave={ noop }>
			{ children }
		</CheckoutHostProvider>
	);
}

type HostProps = Omit< ComponentProps< typeof CheckoutHostProvider >, 'onLeave' | 'children' >;

function noop() {}

function HostProviderWithCalypsoLeave( {
	siteSlug,
	children,
	...hostProps
}: PropsWithChildren< HostProps & { siteSlug?: string } > ) {
	const onLeave = useCalypsoCheckoutLeave( {
		cartKey: hostProps.cartKey,
		siteSlug,
		siteId: hostProps.siteId ?? undefined,
		sitelessCheckoutType: hostProps.sitelessCheckoutType,
	} );
	return (
		<CheckoutHostProvider { ...hostProps } onLeave={ onLeave }>
			{ children }
		</CheckoutHostProvider>
	);
}
