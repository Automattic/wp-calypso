/**
 * @vitest-environment jsdom
 */
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import {
	contactDetailsActions,
	contactDetailsStore,
	resetCheckoutStores,
	wpcomGiftDetailsStore,
} from '../lib/checkout-stores';
import { createTransactionEndpointCartFromResponseCart } from '../lib/translate-cart';
import {
	addWpcomGiftDetailsToCart,
	restoreWpcomGiftDetailsAfterLogin,
	saveWpcomGiftDetailsForLogin,
} from '../lib/wpcom-gift-details';

const giftDetails = {
	buyerName: 'Ana',
	buyerEmail: 'ana@example.com',
	recipientName: ' Lena ',
	recipientEmail: 'lena@example.com',
	recipientEmailConfirmation: 'lena@example.com',
	message: 'Enjoy!',
};

function getCart( extra: { isWpcomGiftSitelessCheckout?: boolean } ) {
	return {
		...getEmptyResponseCart(),
		products: [ { ...getEmptyResponseCartProduct(), extra } ],
	};
}

describe( 'addWpcomGiftDetailsToCart', () => {
	it( 'sends the gift details with the gift product in the transaction', () => {
		const cart = createTransactionEndpointCartFromResponseCart( {
			siteId: undefined,
			contactDetails: null,
			responseCart: addWpcomGiftDetailsToCart(
				getCart( { isWpcomGiftSitelessCheckout: true } ),
				giftDetails
			),
		} );

		expect( cart.products[ 0 ].extra ).toEqual( {
			isWpcomGiftSitelessCheckout: true,
			gift_buyer_name: 'Ana',
			gift_buyer_email: 'ana@example.com',
			gift_recipient_name: 'Lena',
			gift_recipient_email: 'lena@example.com',
			gift_message: 'Enjoy!',
		} );
	} );

	it( 'leaves other carts alone', () => {
		const cart = getCart( {} );

		expect( addWpcomGiftDetailsToCart( cart, giftDetails ) ).toEqual( cart );
	} );
} );

describe( 'saveWpcomGiftDetailsForLogin and restoreWpcomGiftDetailsAfterLogin', () => {
	beforeEach( () => {
		window.sessionStorage.clear();
		resetCheckoutStores();
	} );

	it( 'restores saved gift details once after login and removes them from sessionStorage', () => {
		saveWpcomGiftDetailsForLogin( giftDetails );

		restoreWpcomGiftDetailsAfterLogin();

		expect( wpcomGiftDetailsStore.get() ).toEqual( giftDetails );

		resetCheckoutStores();
		restoreWpcomGiftDetailsAfterLogin();

		expect( wpcomGiftDetailsStore.get().recipientName ).toBe( '' );
	} );
} );

describe( 'contactDetailsActions.prefillEmail', () => {
	beforeEach( () => {
		resetCheckoutStores();
	} );

	it( 'replaces an earlier prefill after the billing step has been validated', () => {
		contactDetailsActions.prefillEmail( 'ana@example.com' );
		contactDetailsActions.touchContactFields();

		contactDetailsActions.prefillEmail( 'ana.maria@example.com' );

		expect( contactDetailsStore.get().email?.value ).toBe( 'ana.maria@example.com' );
	} );

	it( 'keeps an email the buyer typed in the billing step', () => {
		contactDetailsActions.prefillEmail( 'ana@example.com' );
		contactDetailsActions.updateEmail( 'billing@example.com' );

		contactDetailsActions.prefillEmail( 'ana.maria@example.com' );

		expect( contactDetailsStore.get().email?.value ).toBe( 'billing@example.com' );
	} );
} );
