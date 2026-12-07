/**
 * @vitest-environment jsdom
 */
import { FEATURE_BIG_SKY } from '@automattic/calypso-products';
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type Mock, vi } from 'vitest';
import { waitForPluginsActive } from 'calypso/landing/stepper/utils/wait-for-plugins-active';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { mockStepProps, renderStep } from '../../test/helpers';
import PostCheckoutOnboarding from '../post-checkout-onboarding';
import { createTransferIntent } from '../transfer-intent';

const mockGetSite = vi.fn();
const mockSetPendingAction = vi.fn();
const mockSetIntentOnSite = vi.fn();
const mockSetGoalsOnSite = vi.fn();
const mockSaveSiteSettings = vi.fn();
const mockWaitForLatestSiteData = vi.fn( async () => {} );
const mockWaitForInitiateTransfer = vi.fn< ( plugin?: string | null ) => Promise< void > >();
const mockOnboardState = { intent: '', goals: [] as string[] };
const mockSiteTransferStatus = { isTransferring: false };

// A spread would read every export while these modules are still loading (both are required back
// through their own dependencies), so override the exports lazily.
const { withOverrides } = vi.hoisted( () => ( {
	withOverrides: ( actual: Record< string, unknown >, overrides: Record< string, unknown > ) =>
		new Proxy( actual, {
			get: ( target, key: string ) => ( key in overrides ? overrides[ key ] : target[ key ] ),
		} ),
} ) );

vi.mock( '@automattic/api-queries', async () =>
	withOverrides(
		await vi.importActual< typeof import( '@automattic/api-queries' ) >(
			'@automattic/api-queries'
		),
		{
			siteBySlugQuery: ( siteSlug: string ) => ( {
				queryKey: [ 'site-by-slug', siteSlug ],
				queryFn: () => mockGetSite(),
			} ),
		}
	)
);

vi.mock( '@wordpress/data', async () =>
	withOverrides( await vi.importActual< typeof import( '@wordpress/data' ) >( '@wordpress/data' ), {
		// Mirrors the real onboard store's empty state; anything else this tree selects is unset.
		useSelect: ( selector: ( select: () => unknown ) => unknown ) =>
			selector(
				() =>
					new Proxy(
						{
							getIntent: () => mockOnboardState.intent,
							getGoals: () => mockOnboardState.goals,
						} as Record< string, () => unknown >,
						{ get: ( target, key: string ) => target[ key ] ?? ( () => undefined ) }
					)
			),
		useDispatch: () => ( {
			setPendingAction: mockSetPendingAction,
			setIntentOnSite: mockSetIntentOnSite,
			setGoalsOnSite: mockSetGoalsOnSite,
			saveSiteSettings: mockSaveSiteSettings,
		} ),
	} )
);

