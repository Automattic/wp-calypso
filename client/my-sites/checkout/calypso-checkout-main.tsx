import { useCalypsoCheckoutLeave } from './calypso-checkout-leave';
import { useCalypsoCheckoutLogOut } from './calypso-checkout-log-out';
import CheckoutMain, { type CheckoutMainProps } from './src/components/checkout-main';
import { getCheckoutSiteSlug } from './src/lib/get-checkout-site-slug';

/**
 * Renders `CheckoutMain` with the `onLeave` and `logOut` of a Calypso host (see
 * `useCalypsoCheckoutLeave()` and `useCalypsoCheckoutLogOut()`). Render it inside the shopping cart and query
 * client providers.
 */
export default function CalypsoCheckoutMain( {
	previousPath,
	...props
}: Omit< CheckoutMainProps, 'onLeave' | 'logOut' > & {
	/** Where leaving checkout goes instead of the previous route, like an A4A page. */
	previousPath?: string;
} ) {
	const onLeave = useCalypsoCheckoutLeave( {
		cartKey: props.cartKey,
		siteSlug: getCheckoutSiteSlug( props ),
		siteId: props.siteId,
		sitelessCheckoutType: props.sitelessCheckoutType,
		previousPath,
	} );
	const logOut = useCalypsoCheckoutLogOut();
	return <CheckoutMain { ...props } onLeave={ onLeave } logOut={ logOut } />;
}
