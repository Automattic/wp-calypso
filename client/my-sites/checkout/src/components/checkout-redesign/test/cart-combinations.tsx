/**
 * @vitest-environment jsdom
 */
import { CheckoutProvider } from '@automattic/composite-checkout';
import {
	ShoppingCartProvider,
	createShoppingCartManagerClient,
	getEmptyResponseCart,
} from '@automattic/shopping-cart';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import {
	domainProduct,
	domainTransferProduct,
	gSuiteProduct,
	oneTimePurchase,
	planWithBundledDomain,
	planWithoutDomain,
	professionalEmailAnnual,
	siteId,
} from '../../../test/util';
import { CartCards } from '../cart-cards';
import { CheckoutRedesignIdeasContext } from '../ideas-context';
import { getCheckoutRedesignIdeas } from '../variant';
import type { OnChangeItemVariant, WPCOMProductVariant } from '../../item-variation-picker';
import type { CheckoutRedesignVariant } from '../variant';
import type { ResponseCart, ResponseCartProduct } from '@automattic/shopping-cart';

const host = vi.hoisted( () => ( {
	cartKey: 13579 as number | 'no-site',
	variant: 'control' as CheckoutRedesignVariant,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-host', async ( importOriginal ) => ( {
	...( await importOriginal<
		typeof import( 'calypso/my-sites/checkout/src/hooks/use-checkout-host' )
	>() ),
	useCheckoutCartKey: () => host.cartKey,
	useCheckoutUser: () => null,
} ) );
const productVariants = vi.hoisted( () => ( {
	list: [] as unknown[],
	byMeta: {} as Record< string, unknown[] >,
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/product-variants', () => ( {
	useGetProductVariants: ( product?: { meta?: string } ) =>
		productVariants.byMeta[ product?.meta ?? '' ] ?? productVariants.list,
} ) );
vi.mock( '../cart-cards/domain-search-row', () => ( {
	DomainSearchRow: ( {
		siteId,
		hasFreeFirstYear,
	}: {
		siteId?: number;
		hasFreeFirstYear?: boolean;
	} ) => (
		<>
			<div>{ `Domain search for ${ siteId ?? 'no site' }` }</div>
			{ hasFreeFirstYear && <div>First year is free</div> }
		</>
	),
} ) );
vi.mock( 'calypso/my-sites/checkout/src/hooks/use-checkout-site', async ( importOriginal ) => ( {
	...( await importOriginal<
		typeof import( 'calypso/my-sites/checkout/src/hooks/use-checkout-site' )
	>() ),
	useCheckoutSite: ( id?: number ) => ( {
		data: id ? { ID: id, slug: 'example.wordpress.com' } : undefined,
	} ),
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
	onChangeSelection?: OnChangeItemVariant,
	cartChanges: Partial< ResponseCart > = {}
) {
	const cart: ResponseCart = {
		...getEmptyResponseCart(),
		cart_key: host.cartKey === 'no-site' ? 'no-site' : siteId,
		currency: 'USD',
		products: products.map( ( product ) => ( { ...product, currency: 'USD' } ) ),
		...cartChanges,
	};
	const managerClient = createShoppingCartManagerClient( {
		getCart: async () => cart,
		setCart: async () => cart,
	} );
	renderWithProvider(
		<ShoppingCartProvider managerClient={ managerClient }>
			<CheckoutProvider paymentMethods={ [] } paymentProcessors={ {} }>
				<CheckoutRedesignIdeasContext.Provider value={ getCheckoutRedesignIdeas( host.variant ) }>
					<CartCards
						removeProductFromCart={ removeProductFromCart }
						onChangeSelection={ onChangeSelection }
					/>
				</CheckoutRedesignIdeasContext.Provider>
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

	it( 'names an upgrade’s credit from the current plan, as today’s line items do', async () => {
		renderCards( [
			{
				...planWithoutDomain,
				item_original_subtotal_integer: 14400,
				item_subtotal_integer: 10000,
				cost_overrides: [
					{
						human_readable_reason: 'Proration',
						override_code: 'recent-plan-proration',
						old_subtotal_integer: 14400,
						new_subtotal_integer: 10000,
						does_override_original_cost: false,
						percentage: 0,
						first_unit_only: false,
					},
				],
			},
		] );
		expect(
			await screen.findByText( 'Upgrade Credit: $44 applied in first year only' )
		).toBeVisible();
	} );

	it( 'says how much extra space it buys, as today’s line items do', async () => {
		renderCards( [
			{
				...oneTimePurchase,
				product_name: 'Space Upgrade',
				product_slug: 'wordpress_com_1gb_space_addon_yearly',
				is_one_time_purchase: false,
				quantity: 50,
				current_quantity: 0,
				item_original_subtotal_integer: 5000,
				item_subtotal_integer: 5000,
			},
		] );
		const item = await itemOf( 'Space Upgrade' );
		expect( within( item ).getByText( /50 GB extra space/ ) ).toBeVisible();
		expect( within( item ).getByText( /Total extra space after purchase: 50 GB/ ) ).toBeVisible();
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

	it( 'says a premium domain is premium, as today’s line items do', async () => {
		renderCards( [
			{
				...domainProduct,
				meta: 'premium-example.com',
				item_original_cost_integer: 50000,
				extra: { premium: true },
			},
		] );
		const item = await itemOf( 'premium-example.com' );
		expect( within( item ).getByText( /Premium domain, renews at/ ) ).toBeVisible();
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

describe( 'Cart cards when the plan’s free year moves to another domain', () => {
	const length = ( noun: string, volume: number, priceInteger: number ) =>
		( {
			variantLabel: { noun, adjective: noun },
			productSlug: 'domain_reg',
			productId: domainProduct.product_id,
			volume,
			priceInteger,
			priceBeforeDiscounts: priceInteger,
			termIntervalInMonths: 12 * volume,
			termIntervalInDays: 0,
			productBillingTermInMonths: 12 * volume,
			currency: 'USD',
		} ) as WPCOMProductVariant;
	const lengthsAt = ( yearly: number ) => [
		length( 'One year', 1, yearly ),
		length( 'Two years', 2, yearly * 2 ),
		length( 'Hundred years', 100, 200000 ),
	];
	const domain = (
		meta: string,
		volume: number,
		subtotal: number,
		original: number,
		isBundled: boolean,
		yearly = 1300
	): ResponseCartProduct => ( {
		...domainProduct,
		uuid: meta,
		meta,
		volume,
		is_bundled: isBundled,
		item_subtotal_integer: subtotal,
		item_original_subtotal_integer: original,
		item_original_cost_integer: yearly,
	} );
	const plan = ( domainToBundle: string ) => ( {
		...planWithBundledDomain,
		extra: { ...planWithBundledDomain.extra, domain_to_bundle: domainToBundle },
	} );
	const menuFor = ( meta: string ) =>
		screen.findByRole( 'combobox', { name: `Registration length for ${ meta }` } );
	const optionNames = ( menu: HTMLElement ) =>
		within( menu )
			.getAllByRole( 'option' )
			.map( ( option ) => option.textContent );
	const priceOf = ( item: HTMLElement ) =>
		item.querySelector( '.checkout-redesign-cart-cards__item-price' )?.textContent;

	beforeEach( () => {
		productVariants.list = lengthsAt( 1300 );
		productVariants.byMeta = { 'second-example.blog': lengthsAt( 2100 ) };
	} );
	afterEach( () => {
		productVariants.list = [];
		productVariants.byMeta = {};
	} );

	it( 'offers no term or length with a partner coupon, as today’s line items', async () => {
		renderCards(
			[ plan( 'first-example.com' ), domain( 'first-example.com', 1, 0, 1300, true ) ],
			undefined,
			vi.fn(),
			{ coupon: 'IONOS_EXAMPLE' }
		);
		await itemOf( 'first-example.com' );
		expect( screen.queryByRole( 'radiogroup' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'combobox' ) ).not.toBeInTheDocument();
	} );

	it( 'offers no term or length on items that hide them, as today’s line items', async () => {
		renderCards(
			[
				{
					...plan( 'first-example.com' ),
					extra: { domain_to_bundle: 'first-example.com', hideProductVariants: true },
				},
				{
					...domain( 'first-example.com', 1, 0, 1300, true ),
					extra: { hideProductVariants: true },
				},
			],
			undefined,
			vi.fn()
		);
		await itemOf( 'first-example.com' );
		expect( screen.queryByRole( 'radiogroup' ) ).not.toBeInTheDocument();
		expect( screen.queryByRole( 'combobox' ) ).not.toBeInTheDocument();
	} );

	it( 'prices each length today when the plan’s domain is the only one', async () => {
		renderCards(
			[ plan( 'first-example.com' ), domain( 'first-example.com', 1, 0, 1300, true ) ],
			undefined,
			vi.fn()
		);
		expect( optionNames( await menuFor( 'first-example.com' ) ) ).toEqual( [
			'One year, free',
			'Two years, $13',
			'Hundred years, $2,000',
		] );
	} );

	it( 'prices each length in full on a monthly plan, which has no free domain', async () => {
		renderCards(
			[
				{ ...plan( 'first-example.com' ), months_per_bill_period: 1 },
				domain( 'first-example.com', 2, 2600, 2600, false ),
			],
			undefined,
			vi.fn()
		);
		expect( optionNames( await menuFor( 'first-example.com' ) ) ).toEqual( [
			'One year, $13',
			'Two years, $26',
			'Hundred years, $2,000',
		] );
	} );

	// Recorded from the cart, with a $13 domain and a $21 one on a first-year
	// sale: two years of the second makes it the dearest, so the free year moves
	// to it and the first domain is charged in full.
	it( 'prices lengths at the cart’s own prices when the free year could move, then shows where it went', async () => {
		renderCards(
			[
				plan( 'first-example.com' ),
				domain( 'first-example.com', 1, 0, 1300, true ),
				domain( 'second-example.blog', 1, 210, 2100, false, 2100 ),
			],
			undefined,
			vi.fn()
		);
		expect( optionNames( await menuFor( 'first-example.com' ) ) ).toEqual( [
			'One year, $13',
			'Two years, $26',
			'Hundred years, $2,000',
		] );
		// The cart prices the sale for the length in the cart only.
		expect( optionNames( await menuFor( 'second-example.blog' ) ) ).toEqual( [
			'One year, $2.10 on sale',
			'Two years, $42',
			'Hundred years, $2,000',
		] );
		let first = await itemOf( 'first-example.com' );
		let second = await itemOf( 'second-example.blog' );
		expect( within( first ).getByText( 'Free for the first year' ) ).toBeVisible();
		expect( priceOf( first ) ).toBe( '$13$0' );
		expect( within( second ).getByText( 'On sale for the first year' ) ).toBeVisible();

		cleanup();
		renderCards(
			[
				plan( 'second-example.blog' ),
				domain( 'first-example.com', 1, 1300, 1300, false ),
				domain( 'second-example.blog', 2, 2100, 4200, true, 2100 ),
			],
			undefined,
			vi.fn()
		);
		first = await itemOf( 'first-example.com' );
		second = await itemOf( 'second-example.blog' );
		expect( within( second ).getByText( 'Free for the first year' ) ).toBeVisible();
		expect( priceOf( second ) ).toBe( '$42$21' );
		expect( priceOf( first ) ).toBe( '$13' );
		expect( within( first ).queryByText( 'Free for the first year' ) ).not.toBeInTheDocument();
		expect( optionNames( await menuFor( 'second-example.blog' ) ) ).toEqual( [
			'One year, $21',
			'Two years, $42',
			'Hundred years, $2,000',
		] );
	} );

	it.each( [
		[ 'single_page_signup', 1, 0, 1300, 'Free for the first year' ],
		[ 'single_page_signup', 2, 1300, 2600, 'First year free, then $13' ],
		[ 'single_page_signup', 3, 2600, 3900, 'First year free, then $26 for 2 years' ],
		[ 'faster_to_pay', 2, 1300, 2600, 'Free for the first year' ],
	] as const )(
		'in %s, says what a plan’s domain costs for %i years',
		async ( variant, years, price, regular, note ) => {
			const before = host.variant;
			host.variant = variant;
			renderCards( [
				plan( 'first-example.com' ),
				domain( 'first-example.com', years, price, regular, true ),
			] );
			const item = await itemOf( 'first-example.com' );
			expect( within( item ).getByText( note ) ).toBeVisible();
			host.variant = before;
		}
	);
} );

describe( 'The domain search in the cart cards', () => {
	afterEach( () => {
		host.cartKey = 13579;
		host.variant = 'control';
	} );

	it( 'adds to the cart of the site being paid for', async () => {
		renderCards( [ planWithoutDomain ] );
		expect( await screen.findByText( 'Domain search for 13579' ) ).toBeVisible();
	} );

	it( 'is offered before the site exists in single-page signup', async () => {
		host.cartKey = 'no-site';
		host.variant = 'single_page_signup';
		renderCards( [ planWithoutDomain ] );
		expect( await screen.findByText( 'Domain search for no site' ) ).toBeVisible();
	} );

	it.each( [ 'faster_to_pay', 'price_clarity' ] as const )(
		'stays out of siteless carts in %s',
		async ( variant ) => {
			host.cartKey = 'no-site';
			host.variant = variant;
			renderCards( [ planWithoutDomain, domainProduct ] );
			expect( await screen.findByText( domainProduct.meta ) ).toBeVisible();
			expect( screen.queryByText( /Domain search/ ) ).not.toBeInTheDocument();
		}
	);
} );

describe( 'Single-page signup for a site the buyer has', () => {
	beforeEach( () => {
		host.variant = 'single_page_signup';
	} );
	afterEach( () => {
		host.cartKey = 13579;
		host.variant = 'control';
	} );

	it( 'says which site the plan is for', async () => {
		renderCards( [ planWithoutDomain ] );
		expect( await screen.findByText( 'example.wordpress.com' ) ).toBeVisible();
	} );

	it( 'names no site when there isn’t one yet, or in Variant 1', async () => {
		host.cartKey = 'no-site';
		renderCards( [ planWithoutDomain ] );
		await screen.findByText( planWithoutDomain.product_name );
		expect( screen.queryByText( 'example.wordpress.com' ) ).not.toBeInTheDocument();
		cleanup();
		host.cartKey = 13579;
		host.variant = 'faster_to_pay';
		renderCards( [ planWithoutDomain ] );
		await screen.findByText( planWithoutDomain.product_name );
		expect( screen.queryByText( 'example.wordpress.com' ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 13579, true, true ],
		[ 13579, false, false ],
		// A new site always has its plan's free domain to use.
		[ 'no-site', false, true ],
	] as const )(
		'for cart %s with next_domain_is_free %s, offers a free first year: %s',
		async ( cartKey, next_domain_is_free, isOffered ) => {
			host.cartKey = cartKey;
			renderCards( [ planWithoutDomain ], undefined, undefined, { next_domain_is_free } );
			await screen.findByText( /Domain search/ );
			expect( screen.queryAllByText( 'First year is free' ) ).toHaveLength( isOffered ? 1 : 0 );
		}
	);
} );

describe( 'Cart cards with domains and no plan', () => {
	beforeEach( () => {
		host.cartKey = 'no-site';
		host.variant = 'single_page_signup_domains';
	} );

	afterEach( () => {
		host.cartKey = 13579;
		host.variant = 'control';
	} );

	it.each( [
		[ [ domainProduct ], 'Your domain' ],
		[ [ domainProduct, { ...domainProduct, meta: 'bar.cash' } ], 'Your domains' ],
	] )( 'lists them with the search and never mentions a plan', async ( products, heading ) => {
		renderCards( products );

		expect( await screen.findByRole( 'heading', { name: heading } ) ).toBeVisible();
		for ( const { meta } of products ) {
			const item = await itemOf( meta );
			expect( within( item ).getByText( /Renews at/ ) ).toBeVisible();
			expect( within( item ).getByRole( 'button', { name: /Remove/ } ) ).toBeVisible();
		}
		expect( screen.getByText( 'Domain search for no site' ) ).toBeVisible();
		expect( screen.queryByText( /plan|optional/i ) ).not.toBeInTheDocument();
	} );
} );
