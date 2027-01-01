/**
 * @vitest-environment jsdom
 */

import page from '@automattic/calypso-router';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import configureStore from 'redux-mock-store';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import EmptyContent from 'calypso/components/empty-content';
import * as pageView from 'calypso/lib/analytics/page-view';
import * as tracks from 'calypso/lib/analytics/tracks';
import * as navigation from 'calypso/lib/navigate';
import { PREFERENCES_SET, SELECTED_SITE_SET } from 'calypso/state/action-types';
import { redirectToLogout } from 'calypso/state/current-user/actions';
import { requestSite } from 'calypso/state/sites/actions';
import { SESSION_ACTIVE } from 'calypso/state/support/constants';
import {
	updateRecentSitesPreferences,
	recordNoSitesPageView,
	recordNoVisibleSitesPageView,
	redirectToPrimary,
	siteSelection,
	noSite,
} from '../controller';

vi.mock( 'calypso/state/sites/actions', async () => ( {
	...( await vi.importActual( 'calypso/state/sites/actions' ) ),
	requestSite: vi.fn(),
} ) );

vi.mock( 'calypso/state/current-user/actions', async () => ( {
	...( await vi.importActual( 'calypso/state/current-user/actions' ) ),
	redirectToLogout: vi.fn( () => ( { type: 'REDIRECT_TO_LOGOUT_MOCK' } ) ),
} ) );

const middlewares = [ thunk ];
const mockStore = configureStore( middlewares );

