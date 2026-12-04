/**
 * @vitest-environment jsdom
 */

import { getTracksAnonymousUserId } from '@automattic/calypso-analytics';
import config from '@automattic/calypso-config';
import {
	PLAN_PERSONAL,
	PLAN_PERSONAL_MONTHLY,
	PLAN_BUSINESS_2_YEARS,
	PLAN_ECOMMERCE_TRIAL_MONTHLY,
} from '@automattic/calypso-products';
import { DIFM_FLOW, DIFM_FLOW_STORE } from '@automattic/onboarding';
import nock from 'nock';
import { vi } from 'vitest';
import * as signupAnalytics from 'calypso/lib/analytics/signup';
import { getLocaleSlug } from 'calypso/lib/i18n-utils';
import { logToLogstash } from 'calypso/lib/logstash';
import { assertValidDependencies } from 'calypso/lib/signup/asserts';
import getToSAcceptancePayload from 'calypso/lib/tos-acceptance-tracking';
import { cartManagerClient } from 'calypso/my-sites/checkout/cart-manager-client';
import flows from 'calypso/signup/config/flows';
import {
	addPlanToCart,
	createAccount,
	createSiteAndAddDIFMToCart,
	createSiteWithCart,
	getPluginBillingPeriodForPlan,
	isMailboxFulfilled,
	isPlanFulfilled,
	pickMarketplacePluginVariant,
} from '../step-actions';

vi.mock( 'calypso/signup/config/steps', () => import( './mocks/signup/config/steps' ) );
vi.mock( 'calypso/signup/config/flows', () => import( './mocks/signup/config/flows' ) );
vi.mock( 'calypso/signup/config/flows-pure', () => import( './mocks/signup/config/flows-pure' ) );
vi.mock( 'calypso/lib/logstash', () => ( { logToLogstash: vi.fn() } ) );

// A Promise wrapper around the callback which resolves after the callback completes
// to ensure jest waits for the test to finish.
async function testCreateSite( cb, ...args ) {
	return new Promise( ( resolve ) => {
		createSiteWithCart(
			( response ) => {
				cb( response );
				resolve();
			},
			...args
		);
	} );
}

describe( 'createSiteWithCart()', () => {
	// createSiteWithCart() function is not designed to be easy for test at the moment.
	// Thus we intentionally mock the failing case here so that the parts we want to test
	// would be easier to write.
	nock( 'https://public-api.wordpress.com' )
		.persist()
		.post( '/rest/v1.1/sites/new' )
		.reply( 400, async ( request ) => ( {
			error: 'error',
			message: 'something goes wrong!',
			requestBody: await request.json(),
		} ) );

	test( 'sends an empty blog_name and finds an available url when siteUrl is empty', async () => {
		expect.assertions( 1 );
		const fakeStore = {
			getState: () => ( {
				signup: { dependencyStore: { shouldHideFreePlan: true } },
			} ),
		};

		await testCreateSite(
			( response ) => {
				expect( response.requestBody ).toMatchObject( {
					blog_name: '',
					find_available_url: true,
				} );
			},
			[],
			{ siteUrl: undefined },
			fakeStore
		);
	} );

	test( "don't automatically find available url if siteUrl is defined", async () => {
		expect.assertions( 1 );
		const fakeStore = {
			getState: () => ( {} ),
		};

		await testCreateSite(
			( response ) => {
				expect( response.requestBody.find_available_url ).toBeFalsy();
			},
			[],
			{ siteUrl: 'mysite' },
			fakeStore
		);
	} );
} );

