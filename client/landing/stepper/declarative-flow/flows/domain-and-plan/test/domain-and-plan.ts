/**
 * @vitest-environment jsdom
 */
import { addProductsToCart } from '@automattic/onboarding';
import { renderHook } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import wpcom from 'calypso/lib/wp';
import domainAndPlan from '../domain-and-plan';
import type { MinimalRequestCartProduct } from '@automattic/shopping-cart';

const mockSetDomainCartItem = vi.fn();
const mockSetDomainCartItems = vi.fn();
const mockGetDomainCartItems = vi.fn( (): MinimalRequestCartProduct[] => [] );
const mockGetPlanCartItem = vi.fn( (): MinimalRequestCartProduct | null => null );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		setDomainCartItem: mockSetDomainCartItem,
		setDomainCartItems: mockSetDomainCartItems,
		setSignupDomainOrigin: vi.fn(),
		setHideFreePlan: vi.fn(),
	} ),
	useSelect: () => ( {
		getDomainCartItems: mockGetDomainCartItems,
		getPlanCartItem: mockGetPlanCartItem,
	} ),
} ) );

vi.mock( '@automattic/launchpad', () => ( {
	updateLaunchpadSettings: vi.fn(),
	useLaunchpad: () => ( { data: {} } ),
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	DOMAIN_AND_PLAN_FLOW: 'domain-and-plan',
	addProductsToCart: vi.fn(),
} ) );

vi.mock( 'calypso/lib/analytics/signup', () => ( {
	SIGNUP_DOMAIN_ORIGIN: { USE_YOUR_DOMAIN: 'use-your-domain' },
} ) );

vi.mock( 'calypso/lib/wp', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		req: { post: vi.fn( () => Promise.resolve( {} ) ) },
	} )
);

let mockQueryArgs = '';

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => new URLSearchParams( mockQueryArgs ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-slug', () => ( {
	useSiteSlug: () => 'example.wordpress.com',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site', () => ( {
	useSite: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'ONBOARD_STORE',
} ) );

const PAID_ANNUAL_SITE = {
	ID: 123,
	plan: {
		product_slug: 'value_bundle',
		is_free: false,
		billing_period: 'Annually',
		features: { active: [ 'domain-mapping' ] },
	},
};

const FREE_SITE = {
	ID: 123,
	plan: {
		product_slug: 'free_plan',
		is_free: true,
		billing_period: '',
		features: { active: [] },
	},
};

const MAPPING_CART_ITEM = { product_slug: 'domain_map', meta: 'example.com' };
const TRANSFER_CART_ITEM = { product_slug: 'domain_transfer', meta: 'example.com' };
const PAID_MONTHLY_SITE = {
	ID: 123,
	plan: {
		product_slug: 'value_bundle_monthly',
		is_free: false,
		billing_period: 'Monthly',
		features: { active: [ 'domain-mapping' ] },
	},
};

// `features` is required by the type but can be absent in real API responses.
const SITE_WITHOUT_PLAN_FEATURES = {
	ID: 123,
	plan: { product_slug: 'free_plan', is_free: true, billing_period: '' },
};

const PLAN_CART_ITEM = { product_slug: 'value_bundle' };

const submitStep = async ( step: string, providedDependencies: Record< string, unknown > = {} ) => {
	const navigate = vi.fn();
	const { result } = renderHook( () =>
		// `useStepNavigation` reads `this.name`, so it must be invoked bound to the flow.
		domainAndPlan.useStepNavigation.call(
			domainAndPlan,
			step as Parameters< typeof domainAndPlan.useStepNavigation >[ 0 ],
			navigate
		)
	);

	await result.current.submit?.( providedDependencies );

	return { navigate };
};

const submitUseMyDomain = ( providedDependencies: Record< string, unknown > ) =>
	submitStep( 'use-my-domain', providedDependencies );

/**
 * `submittedDomains` is a ref on the hook instance, so the submit and the later
 * goBack have to share one render to observe it.
 */
const submitUseMyDomainThenGoBack = async ( providedDependencies: Record< string, unknown > ) => {
	const navigate = vi.fn();
	let currentStep = 'use-my-domain';

	const { result, rerender } = renderHook( () =>
		domainAndPlan.useStepNavigation.call(
			domainAndPlan,
			currentStep as Parameters< typeof domainAndPlan.useStepNavigation >[ 0 ],
			navigate
		)
	);

	await result.current.submit?.( providedDependencies );

	currentStep = 'plans';
	rerender();
	result.current.goBack?.();

	return { goBackFromPlans: navigate };
};

