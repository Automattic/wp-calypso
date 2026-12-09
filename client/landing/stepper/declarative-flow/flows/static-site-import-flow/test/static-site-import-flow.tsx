/**
 * @vitest-environment jsdom
 */
// @ts-nocheck - the flow test helpers are untyped
import config from '@automattic/calypso-config';
import { isCurrentUserLoggedIn } from '@automattic/data-stores/src/user/selectors';
import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { type Mock, vi } from 'vitest';
import StepRoute from 'calypso/landing/stepper/declarative-flow/internals/components/step-route';
import { STEPS } from 'calypso/landing/stepper/declarative-flow/internals/steps';
import { AssertConditionState } from 'calypso/landing/stepper/declarative-flow/internals/types';
import {
	getFlowLocation,
	renderFlow,
	runFlowNavigation,
} from 'calypso/landing/stepper/declarative-flow/test/helpers';
import { useFlowLocale } from 'calypso/landing/stepper/hooks/use-flow-locale';
import { useIsSiteAdmin } from 'calypso/landing/stepper/hooks/use-is-site-admin';
import { useSite } from 'calypso/landing/stepper/hooks/use-site';
import { goToCheckout, goToUnifiedCheckout } from 'calypso/landing/stepper/utils/checkout';
import { clearSignupDestinationCookie } from 'calypso/signup/storageUtils';
import { isUserLoggedIn } from 'calypso/state/current-user/selectors';
import { renderHookWithProvider, renderWithProvider } from 'calypso/test-helpers/testing-library';
import { markImportConfirmed } from '../helpers';
import staticSiteImportFlow from '../static-site-import-flow';
const originalLocation = window.location;

vi.mock( 'calypso/landing/stepper/utils/checkout' );
vi.mock( '@automattic/data-stores/src/user/selectors' );
vi.mock( 'calypso/state/current-user/selectors' );
vi.mock( 'calypso/landing/stepper/hooks/use-site' );
vi.mock( 'calypso/landing/stepper/hooks/use-flow-locale' );
vi.mock( 'calypso/landing/stepper/hooks/use-is-site-admin' );

const runNavigation = ( options: Parameters< typeof runFlowNavigation >[ 1 ] ) =>
	runFlowNavigation( staticSiteImportFlow, options, 'forward' );

const SOURCE = { from: 'source.example.com', platform: 'unknown' };
const SITE = { siteId: 42, siteSlug: 'destination.example.com' };
const PAID_SITE = { ID: SITE.siteId, URL: `https://${ SITE.siteSlug }`, plan: { is_free: false } };
const PLAN = { cartItems: [ { product_slug: 'business-bundle' } ] };
const readingPath = '/setup/static-site-import/static-site-import-reading';
const identifyPath = '/setup/site-migration/site-migration-identify';
const plansPath = '/setup/static-site-import/plans';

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

const renderPlansNavigation = ( url: string ) => {
	const navigate = vi.fn();
	renderHookWithProvider(
		() => staticSiteImportFlow.useStepNavigation( STEPS.UNIFIED_PLANS.slug, navigate ),
		{
			wrapper: ( { children } ) => (
				<MemoryRouter initialEntries={ [ url ] }>{ children }</MemoryRouter>
			),
		}
	);
	return navigate;
};

