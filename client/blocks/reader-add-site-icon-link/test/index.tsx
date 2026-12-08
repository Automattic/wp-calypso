/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import ReaderAddSiteIconLink from '../index';

const SITE_ID = 123;

function stateFor( {
	canManage,
	icon,
}: {
	canManage: boolean;
	icon?: { media_id?: number; img: string };
} ) {
	return {
		currentUser: { capabilities: { [ SITE_ID ]: { manage_options: canManage } } },
		sites: {
			items: {
				[ SITE_ID ]: {
					ID: SITE_ID,
					URL: 'https://example.com',
					icon,
					options: { admin_url: 'https://example.com/wp-admin/' },
				},
			},
		},
	};
}

describe( 'ReaderAddSiteIconLink', () => {
	it( "links a manager of a site with no icon to wp-admin's General settings", () => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( { canManage: true } ),
		} );

		expect( screen.getByRole( 'link', { name: 'Add a site icon' } ) ).toHaveAttribute(
			'href',
			'https://example.com/wp-admin/options-general.php'
		);
	} );

	it( 'shows nothing to someone who cannot manage the site', () => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( { canManage: false } ),
		} );

		expect( screen.queryByRole( 'link', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows nothing when the site already has its own icon', () => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( {
				canManage: true,
				icon: { media_id: 77, img: 'https://example.com/icon.png' },
			} ),
		} );

		expect( screen.queryByRole( 'link', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it( 'shows nothing when the site has an icon image but no media id', () => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( {
				canManage: true,
				icon: { img: 'https://example.com/blavatar.png' },
			} ),
		} );

		expect( screen.queryByRole( 'link', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );
} );
