/**
 * @vitest-environment jsdom
 */
import { transferDomainToSite } from '@automattic/api-core';
import { Site } from '@automattic/data-stores';
import { addProductsToCart, createSite } from '@automattic/onboarding';
import { CartActionConnectionError, CartActionResponseError } from '@automattic/shopping-cart';
import { render, waitFor } from '@testing-library/react';
import { type Mock, vi } from 'vitest';
import { recordTracksEvent } from 'calypso/lib/analytics/tracks';
import { useFlowState } from '../../../state-manager/store';
import CreateSite from '../index';
import { useRecordPreselectedPlan } from '../use-record-preselected-plan';

// The action the step hands to the processing step, captured as it is set.
let pendingAction: ( () => Promise< unknown > ) | undefined;
let flowStateStore: Record< string, unknown >;
const mockReadFlowState = () => flowStateStore;
let mockBlueprint: string | null = null;
let mockSiteUrl = 'my-site.wordpress.com';
let mockQueryParams = new URLSearchParams( '' );
let mockIsSimplifiedOnboarding = false;
let mockDomainCartItems: Record< string, unknown >[] = [];
let mockPlanCartItem: Record< string, unknown > | null = null;

const registeredMove = {
	product_slug: 'domain_move_internal',
	meta: 'owned-domain.com',
	extra: { move_source_site_id: 555 },
};

// The step passes createSite's aiLaunchpadEnabled parameter last (see its call in ../index.tsx).
const getAiLaunchpadEnabledArg = () => ( createSite as Mock ).mock.calls[ 0 ].at( -1 );
const getSignupRefArg = () => ( createSite as Mock ).mock.calls[ 0 ].at( -3 );

vi.mock( '@automattic/calypso-products', () => ( {
	isEcommerce: () => false,
	isDomainMoveInternal: ( { product_slug }: { product_slug: string } ) =>
		product_slug === 'domain_move_internal',
} ) );

vi.mock( '@automattic/api-core', () => ( { transferDomainToSite: vi.fn() } ) );

vi.mock( '@automattic/data-stores', () => ( {
	Site: { Visibility: { PublicIndexed: 1, PublicNotIndexed: 0 } },
	Onboard: { SiteIntent: { Sell: 'sell', Build: 'build' } },
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	AI_SITE_BUILDER_FLOW: 'ai-site-builder',
	SITE_MIGRATION_FLOW: 'site-migration',
	STUDENT_FLOW: 'student',
	DIRECT_TO_CART_FLOW: 'direct-to-cart',
	EDUCATION_FLOW: 'education',
	ENTREPRENEUR_FLOW: 'entrepreneur',
	NEWSLETTER_FLOW: 'newsletter',
	ONBOARDING_FLOW: 'onboarding',
	STATIC_SITE_IMPORT_FLOW: 'static-site-import',
	WRITE_NEW_SITE_FLOW: 'write-new-site',
	WRITE_ON_FLOW: 'write-on',
	StepContainer: () => null,
	Step: { Loading: () => null },
	addProductsToCart: vi.fn(),
	createSite: vi.fn( async () => ( {
		siteId: 111,
		siteSlug: 'brand-new.wordpress.com',
		domainItem: undefined,
	} ) ),
	setThemeOnSite: vi.fn(),
	isAIBuilderOnboardingFlow: () => false,
	isCopySiteFlow: () => false,
	isEntrepreneurFlow: () => false,
	isNewHostedSiteCreationFlow: () => false,
	isNewsletterFlow: () => false,
	isWriteOnFlow: () => false,
	isOnboardingFlow: ( flow: string ) => flow === 'onboarding',
	isNewSiteMigrationFlow: () => false,
} ) );

vi.mock( '@tanstack/react-query', () => ( {
	useQueryClient: () => ( { getQueryData: mockReadFlowState } ),
} ) );

vi.mock( '@wordpress/data', () => ( {
	useDispatch: () => ( {
		setPendingAction: ( action: () => Promise< unknown > ) => {
			pendingAction = action;
		},
	} ),
	useSelect: () => ( {
		domainItem: undefined,
		domainCartItem: undefined,
		domainCartItems: mockDomainCartItems,
		planCartItem: mockPlanCartItem,
		productCartItems: [],
		selectedSiteTitle: 'My site',
		siteUrl: mockSiteUrl,
		progress: 0,
		partnerBundle: null,
		gardenName: null,
		gardenPartnerName: null,
		blueprint: mockBlueprint,
	} ),
} ) );

