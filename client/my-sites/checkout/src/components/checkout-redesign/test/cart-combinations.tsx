/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider } from '@automattic/composite-checkout';
import {
	ShoppingCartProvider,
	createShoppingCartManagerClient,
	getEmptyResponseCart,
} from '@automattic/shopping-cart';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import {
	domainTransferProduct,
	gSuiteProduct,
	oneTimePurchase,
	planWithoutDomain,
	professionalEmailAnnual,
	siteId,
} from '../../../test/util';
import { CartCards } from '../cart-cards';
import type { OnChangeItemVariant, WPCOMProductVariant } from '../../item-variation-picker';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';

vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', async ( importOriginal ) => ( {
	...( await importOriginal<
		typeof import( 'calypso/my-sites/checkout/src/hooks/use-checkout-host' )
	>() ),
	useCheckoutCartKey: () => 13579,
	useCheckoutUser: () => null,
} ) );
const productVariants = vi.hoisted( () => ( { list: [] as unknown[] } ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/product-variants', () => ( {
	useGetProductVariants: () => productVariants.list,
} ) );
vi.mock( '../cart-cards/domain-search-row', () => ( {
	DomainSearchRow: () => null,
} ) );

/**
 * Carts the test account can't make (renewals, gifts, email, one-time
 * items), held to what the design's Variant 2 and today's checkout show for them.
 */
function renderCards(
	products: ResponseCartProduct[],
	removeProductFromCart = vi.fn< ( uuid: string ) => Promise< ResponseCart > >( async () =>
		getEmptyResponseCart()
	),
	onChangeSelection?: OnChangeItemVariant
) {
	const cart: ResponseCart = {
		...getEmptyResponseCart(),
		cart_key: siteId,
		currency: 'USD',
		products: products.map( ( product ) => ( { ...product, currency: 'USD' } ) ),
	};
	const managerClient = createShoppingCartManagerClient( {
		getCart: async () => cart,
		setCart: async () => cart,
	} );
	renderWithProvider(
		<ShoppingCartProvider managerClient={ managerClient }>
			<CheckoutProvider paymentMethods={ [] } paymentProcessors={ {} }>
				<CartCards
					removeProductFromCart={ removeProductFromCart }
					onChangeSelection={ onChangeSelection }
				/>
			</CheckoutProvider>
		</ShoppingCartProvider>
	);
}

const itemOf = async ( name: string | RegExp ) =>
	( await screen.findByText( name ) ).closest(
		'.checkout-redesign-cart-cards__item'
	) as HTMLElement;

