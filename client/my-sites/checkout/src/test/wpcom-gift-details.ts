import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { createTransactionEndpointCartFromResponseCart } from '../lib/translate-cart';
import { addWpcomGiftDetailsToCart } from '../lib/wpcom-gift-details';

const giftDetails = {
	buyerName: 'Ana',
	buyerEmail: 'ana@example.com',
	recipientName: ' Lena ',
	recipientEmail: 'lena@example.com',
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