vi.mock( '@wordpress/react-i18n', () =>
	( ( m ) => ( { ...m, default: m } ) )( { useI18n: () => ( { __: ( s: string ) => s } ) } )
);

vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/loading', () => ( { default: () => null } ) );
vi.mock( 'calypso/data/ecommerce/use-add-ecommerce-trial-mutation', () => ( {
	default: () => ( {
		mutateAsync: vi.fn(),
	} ),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: () => mockQueryParams,
} ) );
vi.mock( 'calypso/landing/stepper/stores', () => ( { ONBOARD_STORE: 'ONBOARD_STORE' } ) );
vi.mock( 'calypso/landing/stepper/utils/wow-funnel', () => ( {
	getWowFunnelArgs: () => ( {} ),
	getWowFunnelFromWfm: () => false,
	getWowFunnelSlug: () => '',
	logWowFunnelEvent: vi.fn(),
	wowFunnelSiteIsPaid: () => false,
} ) );
vi.mock( 'calypso/landing/stepper/utils/wow-funnel-site', () => ( {
	startWowFunnelSite: vi.fn(),
} ) );
vi.mock( 'calypso/lib/analytics/tracks', () => ( { recordTracksEvent: vi.fn() } ) );
vi.mock( 'calypso/lib/wp', () =>
	( ( m ) => ( { ...m, default: m } ) )( { req: { get: vi.fn(), post: vi.fn() } } )
);
vi.mock( 'calypso/signup/storageUtils', () => ( {
	retrieveSignupDestination: () => null,
	getSignupCompleteFlowName: () => null,
	wasSignupCheckoutPageUnloaded: () => false,
	getSignupCompleteSlug: () => null,
} ) );
vi.mock( 'calypso/state', () => ( { useSelector: () => undefined } ) );
vi.mock( 'calypso/state/imports/url-analyzer/selectors', () => ( { getUrlData: vi.fn() } ) );
vi.mock( '../../../../../hooks/use-simplified-onboarding', () => ( {
	useSimplifiedOnboarding: () => [ false, mockIsSimplifiedOnboarding ],
} ) );
vi.mock( '../../../../helpers/should-use-step-container-v2', () => ( {
	shouldUseStepContainerV2: () => true,
} ) );
vi.mock( '../../../state-manager/store', () => ( { useFlowState: vi.fn() } ) );
vi.mock( '../use-record-preselected-plan', () => ( { useRecordPreselectedPlan: vi.fn() } ) );
vi.mock( '../early-provisioning', () => ( {
	EARLY_PROVISION_TARGET_WPCOM_ATOMIC: 'wpcom-atomic',
	getEarlyCreatedSiteId: () => null,
	pollForAtomicProvisioning: vi.fn(),
} ) );

// Mounts the step and hands back the action it registered, which is what the processing step runs.
const runStep = async ( { flow = 'onboarding' }: { flow?: string } = {} ) => {
	const StepComponent = CreateSite as unknown as React.ComponentType< Record< string, unknown > >;
	render(
		<StepComponent
			navigation={ { submit: vi.fn() } }
			flow={ flow }
			data={ { previousStep: 'domains' } }
		/>
	);

	await waitFor( () => expect( pendingAction ).toBeDefined() );

	return pendingAction!();
};

