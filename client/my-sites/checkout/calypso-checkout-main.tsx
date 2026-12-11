import { useCalypsoCheckoutLeave } from './calypso-checkout-leave';
import { useCalypsoCheckoutLogOut } from './calypso-checkout-log-out';
import { useCalypsoCheckoutNotices } from './calypso-checkout-notices';
import { useCalypsoCheckoutQuantityChange } from './calypso-checkout-quantity-change';
import CheckoutMain, { type CheckoutMainProps } from './src/components/checkout-main';
import { getCheckoutSiteSlug } from './src/lib/get-checkout-site-slug';
import useValidCheckoutBackUrl from './use-valid-checkout-back-url';

/**
 * Renders `CheckoutMain` with the `onLeave`, `logOut`, `onQuantityChange` and
 * `notices` of a Calypso host (see `useCalypsoCheckoutLeave()`,
 * `useCalypsoCheckoutLogOut()`, `useCalypsoCheckoutQuantityChange()` and
 * `useCalypsoCheckoutNotices()`). It sets `canChangePlan` when
 * checkout has a valid back URL (see `useValidCheckoutBackUrl()`). Render it
 * inside the shopping cart and query client providers.
 */
export default function CalypsoCheckoutMain( {
	previousPath,
	...props
}: Omit<
	CheckoutMainProps,
	'onLeave' | 'logOut' | 'canChangePlan' | 'onQuantityChange' | 'notices'
> & {
	/** Where leaving checkout goes instead of the previous route, like an A4A page. */
	previousPath?: string;
} ) {
	const siteSlug = getCheckoutSiteSlug( props );
	const onLeave = useCalypsoCheckoutLeave( {
		cartKey: props.cartKey,
		siteSlug,
		siteId: props.siteId,
		sitelessCheckoutType: props.sitelessCheckoutType,
		previousPath,
	} );
	const checkoutBackUrl = useValidCheckoutBackUrl( siteSlug, {
		siteId: props.siteId,
		sitelessCheckoutType: props.sitelessCheckoutType,
	} );
	const logOut = useCalypsoCheckoutLogOut();
	const onQuantityChange = useCalypsoCheckoutQuantityChange( props.sitelessCheckoutType );
	const notices = useCalypsoCheckoutNotices();
	return (
		<CheckoutMain
			{ ...props }
			canChangePlan={ Boolean( checkoutBackUrl ) }
			onLeave={ onLeave }
			logOut={ logOut }
			onQuantityChange={ onQuantityChange }
			notices={ notices }
		/>
	);
}
