import { useCalypsoCheckoutLeave } from './calypso-checkout-leave';
import CheckoutMain, { type CheckoutMainProps } from './src/components/checkout-main';
import { getCheckoutSiteSlug } from './src/lib/get-checkout-site-slug';

/**
 * Renders `CheckoutMain` with the `onLeave` of a Calypso host (see
 * `useCalypsoCheckoutLeave()`). Render it inside the shopping cart and query
 * client providers.
 */
export default function CalypsoCheckoutMain( {
	previousPath,
	...props
}: Omit< CheckoutMainProps, 'onLeave' > & {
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
	return <CheckoutMain { ...props } onLeave={ onLeave } />;
}