describe( 'createAccount()', () => {
	test( 'provides the social service as a dependency that every account step accepts', async () => {
		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/users/social/new' )
			.reply( 200, { bearer_token: 'token', username: 'newuser', created_account: true } );

		const provided = await new Promise( ( resolve, reject ) =>
			createAccount(
				( errors, dependencies ) => ( errors ? reject( errors ) : resolve( dependencies ) ),
				{},
				{ userData: {}, flowName: 'account', queryArgs: {}, service: 'claude', access_token: 'G' }
			)
		);

		expect( provided.social_service ).toBe( 'claude' );
		for ( const stepName of [ 'user', 'user-social', 'oauth2-user', 'oauth2-name' ] ) {
			expect( () => assertValidDependencies( stepName, provided ) ).not.toThrow();
		}
	} );

	test( 'sends the expected /users/social/new payload and records registration for existing social signup', async () => {
		let capturedBody;
		const recordRegistrationSpy = vi
			.spyOn( signupAnalytics, 'recordRegistration' )
			.mockImplementation( () => {} );
		window.sessionStorage.setItem( 'signup_email_tracking_consent', 'false' );

		nock( 'https://public-api.wordpress.com' )
			.post( '/rest/v1.1/users/social/new', ( body ) => {
				capturedBody = body;
				return true;
			} )
			.reply( 200, {
				bearer_token: 'google-bearer',
				username: 'googleuser',
				user_id: 555,
				email: 'google@example.com',
				created_account: true,
			} );

		try {
			const provided = await new Promise( ( resolve, reject ) =>
				createAccount(
					( errors, dependencies ) => ( errors ? reject( errors ) : resolve( dependencies ) ),
					{},
					{
						userData: { extra_field: 'kept' },
						flowName: 'onboarding',
						queryArgs: {},
						service: 'google',
						access_token: 'google-access-token',
						id_token: 'google-id-token',
					}
				)
			);

			expect( capturedBody ).toEqual( {
				service: 'google',
				access_token: 'google-access-token',
				id_token: 'google-id-token',
				signup_flow_name: 'onboarding',
				locale: getLocaleSlug(),
				client_id: config( 'wpcom_signup_id' ),
				client_secret: config( 'wpcom_signup_key' ),
				extra_field: 'kept',
				tos: getToSAcceptancePayload(),
				...( getTracksAnonymousUserId() !== undefined && {
					anon_id: getTracksAnonymousUserId(),
				} ),
				email_tracking: false,
			} );
			expect( window.sessionStorage.getItem( 'signup_email_tracking_consent' ) ).toBeNull();
			expect( recordRegistrationSpy ).toHaveBeenCalledTimes( 1 );
			expect( recordRegistrationSpy ).toHaveBeenCalledWith( {
				userData: {
					ID: 555,
					username: 'googleuser',
					email: 'google@example.com',
				},
				flow: 'onboarding',
				type: 'social',
			} );
			expect( provided ).toEqual( {
				username: 'googleuser',
				marketing_price_group: '',
				is_new_account: true,
				bearer_token: 'google-bearer',
				social_service: 'google',
			} );
		} finally {
			recordRegistrationSpy.mockRestore();
			window.sessionStorage.clear();
		}
	} );
} );

describe( 'createSiteAndAddDIFMToCart()', () => {
	// New DIFM sites must be created as Coming Soon rather than relying on the
	// server to hide them while a build is in progress (HAPD-4802).
	test.each( [ DIFM_FLOW, DIFM_FLOW_STORE ] )(
		'creates a new site as Coming Soon in the %s flow',
		async ( flowName ) => {
			expect.assertions( 3 );
			const fakeStore = {
				getState: () => ( {
					signup: { dependencyStore: { newOrExistingSiteChoice: 'new-site' } },
				} ),
			};

			// Relies on the persisted /sites/new nock above, which echoes the request body.
			const error = await new Promise( ( resolve ) =>
				createSiteAndAddDIFMToCart( resolve, {}, { lastKnownFlow: flowName }, fakeStore )
			);

			expect( error.requestBody.options.site_creation_flow ).toBe( flowName );
			expect( error.requestBody.options.wpcom_public_coming_soon ).toBe( 1 );
			expect( error.requestBody.public ).toBe( 0 );
		}
	);
} );

describe( 'isMailboxFulfilled()', () => {
	const submitSignupStep = vi.fn();
	const domainItem = { meta: 'example.com', product_slug: 'dotcom_domain' };

	beforeEach( () => {
		flows.excludeStep.mockClear();
		submitSignupStep.mockClear();
	} );

	test( 'adds the selected tier to the cart and skips the step when the URL picked a tier', () => {
		const nextProps = {
			signupDependencies: { domainItem, tier: 'premium', billing: 'monthly' },
			submitSignupStep,
		};

		isMailboxFulfilled( 'mailbox', undefined, nextProps );

		const emailItem = expect.objectContaining( {
			product_slug: 'wp_titan_mail_premium_monthly',
			meta: 'example.com',
		} );
		expect( submitSignupStep ).toHaveBeenCalledWith(
			{ stepName: 'mailbox', emailItem, wasSkipped: true },
			{ domainItem, emailItem }
		);
		expect( flows.excludeStep ).toHaveBeenCalledWith( 'mailbox' );
	} );

	test( 'keeps the step when the URL did not pick a tier', () => {
		const nextProps = { signupDependencies: { domainItem }, submitSignupStep };

		isMailboxFulfilled( 'mailbox', undefined, nextProps );

		expect( submitSignupStep ).not.toHaveBeenCalled();
		expect( flows.excludeStep ).not.toHaveBeenCalled();
	} );

	test( 'keeps the step when the URL picked an unknown tier', () => {
		const nextProps = { signupDependencies: { domainItem, tier: 'gold' }, submitSignupStep };

		isMailboxFulfilled( 'mailbox', undefined, nextProps );

		expect( submitSignupStep ).not.toHaveBeenCalled();
		expect( flows.excludeStep ).not.toHaveBeenCalled();
	} );
} );

