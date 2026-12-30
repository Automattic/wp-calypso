/**
 * @vitest-environment jsdom
 */
import {
	Outlet,
	RouterProvider,
	createRootRoute,
	createRoute,
	createRouter,
	notFound,
} from '@tanstack/react-router';
import { act, render as renderWithRouter, screen, waitFor } from '@testing-library/react';
import { dispatch, select } from '@wordpress/data';
import { store as noticesStore } from '@wordpress/notices';
import { vi } from 'vitest';
import { render, defaultUser } from '../../../test-utils';
import { AuthContext } from '../../auth';
import { dashboardRedirect } from '../../router/redirect';
import { captureImmediateLogin, takeImmediateLogin } from '../capture-immediate-login';
import { ImmediateLoginMessage } from '../immediate-login-message';

const ATTEMPT = 'immediate_login_attempt=1';
const EXTRA = 'login_reason=jetmon-site-down&login_locale=en';
const EMAIL = 'login_email=test%40example.com';
const LOGGED_IN = "You're logged in as test@example.com.";

function getNoticeTexts() {
	return select( noticesStore )
		.getNotices()
		.map( ( { content } ) => content );
}

// What the app does at boot, before the router starts.
function land( url: string ) {
	window.history.replaceState( null, '', url );
	captureImmediateLogin();
}

afterEach( () => {
	takeImmediateLogin();
	dispatch( noticesStore ).removeAllNotices( 'snackbar' );
} );

describe( '<ImmediateLoginMessage>', () => {
	test.each( [
		[ 'success=1', `${ ATTEMPT }&immediate_login_success=1&${ EMAIL }`, [ LOGGED_IN ] ],
		[ 'success=true', `${ ATTEMPT }&immediate_login_success=true&${ EMAIL }`, [ LOGGED_IN ] ],
		[
			'an email in another case and padded',
			`${ ATTEMPT }&immediate_login_success=1&login_email=%20Test%40EXAMPLE.com`,
			[ LOGGED_IN ],
		],
		[ 'a failed attempt', `${ ATTEMPT }&${ EMAIL }`, [] ],
		[
			'an email of another account',
			`${ ATTEMPT }&immediate_login_success=1&login_email=other%40example.com`,
			[],
		],
	] )(
		'on %s, shows the expected notices and leaves a clean URL',
		async ( _name, query, notices ) => {
			land( `/sites?page=2&${ query }&${ EXTRA }` );
			expect( window.location.search ).toBe( '?page=2' );

			render( <ImmediateLoginMessage /> );

			await waitFor( () => expect( getNoticeTexts() ).toEqual( notices ) );
			expect( window.location.search ).toBe( '?page=2' );
		}
	);

	test( 'leaves the URL alone without an attempt', () => {
		land( '/sites?page=2&login_email=a%40b.com' );

		render( <ImmediateLoginMessage /> );

		expect( window.location.search ).toBe( '?page=2&login_email=a%40b.com' );
		expect( getNoticeTexts() ).toEqual( [] );
	} );
} );

describe( '<ImmediateLoginMessage> on a landing that changes the URL', () => {
	function renderLanding( url: string, beforeLoad: () => never ) {
		land( url );
		const rootRoute = createRootRoute( {
			component: () => (
				<>
					<ImmediateLoginMessage />
					<Outlet />
				</>
			),
			notFoundComponent: () => <p>Not found page</p>,
		} );
		const landing = createRoute( {
			getParentRoute: () => rootRoute,
			path: '/sites/$siteSlug/critical-error',
			beforeLoad,
		} );
		const overview = createRoute( {
			getParentRoute: () => rootRoute,
			path: '/sites/$siteSlug',
			component: () => <p>Overview page</p>,
		} );
		const other = createRoute( {
			getParentRoute: () => rootRoute,
			path: '/other',
			component: () => <p>Other page</p>,
		} );
		const router = createRouter( {
			routeTree: rootRoute.addChildren( [ landing, overview, other ] ),
		} );

		renderWithRouter(
			<AuthContext.Provider value={ { user: defaultUser, logout: vi.fn() } }>
				<RouterProvider router={ router } />
			</AuthContext.Provider>
		);
		return router;
	}

	const LANDING_URL = `/sites/foo.example/critical-error?${ ATTEMPT }&immediate_login_success=1&${ EMAIL }&${ EXTRA }`;

	test( 'shows the notice once after a redirect that keeps no query string', async () => {
		const router = renderLanding( LANDING_URL, () => {
			throw dashboardRedirect( { to: '/sites/$siteSlug', params: { siteSlug: 'foo.example' } } );
		} );

		expect( await screen.findByText( 'Overview page' ) ).toBeVisible();
		await waitFor( () => expect( getNoticeTexts() ).toEqual( [ LOGGED_IN ] ) );
		expect( router.state.location.pathname ).toBe( '/sites/foo.example' );
		expect( window.location.search ).toBe( '' );

		dispatch( noticesStore ).removeAllNotices( 'snackbar' );
		await act( () => router.navigate( { to: '/other' } ) );
		expect( await screen.findByText( 'Other page' ) ).toBeVisible();
		expect( getNoticeTexts() ).toEqual( [] );
	} );

	test( 'leaves a clean URL on a page that is not found', async () => {
		renderLanding( LANDING_URL, () => {
			throw notFound();
		} );

		expect( await screen.findByText( 'Not found page' ) ).toBeVisible();
		expect( window.location.search ).toBe( '' );
	} );
} );
