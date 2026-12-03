/**
 * @vitest-environment jsdom
 */

import { act, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { vi } from 'vitest';
import { receiveAdminMenu } from 'calypso/state/admin-menu/actions';
import adminMenuReducer from 'calypso/state/admin-menu/reducer';
import uiReducer from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import MonetizeRedirect from '../monetize-redirect';

const fetched = vi.hoisted( () => ( { menu: undefined as object[] | undefined } ) );

vi.mock( 'calypso/components/data/query-site-admin-menu', () => ( {
	default: function QuerySiteAdminMenu( { siteId }: { siteId: number } ) {
		const dispatch = useDispatch();
		useEffect( () => {
			if ( fetched.menu ) {
				dispatch( receiveAdminMenu( siteId, fetched.menu ) );
			}
		}, [ dispatch, siteId ] );
		return null;
	},
} ) );

const ADMIN = 'https://example.com/wp-admin/';
const MONETIZE = ADMIN + 'admin.php?page=jetpack-monetize';

const menuLinking = ( url: string ) => [
	{ slug: 'jetpack', url: ADMIN + 'admin.php?page=my-jetpack', children: [ { url } ] },
];

interface Site {
	jetpack: boolean;
	activeModules?: string[];
	// The menu this visit fetches, and the one Calypso restored from browser storage.
	menu?: object[];
	restoredMenu?: object[];
}

const render = (
	{ jetpack, activeModules = [], menu, restoredMenu }: Site,
	section?: string,
	hash = '',
	search = ''
) => {
	window.location.hash = hash;
	window.location.search = search;
	fetched.menu = menu;
	return renderWithProvider(
		<MonetizeRedirect section={ section } fallback={ <p>Earn page</p> } />,
		{
			initialState: {
				sites: {
					items: {
						1: {
							ID: 1,
							URL: 'https://example.com',
							slug: 'example.com',
							jetpack,
							options: {
								admin_url: ADMIN,
								active_modules: activeModules,
								site_intent: 'newsletter',
							},
						},
					},
				},
				ui: { selectedSiteId: 1 },
				adminMenu: {
					menus: restoredMenu ? { 1: restoredMenu } : {},
					groupsBySite: {},
					requesting: false,
				},
			},
			reducers: {
				ui: uiReducer,
				adminMenu: adminMenuReducer,
				// Module state the module check reads first; these sites report theirs in `active_modules`.
				jetpack: ( state = { modules: { items: {} } } ) => state,
			},
		}
	);
};

describe( 'MonetizeRedirect', () => {
	const originalLocation = window.location;
	const replace = vi.fn();

	beforeEach( () => {
		replace.mockClear();
		Object.defineProperty( window, 'location', {
			writable: true,
			value: { ...originalLocation, hash: '', search: '', replace },
		} );
	} );

	afterEach( () => {
		Object.defineProperty( window, 'location', { writable: true, value: originalLocation } );
		vi.useRealTimers();
	} );

	it.each( [
		[ 'Simple, menu links Monetize', { jetpack: false, menu: menuLinking( MONETIZE ) }, MONETIZE ],
		[
			'Simple, menu still links Earn',
			{ jetpack: false, menu: menuLinking( 'https://wordpress.com/earn/example.com' ) },
			null,
		],
		[
			'Simple, menu links another Monetize-prefixed page',
			{ jetpack: false, menu: menuLinking( MONETIZE + '-legacy' ) },
			null,
		],
		[
			'Simple, restored menu links Monetize but this visit fetches Earn',
			{
				jetpack: false,
				restoredMenu: menuLinking( MONETIZE ),
				menu: menuLinking( 'https://wordpress.com/earn/example.com' ),
			},
			null,
		],
		[ 'Jetpack, module on', { jetpack: true, activeModules: [ 'monetize' ] }, MONETIZE ],
		[ 'Jetpack, module off', { jetpack: true, activeModules: [ 'wordads' ] }, null ],
	] )( '%s', ( _, site, destination ) => {
		render( site );

		expect( replace.mock.calls ).toEqual( destination ? [ [ destination ] ] : [] );
		expect( Boolean( screen.queryByText( 'Earn page' ) ) ).toBe( destination === null );
	} );

	it.each( [
		[ undefined, '', MONETIZE ],
		[
			'payments',
			'#add-new-payment-plan',
			MONETIZE + '&p=%2F%3Ftab%3Dpayments#add-new-payment-plan',
		],
		[ 'paid-subscriptions', '', MONETIZE + '&p=%2F%3Ftab%3Dsubscribers' ],
		[ 'ads-earnings', '', MONETIZE + '&p=%2F%3Ftab%3Dads' ],
		[ 'ads-settings', '', MONETIZE + '&p=%2F%3Ftab%3Dsettings' ],
		[ 'refer-a-friend', '', MONETIZE ],
	] )( 'sends the %s section to its tab', ( section, hash, destination ) => {
		render( { jetpack: true, activeModules: [ 'monetize' ] }, section, hash );

		expect( replace ).toHaveBeenCalledWith( destination );
	} );

	it.each( [
		[
			'?stripe_connect_success=earn',
			MONETIZE + '&p=%2F%3Ftab%3Dpayments&stripe_connect_success=earn',
		],
		[
			'?page=other&p=%2Fx&stripe_connect_cancelled=1',
			MONETIZE + '&p=%2F%3Ftab%3Dpayments&stripe_connect_cancelled=1',
		],
		[ '?stripe_connect_success=launchpad', '/setup/newsletter/launchpad?siteSlug=example.com' ],
	] )( 'carries %s over', ( search, destination ) => {
		render( { jetpack: true, activeModules: [ 'monetize' ] }, 'payments', '', search );

		expect( replace ).toHaveBeenCalledWith( destination );
	} );

	it( 'shows the Earn page when a Simple site never gets its menu', () => {
		vi.useFakeTimers();
		render( { jetpack: false, restoredMenu: menuLinking( MONETIZE ) } );
		expect( screen.queryByText( 'Earn page' ) ).not.toBeInTheDocument();

		act( () => vi.advanceTimersByTime( 5000 ) );

		expect( screen.getByText( 'Earn page' ) ).toBeInTheDocument();
		expect( replace ).not.toHaveBeenCalled();
	} );
} );
