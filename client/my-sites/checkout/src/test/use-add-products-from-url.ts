/**
 * @vitest-environment jsdom
 */
import { createRequestCartProduct } from '@automattic/shopping-cart';
import { renderHook, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import useAddProductsFromUrl from '../hooks/use-add-products-from-url';

const replaceProductsInCart = vi.fn().mockResolvedValue( undefined );
const updateLocation = vi.fn().mockResolvedValue( undefined );
vi.mock( '@automattic/shopping-cart', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/shopping-cart' ) >() ),
	useShoppingCart: () => ( { replaceProductsInCart, updateLocation } ),
} ) );

beforeEach( () => vi.clearAllMocks() );

it.each( [ true, false ] )(
	'restores domains with replacement enabled: %s',
	async ( replaceInitialProducts ) => {
		const products = [
			createRequestCartProduct( { product_slug: 'domain_reg', meta: 'example.com' } ),
		];
		const addProductsToCart = vi.fn().mockResolvedValue( undefined );
		const applyCoupon = vi.fn().mockResolvedValue( undefined );
		const { result } = renderHook( () =>
			useAddProductsFromUrl( {
				cartKey: 'no-site',
				isLoadingCart: false,
				isCartPendingUpdate: false,
				productsForCart: products,
				areCartProductsPreparing: false,
				couponCodeFromUrl: 'SALE',
				applyCoupon,
				addProductsToCart,
				addingRenewals: false,
				replaceInitialProducts,
			} )
		);
		await waitFor( () => expect( result.current ).toBe( false ) );
		expect(
			replaceInitialProducts ? replaceProductsInCart : addProductsToCart
		).toHaveBeenCalledWith( products );
		expect(
			replaceInitialProducts ? addProductsToCart : replaceProductsInCart
		).not.toHaveBeenCalled();
		expect( applyCoupon ).toHaveBeenCalledWith( 'SALE' );
	}
);
