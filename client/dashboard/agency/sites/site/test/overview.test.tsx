/**
 * @vitest-environment jsdom
 */

import { activeAgencyQuery, siteBySlugQuery } from '@automattic/api-queries';
import { QueryClient } from '@tanstack/react-query';
import { screen } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { render } from '../../../../test-utils';
import AgencySiteOverview from '../overview';
import type { Agency, AgencySite, Site } from '@automattic/api-core';

const API = 'https://public-api.wordpress.com';
const SITE_SLUG = 'example.wpcomstaging.com';

const mockAgencySite = {
	blog_id: 1,
	url: 'https://example.wpcomstaging.com',
	blogname: 'Example site',
} as unknown as AgencySite;

vi.mock( '../../../../app-a4a/routes/sites/site/route', async () => ( {
	...( await vi.importActual< typeof import( '../../../../app-a4a/routes/sites/site/route' ) >(
		'../../../../app-a4a/routes/sites/site/route'
	) ),
	agencySiteRoute: {
		useParams: () => ( { siteSlug: 'example.wpcomstaging.com' } ),
		useLoaderData: () => mockAgencySite,
	},
} ) );

function renderOverview( { role, manageOptions }: { role: string; manageOptions: boolean } ) {
	const queryClient = new QueryClient( {
		defaultOptions: { queries: { retry: false, staleTime: Infinity } },
	} );
	queryClient.setQueryData( siteBySlugQuery( SITE_SLUG ).queryKey, {
		ID: 1,
		slug: SITE_SLUG,
		name: 'Example site',
		capabilities: { manage_options: manageOptions },
	} as unknown as Site );
	queryClient.setQueryData( activeAgencyQuery().queryKey, {
		id: 5,
		user: { role, capabilities: [] },
	} as unknown as Agency );

	return render( <AgencySiteOverview />, { queryClient } );
}

describe( '<AgencySiteOverview>', () => {
	test( 'asks a team member without access to request it', async () => {
		renderOverview( { role: 'a4a_manager', manageOptions: false } );

		expect( await screen.findByText( 'Request WP-Admin access' ) ).toBeVisible();
		expect( screen.getByRole( 'link', { name: /Learn more/ } ) ).toHaveAttribute(
			'href',
			expect.stringContaining( '#allowing-team-members-to-access-wp-admin' )
		);
	} );

	test( 'shows the site to the agency owner', async () => {
		const api = nock( API ).persist();
		api
			.get( '/rest/v1.1/sites/1/media-storage' )
			.reply( 200, { max_storage_bytes: 1000, storage_used_bytes: 100 } );
		api
			.get( '/rest/v1.4/sites/1/plans' )
			.query( true )
			.reply( 200, {
				plans: { 1: { current_plan: true, original_price: { amount: 0 }, cost_overrides: [] } },
			} );
		api.get( '/rest/v1.2/upgrades' ).query( { site: 1 } ).reply( 200, [] );
		api
			.get( '/wpcom/v2/agency/blog/1' )
			.query( true )
			.reply( 404, { code: 'not_found', message: 'The site has no agency.' } );
		api
			.get( '/wpcom/v2/sites/1/activity' )
			.query( true )
			.reply( 200, { current: { orderedItems: [] } } );
		renderOverview( { role: 'a4a_administrator', manageOptions: false } );

		expect( await screen.findByRole( 'heading', { level: 1 } ) ).toBeVisible();
		expect( screen.queryByText( 'Request WP-Admin access' ) ).not.toBeInTheDocument();
	} );
} );
