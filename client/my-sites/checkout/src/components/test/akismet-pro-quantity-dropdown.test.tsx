/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider } from '@automattic/composite-checkout';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { CheckoutHostProvider, type CheckoutQuantityChange } from '../../hooks/use-checkout-host';
import { AkismetProQuantityDropDown } from '../akismet-pro-quantity-dropdown';

function renderDropdown( onQuantityChange: ( change: CheckoutQuantityChange ) => void ) {
	const responseCart = {
		...getEmptyResponseCart(),
		products: [
			{
				...getEmptyResponseCartProduct(),
				uuid: 'a',
				product_slug: 'ak_pro5h_yearly',
				product_id: 2370,
				quantity: 2,
			},
		],
	};
	renderWithProvider(
		<CheckoutHostProvider
			cartKey="no-user"
			siteId={ null }
			user={ null }
			sitelessCheckoutType="akismet"
			isGiftPurchase={ false }
			isAgencyPurchase={ false }
			getCheckoutUrl={ () => window.location.href }
			pendingPageOrigin={ null }
			signupFlow={ null }
			onLeave={ () => {} }
			logOut={ () => {} }
			onQuantityChange={ onQuantityChange }
			notices={ { showNotice: () => {}, removeNotice: () => {} } }
		>
			<CheckoutProvider paymentMethods={ [] } paymentProcessors={ {} }>
				<AkismetProQuantityDropDown
					id="a"
					responseCart={ responseCart }
					setForceShowAkQuantityDropdown={ vi.fn() }
					onChangeAkProQuantity={ vi.fn() }
					toggle={ vi.fn() }
					isOpen={ false }
				/>
			</CheckoutProvider>
		</CheckoutHostProvider>
	);
}

describe( 'AkismetProQuantityDropDown', () => {
	it( 'tells the host the quantity in the cart instead of changing the URL', () => {
		const onQuantityChange = vi.fn();
		const replaceState = vi.spyOn( window.history, 'replaceState' );

		renderDropdown( onQuantityChange );

		expect( onQuantityChange ).toHaveBeenCalledWith( {
			productSlug: 'ak_pro5h_yearly',
			quantity: 2,
		} );
		expect( replaceState ).not.toHaveBeenCalled();
		replaceState.mockRestore();
	} );
} );
