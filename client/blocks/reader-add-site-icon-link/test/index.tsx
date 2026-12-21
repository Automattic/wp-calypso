/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { ReaderAddSiteIconLink } from '../index';

const SITE_ID = 123;

function stateFor( {
	canManage,
	icon,
	requestingAll = false,
}: {
	canManage: boolean;
	icon?: { media_id?: number; img?: string };
	requestingAll?: boolean;
} ) {
	return {
		currentUser: { capabilities: { [ SITE_ID ]: { manage_options: canManage } } },
		sites: {
			requestingAll,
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

	it( 'waits for the fresh site list before showing the link', () => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( { canManage: true, requestingAll: true } ),
		} );

		expect( screen.queryByRole( 'link', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );

	it.each( [
		[ 'a media id but no image yet, as after a site icon save', { media_id: 77 } ],
		[ 'an image but no media id, as with older blavatars', { img: 'https://example.com/b.png' } ],
	] )( 'shows nothing when the site has an icon with %s', ( _, icon ) => {
		renderWithProvider( <ReaderAddSiteIconLink siteId={ SITE_ID } />, {
			initialState: stateFor( { canManage: true, icon } ),
		} );

		expect( screen.queryByRole( 'link', { name: 'Add a site icon' } ) ).not.toBeInTheDocument();
	} );
} );
