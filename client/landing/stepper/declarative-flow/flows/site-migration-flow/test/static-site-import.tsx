/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - the flow test helpers are untyped
import config from '@automattic/calypso-config';
import { isCurrentUserLoggedIn } from '@automattic/data-stores/src/user/selectors';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import { useFlowState } from 'calypso/landing/stepper/declarative-flow/internals/state-manager/store';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { runFlowNavigation } from 'calypso/landing/stepper/declarative-flow/test/helpers';
import { useFlowLocale } from 'calypso/landing/stepper/hooks/use-flow-locale';
import { useIsSiteAdmin } from 'calypso/landing/stepper/hooks/use-is-site-admin';
import { useSite, useSiteQuery } from 'calypso/landing/stepper/hooks/use-site';
import { useSiteCopy } from 'calypso/landing/stepper/hooks/use-site-copy';
import { goToCheckout, goToUnifiedCheckout } from 'calypso/landing/stepper/utils/checkout';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import siteMigrationFlow from '../site-migration-flow';

vi.mock( 'calypso/landing/stepper/utils/checkout' );
vi.mock( '@automattic/i18n-utils', async () => ( {
	...( await vi.importActual< typeof import( '@automattic/i18n-utils' ) >(
		'@automattic/i18n-utils'
	) ),
	useLocale: vi.fn( () => 'en' ),
} ) );
vi.mock( '@automattic/data-stores/src/user/selectors' );
vi.mock( 'calypso/state/current-user/selectors' );
vi.mock( 'calypso/landing/stepper/hooks/use-site' );
vi.mock( 'calypso/landing/stepper/hooks/use-site-copy' );
vi.mock( 'calypso/landing/stepper/hooks/use-flow-locale' );
vi.mock( 'calypso/landing/stepper/hooks/use-is-site-admin' );
vi.mock( 'calypso/landing/stepper/declarative-flow/internals/state-manager/store' );
vi.mock( 'calypso/lib/guides/trigger-guides-for-step', () => ( {
	triggerGuidesForStep: vi.fn(),
} ) );
vi.mock( 'calypso/landing/stepper/hooks/use-record-signup-complete', () => ( {
	useRecordSignupComplete: vi.fn().mockReturnValue( vi.fn() ),
} ) );

const originalLocation = window.location;

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( siteMigrationFlow, options, 'forward' );

const SOURCE = { from: 'source.example.com', platform: 'wix' };
const SITE = { siteId: 42, siteSlug: 'destination.example.com' };
const PAID_SITE = { ID: SITE.siteId, URL: `https://${ SITE.siteSlug }`, plan: { is_free: false } };
const PLAN = { cartItems: [ { product_slug: 'business-bundle' } ] };
const STARTED = {
	action: 'started',
	importSessionId: 'abc123',
	previewSiteId: 456,
	previewSiteSlug: 'preview.wpcomstaging.com',
	sourceUrl: 'https://source.example.com',
};
const readingPath = '/setup/site-migration/static-site-import-reading';
const plansPath = '/setup/site-migration/plans';

let flowState: Record< string, unknown >;

const parseUrl = ( url: string ) => {
	const [ path, query = '' ] = url.split( '?' );
	return { path, query: Object.fromEntries( new URLSearchParams( query ) ) };
};

const lastExit = () => {
	const calls = [
		...( window.location.assign as Mock ).mock.calls,
		...( window.location.replace as Mock ).mock.calls,
	];
	return parseUrl( String( calls.at( -1 )?.[ 0 ] ?? '' ) );
};

const renderStepsProps = ( url: string ) =>
	renderHookWithProvider( () => siteMigrationFlow.useStepsProps(), {
		wrapper: ( { children } ) => (
			<MemoryRouter initialEntries={ [ url ] }>{ children }</MemoryRouter>
		),
	} ).result.current;

