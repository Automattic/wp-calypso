/**
 * @vitest-environment jsdom
 */
import { browserLocation } from '@automattic/calypso-url';
import { vi } from 'vitest';
import { dashboardLink } from 'calypso/dashboard/utils/link';
import { requestSite } from 'calypso/state/sites/actions';
import { getLoggedInLandingPage, goToLandingPage } from '../index';

vi.mock( 'calypso/state/sites/actions', () => ( { requestSite: vi.fn() } ) );

// The resolver's own thunks only fetch data that these fixtures already provide,
// so a no-op dispatch matches how the state would look once they resolved.
function createStore( state ) {
	return { getState: vi.fn( () => state ), dispatch: vi.fn() };
}

describe( 'getLoggedInLandingPage', () => {
	beforeEach( () => {
		requestSite.mockReset();
	} );

	test( 'user with no sites goes to Sites Dashboard', async () => {
		const state = { currentUser: { id: 1 }, sites: { items: {} }, ui: {} };

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			dashboardLink( '/sites' )
		);
	} );

	test( 'user with a primary site but no permissions goes to day stats', async () => {
		const state = {
			currentUser: { id: 1, capabilities: { 1: {} }, user: { primary_blog: 1 } },
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			'/stats/day/test.wordpress.com'
		);
	} );

	test( 'user with a primary site and edit permissions goes to My Home', async () => {
		const state = {
			currentUser: { id: 1, capabilities: { 1: { edit_posts: true } }, user: { primary_blog: 1 } },
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			'/home/test.wordpress.com'
		);
	} );

	test( 'user with a Jetpack site set as their primary site goes to day stats', async () => {
		const state = {
			currentUser: { id: 1, capabilities: { 1: { edit_posts: true } }, user: { primary_blog: 1 } },
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.jurassic.ninja',
						jetpack: true,
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			'/stats/day/test.jurassic.ninja'
		);
	} );

	test( 'user who opts in goes to sites page', async () => {
		const state = {
			currentUser: {
				id: 1,
				capabilities: { 1: { edit_posts: true } },
				user: { primary_blog: 1, site_count: 2 },
			},
			preferences: {
				localValues: {
					'sites-landing-page': { useSitesAsLandingPage: true, updatedAt: 1111 },
					'reader-landing-page': { useReaderAsLandingPage: false, updatedAt: 1111 },
				},
			},
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
					},
					2: {
						ID: 2,
						URL: 'https://test.jurassic.ninja',
						jetpack: true,
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			dashboardLink( '/sites' )
		);
	} );

	test( 'user who opts in goes to reader page', async () => {
		const state = {
			currentUser: {
				id: 1,
				capabilities: { 1: { edit_posts: true } },
				user: { primary_blog: 1, site_count: 2 },
			},
			preferences: {
				localValues: {
					'sites-landing-page': { useSitesAsLandingPage: false, updatedAt: 1111 },
					'reader-landing-page': { useReaderAsLandingPage: true, updatedAt: 1111 },
				},
			},
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
					},
					2: {
						ID: 2,
						URL: 'https://test.jurassic.ninja',
						jetpack: true,
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe( '/reader' );
	} );

	test( 'user with a primary site using the Classic interface goes to WP Admin Dashboard', async () => {
		const state = {
			currentUser: {
				id: 1,
				capabilities: { 1: { edit_posts: true } },
				user: { primary_blog: 1 },
			},
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
						options: {
							wpcom_admin_interface: 'wp-admin',
							admin_url: 'https://test.wordpress.com/wp-admin/',
						},
					},
				},
			},
		};

		await expect( getLoggedInLandingPage( createStore( state ) ) ).resolves.toBe(
			'https://test.wordpress.com/wp-admin/'
		);
	} );

	describe( 'with an Atomic primary site using the Classic interface', () => {
		const site = {
			ID: 1,
			URL: 'https://example.com',
			slug: 'example.com',
			jetpack: true,
			capabilities: { edit_posts: true, manage_options: true },
			options: {
				is_wpcom_atomic: true,
				is_automated_transfer: true,
				wpcom_admin_interface: 'wp-admin',
				admin_url: 'https://example.com/wp-admin/',
			},
		};
		const unreachableSite = {
			...site,
			__inaccessible_jetpack_error: new Error( 'The Jetpack site is inaccessible' ),
		};

		// Runs the resolver's thunks, with `requestSite` resolving to the given site.
		function createStoreWithRequest( requestedSite, { isCached } ) {
			const state = {
				currentUser: {
					id: 1,
					capabilities: { 1: site.capabilities },
					user: { primary_blog: 1 },
				},
				preferences: { remoteValues: {} },
				ui: {},
				sites: { items: isCached ? { 1: site } : {} },
			};
			requestSite.mockReturnValue( async () => {
				state.sites = { items: { 1: site } };
				return requestedSite;
			} );
			const store = {
				getState: () => state,
				dispatch: ( action ) => action( store.dispatch, store.getState ),
			};
			return store;
		}

		test.each( [
			[ 'fetched now', false ],
			[ 'already in state', true ],
		] )( 'goes to the Dashboard when a site %s is unreachable', async ( _, isCached ) => {
			const store = createStoreWithRequest( unreachableSite, { isCached } );

			await expect( getLoggedInLandingPage( store ) ).resolves.toBe(
				dashboardLink( '/sites/example.com' )
			);
			expect( requestSite ).toHaveBeenCalledTimes( 1 );
		} );

		test( 'goes to WP Admin when the site responds', async () => {
			const store = createStoreWithRequest( site, { isCached: true } );

			await expect( getLoggedInLandingPage( store ) ).resolves.toBe(
				'https://example.com/wp-admin/'
			);
		} );

		test( 'goes to WP Admin when the user cannot manage the unreachable site', async () => {
			const store = createStoreWithRequest(
				{ ...unreachableSite, capabilities: { edit_posts: true } },
				{ isCached: true }
			);

			await expect( getLoggedInLandingPage( store ) ).resolves.toBe(
				'https://example.com/wp-admin/'
			);
		} );
	} );
} );

describe( 'goToLandingPage', () => {
	afterEach( () => {
		vi.restoreAllMocks();
	} );

	test( 'routes relative destinations through the supplied navigator', async () => {
		const state = {
			currentUser: { id: 1, capabilities: { 1: { edit_posts: true } }, user: { primary_blog: 1 } },
			ui: {},
			sites: { items: { 1: { ID: 1, URL: 'https://test.wordpress.com' } } },
		};
		const navigate = vi.fn();

		await goToLandingPage( createStore( state ), navigate );

		expect( navigate ).toHaveBeenCalledWith( '/home/test.wordpress.com' );
	} );

	test( 'sends absolute wp-admin destinations through a full page load', async () => {
		const state = {
			currentUser: { id: 1, capabilities: { 1: { edit_posts: true } }, user: { primary_blog: 1 } },
			ui: {},
			sites: {
				items: {
					1: {
						ID: 1,
						URL: 'https://test.wordpress.com',
						options: {
							wpcom_admin_interface: 'wp-admin',
							admin_url: 'https://test.wordpress.com/wp-admin/',
						},
					},
				},
			},
		};
		vi.spyOn( browserLocation, 'assign' ).mockImplementation( () => {} );
		const navigate = vi.fn();

		await goToLandingPage( createStore( state ), navigate );

		expect( browserLocation.assign ).toHaveBeenCalledWith( 'https://test.wordpress.com/wp-admin/' );
		expect( navigate ).not.toHaveBeenCalled();
	} );
} );
