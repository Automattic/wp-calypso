/**
 * @vitest-environment jsdom
 */

import config from '@automattic/calypso-config';
import page from '@automattic/calypso-router';
import { waitFor } from '@testing-library/react';
import nock from 'nock';
import { createElement } from 'react';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import SignupForm from 'calypso/blocks/signup-form';
import flows from 'calypso/signup/config/flows';
import loginReducer from 'calypso/state/login/reducer';
import initialReducer from 'calypso/state/reducer';
import { getSignupProgress } from 'calypso/state/signup/progress/selectors';
import signupReducer from 'calypso/state/signup/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ConnectedUser, { UserStep as User } from '../';

const noop = () => {};
const translate = ( string ) => string;

vi.mock( 'calypso/blocks/signup-form', () => ( { default: vi.fn( () => null ) } ) );
vi.mock( 'calypso/state/login/actions/remote-login-user', () => ( {
	remoteLoginUser: () => Promise.resolve(),
} ) );
vi.mock( 'calypso/signup/step-wrapper', () => import( 'calypso/components/empty-component' ) );
vi.mock( 'calypso/signup/utils', () => ( {
	getFlowSteps: ( flow ) => {
		let flowSteps;

		if ( 'userAsFirstStepInFlow' === flow ) {
			flowSteps = [ 'user' ];
		} else {
			flowSteps = [ 'theme', 'domains', 'user' ];
		}

		return flowSteps;
	},
	getNextStepName: ( x ) => x,
	getStepUrl: ( x ) => x,
	getPreviousStepName: ( x ) => x,
} ) );

