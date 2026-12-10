/**
 * @vitest-environment jsdom
 */
import { purchaseQuery } from '@automattic/api-queries';
import { checkoutTheme } from '@automattic/composite-checkout';
import { LocaleProvider } from '@automattic/i18n-utils';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { ThemeProvider } from '@emotion/react';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { CheckoutHostProvider } from '../../hooks/use-checkout-host';
import { ManualRenewalAutoRenewCheckbox } from '../manual-renewal-auto-renew-checkbox';
import type { Purchase } from '@automattic/api-core';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';

const mockReplaceProductInCart = vi.fn();
let mockResponseCart: ResponseCart = getEmptyResponseCart();

vi.mock( '@automattic/shopping-cart', async () => {
	const actual = await vi.importActual< typeof import( '@automattic/shopping-cart' ) >(
		'@automattic/shopping-cart'
	);
	return {
		...actual,
		useShoppingCart: () => ( {
			responseCart: mockResponseCart,
			replaceProductInCart: mockReplaceProductInCart,
			isPendingUpdate: false,
		} ),
	};
} );

function makeRenewal( {
	uuid,
	purchaseId,
	productSlug,
	productName,
	extra = {},
}: {
	uuid: string;
	purchaseId: number;
	productSlug: string;
	productName: string;
	extra?: ResponseCartProduct[ 'extra' ];
} ): ResponseCartProduct {
	return {
		...getEmptyResponseCartProduct(),
		uuid,
		product_slug: productSlug,
		product_name: productName,
		subscription_id: String( purchaseId ),
		extra: { purchaseType: 'renewal', ...extra },
	};
}

const plan = makeRenewal( {
	uuid: 'plan',
	purchaseId: 1,
	productSlug: 'business-bundle',
	productName: 'WordPress.com Business',
} );
const otherPlan = makeRenewal( {
	uuid: 'other-plan',
	purchaseId: 2,
	productSlug: 'personal-bundle',
	productName: 'WordPress.com Personal',
} );

function renderCheckbox( {
	products,
	canReenableAutoRenew,
	isGiftPurchase = false,
	localeSlug = 'en',
}: {
	products: ResponseCartProduct[];
	canReenableAutoRenew: Record< number, boolean >;
	isGiftPurchase?: boolean;
	localeSlug?: string;
} ) {
	mockResponseCart = { ...getEmptyResponseCart(), products };
	// The purchases are already loaded, so the test makes no request for them.
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { staleTime: Infinity } },
	} );
	Object.entries( canReenableAutoRenew ).forEach( ( [ purchaseId, canReenable ] ) => {
		queryClient.setQueryData( purchaseQuery( Number( purchaseId ) ).queryKey, {
			ID: Number( purchaseId ),
			can_reenable_auto_renewal: canReenable,
		} as Purchase );
	} );

	renderWithProvider(
		<LocaleProvider localeSlug={ localeSlug }>
			<CheckoutHostProvider
				cartKey="no-site"
				siteId={ null }
				user={ null }
				sitelessCheckoutType={ undefined }
				isGiftPurchase={ isGiftPurchase }
				isAgencyPurchase={ false }
				getCheckoutUrl={ () => window.location.href }
				pendingPageOrigin={ null }
				signupFlow={ null }
				onLeave={ () => {} }
				logOut={ () => {} }
				onQuantityChange={ () => {} }
				notices={ { showNotice: () => {}, removeNotice: () => {} } }
			>
				<ThemeProvider theme={ checkoutTheme }>
					<ManualRenewalAutoRenewCheckbox />
				</ThemeProvider>
			</CheckoutHostProvider>
		</LocaleProvider>,
		{ queryClient }
	);
}

describe( 'ManualRenewalAutoRenewCheckbox', () => {
	beforeEach( () => {
		mockReplaceProductInCart.mockReset().mockResolvedValue( getEmptyResponseCart() );
	} );

	// The server leaves auto-renew off for a renewal that sends a choice, and only
	// turns it on afterwards when that is allowed, so a choice must not be sent
	// for a purchase that cannot turn auto-renew back on.
	it( 'sends the default choice only for renewals that can turn auto-renew back on', async () => {
		renderCheckbox( {
			products: [ plan, otherPlan ],
			canReenableAutoRenew: { 1: true, 2: false },
		} );

		const checkbox = await screen.findByRole( 'checkbox', { name: 'Turn on auto-renew' } );
		expect( checkbox ).toBeChecked();
		expect( checkbox ).toHaveAccessibleDescription(
			'We will attempt to renew it automatically before it expires.'
		);
		await waitFor( () =>
			expect( mockReplaceProductInCart.mock.calls ).toEqual( [
				[ 'plan', { extra: { purchaseType: 'renewal', manual_renewal_enable_auto_renew: true } } ],
			] )
		);
	} );

	it( 'is hidden when no renewal can turn auto-renew back on', async () => {
		renderCheckbox( { products: [ plan ], canReenableAutoRenew: { 1: false } } );

		await waitFor( () => expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument() );
		expect( mockReplaceProductInCart ).not.toHaveBeenCalled();
	} );

	it( 'is hidden for a gift', () => {
		renderCheckbox( {
			products: [ plan ],
			canReenableAutoRenew: { 1: true },
			isGiftPurchase: true,
		} );

		expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument();
		expect( mockReplaceProductInCart ).not.toHaveBeenCalled();
	} );

	// Without the checkbox the server turns auto-renew back on as before, so it
	// can ship before its strings are translated.
	it( 'is hidden until its strings are translated', () => {
		renderCheckbox( { products: [ plan ], canReenableAutoRenew: { 1: true }, localeSlug: 'fr' } );

		expect( screen.queryByRole( 'checkbox' ) ).not.toBeInTheDocument();
		expect( mockReplaceProductInCart ).not.toHaveBeenCalled();
	} );

	it( 'sends one choice to every eligible renewal', async () => {
		const products = [
			{ ...plan, extra: { ...plan.extra, manual_renewal_enable_auto_renew: true } },
			{ ...otherPlan, extra: { ...otherPlan.extra, manual_renewal_enable_auto_renew: true } },
		];
		renderCheckbox( { products, canReenableAutoRenew: { 1: true, 2: true } } );

		const checkbox = await screen.findByRole( 'checkbox', { name: 'Turn on auto-renew' } );
		expect( checkbox ).toHaveAccessibleDescription(
			'We will attempt to renew them automatically before they expire.'
		);

		await userEvent.click( checkbox );

		expect( mockReplaceProductInCart.mock.calls ).toEqual( [
			[ 'plan', { extra: { purchaseType: 'renewal', manual_renewal_enable_auto_renew: false } } ],
			[
				'other-plan',
				{ extra: { purchaseType: 'renewal', manual_renewal_enable_auto_renew: false } },
			],
		] );
	} );

	it( 'shows the new choice while the cart saves it', async () => {
		mockReplaceProductInCart.mockReturnValue( new Promise( () => {} ) );
		const products = [
			{ ...plan, extra: { ...plan.extra, manual_renewal_enable_auto_renew: true } },
		];
		renderCheckbox( { products, canReenableAutoRenew: { 1: true } } );
		const checkbox = await screen.findByRole( 'checkbox', { name: 'Turn on auto-renew' } );

		await userEvent.click( checkbox );

		expect( checkbox ).not.toBeChecked();
	} );
} );