describe( 'domain-and-plan flow use-my-domain navigation', () => {
	const originalLocation = window.location;

	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: {
				...originalLocation,
				assign: vi.fn(),
				replace: vi.fn(),
				href: 'https://wordpress.com/setup/domain-and-plan/use-my-domain',
				origin: 'https://wordpress.com',
			},
			writable: true,
			configurable: true,
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', {
			value: originalLocation,
			writable: true,
			configurable: true,
		} );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		mockQueryArgs = '';
		mockGetDomainCartItems.mockReturnValue( [] );
		mockGetPlanCartItem.mockReturnValue( null );
	} );

	it( 'connects the domain directly and lands on the connection setup page when mapping is included in the plan', async () => {
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );

		const { navigate } = await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( wpcom.req.post ).toHaveBeenCalledWith( '/sites/123/add-domain-mapping', {
			domain: 'example.com',
		} );
		expect( window.location.replace ).toHaveBeenCalledWith(
			'/domains/mapping/example.wordpress.com/setup/example.com?firstVisit=true'
		);
		expect( navigate ).not.toHaveBeenCalled();
	} );

	it( 'lands on the connection setup page when the step already created the mapping after ownership verification', async () => {
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );

		await submitUseMyDomain( { ownershipVerificationCompleted: true, domain: 'example.com' } );

		expect( wpcom.req.post ).not.toHaveBeenCalled();
		expect( window.location.replace ).toHaveBeenCalledWith(
			'/domains/mapping/example.wordpress.com/setup/example.com?firstVisit=true'
		);
	} );

	it( 'stores the domain and goes to the plans step when the site has no qualifying plan', async () => {
		( useSite as Mock ).mockReturnValue( FREE_SITE );

		const { navigate } = await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( MAPPING_CART_ITEM );
		expect( mockSetDomainCartItems ).toHaveBeenCalledWith( [ MAPPING_CART_ITEM ] );
		expect( navigate ).toHaveBeenCalledWith( 'plans' );
		expect( window.location.assign ).not.toHaveBeenCalled();
	} );

	it( 'adds a domain transfer to the cart before redirecting to checkout', async () => {
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );
		mockGetDomainCartItems.mockReturnValue( [ TRANSFER_CART_ITEM ] );

		await submitUseMyDomain( { domainCartItem: TRANSFER_CART_ITEM } );

		expect( mockSetDomainCartItem ).toHaveBeenCalledWith( TRANSFER_CART_ITEM );
		expect( addProductsToCart ).toHaveBeenCalledWith(
			'example.wordpress.com',
			'domain-and-plan',
			[ TRANSFER_CART_ITEM ],
			{ cartKey: 123 }
		);
		expect( window.location.assign ).toHaveBeenCalledWith(
			`/checkout/example.wordpress.com?redirect_to=${ encodeURIComponent(
				'/home/example.wordpress.com'
			) }`
		);
	} );

	it( 'goes to the plans step when the user must buy a plan before connecting', async () => {
		( useSite as Mock ).mockReturnValue( FREE_SITE );

		const { navigate } = await submitUseMyDomain( { skipToPlan: true } );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
		expect( window.location.assign ).not.toHaveBeenCalled();
	} );

	it( 'sends a paying customer to checkout, not the plans step, when the mapping request fails', async () => {
		( useSite as Mock ).mockReturnValue( PAID_MONTHLY_SITE );
		( wpcom.req.post as Mock ).mockRejectedValueOnce( new Error( 'nope' ) );
		mockGetDomainCartItems.mockReturnValue( [ MAPPING_CART_ITEM ] );

		const { navigate } = await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( navigate ).not.toHaveBeenCalled();
		expect( addProductsToCart ).toHaveBeenCalledWith(
			'example.wordpress.com',
			'domain-and-plan',
			[ MAPPING_CART_ITEM ],
			{ cartKey: 123 }
		);
		expect( window.location.assign ).toHaveBeenCalledWith(
			expect.stringContaining( '/checkout/example.wordpress.com' )
		);
	} );

	it( 'keeps the plans-step back button pointed at domain search after skipping to plans', async () => {
		( useSite as Mock ).mockReturnValue( FREE_SITE );

		const { goBackFromPlans } = await submitUseMyDomainThenGoBack( { skipToPlan: true } );

		expect( goBackFromPlans ).toHaveBeenCalledWith( 'domains' );
		expect( window.location.assign ).not.toHaveBeenCalled();
	} );

	it( 'does not throw when the plan is missing its features list', async () => {
		( useSite as Mock ).mockReturnValue( SITE_WITHOUT_PLAN_FEATURES );

		const { navigate } = await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( navigate ).toHaveBeenCalledWith( 'plans' );
	} );

	it.each( [
		[ 'off-site URL', 'https://evil.example/%s' ],
		[ 'origin-extension host', 'https://my.wordpress.com.evil.example/%s' ],
		[ 'userinfo trick', 'https://my.wordpress.com@evil.example/%s' ],
		[ 'backslash protocol-relative', '/\\evil.example/%s' ],
	] )( 'ignores a malicious connection setup URL (%s)', async ( _label, template ) => {
		mockQueryArgs = `domainConnectionSetupUrl=${ encodeURIComponent( template ) }`;
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );

		await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( window.location.replace ).toHaveBeenCalledWith(
			'/domains/mapping/example.wordpress.com/setup/example.com?firstVisit=true'
		);
	} );

	it( 'checks the connection setup URL after the domain is filled in', async () => {
		mockQueryArgs = 'domainConnectionSetupUrl=%25s';
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );

		await submitUseMyDomain( {
			ownershipVerificationCompleted: true,
			domain: 'javascript:alert(1)',
		} );

		expect( window.location.replace ).not.toHaveBeenCalledWith( 'javascript:alert(1)' );
		expect( window.location.replace ).toHaveBeenCalledWith(
			expect.stringMatching( /^\/domains\/mapping\// )
		);
	} );

	it( 'uses the connection setup URL supplied by the entry point when there is one', async () => {
		mockQueryArgs =
			'domainConnectionSetupUrl=https%3A%2F%2Fmy.wordpress.com%2Fdomains%2F%25s%2Fdomain-connection-setup';
		( useSite as Mock ).mockReturnValue( PAID_ANNUAL_SITE );

		await submitUseMyDomain( { domainCartItem: MAPPING_CART_ITEM } );

		expect( window.location.replace ).toHaveBeenCalledWith(
			'https://my.wordpress.com/domains/example.com/domain-connection-setup'
		);
	} );
} );