vi.mock( 'calypso/landing/stepper/stores', () => ( {
	ONBOARD_STORE: 'automattic/onboard',
	SITE_STORE: 'automattic/site',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-slug-param', () => ( {
	useSiteSlugParam: () => 'example.wordpress.com',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-marketplace-theme-products', () => ( {
	useMarketplaceThemeProducts: () => ( { isLoading: false, isError: false } ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-site-transfer-status-query', () => ( {
	useSiteTransferStatusQuery: () => ( {
		data: mockSiteTransferStatus,
		isLoading: false,
		isError: false,
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-wait-for-atomic', () => ( {
	useWaitForAtomic: () => ( {
		waitForInitiateTransfer: ( plugin?: string | null ) => mockWaitForInitiateTransfer( plugin ),
		waitForTransfer: async () => {},
		waitForFeature: async () => {},
		waitForLatestSiteData: () => mockWaitForLatestSiteData(),
	} ),
} ) );

vi.mock( 'calypso/landing/stepper/utils/wait-for-plugins-active', () => ( {
	waitForPluginsActive: vi.fn( async () => {} ),
} ) );

vi.mock( 'calypso/lib/analytics/tracks', () => ( {
	recordTracksEvent: vi.fn(),
} ) );

const siteWithPlan = ( product_slug: string, active: string[] = [] ) => ( {
	ID: 123,
	slug: 'example.wordpress.com',
	plan: { product_slug, features: { active } },
} );

describe( 'PostCheckoutOnboarding', () => {
	beforeEach( () => {
		vi.clearAllMocks();
		mockOnboardState.intent = '';
		mockOnboardState.goals = [];
		mockSiteTransferStatus.isTransferring = false;
		window.sessionStorage.clear();
	} );

	const renderWithFreshSite = ( site: unknown, flow = 'onboarding', enableAiLaunchpad = false ) => {
		mockGetSite.mockResolvedValue( site );
		const props = mockStepProps( { flow, stepName: 'post-checkout-onboarding' } );
		renderStep( <PostCheckoutOnboarding { ...props } enableAiLaunchpad={ enableAiLaunchpad } />, {
			queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
		} );
		return props;
	};

	it( 'decides on the chooser from a fresh fetch rather than a cached pre-purchase site', async () => {
		const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
		queryClient.setQueryData(
			[ 'site-by-slug', 'example.wordpress.com' ],
			siteWithPlan( 'free_plan' )
		);

		let resolveSite: ( site: unknown ) => void = () => {};
		mockGetSite.mockReturnValue( new Promise( ( resolve ) => ( resolveSite = resolve ) ) );

		const props = mockStepProps( { flow: 'onboarding', stepName: 'post-checkout-onboarding' } );
		renderStep( <PostCheckoutOnboarding { ...props } />, { queryClient } );

		await waitFor( () => expect( mockGetSite ).toHaveBeenCalled() );
		expect( props.navigation.submit ).not.toHaveBeenCalled();

		resolveSite( siteWithPlan( 'business-bundle', [ FEATURE_BIG_SKY ] ) );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

		// Deciding once, from the fresh site, is the contract: a decision from the cached site
		// would also be followed by one from the fresh site.
		expect( props.navigation.submit ).toHaveBeenCalledTimes( 1 );
		expect( mockSetPendingAction ).toHaveBeenCalledTimes( 1 );

		const pendingAction = mockSetPendingAction.mock.calls[ 0 ][ 0 ];
		await expect( pendingAction() ).resolves.toMatchObject( { postCheckoutBigSky: true } );
	} );

	it.each( [ 'personal-bundle', 'value_bundle', 'business-bundle', 'ecommerce-bundle' ] )(
		'offers the chooser after a %s checkout',
		async ( planSlug ) => {
			const props = renderWithFreshSite( siteWithPlan( planSlug, [ FEATURE_BIG_SKY ] ) );

			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

			const pendingAction = mockSetPendingAction.mock.calls[ 0 ][ 0 ];
			await expect( pendingAction() ).resolves.toMatchObject( { postCheckoutBigSky: true } );
		}
	);

	it.each( [
		[ 'a free site', siteWithPlan( 'free_plan', [ FEATURE_BIG_SKY ] ) ],
		[ 'a plan without Big Sky', siteWithPlan( 'ecommerce-bundle' ) ],
	] )( 'skips the chooser for %s', async ( _label, site ) => {
		const props = renderWithFreshSite( site );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

		const pendingAction = mockSetPendingAction.mock.calls[ 0 ][ 0 ];
		await expect( pendingAction() ).resolves.not.toHaveProperty( 'postCheckoutBigSky' );
	} );

	it( 'waits for WooCommerce before a Commerce site reaches the chooser', async () => {
		const props = renderWithFreshSite( siteWithPlan( 'ecommerce-bundle', [ FEATURE_BIG_SKY ] ) );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

		expect( waitForPluginsActive ).toHaveBeenCalledWith( 123, [ 'woocommerce' ] );
	} );

	it( 'skips the chooser when WooCommerce is still not active on a Commerce site', async () => {
		( waitForPluginsActive as Mock ).mockRejectedValueOnce(
			new Error( 'plugin check timeout exceeded 300s' )
		);
		const props = renderWithFreshSite( siteWithPlan( 'ecommerce-bundle', [ FEATURE_BIG_SKY ] ) );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

		const pendingAction = mockSetPendingAction.mock.calls[ 0 ][ 0 ];
		const dependencies = await pendingAction();
		expect( dependencies ).toMatchObject( { siteSlug: 'example.wordpress.com' } );
		expect( dependencies ).not.toHaveProperty( 'postCheckoutBigSky' );
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_onboarding_post_checkout_setup_error',
			{ flow: 'onboarding', error_woocommerce_timeout: true }
		);
	} );

	it.each( [
		[ 'a Business site', siteWithPlan( 'business-bundle', [ FEATURE_BIG_SKY ] ), 'onboarding' ],
		[ 'a Commerce site that skips the chooser', siteWithPlan( 'ecommerce-bundle' ), 'onboarding' ],
		[
			'a Commerce site in a flow without the chooser',
			siteWithPlan( 'ecommerce-bundle', [ FEATURE_BIG_SKY ] ),
			'onboarding-unified',
		],
	] )( 'does not wait for WooCommerce on %s', async ( _label, site, flow ) => {
		const props = renderWithFreshSite( site, flow );

		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

		expect( waitForPluginsActive ).not.toHaveBeenCalled();
	} );

	it( 'turns on the AI Launchpad when the flow asks for it', async () => {
		const props = renderWithFreshSite(
			siteWithPlan( 'business-bundle' ),
			'onboarding-unified',
			true
		);
		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

		expect( mockSaveSiteSettings ).toHaveBeenCalledWith( 123, {
			wpcom_ai_launchpad_enabled: true,
		} );
	} );

	it( 'leaves the AI Launchpad alone when the flow does not ask for it', async () => {
		const props = renderWithFreshSite( siteWithPlan( 'business-bundle' ) );
		await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

		await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

		expect( mockSaveSiteSettings ).not.toHaveBeenCalled();
	} );

	describe( 'while the site is moving to Atomic', () => {
		beforeEach( () => {
			mockSiteTransferStatus.isTransferring = true;
		} );

		it( 'leaves the intent and goals of a site handed over with an empty store alone', async () => {
			const props = renderWithFreshSite( siteWithPlan( 'business-bundle' ) );
			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

			await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

			expect( mockSetIntentOnSite ).not.toHaveBeenCalled();
			expect( mockSetGoalsOnSite ).not.toHaveBeenCalled();
		} );

		it( 'applies the intent and goals picked earlier in the run', async () => {
			mockOnboardState.intent = 'build';
			mockOnboardState.goals = [ 'write' ];
			const props = renderWithFreshSite( siteWithPlan( 'business-bundle' ) );
			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

			await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

			expect( mockSetIntentOnSite ).toHaveBeenCalledWith( 'example.wordpress.com', 'build' );
			expect( mockSetGoalsOnSite ).toHaveBeenCalledWith( 'example.wordpress.com', [ 'write' ] );
		} );

		it( 'turns on the AI Launchpad once the transfer is done', async () => {
			const props = renderWithFreshSite(
				siteWithPlan( 'ecommerce-bundle' ),
				'onboarding-unified',
				true
			);
			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );

			await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();

			expect( mockSaveSiteSettings ).toHaveBeenCalledWith( 123, {
				wpcom_ai_launchpad_enabled: true,
			} );
			expect( mockWaitForLatestSiteData.mock.invocationCallOrder[ 0 ] ).toBeLessThan(
				mockSaveSiteSettings.mock.invocationCallOrder[ 0 ]
			);
		} );
	} );

	describe( 'when the URL asks for a WooCommerce transfer', () => {
		const renderWooReturn = ( transferIntent?: string ) => {
			mockGetSite.mockResolvedValue( siteWithPlan( 'business-bundle' ) );
			const props = mockStepProps( { flow: 'onboarding', stepName: 'post-checkout-onboarding' } );
			const query = new URLSearchParams( {
				siteSlug: 'example.wordpress.com',
				ref: 'woo-hosting-solutions-flow',
				...( transferIntent ? { transfer_intent: transferIntent } : {} ),
			} );
			renderStep( <PostCheckoutOnboarding { ...props } />, {
				queryClient: new QueryClient( { defaultOptions: { queries: { retry: false } } } ),
				initialEntry: `/setup/onboarding/post-checkout-onboarding?${ query }`,
			} );
			return props;
		};

		it( 'asks the customer first when this tab did not come from our checkout', async () => {
			const props = renderWooReturn();

			expect( await screen.findByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
			expect( props.navigation.submit ).not.toHaveBeenCalled();
			expect( mockSetPendingAction ).not.toHaveBeenCalled();

			await userEvent.click( screen.getByRole( 'button', { name: 'Continue' } ) );

			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
			await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();
			expect( mockWaitForInitiateTransfer ).toHaveBeenCalledWith( 'woocommerce' );
		} );

		it( 'asks the customer first when the token is not the one this tab stored', async () => {
			createTransferIntent();
			const props = renderWooReturn( 'someone-elses-token' );

			expect( await screen.findByRole( 'button', { name: 'Continue' } ) ).toBeVisible();
			expect( props.navigation.submit ).not.toHaveBeenCalled();
		} );

		it( 'goes straight on, once, when this tab came from our checkout', async () => {
			const props = renderWooReturn( createTransferIntent() );

			await waitFor( () => expect( props.navigation.submit ).toHaveBeenCalled() );
			expect( screen.queryByRole( 'button', { name: 'Continue' } ) ).not.toBeInTheDocument();

			await mockSetPendingAction.mock.calls[ 0 ][ 0 ]();
			expect( mockWaitForInitiateTransfer ).toHaveBeenCalledWith( 'woocommerce' );
			expect( window.sessionStorage.length ).toBe( 0 );
		} );
	} );
} );
