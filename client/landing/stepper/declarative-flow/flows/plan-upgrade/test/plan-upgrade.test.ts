/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { STEPS } from '../../../internals/steps';
import planUpgradeFlow from '../plan-upgrade';

let mockQuery: Record< string, string > = {};
let mockSitePlan = 'personal-bundle';
let mockSite: Record< string, unknown > = {};
let mockPendingEnabled: boolean | undefined;
let mockPending:
	{ preview_sites?: { blog_id: number; site_slug: string; expires_at: number }[] } | undefined;

vi.mock( '@automattic/onboarding', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/onboarding' ) >() ),
	PLAN_UPGRADE_FLOW: 'plan-upgrade',
} ) );
vi.mock( 'calypso/landing/stepper/stores', () => ( { SITE_STORE: 'SITE_STORE' } ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => ( { get: ( key: string ) => mockQuery[ key ] ?? null } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( {
	useSite: () => ( {
		ID: 123,
		plan: { product_slug: mockSitePlan },
		options: { admin_url: 'https://example.wordpress.com/wp-admin/' },
		...mockSite,
	} ),
} ) );

vi.mock( '@automattic/i18n-utils', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@automattic/i18n-utils' ) >() ),
	useLocale: () => 'en',
} ) );

vi.mock( '@tanstack/react-query', async ( importOriginal ) => ( {
	...( await importOriginal< typeof import( '@tanstack/react-query' ) >() ),
	useQuery: ( { enabled }: { enabled?: boolean } ) => {
		mockPendingEnabled = enabled;
		return { data: enabled ? mockPending : undefined };
	},
} ) );

const mockClearSignupDestination = vi.fn();
vi.mock( 'calypso/signup/storageUtils', () => ( {
	clearSignupDestinationCookie: () => mockClearSignupDestination(),
} ) );

const submitPlan = ( plan: string ) =>
	planUpgradeFlow.useStepNavigation( STEPS.UNIFIED_PLANS.slug, vi.fn() ).submit( {
		slug: STEPS.UNIFIED_PLANS.slug,
		providedDependencies: { stepName: 'plans', cartItems: [ { product_slug: plan } ] },
	} );

const checkoutUrl = () => vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ];

const goBack = () => {
	const stepsProps = planUpgradeFlow.useStepsProps!() as Record<
		string,
		{ wrapperProps: { goBack: () => void } }
	>;
	stepsProps[ STEPS.UNIFIED_PLANS.slug ].wrapperProps.goBack();
	return vi.mocked( browserLocation.assign ).mock.calls[ 0 ][ 0 ];
};

