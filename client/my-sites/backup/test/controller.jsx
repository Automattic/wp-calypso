/**
 * @vitest-environment jsdom
 */

import { screen } from '@testing-library/react';
import documentHead from 'calypso/state/document-head/reducer';
import ui from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import { showJetpackIsDisconnected } from '../controller';

const SITE_ID = 123;

const siteState = ( isAtomic ) => ( {
	ui: { selectedSiteId: SITE_ID },
	sites: {
		items: {
			[ SITE_ID ]: {
				ID: SITE_ID,
				URL: 'https://example.wpcomstaging.com',
				jetpack: true,
				options: {
					admin_url: 'https://example.wpcomstaging.com/wp-admin/',
					is_automated_transfer: isAtomic,
				},
			},
		},
	},
} );

const reducers = { ui, documentHead };

const disconnectedUpsell = ( initialState ) => {
	const context = { params: {}, store: { getState: () => initialState } };
	showJetpackIsDisconnected( context, () => {} );
	return context.primary.props.trueComponent;
};

describe( 'showJetpackIsDisconnected', () => {
	it( 'links an Atomic site to its WP Admin Jetpack screen after the site leaves state', () => {
		const upsell = disconnectedUpsell( siteState( true ) );

		renderWithProvider( upsell, {
			initialState: { ui: { selectedSiteId: SITE_ID }, sites: { items: {} } },
			reducers,
		} );

		expect(
			screen.getByText(
				'Jetpack can’t communicate with your site because your site isn’t connected.'
			)
		).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Reconnect Jetpack' } ) ).toHaveAttribute(
			'href',
			'https://example.wpcomstaging.com/wp-admin/admin.php?page=jetpack'
		);
		expect( screen.getByRole( 'link', { name: /I need help/ } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( 'jetpack.com/support' )
		);
	} );

	it( 'keeps the reconnect card for a self-hosted site', () => {
		const upsell = disconnectedUpsell( siteState( false ) );

		renderWithProvider( upsell, { initialState: siteState( false ), reducers } );

		expect( screen.getByText( 'Jetpack connection has failed' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: 'Reconnect Jetpack' } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( '/settings/disconnect-site/' )
		);
	} );
} );
