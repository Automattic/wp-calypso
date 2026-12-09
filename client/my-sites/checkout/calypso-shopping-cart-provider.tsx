import { ShoppingCartProvider } from '@automattic/shopping-cart';
import { useMemo, PropsWithChildren } from 'react';
import { useSelector } from 'calypso/state';
import { getSelectedSiteSlug } from 'calypso/state/ui/selectors';
import { useCalypsoCheckoutNotices } from './calypso-checkout-notices';
import { cartManagerClient } from './cart-manager-client';
import CartMessages from './src/components/cart-messages';
import useCartKey from './use-cart-key';

// A convenience wrapper around ShoppingCartProvider to set the necessary props
// for calypso and to display error and success messages returned from calls to
// the cart endpoint.
export default function CalypsoShoppingCartProvider( {
	children,
	shouldShowPersistentErrors,
}: PropsWithChildren< {
	/**
	 * Persistent errors like "Purchases are disabled for this site" are returned
	 * during cart fetch (regular cart errors are transient and only are returned
	 * when changing the cart). We want to display these errors only in certain
	 * contexts where they will make sense (like checkout), not in every place
	 * that happens to render this component (like the plans page).
	 */
	shouldShowPersistentErrors?: boolean;
} > ) {
	const options = useMemo(
		() => ( {
			refetchOnWindowFocus: true,
		} ),
		[]
	);

	return (
		<ShoppingCartProvider managerClient={ cartManagerClient } options={ options }>
			<CalypsoCartMessages shouldShowPersistentErrors={ shouldShowPersistentErrors } />
			{ children }
		</ShoppingCartProvider>
	);
}

function CalypsoCartMessages( {
	shouldShowPersistentErrors,
}: {
	shouldShowPersistentErrors?: boolean;
} ) {
	const cartKey = useCartKey();
	const siteSlug = useSelector( getSelectedSiteSlug );
	const notices = useCalypsoCheckoutNotices();
	return (
		<CartMessages
			cartKey={ cartKey }
			siteSlug={ siteSlug }
			notices={ notices }
			shouldShowPersistentErrors={ shouldShowPersistentErrors }
		/>
	);
}
