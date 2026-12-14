/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { renderHook, waitFor } from '@testing-library/react';
import { resolveSelect } from '@wordpress/data';
import { vi } from 'vitest';
import { EXAMPLE_RUN_REFUSED_PARAMS } from '../../../../utils/example-run-entry';
import onboarding from '../onboarding';

const mockGetBuildWowSiteIdentifier = vi.fn();
const mockRequestBuildWowSite = vi.fn();
const mockStartWowFunnelSite = vi.fn< ( ...args: unknown[] ) => Promise< void > >( () =>
	Promise.resolve()
);
let mockQueryParams = new URLSearchParams( '' );
let mockLoggedIn = true;

vi.mock( '@automattic/calypso-config', () => {
	const isEnabled = vi.fn( () => false );
	return {
		__esModule: true,
		isEnabled,
		default: Object.assign( vi.fn(), { isEnabled } ),
	};
} );

vi.mock( 'calypso/landing/stepper/utils/build-wow', async () => ( {
	...( await vi.importActual< typeof import( 'calypso/landing/stepper/utils/build-wow' ) >(
		'calypso/landing/stepper/utils/build-wow'
	) ),
	getBuildWowSiteIdentifier: ( ...args: unknown[] ) => mockGetBuildWowSiteIdentifier( ...args ),
	requestBuildWowSite: ( ...args: unknown[] ) => mockRequestBuildWowSite( ...args ),
	logBuildWowEvent: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	fetchPendingWowFunnelSite: vi.fn( () => Promise.resolve( null ) ),
	wowFunnelSiteHasCartItems: vi.fn( () => Promise.resolve( false ) ),
	adoptWowFunnelSite: vi.fn(),
	startWowFunnelSite: ( ...args: unknown[] ) => mockStartWowFunnelSite( ...args ),
	forgetWowFunnelRun: vi.fn(),
} ) );

vi.mock( 'calypso/landing/stepper/utils/wow-funnel', () => ( {
	getWowFunnelSlug: ( params: URLSearchParams ) => params.get( 'wow_funnel' ),
	getWowFunnelArgs: () => ( {} ),
	getWowFunnelDest: () => 'editor',
	getWowFunnelConfig: () => ( { interstitials: [] } ),
	isKnownWowFunnel: ( slug: string | null ) => Boolean( slug ),
	isSameWowFunnelRun: () => false,
	getRememberedWowFunnelSite: () => null,
	clearWowFunnelSite: vi.fn(),
	wowFunnelSiteIsPaid: () => false,
	logWowFunnelEvent: vi.fn(),
	waitForWowFunnelReady: vi.fn(),
	getWowFunnelHandoffUrl: vi.fn(),
} ) );

vi.mock( 'calypso/components/domains/wpcom-domain-search/use-query-handler', () => ( {
	clearSessionStorageQuery: vi.fn(),
} ) );

vi.mock( '@automattic/components', () => ( {
	MaterialIcon: () => null,
	ExternalLink: () => null,
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		resetOnboardStore: vi.fn(),
		setDomain: vi.fn(),
		setDomainCartItem: vi.fn(),
		setDomainCartItems: vi.fn(),
		setPlanCartItem: vi.fn(),
		setProductCartItems: vi.fn(),
		setSiteUrl: vi.fn(),
		setSignupDomainOrigin: vi.fn(),
		setHideFreePlan: vi.fn(),
	} ),
	useSelect: vi.fn( ( selector: ( select: ( store: string ) => unknown ) => unknown ) =>
		selector( () => ( {
			getSignupDomainOrigin: () => undefined,
			getPlanCartItem: () => null,
			getDomainCartItem: () => undefined,
			getDomainCartItems: () => undefined,
			getBlueprint: () => undefined,
		} ) )
	),
	resolveSelect: vi.fn( () => ( { getSite: vi.fn( async () => ( { ID: 0, options: {} } ) ) } ) ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => mockQueryParams,
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-flow-locale', () => ( {
	useFlowLocale: vi.fn( () => 'en' ),
} ) );

