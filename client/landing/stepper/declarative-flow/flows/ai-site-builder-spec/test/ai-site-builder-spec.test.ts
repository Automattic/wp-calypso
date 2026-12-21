/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import { browserLocation } from '@automattic/calypso-url';
import { renderHook } from '@testing-library/react';
import { vi } from 'vitest';
import { STEPPER_TRACKS_EVENT_SIGNUP_START } from '../../../../constants';
import { EXAMPLE_RUN_REFUSED_PARAMS } from '../../../../utils/example-run-entry';
import { STEPS } from '../../../internals/steps';
import { ProcessingResult } from '../../../internals/steps-repository/processing-step/constants';
import aiSiteBuilderSpec from '../ai-site-builder-spec';

vi.mock( '@automattic/calypso-config', () => ( {
	__esModule: true,
	default: { isEnabled: vi.fn( () => true ) },
} ) );

vi.mock( '@automattic/onboarding', () => ( {
	AI_SITE_BUILDER_SPEC_FLOW: 'ai-site-builder-spec',
	ONBOARDING_FLOW: 'onboarding',
} ) );

vi.mock( 'calypso/landing/stepper/hooks/use-query', () => ( {
	useQuery: vi.fn(),
} ) );
vi.mock( 'calypso/state', () => ( { useSelector: vi.fn() } ) );
vi.mock( 'calypso/state/current-user/selectors', () => ( {
	getCurrentUser: vi.fn(),
} ) );