describe( 'addPlanToCart()', () => {
	test( 'adds the email item for the currently selected domain', async () => {
		const addProductsToCart = vi.fn().mockResolvedValue( {} );
		vi.spyOn( cartManagerClient, 'getCartKeyForSiteSlug' ).mockResolvedValue( 123 );
		vi.spyOn( cartManagerClient, 'forCartKey' ).mockReturnValue( {
			actions: { addProductsToCart },
		} );
		const reduxStore = {
			getState: () => ( { currentUser: { id: null }, productsList: { items: {} } } ),
			dispatch: vi.fn(),
		};
		const dependencies = {
			siteSlug: 'example.wordpress.com',
			domainItem: { meta: 'new-domain.com' },
			emailItem: { product_slug: 'wp_titan_mail_premium_monthly', meta: 'old-domain.com' },
		};

		await new Promise( ( resolve ) =>
			addPlanToCart( resolve, dependencies, { cartItems: [] }, reduxStore )
		);

		expect( addProductsToCart ).toHaveBeenCalledWith( [
			expect.objectContaining( {
				product_slug: 'wp_titan_mail_premium_monthly',
				meta: 'new-domain.com',
			} ),
		] );
	} );

	test( 'adds the items to the cart of the site in Redux without looking up the cart key', async () => {
		const addProductsToCart = vi.fn().mockResolvedValue( {} );
		const getCartKeyForSiteSlug = vi.spyOn( cartManagerClient, 'getCartKeyForSiteSlug' );
		const forCartKey = vi.spyOn( cartManagerClient, 'forCartKey' ).mockReturnValue( {
			actions: { addProductsToCart },
		} );
		const reduxStore = {
			getState: () => ( {
				currentUser: { id: null },
				productsList: { items: {} },
				sites: { items: { 456: { ID: 456, URL: 'https://example.wordpress.com' } } },
			} ),
			dispatch: vi.fn(),
		};
		const dependencies = {
			siteSlug: 'example.wordpress.com',
			emailItem: { product_slug: 'wp_titan_mail_premium_monthly', meta: 'example.com' },
		};

		await new Promise( ( resolve ) =>
			addPlanToCart( resolve, dependencies, { cartItems: [] }, reduxStore )
		);

		expect( forCartKey ).toHaveBeenCalledWith( 456 );
		expect( getCartKeyForSiteSlug ).not.toHaveBeenCalled();
		expect( addProductsToCart ).toHaveBeenCalled();
	} );

	test( 'fails the step without adding the items when the cart key lookup fails', async () => {
		const lookupError = new Error( 'request timed out' );
		vi.spyOn( cartManagerClient, 'getCartKeyForSiteSlug' ).mockRejectedValue( lookupError );
		const forCartKey = vi.spyOn( cartManagerClient, 'forCartKey' );
		const reduxStore = {
			getState: () => ( { currentUser: { id: null }, productsList: { items: {} } } ),
			dispatch: vi.fn(),
		};
		const dependencies = {
			siteSlug: 'example.wordpress.com',
			emailItem: { product_slug: 'wp_titan_mail_premium_monthly', meta: 'example.com' },
		};

		const error = await new Promise( ( resolve ) =>
			addPlanToCart( resolve, dependencies, { cartItems: [] }, reduxStore )
		);

		expect( error ).toBe( lookupError );
		expect( forCartKey ).not.toHaveBeenCalled();
		expect( reduxStore.dispatch ).toHaveBeenCalledWith(
			expect.objectContaining( {
				notice: expect.objectContaining( { text: 'request timed out' } ),
			} )
		);
		expect( logToLogstash ).toHaveBeenCalledWith(
			expect.objectContaining( {
				message: 'calypso_cart_key_lookup_error',
				tags: [ 'cart-key-lookup' ],
				extra: expect.objectContaining( {
					type: 'cart_key_lookup_error',
					site_slug: 'example.wordpress.com',
				} ),
			} )
		);
	} );
} );