describe( 'updateRecentSitesPreferences', () => {
	it( 'should do nothing if remote preferences are not available', () => {
		const initialState = {
			preferences: {
				remoteValues: null,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect( store.getActions() ).toHaveLength( 0 );
	} );

	it( 'should do nothing if no site is selected', () => {
		const initialState = {
			preferences: {
				remoteValues: {},
			},
			ui: {
				selectedSiteId: null,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect( store.getActions() ).toHaveLength( 0 );
	} );

	it( 'should do nothing if selected site is the most recent', () => {
		const selectedSiteId = 1;
		const initialState = {
			preferences: {
				remoteValues: {
					recentSites: [ selectedSiteId ],
				},
			},
			ui: {
				selectedSiteId,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect( store.getActions() ).toHaveLength( 0 );
	} );

	it( 'should save the selected site as the most recent', () => {
		const selectedSiteId = 1;
		const initialState = {
			preferences: {
				remoteValues: {
					recentSites: [ selectedSiteId + 1 ],
				},
			},
			sites: {
				items: {
					[ selectedSiteId ]: {},
					[ selectedSiteId + 1 ]: {},
				},
			},
			ui: {
				selectedSiteId,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect(
			store.getActions().find( ( { type } ) => type === PREFERENCES_SET )?.value[ 0 ]
		).toEqual( selectedSiteId );
	} );

	it( 'should limit the number of recent sites to 5', () => {
		const initialState = {
			preferences: {
				remoteValues: {
					recentSites: [ 2, 3, 4, 5, 6 ],
				},
			},
			sites: {
				items: {
					1: {},
					2: {},
					3: {},
					4: {},
					5: {},
					6: {},
				},
			},
			ui: {
				selectedSiteId: 1,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect(
			store.getActions().find( ( { type } ) => type === PREFERENCES_SET )?.value
		).toHaveLength( 5 );
	} );

	it( 'should not save sites that are not available locally', () => {
		const selectedSiteId = 1;
		const initialState = {
			preferences: {
				remoteValues: {
					recentSites: [ selectedSiteId + 1 ],
				},
			},
			sites: {
				items: {
					[ selectedSiteId ]: {},
				},
			},
			ui: {
				selectedSiteId,
			},
		};
		const store = mockStore( initialState );

		updateRecentSitesPreferences( { store } );

		expect(
			store.getActions().find( ( { type } ) => type === PREFERENCES_SET )?.value
		).toHaveLength( 1 );
	} );
} );

describe( 'recordNoVisibleSitesPageView', () => {
	it( 'should record the page view', () => {
		const path = '/path';
		const siteFragment = 'site';
		const title = 'Title';
		const spy = vi.spyOn( pageView, 'recordPageView' );

		recordNoVisibleSitesPageView( { path: `${ path }/${ siteFragment }` }, siteFragment, title );

		expect( spy ).toHaveBeenCalledWith( `/no-sites`, expect.stringMatching( 'All Sites Hidden' ), {
			base_path: path,
		} );

		spy.mockRestore();
	} );
} );

describe( 'recordNoSitesPageView', () => {
	it( 'should record the page view', () => {
		const path = '/path';
		const siteFragment = 'site';
		const spy = vi.spyOn( pageView, 'recordPageView' );

		recordNoSitesPageView( { path: `${ path }/${ siteFragment }` }, siteFragment );

		expect( spy ).toHaveBeenCalledWith( `/no-sites`, expect.stringMatching( 'No Sites' ), {
			base_path: path,
		} );

		spy.mockRestore();
	} );
} );

describe( 'siteSelection', () => {
	const SITE_ID = 1;
	const SITE_SLUG = 'example.com';
	const USER_ID = 7;
	const CHECKOUT_PATH = `/checkout/${ SITE_SLUG }/jetpack_growth_yearly`;

	// Total number of requests once every retry has been used up: the initial one plus the retries.
	const REQUESTS_WHEN_EXHAUSTED = 4;
	const LONGER_THAN_THE_WHOLE_BACKOFF = 60000;

	// A site the current user can't manage yet is kept out of the state by `requestSite`, even
	// though the API returns it. See the `capabilities` guard in `state/sites/actions`.
	const unmanageableSiteState = {
		currentUser: { id: USER_ID, user: { site_count: 2, visible_site_count: 2 }, capabilities: {} },
		preferences: { remoteValues: {} },
		sites: { items: {}, domains: { items: {} } },
		ui: { selectedSiteId: null },
	};

	const manageableSiteState = {
		...unmanageableSiteState,
		sites: {
			...unmanageableSiteState.sites,
			items: { [ SITE_ID ]: { ID: SITE_ID, URL: `https://${ SITE_SLUG }` } },
		},
		ui: { selectedSiteId: SITE_ID },
	};

	// The `/me/sites` bootstrap saw the user as an admin of the site, so missing capabilities on
	// the site response are propagation lag rather than a lack of access.
	const wasAdminState = {
		...unmanageableSiteState,
		currentUser: {
			...unmanageableSiteState.currentUser,
			capabilities: { [ SITE_ID ]: { manage_options: true } },
		},
	};

	function respondWithSite( site ) {
		requestSite.mockReturnValue( () => Promise.resolve( { ID: SITE_ID, ...site } ) );
	}

	function selectSite( getState, overrides ) {
		const next = vi.fn();
		const context = {
			store: mockStore( getState ),
			path: `/home/${ SITE_SLUG }`,
			pathname: `/home/${ SITE_SLUG }`,
			params: { site: SITE_SLUG },
			query: {},
			section: {},
			...overrides,
		};

		page.current = context.path;
		siteSelection( context, next );

		return { next, context };
	}

	beforeEach( () => {
		vi.useFakeTimers();
		requestSite.mockReset();
		redirectToLogout.mockClear();
		respondWithSite( { site_owner: USER_ID } );
		// page.js builds a Context that reaches for the document, which this environment lacks.
		vi.spyOn( page, 'redirect' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.useRealTimers();
		vi.restoreAllMocks();
		page.current = '';
		window.history.replaceState( {}, '', '/' );
	} );

	it( 'should retry when the current user owns a site that is not manageable yet', async () => {
		let state = unmanageableSiteState;
		const { next, context } = selectSite( () => state );

		await vi.advanceTimersByTimeAsync( 0 );
		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( next ).not.toHaveBeenCalled();
		// Nothing is rendered while we wait, so the page the user is on stays put.
		expect( context.primary ).toBeUndefined();

		// Capabilities propagate, so the retry lands the site in the state.
		state = manageableSiteState;
		await vi.advanceTimersByTimeAsync( 1000 );

		expect( requestSite ).toHaveBeenCalledTimes( 2 );
		expect( next ).toHaveBeenCalled();
	} );

	it( 'should retry when the current user was an admin of the site', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );

		let state = wasAdminState;
		const { next } = selectSite( () => state );

		await vi.advanceTimersByTimeAsync( 0 );
		expect( requestSite ).toHaveBeenCalledTimes( 1 );

		state = manageableSiteState;
		await vi.advanceTimersByTimeAsync( 1000 );

		expect( requestSite ).toHaveBeenCalledTimes( 2 );
		expect( next ).toHaveBeenCalled();
	} );

	it( 'should not retry when nothing suggests the user has access to the site', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );

		const { next } = selectSite( () => unmanageableSiteState );

		await vi.advanceTimersByTimeAsync( LONGER_THAN_THE_WHOLE_BACKOFF );

		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'should offer to select a different site when the user lacks access', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );
		const spy = vi.spyOn( tracks, 'recordTracksEvent' );

		const { context } = selectSite( () => unmanageableSiteState );

		await vi.advanceTimersByTimeAsync( 0 );

		expect( context.primary.type ).toBe( EmptyContent );
		expect( context.primary.props ).toEqual( {
			title: "You don't have access to that site",
			line: 'You might not have permission to view this site, or it may not exist. Select a different site to continue.',
			action: 'Select a different site',
			actionURL: '/sites',
		} );
		expect( spy ).toHaveBeenCalledWith( 'calypso_site_selection_no_access', { path: '/home' } );
	} );

	it( 'should log out at checkout to a login that returns there', async () => {
		const checkoutUrl = `https://example.com${ CHECKOUT_PATH }?redirect_to=https%3A%2F%2Fexample.com%2Fwp-admin%2F&cancel_to=https%3A%2F%2Fexample.com%2Fwp-admin%2F`;
		window.history.pushState( {}, '', checkoutUrl );
		respondWithSite( { site_owner: USER_ID + 1 } );
		const spy = vi.spyOn( tracks, 'recordTracksEvent' );
		const user = userEvent.setup( { advanceTimers: vi.advanceTimersByTime } );

		const { context } = selectSite( () => unmanageableSiteState, {
			path: CHECKOUT_PATH,
			pathname: CHECKOUT_PATH,
		} );

		await vi.advanceTimersByTimeAsync( 0 );
		render( context.primary );

		await user.click( screen.getByRole( 'button', { name: 'Log in with a different account' } ) );

		expect( spy ).toHaveBeenCalledWith( 'calypso_site_selection_no_access', {
			path: '/checkout/jetpack_growth_yearly',
		} );
		expect( spy ).toHaveBeenCalledWith( 'calypso_site_selection_no_access_login_click' );
		expect( redirectToLogout ).toHaveBeenCalledWith(
			`/log-in?redirect_to=${ encodeURIComponent( checkoutUrl ) }`
		);
		expect( context.store.getActions() ).toContainEqual( { type: 'REDIRECT_TO_LOGOUT_MOCK' } );
	} );

	it( 'should explain at checkout that only administrators can make purchases', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );

		const { context } = selectSite( () => unmanageableSiteState, {
			path: CHECKOUT_PATH,
			pathname: CHECKOUT_PATH,
		} );

		await vi.advanceTimersByTimeAsync( 0 );

		expect( context.primary.props ).toEqual( {
			title: "You don't have access to that site",
			line: 'Only administrators on this site can make new purchases.',
			action: 'Select a different site',
			actionURL: '/sites',
			secondaryAction: 'Log in with a different account',
			secondaryActionCallback: expect.any( Function ),
		} );
	} );

	it( 'should show the "might not have permission" line on renewals, since non-admins can renew', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );
		const renewalPath = `/checkout/jetpack_growth_yearly/renew/1234/${ SITE_SLUG }`;

		const { context } = selectSite( () => unmanageableSiteState, {
			path: renewalPath,
			pathname: renewalPath,
		} );

		await vi.advanceTimersByTimeAsync( 0 );

		expect( context.primary.props ).toEqual( {
			title: "You don't have access to that site",
			line: 'You might not have permission to view this site, or it may not exist. Select a different site to continue.',
			action: 'Select a different site',
			actionURL: '/sites',
			secondaryAction: 'Log in with a different account',
			secondaryActionCallback: expect.any( Function ),
		} );
	} );

	it( 'should keep the standard page at checkout in a support session', async () => {
		respondWithSite( { site_owner: USER_ID + 1 } );

		const { context } = selectSite(
			() => ( { ...unmanageableSiteState, support: SESSION_ACTIVE } ),
			{ path: CHECKOUT_PATH, pathname: CHECKOUT_PATH }
		);

		await vi.advanceTimersByTimeAsync( 0 );

		expect( context.primary.props ).toEqual( {
			title: "You don't have access to that site",
			line: 'You might not have permission to view this site, or it may not exist. Select a different site to continue.',
			action: 'Select a different site',
			actionURL: '/sites',
		} );
	} );

	it( 'should not retry an unlinked checkout, which ignores the site it finds', async () => {
		const checkoutPath = `/checkout/${ SITE_SLUG }/jetpack_security_t1_yearly`;
		const { next } = selectSite( () => unmanageableSiteState, {
			path: checkoutPath,
			pathname: checkoutPath,
			query: { unlinked: '1' },
		} );

		await vi.advanceTimersByTimeAsync( LONGER_THAN_THE_WHOLE_BACKOFF );

		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( next ).not.toHaveBeenCalled();
		// It settled on its redirect straight away instead of waiting out the backoff.
		expect( page.redirect ).toHaveBeenCalled();
	} );

	it( 'should authorize an unlinked checkout in the fetched WordPress directory', async () => {
		const adminUrl = `https://${ SITE_SLUG }/wordpress/wp-admin/`;
		respondWithSite( {
			URL: `https://${ SITE_SLUG }`,
			meta: { links: { xmlrpc: `https://${ SITE_SLUG }/wordpress/xmlrpc.php` } },
		} );
		const navigate = vi.spyOn( navigation, 'navigate' ).mockImplementation( () => {} );
		const checkoutPath = `/checkout/${ SITE_SLUG }/jetpack_videopress`;
		const { next } = selectSite( () => unmanageableSiteState, {
			path: `${ checkoutPath }?unlinked=1`,
			pathname: checkoutPath,
			query: { unlinked: '1' },
		} );

		await vi.advanceTimersByTimeAsync( 0 );

		expect( navigate ).toHaveBeenCalledTimes( 1 );
		const redirectUrl = new URL( navigate.mock.calls[ 0 ][ 0 ] );
		expect( redirectUrl.origin + redirectUrl.pathname ).toBe( adminUrl );
		expect( redirectUrl.searchParams.get( 'dest_url' ) ).toBe(
			`${ window.origin }${ checkoutPath }`
		);
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'should give up retrying once the backoff is exhausted', async () => {
		const { next } = selectSite( () => unmanageableSiteState );

		await vi.advanceTimersByTimeAsync( LONGER_THAN_THE_WHOLE_BACKOFF );

		expect( requestSite ).toHaveBeenCalledTimes( REQUESTS_WHEN_EXHAUSTED );
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'should stop retrying when the user navigates away', async () => {
		const { next } = selectSite( () => unmanageableSiteState );

		await vi.advanceTimersByTimeAsync( 0 );
		page.current = '/reader';
		await vi.advanceTimersByTimeAsync( LONGER_THAN_THE_WHOLE_BACKOFF );

		expect( requestSite ).toHaveBeenCalledTimes( 1 );
		expect( next ).not.toHaveBeenCalled();
	} );

	it( 'should not select the site when the user navigates away mid-request', async () => {
		let state = unmanageableSiteState;
		const { next, context } = selectSite( () => state );

		// The in-flight request comes back with a perfectly selectable site.
		state = manageableSiteState;
		page.current = '/reader';
		await vi.advanceTimersByTimeAsync( LONGER_THAN_THE_WHOLE_BACKOFF );

		expect( next ).not.toHaveBeenCalled();
		expect( context.store.getActions() ).toEqual( [] );
	} );
} );

describe( 'redirectToPrimary', () => {
	it( 'should redirect to section with the specified site', () => {
		const path = '/path';
		const siteFragment = 'site';
		const query = 'a=b';
		const spy = vi.spyOn( page, 'redirect' ).mockImplementation( () => {} );

		redirectToPrimary( { pathname: `${ path }/no-site`, querystring: query }, siteFragment );

		expect( spy ).toHaveBeenCalledWith( `${ path }/site?${ query }` );

		spy.mockRestore();
	} );
} );

describe( 'siteSelection — site fetch failure fallback', () => {
	// Flush only the microtask queue (the middleware's promise chain), never a macrotask.
	// `page.redirect` schedules its real `page.replace` on a timer; pumping setTimeout here
	// would let that leaked navigation fire and tear down the jsdom document mid-test.
	const flushPromises = async () => {
		for ( let i = 0; i < 10; i++ ) {
			await Promise.resolve();
		}
	};

	// Simulates a fresh page load where the site fetch fails: the store has no
	// matching site (empty `sites.items`, so `getSiteId` returns null) and
	// requestSite rejects, so `freshSiteId` ends up falsy and the middleware
	// reaches its fallback branch.
	const buildContext = ( { path, pathname, querystring, siteFragment, selectedSiteId = null } ) => {
		const store = mockStore( {
			currentUser: { id: 12345, user: { site_count: 3, visible_site_count: 2 } },
			sites: { items: {} },
			ui: { selectedSiteId },
		} );
		const context = {
			store,
			params: { site: siteFragment },
			path,
			pathname,
			querystring,
			query: {},
			section: { enableNoSites: false },
		};
		// The fetch callback bails out early if the user has navigated away, so
		// pin the current route to this context's path.
		page.current = context.path;
		return context;
	};

	let redirect;

	beforeEach( () => {
		requestSite.mockReturnValue( () =>
			Promise.reject( new Error( 'intermittent site fetch failure' ) )
		);
		redirect = vi.spyOn( page, 'redirect' ).mockImplementation( () => {} );
		// `page.redirect` schedules a real `page.replace` on a timer; neutralize it so a
		// leaked navigation cannot tear down the jsdom document while promises flush.
		vi.spyOn( page, 'replace' ).mockImplementation( () => {} );
	} );

	afterEach( () => {
		vi.restoreAllMocks();
		page.current = '';
	} );

	it( 'does not strip the site slug on a checkout renewal URL when the site fetch fails', async () => {
		const siteFragment = 'ecommercesite.wpcomstaging.com';
		const pathname = `/checkout/ecommerce-bundle/renew/1252758/${ siteFragment }`;
		const querystring = 'cancel_to=%2Fplans&redirect_to=%2Fplans';
		const context = buildContext( {
			path: `${ pathname }?${ querystring }`,
			pathname,
			querystring,
			siteFragment,
		} );
		const next = vi.fn();

		siteSelection( context, next );
		await flushPromises();

		expect( redirect ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'clears a stale selectedSiteId before rendering checkout when the site fetch fails', async () => {
		const siteFragment = 'ecommercesite.wpcomstaging.com';
		const pathname = `/checkout/ecommerce-bundle/renew/1252758/${ siteFragment }`;
		const querystring = 'cancel_to=%2Fplans&redirect_to=%2Fplans';
		const context = buildContext( {
			path: `${ pathname }?${ querystring }`,
			pathname,
			querystring,
			siteFragment,
			// A prior SPA navigation left an unrelated site selected.
			selectedSiteId: 999,
		} );
		const next = vi.fn();

		siteSelection( context, next );
		await flushPromises();

		expect( context.store.getActions() ).toContainEqual( {
			type: SELECTED_SITE_SET,
			siteId: null,
		} );
		expect( redirect ).not.toHaveBeenCalled();
		expect( next ).toHaveBeenCalledTimes( 1 );
	} );

	it( 'redirects to the slug-less all-sites path on a non-checkout route when the site fetch fails', async () => {
		const siteFragment = 'ecommercesite.wpcomstaging.com';
		const pathname = `/stats/day/${ siteFragment }`;
		const querystring = 'a=b';
		const context = buildContext( {
			path: `${ pathname }?${ querystring }`,
			pathname,
			querystring,
			siteFragment,
		} );
		const next = vi.fn();

		siteSelection( context, next );
		await flushPromises();

		expect( redirect ).toHaveBeenCalledWith( `/stats/day?${ querystring }` );
		expect( next ).not.toHaveBeenCalled();
	} );
} );

describe( 'noSite', () => {
	// Only a user with sites reaches siteSelection, so that is the state worth testing.
	const stateWithSites = {
		currentUser: { id: 7, user: { site_count: 2, visible_site_count: 2 }, capabilities: {} },
		sites: { items: {} },
		ui: { selectedSiteId: null },
	};

	// The dotted slug makes `getSiteFragment` see a site, so without the
	// `isWpcomCheckoutFlow` exception this would fall through to the site selector.
	it( 'lets the WordPress.com siteless checkout route through without a site', () => {
		const pathname = '/checkout/wpcom/a.product';
		const next = vi.fn();
		const store = mockStore( stateWithSites );

		noSite( { store, path: pathname, pathname, params: {}, query: {}, section: {} }, next );

		expect( next ).toHaveBeenCalled();
		expect( store.getActions() ).toContainEqual( expect.objectContaining( { siteId: null } ) );
	} );

	it( 'lets the Studio checkout route through without a site', () => {
		const pathname = '/checkout/studio/a.product';
		const next = vi.fn();
		const store = mockStore( stateWithSites );

		noSite( { store, path: pathname, pathname, params: {}, query: {}, section: {} }, next );

		expect( next ).toHaveBeenCalled();
		expect( store.getActions() ).toContainEqual( expect.objectContaining( { siteId: null } ) );
	} );
} );