describe( 'Site migration flow: static site import', () => {
	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: { ...originalLocation, assign: vi.fn(), replace: vi.fn() },
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', { value: originalLocation } );
	} );

	beforeEach( () => {
		config.enable( 'migration/non-wordpress-source' );
		window.location.pathname = plansPath;
		window.location.search = '';
		window.location.hash = '';
		vi.clearAllMocks();
		vi.mocked( isCurrentUserLoggedIn ).mockReturnValue( true );
		vi.mocked( isUserLoggedIn ).mockReturnValue( true );
		vi.mocked( useSite ).mockReturnValue( undefined );
		vi.mocked( useSiteQuery ).mockReturnValue( {
			data: null,
			isLoading: false,
			isError: false,
			refetch: vi.fn(),
		} );
		vi.mocked( useSiteCopy ).mockReturnValue( {
			shouldShowSiteCopyItem: false,
			isFetching: false,
			startSiteCopy: vi.fn(),
		} );
		vi.mocked( useFlowLocale ).mockReturnValue( 'en' );
		vi.mocked( useIsSiteAdmin ).mockReturnValue( { isAdmin: true, isFetching: false } );
		flowState = {};
		vi.mocked( useFlowState ).mockReturnValue( {
			get: ( key ) => flowState[ key ],
			set: vi.fn( ( key, value ) => ( flowState[ key ] = value ) ),
			sessionId: 'flow-session',
			queryKey: [ 'stepper-state-item', 'site-migration', 'flow-session', 'v1' ],
		} );
	} );

	describe( 'initialize', () => {
		it.each( [
			[ readingPath, plansPath ],
			[ `${ readingPath }/es`, `${ plansPath }/es` ],
		] )(
			'sends reading links without a destination to plans before authentication (%s)',
			( path, expectedPlansPath ) => {
				window.location.pathname = path;
				window.location.search = '?from=example.com&platform=wix';

				expect( siteMigrationFlow.initialize() ).toBe( false );
				expect( window.location.replace ).toHaveBeenCalledWith(
					`${ expectedPlansPath }?from=example.com&platform=wix`
				);
			}
		);

		it( 'reads the site onto a preview, after login, for a customer who left checkout', () => {
			window.location.pathname = readingPath;
			window.location.search = '?from=example.com&platform=wix&checkoutExit=1';

			const steps = siteMigrationFlow.initialize();

			expect( window.location.replace ).not.toHaveBeenCalled();
			expect(
				steps.find( ( step ) => step.slug === STEPS.STATIC_SITE_IMPORT_READING.slug )
			).toMatchObject( { requiresLoggedInUser: true } );
		} );
	} );

	it.each( [ '', '&siteId=42' ] )(
		'requires login before copying the site onto a preview (destination: "%s")',
		( destination ) => {
			window.location.pathname = '/setup/site-migration/static-site-import-progress';
			window.location.search = `?from=example.com&platform=wix${ destination }`;

			expect(
				siteMigrationFlow
					.initialize()
					.find( ( step ) => step.slug === STEPS.STATIC_SITE_IMPORT_PROGRESS.slug )
			).toMatchObject( { requiresLoggedInUser: true } );
		}
	);

	describe( 'confirmation', () => {
		it( 'continues a confirmed source to plans and remembers the confirmation', () => {
			const destination = runNavigation( {
				from: STEPS.SITE_MIGRATION_CHECK,
				dependencies: { action: 'continue', ...SOURCE },
				query: { ...SOURCE, ...SITE },
			} );

			expect( destination ).toMatchDestination( { step: STEPS.UNIFIED_PLANS, query: SOURCE } );
			expect( flowState.staticSiteImportConfirmed ).toEqual( {
				from: SOURCE.from,
				siteId: SITE.siteId,
			} );
		} );

		it( 'hands a recognized platform on to plans without recording a confirmation', () => {
			const destination = runNavigation( {
				from: STEPS.SITE_MIGRATION_CHECK,
				dependencies: { action: 'continue', ...SOURCE, skippedConfirmation: true },
				query: SOURCE,
			} );

			expect( destination ).toMatchDestination( { step: STEPS.UNIFIED_PLANS, query: SOURCE } );
			expect( flowState ).not.toHaveProperty( 'staticSiteImportConfirmed' );
		} );

		it( 'skips reading’s confirmation only for the source and destination confirmed', () => {
			flowState.staticSiteImportConfirmed = { from: SOURCE.from, siteId: SITE.siteId };
			const readingProps = ( query ) =>
				renderStepsProps( `/reading?${ new URLSearchParams( query ) }` )[
					STEPS.STATIC_SITE_IMPORT_READING.slug
				];

			expect( readingProps( { ...SOURCE, ...SITE } ).confirmed ).toBe( true );
			const otherSite = { ...SOURCE, siteId: '7', siteSlug: 'other.example.com' };
			expect( readingProps( otherSite ).confirmed ).toBe( false );
			const otherSource = { ...SITE, from: 'other.example.com', platform: 'wix' };
			expect( readingProps( otherSource ).confirmed ).toBe( false );
		} );
	} );

	describe( 'plans', () => {
		it( 'shows the static import grid for a static source, and the migration grid otherwise', () => {
			const staticPlans = renderStepsProps( `/plans?${ new URLSearchParams( SOURCE ) }` ).plans;
			expect( staticPlans ).toMatchObject( {
				isInSignup: true,
				intent: 'plans-default-wpcom',
				hideFreePlan: true,
				skippable: false,
			} );

			const migrationPlans = renderStepsProps(
				'/plans?from=source.example.com&platform=wordpress'
			).plans;
			expect( migrationPlans ).toMatchObject( { headerText: 'Ready to migrate' } );
			expect( migrationPlans ).not.toHaveProperty( 'intent' );
		} );

		it( 'offers Skip once the site was copied onto a preview', () => {
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;

			expect(
				renderStepsProps( `/plans?${ new URLSearchParams( SOURCE ) }` ).plans.skippable
			).toBe( true );
		} );

		it( 'uses unified checkout for a new destination, returning to reading paid or not', () => {
			vi.mocked( isUserLoggedIn ).mockReturnValue( false );
			const query = { ...SOURCE, coupon: 'TEST' };
			runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query } );

			expect( goToCheckout ).not.toHaveBeenCalled();
			const { destination, cancelDestination, ...options } =
				vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
			expect( options ).toEqual( {
				flowName: 'site-migration',
				plan: 'business-bundle',
				userIsLoggedIn: false,
				siteIntent: 'site-migration',
			} );
			expect( parseUrl( destination ) ).toEqual( {
				path: readingPath,
				query: { ...query, newSite: '1', siteId: ':siteId' },
			} );
			expect( parseUrl( cancelDestination ) ).toEqual( {
				path: readingPath,
				query: { ...query, checkoutExit: '1' },
			} );
		} );

		it( 'returns to reading in the visitor’s language after checkout', () => {
			vi.mocked( useFlowLocale ).mockReturnValue( 'es' );
			runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query: SOURCE } );

			const { destination, cancelDestination } =
				vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
			expect( parseUrl( destination ).path ).toBe( `${ readingPath }/es` );
			expect( parseUrl( cancelDestination ).path ).toBe( `${ readingPath }/es` );
		} );

		it( 'skips plans and checkout for an existing paid destination', () => {
			vi.mocked( useSite ).mockReturnValue( PAID_SITE );
			const url = `/plans?${ new URLSearchParams( { ...SOURCE, ...SITE } ) }`;
			const navigate = vi.fn();
			renderHookWithProvider(
				() => siteMigrationFlow.useStepNavigation( STEPS.UNIFIED_PLANS.slug, navigate ),
				{
					wrapper: ( { children } ) => (
						<MemoryRouter initialEntries={ [ url ] }>{ children }</MemoryRouter>
					),
				}
			);

			expect( navigate ).toHaveBeenCalledWith(
				STEPS.STATIC_SITE_IMPORT_READING.slug,
				undefined,
				true
			);
			expect( goToCheckout ).not.toHaveBeenCalled();
			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
		} );

		it( 'shows an error when no plan is selected', () => {
			const destination = runNavigation( { from: STEPS.UNIFIED_PLANS, query: SOURCE } );

			expect( destination ).toMatchDestination( { step: STEPS.ERROR, query: null } );
			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
		} );

		it( 'uses site checkout for an existing free destination', () => {
			const query = { ...SOURCE, ...SITE };
			runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query } );

			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
			const { destination, cancelDestination, siteSlug } =
				vi.mocked( goToCheckout ).mock.calls[ 0 ][ 0 ];
			expect( siteSlug ).toBe( SITE.siteSlug );
			expect( parseUrl( destination ) ).toEqual( {
				path: readingPath,
				query: { ...query, siteId: '42' },
			} );
			expect( parseUrl( cancelDestination ) ).toEqual( {
				path: plansPath,
				query: { ...query, siteId: '42' },
			} );
		} );

		it( 'checks out the plan for the preview, then opens its Overview', () => {
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
			runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query: SOURCE } );

			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
			const { destination, siteSlug } = vi.mocked( goToCheckout ).mock.calls[ 0 ][ 0 ];
			expect( siteSlug ).toBe( STARTED.previewSiteSlug );
			expect( parseUrl( destination ) ).toEqual( {
				path: expect.stringMatching( /\/sites\/preview\.wpcomstaging\.com$/ ),
				query: { ...SOURCE, importSessionId: 'abc123' },
			} );
		} );

		it( 'opens the preview’s homepage through its share link when plans are skipped', () => {
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
			runNavigation( {
				from: STEPS.UNIFIED_PLANS,
				dependencies: { action: 'skip_plan' },
				query: { ...SOURCE, previewUrl: 'https://preview.wpcomstaging.com/?share=abc' },
			} );

			expect( window.location.replace ).toHaveBeenLastCalledWith(
				'https://preview.wpcomstaging.com/?share=abc'
			);
		} );
	} );

	describe( 'progress', () => {
		const submitProgress = ( dependencies ) =>
			runNavigation( { from: STEPS.STATIC_SITE_IMPORT_PROGRESS, dependencies, query: SOURCE } );

		it( 'picks up the move it started for the same source, on going back', () => {
			const started = { ...STARTED, sourceUrl: 'https://source.example.com/' };
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = started;

			expect(
				renderStepsProps( `/progress?${ new URLSearchParams( SOURCE ) }` )[
					STEPS.STATIC_SITE_IMPORT_PROGRESS.slug
				]
			).toEqual( { from: SOURCE.from, startedImport: started } );
			expect(
				renderStepsProps( '/progress?from=other.example.com' )[
					STEPS.STATIC_SITE_IMPORT_PROGRESS.slug
				].startedImport
			).toBeUndefined();
		} );

		it.each( [ { action: 'finished' }, { action: 'continue' } ] )(
			'offers static import plans for the source on $action, even without a platform',
			( dependencies ) => {
				flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
				const destination = runNavigation( {
					from: STEPS.STATIC_SITE_IMPORT_PROGRESS,
					dependencies,
					query: { from: SOURCE.from },
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.UNIFIED_PLANS,
					query: { from: SOURCE.from, platform: 'unknown' },
				} );
			}
		);

		it( 'offers plans with the preview’s share link once the move finishes', () => {
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
			const previewUrl = 'https://preview.wpcomstaging.com/?share=abc';
			const destination = submitProgress( { action: 'finished', previewUrl } );

			expect( destination ).toMatchDestination( {
				step: STEPS.UNIFIED_PLANS,
				query: { ...SOURCE, previewUrl },
			} );
		} );

		it( 'keeps the started move without leaving the step', () => {
			const destination = submitProgress( STARTED );

			expect( destination ).toMatchDestination( { step: STEPS.STATIC_SITE_IMPORT_PROGRESS } );
			expect( flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] ).toEqual( STARTED );
			expect( window.location.replace ).not.toHaveBeenCalled();
		} );

		it( 'continues a WordPress source as a migration', () => {
			const destination = submitProgress( { action: 'migrate' } );

			expect( destination ).toMatchDestination( {
				step: STEPS.SITE_MIGRATION_CHECK,
				query: { from: SOURCE.from, platform: 'wordpress' },
			} );
		} );

		it( 'offers plans for a new site when no preview can be built', () => {
			const destination = submitProgress( { action: 'preview_failed' } );

			expect( destination ).toMatchDestination( { step: STEPS.UNIFIED_PLANS, query: SOURCE } );
		} );

		it( 'opens the preview’s Overview for a move that stopped', () => {
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
			submitProgress( { action: 'stopped' } );

			expect( lastExit() ).toMatchObject( {
				path: expect.stringMatching( /\/sites\/preview\.wpcomstaging\.com$/ ),
				query: { ...SOURCE, importSessionId: 'abc123', ref: 'site-migration' },
			} );
		} );
	} );

	describe( 'reading', () => {
		it( 'sends the started session to the paid destination’s overview', () => {
			vi.mocked( useSite ).mockReturnValue( PAID_SITE );

			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'continue', importSessionId: 'abc123' },
				query: { ...SOURCE, siteId: SITE.siteId, newSite: '1' },
			} );

			expect( lastExit() ).toMatchObject( {
				path: expect.stringMatching( /\/sites\/destination\.example\.com$/ ),
				query: { ...SOURCE, importSessionId: 'abc123', launch: 'true' },
			} );
		} );

		it( 'requires an upgrade before continuing an old session for a free site', () => {
			const destination = runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'continue', importSessionId: 'abc123' },
				query: { ...SOURCE, ...SITE },
			} );

			expect( destination ).toMatchDestination( {
				step: STEPS.UNIFIED_PLANS,
				query: { importSessionId: 'abc123' },
			} );
		} );

		it( 'continues a WordPress source as a migration into the destination', () => {
			const destination = runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'migrate' },
				query: { ...SOURCE, ...SITE },
			} );

			expect( destination ).toMatchDestination( {
				step: STEPS.SITE_MIGRATION_CHECK,
				query: { from: SOURCE.from, platform: 'wordpress' },
			} );
		} );

		it.each( [
			{ action: 'unavailable', path: '/setup/site-setup/importerWix' },
			{ action: 'choose_importer', path: `/setup/site-setup/${ STEPS.IMPORT_LIST.slug }` },
		] )( 'exits to the content importers on $action', ( { action, path } ) => {
			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action },
				query: { ...SOURCE, ...SITE },
			} );

			expect( lastExit() ).toMatchObject( {
				path,
				query: { from: SOURCE.from, siteSlug: SITE.siteSlug },
			} );
		} );
	} );

	it.each( [ STEPS.UNIFIED_PLANS, STEPS.STATIC_SITE_IMPORT_READING ] )(
		'goes back from $slug to source identification',
		( step ) => {
			const destination = runFlowNavigation(
				siteMigrationFlow,
				{ from: step, query: { ...SOURCE, ...SITE } },
				'back'
			);

			expect( destination ).toMatchDestination( {
				step: STEPS.SITE_MIGRATION_IDENTIFY,
				query: { from: SOURCE.from },
			} );
		}
	);
} );