describe( 'create-site', () => {
	beforeEach( () => {
		pendingAction = undefined;
		flowStateStore = {};
		mockBlueprint = null;
		mockSiteUrl = 'my-site.wordpress.com';
		mockQueryParams = new URLSearchParams( '' );
		mockIsSimplifiedOnboarding = false;
		mockDomainCartItems = [];
		mockPlanCartItem = null;
		vi.clearAllMocks();
		( useFlowState as Mock ).mockImplementation( () => ( {
			get: ( key: string ) => flowStateStore[ key ],
			sessionId: 'migration-session',
			queryKey: [ 'stepper-state-item', 'site-migration', 'migration-session', 'v1' ],
			set: ( key: string, value: unknown ) => {
				flowStateStore[ key ] = value;
			},
		} ) );
	} );

	it( 'creates the site and records it against the name it asked for', async () => {
		const result = await runStep();

		expect( createSite ).toHaveBeenCalledTimes( 1 );
		expect( result ).toMatchObject( { siteId: 111, siteSlug: 'brand-new.wordpress.com' } );
		expect( flowStateStore.createdSite ).toEqual( {
			siteId: 111,
			siteSlug: 'brand-new.wordpress.com',
			requestedName: 'my-site.wordpress.com',
		} );
	} );

	it( 'hands the chosen plan and the step before it to plan tracking', async () => {
		mockPlanCartItem = { product_slug: 'personal-bundle' };
		await runStep();

		expect( useRecordPreselectedPlan ).toHaveBeenCalledWith(
			'onboarding',
			mockPlanCartItem,
			'domains'
		);
	} );

	// The whole point of the record: /sites/new is not idempotent, and the free-subdomain path asks
	// for an exact name, so a second request under it comes back as `blog_name_exists`.
	it( 'adopts the site the run already created instead of asking for a second one', async () => {
		flowStateStore.createdSite = {
			siteId: 222,
			siteSlug: 'already-made.wordpress.com',
			requestedName: 'my-site.wordpress.com',
		};

		const result = await runStep();

		expect( createSite ).not.toHaveBeenCalled();
		expect( result ).toMatchObject( { siteId: 222, siteSlug: 'already-made.wordpress.com' } );
	} );

	it( 'reuses an unnamed migration site', async () => {
		mockSiteUrl = '';
		( useFlowState as Mock ).mockImplementation( () => ( {
			get: () => undefined,
			sessionId: 'migration-session',
			queryKey: [ 'migration-session' ],
			set: ( key: string, value: unknown ) => {
				flowStateStore = { [ key ]: value };
			},
		} ) );
		await runStep( { flow: 'site-migration' } );
		const sourceUrl = 'https://source.example.com';
		flowStateStore.migrationSourceUrl = sourceUrl;
		await pendingAction!();
		expect( createSite ).toHaveBeenCalledTimes( 1 );
		expect( flowStateStore.migrationSourceUrl ).toEqual( sourceUrl );
	} );

	// Nothing scopes the record to one run — the onboarding flow doesn't declare
	// `__experimentalUseSessions`, so its state is keyed on the flow alone and outlives the signup
	// that wrote it. A later signup asking for a different site has to create one.
	it( 'creates a new site when the record is for a different name', async () => {
		flowStateStore.createdSite = {
			siteId: 222,
			siteSlug: 'from-a-previous-signup.wordpress.com',
			requestedName: 'a-previous-name.wordpress.com',
		};

		const result = await runStep();

		expect( createSite ).toHaveBeenCalledTimes( 1 );
		expect( result ).toMatchObject( { siteId: 111, siteSlug: 'brand-new.wordpress.com' } );
	} );

	// The record is read before `await createSite()` and written after it. A second run of the
	// action that starts inside that window finds no record and asks /sites/new for the same name,
	// which the free-subdomain path refuses as `blog_name_exists`. The processing step runs the
	// action again whenever it mounts again, so this is the double-POST seen in production.
	it( 'asks /sites/new once when a second run starts while the first is still creating', async () => {
		let finishFirstCreate: ( site: unknown ) => void = () => {};
		( createSite as Mock ).mockImplementationOnce(
			() =>
				new Promise( ( resolve ) => {
					finishFirstCreate = resolve;
				} )
		);

		const StepComponent = CreateSite as unknown as React.ComponentType< Record< string, unknown > >;
		render( <StepComponent navigation={ { submit: vi.fn() } } flow="onboarding" /> );
		await waitFor( () => expect( pendingAction ).toBeDefined() );

		const firstRun = pendingAction!();
		// Let the first run read the empty record and reach its await.
		await waitFor( () => expect( createSite ).toHaveBeenCalled() );
		const secondRun = pendingAction!();
		// Give the second run the same chance to reach the guard before the first request returns.
		await new Promise( ( resolve ) => setTimeout( resolve, 0 ) );

		finishFirstCreate( {
			siteId: 111,
			siteSlug: 'brand-new.wordpress.com',
			domainItem: undefined,
		} );
		const [ firstResult, secondResult ] = await Promise.all( [ firstRun, secondRun ] );

		expect( createSite ).toHaveBeenCalledTimes( 1 );
		// The same result, not an equal one: the second run joined the first instead of running the
		// cart and trial tail again against the site the first run made.
		expect( secondResult ).toBe( firstResult );
		expect( firstResult ).toMatchObject( { siteId: 111, siteSlug: 'brand-new.wordpress.com' } );
	} );

	// The in-flight map outlives the run that filled it. A failed request has to leave the map, or
	// every later run for the same name — Back from the error step, or another mount of the
	// processing step — joins the old rejection instead of asking again.
	it( 'asks /sites/new again after a failed creation instead of joining the stale rejection', async () => {
		( createSite as Mock ).mockRejectedValueOnce( new Error( 'boom' ) );

		const StepComponent = CreateSite as unknown as React.ComponentType< Record< string, unknown > >;
		render( <StepComponent navigation={ { submit: vi.fn() } } flow="onboarding" /> );
		await waitFor( () => expect( pendingAction ).toBeDefined() );

		await expect( pendingAction!() ).rejects.toThrow( 'boom' );

		await expect( pendingAction!() ).resolves.toMatchObject( {
			siteId: 111,
			siteSlug: 'brand-new.wordpress.com',
		} );
		expect( createSite ).toHaveBeenCalledTimes( 2 );
	} );

	// A move on the Free plan costs nothing, so the step moves the domain without a checkout.
	it( 'moves a registered domain to the new site on the Free plan, without checkout', async () => {
		mockDomainCartItems = [ registeredMove ];

		await expect( runStep() ).resolves.toMatchObject( { goToCheckout: false } );

		expect( transferDomainToSite ).toHaveBeenCalledWith( 'owned-domain.com', 555, 111 );
		expect( addProductsToCart ).not.toHaveBeenCalled();
	} );

	it( 'leaves a domain move in the cart when a plan is in the cart', async () => {
		mockDomainCartItems = [ registeredMove ];
		mockPlanCartItem = { product_slug: 'personal-bundle' };

		await expect( runStep() ).resolves.toMatchObject( { goToCheckout: true } );

		expect( transferDomainToSite ).not.toHaveBeenCalled();
		expect( addProductsToCart ).toHaveBeenCalledWith(
			'brand-new.wordpress.com',
			'onboarding',
			[ mockPlanCartItem, registeredMove ],
			{ cartKey: 111, throwOnError: true }
		);
	} );

	// The cart helper ignores a cart key that is not a number and looks up the slug again.
	it( 'passes the cart key as a number when /sites/new sends the blog ID as a string', async () => {
		( createSite as Mock ).mockResolvedValueOnce( {
			siteId: '111',
			siteSlug: 'brand-new.wordpress.com',
			domainItem: undefined,
		} );
		mockPlanCartItem = { product_slug: 'personal-bundle' };

		await runStep();

		expect( addProductsToCart ).toHaveBeenCalledWith(
			'brand-new.wordpress.com',
			'onboarding',
			[ mockPlanCartItem ],
			{ cartKey: 111, throwOnError: true }
		);
	} );

	// Checkout opens the site's cart, so an empty one sends the user to an empty checkout.
	describe( 'when the products cannot be added to the cart', () => {
		beforeEach( () => {
			mockPlanCartItem = { product_slug: 'personal-bundle' };
		} );

		it( 'adds them on a second try after the cart could not be reached', async () => {
			( addProductsToCart as Mock ).mockRejectedValueOnce(
				new CartActionConnectionError( 'request timed out', 'timeout' )
			);

			await expect( runStep() ).resolves.toMatchObject( { goToCheckout: true } );

			expect( addProductsToCart ).toHaveBeenCalledTimes( 2 );
		} );

		it( 'rejects when the second try fails too', async () => {
			const error = new CartActionConnectionError( 'request timed out', 'timeout' );
			( addProductsToCart as Mock ).mockRejectedValueOnce( error ).mockRejectedValueOnce( error );

			await expect( runStep() ).rejects.toBe( error );

			expect( addProductsToCart ).toHaveBeenCalledTimes( 2 );
		} );

		// A refusal names the item the server will not take, and asking again gets the same answer.
		it( 'rejects without a second try when the server refused an item', async () => {
			const error = new CartActionResponseError( 'That domain is not available.', 'domain_taken' );
			( addProductsToCart as Mock ).mockRejectedValueOnce( error );

			await expect( runStep() ).rejects.toBe( error );

			expect( addProductsToCart ).toHaveBeenCalledTimes( 1 );
		} );

		// The error step's Try again runs the step again, so the products land in the same site.
		it( 'adds them to the site it already made when the step runs again', async () => {
			( addProductsToCart as Mock )
				.mockRejectedValueOnce( new CartActionConnectionError( 'request timed out', 'timeout' ) )
				.mockRejectedValueOnce( new CartActionConnectionError( 'request timed out', 'timeout' ) );

			await expect( runStep() ).rejects.toThrow( 'request timed out' );
			await expect( pendingAction!() ).resolves.toMatchObject( { siteId: 111 } );

			expect( createSite ).toHaveBeenCalledTimes( 1 );
			expect( addProductsToCart ).toHaveBeenLastCalledWith(
				'brand-new.wordpress.com',
				'onboarding',
				[ mockPlanCartItem ],
				{ cartKey: 111, throwOnError: true }
			);
		} );
	} );

	// The site works without the domain, so a failed move must not stop the signup.
	it( 'finishes the signup and records the failure when the move fails', async () => {
		mockDomainCartItems = [ registeredMove ];
		( transferDomainToSite as Mock ).mockRejectedValueOnce( { error: 'dispute_flag' } );

		await expect( runStep() ).resolves.toMatchObject( { siteCreated: true } );

		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_signup_free_plan_domain_move_failed',
			{ flow: 'onboarding', error: 'dispute_flag' }
		);
	} );

	it( 'does not call the move without the site the domain is on now', async () => {
		mockDomainCartItems = [ { ...registeredMove, extra: {} } ];

		await expect( runStep() ).resolves.toMatchObject( { siteCreated: true } );

		expect( transferDomainToSite ).not.toHaveBeenCalled();
		expect( recordTracksEvent ).toHaveBeenCalledWith(
			'calypso_signup_free_plan_domain_move_failed',
			{ flow: 'onboarding', error: 'missing_move_source' }
		);
	} );

	it( 'rejects with "Failed to create site" when /sites/new returns nothing', async () => {
		( createSite as Mock ).mockResolvedValueOnce( undefined );

		await expect( runStep() ).rejects.toThrow( 'Failed to create site' );
	} );

	// Without this, a reblog's site waits behind Coming Soon while its owner publishes the reblog.
	it( 'creates a public site for an onboarding reblog run', async () => {
		mockQueryParams = new URLSearchParams( 'blog_post=https://example.blog/a-post/' );
		await runStep();
		await waitFor( () => expect( createSite ).toHaveBeenCalled() );
		expect( ( createSite as Mock ).mock.calls[ 0 ][ 2 ] ).toBe( Site.Visibility.PublicIndexed );
	} );

	// Without this, imported posts land next to the theme's demo content and a "build" checklist.
	it( 'creates an empty site with no intent or AI Launchpad for an import', async () => {
		mockQueryParams = new URLSearchParams( 'flow=import' );
		mockIsSimplifiedOnboarding = true;
		await runStep();
		await waitFor( () => expect( createSite ).toHaveBeenCalled() );

		const args = ( createSite as Mock ).mock.calls[ 0 ];
		expect( args[ 5 ] ).toBe( false ); // useThemeHeadstart
		expect( args[ 10 ] ).toBe( '' ); // siteIntent
		expect( getAiLaunchpadEnabledArg() ).toBe( false );
	} );

	describe( 'AI Launchpad enablement', () => {
		it( 'enables the AI Launchpad for onboarding sites', async () => {
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( true );
		} );

		it.each( [ 'newsletter', 'student' ] )(
			'enables it for the %s flow, which creates a fresh site',
			async ( flow ) => {
				await runStep( { flow } );
				await waitFor( () => expect( createSite ).toHaveBeenCalled() );
				expect( getAiLaunchpadEnabledArg() ).toBe( true );
			}
		);

		it( 'does not enable it for flows outside the rollout', async () => {
			await runStep( { flow: 'hundred-year-plan' } );
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( false );
		} );

		it( 'does not enable it for blueprint runs', async () => {
			mockBlueprint = 'some-blueprint';
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( false );
		} );

		it( 'does not enable it for a playground run', async () => {
			mockQueryParams = new URLSearchParams( 'playground=some-playground' );
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( false );
		} );

		it( 'does not enable it for a reblog run', async () => {
			mockQueryParams = new URLSearchParams( 'blog_post=https://example.blog/a-post/' );
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( false );
		} );

		it( 'does not enable it for a WooCommerce Playground store', async () => {
			mockQueryParams = new URLSearchParams( 'playground=some-playground&intent=woocommerce' );
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getAiLaunchpadEnabledArg() ).toBe( false );
		} );
	} );

	describe( 'Playground store signup ref', () => {
		it( 'marks a site created for a WooCommerce Playground store', async () => {
			mockQueryParams = new URLSearchParams( 'playground=some-playground&intent=woocommerce' );
			await runStep();
			await waitFor( () => expect( createSite ).toHaveBeenCalled() );
			expect( getSignupRefArg() ).toBe( 'playground-publish' );
		} );

		it.each( [ '', 'playground=some-playground', 'intent=woocommerce' ] )(
			'leaves any other site unmarked (%s)',
			async ( search ) => {
				mockQueryParams = new URLSearchParams( search );
				await runStep();
				await waitFor( () => expect( createSite ).toHaveBeenCalled() );
				expect( getSignupRefArg() ).toBeUndefined();
			}
		);
	} );
} );
