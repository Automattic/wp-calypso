/**
 * @vitest-environment jsdom
 */
import { QueryClient } from '@tanstack/react-query';
import nock from 'nock';
import { vi } from 'vitest';
import { trackPageLoad } from 'calypso/reader/controller-helper';
import { readerNotFound } from 'calypso/reader/lib/reader-router';
import { readerNext, requireAutomattician } from '../controller';
import type { Context } from '@automattic/calypso-router';

vi.mock( 'calypso/reader/controller-helper', () => ( {
	setPageTitle: vi.fn(),
	trackPageLoad: vi.fn(),
} ) );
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

describe( 'readerNext', () => {
	const open = ( params: object, previousPath: string | null = null ) => {
		const context = { params, previousPath } as unknown as Context;
		readerNext( context, vi.fn() );
		return ( context.primary as React.ReactElement< { postKey?: object } > ).props.postKey;
	};

	afterEach( () => {
		vi.clearAllMocks();
	} );

	test( 'opens the post in the address', () => {
		expect( open( {} ) ).toBeUndefined();
		expect( open( { feed: '20', post: '1' } ) ).toEqual( { feedId: 20, postId: 1 } );
		expect( open( { blog: '10', post: '1' } ) ).toEqual( { blogId: 10, postId: 1 } );
	} );

	test( 'records one page view per visit, not one per post', () => {
		open( { feed: '20', post: '1' }, '/reader' );
		open( { feed: '20', post: '2' }, '/reader/next/feeds/20/posts/1' );

		expect( trackPageLoad ).toHaveBeenCalledTimes( 1 );
		expect( trackPageLoad ).toHaveBeenCalledWith(
			'/reader/next/feeds/:feed/posts/:post',
			'Reader > Next',
			'next'
		);
	} );
} );