vi.mock( 'calypso/state', () => ( {
	useSelector: ( selector: () => unknown ) => selector(),
	useDispatch: () => vi.fn(),
} ) );

vi.mock( 'calypso/state/current-user/selectors', () => ( {
	isUserLoggedIn: () => mockLoggedIn,
	getCurrentUser: () => null,
} ) );

vi.mock( 'calypso/lib/analytics/survicate', () => ( { addSurvicate: vi.fn() } ) );
vi.mock( 'calypso/lib/analytics/signup', () => ( { SIGNUP_DOMAIN_ORIGIN: {} } ) );
vi.mock( 'calypso/lib/explat', () => ( {
	loadExperimentAssignment: vi.fn(),
	useExperiment: vi.fn( () => [ false, null ] ),
} ) );

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'ONBOARD_STORE',
	SITE_STORE: 'SITE_STORE',
} ) );

vi.mock( '@automattic/data-stores', () => ( {} ) );

vi.mock(
	'calypso/landing/stepper/declarative-flow/internals/hooks/use-purchase-plan-notification',
	() => ( {
		usePurchasePlanNotification: vi.fn( () => ( { setShouldShowNotification: vi.fn() } ) ),
	} )
);

vi.mock( 'calypso/signup/storageUtils', () => ( {
	persistSignupDestination: vi.fn(),
	setSignupCompleteFlowName: vi.fn(),
	setSignupCompleteSlug: vi.fn(),
	clearSignupCompleteSlug: vi.fn(),
	clearSignupCompleteFlowName: vi.fn(),
	clearSignupDestinationCookie: vi.fn(),
	clearSignupCompleteSiteID: vi.fn(),
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	NEW_HOSTED_SITE_FLOW: 'new-hosted-site',
	ONBOARDING_FLOW: 'onboarding',
	SITE_SETUP_FLOW: 'site-setup',
	clearStepPersistedState: vi.fn(),
	isOnboardingFlow: ( flow: string ) => flow === 'onboarding',
} ) );

vi.mock( 'calypso/lib/url', () => ( { pathToUrl: ( path: string ) => path } ) );
vi.mock( 'calypso/dashboard/utils/link', () => ( {
	dashboardLink: ( path: string ) => `https://my.wordpress.com${ path }`,
} ) );
vi.mock( '../../../helpers/get-onboarding-post-checkout-destination', () => ( {
	getOnboardingPostCheckoutDestination: vi.fn( () => [
		'/home/example.wordpress.com',
		null,
		null,
	] ),
} ) );
vi.mock( '../step-counter-config', () => ( {
	getOnboardingStepperPosition: () => ( { current: 3, total: 3 } ),
} ) );

type Submit = NonNullable< ReturnType< typeof onboarding.useStepNavigation >[ 'submit' ] >;

