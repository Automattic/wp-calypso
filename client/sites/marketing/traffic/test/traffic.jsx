/**
 * @vitest-environment jsdom
 */
import { act, screen } from '@testing-library/react';
import { applyMiddleware, createStore } from 'redux';
import { thunk } from 'redux-thunk';
import { vi } from 'vitest';
import wpcom from 'calypso/lib/wp';
import initialReducer from 'calypso/state/reducer';
import isJetpackSeoPageAvailable from 'calypso/state/selectors/is-jetpack-seo-page-available';
import siteSettings from 'calypso/state/site-settings/reducer';
import { receiveSites } from 'calypso/state/sites/actions';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import Traffic, { getBlazeAdvertisingUrl, shouldShowBlazeAdvertisingOption } from '../traffic';

vi.mock( 'calypso/lib/wp', () => ( { default: { site: vi.fn() } } ) );
vi.mock( 'calypso/my-sites/site-settings/wrap-settings-form', () => ( {
	default: () => ( Form ) => Form,
} ) );
vi.mock( 'calypso/my-sites/advertising/useAdvertisingUrl', () => ( { default: () => '' } ) );
vi.mock( 'calypso/components/async-load', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/document-head', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/data/query-jetpack-modules', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/inline-support-link', () => ( { default: () => null } ) );
vi.mock( 'calypso/components/jetpack/jetpack-footer', () => ( { default: () => null } ) );
vi.mock( 'calypso/lib/analytics/page-view-tracker', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/site-settings/analytics/form-google-analytics', () => ( {
	default: () => null,
} ) );
vi.mock( 'calypso/my-sites/site-settings/jetpack-dev-mode-notice', () => ( {
	default: () => null,
} ) );
vi.mock( 'calypso/my-sites/site-settings/jetpack-site-stats', () => ( {
	default: () => <div>Stats card</div>,
} ) );
vi.mock( 'calypso/my-sites/site-settings/seo-settings/help', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/site-settings/seo-settings/site-verification', () => ( {
	default: () => null,
} ) );
vi.mock( 'calypso/my-sites/site-settings/shortlinks', () => ( { default: () => null } ) );
vi.mock( 'calypso/my-sites/site-settings/sitemaps', () => ( { default: () => null } ) );

const siteId = 123;

const getState = ( {
	adminMenu,
	canBlaze,
	isComingSoon = false,
	isSiteKnown = true,
	siteSettingsComingSoon = false,
} ) => {
	const site = {
		ID: siteId,
		URL: 'https://example.wordpress.com',
		is_coming_soon: isComingSoon,
		options: {
			can_blaze: canBlaze,
			is_wpcom_simple: true,
		},
	};

	return {
		adminMenu: {
			menus: adminMenu ? { [ siteId ]: adminMenu } : {},
		},
		sites: {
			items: isSiteKnown ? { [ siteId ]: site } : {},
		},
		siteSettings: {
			items: {
				[ siteId ]: {
					wpcom_coming_soon: siteSettingsComingSoon ? 1 : 0,
				},
			},
		},
	};
};

describe( 'shouldShowBlazeAdvertisingOption', () => {
	test( 'returns true when the site can use Blaze', () => {
		const state = getState( { canBlaze: true } );

		expect( shouldShowBlazeAdvertisingOption( state, siteId ) ).toBe( true );
	} );

	test( 'returns true when the site is coming soon', () => {
		const state = getState( { canBlaze: false, isComingSoon: true } );

		expect( shouldShowBlazeAdvertisingOption( state, siteId ) ).toBe( true );
	} );

	test( 'returns true when site settings identify the site as coming soon', () => {
		const state = getState( {
			canBlaze: false,
			isSiteKnown: false,
			siteSettingsComingSoon: true,
		} );

		expect( shouldShowBlazeAdvertisingOption( state, siteId ) ).toBe( true );
	} );

	test( 'returns false when the site cannot use Blaze and is not coming soon', () => {
		const state = getState( { canBlaze: false } );

		expect( shouldShowBlazeAdvertisingOption( state, siteId ) ).toBe( false );
	} );
} );

describe( 'getBlazeAdvertisingUrl', () => {
	test( 'returns the Calypso Advertising route when the site slug is available', () => {
		expect(
			getBlazeAdvertisingUrl( {
				siteSlug: 'example.wordpress.com',
				wpAdminAdvertisingUrl: 'https://example.wordpress.com/wp-admin/tools.php?page=advertising',
			} )
		).toBe( '/advertising/example.wordpress.com' );
	} );

	test( 'returns the wp-admin Advertising URL as a fallback', () => {
		const wpAdminAdvertisingUrl =
			'https://example.wordpress.com/wp-admin/tools.php?page=advertising';

		expect(
			getBlazeAdvertisingUrl( {
				siteSlug: null,
				wpAdminAdvertisingUrl,
			} )
		).toBe( wpAdminAdvertisingUrl );
	} );
} );

describe( 'isJetpackSeoPageAvailable', () => {
	const getJetpackMenu = ( childSlugs ) => [
		{ slug: 'index-php', children: [ { parent: 'index.php', slug: 'index-php' } ] },
		{
			slug: 'jetpack',
			children: childSlugs.map( ( slug ) => ( { parent: 'jetpack', slug } ) ),
		},
	];

	test( 'returns true when the admin menu lists the Jetpack SEO page', () => {
		const state = getState( { adminMenu: getJetpackMenu( [ 'stats', 'jetpack-seo' ] ) } );

		expect( isJetpackSeoPageAvailable( state, siteId ) ).toBe( true );
	} );

	test( 'returns false when the admin menu does not list the Jetpack SEO page', () => {
		const state = getState( { adminMenu: getJetpackMenu( [ 'stats' ] ) } );

		expect( isJetpackSeoPageAvailable( state, siteId ) ).toBe( false );
	} );

	test( 'returns false when the admin menu has not loaded', () => {
		const state = getState( {} );

		expect( isJetpackSeoPageAvailable( state, siteId ) ).toBe( false );
	} );
} );

describe( 'SiteSettingsTraffic', () => {
	test( 'requests the selected site again when the site list omits it', async () => {
		const site = {
			ID: siteId,
			URL: 'https://example.com',
			jetpack: true,
			options: {},
			capabilities: { manage_options: true },
		};
		let respond;
		const get = vi.fn( () => new Promise( ( resolve ) => ( respond = resolve ) ) );
		wpcom.site.mockReturnValue( { get } );

		const store = createStore(
			initialReducer.addReducer( [ 'siteSettings' ], siteSettings ).addReducer( [ 'ui' ], ui ),
			{
				currentUser: { capabilities: { [ siteId ]: site.capabilities } },
				sites: { items: { [ siteId ]: site } },
				ui: { selectedSiteId: siteId },
			},
			applyMiddleware( thunk )
		);
		renderWithProvider( <Traffic />, { store } );
		expect( screen.getByText( 'Stats card' ) ).toBeVisible();
		expect( get ).not.toHaveBeenCalled();

		act( () => store.dispatch( receiveSites( [] ) ) );
		expect( screen.queryByText( 'Stats card' ) ).not.toBeInTheDocument();
		expect( get ).toHaveBeenCalledTimes( 1 );

		await act( async () => respond( site ) );
		expect( screen.getByText( 'Stats card' ) ).toBeVisible();
	} );
} );