describe( '#signupStep User', () => {
	const getSubHeaderEl = ( container ) =>
		container.querySelector( '.wp-login__one-login-layout-heading-subtext' );

	test( 'should show subheader TOS text when using unified login layout', () => {
		const { container } = renderWithProvider(
			createElement( User, {
				subHeaderText: 'first subheader message',
				flowName: 'userAsFirstStepInFlow',
				saveSignupStep: noop,
				translate,
			} ),
			{ initialPath: '/start/account' }
		);

		expect( getSubHeaderEl( container ) ).toHaveTextContent(
			'By continuing with any of the options below'
		);
	} );

	test( 'should show subheader TOS text for non-first step as well', () => {
		const { container } = renderWithProvider(
			createElement( User, {
				subHeaderText: 'test subheader message',
				flowName: 'someOtherFlow',
				saveSignupStep: noop,
				translate,
			} ),
			{ initialPath: '/start/account' }
		);

		expect( getSubHeaderEl( container ) ).toHaveTextContent(
			'By continuing with any of the options below'
		);
	} );

	describe( '#updateSubHeaderText', () => {
		test( 'should keep subheader TOS text when rerendering with user first in flow', () => {
			const { container, rerender } = renderWithProvider(
				createElement( User, {
					subHeaderText: 'test subheader message',
					flowName: 'someOtherFlow',
					saveSignupStep: noop,
					translate,
				} ),
				{ initialPath: '/start/account' }
			);

			rerender(
				createElement( User, {
					subHeaderText: 'My test message',
					flowName: 'userAsFirstStepInFlow',
					saveSignupStep: noop,
					translate,
				} )
			);

			expect( getSubHeaderEl( container ) ).toHaveTextContent(
				'By continuing with any of the options below'
			);
		} );

		test( 'should keep subheader TOS text when rerendering with non-first step', () => {
			const { container, rerender } = renderWithProvider(
				createElement( User, {
					subHeaderText: 'test subheader message',
					flowName: 'someOtherFlow',
					saveSignupStep: noop,
					translate,
				} ),
				{ initialPath: '/start/account' }
			);

			rerender(
				createElement( User, {
					subHeaderText: 'My test message',
					flowName: 'another test message test',
					saveSignupStep: noop,
					translate,
				} )
			);

			expect( getSubHeaderEl( container ) ).toHaveTextContent(
				'By continuing with any of the options below'
			);
		} );
	} );

	describe( 'gift claim', () => {
		const originalIsEnabled = config.isEnabled;
		const renderGiftStep = ( redirectTo, { query = {}, userLoggedIn = false } = {} ) =>
			renderWithProvider(
				createElement( User, {
					flowName: 'account',
					saveSignupStep: noop,
					translate,
					userLoggedIn,
					initialContext: {
						canonicalPath: '/start/account',
						query: { redirect_to: redirectTo, ...query },
					},
				} ),
				{ initialPath: '/start/account' }
			);

		beforeEach( () => {
			vi.mocked( SignupForm ).mockClear();
			vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
				flag === 'checkout/wpcom-gift' ? true : originalIsEnabled( flag )
			);
		} );

		afterEach( () => {
			nock.cleanAll();
			vi.restoreAllMocks();
		} );

		test( 'renders gift two-column signup layout, relative login redirect, and email prefill', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/gifts/123/claim' )
				.query( { key: 'a1B2c3' } )
				.reply( 200, {
					buyer_name: 'Grace',
					product_name: 'WordPress.com Premium',
					is_claimed: false,
				} );
			const { container, getByRole, getAllByRole, findByRole } = renderGiftStep(
				`${ window.location.origin }/checkout/gift/claim/123/a1B2c3`,
				{ query: { email_address: 'ada+gift@example.com' } }
			);

			expect( getByRole( 'progressbar' ) ).toBeInTheDocument();
			expect( SignupForm ).not.toHaveBeenCalled();

			expect( await findByRole( 'heading', { name: 'Grace gifted you a website' } ) ).toBeVisible();
			expect( SignupForm ).toHaveBeenCalledTimes( 1 );
			expect( getSubHeaderEl( container ) ).toHaveTextContent(
				'Create your free account to unwrap a year of WordPress.com Premium.'
			);
			expect(
				container.querySelector( '.wp-login__one-login-layout-heading-subtext.is-secondary' )
			).toHaveTextContent( 'By continuing with any of the options below' );
			expect( container.querySelector( '.gift-claim__signup-panel-image' ) ).toBeInTheDocument();
			expect( container.querySelector( '.gift-claim__signup-mobile-image' ) ).toBeInTheDocument();

			const loginLinks = getAllByRole( 'link', { name: 'Log in' } );
			expect( loginLinks ).toHaveLength( 2 );
			for ( const link of loginLinks ) {
				const login = new URL( link.href );
				expect( login.searchParams.get( 'redirect_to' ) ).toBe( '/checkout/gift/claim/123/a1B2c3' );
				expect( login.searchParams.get( 'email_address' ) ).toBe( 'ada+gift@example.com' );
			}
			expect( vi.mocked( SignupForm ).mock.calls[ 0 ][ 0 ] ).toEqual(
				expect.objectContaining( { redirectToAfterLoginUrl: '/checkout/gift/claim/123/a1B2c3' } )
			);
		} );

		test( 'falls back to default account heading when the gift is already claimed', async () => {
			nock( 'https://public-api.wordpress.com' )
				.get( '/wpcom/v2/gifts/123/claim' )
				.query( { key: 'a1B2c3' } )
				.reply( 200, {
					buyer_name: 'Grace',
					product_name: 'WordPress.com Premium',
					is_claimed: true,
				} );
			const { container } = renderGiftStep( '/checkout/gift/claim/123/a1B2c3' );

			await waitFor( () =>
				expect( getSubHeaderEl( container ) ).toHaveTextContent(
					'By continuing with any of the options below'
				)
			);
			expect(
				container.querySelector( '.gift-claim__signup-panel-image' )
			).not.toBeInTheDocument();
		} );

		test( 'redirects a logged-in user to /checkout/gift/claim/:blogId/:key and ignores disabled flag', () => {
			const replace = vi.spyOn( page, 'replace' ).mockReturnValue( {} );
			const loggedIn = renderGiftStep( '/checkout/gift/claim/123/a1B2c3', { userLoggedIn: true } );
			expect( replace ).toHaveBeenCalledWith( '/checkout/gift/claim/123/a1B2c3' );
			expect( loggedIn.container ).toBeEmptyDOMElement();
			loggedIn.unmount();

			vi.spyOn( config, 'isEnabled' ).mockImplementation( ( flag ) =>
				flag === 'checkout/wpcom-gift' ? false : originalIsEnabled( flag )
			);
			expect(
				renderGiftStep( '/checkout/gift/claim/123/a1B2c3' ).queryByText( /claim your gift/ )
			).not.toBeInTheDocument();
		} );
	} );

	describe( 'top bar logo', () => {
		const renderUserStep = ( flowName ) =>
			renderWithProvider( createElement( User, { flowName, saveSignupStep: noop, translate } ), {
				initialPath: '/start/account',
			} );

		test( 'links the logo to the homepage in the account flow', () => {
			const { getByRole } = renderUserStep( 'account' );

			expect( getByRole( 'link', { name: 'WordPress.com home' } ) ).toHaveAttribute(
				'href',
				'https://wordpress.com/'
			);
		} );

		test( 'does not link the logo in other flows', () => {
			const { getByRole, queryByRole } = renderUserStep( 'someOtherFlow' );

			expect( getByRole( 'link', { name: 'Log in' } ) ).toBeVisible();
			expect( queryByRole( 'link', { name: 'WordPress.com home' } ) ).not.toBeInTheDocument();
		} );
	} );

	describe( 'social login of an existing user', () => {
		const respondToSocialLogin = ( ok, data ) =>
			vi.spyOn( window, 'fetch' ).mockResolvedValue( {
				ok,
				json: () => Promise.resolve( { data } ),
				text: () => Promise.resolve( JSON.stringify( { data } ) ),
			} );

		const logInWithGoogle = async ( redirectTo ) => {
			vi.mocked( SignupForm ).mockClear();
			const store = createStore(
				initialReducer
					.addReducer( [ 'login' ], loginReducer )
					.addReducer( [ 'signup' ], signupReducer ),
				applyMiddleware( thunk )
			);
			renderWithProvider(
				createElement( ConnectedUser, {
					flowName: 'account',
					stepName: 'user',
					saveSignupStep: noop,
					initialContext: { query: { redirect_to: redirectTo } },
				} ),
				{ store }
			);

			vi.mocked( SignupForm ).mock.lastCall[ 0 ].handleSocialResponse( 'google', 'token' );
			await waitFor( () => expect( getSignupProgress( store.getState() ).user ).toBeDefined() );

			return getSignupProgress( store.getState() ).user.providedDependencies;
		};

		afterEach( () => {
			vi.restoreAllMocks();
		} );

		const accountDestination = ( dependencies ) =>
			flows.getFlow( 'account' ).destination( { ...dependencies } );

		test( 'follows a custom domain the login endpoint validated', async () => {
			const fetch = respondToSocialLogin( true, { redirect_to: 'https://example.com/wp-admin/' } );

			const dependencies = await logInWithGoogle( 'https://example.com/wp-admin/' );

			expect( new URLSearchParams( fetch.mock.lastCall[ 1 ].body ).get( 'redirect_to' ) ).toBe(
				'https://example.com/wp-admin/'
			);
			expect( accountDestination( dependencies ) ).toBe( 'https://example.com/wp-admin/' );
		} );

		test( 'drops a redirect the login endpoint rejected', async () => {
			respondToSocialLogin( true, {} );

			expect( accountDestination( await logInWithGoogle( 'https://evil.com/' ) ) ).toBe( '/' );
		} );

		test( 'keeps the redirect for a new account, which logs in through wp-login.php', async () => {
			respondToSocialLogin( false, { errors: [ { code: 'unknown_user', message: 'No user' } ] } );

			expect( await logInWithGoogle( '/read' ) ).toEqual( { redirect: '/read' } );
		} );
	} );
} );
