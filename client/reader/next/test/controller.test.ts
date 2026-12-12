/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import nock from 'nock';
import { vi } from 'vitest';
import { readerNotFound } from 'calypso/reader/lib/reader-router';
import { requireAutomattician } from '../controller';
import type { Context } from '@automattic/calypso-router';

vi.mock( 'calypso/reader/lib/reader-router', () => ( { readerNotFound: vi.fn() } ) );

const mockTeams = () =>
	nock( 'https://public-api.wordpress.com' ).get( '/rest/v1.2/read/teams' ).query( true );

const run = async () => {
	const next = vi.fn();
	const queryClient = new QueryClient( { defaultOptions: { queries: { retry: false } } } );
	await requireAutomattician( { queryClient } as unknown as Context, next );
	return next;
};

describe( 'requireAutomattician', () => {
	afterEach( () => {
		nock.cleanAll();
		vi.clearAllMocks();
	} );

	test( 'lets Automatticians through', async () => {
		mockTeams().reply( 200, { number: 1, teams: [ { slug: 'a8c', title: 'Automattic' } ] } );

		expect( await run() ).toHaveBeenCalled();
		expect( readerNotFound ).not.toHaveBeenCalled();
	} );

	test( 'renders a 404 for everyone else', async () => {
		mockTeams().reply( 200, { number: 0, teams: [] } );

		expect( await run() ).not.toHaveBeenCalled();
		expect( readerNotFound ).toHaveBeenCalled();
	} );

	test( 'renders a 404 when the check fails', async () => {
		mockTeams().reply( 500 );

		expect( await run() ).not.toHaveBeenCalled();
		expect( readerNotFound ).toHaveBeenCalled();
	} );
} );