describe( 'Static site import flow', () => {
	beforeAll( () => {
		Object.defineProperty( window, 'location', {
			value: { ...originalLocation, assign: vi.fn(), replace: vi.fn() },
		} );
	} );

	afterAll( () => {
		Object.defineProperty( window, 'location', { value: originalLocation } );
	} );

	beforeEach( () => {
		window.sessionStorage.clear();
		clearSignupDestinationCookie();
		config.enable( 'migration/non-wordpress-source' );
		window.location.pathname = plansPath;
		window.location.search = '';
		vi.clearAllMocks();
		vi.mocked( isCurrentUserLoggedIn ).mockReturnValue( true );
		vi.mocked( isUserLoggedIn ).mockReturnValue( true );
		vi.mocked( useSite ).mockReturnValue( undefined );
		vi.mocked( useFlowLocale ).mockReturnValue( 'en' );
		vi.mocked( useIsSiteAdmin ).mockReturnValue( { isAdmin: true, isFetching: false } );
	} );

	describe( 'initialize', () => {
		it( 'sends unsupported sources to the migration flow to be identified', () => {
			window.location.search = '?from=example.com&platform=wordpress&siteId=42';

			expect( staticSiteImportFlow.initialize() ).toBe( false );
			expect( window.location.replace ).toHaveBeenCalledWith(
				`${ identifyPath }?from=example.com&platform=wordpress&siteId=42`
			);
		} );

		it.each( [ 'https://wordpress.com/log-in/', 'https://wordpress.com/home/example.com/' ] )(
			'sends a WordPress.com page (%s) to the migration flow instead of offering a plan',
			( from ) => {
				window.location.search = `?from=${ encodeURIComponent( from ) }&platform=unknown`;

				expect( staticSiteImportFlow.initialize() ).toBe( false );
				expect( window.location.replace ).toHaveBeenCalledWith(
					`${ identifyPath }?from=${ encodeURIComponent( from ) }&platform=unknown`
				);
			}
		);

		it( 'sends every source there when the flag is off', () => {
			config.disable( 'migration/non-wordpress-source' );
			window.location.search = '?from=example.com&platform=unknown';

			expect( staticSiteImportFlow.initialize() ).toBe( false );
			expect( window.location.replace ).toHaveBeenCalledWith(
				`${ identifyPath }?from=example.com&platform=unknown`
			);
		} );

		it.each( [
			[ readingPath, plansPath ],
			[ `${ readingPath }/es`, `${ plansPath }/es` ],
		] )(
			'sends reading links without a destination to plans before authentication (%s)',
			( path, expectedPlansPath ) => {
				window.location.pathname = path;
				window.location.search = '?from=example.com&platform=unknown';

				expect( staticSiteImportFlow.initialize() ).toBe( false );
				expect( window.location.replace ).toHaveBeenCalledWith(
					`${ expectedPlansPath }?from=example.com&platform=unknown`
				);
			}
		);

		it.each( [ plansPath, readingPath ] )(
			'opens an existing destination’s import without redirecting (%s)',
			( path ) => {
				// The reading step asks for the confirmation, so a reload of plans stays on plans.
				window.location.pathname = path;
				window.location.search = '?from=example.com&platform=wix&siteId=42&importSessionId=abc';

				expect( staticSiteImportFlow.initialize() ).not.toBe( false );
				expect( window.location.replace ).not.toHaveBeenCalled();
			}
		);

		it( 'reads the site onto a preview, after login, for a customer who left checkout', () => {
			window.location.pathname = readingPath;
			window.location.search = '?from=example.com&platform=unknown&checkoutExit=1';

			const steps = staticSiteImportFlow.initialize();

			expect( window.location.replace ).not.toHaveBeenCalled();
			expect(
				steps.find( ( step ) => step.slug === STEPS.STATIC_SITE_IMPORT_READING.slug )
			).toMatchObject( { requiresLoggedInUser: true } );
		} );
	} );

	describe( 'authentication', () => {
		beforeEach( () => {
			vi.mocked( isUserLoggedIn ).mockReturnValue( false );
			window.location.search = `?${ new URLSearchParams( SOURCE ) }`;
		} );

		const renderStep = ( slug: string ) => {
			const steps = staticSiteImportFlow.initialize();
			const step = steps && steps.find( ( step ) => step.slug === slug );
			const navigate = vi.fn();
			renderWithProvider(
				<MemoryRouter initialEntries={ [ `/static-site-import/${ slug }` ] }>
					<StepRoute
						step={ step }
						flow={ staticSiteImportFlow }
						renderStep={ () => <div>Import step</div> }
						navigate={ navigate }
					/>
				</MemoryRouter>
			);
			return navigate;
		};

		it( 'lets signed-out visitors choose a plan for a new site', () => {
			const navigate = renderStep( STEPS.UNIFIED_PLANS.slug );

			expect( screen.getByText( 'Import step' ) ).toBeVisible();
			expect( navigate ).not.toHaveBeenCalled();
		} );

		it.each( [ STEPS.UNIFIED_PLANS, STEPS.STATIC_SITE_IMPORT_READING ] )(
			'requires authentication for $slug with an existing destination',
			( step ) => {
				window.location.search += '&siteId=42';
				markImportConfirmed( { from: SOURCE.from, siteId: 42 } );
				const navigate = renderStep( step.slug );

				expect( screen.queryByText( 'Import step' ) ).not.toBeInTheDocument();
				expect( navigate ).toHaveBeenCalledWith(
					'user',
					expect.objectContaining( { nextStep: step.slug } ),
					true
				);
			}
		);
	} );

	describe( 'destination checks', () => {
		it( 'sends users who cannot manage the destination site to the start page', () => {
			vi.mocked( useIsSiteAdmin ).mockReturnValue( { isAdmin: false, isFetching: false } );

			renderFlow( staticSiteImportFlow ).runUseAssertionCondition( {
				currentStep: STEPS.STATIC_SITE_IMPORT_READING.slug,
				currentURL: `${ readingPath }?siteId=42`,
			} );

			expect( window.location.assign ).toHaveBeenCalledWith( '/start' );
		} );

		it.each( [
			[ `${ plansPath }?${ new URLSearchParams( SOURCE ) }`, AssertConditionState.SUCCESS ],
			[ `${ readingPath }?siteId=42`, AssertConditionState.CHECKING ],
		] )( 'waits for the destination site only when the URL names one (%s)', ( url, state ) => {
			vi.mocked( useIsSiteAdmin ).mockReturnValue( { isAdmin: null, isFetching: true } );

			const result = renderFlow( staticSiteImportFlow ).runUseAssertionCondition( {
				currentStep: STEPS.UNIFIED_PLANS.slug,
				currentURL: url,
			} );

			expect( result.state ).toBe( state );
			expect( window.location.assign ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'choosing a plan', () => {
		it.each( [
			{ locale: 'en', suffix: '' },
			{ locale: 'es', suffix: '/es' },
		] )(
			'uses unified checkout for a new destination, returning to reading paid or not ($locale)',
			( { locale, suffix } ) => {
				vi.mocked( useFlowLocale ).mockReturnValue( locale );
				vi.mocked( isUserLoggedIn ).mockReturnValue( false );
				// A previous signup must not turn this into an upgrade of another site.
				vi.mocked( useSite ).mockReturnValue( PAID_SITE );
				const query = { ...SOURCE, coupon: 'TEST' };
				runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query } );

				expect( goToCheckout ).not.toHaveBeenCalled();
				const { destination, cancelDestination, ...options } =
					vi.mocked( goToUnifiedCheckout ).mock.calls[ 0 ][ 0 ];
				expect( options ).toEqual( {
					flowName: 'static-site-import',
					plan: 'business-bundle',
					userIsLoggedIn: false,
					siteIntent: 'site-migration',
				} );
				expect( destination ).toContain( '&siteId=:siteId' );
				expect( parseUrl( destination ) ).toEqual( {
					path: `${ readingPath }${ suffix }`,
					query: { ...query, newSite: '1', siteId: ':siteId' },
				} );
				expect( parseUrl( cancelDestination ) ).toEqual( {
					path: `${ readingPath }${ suffix }`,
					query: { ...query, checkoutExit: '1' },
				} );
			}
		);

		it( 'uses site checkout for an existing free destination', () => {
			const query = { ...SOURCE, ...SITE };
			runNavigation( { from: STEPS.UNIFIED_PLANS, dependencies: PLAN, query } );

			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
			const { destination, cancelDestination, siteSlug, plan } =
				vi.mocked( goToCheckout ).mock.calls[ 0 ][ 0 ];
			expect( siteSlug ).toBe( SITE.siteSlug );
			expect( plan ).toBe( 'business-bundle' );
			expect( parseUrl( destination ) ).toEqual( {
				path: readingPath,
				query: { ...query, siteId: '42' },
			} );
			expect( parseUrl( cancelDestination ) ).toEqual( {
				path: plansPath,
				query: { ...query, siteId: '42' },
			} );
		} );

		it( 'skips plans and checkout for an existing paid destination', () => {
			vi.mocked( useSite ).mockReturnValue( PAID_SITE );

			const navigate = renderPlansNavigation( `${ plansPath }?siteId=42` );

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
			expect( getFlowLocation().state ).toEqual( { errorReason: 'no_plan_selected' } );
			expect( goToUnifiedCheckout ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'reading', () => {
		it( 'sends the started session to the paid destination’s overview', () => {
			vi.mocked( useSite ).mockReturnValue( PAID_SITE );

			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'continue', importSessionId: 'abc123' },
				query: { ...SOURCE, siteId: SITE.siteId },
			} );

			expect( lastExit() ).toMatchObject( {
				path: expect.stringMatching( /\/sites\/destination\.example\.com$/ ),
				query: { ...SOURCE, importSessionId: 'abc123', ref: 'static-site-import' },
			} );
			expect( lastExit().query ).not.toHaveProperty( 'launch' );
		} );

		it( 'asks to launch a site this move’s checkout created', () => {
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

		it( 'sends a customer who left checkout to their preview site’s overview', () => {
			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: {
					action: 'continue',
					importSessionId: 'abc123',
					previewSiteSlug: 'preview.wpcomstaging.com',
				},
				query: { ...SOURCE, checkoutExit: '1' },
			} );

			expect( lastExit() ).toMatchObject( {
				path: expect.stringMatching( /\/sites\/preview\.wpcomstaging\.com$/ ),
				query: { ...SOURCE, importSessionId: 'abc123', ref: 'static-site-import' },
			} );
		} );

		it( 'returns a customer who left checkout to plans when no preview can be built', () => {
			const destination = runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'preview_failed' },
				query: { ...SOURCE, checkoutExit: '1' },
			} );

			expect( destination ).toMatchDestination( { step: STEPS.UNIFIED_PLANS } );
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

		it( 'sends an import this tab hasn’t confirmed to the migration flow’s confirmation', () => {
			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'confirm' },
				query: { ...SOURCE, ...SITE, importSessionId: 'abc123' },
			} );

			expect( lastExit() ).toEqual( {
				path: '/setup/site-migration/site-migration-check',
				query: {
					...SOURCE,
					siteId: String( SITE.siteId ),
					siteSlug: SITE.siteSlug,
					importSessionId: 'abc123',
					ref: 'static-site-import',
				},
			} );
		} );

		it( 'continues a WordPress source as a migration into the destination', () => {
			runNavigation( {
				from: STEPS.STATIC_SITE_IMPORT_READING,
				dependencies: { action: 'migrate' },
				query: { ...SOURCE, ...SITE },
			} );

			expect( lastExit() ).toEqual( {
				path: '/setup/site-migration/site-migration-check',
				query: {
					from: SOURCE.from,
					platform: 'wordpress',
					siteId: String( SITE.siteId ),
					siteSlug: SITE.siteSlug,
					ref: 'static-site-import',
				},
			} );
		} );

		it.each( [ { action: 'unavailable', path: '/setup/site-setup/importerWix' } ] )(
			'exits to the content importers on $action',
			( { action, path } ) => {
				runNavigation( {
					from: STEPS.STATIC_SITE_IMPORT_READING,
					dependencies: { action },
					query: { ...SOURCE, platform: 'wix', ...SITE },
				} );

				expect( lastExit() ).toMatchObject( {
					path,
					query: { from: SOURCE.from, siteSlug: SITE.siteSlug },
				} );
			}
		);
	} );

	it.each( [
		{ step: STEPS.UNIFIED_PLANS, locale: 'en', query: { ...SOURCE, ...SITE } },
		{ step: STEPS.STATIC_SITE_IMPORT_READING, locale: 'es', query: SOURCE },
	] )(
		'goes back from $step.slug to source identification with the destination retained ($locale)',
		( { step, locale, query } ) => {
			vi.mocked( useFlowLocale ).mockReturnValue( locale );
			runFlowNavigation( staticSiteImportFlow, { from: step, query }, 'back' );

			expect( lastExit() ).toEqual( {
				path: locale === 'en' ? identifyPath : `${ identifyPath }/${ locale }`,
				query: {
					from: SOURCE.from,
					...( query.siteId && { siteId: String( query.siteId ), siteSlug: query.siteSlug } ),
				},
			} );
		}
	);

	it( 'goes back from plans to the address step of the preview flow that handed it over', () => {
		runFlowNavigation(
			staticSiteImportFlow,
			{
				from: STEPS.UNIFIED_PLANS,
				query: { ...SOURCE, platform: 'wix', ref: 'static-site-import-preview' },
			},
			'back'
		);

		expect( lastExit() ).toEqual( {
			path: '/setup/static-site-import-preview/site-migration-identify',
			query: {},
		} );
	} );
} );
