import { createShoppingCartManagerClient } from '@automattic/shopping-cart';
import wpcomRequest from '../wpcom-request';
import type {
	RequestCart,
	CartKey,
	ResponseCart,
	ResponseCartProduct,
} from '@automattic/shopping-cart';

export const wpcomGetCart = ( cartKey: CartKey ) => {
	let source;
	try {
		source = window?.location?.pathname;
	} catch {
		// Ignore failures here if window is not present.
	}
	return wpcomRequest< ResponseCart< ResponseCartProduct > >( {
		path: `/me/shopping-cart/${ cartKey }?source=${ source ?? 'unknown' }`,
		method: 'GET',
		apiVersion: '1.1',
	} );
};
const wpcomSetCart = ( cartKey: CartKey, cartData: RequestCart ) =>
	wpcomRequest< ResponseCart< ResponseCartProduct > >( {
		path: `/me/shopping-cart/${ cartKey }`,
		apiVersion: '1.1',
		method: 'POST',
		body: cartData,
	} );

// A cart manager that saw a failed cart fetch keeps its queued actions and never syncs again. A
// flow that retries on the same page would then wait forever, so each cart change gets a new
// client instead of one client for the page.
export const createCartManagerClient = () =>
	createShoppingCartManagerClient( {
		getCart: wpcomGetCart,
		setCart: wpcomSetCart,
	} );