describe( 'plan-upgrade flow', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockQuery = { siteSlug: 'example.wordpress.com' };
		mockSitePlan = 'personal-bundle';
		mockSite = {};
		mockPending = undefined;
		mockPendingEnabled = undefined;
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	it( 'checks out the products it was given alongside the plan', () => {
		mockQuery.products = 'sensei_pro_monthly';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).toContain(
			'/checkout/example.wordpress.com/personal-bundle,sensei_pro_monthly?'
		);
	} );

	it( 'hands checkout a slug with a slash in the encoding it reads back', () => {
		// The router won't take a percent-encoded slash, so checkout has an encoding of its own.
		mockQuery.products = 'no-adverts/no-adverts.php';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).toContain(
			'/checkout/example.wordpress.com/personal-bundle,no-adverts%25no-adverts.php?'
		);
	} );

	it( 'leaves the destination to checkout when a product is in the cart', () => {
		mockQuery.products = 'sensei_pro_monthly';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).not.toContain( 'redirect_to' );
	} );

	it( 'keeps checkout from offering an upsell that would swallow the cart destination', () => {
		mockQuery.products = 'sensei_pro_monthly';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).toContain( 'upgrade=1' );
	} );

	it( 'lets checkout make its offer when it has a destination to come back to', () => {
		mockQuery.redirect_to = '/plugins/givewp/example.wordpress.com';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).not.toContain( 'upgrade=1' );
	} );

	it( 'drops a recent signup destination, which checkout would take over the cart', () => {
		// Checkout reads the cookie before the cart.
		mockQuery.products = 'sensei_pro_monthly';

		submitPlan( 'personal-bundle' );

		expect( mockClearSignupDestination ).toHaveBeenCalled();
	} );

	it( 'keeps the signup destination when the caller named a destination of its own', () => {
		mockQuery.redirect_to = '/plugins/givewp/example.wordpress.com';

		submitPlan( 'personal-bundle' );

		expect( mockClearSignupDestination ).not.toHaveBeenCalled();
	} );

	it( 'sends a plan-only purchase where the caller asked', () => {
		mockQuery.redirect_to = '/plugins/givewp/example.wordpress.com';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).toContain(
			`redirect_to=${ encodeURIComponent( '/plugins/givewp/example.wordpress.com' ) }`
		);
	} );

	it( 'falls back to the sites dashboard when the caller asks for nowhere', () => {
		mockQuery.redirect_to = '';

		submitPlan( 'personal-bundle' );

		expect( checkoutUrl() ).toContain( 'redirect_to=' );
	} );

	it( 'passes the purchase source on to checkout', () => {
		mockQuery.source = 'my-jetpack';

		submitPlan( 'personal-bundle' );

		expect( new URL( checkoutUrl(), 'https://wordpress.com' ).searchParams.get( 'source' ) ).toBe(
			'my-jetpack'
		);
	} );

	it( 'adds no source to the checkout URL when it was given none', () => {
		submitPlan( 'personal-bundle' );

		expect( new URL( checkoutUrl(), 'https://wordpress.com' ).searchParams.has( 'source' ) ).toBe(
			false
		);
	} );

	it( 'goes back to the site itself, such as its wp-admin', () => {
		mockQuery.cancel_to =
			'https://example.wordpress.com/wp-admin/admin.php?page=jetpack-activity-log';

		expect( goBack() ).toBe( mockQuery.cancel_to );
	} );

	it( 'does not go back to a host that only looks like the site', () => {
		mockQuery.cancel_to = 'https://example.wordpress.com.evil.example/wp-admin/';

		expect( goBack() ).toContain( '/sites' );
	} );

	it( 'does not go back to a host that only starts like a dashboard', () => {
		mockQuery.back_to = 'https://my.wordpress.com.evil.example/';

		expect( goBack() ).toContain( '/sites' );
	} );

	// Without it, a Woo Hosted store is offered WordPress.com plans it can't move to.
	it( 'offers a Woo Hosted store the Woo Hosted plans', () => {
		mockSitePlan = 'woo_hosted_basic_plan_monthly';

		expect( planUpgradeFlow.useStepsProps!()[ STEPS.UNIFIED_PLANS.slug ] ).toMatchObject( {
			intent: 'plans-woo-hosted',
		} );
	} );

	it( 'hides the Free and Enterprise plans when asked, as for a preview site', () => {
		mockQuery = { ...mockQuery, hide_free_plan: '1', hide_enterprise_plan: '1' };

		expect( planUpgradeFlow.useStepsProps!()[ STEPS.UNIFIED_PLANS.slug ] ).toMatchObject( {
			hideFreePlan: true,
			hideEnterprisePlan: true,
		} );
	} );

	// The store admin's plan nudge links here with nowhere to go back to.
	it( 'goes back to a Woo Hosted store admin when given nowhere to go back to', () => {
		mockSitePlan = 'woo_hosted_basic_plan_monthly';

		expect( goBack() ).toBe( 'https://example.wordpress.com/wp-admin/' );
	} );

	describe( 'heading', () => {
		const plansProps = () =>
			planUpgradeFlow.useStepsProps!()[ STEPS.UNIFIED_PLANS.slug ] as {
				headerText?: string;
				subHeaderText?: string;
			};

		beforeEach( () => {
			mockSite = { name: 'Harbor &amp; Oven', is_wpcom_atomic: true, plan: { is_free: true } };
			mockPending = {
				preview_sites: [
					{
						blog_id: 123,
						site_slug: 'harbor.wpcomstaging.com',
						expires_at: Date.UTC( 2027, 0, 13, 12 ) / 1000,
					},
				],
			};
		} );

		// Without it, the owner of a preview isn't told which site the plan keeps, or until when.
		it( 'names a preview site and the day it is deleted', () => {
			expect( plansProps() ).toMatchObject( {
				headerText: 'Choose a plan to keep Harbor & Oven',
				subHeaderText: 'Without a plan, it is deleted on January 13, 2027.',
			} );
		} );

		// Without it, every Free site would be told it is about to be deleted.
		it( 'keeps the default heading for a site that is not a preview', () => {
			mockPending = {
				preview_sites: [ { ...mockPending!.preview_sites![ 0 ], blog_id: 456 } ],
			};

			expect( plansProps().headerText ).toBeUndefined();
			expect( plansProps().subHeaderText ).toBeUndefined();
		} );

		it( 'keeps the default heading while the preview lookup loads', () => {
			mockPending = undefined;

			expect( plansProps().headerText ).toBeUndefined();
			expect( plansProps().subHeaderText ).toBeUndefined();
		} );

		it( 'names a preview with no title by its address', () => {
			mockSite = { ...mockSite, name: ' ' };

			expect( plansProps().headerText ).toBe( 'Choose a plan to keep harbor.wpcomstaging.com' );
		} );

		// The site endpoint can give the Atomic flag among the site's options only.
		it( 'finds a preview whose Atomic flag is among its options', () => {
			mockSite = { ...mockSite, is_wpcom_atomic: undefined, options: { is_wpcom_atomic: true } };

			expect( plansProps().headerText ).toBe( 'Choose a plan to keep Harbor & Oven' );
		} );

		// A preview is an Atomic site on the Free plan; asking for any other site costs a request.
		it.each( [
			[ 'a paid Atomic site', { plan: { is_free: false } } ],
			[ 'a Free site that is not Atomic', { is_wpcom_atomic: false } ],
		] )( 'does not look up %s', ( _name, site ) => {
			mockSite = { ...mockSite, ...site };

			expect( plansProps().headerText ).toBeUndefined();
			expect( mockPendingEnabled ).toBe( false );
		} );
	} );
} );
