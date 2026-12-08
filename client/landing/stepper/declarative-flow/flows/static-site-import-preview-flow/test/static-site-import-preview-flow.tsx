/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - the flow test helpers are untyped
import config from '@automattic/calypso-config';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import { useFlowState } from 'calypso/landing/stepper/declarative-flow/internals/state-manager/store';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { runFlowNavigation } from 'calypso/landing/stepper/declarative-flow/test/helpers';
import { useFlowLocale } from 'calypso/landing/stepper/hooks/use-flow-locale';
import { goToCheckout } from 'calypso/landing/stepper/utils/checkout';
import { renderHookWithProvider } from 'calypso/test-helpers/testing-library';
import staticSiteImportPreviewFlow from '../static-site-import-preview-flow';

vi.mock( 'calypso/landing/stepper/hooks/use-flow-locale' );
vi.mock( 'calypso/landing/stepper/declarative-flow/internals/state-manager/store' );
vi.mock( 'calypso/landing/stepper/utils/checkout' );

const originalLocation = window.location;

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( staticSiteImportPreviewFlow, options, 'forward' );

const SOURCE = { from: 'source.example.com', platform: 'wix' };
const IDENTIFIED = { action: 'continue', ...SOURCE, staticSiteImportable: true };

const STARTED = {
	action: 'started',
	importSessionId: 'abc123',
	previewSiteId: 456,
	previewSiteSlug: 'preview.wpcomstaging.com',
	sourceUrl: 'https://source.example.com',
};

const overviewExit = ( source ) => ( {
	path: expect.stringMatching( /\/sites\/preview\.wpcomstaging\.com$/ ),
	query: { ...source, importSessionId: 'abc123', ref: 'static-site-import-preview' },
} );

let flowState: Record< string, unknown >;

const PLAN = { cartItems: [ { product_slug: 'personal-bundle' } ] };

const parseUrl = ( url: string ) => {
	const [ path, query = '' ] = url.split( '?' );
	return { path, query: Object.fromEntries( new URLSearchParams( query ) ) };
};

const lastExit = () => {
	const url = String( ( window.location.replace as Mock ).mock.calls.at( -1 )?.[ 0 ] ?? '' );
	const [ path, query = '' ] = url.split( '?' );
	return { path, query: Object.fromEntries( new URLSearchParams( query ) ) };
};

const slugs = ( steps ) => steps.map( ( step ) => step.slug );

