/**
 * @vitest-environment jsdom
 */
import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { updateDependencies } from 'calypso/state/signup/actions';
import controller from '../controller';

vi.mock( '../main', () => ( { default: () => null } ) );
vi.mock( 'calypso/signup/config/flows', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		getFlow: () => ( { steps: [ 'plans-site-selected-legacy' ] } ),
	} )
);
vi.mock( '../config/step-components', () => ( {
	getStepComponent: async () => () => null,
} ) );
vi.mock( '../utils', async () => ( {
	...( await vi.importActual( '../utils' ) ),
	getFlowName: ( params ) => params.flowName,
	getStepName: ( params ) => params.stepName,
	getStepSectionName: () => undefined,
	getFlowPageTitle: () => '',
} ) );

describe( 'redirectLegacyFlow', () => {
	beforeEach( () => {
		vi.spyOn( browserLocation, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
	} );

	const run = ( params, query = {}, dependencyStore = {} ) => {
		const next = vi.fn();
		const store = { getState: () => ( { signup: { dependencyStore } } ) };
		controller.redirectLegacyFlow( { params, query, store }, next );
		return next;
	};

	it( 'sends legacy launch-site to the Stepper flow', () => {
		const next = run(
			{ flowName: 'launch-site', stepName: 'domains-launch', lang: 'es' },
			{ siteSlug: 'example.wordpress.com' }
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/setup/launch-site?siteSlug=example.wordpress.com'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'falls back to the stored site when the query has none', () => {
		run( { flowName: 'launch-site' }, {}, { siteSlug: 'stored.wordpress.com' } );

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/setup/launch-site?siteSlug=stored.wordpress.com'
		);
	} );

	it( 'prefers the query site over the stored one', () => {
		run(
			{ flowName: 'launch-site' },
			{ siteSlug: 'example.wordpress.com' },
			{ siteSlug: 'stored.wordpress.com' }
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/setup/launch-site?siteSlug=example.wordpress.com'
		);
	} );

	it( 'drops the locale, like the server redirect', () => {
		run( { flowName: 'launch-site', lang: 'es' }, { siteSlug: 'example.wordpress.com' } );

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/setup/launch-site?siteSlug=example.wordpress.com'
		);
	} );

	it( 'sends the retired WooCommerce installer to the plugin page', () => {
		const next = run(
			{ flowName: 'woocommerce-install', stepName: 'store-address' },
			{ siteSlug: 'example.wordpress.com' }
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/plugins/woocommerce/example.wordpress.com'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'sends the retired rewind-setup flow to Settings → Jetpack', () => {
		const next = run(
			{ flowName: 'rewind-setup', stepName: 'rewind-form-creds' },
			{ siteId: '123', siteSlug: 'example.wordpress.com' }
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/settings/jetpack/example.wordpress.com'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'sends the retired website-design-services flow to DIFM with its query and locale', () => {
		const next = vi.fn();
		controller.redirectLegacyFlow(
			{
				params: { flowName: 'website-design-services', stepName: 'difm-options', lang: 'es' },
				querystring: 'siteSlug=example.wordpress.com',
			},
			next
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			'/start/do-it-for-me/es?siteSlug=example.wordpress.com'
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'sends /start/student to the Student flow with its query and locale', () => {
		const next = vi.fn();
		controller.redirectLegacyFlow(
			{
				params: { flowName: 'student', lang: 'es' },
				querystring: 'ref=edu',
			},
			next
		);

		expect( browserLocation.replace ).toHaveBeenCalledWith( '/setup/student/es?ref=edu' );
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'still redirects legacy plan flows', () => {
		run( { flowName: 'business' } );

		expect( browserLocation.replace ).toHaveBeenCalledWith(
			expect.stringContaining( '/setup/onboarding?' )
		);
	} );

	it( 'leaves other flows alone', () => {
		const next = run( { flowName: 'domain' } );

		expect( browserLocation.replace ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalled();
	} );
} );

describe( 'start', () => {
	// `start` reads the query from a module-level context saved on first entry, so each run loads
	// the controller fresh.
	const run = async ( flowName, query ) => {
		const dispatch = vi.fn();
		const store = { dispatch, getState: () => ( { currentUser: { id: 1 } } ) };
		const context = { params: { flowName, stepName: 'plans' }, query, store };

		vi.resetModules();
		const { default: isolatedController } = await import( '../controller' );
		isolatedController.saveInitialContext( context, () => {} );
		await isolatedController.start( context, () => {} );

		return dispatch;
	};

	it( 'clears site-selected landing dependencies left over from an earlier visit', async () => {
		const dispatch = await run( 'site-selected', { siteSlug: 'example.wordpress.com' } );

		expect( dispatch ).toHaveBeenCalledWith(
			updateDependencies( { back_to: null, redirect_to: null, refParameter: null } )
		);
	} );

	it( 'takes the site-selected landing dependencies from the query it was entered with', async () => {
		const dispatch = await run( 'site-selected', {
			siteSlug: 'example.wordpress.com',
			back_to: '/back',
			redirect_to: '/next',
			ref: 'domains',
		} );

		expect( dispatch ).toHaveBeenCalledWith(
			updateDependencies( { back_to: '/back', redirect_to: '/next', refParameter: 'domains' } )
		);
	} );
} );

describe( 'saveInitialContext', () => {
	const flowName = 'onboarding-with-email';

	it( 'keeps the entry query across steps and refreshes it when the flow is entered again', async () => {
		const dispatch = vi.fn();
		const store = { dispatch, getState: () => ( { currentUser: { id: 1 } } ) };
		const visit = async ( isolatedController, stepName, query ) => {
			const context = { params: { flowName, stepName }, query, store };
			isolatedController.saveInitialContext( context, () => {} );
			await isolatedController.start( context, () => {} );
		};

		vi.resetModules();
		const { default: isolatedController } = await import( '../controller' );

		await visit( isolatedController, undefined, { ref: 'first' } );
		await visit( isolatedController, 'mailbox', {} );
		await visit( isolatedController, undefined, { ref: 'second' } );

		const refParameters = dispatch.mock.calls
			.map( ( [ action ] ) => action.dependencies?.refParameter )
			.filter( Boolean );
		expect( refParameters ).toEqual( [ 'first', 'first', 'second' ] );
	} );
} );

describe( 'redirectWithoutLocaleIfLoggedIn', () => {
	it( 'keeps the entry query when dropping the locale', () => {
		vi.spyOn( config, 'isEnabled' ).mockReturnValue( true );
		const redirect = vi.spyOn( page, 'redirect' ).mockImplementation( () => {} );
		const store = { getState: () => ( { currentUser: { id: 1 } } ) };

		controller.redirectWithoutLocaleIfLoggedIn(
			{
				params: { flowName: 'onboarding-with-email', lang: 'fr' },
				query: { tier: 'premium' },
				querystring: 'tier=premium',
				store,
			},
			vi.fn()
		);

		expect( redirect ).toHaveBeenCalledWith( '/start/onboarding-with-email?tier=premium' );
	} );
} );
