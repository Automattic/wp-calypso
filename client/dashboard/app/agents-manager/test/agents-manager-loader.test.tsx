/**
 * @vitest-environment jsdom
 */
import {
	omnibarAgentsManagerEnabledQuery,
	omnibarSiteIdQuery,
	readTeamsQuery,
	siteByIdQuery,
} from '@automattic/api-queries';
import { screen, waitFor } from '@testing-library/react';
import nock from 'nock';
import { vi } from 'vitest';
import { render, queryClient } from '../../../test-utils';
import AgentsManagerLoader from '../agents-manager-loader';
import useShouldLoadAgentsManager from '../use-should-load-agents-manager';
import type { Site } from '@automattic/api-core';

const { AgentsManager, importAttempts } = vi.hoisted( () => ( {
	AgentsManager: vi.fn(),
	importAttempts: { count: 0 },
} ) );

vi.mock( '../use-should-load-agents-manager' );
// Only the first import fails.
vi.mock( '@automattic/agents-manager', () => {
	importAttempts.count++;

	if ( importAttempts.count === 1 ) {
		throw new Error( 'Loading chunk failed.' );
	}

	return { __esModule: true, default: AgentsManager };
} );

const mockedUseShouldLoadAgentsManager = vi.mocked( useShouldLoadAgentsManager );
const siteId = 123;
const site = {
	ID: siteId,
	slug: 'example.wordpress.com',
	URL: 'https://example.wordpress.com',
} as Site;

describe( '<AgentsManagerLoader />', () => {
	beforeEach( () => {
		AgentsManager.mockImplementation( ( { isA11n }: { isA11n?: boolean } ) => (
			<div role="region" aria-label="Agents Manager" data-is-a11n={ String( isA11n ) } />
		) );
		queryClient.setQueryData( omnibarSiteIdQuery().queryKey, siteId );
		queryClient.setQueryData( siteByIdQuery( siteId ).queryKey, site );
		queryClient.setQueryData( readTeamsQuery().queryKey, {
			teams: [ { slug: 'a8c', title: 'Automattic' } ],
		} );
		nock( 'https://public-api.wordpress.com' )
			.get( `/rest/v1.1/sites/${ siteId }` )
			.query( true )
			.reply( 200, site );
	} );
	afterEach( () => vi.restoreAllMocks() );

	test( 'shows the chat when its first import fails', async () => {
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: true,
			isInternalOnly: false,
		} );

		render( <AgentsManagerLoader pathname="/sites/example.wordpress.com" />, { queryClient } );

		expect(
			await screen.findByRole( 'region', { name: 'Agents Manager' }, { timeout: 3000 } )
		).toBeVisible();
	} );

	test( 'publishes enabled eligibility for the independently mounted omnibar', async () => {
		const cancelQueries = vi.spyOn( queryClient, 'cancelQueries' );
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: true,
			isInternalOnly: true,
		} );

		render( <AgentsManagerLoader pathname="/sites/example.wordpress.com" />, {
			queryClient,
		} );

		expect( await screen.findByRole( 'region', { name: 'Agents Manager' } ) ).toBeVisible();
		await waitFor( () =>
			expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe( true )
		);
		expect( cancelQueries ).toHaveBeenCalledWith( {
			queryKey: omnibarAgentsManagerEnabledQuery().queryKey,
		} );
	} );

	test( 'tells the chat that the user is an Automattician', async () => {
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: true,
			isInternalOnly: true,
		} );

		render( <AgentsManagerLoader pathname="/sites/example.wordpress.com" />, { queryClient } );

		expect( await screen.findByRole( 'region', { name: 'Agents Manager' } ) ).toHaveAttribute(
			'data-is-a11n',
			'true'
		);
	} );

	test( 'keeps the page when the chat fails to load', async () => {
		vi.spyOn( console, 'error' ).mockImplementation( () => {} );
		AgentsManager.mockImplementation( () => {
			throw new Error( 'Loading chunk failed.' );
		} );
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: true,
			isInternalOnly: false,
		} );

		render(
			<>
				<main>Site overview</main>
				<AgentsManagerLoader pathname="/sites/example.wordpress.com" />
			</>,
			{ queryClient }
		);

		await waitFor( () => expect( AgentsManager ).toHaveBeenCalled() );
		expect( screen.getByText( 'Site overview' ) ).toBeVisible();
	} );

	test( 'publishes disabled eligibility outside the allowlist', async () => {
		mockedUseShouldLoadAgentsManager.mockReturnValue( {
			routeIsEnabled: false,
			isInternalOnly: false,
		} );

		const { container } = render( <AgentsManagerLoader pathname="/sites" />, { queryClient } );

		expect( container ).toBeEmptyDOMElement();
		await waitFor( () =>
			expect( queryClient.getQueryData( omnibarAgentsManagerEnabledQuery().queryKey ) ).toBe(
				false
			)
		);
	} );
} );
