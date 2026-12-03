/**
 * @vitest-environment jsdom
 */
import { purchaseQuery } from '@automattic/api-queries';
import { CheckoutProvider } from '@automattic/composite-checkout';
import { getEmptyResponseCart, getEmptyResponseCartProduct } from '@automattic/shopping-cart';
import { RestorableProductsProvider } from '@automattic/wpcom-checkout';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { CheckoutHostProvider } from '../../hooks/use-checkout-host';
import { WPOrderReviewLineItems } from '../wp-order-review-line-items';
import type { OnChangeItemVariant } from '../item-variation-picker';
import type { Purchase } from '@automattic/api-core';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';

vi.mock( 'calypso/my-sites/checkout/src/hooks/product-variants', () => ( {
	useGetProductVariants: () => [
		{ productSlug: 'jetpack_backup_t1_yearly', productId: 2100, termIntervalInMonths: 12 },
		{ productSlug: 'jetpack_backup_t1_monthly', productId: 2101, termIntervalInMonths: 1 },
	],
} ) );
vi.mock( '../item-variation-picker', () => ( {
	ItemVariationPicker: ( {
		id,
		onChangeItemVariant,
	}: {
		id: string;
		onChangeItemVariant: OnChangeItemVariant;
	} ) => (
		<button
			onClick={ () => onChangeItemVariant( id, 'jetpack_backup_t1_monthly', 2101, undefined ) }
		>
			Switch to monthly
		</button>
	),
} ) );
vi.mock( 'calypso/my-sites/plans-features-main/hooks/use-renewal-price-experiment', () => ( {
	useRenewalPricingExperiment: () => [ false, 'control' ],
	isRenewalPricingTreatment: () => false,
} ) );

function buildLicense( uuid: string, cartItemIndex: number ): ResponseCartProduct {
	return {
		...getEmptyResponseCartProduct(),
		uuid,
		product_slug: 'jetpack_backup_t1_yearly',
		product_id: 2100,
		product_name: 'Jetpack VaultPress Backup',
		extra: { mergeIdenticalItems: true, cart_item_index: cartItemIndex },
	};
}

describe( 'WPOrderReviewLineItems', () => {
	it( 'changes the term of every license merged into one line', async () => {
		const onChangeSelection = vi.fn();
		const responseCart = {
			...getEmptyResponseCart(),
			products: [ buildLicense( 'a', 0 ), buildLicense( 'b', 1 ), buildLicense( 'c', 2 ) ],
		};

		renderWithProvider(
			<CheckoutHostProvider
				cartKey="no-site"
				siteId={ null }
				user={ null }
				sitelessCheckoutType={ undefined }
				isGiftPurchase={ false }
				isAgencyPurchase={ false }
				getCheckoutUrl={ () => window.location.href }
				pendingPageOrigin={ null }
				signupFlow={ null }
				onLeave={ () => {} }
				logOut={ () => {} }
			>
				<CheckoutProvider paymentMethods={ [] } paymentProcessors={ {} }>
					<RestorableProductsProvider>
						<WPOrderReviewLineItems
							responseCart={ responseCart }
							removeProductFromCart={ vi.fn() }
							replaceProductInCart={ vi.fn() }
							addProductsToCart={ vi.fn() }
							removeCoupon={ vi.fn() }
							onChangeSelection={ onChangeSelection }
							isPwpoUser={ false }
						/>
					</RestorableProductsProvider>
				</CheckoutProvider>
			</CheckoutHostProvider>
		);

		await userEvent.click( screen.getByRole( 'button', { name: 'Switch to monthly' } ) );

		expect( onChangeSelection.mock.calls ).toEqual(
			[ 'a', 'b', 'c' ].map( ( uuid ) => [ uuid, 'jetpack_backup_t1_monthly', 2101, undefined ] )
		);
	} );
} );

describe( 'WPOrderReviewLineItems manual renewal auto-renew choice', () => {
	const purchaseId = 123;

	function renderRenewal( {
		canReenableAutoRenew,
		replaceProductInCart,
	}: {
		canReenableAutoRenew: boolean;
		replaceProductInCart: ReturnType< typeof vi.fn >;
	} ) {
		const renewal: ResponseCartProduct = {
			...getEmptyResponseCartProduct(),
			uuid: 'renewal',
			product_slug: 'business-bundle',
			product_name: 'WordPress.com Business',
			subscription_id: String( purchaseId ),
			extra: { purchaseType: 'renewal' },
		};
		const responseCart: ResponseCart = { ...getEmptyResponseCart(), products: [ renewal ] };
		// The purchase is already loaded, so the test makes no request for it.
		const queryClient = new QueryClient( {
			defaultOptions: { queries: { staleTime: Infinity } },
		} );
		queryClient.setQueryData( purchaseQuery( purchaseId ).queryKey, {
			ID: purchaseId,
			can_reenable_auto_renewal: canReenableAutoRenew,
		} as Purchase );

		renderWithProvider(
			<CheckoutHostProvider
				cartKey="no-site"
				siteId={ null }
				user={ null }
				sitelessCheckoutType={ undefined }
				isGiftPurchase={ false }
				isAgencyPurchase={ false }
				getCheckoutUrl={ () => window.location.href }
				pendingPageOrigin={ null }
				signupFlow={ null }
				onLeave={ () => {} }
				logOut={ () => {} }
			>
				<CheckoutProvider paymentMethods={ [] } paymentProcessors={ {} }>
					<RestorableProductsProvider>
						<WPOrderReviewLineItems
							responseCart={ responseCart }
							removeProductFromCart={ vi.fn() }
							replaceProductInCart={ replaceProductInCart }
							addProductsToCart={ vi.fn() }
							removeCoupon={ vi.fn() }
							isPwpoUser={ false }
						/>
					</RestorableProductsProvider>
				</CheckoutProvider>
			</CheckoutHostProvider>,
			{ queryClient }
		);
	}

	// The server leaves auto-renew off for a renewal that sends a choice, and only
	// turns it on afterwards when that is allowed, so a choice must not be sent
	// for a purchase that cannot turn auto-renew back on.
	it.each( [
		{
			canReenableAutoRenew: true,
			expectedCalls: [
				[
					'renewal',
					{ extra: { purchaseType: 'renewal', manual_renewal_enable_auto_renew: true } },
				],
			],
		},
		{ canReenableAutoRenew: false, expectedCalls: [] },
	] )(
		'sends the default choice only when auto-renew can be turned back on ($canReenableAutoRenew)',
		async ( { canReenableAutoRenew, expectedCalls } ) => {
			const replaceProductInCart = vi.fn().mockResolvedValue( getEmptyResponseCart() );

			renderRenewal( { canReenableAutoRenew, replaceProductInCart } );

			await waitFor( () => expect( replaceProductInCart.mock.calls ).toEqual( expectedCalls ) );
		}
	);

	it( 'sends the customer turning auto-renew off', async () => {
		const replaceProductInCart = vi.fn().mockResolvedValue( getEmptyResponseCart() );
		renderRenewal( { canReenableAutoRenew: true, replaceProductInCart } );

		await userEvent.click( await screen.findByRole( 'checkbox', { name: 'Turn on auto-renew' } ) );

		expect( replaceProductInCart ).toHaveBeenLastCalledWith( 'renewal', {
			extra: { purchaseType: 'renewal', manual_renewal_enable_auto_renew: false },
		} );
	} );
} );
