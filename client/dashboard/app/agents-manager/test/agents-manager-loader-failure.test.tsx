/**
 * @vitest-environment jsdom
 */
import { omnibarSiteIdQuery, readTeamsQuery, siteByIdQuery } from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { render, queryClient } from '../../../test-utils';
import { maybeReloadForChunkError } from '../../chunk-load-recovery';
import AgentsManagerLoader from '../agents-manager-loader';
import useShouldLoadAgentsManager from '../use-should-load-agents-manager';
import type { Site } from '@automattic/api-core';

vi.mock( '../../chunk-load-recovery' );
vi.mock( '../use-should-load-agents-manager' );
vi.mock( '@automattic/agents-manager', () => {
	throw new Error( 'Loading chunk failed.' );
} );

const site = {
	ID: 123,
	slug: 'example.wordpress.com',
	URL: 'https://example.wordpress.com',
} as Site;

// `lazy()` caches the failed import, so this can't share a file with tests that load the chat.
test( 'keeps the page and tries to recover when the chat fails to load', async () => {
	vi.spyOn( console, 'error' ).mockImplementation( () => {} );
	vi.mocked( useShouldLoadAgentsManager ).mockReturnValue( {
		routeIsEnabled: true,
		isInternalOnly: false,
	} );
	queryClient.setQueryData( omnibarSiteIdQuery().queryKey, site.ID );
	queryClient.setQueryData( siteByIdQuery( site.ID ).queryKey, site );
	queryClient.setQueryData( readTeamsQuery().queryKey, { teams: [] } );
	nock( 'https://public-api.wordpress.com' )
		.get( `/rest/v1.1/sites/${ site.ID }` )
		.query( true )
		.reply( 200, site );

	render(
		<>
			<main>Site overview</main>
			<AgentsManagerLoader pathname="/sites/example.wordpress.com" />
		</>,
		{ queryClient }
	);

	await waitFor( () => expect( maybeReloadForChunkError ).toHaveBeenCalledTimes( 1 ) );
	// The boundary reports the error once it has replaced the chat.
	await waitFor( () => expect( console.error ).toHaveBeenCalled() );
	expect( screen.getByText( 'Site overview' ) ).toBeVisible();
} );