describe( 'Static site import preview flow', () => {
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
		window.location.search = '';
		window.location.pathname = '/setup/static-site-import-preview';
		vi.clearAllMocks();
		vi.mocked( useFlowLocale ).mockReturnValue( 'en' );
		flowState = {};
		vi.mocked( useFlowState ).mockReturnValue( {
			get: ( key ) => flowState[ key ],
			set: vi.fn( ( key, value ) => ( flowState[ key ] = value ) ),
			sessionId: 'flow-session',
		} );
	} );

	const identify = () => ( flowState[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] = IDENTIFIED );

	describe( 'initialize', () => {
		it( 'asks for the source after login', () => {
			const steps = staticSiteImportPreviewFlow.initialize();

			expect( slugs( steps ) ).toEqual( [
				STEPS.SITE_MIGRATION_IDENTIFY.slug,
				STEPS.STATIC_SITE_IMPORT_PROGRESS.slug,
				STEPS.UNIFIED_PLANS.slug,
				STEPS.ERROR.slug,
			] );
			expect( steps.every( ( step ) => step.requiresLoggedInUser ) ).toBe( true );
		} );

		it( 'starts at the progress step for a source on the URL', () => {
			window.location.search = '?from=source.example.com';

			expect( slugs( staticSiteImportPreviewFlow.initialize() )[ 0 ] ).toBe(
				STEPS.STATIC_SITE_IMPORT_PROGRESS.slug
			);
		} );
	} );

	describe( 'progress step props', () => {
		const renderProgressProps = ( url: string ) =>
			renderHookWithProvider( () => staticSiteImportPreviewFlow.useStepsProps(), {
				wrapper: ( { children } ) => (
					<MemoryRouter initialEntries={ [ url ] }>{ children }</MemoryRouter>
				),
			} ).result.current[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ];

		it( 'moves the identified source', () => {
			identify();

			expect( renderProgressProps( '/progress' ) ).toEqual( { from: SOURCE.from } );
		} );

		it( 'moves the source on the URL', () => {
			expect( renderProgressProps( '/progress?from=url.example.com' ) ).toEqual( {
				from: 'url.example.com',
			} );
		} );

		it( 'picks up the move it started for the same source, on going back', () => {
			identify();
			const started = { ...STARTED, sourceUrl: 'https://source.example.com/' };
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = started;

			expect( renderProgressProps( '/progress' ) ).toEqual( {
				from: SOURCE.from,
				startedImport: started,
			} );
		} );

		it( 'offers the dashboard once plans were skipped', () => {
			identify();

			expect( renderProgressProps( '/progress?skippedPlans=1' ).hasSkippedPlans ).toBe( true );
			expect( renderProgressProps( '/progress' ).hasSkippedPlans ).toBeUndefined();
		} );

		it( 'starts a new move for another source', () => {
			identify();
			flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = {
				...STARTED,
				sourceUrl: 'https://other.example.com',
			};

			expect( renderProgressProps( '/progress' ).startedImport ).toBeUndefined();
		} );
	} );

	describe( 'side effect', () => {
		const renderSideEffect = ( url: string ) =>
			renderHookWithProvider( () => staticSiteImportPreviewFlow.useSideEffect(), {
				wrapper: ( { children } ) => (
					<MemoryRouter initialEntries={ [ url ] }>{ children }</MemoryRouter>
				),
			} );

		it( 'stores the source on the URL in the flow state', () => {
			renderSideEffect( '/identify?from=url.example.com&platform=squarespace' );

			expect( flowState[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] ).toEqual( {
				action: 'continue',
				from: 'url.example.com',
				platform: 'squarespace',
			} );
		} );

		it( 'stores nothing without a source on the URL', () => {
			renderSideEffect( '/identify' );

			expect( flowState ).toEqual( {} );
		} );
	} );

	describe( 'identify step', () => {
		it( 'reads an importable source', () => {
			const destination = runNavigation( {
				from: STEPS.SITE_MIGRATION_IDENTIFY,
				dependencies: IDENTIFIED,
			} );

			expect( destination ).toMatchDestination( { step: STEPS.STATIC_SITE_IMPORT_PROGRESS } );
			expect( destination.query.toString() ).toBe( '' );
			expect( flowState[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] ).toEqual( IDENTIFIED );
		} );

		it( 'continues a WordPress source as a migration', () => {
			runNavigation( {
				from: STEPS.SITE_MIGRATION_IDENTIFY,
				dependencies: {
					action: 'continue',
					from: 'wp.example.com',
					platform: 'wordpress',
					host: 'pressable',
				},
			} );

			expect( lastExit() ).toEqual( {
				path: '/setup/site-migration/site-migration-check',
				query: {
					from: 'wp.example.com',
					platform: 'wordpress',
					host: 'pressable',
					ref: 'static-site-import-preview',
				},
			} );
		} );

		it.each( [
			[ 'a source the import cannot take', { action: 'continue', ...SOURCE } ],
			[ 'a skipped identification', { action: 'skip_platform_identification', from: SOURCE.from } ],
		] )( 'hands %s to the migration flow', ( _name, dependencies ) => {
			runNavigation( { from: STEPS.SITE_MIGRATION_IDENTIFY, dependencies } );

			expect( lastExit() ).toEqual( {
				path: '/setup/site-migration/site-migration-identify',
				query: { from: SOURCE.from, ref: 'static-site-import-preview' },
			} );
		} );
	} );

	it( 'shows the new design on the identify step', () => {
		const props = renderHookWithProvider( () => staticSiteImportPreviewFlow.useStepsProps(), {
			wrapper: ( { children } ) => (
				<MemoryRouter initialEntries={ [ '/site-migration-identify' ] }>{ children }</MemoryRouter>
			),
		} ).result.current;

		expect( props[ STEPS.SITE_MIGRATION_IDENTIFY.slug ] ).toEqual( { renderV2: true } );
	} );

	it( 'offers Skip on plans', () => {
		const props = renderHookWithProvider( () => staticSiteImportPreviewFlow.useStepsProps(), {
			wrapper: ( { children } ) => (
				<MemoryRouter initialEntries={ [ '/plans' ] }>{ children }</MemoryRouter>
			),
		} ).result.current;

		expect( props[ STEPS.UNIFIED_PLANS.slug ].skippable ).toBe( true );
	} );

	describe( 'progress step', () => {
		const submitProgress = ( dependencies ) =>
			runNavigation( { from: STEPS.STATIC_SITE_IMPORT_PROGRESS, dependencies } );

		it( 'keeps the started move without leaving the step', () => {
			identify();
			const destination = submitProgress( STARTED );

			expect( destination ).toMatchDestination( { step: STEPS.STATIC_SITE_IMPORT_PROGRESS } );
			expect( flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] ).toEqual( STARTED );
			expect( window.location.replace ).not.toHaveBeenCalled();
		} );

		it( 'continues a WordPress source as a migration', () => {
			identify();
			submitProgress( { action: 'migrate' } );

			expect( lastExit() ).toEqual( {
				path: '/setup/site-migration/site-migration-check',
				query: { from: SOURCE.from, platform: 'wordpress', ref: 'static-site-import-preview' },
			} );
		} );

		it( 'offers plans when no preview can be built', () => {
			identify();
			submitProgress( { action: 'preview_failed' } );

			expect( lastExit() ).toEqual( {
				path: '/setup/static-site-import/plans',
				query: { ...SOURCE, ref: 'static-site-import-preview' },
			} );
		} );

		it( 'shows the error step when the import is unavailable', () => {
			const destination = submitProgress( { action: 'unavailable' } );

			expect( destination ).toMatchDestination( { step: STEPS.ERROR } );
			expect( window.location.replace ).not.toHaveBeenCalled();
		} );

		describe( 'once the move started', () => {
			beforeEach( () => {
				flowState[ STEPS.STATIC_SITE_IMPORT_PROGRESS.slug ] = STARTED;
			} );

			it( 'offers plans once the move finishes', () => {
				const destination = submitProgress( { action: 'finished' } );

				expect( destination ).toMatchDestination( {
					step: STEPS.UNIFIED_PLANS,
					query: { moveFinished: '1' },
				} );
				expect( window.location.replace ).not.toHaveBeenCalled();
			} );

			it( 'offers plans while the move runs', () => {
				const destination = submitProgress( { action: 'continue' } );

				expect( destination ).toMatchDestination( { step: STEPS.UNIFIED_PLANS } );
				expect( window.location.replace ).not.toHaveBeenCalled();
			} );

			it( 'checks out the plan for the preview, then opens its Overview', () => {
				identify();
				runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN } );

				const { destination, cancelDestination, ...options } =
					vi.mocked( goToCheckout ).mock.calls[ 0 ][ 0 ];
				expect( options ).toEqual( {
					flowName: 'static-site-import-preview',
					stepName: STEPS.UNIFIED_PLANS.slug,
					siteSlug: 'preview.wpcomstaging.com',
					plan: 'personal-bundle',
				} );
				const { query, ...overview } = overviewExit( SOURCE );
				expect( parseUrl( destination ) ).toEqual( {
					...overview,
					query: { ...SOURCE, importSessionId: 'abc123' },
				} );
				expect( query.ref ).toBe( 'static-site-import-preview' );
				expect( cancelDestination ).toBe(
					'/setup/static-site-import-preview/plans?sessionId=flow-session'
				);
			} );

			it( 'offers plans with the preview’s share link once the move finishes', () => {
				const destination = submitProgress( {
					action: 'finished',
					previewUrl: 'https://preview.wpcomstaging.com/?share=abc',
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.UNIFIED_PLANS,
					query: { previewUrl: 'https://preview.wpcomstaging.com/?share=abc' },
				} );
			} );

			it( 'opens the preview’s homepage through its share link when plans are skipped', () => {
				identify();
				runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					dependencies: { action: 'skip_plan' },
					query: { previewUrl: 'https://preview.wpcomstaging.com/?share=abc' },
				} );

				expect( window.location.replace ).toHaveBeenLastCalledWith(
					'https://preview.wpcomstaging.com/?share=abc'
				);
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it( 'opens the preview’s Overview when plans are skipped after the move finished without a share link', () => {
				identify();
				runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					dependencies: { action: 'skip_plan' },
					query: { moveFinished: '1' },
				} );

				expect( lastExit() ).toEqual( overviewExit( SOURCE ) );
			} );

			it( 'goes back to the move when plans are skipped while it runs', () => {
				const destination = runNavigation( {
					from: STEPS.UNIFIED_PLANS,
					dependencies: { action: 'skip_plan' },
				} );

				expect( destination ).toMatchDestination( {
					step: STEPS.STATIC_SITE_IMPORT_PROGRESS,
					query: { skippedPlans: '1' },
				} );
				expect( window.location.replace ).not.toHaveBeenCalled();
				expect( goToCheckout ).not.toHaveBeenCalled();
			} );

			it( 'opens the preview’s Overview from the move', () => {
				identify();
				submitProgress( { action: 'dashboard' } );

				expect( lastExit() ).toEqual( overviewExit( SOURCE ) );
			} );

			it( 'opens the preview’s homepage once the move finishes, if plans were skipped', () => {
				runNavigation( {
					from: STEPS.STATIC_SITE_IMPORT_PROGRESS,
					dependencies: {
						action: 'finished',
						previewUrl: 'https://preview.wpcomstaging.com/?share=abc',
					},
					query: { skippedPlans: '1' },
				} );

				expect( window.location.replace ).toHaveBeenLastCalledWith(
					'https://preview.wpcomstaging.com/?share=abc'
				);
			} );

			it( 'opens the preview’s Overview once the move finishes without a share link, if plans were skipped', () => {
				identify();
				runNavigation( {
					from: STEPS.STATIC_SITE_IMPORT_PROGRESS,
					dependencies: { action: 'finished' },
					query: { skippedPlans: '1' },
				} );

				expect( lastExit() ).toEqual( overviewExit( SOURCE ) );
			} );

			it( 'opens the preview’s Overview for a move that stopped', () => {
				identify();
				submitProgress( { action: 'stopped' } );

				expect( lastExit() ).toEqual( overviewExit( SOURCE ) );
			} );
		} );

		it( 'shows the error step without a started move', () => {
			const destination = submitProgress( { action: 'stopped' } );

			expect( destination ).toMatchDestination( { step: STEPS.ERROR } );
		} );

		it( 'shows the error step for a plan without a started move', () => {
			const destination = runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN } );

			expect( destination ).toMatchDestination( { step: STEPS.ERROR } );
			expect( goToCheckout ).not.toHaveBeenCalled();
		} );
	} );
} );