describe( 'Cart cards for carts the test account can’t make', () => {
	it( 'calls a one-time item a one-time payment, not a renewal', async () => {
		renderCards( [ oneTimePurchase ] );
		const item = await itemOf( 'Premium Theme' );
		expect( within( item ).getByText( 'One-time payment' ) ).toBeVisible();
		expect( within( item ).queryByText( /Renews at/ ) ).not.toBeInTheDocument();
	} );

	it( 'shows a gift plan as a one-time gift, with no term to choose', async () => {
		renderCards( [ { ...planWithoutDomain, is_gift_purchase: true } ] );
		const item = await itemOf( planWithoutDomain.product_name );
		expect( within( item ).getByText( /Gift/ ) ).toBeVisible();
		expect( screen.queryByRole( 'radio' ) ).not.toBeInTheDocument();
	} );

	it( 'says what a plan renewal buys: the date it runs to', async () => {
		renderCards( [
			{
				...planWithoutDomain,
				is_renewal: true,
				extra: { purchaseType: 'renewal' },
				subscription_post_purchase_expiry_date: '2027-12-01T00:00:00+00:00',
			},
		] );
		const item = await itemOf( planWithoutDomain.product_name );
		expect( within( item ).getByText( /Renewal until December 1, 2027/ ) ).toBeVisible();
		expect( screen.queryByRole( 'radio' ) ).not.toBeInTheDocument();
	} );

	it( 'shows Professional Email with its envelope and what it renews at', async () => {
		renderCards( [ professionalEmailAnnual ] );
		const item = await itemOf( /Professional Email/ );
		expect( within( item ).getByText( /Renews at/ ) ).toBeVisible();
	} );

	it( 'lists the mailboxes being set up, as today’s line items do', async () => {
		renderCards( [
			{
				...professionalEmailAnnual,
				extra: {
					...professionalEmailAnnual.extra,
					email_users: [
						{ email: 'hello@example.com', name: 'Hello' },
						{ email: 'shop@example.com', name: 'Shop' },
					],
				},
			},
		] );
		const item = await itemOf( /Professional Email/ );
		expect( within( item ).getByText( 'hello@example.com' ) ).toBeVisible();
		expect( within( item ).getByText( 'shop@example.com' ) ).toBeVisible();
		expect( within( item ).queryByRole( 'combobox' ) ).not.toBeInTheDocument();
	} );

	it( 'offers email’s other terms with their prices, as today’s term picker does', async () => {
		const term = ( noun: string, productSlug: string, productId: number, priceInteger: number ) =>
			( {
				variantLabel: { noun, adjective: noun },
				productSlug,
				productId,
				priceInteger,
				priceBeforeDiscounts: priceInteger,
				termIntervalInMonths: productSlug.endsWith( 'monthly' ) ? 1 : 12,
				termIntervalInDays: 0,
				productBillingTermInMonths: productSlug.endsWith( 'monthly' ) ? 1 : 12,
				currency: 'USD',
			} ) as WPCOMProductVariant;
		productVariants.list = [
			term( 'One month', 'wp_titan_mail_monthly', 401, 700 ),
			term(
				'One year',
				professionalEmailAnnual.product_slug,
				professionalEmailAnnual.product_id,
				7000
			),
		];
		const onChangeSelection = vi.fn();
		renderCards( [ professionalEmailAnnual ], undefined, onChangeSelection );
		const menu = await screen.findByRole( 'combobox', {
			name: /Billing term for Professional Email/,
		} );
		expect( within( menu ).getByRole( 'option', { name: 'One month, $7' } ) ).toBeInTheDocument();
		expect( within( menu ).getByRole( 'option', { name: 'One year, $70' } ) ).toBeInTheDocument();
		await userEvent.selectOptions( menu, 'One month, $7' );
		expect( onChangeSelection ).toHaveBeenCalledWith(
			expect.any( String ),
			'wp_titan_mail_monthly',
			401,
			undefined
		);
		productVariants.list = [];
	} );

	it( 'says how many mailboxes an email renewal covers', async () => {
		renderCards( [
			{
				...professionalEmailAnnual,
				is_renewal: true,
				current_quantity: 3,
				extra: { ...professionalEmailAnnual.extra, purchaseType: 'renewal' },
			},
		] );
		const item = await itemOf( /Professional Email/ );
		expect(
			within( item ).getByText( `3 mailboxes for ${ professionalEmailAnnual.meta }` )
		).toBeVisible();
	} );

	it( 'shows the 100-Year plan as one payment for 100 years, with no term to choose', async () => {
		renderCards( [
			{
				...planWithoutDomain,
				product_name: 'WordPress.com 100-Year Plan',
				product_slug: 'wp_com_hundred_year_bundle_centennially',
				product_id: 1061,
				months_per_bill_period: 1200,
				bill_period: '36500',
				item_original_cost_integer: 3800000,
				item_subtotal_integer: 3800000,
			},
		] );
		const card = ( await screen.findByText( 'WordPress.com 100-Year Plan' ) ).closest(
			'.checkout-redesign-cart-cards__card'
		) as HTMLElement;
		expect( within( card ).getByText( /One-time payment for 100 years/ ) ).toBeVisible();
		expect( screen.queryByRole( 'radio' ) ).not.toBeInTheDocument();
	} );

	it( 'says a domain transfer is a transfer', async () => {
		renderCards( [ domainTransferProduct ] );
		const item = await itemOf( domainTransferProduct.meta );
		expect( within( item ).getByText( /Transfer to WordPress.com/ ) ).toBeVisible();
	} );

	it( 'shows Google Workspace with what it renews at', async () => {
		renderCards( [ gSuiteProduct ] );
		const item = await itemOf( /G Suite/ );
		expect( within( item ).getByText( /Renews at/ ) ).toBeVisible();
	} );

	it( 'keeps today’s check against renewing by mistake: the current and new expiry dates', async () => {
		const inAYear = new Date();
		inAYear.setFullYear( inAYear.getFullYear() + 1 );
		const inTwoYears = new Date();
		inTwoYears.setFullYear( inTwoYears.getFullYear() + 2 );
		renderCards( [
			{
				...planWithoutDomain,
				is_renewal: true,
				extra: { purchaseType: 'renewal' },
				subscription_current_expiry_date: inAYear.toISOString(),
				subscription_post_purchase_expiry_date: inTwoYears.toISOString(),
			},
		] );
		const item = await itemOf( planWithoutDomain.product_name );
		expect( within( item ).getByText( /Currently expires on/ ) ).toBeVisible();
		expect( within( item ).getByText( /After purchase, will expire on/ ) ).toBeVisible();
	} );

	it( 'removes a gift all together, with today’s gift dialog', async () => {
		const removeProductFromCart = vi.fn< ( uuid: string ) => Promise< ResponseCart > >( async () =>
			getEmptyResponseCart()
		);
		const giftPlan = { ...planWithoutDomain, uuid: 'gift-plan', is_gift_purchase: true };
		const giftDomain = {
			...domainTransferProduct,
			product_slug: 'domain_reg',
			is_domain_registration: true,
			uuid: 'gift-domain',
			meta: 'gift-example.com',
			is_gift_purchase: true,
			is_renewal: true,
		};
		renderCards( [ giftPlan, giftDomain ], removeProductFromCart );
		const item = await itemOf( planWithoutDomain.product_name );
		await userEvent.click( within( item ).getByRole( 'button', { name: /^Remove / } ) );
		expect(
			screen.getByRole( 'dialog', { name: 'You are about to remove your gift from the cart' } )
		).toBeVisible();
		await userEvent.click( screen.getByRole( 'button', { name: 'Remove' } ) );
		// Both gift items, the plan and its domain (the cart manager gives them its own uuids).
		const removed = removeProductFromCart.mock.calls.map( ( [ uuid ] ) => uuid );
		expect( new Set( removed ).size ).toBe( 2 );
	} );

	it( 'shows a gift domain as a gift: no renewal price, no length to pick', async () => {
		renderCards( [
			{
				...domainTransferProduct,
				product_slug: 'domain_reg',
				is_domain_registration: true,
				meta: 'gift-example.com',
				is_gift_purchase: true,
			},
		] );
		const item = await itemOf( 'gift-example.com' );
		expect( within( item ).getByText( 'Gift' ) ).toBeVisible();
		expect( within( item ).queryByText( /Renews at/ ) ).not.toBeInTheDocument();
		expect( within( item ).queryByRole( 'combobox' ) ).not.toBeInTheDocument();
	} );
} );
