/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import jetpack from 'calypso/state/jetpack/reducer';
import { reducer as ui } from 'calypso/state/ui/reducer';
import { renderWithProvider } from 'calypso/test-helpers/testing-library';
import JetpackSiteStats from '../jetpack-site-stats';

const siteId = 123;

function render( { statsModuleActive } ) {
	const initialState = {
		ui: { selectedSiteId: siteId },
		sites: {
			items: {
				[ siteId ]: {
					ID: siteId,
					jetpack: true,
					options: { admin_url: 'https://example.com/wp-admin/' },
					capabilities: { manage_options: true },
				},
			},
		},
		jetpack: {
			modules: { items: { [ siteId ]: { stats: { active: statsModuleActive } } } },
		},
	};
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );

	return renderWithProvider( <JetpackSiteStats handleAutosavingToggle={ () => () => {} } />, {
		initialState,
		queryClient,
		reducers: { jetpack, ui },
	} );
}

describe( 'JetpackSiteStats', () => {
	beforeEach( () => {
		nock( 'https://public-api.wordpress.com' )
			.persist()
			.get( `/wp/v2/sites/${ siteId }/settings` )
			.query( true )
			.reply( 200, { jetpack_premium_analytics_enabled: false } )
			.get( `/rest/v1.1/sites/${ siteId }/roles` )
			.query( true )
			.reply( 200, [] );
	} );

	afterEach( () => {
		nock.cleanAll();
	} );

	test( 'links to Stats in wp-admin when the Stats module is on', async () => {
		render( { statsModuleActive: true } );

		await waitFor( () =>
			expect( screen.getByRole( 'link', { name: 'View your site stats' } ) ).toHaveAttribute(
				'href',
				'https://example.com/wp-admin/admin.php?page=stats'
			)
		);
	} );

	test( 'hides the Stats link when the Stats module is off, since wp-admin has no Stats page then', () => {
		render( { statsModuleActive: false } );

		expect( screen.queryByText( 'View your site stats' ) ).not.toBeInTheDocument();
	} );
} );