describe( 'isPlanFulfilled()', () => {
	const submitSignupStep = vi.fn();

	beforeEach( () => {
		flows.excludeStep.mockClear();
		submitSignupStep.mockClear();
	} );

	test( 'should remove a step for existing paid plan', () => {
		const stepName = 'plans';
		const nextProps = {
			isPaidPlan: true,
			sitePlanSlug: 'sitePlanSlug',
			submitSignupStep,
		};

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();

		isPlanFulfilled( stepName, undefined, nextProps );

		expect( submitSignupStep ).toHaveBeenCalledWith(
			{ stepName, undefined, wasSkipped: true },
			{ cartItem: undefined }
		);
		expect( flows.excludeStep ).toHaveBeenCalledWith( stepName );
	} );

	test( 'should remove a step when provided a cartItem default dependency', () => {
		const stepName = 'plans';
		const nextProps = {
			isPaidPlan: false,
			sitePlanSlug: 'sitePlanSlug',
			submitSignupStep,
		};
		const defaultDependencies = { cartItem: 'testPlan' };
		const cartItems = [ { product_slug: defaultDependencies.cartItem } ];

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();

		isPlanFulfilled( stepName, defaultDependencies, nextProps );

		expect( submitSignupStep ).toHaveBeenCalledWith(
			{ stepName, cartItems, wasSkipped: true },
			{ cartItems }
		);
		expect( flows.excludeStep ).toHaveBeenCalledWith( stepName );
	} );

	test( 'should not remove unfulfilled step', () => {
		const stepName = 'plans';
		const nextProps = {
			isPaidPlan: false,
			sitePlanSlug: 'sitePlanSlug',
			submitSignupStep,
		};

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();

		isPlanFulfilled( stepName, undefined, nextProps );

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();
	} );

	test( 'should not remove a step for a free trial plan', () => {
		const stepName = 'plans';
		const nextProps = {
			isPaidPlan: true,
			sitePlanSlug: PLAN_ECOMMERCE_TRIAL_MONTHLY,
			submitSignupStep,
		};

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();

		isPlanFulfilled( stepName, undefined, nextProps );

		expect( flows.excludeStep ).not.toHaveBeenCalled();
		expect( submitSignupStep ).not.toHaveBeenCalled();
	} );
} );

describe( 'getPluginBillingPeriodForPlan()', () => {
	test( 'maps a monthly plan to the plugin MONTHLY term', () => {
		expect( getPluginBillingPeriodForPlan( PLAN_PERSONAL_MONTHLY, 'ANNUALLY' ) ).toBe( 'MONTHLY' );
	} );

	test( 'maps an annual plan to the plugin ANNUALLY term', () => {
		expect( getPluginBillingPeriodForPlan( PLAN_PERSONAL, 'MONTHLY' ) ).toBe( 'ANNUALLY' );
	} );

	test( 'maps a multi-year plan to the plugin ANNUALLY term', () => {
		expect( getPluginBillingPeriodForPlan( PLAN_BUSINESS_2_YEARS, 'MONTHLY' ) ).toBe( 'ANNUALLY' );
	} );

	test( 'falls back to the provided billing period when the plan is unknown', () => {
		expect( getPluginBillingPeriodForPlan( undefined, 'ANNUALLY' ) ).toBe( 'ANNUALLY' );
		expect( getPluginBillingPeriodForPlan( 'not-a-real-plan', 'MONTHLY' ) ).toBe( 'MONTHLY' );
	} );
} );

describe( 'pickMarketplacePluginVariant()', () => {
	const monthlyVariant = { product_slug: 'plugin-monthly', product_term: 'month' };
	const yearlyVariant = { product_slug: 'plugin-yearly', product_term: 'year' };

	test( 'returns the monthly variant for a MONTHLY billing period', () => {
		expect( pickMarketplacePluginVariant( [ monthlyVariant, yearlyVariant ], 'MONTHLY' ) ).toBe(
			monthlyVariant
		);
	} );

	test( 'returns the yearly variant for an ANNUALLY billing period', () => {
		expect( pickMarketplacePluginVariant( [ monthlyVariant, yearlyVariant ], 'ANNUALLY' ) ).toBe(
			yearlyVariant
		);
	} );

	test( 'keeps the plugin when the requested term has no variant (monthly plan, annual-only plugin)', () => {
		expect( pickMarketplacePluginVariant( [ yearlyVariant ], 'MONTHLY' ) ).toBe( yearlyVariant );
	} );

	test( 'returns the first variant when no billing period is given', () => {
		expect( pickMarketplacePluginVariant( [ yearlyVariant, monthlyVariant ] ) ).toBe(
			yearlyVariant
		);
	} );

	test( 'returns null when there are no variants', () => {
		expect( pickMarketplacePluginVariant( [], 'MONTHLY' ) ).toBeNull();
		expect( pickMarketplacePluginVariant( undefined, 'ANNUALLY' ) ).toBeNull();
	} );
} );