describe( 'domain-and-plan flow post-checkout destination', () => {
	const originalLocation = window.location;

	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: {
				...originalLocation,
				assign: vi.fn(),
				replace: vi.fn(),
				href: 'https://wordpress.com/setup/domain-and-plan/plans',
				origin: 'https://wordpress.com',
			},
			writable: true,
			configurable: true,
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', {
			value: originalLocation,
			writable: true,
			configurable: true,
		} );
	} );

	beforeEach( () => {
		vi.clearAllMocks();
		mockQueryArgs = '';
		( useSite as Mock ).mockReturnValue( FREE_SITE );
		mockGetDomainCartItems.mockReturnValue( [] );
		mockGetPlanCartItem.mockReturnValue( PLAN_CART_ITEM );
	} );

	it( 'finishes on the connection setup page after the plan that unlocks the connection is paid for', async () => {
		mockGetDomainCartItems.mockReturnValue( [ MAPPING_CART_ITEM ] );

		await submitStep( 'plans', { goToCheckout: true } );

		expect( addProductsToCart ).toHaveBeenCalledWith(
			'example.wordpress.com',
			'domain-and-plan',
			[ PLAN_CART_ITEM, MAPPING_CART_ITEM ],
			{ cartKey: 123 }
		);
		expect( window.location.assign ).toHaveBeenCalledWith(
			`/checkout/example.wordpress.com?redirect_to=${ encodeURIComponent(
				'/domains/mapping/example.wordpress.com/setup/example.com?firstVisit=true'
			) }`
		);
	} );

	it( 'keeps the default destination when the cart holds more than one domain', async () => {
		mockGetDomainCartItems.mockReturnValue( [
			MAPPING_CART_ITEM,
			{ product_slug: 'domain_map', meta: 'second.com' },
		] );

		await submitStep( 'plans', { goToCheckout: true } );

		expect( window.location.assign ).toHaveBeenCalledWith(
			`/checkout/example.wordpress.com?redirect_to=${ encodeURIComponent(
				'/home/example.wordpress.com'
			) }`
		);
	} );

	it( 'keeps the default destination when no domain is being connected', async () => {
		await submitStep( 'plans', { goToCheckout: true } );

		expect( window.location.assign ).toHaveBeenCalledWith(
			`/checkout/example.wordpress.com?redirect_to=${ encodeURIComponent(
				'/home/example.wordpress.com'
			) }`
		);
	} );

	it( 'returns to the back_to path when the plans step is left without checkout', async () => {
		mockQueryArgs = `back_to=${ encodeURIComponent( '/setup/newsletter/launchpad' ) }`;

		await submitStep( 'plans' );

		expect( window.location.assign ).toHaveBeenCalledWith( '/setup/newsletter/launchpad' );
	} );

	it( 'returns to the site home when back_to points outside WordPress.com', async () => {
		mockQueryArgs = `back_to=${ encodeURIComponent( 'https://example.com/' ) }`;

		await submitStep( 'plans' );

		expect( window.location.assign ).toHaveBeenCalledWith( '/home/example.wordpress.com' );
	} );
} );
