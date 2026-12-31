/**
 * @vitest-environment jsdom
 */
import fs from 'fs';
import path from 'path';
import { isEmpty } from '@automattic/js-utils';
import { vi } from 'vitest';
import flows from '../flows';
import { generateFlows } from '../flows-pure';
import { getStepModuleLoaders, getStepModuleMap } from '../step-components';
import steps from '../steps';
import { generateSteps } from '../steps-pure';

vi.mock( 'calypso/lib/signup/step-actions', () => ( {
	addPlanToCart: vi.fn(),
	addWithThemePlanToCart: vi.fn(),
	addWithPluginPlanToCart: vi.fn(),
	createAccount: vi.fn(),
	createSiteOrDomain: vi.fn(),
	createSiteWithCart: vi.fn(),
	isPlanFulfilled: vi.fn(),
	isMailboxFulfilled: vi.fn(),
	createSiteAndAddDIFMToCart: vi.fn(),
	submitWebsiteContent: vi.fn(),
} ) );
vi.mock( 'calypso/components/file-picker/component-file-picker', () => ( {
	default: <div></div>,
} ) );
vi.mock( 'calypso/lib/explat', () => {
	() => {
		return [ false, null ];
	};
} );
vi.mock( '@automattic/calypso-config', () =>
	( ( m ) => ( { ...m, default: m } ) )( {
		isEnabled: () => true,
	} )
);

