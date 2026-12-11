/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { STEPS } from '../../../internals/steps';
import planUpgradeFlow from '../plan-upgrade';

let mockQuery: Record< string, string > = {};
let mockSitePlan = 'personal-bundle';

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
		plan: { product_slug: mockSitePlan },
		options: { admin_url: 'https://example.wordpress.com/wp-admin/' },
	} ),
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
} );
