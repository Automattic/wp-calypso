import 'calypso/state/products-list/init';
import { hasMarketplaceProduct } from '@automattic/calypso-products';
import { createSelector } from '@automattic/state-utils';
import { getProductsList } from '../selectors/get-products-list';

export const isMarketplaceProduct = createSelector(
	( state, productSlug ) => {
		const productsList = getProductsList( state );
		return productsList ? hasMarketplaceProduct( productsList, productSlug ) : false;
	},
	( state ) => [ getProductsList( state ) ]
);
