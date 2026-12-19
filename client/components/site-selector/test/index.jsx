/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import preferences from 'calypso/state/preferences/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import SiteSelector from '../index';

const createSite = ( ID, name, domain ) => ( {
	ID,
	name,
	title: name,
	URL: `https://${ domain }`,
	domain,
	slug: domain,
	options: {},
} );

const externalSite = createSite( 55205124, 'External Site', 'external.wordpress.com' );
const reduxSite = {
	...createSite( 10001, 'Redux Site', 'reduxsite.wordpress.com' ),
	visible: true,
};

const emptyReduxSitesState = {
	currentUser: {
		id: 42,
		user: { ID: 42, site_count: 0, visible_site_count: 0 },
		capabilities: {},
	},
	sites: {
		items: null,
		requestingAll: false,
		hasAllSitesList: false,
		domains: { items: {}, requesting: {} },
		plans: {},
	},
	ui: {},
	preferences: { remoteValues: {} },
};

function renderSelector( uiElement, initialState = emptyReduxSitesState ) {
	return renderWithProvider( uiElement, {
		initialState,
		reducers: { ui, preferences },
	} );
}

describe( 'SiteSelector', () => {
	test( 'renders external sites and enables search when Redux sites are empty', () => {
		renderSelector( <SiteSelector sites={ [ externalSite ] } /> );

		expect( screen.getByText( 'External Site' ) ).toBeVisible();
		expect( screen.getByText( 'external.wordpress.com' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox' ) ).toBeEnabled();
	} );

	test( 'falls back to Redux sites when sites prop is omitted', () => {
		renderSelector( <SiteSelector />, {
			...emptyReduxSitesState,
			currentUser: {
				id: 42,
				user: { ID: 42, site_count: 1, visible_site_count: 1 },
				capabilities: {},
			},
			sites: {
				...emptyReduxSitesState.sites,
				items: {
					[ reduxSite.ID ]: reduxSite,
				},
				hasAllSitesList: true,
			},
		} );

		expect( screen.getByText( 'Redux Site' ) ).toBeVisible();
		expect( screen.getByText( 'reduxsite.wordpress.com' ) ).toBeVisible();
		expect( screen.getByRole( 'searchbox' ) ).toBeEnabled();
	} );
} );