describe( 'index', () => {
	const resume = 'https://public-api.wordpress.com/oauth2-1/authorize?siwc_resume=abc&siwc_sig=def';
	const claude = { social_service: 'claude' };

	test.each( [
		[ 'sends a Claude signup with no redirect to /', [ [ 'account', claude, '/' ] ] ],
		[
			'keeps the redirect after a Claude signup',
			[
				[ 'account', { ...claude, redirect: '/read' }, '/read' ],
				[ 'account', { ...claude, oauth2_redirect: resume }, resume ],
			],
		],
		[
			'follows a redirect to WordPress.com and first-party sites',
			[
				[ 'account', { redirect: 'https://wordpress.com/home' }, 'https://wordpress.com/home' ],
				[
					'account',
					{ redirect: 'https://example.wordpress.com/wp-admin/' },
					'https://example.wordpress.com/wp-admin/',
				],
				[ 'account', { redirect: 'https://gravatar.com/profile' }, 'https://gravatar.com/profile' ],
			],
		],
		[
			'sends a redirect to another host or scheme to /',
			[
				[ 'account', { redirect: 'https://evil.com/' }, '/' ],
				[ 'account', { redirect: 'https://wordpress.com.evil.com/' }, '/' ],
				[ 'account', { redirect: '//evil.com/' }, '/' ],
				[ 'account', { redirect: '/\\evil.com/' }, '/' ],
				[ 'account', { redirect: 'javascript:alert(1)' }, '/' ],
				[ 'account', { oauth2_redirect: 'https://evil.com/oauth2/authorize' }, '/' ],
			],
		],
		[
			'follows a redirect the login endpoint approved, even to a custom domain',
			[
				[
					'account',
					{ redirect: 'https://example.com/', sanitizedRedirect: 'https://example.com/' },
					'https://example.com/',
				],
				[ 'account', { sanitizedRedirect: '/read' }, '/read' ],
				[ 'account', { sanitizedRedirect: 'javascript:alert(1)' }, '/' ],
				[ 'account', { sanitizedRedirect: '//evil.com/' }, '/' ],
			],
		],
		[
			'resumes WordPress.com Connect and Crowdsignal signups only on public-api.wordpress.com',
			[
				[ 'wpcc', { oauth2_redirect: resume }, resume ],
				[ 'crowdsignal', { oauth2_redirect: resume }, resume ],
				[ 'wpcc', { oauth2_redirect: 'https://evil.com/oauth2/authorize' }, '/' ],
				[ 'crowdsignal', { oauth2_redirect: 'http://public-api.wordpress.com/oauth2/' }, '/' ],
			],
		],
	] )( '%s', ( name, cases ) => {
		for ( const [ flowName, dependencies, expected ] of cases ) {
			const destination = flows.getFlow( flowName ).destination( {
				flowName,
				username: 'newuser',
				bearer_token: 'token',
				is_new_account: true,
				...dependencies,
			} );

			expect( destination ).toBe( expected );
		}
	} );

	// eslint-disable-next-line vitest/expect-expect
	test( 'should not have overlapping step/flow names', () => {
		const flowNames = Object.keys( flows.getFlows() );
		const overlappingNames = Object.keys( steps ).filter( ( name ) => flowNames.includes( name ) );

		if ( ! isEmpty( overlappingNames ) ) {
			throw new Error(
				'Step and flow names must be unique. The following names are used as both step and flow names: [' +
					overlappingNames +
					'].'
			);
		}
	} );

	test( 'All step components should have a step definition', () => {
		const stepModuleMap = getStepModuleMap();
		const stepNames = new Set( Object.keys( stepModuleMap ) );
		const allStepDefinitions = generateSteps();

		stepNames.forEach( ( stepName ) => {
			expect( allStepDefinitions ).toHaveProperty( stepName );
		} );
	} );

	test( 'All step modules should have a loader', () => {
		const mappedModules = new Set( Object.values( getStepModuleMap() ) );
		const loadedModules = new Set( Object.keys( getStepModuleLoaders() ) );

		expect( [ ...mappedModules ].filter( ( name ) => ! loadedModules.has( name ) ) ).toEqual( [] );
		expect( [ ...loadedModules ].filter( ( name ) => ! mappedModules.has( name ) ) ).toEqual( [] );
	} );

	// Loads every step module, which takes a while on a cold cache while other tests run.
	test( 'Every step module loader should resolve its module', async () => {
		const unresolvedModules = [];
		await Promise.all(
			Object.entries( getStepModuleLoaders() ).map( async ( [ moduleName, load ] ) => {
				try {
					await load();
				} catch ( e ) {
					if ( e.message.includes( 'Cannot find module' ) ) {
						unresolvedModules.push( moduleName );
					}
				}
			} )
		);

		expect( unresolvedModules ).toEqual( [] );
	}, 30_000 );

	test( 'Every step directory should have a loader, and every loader a step directory', () => {
		const stepDirectories = fs
			.readdirSync( path.join( __dirname, '../../steps' ), { withFileTypes: true } )
			.filter( ( entry ) => entry.isDirectory() )
			.map( ( entry ) => entry.name );

		expect( Object.keys( getStepModuleLoaders() ).sort() ).toEqual( stepDirectories.sort() );
	} );

	/**
	 * Before cleaning up a step, make sure to investigate if the step is 'phantom' submitted inside another step.
	 * Steps can be submitted without a step component or it being included in a flow.
	 * Eg: https://github.com/Automattic/wp-calypso/pull/81778
	 */
	test( 'All step definitions should have a step component mapping', () => {
		const stepModuleMap = getStepModuleMap();
		const allStepDefinitions = generateSteps();
		Object.keys( allStepDefinitions ).forEach( ( stepName ) => {
			expect( stepModuleMap ).toHaveProperty( stepName );
		} );
	} );

	/***
	 * Not having the same dependencies has been a source of bugs in the signup framework, where the flow would fail in production.
	 * - p1691481660481399-slack-C04U5A26MJB
	 * - p1689619382168349-slack-C02FMH4G8
	 * - https://github.com/Automattic/wp-calypso/pull/17523
	 *
	 * This tests makes sure that any change that introduces a dependency
	 * is also introduced in all linked steps to a given module.
	 * Eg: if a dependency was added to the `domain-only` step, then then same dependency
	 * needs to be added to all steps that are linked by the module `domains` ( as mapped in `calypso/signup/config/step-components` ).
	 * This dependency can be added as an optionalDependency if the dependency is provided conditionally
	 *
	 * Read more: p4TIVU-aK6-p2
	 */
	test( 'All steps should have the same dependencies provided', () => {
		const stepModuleMap = getStepModuleMap();
		const moduleStepMap = {};
		Object.entries( stepModuleMap ).forEach( ( [ step, module ] ) => {
			if ( ! moduleStepMap[ module ] ) {
				moduleStepMap[ module ] = [];
			}
			moduleStepMap[ module ].push( step );
		} );
		const allStepDefinitions = generateSteps();

		Object.values( moduleStepMap )
			.filter( ( moduleRelatedSteps ) => moduleRelatedSteps.length > 1 )
			.forEach( ( moduleRelatedSteps ) => {
				/**
				 * Filter out a unique list of all dependencies
				 * provided by all steps that are linked to a module
				 */
				let allDependenciesProvidedForModule = new Set();
				moduleRelatedSteps.forEach( ( step ) => {
					( allStepDefinitions[ step ]?.providesDependencies ?? [] ).forEach( ( d ) =>
						allDependenciesProvidedForModule.add( d )
					);
				} );
				allDependenciesProvidedForModule = Array.from( allDependenciesProvidedForModule );

				/**
				 * Go over all steps that are linked to a module
				 * and make sure that they all provide the same dependencies
				 */
				moduleRelatedSteps
					.filter( ( step ) => allStepDefinitions[ step ]?.providesDependencies )
					.forEach( ( step ) => {
						const stepProvidedDependencies = allStepDefinitions[ step ].providesDependencies;

						expect( { step, deps: stepProvidedDependencies } ).toEqual( {
							step,
							deps: expect.arrayContaining( allDependenciesProvidedForModule ),
						} );
					} );
			} );
	} );

	test( 'there should be no unused steps', () => {
		const flowDefinitions = generateFlows();
		const allStepDefinitions = generateSteps();
		const definedSteps = new Set( Object.keys( allStepDefinitions ) );

		Object.values( flowDefinitions ).forEach( ( flow ) => {
			flow.steps.forEach( ( step ) => definedSteps.delete( step ) );
		} );

		// Do not consider the user step as deprecated since there is still a config flag
		// deciding whether user-social or user is used.
		definedSteps.delete( 'user' );

		// Do not consider the domain steps as deprecated since there is still a config flag
		// deciding whether the domain-search step or the old ones are being used.
		definedSteps.delete( 'domain-only' );
		definedSteps.delete( 'domains' );
		definedSteps.delete( 'domains-theme-preselected' );
		definedSteps.delete( 'mailbox-domain' );

		expect( definedSteps ).toEqual( new Set() );
	} );

	test( 'intervalType must be an optional query dependency where it is used (it has a default)', () => {
		// `intervalType` defaults to yearly when absent, so a flow that carries it through the URL
		// must also mark it optional — otherwise the flow controller rejects otherwise-valid URLs
		// that omit it.
		const flowDefinitions = generateFlows();

		const flowsWithMandatoryIntervalType = Object.entries( flowDefinitions )
			.filter( ( [ , flow ] ) => {
				const provided = flow.providesDependenciesInQuery ?? [];
				const optional = flow.optionalDependenciesInQuery ?? [];
				return provided.includes( 'intervalType' ) && ! optional.includes( 'intervalType' );
			} )
			.map( ( [ flowName ] ) => flowName );

		expect( flowsWithMandatoryIntervalType ).toEqual( [] );
	} );

	test( 'with-theme sends a paid Personal theme signup to the theme thank-you page', () => {
		const { destination } = flows.getFlow( 'with-theme', false );

		expect(
			destination( {
				siteSlug: 'example.wordpress.com',
				themeParameter: 'example-theme',
				themeType: 'personal',
				cartItems: [ { product_slug: 'personal-bundle' } ],
			} )
		).toBe( '/marketplace/thank-you/example.wordpress.com?onboarding=&themes=example-theme' );
	} );

	test( 'with-theme sends a Personal theme signup without a cart to the design picker', () => {
		const { destination } = flows.getFlow( 'with-theme', false );

		expect(
			destination( {
				siteSlug: 'example.wordpress.com',
				themeParameter: 'example-theme',
				themeType: 'personal',
				cartItems: null,
			} )
		).toBe( '/setup/site-setup/design-setup?siteSlug=example.wordpress.com' );
	} );

	test( 'onboarding-with-email sets a Professional Email page title', () => {
		expect( flows.getFlow( 'onboarding-with-email', false ).pageTitle ).toBe(
			'Professional Email'
		);
	} );
} );