describe( 'onboarding example runs', () => {
	const originalLocation = window.location;
	const assign = vi.fn();

	const setSearch = ( search: string ) => {
		mockQueryParams = new URLSearchParams( search );
		Object.defineProperty( window, 'location', {
			configurable: true,
			value: {
				...originalLocation,
				pathname: '/setup/onboarding/setup-your-site-ai',
				search,
				href: `http://calypso.localhost:3000/setup/onboarding/setup-your-site-ai${ search }`,
				assign,
			},
		} );
	};

	const submitGenerateTheme = async ( providedDependencies: Record< string, unknown > ) => {
		const navigate = vi.fn();
		const { result } = renderHook( () =>
			onboarding.useStepNavigation.call( onboarding, 'setup-your-site-ai', navigate )
		);
		await result.current.submit?.( {
			slug: 'setup-your-site-ai',
			providedDependencies: {
				setupChoice: 'generate-theme',
				...providedDependencies,
			},
		} as Parameters< Submit >[ 0 ] );
		return navigate;
	};

	beforeEach( () => {
		vi.clearAllMocks();
		mockLoggedIn = true;
		mockGetBuildWowSiteIdentifier.mockReturnValue( 'example.wordpress.com' );
		mockRequestBuildWowSite.mockResolvedValue( { blog_id: 123 } );
		vi.mocked( config.isEnabled ).mockImplementation(
			( flag ) => flag === 'site-spec/example-runs'
		);
		setSearch( '' );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', {
			configurable: true,
			value: originalLocation,
		} );
	} );

	it( 'starts no transfer for an example selection', async () => {
		setSearch( '?example=talks-test&wow_funnel=default&ref=home' );

		const navigate = await submitGenerateTheme( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
			graph: 'dsl',
		} );

		expect( mockRequestBuildWowSite ).not.toHaveBeenCalled();
		expect( navigate ).not.toHaveBeenCalled();
		expect( assign ).toHaveBeenCalledTimes( 1 );

		const assignedUrl = new URL( assign.mock.calls[ 0 ][ 0 ], 'http://calypso.localhost:3000' );
		expect( assignedUrl.pathname ).toBe( '/setup/ai-site-builder-spec/site-spec' );
		expect( assignedUrl.searchParams.get( 'example' ) ).toBe( 'talks-test' );
		expect( assignedUrl.searchParams.get( 'site_id' ) ).toBe( '123' );
		for ( const forbiddenParam of EXAMPLE_RUN_REFUSED_PARAMS ) {
			expect( assignedUrl.searchParams.has( forbiddenParam ) ).toBe( false );
		}

		// useSideEffect must not call startWowFunnelSite when example is in the URL.
		renderHook( () => onboarding.useSideEffect?.call( onboarding, 'domains', vi.fn() ) );
		await waitFor( () => {
			expect( mockStartWowFunnelSite ).not.toHaveBeenCalled();
		} );
	} );

	it( 'never turns a missing site ID into a preview', async () => {
		setSearch( '?example=talks-test' );

		// When submit has a slug and no site ID, look up the site ID first.
		const getSite = vi.fn().mockResolvedValueOnce( { ID: 789 } );
		vi.mocked( resolveSelect ).mockReturnValue( { getSite } as never );

		const navOk = await submitGenerateTheme( {
			siteSlug: 'my-site.wordpress.com',
			siteId: 0,
		} );

		expect( getSite ).toHaveBeenCalledWith( 'my-site.wordpress.com' );
		expect( navOk ).not.toHaveBeenCalled();
		expect( mockRequestBuildWowSite ).not.toHaveBeenCalled();
		expect( assign ).toHaveBeenCalledTimes( 1 );
		const okUrl = new URL( assign.mock.calls[ 0 ][ 0 ], 'http://calypso.localhost:3000' );
		expect( okUrl.searchParams.get( 'example' ) ).toBe( 'talks-test' );
		expect( okUrl.searchParams.get( 'site_id' ) ).toBe( '789' );

		// A failed lookup goes to error and never opens an example URL without site_id.
		assign.mockClear();
		const failingGetSite = vi.fn().mockRejectedValueOnce( new Error( 'Lookup failed' ) );
		vi.mocked( resolveSelect ).mockReturnValue( { getSite: failingGetSite } as never );

		const navFail = await submitGenerateTheme( {
			siteSlug: 'missing.wordpress.com',
			siteId: undefined,
		} );

		expect( failingGetSite ).toHaveBeenCalledWith( 'missing.wordpress.com' );
		expect( assign ).not.toHaveBeenCalled();
		expect( mockRequestBuildWowSite ).not.toHaveBeenCalled();
		expect( navFail ).toHaveBeenCalledWith( 'error', { errorReason: 'example_run_missing_site' } );
	} );

	it( 'keeps the early transfer for other runs', async () => {
		// 1) Without example parameter, flag on.
		setSearch( '' );
		await submitGenerateTheme( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
		} );
		expect( mockRequestBuildWowSite ).toHaveBeenCalledTimes( 1 );

		// 2) With example parameter, flag off.
		mockRequestBuildWowSite.mockClear();
		vi.mocked( config.isEnabled ).mockImplementation( () => false );
		setSearch( '?example=talks-test' );
		await submitGenerateTheme( {
			siteSlug: 'example.wordpress.com',
			siteId: 123,
		} );
		expect( mockRequestBuildWowSite ).toHaveBeenCalledTimes( 1 );
	} );
} );