describe( 'ai-site-builder-spec flow', () => {
	afterEach( () => {
		window.history.replaceState( null, '', '/' );
	} );

	it( 'keeps the production Site Spec flow unchanged without build_wow', () => {
		window.history.replaceState( {}, '', '/setup/ai-site-builder-spec/site-spec' );

		expect( aiSiteBuilderSpec.initialize() ).toEqual( [ STEPS.SITE_SPEC ] );
	} );

	it( 'adds site generation and an error step, behind login, for the explicit build_wow flow', () => {
		window.history.replaceState( {}, '', '/setup/ai-site-builder-spec/site-spec?build_wow=1' );

		expect( aiSiteBuilderSpec.initialize() ).toEqual(
			[ STEPS.SITE_SPEC, STEPS.SITE_GENERATION, STEPS.ERROR ].map( ( step ) => ( {
				...step,
				requiresLoggedInUser: true,
			} ) )
		);
	} );

	it( 'follows a build for a visitor without an account without asking them to sign in', () => {
		window.history.replaceState(
			{},
			'',
			'/setup/ai-site-builder-spec/site-generation?build_wow=1&siteId=42&anonymous=1'
		);

		expect( aiSiteBuilderSpec.initialize() ).toEqual( [ STEPS.SITE_GENERATION, STEPS.ERROR ] );
	} );

	it( 'gives a blueprint-archive run somewhere to wait', () => {
		window.history.replaceState(
			{},
			'',
			'/setup/ai-site-builder-spec/site-spec?blueprint_archive_import=1&blueprint_slug=961&wow_funnel=blueprint'
		);

		expect( aiSiteBuilderSpec.initialize() ).toEqual( [
			STEPS.SITE_SPEC,
			STEPS.PROCESSING,
			STEPS.ERROR,
		] );
	} );

	describe( 'navigation', () => {
		const navigate = vi.fn();
		const submitFrom = ( slug: string, providedDependencies: Record< string, unknown > = {} ) =>
			aiSiteBuilderSpec
				.useStepNavigation( slug as never, navigate )
				.submit( { slug, providedDependencies } as never );

		beforeEach( () => {
			vi.clearAllMocks();
		} );

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		it( 'sends a confirmed spec straight to the waiting screen', () => {
			submitFrom( 'site-spec' );

			// Replacing rather than pushing keeps Back off the spec the customer just confirmed.
			expect( navigate ).toHaveBeenCalledWith( 'processing', undefined, true );
		} );

		it( 'shows the error step when the build-wow request fails on the spec page', () => {
			submitFrom( 'site-spec', { buildWowError: 'build_wow_request_failed' } );

			expect( navigate ).toHaveBeenCalledWith( 'error', undefined, true );
		} );

		it( 'hands off to the built site once the wait resolves', () => {
			const assign = vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );

			submitFrom( 'processing', {
				processingResult: ProcessingResult.SUCCESS,
				redirectTo: 'https://example.wordpress.com/wp-admin/site-editor.php',
			} );

			expect( assign ).toHaveBeenCalledWith(
				'https://example.wordpress.com/wp-admin/site-editor.php'
			);
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it( 'shows the error step when the wait fails', () => {
			submitFrom( 'processing', { processingResult: ProcessingResult.FAILURE } );

			expect( navigate ).toHaveBeenCalledWith(
				'error',
				{ errorReason: 'processing_failed' },
				true
			);
		} );

		it.each( [
			[ ProcessingResult.SUCCESS, 'processing_no_redirect' ],
			[ ProcessingResult.NO_ACTION, 'processing_no_action' ],
		] )(
			'names the cause when the wait ends with %s and no built site',
			( processingResult, errorReason ) => {
				submitFrom( 'processing', { processingResult } );

				expect( navigate ).toHaveBeenCalledWith( 'error', { errorReason }, true );
			}
		);
	} );

	describe( 'example runs', () => {
		const setSearch = ( search: string ) =>
			window.history.replaceState( {}, '', `/setup/ai-site-builder-spec/site-spec${ search }` );

		afterEach( () => {
			vi.restoreAllMocks();
			vi.mocked( config.isEnabled ).mockImplementation( () => true );
		} );

		it( 'refuses an example entry combined with another mode', () => {
			const replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
			setSearch( '?starter=talks-test&spec_id=spec_123' );

			const specSteps = aiSiteBuilderSpec.initialize();
			expect( replace ).not.toHaveBeenCalled();
			expect( specSteps ).toEqual( [ STEPS.SITE_SPEC ] );
			expect( specSteps.some( ( step ) => 'requiresLoggedInUser' in step ) ).toBe( false );

			for ( const param of EXAMPLE_RUN_REFUSED_PARAMS ) {
				for ( const entry of [ 'starter=talks-test', 'example_run=run_1' ] ) {
					for ( const value of [ '', '0', '1', 'custom-theme' ] ) {
						setSearch( `?${ entry }&${ param }=${ value }` );
						const steps = aiSiteBuilderSpec.initialize();
						expect( steps ).toEqual( [ STEPS.SITE_SPEC ] );
						expect( steps.some( ( step ) => 'requiresLoggedInUser' in step ) ).toBe( false );
					}
				}
			}

			for ( const entry of [ 'starter=talks-test', 'example_run=run_1' ] ) {
				setSearch( `?${ entry }&source=ciab-woo` );
				const steps = aiSiteBuilderSpec.initialize();
				expect( steps ).toEqual( [ STEPS.SITE_SPEC ] );
				expect( steps.some( ( step ) => 'requiresLoggedInUser' in step ) ).toBe( false );
			}

			expect( replace ).not.toHaveBeenCalled();
		} );

		it( 'refuses a repeated site ID before the login hop', () => {
			window.history.replaceState(
				{},
				'',
				'/setup/ai-site-builder-spec/site-spec?starter=talks-test&site_id=1&site_id=2'
			);

			const steps = aiSiteBuilderSpec.initialize();

			expect( steps ).toEqual( [ STEPS.SITE_SPEC ] );
			expect( steps.every( ( step ) => ! ( 'requiresLoggedInUser' in step ) ) ).toBe( true );
		} );

		it( 'puts a valid example entry behind login with only the spec and error steps', () => {
			for ( const search of [
				'?starter=talks-test',
				'?starter=talks-test&site_id=123',
				'?example_run=run_abc_1',
			] ) {
				setSearch( search );

				expect( aiSiteBuilderSpec.initialize() ).toEqual( [
					{ ...STEPS.SITE_SPEC, requiresLoggedInUser: true },
					{ ...STEPS.ERROR, requiresLoggedInUser: true },
				] );
			}
		} );

		describe( 'signup start', () => {
			const signupStartProps = () =>
				renderHook( () => aiSiteBuilderSpec.useTracksEventProps!() ).result.current
					.eventsProperties[ STEPPER_TRACKS_EVENT_SIGNUP_START ];

			it( 'records the starter a visitor comes from', () => {
				setSearch( '?ref=starters-build&starter=talks-test' );

				expect( signupStartProps() ).toEqual( { starter: 'talks-test' } );
			} );

			it( 'records no starter without a valid one', () => {
				for ( const search of [
					'',
					'?ref=starters',
					'?starter=Not_Valid',
					'?starter=talks-test&spec_id=spec_123',
					'?example_run=run_abc_1',
				] ) {
					setSearch( search );

					expect( signupStartProps() ).toEqual( {} );
				}
			} );

			it( 'records no starter while the flag is off', () => {
				vi.mocked( config.isEnabled ).mockImplementation( ( flag ) => flag === 'site-spec' );
				setSearch( '?starter=talks-test' );

				expect( signupStartProps() ).toEqual( {} );
			} );

			it( 'keeps the same properties once the starter leaves the URL', () => {
				setSearch( '?starter=talks-test' );
				const { result, rerender } = renderHook( () => aiSiteBuilderSpec.useTracksEventProps!() );
				const first = result.current;

				setSearch( '?example_run=run_abc_1' );
				rerender();

				expect( result.current ).toBe( first );
			} );
		} );

		it( 'lets a visitor who filled in a starter form build without signing in', () => {
			window.sessionStorage.setItem(
				'wpcom_site_spec_starter_handoff',
				JSON.stringify( { starter: 'talks-test', answers: [], prompt: '' } )
			);
			try {
				setSearch( '?starter=talks-test' );
				expect( aiSiteBuilderSpec.initialize() ).toEqual( [ STEPS.SITE_SPEC, STEPS.ERROR ] );

				setSearch( '?starter=talks-test&signup=1' );
				expect( aiSiteBuilderSpec.initialize() ).toEqual( [
					{ ...STEPS.SITE_SPEC, requiresLoggedInUser: true },
					{ ...STEPS.ERROR, requiresLoggedInUser: true },
				] );
			} finally {
				window.sessionStorage.clear();
			}
		} );

		it( 'ignores example parameters while the flag is off', () => {
			vi.mocked( config.isEnabled ).mockImplementation( ( flag ) => flag === 'site-spec' );

			const replace = vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
			const runWithSearch = ( search: string ) => {
				replace.mockClear();
				setSearch( search );
				const steps = aiSiteBuilderSpec.initialize();
				return { steps, replaced: replace.mock.calls.length > 0 };
			};

			const cases: Array< [ string, string ] > = [
				[ '', '?starter=talks-test' ],
				[ '', '?example_run=run_1' ],
				[ '?spec_id=abc', '?spec_id=abc&starter=talks-test' ],
				[ '?spec_id=abc', '?spec_id=abc&example_run=run_1' ],
				[ '?build_wow=1', '?build_wow=1&starter=talks-test' ],
				[ '?build_wow=1', '?build_wow=1&example_run=run_1' ],
				[
					'?blueprint_archive_import=1&blueprint_slug=961',
					'?blueprint_archive_import=1&blueprint_slug=961&starter=talks-test',
				],
				[
					'?blueprint_archive_import=1&blueprint_slug=961',
					'?blueprint_archive_import=1&blueprint_slug=961&example_run=run_1',
				],
			];

			for ( const [ baseline, withExample ] of cases ) {
				expect( runWithSearch( withExample ) ).toEqual( runWithSearch( baseline ) );
			}
		} );
	} );
} );
