/**
 * @vitest-environment jsdom
 */

import {
	PLAN_JETPACK_PERSONAL,
	PRODUCT_JETPACK_ANTI_SPAM,
	PRODUCT_JETPACK_BACKUP_T1_YEARLY,
} from '@automattic/calypso-products';
import * as page from '@automattic/calypso-router';
import configureStore from 'redux-mock-store';
import { vi } from 'vitest';
import { COMPARE_PLANS_QUERY_PARAM } from '../../plans/jetpack-plans/plan-upgrade/constants';
import {
	checkoutStudioSiteless,
	checkoutWpcomSiteless,
	redirectJetpackLegacyPlans,
	studentCheckoutRedirect,
	wpcomGiftThankYou,
} from '../controller';
import * as utils from '../utils';

vi.mock( '@automattic/calypso-router' );
vi.mock( '../utils' );

const mockStore = configureStore();

describe( 'redirectJetpackLegacyPlans', () => {
	const siteId = 1;
	const siteSlug = 'example.com';
	const store = mockStore( {
		ui: {
			selectedSiteId: siteId,
		},
		sites: {
			items: {
				[ siteId ]: {
					slug: siteSlug,
				},
			},
		},
	} );

	let spy;
	let next;

	beforeEach( () => {
		spy = vi.spyOn( page, 'default' );
		next = vi.fn();
	} );

	afterEach( () => {
		spy.mockRestore();
		next.mockRestore();
	} );

	it( 'should not redirect if the plan is not a Jetpack legacy plan', () => {
		utils.getProductSlugFromContext.mockReturnValue( PRODUCT_JETPACK_BACKUP_T1_YEARLY );

		redirectJetpackLegacyPlans( { store }, next );

		expect( spy ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );

	it( 'should redirect if the plan is a Jetpack legacy plan', () => {
		utils.getProductSlugFromContext.mockReturnValue( PLAN_JETPACK_PERSONAL );

		redirectJetpackLegacyPlans( { store }, next );

		const redirectUrl = `/plans/${ siteSlug }?${ COMPARE_PLANS_QUERY_PARAM }=${ PLAN_JETPACK_PERSONAL },${ PRODUCT_JETPACK_BACKUP_T1_YEARLY },${ PRODUCT_JETPACK_ANTI_SPAM }`;

		expect( spy ).toHaveBeenCalledWith( redirectUrl );
		expect( next ).not.toHaveBeenCalled();
	} );
} );

describe( 'checkoutWpcomSiteless', () => {
	it( 'renders checkout with the wpcom siteless type', () => {
		const next = vi.fn();
		const context = {
			params: { productSlug: 'ak_pro5h_yearly' },
			query: {},
			store: mockStore( { currentUser: { id: 7 } } ),
		};

		checkoutWpcomSiteless( context, next );

		const wrapper = context.primary.props.children[ 1 ];
		expect( wrapper.props.sitelessCheckoutType ).toBe( 'wpcom' );
		expect( wrapper.props.productAliasFromUrl ).toBe( 'ak_pro5h_yearly' );
		expect( wrapper.props.isNoSiteCart ).toBe( true );
		expect( next ).toHaveBeenCalled();
	} );
} );

describe( 'checkoutStudioSiteless', () => {
	const renderStudioCheckout = ( query, path = '/checkout/studio/studio-cloud-monthly' ) => {
		const next = vi.fn();
		const context = {
			path,
			params: { productSlug: 'studio-cloud-monthly' },
			query,
			store: mockStore( { currentUser: { id: 7 } } ),
		};

		checkoutStudioSiteless( context, next );

		return { wrapper: context.primary?.props.children[ 1 ], next };
	};

	it( 'renders the Studio siteless checkout', () => {
		const { wrapper, next } = renderStudioCheckout( {} );

		expect( wrapper.props.sitelessCheckoutType ).toBe( 'studio' );
		expect( wrapper.props.productAliasFromUrl ).toBe( 'studio-cloud-monthly' );
		expect( wrapper.props.isNoSiteCart ).toBe( true );
		expect( next ).toHaveBeenCalled();
	} );

	it( 'sends the buyer to the Studio thank-you page by default', () => {
		const { wrapper } = renderStudioCheckout( {} );

		expect( wrapper.props.redirectTo ).toBe(
			'/checkout/thank-you/no-site/:receiptId?checkout_type=studio'
		);
	} );

	it( 'keeps the desktop round trip, on the Studio thank-you page', () => {
		const { wrapper } = renderStudioCheckout( {
			studioSiteId: 'abc',
			studioReturnTo: 'plan-purchased',
			cancel_to: '/checkout/studio-return?studioSiteId=abc&studioReturnTo=plan-purchased',
		} );

		expect( wrapper.props.redirectTo ).toBe(
			'/checkout/thank-you/no-site/:receiptId?studioSiteId=abc&studioReturnTo=plan-purchased&checkout_type=studio'
		);
	} );

	it( 'passes an explicit redirect_to through for checkout to check', () => {
		const { wrapper } = renderStudioCheckout( {
			redirect_to: 'https://app.wordpress.studio/purchase-complete',
		} );

		expect( wrapper.props.redirectTo ).toBe( 'https://app.wordpress.studio/purchase-complete' );
	} );

	it( 'still adds the desktop cancel_to before rendering', () => {
		const spy = vi.spyOn( page.default, 'replace' ).mockImplementation( () => {} );
		const path = '/checkout/studio/studio-cloud-monthly?studioSiteId=abc';
		const { wrapper, next } = renderStudioCheckout( { studioSiteId: 'abc' }, path );

		expect( spy ).toHaveBeenCalledWith(
			expect.stringContaining( 'cancel_to=%2Fcheckout%2Fstudio-return%3FstudioSiteId%3Dabc' )
		);
		expect( wrapper ).toBeUndefined();
		expect( next ).not.toHaveBeenCalled();
		spy.mockRestore();
	} );
} );

describe( 'studentCheckoutRedirect', () => {
	const originalLocation = window.location;

	beforeEach( () => {
		Object.defineProperty( window, 'location', {
			configurable: true,
			value: { replace: vi.fn() },
		} );
	} );

	afterEach( () => {
		Object.defineProperty( window, 'location', { configurable: true, value: originalLocation } );
	} );

	it( 'sends /checkout/student to the Student flow with its query', () => {
		studentCheckoutRedirect( { querystring: 'coupon=SAVE10&ref=edu' } );

		expect( window.location.replace ).toHaveBeenCalledWith(
			'/setup/student?coupon=SAVE10&ref=edu'
		);
	} );

	it( 'sends /checkout/student without a query to the Student flow', () => {
		studentCheckoutRedirect( { querystring: '' } );

		expect( window.location.replace ).toHaveBeenCalledWith( '/setup/student' );
	} );
} );

describe( 'wpcomGiftThankYou', () => {
	it( 'renders the gift thank-you page for the receipt', () => {
		const next = vi.fn();
		const context = {
			params: { receiptId: '456' },
			store: mockStore( { currentUser: { id: 7 } } ),
		};

		wpcomGiftThankYou( context, next );

		expect( context.primary.props.children.props.receiptId ).toBe( 456 );
		expect( next ).toHaveBeenCalled();
	} );

	it( 'renders the gift thank-you page without a receipt id', () => {
		const next = vi.fn();
		const context = {
			params: { receiptId: ':receiptId' },
			store: mockStore( { currentUser: { id: 7 } } ),
		};

		wpcomGiftThankYou( context, next );

		expect( context.primary.props.children.props.receiptId ).toBeUndefined();
		expect( next ).toHaveBeenCalled();
	} );
} );
